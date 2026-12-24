-- 0005: free-first -> cheapest-paid -> offline AI failover + cost-lessening controls.
-- Everything vendor-changeable (models, endpoints, prices, caps, cooldowns, token budgets, TTLs) lives here, not in code.

-- Provider metadata: tier, shared quota group, caps, cooldown policy, prices (for cost accounting).
ALTER TABLE ai_providers ADD COLUMN tier TEXT NOT NULL DEFAULT 'free';            -- 'free' | 'paid_fallback'
ALTER TABLE ai_providers ADD COLUMN quota_group TEXT;                             -- rows sharing one upstream quota/budget
ALTER TABLE ai_providers ADD COLUMN daily_req_limit INTEGER NOT NULL DEFAULT 0;    -- per-row requests/UTC day, 0 = unlimited
ALTER TABLE ai_providers ADD COLUMN cooldown_429_sec INTEGER NOT NULL DEFAULT 90; -- burst/RPM 429 cooldown
ALTER TABLE ai_providers ADD COLUMN price_in_per_m REAL NOT NULL DEFAULT 0;       -- USD per 1M input tokens
ALTER TABLE ai_providers ADD COLUMN price_out_per_m REAL NOT NULL DEFAULT 0;      -- USD per 1M output tokens
ALTER TABLE ai_providers ADD COLUMN neurons_per_m_in REAL NOT NULL DEFAULT 0;     -- Workers AI fallback estimate when usage.neurons is absent
ALTER TABLE ai_providers ADD COLUMN neurons_per_m_out REAL NOT NULL DEFAULT 0;
ALTER TABLE ai_providers ADD COLUMN note TEXT;

CREATE TABLE IF NOT EXISTS ai_quota_groups (
  id TEXT PRIMARY KEY,
  daily_req_limit INTEGER NOT NULL DEFAULT 0,     -- 0 = unlimited
  daily_neuron_limit REAL NOT NULL DEFAULT 0,
  daily_cost_limit_usd REAL NOT NULL DEFAULT 0,
  note TEXT
);

-- Usage per provider per UTC day.
CREATE TABLE IF NOT EXISTS ai_daily_usage (
  day TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 0,
  fail INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cached_prompt_tokens INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (day, provider_id)
);

-- Request outcomes per UTC day (cache hit rate, saved provider calls).
CREATE TABLE IF NOT EXISTS ai_daily_stats (
  day TEXT PRIMARY KEY,
  requests INTEGER NOT NULL DEFAULT 0,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  pool_hits INTEGER NOT NULL DEFAULT 0,
  live_ok INTEGER NOT NULL DEFAULT 0,
  offline INTEGER NOT NULL DEFAULT 0,
  provider_calls INTEGER NOT NULL DEFAULT 0
);

-- Smarter response cache: hit counter + pool key (same content family, any variant) for pressure fallback.
ALTER TABLE ai_cache ADD COLUMN hit_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_cache ADD COLUMN last_hit_at TEXT;
ALTER TABLE ai_cache ADD COLUMN pool_key TEXT;
CREATE INDEX IF NOT EXISTS idx_ai_cache_pool ON ai_cache(pool_key, expires_at);

INSERT OR IGNORE INTO ai_config (key, value, note) VALUES
  ('burst_429_cooldown_sec','90','Default cooldown after a burst/RPM 429 (per-row cooldown_429_sec overrides)'),
  ('daily_reset_grace_sec','120','Extra seconds past 00:00 UTC before retrying a provider that hit its daily quota'),
  ('paid_fallback_enabled','1','1 = allow paid_fallback rows after every free row fails; 0 = free + offline only'),
  ('pool_fallback_enabled','1','When live providers fail, serve a cached sibling (same pool_key, other variant) before the offline deck'),
  ('max_tokens_bark','120','Completion cap for companion barks'),
  ('max_tokens_boss_taunt','120','Completion cap for boss taunts'),
  ('max_tokens_tavern_chat','170','Completion cap for rumors and tavern answers'),
  ('max_tokens_riddle','300','Completion cap for planar riddles'),
  ('max_tokens_bounty','150','Completion cap for bounty postings'),
  ('max_tokens_relic_lore','120','Completion cap for relic lore'),
  ('cache_ttl_bark','86400','Bark cache TTL seconds (24 h)'),
  ('cache_ttl_boss_taunt','86400','Boss taunt cache TTL seconds (24 h)'),
  ('cache_ttl_tavern_chat','259200','Rumor cache TTL seconds (3 d)'),
  ('cache_ttl_riddle','604800','Riddle cache TTL seconds (7 d)'),
  ('cache_ttl_bounty','259200','Bounty flavour cache TTL seconds (3 d)'),
  ('cache_ttl_relic_lore','604800','Relic lore cache TTL seconds (7 d)'),
  ('deadline_ms','9000','Total time budget across all providers for one request');
UPDATE ai_config SET value='9000' WHERE key='deadline_ms';

INSERT OR IGNORE INTO ai_quota_groups (id, daily_req_limit, daily_neuron_limit, daily_cost_limit_usd, note) VALUES
  ('openrouter-free', 950, 0, 0, 'OpenRouter :free pool: 1,000 requests/day (account past $10 lifetime); keep a margin'),
  ('workers-ai', 0, 3000, 0, 'Kaldreth share of the 10,000 Neurons/day Workers AI pool shared with Sunny'),
  ('nvidia-nim', 0, 0, 0, 'NVIDIA NIM free tier (credit based)'),
  ('groq-free', 0, 0, 0, 'Groq free tier'),
  ('gemini-free', 0, 0, 0, 'Gemini API free tier'),
  ('openrouter-paid', 0, 0, 0.25, 'Paid safety net micro-budget: $0.25 per UTC day, on top of the key monthly cap');

-- Retire old rows by re-purposing ids where sensible; final ordered chain below.
-- Endpoints are reused from existing rows so no endpoint literal is needed for existing vendors.
UPDATE ai_providers SET id='openrouter-free-nemotron' WHERE id='openrouter';

INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
SELECT 'workers-ai-gemma', 30, 1, 'workers_ai', endpoint, model, secret_env, 6000, 600, 400, NULL, datetime('now') FROM ai_providers WHERE id='workers-ai';
INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
SELECT 'openrouter-free-gemma31', 12, 1, 'openai_compat', endpoint, model, secret_env, 4000, 600, 400, NULL, datetime('now') FROM ai_providers WHERE id='openrouter-auto';
INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
SELECT 'openrouter-free-glm', 14, 1, 'openai_compat', endpoint, model, secret_env, 4000, 600, 400, NULL, datetime('now') FROM ai_providers WHERE id='openrouter-auto';
INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
SELECT 'openrouter-paid-glm-flash', 80, 1, 'openai_compat', endpoint, model, secret_env, 5000, 600, 400, NULL, datetime('now') FROM ai_providers WHERE id='openrouter-auto';
INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
SELECT 'openrouter-paid-gemini-lite', 85, 1, 'openai_compat', endpoint, model, secret_env, 5000, 600, 400, NULL, datetime('now') FROM ai_providers WHERE id='openrouter-auto';
-- Groq: endpoint/model are placeholders in config; parked until a GROQ_API_KEY Pages secret exists and the model id is confirmed.
INSERT OR IGNORE INTO ai_providers (id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json, updated_at)
VALUES ('groq', 50, 0, 'openai_compat', 'https://api.groq.com/openai/v1/chat/completions', 'set-when-key-added', 'GROQ_API_KEY', 4000, 600, 400, NULL, datetime('now'));

-- 1) OpenRouter :free (priority 10-19)
UPDATE ai_providers SET priority=10, enabled=1, tier='free', quota_group='openrouter-free', model='nvidia/nemotron-3.5-lightning:free',
  params_json='{"reasoning":{"enabled":false}}', timeout_ms=5000, cooldown_429_sec=90, max_tokens=320,
  note='Bake-off 12/24: 3/3 strict JSON, 0.7-3.8 s, good Planescape voice', updated_at=datetime('now') WHERE id='openrouter-free-nemotron';
UPDATE ai_providers SET priority=12, enabled=1, tier='free', quota_group='openrouter-free', model='google/gemma-4-31b-it:free',
  params_json='{"reasoning":{"enabled":false}}', timeout_ms=4000, cooldown_429_sec=120, max_tokens=320,
  note='Bake-off 12/24: upstream 429 (temporarily rate-limited); kept as fallback', updated_at=datetime('now') WHERE id='openrouter-free-gemma31';
UPDATE ai_providers SET priority=14, enabled=1, tier='free', quota_group='openrouter-free', model='z-ai/glm-5.3:free',
  params_json='{"reasoning":{"effort":"low"}}', timeout_ms=4000, cooldown_429_sec=120, max_tokens=320,
  note='Reasoning mandatory on this endpoint (enabled:false -> 400); low effort. Bake-off 12/24: upstream 429', updated_at=datetime('now') WHERE id='openrouter-free-glm';
UPDATE ai_providers SET priority=16, enabled=1, tier='free', quota_group='openrouter-free', model='openrouter/free',
  params_json='{"reasoning":{"enabled":false}}', timeout_ms=6000, cooldown_429_sec=90, max_tokens=320,
  note='Auto-routes across free models; bake-off 3/3 strict JSON', updated_at=datetime('now') WHERE id='openrouter-auto';

-- 2) Gemini free (priority 20): parked, prepaid credits depleted (HTTP 402 on every pinned Flash-Lite id, 12/24)
UPDATE ai_providers SET priority=20, enabled=0, tier='free', quota_group='gemini-free', model='gemini-2.5-flash-lite',
  params_json=NULL, timeout_ms=4500, max_tokens=320,
  note='Disabled 12/24: HTTP 402 prepayment credits depleted. Re-enable with UPDATE enabled=1 when credits/free tier return', updated_at=datetime('now') WHERE id='gemini';

-- 3) Workers AI free (priority 30-39), 3,000 Neurons/day group cap
UPDATE ai_providers SET priority=30, enabled=1, tier='free', quota_group='workers-ai', model='@cf/google/gemma-4-26b-a4b-it',
  params_json='{"chat_template_kwargs":{"enable_thinking":false}}', timeout_ms=6000, max_tokens=320,
  note='Thinking off: ~2.8 Neurons/call vs ~11 with hidden reasoning', updated_at=datetime('now') WHERE id='workers-ai-gemma';
UPDATE ai_providers SET priority=35, enabled=1, tier='free', quota_group='workers-ai', model='@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  params_json=NULL, timeout_ms=5000, max_tokens=320,
  note='Bake-off 3/3 strict JSON, 0.6-1.7 s, ~10-18 Neurons/call', updated_at=datetime('now') WHERE id='workers-ai';

-- 4) Groq free (priority 50): parked (no key yet)
UPDATE ai_providers SET priority=50, enabled=0, tier='free', quota_group='groq-free',
  note='Parked: no Groq key in the vault or Pages secrets as of 12/24', updated_at=datetime('now') WHERE id='groq';

-- 5) NVIDIA NIM free (priority 60-69)
UPDATE ai_providers SET priority=60, enabled=1, tier='free', quota_group='nvidia-nim', model='nvidia/nemotron-3.5-lightning-30b-a3b',
  params_json='{"chat_template_kwargs":{"enable_thinking":false}}', timeout_ms=6000, max_tokens=320,
  note='Bake-off: barks/rumors good; riddle sometimes malformed JSON (validator rejects -> next provider)', updated_at=datetime('now') WHERE id='nvidia-nim';
UPDATE ai_providers SET priority=65, enabled=0, tier='free', quota_group='nvidia-nim',
  note='Parked 12/24: 22-26 s latency and a 40 s timeout in bake-off', updated_at=datetime('now') WHERE id='nvidia-nim-alt';

-- 6) Paid micro-tier safety net (priority 80-89), only after every free row fails; $0.25/day group budget
UPDATE ai_providers SET priority=80, enabled=1, tier='paid_fallback', quota_group='openrouter-paid', model='z-ai/glm-5.3-flash',
  params_json='{"reasoning":{"effort":"low"}}', timeout_ms=5000, max_tokens=320, price_in_per_m=0.075, price_out_per_m=0.25,
  note='Reasoning mandatory (enabled:false -> 400); low effort gave 0 reasoning tokens in bake-off', updated_at=datetime('now') WHERE id='openrouter-paid-glm-flash';
UPDATE ai_providers SET priority=85, enabled=1, tier='paid_fallback', quota_group='openrouter-paid', model='google/gemini-2.5-flash-lite',
  params_json='{"reasoning":{"enabled":false}}', timeout_ms=5000, max_tokens=320, price_in_per_m=0.10, price_out_per_m=0.40,
  note='Bake-off 3/3 strict JSON, ~0.4-0.6 s, ~$0.00003-0.00007 per call', updated_at=datetime('now') WHERE id='openrouter-paid-gemini-lite';

INSERT OR IGNORE INTO ai_provider_state (provider_id) SELECT id FROM ai_providers;
-- Fresh breaker state for the new chain.
UPDATE OR REPLACE ai_provider_state SET provider_id='openrouter-free-nemotron' WHERE provider_id='openrouter';
DELETE FROM ai_provider_state WHERE provider_id NOT IN (SELECT id FROM ai_providers);
UPDATE ai_provider_state SET consecutive_failures=0, cooldown_until=NULL;
-- Old cache keys used a different layout; start clean so TTLs and pool keys are consistent.
DELETE FROM ai_cache;
