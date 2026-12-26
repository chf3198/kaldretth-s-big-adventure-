-- mod27: separate cloud autosave slot (never touches the manual saved_games slot)
CREATE TABLE IF NOT EXISTS autosave_games (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  snapshot_json TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
