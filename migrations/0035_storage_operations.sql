-- Legacy D1 mirror triggers enqueue operations here. Keep this table even
-- when mirroring is disabled so SQLite can compile writes to those tables.
CREATE TABLE IF NOT EXISTS storage_operations (
  operation_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_storage_operations_org_updated
  ON storage_operations(org_id, updated_at);
