// Changes the game's name everywhere, and the bundle id if given: node tools/rename.js "New Name" [com.example.newname]
// Then run node tools/make-icon.js, because the launch screen shows the name. Don't change the bundle id after the first upload.
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, '..', f);
const [name, id] = process.argv.slice(2), old = JSON.parse(fs.readFileSync(at('capacitor.config.json')));
if (!name || !/^[\p{L}\p{N} :!-]{2,30}$/u.test(name)) throw new Error('Give a name of 2 to 30 letters, numbers or spaces');
if (id && !/^[a-z][a-z0-9-]*(\.[a-z0-9-]+){2,}$/i.test(id)) throw new Error('The bundle id should look like com.example.game');
const heading = n => '<h1>' + n.replace(/ /g, '<br>') + '</h1>';
for (const f of ['capacitor.config.json', 'site/index.html', 'ios/App/App/Info.plist', 'ios/App/App.xcodeproj/project.pbxproj', 'store/listing.md', 'store/privacy.html', 'README.md']) {
  let s = fs.readFileSync(at(f), 'utf8').replaceAll(heading(old.appName), heading(name)).replaceAll(old.appName, name);
  if (id) s = s.replaceAll(old.appId, id);
  fs.writeFileSync(at(f), s);
}
console.log(`${old.appName} is now ${name}${id ? ' (' + id + ')' : ''}`);
