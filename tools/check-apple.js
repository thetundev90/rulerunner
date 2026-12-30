// Read-only check that the App Store Connect key works and the app exists there. Prints the Apple team id.
// Needs APP_STORE_CONNECT_PRIVATE_KEY, APP_STORE_CONNECT_KEY_IDENTIFIER and APP_STORE_CONNECT_ISSUER_ID in the environment.
const crypto = require('crypto'), { appId } = require('../capacitor.config.json');
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(env, now = Math.floor(Date.now() / 1000)) {
  const body = enc({ alg: 'ES256', kid: env.APP_STORE_CONNECT_KEY_IDENTIFIER, typ: 'JWT' }) + '.' + enc({ iss: env.APP_STORE_CONNECT_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  return body + '.' + crypto.sign('sha256', Buffer.from(body), { key: env.APP_STORE_CONNECT_PRIVATE_KEY, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
async function get(what) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + what, { headers: { authorization: 'Bearer ' + token(process.env) } });
  if (r.status === 401) throw new Error('Apple refused the key. Check the key, key id and issuer id.');
  if (!r.ok) throw new Error(`Apple answered ${r.status}: ${(await r.json().catch(() => ({}))).errors?.[0]?.detail || 'no detail'}`);
  return (await r.json()).data.map(x => x.attributes);
}
async function main() {
  // The filters also match longer names, so the exact one is picked here.
  const id = (await get('bundleIds?limit=200&filter[identifier]=' + appId)).find(a => a.identifier === appId);
  if (!id) throw new Error(`Register the bundle id ${appId} in your Apple developer account first.`);
  if (!(await get('apps?limit=200&filter[bundleId]=' + appId)).some(a => a.bundleId === appId)) throw new Error(`Add an app with bundle id ${appId} in App Store Connect first.`);
  console.log(process.env.APPLE_TEAM_ID || id.seedId);
}
if (require.main === module) main().catch(e => { console.error('ERROR: ' + e.message); process.exit(1); });
module.exports = { token };
