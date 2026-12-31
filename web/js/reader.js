/* Lumen Reader: always shows an open book (two facing pages). Landscape: the whole spread.
 * Portrait: the camera focuses on ONE page of the spread and pans between the two. */
(function () {
  'use strict';
  const PEN_TOOLS = new Set(['pen', 'pencil', 'hi', 'eraser']);
  const L = window.Lumen, S = L.CurlState;
  const PRE_TH = 600;   // height of the quick picture of a page that is on screen before its sharp one is drawn

  class Reader {
    constructor(canvas, events) {
      this.canvas = canvas; this.ev = events || {};
      this.engine = new L.Engine(canvas);
      this.curl = new L.LeafController('normal');
      this.src = null; this.count = 0; this.aspect = 0.707; this.cur = 0;           // cur: even index of the left page
      this.focus = 1; this.focusPos = 0; this.focusTarget = 0;                       // portrait focus (0 left page, 1 right page)
      this.tex = new Map(); this.pending = new Set(); this.queue = []; this.busy = 0; this.slot = null; this.held = [];
      this.dpr = 1; this.running = false; this.last = 0; this.bad = false;
      this.dirty = true; this.pointer = null; this.sound = false;
      this.zoom = 1; this.zoomT = 1; this.pan = [0, 0]; this.panT = [0, 0]; this.pts = new Map(); this.gest = null; this.readonly = false; this.lastTap = null; this.decorate = null;
      this.again = new Set(); this.tool = null; this.toolOpts = { color: 'black', width: 3, op: 1, dash: false }; this.annots = null; this.dr = null; this.live = null; this.pend = []; this.sel = null; this.penSeen = false; this.ov = null; this.fx = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, lift: 1, down: false, act: 0, last: 0, rip: [] };
      this._bind();
    }

    // ---- setup -----------------------------------------------------------------------------
    setQuality(q) {
      const eff = this.engine.setQuality(q); this.requested = q; this.curl.setQuality(eff || 'low');
      this.dprCap = q === 'low' ? 1.5 : 2.5; if (!this.resize()) this.frame(); return eff;   // gfx.js puts its own in place of this one
    }
    async open(source, startPage = 0) {
      this._reset(); this.src = source; this.aspect = source.aspect || 0.707;
      // A book read from right to left (manga, Arabic, Hebrew) is the same book with its pages in the other order: it opens from the
      // other side and its leaves go over to the right. Inside, everything counts places from the left; _pg() turns a place into a
      // page number, and only page numbers go in and out of this class (3.1).
      this.count = source.rtl ? source.count + (source.count % 2) : source.count; this.flip = source.rtl ? this.count - 1 : 0; startPage = this._pg(startPage);
      this.cur = Math.max(0, Math.min(startPage - (startPage % 2), Math.max(0, (this.count - 1) - ((this.count - 1) % 2))));
      this.focus = startPage % 2; this.focusPos = this.focusTarget = this.focus; this.resetZoom(true);
      this.resize(); this.ensureTextures(); this.requestFrame(); this._emit();
    }
    _reset() {
      for (const t of this.tex.values()) this.engine.free(t.tex);
      this.slot = null; this.tex.clear(); this.queue = []; this.pending.clear(); for (const h of this.held) h.canvas.width = h.canvas.height = 1; this.held = []; this.curl.cancel(); this.slot = null; this.epoch = (this.epoch || 0) + 1;
      if (this.src && this.src.close) this.src.close(); this.src = null;
    }
    resize() {
      const r = this.canvas.getBoundingClientRect(), from = this.dpr; this.dpr = Math.min(window.devicePixelRatio || 1, this.dprCap || 2);
      return this._sized(from, Math.round(r.width * this.dpr), Math.round(r.height * this.dpr));
    }
    /** the new size and the whole picture in it belong together: nothing may be shown in between. True when it was drawn */
    _sized(from, w, h) {
      const fresh = this.engine.resize(w, h); if (this.engine.vw !== w) this.dpr *= this.engine.vw / w; this._rescaled(from); if (fresh) this.frame(); this.requestFrame();
      if (this.src) this.ensureTextures(); return fresh;
    }

    // ---- layout (device px) ----------------------------------------------------------------
    get mode() { return this.engine.vw > this.engine.vh * 1.05 ? 'spread' : 'focus'; }
    /** the picture is drawn with more or fewer pixels from now on, maybe while a finger is down: its places are kept in drawn pixels, and the next touch must not meet the old camera */
    _rescaled(from) {
      const k = this.dpr / from; if (!(k > 0) || Math.abs(k - 1) < 1e-6) return;
      const f = (o, ...names) => { if (o) for (const n of names) if (Array.isArray(o[n])) o[n] = o[n].map((v) => v * k); else if (typeof o[n] === 'number') o[n] *= k; };
      for (const q of this.pts.values()) f(q, 'x', 'y'); f(this.pointer, 'x0', 'y0', 'x', 'y', 'lx', 'ly'); f(this.lastTap, 'x', 'y'); f(this.gest, 'd0', 'm0');
      if (this.src) { this.engine.ref = this.layout().ref; this._applyCamera(); this.engine.projection(); }
    }
    layout() {
      const W = this.engine.vw, H = this.engine.vh, a = this.aspect, padX = W * 0.035, padY = H * 0.075;
      const availW = W - 2 * padX, availH = H - 2 * padY;
      let ph, pw, xL;
      if (this.mode === 'spread') { ph = Math.min(availH, availW / (2 * a)); pw = ph * a; xL = W / 2 - pw; }
      else { pw = availW; ph = pw / a; if (ph > availH) { ph = availH; pw = ph * a; } xL = (W - pw) / 2 - this.focusPos * pw; }
      const y = H / 2 - ph / 2;
      return { pw, ph, y, rects: [[xL, y, pw, ph, 1], [xL + pw, y, pw, ph, 0]], ref: [padX, padY, availW, availH] };
    }
    /** place in the book <-> page number (its own inverse) */
    _pg(j) { return this.flip ? this.flip - j : j; }
    /** how many pages the book has; [count] may be one more, a blank leaf that keeps the pairs of a right-to-left book */
    get pages() { return this.src ? this.src.count : 0; }
    pageAt(slot) { const i = this.shown + slot; return i >= 0 && i < this.count ? i : -1; }

    // ---- textures --------------------------------------------------------------------------
    targetH(ph) { // zoomed in: render the visible page(s) sharper, up to the GPU's limit
      const z = Math.max(1, this.zoomT), cap = z > 1.15 ? Math.min(4096, this.engine.maxTex || 4096) : 2048;
      return Math.max(512, Math.min(cap, Math.round(ph * z)));
    }
    ensureTextures() {
      if (!this.src) return;
      const lay = this.layout(), th = this.targetH(lay.ph), c = this.cur;
      const want = (this.zoomT > 1.15 ? this._seen() : [c, c + 1, c + 2, c + 3, c - 2, c - 1]).filter((i) => i >= 0 && i < this.count);
      // pages passed over on the way (dragging the slider, a jump) are not drawn any more: they held up the page one stopped at (3.1)
      if (this.queue.length) this.queue = this.queue.filter((q) => { if (this._near(q.i)) return true; this.pending.delete(q.key || (q.i + '@' + q.th)); return false; });
      if (this.job && !this._near(this.job.i) && this.job.task) { try { this.job.task.cancel(); } catch (e) { /* finished */ } }   // the one being drawn as well (5.2)
      for (const i of want) {
        const t = this.tex.get(i);
        if ((!t || t.h < th * 0.8) && !this.pending.has(i + '@' + th) && !this.held.some((h) => h.i === i)) { this.pending.add(i + '@' + th); this.queue.push({ i, th }); }
      }
      // a page on screen with no picture yet (a jump, or turning faster than pages are drawn): a quick small one first
      if (th > PRE_TH) for (const i of this._seen()) { const k = i + '@p'; if (!this.tex.get(i) && !this.pending.has(k) && !this.held.some((h) => h.i === i)) { this.pending.add(k); this.queue.push({ i, th: PRE_TH, key: k, pre: true }); } }
      if (this.src.words) for (const i of this._seen()) this.src.words(this._pg(i));
      for (const [i, t] of this.tex) if (i < c - 4 || i > c + 5) { this.engine.free(t.tex); this.tex.delete(i); if (this.src.release) this.src.release(this._pg(i)); }
      this._pump();
    }
    /** the app left the screen and the phone needs memory: only the pages in view keep their picture, the rest is drawn again on return */
    trim() {
      if (!this.src || this.curl.active || this.lost) return; const keep = this._seen(); this.queue = []; this.pending.clear();
      for (const [i, t] of this.tex) if (!keep.includes(i)) { this.engine.free(t.tex); this.tex.delete(i); if (this.src.release) this.src.release(this._pg(i)); }
      for (const h of this.held) h.canvas.width = h.canvas.height = 1; this.held = []; this.trimmed = true;
    }
    _near(i) { return i >= this.cur - 4 && i <= this.cur + 5; }
    _pump() {
      while (this.busy < 1 && this.queue.length) {
        // the two pages in view, then those on the way the reader goes: a turn needs both sides of the next leaf before the last one (5.2)
        const c = this.cur + 0.5, far = (i) => Math.abs(i - c) + ((i - c) * (this.way || 1) < -1 ? 2 : 0), job = this.queue.sort((a, b) => (b.pre ? 1 : 0) - (a.pre ? 1 : 0) || far(a.i) - far(b.i)).shift(), epoch = this.epoch;
        this.busy++; this.job = job;
        const pg = this._pg(job.i), blank = pg >= this.src.count, photos = !blank && L.paper && L.paper.photos ? L.paper.photos(this.src, pg) : null, drawn = blank ? Promise.resolve(this._blankPage(job.th)) : this.src.render(pg, job.th, job);
        (photos ? drawn.then((c) => photos.then((r) => { c.photos = r; return c; }, () => c)) : drawn).then((canvas) => {
          if (epoch !== this.epoch || (job.pre && this.tex.get(job.i)) || !this._near(job.i)) { canvas.width = canvas.height = 1; return; }
          // a page turning now (or the cover swinging open) is not held up by a texture upload: a page not on screen, or one that
          // already has a picture, goes to the GPU when the movement has ended (1.8: uploads during the cover were the opening's hitch)
          const cv = this.cv, moving = this.curl.active || !!(cv && cv.t !== cv.target);
          if (moving && (!this._showsNow(job.i) || this.tex.get(job.i))) { this.held.push({ i: job.i, canvas }); this.requestFrame(); return; }
          this._place(job.i, canvas);
        }).catch((e) => { if (epoch !== this.epoch || (e && e.name === 'RenderingCancelledException')) return; console.warn('page render failed', pg, e); this.ev.error && this.ev.error('Page ' + (pg + 1) + ': ' + e.message); })
          .finally(() => { this.pending.delete(job.key || (job.i + '@' + job.th)); this.busy--; if (this.again.delete(job.i)) this._refresh(job.i); this._pump(); });
      }
    }
    _blankPage(h) { const c = document.createElement('canvas'); c.height = Math.max(1, Math.round(h)); c.width = Math.max(1, Math.round(h * this.aspect)); const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return c; }
    _showsNow(i) { const s = this.slot; return this._seen().includes(i) || (s && (s.under === i || s.back === i)); }
    _place(i, canvas) {
      if (this.decorate) { try { this.decorate(this._pg(i), canvas); } catch (e) { console.warn('decorate failed', e); } }
      if (L.paper) { try { L.paper.processBook(canvas, canvas.photos); } catch (e) { console.warn('paper failed', e); } }
      const old = this.tex.get(i); if (old) this.engine.free(old.tex);
      this.tex.set(i, { tex: this.engine.upload(canvas), h: canvas.height }); canvas.width = canvas.height = 1;
      if (this.pend.length && !this.again.has(i)) this.pend = this.pend.filter((q) => q.i !== i);
      this.requestFrame();
    }
    /** what engine.drawPage needs for page [idx] lying in [rect] */
    _sheet(idx, rect, sp, slotNo, read) {
      return { tex: this.texFor(idx), x: rect[0], y: rect[1], w: rect[2], h: rect[3], alpha: 1, brightness: 1, spine: sp[0], spineStrength: sp[1], stack: slotNo === 0 ? read : 1 - read, seed: ((idx % 7) + 7) % 7 };
    }
    texFor(i) { const t = i >= 0 ? this.tex.get(i) : null; return t ? t.tex : this.engine.blank; }

    // ---- frame -----------------------------------------------------------------------------
    requestFrame() { this.dirty = true; if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this._tick(t)); } }
    _tick(now) {
      const dt = Math.min((now - this.last) / 1000, 0.1); this.last = now;
      const ev = this.curl.update(dt * (this.animMul || 1));
      if (this.slot && !this.slot.done && this.curl.state === L.CurlState.COMPLETING) this._commitTurn();   // from here on the leaf goes over
      if (this.ev.leaf && this.slot && (ev || this.curl.active)) this.ev.leaf(this.curl, ev, this.slot);   // the sound follows the paper (sound.js)
      if (ev === 'completed' && this.slot) this._landed();
      else if (ev === 'snapped') { this.slot = null; if (this.mode === 'focus') this.focusTarget = this.focus; }
      if (!this.curl.active) this._dropSlot();
      const pan = this.mode === 'focus' && this.curl.active ? this.curl.pan : null;   // on a phone the view walks over with the falling leaf
      if (pan === null) this.panFrom = null; else { if (this.panFrom == null) this.panFrom = this.focusPos; this.focusPos = this.panFrom + (this.focusTarget - this.panFrom) * pan; }
      const df = this.focusTarget - this.focusPos;
      if (pan !== null) { /* placed above */ } else if (Math.abs(df) > 0.001) this.focusPos += df * (1 - Math.exp(-dt * 11)); else this.focusPos = this.focusTarget;
      let zoomAnim = false;
      if (!this.gest && (Math.abs(this.zoomT - this.zoom) > 0.002 || Math.abs(this.panT[0] - this.pan[0]) > 0.001 || Math.abs(this.panT[1] - this.pan[1]) > 0.001)) {
        const k = 1 - Math.exp(-dt * 12); this.zoom += (this.zoomT - this.zoom) * k;
        this.pan = [this.pan[0] + (this.panT[0] - this.pan[0]) * k, this.pan[1] + (this.panT[1] - this.pan[1]) * k]; zoomAnim = true;
        if (Math.abs(this.zoomT - this.zoom) <= 0.002) { this.zoom = this.zoomT; this.pan = this.panT.slice(); zoomAnim = false; this._zoomSettled(); }
      }
      if (this.held.length && !this.curl.active && !(this.cv && this.cv.t !== this.cv.target)) { const h = this.held.shift(); if (h.i >= this.cur - 4 && h.i <= this.cur + 5) this._place(h.i, h.canvas); else h.canvas.width = h.canvas.height = 1; }   // one per frame
      this.frame();
      // Pictures that wait for the leaf to land need no frames, and neither does a page that is still being made: _place() asks for one when it is there (5.2)
      const animating = zoomAnim || (this.curl.active && !this.curl.still) || Math.abs(this.focusTarget - this.focusPos) > 0.001 || (this.held.length > 0 && !this.curl.active);
      if (animating) requestAnimationFrame(this._loop || (this._loop = (t) => this._tick(t))); else this.running = false;
      if (this.ev.drawn) this.ev.drawn(this, zoomAnim || !!this.gest || this.curl.active || df !== 0 || !!(this.pointer && this.pointer.pan) || !!(this.cv && this.cv.t !== this.cv.target));
    }
    /** left page of the spread that is drawn: until a turning leaf has landed this is still the one it was lifted from */
    get shown() { return this.slot && this.slot.done ? this.slot.from : this.cur; }
    /** how far the book is read, 0..1. While a sheet lands it already moves on, so the blocks change with the sheet and not after it */
    readNow() { return (this.shown + (this.flip ? 1 : 0) + (this.slot ? (this.slot.forward ? 2 : -2) * this.curl.settled : 0)) / Math.max(this.count - 1, 1); }
    frame() {
      const e = this.engine; if (!e.vw || this.lost) return; e.clear(); if (!this.src) return;
      const lay = this.layout(); e.ref = lay.ref; this._applyCamera();
      const params = this.slot ? this.curl.params() : null;
      const read = this.readNow();
      e.drawBookDecor(lay.rects, read, this.count);
      const spines = [[1, 1], [0, 1]], draw = (idx, rect, sp, slotNo) => this._sheet(idx, rect, sp, slotNo, read);
      let deferred = null;
      for (let s = 0; s < 2; s++) {
        const idx = this.pageAt(s), d = draw(idx, lay.rects[s], spines[s], s);
        if (params && this.slot && this.slot.slotNo === s) {
          const sl = this.slot, under = sl.under === undefined ? null : draw(sl.under, lay.rects[s], spines[s], s);
          const back = sl.back === undefined ? null : draw(sl.back, lay.rects[1 - s], [1, 1], 1 - s);
          deferred = { page: d, params, underlay: under, back };
        } else { if (params && this.slot) { const rs = lay.rects[this.slot.slotNo]; d.cast = { params, page: { x: rs[0] } }; } e.drawPage(d); }
      }
      if (deferred) e.drawCurl(deferred);
      this._drawOverlay();
    }

    // ---- navigation ------------------------------------------------------------------------
    get canNext() { return this.cur + 2 < this.count; }
    get canPrev() { return this.cur - 2 >= 0; }
    /** The one place where a turning leaf changes the page, and the only one that makes a page sound: first the index moves, then
     *  - if it really did - the sound starts, as long as the rest of the fall, so its landing is heard when the leaf lands. */
    _commitTurn() {
      const s = this.slot, to = this.cur + (s.forward ? 2 : -2); if (s.done || to < 0 || to >= this.count) return;
      s.from = this.cur; s.done = true; this.cur = to; this.way = s.forward ? 1 : -1; this.focus = s.forward ? 0 : 1; this.focusTarget = this.focus;
      const dur = Math.max(this.curl.left / (this.animMul || 1), 0.16); this.ev.turnSound && this.ev.turnSound({ forward: s.forward, dur, speed: Math.max(0.3, Math.min(1.2, 0.4 / dur)), page: to });
    }
    /** the leaf lies on its new side: load what is near and tell the app (kept out of the motion, it costs time) */
    _landed() {
      const s = this.slot; if (!s.done) this._commitTurn(); this.slot = null; if (!s.done) return;
      this.ensureTextures(); this._emit(); this.ev.turned && this.ev.turned(s.forward); this.requestFrame();
    }
    /** something else takes over while a leaf is in the air: a turn that has already counted stays counted */
    _dropSlot() { const s = this.slot; this.slot = null; if (s && s.done) { this.ensureTextures(); this._emit(); } }
    _beginSlot(edgeRight) {
      this.clearSel();
      this.clearMsel(); this.engine.restack = true;
      const forward = edgeRight; // left-to-right scripts: right edge turns forward
      if (forward && !this.canNext) return null; if (!forward && !this.canPrev) return null;
      const slotNo = edgeRight ? 1 : 0, nxt = this.cur + (forward ? 2 : -2);
      const at = (i) => (i >= 0 && i < this.count ? i : -1);
      const slot = { slotNo, forward, edgeRight, under: at(nxt + slotNo), back: at(nxt + (1 - slotNo)) };
      for (const i of [slot.under, slot.back]) if (i >= 0 && !this.tex.has(i)) { this.queue.push({ i, th: this.targetH(this.layout().ph) }); }
      this._pump(); return slot;
    }
    /** next / previous page, whichever way the book is read */
    go(next) { return this._go(this.flip ? !next : next); }
    /** more pages after these */
    get more() { return this.flip ? this.canPrev : this.canNext; }
    /** a leaf from the right (forward) or from the left, as a user command (button, tap, swipe, key) */
    _go(forward) {
      if (!this.src || this.curl.busy) return false; this.clearSel(); this.clearMsel();
      if (this.zoom > 1.02 || this.zoomT > 1.02) this.resetZoom(true);
      if (this.mode === 'focus') {
        if (forward && this.focus === 0) { this._setFocus(1); return true; }
        if (!forward && this.focus === 1) { this._setFocus(0); return true; }
      }
      return this.turn(forward);
    }
    _setFocus(f) { this.focus = f; this.focusTarget = f; this._emit(); this.requestFrame(); }
    turn(forward) {
      if ((forward && !this.canNext) || (!forward && !this.canPrev)) return false;
      const slot = this._beginSlot(forward); if (!slot) return false;
      this.slot = slot; this.curl.cancel();
      const lay = this.layout(); this.curl.autoTurn(slot.edgeRight, lay.pw / lay.ph, forward, false);
      if (this.mode === 'focus') this.focusTarget = forward ? 0 : 1;
      this.requestFrame(); return true;
    }
    goTo(page) {
      this.clearSel();
      this.clearMsel();
      this.slot = null; page = Math.max(0, Math.min(this._pg(page), this.count - 1)); this.engine.restack = true; this.curl.cancel(); this.slot = null; this.resetZoom(true);
      this.cur = page - (page % 2); this.focus = page % 2; this.focusPos = this.focusTarget = this.focus; this.ensureTextures(); this._emit(); this.requestFrame();
    }
    /** indices of the page(s) the reader is looking at: one in portrait focus, two (if present) in landscape */
    visiblePages() { return this._seen().map((j) => this._pg(j)).filter((i) => i < this.pages).sort((a, b) => a - b); }
    _seen() {
      if (this.mode === 'focus') return [this.cur + this.focus].filter((i) => i >= 0 && i < this.count);
      return [this.cur, this.cur + 1].filter((i) => i >= 0 && i < this.count);
    }
    get pageNumber() { return (this.flip ? this.visiblePages()[0] || 0 : this.cur + (this.mode === 'focus' ? this.focus : 0)) + 1; }
    _emit() { this.ev.change && this.ev.change({ page: this.pageNumber - 1, count: this.pages, cur: this.cur, mode: this.mode }); }

    // ---- zoom ------------------------------------------------------------------------------
    _applyCamera() { const c = this.engine.camera; c.zoom = this.zoom; c.tx = this.pan[0]; c.ty = this.pan[1]; }
    /** NDC bounding box (at zoom 1) of the page(s) that are in view, used to keep the pan inside the book */
    _bounds() {
      const lay = this.layout(), e = this.engine; e.ref = lay.ref; this._applyCamera(); e.projection();
      const rects = this.mode === 'spread' ? lay.rects : [lay.rects[this.focus]];
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const z = this.zoom, [tx, ty] = this.pan;
      for (const [x, y, w, h] of rects) for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
        const [px, py] = e.camera.project(cx, cy), nx = (2 * px / e.vw - 1 - tx) / z, ny = (1 - 2 * py / e.vh - ty) / z;
        x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
      }
      return [x0, x1, y0, y1];
    }
    _clampPan(pan, z) {
      if (z <= 1.0001) return [0, 0];
      const b = this._bounds(), fit = (a0, a1, t) => (z * (a1 - a0) >= 2 ? Math.min(Math.max(t, 1 - z * a1), -1 - z * a0) : -z * (a0 + a1) / 2);
      return [fit(b[0], b[1], pan[0]), fit(b[2], b[3], pan[1])];
    }
    resetZoom(now) {
      this.zoomT = 1; this.panT = [0, 0]; this.gest = null; this.ev.zoomChange && this.ev.zoomChange(1);
      if (now) { const changed = this.zoom !== 1; this.zoom = 1; this.pan = [0, 0]; if (changed) this._zoomSettled(); } else this.requestFrame();
    }
    setZoomTarget(z, ndcX, ndcY) { // animate to zoom z keeping the point under (ndcX, ndcY) fixed
      z = Math.min(Math.max(z, 1), 5); const k = z / this.zoom;
      this.zoomT = z; this.panT = z <= 1.0001 ? [0, 0] : this._clampPan([ndcX - (ndcX - this.pan[0]) * k, ndcY - (ndcY - this.pan[1]) * k], z);
      this.ensureTextures(); this.requestFrame(); this._zoomSettled(true);
    }
    _zoomSettled(soft) { this.ev.zoomChange && this.ev.zoomChange(soft ? this.zoomT : this.zoom); if (!soft) this.ensureTextures(); }
    setReadonly(on) { this.readonly = !!on; if (on) this.resetZoom(false); }
    /** re-render one page (e.g. after a highlight changed) */
    refreshPage(i) { this._refresh(this._pg(i)); }
    _refresh(i) {
      if (!this.src || i < 0 || i >= this.count) return; const t = this.tex.get(i); if (!t) return;
      const key = i + '@' + t.h + 'r'; if (this.pending.has(key)) { this.again.add(i); return; } this.pending.add(key); this.queue.push({ i, th: t.h, key }); this._pump();
    }


    // ---- drawing and text selection in the book ------------------------------------------------
    /** tool: null | 'hand' | 'pen' | 'pencil' | 'hi' | 'eraser' | 'note' | 'rect' | 'ellipse' | 'line' | 'arrow' (same as the PDF viewer) */
    setTool(t, o) {
      this.dr = null; this.live = null; this.msel = null; this.tool = t || null; this.toolOpts = Object.assign({ color: 'black', width: 3, op: 1, dash: false }, o || {});
      this.clearSel(); this.canvas.classList.toggle('drawing', !!t && t !== 'hand'); this.requestFrame();
    }
    _ensureOv() {
      if (this.ov) return this.ov; const o = document.createElement('canvas'); o.id = 'gl-ov';
      o.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1'; this.canvas.parentNode.insertBefore(o, this.canvas.nextSibling); this.ov = o; return o;
    }
    /** the page under a device-pixel point: { i, rect, x, y } with x, y as fractions of the page */
    _pageHit(px, py, margin) {
      if (!this.src) return null; const lay = this.layout(), m = margin || 0;
      for (let slot = 0; slot < 2; slot++) {
        if (this.mode === 'focus' && slot !== this.focus) continue; const i = this.pageAt(slot); if (i < 0) continue; const r = lay.rects[slot], [x, y] = this._onPaper(px, py, r);
        if (x >= -m && x <= 1 + m && y >= -m && y <= 1 + m) return { i, rect: r, x, y };
      }
      return null;
    }
    /** An open page is not flat: it rises from the binding and falls to its edges. These two go between the screen and the paper as it
     *  is drawn (3.1); taken as flat, a selection lay a line too low and the pen wrote beside the finger. */
    _rise(rect, u, v) { const c = (t) => Math.min(1, Math.max(0, t)); return this.engine.restHeight(c(u), c(v), rect[2], rect[3], rect[4]); }   // rect[4]: the u of its bound edge
    _onPaper(px, py, rect) {
      const cam = this.engine.camera; let u = 0, v = 0, z = 0;
      for (let k = 0; k < 6; k++) { const [x, y] = cam.unproject(px, py, z); u = (x - rect[0]) / rect[2]; v = (y - rect[1]) / rect[3]; z = this._rise(rect, u, v); }
      return [u, v];
    }
    /** a marked piece of a line, bent with the paper */
    _strip(g, r, x, y, w, h) {
      const n = Math.max(1, Math.ceil(w * 24)); g.beginPath();
      for (let k = 0; k <= n; k++) { const [a, b] = this._onGlass(r, x + w * k / n, y); if (k) g.lineTo(a, b); else g.moveTo(a, b); }
      for (let k = n; k >= 0; k--) g.lineTo(...this._onGlass(r, x + w * k / n, y + h)); g.closePath(); g.fill();
    }
    /** the mark as it lies on the paper, in fractions of the flat page the overlay draws on: ink point by point, a shape by its two ends */
    _bent(mk, r, ox, oy, s, asp) {
      const at = (p) => { const [x, y] = this._onGlass(r, p[0], p[1]); return [(x - ox) / (1000 * s), (y - oy) / (1000 * s * asp)]; };
      return mk.type === 'ink' ? Object.assign({}, mk, { pts: mk.pts.map(at) }) : mk.a && mk.b ? Object.assign({}, mk, { a: at(mk.a), b: at(mk.b) }) : mk;
    }
    _onGlass(rect, u, v) { return this.engine.camera.project(rect[0] + u * rect[2], rect[1] + v * rect[3], this._rise(rect, u, v)); }
    _frac(px, py, rect) { const [u, v] = this._onPaper(px, py, rect); return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))]; }
    _w(t) { const w = this.toolOpts.width; return (t === 'pencil' ? w * 0.6 : w) / 700; }
    _op(t) { const o = this.toolOpts.op; return t === 'hi' ? Math.min(o, 0.5) : (t === 'pencil' ? o * 0.85 : o); }
    _drawStart(e, p, px, py) {
      if (this.tool === 'sel') return this._selStart(e, p, px, py);
      const t = this.tool, h = this._pageHit(px, py, 0.02); if (!h || !this.annots) { p.dead = true; return; }
      try { this.canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      const pt = [Math.min(1, Math.max(0, h.x)), Math.min(1, Math.max(0, h.y))], o = this.toolOpts;
      this.dr = { id: e.pointerId, pen: e.pointerType === 'pen', i: h.i, rect: h.rect, asp: h.rect[3] / h.rect[2], pts: [pt], start: pt, moved: false, t };
      if (t === 'eraser') { this._fxDown(px, py); this.annots.begin(); this._erase(pt); return; }
      if (t === 'note') return;
      this._fxDown(px, py);
      const ink = t === 'pen' || t === 'pencil' || t === 'hi';
      this.dr.mk = { type: ink ? 'ink' : 'shape', tool: t, shape: t, w: this._w(t), op: this._op(t), color: o.color, dash: o.dash, pts: [pt], a: pt, b: pt, id: 'tmp' };
      this.live = { i: h.i, mk: this.dr.mk }; this.requestFrame();
    }
    _erase(pt) { const d = this.dr; for (const a of this.annots.hit(this._pg(d.i), pt[0], pt[1], d.asp, 0.022)) this.annots.remove(a.id); }
    _drawMove(px, py) {
      const d = this.dr; if (!d) return; if (d.t === 'sel') return this._selDrag(px, py);
      this._fxMove(px, py); const pt = this._frac(px, py, d.rect), t = d.t;
      if (t === 'eraser') { this._erase(pt); return; } if (t === 'note') return;
      const last = d.pts[d.pts.length - 1]; if (Math.hypot(pt[0] - d.start[0], (pt[1] - d.start[1]) * d.asp) > 0.006) d.moved = true;
      if (t === 'pen' || t === 'pencil' || t === 'hi') { if (Math.hypot(pt[0] - last[0], (pt[1] - last[1]) * d.asp) < 0.0018) return; d.pts.push(pt); d.mk.pts = d.pts; }
      else d.mk.b = pt;
      this.requestFrame();
    }
    _drawEnd() {
      const d = this.dr; if (d && d.t === 'sel') { this.dr = null; return this._selRelease(d); }
      this.dr = null; if (!d) return; const t = d.t, o = this.toolOpts, mk = d.mk; this.live = null; this.fx.down = false; this.fx.act = performance.now();
      if (t === 'eraser') { this.annots.end(); this.requestFrame(); return; }
      if (t === 'note') { if (!d.moved) this.ev.noteAt && this.ev.noteAt(this._pg(d.i), d.start[0], d.start[1]); this.requestFrame(); return; }
      const tpl = L.TPL && L.TPL.isTpl(t); if (tpl && !d.moved) { const bx = L.TPL.defaultBox(t, d.start, d.asp); mk.a = bx[0]; mk.b = bx[1]; }
      const r4 = (v) => Math.round(v * 10000) / 10000; let added = false, snap = mk.type === 'ink' && o.auto && t !== 'hi' && L.TPL ? L.TPL.recognize(d.pts, d.asp) : null;
      this.pend.push({ i: d.i, mk }); setTimeout(() => { this.pend = this.pend.filter((q) => q.mk !== mk); this.requestFrame(); }, 2500);
      if (snap) { this.annots.add({ page: this._pg(d.i), type: 'shape', shape: snap.shape, color: o.color, w: mk.w, op: mk.op, a: snap.a, b: snap.b, dash: false, text: '' }); added = true; }
      else if (mk.type === 'ink') { this.annots.add({ page: this._pg(d.i), type: 'ink', tool: t, color: o.color, w: mk.w, op: mk.op, pts: d.pts.map(([x, y]) => [r4(x), r4(y)]), dash: false, text: '' }); added = true; }
      else if (tpl || Math.hypot(mk.b[0] - mk.a[0], (mk.b[1] - mk.a[1]) * d.asp) > 0.015) { this.annots.add({ page: this._pg(d.i), type: 'shape', shape: t, color: o.color, w: mk.w, op: mk.op, a: mk.a, b: mk.b, dash: !!o.dash, text: '' }); added = true; }
      if (!added) this.pend = this.pend.filter((q) => q.mk !== mk); this.requestFrame();
    }
    _drawOverlay() {
      const hasSel = !!this.sel, items = (this.live ? this.pend.concat([this.live]) : this.pend).slice(), ms = this.msel;
      if (ms && this.dr && this.dr.t === 'sel' && this.dr.patch) { const a = this.annots.items.find((x) => x.id === ms.id); if (a) items.push({ i: ms.i, mk: Object.assign({}, a, this.dr.patch) }); }
      const fxAct = this._fxOn() && (this.fx.down || performance.now() - this.fx.act < 1100 || this.fx.rip.length);
      if (!hasSel && !items.length && !ms && !fxAct && !(this.ov && this.ov.__dirty)) return;
      const o = this._ensureOv(), e = this.engine; if (o.width !== e.vw || o.height !== e.vh) { o.width = e.vw; o.height = e.vh; }
      const g = o.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, o.width, o.height); o.__dirty = hasSel || items.length > 0 || !!ms || !!fxAct; if (!o.__dirty) return;
      const lay = this.layout(), cam = e.camera, A = L.Annots;
      if (hasSel) {
        const sl = this.sel, slot = sl.i - this.cur, r = lay.rects[slot]; g.fillStyle = 'rgba(80,140,255,.38)';
        if (r) for (const [x, y, w, h] of sl.rects()) { this._strip(g, r, x, y, w, h); }
      }
      if (ms) { const bx = this._selBoxPx(ms); if (bx) { const d = this.dpr; g.save(); g.setLineDash([7 * d, 5 * d]); g.strokeStyle = '#7f8cff'; g.lineWidth = 2 * d; g.strokeRect(bx.x0, bx.y0, bx.x1 - bx.x0, bx.y1 - bx.y0); g.setLineDash([]);
        const cx = (bx.x0 + bx.x1) / 2, cy = (bx.y0 + bx.y1) / 2; for (const [hx, hy] of [[bx.x0, bx.y0], [cx, bx.y0], [bx.x1, bx.y0], [bx.x1, cy], [bx.x1, bx.y1], [cx, bx.y1], [bx.x0, bx.y1], [bx.x0, cy]]) { g.fillStyle = '#fff'; g.strokeStyle = '#7f8cff'; g.lineWidth = 2.5 * d; g.beginPath(); g.arc(hx, hy, 8 * d, 0, 7); g.fill(); g.stroke(); }
        const dx = bx.x1 + 4 * d, dy = bx.y0 - 30 * d; g.fillStyle = '#ff5a5f'; g.beginPath(); g.arc(dx, dy, 13 * d, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.6 * d; g.beginPath(); g.moveTo(dx - 5 * d, dy - 5 * d); g.lineTo(dx + 5 * d, dy + 5 * d); g.moveTo(dx + 5 * d, dy - 5 * d); g.lineTo(dx - 5 * d, dy + 5 * d); g.stroke(); g.restore(); } }
      for (const it of items) {
        const slot = it.i - this.cur, r = lay.rects[slot]; if (!r || slot < 0 || slot > 1 || it.mk.type === 'note') continue; const mk = it.mk, asp = r[3] / r[2];
        const [ox, oy] = cam.project(r[0], r[1]), [ex] = cam.project(r[0] + r[2], r[1]), s = (ex - ox) / 1000, st = A.strokeOf(mk);
        g.save(); g.setTransform(s, 0, 0, s, ox, oy); g.globalAlpha = st.op; g.globalCompositeOperation = st.hi ? 'multiply' : 'source-over';
        g.strokeStyle = L.HL_COLORS[mk.color] || '#000'; g.lineWidth = st.w; g.lineCap = st.cap; g.lineJoin = 'round'; g.setLineDash(mk.dash ? [st.w * 3, st.w * 2.4] : []);
        const pth = new Path2D(A.dOf(this._bent(mk, r, ox, oy, s, asp), asp)); g.stroke(pth);
        if (window.Lumen.PenFx && window.Lumen.PenFx.on && mk.tool === 'pen' && mk.type === 'ink') { g.globalAlpha = 0.24; g.strokeStyle = '#fff'; g.lineWidth = st.w * 0.3; g.translate(-st.w * 0.14, -st.w * 0.14); g.stroke(pth); }
        g.restore();
      }
      if (fxAct) { if (this._fxDraw(g)) this.requestFrame(); }
    }
    // ---- animated pen ------------------------------------------------------------------------------
    get PenTools() { return PEN_TOOLS; }
    _fxOn() { return !!(window.Lumen.PenFx && window.Lumen.PenFx.on && this.tool && PEN_TOOLS.has(this.tool)); }
    _fxDown(px, py) { if (!this._fxOn()) return; const f = this.fx; if (performance.now() - f.last > 900) { f.x = px; f.y = py; } f.tx = px; f.ty = py; f.down = true; f.act = performance.now(); f.rip.push({ x: px, y: py, t: performance.now() }); this.requestFrame(); }
    _fxMove(px, py) { if (!this._fxOn()) return; const f = this.fx; f.tx = px; f.ty = py; f.act = performance.now(); this.requestFrame(); }
    _fxHover(px, py) { if (!this._fxOn()) return; const f = this.fx; if (performance.now() - f.act > 900) { f.x = px; f.y = py; } f.tx = px; f.ty = py; f.act = performance.now(); this.requestFrame(); }
    _fxDraw(g) {
      const f = this.fx, now = performance.now(), dt = Math.min(0.05, (now - (f.last || now)) / 1000); f.last = now; if (!this._fxOn()) return false;
      const idle = f.down ? 0 : now - f.act, alpha = f.down ? 1 : Math.max(0, Math.min(1, 1 - (idle - 650) / 350)); if (alpha <= 0.01 && !f.rip.length) return false;
      const k = 1 - Math.exp(-dt * (f.down ? 42 : 16)), ox = f.x; f.x += (f.tx - f.x) * k; f.y += (f.ty - f.y) * k; f.vx += ((f.x - ox) / Math.max(dt, 0.004) - f.vx) * 0.25;
      f.lift += ((f.down ? 0 : 1) - f.lift) * (1 - Math.exp(-dt * 13));
      const cam = this.engine.camera, d = this.dpr, [wx, wy] = cam.unproject(f.x, f.y), [ax, ay] = cam.project(wx + 10, wy), [bx, by] = cam.project(wx, wy + 10), [qx, qy] = cam.project(wx, wy);
      let ex = [(ax - qx) / 10, (ay - qy) / 10], ey = [(bx - qx) / 10, (by - qy) / 10]; const n = Math.hypot(ex[0], ex[1]) || 1; ex = [ex[0] / n, ex[1] / n]; ey = [ey[0] / n, ey[1] / n];
      const az = [0.52, -0.85], el = (58 - 10 * f.lift) * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el);
      let vx = ex[0] * az[0] * ce + ey[0] * az[1] * ce, vy = ex[1] * az[0] * ce + ey[1] * az[1] * ce - se; const mag = Math.hypot(vx, vy) || 1, wob = Math.max(-0.2, Math.min(0.2, f.vx / 2600));
      const c = Math.cos(wob), s2 = Math.sin(wob), ux = vx / mag, uy = vy / mag;
      let shx = ex[0] * az[0] + ey[0] * az[1], shy = ex[1] * az[0] + ey[1] * az[1]; const sm = Math.hypot(shx, shy) || 1;
      g.save(); g.globalAlpha = alpha; const color = this.toolOpts.color || 'black';
      window.Lumen.PenFx.draw(g, { x: f.x, y: f.y, dx: ux * c - uy * s2, dy: ux * s2 + uy * c, len: Math.max(0.58, Math.min(1, mag * 1.05)), tool: this.tool, color, lift: f.lift, pulse: f.down ? 0.5 + 0.5 * Math.sin(now / 85) : 0, s: d * 0.95, shx: shx / sm, shy: shy / sm });
      g.restore(); f.rip = f.rip.filter((r) => window.Lumen.PenFx.ripple(g, r, color, d)); return true;
    }
    // move / resize a mark (tool 'sel')
    _selBoxPx(m) { const lay = this.layout(), r = lay.rects[m.i - this.cur]; if (!r) return null; const b = m.bb, [x0, y0] = this._onGlass(r, b[0], b[1]), [x1, y1] = this._onGlass(r, b[2], b[3]); return { x0, y0, x1, y1 }; }
    _selStart(e, p, px, py) {
      const S = L.Sel; let m = this.msel; p.pan = false;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (m && m.i - this.cur >= 0 && m.i - this.cur <= 1) {
        const bx = this._selBoxPx(m), h = bx && S.hitPx(bx, px, py, 30 * this.dpr);
        if (h === 'del') { const id = m.id; this.msel = null; this.annots.remove(id); this.requestFrame(); p.dead = true; return; }
        if (h) { this.dr = { id: e.pointerId, t: 'sel', mode: h, start: this._frac(px, py, m.rect), a0: JSON.parse(JSON.stringify(this.annots.items.find((x) => x.id === m.id))), bb0: m.bb.slice() }; const a = this.annots.items.find((x) => x.id === m.id); a._hide = true; this._refresh(m.i); return; }
      }
      this.msel = null; const h = this._pageHit(px, py, 0); if (!h) { p.dead = true; this.requestFrame(); return; }
      const asp = h.rect[3] / h.rect[2], hit = this.annots.hit(this._pg(h.i), h.x, h.y, asp, 0.03).find((a) => S.movable(a));
      if (hit) this.msel = { id: hit.id, i: h.i, rect: h.rect, asp, bb: S.box(hit, asp) };
      p.dead = true; this.requestFrame();
    }
    _selDrag(px, py) {
      const d = this.dr, m = this.msel; if (!m) return; const f = this._frac(px, py, m.rect);
      m.bb = L.Sel.drag(d.bb0, d.mode, f[0] - d.start[0], f[1] - d.start[1], m.asp); d.patch = L.Sel.patch(d.a0, d.bb0, m.bb); this.requestFrame();
    }
    _selRelease(d) {
      const m = this.msel; if (!m) return; const a = this.annots.items.find((x) => x.id === m.id); if (!a) { this.msel = null; return; }
      delete a._hide; const moved = d.patch && Math.abs(m.bb[0] - d.bb0[0]) + Math.abs(m.bb[1] - d.bb0[1]) + Math.abs(m.bb[2] - d.bb0[2]) + Math.abs(m.bb[3] - d.bb0[3]) > 0.002;
      if (moved) { this.pend.push({ i: m.i, mk: Object.assign({}, a, d.patch) }); const mk = this.pend[this.pend.length - 1].mk; setTimeout(() => { this.pend = this.pend.filter((q) => q.mk !== mk); this.requestFrame(); }, 2500); this.annots.update(m.id, d.patch); }
      else this._refresh(m.i);
      m.bb = L.Sel.box(this.annots.items.find((x) => x.id === m.id) || a, m.asp); this.requestFrame();
    }
    // text selection (long press, then drag)
    _lpClear(p) { const q = p || this.pointer; if (q && q.lp) { clearTimeout(q.lp); q.lp = 0; } }
    async _longPress(p) {
      p.lp = 0; if (this.pointer !== p || p.moved > 9 || this.tool && this.tool !== 'hand') return;
      const h = this._pageHit(p.x, p.y, 0); if (!h) return;
      const words = await this.src.words(this._pg(h.i)); if (this.pointer !== p || p.moved > 9) return;
      if (!words.length) { this.ev.hint && this.ev.hint('This page has no selectable text. It may be a scan - try OCR in the options.'); return; }
      const asp = h.rect[3] / h.rect[2], k = this._nearest(words, h.x, h.y, asp);
      if (k < 0 || k.d > 0.06) return;
      if (p.curl) { this.curl.cancel(); this.slot = null; p.curl = false; if (this.mode === 'focus') this.focusTarget = this.focus; }
      p.pan = false; p.selecting = true; p.pg = h; this._selSet(h.i, words, k.k, k.k); try { navigator.vibrate && navigator.vibrate(12); } catch (x) { /* ignore */ }
    }
    _nearest(words, x, y, asp) {
      let best = -1, bd = 9;
      for (let k = 0; k < words.length; k++) { const w = words[k], dx = Math.max(w.x - x, 0, x - (w.x + w.w)), dy = Math.max(w.y - y, 0, y - (w.y + w.h)) * asp, d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = k; } }
      return best < 0 ? -1 : { k: best, d: bd };
    }
    _selSet(i, words, a, b) {
      const self = this; this.sel = { i, words, a, b, lo() { return Math.min(this.a, this.b); }, hi() { return Math.max(this.a, this.b); },
        rects() { const out = []; let cur = null; for (let k = this.lo(); k <= this.hi(); k++) { const w = this.words[k]; if (cur && cur.ln === w.ln) { const x1 = Math.max(cur.x + cur.w, w.x + w.w), y0 = Math.min(cur.y, w.y), y1 = Math.max(cur.y + cur.h, w.y + w.h); cur.x = Math.min(cur.x, w.x); cur.w = x1 - cur.x; cur.y = y0; cur.h = y1 - y0; } else { cur = { x: w.x, y: w.y, w: w.w, h: w.h, ln: w.ln }; out.push(cur); } } return out.map((c) => [c.x, c.y, c.w, c.h]); },
        text() { let t = '', ln = -1; for (let k = this.lo(); k <= this.hi(); k++) { const w = this.words[k]; t += (t ? ' ' : '') + w.t; ln = w.ln; } return t; } };
      void self; this.requestFrame();
    }
    _selMove(px, py) {
      const sl = this.sel; if (!sl) return; const h = this._pageHit(px, py, 0.5); const r = h && h.i === sl.i ? h : null; let x, y, asp;
      const lay = this.layout(), rect = lay.rects[sl.i - this.cur]; if (!rect) return; const f = this._frac(px, py, rect); x = f[0]; y = f[1]; asp = rect[3] / rect[2]; void r;
      const k = this._nearest(sl.words, x, y, asp); if (k !== -1 && k.k !== sl.b) { sl.b = k.k; this.requestFrame(); }
    }
    _selEnd() {
      const sl = this.sel; if (!sl) return; const text = sl.text(), rects = sl.rects(); if (!text) { this.clearSel(); return; }
      this.ev.select && this.ev.select({ pages: [{ page: this._pg(sl.i), rects }], text, anchor: null });
    }
    rerender() { for (const i of [...this.tex.keys()]) this._refresh(i); }
    clearSel() { if (this.sel) { this.sel = null; this.requestFrame(); } }
    clearMsel() { if (this.msel && !this.dr) { this.msel = null; this.requestFrame(); } }

    // ---- touch input -----------------------------------------------------------------------
    /** The phone may take the drawing surface away (memory, a driver restart). Everything on it is gone, so it is built again and the
     *  book opens where it was; without this the 3D book stayed black until the app was closed (3.1). */
    _regained() {
      const old = this.engine, src = this.src, page = this.pageNumber - 1, e = new L.Engine(this.canvas); this.lost = false;
      for (const k of ['theme', 'edgeTone', 'grainMul', 'onTheme', 'lite', 'photoPaper', 'board', 'softBoard', 'cvMat']) e[k] = old[k];
      this.engine = e; this.tex.clear(); this.cvArt = null; this.curl.cancel(); this.slot = null; this.setQuality(this.requested || 'normal'); this.ev.regained && this.ev.regained();
      if (src) { this.src = null; this.open(src, page); }   // null: _reset() would close the document
    }
    _bind() {
      const c = this.canvas; c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); c.addEventListener('webglcontextrestored', () => this._regained());
      c.addEventListener('pointerdown', (e) => this._down(e));
      c.addEventListener('pointermove', (e) => this._move(e));
      c.addEventListener('pointerup', (e) => this._up(e));
      c.addEventListener('pointercancel', (e) => this._cancel(e));
      c.addEventListener('wheel', (e) => { // desktop / trackpad pinch: ctrl+wheel
        if (!this.src || this.readonly || !(e.ctrlKey || e.metaKey)) return; e.preventDefault();
        const [px, py] = this._pt(e); this._zoomBy(Math.exp(-e.deltaY * 0.01), px, py);
      }, { passive: false });
      window.addEventListener('resize', () => { this.resize(); this._emit(); });
      window.addEventListener('keydown', (e) => {
        if (!this.src || e.defaultPrevented || (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable=true]')) || document.querySelector('.sheet:not(.hidden)')) return;   // typing, or something open above the book
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { this._go(e.key === 'ArrowRight'); e.preventDefault(); }
        if (e.key === 'PageDown' || e.key === ' ' || e.key === 'PageUp') { this.go(e.key !== 'PageUp'); e.preventDefault(); }
      });
    }
    _pt(e) { const r = this.canvas.getBoundingClientRect(); return [(e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr]; }
    _ndc(px, py) { return [2 * px / this.engine.vw - 1, 1 - 2 * py / this.engine.vh]; }
    /** a point of the glass on the page, in page heights, and how far the line of sight moves there per page height above the book */
    _pageSpace(px, py, rect) { const c = this.engine.camera, [x, y] = c.unproject(px, py), [x1, y1] = c.unproject(px, py, rect[3]); return [(x - rect[0]) / rect[3], (y - rect[1]) / rect[3], (x1 - x) / rect[3], (y1 - y) / rect[3]]; }
    /** the page a turning leaf lies on, now: the drawing size may have changed since the finger went down (fewer pixels while the book moves) */
    _turnRect(p) { return this.slot ? this.layout().rects[this.slot.slotNo] : p.rect; }
    /** the finger takes the leaf on that side of the book where it lies on it */
    _grab(p, edgeRight, px, py) {
      const slot = this._beginSlot(edgeRight); if (!slot) return false;
      const lay = this.layout(), rect = lay.rects[slot.slotNo], at = this._pageSpace(px, py, rect);
      this.slot = slot; p.curl = true; p.rect = rect; this.curl.cancel();
      this.curl.beginDrag(slot.edgeRight, at[1], lay.pw / lay.ph, slot.forward, at[0]); this.requestFrame(); return true;
    }
    _zoomBy(f, px, py) {
      const z = Math.min(Math.max(this.zoom * f, 1), 5), [nx, ny] = this._ndc(px, py), k = z / this.zoom;
      this.zoom = this.zoomT = z; this.pan = this._clampPan([nx - (nx - this.pan[0]) * k, ny - (ny - this.pan[1]) * k], z); this.panT = this.pan.slice();
      clearTimeout(this._zt); this._zt = setTimeout(() => this._zoomSettled(), 160); this.ev.zoomChange && this.ev.zoomChange(z); this.requestFrame();
    }
    _beginPinch() {
      this._lpClear(); if (this.dr) { if (this.dr.t === 'eraser') this.annots.end(); this.dr = null; this.live = null; }
      if (this.pointer && this.pointer.curl) { this.curl.cancel(); this.slot = null; if (this.mode === 'focus') this.focusTarget = this.focus; }
      this.pointer = null;
      const [a, b] = [...this.pts.values()];
      this.gest = { d0: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), m0: [(a.x + b.x) / 2, (a.y + b.y) / 2], z0: this.zoom, pan0: this.pan.slice() };
      this.zoomT = this.zoom; this.panT = this.pan.slice(); this.requestFrame();
    }
    _abortPointer() { // a second finger arrived but pinching is off (read-only): the first finger must not become a swipe
      const p = this.pointer; if (!p) return;
      if (p.curl) { this.curl.cancel(); this.slot = null; if (this.mode === 'focus') this.focusTarget = this.focus; this.requestFrame(); }
      p.dead = true; p.curl = false;
    }
    _down(e) {
      if (!this.src) return;
      if (e.pointerType === 'pen') this.penSeen = true;
      if (this.dr && this.dr.pen && e.pointerType === 'touch') return; // palm resting while the pen draws
      try { this.canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      const [px, py] = this._pt(e); this.pts.set(e.pointerId, { x: px, y: py });
      if (this.pts.size === 2) { if (this.readonly) this._abortPointer(); else this._beginPinch(); return; }
      if (this.pts.size > 2 || this.pointer) return;
      const p = { id: e.pointerId, x0: px, y0: py, t0: performance.now(), x: px, y: py, curl: false, moved: 0, pan: !this.readonly && this.zoom > 1.02, lx: px, ly: py };
      this.pointer = p;
      if (this.sel) { this.clearSel(); this.ev.selClear && this.ev.selClear(); }
      if (this.tool && this.tool !== 'hand' && !this.readonly) {
        if (e.pointerType === 'touch' && this.penSeen) { p.dead = true; return; } // a pen is in use: fingers only zoom / move
        p.pan = false; this._drawStart(e, p, px, py); return;
      }
      if (this.src.words && !this.curl.busy) {
        // a timer that fires late means the phone hung: the finger's moves are still queued and must be heard before this counts as a long press
        const due = p.t0 + 430, press = () => { if (!p.late && performance.now() - due > 50) { p.late = true; p.lp = setTimeout(press, 120); } else this._longPress(p); };
        p.lp = setTimeout(press, 430);
      }
      if (p.pan || this.curl.busy) return;
      const lay = this.layout();
      // which outer edge is grabbable? landscape: both; portrait: the outer edge of the focused page
      let edgeRight = null; const [wx] = this.engine.camera.unproject(px, py);
      const zone = 0.38 * lay.pw, [rl, rr] = lay.rects;
      const inY = py >= lay.y - lay.ph * 0.05 && py <= lay.y + lay.ph * 1.05;
      if (inY) {
        const canR = this.mode === 'spread' || this.focus === 1, canL = this.mode === 'spread' || this.focus === 0;
        if (canR && wx >= rr[0] + rr[2] - zone && wx <= rr[0] + rr[2] + lay.pw * 0.2) edgeRight = true;
        else if (canL && wx <= rl[0] + zone && wx >= rl[0] - lay.pw * 0.2) edgeRight = false;
      }
      if (edgeRight === null) return;
      this._grab(p, edgeRight, px, py);
    }
    /** a pull that starts anywhere else on a page takes the leaf at that very point, as soon as it is clearly sideways and towards the spine */
    _grabInside(p, px, py) {
      const dx = px - p.x0, dy = py - p.y0; if (p.nograb || p.pan || p.selecting || (this.tool && this.tool !== 'hand') || this.curl.busy || this.zoom > 1.02 || p.moved < 9) return;
      if (Math.abs(dx) < Math.abs(dy) * 0.45) { if (p.moved > 26) p.nograb = true; return; }
      const lay = this.layout(), [x, y] = this.engine.camera.unproject(p.x0, p.y0), right = dx < 0, r = lay.rects[right ? 1 : 0]; if (this.mode === 'focus' && this.focus !== (right ? 1 : 0)) return;
      if (x < r[0] || x > r[0] + r[2] || y < r[1] || y > r[1] + r[3]) return; if (!this._grab(p, right, p.x0, p.y0)) p.nograb = true;
    }
    _move(e) {
      if (!this.pointer && e.pointerType === 'pen' && this.tool && PEN_TOOLS.has(this.tool)) { const q = this._pt(e); this._fxHover(q[0], q[1]); }
      const pt = this.pts.get(e.pointerId); if (!pt) return;
      const [px, py] = this._pt(e); pt.x = px; pt.y = py;
      if (this.gest && this.pts.size >= 2) {
        const [a, b] = [...this.pts.values()], g = this.gest, d = Math.hypot(a.x - b.x, a.y - b.y), m = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        const z = Math.min(Math.max(g.z0 * d / g.d0, 1), 5), k = z / g.z0, n0 = this._ndc(g.m0[0], g.m0[1]), n1 = this._ndc(m[0], m[1]);
        this.zoom = this.zoomT = z; this.pan = this._clampPan([n1[0] - (n0[0] - g.pan0[0]) * k, n1[1] - (n0[1] - g.pan0[1]) * k], z); this.panT = this.pan.slice();
        this.ev.zoomChange && this.ev.zoomChange(z); this.requestFrame(); return;
      }
      const p = this.pointer; if (!p || p.id !== e.pointerId) return;
      p.moved = Math.max(p.moved, Math.hypot(px - p.x0, py - p.y0) / this.dpr);
      if (p.moved > 9 && p.lp) this._lpClear(p);
      if (this.dr && this.dr.id === e.pointerId) { const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const ce of (all.length ? all : [e])) { const q = this._pt(ce); this._drawMove(q[0], q[1]); } return; }
      if (p.selecting) { this._selMove(px, py); return; }
      if (p.pan) {
        this.pan = this._clampPan([this.pan[0] + 2 * (px - p.lx) / this.engine.vw, this.pan[1] - 2 * (py - p.ly) / this.engine.vh], this.zoom); this.panT = this.pan.slice();
        p.lx = px; p.ly = py; this.requestFrame(); return;
      }
      p.x = px; p.y = py; if (!p.curl) this._grabInside(p, px, py);
      if (p.curl) { this.curl.dragTo(this._pageSpace(px, py, this._turnRect(p))); this.requestFrame(); }
    }
    _endPointer(id) {
      this.pts.delete(id);
      if (this.gest && this.pts.size < 2) {
        this.gest = null; this.zoomT = this.zoom; this.panT = this.pan.slice();
        if (this.zoom < 1.06) this.resetZoom(false); else this._zoomSettled();
        const rest = [...this.pts.entries()][0]; // the finger still down keeps panning
        if (rest) this.pointer = { id: rest[0], x0: rest[1].x, y0: rest[1].y, t0: 0, x: rest[1].x, y: rest[1].y, curl: false, moved: 999, pan: this.zoom > 1.02, lx: rest[1].x, ly: rest[1].y, dead: true };
        return true;
      }
      return false;
    }
    _up(e) {
      const wasGesture = !!this.gest; const p = this.pointer;
      if (this._endPointer(e.pointerId)) return;
      if (wasGesture || !p || p.id !== e.pointerId) { if (p && p.id === e.pointerId) this.pointer = null; return; }
      this.pointer = null; this._lpClear(p); if (p.dead) return;
      if (this.dr && this.dr.id === e.pointerId) { this._drawEnd(); return; }
      if (p.selecting) { this._selEnd(); return; }
      const [px, py] = this._pt(e), dx = (px - p.x0) / this.dpr, dy = (py - p.y0) / this.dpr, dt = performance.now() - p.t0;
      const tap = p.moved < 10 && dt < 380;
      if (p.pan) { if (tap) this._tap(px, py, true); return; }
      if (p.curl) {
        if (tap) { this.curl.cancel(); this.slot = null; this._tap(px, py, false); return; }
        this.curl.dragTo(this._pageSpace(px, py, this._turnRect(p))); const d = this.curl.finishDrag();
        if (d === 'complete' && this.mode === 'focus') this.focusTarget = this.slot.forward ? 0 : 1;
        this.requestFrame(); return;
      }
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) this._go(dx < 0);
      else if (tap) this._tap(px, py, false);
    }
    _cancel(e) {
      const p = this.pointer; if (this._endPointer(e.pointerId)) return;
      if (!p || p.id !== e.pointerId) return; this.pointer = null; this._lpClear(p);
      if (this.dr) { if (this.dr.t === 'eraser') this.annots.end(); this.dr = null; this.live = null; this.requestFrame(); }
      if (p.selecting) this._selEnd();
      if (p.curl) { this.curl.finishDrag(true); this.requestFrame(); }
    }
    _tap(px, py, zoomed) {
      if (this.ev.liveTap && !this.readonly) { const h = this._pageHit(px, py, 0); if (h && this.ev.liveTap(this._pg(h.i), h.x, h.y)) { this.lastTap = null; return; } }
      const f = px / this.engine.vw, now = performance.now(), L0 = this.lastTap;
      const center = zoomed || (f >= 0.28 && f <= 0.72);
      if (center && !this.readonly && L0 && now - L0.t < 320 && Math.hypot(px - L0.x, py - L0.y) / this.dpr < 40) { // double tap: zoom in / back out
        this.lastTap = null; const [nx, ny] = this._ndc(px, py);
        if (this.zoom > 1.05) this.resetZoom(false); else this.setZoomTarget(2.6, nx, ny);
        this.ev.toggleChrome && this.ev.toggleChrome(); // undo the first tap's toggle
        return;
      }
      this.lastTap = center ? { t: now, x: px, y: py } : null;
      if (!zoomed && f < 0.28) this._go(false); else if (!zoomed && f > 0.72) this._go(true); else this.ev.toggleChrome && this.ev.toggleChrome();
    }
  }
  L.Reader = Reader;
})();
