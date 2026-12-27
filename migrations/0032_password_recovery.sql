CREATE TABLE IF NOT EXISTS edu_password_reset_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  code_hash TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  approved_by TEXT,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS edu_password_reset_requests_user ON edu_password_reset_requests(user_id, created_at);
