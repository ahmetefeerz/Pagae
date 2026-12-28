/* Pagae 4.5 - Efai: how the scene is told. The old book opens by itself, its leaves rise, the first page lets go, thousands follow it into
 * an orbit; afterwards the camera travels slowly through the finished scene, from one shot to the next.
 * Only numbers, no drawing and no page here: at(t) gives the whole story as a function of its time, so it can be stopped, skipped and tested. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), RAD = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
  const LONG = 13.5;
  /** the picture in which hole and book stand together (EfaiPages.STAGE), and the same direction through a longer lens with the book at (x, y) */
  function shots(wide) {
    const W = L.EfaiPages.STAGE[wide ? 'wide' : 'tall'], all = { r: W.r, incl: W.incl, fov: W.fov, cx: W.cx, cy: W.cy }, near = (fov, x, y) => { const z = Math.tan(W.fov * RAD / 2) / Math.tan(fov * RAD / 2); return { r: W.r, incl: W.incl, fov, cx: x - (W.at[0] - W.cx) * z, cy: y - (W.at[1] - W.cy) * z }; };
    return { all, book: near(wide ? 24 : 25, 0.5, wide ? 0.56 : 0.52), pages: near(wide ? 28 : 29, wide ? 0.36 : 0.46, wide ? 0.80 : 0.74), over: { r: 37, incl: 9, fov: 48, cx: 0.5, cy: wide ? 0.46 : 0.40 }, close: { r: 21, incl: 7, fov: 50, cx: 0.5, cy: wide ? 0.48 : 0.42 }, high: { r: 52, incl: 34, fov: 44, cx: 0.5, cy: wide ? 0.46 : 0.40 } };
  }
  const blend = (a, b, k) => { const o = {}; for (const n of ['incl', 'fov', 'cx', 'cy']) o[n] = mix(a[n], b[n], k); o.r = Math.exp(mix(Math.log(a.r), Math.log(b.r), k)); return o; };
  /** the story at t seconds: camera, how far the book is open, how many pages circle, how fast leaves rise */
  function at(t, wide) {
    const S = shots(wide), cam = blend(S.book, S.all, ease(4.2, 11.8, t)); cam.az = -0.13 * (1 - ease(0, 12, t)); return { cam, open: ease(1.1, 4.4, t), fill: ease(6.0, LONG, t) * 0.999 + 0.001, pace: mix(0.2, 1, ease(2.6, 4.6, t)) + 1.5 * ease(4.4, 6.5, t) * (1 - ease(9.5, LONG, t)), done: t >= LONG };
  }
  /** the tour: [shot, seconds it takes to get there, seconds it stays, turn around the hole meanwhile] */
  const TOUR = [['all', 7, 13, 0.02], ['pages', 7, 9, 0.03], ['over', 10, 5, 0.05], ['close', 8, 9, 0.45], ['high', 9, 8, 0.5], ['all', 9, 13, 0.1]];

  class Tale {
    constructor() { this.t = -1; this.i = -1; this.k = 0; this.wide = false; this.mode = ''; this.v = { open: 1, fill: 1, pace: 1 }; }
    get playing() { return this.mode === 'story'; }
    play(wide, az) { this.mode = 'story'; this.t = 0; this.wide = wide; this.az = az || 0; this.fresh = true; }
    /** the reader takes over, or wants to be at the end: what the story did not show yet comes quickly */
    stop() { if (!this.mode) return; this.mode = ''; this.i = -1; }
    tour(wide, from) { this.mode = 'tour'; this.wide = wide; this.i = 0; this.k = 0; this.from = from; }
    /** one frame. Gives the camera { r, incl, fov, cx, cy, az } or null when it is not told what to do */
    step(dt) {
      const v = this.v; if (this.mode !== 'story') { const k = 1 - Math.exp(-dt * 1.4); v.open += (1 - v.open) * k; v.fill += (1 - v.fill) * k; v.pace += (1 - v.pace) * k; if (1 - v.open < 0.002) v.open = 1; if (1 - v.fill < 0.002) v.fill = 1; }
      if (this.mode === 'story') { this.t += dt; const s = at(this.t, this.wide); Object.assign(v, { open: s.open, fill: s.fill, pace: s.pace }); s.cam.az += this.az; if (s.done) this.mode = ''; return s.cam; }
      if (this.mode === 'tour') { const g = TOUR[this.i]; this.k += dt; const to = shots(this.wide)[g[0]], p = ease(0, g[1], this.k), c = blend(this.from, to, p); c.az = this.from.az + g[3] * ease(0, g[1] + g[2] * 0.6, this.k); if (this.k >= g[1] + g[2]) { this.from = Object.assign({}, c); this.i = (this.i + 1) % TOUR.length; this.k = 0; } return c; }
      return null;
    }
  }
  Tale.at = at; Tale.shots = shots; Tale.TOUR = TOUR; Tale.LONG = LONG; L.EfaiTale = Tale;
})();
