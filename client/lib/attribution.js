'use strict';

const crypto = require('crypto');
const { countChangedLines, extractChangedContents, normalizeContent } = require('./diff');

function patchSignature(patch, whitespaceMode) {
  const normalizedLines = (patch.lines || []).map((line) => {
    const prefix = line[0] || ' ';
    const body = normalizeContent(line.slice(1), whitespaceMode);
    return `${prefix}${body}`;
  });
  return [
    patch.oldStart,
    patch.oldLines,
    patch.newStart,
    patch.newLines,
    normalizedLines.join('\n')
  ].join('|');
}

function eventSignature(filePath, patch, whitespaceMode) {
  return crypto.createHash('sha1').update(`${filePath}|${patchSignature(patch, whitespaceMode)}`).digest('hex');
}

function buildContentCounter(lines) {
  const counter = new Map();
  for (const line of lines) {
    counter.set(line, (counter.get(line) || 0) + 1);
  }
  return counter;
}

function sumCounter(counter) {
  let total = 0;
  for (const value of counter.values()) total += value;
  return total;
}

function consumeCounter(sourceCounter, targetCounter) {
  let consumed = 0;
  for (const [key, targetCount] of targetCounter.entries()) {
    const sourceCount = sourceCounter.get(key) || 0;
    if (sourceCount <= 0) continue;
    const used = Math.min(sourceCount, targetCount);
    if (used > 0) {
      sourceCounter.set(key, sourceCount - used);
      consumed += used;
    }
  }
  return consumed;
}

function clonePatch(patch) {
  return {
    oldStart: patch.oldStart,
    oldLines: patch.oldLines,
    newStart: patch.newStart,
    newLines: patch.newLines,
    lines: [...(patch.lines || [])]
  };
}

function settleCommit(diffFiles, pendingEvents, attributionConfig) {
  const config = attributionConfig || {};
  const whitespaceMode = config.whitespaceMode || 'strict';
  const allowUnknown = config.allowUnknown !== false;
  const eventMap = new Map();
  const eventPatchState = new Map();

  for (const event of pendingEvents) {
    for (const patch of event.patches || []) {
      const key = eventSignature(event.filePath, patch, whitespaceMode);
      if (!eventMap.has(key)) {
        eventMap.set(key, []);
      }
      eventMap.get(key).push(event);
    }
    eventPatchState.set(event.id, (event.patches || []).map(clonePatch));
  }

  const usedEventIds = new Set();
  const partialUpdates = [];
  const totals = {
    aiAdded: 0,
    aiDeleted: 0,
    humanAdded: 0,
    humanDeleted: 0,
    unknownAdded: 0,
    unknownDeleted: 0
  };

  for (const file of diffFiles) {
    for (const hunk of file.hunks) {
      const key = eventSignature(file.filePath, hunk, whitespaceMode);
      const matched = eventMap.get(key);
      const { added, deleted } = countChangedLines(hunk);

      if (matched && matched.length > 0) {
        const event = matched.shift();
        usedEventIds.add(event.id);
        totals.aiAdded += added;
        totals.aiDeleted += deleted;
        continue;
      }

      const hunkContents = extractChangedContents(hunk, whitespaceMode);
      const hunkAddedCounter = buildContentCounter(hunkContents.added);
      const hunkDeletedCounter = buildContentCounter(hunkContents.deleted);
      let aiAdded = 0;
      let aiDeleted = 0;

      for (const event of pendingEvents) {
        if (event.filePath !== file.filePath) continue;
        const currentPatches = eventPatchState.get(event.id) || [];
        let changed = false;

        for (let i = 0; i < currentPatches.length; i += 1) {
          const patch = currentPatches[i];
          const patchContents = extractChangedContents(patch, whitespaceMode);
          const patchAddedCounter = buildContentCounter(patchContents.added);
          const patchDeletedCounter = buildContentCounter(patchContents.deleted);

          const consumedAdded = consumeCounter(patchAddedCounter, hunkAddedCounter);
          const consumedDeleted = consumeCounter(patchDeletedCounter, hunkDeletedCounter);
          if (consumedAdded > 0 || consumedDeleted > 0) {
            aiAdded += consumedAdded;
            aiDeleted += consumedDeleted;
            usedEventIds.add(event.id);
            changed = true;

            const remainingAdded = [];
            const remainingDeleted = [];
            for (const [line, count] of patchAddedCounter.entries()) {
              for (let n = 0; n < count; n += 1) remainingAdded.push(line);
            }
            for (const [line, count] of patchDeletedCounter.entries()) {
              for (let n = 0; n < count; n += 1) remainingDeleted.push(line);
            }
            const nextLines = [];
            for (const line of remainingDeleted) nextLines.push(`-${line}`);
            for (const line of remainingAdded) nextLines.push(`+${line}`);
            currentPatches[i] = {
              oldStart: patch.oldStart,
              oldLines: remainingDeleted.length,
              newStart: patch.newStart,
              newLines: remainingAdded.length,
              lines: nextLines
            };
          }
        }

        if (changed) {
          partialUpdates.push({
            eventId: event.id,
            patches: currentPatches.filter((patch) => patch.lines.length > 0)
          });
        }
      }

      if (aiAdded > 0 || aiDeleted > 0) {
        totals.aiAdded += aiAdded;
        totals.aiDeleted += aiDeleted;
        totals.humanAdded += Math.max(0, added - aiAdded);
        totals.humanDeleted += Math.max(0, deleted - aiDeleted);
        continue;
      }

      const changed = added + deleted;
      if (allowUnknown && changed > 4) {
        totals.unknownAdded += added;
        totals.unknownDeleted += deleted;
      } else {
        totals.humanAdded += added;
        totals.humanDeleted += deleted;
      }
    }
  }

  const totalAdded = totals.aiAdded + totals.humanAdded + totals.unknownAdded;
  const aiPercent = totalAdded > 0 ? Number(((totals.aiAdded / totalAdded) * 100).toFixed(2)) : 0;

  return {
    ...totals,
    aiPercent,
    usedEventIds: [...usedEventIds],
    partialUpdates
  };
}

module.exports = {
  settleCommit
};
