// Reads or fills the App Store page through Apple's API. node tools/store.js inspect | register | fill | testers
// It never submits the app for review. Apple has no API for creating the app record, the privacy answers or the agreements.
const { token } = require('./check-apple.js'), { appId, appName } = require('../capacitor.config.json');
async function api(method, path, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + path, { method, headers: { authorization: 'Bearer ' + token(process.env), 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const t = await r.text(), j = t ? JSON.parse(t) : {};
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]}: ${r.status} ${(j.errors || []).map(e => `${e.title}: ${e.detail} ${e.source?.pointer || ''}`).join(' | ')}`);
  return j;
}
const get = p => api('GET', p);
async function inspect() {
  for (const [n, v] of [['key text', process.env.APP_STORE_CONNECT_PRIVATE_KEY], ['key id', process.env.APP_STORE_CONNECT_KEY_IDENTIFIER], ['issuer id', process.env.APP_STORE_CONNECT_ISSUER_ID]])
    console.log(n, v ? `is set, ${v.length} characters, ${v === v.trim() ? 'no' : 'has'} extra spaces` : 'is MISSING');
  const show = async (n, f) => { try { console.log('\n' + n, JSON.stringify(await f(), null, 1)); } catch (e) { console.log('\n' + n, 'FAILED', e.message); } };
  const brief = j => [].concat(j.data ?? []).map(d => ({ id: d.id, ...d.attributes }));
  let app;
  await show('bundle ids', async () => brief(await get(`/v1/bundleIds?limit=200&filter[identifier]=${appId}`)));
  await show('app', async () => { const l = brief(await get(`/v1/apps?limit=200&filter[bundleId]=${appId}`)); app = l.find(a => a.bundleId === appId); return l; });
  if (!app) return;
  await show('builds', async () => brief(await get(`/v1/builds?filter[app]=${app.id}&limit=5`)));
  await show('versions', async () => brief(await get(`/v1/apps/${app.id}/appStoreVersions`)));
  await show('purchases', async () => brief(await get(`/v1/apps/${app.id}/inAppPurchasesV2`)));
  const infos = brief(await get(`/v1/apps/${app.id}/appInfos`));
  await show('app info', async () => infos);
  await show('names', async () => brief(await get(`/v1/appInfos/${infos[0].id}/appInfoLocalizations`)));
  await show('age rating', async () => brief(await get(`/v1/appInfos/${infos[0].id}/ageRatingDeclaration`)));
}
// Registers the bundle id, so that it can be picked when the app record is created. Does nothing if it is there already.
async function register() {
  const found = (await get(`/v1/bundleIds?limit=200&filter[identifier]=${appId}`)).data.find(b => b.attributes.identifier === appId);
  if (found) return console.log('The bundle id is already registered.');
  await api('POST', '/v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: appId, name: appName, platform: 'IOS' } } });
  console.log('Registered the bundle id ' + appId);
}
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..');
const ref = (type, id) => ({ data: { type, id } });
const orNull = p => get(p).catch(e => { if (/: 404 /.test(e.message)) return null; throw e; });

// Reserve a place, send the bytes, then confirm with a checksum: Apple's way for every picture.
async function upload(type, relationships, file) {
  const bytes = fs.readFileSync(file);
  const { data } = await api('POST', '/v1/' + type, { data: { type, attributes: { fileName: path.basename(file), fileSize: bytes.length }, relationships } });
  for (const o of data.attributes.uploadOperations) {
    const r = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map(h => [h.name, h.value])), body: bytes.subarray(o.offset, o.offset + o.length) });
    if (!r.ok) throw new Error('Sending ' + path.basename(file) + ': ' + r.status);
  }
  await api('PATCH', `/v1/${type}/${data.id}`, { data: { type, id: data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(bytes).digest('hex') } } });
}

// Fills the page from store/. Safe to run again: it updates texts and adds only what is missing.
async function fill() {
  const c = JSON.parse(fs.readFileSync(path.join(root, 'store/app-store.json'))), md = fs.readFileSync(path.join(root, 'store/listing.md'), 'utf8');
  const line = k => md.match(new RegExp(`\\*\\*${k}[^*]*\\*\\* (.+)`))[1].trim(), part = k => md.split(`## ${k}\n`)[1].split('\n## ')[0].trim();
  const app = (await get(`/v1/apps?limit=200&filter[bundleId]=${appId}`)).data.find(a => a.attributes.bundleId === appId);
  if (!app) throw new Error('Create the app record in App Store Connect first.');
  const rel = { app: ref('apps', app.id) }; let failed = 0;
  const step = async (name, f) => { try { console.log('OK    ' + name + (await f() || '')); } catch (e) { failed++; console.log(`::error::${name}: ${e.message}`); } };
  const patch = (type, id, attributes, relationships) => api('PATCH', `/v1/${type}/${id}`, { data: { type, id, attributes, relationships } });

  await step('content rights', () => patch('apps', app.id, { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' }).then(() => ''));
  const info = (await get(`/v1/apps/${app.id}/appInfos`)).data[0];
  await step('category', () => patch('appInfos', info.id, undefined, { primaryCategory: ref('appCategories', 'GAMES'), primarySubcategoryOne: ref('appCategories', c.subcategories[0]), primarySubcategoryTwo: ref('appCategories', c.subcategories[1]), secondaryCategory: ref('appCategories', 'ENTERTAINMENT') }).then(() => ''));
  await step('subtitle and privacy link', async () => {
    const l = (await get(`/v1/appInfos/${info.id}/appInfoLocalizations`)).data[0];
    await patch('appInfoLocalizations', l.id, { subtitle: line('Subtitle'), privacyPolicyUrl: c.privacyUrl });
  });
  if (!c.ageRatingConfirmed) console.log('SKIP  age rating: not confirmed yet, see ageRatingConfirmed in store/app-store.json');
  else await step('age rating', async () => { const a = (await get(`/v1/appInfos/${info.id}/ageRatingDeclaration`)).data; await patch('ageRatingDeclarations', a.id, c.ageRating); });

  // The app record can hold a Mac version too, so ask for the iPhone one.
  let v = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).data[0];
  if (!v) v = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: '1.0' }, relationships: rel } })).data;
  // MANUAL: once Apple approves the app, it waits until you press Release.
  await step('version', () => patch('appStoreVersions', v.id, { releaseType: 'MANUAL', ...(c.copyright && { copyright: c.copyright }) }).then(() => ''));
  if (part('Notes for App Review').includes('TO FILL IN')) console.log('SKIP  review notes: store/listing.md still says TO FILL IN');
  else await step('review notes', async () => {
    const attributes = { demoAccountRequired: false, notes: part('Notes for App Review') }, d = await orNull(`/v1/appStoreVersions/${v.id}/appStoreReviewDetail`);
    if (d?.data) await patch('appStoreReviewDetails', d.data.id, attributes);
    else await api('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes, relationships: { appStoreVersion: ref('appStoreVersions', v.id) } } });
  });
  const text = (await get(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data[0];
  await step('description and keywords', () => patch('appStoreVersionLocalizations', text.id, { description: part('Description'), keywords: line('Keywords'), promotionalText: line('Promotional text'), supportUrl: c.supportUrl, marketingUrl: c.marketingUrl }).then(() => ''));
  for (const [dir, screenshotDisplayType] of [['6.9-inch', 'APP_IPHONE_67'], ['6.3-inch', 'APP_IPHONE_61']]) if (!fs.existsSync(path.join(root, 'store/screenshots', dir))) console.log(`SKIP  ${dir} screenshots: none in store/screenshots yet`);
  else await step(dir + ' screenshots', async () => {
    let set = (await get(`/v1/appStoreVersionLocalizations/${text.id}/appScreenshotSets`)).data.find(s => s.attributes.screenshotDisplayType === screenshotDisplayType);
    if (!set) set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType }, relationships: { appStoreVersionLocalization: ref('appStoreVersionLocalizations', text.id) } } })).data;
    const have = (await get(`/v1/appScreenshotSets/${set.id}/appScreenshots`)).data.map(s => s.attributes.fileName), from = path.join(root, 'store/screenshots', dir);
    for (const f of fs.readdirSync(from).sort()) if (!have.includes(f)) await upload('appScreenshots', { appScreenshotSet: ref('appScreenshotSets', set.id) }, path.join(from, f));
  });

  const all = (await get('/v1/territories?limit=200')).data.map(t => t.id), lands = all.filter(t => !c.skipCountries.includes(t));
  // Prices are set in US dollars; Apple works out the other currencies.
  const schedule = (type, owner, ownerRef, priceType, pointName, pointType, point) => api('POST', '/v1/' + type, {
    data: { type, relationships: { [owner]: ownerRef, baseTerritory: ref('territories', 'USA'), manualPrices: { data: [{ type: priceType, id: '${price}' }] } } },
    included: [{ type: priceType, id: '${price}', attributes: { startDate: null }, relationships: { [pointName]: ref(pointType, point), ...(owner === 'inAppPurchase' && { inAppPurchaseV2: ownerRef }) } }] });
  await step('price: free', async () => {
    const points = (await get(`/v1/apps/${app.id}/appPricePoints?filter[territory]=USA&limit=200`)).data, free = points.find(p => Number(p.attributes.customerPrice) === 0);
    await schedule('appPriceSchedules', 'app', ref('apps', app.id), 'appPrices', 'appPricePoint', 'appPricePoints', free.id);
  });
  await step('countries', async () => {
    if (await orNull(`/v1/apps/${app.id}/appAvailabilityV2`)) return ' (already set, left as they are)';
    await api('POST', '/v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { ...rel, territoryAvailabilities: { data: all.map(t => ({ type: 'territoryAvailabilities', id: `\${${t}}` })) } } },
      included: all.map(t => ({ type: 'territoryAvailabilities', id: `\${${t}}`, attributes: { available: lands.includes(t) }, relationships: { territory: ref('territories', t) } })) });
    return `: ${lands.length}, without ${c.skipCountries.join(' and ')}`;
  });

  const old = (await get(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)).data;
  for (const p of c.purchases || []) {
    const productId = `${appId}.${p.id}`; let i = old.find(o => o.attributes.productId === productId);
    await step('purchase ' + productId, async () => { if (!i) i = (await api('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { name: appName + ' ' + p.name, productId, inAppPurchaseType: p.type, reviewNote: c.purchaseNote }, relationships: rel } })).data; });
    if (!i) continue;
    const me = ref('inAppPurchases', i.id), at = `/v2/inAppPurchases/${i.id}/`;
    await step(p.id + ' text', async () => { if (!(await get(at + 'inAppPurchaseLocalizations')).data.length) await api('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale: 'en-US', name: p.name, description: p.text }, relationships: { inAppPurchaseV2: me } } }); });
    await step(p.id + ' countries', async () => { if (!await orNull(at + 'inAppPurchaseAvailability')) await api('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { inAppPurchase: me, availableTerritories: { data: lands.map(id => ({ type: 'territories', id })) } } } }); });
    await step(`${p.id} price $${p.price}`, async () => {
      const point = (await get(at + 'pricePoints?filter[territory]=USA&limit=8000')).data.find(x => Number(x.attributes.customerPrice) === Number(p.price));
      if (!point) throw new Error('Apple has no such price');
      await schedule('inAppPurchasePriceSchedules', 'inAppPurchase', me, 'inAppPurchasePrices', 'inAppPurchasePricePoint', 'inAppPurchasePricePoints', point.id);
    });
    await step(p.id + ' review picture', async () => { if (!(await orNull(at + 'appStoreReviewScreenshot'))?.data) await upload('inAppPurchaseAppStoreReviewScreenshots', { inAppPurchaseV2: me }, path.join(root, 'store/shop.png')); });
  }
  if (failed) throw new Error(`${failed} steps failed, see above. The rest is filled in.`);
  console.log('Done. Anything marked SKIP above is still missing. Nothing was submitted.');
}
// Lets the owner of the Apple account test every TestFlight build. Prints no names or addresses: these logs are public.
async function testers() {
  const app = (await get(`/v1/apps?limit=200&filter[bundleId]=${appId}`)).data.find(a => a.attributes.bundleId === appId);
  let group = (await get(`/v1/betaGroups?filter[app]=${app.id}&filter[isInternalGroup]=true&limit=50`)).data[0];
  if (!group) group = (await api('POST', '/v1/betaGroups', { data: { type: 'betaGroups', attributes: { name: 'Owner', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: ref('apps', app.id) } } })).data;
  console.log('Internal group is there, gets every build:', group.attributes.hasAccessToAllBuilds);
  const owner = (await get('/v1/users?filter[roles]=ACCOUNT_HOLDER&limit=5')).data[0]?.attributes;
  if (!owner) throw new Error('No account holder found');
  const inGroup = (await get(`/v1/betaGroups/${group.id}/betaTesters?limit=200`)).data.some(t => t.attributes.email?.toLowerCase() === owner.username.toLowerCase());
  if (!inGroup) await api('POST', '/v1/betaTesters', { data: { type: 'betaTesters', attributes: { email: owner.username, firstName: owner.firstName, lastName: owner.lastName }, relationships: { betaGroups: { data: [{ type: 'betaGroups', id: group.id }] } } } })
    .catch(e => { throw new Error(e.message.split(owner.username).join('(owner)')); });
  console.log(inGroup ? 'The owner is already a tester.' : 'Added the owner as a tester.');
  const builds = (await get(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=3&include=buildBetaDetail`));
  for (const b of builds.data) console.log('Build', b.attributes.version, b.attributes.processingState, (builds.included || []).find(d => d.id === b.relationships.buildBetaDetail?.data?.id)?.attributes.internalBuildState || '');
}
const jobs = { inspect, register, fill, testers };
if (!Object.hasOwn(jobs, process.argv[2])) { console.error('Use one of: ' + Object.keys(jobs).join(', ')); process.exit(1); }
jobs[process.argv[2]]().catch(e => { console.log('::error::' + e.message); process.exit(1); });
