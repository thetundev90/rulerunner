// Plays the game in a phone-sized browser. Usage: node tools/test-game.js [screenshot folder]
const { chromium } = require('playwright'), path = require('path'), http = require('http'), fs = require('fs');
const out = process.argv[2] || require('os').tmpdir(), site = path.join(__dirname, '../site');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(site, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
  const url = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon|404/.test(m.text()) && errs.push(m.text()));
  const shot = n => p.screenshot({ path: path.join(out, n + '.png') });
  const must = (c, t) => { console.log(c ? 'ok  ' : 'FAIL', t); if (!c) process.exitCode = 1; };
  await p.goto(url); await p.waitForTimeout(2500); await shot('1-home');
  await p.click('#play'); await p.waitForTimeout(700); await shot('2-start');
  // Real swipes
  const swipe = async (dx, dy) => { await p.mouse.move(195, 600); await p.mouse.down(); await p.mouse.move(195 + dx, 600 + dy, { steps: 4 }); await p.mouse.up(); };
  await swipe(-70, 0); must(await p.evaluate(() => rrTest.game.lane) === 0, 'swipe left'); await swipe(70, 0); must(await p.evaluate(() => rrTest.game.lane) === 1, 'swipe right');
  await swipe(0, -70); must(await p.evaluate(() => rrTest.game.vy > 0 || rrTest.game.y > 0), 'swipe up jumps');
  await swipe(0, 70); must(await p.evaluate(() => rrTest.game.duck > 0), 'swipe down ducks');
  await p.mouse.click(195, 600); must(await p.evaluate(() => rrTest.game.dash > 0), 'tap dashes');
  // A bot that knows the answers must be able to run a long way with no hits, dodging everything
  const bot = n => p.evaluate(n => {
    const G = rrTest.game; let hits = 0, lives = G.lives, guard = 0; const why = [];
    while (G.passed < n && rrTest.mode === 'run' && guard++ < 200000) {
      const g = G.gates.find(q => !q.done), row = g.items.filter(o => !o.gone && o.d > G.dist && ['low', 'bar', 'wall'].includes(o.kind));
      let goal = g.safe;
      if (row.length) { const here = row.find(o => o.lane === g.safe && o.kind === 'wall'); if (here) goal = [0, 1, 2].find(l => !row.some(o => o.lane === l && o.kind === 'wall') && Math.abs(l - g.safe) === 1); }
      if (G.lane !== goal) rrTest.act(goal < G.lane ? 'left' : 'right');
      const o = row.find(o => o.lane === G.lane && o.d - G.dist < G.v * .16); if (o && o.kind === 'low' && G.y === 0) rrTest.act('up'); if (o && o.kind === 'bar' && !G.duck) rrTest.act('down');
      rrTest.tick(1 / 60); if (G.lives < lives) { hits++; why.push(G.why + '@' + G.passed); } lives = G.lives;
    }
    return { passed: G.passed, right: G.run, hits, why, score: G.score, rule: G.gates[0].rule.text };
  }, n);
  const views = [3, 7, 12, 18, 24, 33, 41, 48];
  for (const n of views) { const r = await bot(n); await p.evaluate(() => { const G = rrTest.game; let i = 0; while (G.gates.find(q => !q.done).d - G.dist > 24 && i++ < 900 && rrTest.mode === 'run') { G.safe = 1; rrTest.tick(1 / 60); } }); await p.waitForTimeout(60); await shot('3-gate' + n); console.log(JSON.stringify(r)); }
  const r = await bot(120); must(r.passed >= 120 && !r.hits, 'perfect player reaches gate 120 unhurt ' + JSON.stringify(r));
  await p.evaluate(() => { const G = rrTest.game; G.lives = 1; const n = G.gates.find(q => !q.done); while (rrTest.mode === 'run') { const q = G.gates.find(q => !q.done); G.lane = (q.safe + 1) % 3; G.safe = 5; rrTest.tick(1 / 60); } });
  await p.waitForTimeout(1900); await shot('4-over'); must(await p.isVisible('#over'), 'game over shows');
  await p.click('#again'); must(await p.evaluate(() => rrTest.mode === 'run' && rrTest.game.lives === 3), 'run again');
  await p.click('#pause'); const d = await p.evaluate(() => rrTest.game.dist); await p.waitForTimeout(400); must(d === await p.evaluate(() => rrTest.game.dist), 'pause holds'); await shot('5-pause');
  await p.click('#sBack'); await p.click('#pause'); await p.click('#sQuit'); await p.waitForTimeout(1500); await p.click('#oHome'); await p.click('#wrap'); await p.waitForTimeout(900); await shot('6-outfits');
  await p.click('#wBack'); await p.reload(); await p.waitForTimeout(800); must(/\d/.test(await p.textContent('#bestInfo')), 'best score is kept');
  for (const [w, h, n] of [[320, 568, 'small'], [1100, 700, 'wide']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(1500); await shot('7-home-' + n); await p.click('#play'); await p.waitForTimeout(3500); await shot('8-run-' + n); await p.reload(); }
  must(!errs.length, 'no errors ' + errs.join('|')); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
