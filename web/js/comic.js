/* Pagae 3.0 - the comic reader: full-screen picture pages for CBZ files and for EPUBs that are books of pictures.
 * Pages are <img> elements over the files' own bytes, so the browser decodes, scales and keeps them on the GPU: zooming stays as
 * sharp as the scan, and one page costs no canvas. Two ways to read: page by page (swipe or tap; one page or a spread, left to
 * right or right to left, wide scans cut into their two pages) and a long strip (webtoons).
 * It answers to the same calls as L.Reader (goTo, go, visiblePages, count, cur, src ...), so contents, bookmarks, Efai, focus
 * mode and volume keys work unchanged. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const KEEP = 4, MAXZ = 6, WIDE = 1.15, KEY = 'pagae.comic';
  const DEF = { flow: 'auto', dir: 'auto', pages: 'auto', cover: true, split: true, fit: 'page', bg: 'black', gap: false };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const calm = () => document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0.66; };

  /** settings: the defaults of the phone, then what was chosen for this book (direction and flow belong to a book) */
  const settings = {
    get(id) { const o = load(); return Object.assign({}, DEF, o.all, id && o.books && o.books[id]); },
    set(id, k, v) { const o = load(); if (id && (k === 'dir' || k === 'flow')) { o.books = o.books || {}; o.books[id] = Object.assign({}, o.books[id], { [k]: v }); const ids = Object.keys(o.books); while (ids.length > 200) delete o.books[ids.shift()]; } else o.all = Object.assign({}, o.all, { [k]: v }); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } },
  };

  /** pages -> what is shown at once: [{ p: page, half: '' | 'L' | 'R' }, ...] from left to right. Pure, used by the tests. */
  function layout(aspects, o) {
    const out = [], wide = (i) => aspects[i] > WIDE && !(median(aspects) > WIDE);
    for (let i = 0; i < aspects.length; i++) {
      if (o.double) {
        if (wide(i) || (o.cover && i === 0) || i + 1 >= aspects.length || wide(i + 1)) { out.push([{ p: i, half: '' }]); continue; }
        out.push(o.rtl ? [{ p: i + 1, half: '' }, { p: i, half: '' }] : [{ p: i, half: '' }, { p: i + 1, half: '' }]); i++;
      } else if (o.split && wide(i)) { const h = [[{ p: i, half: 'L' }], [{ p: i, half: 'R' }]]; out.push(...(o.rtl ? h.reverse() : h)); }
      else out.push([{ p: i, half: '' }]);
    }
    return out;
  }

  class Comic {
    constructor(root, ev) {
      this.root = root; this.ev = ev || {}; this.stage = root.querySelector('.cx-stage'); this.src = null; this.cur = 0; this.mode = 'comic'; this.zoom = 1; this.x = this.y = 0; this.views = []; this.v = 0; this.tok = 0; this.pics = new Map(); this.aspects = [];
      this._bind();
    }
    get count() { return this.src ? this.src.count : 0; } get current() { return this.cur; } get pageNumber() { return this.cur + 1; }
    get canNext() { return this.strip ? this.cur < this.count - 1 : this.v < this.views.length - 1; }
    visiblePages() { if (!this.src) return []; if (this.strip) return [this.cur]; const v = this.views[this.v]; return v ? [...new Set(v.map((s) => s.p))].sort((a, b) => a - b) : [this.cur]; }
    // calls of L.Reader that have no meaning here
    setTool() {} refreshPage() {} rerender() {} clearSel() {} requestFrame() {} setQuality() {} closeCover() {}
    setReadonly(on) { this.readonly = !!on; if (on) this.resetZoom(); }

    async open(src, page, id) {
      this._reset(); const my = ++this.tok; this.src = src; this.id = id; this.cur = clamp(page || 0, 0, src.count - 1); this.opt = settings.get(id);
      const guess = src.aspect || 0.66; this.aspects = new Array(src.count).fill(guess); this.known = new Array(src.count).fill(false);
      // the pages around the reader's place are measured before the first picture, the rest while reading
      const near = []; for (let k = 0; k < 6; k++) for (const i of k ? [this.cur + k, this.cur - k] : [this.cur]) if (i >= 0 && i < src.count) near.push(i);
      const tall = []; for (let k = 0; k < 5; k++) tall.push(Math.floor(k * (src.count - 1) / 4)); await Promise.all([...new Set(near.concat(tall))].map((i) => this._measure(i))); if (my !== this.tok) return;
      const seen = this.aspects.filter((a, i) => this.known[i]); this.webtoon = median(seen) < 0.42;
      this._layout(); this._emit();
      (async () => { let n = 0; for (let i = 0; i < src.count && my === this.tok; i++) if (!this.known[i]) { await this._measure(i); if (++n % 24 === 0) await new Promise((r) => setTimeout(r)); } if (my === this.tok && n) this._relayout(); })();
    }
    async _measure(i) { if (this.known[i]) return; const src = this.src; try { const p = src.plate && await src.plate(i); if (src === this.src && p) this.aspects[i] = p.size[0] / p.size[1]; } catch (e) { /* the guess stays */ } if (src === this.src) this.known[i] = true; }
    set(k, v) { settings.set(this.id, k, v); this.opt = settings.get(this.id); if (this.src) this._layout(); }
    get rtl() { return this.opt.dir === 'auto' ? !!(this.src && this.src.rtl) : this.opt.dir === 'rtl'; }
    get strip() { return !!this.opt && (this.opt.flow === 'auto' ? !!this.webtoon : this.opt.flow === 'strip'); }
    get double() { return !this.strip && (this.opt.pages === 'auto' ? this.stage.clientWidth > this.stage.clientHeight * 1.12 : this.opt.pages === 'two'); }

    _views() { return layout(this.aspects, { double: this.double, rtl: this.rtl, cover: this.opt.cover, split: this.opt.split }); }
    _layout() {
      this.zoom = 1; this.x = this.y = 0; this._zoomEv(); this.root.dataset.bg = this.opt.bg; this.root.classList.toggle('strip', this.strip); this.stage.innerHTML = ''; this.slides = null; this.boxes = null;
      if (this.strip) return this._strip();
      const half = this.views[this.v] && this.views[this.v][0]; this.views = this._views(); this.v = Math.max(0, this.views.findIndex((v) => v.some((s) => s.p === this.cur && (!half || half.p !== s.p || half.half === s.half)))); if (!this.views[this.v] || !this.views[this.v].some((s) => s.p === this.cur)) this.v = Math.max(0, this.views.findIndex((v) => v.some((s) => s.p === this.cur)));
      this.track = document.createElement('div'); this.track.className = 'cx-track'; this.stage.appendChild(this.track); this.slides = new Map(); this._show();
    }
    _relayout() { if (this.strip) { this._boxSizes(); return; } const a = JSON.stringify(this.views), b = this._views(); if (a !== JSON.stringify(b) && this.zoom === 1) this._layout(); }

    // ---- pictures --------------------------------------------------------------------------------------------------
    /** the picture of page i as something to put on the screen: an <img> of the original, or a canvas for pages with text */
    async _url(i) {
      let e = this.pics.get(i); if (e) return e.ready;
      e = { url: null }; this.pics.set(i, e); const src = this.src;
      e.ready = (async () => {
        try { const p = src.plate && await src.plate(i), b = p && p.blob && await p.blob(); if (b) { const u = URL.createObjectURL(b); if (this.src !== src || this.pics.get(i) !== e) { URL.revokeObjectURL(u); return null; } e.url = u; return u; } } catch (x) { /* drawn below */ }
        return null;
      })(); return e.ready;
    }
    async _put(el, i) {
      const src = this.src, u = await this._url(i); if (this.src !== src || !el.isConnected) return; let node = null;
      if (u) { node = new Image(); node.decoding = 'async'; node.draggable = false; node.alt = ''; node.src = u; try { await node.decode(); } catch (e) { node = null; } }
      if (!node) { const h = Math.min(2600, Math.round((this.strip ? this.stage.clientWidth / this.aspects[i] : this.stage.clientHeight) * Math.min(3, devicePixelRatio || 1) * 1.2)); try { node = await src.render(i, h); } catch (e) { node = null; } }
      if (this.src !== src || !el.isConnected || !node) return; node.className = 'cx-pic'; el.replaceChildren(node); el.classList.add('in');
    }
    _free(from, to) { for (const [i, e] of this.pics) if (i < from || i > to) { this.pics.delete(i); if (e.url) URL.revokeObjectURL(e.url); } }

    // ---- page by page ----------------------------------------------------------------------------------------------
    _size(view) { // the box of a view on this screen: { w, h } and each pane's width
      const W = this.stage.clientWidth, H = this.stage.clientHeight, as = view.map((s) => this.aspects[s.p] * (s.half ? 0.5 : 1)), sum = as.reduce((a, b) => a + b, 0);
      let h = H; if (h * sum > W) h = W / sum; if (this.opt.fit === 'width' || (as.length === 1 && as[0] < 0.42)) h = W / sum; return { w: h * sum, h, ws: as.map((a) => a * h) };
    }
    _slide(n) {
      let s = this.slides.get(n); if (s) return s; const view = this.views[n]; if (!view) return null; const z = this._size(view), el = document.createElement('div'); el.className = 'cx-slide';
      const body = document.createElement('div'); body.className = 'cx-body'; body.style.width = z.w + 'px'; body.style.height = z.h + 'px'; el.appendChild(body);
      s = { el, body, z, n }; view.forEach((p, k) => { const pane = document.createElement('div'); pane.className = 'cx-pane' + (p.half ? ' half ' + p.half : ''); pane.style.width = z.ws[k] + 'px'; body.appendChild(pane); s['p' + k] = pane; });
      el.style.transform = `translateX(${(this.rtl ? -1 : 1) * n * 100}%)`; this.track.appendChild(el); this.slides.set(n, s); view.forEach((p, k) => this._put(s['p' + k], p.p)); this._place(s, 1, 0, null); return s;
    }
    /** pan and zoom of one slide; ty null: start at its top (long pages) or centred */
    _place(s, zoom, x, y) {
      const W = this.stage.clientWidth, H = this.stage.clientHeight, w = s.z.w * zoom, h = s.z.h * zoom, mx = Math.max(0, (w - W) / 2), my = Math.max(0, (h - H) / 2);
      x = clamp(x, -mx, mx); y = y === null ? my : clamp(y, -my, my); s.body.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${zoom})`; return [x, y, mx, my];
    }
    _show(from) {
      const n = this.v, keep = [n, n + 1, n - 1].filter((k) => k >= 0 && k < this.views.length); for (const k of keep) this._slide(k);
      for (const [k, s] of this.slides) if (Math.abs(k - n) > 1) { s.el.remove(); this.slides.delete(k); }
      const v = this.views[n]; if (!v) return; const ps = v.map((s) => s.p); if (!ps.includes(this.cur)) this.cur = Math.min(...ps); this._free(Math.min(...ps) - KEEP, Math.max(...ps) + KEEP);
      const s = this.slides.get(n); [this.x, this.y] = this._place(s, this.zoom, 0, null); this._shift(0, from !== undefined && !calm());
      const far = this.views[n + 2]; if (far) this._url(far[0].p);   // the page after next is read from the file early
    }
    _shift(dx, smooth) { const W = this.stage.clientWidth, base = (this.rtl ? 1 : -1) * this.v * W; this.track.style.transition = smooth ? 'transform .26s cubic-bezier(.22,.8,.3,1)' : 'none'; this.track.style.transform = `translate3d(${base + dx}px,0,0)`; }
    /** dir: +1 to the next page of the story, -1 back */
    _turn(dir) {
      const n = this.v + dir; if (n < 0 || n >= this.views.length) { this._bump(dir); return false; }
      if (this.zoom !== 1) { this.zoom = 1; this._zoomEv(); } const old = this.v; this.v = n; this.cur = Math.min(...this.views[n].map((s) => s.p)); this._show(old); this._emit(); return true;
    }
    _bump(dir) { if (calm()) { this._shift(0, false); return; } const k = (this.rtl ? 1 : -1) * dir * 26; this._shift(k, true); setTimeout(() => this.track && this._shift(0, true), 130); if (dir > 0 && this.ev.end) this.ev.end(); }

    // ---- long strip ------------------------------------------------------------------------------------------------
    _strip() {
      const box = this.scroller = document.createElement('div'); box.className = 'cx-scroll'; const inner = this.inner = document.createElement('div'); inner.className = 'cx-strip' + (this.opt.gap ? ' gap' : ''); box.appendChild(inner); this.stage.appendChild(box);
      this.boxes = this.aspects.map((a, i) => { const d = document.createElement('div'); d.className = 'cx-box'; d.dataset.i = i; inner.appendChild(d); return d; }); this._boxSizes(true);
      let raf = 0; box.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; this._stripSee(); }); }, { passive: true });
    }
    _boxSizes(first) {
      const box = this.scroller, w = Math.min(box.clientWidth, Math.max(520, box.clientHeight * 0.72)) * this.zoom, old = this.tops && !first ? (box.scrollTop - this.tops[this.cur]) / this.hs[this.cur] : 0; this.tops = []; this.hs = []; let y = 0; const g = this.opt.gap ? 10 : 0;
      this.inner.style.width = w + 'px'; this.boxes.forEach((d, i) => { const h = w / this.aspects[i]; d.style.height = h + 'px'; this.tops.push(y); this.hs.push(h); y += h + g; }); box.scrollTop = this.tops[this.cur] + old * this.hs[this.cur]; this._stripSee();
    }
    _stripSee() {
      const box = this.scroller; if (!box || !this.src) return; const y = box.scrollTop, H = box.clientHeight, mid = y + H * 0.4; let i = this.cur; while (i > 0 && this.tops[i] > mid) i--; while (i < this.count - 1 && this.tops[i + 1] <= mid) i++;
      let a = i, b = i; while (a > 0 && this.tops[a] > y - H * 1.5) a--; while (b < this.count - 1 && this.tops[b + 1] < y + H * 3) b++;
      for (const d of this.inner.querySelectorAll('.cx-box.on')) if (+d.dataset.i < a || +d.dataset.i > b) { d.classList.remove('on', 'in'); d.replaceChildren(); }
      for (let k = a; k <= b; k++) if (!this.boxes[k].classList.contains('on')) { this.boxes[k].classList.add('on'); this._put(this.boxes[k], k); } this._free(a - 1, b + 1);
      if (y + H >= box.scrollHeight - 2) i = this.count - 1; if (i !== this.cur) { this.cur = i; this._emit(); }
    }

    // ---- moving ----------------------------------------------------------------------------------------------------
    goTo(i, smooth) {
      if (!this.src) return; i = clamp(i | 0, 0, this.count - 1); this.cur = i;
      if (this.strip) { this.scroller.scrollTo({ top: this.tops[i], behavior: smooth === true && !calm() ? 'smooth' : 'auto' }); this._stripSee(); this._emit(); return; }
      const n = this.views.findIndex((v) => v.some((s) => s.p === i)); if (n < 0) return; if (this.zoom !== 1) { this.zoom = 1; this._zoomEv(); } const near = Math.abs(n - this.v) === 1; this.v = n; this._show(near ? n : undefined); this._emit();
    }
    go(fwd) { if (!this.src) return; if (this.strip) { const b = this.scroller; b.scrollBy({ top: (fwd ? 1 : -1) * b.clientHeight * 0.85, behavior: calm() ? 'auto' : 'smooth' }); return; } this._turn(fwd ? 1 : -1); }
    step(d) { this.go(d > 0); }
    _emit() { this.ev.change && this.ev.change({ page: this.cur, count: this.count, cur: this.cur, mode: 'comic', pages: this.visiblePages() }); }
    _zoomEv() { this.ev.zoomChange && this.ev.zoomChange(this.zoom); }

    // ---- zoom ------------------------------------------------------------------------------------------------------
    resetZoom() { this.setZoom(1); }
    setZoom(z, cx, cy, smooth) {
      if (!this.src) return; z = clamp(z, 1, MAXZ); const W = this.stage.clientWidth, H = this.stage.clientHeight; if (cx === undefined) { cx = W / 2; cy = H / 2; }
      if (this.strip) { const b = this.scroller, k = z / this.zoom, sx = b.scrollLeft + cx, sy = b.scrollTop + cy, old = this.inner.offsetLeft; this.zoom = z; this._boxSizes(); b.scrollLeft = (sx - old) * k - cx + this.inner.offsetLeft; b.scrollTop = sy * k - cy; this._zoomEv(); return; }
      const s = this.slides.get(this.v), k = z / this.zoom, px = cx - W / 2, py = cy - H / 2; this.zoom = z; s.body.style.transition = smooth && !calm() ? 'transform .2s ease-out' : 'none'; [this.x, this.y] = this._place(s, z, px - (px - this.x) * k, py - (py - this.y) * k); this._zoomEv();
    }
    /** double tap: as wide as the screen (portrait pages in landscape), or 2.2 times */
    _toggleZoom(x, y) { if (this.zoom > 1.05) return this.setZoom(1, x, y, true); const s = this.slides && this.slides.get(this.v), fill = s ? this.stage.clientWidth / s.z.w : 1; this.setZoom(fill > 1.35 ? Math.min(3, fill) : 2.2, x, y, true); }

    // ---- fingers ---------------------------------------------------------------------------------------------------
    _bind() {
      const st = this.stage, pts = new Map(); let g = null, tapT = 0, last = null;
      const at = (e) => { const r = st.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const tap = (x, y) => {
        const W = st.clientWidth, side = x < W * 0.27 ? -1 : x > W * 0.73 ? 1 : 0;
        if (side && !this.strip && this.zoom <= 1.05) { clearTimeout(tapT); last = null; this._turn(this.rtl ? -side : side); return; }
        if (last && performance.now() - last.t < 290 && Math.hypot(x - last.x, y - last.y) < 44) { clearTimeout(tapT); last = null; if (!this.readonly) this._toggleZoom(x, y); return; }
        last = { t: performance.now(), x, y }; clearTimeout(tapT); tapT = setTimeout(() => { last = null; this.ev.toggleChrome && this.ev.toggleChrome(); }, 295);
      };
      const startPinch = () => { const [a, b] = [...pts.values()]; g = { pinch: true, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: this.zoom, moved: true }; };
      st.addEventListener('pointerdown', (e) => {
        if (!this.src || (e.pointerType === 'mouse' && e.button)) return; pts.set(e.pointerId, at(e)); if (!this.strip) { try { st.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } }
        if (pts.size === 2 && !this.readonly) { if (g && !this.strip) this._shift(0, false); startPinch(); return; } if (pts.size > 2) return; const [x, y] = at(e); g = { x0: x, y0: y, ox: this.x, oy: this.y, t: performance.now(), moved: false, axis: '', px: x, pt: performance.now(), vx: 0 };
        const s = !this.strip && this.slides && this.slides.get(this.v); if (s) s.body.style.transition = 'none';
      });
      st.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId) || !g) return; pts.set(e.pointerId, at(e));
        if (g.pinch) { if (pts.size < 2) return; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!g.raf) g.raf = requestAnimationFrame(() => { if (g) g.raf = 0; if (g && g.pinch) this.setZoom(g.z * d / g.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }); return; }
        const [x, y] = pts.get(e.pointerId), dx = x - g.x0, dy = y - g.y0; if (!g.moved && Math.hypot(dx, dy) < 9) return; if (!g.moved) { g.moved = true; g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; } if (this.strip) return;
        const now = performance.now(); if (now > g.pt) { g.vx = 0.6 * g.vx + 0.4 * (x - g.px) / (now - g.pt); g.px = x; g.pt = now; }
        const s = this.slides.get(this.v), mx = Math.max(0, (s.z.w * this.zoom - st.clientWidth) / 2), tall = s.z.h * this.zoom > st.clientHeight + 1;
        if (this.zoom > 1.02 || (tall && g.axis === 'y')) { const wx = g.ox + dx; [this.x, this.y] = this._place(s, this.zoom, wx, g.oy + dy); g.over = this.zoom > 1.02 && g.axis === 'x' ? wx - clamp(wx, -mx, mx) : 0; if (g.over) this._shift(g.over * 0.55, false); else this._shift(0, false); }
        else if (g.axis === 'x') { const end = (this.rtl ? -dx : dx) > 0 ? this.v === 0 : this.v >= this.views.length - 1; g.over = dx; this._shift(end ? dx * 0.28 : dx, false); }
      });
      const up = (e) => {
        if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (!g) return;
        if (g.pinch) { if (!pts.size) { const z = this.zoom; g = null; if (z < 1.08) this.setZoom(1, undefined, undefined, true); } return; }
        const s = g; g = null; if (e.type === 'pointercancel') { if (!this.strip) this._shift(0, true); return; }
        if (!s.moved) { if (performance.now() - s.t < 450) tap(p[0], p[1]); return; } if (this.strip || !s.over) return;
        const W = st.clientWidth, far = Math.abs(s.over) > W * (this.zoom > 1.02 ? 0.2 : 0.22) || (Math.abs(s.vx) > 0.45 && Math.sign(s.vx) === Math.sign(s.over) && Math.abs(s.over) > 24);
        if (far) { const dir = (s.over < 0 ? 1 : -1) * (this.rtl ? -1 : 1); if (this.v + dir >= 0 && this.v + dir < this.views.length) { this._turn(dir); return; } if (dir > 0 && this.ev.end) this.ev.end(); } this._shift(0, true);
      };
      st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
      st.addEventListener('wheel', (e) => { if (!this.src) return; if (e.ctrlKey) { e.preventDefault(); this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.004), ...at(e)); } else if (!this.strip) { e.preventDefault(); const n = performance.now(); if (n - (this._wt || 0) > 220 && Math.abs(e.deltaY) > 8) { this._wt = n; this.go(e.deltaY > 0); } } }, { passive: false });
      window.addEventListener('keydown', (e) => {
        if (!this.src || this.root.classList.contains('hidden') || (e.target.closest && e.target.closest('input,textarea,select,.sheet'))) return; const k = e.key;
        if (k === 'ArrowRight' || k === 'ArrowLeft') this.go((k === 'ArrowRight') !== this.rtl); else if (k === 'PageDown' || k === ' ' || k === 'ArrowDown') this.go(true); else if (k === 'PageUp' || k === 'ArrowUp') this.go(false); else if (k === 'Home') this.goTo(0); else if (k === 'End') this.goTo(this.count - 1); else if (k === '+' || k === '=') this.setZoom(this.zoom * 1.25); else if (k === '-') this.setZoom(this.zoom / 1.25); else return; e.preventDefault();
      });
      let rz = 0, size = ''; new ResizeObserver(() => { const z = st.clientWidth + 'x' + st.clientHeight; if (!this.src || !st.clientWidth || z === size) return; size = z; clearTimeout(rz); rz = setTimeout(() => this.src && this._layout(), 60); }).observe(st);
    }
    _reset() { this.tok++; this._free(1, 0); this.pics.clear(); this.stage.innerHTML = ''; this.src = null; this.views = []; this.v = 0; this.tops = null; this.scroller = null; this.slides = null; this.boxes = null; this.zoom = 1; this.x = this.y = 0; }
    close() { this._reset(); }
  }
  L.Comic = Comic; L.comic = { settings, layout };
})();
