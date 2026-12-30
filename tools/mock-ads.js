// A stand-in for the AdMob plugin, for the tests. AD.log lists the calls. AD.skip: videos are closed early. AD.none: Google has no ad to show.
// AD.stuck: an ad never appears. sessionStorage.eu: the consent message is needed.
exports.ads = `window.mockAds ||= (() => {
  const on = {}, fire = e => (on[e] || []).slice().forEach(f => f({})), AD = window.AD = { log: [] }, log = s => AD.log.push(s);
  const full = async (name, ev) => { if (AD.stuck) return; log(name); setTimeout(() => { fire(ev + 'Showed'); setTimeout(() => { if (!AD.skip) fire(ev + 'Reward'); fire(ev + 'Dismissed'); }, 30); }, 10); };
  return {
    async addListener(e, f) { (on[e] ||= []).push(f); return { remove() { on[e] = on[e].filter(x => x !== f); } }; },
    async requestConsentInfo() { const eu = !!sessionStorage.eu; return { status: eu ? 'REQUIRED' : 'NOT_REQUIRED', isConsentFormAvailable: eu, canRequestAds: !eu, privacyOptionsRequirementStatus: eu ? 'REQUIRED' : 'NOT_REQUIRED' }; },
    async showConsentForm() { log('consent'); return { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }; },
    async showPrivacyOptionsForm() { log('choices'); },
    async initialize(o) { log('init ' + o.maxAdContentRating); },
    async showBanner(o) { log('banner ' + o.adId + ' test=' + o.isTesting + ' npa=' + o.npa); setTimeout(() => fire('bannerAdLoaded'), 10); },
    async hideBanner() { log('hide'); }, async resumeBanner() { log('resume'); },
    async prepareInterstitial() { if (AD.none) throw new Error('no fill'); }, async prepareRewardVideoAd() { if (AD.none) throw new Error('no fill'); },
    showInterstitial: () => full('full screen', 'interstitialAd'), showRewardVideoAd: () => full('video', 'onRewardedVideoAd')
  };
})()`;
// The same for Apple's purchases. BUY.log lists the finished ones, BUY.next makes the next purchase fail with that message,
// BUY.crash: the app closes before Apple is told. sessionStorage.noShop: Apple has no prices.
exports.store = `window.mockStore ||= (() => {
  const M = JSON.parse(sessionStorage.apple || '{"waiting":[],"owned":[],"n":0}'), keep = () => sessionStorage.apple = JSON.stringify(M), on = [], BUY = window.BUY = { M, keep, log: [] };
  return {
    async addListener(e, f) { on.push(f); return { remove() {} }; }, async configure(o) { BUY.manual = !o.autoFinishTransactions; },
    async getUnfinishedTransactions() { return { transactions: [...M.waiting] }; },
    async getProducts({ productIdentifiers }) { return { products: sessionStorage.noShop ? [] : productIdentifiers.map((identifier, i) => ({ identifier, priceString: (i + 1) + ',99 €' })) }; },
    async purchaseProduct(o) {
      if (BUY.next) { const m = BUY.next; BUY.next = ''; throw new Error(m); }
      const t = { transactionId: 't' + ++M.n, productIdentifier: o.productIdentifier }; if (!o.isConsumable) M.owned.push(t); M.waiting.push(t); keep(); on.forEach(f => f(t)); return t;
    },
    async finishTransaction({ transactionId }) { if (BUY.crash) throw new Error('closed'); BUY.log.push(transactionId); M.waiting = M.waiting.filter(t => t.transactionId !== transactionId); keep(); },
    async restorePurchases() {}, async getPurchases() { return { purchases: M.owned }; }
  };
})()`;
