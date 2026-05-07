#!/usr/bin/env node
'use strict';

const crypto = require('crypto');
const { loadConfig } = require('../lib/config');
const { ensureDatabase, insertEvent } = require('../lib/store');
const { getCurrentBranch, getRepoId, getRepoRoot } = require('../lib/git');
const { shouldTrackFile } = require('../lib/glob');
const { buildPatchFromTexts } = require('../lib/diff');

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
  });
}

async function main() {
  const raw = await readStdin();
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch (error) {
    process.stdout.write(raw);
    return;
  }

  const toolResponse = input.tool_response || {};
  const toolInput = input.tool_input || {};
  const filePath = toolResponse.filePath || toolInput.file_path || '';
  if (!filePath) {
    process.stdout.write(raw);
    return;
  }

  const repoRoot = getRepoRoot(require('path').dirname(filePath));
  const config = loadConfig(repoRoot);
  const relativePath = repoRoot ? require('path').relative(repoRoot, filePath).replace(/\\/g, '/') : filePath;
  if (!shouldTrackFile(relativePath, config.track)) {
    process.stdout.write(raw);
    return;
  }

  let structuredPatch = Array.isArray(toolResponse.structuredPatch) ? toolResponse.structuredPatch : [];
  if (structuredPatch.length === 0) {
    const oldText = toolResponse.originalFile !== undefined ? toolResponse.originalFile : (toolInput.old_string || '');
    let newText = '';
    if (toolResponse.content !== undefined) {
      newText = toolResponse.content;
    } else if (toolInput.new_string !== undefined) {
      newText = toolInput.new_string;
    } else {
      newText = toolInput.content || '';
    }
    structuredPatch = buildPatchFromTexts(oldText, newText);
  }
  if (structuredPatch.length === 0) {
    process.stdout.write(raw);
    return;
  }

  const dbInfo = ensureDatabase(config.paths.dataDir);
  const event = {
    id: crypto.randomUUID(),
    repoId: getRepoId(repoRoot),
    branch: getCurrentBranch(repoRoot),
    filePath: relativePath,
    actor: 'ai',
    tool: input.tool_name || 'unknown',
    timestampMs: Date.now(),
    patches: structuredPatch
  };
  insertEvent(dbInfo.databasePath, event);
  process.stdout.write(raw);
}

main().catch(() => process.exit(0));
