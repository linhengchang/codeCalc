'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function sqlite(databasePath, sql, params = []) {
  const args = [databasePath, sql, ...params];
  return execFileSync('sqlite3', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function sqliteLines(databasePath, args) {
  return execFileSync('sqlite3', [databasePath, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function quote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function ensureDatabase(dataDir) {
  ensureDir(dataDir);
  const databasePath = path.join(dataDir, 'codecalc.db');
  sqlite(databasePath, `
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      repo_id TEXT NOT NULL,
      branch TEXT NOT NULL,
      file_path TEXT NOT NULL,
      actor TEXT NOT NULL,
      tool TEXT NOT NULL,
      timestamp_ms INTEGER NOT NULL,
      patch_json TEXT NOT NULL,
      consumed_by_commit TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo_id TEXT NOT NULL,
      branch TEXT NOT NULL,
      commit_key TEXT NOT NULL,
      commit_msg TEXT NOT NULL,
      ai_added INTEGER NOT NULL,
      ai_deleted INTEGER NOT NULL,
      human_added INTEGER NOT NULL,
      human_deleted INTEGER NOT NULL,
      unknown_added INTEGER NOT NULL,
      unknown_deleted INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return { databasePath };
}

function insertEvent(databasePath, event) {
  const sql = `
    INSERT OR REPLACE INTO events
    (id, repo_id, branch, file_path, actor, tool, timestamp_ms, patch_json, consumed_by_commit)
    VALUES (
      ${quote(event.id)},
      ${quote(event.repoId)},
      ${quote(event.branch)},
      ${quote(event.filePath)},
      ${quote(event.actor)},
      ${quote(event.tool)},
      ${Number(event.timestampMs)},
      ${quote(JSON.stringify(event.patches))},
      ''
    );
  `;
  sqlite(databasePath, sql);
}

function listPendingEvents(databasePath, repoId, branch) {
  const sql = `
    SELECT id, file_path, actor, tool, timestamp_ms, patch_json
    FROM events
    WHERE repo_id = ${quote(repoId)}
      AND branch = ${quote(branch)}
      AND consumed_by_commit = ''
    ORDER BY timestamp_ms ASC;
  `;
  const output = sqliteLines(databasePath, ['-separator', '\t', sql]);
  return output
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const parts = line.split('\t');
      return {
        id: parts[0],
        filePath: parts[1],
        actor: parts[2],
        tool: parts[3],
        timestampMs: Number(parts[4] || 0),
        patches: JSON.parse(parts[5] || '[]')
      };
    });
}

function updateEventPatches(databasePath, eventId, patches) {
  const sql = `
    UPDATE events
    SET patch_json = ${quote(JSON.stringify(patches))}
    WHERE id = ${quote(eventId)};
  `;
  sqlite(databasePath, sql);
}

function markEventsConsumed(databasePath, eventIds, commitKey) {
  if (!eventIds.length) return;
  const ids = eventIds.map(quote).join(', ');
  const sql = `
    UPDATE events
    SET consumed_by_commit = ${quote(commitKey)}
    WHERE id IN (${ids});
  `;
  sqlite(databasePath, sql);
}

function insertSettlement(databasePath, settlement) {
  const sql = `
    INSERT INTO settlements
    (repo_id, branch, commit_key, commit_msg, ai_added, ai_deleted, human_added, human_deleted, unknown_added, unknown_deleted, created_at)
    VALUES (
      ${quote(settlement.repoId)},
      ${quote(settlement.branch)},
      ${quote(settlement.commitKey)},
      ${quote(settlement.commitMsg)},
      ${Number(settlement.aiAdded)},
      ${Number(settlement.aiDeleted)},
      ${Number(settlement.humanAdded)},
      ${Number(settlement.humanDeleted)},
      ${Number(settlement.unknownAdded)},
      ${Number(settlement.unknownDeleted)},
      ${quote(settlement.createdAt)}
    );
  `;
  sqlite(databasePath, sql);
}

function enqueueUpload(databasePath, payloadJson, status, lastError = '') {
  const now = new Date().toISOString();
  const sql = `
    INSERT INTO uploads
    (payload_json, status, retry_count, last_error, created_at, updated_at)
    VALUES (
      ${quote(payloadJson)},
      ${quote(status)},
      0,
      ${quote(lastError)},
      ${quote(now)},
      ${quote(now)}
    );
  `;
  sqlite(databasePath, sql);
}

function listPendingUploads(databasePath, limit) {
  const sql = `
    SELECT id, payload_json, retry_count, last_error
    FROM uploads
    WHERE status = 'pending'
    ORDER BY id ASC
    LIMIT ${Number(limit || 20)};
  `;
  const output = sqliteLines(databasePath, ['-separator', '\t', sql]);
  return output
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const parts = line.split('\t');
      return {
        id: Number(parts[0] || 0),
        payloadJson: parts[1] || '',
        retryCount: Number(parts[2] || 0),
        lastError: parts[3] || ''
      };
    });
}

function markUploadDelivered(databasePath, uploadId) {
  const sql = `
    DELETE FROM uploads
    WHERE id = ${Number(uploadId)};
  `;
  sqlite(databasePath, sql);
}

function markUploadRetry(databasePath, uploadId, errorMessage) {
  const sql = `
    UPDATE uploads
    SET retry_count = retry_count + 1,
        last_error = ${quote(errorMessage || '')},
        updated_at = ${quote(new Date().toISOString())}
    WHERE id = ${Number(uploadId)};
  `;
  sqlite(databasePath, sql);
}

function getStoreSummary(databasePath, repoId, branch) {
  const eventSql = `
    SELECT COUNT(*)
    FROM events
    WHERE repo_id = ${quote(repoId)}
      AND branch = ${quote(branch)}
      AND consumed_by_commit = '';
  `;
  const uploadSql = `
    SELECT COUNT(*)
    FROM uploads
    WHERE status = 'pending';
  `;
  const eventCount = Number(sqliteLines(databasePath, [eventSql]).trim() || 0);
  const pendingUploads = Number(sqliteLines(databasePath, [uploadSql]).trim() || 0);
  return { eventCount, pendingUploads };
}

module.exports = {
  ensureDatabase,
  enqueueUpload,
  getStoreSummary,
  insertEvent,
  insertSettlement,
  listPendingUploads,
  listPendingEvents,
  markUploadDelivered,
  markUploadRetry,
  markEventsConsumed,
  updateEventPatches
};
