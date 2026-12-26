# Kaldreth AI backend: handoff guide

Free, config-driven AI failover for the retro in-game features. Nothing vendor-changeable (model ids, endpoints,
timeouts, cooldowns, limits) lives in code: it is all in D1 and can be changed with an `UPDATE`, no redeploy.

## Request path
`POST /api/ai` { kind, ctx } -> (1) D1 `ai_cache` hit (0 tokens, ~10-70 ms) -> (2) per-client throttle ->
(3) providers in `ai_providers.priority` order with a circuit breaker -> (4) strict JSON validation + balance clamps ->
(5) cache write. If anything fails the response is still `ok:true, source:"offline"` from the bundled deck.
Response: `{ ok, source: "cache"|"live"|"offline", provider, data }`. Kinds: bark, tavern_chat (rumor|ask), boss_taunt,
riddle, bounty, relic_lore. Body flag `simulateOffline:true` forces the offline deck (for testing).

`GET /api/ai/status`: provider readiness, circuit state, totals, cache size, and `needsAttention` (bad key, no
credits, retired model) with no secrets.

## D1 tables (migration 0004)
- `ai_providers`: id, priority, enabled, kind (`workers_ai` | `openai_compat`), endpoint, model, secret_env (NAME of the Pages
  secret/binding), timeout_ms, cooldown_sec, max_tokens, params_json (extra request fields, e.g. disable reasoning).
- `ai_provider_state`: circuit breaker. 429 / 5xx / timeout / network -> cooldown_sec; 401/402/403 -> ai_config.auth_cooldown_sec;
  unusable output -> cooldown after ai_config.invalid_trip_after consecutive misses.
- `ai_cache`: non-personalized outputs (barks, taunts, rumors, riddles, bounty flavour, relic lore). TTL = ai_config.cache_ttl_sec.
- `ai_config`: deadline_ms, cache_ttl_sec, auth_cooldown_sec, invalid_trip_after, window_sec, live_limit_per_window,
  ask_limit_per_window, max_input_chars.

Seeded order: workers-ai -> gemini -> openrouter (gemma :free) -> openrouter-auto (openrouter/free) -> nvidia-nim -> nvidia-nim-alt.

### Swap or retire a model (no deploy)
```sql
UPDATE ai_providers SET model='<new-model-id>', updated_at=datetime('now') WHERE id='openrouter';
UPDATE ai_providers SET enabled=0 WHERE id='gemini';          -- park a provider
INSERT INTO ai_providers (id,priority,enabled,kind,endpoint,model,secret_env,timeout_ms,cooldown_sec,max_tokens,params_json,updated_at)
 VALUES ('new-one',25,1,'openai_compat','https://.../v1/chat/completions','model','NEW_SECRET_NAME',4500,600,400,NULL,datetime('now'));
DELETE FROM ai_cache WHERE kind='riddle';                     -- drop cached output after a prompt/quality change
```
Secrets are Pages secrets (`wrangler pages secret put NAME --project-name kaldreth-preview`, Pages API token). Workers AI uses the
`ai` binding in wrangler.jsonc (binding name AI). Check `/api/ai/status` after any change.

## Balance and safety
The model writes flavour text only. Targets and rewards are computed in `functions/_lib/ai_fallback.ts` (and mirrored in
`public/assets/js/ai_offline.js`) from the map order; the client re-clamps. Riddles/bounties are one per map (persisted in
`campaign.ai`, validated in `validate.ts`, old saves have none). Player questions: 160 chars, control chars and URLs stripped,
prompt-injection phrases get an in-character offline deflection, 12 asks and 40 live calls per client per 10 minutes.

## Offline deck
Single source: `functions/_lib/offline_deck.json`. After editing run `node scripts/build_offline_deck.mjs` to regenerate
`public/assets/js/ai_offline.js` (client mirror: instant lines, used whenever the network/API fails).

## Client
`public/assets/js/ai.js`: barks (max 1 per ~28 s, 12 s for boss events), boss taunt spliced into the cut-scene (instant offline line,
swapped for the live one if it arrives first), Talk/Rumors, Planar Riddle, Bounty Board (HUD chip, progress counts only on its map),
relic lore (on pickup and on Sell Loot rows, cached per device). Client breaker: 3 failed requests mute the API for 60 s.
