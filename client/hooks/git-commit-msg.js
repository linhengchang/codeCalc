#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { loadConfig } = require('../lib/config');
const { filterTrackedDiffFiles, parseUnifiedDiff } = require('../lib/diff');
const { getAuthorEmail, getAuthorName, getCurrentBranch, getHeadCommit, getProjectName, getRepoId, getRepoRoot, getStagedDiff } = require('../lib/git');
const { settleCommit } = require('../lib/attribution');
const { ensureDatabase, enqueueUpload, insertSettlement, listPendingEvents, markEventsConsumed, updateEventPatches } = require('../lib/store');
const { postJson } = require('../lib/upload');
const { retryPendingUploads } = require('../lib/retry');

function getCommitMessage(commitMsgFile) {
  try {
    const content = fs.readFileSync(commitMsgFile, 'utf8');
    const line = content.split('\n').find((item) => item.trim() && !item.includes('[codecalc]'));
    return line ? line.trim() : '';
  } catch (error) {
    return '';
  }
}

function appendStatsLine(commitMsgFile, stats) {
  const line = `[codecalc] AI: +${stats.aiAdded} -${stats.aiDeleted} | Human: +${stats.humanAdded} -${stats.humanDeleted} | Unknown: +${stats.unknownAdded} -${stats.unknownDeleted} | AI%: ${stats.aiPercent}%`;
  const content = fs.readFileSync(commitMsgFile, 'utf8');
  if (!content.includes('[codecalc]')) {
    fs.appendFileSync(commitMsgFile, `\n\n${line}\n`, 'utf8');
  }
}

function buildPayload(repoRoot, stats, commitMsg) {
  return {
    commitKey: `${getHeadCommit(repoRoot)}:${Date.now()}`,
    author: getAuthorName(repoRoot),
    authorEmail: getAuthorEmail(repoRoot),
    projectName: getProjectName(repoRoot),
    repoId: getRepoId(repoRoot),
    branch: getCurrentBranch(repoRoot),
    commitMsg,
    aiAdded: stats.aiAdded,
    aiDeleted: stats.aiDeleted,
    humanAdded: stats.humanAdded,
    humanDeleted: stats.humanDeleted,
    unknownAdded: stats.unknownAdded,
    unknownDeleted: stats.unknownDeleted,
    aiPercent: stats.aiPercent,
    createdAt: new Date().toISOString()
  };
}

function main() {
  const commitMsgFile = process.argv[2];
  if (!commitMsgFile) return;

  const repoRoot = getRepoRoot(process.cwd());
  const config = loadConfig(repoRoot);
  const dbInfo = ensureDatabase(config.paths.dataDir);
  const diffText = getStagedDiff(repoRoot);
  if (!diffText.trim()) return;

  const diffFiles = filterTrackedDiffFiles(parseUnifiedDiff(diffText), config.track);
  if (diffFiles.length === 0) return;

  const branch = getCurrentBranch(repoRoot);
  const repoId = getRepoId(repoRoot);
  const pendingEvents = listPendingEvents(dbInfo.databasePath, repoId, branch);
  const stats = settleCommit(diffFiles, pendingEvents, config.attribution);
  appendStatsLine(commitMsgFile, stats);

  const commitMsg = getCommitMessage(commitMsgFile);
  const payload = buildPayload(repoRoot, stats, commitMsg);

  insertSettlement(dbInfo.databasePath, {
    repoId,
    branch,
    commitKey: payload.commitKey,
    commitMsg,
    aiAdded: stats.aiAdded,
    aiDeleted: stats.aiDeleted,
    humanAdded: stats.humanAdded,
    humanDeleted: stats.humanDeleted,
    unknownAdded: stats.unknownAdded,
    unknownDeleted: stats.unknownDeleted,
    createdAt: payload.createdAt
  });
  for (const update of stats.partialUpdates || []) {
    updateEventPatches(dbInfo.databasePath, update.eventId, update.patches);
  }
  markEventsConsumed(dbInfo.databasePath, stats.usedEventIds, payload.commitKey);

  const uploadUrl = config.serverUrl.replace(/\/$/, '') + '/api/upload';
  postJson(uploadUrl, payload, (error, ok) => {
    if (ok) {
      retryPendingUploads(dbInfo.databasePath, uploadUrl, 10, () => {});
    } else {
      enqueueUpload(dbInfo.databasePath, JSON.stringify(payload), 'pending', error ? error.message : 'upload failed');
    }
  });
}

main();
