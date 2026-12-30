// All sound is made here in code: an original tune and the effects.
const Sound = (() => {
  let ac, master, musicBus, fxBus, noise, timer, step = 0, nextAt = 0, tempo = 112;
  const set = { music: true, sound: true };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function start() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createDynamicsCompressor(); master.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.connect(master);
      fxBus = ac.createGain(); fxBus.connect(master);
      noise = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  function apply() { if (ac) { musicBus.gain.value = set.music ? .5 : 0; fxBus.gain.value = set.sound ? .8 : 0; } }
  function tone(f, t, len, type, vol, bus, to) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + .02);
  }
  function hiss(t, len, freq, vol, bus, q = 1) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + len);
  }
  // Four bars, sixteen steps each: a bouncing bass, off-beat chords and a whistled line.
  const ROOT = [45, 41, 48, 43], CH = [[60, 64, 69], [60, 65, 69], [60, 64, 67], [59, 62, 67]];
  const LINE = [76, 0, 0, 74, 0, 72, 0, 0, 69, 0, 72, 0, 74, 0, 0, 0, 77, 0, 0, 76, 0, 72, 0, 0, 69, 0, 0, 72, 0, 0, 0, 0, 79, 0, 0, 76, 0, 74, 0, 0, 72, 0, 74, 0, 76, 0, 0, 0, 74, 0, 71, 0, 74, 0, 79, 0, 0, 0, 74, 0, 71, 0, 67, 0];
  function play(s, t) {
    const bar = (s >> 4) % 4, k = s % 16, sec = 60 / tempo / 4;
    if ([0, 3, 6, 8, 11, 14].includes(k)) tone(hz(ROOT[bar] - (k === 6 || k === 14 ? 0 : 12)), t, sec * 2, 'triangle', .5, musicBus);
    if (k % 8 === 4) CH[bar].forEach(n => tone(hz(n), t, sec * 1.6, 'square', .045, musicBus));
    if (k % 4 === 0) tone(130, t, .13, 'sine', .55, musicBus, 42);
    if (k % 8 === 4) hiss(t, .1, 1900, .22, musicBus);
    if (k % 2 === 0) hiss(t, .03, 8500, k % 4 === 2 ? .14 : .06, musicBus);
    const n = LINE[s % 64]; if (n && (s >> 6) % 2) tone(hz(n), t, sec * 3, 'sine', .16, musicBus);
  }
  function music(on) {
    clearInterval(timer); timer = 0;
    if (!on || !ac) return;
    nextAt = ac.currentTime + .08;
    timer = setInterval(() => {
      if (nextAt < ac.currentTime - .3) nextAt = ac.currentTime;
      while (nextAt < ac.currentTime + .15) { play(step++, nextAt); nextAt += 60 / tempo / 4; }
    }, 40);
  }
  const FX = {
    lane: t => hiss(t, .09, 1400, .25, fxBus, 2),
    jump: t => tone(260, t, .2, 'sine', .3, fxBus, 620),
    duck: t => tone(420, t, .18, 'sine', .25, fxBus, 170),
    coin: (t, n) => tone(hz(84 + [0, 2, 4, 7, 9, 12][n % 6]), t, .12, 'triangle', .2, fxBus),
    stamp: (t, n) => { tone(170, t, .12, 'sine', .8, fxBus, 60); hiss(t, .06, 900, .5, fxBus); [0, 4, 7].forEach((k, i) => tone(hz(72 + Math.min(n, 12) + k), t + .05 + i * .055, .22, 'triangle', .22, fxBus)); },
    wrong: t => { tone(190, t, .4, 'sawtooth', .22, fxBus, 70); tone(200, t, .4, 'square', .1, fxBus, 66); hiss(t, .2, 500, .5, fxBus); },
    dash: t => { hiss(t, .4, 2600, .35, fxBus, .7); tone(200, t, .35, 'sine', .25, fxBus, 900); },
    smash: t => { hiss(t, .18, 700, .7, fxBus); tone(110, t, .15, 'sine', .5, fxBus, 50); },
    rule: t => [67, 72, 76, 79].forEach((n, i) => tone(hz(n), t + i * .07, .25, 'triangle', .25, fxBus)),
    good: t => [72, 79, 84].forEach((n, i) => tone(hz(n), t + i * .08, .3, 'triangle', .28, fxBus)),
    over: t => [67, 64, 60, 55].forEach((n, i) => tone(hz(n), t + i * .16, .4, 'triangle', .3, fxBus)),
  };
  return {
    start, music, set(k, v) { set[k] = v; apply(); }, tempo(v) { tempo = v; },
    fx(name, n) { if (ac && set.sound && ac.state === 'running') FX[name](ac.currentTime, n || 0); },
  };
})();
