/* Pagae 4.5 - Efai: how the scene is told. The old book opens by itself, its leaves rise, the first page lets go, thousands follow it into
 * an orbit; afterwards the camera travels slowly through the finished scene, from one shot to the next.
 * 4.8: the first time Efai is opened there is a longer story, first(t): somebody reads, one page after another; the pages begin to turn by themselves, faster and
 * faster; the book loses its weight and drifts; its pages leave it; and in the end the hole draws in all of it, the last thing being the book.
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
  // ---- the first opening ---------------------------------------------------------------------------------------------------------------
  /** how far a value has come whose speed rises from 0 to 1 between a and b (the integral of ease): so the leaves have a place at every moment, not only a pace */
  const run = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return (b - a) * t * t * t * t * (t * (t - 3) + 2.5) + Math.max(0, v - b); };
  /** one page turned by a hand: slowly lifted at its corner, quick over the top, softly laid down. s: 0 .. 1; gives how far it has turned */
  const hand = (s) => { s = clamp(s, 0, 1); const e = s * s * (3 - 2 * s); return mix(e, e * e * (3 - 2 * e), 0.35); };
  /** READ: [begin, end] of each page that is read · WAKE: they turn by themselves · FREE: the first page lets go · FALL: the small pages fall · GONE: the book is over the edge, a flash · END */
  const F = { READ: [[1.9, 3.3], [3.75, 4.95]], WAKE: 5.0, FREE: 7.3, AWAY: 8.7, FALL: 10.9, GONE: 13.7, END: 16.0 }, SOFT = 0.15, H0 = 30.5;
  /** where the leaves are at t. While somebody reads, one leaf turns and the others lie */
  function headAt(t) {
    let h = H0; for (const [a, b] of F.READ) { if (t >= b) h += 1; else if (t > a) { const q = clamp(hand((t - a) / (b - a)), 0.0013, 0.9987); h += 0.5 + SOFT * Math.atanh(2 * q - 1); } }
    return h + 15 * run(F.WAKE, F.WAKE + 3.2, t) - 3 * run(F.FREE + 0.4, F.FREE + 2.4, t) + 17 * run(F.AWAY + 1.2, F.AWAY + 3.0, t);
  }
  /** where hole and book stand (see EfaiPages.stage): measured in the example film, 768 x 1344: the shadow 0.23 of the width at (0.52, 0.24), the book around (0.48, 0.62) */
  const SCENE = { tall: { r: 58, incl: 21, tip: -0.2, fov: 42, cx: 0.5, cy: 0.235, at: [0.47, 0.635], far: 19, size: 3.6, rise: 1.05, yaw: -0.05, roll: 0.22, bow: 2.0 }, wide: { r: 58, incl: 21, tip: -0.2, fov: 44, cx: 0.52, cy: 0.27, at: [0.46, 0.71], far: 20, size: 3.1, rise: 1.0, yaw: -0.05, roll: 0.20, bow: 2.4 } };
  const BIND = Math.floor(headAt(F.FREE)) + 1, TO = Math.floor(headAt(F.GONE - 1.15));
  /** the whole first opening at t. home: the camera of the welcome screen, where it ends */
  function first(t, wide, home) {
    // the picture of the example film: the hole above, all of it, its disk leaning, and the book below; both are in view the whole time
    const G = SCENE[wide ? 'wide' : 'tall'], shot = (fov, cy, incl) => ({ r: G.r, incl, fov, cx: G.cx, cy }); let cam = blend(shot(G.fov - 5, G.cy - 0.03, G.incl + 1.5), shot(G.fov - 1, G.cy, G.incl), ease(0.4, F.FREE, t));
    cam = blend(cam, shot(G.fov + 2, G.cy + 0.035, G.incl - 1.5), ease(F.FREE - 0.6, F.FALL + 1.2, t)); cam = blend(cam, home, ease(F.GONE - 0.5, F.END, t)); cam.roll = G.tip * (1 - ease(F.GONE - 0.5, F.END, t)); cam.az = -0.10 * (1 - ease(0, F.AWAY, t)) + 0.08 * ease(F.AWAY - 1, F.END, t);
    /* first it only drifts, without weight; then it falls, faster and faster */ const s = clamp((t - F.AWAY - 1.2) / (F.GONE - F.AWAY - 1.2), 0, 1), drift = 0.05 * ease(F.AWAY, F.AWAY + 2.4, t), soft = mix(SOFT, 1, ease(F.WAKE - 0.1, F.FREE - 0.5, t));
    return { cam, head: headAt(t), first: t < F.FREE ? 1e9 : BIND, open: ease(0.15, 1.8, t), fill: 0.001 + 0.96 * ease(F.FREE + 0.5, F.FALL + 0.4, t) * (t < F.END ? 1 : 0), pace: mix(0.35, 2.4, ease(F.WAKE, F.FREE, t)),
      tell: { away: drift + (1 - drift) * Math.pow(s, 2.05), fall: clamp((t - F.FALL) / (F.GONE + 0.25 - F.FALL), 0, 1), loose: ease(F.WAKE + 0.9, F.AWAY + 0.4, t), wild: 1, bow: G.bow, soft, to: TO }, /* 1: the hole of the example film; when it has swallowed the book it takes the colours of the reader's theme */ look: 1 - ease(F.GONE - 0.05, F.END - 0.2, t), done: t >= F.END };
  }
  /** the tour: [shot, seconds it takes to get there, seconds it stays, turn around the hole meanwhile] */
  const TOUR = [['all', 7, 13, 0.02], ['pages', 7, 9, 0.03], ['over', 10, 5, 0.05], ['close', 8, 9, 0.45], ['high', 9, 8, 0.5], ['all', 9, 13, 0.1]];

  class Tale {
    constructor() { this.t = -1; this.i = -1; this.k = 0; this.wide = false; this.mode = ''; this.v = { open: 1, fill: 1, pace: 1 }; this.tell = null; this.lag = 1.4; }
    get playing() { return this.mode === 'story' || this.mode === 'first'; }
    /** the first opening. home: the camera where it ends */
    begin(wide, home) { this.mode = 'first'; this.t = 0; this.wide = wide; this.az = home.az || 0; this.home = home; }
    get opening() { return this.mode === 'first'; }
    play(wide, az) { this.mode = 'story'; this.t = 0; this.wide = wide; this.az = az || 0; this.fresh = true; }
    /** the reader takes over, or wants to be at the end: what the story did not show yet comes quickly */
    stop() { if (!this.mode) return; this.mode = ''; this.i = -1; }
    /** bare: there are no pages, so the shots of the book are left out */
    tour(wide, from, bare) { this.mode = 'tour'; this.row = bare ? TOUR.filter((g) => g[0] !== 'pages') : TOUR; this.wide = wide; this.i = 0; this.k = 0; this.from = from; }
    /** one frame. Gives the camera { r, incl, fov, cx, cy, az } or null when it is not told what to do */
    step(dt) {
      const v = this.v; if (!this.playing) { const k = 1 - Math.exp(-dt * this.lag); v.open += (1 - v.open) * k; v.fill += (1 - v.fill) * k; v.pace += (1 - v.pace) * k; if (1 - v.open < 0.002) v.open = 1; if (1 - v.fill < 0.002) v.fill = 1; }
      if (this.mode === 'story') { this.t += dt; const s = at(this.t, this.wide); Object.assign(v, { open: s.open, fill: s.fill, pace: s.pace }); s.cam.az += this.az; if (s.done) this.mode = ''; return s.cam; }
      if (this.mode === 'first') { this.t += dt; const s = this.now = first(this.t, this.wide, this.home); Object.assign(v, { open: s.open, fill: s.fill, pace: s.pace }); s.cam.az += this.az; if (s.done) { this.mode = ''; v.fill = 0.001; v.pace = 1; this.lag = 0.55; } return s.cam; }
      if (this.mode === 'tour') { const g = this.row[this.i]; this.k += dt; const to = shots(this.wide)[g[0]], p = ease(0, g[1], this.k), c = blend(this.from, to, p); c.az = this.from.az + g[3] * ease(0, g[1] + g[2] * 0.6, this.k); if (this.k >= g[1] + g[2]) { this.from = Object.assign({}, c); this.i = (this.i + 1) % this.row.length; this.k = 0; } return c; }
      return null;
    }
  }
  Tale.at = at; Tale.first = first; Tale.SCENE = SCENE; Tale.FIRST = F; Tale.BIND = BIND; Tale.TO = TO; Tale.shots = shots; Tale.TOUR = TOUR; Tale.LONG = LONG; L.EfaiTale = Tale;
})();
