-- Migration 0006: Difficulty badge on leaderboard + AI config defaults for named_mob & perception_clue
ALTER TABLE scores ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'standard';

INSERT OR REPLACE INTO ai_config (key, value) VALUES
  ('max_tokens_named_mob', '110'),
  ('max_tokens_perception_clue', '110'),
  ('cache_ttl_named_mob', '604800'),
  ('cache_ttl_perception_clue', '604800');
