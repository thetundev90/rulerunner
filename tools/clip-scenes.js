// Plays the App Clip's demo in a browser and saves the pictures that the iPhone test compares with. Run after changing the demo or the drawings:
//   npm install --no-save playwright && npx playwright install chromium && node tools/clip-scenes.js
// ios/App/ClipUITests/scenes.js says what to play. "node tools/clip-scenes.js look DIR" saves larger pictures in DIR for people to look at.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const at = (...p) => path.join(process.env.CLIP_ROOT || path.join(__dirname, '..'), ...p), read = f => fs.readFileSync(f, 'utf8');
const clip = at('ios/App/Clip'), tests = at('ios/App/ClipUITests'), look = process.argv[2] === 'look' && process.argv[3], scale = look ? 2 : 1;
const scripts = [...read(path.join(clip, 'Look.swift')).match(/scripts = \[(.*)\]/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
const fonts = fs.readdirSync(path.join(clip, 'Fonts')).filter(f => f.endsWith('.ttf')).map(f => [f.match(/(\d+)\.ttf/)[1], fs.readFileSync(path.join(clip, 'Fonts', f)).toString('base64')]);

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 400, height: 640 }, deviceScaleFactor: scale });
  page.on('pageerror', e => { console.log('ERROR', e.message); process.exitCode = 1; });
  await page.setContent(`<style>${fonts.map(([w, d]) => `@font-face{font-family:F${w};src:url(data:font/ttf;base64,${d})}`).join('')}canvas{position:absolute;left:0;top:0}</style><canvas></canvas>`);
  await page.evaluate(ws => Promise.all(ws.map(w => document.fonts.load(`20px F${w}`))), fonts.map(f => f[0]));
  await page.evaluate(scale => { // draws the numbers from canvas.js, as Pen in Stage.swift does
    const make = document.createElement.bind(document), shown = document.querySelector('canvas'), strings = [], images = [], hex = n => '#' + n.toString(16).padStart(8, '0'), pen = make('canvas').getContext('2d');
    const paper = (c, w, h) => { c.width = w * scale; c.height = h * scale; c.style.width = w + 'px'; const g = c.getContext('2d'); g.scale(scale, scale); return g; };
    window.native = { calm: false, string: t => strings.push(t) - 1, image(o, w, h) { const c = make('canvas'); draw(paper(c, w, h), o); return images.push(c) - 1; }, measure(t, w, s) { pen.font = `${s}px F${w}`; return pen.measureText(t).width; },
      tone(from, to, len) { if (!(from > 0 && to > 0 && len > 0)) throw Error('Bad note'); }, buzz() {}, ui(t) { window.UI = JSON.parse(t); } };
    window.show = (o, w, h) => draw(paper(shown, w, h), o);
    function draw(g, o) {
      let i = 0; const n = () => o[i++], base = [scale, 0, 0, scale, 0, 0], four = () => [n(), n(), n(), n()];
      const steps = [, () => g.save(), () => g.restore(), () => g.transform(...four(), n(), n()), () => { g.setTransform(...base); g.transform(...four(), n(), n()); }, () => g.globalAlpha = n(), () => g.fillStyle = hex(n()), () => g.strokeStyle = hex(n()), () => g.lineWidth = n(),
        () => g.lineCap = ['butt', 'round', 'square'][n()], () => g.lineJoin = ['miter', 'round', 'bevel'][n()], () => g.setLineDash(Array.from({ length: n() }, n)), () => g.beginPath(), () => g.moveTo(n(), n()), () => g.lineTo(n(), n()), () => g.quadraticCurveTo(...four()), () => g.bezierCurveTo(...four(), n(), n()), () => g.closePath(),
        () => g.ellipse(...four(), n(), n(), n(), !!n()), () => g.rect(...four()), () => g.roundRect(...four(), four()), () => g.fill(), () => g.stroke(), () => g.clip(), () => g.fillRect(...four()), () => {}, () => g.drawImage(images[n()], ...four()), () => text(true), () => text(false),
        () => g.globalCompositeOperation = ['source-over', 'source-atop', 'destination-in', 'destination-out'][n()], () => { const q = g.createLinearGradient(...four()); for (let c = n(); c--;) q.addColorStop(n(), hex(n())); g.fillStyle = q; }];
      const text = fill => { const t = strings[n()], x = n(), y = n(), w = n(); g.font = `${n()}px F${w}`; g.textAlign = ['left', 'center', 'right'][n()]; g.textBaseline = ['alphabetic', 'middle', 'top'][n()]; if (fill) g.fillText(t, x, y); else { g.lineJoin = 'round'; g.strokeText(t, x, y); } };
      while (i < o.length) steps[n()]();
    }
    window.run = code => (0, eval)(code);
  }, scale);
  for (const f of [path.join(clip, 'canvas.js'), ...scripts.map(s => at('site', s + '.js')), path.join(clip, 'clip.js'), path.join(tests, 'scenes.js')]) await page.addScriptTag({ content: read(f).replace('globalThis.document =', 'const make = document.createElement.bind(document), stand =').replace(/^(.*createElement: \(\) => new Canvas.*)$/m, "$1 document.createElement = t => t === 'canvas' ? stand.createElement() : make(t);") });
  for (const [i, s] of (await page.evaluate(() => scenes.map(s => ({ name: s.name, end: s.end })))).entries()) {
    const box = await page.evaluate(i => { const o = play(i); show(o, SIZE[0], SIZE[1]); return { width: SIZE[0], height: SIZE[1], ui: UI, n: o.length }; }, i), { ui } = box;
    if (s.end && ui.end?.title !== s.end) { console.log(`ERROR: "${s.name}" ended with ${ui.end?.title}, not ${s.end}`); process.exitCode = 1; }
    console.log(`${i + 1}. ${s.name}: ${ui.left} ${ui.leftText} | ${ui.right} | ${ui.tip} | ${box.n} numbers${ui.end ? ' | ' + JSON.stringify(ui.end) : ''}`);
    if (!s.end || look) { const file = path.join(look || tests, `scene-${i + 1}.png`); await page.screenshot({ path: file, clip: { x: 0, y: 0, width: box.width, height: box.height } }); }
  }
  await browser.close();
})();
