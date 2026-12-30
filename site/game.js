{
const $ = id => document.getElementById(id);
const { COLORS, SHAPES } = Rules;
const HEX = ['#e5382c', '#2360d6', '#ffbf1a', '#1c9a52'], INK = '#17265c';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Saved progress ---------- */
const KEY = 'rule-runner-1';
const save = { best: 0, days: {}, coins: 0, own: ['plain'], skin: 'plain', music: true, sound: true, slow: false, labels: false, seen: {}, shop: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const native = typeof Native === 'undefined' ? null : Native; // set inside the iPhone app, see native.js
const store = () => { const j = JSON.stringify(save); try { localStorage.setItem(KEY, j); } catch (e) {} return native ? native.save(KEY, j) : Promise.resolve(); };
const ads = window.Ads, shop = window.Shop;                                          // iPhone app only, see ads.js and shop.js
const onward = f => ads ? ads.next(f) : f();                                          // leaving the result screen
const buzz = hard => { if (native) native.buzz(hard ? 'HEAVY' : 'LIGHT'); else if (hard && navigator.vibrate) try { navigator.vibrate(70); } catch (e) {} };
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

const SKINS = [
  { id: 'plain', name: 'Plain parcel', cost: 0, box: '#d9984f', band: '#f3d9ac', cap: '#2360d6', shoe: '#e5382c' },
  { id: 'air', name: 'Airmail', cost: 100, box: '#f4f7ff', band: '#2360d6', cap: '#e5382c', shoe: '#2360d6' },
  { id: 'gift', name: 'Birthday gift', cost: 200, box: '#ff7fa8', band: '#fff3b8', cap: '#ffbf1a', shoe: '#7a3fc4' },
  { id: 'crate', name: 'Fragile crate', cost: 350, box: '#b46a3a', band: '#7b4022', cap: '#e5382c', shoe: '#17265c' },
  { id: 'night', name: 'Night post', cost: 500, box: '#33408f', band: '#ffc928', cap: '#17265c', shoe: '#ffc928' },
  { id: 'gold', name: 'Gold delivery', cost: 900, box: '#ffc928', band: '#fff', cap: '#17265c', shoe: '#e5382c' },
  { id: 'comet', name: 'Comet mail', plus: true, box: '#5b2fc9', band: '#7df0ff', cap: '#ff5fa2', shoe: '#7df0ff' },
  { id: 'melon', name: 'Melon crate', plus: true, box: '#ff5a6e', band: '#2fae63', cap: '#1d7a45', shoe: '#17265c' },
];
const skin = () => SKINS.find(s => s.id === save.skin) || SKINS[0];

/* ---------- 3D setup ---------- */
// Bend the world down with distance, like running on a rolling hill.
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position =', 'mvPosition.y -= mvPosition.z * mvPosition.z * 0.0011;\ngl_Position =');
let gl;
try { gl = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('fail').hidden = false; $('home').hidden = true; throw e; }
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, 1, .1, 190);
const sky = new THREE.Color('#59c3d3');
scene.background = sky; scene.fog = new THREE.Fog(sky, 55, 125);
const hemi = new THREE.HemisphereLight('#ffffff', '#b9a5d8', 2.1), sun = new THREE.DirectionalLight('#fff4dd', 2);
sun.position.set(-5, 9, 6); scene.add(hemi, sun);

const LANE = 2.6, FAR = 118;
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl: (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n),
  ball: (r, n = 14) => new THREE.SphereGeometry(r, n, Math.ceil(n * .7)),
  dome: r => new THREE.SphereGeometry(r, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2),
  cone: (r, h, n = 10) => new THREE.ConeGeometry(r, h, n),
  tor: (r, t) => new THREE.TorusGeometry(r, t, 8, 24),
};
// Join coloured parts into one mesh, so each object costs a single draw call.
function geo(parts) {
  const P = [], N = [], C = [], m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3();
  for (const [g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1] of parts) {
    const f = g.index ? g.toNonIndexed() : g;
    f.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one.set(sx, sy, sz)));
    const c = new THREE.Color(color), n = f.attributes.position.count;
    P.push(...f.attributes.position.array); N.push(...f.attributes.normal.array);
    for (let i = 0; i < n; i++) C.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  [['position', P], ['normal', N], ['color', C]].forEach(([k, a]) => out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)));
  return out;
}
const mesh = (g, m = mat) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

/* ---------- Stamps, drawn on canvas ---------- */
function shapePath(x, s, cx, cy, r) {
  x.beginPath();
  if (s === 0) x.arc(cx, cy, r, 0, 7);
  if (s === 1) x.roundRect(cx - r * .9, cy - r * .9, r * 1.8, r * 1.8, r * .16);
  if (s === 2) for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .62 : r * 1.2; x.lineTo(cx + Math.cos(a) * k, cy + r * .08 + Math.sin(a) * k); }
  if (s === 3) { x.moveTo(cx, cy + r * 1.08); x.bezierCurveTo(cx - r * 1.9, cy - r * .1, cx - r * .95, cy - r * 1.45, cx, cy - r * .55); x.bezierCurveTo(cx + r * .95, cy - r * 1.45, cx + r * 1.9, cy - r * .1, cx, cy + r * 1.08); }
  x.closePath();
}
function drawStamp(cv, k) {
  const W = cv.width = 208, H = cv.height = 247, x = cv.getContext('2d'), u = 26;
  x.fillStyle = '#fff'; x.fillRect(4, 4, W - 8, H - 8);
  // Perforated edge
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= 8; i++) for (const y of [2, H - 2]) { x.beginPath(); x.arc(i * u, y, 8, 0, 7); x.fill(); }
  for (let i = 0; i <= 9; i++) for (const a of [2, W - 2]) { x.beginPath(); x.arc(a, i * H / 9, 8, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const font = (s) => { x.font = `900 ${s}px Grandstander, system-ui, sans-serif`; };
  if (k.w !== null) {
    x.fillStyle = '#e9eefb'; x.fillRect(20, 20, W - 40, H - 40);
    const t = COLORS[k.w].toUpperCase(); let s = 110; font(s); while (x.measureText(t).width > W - 50) font(--s);
    x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = INK; x.strokeText(t, W / 2, H / 2 + 6); x.fillStyle = HEX[k.c]; x.fillText(t, W / 2, H / 2 + 6);
  } else {
    x.fillStyle = HEX[k.c]; x.globalAlpha = .2; x.fillRect(20, 20, W - 40, H - 40); x.globalAlpha = 1;
    shapePath(x, k.s, W / 2, H / 2, 74); x.fillStyle = HEX[k.c]; x.fill(); x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = INK; x.stroke();
    font(k.s === 2 ? 82 : 98); x.lineWidth = 15; x.strokeText(k.n, W / 2, H / 2 + 8); x.fillStyle = '#fff'; x.fillText(k.n, W / 2, H / 2 + 8);
    if (k.n === 6 || k.n === 9) { x.fillStyle = '#fff'; x.strokeStyle = INK; x.lineWidth = 6; x.beginPath(); x.roundRect(W / 2 - 24, H / 2 + 42, 48, 10, 4); x.stroke(); x.fill(); }
  }
  if (save.labels) { font(30); x.fillStyle = INK; x.fillText(COLORS[k.c], W / 2, H - 32); }
  return cv;
}
const faces = new Map();
function face(k) {
  const id = [k.c, k.s, k.n, k.w].join();
  if (!faces.has(id)) {
    const t = new THREE.CanvasTexture(drawStamp(document.createElement('canvas'), k));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    faces.set(id, new THREE.MeshBasicMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide }));
  }
  return faces.get(id);
}
function forgetFaces() { faces.forEach(m => { m.map.dispose(); m.dispose(); }); faces.clear(); }

/* ---------- The belt ---------- */
const beltCv = document.createElement('canvas'); beltCv.width = 384; beltCv.height = 128;
{
  const x = beltCv.getContext('2d');
  x.fillStyle = '#5a4a9c'; x.fillRect(0, 0, 384, 128);
  x.fillStyle = '#6858ae'; x.fillRect(128, 0, 128, 128);
  x.fillStyle = '#4b3c88'; x.fillRect(0, 0, 384, 7); x.fillRect(0, 64, 384, 5);
  x.fillStyle = '#ffffff'; for (const a of [128, 256]) x.fillRect(a - 3, 14, 6, 44);
}
const beltTex = new THREE.CanvasTexture(beltCv); beltTex.wrapT = THREE.RepeatWrapping; beltTex.colorSpace = THREE.SRGBColorSpace; beltTex.anisotropy = 8;
const BELT = 170, TILE = 5; beltTex.repeat.set(1, BELT / TILE);
const flat = (w, l, seg) => { const g = new THREE.PlaneGeometry(w, l, 1, seg); g.rotateX(-Math.PI / 2); g.translate(0, 0, -l / 2 + 20); return g; };
const belt = mesh(flat(LANE * 3, BELT, 60), new THREE.MeshLambertMaterial({ map: beltTex })); scene.add(belt);
const edgeCv = document.createElement('canvas'); edgeCv.width = 32; edgeCv.height = 128;
{ const x = edgeCv.getContext('2d'); ['#e5382c', '#ffffff', '#2360d6', '#ffffff'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, i * 32, 32, 32); }); }
const edgeTex = new THREE.CanvasTexture(edgeCv); edgeTex.wrapT = THREE.RepeatWrapping; edgeTex.colorSpace = THREE.SRGBColorSpace; edgeTex.repeat.set(1, BELT / 6);
for (const s of [-1, 1]) { const e = mesh(flat(.55, BELT, 60), new THREE.MeshLambertMaterial({ map: edgeTex })); e.position.set(s * (LANE * 1.5 + .27), .12, 0); scene.add(e); }
const ground = mesh(flat(240, BELT, 60), new THREE.MeshLambertMaterial({ color: '#7fd19b' })); ground.position.y = -.5; scene.add(ground);

/* ---------- Scenery: a town made of post ---------- */
const parcel = (c, w, h, d, x, y, z, ry = 0) => [[G.box(w, h, d), c, x, y + h / 2, z, 0, ry], [G.box(w * .16, h * 1.01, d * 1.01), '#f3d9ac', x, y + h / 2, z, 0, ry]];
const windows = (c, w, h, z, cols, rows) => { const a = []; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) a.push([G.box(w / cols * .5, h / rows * .5, .12), c, (i + .5) * w / cols - w / 2, (j + .5) * h / rows, z]); return a; };
const house = (c, roof, w, h) => [[G.box(w, h, 5), c, 0, h / 2, 0], ...windows('#fff6cf', w, h, 2.52, 2, Math.round(h / 2.6)), [G.box(w + .6, .5, 5.6), roof, 0, h, 0],
  [G.box(w, w * .5, 4.9), roof, 0, h + .2, 0, 0, 0, 0, 1, .5, 1]];
const tree = c => [[G.cyl(.18, .26, 2), '#8c5a3c', 0, 1, 0], [G.ball(1.25, 10), c, 0, 2.9, 0], [G.ball(.85, 10), c, .7, 2.3, .4]];
const SCENERY = [
  // Pillar box
  geo([[G.cyl(1, 1, 3.3, 20), '#e5382c', 0, 1.65, 0], [G.cyl(1.12, 1.12, .35, 20), '#17265c', 0, .17, 0], [G.cyl(1.2, 1.2, .3, 20), '#b9241b', 0, 3.4, 0], [G.dome(1.05), '#e5382c', 0, 3.5, 0, 0, 0, 0, 1, .5, 1], [G.box(1.1, .2, .2), '#17265c', 0, 2.7, .95], [G.box(.8, .95, .1), '#fff', 0, 1.75, .98]]),
  geo([...parcel('#d9984f', 3, 2.4, 3, 0, 0, 0), ...parcel('#ff9d5c', 2.2, 1.8, 2.2, .2, 2.4, 0, .4), ...parcel('#59a8ff', 1.4, 1.2, 1.4, -.2, 4.2, 0, .9)]),
  geo([...parcel('#ff7fa8', 2.2, 3.4, 2.2, 0, 0, 0, .3), ...parcel('#d9984f', 1.8, 1.3, 1.8, 1.7, 0, 1.3, -.2)]),
  geo(house('#ffd98a', '#e5382c', 5, 7.5)), geo(house('#ff9f86', '#7b3f8f', 4.4, 11)), geo(house('#9fd4ff', '#2360d6', 6, 6)), geo(house('#fff', '#17265c', 4.6, 9)),
  geo(tree('#2fa866')), geo(tree('#57c06b')),
  // Lamp post
  geo([[G.cyl(.09, .14, 5), INK, 0, 2.5, 0], [G.box(1.5, .12, .12), INK, .6, 5, 0], [G.ball(.34, 10), '#ffe88f', 1.25, 4.7, 0]]),
];
const NEAR = [0, 1, 2, 7, 8, 9, 0, 7], BIG = [3, 4, 5, 6];
const props = [];
for (let i = 0; i < 44; i++) {
  const side = i % 2 ? 1 : -1, big = i % 4 > 1, m = mesh(SCENERY[big ? BIG[(i * 7 >> 2) % 4] : NEAR[(i * 5 >> 1) % 8]]);
  m.position.x = side * (big ? 13 + (i * 37 % 5) : 6.2 + (i * 53 % 25) / 10); m.position.y = -.5;
  m.userData.z = i * 3.1; m.rotation.y = big ? -side * .7 : side > 0 ? Math.PI : 0;
  if (!big && m.geometry !== SCENERY[9]) m.rotation.y = -side * .5;
  scene.add(m); props.push(m);
}
const clouds = [];
for (let i = 0; i < 9; i++) {
  const c = mesh(geo([[G.ball(3, 10), '#fff', 0, 0, 0, 0, 0, 0, 1.3, .7, 1], [G.ball(2.3, 10), '#fff', 3.2, -.3, 0, 0, 0, 0, 1.2, .7, 1], [G.ball(2, 10), '#fff', -3.2, -.4, 0, 0, 0, 0, 1.2, .7, 1]]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: .85 }));
  c.position.set((i * 47 % 90) - 45, 27 + (i * 13 % 14), -70 - (i * 29 % 40)); scene.add(c); clouds.push(c);
}
// Paper planes gliding past
const planeGeo = geo([[G.cone(.5, 2, 4), '#fff', 0, 0, 0, -Math.PI / 2, 0, 0, 2, 1, .35], [G.cone(.18, 1.9, 4), '#cfdcf7', 0, -.2, .05, -Math.PI / 2, 0, 0, 1, 1, 1.6]]);
const planes = [0, 1, 2].map(i => { const p = mesh(planeGeo); scene.add(p); return p; });

/* ---------- The runner ---------- */
const hero = new THREE.Group(), body = new THREE.Group(), legs = [], arms = [];
hero.add(body); scene.add(hero);
function dress() {
  const s = skin(); body.clear(); legs.length = arms.length = 0;
  const trunk = mesh(geo([
    [G.box(1.35, 1.25, 1.05), s.box, 0, 1.2, 0], [G.box(.24, 1.27, 1.07), s.band, 0, 1.2, 0], [G.box(1.37, .2, 1.07), s.band, 0, 1.3, 0],
    // Back: address label and stamp
    [G.box(.46, .3, .03), '#fff', -.4, .88, .53], [G.box(.3, .04, .04), INK, -.42, .93, .535], [G.box(.22, .04, .04), INK, -.46, .84, .535], [G.box(.24, .3, .03), '#e5382c', .43, 1.6, .53],
    // Face
    [G.ball(.23), '#fff', -.3, 1.45, -.5, 0, 0, 0, 1, 1.2, .5], [G.ball(.23), '#fff', .3, 1.45, -.5, 0, 0, 0, 1, 1.2, .5],
    [G.ball(.11), INK, -.27, 1.45, -.6, 0, 0, 0, 1, 1.2, .5], [G.ball(.11), INK, .27, 1.45, -.6, 0, 0, 0, 1, 1.2, .5],
    [new THREE.TorusGeometry(.17, .045, 6, 14, Math.PI), INK, 0, 1.08, -.54, 0, 0, Math.PI], [G.ball(.1), '#ff7f7f', -.52, 1.16, -.51, 0, 0, 0, 1, .7, .3], [G.ball(.1), '#ff7f7f', .52, 1.16, -.51, 0, 0, 0, 1, .7, .3],
    // Postal cap
    [G.cyl(.56, .5, .34, 20), s.cap, 0, 1.98, 0, .06], [G.cyl(.62, .62, .1, 20), s.cap, 0, 2.17, 0, .06], [G.box(.74, .07, .4), INK, 0, 1.84, -.6, .15], [G.ball(.12), '#ffc928', 0, 2.02, -.52],
  ]));
  body.add(trunk);
  for (const x of [-.34, .34]) {
    const l = mesh(geo([[G.cyl(.1, .1, .5), INK, 0, -.22, 0], [G.box(.3, .2, .5), s.shoe, 0, -.5, -.08]])); l.position.set(x, .62, 0); body.add(l); legs.push(l);
    const a = mesh(geo([[G.cyl(.08, .08, .5), INK, 0, -.22, 0], [G.ball(.15, 10), '#fff', 0, -.5, 0]])); a.position.set(x * 2.25, 1.35, 0); a.rotation.z = Math.sign(x) * .5; body.add(a); arms.push(a);
  }
}
dress();
const shade = mesh(new THREE.CircleGeometry(.85, 24), new THREE.MeshBasicMaterial({ color: '#201650', transparent: true, opacity: .35, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = .03; scene.add(shade);

/* ---------- Things on the belt ---------- */
const GEO = {
  // Suitcase to jump, hanging mail bags to duck under, crate stack to go around
  low: geo([[G.box(2, .85, .7), '#ff8a3c', 0, .45, 0], [G.box(.2, .87, .72), '#7b3f1c', -.55, .45, 0], [G.box(.2, .87, .72), '#7b3f1c', .55, .45, 0], [G.tor(.2, .055), '#7b3f1c', 0, .92, 0]]),
  bar: geo([[G.cyl(.09, .09, 3.6), INK, -1.15, 1.8, 0], [G.cyl(.09, .09, 3.6), INK, 1.15, 1.8, 0], [G.box(2.5, .2, .2), INK, 0, 3.5, 0], ...[-.68, 0, .68].flatMap(x => [[G.ball(.42, 10), '#f7f2e4', x, 1.85, 0, 0, 0, 0, .85, 1.2, .8], [G.cone(.2, 1.3), '#f7f2e4', x, 2.75, 0], [G.cyl(.15, .15, .1), '#2360d6', x, 2.42, 0]])]),
  wall: geo([...parcel('#c98445', 2.1, 1.7, 1.4, 0, 0, 0), ...parcel('#e5382c', 1.7, 1.4, 1.2, .1, 1.7, 0, .15), ...parcel('#59a8ff', 1.2, 1, 1, -.1, 3.1, 0, -.2)]),
  coin: geo([[G.box(.62, .74, .07), '#ffc928'], [G.box(.42, .54, .1), '#fff3b8'], [G.box(.2, .3, .13), '#e5382c']]),
  tape: geo([[G.tor(.42, .19), '#e5382c'], [G.cyl(.3, .3, .3, 20), '#f3d9ac', 0, 0, 0, Math.PI / 2]]),
  clock: geo([[G.cyl(.55, .55, .2, 24), INK, 0, 0, 0, Math.PI / 2], [G.cyl(.45, .45, .24, 24), '#fff', 0, 0, 0, Math.PI / 2], [G.box(.07, .36, .28), '#e5382c', 0, .14, 0], [G.box(.28, .07, .28), INK, .1, 0, 0], [G.ball(.13, 8), INK, 0, .62, 0]]),
  gate: geo([-1.5, -.5, .5, 1.5].flatMap(k => [[G.cyl(.1, .13, 4.3), '#ffc928', k * LANE, 2.15, 0], [G.ball(.2, 10), '#e5382c', k * LANE, 4.45, 0]]).concat([[G.box(LANE * 3, .22, .22), '#ffc928', 0, 4.2, 0]])),
};
const stampGeo = new THREE.PlaneGeometry(2.36, 2.8);
const pool = {};
function take(kind) {
  const o = (pool[kind] = pool[kind] || []).pop() || mesh(kind === 'stamp' ? stampGeo : GEO[kind], kind === 'stamp' ? undefined : mat);
  o.visible = true; o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.position.set(0, 0, 0); o.userData = { kind }; scene.add(o); return o;
}
const drop = o => { if (o && o.parent) { scene.remove(o); pool[o.userData.kind].push(o); } };

/* Paper scraps */
const BITS = 130, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(.24, .17), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), BITS), bitState = [], dummy = new THREE.Object3D();
bits.frustumCulled = false; scene.add(bits);
for (let i = 0; i < BITS; i++) { bitState.push({ t: 0 }); bits.setColorAt(i, new THREE.Color(1, 1, 1)); }
let bitAt = 0;
function burst(n, x, y, z, colors, force = 5) {
  if (calm) n = n >> 2;
  while (n--) {
    const b = bitState[bitAt]; bits.setColorAt(bitAt, new THREE.Color(colors[n % colors.length])); bitAt = (bitAt + 1) % BITS;
    Object.assign(b, { t: .9 + Math.random() * .4, x, y, z, vx: (Math.random() - .5) * force * 1.8, vy: Math.random() * force + 1, vz: (Math.random() - .7) * force, r: Math.random() * 6 });
  }
  bits.instanceColor.needsUpdate = true;
}
function moveBits(dt, run) {
  bitState.forEach((b, i) => {
    if (b.t > 0) { b.t -= dt; b.vy -= 11 * dt; b.x += b.vx * dt; b.y = Math.max(.05, b.y + b.vy * dt); b.z += (b.vz + run * .55) * dt; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.r + b.t * 7, b.t * 5, b.r); dummy.scale.setScalar(Math.min(1, Math.max(0, b.t) * 3)); }
    else dummy.scale.setScalar(0);
    dummy.updateMatrix(); bits.setMatrixAt(i, dummy.matrix);
  });
  bits.instanceMatrix.needsUpdate = true;
}

/* ---------- Game state ---------- */
const SKIES = ['#59c3d3', '#7db4ff', '#ffb27a', '#f58fa6', '#8a7be0', '#4f62b8'].map(c => new THREE.Color(c));
let photo = null, mode = 'home', game = null, wall = 0, camMix = 0, shake = 0, tipTimer = 0, newsTimer = 0;
const MAX = 3;

function begin(daily) {
  clear();
  const seed = daily ? today() : (Math.random() * 2 ** 32) >>> 0;
  game = { daily, next: Rules.course(seed), gates: [], dist: 0, lane: 1, x: 0, y: 0, vy: 0, duck: 0, safe: 0, slow: 0, clock: 0, dash: 0, lives: MAX, score: 0, streak: 0, top: 0, passed: 0, coins: 0, run: 0, rules: 0, v: 13, miss: null, slowMode: save.slow, marks: [] };
  while (game.gates.length < 3) addGate();
  if (ads) ads.home(false);
  mode = 'run'; ['home', 'over', 'settings', 'wardrobe'].forEach(i => $(i).hidden = true); $('hud').hidden = false;
  lives(); score(); $('streak').textContent = ''; $('tip').className = '';
  Sound.start(); Sound.tempo(112); Sound.music(true);
  showRule(game.gates[0], true);
}
function clear() { if (game) game.gates.forEach(freeGate); game = null; }
function freeGate(g) { drop(g.frame); g.stamps.forEach(drop); g.items.forEach(o => drop(o.m)); }
function addGate() {
  const g = game.next();
  g.frame = take('gate');
  g.stamps = g.cards.map((k, i) => { const m = take('stamp'); m.material = face(k); m.position.x = (i - 1) * LANE; m.position.y = 2.35; return m; });
  g.items.forEach(o => { o.m = take(o.kind); o.m.position.set((o.lane - 1) * LANE, o.y || 0, 0); });
  game.gates.push(g);
}
const lives = () => $('lives').innerHTML = Array.from({ length: MAX }, (_, i) => `<i class="${i < game.lives ? '' : 'gone'}"></i>`).join('');
const score = () => $('score').textContent = game.score.toLocaleString();
const mult = () => Math.min(5, 1 + (game.streak / 3 | 0));
function flash(el, c) { el.classList.remove('hit', 'miss', 'go'); void el.offsetWidth; el.classList.add(c); }
function pop(t, bad) { const p = $('pop'); p.textContent = t; p.className = bad ? 'bad' : ''; flash(p, 'go'); }
function tip(t, s = 3.2) { $('tip').textContent = t; $('tip').className = 'on'; tipTimer = s; }
function once(k, t, s) { if (!save.seen[k]) { save.seen[k] = 1; store(); tip(t, s); return true; } }

function showRule(g, first) {
  $('ruleText').textContent = g.rule.text;
  $('ref').hidden = !g.ref;
  if (g.ref) drawStamp($('ref'), g.ref);
  if (g.first) {
    game.marks = []; game.rules++;
    $('newsText').textContent = g.rule.text; $('news').hidden = true; void $('news').offsetWidth; $('news').hidden = false; newsTimer = 1.9;
    if (!first) Sound.fx('rule');
    Sound.tempo(112 + g.rule.stage * 3);
    if (g.ref) tip('Differ from the stamp shown here, then remember each safe one', 4.5);
  }
  $('pips').innerHTML = Array.from({ length: g.rule.gates }, (_, i) => `<i class="${game.marks[i] || ''}"></i>`).join('');
}

function passGate(g) {
  const ok = game.lane === g.safe, st = g.stamps[game.lane];
  game.marks[g.i] = ok ? 'ok' : 'no'; game.passed++;
  const x = (game.lane - 1) * LANE;
  if (ok) {
    game.streak++; game.top = Math.max(game.top, game.streak); game.run++;
    const quick = game.dash ? Math.round(100 * game.dash) : 0;
    const pts = Math.round((100 + quick) * mult() * (game.slowMode ? .5 : 1));
    game.score += pts; score();
    pop((quick > 65 ? 'Express! ' : quick > 25 ? 'Quick! ' : '') + '+' + pts);
    burst(26, x, 2, -.5, [HEX[g.cards[g.safe].c], '#ffffff', '#ffc928']); Sound.fx('stamp', game.streak); buzz(); flash($('rule'), 'hit');
    st.userData.fly = 1;
  } else {
    game.miss = g; game.streak = 0; game.slow = 1.1;
    g.stamps.forEach((s, i) => { if (i !== g.safe) s.userData.fall = 1; });
    burst(18, x, 2, -.5, ['#17265c', '#c5cbe0'], 4);
    pop('It was the ' + ['left', 'middle', 'right'][g.safe] + ' one', true);
    hurt('gate'); flash($('rule'), 'miss');
  }
  game.dash = 0;
  $('streak').textContent = mult() > 1 ? `${game.streak} in a row, points ×${mult()}` : '';
  addGate();
  if (mode === 'run') showRule(game.gates[1]);
}
function hurt(why) {
  game.lives--; game.why = why; lives(); shake = calm ? 0 : .5; Sound.fx('wrong'); buzz(true);
  game.safe = 1.4;
  if (game.lives <= 0) finish();
}
function touch(o) {
  const g = game;
  if (o.kind === 'coin') { if (Math.abs(g.y + .9 - o.y) > 1.1) return; g.coins++; g.score += g.slowMode ? 5 : 10; score(); Sound.fx('coin', g.coins); o.gone = true; return drop(o.m); }
  if (o.kind === 'tape') { o.gone = true; drop(o.m); Sound.fx('good'); if (g.lives < MAX) { g.lives++; lives(); pop('Patched up!'); } else { g.score += 200; score(); pop('+200'); } return; }
  if (o.kind === 'clock') { o.gone = true; drop(o.m); g.clock = 6; Sound.fx('good'); pop('Slow time'); return; }
  if (g.safe > 0) return;
  if (o.kind === 'low' && g.y > .55) return;
  if (o.kind === 'bar' && g.duck > 0 && g.y < .4) return;
  o.gone = true; drop(o.m); burst(20, (o.lane - 1) * LANE, 1, -.5, ['#ff8a3c', '#d9984f', '#fff']);
  if (g.dash) { Sound.fx('smash'); return; }
  g.streak = 0; $('streak').textContent = ''; g.slow = .35; g.miss = null;
  pop({ low: 'Jump over cases', bar: 'Duck under bags', wall: 'Go around crates' }[o.kind], true);
  hurt(o.kind);
}
function finish() {
  mode = 'over'; Sound.music(false); setTimeout(() => Sound.fx('over'), 350);
  const g = game, k = today(), old = g.daily ? save.days[k] || 0 : save.best, best = g.score > old;
  if (best) { if (g.daily) save.days = { [k]: g.score }; else save.best = g.score; }
  save.coins += g.coins - (g.banked || 0); g.banked = g.coins; store(); if (ads && g.passed) ads.roundOver();
  setTimeout(() => {
    if (game !== g || mode !== 'over') return;
    $('hud').hidden = true; $('news').hidden = true;
    $('oTitle').textContent = best && g.score ? (g.daily ? 'Best of today!' : 'New best run!') : 'Return to sender';
    $('oScore').textContent = g.score.toLocaleString();
    $('oStats').textContent = `${g.run} right out of ${g.passed}, ${g.top} in a row, ${g.coins} gold stamps` + (best || !old ? '' : `. Best: ${old.toLocaleString()}`);
    const m = g.why === 'gate' && g.miss; $('recap').hidden = !m;
    if (m) {
      $('oRule').textContent = m.rule.text; $('oCards').replaceChildren(...m.cards.map((c, i) => { const f = document.createElement('figure'); f.className = i === m.safe ? 'safe' : ''; f.append(drawStamp(document.createElement('canvas'), c), i === m.safe ? 'This one' : i === g.lane ? 'You' : ''); return f; }));
    }
    $('oHelp').textContent = ''; if (shop && !g.daily && !g.helped && g.why !== 'quit') shop.offer($('oHelp'), 'Keep running', revive); // never on the daily route: it is the same for everyone
    $('over').hidden = false;
  }, 1150);
}
function revive() { // iPhone app: a second chance, once per run
  const g = game; g.helped = true; g.lives = MAX; g.fall = 0; g.safe = 2.5; g.slow = .8; g.miss = null; g.y = g.vy = g.duck = g.dash = 0;
  $('over').hidden = true; $('hud').hidden = false; mode = 'run'; lives(); $('streak').textContent = '';
  Sound.start(); Sound.music(true); showRule(g.gates.find(q => !q.done), true);
}

/* ---------- Controls ---------- */
function act(k) {
  if (mode !== 'run') return;
  const g = game;
  if (k === 'left' || k === 'right') { const l = Math.max(0, Math.min(2, g.lane + (k === 'left' ? -1 : 1))); if (l !== g.lane) { g.lane = l; Sound.fx('lane'); } }
  if (k === 'up' && g.y <= .05) { g.vy = 11.5; g.duck = 0; Sound.fx('jump'); }
  if (k === 'down') { g.duck = .75; if (g.y > 0) g.vy = -20; Sound.fx('duck'); }
  if (k === 'dash' && !g.dash) {
    const n = g.gates[0], left = n.d - g.dist, span = n.speed * 2.6;
    if (left > 5) { g.dash = Math.max(.1, Math.min(1, left / span)); g.duck = 0; Sound.fx('dash'); }
  }
}
let finger = null;
const view = $('view');
view.addEventListener('pointerdown', e => { Sound.start(); finger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), used: false }; try { view.setPointerCapture(e.pointerId); } catch (_) {} });
view.addEventListener('pointermove', e => {
  if (!finger || finger.id !== e.pointerId) return;
  const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  const k = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  // One swipe is one move. Swiping back, or in another direction, without lifting works too.
  if (k !== finger.last) act(k);
  Object.assign(finger, { x: e.clientX, y: e.clientY, used: true, last: k });
});
view.addEventListener('pointerup', e => { if (finger && finger.id === e.pointerId) { if (!finger.used && performance.now() - finger.t < 260) act('dash'); finger = null; } });
view.addEventListener('pointercancel', () => finger = null);
document.addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, { passive: false });
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'dash', Enter: 'dash' };
addEventListener('keydown', e => {
  if (e.key === 'Escape' || e.key === 'p') { if (mode === 'run') pause(); else if (mode === 'pause') resume(); return; }
  if (mode === 'run' && KEYS[e.key]) { e.preventDefault(); if (!e.repeat) act(KEYS[e.key]); }
});

/* ---------- Screens ---------- */
const plural = n => `${n.toLocaleString()} gold stamp${n === 1 ? '' : 's'}`;
function home() {
  if (ads) ads.home(true);
  clear(); mode = 'home'; Sound.music(false); ['over', 'settings', 'wardrobe', 'hud', 'news'].forEach(i => $(i).hidden = true); $('home').hidden = false;
  const d = save.days[today()]; $('dailyInfo').textContent = d ? 'Today: ' + d.toLocaleString() : 'Same for everyone'; $('coinInfo').textContent = plural(save.coins);
  $('bestInfo').textContent = save.best ? 'Best run: ' + save.best.toLocaleString() : 'No runs yet';
}
function settings(paused) {
  if (ads) ads.home(false);
  $('setTitle').textContent = paused ? 'Paused' : 'Settings'; $('sBack').textContent = paused ? 'Keep running' : 'Done'; $('sQuit').hidden = !paused;
  $('oMusic').checked = save.music; $('oSound').checked = save.sound; $('oSlow').checked = save.slow; $('oLabels').checked = save.labels;
  $('oSlow').disabled = paused; $('oSlow').closest('label').hidden = paused; $('settings').hidden = false; $('home').hidden = true;
}
function pause() { if (mode !== 'run') return; mode = 'pause'; Sound.music(false); $('news').hidden = true; newsTimer = 0; settings(true); }
function resume() { $('settings').hidden = true; mode = 'run'; game.slow = .8; Sound.start(); Sound.music(true); }
function wardrobe() {
  if (ads) ads.home(false);
  mode = 'wardrobe'; $('home').hidden = true; $('wardrobe').hidden = false; $('wCoins').textContent = `You have ${plural(save.coins)}. Pick them up as you run.`;
  $('skins').innerHTML = SKINS.filter(s => shop || !s.plus).map(s => { const own = s.plus ? save.shop.plus : save.own.includes(s.id), on = save.skin === s.id;
    return `<button data-id="${s.id}" class="${on ? 'on' : ''}"><svg viewBox="0 0 46 50"><path d="M5 14h36v32H5z" fill="${s.box}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M19 15h8v30h-8z" fill="${s.band}"/><path d="M10 4h26v10H10z" fill="${s.cap}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M9 47h10M27 47h10" stroke="${s.shoe}" stroke-width="5" stroke-linecap="round"/></svg>${s.name}<small>${on ? 'Wearing' : own ? 'Yours' : s.plus ? 'With Plus' : s.cost + ' stamps'}</small></button>`; }).join('');
}
$('skins').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const s = SKINS.find(k => k.id === b.dataset.id);
  if (s.plus) { if (!save.shop.plus) return shop.open(wardrobe); }
  else if (!save.own.includes(s.id)) { if (save.coins < s.cost) { $('wCoins').textContent = `${s.name} needs ${s.cost - save.coins} more gold stamps.`; return; } save.coins -= s.cost; save.own.push(s.id); Sound.fx('good'); }
  save.skin = s.id; store(); dress(); wardrobe();
});
const on = (id, f) => $(id).addEventListener('click', () => { Sound.start(); f(); });
on('play', () => begin(false)); on('daily', () => begin(true)); on('wrap', wardrobe); on('wBack', home); on('opts', () => settings(false));
on('sBack', () => mode === 'pause' ? resume() : home()); on('sQuit', () => { $('settings').hidden = true; game.why = 'quit'; finish(); });
on('again', () => onward(() => begin(game.daily))); on('oHome', () => onward(home)); on('pause', pause);
[['oMusic', 'music'], ['oSound', 'sound'], ['oSlow', 'slow'], ['oLabels', 'labels']].forEach(([id, k]) => $(id).addEventListener('change', e => {
  save[k] = e.target.checked; store(); if (k === 'music' || k === 'sound') Sound.set(k, save[k]);
  if (k === 'labels') { forgetFaces(); if (game) game.gates.forEach(g => g.stamps.forEach((m, i) => m.material = face(g.cards[i]))); }
}));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
Sound.set('music', save.music); Sound.set('sound', save.sound);

/* ---------- Each frame ---------- */
function coach() {
  const g = game, n = g.gates[0], left = n.d - g.dist, o = n.items.find(i => !i.gone && i.d > g.dist && i.d - g.dist < 26 && i.lane === g.lane);
  if (g.passed === 0 && left < 40 && left > 12 && !save.seen.swipe && g.lane !== n.safe) once('swipe', 'Swipe left or right to the stamp that fits', 2.4);
  else if (o && o.kind === 'low') once('low', 'Swipe up to jump', 1.8);
  else if (o && o.kind === 'bar') once('bar', 'Swipe down to duck', 1.8);
  else if (o && o.kind === 'wall') once('wall', 'Too tall to jump. Change lanes!', 1.8);
  else if (g.passed >= 2 && left < 38 && left > 16 && g.lane === n.safe && !tipTimer) once('dash', 'Sure of your lane? Tap to dash for extra points', 3);
}
function step(dt) {
  const g = game;
  let k = 1;
  if (g.slow > 0) { g.slow -= dt; k = .4; }
  if (g.clock > 0) { g.clock -= dt; k *= .62; }
  if (g.slowMode) k *= .74;
  const goal = g.gates[0].speed; g.v += (goal - g.v) * Math.min(1, dt * 1.5);
  const speed = g.v * k * (g.dash ? 2.5 : 1), was = g.dist;
  // Keep one frame from jumping past two things at once.
  g.dist += Math.min(speed * dt, 3);
  g.safe = Math.max(0, g.safe - dt); g.duck = Math.max(0, g.duck - dt);
  if (g.y > 0 || g.vy > 0) { g.vy -= 32 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (!g.y) g.vy = 0; }
  for (const q of g.gates) for (const o of q.items) if (!o.gone && o.d > was && o.d <= g.dist && o.lane === g.lane && mode === 'run') touch(o);
  if (mode !== 'run') return speed;
  const n = g.gates.find(q => !q.done);
  if (n && n.d <= g.dist) { n.done = true; if (g.gates[0] !== n) freeGate(g.gates.shift()); passGate(n); }
  else if (g.gates[0].done && g.dist - g.gates[0].d > 9) freeGate(g.gates.shift());
  if (mode === 'run' && !g.gates[0].done) coach();
  return speed;
}
const lerp = (a, b, t) => a + (b - a) * t;
function frame(dt, now) {
  let speed = 0;
  if (mode === 'run') speed = step(dt);
  else if (mode === 'home' || mode === 'wardrobe') speed = 5;
  else if (mode === 'over') speed = 0;
  if (mode !== 'pause') wall += speed * dt;
  beltTex.offset.y = (wall / TILE) % 1; edgeTex.offset.y = (wall / 6) % 1;
  for (const p of props) { let z = (p.userData.z - wall) % 136.4; if (z < 0) z += 136.4; p.position.z = 14 - z; }
  clouds.forEach((c, i) => c.position.x = ((i * 47 + now * .6) % 110) - 55);
  planes.forEach((p, i) => { const t = (now * .09 + i / 3) % 1; p.position.set(-26 + t * 52, 11 + i * 3 + Math.sin(now + i) * .8, -34 - i * 10); p.rotation.set(0, -Math.PI / 2, 0); p.rotation.z = Math.sin(now * 1.3 + i) * .15; });
  const g = game;
  if (g) {
    for (const q of g.gates) {
      const z = g.dist - q.d, see = z > -FAR && z < 3.2; // gone before it can block the camera
      // Far gates are drawn larger so the stamps can be read early; they reach true size on arrival.
      const far = Math.min(1, Math.max(0, (-z - 12) / 45)), big = 1 + far * .6;
      q.frame.position.z = z; q.frame.visible = see; q.frame.scale.set(big, big, 1);
      q.stamps.forEach((m, i) => {
        if (!m.userData.fly && !m.userData.fall) { m.scale.setScalar(big); m.position.x = (i - 1) * LANE * big; m.position.y = 2.35 * big; }
        m.position.z = z + .1; m.visible = see;
        if (m.userData.fly) { m.userData.fly += dt * 6; m.rotation.x = -m.userData.fly * .9; m.position.y = 2.35 + m.userData.fly * 1.5; }
        if (m.userData.fall) { m.userData.fall += dt * 5; m.scale.setScalar(Math.max(.01, 1.4 - m.userData.fall * .4)); }
      });
      for (const o of q.items) if (!o.gone) { o.m.position.z = g.dist - o.d; o.m.visible = o.m.position.z > -FAR && o.m.position.z < 8; if (o.y) o.m.rotation.y = now * 3 + o.d; }
    }
    g.x = lerp(g.x, (g.lane - 1) * LANE, 1 - Math.exp(-dt * 17));
  }
  // Runner pose
  const front = mode === 'home' || mode === 'wardrobe', moving = mode === 'run' || front, x = g ? g.x : 0, y = g ? g.y : 0;
  const pace = wall * (front ? 1.7 : .95), sw = moving ? Math.sin(pace) : 0;
  hero.position.set(x, y, 0);
  const lean = g ? ((g.lane - 1) * LANE - x) : 0;
  hero.rotation.set(g && g.dash ? -.28 : -.07, -lean * .16, -lean * .13);
  const squash = g && g.duck > 0 ? .5 : 1; body.scale.y = lerp(body.scale.y, squash, .35); body.scale.x = body.scale.z = lerp(body.scale.x, squash < 1 ? 1.18 : 1, .35);
  body.position.y = y ? 0 : Math.abs(Math.cos(pace)) * .16;
  legs[0].rotation.x = y ? -.9 : sw * 1.05; legs[1].rotation.x = y ? .7 : -sw * 1.05; arms[0].rotation.x = y ? -2.4 : -sw; arms[1].rotation.x = y ? -2.4 : sw;
  if (mode === 'over' && g.why !== 'quit') { hero.rotation.x = lerp(0, 1.35, Math.min(1, (g.fall = (g.fall || 0) + dt * 3.4))); hero.position.y = .15; }
  hero.visible = !(g && mode === 'run' && g.safe > 0 && Math.sin(now * 28) > .35);
  shade.position.x = x; shade.scale.setScalar(1 - Math.min(.5, y * .18));
  // Camera: faces the runner at home, then swings behind for the run
  camMix = lerp(camMix, front ? 0 : 1, 1 - Math.exp(-dt * 4.2));
  const a = (1 - camMix) * 2.72, tall = cam.aspect < .8, r = lerp(tall ? 7.4 : 6.6, 8.6, camMix);
  shake = Math.max(0, shake - dt); const sh = Math.sin(now * 70) * shake * .35;
  cam.position.set(Math.sin(a) * r + x * .62 + sh, lerp(2.3, 5.5, camMix), Math.cos(a) * r);
  cam.lookAt(x * .5 * camMix, lerp(mode === 'wardrobe' ? -.6 : tall ? 1.05 : 1.6, 1.7, camMix), lerp(0, -9, camMix));
  sun.position.set(-5, 9, lerp(-7, 6, camMix)); // light the face at home, the back while running
  if (photo) { cam.position.set(...photo.from); cam.lookAt(...photo.to); }
  const fov = (g && g.dash && !calm ? 80 : 66); if (Math.abs(cam.fov - fov) > .1) { cam.fov = lerp(cam.fov, fov, .14); cam.updateProjectionMatrix(); }
  sky.lerp(SKIES[g ? Math.min(99, g.gates[0].rule.stage) % SKIES.length : 0], Math.min(1, dt * .8));
  moveBits(dt, speed);
  if (tipTimer > 0 && mode === 'run') { tipTimer -= dt; if (tipTimer <= 0) { tipTimer = 0; $('tip').className = ''; } }
  if (newsTimer > 0 && mode !== 'pause') { newsTimer -= dt; if (newsTimer <= 0) $('news').hidden = true; }
}
function size() { const w = innerWidth, h = innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
let last = 0, slowFrames = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const raw = (t - last) / 1000, dt = Math.min(.05, Math.max(0, raw)); last = t;
  // On a struggling phone, draw fewer pixels rather than drop frames.
  if (raw > .026 && raw < .2) slowFrames++; else if (slowFrames > 0) slowFrames -= .5;
  if (slowFrames > 50 && gl.getPixelRatio() > 1) { gl.setPixelRatio(Math.max(1, gl.getPixelRatio() * .75)); gl.setSize(innerWidth, innerHeight, false); slowFrames = 0; }
  frame(dt, t / 1000); gl.render(scene, cam);
}
self.rrTest = { act, get game() { return game; }, get mode() { return mode; }, photo(p) { photo = p; }, // photo: fixed camera for tools/make-icon.js
  tick(s) { for (let i = 0; i < s * 60; i++) frame(1 / 60, performance.now() / 1000 + i / 60); } };
if (shop) { shop.start({ state: save.shop, keep: store, grant(p) { save.coins += p.stamps; } }); $('wShop').hidden = false; on('wShop', () => shop.open(wardrobe)); }
home(); requestAnimationFrame(loop);
// Stamps drawn before the font arrives would use a fallback, so load it and redraw.
if (document.fonts) document.fonts.load('900 40px Grandstander').then(() => { forgetFaces(); if (game) game.gates.forEach(g => g.stamps.forEach((m, i) => m.material = face(g.cards[i]))); }).catch(() => {});
}
