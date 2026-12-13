/* Lumen 0.13 - document scanner: photos -> clean, searchable, signed PDF. Everything happens on the phone. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc, tick = () => new Promise((r) => setTimeout(r, 0));
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const SIGKEY = 'lumen.sig';
  const S = { pages: [], sel: -1, view: 'list', busy: false, ocr: true, lang: 'tur+eng', name: '', sig: null, out: null, ctl: null, cfgLoaded: false };
  const FILTERS = () => [['auto', T('Document', 'Belge')], ['color', T('Colour', 'Renkli')], ['bw', T('Black & white', 'Siyah-beyaz')], ['orig', T('Original', 'Orijinal')]];
  const MAXSRC = 2400, MAXOUT = 2000;

  // ---- image helpers ----------------------------------------------------------------------------------------------
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function loadFile(f) {
    let bmp; try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(f); }
    const k = Math.min(1, MAXSRC / Math.max(bmp.width, bmp.height)), c = mk(bmp.width * k, bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close(); return c;
  }
  /** document corners: threshold (Otsu) on a small copy, largest bright blob, extreme points. Returns 4 normalised points TL,TR,BR,BL. */
  function detect(src) {
    const k = 260 / Math.max(src.width, src.height), w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k)), c = mk(w, h), g = c.getContext('2d'); g.filter = 'blur(1.5px)'; g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let i = 0; i < w * h; i++) { const v = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; gray[i] = v; hist[v]++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wb = 0, sb = 0, best = 0, th = 128; for (let t = 0; t < 256; t++) { wb += hist[t]; if (!wb) continue; const wf = w * h - wb; if (!wf) break; sb += t * hist[t]; const mb = sb / wb, mf = (sum - sb) / wf, v = wb * wf * (mb - mf) * (mb - mf); if (v > best) { best = v; th = t; } }
    const mask = new Uint8Array(w * h); let on = 0; for (let i = 0; i < w * h; i++) { mask[i] = gray[i] > th ? 1 : 0; on += mask[i]; }
    let bord = 0, bn = 0; for (let x = 0; x < w; x++) { bord += mask[x] + mask[(h - 1) * w + x]; bn += 2; } for (let y = 0; y < h; y++) { bord += mask[y * w] + mask[y * w + w - 1]; bn += 2; } if (bord / bn > 0.6) for (let i = 0; i < w * h; i++) mask[i] ^= 1;
    const lab = new Int32Array(w * h), stack = new Int32Array(w * h); let bestA = 0, bestPts = null, id = 0;
    for (let s0 = 0; s0 < w * h; s0++) { if (!mask[s0] || lab[s0]) continue; id++; let sp = 0, area = 0; stack[sp++] = s0; lab[s0] = id; let mnS = 1e9, mxS = -1e9, mnD = 1e9, mxD = -1e9, p = [0, 0, 0, 0];
      while (sp) { const i = stack[--sp], x = i % w, y = (i / w) | 0; area++; const s = x + y, dd = x - y; if (s < mnS) { mnS = s; p[0] = i; } if (s > mxS) { mxS = s; p[2] = i; } if (dd > mxD) { mxD = dd; p[1] = i; } if (dd < mnD) { mnD = dd; p[3] = i; }
        if (x > 0 && mask[i - 1] && !lab[i - 1]) { lab[i - 1] = id; stack[sp++] = i - 1; } if (x < w - 1 && mask[i + 1] && !lab[i + 1]) { lab[i + 1] = id; stack[sp++] = i + 1; } if (y > 0 && mask[i - w] && !lab[i - w]) { lab[i - w] = id; stack[sp++] = i - w; } if (y < h - 1 && mask[i + w] && !lab[i + w]) { lab[i + w] = id; stack[sp++] = i + w; } }
      if (area > bestA) { bestA = area; bestPts = p.slice(); } }
    if (!bestPts || bestA < w * h * 0.12 || bestA > w * h * 0.97) return null;
    const pts = bestPts.map((i) => [(i % w) / (w - 1), ((i / w) | 0) / (h - 1)]); const area = Math.abs((pts[0][0] * pts[1][1] - pts[1][0] * pts[0][1]) + (pts[1][0] * pts[2][1] - pts[2][0] * pts[1][1]) + (pts[2][0] * pts[3][1] - pts[3][0] * pts[2][1]) + (pts[3][0] * pts[0][1] - pts[0][0] * pts[3][1])) / 2; if (area < 0.1) return null; return pts;
  }
  const FULL = () => [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]];
  /** perspective-correct the quad into an upright rectangle */
  function warp(src, q, maxSide, ratio) {
    const P = q.map(([x, y]) => [x * src.width, y * src.height]), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let W = (d(P[0], P[1]) + d(P[3], P[2])) / 2, H = (d(P[0], P[3]) + d(P[1], P[2])) / 2; if (ratio) { const ar = W * H; W = Math.sqrt(ar * ratio); H = W / ratio; } const k = Math.min(1, maxSide / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    const [x0, y0] = P[0], [x1, y1] = P[1], [x2, y2] = P[2], [x3, y3] = P[3], dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1; let gg = 0, hh = 0; if (Math.abs(den) > 1e-9) { gg = (dx3 * dy2 - dx2 * dy3) / den; hh = (dx1 * dy3 - dx3 * dy1) / den; }
    const a = x1 - x0 + gg * x1, b = x3 - x0 + hh * x3, c = x0, dd = y1 - y0 + gg * y1, e = y3 - y0 + hh * y3, f = y0;
    const sc = src.getContext('2d').getImageData(0, 0, src.width, src.height), sd = sc.data, sw = src.width, sh = src.height, out = mk(W, H), og = out.getContext('2d'), od = og.createImageData(W, H), o = od.data;
    for (let y = 0; y < H; y++) { const v = y / (H - 1); for (let x = 0; x < W; x++) { const u = x / (W - 1), z = gg * u + hh * v + 1, sx = (a * u + b * v + c) / z, sy = (dd * u + e * v + f) / z; const ix = Math.max(0, Math.min(sw - 1.001, sx)), iy = Math.max(0, Math.min(sh - 1.001, sy)), x_ = ix | 0, y_ = iy | 0, fx = ix - x_, fy = iy - y_, i00 = (y_ * sw + x_) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, oi = (y * W + x) * 4;
      for (let ch = 0; ch < 3; ch++) o[oi + ch] = sd[i00 + ch] * (1 - fx) * (1 - fy) + sd[i10 + ch] * fx * (1 - fy) + sd[i01 + ch] * (1 - fx) * fy + sd[i11 + ch] * fx * fy; o[oi + 3] = 255; } }
    og.putImageData(od, 0, 0); return out;
  }
  function rotate(c, deg) { deg = ((deg % 360) + 360) % 360; if (!deg) return c; const r = deg % 180 ? mk(c.height, c.width) : mk(c.width, c.height), g = r.getContext('2d'); g.translate(r.width / 2, r.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); return r; }
  /** remove uneven lighting and shadows: divide by a heavily blurred copy of the page itself */
  function enhance(c, mode) {
    if (mode === 'orig') return c; const w = c.width, h = c.height, g = c.getContext('2d'), img = g.getImageData(0, 0, w, h), d = img.data;
    const bw = Math.max(8, Math.round(w / 14)), bh = Math.max(8, Math.round(h / 14)), s = mk(bw, bh), sg = s.getContext('2d'); sg.drawImage(c, 0, 0, bw, bh); const sd = sg.getImageData(0, 0, bw, bh); box(sd.data, bw, bh, 2); box(sd.data, bw, bh, 2); sg.putImageData(sd, 0, 0);
    const big = mk(w, h), bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(s, 0, 0, w, h); const b = bg.getImageData(0, 0, w, h).data;
    for (let i = 0; i < d.length; i += 4) {
      if (mode === 'bw') { const gv = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8, bv = Math.max(40, (b[i] * 77 + b[i + 1] * 150 + b[i + 2] * 29) >> 8), r = gv / bv; const v = r > 0.88 ? 255 : r < 0.62 ? 0 : Math.round((r - 0.62) / 0.26 * 255); d[i] = d[i + 1] = d[i + 2] = v; }
      else { for (let k = 0; k < 3; k++) { const bv = Math.max(40, b[i + k]); let r = d[i + k] / bv; r = Math.min(1, r * 1.04); r = r > 0.92 ? 1 : Math.pow(r, mode === 'auto' ? 1.5 : 1.25); d[i + k] = Math.round(r * 255); } if (mode === 'auto') { const gv = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = d[i] * 0.35 + gv * 0.65; d[i + 1] = d[i + 1] * 0.35 + gv * 0.65; d[i + 2] = d[i + 2] * 0.35 + gv * 0.65; } }
    }
    g.putImageData(img, 0, 0); return c;
  }
  function box(d, w, h, r) { const t = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { let s = 0, n = 0; for (let i = -r; i <= r; i++) { const xx = Math.max(0, Math.min(w - 1, x + i)); s += d[(y * w + xx) * 4 + k]; n++; } t[(y * w + x) * 4 + k] = s / n; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { let s = 0, n = 0; for (let i = -r; i <= r; i++) { const yy = Math.max(0, Math.min(h - 1, y + i)); s += t[(yy * w + x) * 4 + k]; n++; } d[(y * w + x) * 4 + k] = s / n; } }
  function render(p, maxSide) { const c = warp(p.src, p.q, maxSide || MAXOUT, p.ratio); const r = rotate(c, p.rot); return enhance(r, p.filter); }
  const thumb = (p) => { if (!p._th) { const c = render(p, 420); p._th = c.toDataURL('image/jpeg', 0.7); c.width = c.height = 0; } return p._th; };
  const dirty = (p) => { p._th = null; };

  // ---- signature -------------------------------------------------------------------------------------------------
  const loadSig = () => { try { return L.kv.getItem(SIGKEY) || null; } catch (e) { return null; } };
  function trimSig(cv) { const g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0; for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 <= x0 || y1 <= y0) return null; const pad = 8, o = mk(x1 - x0 + 1 + pad * 2, y1 - y0 + 1 + pad * 2); o.getContext('2d').drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1); return o.toDataURL('image/png'); }
  const img = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

  // ---- UI ----------------------------------------------------------------------------------------------------------
  const sheet = () => $('sc-sheet'), body = () => $('sc-body');
  function head(title, back) { return `<div class="sheet-head">${back ? `<button class="icon-btn" data-a="back" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>` : ''}<h2 style="flex:1">${esc(title)}</h2><button class="icon-btn" data-a="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`; }
  function paint() {
    if (!sheet() || sheet().classList.contains('hidden')) return; const v = S.view;
    if (v === 'list') return paintList(); if (v === 'edit') return paintEdit(); if (v === 'sign') return paintSign(); if (v === 'place') return paintPlace(); if (v === 'export') return paintExport(); if (v === 'done') return paintDone();
  }
  function paintList() {
    const n = S.pages.length;
    body().innerHTML = head(T('Scan documents', 'Belge tara')) + (n ? `<div class="sc-grid">${S.pages.map((p, i) => `<button class="sc-th" data-a="edit" data-i="${i}"><img src="${thumb(p)}" alt=""><span>${i + 1}</span>${p.sig ? '<em>✍</em>' : ''}</button>`).join('')}</div>` : `<div class="sc-empty"><svg viewBox="0 0 24 24" style="width:54px;height:54px"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/></svg><p>${T('Photograph a paper document or pick photos from your gallery. Lumen straightens them, cleans the shadows and makes a searchable PDF with selectable text.', 'Kâğıt belgenin fotoğrafını çek ya da galeriden seç. Lumen düzeltir, gölgeleri temizler ve metni seçilebilir, aranabilir bir PDF yapar.')}</p></div>`) +
      `<div class="sc-act"><button class="btn primary" data-a="cam" style="margin-top:0">${T('Take photo', 'Fotoğraf çek')}</button><button class="btn ghost" data-a="gal" style="margin-top:0">${T('From gallery', 'Galeriden')}</button></div>` +
      (n ? `<div class="sc-act"><button class="btn ghost" data-a="sign" style="margin-top:10px">${T('Add signature', 'İmza ekle')}</button><button class="btn primary" data-a="export" style="margin-top:10px">${T('Create PDF', 'PDF oluştur')} (${n})</button></div>` : '') +
      `<input id="sc-cam" type="file" accept="image/*" capture="environment" class="hidden"><input id="sc-gal" type="file" accept="image/*" multiple class="hidden">` + (S.busy ? `<p class="note">${T('Processing…', 'İşleniyor…')}</p>` : '');
    wireInputs();
  }
  function wireInputs() { const add = async (e) => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; S.busy = true; paint(); for (const f of fs) { try { const src = await loadFile(f); const q = detect(src); S.pages.push({ src, q: q || FULL(), auto: !!q, rot: 0, filter: 'auto', sig: null }); } catch (er) { A.toast(T('Could not read that photo.', 'Bu fotoğraf okunamadı.')); } await tick(); } S.busy = false; if (fs.length === 1 && S.pages.length) { S.sel = S.pages.length - 1; S.view = 'edit'; } paint(); }; if ($('sc-cam')) $('sc-cam').onchange = add; if ($('sc-gal')) $('sc-gal').onchange = add; }
  // paper presets: known page proportions give a truer perspective fix and a proper page size in the PDF
  const PAPERS = () => [['auto', T('Auto', 'Otomatik'), 0], ['a4', 'A4', 210 / 297], ['letter', 'Letter', 8.5 / 11], ['a5', 'A5', 148 / 210], ['id', T('ID card', 'Kimlik'), 85.6 / 54], ['receipt', T('Receipt', 'Fiş'), 0.4], ['sq', T('Square', 'Kare'), 1], ['wide', '16:9', 16 / 9]];
  const centeredRect = (src, r) => { const rw = Math.min(0.92 * src.width, 0.92 * src.height * r), rh = rw / r, x0 = (1 - rw / src.width) / 2, y0 = (1 - rh / src.height) / 2; return [[x0, y0], [1 - x0, y0], [1 - x0, 1 - y0], [x0, 1 - y0]]; };
  let drag = -1, eCanvas = null, dPt = null, dStart = null, guides = [];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const EDGES = [[0, 1], [1, 2], [3, 2], [0, 3]]; // top, right, bottom, left (drag ids 4..7)
  const OPP = { 4: 6, 6: 4, 5: 7, 7: 5 };
  function paintEdit() {
    const p = S.pages[S.sel]; if (!p) { S.view = 'list'; return paint(); }
    body().innerHTML = head(T('Page', 'Sayfa') + ' ' + (S.sel + 1) + ' / ' + S.pages.length, true) + `<div class="sc-stage"><canvas id="sc-cv"></canvas></div><p class="note" style="text-align:center">${p.auto ? T('Edges found automatically. Drag the corners to fine-tune.', 'Kenarlar otomatik bulundu. Köşeleri sürükleyerek ayarla.') : T('Drag the four corners onto the corners of the page.', 'Dört köşeyi sayfanın köşelerine sürükle.')}</p>` +
      `<div class="sc-chips" id="sc-paper" role="listbox" aria-label="${T('Paper size', 'Kâğıt boyutu')}">${PAPERS().map(([k, n, r]) => `<button data-a="paper" data-k="${k}" data-r="${r}" class="${(p.paper || 'auto') === k ? 'on' : ''}">${n}</button>`).join('')}<button data-a="swap" aria-label="${T('Swap portrait and landscape', 'Dikey / yatay çevir')}">⟲</button></div>` +
      `<div class="sc-chips"><button data-a="sym" class="${S.sym ? 'on' : ''}">⇔ ${T('Symmetric', 'Simetrik')}</button><button data-a="snap" class="${S.snap !== false ? 'on' : ''}">🧲 ${T('Snap', 'Mıknatıs')}</button><button data-a="rect">▭ ${T('Straighten', 'Düzleştir')}</button><button data-a="auto">${T('Auto edges', 'Otomatik kenar')}</button><button data-a="full">${T('Whole photo', 'Tüm fotoğraf')}</button><button data-a="rot">↻ 90°</button></div>` +
      `<div class="seg four" id="sc-f">${FILTERS().map(([k, n]) => `<button data-a="filter" data-k="${k}" class="${p.filter === k ? 'on' : ''}">${n}</button>`).join('')}</div>` +
      `<div class="sc-act"><button class="btn ghost" data-a="del" style="margin-top:12px">${T('Delete page', 'Sayfayı sil')}</button><button class="btn ghost" data-a="allf" style="margin-top:12px">${T('Same for all pages', 'Hepsine uygula')}</button><button class="btn primary" data-a="prev" style="margin-top:12px">${T('Preview', 'Önizle')}</button></div>`;
    eCanvas = $('sc-cv'); drawEdit();
  }
  function drawEdit() {
    const p = S.pages[S.sel], cv = eCanvas; if (!cv || !p) return; const box = cv.parentElement.getBoundingClientRect(), maxW = Math.min(box.width || 360, 520), maxH = Math.round(innerHeight * 0.5), k = Math.min(maxW / p.src.width, maxH / p.src.height), dpr = Math.min(2, devicePixelRatio || 1);
    const cssW = Math.round(p.src.width * k), cssH = Math.round(p.src.height * k); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px'; cv.width = cssW * dpr; cv.height = cssH * dpr; const g = cv.getContext('2d'); g.drawImage(p.src, 0, 0, cv.width, cv.height);
    const pts = p.q.map(([x, y]) => [x * cv.width, y * cv.height]); g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.rect(0, 0, cv.width, cv.height); g.moveTo(pts[0][0], pts[0][1]); for (let i = 3; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill('evenodd');
    // rule-of-thirds grid across the (possibly skewed) page
    const lerp = (a2, b2, t) => [a2[0] + (b2[0] - a2[0]) * t, a2[1] + (b2[1] - a2[1]) * t]; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1 * dpr; g.beginPath();
    for (const t of [1 / 3, 2 / 3]) { const a2 = lerp(pts[0], pts[1], t), b2 = lerp(pts[3], pts[2], t), c2 = lerp(pts[0], pts[3], t), d2 = lerp(pts[1], pts[2], t); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.moveTo(c2[0], c2[1]); g.lineTo(d2[0], d2[1]); } g.stroke();
    g.strokeStyle = '#4de0c4'; g.lineWidth = 3 * dpr; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
    if (guides.length) { g.save(); g.setLineDash([6 * dpr, 5 * dpr]); g.strokeStyle = '#ffd24d'; g.lineWidth = 1.5 * dpr; for (const [ax, v] of guides) { g.beginPath(); if (ax === 'x') { g.moveTo(v * cv.width, 0); g.lineTo(v * cv.width, cv.height); } else { g.moveTo(0, v * cv.height); g.lineTo(cv.width, v * cv.height); } g.stroke(); } g.restore(); }
    // edge handles (pills) then corner handles
    EDGES.forEach(([i, j], k) => { const m = mid(pts[i], pts[j]), horiz = k % 2 === 0; g.fillStyle = drag === 4 + k ? '#4de0c4' : '#fff'; g.strokeStyle = '#4de0c4'; g.lineWidth = 2.5 * dpr; g.beginPath(); const w = (horiz ? 30 : 12) * dpr, h = (horiz ? 12 : 30) * dpr; if (g.roundRect) g.roundRect(m[0] - w / 2, m[1] - h / 2, w, h, 6 * dpr); else g.rect(m[0] - w / 2, m[1] - h / 2, w, h); g.fill(); g.stroke(); });
    pts.forEach(([x, y], i) => { g.fillStyle = drag === i ? '#4de0c4' : '#fff'; g.strokeStyle = '#4de0c4'; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(x, y, 13 * dpr, 0, 7); g.fill(); g.stroke(); });
    // loupe: keeps the finger from hiding the spot being placed
    if (drag >= 0 && dPt) {
      const r = 54 * dpr, z = 2.6, px = dPt[0] * cv.width, py = dPt[1] * cv.height, lx = px < cv.width / 2 ? cv.width - r - 8 * dpr : r + 8 * dpr, ly = r + 8 * dpr;
      g.save(); g.beginPath(); g.arc(lx, ly, r, 0, 7); g.clip(); g.fillStyle = '#000'; g.fillRect(lx - r, ly - r, 2 * r, 2 * r); g.drawImage(p.src, px / cv.width * p.src.width - r / z / cv.width * p.src.width, py / cv.height * p.src.height - r / z / cv.height * p.src.height, 2 * r / z / cv.width * p.src.width, 2 * r / z / cv.height * p.src.height, lx - r, ly - r, 2 * r, 2 * r);
      g.strokeStyle = 'rgba(77,224,196,.95)'; g.lineWidth = 1.2 * dpr; g.beginPath(); g.moveTo(lx - r, ly); g.lineTo(lx + r, ly); g.moveTo(lx, ly - r); g.lineTo(lx, ly + r); g.stroke(); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(lx, ly, r, 0, 7); g.stroke();
    }
  }
  const rel = (e) => { const r = eCanvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  document.addEventListener('pointerdown', (e) => {
    if (e.target !== eCanvas || S.view !== 'edit') return; const p = S.pages[S.sel], [x, y] = rel(e), r = eCanvas.getBoundingClientRect(); let b = -1, bd = 1e9;
    const cand = p.q.map((q, i) => [i, q]).concat(EDGES.map(([i, j], k) => [4 + k, mid(p.q[i], p.q[j])]));
    for (const [i, q] of cand) { const d = Math.hypot((q[0] - x) * r.width, (q[1] - y) * r.height) * (i >= 4 ? 1.12 : 1); if (d < bd) { bd = d; b = i; } }
    if (bd < 52) { drag = b; dPt = [x, y]; dStart = { x, y, q: p.q.map((a) => a.slice()) }; eCanvas.setPointerCapture(e.pointerId); e.preventDefault(); drawEdit(); }
  });
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  document.addEventListener('pointermove', (e) => {
    if (drag < 0 || S.view !== 'edit') return; const p = S.pages[S.sel], [x, y] = rel(e), r = eCanvas.getBoundingClientRect(), q0 = dStart.q; guides = []; p.auto = false; dPt = [clamp01(x), clamp01(y)];
    const cx = (q0[0][0] + q0[1][0] + q0[2][0] + q0[3][0]) / 4, cy = (q0[0][1] + q0[1][1] + q0[2][1] + q0[3][1]) / 4, snapOn = S.snap !== false, tolX = 10 / r.width, tolY = 10 / r.height;
    const snapX = (v, skip) => { if (!snapOn) return v; for (const t of [0, 1, ...q0.map((a, i) => (skip.includes(i) ? null : a[0])).filter((a) => a !== null)]) if (Math.abs(v - t) < tolX) { guides.push(['x', t]); return t; } return v; };
    const snapY = (v, skip) => { if (!snapOn) return v; for (const t of [0, 1, ...q0.map((a, i) => (skip.includes(i) ? null : a[1])).filter((a) => a !== null)]) if (Math.abs(v - t) < tolY) { guides.push(['y', t]); return t; } return v; };
    if (drag < 4) {
      const i = drag, hm = { 0: 1, 1: 0, 3: 2, 2: 3 }[i], vm = { 0: 3, 3: 0, 1: 2, 2: 1 }[i], om = { 0: 2, 2: 0, 1: 3, 3: 1 }[i];
      const px = clamp01(snapX(clamp01(x), [i])), py = clamp01(snapY(clamp01(y), [i])); p.q[i] = [px, py];
      if (S.sym) { p.q[hm] = [clamp01(2 * cx - px), py]; p.q[vm] = [px, clamp01(2 * cy - py)]; p.q[om] = [clamp01(2 * cx - px), clamp01(2 * cy - py)]; }
    } else {
      const k = drag - 4, [i, j] = EDGES[k], dx = x - dStart.x, dy = y - dStart.y, horiz = k % 2 === 0, oi = EDGES[OPP[drag] - 4];
      const mv = (idx, a2) => { p.q[idx] = [clamp01(q0[idx][0] + (horiz ? 0 : a2[0])), clamp01(q0[idx][1] + (horiz ? a2[1] : 0))]; };
      let d2 = horiz ? [0, dy] : [dx, 0]; if (snapOn) { const nv = horiz ? snapY(q0[i][1] + dy, [i, j]) - q0[i][1] : snapX(q0[i][0] + dx, [i, j]) - q0[i][0]; d2 = horiz ? [0, nv] : [nv, 0]; }
      mv(i, d2); mv(j, d2); if (S.sym) { const o = [-d2[0], -d2[1]]; mv(oi[0], o); mv(oi[1], o); }
    }
    drawEdit();
  });
  document.addEventListener('pointerup', () => { if (drag >= 0) { drag = -1; dPt = null; guides = []; const p = S.pages[S.sel]; if (p) { dirty(p); drawEdit(); } } });
  function paintPrev() { const p = S.pages[S.sel]; const c = render(p, 1100); S.view = 'prev'; body().innerHTML = head(T('Preview', 'Önizleme'), true) + `<div class="sc-stage"><img class="sc-prev" src="${c.toDataURL('image/jpeg', 0.85)}" alt=""></div><div class="sc-act"><button class="btn ghost" data-a="back" style="margin-top:12px">${T('Edit', 'Düzenle')}</button><button class="btn primary" data-a="ok" style="margin-top:12px">${T('Done', 'Tamam')}</button></div>`; c.width = c.height = 0; }

  // signature drawing + placement
  let pad = null;
  function paintSign() {
    const have = S.sig || loadSig(); body().innerHTML = head(T('Your signature', 'İmzan'), true) + `<p class="note">${T('Sign with your finger inside the box. It is saved on this phone only.', 'Parmağınla kutunun içine imzala. Yalnızca bu telefonda saklanır.')}</p><div class="sc-pad"><canvas id="sg-cv" width="900" height="320"></canvas></div>` +
      `<div class="sc-act"><button class="btn ghost" data-a="sgclear" style="margin-top:10px">${T('Clear', 'Temizle')}</button>${have ? `<button class="btn ghost" data-a="sguse" style="margin-top:10px">${T('Use saved', 'Kayıtlıyı kullan')}</button>` : ''}<button class="btn primary" data-a="sgsave" style="margin-top:10px">${T('Save & place', 'Kaydet ve yerleştir')}</button></div>` + (have ? `<p class="note" style="text-align:center"><img src="${have}" alt="" style="max-height:60px;background:#fff;border-radius:8px;padding:4px"></p>` : '');
    pad = $('sg-cv'); const g = pad.getContext('2d'); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b1b4d'; let down = false, last = null;
    const pos = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * pad.width, (e.clientY - r.top) / r.height * pad.height]; };
    pad.onpointerdown = (e) => { down = true; last = pos(e); pad.setPointerCapture(e.pointerId); g.beginPath(); g.arc(last[0], last[1], 3.5, 0, 7); g.fillStyle = '#0b1b4d'; g.fill(); e.preventDefault(); };
    pad.onpointermove = (e) => { if (!down) return; const p = pos(e); g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; };
    pad.onpointerup = pad.onpointercancel = () => { down = false; };
  }
  let place = { page: 0, x: 0.62, y: 0.86, w: 0.3, dataUrl: null, bg: null, target: 'scan', pdf: null };
  async function startPlace(target) {
    place.target = target || 'scan'; place.dataUrl = S.sig || loadSig(); if (!place.dataUrl) { S.view = 'sign'; return paint(); }
    if (place.target === 'scan') { if (!S.pages.length) { A.toast(T('Scan a page first.', 'Önce bir sayfa tara.')); return; } place.page = Math.min(place.page, S.pages.length - 1); const p = S.pages[place.page]; if (p.sig) Object.assign(place, { x: p.sig.x, y: p.sig.y, w: p.sig.w }); }
    place.bg = null; S.view = 'place'; paint(); await loadPlaceBg(); drawPlace();
  }
  async function loadPlaceBg() { if (place.target === 'scan') { const c = render(S.pages[place.page], 900); place.bg = c; } else { const c = A.active(); place.bg = c && c.src ? await c.src.render(place.page, 900) : null; } }
  function paintPlace() {
    const total = place.target === 'scan' ? S.pages.length : (A.current ? A.current.count : 1);
    body().innerHTML = head(T('Place signature', 'İmzayı yerleştir'), true) + `<div class="sc-act" style="margin:0 0 8px"><button class="icon-btn" data-a="pp" ${place.page <= 0 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><span style="flex:1;text-align:center;align-self:center">${T('Page', 'Sayfa')} ${place.page + 1} / ${total}</span><button class="icon-btn" data-a="pn" ${place.page >= total - 1 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div><div class="sc-stage"><canvas id="pl-cv"></canvas></div><p class="note" style="text-align:center">${T('Tap the page to move the signature.', 'İmzayı taşımak için sayfaya dokun.')}</p><label class="field"><span>${T('Size', 'Boyut')}</span><input id="pl-w" type="range" min="12" max="60" value="${Math.round(place.w * 100)}"></label>` +
      `<div class="sc-act"><button class="btn ghost" data-a="plremove" style="margin-top:10px">${T('Remove', 'Kaldır')}</button><button class="btn ghost" data-a="plnew" style="margin-top:10px">${T('Redraw', 'Yeniden çiz')}</button><button class="btn primary" data-a="plok" style="margin-top:10px">${place.target === 'scan' ? T('Apply', 'Uygula') : T('Save PDF', 'PDF kaydet')}</button></div>`;
    const cv = $('pl-cv'); cv.onpointerdown = (e) => { const r = cv.getBoundingClientRect(); place.x = (e.clientX - r.left) / r.width; place.y = (e.clientY - r.top) / r.height; drawPlace(); }; cv.onpointermove = (e) => { if (e.buttons) cv.onpointerdown(e); }; $('pl-w').oninput = (e) => { place.w = e.target.value / 100; drawPlace(); };
  }
  async function drawPlace() { const cv = $('pl-cv'); if (!cv || !place.bg) return; const k = Math.min(Math.min(innerWidth - 60, 520) / place.bg.width, innerHeight * 0.5 / place.bg.height), w = Math.round(place.bg.width * k), h = Math.round(place.bg.height * k); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d'); g.drawImage(place.bg, 0, 0, cv.width, cv.height); const im = await img(place.dataUrl), sw = place.w * cv.width, sh = sw * im.height / im.width; g.drawImage(im, place.x * cv.width - sw / 2, place.y * cv.height - sh / 2, sw, sh); }

  function paintExport() {
    if (!S.name) S.name = T('Scan', 'Tarama') + ' ' + new Date().toLocaleDateString(uiTr() ? 'tr' : 'en', { day: 'numeric', month: 'short', year: 'numeric' });
    body().innerHTML = head(T('Create PDF', 'PDF oluştur'), true) + `<label class="field"><span>${T('Name', 'Ad')}</span><input id="ex-name" type="text" maxlength="60" value="${esc(S.name)}"></label>` +
      `<label class="row switch"><div><strong>${T('Selectable text (OCR)', 'Seçilebilir metin (OCR)')}</strong><p>${T('Reads the words so you can search, select and copy them. Takes a few seconds per page.', 'Kelimeleri okur; arama, seçme ve kopyalama yapabilirsin. Sayfa başına birkaç saniye sürer.')}</p></div><input id="ex-ocr" type="checkbox" ${S.ocr ? 'checked' : ''}></label>` +
      `<div id="ex-lang" class="seg" style="${S.ocr ? '' : 'display:none'}"><button data-a="lang" data-k="tur+eng" class="${S.lang === 'tur+eng' ? 'on' : ''}">Türkçe + English</button><button data-a="lang" data-k="eng" class="${S.lang === 'eng' ? 'on' : ''}">English</button><button data-a="lang" data-k="tur" class="${S.lang === 'tur' ? 'on' : ''}">Türkçe</button></div>` +
      `<div id="ex-bar" class="sc-bar hidden"><i id="ex-fill"></i></div><p id="ex-msg" class="note"></p><button class="btn primary" data-a="build" id="ex-go">${T('Create PDF', 'PDF oluştur')} (${S.pages.length})</button>`;
    $('ex-ocr').onchange = (e) => { S.ocr = e.target.checked; $('ex-lang').style.display = S.ocr ? '' : 'none'; };
  }
  const msg = (t, f) => { const m = $('ex-msg'); if (m) m.textContent = t; if (f != null && $('ex-fill')) { $('ex-bar').classList.remove('hidden'); $('ex-fill').style.width = Math.round(f * 100) + '%'; } };
  const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } };
  const loadScript = (url) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL(url, document.baseURI).href; s.onload = res; s.onerror = () => rej(new Error('load ' + url)); document.head.appendChild(s); });
  async function libs() { if (!window.PDFLib) await loadScript('vendor/pdf-lib.min.js'); if (!window.fontkit) await loadScript('vendor/fontkit.umd.min.js'); }
  async function ocrWords(canvas, worker) { const r = await worker.recognize(canvas, {}, { blocks: true }); const out = []; for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) if (w.text && w.text.trim() && w.confidence > 35) out.push({ t: w.text.trim(), x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }); return out; }
  async function build() {
    if (S.busy) return; S.busy = true; S.name = ($('ex-name').value || '').trim() || S.name; $('ex-go').disabled = true; const ctl = (S.ctl = new AbortController()); let worker = null;
    try {
      msg(T('Preparing…', 'Hazırlanıyor…'), 0.02); await libs(); const lib = window.PDFLib; const doc = await lib.PDFDocument.create(); doc.registerFontkit(window.fontkit);
      let font = null; if (S.ocr) { const fb = await (await fetch(new URL('vendor/fonts/DejaVuSans.ttf', document.baseURI).href)).arrayBuffer(); font = await doc.embedFont(fb, { subset: true });
        const Tess = window.Tesseract || (await loadScript('vendor/ocr/tesseract.min.js'), window.Tesseract), base = new URL('vendor/ocr/', document.baseURI).href; msg(T('Starting the text engine…', 'Metin motoru başlatılıyor…'), 0.05);
        worker = await Tess.createWorker(S.lang.split('+'), 1, { workerPath: base + 'worker.min.js', corePath: base + (simd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'), langPath: base + 'lang', gzip: false, workerBlobURL: false, cacheMethod: 'none' }); }
      const n = S.pages.length, sigImg = {}; let words = 0;
      for (let i = 0; i < n; i++) {
        if (ctl.signal.aborted) throw new Error('abort'); const p = S.pages[i]; msg(T(`Page ${i + 1} of ${n}…`, `Sayfa ${i + 1} / ${n}…`), 0.08 + 0.9 * i / n); await tick();
        const c = render(p, MAXOUT); let list = []; if (worker) { try { list = await ocrWords(c, worker); } catch (e) { list = []; } }
        if (p.sig) { const im = await img(p.sig.url); const g = c.getContext('2d'), sw = p.sig.w * c.width, sh = sw * im.height / im.width; g.drawImage(im, p.sig.x * c.width - sw / 2, p.sig.y * c.height - sh / 2, sw, sh); }
        const jpg = await new Promise((r) => c.toBlob(r, 'image/jpeg', p.filter === 'bw' ? 0.8 : 0.84)), emb = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        const k = Math.min(595.28 / c.width, 841.89 / c.height) * (Math.max(c.width, c.height) / c.width > 1.2 || Math.max(c.width, c.height) / c.height > 1.2 ? 1 : 1), pw = c.width * Math.min(595.28 / Math.min(c.width, c.height), 841.89 / Math.max(c.width, c.height)), ph = c.height * (pw / c.width);
        const page = doc.addPage([pw, ph]); page.drawImage(emb, { x: 0, y: 0, width: pw, height: ph }); const s = pw / c.width;
        for (const w of list) { try { const wpt = (w.x1 - w.x0) * s, hpt = (w.y1 - w.y0) * s; const base = font.widthOfTextAtSize(w.t, 1); if (!base || wpt < 1) continue; const fs = Math.max(2, Math.min(wpt / base, hpt * 1.5)); page.drawText(w.t, { x: w.x0 * s, y: ph - w.y1 * s + hpt * 0.18, size: fs, font, opacity: 0 }); words++; } catch (e) { /* glyph not in font */ } }
        c.width = c.height = 0;
      }
      doc.setTitle(S.name); doc.setProducer('Pagae'); doc.setCreator('Pagae scanner'); msg(T('Saving…', 'Kaydediliyor…'), 0.99); const bytes = await doc.save(); S.out = { blob: new Blob([bytes], { type: 'application/pdf' }), name: S.name.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf', words, pages: n };
      S.view = 'done';
    } catch (e) { if (e.message !== 'abort') A.toast(T('Could not create the PDF: ', 'PDF oluşturulamadı: ') + e.message, 5000); }
    finally { if (worker) try { await worker.terminate(); } catch (e) { /* ignore */ } S.busy = false; S.ctl = null; paint(); }
  }
  function paintDone() {
    const o = S.out; body().innerHTML = head(T('Your PDF is ready', 'PDF’in hazır')) + `<div class="sc-empty"><svg viewBox="0 0 24 24" style="width:54px;height:54px;color:var(--accent)"><path d="M5 13l4 4L19 7"/></svg><p><b>${esc(o.name)}</b><br>${o.pages} ${T('pages', 'sayfa')}${o.words ? ' · ' + o.words + ' ' + T('words readable', 'kelime okunabilir') : ''}</p></div>` +
      `<p class="note sc-where">${esc(T('Not saved anywhere yet. Choose where it goes:', 'Henüz hiçbir yere kaydedilmedi. Nereye gideceğini seç:'))}</p>`
      + `<button class="opt" data-a="openpdf"><b>${esc(T('Save to my Pagae library and open', 'Pagae kitaplığıma kaydet ve aç'))}</b><span>${esc(T('Kept inside the app, on this phone. Find it on the library shelf.', 'Uygulamanın içinde, bu telefonda saklanır. Kitaplık rafında bulursun.'))}</span></button>`
      + `<button class="opt" data-a="dlpdf"><b>${esc(T('Save to the phone’s Download folder', 'Telefonun İndirilenler klasörüne kaydet'))}</b><span>${esc(T('Download/Pagae — open it with any app or the Files app.', 'İndirilenler/Pagae — herhangi bir uygulamayla ya da Dosyalar’la aç.'))}</span></button>`
      + `<button class="opt" data-a="savepdf"><b>${esc(T('Choose a folder…', 'Klasör seç…'))}</b><span>${esc(T('The system file picker: Drive, SD card or any folder.', 'Sistem dosya seçicisi: Drive, SD kart ya da herhangi bir klasör.'))}</span></button>`
      + `<div class="sc-act"><button class="btn ghost" data-a="share" style="margin-top:10px">${T('Share', 'Paylaş')}</button><button class="btn ghost" data-a="newscan" style="margin-top:10px">${T('Scan another', 'Yeni tarama')}</button></div>`;
  }
  async function shareBlob(blob, name) { if (window.LumenNative && window.LumenNative.shareFile) { const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); try { window.LumenNative.shareFile(name, blob.type || 'application/pdf', b64); return; } catch (e) { /* fall back */ } } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  async function signPdfSave() {
    if (S.busy) return; S.busy = true; try { await libs(); const lib = window.PDFLib, rec = A.current, full = { blob: await A.pdfBlob(rec) }; if (!full.blob) throw new Error(T('This book is not stored on the phone.', 'Bu kitap telefonda saklı değil.')); if (rec.locked) throw new Error(T('Password-protected books cannot be signed.', 'Şifreli kitaplar imzalanamaz.'));
      const doc = await lib.PDFDocument.load(new Uint8Array(await full.blob.arrayBuffer())), pg = doc.getPage(place.page), emb = await doc.embedPng(place.dataUrl), box = pg.getCropBox ? pg.getCropBox() : pg.getSize(), rot = pg.getRotation().angle % 360; if (rot) throw new Error(T('Rotated pages are not supported for signing yet.', 'Döndürülmüş sayfalar henüz imzalanamıyor.'));
      const sw = place.w * box.width, sh = sw * emb.height / emb.width; pg.drawImage(emb, { x: box.x + place.x * box.width - sw / 2, y: box.y + box.height - place.y * box.height - sh / 2, width: sw, height: sh });
      await A.importBlob(new Blob([await doc.save()], { type: 'application/pdf' }), rec.title.replace(/\.pdf$/i, '') + ' (signed).pdf'); close(); A.toast(T('Saved as a new, signed book.', 'İmzalı yeni kitap olarak kaydedildi.'), 3200); } catch (e) { A.toast(e.message, 4500); } S.busy = false;
  }

  function open() { S.view = 'list'; sheet().classList.remove('hidden'); paint(); }
  function close() { if (S.ctl) S.ctl.abort(); sheet().classList.add('hidden'); }
  async function action(a, el) {
    const p = S.pages[S.sel];
    switch (a) {
      case 'close': if (S.pages.length && S.view !== 'done' && place.target !== 'pdf' && !(await L.confirmSheet(T('Close the scanner? Your scanned pages will be discarded.', 'Tarayıcı kapatılsın mı? Taranan sayfalar silinecek.'), T('Close', 'Kapat')))) return; S.pages = []; S.sel = -1; S.out = null; close(); return;
      case 'back': if (S.busy) return; if ((S.view === 'place' || S.view === 'sign') && place.target === 'pdf') { close(); return; } S.view = S.view === 'prev' ? 'edit' : 'list'; paint(); return;
      case 'cam': $('sc-cam').click(); return; case 'gal': $('sc-gal').click(); return;
      case 'edit': S.sel = +el.dataset.i; S.view = 'edit'; paint(); return;
      case 'auto': { const q = detect(p.src); p.q = q || FULL(); p.auto = !!q; dirty(p); if (!q) A.toast(T('Could not find the edges. Drag the corners by hand.', 'Kenarlar bulunamadı. Köşeleri elle sürükle.')); paint(); return; }
      case 'full': p.q = FULL(); p.auto = false; dirty(p); paint(); return;
      case 'paper': { const r = parseFloat(el.dataset.r) || 0; p.paper = el.dataset.k; p.ratio = r || 0; if (r && !p.auto) p.q = centeredRect(p.src, p.src.width >= p.src.height && r < 1 ? r : r); dirty(p); paint(); return; }
      case 'sym': S.sym = !S.sym; if (S.sym) { const q = p.q, cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4, hw = (Math.abs(q[1][0] - q[0][0]) + Math.abs(q[2][0] - q[3][0])) / 4, hh = (Math.abs(q[3][1] - q[0][1]) + Math.abs(q[2][1] - q[1][1])) / 4; p.q = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]].map(([x, y]) => [clamp01(x), clamp01(y)]); p.auto = false; dirty(p); } paint(); return;
      case 'swap': { if (p.ratio) { p.ratio = 1 / p.ratio; p.q = p.auto ? p.q : centeredRect(p.src, p.ratio); dirty(p); paint(); } return; }
      case 'snap': S.snap = S.snap === false; paint(); return;
      case 'rect': { const q = p.q, x0 = (q[0][0] + q[3][0]) / 2, x1 = (q[1][0] + q[2][0]) / 2, y0 = (q[0][1] + q[1][1]) / 2, y1 = (q[3][1] + q[2][1]) / 2; p.q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; p.auto = false; dirty(p); paint(); return; }
      case 'allf': { for (const o of S.pages) { o.filter = p.filter; o.ratio = p.ratio; o.paper = p.paper; dirty(o); } A.toast(T('Filter and paper size applied to all pages.', 'Filtre ve kâğıt boyutu tüm sayfalara uygulandı.'), 1800); return; }
      case 'rot': p.rot = (p.rot + 90) % 360; dirty(p); A.toast(T('Rotated', 'Döndürüldü'), 700); return;
      case 'filter': p.filter = el.dataset.k; dirty(p); $('sc-f').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === p.filter)); return;
      case 'del': S.pages.splice(S.sel, 1); S.sel = -1; S.view = 'list'; paint(); return;
      case 'prev': dirty(p); paintPrev(); return; case 'ok': dirty(p); S.view = 'list'; paint(); return;
      case 'sign': startPlace('scan'); return;
      case 'sgclear': { const g = pad.getContext('2d'); g.clearRect(0, 0, pad.width, pad.height); return; }
      case 'sguse': S.sig = loadSig(); startPlace(place.target); return;
      case 'sgsave': { const url = trimSig(pad); if (!url) { A.toast(T('Draw your signature first.', 'Önce imzanı çiz.')); return; } S.sig = url; try { L.kv.setItem(SIGKEY, url); } catch (e) { /* private mode */ } startPlace(place.target); return; }
      case 'pp': place.page--; place.bg = null; paint(); await loadPlaceBg(); drawPlace(); return; case 'pn': place.page++; place.bg = null; paint(); await loadPlaceBg(); drawPlace(); return;
      case 'plnew': S.view = 'sign'; paint(); return;
      case 'plremove': if (place.target === 'scan') { S.pages[place.page].sig = null; dirty(S.pages[place.page]); S.view = 'list'; paint(); } return;
      case 'plok': if (place.target === 'scan') { S.pages[place.page].sig = { x: place.x, y: place.y, w: place.w, url: place.dataUrl }; dirty(S.pages[place.page]); S.view = 'list'; paint(); } else signPdfSave(); return;
      case 'export': S.view = 'export'; paint(); return; case 'lang': S.lang = el.dataset.k; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); return;
      case 'build': build(); return;
      case 'share': shareBlob(S.out.blob, S.out.name); return;
      case 'dlpdf': case 'savepdf': { if (!S.out) return; if (L.native && L.native.sendFile) await L.native.sendFile(S.out.blob, S.out.name, 'application/pdf', a === 'dlpdf' ? 'download' : 'save'); else shareBlob(S.out.blob, S.out.name); return; }
      case 'openpdf': { const o = S.out; S.pages = []; S.out = null; close(); await A.importBlob(o.blob, o.name); return; }
      case 'newscan': S.pages = []; S.out = null; S.name = ''; S.view = 'list'; paint(); return;
    }
  }
  document.addEventListener('click', (e) => { const el = e.target.closest('#sc-sheet [data-a]'); if (el) action(el.dataset.a, el); else if (e.target === sheet()) action('close', e.target); });
  function openSign() { const c = A.active(); if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('Signing works on PDFs.', 'İmzalama PDF’lerde çalışır.')); return; } $('opts-sheet') && $('opts-sheet').classList.add('hidden'); const cp = A.mode === 'viewer' ? A.viewer.current : (A.reader && A.reader.visiblePages()[0]) || 0; place.page = Math.max(0, Math.min(cp || 0, (c.src.count || 1) - 1)); sheet().classList.remove('hidden'); place.target = 'pdf'; startPlace('pdf'); }
  L.scan = { open, openSign, detect, warp, enhance, state: S, onBack() { if (sheet().classList.contains('hidden')) return false; if (S.view === 'list' || S.view === 'done') action('close'); else action('back'); return true; } };
  const btn = $('btn-scan'); if (btn) btn.onclick = () => { if (!(L.nativeShell && L.nativeShell.openScan && L.nativeShell.openScan())) open(); };   // the native scanner (live camera) when the app has it const os = $('o-sign'); if (os) os.onclick = openSign;
})();
