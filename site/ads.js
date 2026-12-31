// iPhone app only: Google AdMob ads and the "Privacy and ads" window. The web version has no ads and never loads this file.
// The ids come from ads.json. Never ask or reward players for tapping an ad: Google closes accounts for that. Rewarding a watched video is allowed.
window.Ads = (() => {
  const C = window.ADS, AdMob = capacitorExports.registerPlugin('AdMob'), root = document.documentElement;
  const ROUNDS = 3, GAP = 120e3;                      // a full-screen ad at most every 3 finished rounds, and 2 minutes apart
  const SPACE = '84px';                               // kept free under the start screen's buttons: a 50-point banner with a gap on both sides
  const opts = id => ({ adId: id, isTesting: C.test, npa: true });   // npa: non-personalised ads, so no tracking prompt is needed
  const UNIT = { Interstitial: C.fullScreen, RewardVideoAd: C.rewarded }, EVENT = { Interstitial: 'interstitialAd', RewardVideoAd: 'onRewardedVideoAd' };
  const loaded = {}, loading = {};
  let ready = false, starting = false, tried = -Infinity, atHome = false, covered = 0, plus = false, banner = false, whenHome = [];
  let rounds = 0, last = Date.now(), leaving = false, choices = false;
  const api = { hush() {} };                          // a game with music replaces hush(on)

  const space = on => on && !plus ? root.style.setProperty('--ad', SPACE) : root.style.removeProperty('--ad');
  space(true);                                        // from the start, so no button moves under a finger when the banner arrives

  async function start() {
    if (ready || starting) return;
    starting = true; tried = Date.now();
    try {
      let allowed = C.test;
      try {
        let c = await AdMob.requestConsentInfo();
        if (c.isConsentFormAvailable && c.status === 'REQUIRED') {
          if (!atHome) await new Promise(r => whenHome.push(r));     // never over a running game
          c = await AdMob.showConsentForm();
        }
        allowed = c.canRequestAds; choices = c.privacyOptionsRequirementStatus === 'REQUIRED';
      } catch (e) { console.warn('Consent check failed', e); }
      if (!allowed) return space(false);
      await AdMob.initialize({ maxAdContentRating: 'General' });
      await AdMob.addListener('bannerAdLoaded', () => { space(true); if (!showing()) AdMob.hideBanner().catch(() => {}); });
      await AdMob.addListener('bannerAdFailedToLoad', () => { banner = false; space(false); });
      ready = true; drawBanner(); refill();
    } catch (e) { console.warn('Ads not ready', e); space(false); }
    finally { starting = false; }
  }

  const showing = () => atHome && !covered && !plus;
  function drawBanner() {
    if (!ready) return;
    if (showing() && !banner) { banner = true; AdMob.showBanner({ ...opts(C.banner), adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: 10 }).catch(() => { banner = false; }); }
    else if (banner) (showing() ? AdMob.resumeBanner() : AdMob.hideBanner()).catch(() => {});
  }
  function home(on) {                                 // the banner is only on the start screen, never beside play
    atHome = on; drawBanner();
    if (!on) return;
    whenHome.splice(0).forEach(f => f());
    if (!ready && Date.now() - tried > 60e3) start(); // for example when the phone was offline
  }

  function refill() {
    for (const kind in UNIT) if (ready && !loaded[kind] && !loading[kind]) {
      loading[kind] = true;
      AdMob['prepare' + kind](opts(UNIT[kind])).then(() => { loaded[kind] = true; }, () => {}).then(() => { loading[kind] = false; });
    }
  }

  // Shows an ad that is already loaded and waits until it is closed. The game always goes on, even if the ad never appears.
  async function play(kind) {
    if (!ready || !loaded[kind]) return {};
    loaded[kind] = false;
    const name = EVENT[kind], off = [], on = async (e, f) => off.push(await AdMob.addListener(name + e, f));
    let earned = false, shown = false, timer;
    api.hush(true);
    try {
      await new Promise((done, fail) => (async () => {
        await on('Dismissed', () => setTimeout(done, 200));          // the reward can be reported just after closing
        await on('FailedToShow', () => fail(new Error('failed to show')));
        await on('Showed', () => { shown = true; clearTimeout(timer); });
        await on('Reward', () => { earned = true; });
        timer = setTimeout(() => fail(new Error('no ad appeared')), 6000);
        await AdMob['show' + kind]({ adId: UNIT[kind] });
      })().catch(fail));
    } catch (e) { console.warn('Ad not shown', e); }
    clearTimeout(timer); off.forEach(l => l.remove()); api.hush(false);
    if (shown) last = Date.now();
    refill();
    return { shown, earned };
  }

  // A window over the game. The banner lies above the page, so it is hidden while a window is open.
  function box(html, click, closed) {
    const d = document.createElement('dialog'); d.className = 'app-window'; d.innerHTML = html;
    d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('close' in b.dataset) d.close(); else if (click) click(b, d); };
    d.addEventListener('close', () => { d.remove(); covered--; drawBanner(); if (closed) closed(); });
    document.body.append(d); covered++; drawBanner(); d.showModal();
    return d;
  }
  const info = () => box(`<h2>Privacy and ads</h2>
      <p>Your progress and settings stay on this iPhone. We have no accounts and no server, and we do not collect your name or contacts.</p>
      <p>Ads come from Google AdMob. To show and measure ads and prevent fraud, Google may process device information, your IP address and rough location, and how you interact with ads. We ask Google for non-personalised ads and do not track you across other apps.</p>
      <p>Purchases are handled by Apple. We are told what was bought, never your payment details.</p>
      <p>Deleting the app deletes everything it stored.</p>
      <p><a href="${C.privacy}" target="_blank" rel="noopener">Full privacy policy</a></p>
      <p><a href="mailto:${C.support}?subject=Ad%20report" target="_blank">Report an ad</a> or ask a question: ${C.support}. Say what the ad showed. A screenshot helps.</p>
      ${choices ? '<button data-choices>Ad privacy choices</button>' : ''}<button data-close>Close</button>`,
    b => AdMob.showPrivacyOptionsForm().catch(() => { b.textContent = 'Could not open. Try again later.'; }));
  const css = document.createElement('style');
  css.textContent = `.app-window{box-sizing:border-box;border:0;border-radius:22px;background:#fff;color:#1c1530;width:min(430px,calc(100vw - 28px));max-height:calc(100vh - 90px);overflow:auto;padding:24px 20px;text-align:left;font-size:16px;line-height:1.4;touch-action:pan-y}
.app-window::backdrop{background:#0009}.app-window h2{margin:0 0 12px;font-size:28px;line-height:1.1;color:inherit}.app-window p{margin:0 0 12px;overflow-wrap:anywhere}.app-window a{color:#1d4fd8}
.app-window button{display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:14px;background:#e6e3f0;color:#1c1530;font-size:18px;line-height:1.2;box-shadow:none}
.app-window button:disabled{opacity:.5}.app-window button.buy{background:#ffd23c;font-weight:800}.app-window .item{border-top:2px solid #e6e3f0;padding:12px 0;display:flex;gap:12px;align-items:center}.app-window .item div{flex:1}.app-window .item button{width:96px;flex:none;margin:0;padding:6px;font-size:16px}.app-window .item p{font-size:15px}.app-window .item p{margin:4px 0 0}.app-window h3{margin:0;font-size:19px;line-height:1.2;color:inherit}`;
  document.head.append(css);
  const link = document.getElementById('adInfo'); if (link) { link.hidden = false; link.onclick = info; }

  return Object.defineProperties(api, Object.getOwnPropertyDescriptors({   // not Object.assign, which would freeze plus and canReward
    start, home, box,
    get plus() { return plus; }, set plus(v) { plus = !!v; if (plus) space(false); drawBanner(); },   // Plus players see no banner and no full-screen ads
    roundOver() { rounds++; refill(); },              // the game reports each finished round
    async next(go) {                                  // leaving a result screen: sometimes a full-screen ad first, then go()
      if (leaving) return;
      leaving = true;
      try { if (!plus && rounds >= ROUNDS && Date.now() - last >= GAP && (await play('Interstitial')).shown) rounds = 0; } finally { leaving = false; }
      go();
    },
    get canReward() { return ready && !!loaded.RewardVideoAd; },   // only offer a video that is ready to play
    async reward() { if (leaving) return false; leaving = true; try { return !!(await play('RewardVideoAd')).earned; } finally { leaving = false; } }
  }));
})();
