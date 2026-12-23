'use strict';
// Faithfully ported custom pixel art & canvas renderers from JJ Haas's upstream commit a0f77e6:
// Crown of Whispers (circlet), Brass Portal Key (portal), Dar'gath's double-ended lance,
// Hive Ward iron gates, lit brass door between braziers, gold route guidance, Old Well landmark,
// and The Rat King (Tyrant: floor telegraphs, multi-layered rat-swarm body, green mender rats).
const JJArt = (() => {
  const tau = Math.PI * 2;
  const round = Math.round;
  const limit = (v, a, b) => Math.max(a, Math.min(b, v));

  const pal = {
    k: '#0b0715', n: '#1b1229', d: '#302039', f: '#42334e', s: '#64516c', l: '#8e8399', w: '#fff1c9',
    a: '#552039', p: '#8c3359', r: '#d3547c', R: '#ff8b9c', o: '#733615', b: '#ac602b', g: '#e89632',
    y: '#ffdb65', u: '#5b1689', v: '#9339db', V: '#eb76ff', m: '#fc1aa0', W: '#ffecff',
    t: '#343447', i: '#53556c', h: '#848695', e: '#b6ae9e', c: '#c97f41', x: '#57152f', z: '#872342'
  };

  function mk(w, h = w) {
    const a = document.createElement('canvas');
    a.width = w; a.height = h;
    return a;
  }

  function make(rows, mirror = false) {
    const width = Math.max(...rows.map(r => r.length));
    const a = mk((mirror ? 2 : 1) * width - (mirror ? 1 : 0), rows.length);
    const g = a.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((v, x) => {
      if (!pal[v]) return;
      g.fillStyle = pal[v];
      g.fillRect(x, y, 1, 1);
      if (mirror) g.fillRect(a.width - x - 1, y, 1, 1);
    }));
    return a;
  }

  function stamp(g, rows, p, x = 0, y = 0, mirror = false) {
    const w = Math.max(...rows.map(r => r.length));
    rows.forEach((r, ry) => [...r].forEach((ch, rx) => {
      if (!p[ch]) return;
      g.fillStyle = p[ch];
      g.fillRect(x + (mirror ? w - 1 - rx : rx), y + ry, 1, 1);
    }));
  }

  const pic = Art.pics;

  // Crown of Whispers & Brass Portal Key (JJ exact sprites)
  pic.circlet = make([
    '........k', '..k....ky', 'kkyk...kg', 'kgok..kyo', '.kgokkybg',
    '.kybbgbku', '.kgyyykuV', '.kobgggku', '..kyyyygb', '..kkkkkkk'
  ], true);

  pic.portal = make([
    '..........kkk..', '.........kygyk.', '........kgykygk', '........kykVkyk',
    '........kgkyygk', '.......kygkggk.', '......kygkkkk..', '.....kyok......',
    '....kyok.......', '...kyook.......', '..kyokgok......', '.kyok.kk.......',
    '.kgogk.........', '..kkk..........'
  ]);

  // JJ's double-ended steel lance, drawn along its local x axis
  const lancePal = { k: '#110f1a', z: '#b7cedb', j: '#eef9ff', i: '#7395aa', D: '#3e5366' };
  const shaft = pic.lance = mk(80, 9), lg = shaft.getContext('2d');
  lg.fillStyle = '#110f1a'; lg.fillRect(8, 2, 64, 5);
  lg.fillStyle = '#292a3b'; lg.fillRect(9, 3, 62, 3);
  lg.fillStyle = '#7395aa'; lg.fillRect(9, 3, 62, 1);
  const tip = [
    '........k...', '......kkzk..', '....kkjzzkkk', '..kkjzzzikjk',
    'kkzzziiiDkzk', '..kkiiDDikzk', '....kkDDikkk', '......kkik..', '........k...'
  ];
  stamp(lg, tip, lancePal, 0, 0, false);
  stamp(lg, tip, lancePal, 68, 0, true);
  for (const x of [12, 15, 63, 66]) { lg.fillStyle = '#d4ad62'; lg.fillRect(x, 2, 1, 4); }
  for (let x = 32; x < 46; x += 2) { lg.fillStyle = '#a67852'; lg.fillRect(x, 3, 1, 3); }

  // Rat King layered sprites (JJ exact pixel art)
  const head = make([
    '.................kkk',
    '..........kk....kkdk',
    '.........kffk.kkkdfd',
    '........kkdffkkfffsf',
    '...kkkkkknndfllsfffk',
    '..kssffkfddnffffddff',
    '.klfffnkdfnndfsddndf',
    'klfkkdkdfsknddfdkknd',
    'kfkrRpkfddfknnddkdff',
    'kdprrrknffddknddksfd',
    'knpppkdfndffkkfndfdf',
    'kdaapkkdsfnndkkkkdff',
    '.knapkfnffkkdssskkdd',
    '..knkkddnkmmkfffkkkk',
    '...kkfddkkmWWmkkdnff',
    '....kfnddfkummmkfflf',
    '...kfnkdfsdkkkdfslss',
    '..kddknndffdfndflfdf',
    '...kkddkdnkfnflfddfk',
    '....kdknfkdnklssskpp',
    '...kknddkdffldfdkpRr',
    '....kdnknndkdflffkap',
    '.....kndkdfndddnnkkk',
    '......kdnkkkknnkwwew',
    '.....kknnkaakkkkewwk',
    '.......kdkkaarkkeewk',
    '........kkdkpprpkkek',
    '.........kdnkarrpppa',
    '..........kkdkkaaaar',
    '...........kknnkkkkk',
    '.............kknddfd',
    '...............kknkf',
    '.................kkk'
  ], true);

  const shoulder = make([
    '.......kkkkkkkkk.....', '....kkkyyyggbggokk...', '...kyggbboottttgbk...',
    '..kyobtiiihhhhitygk..', '.kybithhhiiioiiittyk.', '.kboihiiiochttttttbk.',
    'kyoihioooiitttiottygk', 'kgoiioctttiioootttgbk', 'kboittttdittttdttkgok',
    'kyboottkttdtttddkgook', 'kbyggbbooddddkkkgobgk', '.kobygggbbooogggbbok.',
    '..kkkobgyyyyyggboook.', '.....kkkboooooobkkk..', '........kkkkkkkk.....'
  ]);

  const fist = make([
    '.....kkkkkkkkk...', '....kccboggyggk..', '...kgottttthibk..', '..kgtiihoitttok..',
    '..kbbgbggggggokk.', '.kddkddkddkkddnk.', 'kfdkkffkffkkfdndk', 'klfkklfkllkklfndk',
    'ksdkkdfkddkkfdnnk', 'kddknddkddkkddnnk', 'kkekndnknnkkndnkk', '.kwkkekkekkkekkk.',
    '..kkkwkkwkkkwk...', '....kk..kk..kk...'
  ]);

  const heart = make([
    '.....k.....', '....kvk....', '...kvVVk...', '..kuVWWVk..', '.kuvWWWVvk.',
    'kuvvWWVvvuk', '.kuvVVvvuk.', '..kuvvvuk..', '...kuvuk...', '....kuk....', '.....k.....'
  ]);

  const cloak = Array.from({ length: 5 }, (_, frame) => {
    const a = mk(78, 40), g = a.getContext('2d');
    for (let i = 0; i < 40; i++) {
      const end = 26 + Math.floor(i * 0.31 + Math.sin(i * 0.22 + frame * 1.256) * 1.9);
      for (const s of [-1, 1]) for (let j = 0; j < end; j++) {
        if (i > 33 + ((j * 7) % 8) && j % 6 > 1) continue;
        const fold = Math.floor(j - i * 0.18) % 8;
        g.fillStyle = j >= end - 1 || i > 37 ? pal.k : j >= end - 3 ? pal.z : fold < 2 ? pal.x : fold < 4 ? pal.a : pal.n;
        g.fillRect(39 + s * j, i, 1, 1);
      }
    }
    return a;
  });

  function ring(c, x, y, r, col, width = 1, h = r) {
    c.strokeStyle = col; c.lineWidth = width;
    c.beginPath(); c.ellipse(x, y, r, h, 0, 0, tau); c.stroke();
  }

  function marker(c, x, y, t, col, api) {
    const rise = api.reduce ? 0 : round(Math.sin(t * 3) * 3);
    c.save(); c.translate(round(x), round(y) + rise);
    api.light(0, 0, 19, col, 0.22);
    for (let k = -8; k <= 8; k++) {
      const w = 6 - Math.floor(6 * Math.abs(k) / 8);
      api.draw(-w, k, w * 2 + 1, 1, '#161423');
      if (w > 1) api.draw(1 - w, k, 2 * w - 1, 1, k > 0 ? col : '#fff5c9');
      if (w > 3) api.draw(3 - w, k, 2 * w - 5, 1, '#753e28');
    }
    c.restore();
  }

  // JJ's pulsing gold chevron route guide
  function drawGuidance(c, game, api) {
    const p = game.p, t = game.t;
    const goal = game.getRouteGoal ? game.getRouteGoal() : null;
    if (!goal || !goal.to || game.enteringBrassDoor) return;
    const dx = goal.to.x - p.x, dy = goal.to.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 105 || game.enemies.some(e => e.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < 92)) return;
    const a = Math.atan2(dy, dx);
    const ux = Math.cos(a), uy = Math.sin(a);
    let x = p.x + ux * 64, y = p.y + uy * (uy < 0 ? 72 : 52) - 6;
    if (game.blocked && game.blocked(x, y, 4)) return;
    c.save();
    c.translate(round(x), round(y));
    c.rotate(a);
    c.globalAlpha = api.reduce ? 0.8 : 0.78 + Math.sin(t * 3) * 0.12;
    for (let j = 0; j < 2; j++) for (let i = -6; i < 7; i++) {
      const xx = -j * 8 - Math.abs(i);
      api.draw(xx - 1, i - 1, 6, 3, '#30202a');
    }
    for (let j = 0; j < 2; j++) for (let i = -6; i < 7; i++) {
      api.draw(-j * 8 - Math.abs(i), i, 4, 1, j ? '#eda747' : '#fff1a7');
    }
    c.restore();
  }

  // JJ's iron-barred Hive Ward gates (East gate / West gate)
  function drawGate(c, gate, t, api) {
    const left = round(gate.left), right = round(gate.right), y = round(gate.y), mid = round((right + left) / 2);
    const part = round((right - mid - 10) * (gate.lift || 0)), height = 46;
    c.save(); c.translate(0, y);
    for (const s of [-1, 1]) {
      const start = mid + part * s, end = s < 0 ? left : right, w = Math.abs(end - start), x = Math.min(start, end);
      api.draw(x, 0, w, 6, '#1212247d');
      if (w > 14) {
        for (let i = 0; i < w - 4; i += 12) {
          const bx = start + i * s;
          api.draw(bx - 3, -height, 6, height, '#100e1c');
          api.draw(bx - 2, -height, 3, height - 2, '#524853');
          api.draw(bx - 1, -height, 1, height - 3, '#857071');
          for (let q = 0; q < 7; q++) {
            const z = Math.floor(q * 0.68);
            api.draw(bx - z, -height - 7 + q, z * 2 + 1, 1, q < 5 ? '#ad8756' : '#281d26');
          }
        }
        for (const yy of [-37, -13]) {
          api.draw(x, yy, w, 8, '#171320');
          api.draw(x, yy + 1, w, 4, '#584037');
          api.draw(x, yy + 1, w, 1, '#b68857');
          for (let u = x + 6; u < x + w; u += 12) api.draw(u, yy + 2, 2, 2, '#bd9b65');
        }
      }
      api.draw(end - 7, -53, 14, 55, '#130e18');
      api.draw(end - 5, -52, 10, 51, '#715442');
      api.draw(end - 4, -50, 6, 47, '#342934');
      api.draw(end - 9, -54, 18, 6, '#231c26');
      api.draw(end - 8, -53, 16, 2, '#d49557');
      const color = gate.open ? '#6df7d8' : '#ff6842';
      api.draw(end - 4, -63, 8, 8, color);
      api.light(end, -60, 24, color, 0.48);
    }
    if (!gate.open) {
      api.draw(mid - 12, -39, 24, 27, '#271923');
      api.draw(mid - 10, -37, 20, 23, '#c88b4a');
      api.draw(mid - 9, -36, 18, 21, '#762637');
      if (pic.skull) api.sprite(pic.skull, mid, -26, 1.14);
      api.light(mid, -25, 28, '#ff4823', 0.20 + 0.05 * Math.sin(t * 4));
    }
    c.restore();
  }

  // JJ's lit arched brass door between two flickering braziers
  function drawBrassDoor(c, door, t, openGlow, entering, api) {
    const x = round(door.x), y = round(door.y);
    c.save(); c.translate(x, y);
    // Twin iron braziers flanking the brass door
    for (const dx of [-76, 76]) {
      api.draw(dx - 11, -18, 22, 18, '#17111d');
      api.draw(dx - 9, -16, 18, 13, '#4c3834');
      api.draw(dx - 13, -23, 26, 7, '#251a24');
      api.draw(dx - 11, -22, 22, 3, '#b8834a');
      // Flame bowl
      api.draw(dx - 7, -30, 14, 8, '#d94d18');
      api.draw(dx - 5, -34 + round(Math.sin(t * 9 + dx) * 2), 10, 9, '#ff9c34');
      api.draw(dx - 2, -37 + round(Math.cos(t * 11 + dx) * 2), 4, 6, '#fff2ad');
      api.light(dx, -32, 54, '#fd7214', 0.45 + Math.sin(t * 5 + dx) * 0.09);
      for (let k = 0; k < 6; k++) {
        const f = (t * 0.62 + k * 0.164) % 1;
        api.draw(dx + Math.sin(k * 38 + t) * 8, -36 - f * 26, 2, 3, '#ffd085');
      }
    }
    // Arched brass doorframe (closed or glowing open)
    const archW = 44, archH = 98;
    c.beginPath();
    c.moveTo(-archW, 0); c.lineTo(-archW, -archH * 0.62);
    c.quadraticCurveTo(-archW * 0.92, -archH * 0.88, 0, -archH);
    c.quadraticCurveTo(archW * 0.92, -archH * 0.88, archW, -archH * 0.62);
    c.lineTo(archW, 0); c.closePath();
    c.fillStyle = openGlow > 0.05 ? '#101d2e' : '#3a261e';
    c.fill();
    c.strokeStyle = '#49332a'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = openGlow > 0.05 ? '#ffd986' : '#b8834a'; c.lineWidth = 2; c.stroke();

    if (openGlow > 0.05) {
      c.save();
      c.scale(limit(openGlow, 0.15, 1), 1);
      c.beginPath();
      c.moveTo(-archW + 3, 0); c.lineTo(-archW + 3, -archH * 0.62);
      c.quadraticCurveTo(-(archW - 3) * 0.92, -archH * 0.88, 0, -archH + 3);
      c.quadraticCurveTo((archW - 3) * 0.92, -archH * 0.88, archW - 3, -archH * 0.62);
      c.lineTo(archW - 3, 0); c.closePath();
      c.clip();
      const grad = c.createLinearGradient(0, -archH, 0, 1);
      grad.addColorStop(0, '#090b1a'); grad.addColorStop(0.55, '#0d2438'); grad.addColorStop(1, '#82e4da');
      c.fillStyle = grad; c.fillRect(-archW - 6, -archH - 6, (archW + 6) * 2, archH + 10);
      for (let i = 0; i < 5; i++) {
        const w = 18 + i * 5;
        api.draw(-w, -32 + i * 6, w * 2, 6, '#172339');
        api.draw(-w, -32 + i * 6, w * 2, 2, '#69aab3');
      }
      for (let i = 0; i < 24; i++) {
        const f = (i * 0.37 + t * 0.24) % 1;
        c.globalAlpha = Math.sin(f * Math.PI);
        api.draw(Math.sin(i * 24 + f) * (archW - 8), -archH * 0.9 * f, 2, 3, '#96fff5');
      }
      c.restore();
      api.light(0, -18, 92, '#38e7d8', 0.41 * openGlow);
      api.light(0, 14, 54, '#b2f0f1', 0.21 * openGlow);
      if (!entering) marker(c, 0, -archH - 12, t, '#5bffde', api);
    } else {
      // Closed brass door panels & rivets
      api.draw(-2, -archH + 8, 4, archH - 8, '#261714');
      for (const sx of [-18, 18]) {
        api.draw(sx - 6, -54, 12, 12, '#7d5334');
        api.draw(sx - 4, -52, 8, 8, '#d49d56');
      }
    }
    c.restore();
  }

  // Draw Dar'gath's double-ended steel lance (JJ exact lunge & cyan thrust trail)
  function drawLance(c, comp, t, api) {
    if (!pic.lance) return;
    const lunge = (comp.lanceAtk || 0) > 0;
    const extension = lunge ? Math.sin(Math.PI * Math.pow(1 - comp.lanceAtk / 0.30, 0.59)) : 0;
    const a = comp.lanceAngle != null ? comp.lanceAngle : (comp.face < 0 ? Math.PI : 0);
    c.save();
    c.translate(round(comp.x + comp.face * 5), round(comp.y - 20));
    const angle = lunge ? a : (comp.face < 0 ? -2.42 : -0.72);
    c.rotate(angle);
    const offset = lunge ? Math.max(0, 34 * extension) : -2;
    if (lunge) {
      c.globalAlpha = 0.9 * extension;
      api.light(48 + offset, 0, 22, '#84ebff', 0.45);
      api.draw(18, -2, Math.floor(offset + 34), 4, '#6af6ff');
      api.draw(30, -1, Math.floor(offset + 24), 2, '#d2ffff');
      api.draw(32, -6, Math.floor(offset + 10), 1, '#aff3ff');
      api.draw(30, 6, Math.floor(offset + 14), 1, '#aff3ff');
    }
    c.globalAlpha = 1;
    c.drawImage(pic.lance, round(-40 + offset), -5, 92, 10);
    if (lunge) api.star(54 + offset, 0, extension * 5, '#7cfbff');
    c.restore();
  }

  // Central Old Well landmark in Level 2
  function drawOldWell(c, well, t, api, highlight) {
    const x = round(well.x), y = round(well.y);
    c.save();
    // Outer stone curb shadow
    api.shadow(x, y + 6, 56, 36, 0.55);
    // Stone ring base
    c.fillStyle = '#2d2938';
    c.beginPath(); c.ellipse(x, y + 2, 54, 38, 0, 0, tau); c.fill();
    c.fillStyle = '#534e63';
    c.beginPath(); c.ellipse(x, y - 4, 52, 34, 0, 0, tau); c.fill();
    c.strokeStyle = '#171322'; c.lineWidth = 3; c.stroke();
    // Masonry bricks around rim
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12;
      api.draw(x + Math.cos(a) * 46 - 3, y - 4 + Math.sin(a) * 29 - 2, 6, 4, i % 2 ? '#78718a' : '#3d394c');
    }
    // Dark well shaft + eerie violet glow from below
    c.fillStyle = '#090614';
    c.beginPath(); c.ellipse(x, y - 5, 36, 22, 0, 0, tau); c.fill();
    api.light(x, y - 5, 58, '#9b30ff', 0.42 + 0.1 * Math.sin(t * 3));
    ring(c, x, y - 5, 33, '#d87aff', 1.6, 18);
    // Weathered timber roof posts on sides
    for (const sx of [-42, 42]) {
      api.draw(x + sx - 4, y - 52, 8, 48, '#23161a');
      api.draw(x + sx - 2, y - 51, 4, 46, '#6e4934');
    }
    // Crossbeam
    api.draw(x - 48, y - 56, 96, 8, '#23161a');
    api.draw(x - 46, y - 54, 92, 4, '#8a5d3f');
    if (highlight) {
      ring(c, x, y - 2, 58 + 3 * Math.sin(t * 9), '#ffcb63', 3.2, 42 + 2 * Math.sin(t * 9));
      api.light(x, y - 4, 82, '#ff8e33', 0.45);
    }
    c.restore();
  }

  // JJ's Rat King (Tyrant) renderer: floor telegraphs, multi-layered body, green menders
  const Tyrant = {
    floor(c, game, b, api) {
      const t = b.clock || game.t, a = b.angle || 0;
      const f = limit((b.rkTime || 0) / Math.max(0.01, b.rkDur || 1), 0, 1);
      const x = b.x, y = b.y;
      const center = b.wellCenter || { x: 761, y: 489 };
      const rx = b.arenaRx || 278, ry = b.arenaRy || 174;
      const st = b.rkMode || 'stalk';
      const intro = st === 'omen' || st === 'story';
      const fade = st === 'death' ? limit(2.3 - (b.rkTime || 0), 0, 1) : st === 'omen' ? f : 1;

      c.save();
      c.globalAlpha = 0.72 * fade;
      c.beginPath();
      c.rect(-200, -200, (game.width || 1536) + 400, (game.height || 1024) + 400);
      c.ellipse(center.x, center.y, rx, ry, 0, 0, tau);
      c.fillStyle = '#06041f99';
      c.fill('evenodd');

      ring(c, center.x, center.y, rx, '#1a0934', 7, ry);
      ring(c, center.x, center.y, rx, '#a275ce', 2, ry);
      c.setLineDash([4, 6]); c.lineDashOffset = -t * 5;
      ring(c, center.x, center.y, rx - 6, '#a674cb', 1, ry - 5);
      c.setLineDash([]);

      for (let j = 0; j < 28; j++) {
        const v = j * tau / 28, u = center.x + Math.cos(v) * rx, q = center.y + Math.sin(v) * ry;
        api.light(u, q, 24, '#9332ff', fade * 0.34);
        api.draw(u - 2, q - 4, 5, 9, '#571980');
        api.draw(u - 1, q - 3, 3, 7, '#d599ff');
        api.draw(u - 3, q - 1, 7, 3, '#c376ee');
      }

      // Rising violet wisps from the Old Well
      api.light(center.x, center.y - 16, 125, '#9b30ff', (intro ? 0.74 : 0.34) * fade);
      for (let i = 0; i < 24; i++) {
        const k = (i * 0.312 + t * 0.46) % 1;
        const h = 28 * Math.sin(i * 2.4 + t * 0.73);
        c.globalAlpha = fade * Math.sin(Math.PI * k);
        api.draw(center.x + h, center.y - 14 + Math.cos(i * 2.4 + t * 0.73) * 8 - k * (intro ? 105 : 39), 2, 3, i % 2 ? '#f6bbff' : '#b458ff');
      }
      c.globalAlpha = 1;

      // Dash rat-trail afterimages
      for (const v of (b.trail || [])) {
        c.globalAlpha = limit(v.life / 0.61, 0, 1);
        const rPic = pic['rat' + (Math.floor(t * 10) % 2)] || pic.rat0;
        if (rPic) api.sprite(rPic, v.x + Math.sin(v.seed) * 15, v.y + Math.cos(v.seed) * 12, 0.92, b.face < 0);
      }
      c.globalAlpha = 1;

      // Attack telegraphs (JJ exact visuals)
      if (st === 'charge') {
        const lane = (b.rkReach || 240) + (b.aimAtWell ? 48 : 21);
        c.save(); c.translate(x, y); c.rotate(a);
        api.draw(0, -43, lane, 86, '#ea3e493d');
        for (const s of [-1, 1]) api.draw(0, s * 43, lane, 2, '#ff9276');
        c.globalAlpha = 0.55 + 0.43 * f;
        for (let j = 0; j < lane - 6; j += 23) for (let i = -11; i <= 11; i++) {
          api.draw(j + 10 - Math.abs(i), i, 4, 1, '#ffd49d');
        }
        c.restore();
      } else if (st === 'slam') {
        const r = b.rkReach || 105;
        c.fillStyle = '#f8293d4f';
        c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
        ring(c, x, y, r, '#ff9a6e', 2.5);
        ring(c, x, y, r * f, '#ffcd93', 2);
        for (let i = 0; i < 16; i++) {
          api.star(x + Math.cos(i * tau / 16) * r, y + Math.sin(i * tau / 16) * r, 2, '#fff378');
        }
      } else if (st === 'blast') {
        api.wedge(x, y, a, 0.58, b.rkReach || 287, 2, '#923bfb57', '#f0a1ff');
        api.wedge(x, y, a, 0.58, (b.rkReach || 287) * f, 1, '#ed74fb32', '#ffcbfd');
      } else if (st === 'brood') {
        for (let i = 0; i < 3; i++) {
          const p = (f + i / 3) % 1;
          ring(c, x, y, 18 + p * 52, (b.rkPhase || 1) === 1 ? '#ee84ff' : '#8affbd', 2, 12 + p * 22);
        }
      }

      // Impact pulse shockwave
      const q = b.pulse;
      if (q) {
        const k = limit(q.time / 0.44, 0, 1);
        c.globalAlpha = 1 - k;
        if (q.mind) {
          const r = q.r * Math.min(1, k * 3);
          api.wedge(q.x, q.y, q.a, 0.58, r, r * 0.33, '#e081ffb0', '#fff2ff');
          for (let i = 1; i < 4; i++) api.wedge(q.x, q.y, q.a, 0.58, r * i / 4, r * i / 4 * 0.94, '#e8bfff', '#ebbdff');
        } else {
          const r = q.r * Math.min(1, k * 2.4);
          ring(c, q.x, q.y, r, '#ffe083', 5);
          for (let i = 0; i < 19; i++) {
            const m = i * tau / 19;
            for (let j = 0; j < 9; j++) {
              api.draw(q.x + Math.cos(m + j * 0.019) * r * (0.38 + j * 0.08),
                q.y + Math.sin(m + j * 0.013) * r * (0.38 + j * 0.08), 4, 5, j % 3 ? '#2c1d32' : '#ffbb70');
            }
          }
        }
      }
      c.restore();
    },

    body(c, b, api) {
      const t = b.clock || 0;
      const state = b.rkMode || 'stalk';
      const k = limit((b.rkTime || 0) / Math.max(0.01, b.rkDur || 1), 0, 1);
      const fall = state === 'death', rising = state === 'rise';
      if (state === 'omen' || state === 'story') return;

      if (fall) {
        for (const v of (b.burst || [])) {
          const l = (b.rkTime || 0) - v.delay;
          if (l <= 0 || l > 1.53) continue;
          c.globalAlpha = Math.min(1, (1.53 - l) * 2.1);
          const rx = b.x + v.vx * l, ry = b.y + v.vy * l - 18;
          api.shadow(rx, ry + 4, 7, 2, 0.45);
          const rPic = pic['rat' + (Math.floor(l * 10) % 2)] || pic.rat0;
          if (rPic) api.sprite(rPic, rx, ry, v.size, v.vx < 0);
        }
        c.globalAlpha = 1;
        if ((b.rkTime || 0) > 0.91) {
          api.light(b.x, b.y - 8, 49, '#ffad4a', 0.38);
          api.sprite(pic.circlet, b.x, b.y - 10, 1.57);
          return;
        }
      }

      const jump = state === 'recoil' ? Math.sin(k * Math.PI) * 28 : rising ? Math.sin(k * Math.PI) * 42 : 0;
      const bend = state === 'stunned' ? 15 : state === 'dash' ? 10 : state === 'slam' ? k * 7 : 0;
      const stride = api.reduce ? 0 : round(Math.sin(t * (b.moving ? 11 : 3.7)) * 2.5);
      const tilt = state === 'dash' ? 12 * b.face : state === 'stunned' ? -4 : 0;
      const unarmored = (b.rkPhase || 1) === 2;

      api.shadow(b.x, b.y, 54, 14, 0.65);
      c.save();
      c.translate(round(b.x), round(b.y - jump));
      if (rising && k < 0.46) {
        c.beginPath(); c.rect(-100, 6 - 156 * k / 0.46, 200, 156 * k / 0.46); c.clip();
        c.translate(0, 136 * (1 - k / 0.46));
      }
      if (fall) {
        c.translate(0, (b.rkTime || 0) * 58);
        c.globalAlpha = Math.max(0, 1 - (b.rkTime || 0) * 1.10);
      }

      const coreY = -51 + stride + bend * 0.46;
      // Coiling tails
      for (const side of [-1, 1]) for (let j = 0; j < 36; j++) {
        const tx = side * (41 + j * 1.08 + Math.sin(j * 0.21 + t * 2) * 6);
        const ty = -17 + Math.sin(j * 0.15 + t) * 11;
        const h = Math.ceil((36 - j) / 8);
        api.draw(tx - 2, ty - 2, 5, h + 4, '#120c1a');
        api.draw(tx - 1, ty - 1, 3, h + 1, '#903857');
        api.draw(tx, ty - 1, 2, 1, '#f387a7');
      }
      // Tattered animated cloak
      api.sprite(cloak[Math.floor(t * 5) % 5], 0, -40 + stride, 2.12);
      // Writhing torso of rats
      for (let j = 0; j < 5; j++) {
        const ry = -4 - 13 * j + stride, w = 36 - j * 2;
        api.draw(-w, ry - 11, w * 2, 19, '#160e25');
        const count = j % 2 ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const u = i - (count - 1) / 2, seed = i * 11.3 + j * 24.6;
          const rx = u * 23 + Math.sin(seed + t * 2.9) * 5;
          const yy = ry + Math.sin(t * 4 + seed) * 4;
          const rPic = pic['rat' + (Math.floor(t * 8 + j + i) % 2)] || pic.rat0;
          if (rPic) api.sprite(rPic, rx, yy, 1.6 + Math.sin(seed) * 0.21, u > 0 || (!u && j % 2));
          if (unarmored) api.light(rx, yy - 4, 12, '#cc24fc', 0.44 + 0.14 * Math.sin(t * 5 + seed));
        }
      }
      // Arms, clawed fists, and shattering shoulders
      for (const side of [-1, 1]) {
        const raise = state === 'slam' ? k * 57 : state === 'blast' ? 36 : state === 'brood' ? 23 : state === 'dash' ? 13 : 0;
        const ax = side * (46 + raise * 0.24) + tilt, ay = coreY + 23 - raise + stride * side;
        api.draw(side < 0 ? ax - 11 : ax - 16, Math.min(ay, coreY - 18), 27, Math.abs(ay - coreY + 18) + 5, '#181326');
        for (let row = 0; row < 3; row++) {
          const sy = (coreY - 17) * (1 - row / 3) + ay * row / 3;
          const xx = side * 43 + tilt + (ax - side * 43 - tilt) * row / 3;
          api.draw(xx - 12, sy, 24, 6, '#382540');
          api.draw(xx - 11, sy, 17, 2, '#5c435b');
        }
        api.sprite(fist, ax, ay, 2.1, side > 0);
        if (!unarmored || state === 'break') {
          const v = state === 'break' ? k : 0;
          c.save();
          c.translate(40 * side + tilt + v * side * 87, coreY - 21 - v * (1 - v) * 138 + v * v * 100);
          if (v) { c.rotate(v * side * 5); c.globalAlpha = 1 - v; }
          api.sprite(shoulder, 0, 0, 2.12, side > 0);
          c.restore();
        } else {
          for (let i = 0; i < 3; i++) {
            const rPic = pic['rat' + (Math.floor(t * 8 + i) % 2)] || pic.rat0;
            if (rPic) api.sprite(rPic, side * (32 + 8 * (i % 2)), coreY - 28 + i * 11, 1.6, side < 0);
          }
        }
        if (raise) api.light(ax, ay, 30, state === 'slam' ? '#ff5128' : '#c92dff', 0.41);
      }
      // Glowing psychic heart orb
      const orb = state === 'blast' ? 1 + 1.04 * k : unarmored ? 1.29 : 1;
      api.sprite(heart, tilt, coreY + 4, 2.22 * orb);
      api.light(tilt, coreY + 3, 38 * orb, '#b425ff', 0.5 + 0.2 * Math.sin(t * 5));
      api.star(tilt, coreY + 3, 3, '#ffecff');

      // Rat King head, eyes, whiskers, and Crown of Whispers
      const hx = tilt + b.face * 3, hy = -95 + bend + stride;
      api.sprite(head, hx, hy, 2.12, b.face < 0);
      for (const side of [-1, 1]) {
        api.light(hx + side * 13, hy - 4, 12, '#ff12ae', 0.76);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 16; j++) {
          api.draw(hx + side * (10 + j * 1.54), hy + 12 + i * 3 + (i - 1.4) * j * 0.34, 2, 1, '#e8abbc');
        }
      }
      c.save(); c.translate(hx - 3, hy - 31); c.rotate(-0.106);
      api.sprite(pic.circlet, 0, 0, 2.24);
      c.restore();

      if (state === 'stunned') {
        for (let i = 0; i < 3; i++) {
          api.star(hx + Math.sin(t * 5 + i * tau / 3) * 30, hy - 46 + Math.cos(t * 5 + i * tau / 3) * 7, 5, '#ffea65');
        }
      }
      if (state === 'charge') {
        const s = b.face;
        for (let i = 0; i < 3; i++) for (let j = -7; j <= 7; j++) {
          const v = s * (40 + i * 9 - Math.abs(j));
          api.draw(v - 1, 12 + j, 5, 2, '#451121');
          api.draw(v, 12 + j, 3, 1, i === 2 ? '#ffefbb' : '#ff734e');
        }
      }
      if (b.flash > 0.04) {
        api.light(0, -64, 62, '#fff8bc', 0.56);
        api.star(-12, coreY, 9);
      }
      c.restore();
    },

    mender(c, e, target, t, api) {
      if (target && target.hp > 0) {
        c.save();
        c.setLineDash([3, 6]); c.lineDashOffset = -t * 25;
        c.lineWidth = 1.5; c.strokeStyle = '#90ffb4';
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(target.x, target.y); c.stroke();
        c.restore();
      }
      api.light(e.x, e.y - 7, 30, '#28ff78', 0.55);
      const rPic = pic['rat' + (Math.floor(t * 8) % 2)] || pic.rat0;
      if (rPic) api.sprite(rPic, e.x, e.y - 8, 1.66, e.face < 0);
      api.draw(e.x - 6, e.y - 27, 13, 5, '#4cff8b');
      api.draw(e.x - 2, e.y - 31, 5, 13, '#90ffba');
    }
  };

  return { drawGuidance, drawGate, drawBrassDoor, drawLance, drawOldWell, marker, Tyrant };
})();
