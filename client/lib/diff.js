'use strict';

const { shouldTrackFile } = require('./glob');

function parseUnifiedDiff(diffText) {
  const files = [];
  const lines = diffText.split('\n');
  let currentFile = null;
  let currentHunk = null;

  for (const rawLine of lines) {
    if (rawLine.startsWith('diff --git ')) {
      if (currentFile) files.push(currentFile);
      currentFile = {
        oldPath: '',
        newPath: '',
        filePath: '',
        hunks: []
      };
      currentHunk = null;
      continue;
    }

    if (!currentFile) continue;

    if (rawLine.startsWith('--- ')) {
      currentFile.oldPath = rawLine.slice(4).replace(/^a\//, '');
      continue;
    }

    if (rawLine.startsWith('+++ ')) {
      currentFile.newPath = rawLine.slice(4).replace(/^b\//, '');
      currentFile.filePath = currentFile.newPath === '/dev/null' ? currentFile.oldPath : currentFile.newPath;
      continue;
    }

    const hunkMatch = rawLine.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunkMatch) {
      currentHunk = {
        oldStart: Number(hunkMatch[1]),
        oldLines: Number(hunkMatch[2] || 1),
        newStart: Number(hunkMatch[3]),
        newLines: Number(hunkMatch[4] || 1),
        lines: []
      };
      currentFile.hunks.push(currentHunk);
      continue;
    }

    if (currentHunk && (rawLine.startsWith('+') || rawLine.startsWith('-') || rawLine.startsWith(' '))) {
      currentHunk.lines.push(rawLine);
    }
  }

  if (currentFile) files.push(currentFile);
  return files.filter((file) => file.filePath);
}

function filterTrackedDiffFiles(diffFiles, trackConfig) {
  return (diffFiles || []).filter((file) => shouldTrackFile(file.filePath, trackConfig));
}

function buildPatchFromLineArrays(oldLines, newLines) {
  let prefix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < (oldLines.length - prefix) &&
    suffix < (newLines.length - prefix) &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const oldChanged = oldLines.slice(prefix, oldLines.length - suffix);
  const newChanged = newLines.slice(prefix, newLines.length - suffix);
  const contextBefore = oldLines.slice(Math.max(0, prefix - 1), prefix);
  const contextAfter = oldLines.slice(oldLines.length - suffix, Math.min(oldLines.length - suffix + 1, oldLines.length));

  const lines = [];
  for (const line of contextBefore) lines.push(` ${line}`);
  for (const line of oldChanged) lines.push(`-${line}`);
  for (const line of newChanged) lines.push(`+${line}`);
  for (const line of contextAfter) lines.push(` ${line}`);

  return {
    oldStart: prefix + 1,
    oldLines: oldChanged.length,
    newStart: prefix + 1,
    newLines: newChanged.length,
    lines
  };
}

function buildPatchFromTexts(oldText, newText) {
  const oldLines = String(oldText || '').split('\n');
  const newLines = String(newText || '').split('\n');
  if (oldLines.length === 1 && oldLines[0] === '' && newLines.length === 1 && newLines[0] === '') {
    return [];
  }
  const patch = buildPatchFromLineArrays(oldLines, newLines);
  const changed = patch.lines.some((line) => line.startsWith('+') || line.startsWith('-'));
  return changed ? [patch] : [];
}

function normalizeContent(content, mode) {
  const value = content === undefined || content === null ? '' : content;
  if (mode === 'ignore-all-whitespace') {
    return value.replace(/\s+/g, '');
  }
  if (mode === 'ignore-indent') {
    return value.replace(/^[ \t]+/, '');
  }
  return value;
}

function extractChangedContents(hunk, whitespaceMode) {
  const added = [];
  const deleted = [];
  for (const line of hunk.lines || []) {
    if (line.startsWith('+')) {
      added.push(normalizeContent(line.slice(1), whitespaceMode));
    } else if (line.startsWith('-')) {
      deleted.push(normalizeContent(line.slice(1), whitespaceMode));
    }
  }
  return { added, deleted };
}

function countChangedLines(hunk) {
  let added = 0;
  let deleted = 0;
  for (const line of hunk.lines) {
    if (line.startsWith('+')) added += 1;
    if (line.startsWith('-')) deleted += 1;
  }
  return { added, deleted };
}

module.exports = {
  buildPatchFromTexts,
  countChangedLines,
  extractChangedContents,
  filterTrackedDiffFiles,
  normalizeContent,
  parseUnifiedDiff
};
