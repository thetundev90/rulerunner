// A small stand-in for the browser's 2D canvas, so the App Clip can use the game's own drawing code without a web view.
// It writes each drawing step into a list of numbers. Stage.swift reads the list and draws it natively.
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1; // everything is in points; Stage.swift adds the screen's sharpness
{
  const OP = { save: 1, restore: 2, concat: 3, reset: 4, alpha: 5, fill: 6, stroke: 7, width: 8, cap: 9, join: 10, dash: 11, begin: 12, move: 13, line: 14, quad: 15, curve: 16, close: 17, ellipse: 18, rect: 19, round: 20,
    doFill: 21, doStroke: 22, clip: 23, fillRect: 24, clear: 25, image: 26, text: 27, outline: 28, blend: 29, gradient: 30 };
  const CAPS = { butt: 0, round: 1, square: 2 }, JOINS = { miter: 0, round: 1, bevel: 2 }, ALIGN = { left: 0, start: 0, center: 1, right: 2, end: 2 }, BASE = { alphabetic: 0, middle: 1, top: 2 };
  const BLEND = { 'source-over': 0, 'source-atop': 1, 'destination-in': 2, 'destination-out': 3 };
  const colours = new Map(), fonts = new Map(), strings = new Map();
  // '#abc', '#aabbcc', '#aabbccdd', 'rgb(1 2 3/.4)' and 'rgba(1,2,3,.4)' as one number
  const colour = css => {
    let n = colours.get(css); if (n !== undefined) return n;
    if (css[0] === '#') { let h = css.slice(1); if (h.length < 5) h = [...h].map(k => k + k).join(''); n = parseInt(h.padEnd(8, 'f'), 16); }
    else { const v = css.match(/[\d.]+/g).map(Number); n = v[0] * 2 ** 24 + v[1] * 65536 + v[2] * 256 + Math.round((v[3] ?? 1) * 255); }
    if (!(n >= 0)) throw Error('Colour ' + css); colours.set(css, n); return n;
  };
  const font = css => { let f = fonts.get(css); if (!f) { const m = css.match(/(\d+)\s+([\d.]+)px/); fonts.set(css, f = [+m[1], +m[2]]); } return f; };
  const string = s => { s = String(s); let n = strings.get(s); if (n === undefined) strings.set(s, n = native.string(s)); return n; };

  globalThis.Path2D = class { constructor(d) { this.d = d.match(/[MCLZ]|-?\d*\.?\d+/gi); } };
  class Gradient { constructor(a, b, c, d) { this.p = [a, b, c, d]; this.stops = []; } addColorStop(at, c) { this.stops.push(at, colour(c)); } }

  class Pen {
    constructor(canvas) { this.canvas = canvas; this.out = []; this.stack = []; this.m = [1, 0, 0, 1, 0, 0]; this.open = false;
      this.s = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', globalCompositeOperation: 'source-over', font: '400 10px x', textAlign: 'start', textBaseline: 'alphabetic' }; }
    four(a, b, c, d, e, f, g, h) { this.open = true; this.out.push(OP.move, a, b, OP.line, c, d, OP.line, e, f, OP.line, g, h, OP.close); } // a four-sided shape in one step
    put(...n) { const o = this.out; for (let i = 0; i < n.length; i++) o.push(n[i]); }
    save() { this.stack.push({ ...this.s, m: this.m }); this.out.push(OP.save); }
    restore() { const q = this.stack.pop(); if (!q) return; const { m, ...s } = q; this.m = m; this.s = s; this.out.push(OP.restore); this.moved(); }
    moved() { this.stale = this.open; } // a path must be drawn under the transform it was made in
    transform(a, b, c, d, e, f) {
      const m = this.m; this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
      this.put(OP.concat, a, b, c, d, e, f); this.moved();
    }
    translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
    scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
    getTransform() { return this.m; }
    setTransform(a, b, c, d, e, f) { this.m = Array.isArray(a) ? a : [a, b, c, d, e, f]; this.put(OP.reset, ...this.m); this.moved(); }
    beginPath() { this.out.push(OP.begin); this.open = this.stale = false; }
    moveTo(x, y) { this.open = true; this.out.push(OP.move, x, y); }
    lineTo(x, y) { this.open = true; this.out.push(OP.line, x, y); }
    quadraticCurveTo(a, b, x, y) { this.open = true; this.put(OP.quad, a, b, x, y); }
    bezierCurveTo(a, b, c, d, x, y) { this.open = true; this.put(OP.curve, a, b, c, d, x, y); }
    closePath() { this.out.push(OP.close); }
    ellipse(x, y, a, b, turn, from, to, back) { this.open = true; this.out.push(OP.ellipse, x, y, Math.max(0, a), Math.max(0, b), turn, from, to, back ? 1 : 0); }
    arc(x, y, r, from, to, back) { this.ellipse(x, y, r, r, 0, from, to, back); }
    rect(x, y, w, h) { this.open = true; this.put(OP.rect, x, y, w, h); }
    roundRect(x, y, w, h, r = 0) { this.open = true; const q = Array.isArray(r) ? r : [r, r, r, r], top = Math.min(Math.abs(w), Math.abs(h)) / 2; this.put(OP.round, x, y, w, h, ...q.map(k => Math.min(k, top))); }
    use(p) { // draws a ready-made path
      this.beginPath(); const d = p.d; let i = 0, k = '';
      const n = () => +d[i++];
      while (i < d.length) { if (/[a-z]/i.test(d[i])) k = d[i++]; if (k === 'M') { this.moveTo(n(), n()); k = 'L'; } else if (k === 'L') this.lineTo(n(), n()); else if (k === 'C') this.bezierCurveTo(n(), n(), n(), n(), n(), n()); else this.closePath(); }
    }
    check() { if (this.stale) throw Error('The transform changed in the middle of a path'); }
    paint() { const f = this.s.fillStyle; if (typeof f === 'string') this.out.push(OP.alpha, this.s.globalAlpha, OP.fill, colour(f)); else { const p = f.p, q = f.stops, o = this.out; o.push(OP.alpha, this.s.globalAlpha, OP.gradient, p[0], p[1], p[2], p[3], q.length / 2); for (let i = 0; i < q.length; i += 2) o.push(q[i], q[i + 1]); } }
    line() { const s = this.s; this.put(OP.alpha, s.globalAlpha, OP.stroke, colour(s.strokeStyle), OP.width, s.lineWidth, OP.cap, CAPS[s.lineCap], OP.join, JOINS[s.lineJoin]); }
    fill(p) { if (p) this.use(p); this.check(); this.paint(); this.out.push(OP.doFill); }
    stroke(p) { if (p) this.use(p); this.check(); this.line(); this.out.push(OP.doStroke); }
    clip(p) { if (p) this.use(p); this.check(); this.out.push(OP.clip); }
    fillRect(x, y, w, h) { this.paint(); this.out.push(OP.fillRect, x, y, w, h); }
    clearRect() { this.out.push(OP.clear); }
    setLineDash(d) { this.put(OP.dash, d.length, ...d); }
    drawImage(from, x, y, w = from.width, h = from.height) { this.put(OP.alpha, this.s.globalAlpha, OP.image, from.id(), x, y, w, h); }
    measureText(t) { const [weight, size] = font(this.s.font); return { width: native.measure(String(t), weight, size) }; }
    words(op, t, x, y) { const [weight, size] = font(this.s.font); this.put(op, string(t), x, y, weight, size, ALIGN[this.s.textAlign], BASE[this.s.textBaseline]); }
    fillText(t, x, y) { this.paint(); this.words(OP.text, t, x, y); }
    strokeText(t, x, y) { this.line(); this.words(OP.outline, t, x, y); }
    createLinearGradient(a, b, c, d) { return new Gradient(a, b, c, d); }
  }
  for (const k of ['fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'lineCap', 'lineJoin', 'font', 'textAlign', 'textBaseline'])
    Object.defineProperty(Pen.prototype, k, { get() { return this.s[k]; }, set(v) { this.s[k] = v; } });
  Object.defineProperty(Pen.prototype, 'globalCompositeOperation', { get() { return this.s.globalCompositeOperation; }, set(v) { this.s.globalCompositeOperation = v; this.put(OP.blend, BLEND[v]); } });

  class Canvas {
    constructor() { this.width = this.height = 0; }
    getContext() { return this.pen ??= new Pen(this); }
    id() { return this.image ??= native.image(new Float64Array(this.pen.out), this.width, this.height); } // drawn once, then kept as a picture
  }
  globalThis.document = { createElement: () => new Canvas() };
  globalThis.matchMedia = () => ({ matches: native.calm });
  // One frame: what the game drew, as numbers
  globalThis.record = (w, h, draw) => { const c = new Canvas(); c.width = w; c.height = h; draw(c.getContext()); return new Float64Array(c.pen.out); };
}
