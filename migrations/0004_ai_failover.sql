-- 0004: free AI failover backend (config-driven; nothing vendor-changeable lives in code)
-- Ordered provider list, circuit-breaker state, response cache and global tunables.

CREATE TABLE IF NOT EXISTS ai_providers (
  id TEXT PRIMARY KEY,
  priority INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  kind TEXT NOT NULL,               -- 'workers_ai' (Pages AI binding) | 'openai_compat' (chat/completions)
  endpoint TEXT NOT NULL,           -- openai_compat URL; ignored for workers_ai (binding)
  model TEXT NOT NULL,
  secret_env TEXT NOT NULL,         -- NAME of the Pages secret/binding (never the value)
  timeout_ms INTEGER NOT NULL DEFAULT 4500,
  cooldown_sec INTEGER NOT NULL DEFAULT 600,
  max_tokens INTEGER NOT NULL DEFAULT 400,
  params_json TEXT,                 -- extra request fields (e.g. disable reasoning), JSON object
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_providers_priority ON ai_providers(enabled, priority);

CREATE TABLE IF NOT EXISTS ai_provider_state (
  provider_id TEXT PRIMARY KEY,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  cooldown_until TEXT,
  last_error TEXT,
  last_ok_at TEXT,
  total_ok INTEGER NOT NULL DEFAULT 0,
  total_fail INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  provider_id TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_cache_expires ON ai_cache(expires_at);

CREATE TABLE IF NOT EXISTS ai_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  note TEXT
);

INSERT OR IGNORE INTO ai_config (key, value, note) VALUES
  ('deadline_ms','9000','Total time budget across all providers for one request'),
  ('cache_ttl_sec','2592000','How long cached non-personalized AI output lives (30 days)'),
  ('auth_cooldown_sec','3600','Cooldown after 401/402/403 (bad key or no credits)'),
  ('invalid_trip_after','3','Consecutive unusable/invalid outputs before a provider cools down'),
  ('window_sec','600','Throttle window'),
  ('live_limit_per_window','40','Live (uncached) AI calls per client per window'),
  ('ask_limit_per_window','12','Free-text questions per client per window'),
  ('max_input_chars','160','Max length of a player question');

INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at) VALUES
  ('workers-ai', 10, 1, 'workers_ai', 'binding:AI', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'AI', 4500, 600, 400, NULL, datetime('now')),
  ('gemini', 20, 1, 'openai_compat', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'gemini-flash-lite-latest', 'GEMINI_API_KEY', 4500, 900, 400, NULL, datetime('now')),
  ('openrouter', 30, 1, 'openai_compat', 'https://openrouter.ai/api/v1/chat/completions', 'google/gemma-4-26b-a4b-it:free', 'OPENROUTER_API_KEY', 4500, 600, 400, '{"reasoning":{"enabled":false}}', datetime('now')),
  ('openrouter-auto', 35, 1, 'openai_compat', 'https://openrouter.ai/api/v1/chat/completions', 'openrouter/free', 'OPENROUTER_API_KEY', 4500, 600, 400, '{"reasoning":{"enabled":false}}', datetime('now')),
  ('nvidia-nim', 40, 1, 'openai_compat', 'https://integrate.api.nvidia.com/v1/chat/completions', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'NVIDIA_API_KEY', 4500, 600, 400, '{"chat_template_kwargs":{"enable_thinking":false}}', datetime('now')),
  ('nvidia-nim-alt', 45, 1, 'openai_compat', 'https://integrate.api.nvidia.com/v1/chat/completions', 'qwen/qwen4-35b-a3b', 'NVIDIA_API_KEY', 4500, 600, 400, '{"chat_template_kwargs":{"enable_thinking":false}}', datetime('now'));

INSERT OR IGNORE INTO ai_provider_state (provider_id) SELECT id FROM ai_providers;
