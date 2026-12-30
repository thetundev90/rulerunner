// Checks that the App Store Connect key works and the app exists there. Registers the bundle id if it is new. Prints the Apple team id.
// Needs APP_STORE_CONNECT_PRIVATE_KEY, APP_STORE_CONNECT_KEY_IDENTIFIER and APP_STORE_CONNECT_ISSUER_ID in the environment.
const crypto = require('crypto'), { appId, appName } = require('../capacitor.config.json');
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(env, now = Math.floor(Date.now() / 1000)) {
  const body = enc({ alg: 'ES256', kid: env.APP_STORE_CONNECT_KEY_IDENTIFIER, typ: 'JWT' }) + '.' + enc({ iss: env.APP_STORE_CONNECT_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  return body + '.' + crypto.sign('sha256', Buffer.from(body), { key: env.APP_STORE_CONNECT_PRIVATE_KEY, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
async function ask(what, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + what, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { authorization: 'Bearer ' + token(process.env), 'content-type': 'application/json' } });
  if (r.status === 401) throw new Error('Apple refused the key. All three values have the right shape, so they do not belong together or the key was revoked.');
  if (!r.ok) throw new Error(`Apple answered ${r.status}: ${(await r.json().catch(() => ({}))).errors?.[0]?.detail || 'no detail'}`);
  return (await r.json()).data;
}
const get = async what => (await ask(what)).map(x => x.attributes);
// Says which value has the wrong shape, without printing any of them.
function problems(env) {
  const out = [];
  if (!/^[A-Z0-9]{10}$/.test(env.APP_STORE_CONNECT_KEY_IDENTIFIER || '')) out.push('The key id (ASC_KEY_ID) should be 10 capital letters and digits.');
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(env.APP_STORE_CONNECT_ISSUER_ID || '')) out.push('The issuer id (ASC_ISSUER_ID) should look like 8-4-4-4-12 letters and digits.');
  try { if (crypto.createPrivateKey(env.APP_STORE_CONNECT_PRIVATE_KEY).asymmetricKeyDetails.namedCurve !== 'prime256v1') throw 0; }
  catch { out.push('The key (ASC_KEY_P8) should be the whole text of the .p8 file, with its BEGIN and END lines.'); }
  return out;
}
async function main() {
  const wrong = problems(process.env);
  if (wrong.length) throw new Error(wrong.join(' '));
  // The filters also match longer names, so the exact one is picked here.
  let id = (await get('bundleIds?limit=200&filter[identifier]=' + appId)).find(a => a.identifier === appId);
  if (!id) {
    id = (await ask('bundleIds', { data: { type: 'bundleIds', attributes: { identifier: appId, name: appName, platform: 'IOS' } } })).attributes;
    console.error(`Registered the bundle id ${appId} with Apple.`);
  }
  // Signing alone does not need the app to exist in App Store Connect.
  if (process.argv[2] !== 'sign' && !(await get('apps?limit=200&filter[bundleId]=' + appId)).some(a => a.bundleId === appId)) throw new Error(`Add an app with bundle id ${appId} in App Store Connect first.`);
  console.log(process.env.APPLE_TEAM_ID || id.seedId);
}
if (require.main === module) main().catch(e => { console.error('ERROR: ' + e.message); process.exit(1); });
module.exports = { token, problems };
