// Makes www/, the copy of the game that goes inside the iPhone app. Run with: npm run build
const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, '..', ...p);
fs.rmSync(at('www'), { recursive: true, force: true });
fs.cpSync(at('site'), at('www'), { recursive: true });
fs.copyFileSync(at('node_modules/@capacitor/core/dist/capacitor.js'), at('www/capacitor.js'));
const html = fs.readFileSync(at('www/index.html'), 'utf8'), tag = '<script src="game.js"></script>';
if (!html.includes(tag)) throw new Error('index.html changed, cannot find ' + tag);
fs.writeFileSync(at('www/index.html'), html.replace(tag, ['capacitor.js', 'app-config.js', 'ads.js', 'shop-items.js', 'shop.js', 'native.js'].map(f => `<script src="${f}"></script>`).join('\n')));
require('./use-ads')();
console.log('www/ is ready');
