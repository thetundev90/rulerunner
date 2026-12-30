// Rule Runner: the rules and the course generator. No drawing here, so it can be tested in Node.
(function (root) {
  const COLORS = ['red', 'blue', 'yellow', 'green'];
  const SHAPES = ['circle', 'square', 'star', 'heart'];

  // Seeded random numbers, so everyone gets the same daily route.
  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = n => Math.floor(f() * n);
    f.pick = a => a[f.int(a.length)];
    return f;
  }
  const two = (r, n) => { const a = r.int(n); return [a, (a + 1 + r.int(n - 1)) % n]; };
  const ns = cs => cs.map(c => c.n);
  const distinct = cs => new Set(ns(cs)).size === 3;
  const cap = s => s[0].toUpperCase() + s.slice(1);

  // Each entry makes one concrete rule. ok(card, cards, ctx) says if a stamp is safe.
  // ctx.i is the gate number inside this rule, ctx.last the previous safe stamp.
  // good(cards, ctx) rejects rows that would be ambiguous or too easy.
  const MAKERS = [
    // First steps: one thing to look at
    { id: 'color', tier: 1, make: r => { const c = r.int(4); return { text: `${cap(COLORS[c])} stamps`, ok: k => k.c === c }; } },
    { id: 'shape', tier: 1, make: r => { const s = r.int(4); return { text: `${cap(SHAPES[s])}s`, ok: k => k.s === s }; } },
    // Numbers and "not"
    { id: 'even', tier: 2, make: () => ({ text: 'Even numbers', ok: k => k.n % 2 === 0 }) },
    { id: 'odd', tier: 2, make: () => ({ text: 'Odd numbers', ok: k => k.n % 2 === 1 }) },
    { id: 'over', tier: 2, make: r => { const n = 4 + r.int(3); return { text: `Bigger than ${n}`, ok: k => k.n > n }; } },
    { id: 'under', tier: 2, make: r => { const n = 4 + r.int(3); return { text: `Smaller than ${n}`, ok: k => k.n < n }; } },
    { id: 'notcolor', tier: 2, make: r => { const c = r.int(4); return { text: `Anything but ${COLORS[c]}`, ok: k => k.c !== c }; } },
    { id: 'notshape', tier: 2, make: r => { const s = r.int(4); return { text: `Anything but ${SHAPES[s]}s`, ok: k => k.s !== s }; } },
    // Compare the three stamps
    { id: 'high', tier: 3, make: () => ({ text: 'The highest number', good: distinct, ok: (k, cs) => k.n === Math.max(...ns(cs)) }) },
    { id: 'low', tier: 3, make: () => ({ text: 'The lowest number', good: distinct, ok: (k, cs) => k.n === Math.min(...ns(cs)) }) },
    { id: 'middle', tier: 3, make: () => ({ text: 'The middle number', good: distinct, ok: (k, cs) => k.n !== Math.max(...ns(cs)) && k.n !== Math.min(...ns(cs)) }) },
    { id: 'odd1', tier: 3, make: () => ({ text: 'The odd one out', custom: oddOneOut, ok: (k, cs) => cs.filter(o => o.c === k.c && o.s === k.s && o.n === k.n).length === 1 }) },
    { id: 'ink', tier: 3, make: r => { const c = r.int(4); return { text: `${cap(COLORS[c])} ink, ignore the word`, word: true, ok: k => k.c === c, good: cs => cs.some(k => k.w === c && k.c !== c) }; } },
    // Hold two things in mind
    { id: 'both', tier: 4, make: r => { const c = r.int(4), s = r.int(4); return { text: `${cap(COLORS[c])} ${SHAPES[s]}s only`, ok: k => k.c === c && k.s === s, good: cs => cs.some(k => k.c === c && k.s !== s) && cs.some(k => k.c !== c && k.s === s) }; } },
    { id: 'word', tier: 4, make: r => { const c = r.int(4); return { text: `The word ${COLORS[c]}, ignore the ink`, word: true, ok: k => k.w === c, good: cs => cs.some(k => k.c === c && k.w !== c) }; } },
    { id: 'avoid', tier: 4, make: r => { const c = r.int(4), s = r.int(4); return { text: `No ${COLORS[c]}, no ${SHAPES[s]}s`, ok: k => k.c !== c && k.s !== s, good: cs => cs.some(k => k.c === c && k.s !== s) && cs.some(k => k.c !== c && k.s === s) }; } },
    { id: 'but', tier: 4, make: r => { const c = r.int(4), s = r.int(4); return { text: `${cap(COLORS[c])}, but not a ${SHAPES[s]}`, ok: k => k.c === c && k.s !== s, good: cs => cs.some(k => k.c === c && k.s === s) }; } },
    // Remember and calculate
    { id: 'count', tier: 5, make: (r, gates) => { const a = 1 + r.int(10 - gates); return { text: `Count up from ${a}`, memory: true, ok: (k, cs, x) => k.n === a + x.i, good: (cs, x) => distinct(cs) && cs.some(k => Math.abs(k.n - a - x.i) === 1) }; } },
    { id: 'turns', tier: 5, make: r => { const [a, b] = two(r, 4); return { text: `${cap(COLORS[a])}, ${COLORS[b]}, ${COLORS[a]}, ${COLORS[b]}…`, memory: true, ok: (k, cs, x) => k.c === (x.i % 2 ? b : a), good: (cs, x) => cs.some(k => k.c === (x.i % 2 ? a : b)) }; } },
    { id: 'near', tier: 5, make: () => ({ text: 'The number closest to 5', good: cs => { const d = cs.map(k => Math.abs(k.n - 5)).sort(); return d[0] < d[1]; }, ok: (k, cs) => Math.abs(k.n - 5) === Math.min(...cs.map(o => Math.abs(o.n - 5))) }) },
    { id: 'three', tier: 5, make: () => ({ text: 'Multiples of 3', good: distinct, ok: k => k.n % 3 === 0 }) },
    // Mix it all
    { id: 'fresh', tier: 6, make: () => ({ text: 'New colour and new shape each time', memory: true, needsLast: true, ok: (k, cs, x) => k.c !== x.last.c && k.s !== x.last.s, good: (cs, x) => cs.some(k => k.c === x.last.c) && cs.some(k => k.s === x.last.s) }) },
    { id: 'higheven', tier: 6, make: () => ({ text: 'The highest even number', ok: (k, cs) => k.n % 2 === 0 && k.n === Math.max(...ns(cs).filter(n => n % 2 === 0)), good: cs => distinct(cs) && cs.filter(k => k.n % 2 === 0).length === 2 && Math.max(...ns(cs)) % 2 === 1 }) },
    { id: 'lowcolor', tier: 6, make: r => { const c = r.int(4); return { text: `The lowest ${COLORS[c]} number`, ok: (k, cs) => k.c === c && k.n === Math.min(...ns(cs.filter(o => o.c === c))), good: cs => { const same = cs.filter(k => k.c === c); return distinct(cs) && same.length === 2 && cs.find(k => k.c !== c).n < Math.min(...ns(same)); } }; } },
    { id: 'turns3', tier: 6, make: r => { const o = [0, 1, 2, 3].sort(() => r() - .5).slice(0, 3); return { text: `${cap(SHAPES[o[0]])}, ${SHAPES[o[1]]}, ${SHAPES[o[2]]}, repeat`, memory: true, ok: (k, cs, x) => k.s === o[x.i % 3], good: (cs, x) => cs.some(k => k.s === o[(x.i + 1) % 3]) }; } },
  ];

  const card = r => ({ c: r.int(4), s: r.int(4), n: 1 + r.int(9), w: null });
  const wordCard = r => ({ c: r.int(4), s: 0, n: 0, w: r.int(4) });
  function oddOneOut(r) {
    const a = card(r), b = { ...a }, k = r.pick(['c', 's', 'n']);
    b[k] = k === 'n' ? 1 + (a.n - 1 + 1 + r.int(8)) % 9 : (a[k] + 1 + r.int(3)) % 4;
    const row = [{ ...a }, { ...a }, { ...a }];
    row[r.int(3)] = b;
    return row;
  }
  function deal(r, rule, ctx) {
    for (let t = 0; t < 20000; t++) {
      const row = rule.custom ? rule.custom(r) : [0, 0, 0].map(() => (rule.word ? wordCard : card)(r));
      const safe = row.map(k => rule.ok(k, row, ctx));
      if (safe.filter(Boolean).length === 1 && (!rule.good || rule.good(row, ctx))) return { cards: row, safe: safe.indexOf(true) };
    }
    throw new Error('No row for rule: ' + rule.text);
  }

  // The course: an endless list of gates. Each rule lasts a few gates, then changes.
  const speedAt = stage => Math.min(27, 13 + stage * 0.9);
  const gapAt = stage => Math.max(2.3, 3.7 - stage * 0.09); // seconds between gates
  function course(seed) {
    const r = rng(seed);
    let stage = -1, left = 0, rule = null, i = 0, last = null, d = 26, gates = 0;
    const recent = [];
    function newRule() {
      stage++;
      const tier = stage < 10 ? 1 + (stage >> 1) : 0;
      const pool = MAKERS.filter(m => (tier ? m.tier === tier : m.tier >= 3) && !recent.includes(m.id));
      const m = r.pick(pool);
      recent.push(m.id); if (recent.length > 6) recent.shift();
      left = stage < 1 ? 4 : 5;
      rule = { ...m.make(r, left), id: m.id, tier: m.tier, gates: left, stage };
      i = 0;
    }
    return function next() {
      const changed = left === 0;
      if (changed) newRule();
      if (rule.needsLast && (!last || last.w !== null)) last = card(r);
      const ctx = { i, last };
      const from = d, gap = speedAt(stage) * gapAt(stage) * (changed ? 1.45 : 1);
      d += gap;
      const row = deal(r, rule, ctx);
      const gate = { ...row, rule, i, d, speed: speedAt(stage), first: changed, ref: rule.needsLast && i === 0 ? last : null, items: [] };
      last = row.cards[row.safe];
      gates++; i++; left--;
      // Things to dodge and collect go in the first part of the gap, which leaves time to think before the gate.
      const at = f => from + gap * f;
      const lane = r.int(3);
      const hurdles = stage > 0 && !changed;
      if (hurdles) {
        const n = stage < 3 ? 1 : 1 + r.int(Math.min(3, stage - 1));
        const lanes = [0, 1, 2].sort(() => r() - .5).slice(0, Math.min(3, n));
        let walls = 0;
        lanes.forEach(l => {
          let kind = r.pick(stage < 2 ? ['low'] : stage < 3 ? ['low', 'bar'] : ['low', 'bar', 'wall']);
          if (kind === 'wall' && ++walls > 1) kind = 'low';
          gate.items.push({ kind, lane: l, d: at(.38) });
        });
      }
      const roll = r();
      if (gates > 6 && roll < .07) gate.items.push({ kind: 'tape', lane, d: at(.62), y: .9 });
      else if (gates > 6 && roll < .13) gate.items.push({ kind: 'clock', lane, d: at(.62), y: .9 });
      else if (roll < .75) {
        const low = gate.items.find(o => o.lane === lane && o.kind === 'low');
        const blocked = gate.items.find(o => o.lane === lane && o.kind !== 'low');
        for (let k = 0; k < 6; k++) {
          const f = (blocked ? .5 : .28) + k * .04;
          const hop = low ? Math.max(0, 1 - Math.pow((at(f) - at(.38)) / 4.2, 2)) * 1.7 : 0;
          gate.items.push({ kind: 'coin', lane, d: at(f), y: .9 + hop });
        }
      }
      return gate;
    };
  }
  const api = { COLORS, SHAPES, MAKERS, rng, deal, course };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
