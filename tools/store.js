// Reads, fills and submits the App Store page through Apple's API. node tools/store.js inspect | register | fill | testers | clip BUILD | check | submit
// Only submit sends the app to review. Apple has no API for creating the app record, the privacy answers or the agreements.
const { token } = require('./check-apple.js'), { appId, appName } = require('../capacitor.config.json');
async function api(method, path, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + path, { method, headers: { authorization: 'Bearer ' + token(process.env), 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const t = await r.text(), j = t ? JSON.parse(t) : {};
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]}: ${r.status} ${(j.errors || []).map(e => `${e.title}: ${e.detail} ${e.source?.pointer || ''}${Object.values(e.meta?.associatedErrors || {}).flat().map(a => ' [' + a.detail + ']').join('')}`).join(' | ')}`);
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
async function upload(type, relationships, file, extra) {
  const bytes = fs.readFileSync(file);
  const { data } = await api('POST', '/v1/' + type, { data: { type, attributes: { fileName: path.basename(file), fileSize: bytes.length, ...extra }, relationships } });
  for (const o of data.attributes.uploadOperations) {
    const r = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map(h => [h.name, h.value])), body: bytes.subarray(o.offset, o.offset + o.length) });
    if (!r.ok) throw new Error('Sending ' + path.basename(file) + ': ' + r.status);
  }
  await api('PATCH', `/v1/${type}/${data.id}`, { data: { type, id: data.id, attributes: { uploaded: true, ...(!extra && { sourceFileChecksum: crypto.createHash('md5').update(bytes).digest('hex') }) } } }); // the asset library takes no checksum
  return data.id;
}

// Puts the pictures, the video and the wide header in Apple's asset library, then on the page. Apple's own list says which size goes where.
const size = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }; // width and height of a PNG
async function mediaPlan() {
  const spec = (await get('/v1/appAssetLibraryRefData?filter[features]=APP_STORE_VERSIONS')).data[0].attributes, dir = path.join(root, 'store'), list = d => fs.existsSync(path.join(dir, d)) ? fs.readdirSync(path.join(dir, d)).sort().map(f => d + '/' + f) : [];
  const iphone = new Set(spec.placementProfileGroups.filter(g => ['IPHONE_APP_STORE', 'ANY'].includes(g.platform)).map(g => g.placementProfileGroupId));
  const allowed = spec.features.find(f => f.featureId === 'APP_STORE_VERSIONS').placementPolicies;
  const spots = (specs, [w, h], types) => {
    const ids = specs.filter(s => s.dimensions.minWidth <= w && w <= s.dimensions.maxWidth && s.dimensions.minHeight <= h && h <= s.dimensions.maxHeight).map(s => s.specId);
    return spec.placementTypes.filter(t => types(t.placementTypeId)).flatMap(t => t.specMappings.filter(m => iphone.has(m.placementGroupId) && m.specs.some(s => ids.includes(s)) && allowed.some(p => p.placementType === t.placementTypeId && p.groupLimits.some(l => l.groupIds.includes(m.placementGroupId)))).map(m => ({ type: t.placementTypeId, group: m.placementGroupId, category: t.acceptsAssetCategories[0] })));
  };
  const plan = [...list('screenshots/6.9-inch'), ...list('screenshots/6.3-inch')].map(f => ({ file: f, kind: 'image', spots: spots(spec.imageSpecs, size(path.join(dir, f)), t => t === 'APP_SCREENSHOT') }));
  const shown = new Set(plan.flatMap(p => p.spots.map(s => s.group)));
  if (fs.existsSync(path.join(dir, 'preview.mp4'))) plan.push({ file: 'preview.mp4', kind: 'video', spots: spots(spec.videoSpecs, [886, 1920], t => t === 'APP_PREVIEW').filter(s => shown.has(s.group)) });
  if (fs.existsSync(path.join(dir, 'header.png'))) plan.push({ file: 'header.png', kind: 'image', spots: spots(spec.imageSpecs, size(path.join(dir, 'header.png')), t => !/SCREENSHOT|PREVIEW|EVENT/.test(t)) });
  return plan;
}
const assets = { image: 'appAssetLibraryImages', video: 'appAssetLibraryVideos' };
async function media(app, text, step) {
  const plan = await mediaPlan(), lib = (await get(`/v1/apps/${app.id}/assetLibrary`)).data.id, up = {}, placed = async () => (await get(`/v1/appStoreVersionLocalizations/${text.id}/placements?include=image,video&sort=placementGroupPosition&limit=200`)).data;
  for (const kind of Object.keys(assets)) up[kind] = (await get(`/v1/appAssetLibraries/${lib}/${kind}s?limit=200`)).data;
  for (const p of plan) await step(p.file, async () => {
    if (!p.spots.length) throw new Error('Apple lists no place for this size');
    // The name holds a fingerprint of the file, so a changed picture is sent again.
    const file = path.join(root, 'store', p.file), name = `${p.file} ${crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex').slice(0, 8)}`;
    p.asset = up[p.kind].find(a => a.attributes.referenceName === name && !['FAILED', 'AWAITING_UPLOAD'].includes(a.attributes.state))?.id
      || await upload(assets[p.kind], { assetLibrary: ref('appAssetLibraries', lib) }, file, { referenceName: name, category: p.spots[0].category, ...(p.kind === 'video' && { previewFrameTimeCode: '00:00:05:00' }) });
  });
  for (const p of plan.filter(p => p.asset)) await step(p.file + ' is processed', async () => {
    for (let i = 0; ; i++) {
      const a = (await get(`/v1/${assets[p.kind]}/${p.asset}`)).data.attributes;
      if (a.state === 'FAILED') throw new Error('Apple refused it: ' + JSON.stringify(a.stateDetails));
      if (a.state !== 'UPLOAD_COMPLETE') return;
      if (i > 60) throw new Error('Apple is still working on it. Run this again later.');
      await new Promise(r => setTimeout(r, 5000));
    }
  });
  const now = await placed(), at = x => x.relationships?.image?.data?.id || x.relationships?.video?.data?.id;
  const spots = {}; for (const p of plan) for (const s of p.spots) (spots[s.type + ' ' + s.group] ||= []).push(p);
  for (const [key, want] of Object.entries(spots)) await step(key, async () => {
    const [placementType, placementGroup] = key.split(' '), have = now.filter(x => x.attributes.placementType === placementType && x.attributes.placementGroup === placementGroup), ids = [];
    if (want.some(p => !p.asset)) throw new Error('a file is missing, so this place is left as it was');
    for (const x of have) if (!want.some(p => p.asset === at(x))) await api('DELETE', '/v1/appAssetLibraryPlacements/' + x.id);
    for (const p of want) ids.push(have.find(x => at(x) === p.asset)?.id || (await api('POST', '/v1/appAssetLibraryPlacements', { data: { type: 'appAssetLibraryPlacements', attributes: { placementType, placementGroup }, relationships: { [p.kind]: ref(assets[p.kind], p.asset), appStoreVersionLocalization: ref('appStoreVersionLocalizations', text.id) } } })).data.id);
    if (placementType === 'APP_SCREENSHOT') await api('POST', '/v1/appAssetLibraryPlacementOrderingRequests', { data: { type: 'appAssetLibraryPlacementOrderingRequests', attributes: { placementGroup }, relationships: { orderedPlacements: { data: ids.map(id => ({ type: 'appAssetLibraryPlacements', id })) }, appStoreVersionLocalization: ref('appStoreVersionLocalizations', text.id) } } });
    return `: ${ids.length}`;
  });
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
    await patch('appInfoLocalizations', l.id, { subtitle: line('Subtitle'), privacyPolicyUrl: c.privacyUrl, privacyPolicyText: c.privacyText }); // Apple wants the text too when the app record has an Apple TV version
  });
  if (!c.ageRatingConfirmed) console.log('SKIP  age rating: not confirmed yet, see ageRatingConfirmed in store/app-store.json');
  else await step('age rating', async () => { const a = (await get(`/v1/appInfos/${info.id}/ageRatingDeclaration`)).data; await patch('ageRatingDeclarations', a.id, c.ageRating); });

  // The app record can hold a Mac version too, so ask for the iPhone one.
  let v = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).data[0];
  if (!v) v = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: '1.0' }, relationships: rel } })).data;
  // MANUAL: once Apple approves the app, it waits until you press Release.
  await step('version', () => patch('appStoreVersions', v.id, { releaseType: 'MANUAL', ...(c.copyright && { copyright: c.copyright }) }).then(() => ''));
  await step('review contact', () => copyContact(app, v)); // Apple takes the notes only once the contact is there
  if (part('Notes for App Review').includes('TO FILL IN')) console.log('SKIP  review notes: store/listing.md still says TO FILL IN');
  else await step('review notes', async () => {
    const attributes = { demoAccountRequired: false, notes: part('Notes for App Review') }, d = await orNull(`/v1/appStoreVersions/${v.id}/appStoreReviewDetail`);
    if (d?.data) await patch('appStoreReviewDetails', d.data.id, attributes);
    else await api('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes, relationships: { appStoreVersion: ref('appStoreVersions', v.id) } } });
  });
  const text = (await get(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data[0];
  await step('description and keywords', () => patch('appStoreVersionLocalizations', text.id, { description: part('Description'), keywords: line('Keywords'), promotionalText: line('Promotional text'), supportUrl: c.supportUrl, marketingUrl: c.marketingUrl }).then(() => ''));
  await media(app, text, step);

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
// Reads what a review needs. Prints no names, addresses or numbers: these logs are public.
async function check(quiet) {
  const c = JSON.parse(fs.readFileSync(path.join(root, 'store/app-store.json'))), problems = [], say = (n, ok, more = '') => { if (!quiet) console.log((ok ? 'OK      ' : 'MISSING ') + n + more); if (!ok) problems.push(n); };
  const app = (await get(`/v1/apps?limit=200&filter[bundleId]=${appId}`)).data.find(a => a.attributes.bundleId === appId);
  const v = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).data[0], text = (await get(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data[0];
  const editable = ['PREPARE_FOR_SUBMISSION', 'REJECTED', 'METADATA_REJECTED', 'DEVELOPER_REJECTED'].includes(v.attributes.appStoreState);
  say('version can be sent', editable, `: ${v.attributes.versionString} is ${v.attributes.appStoreState}`);
  say('copyright', v.attributes.copyright);
  say('review contact', hasContact(await contactOf(v.id)));
  const pics = (await get(`/v1/appStoreVersionLocalizations/${text.id}/placements?limit=200`)).data, count = {};
  for (const p of pics) { const k = `${p.attributes.placementType} ${p.attributes.placementGroup} ${p.attributes.state}`; count[k] = (count[k] || 0) + 1; }
  say('pictures', pics.some(p => p.attributes.placementType === 'APP_SCREENSHOT'), ' ' + JSON.stringify(count));
  // Only a build made with "public" may go on the App Store. BUILD picks one; otherwise the newest is used.
  const builds = (await get(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=10`)).data;
  if (!quiet) for (const b of builds) console.log(`        build ${b.attributes.version} ${b.attributes.processingState} ${b.attributes.buildAudienceType} encryption=${b.attributes.usesNonExemptEncryption}`);
  const build = builds.find(b => b.attributes.processingState === 'VALID' && b.attributes.buildAudienceType === 'APP_STORE_ELIGIBLE' && (!process.env.BUILD || b.attributes.version === process.env.BUILD));
  say('public build', build, build ? ' ' + build.attributes.version : '');
  if (build) say('encryption answer', build.attributes.usesNonExemptEncryption === false);
  const there = (await get(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)).data, bought = [];
  for (const p of c.purchases || []) {
    const i = there.find(o => o.attributes.productId === `${appId}.${p.id}`), vs = i ? (await get(`/v2/inAppPurchases/${i.id}/versions`)).data : [], draft = vs.find(x => ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'REJECTED', 'DEVELOPER_REJECTED'].includes(x.attributes.state));
    say('purchase ' + p.id, draft && i.attributes.state !== 'MISSING_METADATA', `: ${i?.attributes.state}, versions ${vs.map(x => x.attributes.state).join(' ')}`);
    if (draft) bought.push(draft);
  }
  if (!quiet) console.log('The privacy answers and the Paid Apps agreement cannot be read here.');
  return { app, v, build, bought, problems };
}
const contactOf = async id => (await orNull(`/v1/appStoreVersions/${id}/appStoreReviewDetail`))?.data;
const hasContact = d => ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'].every(k => d?.attributes[k]);
// The person to call about the review is the same for every game, so copy it from a game of this account that has it.
async function copyContact(app, v) {
  const mine = await contactOf(v.id); if (hasContact(mine)) return ' (already there)';
  for (const a of (await get('/v1/apps?limit=200')).data) for (const o of a.id === app.id ? [] : (await get(`/v1/apps/${a.id}/appStoreVersions?limit=5`)).data) {
    const d = await contactOf(o.id); if (!hasContact(d)) continue;
    const { contactFirstName, contactLastName, contactPhone, contactEmail } = d.attributes;
    await api(mine ? 'PATCH' : 'POST', '/v1/appStoreReviewDetails' + (mine ? '/' + mine.id : ''), { data: { type: 'appStoreReviewDetails', ...(mine ? { id: mine.id } : { relationships: { appStoreVersion: ref('appStoreVersions', v.id) } }), attributes: { contactFirstName, contactLastName, contactPhone, contactEmail } } })
      .catch(() => { throw new Error('Apple refused the copied contact'); });
    return ' (copied from another game of this account)';
  }
  return ': NOT THERE YET, and no other game has one to copy';
}
// Sends the version and all its purchases to Apple in one go. A first version sent without its purchases gets stuck.
async function submit() {
  const { app, v, build, bought, problems } = await check();
  if (problems.length) throw new Error('Nothing was sent. Missing: ' + problems.join(', '));
  await api('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, ref('builds', build.id));
  let s = (await get(`/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`)).data[0];
  if (!s) s = (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: ref('apps', app.id) } } })).data;
  const items = (await get(`/v1/reviewSubmissions/${s.id}/items?include=appStoreVersion,inAppPurchaseVersion&limit=50`)).data, held = r => items.map(i => i.relationships?.[r]?.data?.id);
  for (const [name, type, id] of [['appStoreVersion', 'appStoreVersions', v.id], ...bought.map(b => ['inAppPurchaseVersion', 'inAppPurchaseVersions', b.id])])
    if (!held(name).includes(id)) await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: ref('reviewSubmissions', s.id), [name]: ref(type, id) } } });
  const n = (await get(`/v1/reviewSubmissions/${s.id}/items?limit=50`)).data.length;
  if (n !== 1 + bought.length) throw new Error(`Nothing was sent. The draft holds ${n} items instead of ${1 + bought.length}.`);
  const done = await api('PATCH', '/v1/reviewSubmissions/' + s.id, { data: { type: 'reviewSubmissions', id: s.id, attributes: { submitted: true } } });
  console.log(`Sent to Apple: the version and ${bought.length} purchases. State: ${done.data.attributes.state}`);
}
// Lets testers open the App Clip of one TestFlight build from the TestFlight app. Changes nothing on the App Store.
async function clip(number) {
  if (!/^\d{12}$/.test(number || '')) throw new Error('Give the build number, such as 202612310318.');
  const app = (await get(`/v1/apps?limit=200&filter[bundleId]=${appId}`)).data.find(a => a.attributes.bundleId === appId);
  const found = await get(`/v1/builds?filter[app]=${app.id}&filter[version]=${number}&include=buildBundles`);
  const bundle = (found.included || []).find(b => b.type === 'buildBundles' && b.attributes.bundleType === 'APP_CLIP');
  if (!bundle) throw new Error(`Build ${number} has no App Clip`);
  console.log('App Clip', bundle.attributes.bundleId);
  if ((await get(`/v1/buildBundles/${bundle.id}/betaAppClipInvocations`)).data.length) return console.log('Testers can open it already.');
  await api('POST', '/v1/betaAppClipInvocations', {
    data: { type: 'betaAppClipInvocations', attributes: { url: `https://appclip.apple.com/id?p=${bundle.attributes.bundleId}` },
      relationships: { buildBundle: ref('buildBundles', bundle.id), betaAppClipInvocationLocalizations: { data: [{ type: 'betaAppClipInvocationLocalizations', id: '${en}' }] } } },
    included: [{ type: 'betaAppClipInvocationLocalizations', id: '${en}', attributes: { title: 'Play the demo', locale: 'en-US' } }]
  });
  console.log('Testers can open it now.');
}
const jobs = { inspect, register, fill, testers, clip, check, submit };
if (!Object.hasOwn(jobs, process.argv[2])) { console.error('Use one of: ' + Object.keys(jobs).join(', ')); process.exit(1); }
jobs[process.argv[2]](process.argv[3]).catch(e => { console.log('::error::' + e.message); process.exit(1); });
