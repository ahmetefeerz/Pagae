/* Lumen PDF viewer: continuous vertical scrolling, pinch zoom, a high-quality night theme, selectable text and highlights.
 * Pages are laid out up front (CSS aspect-ratio), rendered lazily and released when far away. */
(function () {
  'use strict';
  const HANDLES_HTML = '<i class="h nw"></i><i class="h n"></i><i class="h ne"></i><i class="h e"></i><i class="h se"></i><i class="h s"></i><i class="h sw"></i><i class="h w"></i><b class="x">×</b>';
  const L = (window.Lumen = window.Lumen || {});
  const TONES = {
    night: { bg: [11, 11, 14], fg: [231, 233, 238], surround: '#000000', inv: 1 },
    charcoal: { bg: [30, 31, 36], fg: [228, 226, 220], surround: '#0d0e11', inv: 1 },
    oled: { bg: [0, 0, 0], fg: [224, 224, 224], surround: '#000000', inv: 1 },
    sepia: { bg: [243, 234, 215], fg: [58, 44, 28], surround: '#26221b' },
    warm: { bg: [250, 242, 225], fg: [52, 42, 32], surround: '#1b1914' },
    vintage: { bg: [233, 219, 186], fg: [66, 50, 34], surround: '#241e15' },
    gray: { bg: [228, 230, 233], fg: [30, 33, 40], surround: '#14161c' },
    paper: { surround: '#14161c' },
  };
  const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  L.VIEWER_THEMES = { night: 'Night', paper: 'Paper', sepia: 'Sepia' };
  // cpu: always the pixel loop (to check the blend modes against it); pick: the way chosen after timing both on this phone
  const toneOpt = { cpu: false, pick: '', cal: { blend: [], cpu: [] } };
  L.TONES = TONES; L.pageTone = (c, t, rects, i) => tone(c, t, rects, i); L.pageTone.opt = toneOpt;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const MAXPX = 11e6; // canvas area cap (keeps memory sane when zoomed in)
  const PRE = 0.34, PRE_MIN_W = 240; // the quick picture: a third of the sharpness (a ninth of the pixels), never narrower than this

  /** Night: invert the *lightness* of everything, keep hue/chroma (so coloured charts stay readable), map to a soft black/white
   *  pair, and leave photographs alone (only dimmed a little). Sepia: a warm paper/ink pair.
   *  [rects]: the photos on this canvas in pixels [x0, y0, x1, y1]. Done with the canvas' own blend modes (on the GPU, no read-back
   *  of the page to JavaScript); the pixel loop below is the fallback and the reference the blend modes are checked against. */
  function tone(canvas, theme, rects, ink) {
    let T = TONES[theme]; const ik = hexRgb(ink); if (!T) return;
    if (!T.bg) { if (!ik) return; T = { bg: [255, 255, 255], fg: ik }; } else if (ik) T = Object.assign({}, T, { fg: ik });
    // which way is quicker depends on the phone (GPU canvas or not): the first big pages are toned both ways and timed, then the
    // quicker one is kept for the rest of the session
    const px = canvas.width * canvas.height, cal = toneOpt.cal, timing = !toneOpt.cpu && !toneOpt.pick && px >= 250000;
    const blend = !toneOpt.cpu && (toneOpt.pick ? toneOpt.pick === 'blend' : !timing || cal.blend.length < 3);
    const t0 = performance.now();
    if (blend && toneBlend(canvas, T, rects)) { if (timing) { canvas.getContext('2d').getImageData(0, 0, 1, 1); cal.blend.push((performance.now() - t0) / px); } }
    else { toneCpu(canvas, T, rects); if (timing) cal.cpu.push((performance.now() - t0) / px); }
    const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
    if (timing && cal.blend.length >= 3 && cal.cpu.length >= 3) toneOpt.pick = med(cal.blend) <= med(cal.cpu) ? 'blend' : 'cpu';
  }
  const rgbCss = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
  let copyCv = null; // the night tone needs the page's colours once more: one canvas kept for that (let go when it was big)
  function toneBlend(canvas, T, rects) {
    const w = canvas.width, h = canvas.height, g = canvas.getContext('2d'), d = [0, 1, 2].map((k) => T.fg[k] - T.bg[k]);
    const up = d.every((x) => x >= 0), down = d.every((x) => x <= 0); if (!w || !h) return true;
    if (T.inv ? !up : !(up || down)) return false;                    // mixed light/dark ink per channel: the pixel loop does it
    const fill = (op, css) => { g.globalCompositeOperation = op; g.fillStyle = css; g.fillRect(0, 0, w, h); };
    g.save();
    try {
      if (T.inv) {
        // out = bg + (255 + c - 2*lum(c)) * (fg - bg) / 255: invert, take the hue back from the original ('color' keeps the
        // backdrop's lightness), then scale into the soft pair
        if (!copyCv) copyCv = document.createElement('canvas');
        if (copyCv.width < w || copyCv.height < h) { copyCv.width = Math.max(copyCv.width, w); copyCv.height = Math.max(copyCv.height, h); }
        const cg = copyCv.getContext('2d'); cg.globalCompositeOperation = 'copy'; cg.drawImage(canvas, 0, 0);
        fill('difference', '#fff'); g.globalCompositeOperation = 'color'; g.drawImage(copyCv, 0, 0, w, h, 0, 0, w, h);
        fill('multiply', rgbCss(d)); fill('lighter', rgbCss(T.bg));
        if (rects) for (const [x0, y0, x1, y1] of rects) {   // photos: the original, a little dimmer
          g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.globalCompositeOperation = 'source-over';
          g.drawImage(copyCv, 0, 0, w, h, 0, 0, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(230,230,230)'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore();
        }
        if (copyCv.width * copyCv.height > 3e6) { copyCv.width = copyCv.height = 0; copyCv = null; }
      } else if (down) { fill('multiply', rgbCss(d.map((x) => -x))); fill('lighter', rgbCss(T.fg)); }   // out = fg + c * (bg - fg) / 255
      else { fill('difference', '#fff'); fill('multiply', rgbCss(d)); fill('lighter', rgbCss(T.bg)); }  // the same, for ink lighter than paper
    } finally { g.restore(); }
    return true;
  }
  function toneCpu(canvas, T, rects) {
    const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, img = g.getImageData(0, 0, w, h), d = img.data, n = w * h;
    const [br, bg, bb] = T.bg, [fr, fg, fb] = T.fg; let mask = null;
    if (rects && rects.length) { mask = new Uint8Array(n); for (const [x0, y0, x1, y1] of rects) for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) mask.fill(1, y * w + Math.max(0, x0), y * w + Math.min(w, x1)); }
    if (T.inv) {
      const sr = (fr - br) / 255, sg = (fg - bg) / 255, sb = (fb - bb) / 255;
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const r = d[i], gg = d[i + 1], b = d[i + 2];
        if (mask && mask[p]) { d[i] = r * 0.9; d[i + 1] = gg * 0.9; d[i + 2] = b * 0.9; continue; }
        const y = 0.299 * r + 0.587 * gg + 0.114 * b, ny = 255 - y;
        let o1 = ny + r - y, o2 = ny + gg - y, o3 = ny + b - y;
        o1 = o1 < 0 ? 0 : o1 > 255 ? 255 : o1; o2 = o2 < 0 ? 0 : o2 > 255 ? 255 : o2; o3 = o3 < 0 ? 0 : o3 > 255 ? 255 : o3;
        d[i] = br + o1 * sr; d[i + 1] = bg + o2 * sg; d[i + 2] = bb + o3 * sb;
      }
    } else {
      const kr = (br - fr) / 255, kg = (bg - fg) / 255, kb = (bb - fb) / 255;
      for (let i = 0; i < d.length; i += 4) { d[i] = fr + d[i] * kr; d[i + 1] = fg + d[i + 1] * kg; d[i + 2] = fb + d[i + 2] * kb; }
    }
    g.putImageData(img, 0, 0);
  }

  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  /** where the embedded photos are on a page (found from the PDF's drawing operators), as fractions of the page [x0, y0, x1, y1];
   *  big full-page images (scans) are left out. Read once per page and rotation: asking pdf.js for the operators parses the page again. */
  async function imageRects(pdfjs, page, rotation) {
    const OPS = pdfjs.OPS, ops = await page.getOperatorList(), stack = [], vp = page.getViewport({ scale: 1, rotation }), W = vp.width, H = vp.height; let m = [1, 0, 0, 1, 0, 0]; const rects = [];
    const imageOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintJpegXObject].filter((v) => v !== undefined));
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k], a = ops.argsArray[k];
      if (fn === OPS.save) stack.push(m); else if (fn === OPS.restore) { if (stack.length) m = stack.pop(); }
      else if (fn === OPS.transform) m = mul(m, a);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a && a[0]) m = mul(m, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) { if (stack.length) m = stack.pop(); }
      else if (imageOps.has(fn)) {
        const M = mul(vp.transform, m), xs = [], ys = [];
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { xs.push(M[0] * u + M[2] * v + M[4]); ys.push(M[1] * u + M[3] * v + M[5]); }
        const x0 = Math.max(0, Math.min(...xs)) / W, x1 = Math.min(W, Math.max(...xs)) / W, y0 = Math.max(0, Math.min(...ys)) / H, y1 = Math.min(H, Math.max(...ys)) / H;
        if ((x1 - x0) * W > 1 && (y1 - y0) * H > 1 && (x1 - x0) * (y1 - y0) < 0.7) rects.push([x0, y0, x1, y1]);
      }
    }
    return rects;
  }
  /** fractions of the page -> pixels of a canvas showing the part (ox, oy, ...) of a fullW x fullH picture of it */
  const pxRects = (rects, fullW, fullH, ox = 0, oy = 0) => (rects && rects.length ? rects.map(([x0, y0, x1, y1]) => [Math.floor(x0 * fullW - ox), Math.floor(y0 * fullH - oy), Math.ceil(x1 * fullW - ox), Math.ceil(y1 * fullH - oy)]) : null);

  /** the photos of page [i] of a source as fractions of the page, for a dark tone: they are dimmed, not turned into negatives.
   *  A comic is one picture; an EPUB knows where it set its own; a PDF is asked. */
  L.pagePhotos = async (src, i, rotation) => {
    if (!src) return null; if (src.comic || src.type === 'cbz') return [[0, 0, 1, 1]]; if (src.photos) return src.photos(i);
    if (!src.pdf) return null; try { const page = await src.pdf.doc.getPage(i + 1); return await imageRects(src.pdf.pdfjs, page, rotation === undefined ? page.rotate : rotation); } catch (e) { return null; }
  };
  L.pxRects = pxRects;

  class PdfViewer {
    constructor(root, ev) {
      this.root = root; this.ev = ev || {}; this.scroll = root.querySelector('#v-scroll'); this.pagesEl = root.querySelector('#v-pages');
      this.src = null; this.api = null; this.pages = []; this.count = 0; this.theme = 'paper'; this.ink = null; this.inkKey = ''; this.zoom = 1; this.layout = 'cont'; this.cover = false; this.readonly = false;
      this.annots = null; this.rot = 0; this.tool = null; this.dr = null; this.search = null; this.sBy = null; this.sCur = -1; this.cur = 0; this.queue = []; this.busy = false; this.epoch = 0; this._topsCache = null; this.pinch = null; this.lastTap = null;
      this._bind();
    }
    get fitWidth() {
      const w = this.scroll.clientWidth, pad = w > 700 ? 24 : 16;
      if (this.layout === 'two') return clamp((w - pad - 12) / 2, 120, 980);
      return clamp(w - pad, 200, 980);
    }
    /** layout: 'cont' (continuous), 'single' (one page at a time, snapping) or 'two' (facing pages; cover = first page alone on the right) */
    setLayout(layout, cover) {
      layout = layout === 'single' || layout === 'two' ? layout : 'cont'; cover = !!cover;
      if (layout === this.layout && cover === this.cover) return;
      const keep = this.cur; this.layout = layout; this.cover = cover; this.root.dataset.vlayout = layout;
      for (const g of this.pagesEl.querySelectorAll('.vp-gap')) g.remove();
      if (layout === 'two' && cover && this.pages.length) { const g = document.createElement('div'); g.className = 'vp vp-gap'; g.setAttribute('aria-hidden', 'true'); g.style.aspectRatio = this.pages[0].el.style.aspectRatio; this.pagesEl.insertBefore(g, this.pages[0].el); }
      this._layoutVars(); if (this.pages.length) { this.goTo(keep, false); }
    }
    /** zoom as a percentage of the real (print) size: 100 % = one PDF point per 4/3 css pixel */
    zoomPct() { const p = this.pages[this.cur], bw = (p && p.bw) || 612; return Math.round(this.pw / (bw * 4 / 3) * 100); }
    setPct(pc) { const p = this.pages[this.cur], bw = (p && p.bw) || 612; this.setZoom((bw * 4 / 3 * pc / 100) / this.fitWidth); }
    /** fit: 'width' | 'page' | 'actual' */
    fit(kind) {
      if (kind === 'width') return this.setZoom(1);
      if (kind === 'actual') return this.setPct(100);
      const p = this.pages[this.cur]; if (!p) return; const asp = p.el.offsetHeight / Math.max(1, p.el.offsetWidth), avail = this.scroll.clientHeight - 24;
      this.setZoom(Math.min(1, avail / (this.fitWidth * asp)));
      this.goTo(this.cur, false);
    }
    get pw() { return this.fitWidth * this.zoom; }

    async open(src, startPage = 0, annots = null) {
      this.close(); this.src = src; this.api = src.pdf; this.count = src.count; this.annots = annots; this.epoch++; this.zoom = 1; this.dir = 1; this._lastSt = undefined;
      const aspect = (this.rot % 180 ? 1 / (src.aspect || 0.707) : (src.aspect || 0.707)); this.pagesEl.innerHTML = ''; this.pages = [];
      const frag = document.createDocumentFragment();
      for (let i = 0; i < this.count; i++) {
        const el = document.createElement('div'); el.className = 'vp'; el.dataset.i = String(i); el.style.aspectRatio = `1 / ${1 / aspect}`; el.style.setProperty('--bw', '612');
        el.innerHTML = '<div class="textLayer"></div><div class="hl"></div><svg class="ink" preserveAspectRatio="none"></svg><div class="pins"></div><div class="sh"></div>';
        frag.appendChild(el); this.pages.push({ el, canvas: null, rendered: false, theme: '', scale: 0, bw: 0, bh: 0, token: 0, task: null, textDone: false, sized: false });
      }
      this.pagesEl.appendChild(frag); this.root.classList.toggle('rotated', this.rot !== 0); this._layoutVars(); this.setTheme(this.theme, true);
      await new Promise((r) => requestAnimationFrame(r));
      this.goTo(startPage, false); this._plan(); this._emit();
    }
    close() {
      this.epoch++; this.queue = []; clearTimeout(this._txT);
      for (const p of this.pages) { if (p.task) { try { p.task.cancel(); } catch (e) { /* ignore */ } } if (p.canvas) { p.canvas.width = p.canvas.height = 0; } }
      this.pages = []; this.pagesEl.innerHTML = ''; if (this.src && this.src.close) this.src.close(); this.src = null; this.api = null; this.count = 0; this._topsCache = null;
    }
    _layoutVars() { this.pagesEl.style.setProperty('--pwn', String(this.pw)); this._topsCache = null; }
    setTheme(name, quiet) {
      if (!TONES[name]) name = 'paper'; this.theme = name; this.root.dataset.vtheme = name; this.scroll.style.background = TONES[name].surround;
      if (!quiet) this._plan();
    }
    setInk(hex) { const k = hexRgb(hex) ? hex : ''; if (k === this.inkKey) return; this.inkKey = k; this.ink = k || null; this._plan(); }
    setReadonly(on) { this.readonly = !!on; this.root.classList.toggle('ro', !!on); if (on) { try { getSelection().removeAllRanges(); } catch (e) { /* ignore */ } this.setZoom(1); } }

    // ---- geometry / current page ----------------------------------------------------------
    _tops() { if (!this._topsCache) { this._topsCache = this.pages.map((p) => p.el.offsetTop); this._hCache = this.pages.map((p) => p.el.offsetHeight); } return this._topsCache; }
    _pageAtY(y) { const t = this._tops(); let lo = 0, hi = t.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid] <= y) lo = mid; else hi = mid - 1; } if (this.layout === 'two') while (lo > 0 && t[lo - 1] === t[lo]) lo--; return lo; }
    get current() { return this.cur; }
    visiblePages() { return this.count ? [this.cur] : []; }
    _emit() { this.ev.change && this.ev.change({ page: this.cur, count: this.count }); }
    goTo(i, smooth) {
      if (!this.pages.length) return; i = clamp(i, 0, this.count - 1); this.cur = i;
      this.scroll.scrollTo({ top: Math.max(0, this._tops()[i] - 8), behavior: smooth ? 'smooth' : 'auto' }); this._plan(); this._emit();
    }
    step(dir) { // read-only page change: one page up / down
      const t = this._tops(), y = this.scroll.scrollTop + 12; let i = this._pageAtY(y);
      if (dir > 0) i = Math.min(this.count - 1, i + 1); else if (y - t[i] <= 40) i = Math.max(0, i - 1); // up: top of this page first
      this.goTo(i, true);
    }

    // ---- rendering ---------------------------------------------------------------------------
    // What is drawn, in this order: the page(s) on screen at full sharpness; a quick small picture of every page a little way ahead
    // in the direction the reader is going (so a page change never shows an empty page, however fast); then the neighbours at full
    // sharpness, the next one first. Text layers wait until the pages hold still (they are the slowest part to build).
    _plan() { this._detailPlan(); this._textSoon(); this._queuePlan(); }
    _queuePlan() {
      if (this._sched) return; this._sched = requestAnimationFrame(() => {
        this._sched = 0; if (!this.pages.length) return;
        const vh = this.scroll.clientHeight, st = this.scroll.scrollTop, tops = this._tops(), H = this._hCache;
        if (this._lastSt !== undefined && st !== this._lastSt) this.dir = st > this._lastSt ? 1 : -1; this._lastSt = st;
        const fwd = this.dir !== -1, center = st + vh / 2, mid = (i) => tops[i] + H[i] / 2;
        const ahead = (i) => (fwd ? mid(i) >= center : mid(i) <= center), dist = (i) => Math.abs(mid(i) - center) * (ahead(i) ? 1 : 1.6);
        const range = (lo, hi) => { const out = []; for (let i = this._pageAtY(Math.max(0, lo)); i < this.count && tops[i] < hi; i++) if (tops[i] + H[i] > lo) out.push(i); return out.sort((a, b) => dist(a) - dist(b)); };
        const seen = range(st, st + vh), near = fwd ? range(st - vh * 0.75, st + vh * 2.5) : range(st - vh * 1.5, st + vh * 1.75);
        const soon = fwd ? range(st - vh * 1.5, st + vh * 4) : range(st - vh * 3, st + vh * 2), q = [], has = new Set();
        const add = (i, pre) => { const k = i * 2 + (pre ? 1 : 0); if (!has.has(k)) { has.add(k); q.push({ i, pre }); } };
        for (const i of seen) if (!this.pages[i].canvas) add(i, true);                 // on screen and empty: something at once
        for (const i of seen) if (this._needs(i)) add(i, false);
        const next = near.find((i) => !seen.includes(i) && ahead(i)); if (next !== undefined && this._needs(next)) add(next, false);
        // quick pictures: the next three pages ahead and the one behind (a scanned page costs its whole decoding even small, so no more)
        const fore = soon.filter((i) => !seen.includes(i) && ahead(i)).slice(0, 3), aft = soon.filter((i) => !seen.includes(i) && !ahead(i)).slice(0, 1);
        for (const i of [...fore, ...aft]) if (!this.pages[i].canvas && i !== next) add(i, true);
        for (const i of near) if (!seen.includes(i) && this._needs(i)) add(i, false);
        this.queue = q;
        const keepLo = st - vh * (fwd ? 4 : 6), keepHi = st + vh * (fwd ? 6 : 4);
        for (let i = 0; i < this.count; i++) { // release pages far away
          const p = this.pages[i]; if (!p.canvas && !p.textDone) continue;
          if (tops[i] + H[i] < keepLo || tops[i] > keepHi) this._release(i);
        }
        this._pump();
      });
    }
    _textSoon() { clearTimeout(this._txT); this._txT = setTimeout(() => this._textNext(), 200); }
    /** builds the text layer (selection, search marks) of one page on or near the screen, then the next one */
    _textNext() {
      if (!this.pages.length || (!this.api && !(this.src && this.src.words))) return; const st = this.scroll.scrollTop, vh = this.scroll.clientHeight, tops = this._tops(), H = this._hCache;
      let best = -1, bd = Infinity;
      for (let i = this._pageAtY(Math.max(0, st - vh * 0.5)); i < this.count && tops[i] < st + vh * 1.5; i++) {
        const p = this.pages[i], d = Math.abs(tops[i] + H[i] / 2 - st - vh / 2); if (p.canvas && !p.textDone && d < bd) { bd = d; best = i; }
      }
      if (best < 0) return; const p = this.pages[best], epoch = this.epoch; p.textDone = true;
      if (!this.api) { this._textWords(best, epoch).catch(() => { p.textDone = false; }).finally(() => { if (epoch === this.epoch) { clearTimeout(this._txT); this._txT = setTimeout(() => this._textNext(), 16); } }); return; }
      this.api.doc.getPage(best + 1).then((page) => (epoch === this.epoch ? this._text(best, page) : null)).catch(() => { p.textDone = false; })
        .finally(() => { if (epoch === this.epoch) { clearTimeout(this._txT); this._txT = setTimeout(() => this._textNext(), 16); } });
    }
    // ---- sharp when zoomed in -----------------------------------------------------------------
    // A whole page is drawn at no more than MAXPX pixels, so past a certain zoom it would only be stretched. Instead of making
    // that picture bigger (memory), the part of the page that is on screen is drawn again at the screen's real resolution and
    // laid over it: text and lines stay sharp at any zoom, and memory stays about one screenful. Works with both engines.
    _dropDetail(p) { if (!p) return; p.dtTok = (p.dtTok || 0) + 1; if (p.dtTask) { try { p.dtTask.cancel(); } catch (e) { /* ignore */ } p.dtTask = null; } if (p.dt) { p.dt.width = p.dt.height = 0; p.dt.remove(); p.dt = null; } p.dtKey = ''; }
    _detailPlan() { clearTimeout(this._dtTimer); this._dtTimer = setTimeout(() => { this._detail().catch(() => {}); }, 170); }
    async _detail() {
      if (!this.pages.length || !this.api || !this.scroll) return;
      const epoch = this.epoch, dpr = Math.min(window.devicePixelRatio || 1, 4), sr = this.scroll.getBoundingClientRect(), first = this._pageAtY(this.scroll.scrollTop);
      const budget = Math.min(8e6, sr.width * sr.height * dpr * dpr * 1.7);
      for (let i = first; i < this.count; i++) {
        const p = this.pages[i], r = p.el.getBoundingClientRect(); if (r.top > sr.bottom) break;
        const x0 = Math.max(r.left, sr.left), y0 = Math.max(r.top, sr.top), x1 = Math.min(r.right, sr.right), y1 = Math.min(r.bottom, sr.bottom);
        if (!p.rendered || !p.bw || x1 - x0 < 8 || y1 - y0 < 8) { this._dropDetail(p); continue; }
        const rotated = this.rot % 180 !== 0, bwv = rotated ? p.bh : p.bw;
        if (r.width * dpr / bwv <= p.scale * 1.06) { this._dropDetail(p); continue; }       // the whole-page picture is already sharp enough
        const padX = sr.width * 0.12, padY = sr.height * 0.14;
        let k = dpr; const cw = Math.min(r.width, x1 - x0 + 2 * padX), ch = Math.min(r.height, y1 - y0 + 2 * padY); if (cw * ch * k * k > budget) k = Math.sqrt(budget / (cw * ch));
        const fullW = Math.round(r.width * k), fullH = Math.round(r.height * k);
        const tx = Math.max(0, Math.floor((x0 - r.left - padX) * k)), ty = Math.max(0, Math.floor((y0 - r.top - padY) * k));
        const tw = Math.min(fullW - tx, Math.ceil(cw * k)), th = Math.min(fullH - ty, Math.ceil(ch * k)); if (tw < 16 || th < 16) continue;
        const look = this.theme + this.inkKey + '|' + this.rot;
        if (p.dt && p.dtInfo && p.dtInfo.look === look && Math.abs(p.dtInfo.fullW - fullW) <= 2) {   // still covers what is on screen?
          const d = p.dtInfo, vx0 = (x0 - r.left) * k, vy0 = (y0 - r.top) * k, vx1 = (x1 - r.left) * k, vy1 = (y1 - r.top) * k;
          if (d.tx <= vx0 + 1 && d.ty <= vy0 + 1 && d.tx + d.tw >= vx1 - 1 && d.ty + d.th >= vy1 - 1) continue;
        }
        const tok = p.dtTok = (p.dtTok || 0) + 1, stale = () => epoch !== this.epoch || tok !== p.dtTok;
        const c = document.createElement('canvas'); c.width = tw; c.height = th; c.className = 'dt';
        c.style.cssText = `position:absolute;display:block;pointer-events:none;left:${100 * tx / fullW}%;top:${100 * ty / fullH}%;width:${100 * tw / fullW}%;height:${100 * th / fullH}%`;
        const ctx = c.getContext('2d', { alpha: false }), page = await this.api.doc.getPage(i + 1); if (stale()) { c.width = c.height = 0; return; }
        const rotation = (page.rotate + this.rot) % 360, base = page.getViewport({ scale: 1, rotation }), vp = page.getViewport({ scale: fullW / base.width, rotation, offsetX: -tx, offsetY: -ty });
        const nh = L.nativePdf && this.api.nat && this.api.nat.h; let drawn = false;
        if (nh && nh.doc && !this.rot && L.nativePdf.sameShape(nh, i, fullW, fullH)) { const nc = await L.nativePdf.render(nh, i, fullW, fullH, { x: tx, y: ty, w: tw, h: th }); if (stale()) { c.width = c.height = 0; return; } if (nc) { ctx.drawImage(nc, 0, 0); nc.width = nc.height = 0; drawn = true; } }
        if (!drawn) { try { p.dtTask = page.render({ canvasContext: ctx, viewport: vp, background: '#ffffff' }); await p.dtTask.promise; } catch (e) { c.width = c.height = 0; if (!stale()) p.dtTask = null; continue; } p.dtTask = null; }
        if (stale()) { c.width = c.height = 0; return; }
        if (this.theme !== 'paper' || this.ink) { const rects = TONES[this.theme] && TONES[this.theme].inv ? await this._rects(i, page, rotation) : null; if (stale()) { c.width = c.height = 0; return; } tone(c, this.theme, pxRects(rects, fullW, fullH, tx, ty), this.ink); }
        const old = p.dt; p.dt = c; p.dtInfo = { fullW, tx, ty, tw, th, look, k };
        if (p.canvas && p.canvas.parentNode === p.el) p.el.insertBefore(c, p.canvas.nextSibling); else p.el.insertBefore(c, p.el.firstChild);
        if (old) { old.width = old.height = 0; old.remove(); }
      }
    }
    _targetScale(p) {
      const bw = p.bw || 612, bh = p.bh || bw / (this.src.aspect || 0.707), cssW = this.pw, dpr = Math.min(window.devicePixelRatio || 1, 4);
      let s = cssW * dpr / bw; const px = bw * s * bh * s; if (px > MAXPX) s *= Math.sqrt(MAXPX / px); return s;
    }
    _needs(i) { const p = this.pages[i]; return !p.rendered || p.theme !== this.theme + this.inkKey || p.rot !== this.rot || p.scale < this._targetScale(p) * 0.9; }
    _release(i) {
      const p = this.pages[i]; if (p.task) { try { p.task.cancel(); } catch (e) { /* ignore */ } }
      if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); p.canvas = null; }
      p.rendered = false; p.pre = false; p.scale = 0; p.token++; this._dropDetail(p);
      if (p.textDone) { p.el.querySelector('.textLayer').replaceChildren(); p.el.querySelector('.sh').replaceChildren(); p.textDone = false; }
      // let pdf.js drop what it decoded for this page (a scanned page keeps a full-size picture otherwise, for as long as the book is open)
      const doc = this.api && this.api.doc; if (doc) doc.getPage(i + 1).then((pg) => { const q = this.pages[i]; if (this.api && this.api.doc === doc && q && !q.canvas) pg.cleanup(); }).catch(() => {});
    }
    _pump() {
      if (this.busy) return; let job = this.queue.shift(); if (job === undefined) return; if (typeof job === 'number') job = { i: job, pre: false };   // a bare index: a sharp render
      this.busy = true; const epoch = this.epoch;
      this._renderPage(job.i, epoch, job.pre).catch((e) => { if (!(e && e.name === 'RenderingCancelledException')) { console.warn('page render failed', job.i, e); this.ev.error && this.ev.error('Page ' + (job.i + 1) + ': ' + e.message); } })
        .finally(() => { this.busy = false; if (epoch === this.epoch) this._pump(); });
    }
    /** photo areas of page i for the night tones (asked once per page and rotation) */
    _rects(i, page, rotation) { const p = this.pages[i]; if (!p.rectsP || p.rectsRot !== rotation) { p.rectsRot = rotation; p.rectsP = imageRects(this.api.pdfjs, page, rotation).catch(() => null); } return p.rectsP; }
    /** [pre]: a quick small picture (about a third of the sharpness) shown until the sharp one is drawn */
    async _renderPage(i, epoch, pre) {
      const p = this.pages[i]; if (!p || (pre ? !!p.canvas : !this._needs(i))) return; const token = ++p.token, stale = () => epoch !== this.epoch || token !== p.token;
      if (!this.api) return this._renderPlain(i, p, pre, stale);
      const page = await this.api.doc.getPage(i + 1); if (stale()) return;
      const rotation = (page.rotate + this.rot) % 360, base = page.getViewport({ scale: 1, rotation });
      if (!p.sized) this._resize(i, base.width, base.height);
      const full = this._targetScale(p), scale = pre ? Math.min(full, Math.max(full * PRE, PRE_MIN_W / base.width)) : full, vp = page.getViewport({ scale, rotation });
      const canvas = document.createElement('canvas'); canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      const ctx = canvas.getContext('2d', { alpha: false });
      const nh = L.nativePdf && this.api.nat && this.api.nat.h; let drawn = false;   // native page picture first (Kotlin PdfEngine); pdf.js when it cannot
      if (nh && nh.doc && !this.rot && L.nativePdf.sameShape(nh, i, canvas.width, canvas.height)) { const nc = await L.nativePdf.render(nh, i, canvas.width, canvas.height); if (stale()) { canvas.width = canvas.height = 0; return; } if (nc) { ctx.drawImage(nc, 0, 0); nc.width = nc.height = 0; drawn = true; } }
      if (!drawn) { const t0 = performance.now(); p.task = page.render({ canvasContext: ctx, viewport: vp, background: '#ffffff' }); try { await p.task.promise; } finally { p.task = null; } if (L.nativePdf && !pre) L.nativePdf.noteJs(performance.now() - t0); }
      if (stale()) { canvas.width = canvas.height = 0; return; }
      if (this.theme !== 'paper' || this.ink) {
        const rects = TONES[this.theme] && TONES[this.theme].inv ? await this._rects(i, page, rotation) : null;
        if (stale()) { canvas.width = canvas.height = 0; return; }
        tone(canvas, this.theme, pxRects(rects, canvas.width, canvas.height), this.ink);
      }
      if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); }
      p.el.insertBefore(canvas, p.el.firstChild); p.canvas = canvas; p.theme = this.theme + this.inkKey; p.rot = this.rot;
      if (pre) { p.pre = true; p.rendered = false; p.scale = 0; this._drawHl(i); return; }
      p.pre = false; p.rendered = true; p.scale = scale;
      this._dropDetail(p); this._detailPlan();
      this._drawHl(i); this._textSoon();
      if (p.linkRot !== this.rot) { p.linkRot = this.rot; this._links(i, page, rotation).catch(() => { p.linkRot = null; }); }
    }
    /** Pagae 1.8: a page drawn by its source (EPUB): the same steps as a PDF page, without pdf.js */
    async _renderPlain(i, p, pre, stale) {
      const bw = 1000, bh = bw / (this.src.aspect || 0.707); if (!p.sized) this._resize(i, bw, bh);
      const full = this._targetScale(p), scale = pre ? Math.min(full, Math.max(full * PRE, PRE_MIN_W / bw)) : full;
      const canvas = await this.src.render(i, Math.round(bh * scale)); if (stale()) { canvas.width = canvas.height = 0; return; }
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      if (this.theme !== 'paper' || this.ink) tone(canvas, this.theme, pxRects(TONES[this.theme] && TONES[this.theme].inv ? await L.pagePhotos(this.src, i) : null, canvas.width, canvas.height), this.ink);
      if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); }
      p.el.insertBefore(canvas, p.el.firstChild); p.canvas = canvas; p.theme = this.theme + this.inkKey; p.rot = this.rot;
      if (pre) { p.pre = true; p.rendered = false; p.scale = 0; this._drawHl(i); return; }
      p.pre = false; p.rendered = true; p.scale = scale; this._drawHl(i); this._textSoon();
    }
    /** Pagae 1.2: PDF links - inside the document they jump to the page, web links open in the phone's browser */
    async _links(i, page, rotation) {
      const p = this.pages[i], ann = (await page.getAnnotations({ intent: 'display' })).filter((a) => a.subtype === 'Link' && a.rect);
      let lay = p.el.querySelector('.lk'); if (!ann.length) { if (lay) lay.remove(); return; }
      if (!lay) { lay = document.createElement('div'); lay.className = 'lk'; p.el.appendChild(lay); } lay.replaceChildren();
      const vp = page.getViewport({ scale: 1, rotation });
      for (const a of ann) {
        const url = a.url || a.unsafeUrl || '', dest = a.dest; if (!url && !dest) continue;
        const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect), l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
        const el = document.createElement('a'); el.className = 'lk-a'; el.href = '#'; el.setAttribute('aria-label', url ? 'Link: ' + url : 'Go to linked page');
        Object.assign(el.style, { left: (100 * l / vp.width) + '%', top: (100 * t / vp.height) + '%', width: (100 * w / vp.width) + '%', height: (100 * h / vp.height) + '%' });
        el.addEventListener('pointerdown', () => { this._linkAt = performance.now(); });
        el.addEventListener('click', async (e) => {
          e.preventDefault(); e.stopPropagation(); if (this.tool && this.tool !== 'hand') return;
          if (url) { if (L.native) L.native.openUrl(url); return; }
          try { const d = typeof dest === 'string' ? await this.api.doc.getDestination(dest) : dest; if (!d) return; const ref = d[0], idx = typeof ref === 'number' ? ref : await this.api.doc.getPageIndex(ref); if (idx >= 0 && idx < this.count) this.goTo(idx, true); } catch (er) { /* broken link */ }
        });
        lay.appendChild(el);
      }
    }
    _resize(i, bw, bh) { // the page's real size: fix its box and keep the reader's place if it is above the viewport
      const p = this.pages[i]; p.sized = true; p.bw = bw; p.bh = bh; const before = p.el.offsetHeight;
      p.el.style.setProperty('--bw', String(bw)); p.el.style.aspectRatio = `${bw} / ${bh}`;
      const after = p.el.offsetHeight; this._topsCache = null;
      if (after !== before && p.el.offsetTop + before <= this.scroll.scrollTop + 1) this.scroll.scrollTop += after - before;
    }
    /** Pagae 1.8: the text layer of a page that is not a PDF (an EPUB set into pages): one see-through span per word, at the
     *  word's place, so selection, highlights and search marks work as on a PDF page */
    async _textWords(i, epoch) {
      const words = await this.src.words(i); if (epoch !== this.epoch) return; const p = this.pages[i], div = p.el.querySelector('.textLayer'); if (!p || !div) return;
      const H = p.bh || 1000 / (this.src.aspect || 0.707), fam = (this.src.look && L.epub && L.epub.FONTS[this.src.look().font]) || 'serif', frag = document.createDocumentFragment();
      for (const w of words) { const sp = document.createElement('span'); sp.textContent = w.t;
        sp.style.cssText = `left:${w.x * 100}%;top:${w.y * 100}%;font-size:calc(var(--scale-factor) * ${(w.h * H / 1.08).toFixed(2)}px);font-family:${fam}`; frag.appendChild(sp); }
      div.replaceChildren(frag); this._drawSearch(i);
    }
    async _text(i, page) {
      const p = this.pages[i], div = p.el.querySelector('.textLayer'), pdfjs = this.api.pdfjs;
      const tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent({ includeMarkedContent: true }), container: div, viewport: page.getViewport({ scale: 1, rotation: (page.rotate + this.rot) % 360 }) });
      await tl.render(); this._drawSearch(i);
    }

    // ---- highlights --------------------------------------------------------------------------
    _drawHl(i) {
      const p = this.pages[i]; if (!p) return; const hl = p.el.querySelector('.hl'), ink = p.el.querySelector('.ink'), pins = p.el.querySelector('.pins'); hl.innerHTML = ''; pins.replaceChildren();
      const asp = p.sized && p.bw ? p.bh / p.bw : ((p.el.offsetHeight / p.el.offsetWidth) || 1.414), dark = !!(TONES[this.theme] && TONES[this.theme].inv); ink.setAttribute('viewBox', `0 0 1000 ${Math.round(1000 * asp * 10) / 10}`); let paths = '';
      if (this.annots) for (const a of this.annots.forPage(i)) {
        if (a._hide) continue;
        if (a.rects) for (const [x, y, w, h] of a.rects) {
          const d = document.createElement('div'); d.className = 'hlr ' + (a.type === 'ul' ? 'ul' : a.type === 'st' ? 'st' : 'hl'); d.dataset.id = a.id;
          d.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%;--c:${L.HL_COLORS[a.color] || L.HL_COLORS.yellow}`; hl.appendChild(d);
        } else if (a.type === 'ink' || a.type === 'shape') paths += L.Annots.svgOf(a, asp, dark);
        else if (a.type === 'note') { const d = document.createElement('div'); d.className = 'pin'; d.dataset.id = a.id; d.style.cssText = `left:${a.x * 100}%;top:${a.y * 100}%;--c:${L.HL_COLORS[a.color] || L.HL_COLORS.yellow}`; d.innerHTML = '<i></i><i></i>'; pins.appendChild(d); }
      }
      ink.innerHTML = paths; if (L.TB) L.TB.render(this, i, p.el);
    }
    refreshHighlights(pages) { for (const i of pages || this.pages.keys()) this._drawHl(i); }
    /** current text selection as per-page normalised line rectangles (for creating a highlight) */
    selectionInfo() {
      if (this.rot) return null; const sel = getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount || !this.pages.length) return null;
      const range = sel.getRangeAt(0); if (!this.pagesEl.contains(range.commonAncestorContainer)) return null;
      const text = sel.toString().replace(/\s+/g, ' ').trim(); if (!text) return null;
      const rects = [...range.getClientRects()], boxes = []; const st = this.scroll.scrollTop, vh = this.scroll.clientHeight;
      const lo = this._pageAtY(Math.max(0, st - vh * 3)), hi = this._pageAtY(st + vh * 4);
      for (let i = lo; i <= hi; i++) boxes.push([i, this.pages[i].el.getBoundingClientRect()]);
      const groups = new Map(); let last = null;
      for (const r of rects) {
        if (r.width < 1 || r.height < 1) continue; const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        const hit = boxes.find(([, b]) => cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom); if (!hit || r.height > hit[1].height * 0.2) continue;
        if (!groups.has(hit[0])) groups.set(hit[0], []); groups.get(hit[0]).push(r); last = r;
      }
      const out = [];
      for (const [i, list] of groups) {
        const b = boxes.find((x) => x[0] === i)[1], merged = L.Annots.mergeRects(list);
        out.push({ page: i, rects: merged.map((m) => [(m.l - b.left) / b.width, (m.t - b.top) / b.height, (m.r - m.l) / b.width, (m.b - m.t) / b.height]) });
      }
      if (!out.length) return null; out.sort((a, b) => a.page - b.page);
      return { pages: out, text, anchor: last ? { x: last.left + last.width / 2, y: last.top, bottom: last.bottom } : null };
    }
    /** which highlight (if any) is under this client point */
    hitHighlight(cx, cy) {
      if (!this.annots || this.rot || (this.tool && this.tool !== 'hand')) return null;
      const i = this._pageAtY(this.scroll.scrollTop + cy - this.scroll.getBoundingClientRect().top), p = this.pages[i]; if (!p) return null;
      const b = p.el.getBoundingClientRect(), x = (cx - b.left) / b.width, y = (cy - b.top) / b.height;
      const asp = b.height / b.width, hits = this.annots.hit(i, x, y, asp, 0.018 * Math.max(1, 1 / Math.sqrt(this.zoom)));
      return hits.length ? hits[0] : null;
    }


    // ---- rotation (whole document, 90 degree steps) -----------------------------------------
    setRotation(deg) {
      if (!this.pages.length) return; this.rot = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; const keep = this.cur;
      const asp = this.src.aspect || 0.707, a = this.rot % 180 ? 1 / asp : asp;
      this.root.classList.toggle('rotated', this.rot !== 0);
      for (let i = 0; i < this.count; i++) { const p = this.pages[i]; this._release(i); p.sized = false; p.bw = p.bh = 0; p.el.style.setProperty('--bw', '612'); p.el.style.aspectRatio = `1 / ${1 / a}`; }
      this._topsCache = null; this.goTo(keep, false); this._plan();
    }

    // ---- search overlay ----------------------------------------------------------------------
    /** show matches (from PdfSearch.run); cur = index of the active one, -1 for none */
    setSearch(search, matches, cur) {
      this.search = search; this.sBy = null; this.sCur = cur === undefined ? -1 : cur;
      if (matches && matches.length) { this.sBy = new Map(); matches.forEach((m, idx) => { if (!this.sBy.has(m.page)) this.sBy.set(m.page, []); this.sBy.get(m.page).push({ start: m.start, len: m.len, idx }); }); }
      for (let i = 0; i < this.pages.length; i++) if (this.pages[i].textDone || this.pages[i].el.querySelector('.sh').firstChild) this._drawSearch(i);
    }
    _drawSearch(i) {
      const p = this.pages[i]; if (!p) return; const box = p.el.querySelector('.sh'); box.replaceChildren();
      const ms = this.sBy && this.sBy.get(i); if (!ms || !p.textDone || !this.search) return;
      const t = this.search.cache.get(i); if (!t || !t.n) return;
      const nodes = [], w = document.createTreeWalker(p.el.querySelector('.textLayer'), NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) if (n.data.length) nodes.push(n);
      if (nodes.length !== t.n) return; // the text layer is not complete (yet) or differs from the index
      const b = p.el.getBoundingClientRect(); if (!b.width) return;
      const itemAt = (off) => { let lo = 0, hi = t.starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t.starts[m] <= off) lo = m; else hi = m - 1; } return lo; };
      const frag = document.createDocumentFragment();
      for (const m of ms) {
        const a = itemAt(m.start), z = itemAt(m.start + m.len - 1), r = document.createRange();
        try {
          r.setStart(nodes[a], Math.min(nodes[a].length, Math.max(0, m.start - t.starts[a]))); r.setEnd(nodes[z], Math.min(nodes[z].length, Math.max(1, m.start + m.len - t.starts[z])));
        } catch (e) { continue; }
        for (const c of r.getClientRects()) {
          if (c.width < 1 || c.height < 1 || c.height > b.height * 0.2) continue;
          const d = document.createElement('div'); d.className = 'sr' + (m.idx === this.sCur ? ' cur' : '');
          d.style.cssText = `left:${(c.left - b.left) / b.width * 100}%;top:${(c.top - b.top) / b.height * 100}%;width:${c.width / b.width * 100}%;height:${c.height / b.height * 100}%`; frag.appendChild(d);
        }
      }
      box.appendChild(frag);
    }
    /** scroll the given match into view (waiting for the page's text layer when needed) */
    async reveal(idx, page) {
      this.sCur = idx; this.goTo(page, false);
      for (let k = 0; k < 40; k++) { const p = this.pages[page]; if (p && p.textDone && p.el.querySelector('.textLayer').firstChild) break; await new Promise((r) => setTimeout(r, 60)); }
      for (let i = Math.max(0, page - 1); i <= Math.min(this.count - 1, page + 1); i++) this._drawSearch(i);
      const el = this.pages[page] && this.pages[page].el.querySelector('.sr.cur');
      if (el) { const r = el.getBoundingClientRect(), sr = this.scroll.getBoundingClientRect(); this.scroll.scrollTop += r.top - (sr.top + sr.height * 0.32); }
    }

    // ---- drawing tools -------------------------------------------------------------------------
    /** tool: null | 'hand' | 'pen' | 'pencil' | 'hi' | 'eraser' | 'note' | 'rect' | 'ellipse' | 'line' | 'arrow'; o: { color, width (px of a 700 px page), op, dash } */
    setTool(t, o) {
      this._cancelDraw(); this._selClear(); this.tool = t || null; this.toolOpts = Object.assign({ color: 'black', width: 3, op: 1, dash: false }, o || {});
      this.root.classList.toggle('drawing', !!t && t !== 'hand' && t !== 'text'); try { getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
    }
    _pagePt(e, el) { const r = el.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; }
    // ---- move / resize a mark -----------------------------------------------------------------
    _selClear() { if (this.msel) { this.msel.box && this.msel.box.remove(); this.msel = null; } }
    _selShow() {
      const m = this.msel; if (!m) return; const a = this.annots.items.find((x) => x.id === m.id), p = this.pages[m.i]; if (!a || !p) return this._selClear();
      if (!m.box) { m.box = document.createElement('div'); m.box.className = 'selbox'; m.box.innerHTML = HANDLES_HTML; p.el.appendChild(m.box); }
      const b = m.bb; Object.assign(m.box.style, { left: b[0] * 100 + '%', top: b[1] * 100 + '%', width: (b[2] - b[0]) * 100 + '%', height: (b[3] - b[1]) * 100 + '%' });
    }
    _selPx(m) { const r = m.el.getBoundingClientRect(), b = m.bb; return { x0: r.left + b[0] * r.width, y0: r.top + b[1] * r.height, x1: r.left + b[2] * r.width, y1: r.top + b[3] * r.height }; }
    _selDown(e) {
      if (!e.isPrimary) return; const el = e.target.closest && e.target.closest('.vp'); const S = L.Sel;
      if (this.msel) { const h = S.hitPx(this._selPx(this.msel), e.clientX, e.clientY, 26); if (h === 'del') { const id = this.msel.id; this._selClear(); this.annots.remove(id); e.preventDefault(); return; }
        if (h) { const m = this.msel; m.mode = h; m.sx = e.clientX; m.sy = e.clientY; m.a0 = JSON.parse(JSON.stringify(this.annots.items.find((x) => x.id === m.id))); m.bb0 = m.bb.slice(); m.pid = e.pointerId; try { this.pagesEl.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } e.preventDefault(); return; } }
      if (!el) { this._selClear(); return; } const i = parseInt(el.dataset.i, 10), pt = this._pagePt(e, el), asp = el.offsetHeight / el.offsetWidth;
      const hit = this.annots.hit(i, pt[0], pt[1], asp, 0.03).find((a) => S.movable(a)); this._selClear();
      if (hit) { this.msel = { id: hit.id, i, el, asp, bb: S.box(hit, asp) }; this._selShow(); e.preventDefault(); }
    }
    _selMove(e) {
      const m = this.msel; if (!m || !m.mode || e.pointerId !== m.pid) return; e.preventDefault(); const r = m.el.getBoundingClientRect(), dx = (e.clientX - m.sx) / r.width, dy = (e.clientY - m.sy) / r.height;
      m.bb = L.Sel.drag(m.bb0, m.mode, dx, dy, m.asp); const a = this.annots.items.find((x) => x.id === m.id); if (!a) return; Object.assign(a, L.Sel.patch(m.a0, m.bb0, m.bb)); this._drawHl(m.i); this._selShow();
    }
    _selUp(e) {
      const m = this.msel; if (!m || !m.mode || e.pointerId !== m.pid) return; m.mode = null; const a = this.annots.items.find((x) => x.id === m.id); if (!a) return;
      const patch = L.Sel.patch(m.a0, m.bb0, m.bb), keys = Object.keys(patch); for (const k of keys) a[k] = m.a0[k]; // restore, then record one undoable change
      if (Math.abs(m.bb[0] - m.bb0[0]) + Math.abs(m.bb[1] - m.bb0[1]) + Math.abs(m.bb[2] - m.bb0[2]) + Math.abs(m.bb[3] - m.bb0[3]) > 0.002) this.annots.update(m.id, patch); else this._drawHl(m.i);
      m.bb = L.Sel.box(this.annots.items.find((x) => x.id === m.id) || a, m.asp); this._selShow();
    }
    _cancelDraw() { const d = this.dr; this.dr = null; if (d) { if (d.tmp) d.tmp.remove(); if (d.grp) this.annots.end(); } }
    _drawDown(e) {
      const t = this.tool; if (!t || t === 'hand' || this.readonly || this.rot || !this.annots || !this.pages.length) return;
      if (t === 'text') return;
      if (t === 'sel') return this._selDown(e);
      if (this.dr) { this._cancelDraw(); return; } // a second finger: leave it to the pinch
      if (!e.isPrimary) return;
      const el = e.target.closest && e.target.closest('.vp'); if (!el) return; const i = parseInt(el.dataset.i, 10), pt = this._pagePt(e, el); e.preventDefault();
      const o = this.toolOpts, asp = el.offsetHeight / el.offsetWidth, svg = el.querySelector('.ink');
      this.dr = { i, el, asp, svg, pts: [pt], start: pt, id: e.pointerId, tmp: null, grp: false, moved: false };
      try { this.pagesEl.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      if (t === 'eraser') { this.dr.grp = true; this.annots.begin(); this._erase(pt); return; }
      if (t === 'note') return;
      const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path'); const mk = { type: t === 'pen' || t === 'pencil' || t === 'hi' ? 'ink' : 'shape', tool: t, shape: t, w: this._w(t), op: this._op(t), color: o.color, dash: o.dash, pts: [pt], a: pt, b: pt, id: 'tmp' };
      this.dr.mk = mk; const s = L.Annots.strokeOf(mk); tmp.setAttribute('fill', 'none'); tmp.setAttribute('stroke', L.HL_COLORS[o.color] || '#000'); tmp.setAttribute('stroke-width', s.w); tmp.setAttribute('stroke-opacity', s.op);
      tmp.setAttribute('stroke-linecap', s.cap); tmp.setAttribute('stroke-linejoin', 'round'); if (s.dash) tmp.setAttribute('stroke-dasharray', s.dash); if (s.hi) tmp.style.mixBlendMode = TONES[this.theme] && TONES[this.theme].inv ? 'screen' : 'multiply';
      svg.appendChild(tmp); this.dr.tmp = tmp; tmp.setAttribute('d', L.Annots.pathD([pt], asp));
    }
    _w(t) { const w = this.toolOpts.width; return (t === 'pencil' ? w * 0.6 : w) / 700; }
    _op(t) { const o = this.toolOpts.op; return t === 'hi' ? Math.min(o, 0.5) : (t === 'pencil' ? o * 0.85 : o); }
    _erase(pt) { const d = this.dr; const hits = this.annots.hit(d.i, pt[0], pt[1], d.asp, 0.022); for (const a of hits) this.annots.remove(a.id); }
    _drawMove(e) {
      if (this.tool === 'sel') return this._selMove(e);
      const d = this.dr; if (!d || e.pointerId !== d.id) return; const pt = this._pagePt(e, d.el), t = this.tool; e.preventDefault();
      if (t === 'eraser') { this._erase(pt); return; } if (t === 'note') return;
      const last = d.pts[d.pts.length - 1]; if (Math.hypot(pt[0] - d.start[0], (pt[1] - d.start[1]) * d.asp) > 0.006) d.moved = true;
      if (t === 'pen' || t === 'pencil' || t === 'hi') { if (Math.hypot(pt[0] - last[0], (pt[1] - last[1]) * d.asp) < 0.0025) return; d.pts.push(pt); d.tmp.setAttribute('d', L.Annots.pathD(d.pts, d.asp)); }
      else { d.mk.b = pt; d.tmp.setAttribute('d', L.Annots.dOf(d.mk, d.asp)); }
    }
    _drawUp(e) {
      if (this.tool === 'sel') return this._selUp(e);
      const d = this.dr; if (!d || e.pointerId !== d.id) return; this.dr = null; const t = this.tool; if (d.tmp) d.tmp.remove();
      try { this.pagesEl.releasePointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      if (t === 'eraser') { this.annots.end(); return; }
      if (t === 'note') { if (!d.moved) this.ev.noteAt && this.ev.noteAt(d.i, d.start[0], d.start[1]); return; }
      const o = this.toolOpts, mk = d.mk;
      const tpl = L.TPL && L.TPL.isTpl(t); if (tpl && !d.moved) { const bx = L.TPL.defaultBox(t, d.start, d.asp); mk.a = bx[0]; mk.b = bx[1]; mk.moved = true; }
      const r4 = (v) => Math.round(v * 10000) / 10000, snap = mk.type === 'ink' && o.auto && t !== 'hi' && L.TPL ? L.TPL.recognize(d.pts, d.asp) : null;
      if (snap) this.annots.add({ page: d.i, type: 'shape', shape: snap.shape, color: o.color, w: mk.w, op: mk.op, a: snap.a, b: snap.b, dash: false, text: '' });
      else if (mk.type === 'ink') { this.annots.add({ page: d.i, type: 'ink', tool: t, color: o.color, w: mk.w, op: mk.op, pts: d.pts.map(([x, y]) => [r4(x), r4(y)]), dash: false, text: '' }); }
      else if (tpl || Math.hypot(mk.b[0] - mk.a[0], (mk.b[1] - mk.a[1]) * d.asp) > 0.015) this.annots.add({ page: d.i, type: 'shape', shape: t, color: o.color, w: mk.w, op: mk.op, a: mk.a, b: mk.b, dash: !!o.dash, text: '' });
    }

    // ---- zoom --------------------------------------------------------------------------------
    /** set the zoom, keeping the content under client point (cx, cy) fixed (default: the middle of the screen) */
    setZoom(z, cx, cy) {
      z = clamp(z, 0.5, 5); if (Math.abs(z - this.zoom) < 0.001) return;
      const r = this.scroll.getBoundingClientRect(); if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
      const anc = this._anchor(cx, cy); this.zoom = z; this._layoutVars(); this._toAnchor(anc, cx, cy);
      this.ev.zoomChange && this.ev.zoomChange(z); this._plan(); this._onScroll();
    }
    /** the point of a page under client point (cx, cy), as that page and fractions of it: it stays put however the layout
     *  around it changes (page gaps and centring do not scale with the zoom, so plain scroll arithmetic drifts) */
    _anchor(cx, cy) {
      const r = this.scroll.getBoundingClientRect(), i = this._pageAtY(this.scroll.scrollTop + cy - r.top), p = this.pages[i]; if (!p) return null;
      const b = p.el.getBoundingClientRect(); return { i, fx: (cx - b.left) / Math.max(1, b.width), fy: (cy - b.top) / Math.max(1, b.height) };
    }
    /** scrolls so that the anchored page point is under client point (cx, cy) again */
    _toAnchor(anc, cx, cy) {
      const p = anc && this.pages[anc.i]; if (!p) return; const b = p.el.getBoundingClientRect();
      this.scroll.scrollLeft += b.left + anc.fx * b.width - cx; this.scroll.scrollTop += b.top + anc.fy * b.height - cy;
    }
    _pinchStart(e) {
      const [a, b] = [e.touches[0], e.touches[1]], mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2, pr = this.pagesEl.getBoundingClientRect();
      this.scroll.style.overflow = 'hidden';   // no fling or scroll of its own while two fingers zoom (it moved the pages after release)
      this.pinch = { d0: Math.max(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), 1), z0: this.zoom, k: 1, m0: [mx, my], m1: [mx, my], anc: this._anchor(mx, my) };
      this.pagesEl.style.transformOrigin = `${mx - pr.left}px ${my - pr.top}px`; this.pagesEl.style.willChange = 'transform';
    }
    _pinchMove(e) {
      const g = this.pinch, [a, b] = [e.touches[0], e.touches[1]];
      g.k = clamp(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / g.d0, 0.5 / g.z0, 5 / g.z0);
      g.m1 = [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2];
      this.pagesEl.style.transform = `translate(${g.m1[0] - g.m0[0]}px,${g.m1[1] - g.m0[1]}px) scale(${g.k})`;
      this.ev.zoomChange && this.ev.zoomChange(g.z0 * g.k);
    }
    _pinchEnd(fingers) {
      const g = this.pinch; this.pinch = null; if (!g) return;
      this.pagesEl.style.transform = ''; this.pagesEl.style.willChange = '';
      this.zoom = clamp(g.z0 * g.k, 0.5, 5); this._layoutVars(); this.scroll.style.overflow = '';
      this._toAnchor(g.anc, g.m1[0], g.m1[1]);
      // a finger still down after the pinch must not start a scroll from where it is (the page jumped and slid on)
      this.hold = fingers > 0;
      this.ev.zoomChange && this.ev.zoomChange(this.zoom); this._plan(); this._onScroll();
    }

    // ---- input -------------------------------------------------------------------------------
    _onScroll() {
      if (this._raf) return; this._raf = requestAnimationFrame(() => {
        this._raf = 0; if (!this.pages.length) return; const st = this.scroll.scrollTop, vh = this.scroll.clientHeight;
        const i = this._pageAtY(st + vh * 0.4); if (i !== this.cur) { this.cur = i; this._emit(); } this._plan(); if (this.ev.scrolled) this.ev.scrolled(this);
      });
    }
    _bind() {
      const s = this.scroll; this.pagesEl.addEventListener('pointerdown', (e) => this._drawDown(e)); this.pagesEl.addEventListener('pointermove', (e) => this._drawMove(e)); this.pagesEl.addEventListener('pointerup', (e) => this._drawUp(e)); this.pagesEl.addEventListener('pointercancel', () => this._cancelDraw());
      s.addEventListener('scroll', () => this._onScroll(), { passive: true });
      s.addEventListener('touchstart', (e) => { if (!this.readonly && e.touches.length === 2) { e.preventDefault(); this._pinchStart(e); } }, { passive: false });
      s.addEventListener('touchmove', (e) => { if (this.pinch && e.touches.length >= 2) { e.preventDefault(); this._pinchMove(e); } else if (this.hold) e.preventDefault(); }, { passive: false });
      const end = (e) => { if (this.pinch && e.touches.length < 2) this._pinchEnd(e.touches.length); if (!e.touches.length) this.hold = false; };
      s.addEventListener('touchend', end); s.addEventListener('touchcancel', end);
      s.addEventListener('wheel', (e) => { if (this.readonly || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY); }, { passive: false });
      // taps (no movement): highlight / chrome / double-tap zoom / read-only page change
      let d = null;
      s.addEventListener('pointerdown', (e) => { d = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), n: 0 } : null; }, { passive: true });
      s.addEventListener('pointermove', (e) => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d = null; }, { passive: true });
      s.addEventListener('pointerup', (e) => {
        const t = d; d = null; if (!t || this.pinch || performance.now() - t.t > 380) return;
        const sel = getSelection(); if (sel && !sel.isCollapsed) return; this._tap(e.clientX, e.clientY);
      });
      window.addEventListener('resize', () => { if (!this.pages.length) return; this._layoutVars(); this._plan(); });
      window.addEventListener('keydown', (e) => {
        if (!this.pages.length || this.root.classList.contains('hidden')) return;
        if (e.key === 'PageDown' || (this.readonly && e.key === 'ArrowRight')) { this.step(1); e.preventDefault(); }
        if (e.key === 'PageUp' || (this.readonly && e.key === 'ArrowLeft')) { this.step(-1); e.preventDefault(); }
      });
    }
    _tap(x, y) {
      if (this.tool && this.tool !== 'hand') return; if (this._linkAt && performance.now() - this._linkAt < 450) return;
      const r = this.scroll.getBoundingClientRect(), f = (x - r.left) / r.width, now = performance.now();
      if (this.readonly) { if (f < 0.28) this.step(-1); else if (f > 0.72) this.step(1); return; }
      if (this.ev.liveTap) { const i = this._pageAtY(this.scroll.scrollTop + y - r.top), p = this.pages[i], b = p && p.el.getBoundingClientRect(); if (b && this.ev.liveTap(i, (x - b.left) / b.width, (y - b.top) / b.height)) { this.lastTap = null; return; } }
      const hit = this.hitHighlight(x, y); if (hit) { this.lastTap = null; this.ev.hlTap && this.ev.hlTap(hit, { x, y }); return; }
      const L0 = this.lastTap;
      if (L0 && now - L0.t < 320 && Math.hypot(x - L0.x, y - L0.y) < 40) { this.lastTap = null; const dt = L.prefs ? L.prefs.get('dbltap', 'full') : 'full'; if (dt === 'off') return; this.ev.toggleChrome && this.ev.toggleChrome(); if (dt === 'full' && this.ev.fullscreen) this.ev.fullscreen(); else this.setZoom(this.zoom > 1.05 ? 1 : 2.5, x, y); return; }
      this.lastTap = { t: now, x, y }; this.ev.toggleChrome && this.ev.toggleChrome();
    }
  }
  L.PdfViewer = PdfViewer;
})();
