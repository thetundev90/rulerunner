// iPhone app only: Apple in-app purchases and the shop window. What is sold is in shop-items.js. The web version sells nothing.
// Each game sells one kind of help (a hint, an extra life...) in packs, and Plus, a one-time purchase.
window.Shop = (() => {
  const Store = capacitorExports.registerPlugin('NativePurchases'), { items, help, plus } = window.SHOP;
  const idOf = p => window.APP_ID + '.' + p.id, itemOf = t => items.find(p => idOf(p) === t.productIdentifier);
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let S = { n: 0, plus: false, delivered: [] }, keep = async () => {}, grant = () => {}, win = null;

  // state: the part of the saved game that belongs to the shop. keep(): saves the game, and resolves once it is on the phone.
  // grant(item): hands over an item that is neither help nor Plus.
  function start(game) {
    S = game.state; keep = game.keep; grant = game.grant || grant;
    if (S.n == null) S.n = help.start; S.delivered ||= []; Ads.plus = S.plus;
    const b = document.getElementById('shopBtn'); if (b) { b.hidden = false; b.onclick = () => open(); }
    connect();
  }

  // An item is handed over once per Apple transaction, saved, and only then is Apple told it was delivered.
  // If the app closes in between, Apple hands the purchase over again at the next start.
  async function deliver(t) {
    const p = itemOf(t); if (!p) return;
    if (p.once) { S.plus = !t.revocationDate; Ads.plus = S.plus; }
    else if (!t.revocationDate && !S.delivered.includes(t.transactionId)) { S.delivered.push(t.transactionId); if (p.give) S.n += p.give; else grant(p); }
    await keep();
    await Store.finishTransaction({ transactionId: t.transactionId });
    draw();
  }
  async function connect() {
    try {
      await Store.configure({ autoFinishTransactions: false });
      await Store.addListener('transactionUpdated', t => deliver(t).catch(() => {}));
      const { transactions } = await Store.getUnfinishedTransactions();
      for (const t of transactions) await deliver(t).catch(() => {});     // one stuck purchase must not close the shop
      await prices();
    } catch (e) { console.warn('Shop not ready', e); }
  }
  async function prices() {                          // an item can be bought only once Apple has confirmed its price
    const { products } = await Store.getProducts({ productIdentifiers: items.map(idOf), productType: 'inapp' });
    for (const p of items) p.price = products.find(q => q.identifier === idOf(p))?.priceString;
    draw();
  }

  async function buy(p) {
    say('');
    try { await deliver(await Store.purchaseProduct({ productIdentifier: idOf(p), productType: 'inapp', isConsumable: !p.once, autoAcknowledgePurchases: false })); say('Thank you!'); }
    catch (e) { if (/pending/i.test(e.message)) say('Waiting for approval. It arrives here once approved.'); else if (!/cancel/i.test(e.message)) say('The purchase did not go through. Try again later.'); }
  }
  async function restore() {
    say('');
    try {
      await Store.restorePurchases();
      const { purchases } = await Store.getPurchases({ productType: 'inapp', onlyCurrentEntitlements: true });
      if (!purchases.some(t => itemOf(t)?.once)) return say('There is no purchase to restore.');
      S.plus = true; Ads.plus = true; await keep(); draw(); say('Restored.');
    } catch { say('Could not reach the App Store. Try again later.'); }
  }

  const say = t => { if (win) win.querySelector('.say').textContent = t; };
  function draw() {
    if (!win) return;
    win.querySelector('.have').textContent = `You have ${S.n} ${S.n === 1 ? help.one : help.many}.`;
    win.querySelector('.items').innerHTML = items.map(p => { const own = p.once && S.plus;
      return `<div class="item"><div><h3>${esc(p.name)}</h3><p>${esc(p.note)}</p></div><button class="buy" data-buy="${p.id}"${own || !p.price ? ' disabled' : ''}>${own ? 'Yours' : esc(p.price || 'Not available')}</button></div>`; }).join('');
  }
  function open(closed) {
    if (win) return;
    win = Ads.box(`<h2>Shop</h2><p class="have"></p><div class="items"></div><p class="say" role="status"></p><button data-restore>Restore purchases</button><button data-close>Close</button>`, async b => {
      if (b.disabled) return; b.disabled = true;
      if (b.dataset.buy) await buy(items.find(p => p.id === b.dataset.buy)); else await restore();
      b.disabled = false; draw();
    }, () => { win = null; if (closed) closed(); });
    draw(); if (items.some(p => !p.price)) prices().catch(() => {});
  }

  // Buttons for one moment when help is useful, put into el. go() runs once the help is paid for.
  function offer(el, label, go) {
    const redraw = () => offer(el, label, go), add = (text, f) => { const b = document.createElement('button'); b.textContent = text; b.onclick = f; el.append(b); };
    let used = false; const once = f => async () => { if (used) return; used = true; if (await f() === false) { used = false; redraw(); } else { el.textContent = ''; go(); } };
    el.textContent = '';
    if (S.plus) return add(`${label} (${plus})`, once(async () => {}));
    if (S.n > 0) add(`${label} (${S.n} left)`, once(async () => { S.n--; await keep(); }));
    if (Ads.canReward) add(`Watch a video: ${label.toLowerCase()}`, once(() => Ads.reward()));
    if (!S.n) add(`Get more ${help.many}`, () => open(redraw));
  }
  return { start, open, offer, get state() { return S; } };
})();
