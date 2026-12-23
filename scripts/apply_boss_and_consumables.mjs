#!/usr/bin/env node
// One-shot, idempotent upgrade used to add buff consumables and the campaign boss cut-scene maps.
// Re-running it rewrites the same fields (it never touches 01-hive-ward-1.json). Run from the repo root:
//   node scripts/apply_boss_and_consumables.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'assets', 'levels');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));

// ---------------------------------------------------------------- consumables (config, not code)
manifest.consumables = {
  bandage: { name: 'Bandage', slot: 1, icon: 'wrap', kind: 'heal', heal: 4, color: '#96ffa5', short: 'HEAL', desc: 'Instantly restores 2 hearts. Also on the H key.' },
  haste: { name: 'Quicksilver Tonic', slot: 2, icon: 'tonic_haste', kind: 'buff', duration: 18, speedMult: 1.4, attackMult: 1.4, color: '#4fd6ff', short: 'HASTE', desc: '+40% move speed and faster sword swings for 18 seconds.' },
  might: { name: "Giant's Might Elixir", slot: 3, icon: 'elixir_might', kind: 'buff', duration: 20, damageMult: 1.6, color: '#ff8a3a', short: 'MIGHT', desc: '+60% sword and companion damage for 20 seconds.' },
  ward: { name: 'Stoneskin Salve', slot: 4, icon: 'salve_ward', kind: 'buff', duration: 20, absorb: 6, color: '#d9a066', short: 'WARD', desc: 'Three ward hearts absorb damage for 20 seconds.' }
};
manifest.consumableRules = {
  maxStack: 99,
  enemyDropChance: 0.1,
  dropPools: [
    { fromMap: 1, items: ['bandage'] },
    { fromMap: 3, items: ['bandage', 'haste'] },
    { fromMap: 6, items: ['bandage', 'haste', 'might'] },
    { fromMap: 9, items: ['bandage', 'haste', 'might', 'ward'] }
  ]
};
manifest.shopCatalog.bandage = Object.assign({}, manifest.shopCatalog.bandage, { consumable: 'bandage', desc: 'Restores 2 hearts. Goes to your quick-action bar (key 1 or H).' });
manifest.shopCatalog.haste_tonic = { id: 'haste_tonic', name: 'Quicksilver Tonic', kind: 'consumable', consumable: 'haste', price: 22, desc: '+40% speed and faster swings for 18s. Quick-action slot 2.' };
manifest.shopCatalog.might_elixir = { id: 'might_elixir', name: "Giant's Might Elixir", kind: 'consumable', consumable: 'might', price: 30, desc: '+60% sword and companion damage for 20s. Slot 3.' };
manifest.shopCatalog.stoneskin_salve = { id: 'stoneskin_salve', name: 'Stoneskin Salve', kind: 'consumable', consumable: 'ward', price: 28, desc: 'Three ward hearts absorb damage for 20s. Slot 4.' };
const SHOP_FOR = { haste: 'haste_tonic', might: 'might_elixir', ward: 'stoneskin_salve' };
const poolFor = (order) => (order >= 9 ? ['haste', 'might', 'ward'] : order >= 6 ? ['haste', 'might'] : order >= 3 ? ['haste'] : []);

// ---------------------------------------------------------------- boss maps (journal fights)
const BOSS_MAPS = [4, 6, 10, 12, 16, 20, 24, 28];
manifest.bossMaps = BOSS_MAPS;
const remove = (names) => (e) => !names.includes(e.name);
const BOSSES = {
  4: {
    removeStandIn: [],
    boss: { id: 'terista', name: 'Terista', title: 'Aasimar Assassin of the Fine Print', hp: 34, speed: 70, power: 3, r: 22, color: '#ffe27a', keep: 90, cloak: true, xp: 220, worth: 90,
      phases: [
        { from: 1, attacks: [{ kind: 'blink', say: '' }, { kind: 'volley', count: 2, spread: 0.25, power: 2 }, { kind: 'charge' }] },
        { from: 0.5, banner: 'Terista fades faster, and her mercenaries answer the whistle!', speedMult: 1.25, summon: { type: 'tough', name: "Terista's Mercenary", count: 2, hp: 4, say: 'Mercenaries!' },
          attacks: [{ kind: 'blink' }, { kind: 'charge' }, { kind: 'blink', windup: 0.7 }, { kind: 'volley', count: 3 }] }
      ],
      rewards: { coins: 70, xp: 160, items: { haste: 1, ward: 1 }, trinket: 'sigil_token' } },
    cutscene: { title: 'Terista, the Fading Blade', subtitle: 'Hive Ward: Dabus Conduits', source: 'Journal, Apr 1: Pellas Drovan\'s home', backdrop: { top: '#2a2540', bottom: '#0a0912', accent: '#ffe27a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Apr 1. Pellas Drovan saw a human sign a contract for a robed figure who laughed about the fine print. Mercenaries guarded his home.' },
        { speaker: 'Journal', who: 'narrator', text: 'Their leader was Terista, a female aasimar assassin. When the fight turned, she escaped by fading away.' },
        { speaker: 'Terista', who: 'boss', text: 'Fine print, little blades. Everyone reads it too late.' },
        { speaker: 'Kaldreth', who: 'party', text: 'Then we read it with steel. Watch for that halo. She will not stay where you see her.' }
      ] }
  },
  6: {
    removeStandIn: [],
    boss: { id: 'necromancer', name: 'Necromancer of Gristral', title: 'Death-Priest of the Last Mortal Hunt', hp: 38, speed: 44, power: 3, r: 24, color: '#7fff8a', keep: 160, xp: 260, worth: 100,
      phases: [
        { from: 1, attacks: [{ kind: 'volley', count: 3 }, { kind: 'pool', count: 2, radius: 42, color: '#6aff8a' }, { kind: 'volley', count: 4, spread: 0.8 }] },
        { from: 0.5, banner: "Gristral's power surges through the tomb!", speedMult: 1.2, summon: { type: 'bone', name: 'Undead Warrior', count: 2, hp: 4, say: 'Rise!' },
          attacks: [{ kind: 'nova', count: 10 }, { kind: 'volley', count: 5, spread: 0.9 }, { kind: 'pool', count: 3, radius: 40, color: '#6aff8a' }, { kind: 'summon', type: 'bone', name: 'Undead Warrior', count: 2, hp: 4 }] }
      ],
      rewards: { coins: 80, xp: 180, items: { haste: 1, might: 1 }, trinket: 'tomb_seal' } },
    cutscene: { title: 'The Necromancer of Gristral', subtitle: 'Belgroth Tombs: The Portal Archway', source: 'Journal, Mar 5 and Mar 19: Emeril\'s dream', backdrop: { top: '#16301f', bottom: '#050a07', accent: '#7fff8a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Mar 5. Kaldreth, last mortal of Navarith, is shoved through a portal into Sigil. Gristral\'s necromancer attacks with his undead warriors.' },
        { speaker: 'Necromancer of Gristral', who: 'boss', text: 'I know you, Kaldreth. My master wants you back in Navarith, walking or carried.' },
        { speaker: 'Kaldreth', who: 'party', text: 'Emeril warned me: Gristral cannot send too many at once. Let us see what he sent.' }
      ] }
  },
  10: {
    removeStandIn: ['Warehouse Ooze'],
    boss: { id: 'ooze', name: 'The Warehouse Ooze', title: "Moander's Green Goo", hp: 46, speed: 34, power: 3, r: 30, color: '#7af08a', keep: 40, xp: 320, worth: 110, sprite: 'boss_ooze',
      phases: [
        { from: 1, keep: 40, attacks: [{ kind: 'slam', radius: 96 }, { kind: 'pool', count: 2, radius: 48, color: '#7af08a' }, { kind: 'slam', radius: 104, windup: 0.9 }] },
        { from: 0.5, banner: 'The ooze splits and spits!', speedMult: 1.3, summon: { type: 'ooze', name: 'Ooze Spawn', count: 2, hp: 3, say: 'It splits!' },
          attacks: [{ kind: 'slam', radius: 110 }, { kind: 'pool', count: 3, radius: 50, color: '#7af08a' }, { kind: 'charge', len: 240 }, { kind: 'summon', type: 'ooze', name: 'Ooze Spawn', count: 2, hp: 3 }] }
      ],
      rewards: { coins: 90, xp: 220, items: { haste: 1, might: 1, ward: 1 }, trinket: 'moander_idol' } },
    cutscene: { title: 'The Warehouse Ooze', subtitle: "Rag Picker's Square: The Warehouse", source: 'Journal, May 6 and May 21', backdrop: { top: '#1d3a1c', bottom: '#060b06', accent: '#7af08a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: "May 6. The Priest of Moander traded the party information for Lennik's bundle, and handed over a bottle of green goo scooped from the warehouse monster." },
        { speaker: 'Journal', who: 'narrator', text: 'May 21. Talvert Marm\'s ambush at the warehouse. Cog tried to repair the warehouse door. The ooze did not respect the repair.' },
        { speaker: 'Cog', who: 'party', text: 'Door repair: unsuccessful. Recommending violence.' }
      ] }
  },
  12: {
    removeStandIn: ['Otyugh', 'Water Elemental'],
    boss: { id: 'otyugh', name: 'The Sewer Otyugh', title: 'Terror of the Cleansifier', hp: 52, speed: 52, power: 3, r: 28, color: '#b8d07a', keep: 60, xp: 360, worth: 120,
      phases: [
        { from: 1, attacks: [{ kind: 'charge', len: 250 }, { kind: 'slam', radius: 100 }, { kind: 'pool', count: 2, radius: 46, color: '#9ac058' }] },
        { from: 0.5, banner: 'The Cleansifier surges: a water elemental rises!', speedMult: 1.25, summon: { type: 'ooze', name: 'Water Elemental', count: 2, hp: 4, say: 'Water Elemental!' },
          attacks: [{ kind: 'charge', len: 280 }, { kind: 'pool', count: 3, radius: 48, color: '#5ab8e8' }, { kind: 'slam', radius: 110 }, { kind: 'summon', type: 'ooze', name: 'Water Elemental', count: 1, hp: 4 }] }
      ],
      rewards: { coins: 100, xp: 260, items: { haste: 1, might: 1, ward: 1 }, trinket: 'silverite_shard' } },
    cutscene: { title: 'The Sewer Otyugh', subtitle: 'Sigil Sewers: The Cleansifier', source: 'Journal, Apr 1, Apr 9 and Jul 2', backdrop: { top: '#203a34', bottom: '#050b09', accent: '#b8d07a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Jul 2. A Dabus watches as Cog repairs the sewer cleansifier. Below, an Otyugh that once nearly carried Cog away still lurks.' },
        { speaker: 'Journal', who: 'narrator', text: 'SecUnit was crushed by an Otyugh on Apr 9, and engulfed by a water elemental on Apr 1.' },
        { speaker: 'Cog', who: 'party', text: 'SecUnit has prior damage reports from this species. SecUnit remembers.' }
      ] }
  },
  16: {
    removeStandIn: ['Red Slaad'],
    boss: { id: 'slaad', name: 'The Red Slaad', title: 'Egg-Bearer of Limbo', hp: 60, speed: 62, power: 3, r: 28, color: '#ff6a4a', keep: 70, xp: 420, worth: 140,
      phases: [
        { from: 1, attacks: [{ kind: 'charge', len: 260 }, { kind: 'slam', radius: 96 }, { kind: 'volley', count: 3, spread: 0.7 }] },
        { from: 0.5, banner: 'Limbo seeps through the gate: chaos!', speedMult: 1.25, summon: { type: 'imp', name: 'Chaos Tadpole', count: 3, hp: 3, say: 'Chaos spawn!' },
          attacks: [{ kind: 'storm', count: 4, radius: 40, color: '#c9a0ff' }, { kind: 'charge', len: 280 }, { kind: 'nova', count: 12 }, { kind: 'slam', radius: 104 }] }
      ],
      rewards: { coins: 110, xp: 300, items: { haste: 1, might: 1, ward: 1 }, trinket: 'astral_shard' } },
    cutscene: { title: 'The Red Slaad', subtitle: 'Githyanki Hideout: Limbo Gate', source: 'Journal, Jul 2 to Jul 23', backdrop: { top: '#3c1a2e', bottom: '#0a0509', accent: '#ff6a4a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Jul 2-23. The party rescues Larthreel and her daughter Zoomria, a possible child of prophecy. Githyanki blood hunters and a knight attack.' },
        { speaker: 'Journal', who: 'narrator', text: 'Mother and child escape through a portal toward Limbo. A red slaad waits at the gate, and Kaldreth is infected with a slaad egg.' },
        { speaker: 'The Red Slaad', who: 'boss', text: 'The egg sings in your blood, mortal. Come closer. It wants to hatch.' }
      ] }
  },
  20: {
    removeStandIn: ['Hezrou'],
    boss: { id: 'hezrou', name: 'The Hezrou', title: "Abyssal Guest at the Founder's Door", hp: 68, speed: 44, power: 3, r: 30, color: '#9fe870', keep: 70, xp: 480, worth: 160,
      phases: [
        { from: 1, attacks: [{ kind: 'slam', radius: 112 }, { kind: 'pool', count: 3, radius: 48, color: '#9fe870' }, { kind: 'charge', len: 240 }] },
        { from: 0.5, banner: 'The door tears wider: the Abyss answers!', speedMult: 1.25, summon: { type: 'planar_imp', name: 'Abyssal Imp', count: 3, hp: 3, say: 'Abyssal imps!' },
          attacks: [{ kind: 'nova', count: 14 }, { kind: 'slam', radius: 120 }, { kind: 'pool', count: 3, radius: 52, color: '#9fe870' }, { kind: 'charge', len: 280 }] }
      ],
      rewards: { coins: 130, xp: 340, items: { haste: 1, might: 2, ward: 2 }, trinket: 'ledger_rubbing' } },
    cutscene: { title: 'The Hezrou', subtitle: "Undersigil: The Founder's Door", source: 'Journal, Aug 19', backdrop: { top: '#243a14', bottom: '#070b04', accent: '#9fe870' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: "Aug 19. At the Founder's door, Finalist Sister Caldress fights the tiefling Vero Threekeys of the Unbound. Then the door opens onto the Abyss." },
        { speaker: 'Cog', who: 'party', text: 'Hezrou. Abyssal. Stench-bearing. Recommend not breathing.' },
        { speaker: 'The Hezrou', who: 'boss', text: 'GRRROOOOOAAAAGH!' }
      ] }
  },
  24: {
    removeStandIn: [],
    boss: { id: 'stalker', name: 'The Invisible Stalker', title: 'Hunter of the Lightning Bridge', hp: 64, speed: 76, power: 3, r: 24, color: '#8ff3ff', keep: 120, cloak: true, xp: 520, worth: 170,
      phases: [
        { from: 1, attacks: [{ kind: 'storm', count: 4, radius: 40, color: '#8ff3ff' }, { kind: 'blink' }, { kind: 'volley', count: 3 }] },
        { from: 0.5, banner: 'The bridge traps flare: lightning everywhere!', speedMult: 1.3, summon: { type: 'shadow', name: 'Wind Wraith', count: 2, hp: 3, say: 'Wind wraiths!' },
          attacks: [{ kind: 'storm', count: 6, radius: 40, color: '#8ff3ff' }, { kind: 'blink', windup: 0.7 }, { kind: 'nova', count: 12 }] }
      ],
      rewards: { coins: 140, xp: 380, items: { haste: 2, might: 1, ward: 1 }, trinket: 'nation_relic' } },
    cutscene: { title: 'The Invisible Stalker', subtitle: 'Gate of the Dead Nations', source: 'Journal, Sep 2', backdrop: { top: '#143048', bottom: '#04080d', accent: '#8ff3ff' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Sep 2. Back through the stone-face portal, One of Many joins the party. A lightning-trapped bridge fries SecUnit on every step.' },
        { speaker: 'Journal', who: 'narrator', text: 'Something unseen stalks the span: an Invisible Stalker. One of Many finds the lever that shuts off the traps.' },
        { speaker: 'One of Many', who: 'party', text: 'We are many. We do not see it. But we feel the wind move.' }
      ] }
  },
  28: {
    removeStandIn: [],
    boss: { id: 'husk', name: 'Mother Husk', title: 'Lyrmenith, the Fallen Priestess of Emeril', hp: 84, speed: 50, power: 3, r: 28, color: '#9dff6a', keep: 100, xp: 640, worth: 220,
      phases: [
        { from: 1, attacks: [{ kind: 'volley', count: 5, spread: 0.9 }, { kind: 'pool', count: 3, radius: 46, color: '#9dff6a' }, { kind: 'slam', radius: 100 }, { kind: 'summon', type: 'cultist', name: "Mother Husk's Ghoul", count: 2, hp: 4 }] },
        { from: 0.6, banner: 'Mother Husk howls: the ghouls of the Dead Nations rise!', speedMult: 1.15, summon: { type: 'cultist', name: "Mother Husk's Ghoul", count: 3, hp: 4, say: 'Ghouls!' },
          attacks: [{ kind: 'storm', count: 5, radius: 40, color: '#9dff6a' }, { kind: 'charge', len: 260 }, { kind: 'nova', count: 14 }, { kind: 'slam', radius: 110 }] },
        { from: 0.3, banner: 'The Crystalline Heart pulses faster. She is desperate!', speedMult: 1.3, pause: 1.0,
          attacks: [{ kind: 'storm', count: 6, radius: 42, color: '#9dff6a' }, { kind: 'nova', count: 16, speed: 165 }, { kind: 'charge', len: 300 }, { kind: 'pool', count: 4, radius: 50, color: '#9dff6a' }] }
      ],
      rewards: { coins: 220, xp: 520, items: { haste: 2, might: 2, ward: 2 }, trinket: 'crystalline_shard' } },
    cutscene: { title: 'Mother Husk', subtitle: 'Ancient Tomb: The Crystalline Heart', source: 'Journal, Mar 19 and Oct 29 (dramatized finale)', backdrop: { top: '#223a24', bottom: '#050a05', accent: '#9dff6a' },
      lines: [
        { speaker: 'Journal', who: 'narrator', text: 'Oct 29. The party carries the Crystalline Heart for the Quiet Prince. Its aura bars ghouls and ghasts, but it will not protect them from her.' },
        { speaker: 'Journal', who: 'narrator', text: 'Mother Husk, once Lyrmenith, a priestess of Emeril, commands the ghouls of the Dead Nations. Her ghouls are not hospitable without an invitation.' },
        { speaker: 'Mother Husk', who: 'boss', text: 'Now go, before I change my mind. ...Ah. I have changed it.' }
      ] }
  }
};

// ---------------------------------------------------------------- geometry helpers (same rule as ward.js blocked())
function blocked(map, x, y, r = 0) {
  const b = map.bounds;
  if (x < b[0] + r || x > b[2] - r || y < b[1] + r || y > b[3] - r) return true;
  for (const c of map.circles || []) if (((x - c.x) / (c.rx + r)) ** 2 + ((y - c.y) / (c.ry + r)) ** 2 < 1) return true;
  for (const a of map.walls || []) if (x > a[0] - r && x < a[2] + r && y > a[1] - r && y < a[3] + r) return true;
  return false;
}
function reachable(map, spawn) {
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
function openness(map, x, y, rad) {
  let ok = 0, n = 0;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) for (const f of [0.5, 1]) { n++; if (!blocked(map, x + Math.cos(a) * rad * f, y + Math.sin(a) * rad * f, 10)) ok++; }
  return ok / n;
}
function pickBossSpot(lv, r) {
  const map = lv.map, spawn = map.spawn, pts = reachable(map, spawn);
  const keepAway = [...(lv.chests || []), ...(lv.supplies || []), ...(lv.door ? [lv.door] : [])];
  let best = null, bestScore = -1;
  for (const [x, y] of pts) {
    if ((x - spawn.x) % 16 || (y - spawn.y) % 16 || blocked(map, x, y, r + 10)) continue;
    const d = Math.hypot(x - spawn.x, y - spawn.y);
    if (d < 520) continue;
    if (keepAway.some((k) => Math.hypot(k.x - x, k.y - y) < 110)) continue;
    const open = openness(map, x, y, 110);
    if (open < 0.75) continue;
    const score = Math.min(d, 1000) + open * 300;
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  if (!best) throw new Error('no boss spot for ' + lv.id);
  return best;
}

// ---------------------------------------------------------------- apply to every level file
for (const entry of manifest.levels) {
  const order = entry.order;
  if (order === 1) continue; // JJ's original Hive Ward stays byte-identical
  const file = path.join(DIR, path.basename(entry.file));
  const lv = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pool = poolFor(order);

  // chests: every second chest carries a buff consumable
  (lv.chests || []).forEach((c, i) => {
    delete c.items;
    if (pool.length && i % 2 === 1) c.items = { [pool[(i >> 1) % pool.length]]: 1 };
  });
  // ground pickups: the last bandage spot becomes a buff pickup (item defaults to bandage)
  (lv.supplies || []).forEach((s, i, arr) => {
    delete s.item;
    if (pool.length && order >= 4 && i === arr.length - 1) s.item = pool[order % pool.length];
  });
  // tavern stock: buff consumables by tier, right after bandages
  if (lv.tavern) {
    const stock = (lv.tavern.stock || []).filter((s) => !Object.values(SHOP_FOR).includes(s));
    const at = Math.max(0, stock.indexOf('bandage') + 1);
    stock.splice(at, 0, ...pool.map((p) => SHOP_FOR[p]));
    lv.tavern.stock = stock;
  }

  // boss map
  delete lv.isBossMap; delete lv.cutscene; delete lv.boss;
  const spec = BOSSES[order];
  if (spec) {
    lv.enemies = (lv.enemies || []).filter(remove(spec.removeStandIn));
    const b = JSON.parse(JSON.stringify(spec.boss));
    const spot = pickBossSpot(lv, b.r);
    lv.isBossMap = true;
    lv.cutscene = JSON.parse(JSON.stringify(spec.cutscene));
    lv.boss = Object.assign({ id: b.id }, b, { x: spot.x, y: spot.y });
    lv.winTitle = b.name + ' defeated';
    lv.introText = (lv.introText || '') + ' A campaign boss waits here.';
    lv.clearBonusXp = Math.max(lv.clearBonusXp || 0, 200);
  }
  fs.writeFileSync(file, JSON.stringify(lv, null, 2) + '\n');
}
fs.writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Applied consumables to maps 2-28 and boss cut-scenes to maps ' + BOSS_MAPS.join(', '));
