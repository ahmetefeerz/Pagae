/* Lumen page-turn sound: a small procedural synthesiser (no audio assets).
 * Every turn is built from four layers and re-randomised, so no two turns sound identical:
 *   lift tick -> paper friction (crackling band noise) -> air whoosh (sweeping low-pass) -> landing flap + soft thump
 * The turn's duration/speed shapes the envelopes; the direction pans the sound across the stereo field. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  // paper characters: [band centre Hz, Q, friction gain, whoosh gain, flap Hz, thump Hz, thump gain, duration scale]
  const KINDS = {
    thin:   { band: 4300, q: 0.9, rub: 0.55, air: 0.30, flapHz: 2900, thump: 150, thumpGain: 0.10, len: 0.90 },
    page:   { band: 3300, q: 0.8, rub: 0.60, air: 0.38, flapHz: 2300, thump: 120, thumpGain: 0.20, len: 1.00 },
    glossy: { band: 5200, q: 1.3, rub: 0.50, air: 0.28, flapHz: 3600, thump: 135, thumpGain: 0.14, len: 0.95 },
    heavy:  { band: 2300, q: 0.7, rub: 0.62, air: 0.50, flapHz: 1700, thump: 85,  thumpGain: 0.42, len: 1.12 },
  };
  L.SOUND_STYLES = ['auto', 'soft', 'crisp', 'heavy'];
  const STYLE_KINDS = { auto: ['thin', 'page', 'page', 'glossy', 'heavy'], soft: ['thin', 'page'], crisp: ['glossy', 'thin'], heavy: ['heavy'] };

  let noiseCache = new WeakMap();
  function pinkNoise(ctx) { // 3 s of pink-ish noise, generated once per context
    if (noiseCache.has(ctx)) return noiseCache.get(ctx);
    const n = Math.floor(ctx.sampleRate * 3), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    noiseCache.set(ctx, buf); return buf;
  }
  function crackleCurve(len, density) { // spiky, fibrous amplitude modulation, smoothed a little
    const a = new Float32Array(len); let last = 0.5;
    for (let i = 0; i < len; i++) { const spike = Math.random() < density ? Math.random() : 0; last = last * 0.55 + (0.35 + 0.65 * Math.random() * Math.random() + spike) * 0.45; a[i] = clamp(last, 0.05, 1.4); }
    return a;
  }
  function src(ctx, t, dur) { const s = ctx.createBufferSource(); s.buffer = pinkNoise(ctx); s.start(t, rnd(0, 3 - dur - 0.05)); s.stop(t + dur); return s; }

  /**
   * Schedules one page turn on `ctx` at time `t0`, wired into `dest`.
   * o: { dur (s), speed 0..1.5, forward, kind, volume 0..1, light (quiet snap-back) }
   */
  function build(ctx, dest, t0, o) {
    const K = KINDS[o.kind] || KINDS.page, dur = clamp(o.dur * K.len * rnd(0.94, 1.08), 0.16, 1.1), vol = clamp(o.volume ?? 0.7, 0, 1);
    const energy = clamp(0.55 + 0.45 * (o.speed ?? 0.6), 0.4, 1.0) * (o.light ? 0.45 : 1) * rnd(0.88, 1.0);
    const detune = rnd(0.88, 1.14);

    const master = ctx.createGain(); master.gain.value = vol * 2.3 * energy;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.12;
    if (pan) { const a = o.forward ? 0.32 : -0.32; pan.pan.setValueAtTime(a, t0); pan.pan.linearRampToValueAtTime(-a, t0 + dur); master.connect(pan); pan.connect(comp); } else master.connect(comp);
    comp.connect(dest);
    // a very small room: short feedback delay with a dark tone
    const dly = ctx.createDelay(0.2), fb = ctx.createGain(), tone = ctx.createBiquadFilter(), wet = ctx.createGain();
    dly.delayTime.value = rnd(0.017, 0.029); fb.gain.value = 0.2; tone.type = 'lowpass'; tone.frequency.value = 2600; wet.gain.value = 0.16;
    master.connect(dly); dly.connect(tone); tone.connect(fb); fb.connect(dly); tone.connect(wet); wet.connect(pan || comp);

    // 1) lift tick: the sheet peeling off the stack
    { const s = src(ctx, t0, 0.05), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = 5200 * detune; bp.Q.value = 1.4;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.5 * energy, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);
      s.connect(bp); bp.connect(g); g.connect(master); }

    // 2) paper friction with fibrous crackle
    { const s = src(ctx, t0 + 0.01, dur), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), mod = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.setValueAtTime(K.band * detune * 0.8, t0); bp.frequency.linearRampToValueAtTime(K.band * detune * 1.15, t0 + dur * 0.5); bp.frequency.linearRampToValueAtTime(K.band * detune * 0.9, t0 + dur); bp.Q.value = K.q * rnd(0.85, 1.2);
      hp.type = 'highpass'; hp.frequency.value = 850;
      const peak = K.rub * rnd(0.85, 1.1);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + dur * 0.22); g.gain.linearRampToValueAtTime(peak * 0.85, t0 + dur * 0.62); g.gain.linearRampToValueAtTime(0.0001, t0 + dur * 0.94);
      mod.gain.value = 1; mod.gain.setValueCurveAtTime(crackleCurve(96, 0.16), t0 + 0.01, dur);
      s.connect(bp); bp.connect(hp); hp.connect(mod); mod.connect(g); g.connect(master); }

    // 3) air whoosh: low band sweeping with the sheet
    { const s = src(ctx, t0, dur * 1.05), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = 0.9; lp.frequency.setValueAtTime(420 * detune, t0); lp.frequency.exponentialRampToValueAtTime(1700 * detune, t0 + dur * 0.42); lp.frequency.exponentialRampToValueAtTime(520, t0 + dur);
      const peak = K.air * rnd(0.8, 1.1);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      s.connect(lp); lp.connect(g); g.connect(master); }

    // 4) landing: a brief flap of paper and a soft thump (skipped on a light snap-back)
    if (!o.light) {
      const tl = t0 + dur * rnd(0.80, 0.88);
      const s = src(ctx, tl, 0.14), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = K.flapHz * detune; bp.Q.value = 0.9;
      g.gain.setValueAtTime(0, tl); g.gain.linearRampToValueAtTime(0.55 * energy, tl + 0.006); g.gain.exponentialRampToValueAtTime(0.001, tl + rnd(0.07, 0.11));
      s.connect(bp); bp.connect(g); g.connect(master);
      const osc = ctx.createOscillator(), og = ctx.createGain(); osc.type = 'sine'; osc.frequency.setValueAtTime(K.thump * rnd(0.9, 1.15) * 1.5, tl); osc.frequency.exponentialRampToValueAtTime(K.thump * 0.7, tl + 0.09);
      og.gain.setValueAtTime(0, tl); og.gain.linearRampToValueAtTime(K.thumpGain * energy, tl + 0.006); og.gain.exponentialRampToValueAtTime(0.0005, tl + 0.12);
      osc.connect(og); og.connect(master); osc.start(tl); osc.stop(tl + 0.16);
    }
    return dur;
  }

  class PageSound {
    constructor(settings) { this.settings = settings; this.ctx = null; this.lastKind = null; }
    _ctx() {
      if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this.ctx = new C(); }
      return this.ctx;
    }
    /** gets the audio device and the noise ready, so the first turn neither stutters nor sounds late. Call from a touch. */
    warm() { const st = this.settings(); if (!st.on || st.volume <= 0 || document.hidden) return; try { const c = this._ctx(); if (!c) return; pinkNoise(c); if (c.state !== 'running') c.resume().catch(() => {}); } catch (e) { /* audio unavailable */ } }
    /** ends what is sounding with a short fade: two sheets never rustle over each other */
    stop() {
      const v = this.voice; this.voice = null; this.asked = 0; if (!v) return;
      try { const t = v.ctx.currentTime; v.out.gain.cancelScheduledValues(t); v.out.gain.setValueAtTime(v.out.gain.value, t); v.out.gain.linearRampToValueAtTime(0, t + 0.03); setTimeout(() => { try { v.out.disconnect(); } catch (e) { /* gone */ } }, 80); } catch (e) { /* gone */ }
    }
    /** the app is not on the screen: silence, and the audio device is given back */
    sleep() { this.stop(); if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    pickKind(style) {
      const pool = (STYLE_KINDS[style] || STYLE_KINDS.auto).filter((k) => k !== this.lastKind), list = pool.length ? pool : STYLE_KINDS.auto;
      return (this.lastKind = list[Math.floor(Math.random() * list.length)]);
    }
    play({ dur = 0.4, forward = true, light = false, speed = 0.6 } = {}) {
      const st = this.settings(); if (!st.on || st.volume <= 0 || document.hidden) return;
      try {
        const ctx = this._ctx(); if (!ctx) return; this.stop(); const asked = (this.asked = performance.now());
        const start = () => {
          const late = performance.now() - asked; if (this.asked !== asked || late > 140 || document.hidden) return;   // a sound that would come late is worse than none
          const out = ctx.createGain(); out.connect(ctx.destination); this.voice = { ctx, out }; build(ctx, out, ctx.currentTime + 0.005, { dur: Math.max(dur - late / 1000, 0.16), speed, forward, light, kind: this.pickKind(st.style), volume: st.volume });
        };
        if (ctx.state === 'running') start(); else ctx.resume().then(start).catch(() => {});
      } catch (e) { /* audio unavailable */ }
    }
  }
  L.PageSound = PageSound;
  L.buildPageSound = build; // exposed for offline rendering / tests
})();
