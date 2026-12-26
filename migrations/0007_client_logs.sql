-- Migration 0007: Free structured client & server telemetry/crash logs (auto-pruned in /api/telemetry)
CREATE TABLE IF NOT EXISTS client_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  level TEXT NOT NULL,
  kind TEXT NOT NULL,
  build TEXT NOT NULL DEFAULT '',
  map_index INTEGER,
  difficulty TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  viewport TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  stack TEXT NOT NULL DEFAULT '',
  state_json TEXT NOT NULL DEFAULT '{}',
  breadcrumbs_json TEXT NOT NULL DEFAULT '[]',
  user_agent TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_client_logs_created_at ON client_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_logs_kind_created ON client_logs(kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_logs_session ON client_logs(session_id, created_at DESC);
