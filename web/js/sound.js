/* Pagae 5.2 page sound: the paper that is on the screen is the paper that is heard. No recordings, no samples.
 *
 * The leaf (leaf.js) says at every frame how far it is over, how fast it moves and whether a finger holds it; one voice follows it:
 *   contact     a dry touch when the sheet is taken
 *   rub         fibres sliding over the pages below: strongest where the sheet leaves the block and where it lies down again
 *   flex        the sheet itself being bent, a lower, sparser crackle
 *   air         what the free sheet pushes aside, only as loud as it is fast
 *   landing     the sheet meets the other side at the moment it is seen to: a flap, a soft body, then it settles
 * A sheet that is held still is silent, one that goes back is heard going back and only touches down, a slow turn is quiet and a fast one is not
 * a louder copy of it but brighter and with more air. There is one voice at a time and everything ends in one limiter. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b), rnd = (a, b) => a + Math.random() * (b - a);

  // paper: rub, flex and air are how much of each · top: brightness of the fibres in Hz · body: how deep it lands · hit, flap: weight and sharpness of the landing
  const KINDS = {
    thin:   { rub: 0.80, flex: 0.45, air: 0.34, top: 9000, body: 210, hit: 0.34, flap: 0.62 },
    page:   { rub: 0.86, flex: 0.52, air: 0.46, top: 7200, body: 165, hit: 0.52, flap: 0.60 },
    glossy: { rub: 0.62, flex: 0.85, air: 0.42, top: 10500, body: 185, hit: 0.56, flap: 0.74 },
    heavy:  { rub: 0.78, flex: 0.70, air: 0.66, top: 5200, body: 118, hit: 0.86, flap: 0.48 },
  };
  L.SOUND_STYLES = ['auto', 'soft', 'crisp', 'heavy'];
  const STYLE = { soft: 'thin', crisp: 'glossy', heavy: 'heavy' };

  // ---- the three textures, made once per audio context; what runs over the end comes in at the beginning, so none of them has a seam ------
  const made = new WeakMap();
  function textures(ctx) {
    let t = made.get(ctx); if (t) return t; const rate = ctx.sampleRate;
    /** many short, dying tones of random pitch: per second, from-to Hz, how long each lasts (ms) */
    const grains = (sec, per, lo, hi, ms, floor) => {
      const n = Math.floor(rate * sec), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0); let sum = 0;
      for (let k = 0, m = Math.floor(per * sec); k < m; k++) {
        const at = Math.floor(Math.random() * n), f = lo * Math.pow(hi / lo, Math.random()), len = Math.max(8, Math.floor(rate * ms * rnd(0.4, 1.6) / 1000)), w = 2 * Math.PI * f / rate, a = Math.pow(Math.random(), 3.2) * (Math.random() < 0.5 ? -1 : 1), ph = Math.random() * 6.28;
        for (let i = 0; i < len; i++) { const u = i / len; d[(at + i) % n] += a * Math.sin(ph + w * i) * Math.min(1, i / 6) * (1 - u) * (1 - u); }
      }
      let q = 0; for (let i = 0; i < n; i++) { const x = Math.random() * 2 - 1; d[i] += (x - q) * floor; q = x; sum += d[i] * d[i]; }
      const k = 0.16 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] = clamp(d[i] * k, -1, 1); return b;
    };
    const wind = (sec) => {
      const n = Math.floor(rate * sec), f = Math.floor(rate * 0.3), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0), x = new Float32Array(n + f); let p = 0, q = 0, sum = 0;
      for (let i = 0; i < n + f; i++) { const w = Math.random() * 2 - 1; p += (w - p) * 0.22; q += (p - q) * 0.22; x[i] = q; }
      for (let i = 0; i < n; i++) { d[i] = i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i]; sum += d[i] * d[i]; }
      const k = 0.2 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= k; return b;
    };
    t = { rub: grains(2.7, 1500, 1500, 9500, 1.6, 0.012), flex: grains(3.1, 70, 420, 2600, 7, 0.0015), air: wind(2.3) }; made.set(ctx, t); return t;
  }
  /** the way out, one per context: a very small room (two early reflections) and a limiter, so that nothing can clip */
  const outs = new WeakMap();
  function way(ctx, dest) {
    let o = outs.get(ctx); if (o) return o; o = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.14; o.connect(lim); lim.connect(dest);
    for (const [s, v] of [[0.0113, 0.12], [0.0187, 0.08]]) { const d = ctx.createDelay(0.05), f = ctx.createBiquadFilter(), g = ctx.createGain(); d.delayTime.value = s; f.type = 'lowpass'; f.frequency.value = 2600; g.gain.value = v; o.connect(d); d.connect(f); f.connect(g); g.connect(lim); }
    outs.set(ctx, o); return o;
  }

  /** one sheet in the hand. set() follows the motion, land() lets it touch down, end() takes it away */
  class Sheet {
    constructor(ctx, dest, t, o) {
      const T = textures(ctx), K = (this.K = KINDS[o.kind] || KINDS.page), G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
      this.ctx = ctx; this.dir = o.right === false ? -1 : 1; this.under = o.under === undefined ? 0.5 : o.under; this.tone = 1 + (o.vary === undefined ? rnd(-1, 1) : o.vary) * 0.07; this.nodes = [];
      this.out = ctx.createGain(); this.out.connect(way(ctx, dest)); this.body = ctx.createGain(); this.body.gain.value = 0.86 * Math.pow(clamp(o.volume === undefined ? 0.7 : o.volume, 0, 1), 1.4);
      if (ctx.createStereoPanner) { this.pan = ctx.createStereoPanner(); this.pan.pan.value = this.dir * 0.34; this.body.connect(this.pan); this.pan.connect(this.out); } else this.body.connect(this.out);
      const run = (b, to) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(t, Math.random() * b.duration); this.nodes.push(s); return s; };
      this.rubG = G(0, this.body); this.rubF = F('lowpass', K.top * 0.5, 0.4, this.rubG); this.rubS = run(T.rub, F('highpass', 700, 0.5, this.rubF));
      this.flexG = G(0, this.body); this.flexS = run(T.flex, F('lowpass', 3400, 0.4, this.flexG));
      this.airG = G(0, this.body); this.airF = F('bandpass', 420, 0.55, this.airG); run(T.air, this.airF);
      this.params = [this.rubG.gain, this.flexG.gain, this.airG.gain];
    }
    /** p: 0 lies on its side, 1 lies on the other · speed in turns per second · held by a finger */
    set(t, p, speed, held) {
      const K = this.K, s = clamp((Math.abs(speed) - 0.06) / 2.1, 0, 1.4), near = Math.max(Math.exp(-p * 7), Math.exp(-(1 - p) * 6)), up = Math.sin(Math.PI * clamp(p, 0, 1)), k = 0.022, to = (a, v) => a.setTargetAtTime(v, t, k);
      const v = [K.rub * Math.pow(s, 0.85) * (0.26 + 0.74 * near), K.flex * Math.pow(s, 0.9) * (0.25 + 0.75 * up) * (held ? 1.15 : 0.8), K.air * Math.pow(s, 1.5) * (0.15 + 0.85 * up)];
      // the next frame replaces this; if none comes (the sheet is held still and nothing is drawn) the sound dies away by itself
      this.params.forEach((a, i) => { a.cancelScheduledValues(t); a.setTargetAtTime(v[i], t, k); a.setTargetAtTime(0, t + 0.11, 0.04); });
      to(this.rubF.frequency, K.top * this.tone * (0.42 + 0.58 * Math.min(1, s))); to(this.rubS.playbackRate, this.tone * (0.72 + 0.42 * Math.min(1.2, s))); to(this.flexS.playbackRate, this.tone * (0.8 + 0.5 * s)); to(this.airF.frequency, 260 + 900 * Math.min(1.2, s));
      if (this.pan) to(this.pan.pan, this.dir * 0.34 * Math.cos(Math.PI * clamp(p, 0, 1))); this.quick = Math.max((this.quick || 0) * 0.93, s);
    }
    /** a short piece of a texture through a filter */
    hit(buf, t, type, f, q, g, at, off) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = buf; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + at); v.gain.setTargetAtTime(0, t + at, off / 3); s.connect(b); b.connect(v); v.connect(this.body); s.start(t, Math.random() * (buf.duration - 0.6), at + off * 2.2 + 0.02); }
    touch(t, w) { const T = textures(this.ctx); this.hit(T.rub, t, 'bandpass', 3400 * this.tone, 0.7, 0.34 * w, 0.004, 0.035); this.hit(T.air, t, 'lowpass', 420, 0.5, 0.12 * w, 0.005, 0.04); }
    /** back: it did not go over and only falls back into its place */
    land(t, back) {
      if (this.down) return; this.down = true; const T = textures(this.ctx), K = this.K, e = (0.45 + 0.55 * Math.min(1, this.quick || 0.4)) * (back ? 0.4 : 1), soft = 0.75 + 0.5 * (1 - this.under);   // a thick block below is softer and deeper than a few sheets on the cover
      for (const a of this.params) { a.cancelScheduledValues(t); a.setTargetAtTime(0, t, 0.03); }
      this.hit(T.rub, t, 'lowpass', K.top * 0.62 * this.tone, 0.5, K.flap * 1.25 * e, 0.003, 0.055); this.hit(T.flex, t, 'bandpass', 1100 * this.tone, 0.5, K.flap * 0.9 * e, 0.003, 0.07);
      this.hit(T.air, t, 'lowpass', K.body * 1.9 * soft, 0.8, K.hit * 3 * e, 0.005, 0.085);
      if (!back) this.hit(T.rub, t + 0.05, 'lowpass', K.top * 0.36, 0.4, K.rub * 0.13 * e, 0.03, 0.14);   // it settles
      this.end(t + 0.42);
    }
    /** silent and gone after t */
    end(t) { const g = this.out.gain; g.setValueAtTime(1, Math.max(t - 0.06, 0)); g.linearRampToValueAtTime(0, t); this.stop(t + 0.02); }
    stop(t) { this.nodes.forEach((s, i) => { if (!i) s.onended = () => { try { this.out.disconnect(); } catch (e) { /* gone */ } }; try { s.stop(t); } catch (e) { /* stopped */ } }); }
  }

  /** a whole turn that nobody sees (the example in the settings, an offline picture of the sound): the same sheet along the same kind of motion */
  function build(ctx, dest, t0, o) {
    const s = o.sheet || new Sheet(ctx, dest, t0, { kind: o.kind, volume: o.volume, right: o.forward !== false }), dur = clamp((o.dur || 0.4) * 1.35, 0.2, 1.4), n = Math.ceil(dur * 60), at = (u) => u * u * (3 - 2 * u); s.touch(t0, 0.8);
    for (let i = 0; i < n; i++) { const u = i / n, v = (at(Math.min(1, u + 1 / n)) - at(u)) * n / dur; s.set(t0 + u * dur, at(u), v * (0.7 + 0.5 * (o.speed === undefined ? 0.6 : o.speed)), false); }
    s.land(t0 + dur, o.light); return dur;
  }

  class PageSound {
    constructor(settings) { this.settings = settings; this.ctx = null; this.voice = null; this.asked = 0; }
    _ctx() { if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this.ctx = new C({ latencyHint: 'interactive' }); } return this.ctx; }
    /** while a voice reads aloud the paper steps back */
    get loud() { return this.settings().volume * (L.tts && L.tts.busy ? 0.45 : 1); }
    get wanted() { const s = this.settings(); return !!s.on && s.volume > 0 && !document.hidden; }
    /** gets the audio device and the textures ready, so the first turn neither stutters nor sounds late. Call from a touch. */
    warm() { if (!this.wanted) return; clearTimeout(this.idle); this.idle = setTimeout(() => this.rest(), 20000); try { const c = this._ctx(); if (!c) return; textures(c); if (c.state !== 'running') c.resume().catch(() => {}); } catch (e) { /* audio unavailable */ } }
    /** reading without turning: the audio device is given back until the next touch */
    rest() { if (this.voice) { this.idle = setTimeout(() => this.rest(), 20000); return; } if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    /** ends what is sounding with a short fade: two sheets never rustle over each other */
    stop() {
      const v = this.voice; this.voice = null; this.asked = 0; if (!v) return;
      try { const t = v.ctx.currentTime, g = v.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.03); v.sheet.stop(t + 0.05); } catch (e) { /* gone */ }
    }
    /** the app is not on the screen: silence, and the audio device is given back */
    sleep() { this.stop(); clearTimeout(this.idle); if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    kind(style, paper) { return STYLE[style] || (KINDS[paper] ? paper : 'page'); }
    _open(o) { const c = this.ctx, st = this.settings(); this.stop(); const sheet = new Sheet(c, c.destination, c.currentTime, Object.assign({ volume: this.loud, kind: this.kind(st.style, o.paper) }, o)); this.voice = { ctx: c, out: sheet.out, sheet }; return sheet; }
    /** every frame while a leaf is in the air, and once with what became of it: 'completed' or 'snapped'.
     *  o: { paper, under: how thick the block is it falls on (0..1), vary: this very page sounds a little different from the next one } */
    follow(leaf, ev, o) {
      try {
        const now = performance.now(), dt = clamp((now - (this.at || 0)) / 1000, 0.004, 0.1), fresh = now - (this.at || 0) > 250, state = leaf.state, p = ev === 'completed' ? 1 : ev === 'snapped' ? 0 : leaf.p; this.at = now;
        if (!this.wanted) { if (this.voice) this.stop(); return; } const c = this._ctx(); if (!c) return; if (c.state !== 'running') { if (!ev) this.warm(); this.p = p; return; }
        const same = this.voice && this.turn === leaf.turns; if (!same) { if (ev) { this.p = p; return; } this.warm(); this._open(Object.assign({ right: leaf.edgeRight }, o)).touch(c.currentTime, state === 'dragging' ? 0.7 : 0.5); this.turn = leaf.turns; this.p = p; this.v = 0; }
        const s = this.voice.sheet, held = state === 'dragging', raw = fresh || !same ? 0 : (p - this.p) / dt; this.p = p; this.v = (this.v || 0) + (raw - (this.v || 0)) * (1 - Math.exp(-dt / 0.03));
        this.far = same ? Math.max(this.far, p) : p; if (ev) { if (!s.down) { if (this.far > 0.05) s.land(c.currentTime, ev !== 'completed'); else s.end(c.currentTime + 0.12); } this.voice = null; return; } if (s.down) return;
        const paper = held && leaf.live && leaf.sheet ? Math.min(1.6, (leaf.sheet.speed || 0) * 0.35) : 0; s.set(c.currentTime, p, Math.max(Math.abs(this.v), paper), held);
        // what is heard comes a little after it is asked for: the landing is asked for that much before the sheet lies down
        if (state === 'completing' && this.v > 0.2) { const left = (1 - p) / this.v, late = clamp(c.outputLatency || c.baseLatency || 0.01, 0, 0.08); if (left < 0.02 + late) s.land(c.currentTime + Math.max(0, left - late), false); }
      } catch (e) { /* audio unavailable */ }
    }
    /** a turn that is not on the screen */
    play({ dur = 0.4, forward = true, light = false, speed = 0.6 } = {}) {
      if (!this.wanted) return;
      try {
        const c = this._ctx(); if (!c) return; this.stop(); const asked = (this.asked = performance.now());
        const start = () => { if (this.asked !== asked || performance.now() - asked > 400 || !this.wanted) return; const s = this._open({ right: forward }); build(c, c.destination, c.currentTime + 0.01, { sheet: s, dur, speed, forward, light }); };
        this.warm(); if (c.state === 'running') start(); else c.resume().then(start).catch(() => {});
      } catch (e) { /* audio unavailable */ }
    }
  }
  L.PageSound = PageSound;
  L.buildPageSound = build; // exposed for offline rendering / tests
})();
