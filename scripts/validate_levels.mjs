#!/usr/bin/env node
// Geometry & schema validator for every Kaldreth level file.
// Uses the same collision rule as blocked() in public/assets/js/ward.js.
// Run: node scripts/validate_levels.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'assets', 'levels');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const errors = [];
const notes = [];
const err = (m) => errors.push(m);

function blocked(map, x, y, r = 0) {
  const b = map.bounds;
  if (x < b[0] + r || x > b[2] - r || y < b[1] + r || y > b[3] - r) return true;
  for (const c of map.circles || []) {
    if (((x - c.x) / (c.rx + r)) ** 2 + ((y - c.y) / (c.ry + r)) ** 2 < 1) return true;
  }
  for (const a of map.walls || []) {
    if (x > a[0] - r && x < a[2] + r && y > a[1] - r && y < a[3] + r) return true;
  }
  return false;
}

function reachableSet(map, spawn) {
  const step = 8, seen = new Set(), q = [[Math.round(spawn.x), Math.round(spawn.y)]];
  seen.add(q[0].join(','));
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || blocked(map, nx, ny, 12)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return [...seen].map((k) => k.split(',').map(Number));
}
const isReach = (seen, x, y, tol) => seen.some(([sx, sy]) => Math.hypot(sx - x, sy - y) <= tol);

const companions = new Set((manifest.companions || []).map((c) => c.id));
const arche = manifest.enemyArchetypes || {};
const trinkets = manifest.trinkets || {};
const shop = manifest.shopCatalog || {};
const consumables = manifest.consumables || {};
const bossMapList = manifest.bossMaps || [];
const BOSS_KINDS = ['slam', 'charge', 'volley', 'nova', 'pool', 'summon', 'storm', 'blink', 'blast', 'brood'];
const artText = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'art2.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'art.js'), 'utf8');
const bossSpriteIds = new Set(Object.keys(eval('(' + (artText.match(/const bossDefs=(\{[^}]*\})/) || ['', '{}'])[1].replace(/\[[^\]]*\]/g, '0') + ')')));
const hexColor = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const files = fs.readdirSync(DIR).filter((f) => /^\d\d-.*\.json$/.test(f)).sort();

if (manifest.levels.length !== 28) err('manifest lists ' + manifest.levels.length + ' levels, expected 28');
if (files.length !== 28) err('found ' + files.length + ' level files, expected 28');
if (manifest.autoSecondSlotPartyLevel !== undefined) err('manifest still has autoSecondSlotPartyLevel (early slot unlock must be removed)');
if (shop.extra_slot) err('shopCatalog still sells extra_slot (Party Charter)');
if (companions.size !== 6) err('expected 6 companions, found ' + companions.size);

// Curtis's companion order and door rules
const expectedRecruit = { 1: 'kaedryn', 2: 'dargath', 3: 'thorne', 4: 'cog', 8: 'ocosc', 16: 'one-of-many' };
const expectedFiles = ['01-hive-ward-1','02-hive-ward-2','03-hive-ward-3','04-hive-ward-4','05-belgroth-tombs-1','06-belgroth-tombs-2',
 '07-mortuary-1','08-mortuary-2','09-rag-pickers-1','10-rag-pickers-2','11-clerks-ward','12-sigil-sewers','13-buried-village-1',
 '14-buried-village-2','15-githyanki-hideout-1','16-githyanki-hideout-2','17-undersigil-1','18-undersigil-2','19-undersigil-3',
 '20-undersigil-4','21-xorn-mine-1','22-xorn-mine-2','23-trapped-bridge-1','24-trapped-bridge-2','25-dead-nations-1',
 '26-dead-nations-2','27-ancient-tomb-1','28-ancient-tomb-2'];

const BIOME_IDS = ['hive', 'tombs', 'mortuary', 'ragpickers', 'clerks', 'sewers', 'buried', 'githyanki', 'undersigil', 'xorn', 'bridge', 'deadnations', 'sanctum'];
const WALL_KINDS = ['canal', 'pool', 'chasm', 'pit', 'rift', 'parapet', 'junk', 'vine', 'hedge', 'rock'];
const ATMOS_KINDS = ['rain', 'dust', 'embers', 'soot', 'motes', 'bubbles', 'sparks', 'astral', 'spores', 'glints', 'mist', 'wisps', 'emerald'];
const WALL_STYLES = ['tenement', 'shanty', 'crypt', 'iron_furnace', 'marble_civic', 'sewer_brick', 'astral_steel', 'cavern_rock', 'crystal_mine', 'parapet', 'necropolis', 'obsidian_sanctum', 'sunken_tenement'];
const propSrc = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'biome_props.js'), 'utf8');
const artSrc = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'biome_art.js'), 'utf8');
const PROP_TYPES = new Set([...propSrc.matchAll(/\bP\.(\w+)\s*=/g)].map((m) => m[1]));
const ZONE_TYPES = new Set([...artSrc.matchAll(/\bZONE\.(\w+)\s*=/g)].map((m) => m[1]));
function biomeCheck(lv, tag) {
  if (!BIOME_IDS.includes(lv.biome)) err(tag + ': biome "' + lv.biome + '" is not one of ' + BIOME_IDS.join(', '));
  const th = lv.theme || {};
  if (!WALL_STYLES.includes(th.wallStyle)) err(tag + ': theme.wallStyle "' + th.wallStyle + '" unknown');
  if (!lv.atmosphere || !ATMOS_KINDS.includes(lv.atmosphere.kind)) err(tag + ': atmosphere.kind missing or unknown');
  for (const w of lv.map.walls) if (w.length > 4 && !WALL_KINDS.includes(w[4])) err(tag + ': wall kind "' + w[4] + '" unknown');
  for (const c of lv.map.circles) if (!PROP_TYPES.has(c.kind)) err(tag + ': circle kind "' + c.kind + '" has no painter in biome_props.js');
  for (const z of lv.zones || []) if (!ZONE_TYPES.has(z.t)) err(tag + ': zone type "' + z.t + '" unknown');
  for (const p of lv.props || []) {
    if (!PROP_TYPES.has(p.t)) err(tag + ': prop type "' + p.t + '" has no painter in biome_props.js');
    if (typeof p.x !== 'number' || typeof p.y !== 'number' || p.x < 0 || p.y < 0 || p.x > 1536 || p.y > 1024) err(tag + ': prop ' + p.t + ' off the map');
  }
  if (!(lv.props || []).length) err(tag + ': biome map needs decorative props');
}
const layouts = new Map(), palettes = new Map();
let recruitedSoFar = [];
const rows = [];

manifest.levels.forEach((entry, i) => {
  const order = i + 1;
  const file = path.basename(entry.file);
  if (entry.order !== order) err('manifest entry ' + entry.id + ' has order ' + entry.order + ', expected ' + order);
  if (file !== expectedFiles[i] + '.json') err('manifest position ' + order + ' is ' + file + ', expected ' + expectedFiles[i] + '.json');
  if (!fs.existsSync(path.join(DIR, file))) { err('missing file ' + file); return; }
  const lv = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
  const tag = file;
  if (lv.order !== order) err(tag + ': order ' + lv.order + ' != ' + order);
  if (lv.id !== entry.id) err(tag + ': id ' + lv.id + ' != manifest id ' + entry.id);
  const map = lv.map;
  if (!map || !Array.isArray(map.bounds) || !map.spawn) { err(tag + ': missing map/bounds/spawn'); return; }

  const checkPoint = (kind, p, r, reachTol) => {
    if (typeof p.x !== 'number' || typeof p.y !== 'number') { err(tag + ': ' + kind + ' missing x/y'); return; }
    if (blocked(map, p.x, p.y, r)) err(tag + ': ' + kind + ' at (' + p.x + ',' + p.y + ') is inside a wall/obstacle or out of bounds');
  };
  checkPoint('spawn', map.spawn, 12);
  if (blocked(map, map.spawn.x, map.spawn.y, 12)) return;
  const seen = reachableSet(map, map.spawn);
  const reach = (kind, p, tol) => { if (!isReach(seen, p.x, p.y, tol)) err(tag + ': ' + kind + ' at (' + p.x + ',' + p.y + ') cannot be reached from spawn'); };

  (lv.enemies || []).forEach((e, j) => {
    checkPoint('enemy#' + j, e, e.r ?? (arche[e.type] && arche[e.type].r) ?? 12);
    reach('enemy#' + j, e, 30);
    if (!arche[e.type]) err(tag + ': enemy#' + j + ' unknown type ' + e.type);
  });
  (lv.chests || []).forEach((c, j) => {
    checkPoint('chest#' + j, c, 14); reach('chest#' + j, c, 60);
    if (c.trinket && !trinkets[c.trinket]) err(tag + ': chest#' + j + ' unknown trinket ' + c.trinket);
  });
  (lv.supplies || []).forEach((s, j) => { checkPoint('bandage#' + j, s, 10); reach('bandage#' + j, s, 30); });
  (lv.chests || []).forEach((c, j) => { for (const [id, n] of Object.entries(c.items || {})) { if (!consumables[id]) err(tag + ': chest#' + j + ' unknown item ' + id); if (!Number.isInteger(n) || n < 1 || n > 9) err(tag + ': chest#' + j + ' item count for ' + id + ' must be 1-9'); } });
  (lv.supplies || []).forEach((sp, j) => { if (sp.item && !consumables[sp.item]) err(tag + ': pickup#' + j + ' unknown item ' + sp.item); });
  if (lv.isBossMap) {
    const b = lv.boss, cs = lv.cutscene;
    if (!bossMapList.includes(order)) err(tag + ': isBossMap but order missing from manifest.bossMaps');
    if (!b || !b.id || !b.name) err(tag + ': boss needs id and name');
    else {
      if (!bossSpriteIds.has(b.sprite ? b.sprite.replace(/^boss_/, '') : b.id)) err(tag + ': no boss sprite for ' + (b.sprite || b.id) + ' (add it to art2.js bossDefs)');
      if (!(b.hp >= 10 && b.hp <= 300)) err(tag + ': boss.hp must be 10-300');
      if (!b.title) err(tag + ': boss.title missing');
      if (!hexColor(b.color)) err(tag + ': boss.color must be #rrggbb');
      checkPoint('boss', b, (b.r ?? 26) + 6); reach('boss', b, 40);
      if (Math.hypot(b.x - map.spawn.x, b.y - map.spawn.y) < 400) err(tag + ': boss spawns too close to the player');
      for (const [kind, o] of [['door', lv.door], ...(lv.chests || []).map((c, j) => ['chest#' + j, c])]) if (o && Math.hypot(b.x - o.x, b.y - o.y) < 90) err(tag + ': boss overlaps ' + kind);
      if (!Array.isArray(b.phases) || !b.phases.length) err(tag + ': boss.phases needs at least one phase');
      else {
        let prev = 2;
        b.phases.forEach((ph, k) => {
          if (k === 0 && ph.from !== 1) err(tag + ': first boss phase must start at from:1');
          if (!(ph.from < prev)) err(tag + ': boss phase#' + k + ' "from" must fall strictly (1, then lower fractions)');
          prev = ph.from;
          if (!Array.isArray(ph.attacks) || !ph.attacks.length) err(tag + ': boss phase#' + k + ' needs attacks');
          for (const at of ph.attacks || []) {
            if (!BOSS_KINDS.includes(at.kind)) err(tag + ': boss phase#' + k + ' unknown attack kind ' + at.kind);
            if (at.windup !== undefined && !(at.windup >= 0.5)) err(tag + ': attack windup under 0.5s gives no telegraph');
            if (at.kind === 'summon' && !arche[at.type || 'tough']) err(tag + ': summon attack unknown type ' + at.type);
          }
          if (ph.summon && !arche[ph.summon.type || 'tough']) err(tag + ': phase summon unknown type ' + ph.summon.type);
        });
        if (b.phases.length < 2) err(tag + ': boss needs a phase change (at 50% summons minions)');
        else if (!b.phases.slice(1).some((ph) => ph.summon)) err(tag + ': a later boss phase must summon minions');
      }
      const rw = b.rewards || {};
      if (!(rw.coins > 0) || !(rw.xp > 0)) err(tag + ': boss.rewards needs coins and xp');
      for (const id of Object.keys(rw.items || {})) if (!consumables[id]) err(tag + ': boss reward unknown item ' + id);
      if (!rw.trinket || !trinkets[rw.trinket]) err(tag + ': boss.rewards.trinket must be a manifest trinket');
    }
    if (!cs || !cs.title || !cs.subtitle) err(tag + ': cutscene needs title and subtitle');
    else {
      if (!cs.backdrop || !hexColor(cs.backdrop.top) || !hexColor(cs.backdrop.bottom) || !hexColor(cs.backdrop.accent)) err(tag + ': cutscene.backdrop needs top, bottom and accent #rrggbb');
      if (!Array.isArray(cs.lines) || cs.lines.length < 2 || cs.lines.length > 4) err(tag + ': cutscene.lines needs 2-4 beats');
      for (const l of cs.lines || []) {
        if (!l.speaker || !l.text) err(tag + ': cutscene line needs speaker and text');
        if (!['narrator', 'boss', 'party'].includes(l.who)) err(tag + ': cutscene line.who must be narrator, boss or party');
        if ((l.text || '').length > 260) err(tag + ': cutscene line too long (max 260 chars)');
      }
    }
  } else if (lv.boss || lv.cutscene) err(tag + ': boss/cutscene present without isBossMap:true');
  if (!(lv.enemies || []).length) err(tag + ': no enemies');
  if (!(lv.chests || []).length) err(tag + ': no chests');

  // doors
  if (order <= 2) {
    if (lv.door) err(tag + ': maps 1-2 must not have a tavern/camp door');
  } else {
    const d = lv.door;
    if (!d) err(tag + ': maps 3-28 need an in-map door');
    else {
      if (!['tavern', 'camp'].includes(d.kind)) err(tag + ': door.kind must be tavern or camp');
      if (!d.label) err(tag + ': door.label missing');
      checkPoint('door', d, 22); reach('door', d, 40);
      if (Math.hypot(d.x - map.spawn.x, d.y - map.spawn.y) < 120) err(tag + ': door too close to spawn');
      for (const e of lv.enemies || []) if (Math.hypot(d.x - e.x, d.y - e.y) < 60) err(tag + ': enemy sits on the door');
      if (!lv.tavern || !lv.tavern.name) err(tag + ': door needs a tavern/camp definition');
      else {
        if (lv.tavern.name !== d.label) err(tag + ': door.label and tavern.name differ');
        for (const s of lv.tavern.stock || []) {
          if (!shop[s]) err(tag + ': tavern stock unknown item ' + s);
          if (s === 'extra_slot') err(tag + ': tavern sells the Party Charter');
        }
      }
    }
  }

  const want = expectedRecruit[order] ?? null;
  if ((lv.recruitsCompanion ?? null) !== want) err(tag + ': recruitsCompanion ' + lv.recruitsCompanion + ', expected ' + want);
  if (lv.recruitsCompanion) {
    if (!companions.has(lv.recruitsCompanion)) err(tag + ': unknown companion ' + lv.recruitsCompanion);
    recruitedSoFar.push(lv.recruitsCompanion);
  }
  // switch options = companions recruited before this map, minus the one assisting
  const before = recruitedSoFar.filter((c) => c !== lv.recruitsCompanion || true);
  const recruitedBefore = recruitedSoFar.length - (lv.recruitsCompanion ? 1 : 0);

  if (order > 1) {
    const key = JSON.stringify([map.walls, map.circles]);
    if (layouts.has(key)) err(tag + ': wall layout duplicates ' + layouts.get(key));
    layouts.set(key, tag);
    const th = lv.theme || {};
    // biome overhaul checks (maps 2-28)
    biomeCheck(lv, tag);
  }
  rows.push({ map: order, file, title: lv.title, enemies: (lv.enemies || []).length, chests: (lv.chests || []).length,
    door: lv.door ? lv.door.kind + ': ' + lv.door.label : '-', recruits: lv.recruitsCompanion || '-',
    recruitedBefore, switchOptions: Math.max(0, recruitedBefore - 1) });
});

// consumables (quick-action bar: slot 1 = bandage, 2-4 = buffs)
{
  const slots = new Set();
  for (const [id, d] of Object.entries(consumables)) {
    if (!d.name) err('consumable ' + id + ': missing name');
    if (!Number.isInteger(d.slot) || d.slot < 1 || d.slot > 4) err('consumable ' + id + ': slot must be 1-4');
    if (slots.has(d.slot)) err('consumable ' + id + ': duplicate slot ' + d.slot);
    slots.add(d.slot);
    if (!['heal', 'buff'].includes(d.kind)) err('consumable ' + id + ': kind must be heal or buff');
    if (d.kind === 'buff' && !(d.duration > 0)) err('consumable ' + id + ': buff needs a duration in seconds');
    if (!hexColor(d.color)) err('consumable ' + id + ': color must be #rrggbb');
    if (!d.icon || !new RegExp("['\"\\s,]" + d.icon + "['\"\\s:]|" + d.icon + "\\s*[:,(]").test(artText)) err('consumable ' + id + ': icon ' + d.icon + ' is not defined in art.js/art2.js');
  }
  for (const need of ['bandage', 'haste', 'might', 'ward']) if (!consumables[need]) err('manifest.consumables missing ' + need);
  for (const [id, it] of Object.entries(shop)) if (it.consumable && !consumables[it.consumable]) err('shopCatalog ' + id + ': unknown consumable ' + it.consumable);
  const rules = manifest.consumableRules || {};
  for (const pool of rules.dropPools || []) for (const it of pool.items || []) if (!consumables[it]) err('consumableRules.dropPools: unknown item ' + it);
  const bossOrders = manifest.levels.filter((l) => JSON.parse(fs.readFileSync(path.join(DIR, path.basename(l.file)), 'utf8')).isBossMap).map((l) => l.order);
  if (JSON.stringify(bossOrders) !== JSON.stringify([...bossMapList].sort((x, y) => x - y))) err('manifest.bossMaps ' + JSON.stringify(bossMapList) + ' does not match levels with isBossMap ' + JSON.stringify(bossOrders));
  if (bossMapList.length < 6) err('expected at least 6 boss maps, found ' + bossMapList.length);
}

// slot challenge config
const sc = manifest.slotChallenge;
if (!sc || sc.firstMap !== 17) err('manifest.slotChallenge.firstMap must be 17');

// Map 1 must be JJ's exact Hive Ward
const orig = path.join(DIR, '01-hive-ward.json');
if (fs.existsSync(orig)) {
  const a = fs.readFileSync(orig, 'utf8'), b = fs.readFileSync(path.join(DIR, '01-hive-ward-1.json'), 'utf8');
  if (a !== b) err('01-hive-ward-1.json differs from JJ\'s original 01-hive-ward.json');
  else notes.push('Map 1 is byte-identical to JJ\'s original 01-hive-ward.json');
}

// expected switch options per Curtis: map3:1, map4:2, maps5-8:3, maps9-16:4, maps17+:5
for (const r of rows) {
  const exp = r.map <= 2 ? null : r.map === 3 ? 1 : r.map === 4 ? 2 : r.map <= 8 ? 3 : r.map <= 16 ? 4 : 5;
  if (exp !== null && r.switchOptions !== exp) err('map ' + r.map + ': switch options ' + r.switchOptions + ', expected ' + exp);
}

// mod24: hidden / optional bonus stashes must never be required to finish a level.
{
  const jsDir = path.join(ROOT, 'public', 'assets', 'js');
  const wardSrc = fs.readFileSync(path.join(jsDir, 'ward.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(jsDir, 'main.js'), 'utf8');
  if (/p\.looted\s*===\s*this\.boxes\.length/.test(wardSrc)) err('ward.js: level completion still requires p.looted === boxes.length (counts hidden chests)');
  if (!/reqLooted\s*>=\s*reqChests/.test(wardSrc)) err('ward.js: level completion must compare requiredLooted() >= requiredChestCount()');
  if (!/isBonusChest\(b\)\{return Boolean\(b&&\(b\.hidden\|\|b\.optional\)\)/.test(wardSrc)) err('ward.js: isBonusChest must treat hidden and optional chests as bonus');
  if (!/hc\.hidden=true;hc\.optional=true;/.test(wardSrc)) err('ward.js: auto-hidden chest must also be marked optional');
  if (/totalB=ward\.boxes\.length/.test(mainSrc) || /ward\.p\.looted\+'\/'\+ward\.boxes\.length/.test(mainSrc)) err('main.js: chest HUD/result counter still uses all boxes including hidden');
  let hiddenMaps = 0;
  for (const f of files) {
    const lv = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    const order = lv.order || 1;
    // Mirror ward.js box creation + initRpgFeatures hidden/trapped defaults.
    const boxes = (lv.chests || []).map((c) => ({ hidden: Boolean(c.hidden), optional: Boolean(c.hidden || c.optional), trapped: Boolean(c.trapped) }));
    if (boxes.length >= 2 && !boxes.some((b) => b.trapped)) boxes[boxes.length - 1].trapped = true;
    if (order >= 2 && boxes.length >= 4 && !boxes.some((b) => b.hidden)) {
      const hc = boxes[Math.floor(boxes.length / 2)];
      if (!hc.trapped) { hc.hidden = true; hc.optional = true; }
    }
    const required = boxes.filter((b) => !(b.hidden || b.optional));
    if (!required.length) err(f + ': no required chests left (every chest is hidden/optional)');
    if (boxes.some((b) => b.hidden && !b.optional)) err(f + ': hidden chest not marked optional');
    if (boxes.some((b) => b.hidden)) hiddenMaps++;
  }
  notes.push('mod24: hidden/optional chests excluded from required chest goal on all ' + files.length + ' maps (' + hiddenMaps + ' maps have a hidden bonus stash)');
}

// mod25: Real walled-off sight-blocking doors — closed-vs-open BFS flood-fill validation
{
  const wardSrc = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'ward.js'), 'utf8');
  if (/RPG5E\.isSightDoorMap/.test(wardSrc)) err('ward.js still contains synthetic sightDoors generator (must be data-driven in level JSONs)');
  let sightDoorMaps = 0;
  for (const f of files) {
    const lv = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    if (!Array.isArray(lv.sightDoors) || !lv.sightDoors.length) continue;
    sightDoorMaps++;
    const map = lv.map;
    // Build closed-door map by adding every sightDoor rect as a temporary solid wall
    const closedMap = {
      ...map,
      walls: [...(map.walls || []), ...lv.sightDoors.map((d) => [d.x, d.y, d.x + d.w, d.y + d.h])],
    };
    const closedReach = reachableSet(closedMap, map.spawn);
    const openReach = reachableSet(map, map.spawn);

    for (const d of lv.sightDoors) {
      const label = f + ' sightDoor[' + d.id + ']';
      if (!d.id || !d.name) err(label + ': missing id or name');
      if (!(d.w >= 24 && d.h >= 24)) err(label + ': invalid dimensions ' + d.w + 'x' + d.h);
      if (d.orientation !== 'vertical' && d.orientation !== 'horizontal') err(label + ': orientation must be vertical or horizontal');
      if (!d.room || !(d.room.w > 40 && d.room.h > 40)) err(label + ': missing/invalid room rectangle');

      // Assert door never overlaps spawn or tavern door
      const overlapsRect = (pt, pad) => pt && pt.x > d.x - pad && pt.x < d.x + d.w + pad && pt.y > d.y - pad && pt.y < d.y + d.h + pad;
      if (overlapsRect(map.spawn, 20)) err(label + ': overlaps spawn');
      if (overlapsRect(lv.door, 24)) err(label + ': overlaps tavern/camp door');

      // Assert door sits flush with walls on BOTH ends of the doorway
      const walls = map.walls || [];
      const touchesWall = (px, py) => walls.some((w) => px >= w[0] - 2 && px <= w[2] + 2 && py >= w[1] - 2 && py <= w[3] + 2);
      if (d.orientation === 'vertical') {
        if (!touchesWall(d.x + d.w / 2, d.y - 1) || !touchesWall(d.x + d.w / 2, d.y + d.h + 1)) {
          err(label + ': vertical door not flush between top and bottom walls');
        }
      } else {
        if (!touchesWall(d.x - 1, d.y + d.h / 2) || !touchesWall(d.x + d.w + 1, d.y + d.h / 2)) {
          err(label + ': horizontal door not flush between left and right walls');
        }
      }

      // 1) CLOSED BFS: ZERO points inside d.room may be reachable from spawn!
      const r = d.room;
      const inRoom = (x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      const leaked = closedReach.filter(([x, y]) => inRoom(x, y));
      if (leaked.length > 0) {
        err(label + ': CLOSED BFS leaked ' + leaked.length + ' reachable points inside d.room (e.g. ' + leaked[0].join(',') + ')');
      }

      // 2) OPEN BFS: chamber interior, all chests, all enemies, boss, tavern door, exit door MUST be reachable!
      const insideOpen = openReach.filter(([x, y]) => inRoom(x, y));
      if (insideOpen.length < 10) err(label + ': OPEN BFS could not enter d.room (' + insideOpen.length + ' cells)');

      // Assert at least 1 enemy, boss, or chest is inside the enclosed chamber
      const insideContent =
        (lv.chests || []).filter((c) => inRoom(c.x, c.y)).length +
        (lv.enemies || []).filter((e) => inRoom(e.x, e.y)).length +
        (lv.boss && inRoom(lv.boss.x, lv.boss.y) ? 1 : 0);
      if (insideContent === 0) err(label + ': d.room has no chests, enemies, or boss inside');
    }
  }
  if (sightDoorMaps < 8) err('expected at least 8 indoor dungeon maps with declarative sightDoors, found ' + sightDoorMaps);
  notes.push('mod25: ' + sightDoorMaps + ' indoor dungeon maps pass closed-vs-open BFS flood-fill sightDoor checks (0 room leaks when closed, 100% reachable when open)');
}

console.table(rows);
for (const n of notes) console.log('note: ' + n);
if (errors.length) { console.log('\nFAILED (' + errors.length + '):'); for (const e of errors) console.log(' - ' + e); process.exit(1); }
console.log('\nOK: all ' + rows.length + ' maps pass geometry, reachability, schema, door and companion-progression checks.');
