/* Pagae 4.7 - Efai: the sound of the surroundings. Everything is made on the phone while it plays; there are no recordings and nothing is a loop one could hear.
 *
 * It never decides what is going on: efworld.js says it, with the same numbers that move the scene and the camera. So the work can not go on
 * sounding when the answer is there. Five layers, each with its own volume:
 *   ambient    a wide, dark air and a few low tones that breathe; now and then a single far note
 *   interact   a question that leaves, a finger on the sky, small events
 *   process    grows and opens while an answer is worked out, with the whisper of paper that is drawn in
 *   reply      two notes when the first words come, a chord that comes to rest at the end, one low tone when it went wrong
 *   voice      how far all of it steps back while somebody speaks
 * It starts only after a touch, only while Efai is on the screen and something moves there, never over other music, never when the phone is silent,
 * and it stops at once when it is muted. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const KEY = 'efaiSound', DEFAULTS = { on: true, master: 0.7, ambient: 0.8, interact: 0.8, process: 0.85, reply: 0.85, voice: 0.8, profile: 'auto', space: true, motion: 1, live: true };
  /** the tones of the ground in Hz and how strong each is, the scale of single notes, brightness of the air, shape of the working tones */
  const PROFILES = {
    deep: { f: [41.2, 61.74, 82.41, 123.47, 164.81], a: [1, 0.8, 0.62, 0.30, 0.14], notes: [164.81, 246.94, 329.63, 369.99, 493.88], air: 0.85, wave: 'triangle' },
    warm: { f: [55, 82.5, 110, 164.81, 220], a: [0.9, 0.8, 0.7, 0.36, 0.18], notes: [220, 277.18, 329.63, 440, 554.37], air: 0.75, wave: 'sine' },
    glass: { f: [49, 73.42, 146.83, 220, 293.66], a: [0.7, 0.6, 0.5, 0.32, 0.20], notes: [293.66, 440, 587.33, 659.26, 880], air: 1.1, wave: 'sine' },
    precise: { f: [49, 98, 146.83, 196, 293.66], a: [0.7, 0.8, 0.5, 0.34, 0.14], notes: [196, 293.66, 392, 440, 587.33], air: 0.7, wave: 'triangle' },
  };
  const BUS = ['ambient', 'interact', 'process', 'reply'];
  const rate = 22050;
  /** soft noise without a seam: the end is blended into the beginning */
  function noise(c, sec, seed) {
    const n = Math.floor(rate * sec), f = Math.floor(rate * 0.8), b = c.createBuffer(1, n, rate), d = b.getChannelData(0), x = new Float32Array(n + f); let s = seed, p = [0, 0, 0]; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < n + f; i++) { const w = rnd(); p[0] = 0.99765 * p[0] + w * 0.0990460; p[1] = 0.96300 * p[1] + w * 0.2965164; p[2] = 0.57000 * p[2] + w * 1.0526913; x[i] = (p[0] + p[1] + p[2] + w * 0.1848) * 0.16; }
    for (let i = 0; i < n; i++) d[i] = i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i]; return b;
  }

  /** the instrument: c is any audio context (also an offline one), set the volumes. No event and no page here */
  class Voice {
    constructor(c, set, profile) {
      this.c = c; this.set = set; this.p = PROFILES[profile] || PROFILES.deep; this.name = profile; const t = c.currentTime, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
      this.out = G(0); const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25; lim.knee.value = 6; this.out.connect(lim); lim.connect(c.destination); this.bus = {}; for (const b of BUS) this.bus[b] = G(set[b], this.out);
      this.bufs = [noise(c, 7.3, 4711), noise(c, 5.1, 911)]; const loop = (b, to) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(t, Math.random() * b.duration); return s; }, pan = (v, to) => { if (!c.createStereoPanner) return to; const p = c.createStereoPanner(); p.pan.value = v; p.connect(to); return p; };
      // the air: two noises of different length, left and right, so together they do not repeat for a long time
      this.airG = G(0, this.bus.ambient); this.airF = c.createBiquadFilter(); this.airF.type = 'lowpass'; this.airF.frequency.value = 320; this.airF.Q.value = 0.4; this.airF.connect(this.airG); this.live = [loop(this.bufs[0], pan(-0.55, this.airF)), loop(this.bufs[1], pan(0.55, this.airF))];
      // the ground: each tone twice, a little apart, so that it slowly swells and sinks
      this.ground = this.p.f.map((f, i) => { const g = G(0, this.bus.ambient), o = [-1, 1].map((d) => { const q = c.createOscillator(); q.type = 'sine'; q.frequency.value = f; q.detune.value = d * (1.6 + 0.7 * i); q.connect(g); q.start(t); this.live.push(q); return q; }); return { g, o, a: this.p.a[i] }; });
      // the work: a dark tone whose filter opens, that trembles slowly, and that wanders from side to side
      this.workG = G(0); this.workPan = pan(0, this.bus.process); this.trem = G(1, this.workPan); this.workG.connect(this.trem); this.workF = c.createBiquadFilter(); this.workF.type = 'lowpass'; this.workF.frequency.value = 180; this.workF.Q.value = 1.1; this.workF.connect(this.workG); this.lfo = c.createOscillator(); this.lfo.frequency.value = 0.5; this.lfoG = G(0); this.lfo.connect(this.lfoG); this.lfoG.connect(this.trem.gain); this.lfo.start(t); this.live.push(this.lfo);
      this.work = [1, 2, 3].map((i) => { const q = c.createOscillator(), g = G([0.5, 0.36, 0.20][i - 1], this.workF); q.type = i === 1 ? 'sine' : this.p.wave; q.frequency.value = this.p.f[i]; q.detune.value = i * 2 - 4; q.connect(g); q.start(t); this.live.push(q); return q; }); this.rush = loop(this.bufs[1], this.rushF = c.createBiquadFilter()); this.live.push(this.rush); this.rushF.type = 'bandpass'; this.rushF.frequency.value = 300; this.rushF.Q.value = 0.8; this.rushG = G(0, this.workG); this.rushF.connect(this.rushG);
      this.duck = 1; this.at = t; this.nextNote = t + 5; this.nextPage = t; this.k = 0; this.level(0);
    }
    level(v, tc) { this.out.gain.setTargetAtTime(v, this.c.currentTime, tc === undefined ? 0.5 : tc); }
    volumes() { const t = this.c.currentTime; for (const b of BUS) this.bus[b].gain.setTargetAtTime(this.set[b], t, 0.05); }
    /** another character: the tones glide there */
    tune(name) { if (name === this.name || !PROFILES[name]) return; this.name = name; const p = this.p = PROFILES[name], t = this.c.currentTime; this.ground.forEach((g, i) => { g.a = p.a[i]; for (const o of g.o) o.frequency.setTargetAtTime(p.f[i], t, 1.4); }); this.work.forEach((o, i) => o.frequency.setTargetAtTime(p.f[i + 1], t, 1.4)); }
    /** the numbers of the world (efworld.js), some ten times a second */
    follow(v, T) {
      const t = this.c.currentTime, S = this.set, to = (p, x, k) => p.setTargetAtTime(x, t, k || 0.18), m = S.motion, br = 1 + 0.20 * m * (v.breathe || 0), deep = S.live ? clamp(v.deep, 0, 1.2) : 0, tense = S.live ? clamp(v.tense, 0, 1.2) : 0, air = clamp(v.air, 0, 1.3);
      to(this.airG.gain, 0.075 * air * br * this.p.air); to(this.airF.frequency, 210 + 260 * air + 60 * m * (v.breathe || 0) + 420 * tense);
      this.ground.forEach((g, i) => to(g.g.gain, 0.024 * g.a * (0.35 + 0.65 * air + 1.3 * deep) * (1 + 0.35 * m * Math.sin((T || 0) * (0.09 + 0.031 * i) + i * 2.1)), 0.3));
      to(this.workG.gain, 0.21 * deep); to(this.workF.frequency, 150 + 620 * tense + 160 * deep); to(this.lfo.frequency, 0.25 + 0.28 * Math.max(0.2, v.disk), 0.5); to(this.lfoG.gain, 0.22 * m * deep, 0.4); for (const o of this.work) to(o.detune, 90 * tense * m, 0.8); to(this.rushG.gain, 0.22 * tense); to(this.rushF.frequency, 260 + 380 * tense + 60 * v.disk);
      if (this.workPan.pan) to(this.workPan.pan, S.space ? 0.42 * m * Math.sin((T || 0) * 0.5 * Math.max(0.3, v.orbit)) : 0, 0.3);
      // single far notes at rest; the whisper of paper while pages are drawn in
      if (t > this.nextNote) { this.nextNote = t + (10 + 14 * this.r()) / Math.max(0.35, m); if (air > 0.7 && deep < 0.1) { const n = this.p.notes; this.tone(n[Math.floor(this.r() * n.length)], { at: 2.6, hold: 0.6, off: 4.5, g: 0.022, bus: 'ambient', pan: this.r() * 1.4 - 0.7 }); } }
      if (t > this.nextPage && deep > 0.25 && S.live) { this.nextPage = t + (0.28 + 0.9 * this.r()) / (0.5 + v.pull); this.page(this.r() * 1.5 - 0.75, 0.05 + 0.05 * this.r(), 'process'); }
    }
    r() { return Math.random(); }
    end(node, stop) { node.onended = () => { for (const x of node.trail || []) x.disconnect(); }; node.stop(stop); }
    pan(v, to) { if (!this.set.space || !this.c.createStereoPanner) return to; const p = this.c.createStereoPanner(); p.pan.value = clamp(v || 0, -0.9, 0.9); p.connect(to); return p; }
    /** at, hold, off: seconds it rises, stays and fades; to: the pitch it ends on */
    tone(f, o) {
      const c = this.c, t = c.currentTime + (o.wait || 0), g = c.createGain(), q = c.createOscillator(), p = this.pan(o.pan, this.bus[o.bus || 'interact']), at = Math.max(0.006, o.at || 0.02), end = t + at + (o.hold || 0) + (o.off || 0.6); q.type = o.type || 'sine'; q.frequency.setValueAtTime(f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, end); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + at); g.gain.setValueAtTime(o.g, t + at + (o.hold || 0)); g.gain.exponentialRampToValueAtTime(0.0001, end); q.connect(g); g.connect(p); q.trail = [q, g, p === this.bus[o.bus || 'interact'] ? g : p]; q.start(t); this.end(q, end + 0.02);
    }
    /** air that passes: from, to in Hz */
    gust(from, to, o) {
      const c = this.c, t = c.currentTime + (o.wait || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), b = this.bus[o.bus || 'interact'], p = this.pan(o.pan, b), end = t + o.s; s.buffer = this.bufs[this.k++ % 2]; f.type = 'bandpass'; f.Q.value = o.q || 0.9; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, end); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + o.s * (o.peak || 0.5)); g.gain.linearRampToValueAtTime(0, end); s.connect(f); f.connect(g); g.connect(p); s.trail = [s, f, g].concat(p === b ? [] : [p]); s.start(t, this.r() * 3); this.end(s, end + 0.02);
    }
    /** one sheet that moves: a few quick, uneven strokes over the fibres of the paper */
    page(pan, g, bus) { const n = 2 + Math.floor(this.r() * 3); let w = 0; for (let i = 0; i < n; i++) { const s = 0.05 + 0.10 * this.r(); this.gust(1500 + 1500 * this.r(), 2600 + 2200 * this.r(), { s, g: g * (0.5 + 0.5 * this.r()), pan, bus, wait: w, q: 1.1 }); w += s * (0.4 + 0.5 * this.r()); } }
    /** what an event sounds like */
    say(e, d) {
      const n = this.p.notes, b = this.p.f;
      if (e === 'ask') { this.gust(1500, 190, { s: 1.15, g: 0.30, peak: 0.28 }); this.tone(b[2] * 2, { at: 0.03, off: 1.1, g: 0.11, to: b[2] }); this.page(0.3, 0.12); }
      else if (e === 'first') { this.tone(n[1], { bus: 'reply', at: 0.015, off: 1.3, g: 0.085, pan: -0.15 }); this.tone(n[2], { bus: 'reply', at: 0.02, off: 1.9, g: 0.075, pan: 0.2, wait: 0.13 }); this.gust(240, 1300, { bus: 'reply', s: 1.4, g: 0.12, peak: 0.35 }); }
      else if (e === 'done') { [b[2], b[3], n[0], n[2]].forEach((f, i) => this.tone(f, { bus: 'reply', at: 0.05 + 0.04 * i, hold: 0.25, off: 2.6 - 0.3 * i, g: [0.12, 0.085, 0.06, 0.035][i], pan: (i - 1.5) * 0.18, wait: i * 0.05 })); this.page(-0.35, 0.07, 'reply'); }
      else if (e === 'error') { this.tone(b[3] * 1.5, { bus: 'reply', at: 0.02, off: 0.75, g: 0.10, to: b[3] * 1.26 }); this.gust(420, 170, { bus: 'reply', s: 0.8, g: 0.10, peak: 0.2 }); }
      else if (e === 'stop') this.gust(520, 200, { bus: 'reply', s: 0.6, g: 0.12, peak: 0.15 });
      else if (e === 'tap') this.tone(n[0] * 0.5, { at: 0.008, off: 0.5, g: 0.055, pan: d && d.pan });
      else if (e === 'tool') this.page(0.2, 0.08, 'process');
      else if (e === 'mode') { this.gust(300, 900, { s: 0.7, g: 0.09 }); this.tone(n[0], { at: 0.03, off: 0.8, g: 0.04 }); }
      else if (e === 'gravity') { this.tone(b[0] * 1.5, { bus: 'ambient', at: 0.7, off: 2.6, g: 0.16, to: b[0] }); this.gust(130, 420, { bus: 'ambient', s: 2.8, g: 0.14 }); }
      else if (e === 'pulse') this.tone(n[4], { bus: 'ambient', at: 1.4, off: 4.5, g: 0.028, pan: 0.6 });
      else if (e === 'dust') this.gust(500, 1900, { bus: 'ambient', s: 9, g: 0.05, pan: -0.4 });
      else if (e === 'book') for (let i = 0; i < 4; i++) setTimeout(() => { if (!this.gone) this.page(-0.2 + 0.1 * i, 0.05, 'ambient'); }, 2500 + i * 1700);
    }
    close() { this.gone = true; for (const x of this.live) { try { x.stop(); } catch (e) { /* stopped */ } } }
  }

  const EVENT = { USER_MESSAGE_SUBMITTED: 'ask', AI_FIRST_TOKEN_RECEIVED: 'first', AI_RESPONSE_COMPLETED: 'done', AI_ERROR: 'error', AI_RESPONSE_INTERRUPTED: 'stop', AI_TOOL_ACTIVITY: 'tool' }, PART = { fall: 'ask', gone: 'first' };
  /** the player: one audio context for the whole app, asleep whenever nothing is to be heard */
  class Sound {
    /** o: { set, store(), world, seen(): is Efai on the screen and moving?, make(): a context } */
    constructor(o) {
      this.o = o; this.set = o.set; this.world = o.world; this.v = null; this.c = null; this.touched = false; this.hushed = ''; this.hushAt = 0; this.low = 1; this.duck = 1; this.on = false; this.last = 0;
      for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (this.touched && !this.hushed) return; this.touched = true; if (this.hushed && performance.now() - this.hushAt > 1500) this.hushed = ''; this.check(); }, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => this.check()); this.world.on((e, s, d) => this.hear(e, s, d));
    }
    get wanted() { return !!(this.set.on && this.set.master > 0.005 && this.touched && !this.hushed && !document.hidden && this.o.seen()); }
    /** how loud all of it is right now */
    get gain() { return this.set.master * this.duck * this.low; }
    /** starts or stops what has to; to be called whenever something about it changed */
    check() {
      const want = this.wanted; if (want === this.on) return; if (!want) { this.stop(); return; } const N = window.LumenNative; try { if (N && N.sceneSoundStart && !N.sceneSoundStart()) { this.hushed = 'busy'; this.hushAt = performance.now(); clearTimeout(this.again); this.again = setTimeout(() => { if (this.hushed === 'busy') { this.hushed = ''; this.check(); } }, 15000); return; } } catch (e) { /* an older app */ }
      clearTimeout(this.sleep); try { if (!this.c || this.c.state === 'closed') { this.c = this.o.make ? this.o.make() : new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); this.v = new Voice(this.c, this.set, this.profile()); } if (this.c.state === 'suspended') { const p = this.c.resume(); if (p && p.catch) p.catch(() => {}); } this.on = true; this.low = 1; this.v.level(this.gain, 0.9); } catch (e) { this.c = this.v = null; this.on = false; }
    }
    /** now: at once (muted, a call, the app went away), otherwise it fades */
    stop(now) { if (!this.on) return; this.on = false; const v = this.v, c = this.c; if (v) v.level(0, now ? 0.012 : 0.45); clearTimeout(this.sleep); this.sleep = setTimeout(() => { if (this.on) return; if (c && c.state === 'running') c.suspend().catch(() => {}); try { if (window.LumenNative && window.LumenNative.sceneSoundStop) window.LumenNative.sceneSoundStop(); } catch (e) { /* older app */ } this.sleep = setTimeout(() => { if (this.on || this.c !== c) return; if (v) v.close(); if (c) c.close().catch(() => {}); this.c = this.v = null; }, 25000); }, now ? 80 : 2200); }
    profile() { const p = this.set.profile; if (p !== 'auto') return p; const W = L.EfaiWorld, w = this.world; return w.busy && w.set.context && W.KINDS[w.kind] ? W.KINDS[w.kind].sound : 'deep'; }
    /** one of the volumes or switches; kept on the phone */
    change(k, v) { this.set[k] = v; this.o.store(this.set); if (k === 'on' || (k === 'master' && !v)) { if (v) this.hushed = ''; if (!v) this.stop(true); else { this.touched = true; this.check(); } } if (this.v) { this.v.volumes(); if (this.on && k === 'master') this.v.level(this.gain, 0.06); if (k === 'profile') this.v.tune(this.profile()); } this.check(); }
    /** from the phone: another app plays, a call, the headphones were pulled out, the phone was set to silent */
    hush(why) { if (why === 'back') { this.low = 1; this.hushed = ''; if (this.v && this.on) this.v.level(this.gain, 0.4); this.check(); return; } if (why === 'duck') { this.low = 0.2; if (this.v && this.on) this.v.level(this.gain, 0.1); return; } this.hushed = why || 'loss'; this.hushAt = performance.now(); this.stop(true); }
    /** a short example of what was just set, so that the choice can be heard */
    taste(k) { if (!this.on || !this.v) return; this.v.volumes(); if (k !== 's:ambient') this.v.say(k === 's:reply' ? 'done' : 'first'); }
    /** every step of the world */
    follow(v) {
      const n = performance.now(); if (n - this.last < 80) return; this.last = n; this.check(); if (!this.on || !this.v) return; const w = this.world, duck = w.mic ? 0 : w.talk ? 1 - 0.85 * this.set.voice : 1; if (duck !== this.duck) { this.duck = duck; this.v.level(this.gain, w.mic ? 0.03 : 0.25); } this.v.follow(v, w.t);
    }
    hear(e, s, d) {
      if (e === 'VOICE_INPUT_STARTED' && this.v && this.on) { this.duck = 0; this.v.level(0, 0.02); } this.check(); if (!this.on || !this.v || this.world.mic) return; const v = this.v; if (e === 'USER_MESSAGE_SUBMITTED' || s === 'idle') v.tune(this.profile());
      if (EVENT[e]) v.say(EVENT[e], d); else if (e === 'TALE_PART' && PART[d.part]) v.say(PART[d.part], d); else if (e === 'PAGES_CHANGED') v.say(d.on ? 'tap' : 'tool', d); else if (e === 'STIR') v.say(d.name, d); else if (e === 'USER_TOUCH' && d.tap) v.say('tap', d); else if (e === 'VISUAL_MODE_CHANGED' && d.mode) v.say('mode');
    }
  }
  Sound.DEFAULTS = DEFAULTS; Sound.PROFILES = PROFILES; Sound.Voice = Voice; Sound.KEY = KEY; L.EfaiSound = Sound;
})();
