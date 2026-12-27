/* Pagae 4.0 - motion of a .pagae page as a pure function: pose(page, object, time, taps). The player, the pictures, the PDF still and the
 * video export all ask here, so what is exported is what was seen. Nothing in this file touches the screen. */
(() => {
  'use strict';
  const P = window.Lumen.pgd, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, RAD = Math.PI / 180;

  // ---- easing --------------------------------------------------------------------------------------------------------------------
  function bezier([x1, y1, x2, y2]) {
    const f = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t; x1 = clamp(x1); x2 = clamp(x2);
    return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 24; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; } return f(y1, y2, t); };
  }
  const bounce = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  const EASES = { linear: (x) => x, in: (x) => x * x * x, out: (x) => 1 - (1 - x) ** 3, inout: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), back: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2, bounce, elastic: (x) => (x === 0 || x === 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI) / 3) + 1) };
  const cache = new Map();
  function ease(e, x) { if (Array.isArray(e)) { const k = e.join(); if (!cache.has(k)) cache.set(k, bezier(e)); return cache.get(k)(x); } return (EASES[e] || EASES.out)(x); }

  // ---- when a track runs ------------------------------------------------------------------------------------------------------------
  const whole = (t) => (t.rep >= 1000 ? Infinity : t.dur * (t.rep || 1));
  /** what one letter-by-letter track needs on top of its own length does not change its timing: the parts share t.dur */
  function schedule(page) {
    if (page._sch && page._sch.of === page.tracks && page._sch.n === page.tracks.length) return page._sch;
    const S = { of: page.tracks, n: page.tracks.length, at: new Map(), wait: new Map(), end: 0, by: new Map() }, byId = new Map(page.tracks.map((t) => [t.id, t]));
    // "tap", "media" and "near" tracks have their own clock, started by an event; what follows them (with, after) shares that clock
    const place = (t, i, seen) => {
      if (S.at.has(t.id)) return; if (seen.has(t.id)) { S.at.set(t.id, t.delay); return; } seen.add(t.id); let base = 0, root = '';
      if (t.on === 'with' || t.on === 'after') { const r = byId.get(t.ref) || page.tracks[i - 1]; if (r && r !== t) { place(r, page.tracks.indexOf(r), seen); base = S.at.get(r.id) + (t.on === 'after' ? (whole(r) === Infinity ? r.dur : whole(r)) : 0); root = S.wait.get(r.id) || ''; } }
      else if (t.on !== 'page') root = t.id;
      S.at.set(t.id, base + t.delay); if (root) S.wait.set(t.id, root); else S.end = Math.max(S.end, base + t.delay + (whole(t) === Infinity ? t.dur : whole(t)));
    };
    page.tracks.forEach((t, i) => place(t, i, new Set())); for (const t of page.tracks) (S.by.get(t.to) || S.by.set(t.to, []).get(t.to)).push(t);
    Object.defineProperty(page, '_sch', { value: S, configurable: true, writable: true, enumerable: false }); return S;
  }
  const touch = (page) => { if (page._sch) page._sch = { n: -1 }; };
  /** the length of the page's own timeline in seconds */
  const length = (page) => Math.max(page.dur || 0, schedule(page).end);
  /** the page time at which every entrance has ended and no exit has begun: the still picture */
  function stillTime(page) { const S = schedule(page); let end = 0; for (const t of page.tracks) if (!S.wait.has(t.id) && !(t.p && t.p.out)) end = Math.max(end, S.at.get(t.id) + (whole(t) === Infinity ? 0 : whole(t))); return end; }

  /** progress of a track: { raw 0..1 of this round, on: it is running, before, after } */
  function progress(page, t, time, ev) {
    const S = schedule(page), root = S.wait.get(t.id); let local; if (root) { const t0 = ev && ev[root]; if (t0 === undefined) return { x: 0, before: true }; local = (ev.now !== undefined ? ev.now : time) - t0 - S.at.get(t.id); } else local = time - S.at.get(t.id);
    if (local < 0) return { x: 0, before: true }; const all = whole(t); if (local >= all) return { x: t.yoyo && (t.rep || 1) % 2 === 0 ? 0 : 1, after: true, t: local };
    const k = local / t.dur, i = Math.floor(k); let x = k - i; if (t.yoyo && i % 2) x = 1 - x; return { x, on: true, t: local };
  }

  // ---- what the kinds do -------------------------------------------------------------------------------------------------------------
  const DIR = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  const LOOP = new Set(['pulse', 'shake', 'float', 'spin', 'glow', 'path', 'keys', 'morph', 'count']);   // these do not hide the object before they start
  function keyed(keys, x) {
    let i = 0; while (i < keys.length - 1 && keys[i + 1].t <= x) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], span = b.t - a.t, k = span > 0 ? ease(b.e || 'inout', clamp((x - a.t) / span)) : 1, out = {};
    const val = (n, d) => { let from = d, to = d, seen = false; for (let j = i; j >= 0; j--) if (keys[j][n] !== undefined) { from = keys[j][n]; seen = true; break; } to = b[n] !== undefined ? b[n] : from; if (!seen && b[n] === undefined) return undefined; return mix(from, to, k); };
    out.x = val('x', 0); out.y = val('y', 0); out.s = val('s', 1); out.r = val('r', 0); out.rx = val('rx', 0); out.ry = val('ry', 0); out.o = val('o', 1); return out;
  }
  /** a point on a smooth line through pts [x,y,…], by its length; also its direction */
  function along(pts, k) {
    const n = pts.length >> 1, q = []; const pt = (i) => { i = clamp(i, 0, n - 1); return [pts[2 * i], pts[2 * i + 1]]; };
    for (let i = 0; i < n - 1; i++) { const [a, b, c, d] = [pt(i - 1), pt(i), pt(i + 1), pt(i + 2)]; for (let s = 0; s < 12; s++) { const t = s / 12, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); q.push([f(0), f(1)]); } } q.push(pt(n - 1));
    let len = 0; const L0 = [0]; for (let i = 1; i < q.length; i++) { len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); L0.push(len); } const want = k * len; let i = 1; while (i < q.length - 1 && L0[i] < want) i++;
    const u = (want - L0[i - 1]) / Math.max(1e-6, L0[i] - L0[i - 1]), a = q[i - 1], b = q[i]; return { x: mix(a[0], b[0], u), y: mix(a[1], b[1], u), r: Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD };
  }
  const flat = () => ({ o: 1, x: 0, y: 0, s: 1, r: 0, rx: 0, ry: 0, glow: 0, vis: true });

  /** the state of [obj]: { vis, o, x, y, s, r, rx, ry, glow, clip: [t,r,b,l]?, text: { by, eff, k(i, n) }?, shape: { to, k }?, num? } */
  function pose(page, o, time, ev) {
    const S = schedule(page), list = S.by.get(o.id), r = flat(); r.vis = !o.hidden; if (ev && ev.show && o.id in ev.show) r.vis = ev.show[o.id]; if (!list) return r;
    // of several entrances and exits on one object, the last that has begun decides; before the first one an entrance hides it
    let begun = false; const gates = list.filter((t) => !LOOP.has(t.kind)).map((t) => ({ t, q: progress(page, t, time, ev) }));
    for (const g of gates) if (!g.q.before) begun = true;
    if (!begun && gates.length) { const first = gates.slice().sort((a, b) => (S.wait.has(a.t.id) - S.wait.has(b.t.id)) || S.at.get(a.t.id) - S.at.get(b.t.id))[0]; if (!(first.t.p && first.t.p.out)) { r.vis = false; r.o = 0; } }
    const last = gates.filter((g) => !g.q.before).sort((a, b) => a.q.t - b.q.t)[0];
    for (const t of list) {
      const q = progress(page, t, time, ev), p = t.p || {}, w = o.w, h = o.h; if (q.before && !(t.kind === 'keys' && !S.wait.has(t.id))) continue;
      const e = t.keys && t.kind === 'keys' ? q.x : ease(t.ease || (LOOP.has(t.kind) ? 'inout' : 'out'), q.x);
      if (!LOOP.has(t.kind)) { if (!last || last.t !== t) { continue; } if (q.after) { if (p.out) { r.vis = false; r.o = 0; } continue; } }
      const k = p.out ? 1 - e : e, d = DIR[p.dir || (t.kind === 'reveal' ? 'r' : 'u')];
      switch (t.kind) {
        case 'fade': r.o *= clamp(k); if (p.dist) { r.x -= d[0] * p.dist * (1 - k); r.y -= d[1] * p.dist * (1 - k); } break;
        case 'slide': { const D = p.dist !== undefined ? p.dist : Math.max(w, h, 160); r.x -= d[0] * D * (1 - k); r.y -= d[1] * D * (1 - k); r.o *= clamp(k * 2.5); break; }
        case 'scale': r.s *= Math.max(0, mix(p.s !== undefined ? p.s : 0, 1, k)); r.o *= clamp(k * 3); break;
        case 'zoom': r.s *= Math.max(0, mix(p.s !== undefined ? p.s : 2.4, 1, k)); r.o *= clamp(k * 1.4); break;
        case 'rotate': r.r += (p.deg !== undefined ? p.deg : -180) * (1 - k); r.s *= mix(0.4, 1, k); r.o *= clamp(k * 2); break;
        case 'turn3d': { const g = (p.deg !== undefined ? p.deg : 90) * (1 - k); if (p.axis === 'x') r.rx += g; else r.ry += g; r.o *= clamp(k * 2.5); break; }
        case 'reveal': { const c = clamp(1 - k), i = { l: [0, 0, 0, c], r: [0, c, 0, 0], u: [c, 0, 0, 0], d: [0, 0, c, 0] }[p.dir || 'r']; r.clip = i; break; }
        case 'type': case 'stagger': { const by = p.by || (t.kind === 'type' ? 'char' : 'word'), over = t.kind === 'type' ? 1 : 4, x = p.out ? 1 - q.x : q.x, es = t.ease; r.text = { by, eff: t.kind === 'type' ? 'cut' : p.eff || 'slide', x, k: (i, n) => { const span = 1 / (n - 1 + over || 1), u = clamp((x - i * span) / (span * over)); return t.kind === 'type' ? (x * n > i ? 1 : 0) : ease(es || 'out', u); } }; break; }
        case 'pulse': r.s *= 1 + (p.s !== undefined ? p.s - 1 : 0.08) * Math.sin(q.x * Math.PI); break;
        case 'shake': if (q.on) r[p.axis || 'x'] += (p.amp || 8) * Math.sin(q.x * Math.PI * 8) * (1 - q.x); break;
        case 'float': if (q.on) r[p.axis || 'y'] += (p.amp || 8) * Math.sin(q.x * 2 * Math.PI); break;
        case 'spin': r.r += (p.deg !== undefined ? p.deg : 360) * (t.ease ? e : q.x); break;
        case 'glow': r.glow = Math.max(r.glow, (p.amp || 14) * Math.sin(q.x * Math.PI)); r.gc = p.c; break;
        case 'path': { const a = along(p.pts, e); r.x += a.x; r.y += a.y; if (p.turn) r.r += a.r; break; }
        case 'morph': r.shape = { to: p.shape || 'oval', k: e }; break;
        case 'count': r.num = { v: mix(p.from || 0, p.val !== undefined ? p.val : 100, e), dec: p.dec || 0, pre: p.pre || '', post: p.post || '' }; break;
        case 'keys': { const a = keyed(t.keys, q.x); if (a.x) r.x += a.x; if (a.y) r.y += a.y; if (a.s !== undefined) r.s *= a.s; if (a.r) r.r += a.r; if (a.rx) r.rx += a.rx; if (a.ry) r.ry += a.ry; if (a.o !== undefined) r.o *= clamp(a.o); break; }
      }
    }
    if (r.o <= 0.002 && !(ev && ev.edit)) r.vis = false; return r;
  }
  /** the camera of the page: { x, y, s, r } - x and y move the view, so things move the other way */
  function camera(page, time, ev) { const list = schedule(page).by.get('@cam'), c = { x: 0, y: 0, s: 1, r: 0 }; if (list) for (const t of list) if (t.keys) { const q = progress(page, t, time, ev), a = keyed(t.keys, q.x); if (a.x) c.x += a.x; if (a.y) c.y += a.y; if (a.s !== undefined) c.s *= a.s; if (a.r) c.r += a.r; } return c; }
  /** does anything on the page move at this time (so frames are needed)? */
  function moving(page, time, ev) { const S = schedule(page); if (page.objs.some((o) => (o.type === 'fx' && o.speed) || (o.type === 'model' && o.spin) || (o.type === 'gallery' && (o.items || []).length > 1))) return true; for (const t of page.tracks) { const root = S.wait.get(t.id); if (root) { const t0 = ev && ev[root]; if (t0 !== undefined && (ev.now - t0 - S.at.get(t.id)) < whole(t)) return true; } else if (time < S.at.get(t.id) + whole(t)) return true; } return false; }

  // ---- shapes as outlines, so that one can become another ---------------------------------------------------------------------------------
  function outline(shape, pts) {   // points in 0..1
    const poly = (n, r0, a0 = -90, r1) => { const out = []; const m = r1 ? n * 2 : n; for (let i = 0; i < m; i++) { const a = (a0 + 360 * i / m) * RAD, r = r1 && i % 2 ? r1 : r0; out.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]); } return out; };
    switch (shape) {
      case 'oval': return poly(64, 0.5); case 'tri': return [[0.5, 0], [1, 1], [0, 1]]; case 'star': return poly(5, 0.5, -90, 0.21); case 'hex': return poly(6, 0.5, 0);
      case 'arrow': return [[0, 0.3], [0.6, 0.3], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.7], [0, 0.7]]; case 'line': return [[0, 0.5], [1, 0.5]];
      case 'heart': { const o = []; for (let i = 0; i < 64; i++) { const a = i / 64 * 2 * Math.PI, x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); o.push([0.5 + x / 32, 0.44 - y / 29]); } return o; }
      case 'bubble': return [[0, 0], [1, 0], [1, 0.78], [0.45, 0.78], [0.2, 1], [0.24, 0.78], [0, 0.78]]; case 'poly': { const o = []; for (let i = 0; i + 1 < (pts || []).length; i += 2) o.push([pts[i], pts[i + 1]]); return o.length > 1 ? o : [[0, 0], [1, 1]]; }
      default: return [[0, 0], [1, 0], [1, 1], [0, 1]];
    }
  }
  /** [n] points at equal distances along a closed outline, starting at the point nearest the top middle */
  function sample(poly, n) { const m = poly.length, seg = []; let len = 0; for (let i = 0; i < m; i++) { const a = poly[i], b = poly[(i + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(d); len += d; } const out = []; let i = 0, acc = 0; for (let k = 0; k < n; k++) { const want = len * k / n; while (acc + seg[i] < want && i < m - 1) acc += seg[i++]; const u = seg[i] ? (want - acc) / seg[i] : 0, a = poly[i], b = poly[(i + 1) % m]; out.push([mix(a[0], b[0], u), mix(a[1], b[1], u)]); } let s = 0; for (let k = 1; k < n; k++) if (Math.hypot(out[k][0] - 0.5, out[k][1]) < Math.hypot(out[s][0] - 0.5, out[s][1])) s = k; return out.slice(s).concat(out.slice(0, s)); }
  const morph = (a, b, k) => { const n = 96, p = sample(a, n), q = sample(b, n); return p.map((v, i) => [mix(v[0], q[i][0], k), mix(v[1], q[i][1], k)]); };

  // ---- page transitions: how the leaving (a) and the arriving (b) page look at k 0..1 ----------------------------------------------------
  function transition(tr, k, back) {
    const e = ease('inout', k), sg = back ? -1 : 1, d = DIR[tr.dir || 'l'], one = (o) => Object.assign({ o: 1, x: 0, y: 0, s: 1, ry: 0 }, o);
    switch (tr.type) {   // x and y in page widths / heights
      case 'fade': return { a: one({ o: 1 - e }), b: one({ o: e }) };
      case 'zoom': return { a: one({ o: 1 - e, s: 1 + 0.6 * e * sg }), b: one({ o: e, s: 1 - 0.35 * (1 - e) * sg }) };
      case 'flip': return { a: one({ ry: -180 * e * sg, o: e < 0.5 ? 1 : 0 }), b: one({ ry: 180 * (1 - e) * sg, o: e < 0.5 ? 0 : 1 }) };
      case 'parallax': return { a: one({ x: d[0] * 0.35 * e * sg, y: d[1] * 0.35 * e * sg, o: 1 - 0.5 * e }), b: one({ x: -d[0] * (1 - e) * sg, y: -d[1] * (1 - e) * sg }), depth: 1 - e };
      case 'morph': return { a: one({ o: 1 - e }), b: one({ o: 1 }), morph: e };
      case 'custom': { const q = keyed(tr.keys, back ? 1 - k : k); return { a: one({ o: 1 - e }), b: one({ o: q.o === undefined ? 1 : q.o, px: q.x || 0, py: q.y || 0, s: q.s === undefined ? 1 : q.s, ry: q.ry || 0, r: q.r || 0 }) }; }
      default: return { a: one({ x: d[0] * e * sg, y: d[1] * e * sg }), b: one({ x: -d[0] * (1 - e) * sg, y: -d[1] * (1 - e) * sg }) };
    }
  }
  P.anim = { ease, schedule, touch, length, stillTime, progress, pose, camera, moving, outline, morph, along, transition, keyed, whole, clamp, mix, LOOP };
})();
