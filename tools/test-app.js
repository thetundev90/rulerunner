// Runs the iPhone version of the game against stand-ins for Apple's services. Run npm run build first.
const { chromium } = require('playwright'), path = require('path');
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const mock = `window.calls = [];
const P = { Preferences: { async get({ key }) { return { value: sessionStorage[key] || null }; }, async set({ key, value }) { sessionStorage[key] = value; } }, Haptics: { async impact(o) { calls.push(o.style); } } };
window.capacitorExports = { registerPlugin: n => P[n] };`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), web = [];
  p.on('pageerror', e => ok(false, 'page error ' + e.message)); p.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) web.push(r.url()); });
  await p.route('**/capacitor.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
  await p.goto('file://' + path.join(__dirname, '../www/index.html')); await p.waitForFunction(() => self.rrTest);
  await p.tap('#play');
  await p.evaluate(() => { const G = rrTest.game; while (G.passed < 4) { G.lane = G.gates.find(q => !q.done).safe; G.safe = 1; rrTest.tick(1 / 60); } });
  ok(await p.evaluate(() => calls.filter(c => c === 'LIGHT').length === 4), 'a right stamp gives a light tap');
  await p.evaluate(() => { const G = rrTest.game; while (rrTest.mode === 'run') { G.lane = (G.gates.find(q => !q.done).safe + 1) % 3; rrTest.tick(1 / 60); } });
  ok(await p.evaluate(() => calls.filter(c => c === 'HEAVY').length >= 3), 'a mistake gives a strong one');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => self.rrTest);
  ok(/\d/.test(await p.textContent('#bestInfo')), 'progress survives iOS clearing web storage');
  ok(!web.length, 'the app loads nothing from the internet ' + web); await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
