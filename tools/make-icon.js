// Draws the launch screen from the game itself. The app icon is a finished picture, so this leaves it alone. node tools/make-icon.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const A = path.join(__dirname, '../ios/App/App/Assets.xcassets'), p = await b.newPage({ viewport: { width: 2732, height: 2732 } });
  await p.goto('file://' + path.join(__dirname, '../site/index.html'));
  await p.evaluate(() => { const h = document.querySelector('h1').cloneNode(true); h.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;text-align:center;font-size:260px;-webkit-text-stroke-width:36px'; document.body.replaceChildren(h); });
  await p.waitForTimeout(300);
  for (const f of ['', '-1', '-2']) await p.screenshot({ path: path.join(A, `Splash.imageset/splash-2732x2732${f}.png`) });
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
