/* Pagae 4.4 - Efai SPACE: the camera. No drawing and no page here, only numbers, so that it can be tested by itself.
 *
 * The camera circles the hole: distance (kept as a logarithm, so that zooming feels the same at 150 M and at 5 M), height above the disk,
 * angle around it, and where it looks. Every value has a wish and a state; the state follows with a critically damped spring, which is
 * exact for any frame rate and never swings over. The horizon stays level, except in the first opening (eftale.js) and where a scene of the Cosmic Collection is leaned on purpose (tilt): there is no other roll, no shake and no sudden change of the lens. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), RAD = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (t) => t * t * t * (t * (6 * t - 15) + 10), mix = (a, b, t) => a + (b - a) * t, turn = (d) => d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
  /** r in M, incl in degrees above the disk, fov in degrees across the smaller side */
  const VIEWS = {
    observer: { r: 50, incl: 10, fov: 42 }, explorer: { r: 30, incl: 24, fov: 50 }, approach: { r: 13, incl: 20, fov: 56 },
    deep: { r: 150, incl: 26, fov: 40 }, science: { r: 62, incl: 62, fov: 44 }, cinema: { r: 58, incl: 13, fov: 42 }, sim: { r: 46, incl: 27, fov: 48 },
  };
  /** a scene of the Cosmic Collection brings its own place to look from; null: the usual ones again */
  const BASE = Object.assign({}, VIEWS); function aim(v) { VIEWS.observer = v ? { r: v.r, incl: v.incl, fov: v.fov } : BASE.observer; VIEWS.cinema = v ? { r: v.r * 1.12, incl: v.incl, fov: v.fov } : BASE.cinema; }
  const R0 = 4.2, R1 = 170, TOP = 84;
  /** x follows w; v = its speed; s = seconds until it has nearly arrived. Exact solution of the critically damped spring */
  function follow(o, k, w, s, dt) { const om = 4.6 / Math.max(0.02, s), x = o[k] - w, v = o['_' + k] || 0, e = Math.exp(-om * dt), t = (v + om * x) * dt; o['_' + k] = (v - om * t) * e; o[k] = w + (x + t) * e; }

  class Cam {
    constructor(o) {
      o = o || {}; const v = VIEWS[o.view] || VIEWS.observer; this.view = o.view || 'observer'; this.calm = !!o.calm; this.home = Object.assign({}, v); this.lay = { cx: 0.5, cy: 0.5, k: 1 };
      this.w = { q: Math.log(v.r), incl: v.incl, az: 0.6, fov: v.fov, yaw: 0, pitch: 0, cx: 0.5, cy: 0.5 }; this.s = Object.assign({}, this.w); this.spin = 0; this.lift = 0; this.look = { yaw: 0, pitch: 0 }; this.idle = 99; this.held = false; this.reading = false;
      this.drift = o.drift === undefined ? 0.35 : o.drift; this.pull = { on: true, k: 0.5 }; this._pull = 0; this.trip = null; this.path = null; /** drive(dt): somebody else moves the camera (eftale.js); a finger takes it back */ this.drive = null; this.t = 0; /* radians the horizon leans */ this.tilt = 0; this.energy = 1; this.seed = o.seed || 1; this.vel = { q: 0, incl: 0, az: 0, fov: 0 };
    }
    get r() { return Math.exp(this.s.q); }
    /** where the hole stands on the screen (shares from the left and the top), and how much further away the camera is to give room to words */
    layout(cx, cy, k, now) { this.lay = { cx, cy, k: k || 1 }; this.w.cx = cx; this.w.cy = cy; if (now) { this.s.cx = cx; this.s.cy = cy; } }
    // ---- fingers ----
    hold() { this.drive = null; this.held = true; this.idle = 0; this.spin = this.lift = 0; this.path = null; if (this.trip && this.trip.done) this.trip = null; }
    /** dx, dy: shares of the smaller side of the screen */
    drag(dx, dy, dt) {
      this.idle = 0; const k = 150 * RAD, a = -dx * k, b = dy * 110, near = this.w.incl + b; this.w.az += a; this.w.incl = near > TOP || near < -TOP ? this.w.incl + b * 0.2 : near; this.w.incl = clamp(this.w.incl, -TOP - 4, TOP + 4);
      if (dt > 0) { const m = Math.min(1, dt / 0.05); this.spin += (a / dt - this.spin) * m; this.lift += (b / dt - this.lift) * m; }
    }
    drop() { this.held = false; this.spin = clamp(this.spin, -3.2, 3.2); this.lift = clamp(this.lift, -90, 90); }
    /** f > 1: closer. Two fingers or the wheel */
    zoom(f) { this.idle = 0; this.path = this.drive = null; const q = this.w.q - Math.log(f), a = Math.log(R0), b = Math.log(R1); this.w.q = q < a ? a - 0.12 * Math.tanh((a - q) * 3) : q > b ? b + 0.12 * Math.tanh((q - b) * 3) : q; }
    /** goes to one of the VIEWS or to { r, incl, az, fov } in [s] seconds, after [wait]; the way is one smooth curve */
    go(v, s, wait) {
      this.drive = null;
      const name = typeof v === 'string' ? v : '', g = Object.assign({}, name ? VIEWS[name] : v); if (name) { this.view = name; this.home = Object.assign({}, VIEWS[name]); } this.idle = 0; this.spin = this.lift = 0; s = this.calm ? 0 : s === undefined ? 2.6 : s;
      const a = { q: this.s.q, incl: this.s.incl, az: this.s.az, fov: this.s.fov }, b = { q: g.r ? Math.log(g.r) : a.q, incl: g.incl === undefined ? a.incl : g.incl, az: g.az === undefined ? a.az : a.az + turn(g.az - a.az), fov: g.fov || a.fov };
      if (!s) { Object.assign(this.w, b); Object.assign(this.s, b); this.path = null; return; } this.path = { a, b, t: -(wait || 0), s };
    }
    reset(s) { this.trip = null; this.look = { yaw: 0, pitch: 0 }; this.go(VIEWS[this.view] ? this.view : 'observer', s === undefined ? 1.6 : s); }
    // ---- the question ----
    /** a question was sent: the camera travels inwards, waits in an orbit close to the ring of light for as long as the answer takes, and comes
     *  out somewhere else. Nothing waits for it: an answer can come at any moment and the way out starts from where the camera is.
     *  Ten parts: signal, align, pull, stars stretch, outer matter, inner matter, ring of light (as long as needed), turn, open, rest */
    /** deep: 1 = all the way, less = a shorter way in (the calm profiles) */
    ask(deep) {
      if (this.trip && !this.trip.out) return; const n = (this.trips = (this.trips || 0) + 1) + this.seed, h = (k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      this.path = this.drive = null; this.spin = this.lift = 0; const s = this.s; this.trip = { t: 0, out: 0, from: { q: s.q, incl: s.incl, az: s.az, fov: s.fov }, side: h(1) < 0.5 ? -1 : 1, low: 7 + 5 * h(2), near: Math.exp(mix(s.q, Math.log(8.5 + 3 * h(3)), deep === undefined ? 1 : deep)), swing: (0.5 + 0.35 * h(4)) * (deep === undefined ? 1 : deep), /* the way out ends further away than it began: the universe finds its balance again */ rest: { r: this.home.r * (this.tight ? 1.05 : 1.04 + 0.20 * h(5)), incl: clamp(this.home.incl * (this.tight ? 0.94 + 0.14 * h(6) : 0.75 + 0.6 * h(6)), 5, 60), fov: this.home.fov } }; if (this.trip.from.incl < 0) { this.trip.low *= -1; this.trip.rest.incl *= -1; }
    }
    /** the first words are here: way out */
    answer() { const p = this.trip; if (!p || p.out) return; const s = this.s; p.out = 1e-6; p.back = { q: s.q, incl: s.incl, az: s.az, fov: s.fov }; p.v = Object.assign({}, this.vel); p.long = clamp(1.6 + (Math.log(p.rest.r) - s.q) * 1.1, 1.6, 3.4); }
    /** straight to the end */
    skip() { const p = this.trip; if (!p) return; this.answer(); p.long = 0.5; p.out = Math.min(p.out, 0.01); }
    /** 0 = no journey; 1 .. 10 = its parts */
    get stage() { const p = this.trip; if (!p) return 0; if (p.out) { const k = p.out / p.long; return k >= 1 ? 10 : k > 0.5 ? 9 : 8; } const t = p.t; return t < 0.3 ? 1 : t < 0.9 ? 2 : t < 1.7 ? 3 : t < 2.4 ? 4 : t < 3.1 ? 5 : t < 3.9 ? 6 : 7; }
    // ---- one frame ----
    step(dt, now) {
      dt = clamp(dt, 0, 0.1); this.t += dt; const w = this.w, s = this.s, p = this.trip; if (!this.held) this.idle += dt; let own = false;
      if (p && !this.calm) {
        p.t += dt; own = true;
        if (!p.out) { // in: the distance shrinks faster and faster, then settles in the orbit near the ring
          const k = ease(clamp((p.t - 0.25) / 3.7, 0, 1)), f = p.from; w.q = mix(f.q, Math.log(p.near), k); w.incl = mix(f.incl, p.low, ease(clamp(p.t / 2.2, 0, 1))) + (p.t > 3.9 ? 1.6 * Math.sin((p.t - 3.9) * 0.23) : 0); w.fov = mix(f.fov, 60, k); w.az = f.az + p.side * (p.swing * k * 1.4 + Math.max(0, p.t - 1.5) * 0.10 * Math.min(1, (p.t - 1.5) / 2)); Object.assign(s, { q: w.q, incl: w.incl, az: w.az, fov: w.fov });
        } else { p.out += dt; const k = ease(clamp(p.out / p.long, 0, 1)), u = 0.45 * (1 - Math.exp(-p.out / 0.45)), f = {}; for (const n of ['q', 'incl', 'az', 'fov']) f[n] = p.back[n] + p.v[n] * u;   // the speed it had runs out, it does not stop
          w.q = s.q = mix(f.q, Math.log(p.rest.r), k); w.incl = s.incl = mix(f.incl, p.rest.incl, k); w.fov = s.fov = mix(f.fov, p.rest.fov, k); w.az = s.az = f.az + p.side * p.swing * 0.6 * k; if (p.out >= p.long) { this.trip = null; this.idle = 0; own = false; } }
        s._q = s._incl = s._az = s._fov = 0;
      } else if (p) { this.trip = p.out ? null : p; }
      if (!own && this.drive && !this.calm) { const g = this.drive(dt); if (g) { Object.assign(w, { q: Math.log(g.r), incl: g.incl, az: g.az, fov: g.fov, cx: g.cx, cy: g.cy }); for (const n of ['q', 'incl', 'az', 'fov', 'cx', 'cy']) { s[n] = w[n]; s['_' + n] = 0; } s.roll = g.roll || 0; s._roll = 0; this.path = null; this.idle = 0; own = true; } else { this.drive = null; w.cx = this.lay.cx; w.cy = this.lay.cy; } } else if (!this.drive) { w.cx = this.lay.cx; w.cy = this.lay.cy; }
      if (!own && this.path) { const g = this.path; g.t += dt; const k = ease(clamp(g.t / g.s, 0, 1)); for (const n of ['q', 'incl', 'az', 'fov']) { w[n] = s[n] = mix(g.a[n], g.b[n], k); s['_' + n] = 0; } if (g.t >= g.s) this.path = null; own = true; }
      if (!own) {
        // what the finger threw goes on turning and runs out
        if (!this.held) { const e = Math.exp(-dt * 2.4); w.az += this.spin * (1 - e) / 2.4; w.incl = clamp(w.incl + this.lift * (1 - e) / 2.4, -TOP, TOP); this.spin *= e; this.lift *= e; w.q = clamp(w.q, Math.log(R0), Math.log(R1)); }
        const quiet = clamp((this.idle - 4) / 4, 0, 1) * (this.held || this.reading || this.calm ? 0 : 1); w.az += this.drift * RAD * dt * (this.calm || this.fixed ? 0 : this.reading ? 0.35 : 0.35 + 0.65 * quiet);
        // the slow pull: a weak force towards a point a little nearer than home, that lets go again. Never against a finger or while reading
        const want = this.pull.on && !this.fixed ? quiet * this.pull.k : 0; follow(this, '_pull', want, 3, dt); if (this._pull > 0.002) { const deep = Math.log(this.home.r) - 0.30 + 0.16 * Math.sin(this.t * 0.11); if (Math.abs(w.q - Math.log(this.home.r)) < 0.75) w.q += (deep - w.q) * (1 - Math.exp(-dt * 0.055 * this._pull * 2)); }
        follow(s, 'q', w.q, 0.42, dt); follow(s, 'az', w.az, 0.26, dt); follow(s, 'incl', w.incl, 0.26, dt); follow(s, 'fov', w.fov, 0.6, dt);
      }
      if (dt > 0) { const l = this.last || s; for (const n of ['q', 'incl', 'az', 'fov']) this.vel[n] = clamp((s[n] - l[n]) / dt, -60, 60); this.last = { q: s.q, incl: s.incl, az: s.az, fov: s.fov }; }
      follow(s, 'cx', w.cx, 0.9, dt); follow(s, 'cy', w.cy, 0.9, dt); follow(s, 'yaw', this.look.yaw, 0.10, dt); follow(s, 'pitch', this.look.pitch, 0.10, dt); follow(this, 'far', this.lay.k, 0.9, dt); if (!this.drive || !own) follow(s, 'roll', this.tilt, 0.9, dt); void now; return this.pose();
    }
    pose() { const s = this.s, near = this.trip ? 1 : this.far || this.lay.k; return { r: clamp(Math.exp(s.q) * near, 3.2, 190), incl: clamp(s.incl, -88, 88), az: s.az, yaw: s.yaw, pitch: s.pitch, roll: s.roll || 0, fov: s.fov, cx: s.cx, cy: s.cy }; }
    settle() { Object.assign(this.s, this.w); this.s.roll = this.tilt; for (const k of Object.keys(this.s)) if (k[0] === '_') this.s[k] = 0; this.far = this.lay.k; this.path = this.drive = null; this.trip = null; }
  }
  Cam.VIEWS = VIEWS; Cam.aim = aim; Cam.LIMITS = { R0, R1, TOP }; L.EfaiCam = Cam;
})();
