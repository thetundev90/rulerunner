// Puts the AdMob ids from ads.json, and the bundle id for the shop, into www/ and the iPhone project. Called by tools/build-app.js.
// Google's test ids are used unless ADS=real, which only "tools/build-ios.sh public" sets, so nobody can tap real ads in a TestFlight build.
// "node tools/use-ads.js" on its own checks that the real ids are filled in.
const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, '..', ...p);
const PUBLISHER = 'ca-app-pub-5159074935268135';
const { test, real, support, privacy } = JSON.parse(fs.readFileSync(at('ads.json'), 'utf8'));

function check() {
  const bad = ['app', 'banner', 'fullScreen', 'rewarded'].filter(k => !new RegExp(`^${PUBLISHER}${k === 'app' ? '~' : '/'}\\d+$`).test(real[k]));
  if (new Set(Object.values(real)).size < 4) bad.push('two ids are the same');
  if (bad.length) throw new Error('Not ready for the public App Store. Fix "real" in ads.json: ' + bad.join(', '));
}
module.exports = () => {
  const live = process.env.ADS === 'real'; if (live) check();
  const { appId } = JSON.parse(fs.readFileSync(at('capacitor.config.json'), 'utf8'));
  const { app, ...units } = live ? real : test;
  fs.writeFileSync(at('www/app-config.js'), `window.ADS = ${JSON.stringify({ test: !live, ...units, support, privacy })};\nwindow.APP_ID = ${JSON.stringify(appId)};\n`);
  const plist = at('ios/App/App/Info.plist'), s = fs.readFileSync(plist, 'utf8'), id = /(?<=GADApplicationIdentifier<\/key>\s*<string>)[^<]*/;
  if (!id.test(s)) throw new Error('Info.plist has no GADApplicationIdentifier');
  fs.writeFileSync(plist, s.replace(id, app));
  console.log(live ? 'Real ads' : 'Test ads');
};
if (require.main === module) try { check(); console.log('The real ad ids are filled in'); } catch (e) { console.error(e.message); process.exit(1); }
