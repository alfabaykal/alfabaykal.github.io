// A small lo-fi generator for the fbeat demo, after the app's own rules, much simplified:
// one mood per song, four-bar chord loops of 7ths and 9ths, a soft electric piano, a sine bass on the root,
// swung hats, a ducking kick, sparse pentatonic phrases, a slow tape wobble and a low-pass over the mix.
// Notes are scheduled ahead on the audio clock (a short timer only decides what to queue next),
// so timing holds even when the page is busy. The app itself uses recorded piano; this is synthesized.
(() => {
  const MOODS = [
    { root: 50, chords: [[0, 3, 7, 10, 14], [5, 9, 12, 15, 19], [-2, 2, 5, 9, 12], [-5, -1, 2, 5, 9]] },   // melancholy: Dm9 G13 Cmaj9 A7
    { root: 53, chords: [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [2, 5, 9, 12, 16], [7, 11, 14, 17, 21]] },  // warm: Fmaj9 Dm9 Gm9 C9
    { root: 48, chords: [[0, 4, 7, 11, 14], [5, 9, 12, 16, 19], [5, 8, 12, 15, 19], [0, 4, 7, 11, 14]] },  // nostalgic: Cmaj9 Fmaj9 Fm9 Cmaj9
  ];
  const PENTA = [0, 2, 4, 7, 9];
  const hz = m => 440 * 2 ** ((m - 69) / 12);

  let ctx = null, out = null, verb = null, wobble = null, timer = null, playing = false;
  let next = 0, step = 0, song = null, bpm = 74, swing = 0.18;

  const ensure = () => {
    if (ctx) return;
    ctx = new AudioContext();
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3600;
    out = ctx.createGain(); out.gain.value = 0;
    out.connect(lp); lp.connect(ctx.destination);
    // Hall reverb from a decaying noise burst.
    verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.28; verb.connect(wet); wet.connect(out);
    // Tape wobble: a slow vibrato shared by the keys and the bass.
    wobble = ctx.createOscillator(); wobble.frequency.value = 0.35;
    const depth = ctx.createGain(); depth.gain.value = 4; wobble.connect(depth); wobble.start();
    wobble.depth = depth;
  };

  const voice = (t, midi, dur, gain, type = "triangle", dry = 0.6) => {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 2200;
    [0, 7].forEach(detune => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(midi); o.detune.value = detune;
      wobble.depth.connect(o.detune);
      o.connect(f); o.start(t); o.stop(t + dur + 1.2);
    });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.4); g.gain.setTargetAtTime(0.0001, t + dur, 0.25);
    f.connect(g); const d = ctx.createGain(); d.gain.value = dry; g.connect(d); d.connect(out); g.connect(verb);
  };
  const bass = (t, midi, dur) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = hz(midi);
    wobble.depth.connect(o.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.02); g.gain.setTargetAtTime(0.0001, t + dur * 0.9, 0.08);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.5);
  };
  const noise = (t, dur, gain, type, freq) => {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  };
  const kick = t => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  };

  const newSong = () => {
    song = MOODS[Math.floor(Math.random() * MOODS.length)];
    bpm = 68 + Math.floor(Math.random() * 12);
    swing = 0.12 + Math.random() * 0.1;
    song.phrase = Array.from({ length: 8 }, () => Math.random() < 0.55 ? PENTA[Math.floor(Math.random() * 5)] + 12 * Math.floor(Math.random() * 2) : null);
  };

  // One step is a sixteenth note; a bar is 16 steps; a song is 32 bars.
  const schedule = t => {
    const sixteenth = 60 / bpm / 4, bar = Math.floor(step / 16) % 4, s = step % 16;
    const tt = t + (s % 2 ? sixteenth * swing : 0);
    const chord = song.chords[bar], root = song.root;
    if (s === 0) chord.slice(1, 4).forEach((n, i) => voice(t + i * 0.012, root + n + 12, sixteenth * 15, 0.07));
    if (s === 10 && Math.random() < 0.5) chord.slice(2, 5).forEach(n => voice(tt, root + n + 12, sixteenth * 5, 0.045));
    if (s === 0 || s === 10) bass(tt, root + chord[0] - 12, sixteenth * (s === 0 ? 8 : 5));
    if (step >= 64) {
      if (s === 0 || s === 7 || s === 10) kick(tt);
      if (s === 4 || s === 12) noise(tt, 0.18, 0.18, "bandpass", 1800);
      if (s % 2 === 0) noise(tt, 0.04, s % 4 ? 0.04 : 0.07, "highpass", 7000);
    }
    const slot = Math.floor(s / 2) + (bar % 2) * 8;
    if (step >= 32 && s % 2 === 0 && bar % 2 === 0 && song.phrase[slot % 8] != null) voice(tt, root + 24 + song.phrase[slot % 8], sixteenth * 3, 0.06, "sine", 0.8);
    step++;
    if (step >= 16 * 32) { step = 64; newSong(); }
  };
  // Lookahead after web.dev's "A tale of two clocks": 25 ms ticks queue notes ahead of the audio clock.
  // A hidden tab runs its timers about once a second, so it queues further ahead to keep the music unbroken.
  const tick = () => { const ahead = document.hidden ? 1.5 : 0.15; while (next < ctx.currentTime + ahead) { schedule(next); next += 60 / bpm / 4; } };

  window.lofi = {
    get playing() { return playing; },
    // Call from the key press itself: browsers allow sound to start only from the user's input.
    start() {
      ensure(); ctx.resume();
      if (playing) return;
      playing = true; newSong(); step = 0; next = ctx.currentTime + 0.08;
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0.9, ctx.currentTime, 0.6);
      timer = setInterval(tick, 25); tick();
    },
    stop() {
      if (!playing) return;
      playing = false; clearInterval(timer);
      out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    },
    toggle() { playing ? this.stop() : this.start(); return playing; },
  };
})();
