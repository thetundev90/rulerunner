// What the tests play. ScenesTests.swift runs this on the iPhone and tools/clip-scenes.js runs it in a browser, and the pictures must match.
// A scene with "end" is only played, to see that the demo can be finished.
var SIZE = [393, 610], T = 0, ops, luck = 7;
Math.random = () => (luck = luck * 16807 % 2147483647) / 2147483647;      // the same "chance" everywhere
var go = (seconds, bot) => { for (let i = 0; i < seconds * 60; i++) { T += 1 / 60; if (bot) bot(); ops = Clip.frame(T); } };
var until = (done, bot, most = 120) => { for (let i = 0; i < most * 60 && !done(); i++) go(1 / 60, bot); };
var play = i => { if (!i) Clip.resize(...SIZE); luck = 7; scenes[i].run(); return ops; };
var bot = () => { // picks the right stamp, jumps and ducks
  const g = Clip.G; if (g.mode !== 'run') return; const q = g.gates.find(p => !p.done); if (!q) return;
  if (q.d - g.dist < 24 && g.lane !== q.safe) Clip.act(g.lane < q.safe ? 'right' : 'left');
  const o = q.items.find(i => !i.gone && i.lane === g.lane && i.d > g.dist && i.d - g.dist < 4.5); if (o && o.kind === 'low' && !g.y) Clip.act('up'); if (o && o.kind === 'bar' && !g.duck) Clip.act('down');
};
var scenes = [
  { name: 'The first rule', run() { Clip.on(168); go(1); } },
  { name: 'The first gate', run() { until(() => Clip.G.gates[0].d - Clip.G.dist < 7, bot); } },
  { name: 'Right stamp', run() { until(() => Clip.G.passed, bot); go(.3, bot); } },
  { name: 'A new rule', run() { until(() => Clip.G.passed > 3, bot); go(.5, bot); } },
  { name: 'The whole route', end: 'Delivered!', run() { until(() => UI.end, bot); } },
  { name: 'Losing', end: 'Return to sender', run() { Clip.act('again'); until(() => UI.end, () => { const q = Clip.G.gates.find(p => !p.done); if (q && q.safe === Clip.G.lane) Clip.act(q.safe ? 'left' : 'right'); }); } },
];
