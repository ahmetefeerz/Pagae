/* Pagae 3.0 - what lives on a page: moving pictures, the live black hole and questions to Efai (the source says where: src.live(i)).
 * The page itself always holds the still picture, so nothing here is needed for reading. A moving picture is laid over its still
 * only while the page lies flat and is in view: it stops while a page turns, while scrolling or zooming, under an open sheet and
 * in the background. One frame at a time is decoded and kept. If a phone cannot keep up, every second frame is left out.
 * A tap stops or starts it, and that choice is kept; with "remove animations" in the phone's settings it waits for the tap. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const A = () => L.app, off = () => { const v = A().store.get('liveOff', null); return v === null ? calm() : !!v; };
  const weak = () => (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;

  // ---- players: play(), pause(), size(cssW, cssH), close(); el is what goes on the page ---------------------------------------
  /** an animated picture, frame by frame (ImageDecoder); a WebView without it shows the file in an <img> that is there only while it plays */
  class Clip {
    constructor(load) { this.el = document.createElement('canvas'); this.load = load; this.i = 0; this.on = false; this.t = 0; this.step = weak() ? 2 : 1; this.slow = 0; this.shown = 0; }
    async _open() {
      const blob = await this.load(); if (this.gone || !blob) return false; const type = blob.type || 'image/webp';
      if (window.ImageDecoder && await ImageDecoder.isTypeSupported(type).catch(() => false)) {
        const d = new ImageDecoder({ data: await blob.arrayBuffer(), type }); await d.tracks.ready; await d.completed; if (this.gone) { d.close(); return false; } this.dec = d; this.n = d.tracks.selectedTrack.frameCount; return true;
      }
      const im = new Image(); im.alt = ''; this.url = URL.createObjectURL(blob); this.img = im; return true;
    }
    async play() {
      if (this.on || this.gone) return; this.on = true; try { this.ready = this.ready || this._open(); if (!(await this.ready) || !this.on) return; } catch (e) { console.warn('moving picture', e); this.on = false; return; }
      if (this.img) { this.img.src = this.url; this.img.className = 'lv-img'; this.el.after(this.img); this.shown++; return; }
      if (!this.busy) this._next();
    }
    async _next() {
      if (!this.on || this.gone) return; this.busy = true; const t0 = performance.now();
      try {
        const { image } = await this.dec.decode({ frameIndex: this.i }), ms = Math.max(16, (image.duration || 50000) / 1000) * this.step;
        if (this.on && !this.gone) { const c = this.el; if (c.width !== image.displayWidth) { c.width = image.displayWidth; c.height = image.displayHeight; } c.getContext('2d').drawImage(image, 0, 0); this.shown++; if (this.out) this.out(this.el); } image.close();
        const cost = performance.now() - t0; this.slow = cost > ms * 0.7 ? this.slow + 1 : Math.max(0, this.slow - 0.2); if (this.slow > 6 && this.step < 3) { this.step++; this.slow = 0; }
        this.i = (this.i + this.step) % this.n; this.busy = false; if (this.on) { clearTimeout(this.t); this.t = setTimeout(() => this._next(), Math.max(0, ms - cost)); }
      } catch (e) { this.busy = false; if (this.on && !this.gone) { console.warn('moving picture', e); this.on = false; } }
    }
    pause() { this.on = false; clearTimeout(this.t); if (this.img) { this.img.remove(); this.img.removeAttribute('src'); } }
    size() { /* the frames have their own size */ }
    close() { this.pause(); this.gone = true; if (this.dec) { try { this.dec.close(); } catch (e) { /* closed */ } } if (this.url) URL.revokeObjectURL(this.url); this.el.width = this.el.height = 1; }
  }
  /** Efai's black hole in its light form, seen from another place; [view] as "r=0.2 incl=8 warm=1". A phone that cannot keep the
   *  pace gets half of it, then the still picture of the page: turning pages comes first. */
  class Hole {
    constructor(view) { this.el = document.createElement('canvas'); this.view = {}; for (const p of String(view || '').split(/\s+/)) { const [k, v] = p.split('='); if (k && isFinite(+v)) this.view[k] = +v; } this.shown = 0; }
    size(w, h) { const k = Math.min(Math.min(devicePixelRatio || 1, 2), (weak() ? 420 : 760) / w); this.w = Math.round(w * k); this.h = Math.round(h * k); if (this.bh && this.el.width !== this.w) { this.el.width = this.w; this.el.height = this.h; this.bh.resize(); this.bh.draw(); } }
    async play() {
      if (this.gone || this.tired) return;
      if (!this.bh) {
        this.el.width = this.w; this.el.height = this.h; const b = this.bh = new L.BlackHole(this.el, this.view, 'light'), d = b.draw.bind(b); b.fps = weak() ? 15 : 24; b.draw = () => { d(); if (this.out && b.maps) this.out(this.el); };
        b.onslow = () => { if (b.fps > 12) b.fps = 12; else { this.tired = true; b.stop(); } };
      }
      this.want = true; if (!(await this.bh.ready)) { this.tired = true; throw new Error('no baked files'); } if (this.gone || !this.want) return; this.shown++; this.bh.start();
    }
    pause() { this.want = false; if (this.bh) this.bh.stop(); }
    close() { this.gone = true; if (this.bh) this.bh.destroy(); }
  }

  /** a film of a .pagae page: the reader starts it with a tap, with its sound. Its frames are drawn on the paper like the still picture;
   *  it waits while the page turns, goes on afterwards, and gives the still picture back at its end */
  class Film {
    constructor(it) { this.it = it; this.el = document.createElement('canvas'); this.want = false; this.shown = 0; }
    size(w, h) { const k = Math.min(devicePixelRatio || 1, 2, 1280 / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); if (Math.abs(W - this.el.width) > 2 || Math.abs(H - this.el.height) > 2) { this.el.width = W; this.el.height = H; if (this.shown) this._draw(); } }
    _open() {
      const o = this.it.o, v = this.v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.muted = !!o.mute; v.volume = o.vol === undefined ? 1 : o.vol; v.src = this.url = URL.createObjectURL(this.it.blob);
      const done = () => { if (o.loop) { v.currentTime = o.from || 0; v.play().catch(() => {}); } else this._end(); }; v.addEventListener('ended', done); v.addEventListener('timeupdate', () => { if (o.to && v.currentTime >= o.to) done(); }); v.addEventListener('error', () => { if (!this.gone) { this._end(); A().toast(T('This video cannot be played on this phone.', 'Bu video bu telefonda oynatılamıyor.')); } });
      if (o.from) v.currentTime = o.from;
    }
    _draw() { const c = this.el, g = c.getContext('2d'); g.fillStyle = '#0b0d12'; g.fillRect(0, 0, c.width, c.height); L.pgd.draw.fit(g, this.v, 0, 0, c.width, c.height, this.it.o.fit || 'contain'); if (this.out) this.out(c); }
    _next() { const v = this.v, go = () => { if (this.gone || !this.on || v.paused) return; if (v.readyState >= 2) { this._draw(); if (!this.shown++ && this.onshow) this.onshow(); } this._next(); }; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(go); else requestAnimationFrame(go); }
    _end() { this.want = false; this.pause(); this.shown = 0; if (this.v) this.v.currentTime = this.it.o.from || 0; if (this.onend) this.onend(); }
    toggle() { this.want = !this.want; }
    async play() { if (this.on || this.gone) return; this.on = true; if (!this.v) this._open(); try { await this.v.play(); } catch (e) { if (this.gone || !this.on) return; this.v.muted = true; await this.v.play(); } if (this.gone || !this.on) { this.v.pause(); return; } this._next(); }
    pause() { this.on = false; if (this.v) this.v.pause(); }
    close() { this.gone = true; this.pause(); if (this.v) { this.v.removeAttribute('src'); this.v.load(); URL.revokeObjectURL(this.url); } this.el.width = this.el.height = 1; }
  }

  // ---- one item on a page -----------------------------------------------------------------------------------------------------
  let items = [], src = null, key = '', wake = 0, view = null;
  const sheetOpen = () => !!document.querySelector('.sheet:not(.hidden)');
  function make(host, page, it) {
    const el = document.createElement('div'); el.className = 'lv'; const o = { page, it, el };
    if (it.kind === 'ask') { const b = document.createElement('button'); b.type = 'button'; b.className = 'lv-ask'; b.setAttribute('aria-label', T(`Ask Efai: ${it.q}`, `Efai’ye sor: ${it.q}`)); b.onclick = () => ask(it.q); el.appendChild(b); }
    else {
      o.player = it.kind === 'film' ? new Film(it) : it.kind === 'hole' ? new Hole(it.view) : new Clip(() => src.file(it.path)); el.appendChild(o.player.el);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lv-play'; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>'; b.setAttribute('aria-label', T('Play or stop the moving picture', 'Hareketli resmi oynat ya da durdur')); b.onclick = it.kind === 'film' ? () => film(o) : toggle; el.appendChild(b);
      if (it.kind === 'film') { o.player.onshow = () => el.classList.add('live'); o.player.onend = () => { el.classList.remove('live'); o.framed = false; paint(); }; }
    }
    host.appendChild(el); return o;
  }
  function clear() { clearTimeout(wake); for (const o of items) { if (o.player) o.player.close(); if (patch) patch.drop(o); o.el.remove(); } items = []; key = ''; if (pcan) pcan.classList.remove('on'); }
  function pause() { for (const o of items) { if (o.player) o.player.pause(); } }
  /** lay the items of [pages] out and let them play; place(o) puts one where it belongs and says whether it is in view */
  function show(pages, hostOf, place) {
    const v = A().active(), s = v && v.src; if (s !== src) { clear(); src = s; } if (!s || !s.live) return;
    const k = A().mode + '|' + pages.join() + '|' + (s.layoutKey ? s.layoutKey() : ''); if (k !== key) { clear(); src = s; key = k; for (const p of pages) for (const it of s.live(p)) { const h = hostOf(p); if (h) items.push(make(h, p, it)); } }
    if (!items.length) return; view = place; play();
  }
  function play() {
    clearTimeout(wake); if (document.hidden || !items.length) return; const stop = off();
    if (sheetOpen()) { pause(); wake = setTimeout(play, 500); return; }
    for (const o of items) { const seen = view(o); o.el.classList.toggle('on', seen); if (!o.player) continue;
      if (o.it.kind === 'film') { if (seen && o.player.want) o.player.play().catch((e) => { console.warn('film', e); o.player._end(); }); else o.player.pause(); continue; }
      o.el.classList.toggle('still', stop);
      if (seen && !stop) o.player.play().then(() => { if (o.player.shown) o.el.classList.add('live'); }).catch((e) => { console.warn('live picture', e); o.el.classList.remove('live'); }); else o.player.pause(); }
    wake = setTimeout(play, 900);   // a sheet may open over the page without telling
  }
  function toggle() { const stop = !off(); A().store.set('liveOff', stop); play(); }
  /** one film at a time: another one stops when this one starts */
  function film(o) { for (const x of items) if (x !== o && x.it.kind === 'film') x.player.want = false; o.player.toggle(); play(); }
  function ask(q) { const c = A().chat; if (!c) return; c.open({ kind: 'page', sel: '' }); const i = $('ch-in'); i.value = q; i.dispatchEvent(new Event('input')); }

  // ---- the 3D book: the layer lies over the canvas and follows the camera -------------------------------------------------------
  /** the CSS matrix that takes a w x h box to four corners (top left, top right, bottom right, bottom left) */
  function matrix(w, h, q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / d, i = (dx1 * dy3 - dx3 * dy1) / d, n = (v) => +v.toFixed(9);
    return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + i * x3) / h, (y3 - y0 + i * y3) / h, 0, i / h, 0, 0, 1, 0, x0, y0, 0, 1].map(n).join()})`;
  }
  let layer = null, patch = null, pcan = null, flat = false, list = [];
  /** the canvas that lays the frames on the curved paper; without it (no second context) they are laid flat over the page */
  function patcher(r) {
    if (patch && patch.lost) { pcan.remove(); patch = pcan = null; } if (patch || flat) return patch;
    try { pcan = document.createElement('canvas'); pcan.id = 'live-gl'; patch = r.engine.patcher(pcan); layer.insertBefore(pcan, layer.firstChild); } catch (e) { console.warn('live pictures lie flat', e.message); patch = pcan = null; flat = true; }
    return patch;
  }
  function paint() { if (!patch || patch.lost || !layer || layer.classList.contains('off')) return; const l = list.filter((x) => x.key.framed && x.key.el.classList.contains('on')); patch.draw(l); pcan.classList.toggle('on', !!l.length); }
  function frame(r, moving) {
    if (!r.src || !r.src.live) { if (items.length || src) { clear(); src = null; } return; }
    if (moving) { if (layer && !layer.classList.contains('off')) { layer.classList.add('off'); pause(); clearTimeout(wake); } return; }
    if (!layer) { layer = document.createElement('div'); layer.id = 'live'; r.canvas.parentNode.insertBefore(layer, r.canvas.nextSibling); }
    const lay = r.layout(), cam = r.engine.camera, d = r.dpr, pages = [0, 1].filter((s) => r.mode !== 'focus' || s === r.focus).map((s) => r.pageAt(s)).filter((i) => i >= 0), W = r.engine.vw / d, H = r.engine.vh / d, P = patcher(r), read = r.readNow(); let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9; list = [];
    layer.classList.toggle('bent', !!P);
    show(pages, () => layer, (o) => {
      const b = lay.rects[o.page - (r.shown === undefined ? r.cur : r.shown)]; if (!b) return false; const [x, y, w, h] = o.it.r, at = (u, v) => cam.project(b[0] + u * b[2], b[1] + v * b[3]).map((z) => z / d), q = [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)];
      const cw = Math.max(2, Math.round(q[1][0] - q[0][0])), ch = Math.max(2, Math.round(q[3][1] - q[0][1])), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
      const st = o.el.style; st.width = cw + 'px'; st.height = ch + 'px'; st.transform = matrix(cw, ch, q); if (o.player) o.player.size(cw, ch); const seen = Math.max(...xs) > 0 && Math.min(...xs) < W && Math.max(...ys) > 0 && Math.min(...ys) < H, slot = o.page - r.cur;
      if (P && o.player && seen && !list.some((l) => l.key === o)) {
        list.push({ key: o, part: o.it.r, page: r._sheet(o.page, b, slot === 0 ? [1, 1] : [0, 1], slot, read) }); if (!o.player.out) o.player.out = (el) => { if (patch && !patch.lost) { patch.frame(o, el); o.framed = true; paint(); } };
        const m = ch * 0.12 + 12; X0 = Math.min(X0, ...xs.map((v) => v - m)); X1 = Math.max(X1, ...xs.map((v) => v + m)); Y0 = Math.min(Y0, ...ys.map((v) => v - m)); Y1 = Math.max(Y1, ...ys.map((v) => v + m));   // the paper rises: room around it
        const q0 = [Math.max(0, X0), Math.max(0, Y0), Math.min(W, X1), Math.min(H, Y1)].map((v) => Math.round(v * d)); patch.area(q0[0], q0[1], Math.max(1, q0[2] - q0[0]), Math.max(1, q0[3] - q0[1])); const s = pcan.style; s.left = q0[0] / d + 'px'; s.top = q0[1] / d + 'px'; s.width = (q0[2] - q0[0]) / d + 'px'; s.height = (q0[3] - q0[1]) / d + 'px';
      }
      return seen;
    });
    layer.classList.remove('off'); paint();
  }

  // ---- the scrolling viewer: items sit in the page elements ---------------------------------------------------------------------
  let sT = 0;
  function scrolled(v, now) {
    if (!v.src || !v.src.live) { if (items.length || src) { clear(); src = null; } return; }
    pause(); clearTimeout(wake); clearTimeout(sT); sT = setTimeout(() => {
      if (!v.src || A().mode !== 'viewer') return; const box = v.scroll.getBoundingClientRect(), vis = v.pages.map((p, i) => i).filter((i) => { if (Math.abs(i - v.cur) > 4) return false; const r = v.pages[i].el.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom; });
      show(vis, (i) => v.pages[i].el, (o) => { const s = o.el.style, [x, y, w, h] = o.it.r; s.left = x * 100 + '%'; s.top = y * 100 + '%'; s.width = w * 100 + '%'; s.height = h * 100 + '%'; const r = o.el.getBoundingClientRect(); if (o.player && r.width) o.player.size(r.width, r.height); return r.bottom > box.top + 8 && r.top < box.bottom - 8; });
    }, now ? 0 : 180);
  }

  /** a tap at (x, y) of page [page]: true when something there took it */
  function tap(s, page, x, y) {
    if (!s || !s.live) return false; const it = s.live(page).find(({ r }) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]); if (!it) return false;
    if (it.kind === 'ask') ask(it.q); else if (it.kind === 'film') { const o = items.find((z) => z.page === page && z.it.id === it.id); if (!o) return false; film(o); } else toggle(); return true;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); clearTimeout(wake); } else if (items.length) play(); });
  L.live = { frame, scrolled, tap, clear: () => { clear(); src = null; }, get items() { return items; } };
})();
