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
