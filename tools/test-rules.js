// Checks every rule on many random courses: exactly one safe stamp, every rule appears, same seed = same route.
const R = require('../site/rules.js');
const seen = {}, lanes = [0, 0, 0];
for (let seed = 1; seed <= 400; seed++) {
  const next = R.course(seed), again = R.course(seed);
  let last = null, prev = 0;
  for (let g = 0; g < 120; g++) {
    const a = next(), b = again();
    if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('route not repeatable');
    const ctx = { i: a.i, last: a.ref || last };
    const ok = a.cards.map(c => a.rule.ok(c, a.cards, ctx));
    if (ok.filter(Boolean).length !== 1 || !ok[a.safe]) throw Error(`bad row, seed ${seed} gate ${g} ${a.rule.text}`);
    for (const o of a.items) if (o.d <= prev + 5 || o.d >= a.d - 4) throw Error('item too close to a gate');
    const row = a.items.filter(o => ['low', 'bar', 'wall'].includes(o.kind));
    if (row.length === 3 && row.every(o => o.kind === 'wall')) throw Error('blocked');
    seen[a.rule.id] = (seen[a.rule.id] || 0) + 1; lanes[a.safe]++; last = a.cards[a.safe]; prev = a.d;
  }
}
const missing = R.MAKERS.filter(m => !seen[m.id]).map(m => m.id);
if (missing.length) throw Error('never seen: ' + missing);
console.log('ok', R.MAKERS.length, 'rules,', Object.values(seen).reduce((a, b) => a + b), 'gates, safe lanes', lanes.join('/'));
