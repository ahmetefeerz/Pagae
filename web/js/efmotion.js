/* Pagae 4.4 - Efai SPACE: looking around by turning the phone.
 *
 * Android gives a quaternion (TYPE_GAME_ROTATION_VECTOR: gyroscope and gravity, no compass, so no jumps next to metal). This part makes a
 * calm look out of it: the turn since the reference attitude, smoothed on the sphere (slerp), without the trembling of a hand (dead
 * zone), and with a soft limit. The reference follows slowly, so a new way of sitting is not a turn of the head. It is a turning of the
 * view only: a phone cannot measure where it is in the room, and nothing here says it does.
 * Nothing is stored or sent. The sensor runs only while the scene can be seen and the reader has switched it on. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), DEG = 180 / Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /** gain: turn of the view for a turn of the phone; limit: degrees; tau: smoothing in seconds; dead: degrees; drift: seconds in which
   *  the reference follows (0 = never) */
  const PROFILES = { natural: { gain: 0.6, limit: 16, tau: 0.10, dead: 0.35, drift: 28 }, cinematic: { gain: 0.34, limit: 9, tau: 0.38, dead: 0.5, drift: 16 }, precise: { gain: 1, limit: 70, tau: 0.045, dead: 0.12, drift: 0 }, reduced: { gain: 0.14, limit: 3, tau: 0.7, dead: 1, drift: 8 } };
  const DEFAULTS = { on: false, profile: 'natural', sense: 1, smooth: 1, invX: false, invY: false };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], conj = (q) => [-q[0], -q[1], -q[2], q[3]], unit = (q) => { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map((v) => v / n); };
  function slerp(a, b, t) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map((v) => -v); d = -d; } if (d > 0.9995) return unit(a.map((v, i) => v + (b[i] - v) * t)); const o = Math.acos(d), s = Math.sin(o), x = Math.sin((1 - t) * o) / s, y = Math.sin(t * o) / s; return a.map((v, i) => v * x + b[i] * y); }
  /** the turn as a vector: axis times angle, in degrees */
  const vec = (q) => { if (q[3] < 0) q = q.map((v) => -v); const s = Math.hypot(q[0], q[1], q[2]); if (s < 1e-9) return [0, 0, 0]; const k = 2 * Math.atan2(s, q[3]) / s * DEG; return [q[0] * k, q[1] * k, q[2] * k]; };
  const soft = (v, m) => m * Math.tanh(v / m);
  /** no step at the edge of the dead zone: beyond it only the rest counts, and far away nothing is lost */
  const calm = (v, d) => { const a = Math.abs(v); return a <= d ? 0 : Math.sign(v) * (a - d * Math.exp(-(a - d) / (3 * d))); };

  class Motion {
    constructor(set) { this.set = Object.assign({}, DEFAULTS, set); this.q = null; this.ref = null; this.yaw = 0; this.pitch = 0; this.k = 0; }
    /** the attitude of this moment is straight ahead */
    recenter() { this.ref = this.q; }
    /** after a pause: the next attitude is the new straight ahead, and the view goes there slowly from where it was */
    wake() { this.q = this.ref = null; this.still = false; this.shift = [this.yaw, this.pitch]; }
    /** q: attitude of the phone [x, y, z, w] or null; turned: 0, 90, 180, 270 = how the screen is turned; dt in seconds.
     *  hold: the look rests (typing, reading, two fingers on the screen): it neither moves nor jumps afterwards */
    step(q, dt, turned, hold) {
      const p = PROFILES[this.set.profile] || PROFILES.natural, on = this.set.on && q && !hold; if (q) { q = unit(q); if (!this.q) { this.q = q; if (!this.ref) this.ref = q; } this.q = slerp(this.q, q, 1 - Math.exp(-dt / Math.max(0.012, p.tau * this.set.smooth))); }
      if (hold && this.q) { this.still = true; } else if (this.still && this.q) { this.still = false; this.shift = [this.yaw, this.pitch]; this.ref = this.q; }
      if (on && this.q) {
        if (p.drift) this.ref = slerp(this.ref, this.q, 1 - Math.exp(-dt / p.drift)); let [x, y] = vec(mul(conj(this.ref), this.q)); if (turned === 90) [x, y] = [y, -x]; else if (turned === 270) [x, y] = [-y, x]; else if (turned === 180) [x, y] = [-x, -y];
        const g = p.gain * this.set.sense; let yaw = -soft(calm(y, p.dead) * g, p.limit) * (this.set.invX ? -1 : 1), pitch = soft(calm(x, p.dead) * g, p.limit) * (this.set.invY ? -1 : 1);
        // what was seen when the look was let go fades out slowly instead of jumping
        if (this.shift) { const e = Math.exp(-dt / 1.6); this.shift = [this.shift[0] * e, this.shift[1] * e]; if (Math.hypot(...this.shift) < 0.02) this.shift = null; else { yaw += this.shift[0]; pitch += this.shift[1]; } } this.yaw = clamp(yaw, -88, 88); this.pitch = clamp(pitch, -80, 80);
      } else if (!hold && !this.set.keep) { const e = Math.exp(-dt / 0.9); this.yaw *= e; this.pitch *= e; }
      return this;
    }
  }
  Motion.PROFILES = PROFILES; Motion.DEFAULTS = DEFAULTS; Motion.math = { mul, conj, slerp, vec, unit }; L.EfaiMotion = Motion;

  // ---- the phone -----------------------------------------------------------------------------------------------------------------
  const N = () => window.PagaeNative || window.LumenNative || null; let runs = false;
  Motion.phone = {
    has() { try { const n = N(); return !!(n && n.motionHas && n.motionHas()); } catch (e) { return false; } },
    start() { if (runs) return true; try { runs = !!N().motionStart(); } catch (e) { runs = false; } return runs; },
    stop() { if (!runs) return; runs = false; try { N().motionStop(); } catch (e) { /* the page is going away */ } },
    /** [x, y, z, w] or null; one small string for each frame, no events in between */
    read() { if (!runs) return null; try { const s = N().motionRead(); if (!s) return null; const v = s.split(',').map(Number); return v.length >= 4 && v.every(Number.isFinite) ? v.slice(0, 4) : null; } catch (e) { return null; } },
    get on() { return runs; },
  };
})();
