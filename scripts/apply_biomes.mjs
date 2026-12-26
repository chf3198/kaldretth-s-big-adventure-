#!/usr/bin/env node
// Planescape biome overhaul for Kaldreth maps 2-28 (idempotent; never touches 01-hive-ward-1.json).
// Replaces each map's collision layout with a region-specific architecture, adds declarative
// biome / zones / props / atmosphere fields (rendered by public/assets/js/biome_art.js + biome_props.js),
// then re-places every spawn, enemy, chest, pickup, door and boss on reachable, clear ground.
// Run from the repo root:  node scripts/apply_biomes.mjs   then   node scripts/validate_levels.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'assets', 'levels');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const arche = manifest.enemyArchetypes || {};
const BOUNDS = [96, 128, 1440, 896];
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- per-biome theme data (palette colors live in biome_art.js; these are level-file defaults) ---------- */
const BIOME_DEF = {
  hive:        { wallStyle: 'tenement',        tint: '#0a122a3a', bg: '#0b0c14', atmos: { kind: 'rain', color: '#9bbce8', count: 150 } },
  tombs:       { wallStyle: 'crypt',           tint: '#0a0e1a40', bg: '#0a0a0c', atmos: { kind: 'dust', color: '#cfc8b0', count: 70 } },
  mortuary:    { wallStyle: 'iron_furnace',    tint: '#14080a40', bg: '#08080b', atmos: { kind: 'embers', color: '#ff9a3c', count: 90 } },
  ragpickers:  { wallStyle: 'shanty',          tint: '#120c0640', bg: '#0b0806', atmos: { kind: 'soot', color: '#3a3430', count: 80 } },
  clerks:      { wallStyle: 'marble_civic',    tint: '#ffe5a022', bg: '#3a2e1c', atmos: { kind: 'motes', color: '#ffe6a0', count: 60 } },
  sewers:      { wallStyle: 'sewer_brick',     tint: '#04201a50', bg: '#07110e', atmos: { kind: 'bubbles', color: '#8fe8b8', count: 70 } },
  buried:      { wallStyle: 'sunken_tenement', tint: '#1a0c0440', bg: '#0b0705', atmos: { kind: 'sparks', color: '#ffb347', count: 60 } },
  githyanki:   { wallStyle: 'astral_steel',    tint: '#140c3050', bg: '#08071a', atmos: { kind: 'astral', color: '#c59cff', count: 80 } },
  undersigil:  { wallStyle: 'cavern_rock',     tint: '#041a2a50', bg: '#07080d', atmos: { kind: 'spores', color: '#5ef2d0', count: 80 } },
  xorn:        { wallStyle: 'crystal_mine',    tint: '#1a100840', bg: '#060508', atmos: { kind: 'glints', color: '#e8d8ff', count: 55 } },
  bridge:      { wallStyle: 'parapet',         tint: '#05061a58', bg: '#03040a', atmos: { kind: 'mist', color: '#9fb4d8', count: 40 } },
  deadnations: { wallStyle: 'necropolis',      tint: '#04202a50', bg: '#060c0c', atmos: { kind: 'wisps', color: '#7fe8ff', count: 55 } },
  sanctum:     { wallStyle: 'obsidian_sanctum',tint: '#02161a50', bg: '#030308', atmos: { kind: 'emerald', color: '#6dffc0', count: 70 } }
};
const BIOME_PAL = { // fallback level-file palette (used only by the legacy renderer / sprite sheet)
  hive: ['#3f4152', '#5a2f2c', '#9a7a58', '#ffb54a'], tombs: ['#5d5a51', '#6e6a5d', '#948d78', '#ffa04a'], mortuary: ['#2e313d', '#3d4151', '#6a7288', '#ff7a1c'],
  ragpickers: ['#4c3b2a', '#7e5c3a', '#b39d6c', '#ffb347'], clerks: ['#d4c8ae', '#ebdfc4', '#d9ac40', '#ffe6a0'], sewers: ['#35544a', '#40604f', '#7d9d6c', '#8fe8b8'],
  buried: ['#4b3b2d', '#4f3a30', '#7e6446', '#ff9a3c'], githyanki: ['#4c4a69', '#6c688f', '#bcb7ea', '#9a5cff'], undersigil: ['#2c303d', '#4c5162', '#6c7388', '#3ef0c8'],
  xorn: ['#2a2930', '#403e4a', '#80582e', '#ffcf4a'], bridge: ['#3e4458', '#6e7494', '#9097b8', '#ff8a2b'], deadnations: ['#5e6b69', '#7b8781', '#b9c5b7', '#3ee0c8'],
  sanctum: ['#16151f', '#2a2838', '#d8a838', '#35f0a0']
};

/* ---------- layout DSL ---------- */
class Lay {
  constructor() { this.walls = []; this.circles = []; this.zones = []; this.props = []; this.hint = {}; this.atmos = null; this.themeOver = {}; }
  b(x1, y1, x2, y2, kind) { this.walls.push(kind ? [x1, y1, x2, y2, kind] : [x1, y1, x2, y2]); return this; }
  c(kind, x, y, rx, ry) { this.circles.push({ x, y, rx, ry, kind }); return this; }
  z(t, o) { this.zones.push(Object.assign({ t }, o)); return this; }
  p(t, x, y, o) { this.props.push(Object.assign({ t, x, y }, o || {})); return this; }
  // horizontal liquid band y..y+t between x0..x1 with walkable bridge gaps [[a,b],...]
  canalH(y, t, x0, x1, gaps, kind = 'canal', style = 'wood') {
    let cur = x0; for (const [a, b] of gaps) { if (a > cur) this.b(cur, y, a, y + t, kind); cur = b; this.z('bridge', { r: [a, y - 6, b, y + t + 6], dir: 'v', style }); }
    if (cur < x1) this.b(cur, y, x1, y + t, kind); return this;
  }
  canalV(x, t, y0, y1, gaps, kind = 'canal', style = 'wood') {
    let cur = y0; for (const [a, b] of gaps) { if (a > cur) this.b(x, cur, x + t, a, kind); cur = b; this.z('bridge', { r: [x - 6, a, x + t + 6, b], dir: 'h', style }); }
    if (cur < y1) this.b(x, cur, x + t, y1, kind); return this;
  }
  // everything inside the bounds that is NOT land becomes chasm (8px cell grid)
  land(rects, kind = 'chasm') {
    const C = 8, cols = (BOUNDS[2] - BOUNDS[0]) / C, rows = (BOUNDS[3] - BOUNDS[1]) / C;
    const m = Array.from({ length: rows }, () => new Array(cols).fill(true));
    for (const q of rects) for (let cy = Math.max(0, Math.floor((q[1] - BOUNDS[1]) / C)); cy < Math.min(rows, Math.ceil((q[3] - BOUNDS[1]) / C)); cy++) for (let cx = Math.max(0, Math.floor((q[0] - BOUNDS[0]) / C)); cx < Math.min(cols, Math.ceil((q[2] - BOUNDS[0]) / C)); cx++) m[cy][cx] = false;
    let open = [];
    for (let cy = 0; cy <= rows; cy++) {
      const runs = []; if (cy < rows) { let s = -1; for (let cx = 0; cx <= cols; cx++) { const v = cx < cols && m[cy][cx]; if (v && s < 0) s = cx; if (!v && s >= 0) { runs.push([s, cx]); s = -1; } } }
      const next = [];
      for (const r of runs) { const f = open.find((o) => o.a === r[0] && o.b === r[1]); if (f) { f.y2 = cy + 1; next.push(f); } else next.push({ a: r[0], b: r[1], y1: cy, y2: cy + 1 }); }
      for (const o of open) if (!next.includes(o)) this.b(BOUNDS[0] + o.a * C, BOUNDS[1] + o.y1 * C, BOUNDS[0] + o.b * C, BOUNDS[1] + o.y2 * C, kind);
      open = next;
    }
    return this;
  }
}

/* ---------- geometry helpers (same rule as ward.js blocked()) ---------- */
function makeBlocked(map) {
  return (x, y, r = 0) => {
    const b = map.bounds;
    if (x < b[0] + r || x > b[2] - r || y < b[1] + r || y > b[3] - r) return true;
    for (const c of map.circles) if (((x - c.x) / (c.rx + r)) ** 2 + ((y - c.y) / (c.ry + r)) ** 2 < 1) return true;
    for (const a of map.walls) if (x > a[0] - r && x < a[2] + r && y > a[1] - r && y < a[3] + r) return true;
    return false;
  };
}
function bfs(blocked, spawn) {
  const step = 8, dist = new Map(), q = [[Math.round(spawn.x), Math.round(spawn.y)]]; dist.set(q[0].join(','), 0);
  for (let i = 0; i < q.length; i++) { const [x, y] = q[i], d = dist.get(x + ',' + y);
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (dist.has(k) || blocked(nx, ny, 12)) continue; dist.set(k, d + 1); q.push([nx, ny]); } }
  return dist;
}
const CL = [12, 20, 28, 36, 44, 52, 60, 70];

/* ---------- re-placement of every gameplay entity on the new layout ---------- */
function placeEntities(lv, lay, spawn, seed) {
  const rnd = mulberry(seed), map = { bounds: BOUNDS, walls: lay.walls, circles: lay.circles }, blocked = makeBlocked(map);
  if (blocked(spawn.x, spawn.y, 12)) throw new Error(lv.id + ': spawn blocked');
  const dist = bfs(blocked, spawn);
  const cells = []; let maxD = 1;
  for (const [k, d] of dist) { const [x, y] = k.split(',').map(Number); let cl = 12; for (const r of CL) { if (blocked(x, y, r)) break; cl = r; } cells.push({ x, y, d, cl }); if (d > maxD) maxD = d; }
  const nookOf = new Map(); const nook = (c) => { const k = c.x + ',' + c.y; if (nookOf.has(k)) return nookOf.get(k); let n = 0; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; if (blocked(c.x + Math.cos(a) * 64, c.y + Math.sin(a) * 64, 0)) n++; } n /= 12; nookOf.set(k, n); return n; };
  const taken = []; // {x,y,r}
  const far = (c, sep) => taken.every((t) => Math.hypot(t.x - c.x, t.y - c.y) >= Math.max(sep, t.r + 20));
  function pick({ minClear, qLo = 0, qHi = 1, sep = 80, fromSpawn = 0, prefer = null, minD = 0, near = null }) {
    for (let relax = 0; relax < 9; relax++) {
      const mc = Math.max(12, minClear - relax * 4), lo = Math.max(0, qLo - relax * .06), hi = Math.min(1, qHi + relax * .06), sp = sep * (1 - relax * .09);
      let pool = cells.filter((c) => c.cl >= mc && c.d / maxD >= lo && c.d / maxD <= hi && far(c, sp) && Math.hypot(c.x - spawn.x, c.y - spawn.y) >= fromSpawn * (1 - relax * .07) && c.d >= minD);
      if (near) pool = pool.filter((c) => Math.hypot(c.x - near.x, c.y - near.y) < near.r);
      if (!pool.length) continue;
      if (prefer === 'nook') { pool.sort((a, b) => nook(b) - nook(a)); pool = pool.slice(0, Math.max(6, Math.ceil(pool.length * .22))); }
      else if (prefer === 'far') { pool.sort((a, b) => b.d - a.d); pool = pool.slice(0, Math.max(6, Math.ceil(pool.length * .06))); }
      const c = pool[Math.floor(rnd() * pool.length)]; return c;
    }
    throw new Error(lv.id + ': could not place entity (minClear ' + minClear + ')');
  }
  const out = {};
  taken.push({ x: spawn.x, y: spawn.y, r: 120 });
  // boss
  if (lv.boss) {
    const br = (lv.boss.r || 26) + 8;
    const h = lay.hint.boss;
    let c;
    if (h && !blocked(h[0], h[1], br + 6) && dist.has(Math.round(h[0] / 8) * 8 + ',' + Math.round(h[1] / 8) * 8)) c = { x: h[0], y: h[1] }; else c = pick({ minClear: br + 20, qLo: .55, sep: 0, fromSpawn: 700, prefer: 'far' });
    lv.boss.x = c.x; lv.boss.y = c.y; taken.push({ x: c.x, y: c.y, r: 150 });
  }
  // door
  if (lv.door) {
    const h = lay.hint.door, c = h && !blocked(h[0], h[1], 40) ? { x: h[0], y: h[1] } : pick({ minClear: 40, qLo: .28, qHi: .62, sep: 160, fromSpawn: 220, prefer: 'nook' });
    lv.door.x = c.x; lv.door.y = c.y; taken.push({ x: c.x, y: c.y, r: 70 });
  }
  // chests tucked into nooks / dead ends
  (lv.chests || []).forEach((ch) => { const c = pick({ minClear: 28, qLo: .22, sep: 170, fromSpawn: 200, prefer: 'nook' }); ch.x = c.x; ch.y = c.y; taken.push({ x: c.x, y: c.y, r: 36 }); });
  // enemies spread by walking distance
  const en = lv.enemies || [];
  en.forEach((e, i) => { const q = .2 + .76 * (i + .5) / en.length, rr = (e.r ?? (arche[e.type] && arche[e.type].r) ?? 12);
    const c = pick({ minClear: rr + 16, qLo: q - .1, qHi: q + .1, sep: 110, fromSpawn: 260 }); e.x = c.x; e.y = c.y; taken.push({ x: c.x, y: c.y, r: 40 }); });
  // supplies / pickups
  const sp = lv.supplies || [];
  sp.forEach((s, i) => { const q = .12 + .8 * (i + .5) / sp.length, c = pick({ minClear: 24, qLo: q - .12, qHi: q + .12, sep: 100, fromSpawn: 120 }); s.x = c.x; s.y = c.y; taken.push({ x: c.x, y: c.y, r: 26 }); });
  return { blocked, cells, nook, taken, rnd, dist, maxD };
}

/* ---------- decorative scatter per biome ---------- */
const DECOR = {
  hive: [['lamp', 6, 'nook'], ['puddle', 9, 'any', {}], ['vine', 7, 'nook'], ['crate', 3, 'nook'], ['barrel', 3, 'nook'], ['rubble', 5, 'any']],
  tombs: [['moss', 8, 'nook'], ['brazier', 5, 'nook'], ['skulls', 5, 'nook'], ['bones', 4, 'any'], ['crack', 9, 'any'], ['candles', 4, 'nook'], ['urn', 3, 'nook']],
  mortuary: [['grate', 4, 'any'], ['banner', 4, 'nook'], ['ash', 7, 'any'], ['skulls', 2, 'nook'], ['urn', 3, 'nook'], ['hanglamp', 4, 'nook', { color: '#ff9a3c' }]],
  ragpickers: [['hanglamp', 7, 'nook'], ['puddle', 6, 'any', { color: '#3a2f22' }], ['rubble', 7, 'any'], ['barrel', 4, 'nook'], ['crate', 4, 'nook'], ['vine', 4, 'nook'], ['bones', 2, 'any']],
  clerks: [['lamp', 9, 'nook'], ['bench', 3, 'nook'], ['planter', 4, 'nook'], ['signpost', 1, 'nook']],
  sewers: [['drain', 4, 'any'], ['slime', 9, 'any'], ['barrel', 3, 'nook'], ['hanglamp', 5, 'nook', { color: '#8fe8b8' }], ['sluice', 2, 'nook'], ['rubble', 4, 'any']],
  buried: [['hanglamp', 5, 'nook'], ['crate', 3, 'nook'], ['barrel', 3, 'nook'], ['beam', 5, 'nook'], ['rubble', 7, 'any'], ['bones', 2, 'any']],
  githyanki: [['crystal', 6, 'nook'], ['glowrune', 3, 'any', { rx: 28 }], ['banner', 3, 'nook', { color: '#7a1c3a' }]],
  undersigil: [['glowmoss', 10, 'any'], ['mushroom', 5, 'nook', { rx: 18 }], ['stalagmite', 5, 'nook'], ['bones', 3, 'any']],
  xorn: [['hanglamp', 6, 'nook', { color: '#ffb347' }], ['ore', 6, 'any'], ['amethyst', 3, 'nook'], ['goldore', 2, 'nook'], ['quartz', 2, 'nook'], ['beam', 4, 'nook'], ['rubble', 5, 'any']],
  bridge: [['torchpost', 6, 'nook'], ['rubble', 5, 'any'], ['crack', 8, 'any']],
  deadnations: [['soul_brazier', 5, 'nook'], ['bones', 7, 'any'], ['candles', 4, 'nook'], ['banner', 4, 'nook', { color: '#2f6e6a' }], ['urn', 3, 'nook'], ['crack', 7, 'any']],
  sanctum: [['emerald_brazier', 5, 'nook'], ['candles', 3, 'nook'], ['crack', 5, 'any']]
};
function scatter(lv, ctx, biome, lay) {
  const { cells, nook, taken, rnd } = ctx, props = lay.props.slice(), ex = taken.slice();
  const free = (c, s) => ex.every((t) => Math.hypot(t.x - c.x, t.y - c.y) >= s);
  for (const [t, n, mode, opts] of DECOR[biome] || []) {
    for (let i = 0; i < n; i++) {
      let pool = cells.filter((c) => c.cl >= (mode === 'nook' ? 18 : 16) && free(c, mode === 'nook' ? 90 : 44) && Math.hypot(c.x - lv.map.spawn.x, c.y - lv.map.spawn.y) > 70);
      if (mode === 'nook') { pool = pool.filter((c) => nook(c) > .32); }
      if (!pool.length) continue;
      const c = pool[Math.floor(rnd() * pool.length)];
      ex.push({ x: c.x, y: c.y, r: 0 });
      props.push(Object.assign({ t, x: c.x + Math.round((rnd() - .5) * 8), y: c.y }, opts || {}));
    }
  }
  // drop hand-placed props that sit on top of gameplay entities
  return props.filter((p) => !taken.some((t) => t.r <= 70 && Math.hypot(t.x - p.x, t.y - p.y) < 30 && !['rune', 'glowrune'].includes(p.t)));
}

/* =====================================================================================
   LAYOUTS: one per map. spawn [x,y] must be an open point (multiples of 8 keep the BFS grid tidy).
   ===================================================================================== */
const ring = (cx, cy, rx, ry, n, start = 0, skip = []) => Array.from({ length: n }, (_, i) => i).filter((i) => !skip.includes(i)).map((i) => [Math.round(cx + Math.cos(start + i * 2 * Math.PI / n) * rx), Math.round(cy + Math.sin(start + i * 2 * Math.PI / n) * ry)]);
const LAYOUTS = {
 2: { biome: 'hive', name: 'Alleys and Market Square', spawn: [200, 376], fn(l) {
   [[96,128,350,330],[450,128,700,300],[800,128,1050,300],[1150,128,1440,330],[96,430,330,630],[1180,430,1440,630],[96,730,380,896],[480,770,720,896],[820,750,1060,896],[1160,730,1440,896]].forEach((a) => l.b(...a));
   l.z('road',{r:[96,330,1440,430]}); l.z('road',{r:[96,630,1440,730]}); l.z('road',{r:[350,128,450,896]}); l.z('road',{r:[700,128,800,330]}); l.z('road',{r:[1050,128,1150,896]});
   l.z('plaza',{r:[450,300,1050,750],style:'sunkcobble'}); l.z('inlay',{x:768,y:525,r:96,color:'#7a6648',squash:.72});
   l.c('cistern',768,525,44,30); [[590,440],[946,440],[590,640],[946,640]].forEach(([x,y]) => l.c('stall',x,y,36,20));
   l.c('crate',700,372,12,9); l.c('crate',836,372,12,9); l.c('barrel',700,704,10,7); l.c('barrel',836,704,10,7);
   l.b(340,640,380,730,'vine'); l.b(1100,330,1150,370,'vine'); } },
 3: { biome: 'hive', name: 'Back-Alley Courtyards', spawn: [152, 344], fn(l) {
   l.b(96,128,1180,290); l.b(330,390,1440,540); l.b(96,640,1120,780); l.b(700,780,860,806,'vine'); l.b(560,290,720,318,'vine');
   l.z('road',{r:[96,290,1180,390]}); l.z('road',{r:[96,540,1440,640]}); l.z('road',{r:[1120,640,1440,896]}); l.z('road',{r:[96,780,1440,896]});
   l.z('plaza',{r:[1180,128,1440,390],style:'sunkcobble'});
   l.c('cistern',1310,236,38,26); l.p('cart',1230,330); l.p('cart',210,500);
   l.c('crate',1370,170,12,9); l.c('barrel',1230,170,10,7); l.c('stall',210,590,30,16); l.c('crate',300,420,12,9); } },
 4: { biome: 'hive', name: 'Gate Plaza', spawn: [176, 512], hint: { boss: [1296, 512] }, fn(l) {
   [[96,128,400,440],[96,584,400,896],[400,128,1120,250],[400,790,1120,896],[1120,128,1440,300],[1120,724,1440,896]].forEach((a) => l.b(...a));
   l.z('road',{r:[96,440,420,584]}); l.z('plaza',{r:[400,250,1120,790],style:'sunkcobble'}); l.z('plaza',{r:[1120,300,1440,724],style:'sunkcobble'});
   l.z('inlay',{x:768,y:520,r:130,color:'#6a5a42',squash:.74,points:6});
   [[560,380],[980,380],[560,660],[980,660]].forEach(([x,y]) => l.c('pillar',x,y,17,11)); l.c('cistern',768,520,44,30);
   l.c('stall',480,520,30,18); l.c('crate',1260,320,12,9); l.c('crate',1260,704,12,9); l.b(1210,300,1260,330,'vine'); l.b(1210,694,1260,724,'vine'); } },
 5: { biome: 'tombs', name: 'Crypt Chambers and Sarcophagus Hall', spawn: [160, 512], fn(l) {
   [[470,128,510,330],[470,430,510,640],[470,740,510,896],[1026,128,1066,330],[1026,430,1066,640],[1026,740,1066,896],[560,128,640,210],[896,128,976,210],[560,812,640,896],[896,812,976,896],[96,128,200,196],[96,828,200,896],[1250,128,1440,250],[1250,774,1440,896]].forEach((a) => l.b(...a));
   l.z('rug',{r:[510,470,1026,554],color:'#3a2630',trim:'#8a7a58'}); l.z('rug',{r:[96,488,470,536],color:'#2c2a34',trim:'#6a6050'});
   l.c('sarcophagus',768,376,62,24); l.c('sarcophagus',768,648,62,24); l.c('pillar',640,512,16,10); l.c('pillar',896,512,16,10);
   l.c('sarcophagus',230,260,46,20); l.c('sarcophagus',230,764,46,20); l.c('brazier',380,512,14,9); l.c('sarcophagus',1300,400,46,20); l.c('sarcophagus',1300,624,46,20); l.c('statue',1200,512,16,10); } },
 6: { biome: 'tombs', name: 'Ossuary Ring and Necromancer Dais', spawn: [176, 512], hint: { boss: [1290, 512] }, fn(l) {
   [[96,128,420,300],[96,724,420,896],[1116,128,1440,300],[1116,724,1440,896],[330,300,380,430],[330,594,380,724]].forEach((a) => l.b(...a));
   l.z('rug',{r:[1180,424,1440,600],color:'#2a2036',trim:'#8a7a58'}); l.z('rug',{r:[380,488,1180,536],color:'#3a2630',trim:'#8a7a58'});
   ring(768,512,250,170,10,0.31,[0,5]).forEach(([x,y]) => l.c('sarcophagus',x,y,40,17));
   l.c('altar',1400,512,22,16); l.c('pillar',560,512,16,10); l.c('pillar',976,512,16,10); l.c('statue',470,330,16,10); l.c('statue',470,694,16,10); } },
 7: { biome: 'mortuary', name: 'Furnace Halls and Crematory Pits', spawn: [160, 512], fn(l) {
   [[470,128,510,400],[470,624,510,896],[1026,128,1066,400],[1026,624,1066,896],[96,128,200,200],[96,824,200,896],[1340,128,1440,200],[1340,824,1440,896]].forEach((a) => l.b(...a));
   l.b(560,230,976,320,'pit'); l.b(560,704,976,794,'pit');
   l.c('furnace',270,280,34,22); l.c('furnace',270,744,34,22); l.c('furnace',1260,280,34,22); l.c('furnace',1260,744,34,22);
   l.c('slab',680,512,32,14); l.c('slab',856,512,32,14); [[600,420],[936,420],[600,604],[936,604]].forEach(([x,y]) => l.c('pillar',x,y,17,11));
   l.z('conduit',{pts:[[270,310],[270,512],[470,512]],color:'#b06a3c',w:4,glow:'#ff7a1c'}); l.z('conduit',{pts:[[1260,310],[1260,512],[1066,512]],color:'#b06a3c',w:4,glow:'#ff7a1c'});
   l.p('banner',620,200); l.p('banner',768,200); l.p('banner',916,200); } },
 8: { biome: 'mortuary', name: 'Cross-Walk over the Crematory', spawn: [160, 512], fn(l) {
   [[96,128,420,330],[96,694,420,896],[1116,128,1440,330],[1116,694,1440,896]].forEach((a) => l.b(...a));
   [[520,300,700,430],[836,300,1016,430],[520,594,700,724],[836,594,1016,724]].forEach((a) => l.b(...a,'pit'));
   l.c('furnace',330,420,30,20); l.c('furnace',330,604,30,20); l.c('furnace',1206,420,30,20); l.c('furnace',1206,604,30,20); l.c('pillar',768,512,18,12);
   l.b(560,128,640,230); l.b(896,128,976,230); l.b(560,794,640,896); l.b(896,794,976,896);
   l.z('conduit',{pts:[[330,440],[330,512],[740,512]],color:'#b06a3c',w:4,glow:'#ff7a1c'}); l.z('conduit',{pts:[[1206,440],[1206,512],[796,512]],color:'#b06a3c',w:4,glow:'#ff7a1c'});
   l.c('slab',768,350,30,14); l.c('slab',768,674,30,14); l.p('banner',768,270); l.p('banner',768,830); } },
 9: { biome: 'ragpickers', name: 'Junkyard Maze', spawn: [208, 312], fn(l) {
   [[96,128,300,260],[380,128,520,330],[600,128,900,230],[980,128,1120,330],[1200,128,1440,280],[96,640,260,800],[350,690,560,896],[650,640,820,780],[920,720,1120,896],[1200,690,1440,830]].forEach((a) => l.b(...a));
   [[150,360,300,520],[390,430,560,590],[650,330,830,470],[900,420,1100,610],[1180,380,1330,560]].forEach((a) => l.b(...a,'junk'));
   l.z('road',{r:[96,260,1440,360],style:'plank'}); l.z('road',{r:[560,330,650,700],style:'plank'}); l.z('road',{r:[96,590,1440,650],style:'plank'}); l.z('road',{r:[1100,330,1200,900],style:'plank'});
   l.c('shanty',700,560,30,16); l.c('shanty',1010,660,30,16); l.c('junkheap',850,580,30,18); l.c('junkheap',300,610,28,16); l.c('shanty',1300,620,28,14); } },
 10: { biome: 'ragpickers', name: 'Warehouse Yard', spawn: [200, 512], hint: { boss: [1290, 512] }, fn(l) {
   l.b(520,300,1000,640); [[150,200,320,330],[150,700,320,830],[1150,170,1300,290],[1150,730,1300,850],[560,140,880,200],[560,740,880,800]].forEach((a) => l.b(...a,'junk'));
   l.b(96,128,150,200); l.b(1340,128,1440,180); l.b(1340,850,1440,896);
   l.z('road',{r:[96,440,520,590],style:'plank'}); l.z('road',{r:[1000,440,1440,590],style:'plank'}); l.z('road',{r:[400,590,1100,720],style:'plank'});
   l.c('junkheap',420,380,30,18); l.c('junkheap',1080,400,30,18); l.c('shanty',420,660,30,16); l.c('shanty',1100,670,30,16); l.p('cart',700,690); l.p('cart',860,250);
   l.b(1100,330,1150,380,'vine'); } },
 11: { biome: 'clerks', name: 'Marble Plaza and Colonnades', spawn: [176, 512], fn(l) {
   [[96,128,420,260],[96,764,420,896],[1116,128,1440,260],[1116,764,1440,896],[470,128,1066,168],[470,856,1066,896]].forEach((a) => l.b(...a));
   [[96,330,260,360],[96,664,260,694],[1276,330,1440,360],[1276,664,1440,694]].forEach((a) => l.b(...a,'hedge'));
   l.z('rug',{r:[96,488,700,536],color:'#7a1f2c',trim:'#d9ac40'}); l.z('rug',{r:[836,488,1440,536],color:'#7a1f2c',trim:'#d9ac40'});
   l.z('inlay',{x:768,y:512,r:132,color:'#d9ac40',squash:.74,points:8}); l.z('inlay',{x:768,y:512,r:200,color:'#d9ac40',squash:.74,points:12});
   l.c('fountain',768,512,64,42); [348,468,588,948,1068,1188].forEach((x) => { l.c('column',x,320,16,10); l.c('column',x,704,16,10); });
   l.c('planter',330,430,22,12); l.c('planter',330,594,22,12); l.c('planter',1206,430,22,12); l.c('planter',1206,594,22,12);
   l.p('bench',640,420); l.p('bench',896,420); l.p('bench',640,610); l.p('bench',896,610); } },
 12: { biome: 'sewers', name: 'Central Canal, Three Bridges', spawn: [152, 312], hint: { boss: [1256, 704] }, fn(l) {
   l.canalH(430,130,96,1440,[[272,352],[704,784],[1112,1192]],'canal','wood');
   [[330,128,370,290],[780,128,820,330],[1130,128,1170,290],[430,690,470,896],[900,630,940,800],[1180,630,1220,780]].forEach((a) => l.b(...a));
   l.b(520,170,700,250,'pool'); l.b(1000,780,1180,860,'pool'); l.b(1260,170,1400,240,'pool');
   l.c('barrel',230,420,10,7); l.c('barrel',1380,610,10,7); l.c('pillar',620,700,16,10); l.c('pillar',1030,300,16,10);
   l.p('sluice',520,300,{w:64}); l.p('sluice',1000,860,{w:64}); l.p('sluice',210,880,{w:64}); } },
 13: { biome: 'buried', name: 'Sunken Plaza around the Bonfire', spawn: [176, 512], fn(l) {
   [[96,128,460,300],[1076,128,1440,300],[96,724,460,896],[1076,724,1440,896],[560,128,600,250],[936,128,976,250],[560,774,600,896],[936,774,976,896]].forEach((a) => l.b(...a));
   l.b(240,340,330,416,'rock'); l.b(240,608,330,684,'rock'); l.b(1180,430,1300,470,'rock'); l.b(1180,554,1300,594,'rock');
   l.z('plaza',{r:[470,320,1066,704],style:'sunkcobble'}); l.z('inlay',{x:768,y:512,r:150,color:'#7e6446',squash:.7,points:8});
   l.c('bonfire',768,512,30,16); l.c('tent',640,620,26,12); l.c('tent',900,420,26,12); l.c('crate',640,420,12,9); l.c('barrel',900,620,10,7); l.c('stall',1190,512,30,18); } },
 14: { biome: 'buried', name: 'Collapsed Streets and Market', spawn: [176, 512], fn(l) {
   [[96,128,560,330],[980,128,1440,330],[96,700,560,896],[980,700,1440,896]].forEach((a) => l.b(...a));
   l.b(330,420,470,470,'rock'); l.b(330,554,470,604,'rock'); l.b(1100,400,1260,450,'rock'); l.b(1100,574,1260,624,'rock'); l.b(740,330,796,372); l.b(740,652,796,700);
   l.z('plaza',{r:[560,330,980,700],style:'sunkcobble'}); l.z('road',{r:[96,420,560,604],style:'sunkcobble'}); l.z('road',{r:[980,420,1440,604],style:'sunkcobble'});
   [[640,420],[880,420],[640,610],[880,610]].forEach(([x,y]) => l.c('stall',x,y,32,18)); l.c('bonfire',768,512,24,14); l.c('bonfire',1300,512,22,12); l.c('tent',250,350,24,12); l.c('tent',250,660,24,12); } },
 15: { biome: 'githyanki', name: 'Astral Citadel and Portal Chamber', spawn: [176, 512], fn(l) {
   l.b(544,160,992,344,'rift'); l.b(544,680,992,864,'rift');
   [[96,128,420,300],[96,724,420,896],[1116,128,1440,300],[1116,724,1440,896]].forEach((a) => l.b(...a));
   [[640,420],[896,420],[640,604],[896,604]].forEach(([x,y]) => l.c('pillar',x,y,17,11)); l.c('portal',1300,540,42,12);
   l.z('rune',{x:1300,y:480,r:120,color:'#9a5cff',points:5,squash:.62}); l.z('conduit',{pts:[[1250,500],[896,420],[640,420],[420,512],[200,512]],color:'#4fe6ff',w:3,glow:'#4fe6ff'}); l.z('conduit',{pts:[[1250,540],[896,604],[640,604],[420,520]],color:'#9a5cff',w:3,glow:'#9a5cff'});
   l.z('rune',{x:768,y:512,r:90,color:'#4fe6ff',points:6,squash:.6}); } },
 16: { biome: 'githyanki', name: 'Hideout Hall of the Red Slaad', spawn: [176, 512], hint: { boss: [1250, 512] }, fn(l) {
   [[330,128,420,400],[330,624,420,896],[96,128,250,260],[96,764,250,896],[1180,128,1440,230],[1180,794,1440,896]].forEach((a) => l.b(...a));
   l.b(600,128,984,224,'rift'); l.b(600,800,984,896,'rift');
   l.z('rune',{x:830,y:512,r:200,color:'#9a5cff',points:7,squash:.66}); l.z('rune',{x:830,y:512,r:110,color:'#4fe6ff',points:5,squash:.66});
   l.c('portal',1380,330,40,12); l.c('crystal',560,512,22,12); l.c('crystal',1100,300,22,12); l.c('crystal',1100,724,22,12); l.c('pillar',700,380,17,11); l.c('pillar',960,640,17,11);
   l.z('conduit',{pts:[[560,500],[830,512],[1340,360]],color:'#4fe6ff',w:3,glow:'#4fe6ff'}); } },
 17: { biome: 'undersigil', name: 'Fungal Grove Caverns', spawn: [152, 512], fn(l) {
   [[96,128,330,260],[96,760,380,896],[1180,128,1440,260],[1100,760,1440,896],[480,330,640,470],[900,540,1060,690],[640,700,800,820],[1000,200,1160,330]].forEach((a) => l.b(...a,'rock'));
   l.b(230,330,380,440,'pool'); l.b(700,230,900,330,'pool'); l.b(1180,430,1320,540,'pool');
   [[440,600,24],[760,430,26],[1220,640,24],[300,640,22],[900,800,22],[560,200,22]].forEach(([x,y,r]) => l.c('mushroom',x,y,r,12));
   l.z('patch',{r:[330,560,560,720],color:'#2f6c5c'}); l.z('patch',{r:[960,300,1160,480],color:'#2f6c5c'}); } },
 18: { biome: 'undersigil', name: 'Chamber of the Plea Statue', spawn: [152, 512], fn(l) {
   [[96,128,300,300],[96,724,300,896],[1240,128,1440,300],[1240,724,1440,896],[420,128,560,240],[976,128,1116,240],[420,784,560,896],[976,784,1116,896]].forEach((a) => l.b(...a,'rock'));
   l.b(480,560,700,680,'pool'); l.b(836,560,1056,680,'pool'); l.b(560,330,660,380,'rock'); l.b(876,330,976,380,'rock');
   l.c('plea_statue',768,440,34,14); l.z('rune',{x:768,y:470,r:100,color:'#a8b8ff',points:7,squash:.55}); l.c('mushroom',420,420,22,12); l.c('mushroom',1110,420,22,12); l.c('mushroom',768,760,24,12); l.c('stalagmite',380,640,14,8); l.c('stalagmite',1160,640,14,8); } },
 19: { biome: 'undersigil', name: 'Hall of the Two Great Stone Faces', spawn: [152, 512], fn(l) {
   [[96,128,420,330],[96,694,420,896],[420,128,700,200],[840,128,1116,200],[560,380,640,450],[900,600,980,670],[1116,700,1440,896],[1240,128,1440,230]].forEach((a) => l.b(...a,'rock'));
   l.b(500,700,760,810,'pool'); l.b(1000,300,1180,390,'pool'); l.c('stone_faces',768,230,86,26); l.z('rune',{x:768,y:300,r:110,color:'#3ef0c8',points:6,squash:.5});
   l.c('mushroom',1200,560,24,12); l.c('mushroom',330,520,22,12); l.c('mushroom',680,610,22,12); l.c('stalagmite',1000,480,14,8); l.c('stalagmite',460,330,14,8); } },
 20: { biome: 'undersigil', name: "Founder's Door Cavern", spawn: [152, 512], hint: { boss: [1290, 560] }, fn(l) {
   [[96,128,330,250],[96,774,330,896],[420,128,640,210],[420,814,640,896],[1000,820,1440,896],[760,350,840,430],[760,600,840,680]].forEach((a) => l.b(...a,'rock'));
   l.b(480,450,640,570,'pool'); l.b(900,240,1040,330,'pool'); l.c('founders_door',1300,260,52,16); l.p('glowrune',1260,420,{rx:46,color:'#9a5cff',squash:.5});
   [[960,440],[1100,700],[620,330],[900,780]].forEach(([x,y]) => l.c('stalagmite',x,y,15,8)); l.c('mushroom',420,640,24,12); l.c('mushroom',560,720,20,12); } },
 21: { biome: 'xorn', name: 'Branching Rail Shafts', spawn: [152, 512], fn(l) {
   [[96,128,540,400],[680,128,980,400],[1120,128,1440,400],[96,624,400,896],[540,624,860,896],[1000,624,1440,896]].forEach((a) => l.b(...a,'rock'));
   l.z('rails',{r:[96,497,1440,527]}); l.z('rails',{r:[595,150,625,497]}); l.z('rails',{r:[1035,150,1065,497]});
   l.c('minecart',360,512,26,12); l.c('minecart',1250,512,26,12); l.p('ore',620,200); l.p('ore',1050,220); l.c('amethyst',610,190,16,8); l.c('goldore',1050,200,16,8); l.c('quartz',470,700,14,8); l.c('amethyst',700,760,14,8); l.c('goldore',1200,720,14,8); } },
 22: { biome: 'xorn', name: 'Crystal Heart Cavern', spawn: [152, 512], fn(l) {
   [[96,128,330,330],[96,694,330,896],[1206,128,1440,330],[1206,694,1440,896],[480,128,1056,230],[480,794,1056,896]].forEach((a) => l.b(...a,'rock'));
   l.b(660,400,876,624,'rock'); l.z('rails',{r:[330,330,1206,360]}); l.z('rails',{r:[330,664,1206,694]}); l.z('rails',{r:[330,345,360,680]}); l.z('rails',{r:[1176,345,1206,680]});
   [[560,300,'amethyst'],[976,300,'goldore'],[560,724,'quartz'],[976,724,'amethyst'],[768,350,'goldore'],[768,680,'quartz']].forEach(([x,y,k]) => l.c(k,x,y,20,10)); l.c('minecart',420,512,26,12); l.c('minecart',1116,512,26,12); } },
 23: { biome: 'bridge', name: 'Island Bridges over the Abyss', spawn: [200, 512], fn(l) {
   const land = [[96,240,400,784],[400,432,632,528],[632,336,904,688],[760,264,840,336],[632,144,904,264],[760,688,840,768],[632,768,904,888],[904,368,1136,448],[904,584,1136,664],[1136,200,1440,824]];
   l.land(land);
   l.z('bridge',{r:[400,432,632,528],dir:'h',style:'stone'}); l.z('bridge',{r:[760,264,840,336],dir:'v',style:'stone'}); l.z('bridge',{r:[760,688,840,768],dir:'v',style:'stone'}); l.z('bridge',{r:[904,368,1136,448],dir:'h',style:'stone'}); l.z('bridge',{r:[904,584,1136,664],dir:'h',style:'stone'});
   l.p('trapplate',516,480,{s:18}); l.p('trapplate',1020,408,{s:16}); l.p('trapplate',1020,624,{s:16}); l.p('trapplate',800,300,{s:14});
   l.b(280,300,330,340,'parapet'); l.b(280,684,330,724,'parapet'); l.b(1340,300,1390,340,'parapet'); l.b(1340,684,1390,724,'parapet'); l.c('pillar',768,420,17,11); l.c('pillar',768,604,17,11); } },
 24: { biome: 'bridge', name: "The Long Span and the Stalker's Landing", spawn: [200, 512], hint: { boss: [1340, 512] }, fn(l) {
   const land = [[96,296,336,728],[336,456,848,568],[848,328,1136,696],[968,248,1016,328],[848,152,1136,248],[1136,424,1264,600],[1264,200,1440,824],[968,696,1016,776],[848,776,1136,888]];
   l.land(land);
   l.z('bridge',{r:[336,456,848,568],dir:'h',style:'stone'}); l.z('bridge',{r:[968,248,1016,328],dir:'v',style:'stone'}); l.z('bridge',{r:[1136,424,1264,600],dir:'h',style:'stone'}); l.z('bridge',{r:[968,696,1016,776],dir:'v',style:'stone'});
   l.p('trapplate',592,512,{s:20}); l.p('trapplate',700,490,{s:16}); l.p('trapplate',1200,512,{s:16});
   l.c('pillar',960,440,17,11); l.c('pillar',960,584,17,11); l.c('pillar',1340,300,17,11); l.c('pillar',1340,724,17,11); l.b(1050,360,1100,400,'parapet'); l.b(1050,624,1100,664,'parapet'); } },
 25: { biome: 'deadnations', name: 'Pillared Mausoleum Cloister', spawn: [176, 512], fn(l) {
   [[96,128,330,260],[1206,128,1440,260],[96,764,330,896],[1206,764,1440,896]].forEach((a) => l.b(...a));
   l.b(560,380,976,644); l.p('banner',620,380,{color:'#2f6e6a'}); l.p('banner',768,380,{color:'#2f6e6a'}); l.p('banner',916,380,{color:'#2f6e6a'});
   ring(768,512,300,215,16,0.1,[]).forEach(([x,y]) => { if (!(x > 530 && x < 1006 && y > 350 && y < 674)) l.c('bonecolumn',x,y,16,10); });
   l.z('rug',{r:[96,488,560,536],color:'#1f4a4a',trim:'#9fb0a0'}); l.z('rug',{r:[976,488,1440,536],color:'#1f4a4a',trim:'#9fb0a0'}); l.z('inlay',{x:768,y:512,r:60,color:'#3ee0c8',squash:.7,points:6}); } },
 26: { biome: 'deadnations', name: 'Funerary Courtyards', spawn: [176, 304], fn(l) {
   l.b(96,330,620,370); l.b(760,330,1440,370); l.b(96,654,680,694); l.b(820,654,1440,694);
   [[240,230],[480,230],[720,230],[960,230],[1200,230]].forEach(([x,y]) => l.c('sarcophagus',x,y,40,16)); [[300,512],[560,512],[820,512],[1080,512],[1300,512]].forEach(([x,y]) => l.c('sarcophagus',x,y,40,16)); [[240,780],[480,780],[740,780],[1000,780],[1240,780]].forEach(([x,y]) => l.c('bonecolumn',x,y,16,10));
   l.z('rug',{r:[96,226,1440,262],color:'#1f4a4a',trim:'#9fb0a0'}); l.z('inlay',{x:690,y:350,r:40,color:'#3ee0c8',squash:.7}); l.z('inlay',{x:750,y:674,r:40,color:'#3ee0c8',squash:.7}); } },
 27: { biome: 'sanctum', name: 'Processional Hall of Coffins', spawn: [176, 512], fn(l) {
   l.b(96,128,1440,208); l.b(96,816,1440,896);
   l.z('rug',{r:[96,468,1440,556],color:'#0e3a2c',trim:'#d8a838'}); l.z('ley',{pts:[[96,440],[1440,440]],color:'#35f0a0',w:2,glow:'#d8a838'}); l.z('ley',{pts:[[96,584],[1440,584]],color:'#35f0a0',w:2,glow:'#d8a838'});
   [450,768,1086].forEach((x) => { l.c('coffin',x,262,44,22); l.c('coffin',x,762,44,22); }); [310,610,930,1230].forEach((x) => { l.c('pillar',x,360,17,11); l.c('pillar',x,664,17,11); });
   l.c('altar',1380,512,24,16); l.b(1300,330,1440,400); l.b(1300,624,1440,694); } },
 28: { biome: 'sanctum', name: 'Crystalline Heart Sanctum', spawn: [176, 512], hint: { boss: [1250, 300] }, fn(l) {
   [[96,128,330,260],[96,764,330,896],[1206,128,1440,200],[1206,824,1440,896]].forEach((a) => l.b(...a));
   [[330,300],[330,724],[1206,300],[1206,724],[768,170],[768,854]].forEach(([x,y]) => l.z('ley',{pts:[[768,512],[Math.round((768+x)/2+(y<500?-30:30)),Math.round((512+y)/2)],[x,y]],color:'#35f0a0',w:3,glow:'#d8a838'}));
   l.z('inlay',{x:768,y:512,r:180,color:'#d8a838',squash:.66,points:10}); l.z('inlay',{x:768,y:512,r:110,color:'#35f0a0',squash:.66,points:6});
   l.c('heart',768,520,60,36); [[560,420],[976,420],[560,620],[976,620]].forEach(([x,y]) => l.c('pillar',x,y,17,11)); [[420,200],[1116,200],[420,830],[1116,830]].forEach(([x,y]) => l.c('coffin',x,y,40,20)); } }
};

[LAYOUTS[17], LAYOUTS[18]] = [LAYOUTS[18], LAYOUTS[17]]; // map 17 is the Plea Statue map, map 18 the Wererat Warren

/* =====================================================================================
   APPLY
   ===================================================================================== */
const files = fs.readdirSync(DIR).filter((f) => /^\d\d-.*\.json$/.test(f)).sort();
const report = [];
for (const f of files) {
  const order = parseInt(f.slice(0, 2), 10);
  if (order === 1) continue; // JJ's painted Hive Ward is never touched
  const spec = LAYOUTS[order]; if (!spec) throw new Error('no layout for map ' + order);
  const lv = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const lay = new Lay(); lay.hint = spec.hint || {}; spec.fn(lay);
  const spawn = { x: spec.spawn[0], y: spec.spawn[1] };
  const ctx = placeEntities(lv, lay, spawn, order * 7919 + 13);
  lv.map = { width: lv.map.width || 1536, height: lv.map.height || 1024, bounds: BOUNDS.slice(), spawn, layout: spec.name, walls: lay.walls, circles: lay.circles };
  const def = BIOME_DEF[spec.biome], pal = BIOME_PAL[spec.biome];
  lv.biome = spec.biome;
  lv.zones = lay.zones;
  lv.props = scatter(lv, ctx, spec.biome, lay).map((p) => { const o = { t: p.t, x: Math.round(p.x), y: Math.round(p.y) }; for (const k of Object.keys(p)) if (!['t', 'x', 'y'].includes(k)) o[k] = p[k]; return o; });
  lv.atmosphere = Object.assign({}, def.atmos, lay.atmos || {});
  lv.theme = { backdrop: null, style: spec.biome, wallStyle: def.wallStyle, bgColor: def.bg, ambientTint: def.tint, rain: def.atmos.kind === 'rain', rainColor: '#9bbce8',
    floorBase: pal[0], wallTop: pal[1], wallTrim: pal[2], lanternColor: pal[3], lanterns: [] };
  fs.writeFileSync(path.join(DIR, f), JSON.stringify(lv, null, 2) + '\n');
  report.push({ map: order, biome: spec.biome, layout: spec.name, walls: lay.walls.length, circles: lay.circles.length, props: lv.props.length, reach: ctx.dist.size });
}
console.table(report);
