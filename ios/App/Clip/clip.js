// The Rule Runner demo: three rules, fourteen gates, then the parcel is delivered.
// The rules and the course come from site/rules.js. The full game draws with WebGL, which an App Clip without a web view can't use,
// so this file has a small 3D painter of its own with the same camera, colours and models.
{
const { COLORS, course } = Rules, HEX = ['#e5382c', '#2360d6', '#ffbf1a', '#1c9a52'], INK = '#17265c', SKY = '#59c3d3', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const LANE = 2.6, FAR = 105, GATES = 14, MAX = 3;
let W = 0, H = 0, clock = 0, last = 0, wall = 0, g = null, seed = 0, shown = '', tip = '', tipFor = 0, news = 0, pop = null, plate = 0, bits = [], shake = 0, zoom = 66, ended = false, seen = {}, stretch = 1;

// ---- sound: the notes of site/audio.js, without the hiss
const hz = m => 440 * 2 ** ((m - 69) / 12), tone = (f, at, len, type, vol, to) => native.tone(f, to || f, len, type, vol * .8, at);
const FX = {
  lane: () => tone(900, 0, .05, 'sine', .08, 500), jump: () => tone(260, 0, .2, 'sine', .3, 620), duck: () => tone(420, 0, .18, 'sine', .25, 170), coin: n => tone(hz(84 + [0, 2, 4, 7, 9, 12][n % 6]), 0, .12, 'triangle', .2),
  stamp: n => { tone(170, 0, .12, 'sine', .8, 60); [0, 4, 7].forEach((k, i) => tone(hz(72 + Math.min(n, 12) + k), .05 + i * .055, .22, 'triangle', .22)); },
  wrong: () => { tone(190, 0, .4, 'sawtooth', .22, 70); tone(200, 0, .4, 'square', .1, 66); }, dash: () => tone(200, 0, .35, 'sine', .25, 900), smash: () => tone(110, 0, .15, 'sine', .5, 50),
  rule: () => [67, 72, 76, 79].forEach((n, i) => tone(hz(n), i * .07, .25, 'triangle', .25)), good: () => [72, 79, 84].forEach((n, i) => tone(hz(n), i * .08, .3, 'triangle', .28)), over: () => [67, 64, 60, 55].forEach((n, i) => tone(hz(n), i * .16, .4, 'triangle', .3)),
};

// ---- models, made of boxes, tubes and balls. Every face knows its colour in the light of the game.
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => Math.round(255 * Math.min(1, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055));
const rgb = h => { h = h.slice(1); if (h.length < 4) h = [...h].map(k => k + k).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }, hex = a => '#' + a.map(v => v.toString(16).padStart(2, '0')).join('');
const SUN = [-5, 9, 6].map(v => v / Math.hypot(5, 9, 6)), LOW = rgb('#b9a5d8').map(lin);
const lit = (c, x, y, z) => { const d = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]) * 2, w = .5 + y / 2; return hex(rgb(c).map((v, i) => srgb(lin(v) * ((w + (1 - w) * LOW[i]) * 2.1 + d) / Math.PI))); };
const face = (c, n, ...p) => ({ c: lit(c, ...n), p });
function box(w, h, d, c, x = 0, y = 0, z = 0, on = [], ry = 0) { // on: flat labels, as [side, u, v, width, height, colour]; side 0 is the one facing the camera
  const a = w / 2, b = h / 2, e = d / 2, f = [], co = Math.cos(ry), si = Math.sin(ry), P = (X, Y, Z) => [x + X * co + Z * si, y + Y, z - X * si + Z * co], N = (X, Y, Z) => [X * co + Z * si, Y, -X * si + Z * co];
  const SIDE = [[(u, v) => P(u, v, e), N(0, 0, 1), a], [(u, v) => P(a, v, -u), N(1, 0, 0), e], [(u, v) => P(-a, v, u), N(-1, 0, 0), e]];
  SIDE.forEach(([q, n, r], s) => {
    f.push(face(c, n, q(-r, -b), q(r, -b), q(r, b), q(-r, b)));
    for (const [side, u, v, w2, h2, c2] of on) if (side === s) f.push(face(c2, n, q(u - w2 / 2, v - h2 / 2), q(u + w2 / 2, v - h2 / 2), q(u + w2 / 2, v + h2 / 2), q(u - w2 / 2, v + h2 / 2)));
  });
  f.push(face(c, [0, 1, 0], P(-a, b, e), P(a, b, e), P(a, b, -e), P(-a, b, -e)));
  for (const [side, u, v, w2, h2, c2] of on) if (side === 3) f.push(face(c2, [0, 1, 0], P(u - w2 / 2, b, v + h2 / 2), P(u + w2 / 2, b, v + h2 / 2), P(u + w2 / 2, b, v - h2 / 2), P(u - w2 / 2, b, v - h2 / 2)));
  return { f };
}
const shades = c => [lit(c, -.8, .1, .6), lit(c, 0, 0, 1), lit(c, .95, 0, .3), lit(c, 0, 1, 0)];
const tube = (r0, r1, h, c, x = 0, y = 0, z = 0) => ({ r0, r1, a: [x, y, z], b: [x, y + h, z], s: shades(c) }); // y is the bottom
const ball = (r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1) => ({ r, sx, sy, a: [x, y, z], s: [lit(c, 0, -.35, .7), lit(c, -.4, .75, .5)] });
const parcel = (c, w, h, d, x, y, z, ry) => box(w, h, d, c, x, y + h / 2, z, [[0, 0, 0, w * .16, h, '#f3d9ac'], [3, 0, 0, w * .16, d, '#f3d9ac']], ry);
function house(c, roof, w, h, side) {
  const rows = Math.round(h / 2.6), on = [], ry = -side * .7, co = Math.cos(ry), si = Math.sin(ry), P = (X, Y, Z) => [X * co + Z * si, Y, -X * si + Z * co];
  for (let i = 0; i < 2; i++) for (let j = 0; j < rows; j++) on.push([0, (i + .5) * w / 2 - w / 2, (j + .5) * h / rows - h / 2, w / 4, h / rows / 2, '#fff6cf']);
  return [box(w, h, 5, c, 0, h / 2, 0, on, ry), box(w + .6, .5, 5.6, roof, 0, h, 0, [], ry), box(w, w * .25, 4.9, roof, 0, h + .2 + w * .12, 0, [], ry)];
}
const tree = c => [tube(.26, .18, 2, '#8c5a3c'), ball(1.25, c, 0, 2.9, 0), ball(.85, c, .7, 2.3, .4)];
const NEAR = [
  [tube(1.12, 1.12, .35, INK), tube(1, 1, 3.0, '#e5382c', 0, .35), { f: [face('#ffffff', [0, 0, 1], [-.4, 1.3, 1], [.4, 1.3, 1], [.4, 2.25, 1], [-.4, 2.25, 1]), face(INK, [0, 0, 1], [-.55, 2.6, .95], [.55, 2.6, .95], [.55, 2.8, .95], [-.55, 2.8, .95])] }, tube(1.2, 1.2, .3, '#b9241b', 0, 3.25), ball(1.02, '#e5382c', 0, 3.6, 0, 1, .42)],
  [parcel('#d9984f', 3, 2.4, 3, 0, 0, 0), parcel('#ff9d5c', 2.2, 1.8, 2.2, .2, 2.4, 0, .4), parcel('#59a8ff', 1.4, 1.2, 1.4, -.2, 4.2, 0, .6)],
  [parcel('#ff7fa8', 2.2, 3.4, 2.2, 0, 0, 0, .3), parcel('#d9984f', 1.8, 1.3, 1.8, 1.7, 0, 1.3, -.2)], tree('#2fa866'), tree('#57c06b'),
  [tube(.14, .09, 5, INK), box(1.5, .12, .12, INK, .6, 5), ball(.34, '#ffe88f', 1.25, 4.7, 0)],
], ORDER = [0, 1, 2, 3, 4, 5, 0, 3];
const BIG = s => [house('#ffd98a', '#e5382c', 5, 7.5, s), house('#ff9f86', '#7b3f8f', 4.4, 11, s), house('#9fd4ff', '#2360d6', 6, 6, s), house('#ffffff', INK, 4.6, 9, s)], BIGS = [BIG(-1), BIG(1)];
const props = Array.from({ length: 44 }, (_, i) => { const side = i % 2 ? 1 : -1, big = i % 4 > 1; return { x: side * (big ? 13 + (i * 37 % 5) : 6.2 + (i * 53 % 25) / 10), z: i * 3.1, m: big ? BIGS[side > 0 ? 1 : 0][(i * 7 >> 2) % 4] : NEAR[ORDER[(i * 5 >> 1) % 8]] }; });
const THING = {
  low: [box(2, .85, .7, '#ff8a3c', 0, .45, 0, [[0, -.55, 0, .2, .85, '#7b3f1c'], [0, .55, 0, .2, .85, '#7b3f1c'], [3, -.55, 0, .2, .7, '#7b3f1c'], [3, .55, 0, .2, .7, '#7b3f1c']]), { arc: .2, a: [0, .92, 0], w: .11, c: lit('#7b3f1c', 0, .5, .8) }],
  bar: [tube(.09, .09, 3.5, INK, -1.15), tube(.09, .09, 3.5, INK, 1.15), box(2.5, .2, .2, INK, 0, 3.5), ...[-.68, 0, .68].flatMap(x => [tube(.2, .02, 1.2, '#f7f2e4', x, 2.2), ball(.42, '#f7f2e4', x, 1.85, 0, .85, 1.2), tube(.17, .17, .1, '#2360d6', x, 2.36)])],
  frame: [-1.5, -.5, .5, 1.5].flatMap(k => [tube(.13, .1, 4.3, '#ffc928', k * LANE), ball(.2, '#e5382c', k * LANE, 4.45)]).concat([box(LANE * 3, .22, .22, '#ffc928', 0, 4.2)]),
};
const TRUNK = [
  box(1.35, 1.25, 1.05, '#d9984f', 0, 1.2, 0, [[0, 0, 0, .24, 1.25, '#f3d9ac'], [0, 0, .1, 1.35, .2, '#f3d9ac'], [1, 0, .1, 1.05, .2, '#f3d9ac'], [2, 0, .1, 1.05, .2, '#f3d9ac'], [3, 0, 0, .24, 1.05, '#f3d9ac'], [0, -.4, -.32, .46, .3, '#ffffff'], [0, -.42, -.27, .3, .04, INK], [0, -.46, -.36, .22, .04, INK], [0, .43, .4, .24, .3, '#e5382c']]),
  box(.74, .07, .4, INK, 0, 1.84, -.6), tube(.5, .56, .34, '#2360d6', 0, 1.81), tube(.62, .62, .1, '#2360d6', 0, 2.12)];
const SHOE = [box(.3, .2, .5, '#e5382c', 0, -.5, -.08)];

// ---- camera
let C = [0, 5.5, 8.6], F, R, U, f = 1, fogs = new Map();
function aim(x) {
  const sh = Math.sin(clock * 70) * shake * .35; C = [x * .62 + sh, 5.5, 8.6];
  const d = [x * .5 - C[0], 1.7 - 5.5, -9 - 8.6], n = Math.hypot(...d); F = d.map(v => v / n);
  const m = Math.hypot(F[2], F[0]); R = [-F[2] / m, 0, F[0] / m]; U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; f = H / 2 / Math.tan(zoom * Math.PI / 360);
}
function eye(x, y, z) { x -= C[0]; y -= C[1]; z -= C[2]; const d = Math.max(.6, x * F[0] + y * F[1] + z * F[2]); return [W / 2 + (x * R[0] + z * R[2]) * f / d, H / 2 - (x * U[0] + y * U[1] + z * U[2] - d * d * .0011) * f / d, d]; } // the world bends down with distance
const fogAt = d => Math.max(0, Math.min(12, Math.round((d - 55) / 70 * 12)));
function fog(c, k) { if (!k) return c; let m = fogs.get(c); if (!m) fogs.set(c, m = []); return m[k] ??= (() => { const a = rgb(c), b = rgb(SKY); return hex(a.map((v, i) => Math.round(v + (b[i] - v) * k / 12))); })(); }

function paint(c, model, x, y, z, spin) { // draws the parts in the order they are listed, far to near
  const at = p => { let [a, b, e] = p; if (spin) [a, b, e] = spin(a, b, e); return eye(x + a, y + b, z + e); }, k = fogAt(Math.hypot(x - C[0], z - C[2]));
  for (const q of model) {
    if (q.f) for (const s of q.f) {
      const p = s.p.map(at); if ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) >= 0) continue; // facing away
      c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); c.fillStyle = fog(s.c, k); c.fill();
    }
    else if (q.b) {
      const a = at(q.a), b = at(q.b), ra = q.r0 * f / a[2], rb = q.r1 * f / b[2], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / n, v = -(b[0] - a[0]) / n, flat = Math.min(.9, Math.max(.08, (C[1] - y - q.b[1]) / b[2])), turn = Math.atan2(-v, -u);
      const [l, m, r, top] = q.s; let paintIt = fog(m, k);
      if (ra > 5) { paintIt = c.createLinearGradient(a[0] + u * ra, a[1] + v * ra, a[0] - u * ra, a[1] - v * ra); paintIt.addColorStop(0, fog(l, k)); paintIt.addColorStop(.45, fog(m, k)); paintIt.addColorStop(1, fog(r, k)); }
      c.fillStyle = paintIt; c.beginPath(); c.moveTo(a[0] + u * ra, a[1] + v * ra); c.lineTo(b[0] + u * rb, b[1] + v * rb); c.lineTo(b[0] - u * rb, b[1] - v * rb); c.lineTo(a[0] - u * ra, a[1] - v * ra);
      if (ra > 3) c.ellipse(a[0], a[1], ra, ra * flat, turn, 0, Math.PI); c.closePath(); c.fill();
      if (rb > 3) { c.fillStyle = fog(top, k); c.beginPath(); c.ellipse(b[0], b[1], rb, rb * flat, turn, 0, 7); c.fill(); }
    }
    else if (q.arc) { const a = at(q.a), r = q.arc * f / a[2]; c.strokeStyle = fog(q.c, k); c.lineWidth = q.w * f / a[2]; c.lineCap = 'butt'; c.beginPath(); c.arc(a[0], a[1], r, Math.PI, Math.PI * 2); c.stroke(); }
    else { const a = at(q.a), r = q.r * f / a[2]; c.fillStyle = fog(q.s[0], k); c.beginPath(); c.ellipse(a[0], a[1], r * q.sx, r * q.sy, 0, 0, 7); c.fill(); if (r > 4) { c.fillStyle = fog(q.s[1], k); c.beginPath(); c.ellipse(a[0] - r * .14, a[1] - r * .16, r * q.sx * .76, r * q.sy * .74, 0, 0, 7); c.fill(); } }
  }
}

// ---- the stamps, as the full game draws them
function shapePath(x, s, cx, cy, r) {
  x.beginPath();
  if (s === 0) x.arc(cx, cy, r, 0, 7);
  if (s === 1) x.roundRect(cx - r * .9, cy - r * .9, r * 1.8, r * 1.8, r * .16);
  if (s === 2) for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .62 : r * 1.2; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + r * .08 + Math.sin(a) * k); }
  if (s === 3) { x.moveTo(cx, cy + r * 1.08); x.bezierCurveTo(cx - r * 1.9, cy - r * .1, cx - r * .95, cy - r * 1.45, cx, cy - r * .55); x.bezierCurveTo(cx + r * .95, cy - r * 1.45, cx + r * 1.9, cy - r * .1, cx, cy + r * 1.08); }
  x.closePath();
}
const stamps = new Map();
function stamp(k) {
  const id = [k.c, k.s, k.n].join(); if (stamps.has(id)) return stamps.get(id);
  const cv = document.createElement('canvas'), w = cv.width = 104, h = cv.height = 124, x = cv.getContext('2d'), col = HEX[k.c];
  x.fillStyle = '#ffffff'; x.fillRect(2, 2, w - 4, h - 4); x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= 8; i++) for (const y of [1, h - 1]) { x.beginPath(); x.arc(i * 13, y, 4, 0, 7); x.fill(); }
  for (let i = 0; i <= 9; i++) for (const a of [1, w - 1]) { x.beginPath(); x.arc(a, i * h / 9, 4, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.fillStyle = col; x.globalAlpha = .2; x.fillRect(10, 10, w - 20, h - 20); x.globalAlpha = 1;
  shapePath(x, k.s, w / 2, h / 2, 37); x.fillStyle = col; x.fill(); x.lineWidth = 3.5; x.strokeStyle = INK; x.stroke();
  x.font = `900 ${k.s === 2 ? 41 : 49}px Grandstander`; x.lineWidth = 7.5; x.strokeText(k.n, w / 2, h / 2 + 4); x.fillStyle = '#ffffff'; x.fillText(k.n, w / 2, h / 2 + 4);
  if (k.n === 6 || k.n === 9) { x.lineWidth = 3; x.beginPath(); x.roundRect(w / 2 - 12, h / 2 + 21, 24, 5, 2); x.stroke(); x.fill(); }
  stamps.set(id, cv); return cv;
}

// ---- the run: the same steps as the full game
function route() { // a route that starts with a colour, then a shape, then numbers or a "not", and never stays in one lane for long
  for (let i = 0; i < 60; i++) {
    seed = Math.random() * 2 ** 32 >>> 0; const next = course(seed), q = Array.from({ length: GATES }, next);
    if (q[0].rule.id === 'color' && q[4].rule.id === 'shape' && q[0].safe !== 1 && !q.some((a, k) => k > 1 && a.safe === q[k - 1].safe && a.safe === q[k - 2].safe)) return;
  }
}
function start(same) {
  if (!same) route(); const next = course(seed); g = { gates: [], next, dealt: 0, dist: 0, lane: 1, x: 0, y: 0, vy: 0, duck: 0, safe: 0, slow: 0, clock: 0, dash: 0, lives: MAX, score: 0, streak: 0, top: 0, passed: 0, coins: 0, run: 0, v: 13, marks: [], mode: 'run', after: 0, fall: 0 };
  while (g.gates.length < 3) addGate();
  g.gates.forEach(q => q.cards.forEach(stamp)); ended = false; bits = []; pop = null; tip = ''; showRule(g.gates[0]); tell();
}
function addGate() { if (g.dealt++ < GATES) { const q = g.next(); q.st = q.cards.map(() => ({ fly: 0, fall: 0 })); q.cards.forEach(stamp); g.gates.push(q); } }
function showRule(q) { g.rule = q.rule; if (q.first) { g.marks = []; news = 1.9; if (g.passed) FX.rule(); } }
const mult = () => Math.min(5, 1 + (g.streak / 3 | 0)), say = (t, bad) => { pop = { t, bad, at: 0, len: bad ? 1.5 : .85 }; };
const hint = (k, t, s) => { if (seen[k]) return; seen[k] = 1; tip = t; tipFor = s; };
function burst(n, x, y, z, cols, force = 5) { if (calm) n >>= 2; while (n--) bits.push({ t: .9 + Math.random() * .4, x, y, z, vx: (Math.random() - .5) * force * 1.8, vy: Math.random() * force + 1, vz: (Math.random() - .7) * force, r: Math.random() * 6, c: cols[n % cols.length] }); }
function passGate(q) {
  const ok = g.lane === q.safe, x = (g.lane - 1) * LANE; g.marks[q.i] = ok; g.passed++; plate = ok ? .3 : -.4;
  if (ok) {
    g.streak++; g.top = Math.max(g.top, g.streak); g.run++; const quick = g.dash ? Math.round(100 * g.dash) : 0, pts = (100 + quick) * mult(); g.score += pts;
    say((quick > 65 ? 'Express! ' : quick > 25 ? 'Quick! ' : '') + '+' + pts); burst(26, x, 2, -.5, [HEX[q.cards[q.safe].c], '#ffffff', '#ffc928']); FX.stamp(g.streak); native.buzz('light'); q.st[g.lane].fly = .01;
  } else {
    g.streak = 0; g.slow = 1.1; q.st.forEach((s, i) => { if (i !== q.safe) s.fall = .01; }); burst(18, x, 2, -.5, [INK, '#c5cbe0'], 4); say('It was the ' + ['left', 'middle', 'right'][q.safe] + ' one', true); hurt();
  }
  g.dash = 0; addGate(); if (g.mode !== 'run') return;
  if (g.passed === GATES) { g.mode = 'won'; g.after = 1.5; FX.good(); native.buzz('success'); burst(60, g.x, 2.5, -1, [...HEX, '#ffffff'], 8); return; }
  showRule(g.gates.find(p => !p.done));
}
function hurt() { g.lives--; shake = calm ? 0 : .5; FX.wrong(); native.buzz('heavy'); g.safe = 1.4; if (g.lives <= 0) { g.mode = 'over'; g.after = 1.3; FX.over(); native.buzz('error'); } }
function touchThing(o) {
  if (o.kind === 'coin') { if (Math.abs(g.y + .9 - o.y) > 1.1) return; g.coins++; g.score += 10; FX.coin(g.coins); o.gone = true; return; }
  if (o.kind === 'tape') { o.gone = true; FX.good(); if (g.lives < MAX) { g.lives++; say('Patched up!'); } else { g.score += 200; say('+200'); } return; }
  if (o.kind === 'clock') { o.gone = true; g.clock = 6; FX.good(); say('Slow time'); return; }
  if (g.safe > 0 || (o.kind === 'low' && g.y > .55) || (o.kind === 'bar' && g.duck > 0 && g.y < .4)) return;
  o.gone = true; burst(20, (o.lane - 1) * LANE, 1, -.5, ['#ff8a3c', '#d9984f', '#ffffff']); if (g.dash) { FX.smash(); return; }
  g.streak = 0; g.slow = .35; say(o.kind === 'low' ? 'Jump over cases' : 'Duck under bags', true); hurt();
}
function coach() {
  const n = g.gates.find(q => !q.done); if (!n) return; const left = n.d - g.dist, o = n.items.find(i => !i.gone && i.d > g.dist && i.d - g.dist < 26 && i.lane === g.lane);
  if (g.passed === 0 && left < 40 && left > 12 && g.lane !== n.safe) hint('swipe', 'Swipe left or right to the stamp that fits', 2.6);
  else if (o && o.kind === 'low') hint('low', 'Swipe up to jump', 1.8); else if (o && o.kind === 'bar') hint('bar', 'Swipe down to duck', 1.8);
  else if (g.passed >= 2 && left < 38 && left > 16 && g.lane === n.safe && !tip) hint('dash', 'Sure of your lane? Tap to dash for extra points', 3);
}
function step(dt) {
  clock += dt; shake = Math.max(0, shake - dt); news = Math.max(0, news - dt); plate = Math.abs(plate) <= dt ? 0 : plate - Math.sign(plate) * dt; if (tip && (tipFor -= dt) <= 0) tip = ''; if (pop && (pop.at += dt) > pop.len) pop = null;
  let speed = 0;
  if (g.mode === 'run' || g.mode === 'won') {
    let k = 1; if (g.slow > 0) { g.slow -= dt; k = .4; } if (g.clock > 0) { g.clock -= dt; k *= .62; }
    const n = g.gates.find(q => !q.done), goal = n ? n.speed : 8, was = g.dist; g.v += (goal - g.v) * Math.min(1, dt * 1.5); speed = g.v * k * (g.dash ? 2.5 : 1); g.dist += Math.min(speed * dt, 3); wall += speed * dt;
    g.safe = Math.max(0, g.safe - dt); g.duck = Math.max(0, g.duck - dt); if (g.y > 0 || g.vy > 0) { g.vy -= 32 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (!g.y) g.vy = 0; }
    if (g.mode === 'run') {
      for (const q of g.gates) for (const o of q.items) if (!o.gone && o.d > was && o.d <= g.dist && o.lane === g.lane && g.mode === 'run') touchThing(o);
      if (g.mode === 'run' && n && n.d <= g.dist) { n.done = true; passGate(n); }
      if (g.mode === 'run') coach();
    }
    if (g.gates[0]?.done && g.dist - g.gates[0].d > 9) g.gates.shift();
  }
  if (g.mode !== 'run' && !ended) { if (g.mode === 'over') g.fall = Math.min(1, g.fall + dt * 3.4); if ((g.after -= dt) <= 0) ended = true; }
  g.x += ((g.lane - 1) * LANE - g.x) * (1 - Math.exp(-dt * 17)); stretch += ((g.duck > 0 ? .5 : 1) - stretch) * Math.min(1, dt * 24); zoom += ((g.dash && !calm ? 80 : 66) - zoom) * Math.min(1, dt * 9);
  for (const q of g.gates) for (const s of q.st) { if (s.fly) s.fly += dt * 6; if (s.fall) s.fall += dt * 5; }
  for (const b of bits) { b.t -= dt; b.vy -= 11 * dt; b.x += b.vx * dt; b.y = Math.max(.05, b.y + b.vy * dt); b.z += (b.vz + speed * .55) * dt; } bits = bits.filter(b => b.t > 0); tell();
}
function tell() {
  const s = { left: g.score.toLocaleString('en-US'), leftText: g.streak > 2 ? `points, now ×${mult()}` : 'points', right: g.lives === 1 ? '1 life' : `${g.lives} lives`, tip: tip || (g.passed < GATES ? `Gate ${g.passed + 1} of ${GATES}` : 'Delivered!') };
  const w = W / 3, h = H / 3; s.buttons = [['up', 'Jump', w, 0], ['left', 'Move left', 0, h], ['dash', 'Dash', w, h], ['right', 'Move right', w * 2, h], ['down', 'Duck', w, h * 2]].map(([id, label, x, y]) => ({ id, label, x, y, w, h }));
  if (ended) s.end = g.mode === 'won' ? { title: 'Delivered!', stars: g.run === GATES ? 3 : g.run >= 11 ? 2 : 1, line: `${g.run} of ${GATES} stamps right, ${g.top} in a row, ${g.score.toLocaleString('en-US')} points.`, pitch: `The full game never stops: ${Rules.MAKERS.length} kinds of rules, a new route every day and outfits for your parcel.`, share: `I scored ${g.score.toLocaleString('en-US')} while the rule kept changing. Can you beat that?` }
    : { title: 'Return to sender', line: `The rule was “${g.rule.text}”. You got ${g.run} of ${g.passed} stamps right.` };
  const t = JSON.stringify(s); if (t !== shown) native.ui(shown = t);
}

// ---- drawing
const strip = (c, list) => { c.beginPath(); for (const [x0, x1, z0, z1, y = 0] of list) { const a = eye(x0, y, z0), b = eye(x1, y, z0), d = eye(x1, y, z1), e = eye(x0, y, z1); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); } };
function hazy(c, col) { const a = eye(0, 0, 4)[1], b = eye(0, 0, -FAR)[1], q = c.createLinearGradient(0, a, 0, b), base = lit(col, 0, 1, 0); for (const z of [4, -46, -64, -82, -FAR]) q.addColorStop(Math.max(0, Math.min(1, (eye(0, 0, z)[1] - a) / (b - a))), fog(base, fogAt(8.6 - z))); return q; }
const outline = (c, t, x, y, size, col, w) => { c.font = `900 ${size}px Grandstander`; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = w; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
function airmail(c, x, y, w, h, r) { // the striped envelope edge
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, r); c.clip(); c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h);
  for (const [k, col] of [[0, '#e5382c'], [24, '#2360d6']]) { c.fillStyle = col; c.beginPath(); for (let a = x - h + k - 48; a < x + w + h; a += 48) { c.moveTo(a, y + h); c.lineTo(a + 14, y + h); c.lineTo(a + 14 + h * .47, y); c.lineTo(a + h * .47, y); c.closePath(); } c.fill(); } c.restore();
}
function draw(c) {
  aim(g.x); const t = clock;
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.fillStyle = SKY; c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffffffd9'; for (let i = 0; i < 5; i++) { const x = (i * 113 + t * 5) % (W + 160) - 80, y = 26 + i * 53 % 170, s = .8 + i % 3 * .3; c.beginPath(); for (const [a, b, r] of [[0, 0, 20], [24, 5, 14], [-24, 6, 13]]) { c.moveTo(x + a * s + r * 1.3 * s, y + b * s); c.ellipse(x + a * s, y + b * s, r * 1.3 * s, r * .7 * s, 0, 0, 7); } c.fill(); }
  // ground and belt
  const h0 = eye(0, -.5, -FAR - 20)[1]; c.fillStyle = fog(lit('#7fd19b', 0, 1, 0), 10); c.fillRect(0, h0, W, H - h0); c.fillStyle = hazy(c, '#7fd19b'); strip(c, [[-160, 160, 4, -46, -.5], [-160, 160, -46, -FAR - 20, -.5]]); c.fill();
  const zs = [4, -6, -16, -28, -42, -58, -76, -FAR], side = LANE * 1.5, rows = []; for (let i = 1; i < zs.length; i++) rows.push([zs[i - 1], zs[i]]);
  c.fillStyle = hazy(c, '#5a4a9c'); strip(c, rows.map(([a, b]) => [-side, side, a, b])); c.fill(); c.fillStyle = hazy(c, '#6858ae'); strip(c, rows.map(([a, b]) => [-LANE / 2, LANE / 2, a, b])); c.fill();
  const lines = [], dashes = [], stripes = [[], [], []], off = wall % 5, off2 = wall % 6;
  for (let z = 5 + off; z > -70; z -= 2.5) lines.push([-side, side, Math.min(4, z), Math.min(4, z - .22)]);
  for (let z = 5 + off; z > -80; z -= 5) for (const x of [-LANE / 2, LANE / 2]) if (z - 2.2 < 4) dashes.push([x - .06, x + .06, Math.min(4, z - .5), z - 2.2]);
  for (let z = 6 + off2, i = 0; z > -90; z -= 1.5, i++) if (z - 1.5 < 4) for (const s of [-1, 1]) stripes[i % 4 === 0 ? 0 : i % 4 === 2 ? 1 : 2].push([s * side, s * (side + .55), Math.min(4, z), z - 1.5, .12]);
  c.fillStyle = hazy(c, '#4b3c88'); strip(c, lines); c.fill(); c.fillStyle = hazy(c, '#ffffff'); strip(c, dashes); c.fill(); [['#e5382c', 0], ['#2360d6', 1], ['#ffffff', 2]].forEach(([k, i]) => { c.fillStyle = hazy(c, k); strip(c, stripes[i]); c.fill(); });
  // everything that stands up, far to near
  const all = [];
  for (const p of props) { let z = (p.z - wall) % 136.4; if (z < 0) z += 136.4; z = 14 - z; if (z < -FAR || z > 1) continue; const s = eye(p.x, 0, z), r = 5 * f / s[2]; if (s[0] > -r && s[0] < W + r) all.push([z, () => paint(c, p.m, p.x, -.5, z)]); }
  for (const q of g.gates) {
    const z = g.dist - q.d;
    if (z > -FAR && z < 3.2) all.push([z, () => {
      const big = 1 + Math.min(1, Math.max(0, (-z - 12) / 45)) * .6; paint(c, THING.frame, 0, 0, z, (x, y, e) => [x * big, y * big, e]);
      q.st.forEach((s, i) => { const k = s.fall ? Math.max(0, 1.4 - s.fall * .4) : big, y = 2.35 * (s.fall ? 1 : big) + s.fly * 1.5; if (k <= 0 || s.fly > 5) return; const p = eye((i - 1) * LANE * (s.fall || s.fly ? 1 : big), y, z + .1), u = f / p[2], w = 2.36 * k * u, h = 2.8 * k * u * Math.abs(Math.cos(s.fly * .9)); c.globalAlpha = 1 - fogAt(p[2]) / 13; c.drawImage(stamp(q.cards[i]), p[0] - w / 2, p[1] - h / 2, w, h); }); c.globalAlpha = 1;
    }]);
    for (const o of q.items) {
      const z = g.dist - o.d, x = (o.lane - 1) * LANE; if (o.gone || z < -80 || z > 3) continue;
      if (THING[o.kind]) all.push([z, () => paint(c, THING[o.kind], x, 0, z)]);
      else all.push([z, () => { const [a, b, d] = eye(x, o.y, z), u = f / d, w = Math.max(.12, Math.abs(Math.cos(clock * 3 + o.d))); // gold stamps and helpers spin
        if (o.kind === 'coin') for (const [k, l, col] of [[.62, .74, '#ffc928'], [.42, .54, '#fff3b8'], [.2, .3, '#e5382c']]) { c.fillStyle = col; c.fillRect(a - k * w * u / 2, b - l * u / 2, k * w * u, l * u); }
        else if (o.kind === 'tape') { c.lineWidth = .36 * u; c.strokeStyle = '#e5382c'; c.beginPath(); c.ellipse(a, b, .42 * w * u, .42 * u, 0, 0, 7); c.stroke(); }
        else { c.fillStyle = INK; c.beginPath(); c.ellipse(a, b, .58 * w * u, .58 * u, 0, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(a, b, .45 * w * u, .45 * u, 0, 0, 7); c.fill(); c.fillStyle = '#e5382c'; c.fillRect(a - .04 * u, b - .34 * u, .08 * u, .36 * u); } }]);
    }
  }
  if (!(g.mode === 'run' && g.safe > 0 && Math.sin(t * 28) > .35)) all.push([.01, () => runner(c)]);
  for (const b of bits) all.push([b.z, () => { const [x, y, d] = eye(b.x, b.y, b.z), u = f / d * Math.min(1, b.t * 3); if (d < 2) return; c.save(); c.translate(x, y); c.rotate(b.r + b.t * 7); c.scale(1, Math.max(.2, Math.abs(Math.cos(b.t * 5)))); c.fillStyle = b.c; c.fillRect(-.12 * u, -.085 * u, .24 * u, .17 * u); c.restore(); }]);
  all.sort((a, b) => a[0] - b[0]).forEach(a => a[1]());
  sign(c); c.restore();
}
function runner(c) {
  const pace = wall * .95, moving = g.mode !== 'over', sw = moving ? Math.sin(pace) : 0, up = g.y > 0, lean = (g.lane - 1) * LANE - g.x, rx = g.mode === 'over' ? 1.35 * g.fall : g.dash ? -.28 : -.07, rz = -lean * .13, ry = -lean * .16, wide = 1 + (1 - stretch) * .36, bob = up ? 0 : Math.abs(Math.cos(pace)) * .16, y0 = g.y + (g.mode === 'over' ? .15 : 0);
  const [sx, sy, d] = eye(g.x, .03, 0), u = f / d; c.fillStyle = '#20165059'; c.beginPath(); c.ellipse(sx, sy, .85 * u * (1 - Math.min(.5, g.y * .18)), .42 * u * (1 - Math.min(.5, g.y * .18)), 0, 0, 7); c.fill();
  const cx = Math.cos(rx), kx = Math.sin(rx), cy = Math.cos(ry), ky = Math.sin(ry), cz = Math.cos(rz), kz = Math.sin(rz);
  const spin = (x, y, z) => { x *= wide; y = y * stretch + bob; z *= wide; [x, y] = [x * cz - y * kz, x * kz + y * cz]; [x, z] = [x * cy + z * ky, z * cy - x * ky]; return [x, y * cx - z * kx, y * kx + z * cx]; };
  const limb = (x, y, a, tilt) => (p, q, r) => { const s = Math.sin(a), k = Math.cos(a); [q, r] = [q * k - r * s, q * s + r * k]; const n = Math.sin(tilt), m = Math.cos(tilt); return spin(x + p * m - q * n, y + p * n + q * m, r); };
  const stick = (at, end) => { const a = eye(...at(0, 0, 0).map((v, i) => v + [g.x, y0, 0][i])), b = eye(...at(0, end, 0).map((v, i) => v + [g.x, y0, 0][i])); c.strokeStyle = lit(INK, 0, .2, .9); c.lineWidth = .19 * f / a[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); return b; };
  [-.34, .34].forEach((x, i) => { const a = up ? i ? .7 : -.9 : (i ? -sw : sw) * 1.05, at = limb(x, .62, a, 0); stick(at, -.45); paint(c, SHOE, g.x, y0, 0, at); });
  paint(c, TRUNK, g.x, y0, 0, spin);
  [-.765, .765].forEach((x, i) => { const at = limb(x, 1.35, up ? -2.4 : i ? sw : -sw, Math.sign(x) * .5), b = stick(at, -.45), r = .16 * f / b[2]; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b[0], b[1], r, 0, 7); c.fill(); });
}
function sign(c) { // the rule, always in sight
  c.textAlign = 'center'; c.textBaseline = 'middle'; const q = g.rule, k = plate > 0 ? 1 + Math.sin(plate / .3 * Math.PI) * .07 : 1, dx = plate < 0 && !calm ? Math.sin(plate * 47) * 9 : 0; let size = 30; c.font = `900 ${size}px Grandstander`;
  while (c.measureText(q.text).width > W - 90) c.font = `900 ${--size}px Grandstander`;
  const w = Math.max(c.measureText(q.text).width + 50, 160), h = 84; c.save(); c.translate(W / 2 + dx, 10 + h / 2); c.scale(k, k);
  c.fillStyle = '#17265c55'; c.beginPath(); c.roundRect(-w / 2, -h / 2 + 4, w, h, 12); c.fill(); airmail(c, -w / 2, -h / 2, w, h, 12); c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 6); c.fill();
  c.fillStyle = INK; c.fillText(q.text, 0, -9); for (let i = 0; i < q.gates; i++) { const m = g.marks[i]; c.beginPath(); c.arc((i - (q.gates - 1) / 2) * 22, 20, 6.5, 0, 7); if (m === undefined) { c.strokeStyle = '#17265c55'; c.lineWidth = 2.5; c.stroke(); } else { c.fillStyle = m ? INK : '#e5382c'; c.fill(); } } c.restore();
  if (news > 0 && g.mode === 'run') { // a banner slides past when the rule changes
    const p = 1 - news / 1.9, x = calm ? 0 : p < .14 ? (p / .14 - 1) * W : p > .8 ? (p - .8) / .2 * W : 0; airmail(c, x, 112, W, 112, 0); c.fillStyle = '#ffffff'; c.fillRect(x, 124, W, 88);
    c.fillStyle = INK; c.font = '700 18px Grandstander'; c.fillText(g.passed ? 'New rule' : 'Run through', x + W / 2, 142); let s = 42; c.font = `900 ${s}px Grandstander`; while (c.measureText(q.text).width > W - 40) c.font = `900 ${--s}px Grandstander`; c.fillText(q.text, x + W / 2, 180);
  } else if (g.streak > 2) outline(c, `${g.streak} in a row, points ×${mult()}`, W / 2, 114, 20, '#ffffff', 6);
  if (pop) { const p = pop.at / pop.len, s = p < .18 ? .6 + p / .18 * .4 : 1; c.save(); c.globalAlpha = p < .18 ? p / .18 : p > .75 ? (1 - p) * 4 : 1; c.translate(W / 2, (news > 0 ? 250 : 160) + (p < .18 ? 30 - p * 166 : p > .75 ? (.75 - p) * 136 : 0)); c.scale(s, s); outline(c, pop.t, 0, 0, pop.bad ? 28 : 38, pop.bad ? '#ffffff' : '#ffc928', 9); c.restore(); }
}

// ---- touch
let finger = null;
function act(k) {
  if (k === 'again' || k === 'retry') return start(k === 'retry');
  if (g.mode !== 'run') return;
  if (k === 'left' || k === 'right') { const l = Math.max(0, Math.min(2, g.lane + (k === 'left' ? -1 : 1))); if (l !== g.lane) { g.lane = l; FX.lane(); } }
  if (k === 'up' && g.y <= .05) { g.vy = 11.5; g.duck = 0; FX.jump(); }
  if (k === 'down') { g.duck = .75; if (g.y > 0) g.vy = -20; FX.duck(); }
  if (k === 'dash' && !g.dash) { const n = g.gates.find(q => !q.done), left = n ? n.d - g.dist : 0; if (left > 5) { g.dash = Math.max(.1, Math.min(1, left / (n.speed * 2.6))); g.duck = 0; FX.dash(); } }
}
function touch(phase, id, x, y) {
  if (phase === 'down') { finger = { id, x, y, t: clock, used: false }; return; } if (!finger || finger.id !== id) return;
  if (phase === 'move') { const dx = x - finger.x, dy = y - finger.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return; const k = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'up' : 'down'; if (k !== finger.last) act(k); Object.assign(finger, { x, y, used: true, last: k }); return; }
  if (phase === 'up' && !finger.used && clock - finger.t < .26) act('dash'); finger = null;
}
globalThis.Clip = { resize(w, h) { W = w; H = h; if (g) tell(); else start(); }, frame(now) { const dt = Math.min(.05, Math.max(0, now - last)); last = now; step(dt); return record(W, H, draw); }, touch, act, get G() { return g; }, on(route) { seed = route; start(true); } };
}
