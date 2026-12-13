/* Lumen core math: 4x4 helpers (row-major, like the desktop numpy code), BookCamera,
 * page-stack geometry, curl parameters/separation and the CurlController.
 * Direct JavaScript ports of the desktop modules (book_camera.py, page_stack_geometry.py,
 * curl_params.py, page_separation.py, curl_controller.py, graphics_quality.py). */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  /** JSZip (97 KB) is only needed for EPUB, CBZ, Office files, backups and image export: loaded the first time one asks */
  let zipP = null;
  L.zip = () => window.JSZip ? Promise.resolve(window.JSZip) : (zipP = zipP || new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('vendor/jszip.min.js', document.baseURI).href; s.onload = () => res(window.JSZip); s.onerror = () => { zipP = null; rej(new Error('Could not load JSZip')); }; document.head.appendChild(s); }));

  // ---- 4x4 (row-major, Float64) ----------------------------------------------------------
  const M4 = {
    identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; },
    mul(a, b) {
      const o = new Array(16).fill(0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        let s = 0; for (let k = 0; k < 4; k++) s += a[i*4+k] * b[k*4+j]; o[i*4+j] = s;
      }
      return o;
    },
    translation(x, y, z = 0) { return [1,0,0,x, 0,1,0,y, 0,0,1,z, 0,0,0,1]; },
    scale(sx, sy, sz = 1) { return [sx,0,0,0, 0,sy,0,0, 0,0,sz,0, 0,0,0,1]; },
    ortho(l, r, b, t, n = -1, f = 1) {
      return [2/(r-l),0,0,-(r+l)/(r-l), 0,2/(t-b),0,-(t+b)/(t-b), 0,0,-2/(f-n),-(f+n)/(f-n), 0,0,0,1];
    },
    /** column-major Float32Array for gl.uniformMatrix4fv */
    gl(m) {
      const o = new Float32Array(16);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j*4+i] = m[i*4+j];
      return o;
    },
  };
  L.M4 = M4;

  function inv3(m) { // m: 9 row-major
    const [a,b,c,d,e,f,g,h,i] = m;
    const A = e*i - f*h, B = -(d*i - f*g), C = d*h - e*g;
    const det = a*A + b*B + c*C;
    const id = 1 / det;
    return [A*id, -(b*i - c*h)*id, (b*f - c*e)*id,
            B*id, (a*i - c*g)*id, -(a*f - c*d)*id,
            C*id, -(a*h - b*g)*id, (a*e - b*d)*id];
  }

  // ---- BookCamera -----------------------------------------------------------------------
  class BookCamera {
    constructor() { this.pitch = 11; this.distance = 2.1; this.m = M4.identity(); this.plane = null; this.inv = null; this.vw = 1; this.vh = 1; this.key = ''; this.zoom = 1; this.tx = 0; this.ty = 0; }
    update(vw, vh, ref) {
      const key = [vw, vh, ref.join(','), this.zoom, this.tx, this.ty].join('|');
      if (key === this.key) return this.m;
      this.key = key; this.vw = Math.max(vw, 1); this.vh = Math.max(vh, 1);
      const cx = vw * 0.5, cy = vh * 0.5, pitch = this.pitch * Math.PI / 180;
      const cp = Math.cos(pitch), sp = Math.sin(pitch), dist = Math.max(this.distance, 0.2) * vh;
      const raw = (x, y, z) => { const xr = x - cx, yr = (y - cy) * cp - z * sp, zr = (y - cy) * sp + z * cp, w = dist - zr; return [xr * dist / w, yr * dist / w]; };
      const [rx, ry, rw, rh] = ref;
      const pts = [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]].map(p => raw(p[0], p[1], 0));
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const pw = Math.max(...xs) - Math.min(...xs), ph = Math.max(...ys) - Math.min(...ys);
      const kx = rw / Math.max(pw, 1e-6), ky = rh / Math.max(ph, 1e-6);
      const ox = (rx + rw * 0.5) - ((Math.min(...xs) + Math.max(...xs)) * 0.5) * kx;
      const oy = (ry + rh * 0.5) - ((Math.min(...ys) + Math.max(...ys)) * 0.5) * ky;
      const wrow = [0, -sp, -cp, dist + cy * sp];
      const xrow = [1, 0, 0, -cx], yrow = [0, cp, -sp, -cy * cp];
      const px = xrow.map((v, i) => kx * dist * v + ox * wrow[i]);
      const py = yrow.map((v, i) => ky * dist * v + oy * wrow[i]);
      const m = new Array(16).fill(0);
      for (let i = 0; i < 4; i++) { m[i] = (2 / vw) * px[i] - wrow[i]; m[4+i] = wrow[i] - (2 / vh) * py[i]; m[8+i] = 0; m[12+i] = wrow[i]; }
      if (this.zoom !== 1 || this.tx || this.ty) { // user zoom/pan: a post-transform in clip space (x' = s*x + tx*w)
        const z = this.zoom;
        for (let i = 0; i < 4; i++) { const x = m[i], y = m[4 + i], w = m[12 + i]; m[i] = z * x + this.tx * w; m[4 + i] = z * y + this.ty * w; }
      }
      this.m = m;
      this.plane = [m[0], m[1], m[3], m[4], m[5], m[7], m[12], m[13], m[15]];
      this.inv = inv3(this.plane);
      return m;
    }
    project(x, y) {
      const p = this.plane, cx = p[0]*x + p[1]*y + p[2], cy = p[3]*x + p[4]*y + p[5], w = p[6]*x + p[7]*y + p[8];
      return [(cx / w + 1) * 0.5 * this.vw, (1 - cy / w) * 0.5 * this.vh];
    }
    unproject(px, py) {
      const n = [2 * px / this.vw - 1, 1 - 2 * py / this.vh, 1], i = this.inv;
      const x = i[0]*n[0] + i[1]*n[1] + i[2]*n[2], y = i[3]*n[0] + i[4]*n[1] + i[5]*n[2], w = i[6]*n[0] + i[7]*n[1] + i[8]*n[2];
      return [x / w, y / w];
    }
  }
  L.BookCamera = BookCamera;

  // ---- Graphics quality (graphics_quality.py) --------------------------------------------
  const PI = Math.PI;
  const PROFILES = {
    low: { mesh_u: 48, mesh_v: 32, min_radius: 0.10, max_radius: 0.40, ambient: 0.70, diffuse: 0.30, specular: 0.05, fresnel: 0.0,
      shadow: 0.35, snap: 0.30, complete: 0.34, smoothing: 0.0, dynamic_radius: false, velocity_radius: false, critically_damped: false,
      tip: 1.0, lift_scale: 0.36, grain: 0.0, self_shadow: false, advanced_shadow: false },
    normal: { mesh_u: 80, mesh_v: 64, min_radius: 0.075, max_radius: 0.40, ambient: 0.60, diffuse: 0.40, specular: 0.10, fresnel: 0.08,
      shadow: 0.50, snap: 0.35, complete: 0.40, smoothing: 0.010, dynamic_radius: true, velocity_radius: false, critically_damped: false,
      tip: 1.0, lift_scale: 0.58, grain: 0.007, self_shadow: false, advanced_shadow: true },
    high: { mesh_u: 128, mesh_v: 112, min_radius: 0.045, max_radius: 0.45, ambient: 0.50, diffuse: 0.50, specular: 0.16, fresnel: 0.12,
      shadow: 0.62, snap: 0.40, complete: 0.46, smoothing: 0.007, dynamic_radius: true, velocity_radius: true, critically_damped: true,
      tip: 0.70, lift_scale: 0.75, grain: 0.012, self_shadow: true, advanced_shadow: true },
  };
  L.PROFILES = PROFILES;
  L.QUALITIES = ['low', 'normal', 'high'];

  const smooth = (a, b, x) => { if (a === b) return x < a ? 0 : 1; const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  L.smoothstep = smooth;

  // ---- Page stack geometry (page_stack_geometry.py) ---------------------------------------
  const SPREAD = 1.42, DEPTH = 0.90, MIN_FRACTION = 0.045, ROLL = 0.42, ROLL_W = 0.04, CORNER_R = 0.022;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const hash1 = (i, seed) => { const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };
  const Stack = {
    thickness(progress, pageCount, pageH) {
      const p = clamp(progress, 0, 1);
      const bulk = 0.62 + 0.38 * Math.min(1, Math.sqrt(Math.max(pageCount, 1) / 200));
      const full = 0.105 * pageH * bulk;
      const side = (r) => full * (MIN_FRACTION + (1 - MIN_FRACTION) * Math.pow(r, 0.85));
      return { left: side(p), right: side(1 - p) };
    },
    sheetCount: (t) => Math.min(Math.max(Math.round(t / 2.6), 4), 120),
    edgeHeight(pageH, bend, v, aspect) {
      const d = aspect, sag = 2 * v - 1;
      let h = bend * ((1 - Math.exp(-d / 0.07)) - 0.9 * d * d) - 0.5 * bend * 0.08 * sag * sag;
      h = h - bend * ROLL * (1 + Math.exp(-v / ROLL_W) + Math.exp(-(1 - v) / ROLL_W));
      return h * pageH;
    },
    cornerInset(dist, radius) { const d = clamp(dist, 0, radius); return radius - Math.sqrt(Math.max(radius * radius - (radius - d) ** 2, 0)); },
    wobble(coord, t, hs, seed, amp) {
      const slow = Math.sin(coord * 2 * PI * 1.15 + seed * 0.7) + 0.5 * Math.sin(coord * 2 * PI * 2.6 + seed * 1.9);
      return amp * ((0.30 + 0.70 * t) * slow + 0.5 * (hs - 0.5));  // amp is relative to the sheet pitch, so neighbouring sheets never cross
    },
    /** how far a sheet at depth t (0 top .. 1 bottom) sticks out: the edge of an open book is a slope, not a wall - the lower
     *  sheets reach further, the slope is a little rounded, and the sheets sit in small bundles (the sewn sections) */
    slope(t, n) { const te = Math.pow(clamp(t, 0, 1.2), 0.82), G = Math.max(3, Math.round(n / 10)); return 0.72 * te + 0.28 * (Math.floor(te * G + 0.5) / G); },
    buildSide(xEdge, top, height, thickness, outward, pageH, bend, aspect, seed, segments = 48) {
      if (thickness < 0.8) return null;
      const n = Stack.sheetCount(thickness), verts = [], idx = [];
      const vs = [], ys = [], inset = [], taper = [], zTop = [];
      for (let k = 0; k <= segments; k++) {
        const v = k / segments; vs.push(v); ys.push(top + v * height);
        const dist = Math.min(v, 1 - v) * height;
        inset.push(Stack.cornerInset(dist, CORNER_R * height));
        const ramp = clamp(dist / (0.06 * height), 0, 1); taper.push(ramp * ramp * (3 - 2 * ramp));
        zTop.push(Stack.edgeHeight(pageH, bend, v, aspect));
      }
      const depth = DEPTH * thickness, spread = SPREAD * thickness;
      let nx = outward * spread, nz = depth; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const amp = 0.20 * (spread / n);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, base = verts.length / 8, h = hash1(i, seed);
        for (let row = 0; row < 2; row++) {
          const t = row ? t1 + 0.45 / n : t0;   // each sheet runs a little under the next one: no gaps where the lines wobble
          for (let k = 0; k <= segments; k++) {
            const dx = (spread * Stack.slope(t, n) + Stack.wobble(vs[k], t, h, seed, amp)) * taper[k] - inset[k];
            verts.push(xEdge + outward * dx, ys[k], zTop[k] - depth * t, nx, 0, nz, row, h);
          }
        }
        const stride = segments + 1;
        for (let k = 0; k < segments; k++) { const a = base + k, b = base + k + 1, c = base + stride + k, d = base + stride + k + 1; idx.push(a, b, c, b, d, c); }
      }
      return { vertices: new Float32Array(verts), indices: new Uint32Array(idx) };
    },
    buildFront(xLeft, xRight, yBottom, spineX, tl, tr, pageH, bend, aspect, seed, segments = 96, clip = null) { // clip [a, b]: build only that part of the strip (the two halves of an opening book)
      const tmax = Math.max(tl, tr); if (tmax < 0.8) return null;
      const n = Stack.sheetCount(tmax), span = Math.max(xRight - xLeft, 1e-6), half = Math.max(span * 0.18, 1);
      const xs = [], thick = [], inset = [], taper = [], zEdge = [], us = [];
      for (let k = 0; k <= segments; k++) {
        const x = clip ? clip[0] + (clip[1] - clip[0]) * k / segments : xLeft + (xRight - xLeft) * k / segments; xs.push(x);
        let mix = clamp((x - (spineX - half)) / (2 * half), 0, 1); mix = mix * mix * (3 - 2 * mix);
        const th = tl * (1 - mix) + tr * mix; thick.push(th);
        const u = (x - xLeft) / span; us.push(u);
        const dist = Math.min(u, 1 - u) * span;
        inset.push(Stack.cornerInset(dist, CORNER_R * pageH));
        const ramp = clamp(dist / (0.06 * pageH), 0, 1); taper.push(ramp * ramp * (3 - 2 * ramp));
        const d = Math.abs(x - spineX) / pageH, outer = Math.min(u, 1 - u) * span / pageH;
        zEdge.push((bend * ((1 - Math.exp(-d / 0.07)) - 0.9 * d * d) - 0.5 * bend * 0.08 - bend * ROLL * (1 + Math.exp(-outer / ROLL_W))) * pageH);
      }
      const tmaxv = Math.max(...thick), verts = [], idx = [];
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, base = verts.length / 8, h = hash1(i, seed + 17);
        for (let row = 0; row < 2; row++) {
          const t = row ? t1 + 0.45 / n : t0;   // each sheet runs a little under the next one: no gaps where the lines wobble
          for (let k = 0; k <= segments; k++) {
            const wob = Stack.wobble(us[k], t, h, seed + 17, 0.20 * (0.24 * tmaxv / n));
            const dy = (0.24 * thick[k] * Stack.slope(t, n) + wob * 0.4) * taper[k] - inset[k];   // seen from above the bottom edge is only a sliver
            verts.push(xs[k], yBottom + dy, zEdge[k] - DEPTH * thick[k] * t, 0, SPREAD * thick[k], DEPTH * thick[k], row, h);
          }
        }
        const stride = segments + 1;
        for (let k = 0; k < segments; k++) { const a = base + k, b = base + k + 1, c = base + stride + k, d = base + stride + k + 1; idx.push(a, b, c, b, d, c); }
      }
      return { vertices: new Float32Array(verts), indices: new Uint32Array(idx) };
    },
  };
  L.Stack = Stack;

  // ---- Curl params + separation -----------------------------------------------------------
  const BOW_GAIN = 0.30, TWIST_GAIN = 0.80, CONIC_GAIN = 0.45;
  function makeCurlParams(anchor, drag, aspect, radius, progress, alpha, lift, cavity, asymmetry = 1) {
    const dx = anchor[0] - drag[0], dy = anchor[1] - drag[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const ux = dx / len, uy = dy / len, mx = (anchor[0] + drag[0]) / 2, my = (anchor[1] + drag[1]) / 2;
    let xMax = -1e9; for (const [cx, cy] of [[0,0],[aspect,0],[0,1],[aspect,1]]) xMax = Math.max(xMax, (cx - mx) * ux + (cy - my) * uy);
    const side = clamp((anchor[1] - 0.5) * 2, -1, 1), w = Math.sin(PI * clamp(progress, 0, 1)) * asymmetry;
    return { mid_x: mx, mid_y: my, dir_x: ux, dir_y: uy, radius: Math.max(radius, 1e-3), x_max: Math.max(xMax, 0), aspect,
      progress: clamp(progress, 0, 1), alpha, lift: Math.max(lift, 0), cavity: Math.max(cavity, 0),
      bow: BOW_GAIN * side * w, twist: TWIST_GAIN * side * w, conic: CONIC_GAIN * side * w };
  }
  function computeSeparation(anchor, progress, radius, liftScale, landing = 0) {
    const p = clamp(progress, 0, 1), rise = 1 - Math.exp(-5 * p), settle = 1 - smooth(0.55, 1.0, landing);
    const lift = Math.max(liftScale, 0) * Math.max(radius, 0) * rise * settle;
    return { cavity: lift + 0.5 * radius * p * settle, lift, anchor, progress: rise * settle };
  }

  // ---- CurlController (curl_controller.py) ------------------------------------------------
  const COMPLETE_PROGRESS = 0.30, FLICK_SPEED = 1.8, HOVER_PEEK = 0.07, HOVER_RADIUS = 0.05, HOVER_RATE = 14, RADIUS_RATE = 20, MIN_VISIBLE = 0.0005;
  const S = { IDLE: 'idle', HOVER: 'hover', DRAGGING: 'dragging', SNAPPING: 'snapping', COMPLETING: 'completing' };
  class CurlController {
    constructor(quality = 'high') {
      this.a = { state: S.IDLE, origin: null, target: null, progress: 0, direction: null, radius: 0, forward: true };
      this.setQuality(quality);
      this.aspect = 1; this.inward = -1; this.fadeOnLand = false; this.visual = [0, 0]; this.radiusFiltered = null;
      this.last = null; this.velocity = 0; this.speed = 0; this.t = 0; this.duration = 1; this.from = [0, 0]; this.to = [0, 0];
      this.peek = 0; this.peekTarget = 0; this.peekAnchor = null; this.snapV0 = 0; this.landing = 0; this.separation = null;
    }
    setQuality(q) { this.quality = q; this.profile = PROFILES[q]; }
    get state() { return this.a.state; }
    get active() { return this.a.state !== S.IDLE; }
    get busy() { return this.a.state === S.DRAGGING || this.a.state === S.SNAPPING || this.a.state === S.COMPLETING; }
    _travel(anchor, p) { return (p[0] - anchor[0]) * this.inward / Math.max(this.aspect, 1e-6); }
    _anchorFor(edgeRight, y) { y = clamp(y, 0.02, 0.98); return [edgeRight ? this.aspect : 0, y]; }
    beginDrag(edgeRight, y, aspect, forward, fadeOnLand = false, now = performance.now() / 1000) {
      this.aspect = aspect; this.inward = edgeRight ? -1 : 1; this.fadeOnLand = fadeOnLand;
      const anchor = this._anchorFor(edgeRight, y), a = this.a;
      a.state = S.DRAGGING; a.origin = anchor; a.target = anchor; a.forward = forward; this.visual = anchor;
      this.peek = this.peekTarget = 0; this.velocity = this.speed = 0; this.last = [now, 0]; this.radiusFiltered = null; this._refresh(this.visual);
    }
    dragTo(point, now = performance.now() / 1000) {
      const a = this.a; if (a.state !== S.DRAGGING || !a.origin) return;
      const anchor = a.origin, x = anchor[0] + Math.max((point[0] - anchor[0]) * this.inward, 0) * this.inward;
      const target = [x, point[1]]; a.target = target;
      const travel = this._travel(anchor, target);
      if (this.last) { const dt = now - this.last[0]; if (dt > 1e-4) { const inst = (travel - this.last[1]) / dt; this.velocity = lerp(this.velocity, inst, 0.5); this.speed = lerp(this.speed, Math.abs(inst), 0.5); } }
      this.last = [now, travel];
      if (this.profile.smoothing <= 0) { this.visual = target; this._refresh(this.visual); }
    }
    finishDrag() {
      const a = this.a; if (a.state !== S.DRAGGING) return 'none';
      const flickIn = this.velocity >= FLICK_SPEED && a.progress > 0.05, flickBack = this.velocity <= -FLICK_SPEED;
      const complete = (a.progress >= COMPLETE_PROGRESS && !flickBack) || flickIn;
      if (complete) this._startCompletion(); else this._startSnap();
      return complete ? 'complete' : 'snap';
    }
    autoTurn(edgeRight, aspect, forward, fadeOnLand = false, y = 0.82) { this.beginDrag(edgeRight, y, aspect, forward, fadeOnLand); this._startCompletion(); }
    cancel() { const a = this.a; a.state = S.IDLE; a.progress = 0; a.origin = a.target = a.direction = null; a.radius = 0; this.peek = this.peekTarget = 0; this.radiusFiltered = null; }
    _startCompletion() {
      const a = this.a, anchor = a.origin, spineX = this.inward < 0 ? 0 : this.aspect;
      a.state = S.COMPLETING; this.from = this.visual; this.to = [2 * spineX - anchor[0], anchor[1]];
      this.duration = Math.max(this.profile.complete * (1 - a.progress * 0.5), 0.12); this.t = 0;
    }
    _startSnap() {
      const a = this.a, anchor = a.origin; a.state = S.SNAPPING; this.from = this.visual; this.to = anchor; this.duration = this.profile.snap; this.t = 0;
      const dist = Math.max(this.aspect * Math.max(a.progress, 1e-3), 1e-3); this.snapV0 = -(this.velocity * this.aspect) / dist;
    }
    update(dt) {
      dt = Math.max(0, Math.min(dt, 0.1)); const a = this.a; let ev = null;
      if (a.state === S.DRAGGING) {
        const tau = this.profile.smoothing, target = a.target || this.visual;
        if (tau > 0) { const k = 1 - Math.exp(-dt / tau); this.visual = [this.visual[0] + (target[0] - this.visual[0]) * k, this.visual[1] + (target[1] - this.visual[1]) * k]; }
        else this.visual = target;
        this._refresh(this.visual);
      } else if (a.state === S.COMPLETING) {
        this.t += dt; const u = Math.min(this.t / this.duration, 1), eased = 1 - Math.pow(1 - u, this.profile.critically_damped ? 4 : 3);
        this.visual = [lerp(this.from[0], this.to[0], eased), lerp(this.from[1], this.to[1], eased)];
        this._refresh(this.visual, u);
        if (u >= 1) { this.cancel(); ev = 'completed'; }
      } else if (a.state === S.SNAPPING) {
        this.t += dt; const u = Math.min(this.t / this.duration, 1), s = this._snapRemaining(this.t), an = this.to;
        this.visual = [an[0] + (this.from[0] - an[0]) * s, an[1] + (this.from[1] - an[1]) * s]; this._refresh(this.visual);
        if (u >= 1 || s < 0.002) { this.cancel(); ev = 'snapped'; }
      }
      return ev;
    }
    _snapRemaining(t) {
      const u = Math.min(t / this.duration, 1);
      if (this.profile.critically_damped) {
        const om = 6.6 / this.duration, v0 = clamp(this.snapV0, -3 * om, om);
        return clamp((1 + (v0 + om) * t) * Math.exp(-om * t), 0, 1);
      }
      return Math.pow(1 - u, this.quality === 'normal' ? 4 : 3);
    }
    _targetRadius(progress, dir) {
      const p = this.profile; if (!p.dynamic_radius) return lerp(p.max_radius, p.min_radius, 0.5);
      let r = lerp(p.max_radius, p.min_radius, smooth(0, 1, progress));
      if (p.velocity_radius) { r *= 1 - 0.12 * Math.abs(dir[1]); r *= 1 + 0.10 * Math.min(this.speed / 3, 1); }
      return clamp(r, p.min_radius, p.max_radius);
    }
    _refresh(point, landing = 0) {
      const a = this.a, anchor = a.origin; if (!anchor) return;
      a.progress = clamp(this._travel(anchor, point), 0, 1);
      const dx = anchor[0] - point[0], dy = anchor[1] - point[1], len = Math.hypot(dx, dy);
      a.direction = len > 1e-6 ? [dx / len, dy / len] : null;
      const dir = a.direction || [-this.inward, 0];
      let radius = this._targetRadius(a.progress, dir);
      if (this.profile.velocity_radius) {
        if (this.radiusFiltered === null) this.radiusFiltered = radius; else this.radiusFiltered += (radius - this.radiusFiltered) * Math.min(RADIUS_RATE * 0.016, 1);
        radius = this.radiusFiltered;
      }
      if (landing > 0) radius *= 1 - smooth(0.45, 1.0, landing);
      a.radius = radius; if (a.state !== S.DRAGGING) a.target = point; this.landing = landing;
    }
    params() {
      const a = this.a; if (a.state === S.IDLE || !a.origin) return null;
      let alpha = 1; if (a.state === S.COMPLETING && this.fadeOnLand) alpha = 1 - smooth(0.7, 1.0, this.landing);
      const radius = Math.max(a.radius, a.state === S.COMPLETING ? 0.004 : 0.01), landing = a.state === S.COMPLETING ? this.landing : 0;
      const sep = computeSeparation(a.origin, a.progress, radius, this.profile.lift_scale, landing);
      this.separation = sep;
      return makeCurlParams(a.origin, this.visual, this.aspect, radius, a.progress, alpha, sep.lift, sep.cavity);
    }
  }
  L.CurlController = CurlController;
  L.CurlState = S;
})();
