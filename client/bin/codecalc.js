#!/usr/bin/env node
'use strict';

const path = require('path');
const { loadConfig } = require('../lib/config');
const { ensureDatabase, getStoreSummary, listPendingEvents } = require('../lib/store');
const { getCurrentBranch, getRepoId, getRepoRoot, getStagedDiff } = require('../lib/git');
const { filterTrackedDiffFiles, parseUnifiedDiff } = require('../lib/diff');
const { settleCommit } = require('../lib/attribution');
const { loadManifest, getManifestPath } = require('../lib/manifest');
const { retryPendingUploads } = require('../lib/retry');

function printJson(payload) {
  process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
}

function resolveContext() {
  const repoRoot = getRepoRoot(process.cwd()) || process.cwd();
  const config = loadConfig(repoRoot);
  const dbInfo = ensureDatabase(config.paths.dataDir);
  const branch = getCurrentBranch(repoRoot);
  const repoId = getRepoId(repoRoot);
  return { repoRoot, config, dbInfo, branch, repoId };
}

function statusCommand() {
  const ctx = resolveContext();
  const summary = getStoreSummary(ctx.dbInfo.databasePath, ctx.repoId, ctx.branch);
  const manifest = loadManifest(ctx.config.paths.homeDir);
  printJson({
    ok: true,
    repoRoot: ctx.repoRoot,
    branch: ctx.branch,
    configPath: ctx.config._meta.configPath,
    databasePath: ctx.dbInfo.databasePath,
    manifestPath: getManifestPath(ctx.config.paths.homeDir),
    installedRepos: (manifest.repos || []).length,
    pendingAiEvents: summary.eventCount,
    pendingUploads: summary.pendingUploads
  });
}

function settlePreviewCommand() {
  const ctx = resolveContext();
  const diffText = getStagedDiff(ctx.repoRoot);
  const diffFiles = filterTrackedDiffFiles(parseUnifiedDiff(diffText), ctx.config.track);
  const pendingEvents = listPendingEvents(ctx.dbInfo.databasePath, ctx.repoId, ctx.branch);
  const stats = settleCommit(diffFiles, pendingEvents, ctx.config.attribution);
  printJson({
    ok: true,
    repoRoot: ctx.repoRoot,
    branch: ctx.branch,
    stagedFiles: diffFiles.map((item) => item.filePath),
    stats
  });
}

function retryUploadsCommand() {
  const ctx = resolveContext();
  const uploadUrl = ctx.config.serverUrl.replace(/\/$/, '') + '/api/upload';
  retryPendingUploads(ctx.dbInfo.databasePath, uploadUrl, 20, (error, result) => {
    if (error) {
      printJson({ ok: false, error: error.message });
      process.exitCode = 1;
      return;
    }
    printJson({
      ok: true,
      uploadUrl,
      result
    });
  });
}

function main() {
  const command = process.argv[2] || 'status';
  if (command === 'status') {
    statusCommand();
    return;
  }
  if (command === 'settle-preview') {
    settlePreviewCommand();
    return;
  }
  if (command === 'retry-uploads') {
    retryUploadsCommand();
    return;
  }

  const ctx = resolveContext();
  printJson({
    ok: true,
    repoRoot: ctx.repoRoot,
    configPath: ctx.config._meta.configPath,
    databasePath: ctx.dbInfo.databasePath,
    commands: ['status', 'settle-preview', 'retry-uploads']
  });
}

main();
