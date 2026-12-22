-- Modular levels, XP leaderboard, and multi-level progression
PRAGMA foreign_keys = OFF;

CREATE TABLE scores_v2 (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL CHECK (outcome IN ('won', 'lost')),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0 AND xp <= 100000),
  level_reached INTEGER NOT NULL DEFAULT 1 CHECK (level_reached >= 1 AND level_reached <= 50),
  gold INTEGER NOT NULL CHECK (gold >= 0 AND gold <= 50000),
  kills INTEGER NOT NULL CHECK (kills >= 0 AND kills <= 500),
  looted INTEGER NOT NULL CHECK (looted >= 0 AND looted <= 200),
  hp_remaining INTEGER NOT NULL CHECK (hp_remaining >= 0 AND hp_remaining <= 40),
  duration_sec REAL NOT NULL CHECK (duration_sec >= 5 AND duration_sec <= 86400),
  created_at INTEGER NOT NULL
);

INSERT INTO scores_v2 (id, user_id, outcome, xp, level_reached, gold, kills, looted, hp_remaining, duration_sec, created_at)
SELECT
  id,
  user_id,
  outcome,
  (kills * 18 + looted * 15 + CASE WHEN outcome = 'won' THEN 50 ELSE 0 END) AS xp,
  1 AS level_reached,
  gold,
  kills,
  looted,
  hp_remaining,
  duration_sec,
  created_at
FROM scores;

DROP TABLE scores;
ALTER TABLE scores_v2 RENAME TO scores;

CREATE INDEX IF NOT EXISTS idx_scores_xp_rank
  ON scores(xp DESC, gold DESC, duration_sec ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id);

ALTER TABLE saved_games ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saved_games ADD COLUMN level_reached INTEGER NOT NULL DEFAULT 1;

PRAGMA foreign_keys = ON;
