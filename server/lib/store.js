'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function sqlite(databasePath, sql) {
  return execFileSync('sqlite3', [databasePath, sql], {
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
  const databasePath = path.join(dataDir, 'server.db');
  sqlite(databasePath, `
    CREATE TABLE IF NOT EXISTS commit_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commit_key TEXT NOT NULL,
      author TEXT NOT NULL,
      author_email TEXT NOT NULL,
      project_name TEXT NOT NULL,
      repo_id TEXT NOT NULL,
      branch TEXT NOT NULL,
      commit_msg TEXT NOT NULL,
      ai_added INTEGER NOT NULL,
      ai_deleted INTEGER NOT NULL,
      human_added INTEGER NOT NULL,
      human_deleted INTEGER NOT NULL,
      unknown_added INTEGER NOT NULL,
      unknown_deleted INTEGER NOT NULL,
      ai_percent REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS raw_uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload_json TEXT NOT NULL,
      received_at TEXT NOT NULL
    );
  `);
  return { databasePath };
}

function insertUpload(databasePath, payload) {
  const rawJson = JSON.stringify(payload);
  const now = new Date().toISOString();
  const sql = `
    INSERT INTO raw_uploads (payload_json, received_at)
    VALUES (${quote(rawJson)}, ${quote(now)});
    INSERT INTO commit_stats
    (commit_key, author, author_email, project_name, repo_id, branch, commit_msg, ai_added, ai_deleted, human_added, human_deleted, unknown_added, unknown_deleted, ai_percent, created_at)
    VALUES (
      ${quote(payload.commitKey || '')},
      ${quote(payload.author || '')},
      ${quote(payload.authorEmail || '')},
      ${quote(payload.projectName || '')},
      ${quote(payload.repoId || '')},
      ${quote(payload.branch || '')},
      ${quote(payload.commitMsg || '')},
      ${Number(payload.aiAdded || 0)},
      ${Number(payload.aiDeleted || 0)},
      ${Number(payload.humanAdded || 0)},
      ${Number(payload.humanDeleted || 0)},
      ${Number(payload.unknownAdded || 0)},
      ${Number(payload.unknownDeleted || 0)},
      ${Number(payload.aiPercent || 0)},
      ${quote(payload.createdAt || now)}
    );
  `;
  sqlite(databasePath, sql);
}

function listCommits(databasePath, limit = 50) {
  const sql = `
    SELECT commit_key, author, author_email, project_name, branch, commit_msg, ai_added, ai_deleted, human_added, human_deleted, unknown_added, unknown_deleted, ai_percent, created_at
    FROM commit_stats
    ORDER BY id DESC
    LIMIT ${Number(limit)};
  `;
  const output = sqliteLines(databasePath, ['-separator', '\t', sql]);
  return output
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const parts = line.split('\t');
      return {
        commit_key: parts[0],
        author: parts[1],
        author_email: parts[2],
        project_name: parts[3],
        branch: parts[4],
        commit_msg: parts[5],
        ai_added: Number(parts[6] || 0),
        ai_deleted: Number(parts[7] || 0),
        human_added: Number(parts[8] || 0),
        human_deleted: Number(parts[9] || 0),
        unknown_added: Number(parts[10] || 0),
        unknown_deleted: Number(parts[11] || 0),
        ai_percent: Number(parts[12] || 0),
        created_at: parts[13]
      };
    });
}

function getOverview(databasePath) {
  const sql = `
    SELECT
      COUNT(*) AS commit_count,
      COALESCE(SUM(ai_added), 0) AS ai_added,
      COALESCE(SUM(ai_deleted), 0) AS ai_deleted,
      COALESCE(SUM(human_added), 0) AS human_added,
      COALESCE(SUM(human_deleted), 0) AS human_deleted,
      COALESCE(SUM(unknown_added), 0) AS unknown_added,
      COALESCE(SUM(unknown_deleted), 0) AS unknown_deleted,
      COALESCE(AVG(ai_percent), 0) AS avg_ai_percent
    FROM commit_stats;
  `;
  const output = sqliteLines(databasePath, ['-separator', '\t', sql]).trim();
  if (!output) {
    return {
      commit_count: 0,
      ai_added: 0,
      ai_deleted: 0,
      human_added: 0,
      human_deleted: 0,
      unknown_added: 0,
      unknown_deleted: 0,
      avg_ai_percent: 0
    };
  }
  const parts = output.split('\t');
  return {
    commit_count: Number(parts[0] || 0),
    ai_added: Number(parts[1] || 0),
    ai_deleted: Number(parts[2] || 0),
    human_added: Number(parts[3] || 0),
    human_deleted: Number(parts[4] || 0),
    unknown_added: Number(parts[5] || 0),
    unknown_deleted: Number(parts[6] || 0),
    avg_ai_percent: Number(parts[7] || 0)
  };
}

module.exports = {
  ensureDatabase,
  getOverview,
  insertUpload,
  listCommits
};
