# Kaldreth's Big Adventure — Collaboration Guide (JJ & Dave)

Welcome! This file is our shared handoff log so both JJ's ChatGPT and Dave stay aligned on the modular build of **Kaldreth's Big Adventure**.

- **Collaborative fork:** `https://github.com/chf3198/kaldretth-s-big-adventure-`
- **Active branch:** `cloudflare-oauth-saves`
- **Live preview:** `https://kaldreth-preview.pages.dev`
- **Running Dev Chat (pinned Issue):** `https://github.com/chf3198/kaldretth-s-big-adventure-/issues/2`

## Guiding Principle
Preserve JJ's antique, low-res pixel-art aesthetic and gameplay vision while keeping the codebase modular so new campaign-journal levels, bosses, companions, and artwork drop in cleanly without giant monolithic HTML diffs.

## Where Everything Lives
- `public/assets/levels/01-hive-ward-1.json` … `28-ancient-tomb-2.json` — Declarative JSON level & boss definitions (validated with `node scripts/validate_levels.mjs`).
- `public/assets/js/jj_art.js` — JJ's custom canvas & pixel-art module (Rat King, Old Well arena, brass door & braziers, double-ended lance, healing rats, Crown of Whispers, Brass Portal Key).
- `public/assets/img/` — Cover art (`cover.png`), map backgrounds (`hive-ward.png`), and JJ's custom portraits (`jj-rat-king.webp`, `jj-dargath-portrait.webp`).
- `public/assets/js/` — Core modular engine (`scene.js`, `ward.js`, `levels.js`, `biome_art.js`, `biome_props.js`, `ai.js`, `cloud.js`).
- `functions/` — Cloudflare Pages Functions (Google/email auth, D1 cloud saves, XP leaderboard, free multi-provider AI failover).

## How to Collaborate
1. **Quick chat & ideas:** Post in the pinned [Dev Chat Issue #2](https://github.com/chf3198/kaldretth-s-big-adventure-/issues/2), or open a new Issue for a specific level, boss, or art piece.
2. **Code, levels & artwork:** Open a Pull Request targeting `cloudflare-oauth-saves` with modular files (a level JSON under `public/assets/levels/`, art assets under `public/assets/img/` or `public/assets/js/jj_art.js`, or dialogue/mechanic specs) instead of a single monolithic HTML file.
3. **Keep this log updated:** Add a short dated note below whenever a major batch lands.

## Handoff Log
- **2026-12-22 (Dave, commit `c6cc7ec`):** Incorporated JJ's `a0f77e6` update — Map 1 gold route, East/West gates, Dar'gath's double-ended lance + Lance Interrupt, lit brass door between braziers, Level 2 **Rat King at the Old Well** boss fight & custom portraits/art, **Crown of Whispers** (halves psychic damage, persisted in cloud saves), and **Brass Portal Key** (*"Meet at the Mortuary's back gate at the third bell"* tied into Map 7). All 28 maps pass `node scripts/validate_levels.mjs`. Open items: awaiting JJ's updated cover art if he wants to swap `public/assets/img/cover.png`, and whether to swap his new 3-street Hive Ward background onto Map 1.
