/* Pagae - native PDF pages. When the app shell offers window.PagaePdf (the Kotlin PdfEngine), page pictures can be drawn by
 * Android's own PDF engine instead of pdf.js: usually several times faster and lighter on memory. pdf.js keeps doing what the
 * platform engine cannot (text, search, links, passwords), and remains the fallback for every single render: a page that the
 * native side cannot draw, or draws at a different size, is drawn by pdf.js as before.
 *
 * Off by default until measured on real phones (Settings > "Native PDF engine"). Timings of both engines are kept for the
 * diagnostics panel so the difference is a number, not an impression. Nothing is sent anywhere: bytes go to the app's own cache. */
(() => {
  'use strict';
  const L = window.Lumen, KEY = 'lumen.npdf', N = () => window.PagaePdf, CHUNK = 768 * 1024;
  const st = { js: { n: 0, ms: 0 }, nat: { n: 0, ms: 0 }, fallbacks: 0, lastError: '' };
  const present = () => !!N();                                                                   // the app shell has the engine
  const supported = () => { try { return !!(N() && N().available()); } catch (e) { return false; } };   // ...and it is in working order
  /** '' | 'crashed' (a past run closed while drawing a PDF; the engine keeps itself off) | 'refused' (off until the app restarts) */
  const offReason = () => { try { return N() && N().offReason ? String(N().offReason()) : ''; } catch (e) { return ''; } };
  const enabled = () => { try { return supported() && localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  /** copies the document to the native side; resolves to { doc, pages, sizes } or null. Never throws. */
  async function attach(blob) {
    if (!enabled() || !blob || !blob.size) return null; let id = '';
    try {
      id = N().begin(); if (!id) return null;
      for (let o = 0, k = 0; o < blob.size; o += CHUNK, k++) { if (!N().chunk(id, b64(await blob.slice(o, o + CHUNK).arrayBuffer()))) { st.lastError = 'copy'; return null; } if (k % 6 === 5) await new Promise((r) => setTimeout(r, 0)); }
      const r = JSON.parse(N().end(id, blob.size)); id = '';
      if (!r.ok) { st.lastError = r.error || 'open'; return null; }
      return r;
    } catch (e) { st.lastError = 'bridge'; try { if (id) N().abort(id); } catch (e2) { /* ignore */ } return null; }
  }
  /** one page as a canvas of exactly w x h pixels, or null (the caller then uses pdf.js) */
  async function render(h, index, w, hh, tile) {   // tile { x, y, w, h }: only that part of the w x hh page picture
    if (!h || !h.doc || index < 0 || index >= h.pages) return null; const t0 = performance.now(), ow = tile ? tile.w : w, oh = tile ? tile.h : hh;
    try {
      const res = await fetch('/__pdf/' + h.doc + '/' + index + '?w=' + w + '&h=' + hh + (tile ? '&x=' + tile.x + '&y=' + tile.y + '&tw=' + tile.w + '&th=' + tile.h : ''), { cache: 'no-store' }); if (!res.ok) throw new Error(await res.text());
      const buf = await res.arrayBuffer(); if (buf.byteLength !== ow * oh * 4) throw new Error('size');
      const c = document.createElement('canvas'); c.width = ow; c.height = oh; c.getContext('2d', { alpha: false }).putImageData(new ImageData(new Uint8ClampedArray(buf), ow, oh), 0, 0);
      st.nat.n++; st.nat.ms += performance.now() - t0; return c;
    } catch (e) { st.fallbacks++; st.lastError = String(e && e.message || e).slice(0, 40); if (/closed/.test(st.lastError)) h.doc = null; return null; }
  }
  /** does the native page have the same shape as pdf.js sees it? (crop boxes and rotation can differ; then pdf.js draws it) */
  const sameShape = (h, index, w, hh) => { const s = h && h.sizes && h.sizes[index]; return !!s && Math.abs(s[0] / s[1] - w / hh) < 0.004; };
  const close = (h) => { try { if (h && h.doc && N()) N().close(h.doc); } catch (e) { /* ignore */ } if (h) h.doc = null; };
  const noteJs = (ms) => { st.js.n++; st.js.ms += ms; };
  function stats() { let nat = null; try { if (supported()) nat = JSON.parse(N().stats()); } catch (e) { /* ignore */ } return { supported: supported(), enabled: enabled(), off: offReason(), js: st.js, nat: st.nat, fallbacks: st.fallbacks, lastError: st.lastError, engine: nat }; }
  L.nativePdf = { supported, enabled, present, offReason, wanted: () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }, set: (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); if (on && N() && N().reset) N().reset(); } catch (e) { /* ignore */ } }, attach, render, sameShape, close, noteJs, stats };
})();
