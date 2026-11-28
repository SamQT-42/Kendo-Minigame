/*
 * Sound: every effect is synthesised with the Web Audio API, so there are no
 * audio files to ship and nothing to download. Browsers only allow audio after
 * a user gesture, so init() is called on the first key press / click.
 */
(function () {
  'use strict';

  const A = {
    ctx: null, master: null, sfx: null, musicBus: null, noiseBuf: null,
    muted: false,
    music: { on: false, timer: null, step: 0, next: 0 },
  };

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = A.ctx = new AC();
    A.master = ctx.createGain();
    A.master.gain.value = A.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4;
    A.master.connect(comp); comp.connect(ctx.destination);
    A.sfx = ctx.createGain(); A.sfx.gain.value = 1; A.sfx.connect(A.master);
    A.musicBus = ctx.createGain(); A.musicBus.gain.value = 0.32; A.musicBus.connect(A.master);
    const len = ctx.sampleRate * 2;
    A.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = A.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (A.music.wanted) A.startMusic();
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.8, A.ctx.currentTime, 0.02);
  };

  function envelope(g, t, attack, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone({ type = 'sine', f = 440, f2 = null, dur = 0.2, vol = 0.3, a = 0.004, at = 0, bus = null, lp = null }) {
    if (!A.ctx) return;
    const ctx = A.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    envelope(g, t, a, vol, dur);
    let node = o;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); node = fl; }
    node.connect(g); g.connect(bus || A.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.2, vol = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, a = 0.002, at = 0, bus = null }) {
    if (!A.ctx) return;
    const ctx = A.ctx, t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = A.noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    envelope(g, t, a, vol, dur);
    src.connect(fl); fl.connect(g); g.connect(bus || A.sfx);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }

  // ---- Sound effects -------------------------------------------------------
  A.taiko = (big = false, at = 0, bus = null, vol = 1) => {
    tone({ f: big ? 130 : 160, f2: 42, dur: big ? 0.8 : 0.5, vol: 0.9 * vol, a: 0.003, at, bus });
    tone({ type: 'triangle', f: 95, f2: 40, dur: 0.4, vol: 0.45 * vol, at, bus });
    noise({ type: 'lowpass', f: 380, dur: 0.12, vol: 0.6 * vol, at, bus });
    if (big) noise({ type: 'lowpass', f: 140, dur: 0.7, vol: 0.4 * vol, a: 0.01, at, bus });
  };
  A.ka = (at = 0, bus = null, vol = 1) => { // rim hit
    noise({ f: 2600, q: 3, dur: 0.05, vol: 0.5 * vol, at, bus });
    tone({ type: 'square', f: 1250, dur: 0.03, vol: 0.12 * vol, at, bus });
  };
  A.glint = () => {
    tone({ f: 2093, dur: 0.5, vol: 0.16, a: 0.002 });
    tone({ f: 3136, dur: 0.35, vol: 0.10, a: 0.002 });
    tone({ type: 'triangle', f: 4186, dur: 0.2, vol: 0.05 });
  };
  A.swish = () => noise({ f: 500, f2: 4200, q: 1.4, dur: 0.16, vol: 0.5, a: 0.02 });
  A.stomp = (vol = 1) => {
    tone({ f: 105, f2: 38, dur: 0.2, vol: 0.8 * vol });
    noise({ type: 'lowpass', f: 260, dur: 0.1, vol: 0.6 * vol });
  };
  A.impact = (strength = 1) => { // shinai on men: a sharp "PAK!" + fumikomi stomp
    noise({ type: 'highpass', f: 1600, dur: 0.07, vol: 1.0 * strength });
    tone({ type: 'square', f: 190, f2: 60, dur: 0.09, vol: 0.35 * strength });
    tone({ f: 950, f2: 320, dur: 0.05, vol: 0.3 * strength });
    A.stomp(strength);
  };
  A.step = () => noise({ f: 800, q: 0.7, dur: 0.2, vol: 0.18, a: 0.05 });
  A.tick = () => { noise({ f: 3000, q: 6, dur: 0.03, vol: 0.4 }); tone({ type: 'triangle', f: 1700, dur: 0.03, vol: 0.1 }); };
  A.clack = () => { noise({ f: 1400, q: 5, dur: 0.06, vol: 0.9 }); tone({ type: 'triangle', f: 620, f2: 480, dur: 0.07, vol: 0.35 }); };
  A.fail = () => {
    tone({ type: 'sawtooth', f: 220, f2: 104, dur: 0.55, vol: 0.14, lp: 1400 });
    tone({ type: 'square', f: 233, f2: 110, dur: 0.55, vol: 0.08, lp: 1200 });
  };
  A.blip = () => tone({ type: 'square', f: 880, dur: 0.06, vol: 0.1 });
  A.key = () => tone({ type: 'square', f: 1320, dur: 0.035, vol: 0.07 });
  A.confirm = () => { tone({ type: 'square', f: 660, dur: 0.07, vol: 0.1 }); tone({ type: 'square', f: 990, dur: 0.12, vol: 0.1, at: 0.07 }); };

  // Yo-scale (Japanese major pentatonic) fanfare for IPPON
  const N = { D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, B4: 493.88, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, B5: 987.77, D6: 1174.66 };
  A.ippon = (grand = true) => {
    A.taiko(true, 0); A.ka(0);
    const run = grand ? ['D5', 'E5', 'G5', 'A5', 'B5'] : ['D5', 'E5', 'G5'];
    run.forEach((n, i) => tone({ type: 'square', f: N[n], dur: 0.2, vol: 0.1, at: 0.06 + i * 0.06, lp: 3500 }));
    const tEnd = 0.06 + run.length * 0.06;
    A.taiko(true, tEnd);
    tone({ type: 'square', f: N.D6, dur: 1.0, vol: 0.09, at: tEnd, lp: 3000 });
    tone({ type: 'triangle', f: N.A5, dur: 1.0, vol: 0.12, at: tEnd });
    tone({ type: 'triangle', f: N.D5, dur: 1.1, vol: 0.12, at: tEnd });
  };
  A.record = () => ['D5', 'G5', 'A5', 'D6'].forEach((n, i) => tone({ type: 'square', f: N[n], dur: 0.15, vol: 0.09, at: i * 0.08, lp: 3500 }));

  // ---- Title music: slow koto-style loop in the In (miyako-bushi) scale ----
  const M = { D3: 146.83, D4: 293.66, Eb4: 311.13, G4: 392.0, A4: 440.0, Bb4: 466.16, D5: 587.33 };
  const MELODY = [
    'A4', null, 'Bb4', 'A4', null, 'G4', null, null,
    'A4', null, 'D5', null, 'Bb4', 'A4', 'G4', null,
    'D4', null, 'Eb4', null, 'G4', null, 'A4', 'Bb4',
    'A4', null, 'G4', 'Eb4', 'D4', null, null, null,
  ];
  const STEP = 0.32; // seconds per eighth note

  function pluck(f, at) {
    const bus = A.musicBus;
    tone({ type: 'triangle', f, dur: 1.1, vol: 0.32, a: 0.002, at, bus });
    tone({ type: 'sawtooth', f, dur: 0.35, vol: 0.08, a: 0.002, at, bus, lp: 2200 });
  }

  function schedule() {
    const ctx = A.ctx;
    if (!ctx || !A.music.on) return;
    while (A.music.next < ctx.currentTime + 0.25) {
      const s = A.music.step % MELODY.length;
      const at = A.music.next - ctx.currentTime;
      const note = MELODY[s];
      if (note) pluck(M[note], at);
      if (s % 8 === 0) { A.taiko(false, at, A.musicBus, 0.35); pluck(M.D3, at); }
      if (s % 16 === 12) A.ka(at, A.musicBus, 0.5);
      A.music.next += STEP;
      A.music.step++;
    }
  }

  A.startMusic = function () {
    A.music.wanted = true;
    if (!A.ctx || A.music.on) return;
    A.music.on = true;
    A.music.step = 0;
    A.music.next = A.ctx.currentTime + 0.1;
    A.music.timer = setInterval(schedule, 50);
  };
  A.stopMusic = function () {
    A.music.wanted = false;
    A.music.on = false;
    clearInterval(A.music.timer);
  };

  IPPON.Sfx = A;
})();
