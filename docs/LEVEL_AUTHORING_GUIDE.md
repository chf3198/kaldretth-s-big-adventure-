# Level Authoring Guide (For JJ & ChatGPT)

You do **not** need to edit any JavaScript or CSS to add new levels to *Kaldreth's Big Adventure*!

Every level lives in its own JSON file inside `public/assets/levels/`. The game engine reads `public/assets/levels/manifest.json` to find the levels, companions, enemies, and tavern items.

The campaign currently has **28 maps**:

| Maps | Area | Companion recruited |
|---|---|---|
| 1-4 | Hive Ward | 1 Kaedryn, 2 Dar'gath, 3 Thorne, 4 Cog & SecUnit |
| 5-6 | Belgroth Tombs | - |
| 7-8 | The Mortuary | 8 Ocosc |
| 9-10 | Rag Picker's Square | - |
| 11-12 | Clerk's Ward & Sigil Sewers | - |
| 13-16 | Buried Village & Githyanki Hideout | 16 One of Many |
| 17-28 | Undersigil, Xorn Mine, Dead Nations, Ancient Tomb | - (2nd companion slot can be earned here) |

---

## Quick Start: Creating a New Level with ChatGPT

1. Open `public/assets/levels/TEMPLATE.level.json` and copy its contents.
2. Paste this guide, `TEMPLATE.level.json`, and one existing level file (for example `17-undersigil-1.json`) into your ChatGPT session, along with your D&D session notes for the new area.
3. Ask ChatGPT:
   > "Using the Kaldreth level format and TEMPLATE.level.json, create a new level JSON file called `29-new-area.json` based on this session story. Keep all spawn, enemy, chest, bandage, and door coordinates inside `map.bounds` and outside `map.walls` and `map.circles`."
4. Save the new file into `public/assets/levels/29-new-area.json`.
5. Add one line for it inside the `"levels"` array in `public/assets/levels/manifest.json`:
   ```json
   { "id": "29-new-area", "order": 29, "title": "New Area", "file": "/assets/levels/29-new-area.json" }
   ```
6. Check your work: run `node scripts/validate_levels.mjs`. It reports any spawn, enemy, chest, bandage, or door that sits in a wall or cannot be reached. (If you add maps, update the expected map count and file list in that script.)

That's it! Reload the game and the new level appears automatically in sequence.

---

## Level File Fields Explained

| Field | What it does |
|---|---|
| `id` | Unique slug matching the filename (e.g. `"29-new-area"`). |
| `order` | Map number (`1` ... `28`, `29`...). |
| `region` | Small uppercase header shown on entry (e.g. `"UNDERSIGIL"`). |
| `title` | Main level title (e.g. `"Undersigil: The Plea Statue"`). |
| `subtitle` | Short one-line description. |
| `introText` | Short story setup for the level. |
| `winTitle` / `winStory` | Heading and story text when all enemies are defeated and all chests are opened. |
| `loseTitle` / `loseStory` | Heading and tip when Kaldreth falls. |
| `clearBonusXp` | Bonus XP awarded when clearing the level. |
| `recruitsCompanion` | Companion `id` who joins after clearing this level, or `null`. |
| `door` | In-map tavern or camp entrance: `{ "x", "y", "kind": "tavern" or "camp", "label" }`. Use `null` for maps with no door (maps 1-2). |
| `tavern` | The tavern or camp behind the door: `id`, `name` (same as the door label), `kind`, `keeper`, `flavor`, and `stock` (item IDs from `manifest.json`). |

### How doors, companions and slots work

- From map 3 on, each map has a door to a tavern or camp. Kaldreth can step in only while **not in combat**. Visiting pauses the map; leaving returns to the exact same map with kills, chests, health and position unchanged.
- Only **one** companion fights alongside Kaldreth until the 2nd slot is earned. The tavern/camp companion list lets the player swap which companion comes along.
- The **2nd companion slot** is earned only on maps 17 and later: after a short random delay, either a timed rare opponent (Gristral's Emissary) or a hidden Planar Reliquary appears, with a map-wide chime. Defeat or open it before it vanishes to unlock the slot. If missed, it can appear again on later maps or replays. Settings live in `slotChallenge` in `manifest.json`.

### `theme` (Look, Palette & Lighting)

- `backdrop`: Path to a 1536×1024 PNG (like `"/assets/img/hive-ward.png"`), **or `null`** to let the engine draw crisp 16-bit tiled floors and beveled walls automatically using your colors.
- `style`: floor texture style, e.g. `"hive"`, `"tombs"`, `"mortuary"`, `"sewers"`, `"cavern"`, `"mine"`, `"dead"`, `"ancient"`.
- `bgColor`, `floorBase`, `floorAlt`, `floorAccent`, `wallTop`, `wallFace`, `wallTrim`: Hex colors for the 16-bit tile palette.
- `ambientTint`: Subtle translucent overlay (e.g. `"#120c2240"`).
- `rain`: `true` or `false`, plus `rainColor`.
- `lanternColor`, `lanternSecondary`, `lanterns`: Array of `[x, y]` coordinates where flickering lights glow.

### `map` (1536 × 1024 Coordinates)

- `bounds`: `[left, top, right, bottom]` playable area (e.g. `[96, 128, 1440, 896]`).
- `spawn`: `{ "x": 180, "y": 512 }` where Kaldreth (and active companions) start.
- `walls`: Array of solid rectangles `[x1, y1, x2, y2]`.
- `circles`: Array of round obstacles `{ "x", "y", "rx", "ry", "kind" }` where `kind` can be `"fountain"`, `"pillar"`, `"brazier"`, `"altar"`, or `"cistern"`.

### `enemies`, `chests`, and `supplies`

- `enemies`: Array of `{ "type": "<archetype>", "x": 500, "y": 400 }`.
  - Built-in archetypes in `manifest.json`: `tough`, `rat`, `imp`, `shadow`, `vargouille`, `cultist`, `dustman`, `bone`, `fiend`, `ooze`, `wererat`, `planar_imp`.
  - Give a journal creature its own name and stats right inside the enemy entry, e.g. `{ "type": "fiend", "name": "Hezrou", "hp": 12, "xp": 120, "x": 900, "y": 500 }`. You can also change `style` (`"melee"`, `"ranged"`, `"swarm"`).
- `chests`: Array of `{ "x": 220, "y": 220, "gold": 25, "xp": 20, "trinket": "silverite_shard" }` (`trinket` is optional; players sell trinkets at taverns for coins).
- `supplies`: Array of `{ "x": 450, "y": 520 }` ground bandage pickups.

---

## Companions

The six companions, in journal order: `kaedryn`, `dargath`, `thorne`, `cog`, `ocosc`, `one-of-many`.

To add another companion:
1. Add a new entry to `"companions"` in `manifest.json` (copy an existing one and pick a `role`: `"ranged"`, `"melee"`, `"support"`, `"fixer"`, `"earth"`, or `"druid"`).
2. Draw its 16-bit sprite in `public/assets/js/art.js` (see the `makeCompanion` calls). This is the only step that touches code.
3. Add an optional companion upgrade item to `"shopCatalog"`.
4. Set `"recruitsCompanion"` in the level where the companion joins.
