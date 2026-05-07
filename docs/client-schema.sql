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
