# Level Authoring Guide (For JJ & ChatGPT)

You do **not** need to edit any JavaScript or CSS to add new levels to *Kaldreth's Big Adventure*!

Every level lives in its own JSON file inside `public/assets/levels/`. The game engine reads `public/assets/levels/manifest.json` to find the levels, companions, enemies, and tavern items.

---

## Quick Start: Creating a New Level with ChatGPT

1. Open `public/assets/levels/TEMPLATE.level.json` and copy its contents.
2. Paste this guide and `TEMPLATE.level.json` into your ChatGPT session, along with your D&D session notes for the new area.
3. Ask ChatGPT:
   > "Using the Kaldreth level format and TEMPLATE.level.json, create a new level JSON file called `05-dead-nations.json` based on this session story. Keep all spawn, enemy, chest, and bandage coordinates inside `map.bounds` and outside `map.walls` and `map.circles`."
4. Save the new file into `public/assets/levels/05-dead-nations.json`.
5. Add one line for it inside the `"levels"` array in `public/assets/levels/manifest.json`:
   ```json
   { "id": "05-dead-nations", "order": 5, "title": "The Dead Nations", "file": "/assets/levels/05-dead-nations.json" }
   ```

That's it! Reload the game and the new level will appear automatically in sequence.

---

## Level File Fields Explained

| Field | What it does |
|---|---|
| `id` | Unique slug matching the filename (e.g. `"05-dead-nations"`). |
| `order` | Level number (`1`, `2`, `3`, `4`, `5`...). |
| `region` | Small uppercase header shown on entry (e.g. `"UNDERSIGIL · DEAD NATIONS"`). |
| `title` | Main level title (e.g. `"The Dead Nations"`). |
| `subtitle` | Short one-line description. |
| `introText` | Short story setup shown before/around the level. |
| `winTitle` / `winStory` | Heading and story text when all enemies are defeated and all chests are opened. |
| `loseTitle` / `loseStory` | Heading and tip when Kaldreth falls. |
| `clearBonusXp` | Bonus XP awarded when clearing the level (e.g. `50` for Level 1, `80` for Level 2, `110` for Level 3, `150` for Level 4). |
| `recruitsCompanion` | Companion `id` unlocked upon clearing this level (e.g. `"kaedryn"`, `"dargath"`, `"thorne"`, `"cog"`, or `null`). |
| `tavern` | Optional tavern unlocked on/after this level, or `null`. Includes `id`, `name`, `keeper`, `flavor`, and `stock` (array of item IDs from `manifest.json`). |

### `theme` (Look, Palette & Lighting)

- `backdrop`: Path to a 1536×1024 PNG (like `"/assets/img/hive-ward.png"`), **or `null`** to let the engine draw crisp 16-bit tiled stone/slate/sewer floors and beveled walls automatically using your colors!
- `style`: `"tombs"`, `"mortuary"`, or `"sewers"` (used when `backdrop` is `null`).
- `bgColor`, `floorBase`, `floorAlt`, `floorAccent`, `wallTop`, `wallFace`, `wallTrim`: Hex colors for the 16-bit tile palette.
- `ambientTint`: Subtle translucent overlay (e.g. `"#120c2240"`).
- `rain`: `true` or `false`, plus `rainColor`.
- `lanternColor`, `lanternSecondary`, `lanterns`: Array of `[x, y]` coordinates where warm flickering lights glow.

### `map` (1536 × 1024 Coordinates)

- `bounds`: `[left, top, right, bottom]` playable area (e.g. `[96, 128, 1440, 896]`).
- `spawn`: `{ "x": 200, "y": 512 }` where Kaldreth (and active companions) start.
- `walls`: Array of solid rectangles `[x1, y1, x2, y2]`.
- `circles`: Array of round obstacles `{ "x", "y", "rx", "ry", "kind" }` where `kind` can be `"fountain"`, `"pillar"`, `"brazier"`, `"altar"`, or `"cistern"`.

### `enemies`, `chests`, and `supplies`

- `enemies`: Array of `{ "type": "<archetype>", "x": 500, "y": 400 }`.
  - Built-in archetypes in `manifest.json`:
    - **Hive Ward:** `tough`, `rat`, `imp`
    - **Belgroth Tombs:** `shadow`, `vargouille`, `cultist`
    - **The Mortuary:** `dustman`, `bone`, `fiend`
    - **Sigil Sewers:** `ooze`, `wererat`, `planar_imp`
  - You can also override any stat on a single enemy (e.g. `"name": "Gristral's Necromancer", "hp": 6, "xp": 50`) right inside the enemy entry!
- `chests`: Array of `{ "x": 220, "y": 220, "gold": 25, "xp": 20, "trinket": "silverite_shard" }` (`trinket` is optional; players sell trinkets at taverns for coins).
- `supplies`: Array of `{ "x": 450, "y": 520 }` ground bandage pickups.

---

## Adding Future Companions (e.g., Ocosc & One of Many)

To add **Ocosc** (Level 5) or **One of Many** (Level 6):
1. Add a new companion entry to `"companions"` in `public/assets/levels/manifest.json` (copy one of the 4 existing companions and pick a `role`: `"ranged"`, `"melee"`, `"support"`, or `"fixer"`).
2. Add an optional companion upgrade manual to `"shopCatalog"` in `manifest.json`.
3. Set `"recruitsCompanion": "ocosc"` (or `"one-of-many"`) in that level's JSON file.
