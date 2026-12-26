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
- `style`: legacy floor style, used only when `biome` is absent. New levels set the top-level `biome` instead (see Biome maps below).
- `bgColor`, `floorBase`, `floorAlt`, `floorAccent`, `wallTop`, `wallFace`, `wallTrim`: Hex colors for the 16-bit tile palette.
- `ambientTint`: Subtle translucent overlay (e.g. `"#120c2240"`).
- `rain`: `true` or `false`, plus `rainColor`.
- `lanternColor`, `lanternSecondary`, `lanterns`: Array of `[x, y]` coordinates where flickering lights glow.

### Biome maps: `biome`, `zones`, `props` and `atmosphere` (Maps 2-28)

Maps 2-28 are drawn by a layered, cached 16-bit terrain renderer (`public/assets/js/biome_art.js` + `biome_props.js`) instead of a flat grid. Everything is declarative JSON, so you never write drawing code. Map 1 keeps JJ's painted `backdrop` image (leave `biome` out of a level and it falls back to the old flat-tile look).

**Top-level fields**

| field | meaning |
|---|---|
| `biome` | One of `hive`, `tombs`, `mortuary`, `ragpickers`, `clerks`, `sewers`, `buried`, `githyanki`, `undersigil`, `xorn`, `bridge`, `deadnations`, `sanctum`. Picks the ground texture, palette, wall style and default weather. |
| `theme.wallStyle` | How solid blocks are drawn: `tenement` (roofs, windows, razorvine), `shanty` (corrugated iron, canvas patches), `crypt` (masonry, bone niches), `iron_furnace` (riveted iron, glowing vents), `marble_civic` (cream marble, pilasters, gold trim), `sewer_brick`, `astral_steel` (beveled steel, rune strips), `cavern_rock` (organic rock), `crystal_mine` (rock + timber struts + crystals), `parapet`, `necropolis` (teal banners, skulls), `obsidian_sanctum` (obsidian, gold, emerald), `sunken_tenement`. |
| `theme.ambientTint` / `theme.bgColor` | Colour wash and fallback background. Set `theme.rain` to `true` only for the `rain` atmosphere. |
| `atmosphere` | `{ "kind": "...", "color": "#rrggbb", "count": 60 }`. Kinds: `rain`, `dust`, `embers`, `soot`, `motes`, `bubbles`, `sparks`, `astral`, `spores`, `glints`, `mist`, `wisps`, `emerald`. |

**`map.walls`** are `[x1, y1, x2, y2]` rectangles. Add a fifth entry to change what the block *is* (collision is identical): `"canal"` / `"pool"` (animated water, impassable), `"chasm"` (abyss with rock rims and drifting mist), `"rift"` (astral void), `"pit"` (glowing crematory pit), `"parapet"`, `"junk"` (scrap heap), `"vine"` (razorvine thicket), `"hedge"` (marble planter hedge), `"rock"` (organic rock). Leave a gap in a canal or chasm and cover it with a `bridge` zone to make a crossing.

**`map.circles`** are solid round obstacles `{ x, y, rx, ry, kind }`. The `kind` selects a painted landmark, for example `fountain`, `cistern`, `stall`, `crate`, `barrel`, `pillar`, `column`, `bonecolumn`, `sarcophagus`, `coffin`, `furnace`, `slab`, `brazier`, `altar`, `bonfire`, `tent`, `shanty`, `junkheap`, `planter`, `statue`, `crystal`, `amethyst`, `goldore`, `quartz`, `minecart`, `mushroom`, `stalagmite`, `portal`, `heart` (Crystalline Heart), `plea_statue`, `stone_faces`, `founders_door`. Every kind is a painter in `biome_props.js`.

**`zones`** paint the ground (they never block movement): `{ "t": "road", "r": [x1,y1,x2,y2], "style": "plank" }` (styles: `darkcobble`, `sunkcobble`, `plank`, `marble`, `brick`, `plates`, `steel`, `obsidian`, `flag`), `rug` (`color`, `trim`), `plaza`, `inlay` (`x,y,r,color,points,squash`), `rune` (`x,y,r,color,points,squash`), `rails` (`r`), `conduit` and `ley` (`pts: [[x,y],...]`, `color`, `w`, `glow`), `patch` (`r`, `color`), and `bridge` (`r`, `dir: "h"|"v"`, `style: "wood"|"stone"`).

**`props`** are decoration: `{ "t": "lamp", "x": 400, "y": 360 }` with optional `color`, `rx`, `ry`, `s`, `w`. Light-giving props (lamp, brazier, bonfire, furnace, mushroom, crystal, portal, heart...) automatically cast a soft glow. Ground decals: `puddle`, `slime`, `vine`, `moss`, `glowmoss`, `bones`, `skulls`, `crack`, `ash`, `rubble`, `candles`, `grate`, `drain`, `ore`, `trapplate`, `glowrune`. Upright: `lamp`, `hanglamp`, `torchpost`, `brazier`, `soul_brazier`, `emerald_brazier`, `banner`, `bench`, `beam`, `cart`, `sluice`, `urn`, `signpost`, `mushroom`, `crystal`.

**Playable-layout rules (the validator enforces them):** keep every walkway at least ~64 px wide, never put an enemy, chest, pickup, door or boss inside a wall or circle, and make sure every one of them is reachable from `spawn`. `node scripts/validate_levels.mjs` walks the map exactly like the game does. `node scripts/apply_biomes.mjs` is the generator that produced Maps 2-28: edit a layout in its `LAYOUTS` table and re-run it to rebuild walls, props and entity placement together.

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


## Buff Consumables and the Quick-Action Bar

Kaldreth carries four quick items (slots 1-4, keys **1-4**, tap on mobile). They are **never used automatically**. Everything
the player picks up or buys goes into the saved inventory (`campaign.items`, plus `campaign.cloth` for bandages) and the player decides when to use it.

| Slot | Item id | Name | Effect |
|------|---------|------|--------|
| 1 | `bandage` | Bandage | Heals 2 hearts (also the **H** key) |
| 2 | `haste` | Quicksilver Tonic | +40% move speed and attack speed for 18 s |
| 3 | `might` | Giant's Might Elixir | +60% sword and companion damage for 20 s |
| 4 | `ward` | Stoneskin Salve | 3 ward hearts absorb damage first for 20 s |

All numbers live in `manifest.json` under `consumables` and `consumableRules` (stack limit, enemy drop chance, drop pools by map). Change them there,
not in JavaScript. A new buff only needs an entry in `consumables` plus an icon in `art2.js`.

Where items come from (all optional per level, all checked by the validator):

- **Chest drops:** `"chests": [{ "x": 300, "y": 400, "items": { "haste": 1, "might": 1 } }]` (1-9 of each).
- **Ground pickups:** `"supplies": [{ "x": 500, "y": 300, "item": "ward" }]` (no `item` means a bandage).
- **Tavern/camp shop:** add `"haste_tonic"`, `"might_elixir"` or `"stoneskin_salve"` to `tavern.stock`.
- **Enemy drops:** automatic, from `consumableRules`. Override per level with `"dropChance": 0.2` and `"dropPool": ["bandage", "haste"]`.

## Boss Maps and Cut-Scenes

Arc-ending maps can be a **boss map**. This is pure JSON, no JavaScript, and the campaign keeps exactly 28 maps. Add these fields to the level file:

```json
"isBossMap": true,
"cutscene": {
  "title": "Mother Husk",
  "subtitle": "Ancient Tomb: The Crystalline Heart",
  "source": "Journal, Oct 29",
  "backdrop": { "top": "#223a24", "bottom": "#050a05", "accent": "#9dff6a" },
  "lines": [
    { "speaker": "Journal", "who": "narrator", "text": "What happened in the session." },
    { "speaker": "Mother Husk", "who": "boss", "text": "What the boss says." },
    { "speaker": "Kaldreth", "who": "party", "text": "What the party answers." }
  ]
},
"boss": {
  "id": "husk", "name": "Mother Husk", "title": "Fallen Priestess of Emeril",
  "x": 1316, "y": 256, "hp": 84, "speed": 50, "power": 3, "r": 28, "color": "#9dff6a",
  "keep": 100, "xp": 640, "worth": 220,
  "phases": [
    { "from": 1, "attacks": [{ "kind": "volley", "count": 5 }, { "kind": "slam", "radius": 100 }] },
    { "from": 0.5, "banner": "She howls!", "speedMult": 1.2,
      "summon": { "type": "cultist", "name": "Ghoul", "count": 3, "hp": 4 },
      "attacks": [{ "kind": "nova", "count": 14 }, { "kind": "charge" }] }
  ],
  "rewards": { "coins": 220, "xp": 520, "items": { "haste": 2, "might": 2, "ward": 2 }, "trinket": "crystalline_shard" }
}
```

**Cut-scene rules:** 2-4 beats, each under 260 characters. `who` is `narrator` (journal text), `boss` or `party` (a companion's name shows their portrait). Space, Enter or a tap advances.
**Skip** or **Esc** jumps straight to the fight. The sting and the typewriter text are automatic.

**Boss rules:** `phases` go from `from: 1` down to lower hp fractions (0.5 = half hp). Each phase cycles its `attacks` in order. A phase change shows the
banner, gives a short invulnerability window and can summon minions (`summon`). A later phase **must** summon minions.
Every attack shows a red warning first (never shorter than 0.5 s). Attack kinds and their tunable fields:

| kind | Telegraph / effect | Fields (defaults) |
|------|--------------------|-------------------|
| `slam` | Red circle around the boss | `radius` 92, `windup` 1.0, `power` 3 |
| `charge` | Red lane, then a dash through it | `len` 270, `width` 34, `windup` .9, `dash` .45 |
| `volley` | Red cone, then a fan of bolts | `count` 3, `spread` .55, `speed` 175, `power` 2 |
| `nova` | Pulsing ring, then bolts in all directions | `count` 12, `speed` 150, `power` 2 |
| `pool` | Circles on the floor that become damaging goo | `count` 2, `radius` 46, `life` 6, `color` |
| `summon` | Sigil, then minions appear | `type`, `name`, `count` 2, `hp`, `max` 4 |
| `storm` | Lightning marks around the player | `count` 4, `radius` 38, `color` |
| `blink` | Boss vanishes and strikes where it lands | `radius` 66, `windup` .9 |

Set `"cloak": true` for a boss that is mostly invisible (it shows when it attacks or is hit). The boss sprite is `boss_<id>` in `art2.js` (`bossDefs`):
reuse an existing id or add a new drawing there. Remove stand-in enemies for the boss from `enemies` and list the map in `manifest.bossMaps`.
Pick a spawn point at least 400 px from the player spawn, away from the door and chests (the validator checks reachability).

**Current boss maps:** 4 Terista (Apr 1), 6 Necromancer of Gristral (Mar 5), 10 Warehouse Ooze (May 6 and 21), 12 Sewer Otyugh (Apr 9 and Jul 2),
16 Red Slaad (Jul 2-23), 20 Hezrou (Aug 19), 24 Invisible Stalker (Sep 2), 28 Mother Husk (Oct 29, dramatized).
