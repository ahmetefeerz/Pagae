/* Pagae 5.0 - Cosmic Collection: the way from one black hole to another. Only numbers, no drawing: efaisky.js lays them over the camera, the light and the pages.
 *
 *   lean   the camera begins to lean in while the next scene is still being built. Nobody looks at a loading sign
 *   dive   it falls towards the hole and the light goes down. In the darkest moment (never quite black) the scenes change places
 *   rise   the camera comes out far away from the next hole, a little turned, and swings into its orbit while the light returns
 * The light only ever goes down and comes back up once, so there is no flash. skip() jumps to the end of what can be left out. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, clamp = (v) => Math.max(0, Math.min(1, v));
  const TIME = { lean: 1.4, dive: 0.85, rise: 1.9 }, DARK = 0.06;
  class Travel {
    constructor(side) { this.side = side || 1; this.phase = 'lean'; this.k = 0; this.u = 0; this.quick = false; this.wake = null; }
    /** the next scene is built. Resolves when it is dark enough to change */
    ready() { return new Promise((res) => { this.wake = res; if (this.quick) { this.k = 1; this._dark(); } else if (this.phase === 'lean') { this.phase = 'dive'; this.from = this.k; this.t = 0; } }); }
    _dark() { this.phase = 'dark'; const f = this.wake; this.wake = null; if (f) f(); }
    /** the new scene stands */
    arrive() { this.phase = 'rise'; this.k = 0; this.u = this.quick ? 1 : 0; }
    skip() { this.quick = true; if (this.phase === 'rise') this.u = 1; else if (this.wake) { this.k = 1; this._dark(); } }
    get done() { return this.phase === 'rise' && this.u >= 1; }
    step(dt) {
      if (this.phase === 'lean') this.k += (0.20 - this.k) * (1 - Math.exp(-dt * 3 / TIME.lean));
      else if (this.phase === 'dive') { this.t += dt / TIME.dive; this.k = this.from + (1 - this.from) * clamp(this.t) ** 2; if (this.t >= 1) this._dark(); }
      else if (this.phase === 'rise') this.u = Math.min(1, this.u + dt / TIME.rise);
      return this.v;
    }
    /** near: factor of the distance · wide: degrees more of the lens · light: factor of the light · roll, az: radians · wind, pull: of dust and pages */
    get v() {
      if (this.phase !== 'rise') { const k = this.k, d = sm((k - 0.12) / 0.88); return { near: Math.exp(-1.05 * k * k - 0.10 * k), wide: 24 * k * k, light: 1 - (1 - DARK) * d, roll: 0.30 * this.side * k * k, az: 0.35 * this.side * k * k, wind: 3 * k, pull: k }; }
      const e = 1 - (1 - (1 - this.u) ** 3), l = 1 - sm(this.u / 0.62); return { near: Math.exp(0.85 * e), wide: -5 * e, light: 1 - (1 - DARK) * l, roll: -0.35 * this.side * e, az: -0.9 * this.side * e, wind: 2 * e, pull: 0.5 * e };
    }
  }
  Travel.TIME = TIME; Travel.DARK = DARK; L.EfaiTravel = Travel;
})();
