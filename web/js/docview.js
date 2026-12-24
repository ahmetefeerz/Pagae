/* Pagae 1.3 - the screen for Word / Excel / PowerPoint files (Faz 4): read, search, select text and ask Efai, present slides,
 * export Word and PowerPoint to a simplified PDF, share a sheet as CSV. The original file is never changed. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const st = { rec: null, src: null, cur: 0, sheet: 0, marks: [], mi: -1, obs: null };
  const body = $('dv-body');
  const view = { get src() { return st.src; }, get count() { return st.src ? st.src.count : 0; }, get cur() { return st.cur; }, visiblePages: () => [st.cur], goTo: (i) => goTo(i) };

  async function open(rec, src) {
    st.editing = false; st.rec = rec; st.src = src; st.cur = 0; st.sheet = 0; clearFind();
    $('dv-title').textContent = rec.title; $('dv-sub').textContent = { docx: T('Word document', 'Word belgesi'), xlsx: T('Excel workbook', 'Excel çalışma kitabı'), pptx: T('PowerPoint slides', 'PowerPoint sunusu') }[src.type] || '';
    $('docview').classList.remove('hidden'); $('docview').dataset.kind = src.type; body.scrollTop = 0; $('dv-tabs').classList.toggle('hidden', src.type !== 'xlsx'); $('dv-find-bar').classList.add('hidden');
    if (src.type === 'docx') { body.innerHTML = `<article class="dv-doc">${src.html}</article>` + (src.warnings ? `<p class="dv-note">${esc(T('Some formatting could not be shown exactly (simplified view).', 'Bazı biçimler birebir gösterilemedi (sadeleştirilmiş görünüm).'))}</p>` : ''); watch('.dv-sec'); }
    else if (src.type === 'xlsx') { tabs(); sheet(0); }
    else if (src.type === 'pptx') { body.innerHTML = src.slides.map((s, i) => `<div class="dv-slide" data-i="${i}" style="aspect-ratio:${src.W}/${src.H};background:${s.bg || '#fff'}"></div><p class="dv-cap">${i + 1} / ${src.count}</p>`).join('') + `<p class="dv-note">${esc(T('Approximate view: fonts, effects and some shapes may look different from PowerPoint.', 'Yaklaşık görünüm: yazı tipleri, efektler ve bazı şekiller PowerPoint’ten farklı görünebilir.'))}</p>`; drawSlides(); watch('.dv-slide'); }
    const last = rec.last || 0; if (last) setTimeout(() => goTo(last), 60);
  }
  function close() { $('docview').classList.add('hidden'); $('dv-selask').classList.add('hidden'); exitPresent(); if (st.obs) st.obs.disconnect(); if (st.src && st.src.close) st.src.close(); body.innerHTML = ''; st.rec = st.src = null; }
  /** which section / slide is on screen (for "this page" in Efai and for resuming) */
  function watch(sel) {
    if (st.obs) st.obs.disconnect(); const vis = new Map();
    st.obs = new IntersectionObserver((es) => { for (const e of es) vis.set(+e.target.dataset.i, e.intersectionRatio); let best = st.cur, r = -1; for (const [i, v] of vis) if (v > r) { r = v; best = i; } if (best !== st.cur) { st.cur = best; if (st.rec) { st.rec.last = best; } } }, { root: body, threshold: [0, 0.25, 0.5, 0.75, 1] });
    body.querySelectorAll(sel).forEach((el) => st.obs.observe(el));
  }
  function goTo(i) {
    if (!st.src) return; i = Math.max(0, Math.min(st.src.count - 1, i));
    if (st.src.type === 'xlsx') { sheet(i); return; }
    const el = body.querySelector(`[data-i="${i}"]`); if (el) { el.scrollIntoView({ block: 'start' }); st.cur = i; }
  }
  // ---- Excel
  function tabs() { const t = $('dv-tabs'); t.classList.remove('hidden'); t.innerHTML = st.src.sheets.map((s, i) => `<button data-s="${i}" class="${i === st.sheet ? 'on' : ''}">${esc(s.name)}</button>`).join(''); }
  function sheet(i) {
    const sh = st.src.sheets[i]; if (!sh) return; st.sheet = i; st.cur = i; if (st.rec) st.rec.last = i; tabs(); clearFind();
    const rows = sh.rows, n = Math.max(rows.length, 1), cols = Math.max(sh.cols, 1), shown = Math.min(n, 2000);
    let h = `<div class="dv-xl"><table><thead><tr><th></th>${Array.from({ length: cols }, (_, k) => `<th>${st.src.colName(k)}</th>`).join('')}</tr></thead><tbody>`;
    for (let r = 0; r < shown; r++) { const row = rows[r] || []; h += `<tr><th>${r + 1}</th>${Array.from({ length: cols }, (_, k) => { const v = row[k] == null ? '' : row[k]; return `<td${/^-?[\d.,]+$/.test(v) ? ' class="num"' : ''}>${esc(v)}</td>`; }).join('')}</tr>`; }
    h += '</tbody></table></div>'; if (n > shown || sh.truncated) h += `<p class="dv-note">${esc(T(`Showing the first ${shown} rows and up to 80 columns.`, `İlk ${shown} satır ve en çok 80 sütun gösteriliyor.`))}</p>`;
    body.innerHTML = h; body.scrollTop = 0;
  }
  // ---- PowerPoint
  function drawSlides() { body.querySelectorAll('.dv-slide').forEach((el) => drawSlide(el, st.src.slides[+el.dataset.i])); }
  function drawSlide(el, s) {
    const src = st.src, k = el.clientHeight / (src.H / 12700); el.innerHTML = '';
    for (const it of s.items) {
      const b = it.box, d = document.createElement('div'); d.className = it.k === 'img' ? 'dv-pic' : 'dv-tx';
      Object.assign(d.style, { left: (100 * b.x / src.W) + '%', top: (100 * b.y / src.H) + '%', width: (100 * b.w / src.W) + '%', height: (100 * b.h / src.H) + '%' }); if (b.rot) d.style.transform = `rotate(${b.rot}deg)`;
      if (it.k === 'img') { const im = document.createElement('img'); im.src = it.src; im.alt = ''; d.appendChild(im); }
      else {
        if (it.fill) d.style.background = it.fill;
        d.innerHTML = it.paras.map((p) => `<p style="${p.algn === 'ctr' ? 'text-align:center;' : p.algn === 'r' ? 'text-align:right;' : ''}${p.lvl ? `padding-left:${p.lvl * 1.4}em;` : ''}">${p.bul ? '• ' : ''}${p.runs.map((r) => r.t === '\n' ? '<br>' : `<span style="font-size:${((r.sz || it.def) * k).toFixed(1)}px;${r.b || it.title ? 'font-weight:700;' : ''}${r.i ? 'font-style:italic;' : ''}${r.c ? 'color:' + r.c + ';' : ''}">${esc(r.t)}</span>`).join('') || '&nbsp;'}</p>`).join('');
      }
      el.appendChild(d);
    }
  }
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (st.src && st.src.type === 'pptx') { drawSlides(); const pv = $('dv-present'); if (!pv.classList.contains('hidden')) present(st.pi); } }, 200); });
  // presentation: one slide at a time, tap or swipe
  function present(i) {
    if (!st.src || st.src.type !== 'pptx') return; st.pi = Math.max(0, Math.min(st.src.count - 1, i == null ? st.cur : i)); const pv = $('dv-present'); pv.classList.remove('hidden');
    const s = st.src.slides[st.pi], box = pv.querySelector('.dv-pslide'), ar = st.src.W / st.src.H, vw = innerWidth, vh = innerHeight, w = Math.min(vw, vh * ar);
    box.style.width = w + 'px'; box.style.height = (w / ar) + 'px'; box.style.background = s.bg || '#fff'; drawSlide(box, s); pv.querySelector('.dv-pn').textContent = (st.pi + 1) + ' / ' + st.src.count;
    if (window.LumenNative && window.LumenNative.setImmersive) try { window.LumenNative.setImmersive(true); } catch (e) { /* ignore */ }
  }
  function exitPresent() { const pv = $('dv-present'); if (pv.classList.contains('hidden')) return; pv.classList.add('hidden'); if (window.LumenNative && window.LumenNative.setImmersive) try { window.LumenNative.setImmersive(false); } catch (e) { /* ignore */ } goTo(st.pi || 0); }
  { const pv = $('dv-present'); let x0 = null;
    pv.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    pv.addEventListener('pointerup', (e) => { if (e.target.closest('.dv-px')) return; const dx = x0 == null ? 0 : e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) present(st.pi + (dx < 0 ? 1 : -1)); else present(st.pi + (e.clientX > innerWidth / 3 ? 1 : -1)); });
    pv.querySelector('.dv-px').onclick = exitPresent;
    document.addEventListener('keydown', (e) => { if (pv.classList.contains('hidden')) return; if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') present(st.pi + 1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') present(st.pi - 1); else if (e.key === 'Escape') exitPresent(); }); }
  // ---- search
  function clearFind() { for (const m of st.marks) { if (m.tagName === 'MARK') { const t = document.createTextNode(m.textContent); m.replaceWith(t); t.parentNode && t.parentNode.normalize(); } else m.classList.remove('dv-hit', 'on'); } st.marks = []; st.mi = -1; $('dv-n').textContent = ''; }
  function find(q) {
    clearFind(); q = q.trim(); if (q.length < 2) return; const low = q.toLocaleLowerCase();
    if (st.src.type === 'xlsx') { body.querySelectorAll('td').forEach((td) => { if (td.textContent.toLocaleLowerCase().includes(low)) { td.classList.add('dv-hit'); st.marks.push(td); } }); }
    else {
      const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
      for (const n of nodes) { const s = n.nodeValue, ls = s.toLocaleLowerCase(); let k = ls.indexOf(low); if (k < 0) continue; const frag = document.createDocumentFragment(); let p = 0;
        while (k >= 0 && st.marks.length < 500) { frag.appendChild(document.createTextNode(s.slice(p, k))); const m = document.createElement('mark'); m.textContent = s.slice(k, k + q.length); frag.appendChild(m); st.marks.push(m); p = k + q.length; k = ls.indexOf(low, p); }
        frag.appendChild(document.createTextNode(s.slice(p))); n.replaceWith(frag); }
    }
    $('dv-n').textContent = st.marks.length ? `0 / ${st.marks.length}` : T('No matches', 'Sonuç yok'); if (st.marks.length) step(1);
  }
  function step(d) { if (!st.marks.length) return; if (st.mi >= 0) st.marks[st.mi].classList.remove('on'); st.mi = (st.mi + d + st.marks.length) % st.marks.length; const m = st.marks[st.mi]; m.classList.add('on'); m.scrollIntoView({ block: 'center' }); $('dv-n').textContent = `${st.mi + 1} / ${st.marks.length}`; }
  $('dv-find').onclick = () => { const b = $('dv-find-bar'); b.classList.toggle('hidden'); if (!b.classList.contains('hidden')) $('dv-q').focus(); else clearFind(); };
  $('dv-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (st.marks.length && e.target.value.trim() === st.lastQ) step(e.shiftKey ? -1 : 1); else { st.lastQ = e.target.value.trim(); find(e.target.value); } } });
  $('dv-next').onclick = () => { if (!st.marks.length || $('dv-q').value.trim() !== st.lastQ) { st.lastQ = $('dv-q').value.trim(); find($('dv-q').value); } else step(1); };
  $('dv-prev').onclick = () => step(-1);
  $('dv-fx').onclick = () => { $('dv-find-bar').classList.add('hidden'); clearFind(); };
  $('dv-tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) sheet(+b.dataset.s); };
  // ---- selection -> Efai
  document.addEventListener('selectionchange', () => {
    const btn = $('dv-selask'); if ($('docview').classList.contains('hidden')) return; const sel = getSelection(), t = sel && sel.toString().trim();
    if (!t || t.length < 2 || !body.contains(sel.anchorNode)) { btn.classList.add('hidden'); return; }
    const r = sel.getRangeAt(0).getBoundingClientRect(); btn.style.top = Math.max(70, r.top - 48) + 'px'; btn.style.left = Math.min(innerWidth - 120, Math.max(10, r.left + r.width / 2 - 55)) + 'px'; btn.classList.remove('hidden'); btn.dataset.t = t.slice(0, 6000);
  });
  $('dv-selask').addEventListener('pointerdown', (e) => e.preventDefault());
  $('dv-selask').onclick = () => { const t = $('dv-selask').dataset.t || ''; $('dv-selask').classList.add('hidden'); if (A.chat) A.chat.open({ sel: t, kind: 'sel' }); };
  $('dv-efai').onclick = () => { if (A.chat) A.chat.open(); };
  body.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href'); if (h.startsWith('#')) return; e.preventDefault(); if (L.native) L.native.openUrl(h); });
  // ---- menu
  $('dv-more').onclick = () => {
    const k = st.src && st.src.type; $('dvm-pdf').classList.toggle('hidden', k === 'xlsx'); $('dvm-present').classList.toggle('hidden', k !== 'pptx'); $('dvm-csv').classList.toggle('hidden', k !== 'xlsx'); $('dvm-study').classList.toggle('hidden', k === 'xlsx'); const NS = L.nativeShell, nat = !!(NS && NS.canEditOffice && NS.canEditOffice()); $('dvm-studio').classList.toggle('hidden', !(NS && NS.canStudio && NS.canStudio())); $('dvm-edit').classList.toggle('hidden', !nat && k !== 'docx'); $('dvm-edit').querySelector('b').textContent = nat ? T('Correct text') : st.editing ? T('Stop editing', 'Düzenlemeyi bitir') : T('Edit text', 'Metni düzenle'); $('dvm-pages').classList.toggle('hidden', !(NS && NS.officePages && A.officeView));
    $('dv-sheet').classList.remove('hidden');
  };
  $('dv-sheet').addEventListener('click', async (e) => {
    if (e.target === $('dv-sheet')) { $('dv-sheet').classList.add('hidden'); return; } const b = e.target.closest('button'); if (!b) return; $('dv-sheet').classList.add('hidden');
    if (b.id === 'dvm-studio') { if (!(L.nativeShell && L.nativeShell.officeStudio && await L.nativeShell.officeStudio(st.rec).catch(() => false))) A.toast(T('The editor could not open this file.')); }
    else if (b.id === 'dvm-edit' && L.nativeShell && L.nativeShell.canEditOffice && L.nativeShell.canEditOffice()) { if (!(await L.nativeShell.officeEdit(st.rec).catch(() => false))) A.toast(T('The text correction screen could not open this file.')); }
    else if (b.id === 'dvm-pages') A.officeView(false);
    else if (b.id === 'dvm-edit') { const doc = body.querySelector('.dv-doc'); if (!doc) return; st.editing = !st.editing; doc.contentEditable = st.editing ? 'true' : 'false'; doc.classList.toggle('editing', st.editing); A.toast(st.editing ? T('Editing on. Use “Save as PDF” to keep your changes.', 'Düzenleme açık. Değişiklikleri saklamak için “PDF olarak kaydet”i kullan.') : T('Editing off.', 'Düzenleme kapandı.'), 3200); if (st.editing) doc.focus(); }
    else if (b.id === 'dvm-present') present(st.cur);
    else if (b.id === 'dvm-pdf') exportPdf();
    else if (b.id === 'dvm-share') { const full = await A.db.get(st.rec.id); if (full && full.blob) L.native.sendFile(full.blob, st.rec.title + '.' + st.src.type, MIME[st.src.type], 'share').catch((er) => A.toast(er.message)); }
    else if (b.id === 'dvm-csv') { const sh = st.src.sheets[st.sheet], csv = sh.rows.map((r) => Array.from({ length: sh.cols }, (_, k) => { const v = (r && r[k]) || ''; return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n'); L.native.sendFile(new Blob(['﻿' + csv], { type: 'text/csv' }), `${st.rec.title} - ${sh.name}.csv`, 'text/csv', 'share').catch((er) => A.toast(er.message)); }
    else if (b.id === 'dvm-study') { if (L.study) L.study.open(); }
  });
  const MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  // ---- export to a simplified PDF (text, headings, lists, pictures; slides keep their layout)
  async function exportPdf() {
    const src = st.src; if (!src || src.type === 'xlsx') return; A.toast(T('Making the PDF…', 'PDF hazırlanıyor…'), 2000);
    try {
      const lib = await L.pdftools.loadLib(), doc = await lib.PDFDocument.create(); if (!window.fontkit) await new Promise((r, j) => { const s = document.createElement('script'); s.src = 'vendor/fontkit.umd.min.js'; s.onload = r; s.onerror = j; document.head.appendChild(s); }); doc.registerFontkit(window.fontkit);
      const font = async (n) => doc.embedFont(await (await fetch('vendor/fonts/LiberationSans-' + n + '.ttf')).arrayBuffer(), { subset: true });
      const F = { r: await font('Regular'), b: await font('Bold'), i: await font('Italic') }, ink = lib.rgb(0.1, 0.1, 0.12);
      const embed = async (blob, mime) => { try { const bytes = new Uint8Array(await blob.arrayBuffer()); if (/png/.test(mime)) return await doc.embedPng(bytes); if (/jpe?g/.test(mime)) return await doc.embedJpg(bytes); const bm = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return await doc.embedPng(new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())); } catch (e) { return null; } };
      const wrapPdf = (text, f, size, maxW) => { const out = []; for (const para of String(text).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { if (!w) continue; const t = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; };
      if (src.type === 'pptx') {
        const PW = src.W / 12700, PH = src.H / 12700;
        for (const s of src.slides) {
          const pg = doc.addPage([PW, PH]); if (s.bg && /^#[0-9a-f]{6}$/i.test(s.bg)) { const n = parseInt(s.bg.slice(1), 16); pg.drawRectangle({ x: 0, y: 0, width: PW, height: PH, color: lib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255) }); }
          for (const it of s.items) {
            const x = it.box.x / 12700, w = it.box.w / 12700, h = it.box.h / 12700, yTop = PH - it.box.y / 12700;
            if (it.k === 'img') { const im = await embed(it.blob, it.mime); if (im) pg.drawImage(im, { x, y: yTop - h, width: w, height: h }); continue; }
            let y = yTop - 4; for (const p of it.paras) { const t = (p.bul ? '• ' : '') + p.runs.map((r) => r.t).join(''); const r0 = p.runs[0] || {}, size = Math.max(6, r0.sz || it.def), f = (r0.b || it.title) ? F.b : r0.i ? F.i : F.r; for (const ln of wrapPdf(t, f, size, Math.max(20, w - 8 - p.lvl * 12))) { y -= size * 1.18; if (y < yTop - h - size) break; pg.drawText(ln, { x: x + 4 + p.lvl * 12 + (p.algn === 'ctr' ? Math.max(0, (w - 8 - f.widthOfTextAtSize(ln, size)) / 2) : 0), y, size, font: f, color: ink }); } }
          }
        }
      } else {
        const PW = 595.28, PH = 841.89, M = 56; let pg = doc.addPage([PW, PH]), y = PH - M;
        const need = (hh) => { if (y - hh < M) { pg = doc.addPage([PW, PH]); y = PH - M; } };
        const blocks = body.querySelectorAll('.dv-doc h1,.dv-doc h2,.dv-doc h3,.dv-doc h4,.dv-doc p,.dv-doc li,.dv-doc tr,.dv-doc img');
        for (const el of blocks) {
          if (el.tagName === 'P' && el.closest('li,td,th')) continue;
          if (el.tagName === 'IMG') { const m = /^data:([^;]+);base64,(.*)$/.exec(el.getAttribute('src') || ''); if (!m) continue; const bin = atob(m[2]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const im = await embed(new Blob([u8], { type: m[1] }), m[1]); if (!im) continue; const sc = Math.min(1, (PW - 2 * M) / im.width, 360 / im.height), w = im.width * sc, h = im.height * sc; need(h + 8); pg.drawImage(im, { x: M, y: y - h, width: w, height: h }); y -= h + 10; continue; }
          const tag = el.tagName, size = { H1: 20, H2: 16, H3: 13.5, H4: 12 }[tag] || 10.5, f = /^H/.test(tag) || el.querySelector('strong') && el.textContent.trim() === el.querySelector('strong').textContent.trim() ? F.b : F.r;
          const text = tag === 'TR' ? [...el.children].map((c) => c.textContent.trim()).join('  |  ') : (tag === 'LI' ? (el.parentElement.tagName === 'OL' ? ([...el.parentElement.children].indexOf(el) + 1) + '. ' : '• ') : '') + el.textContent.trim(); if (!text.trim()) { y -= size * 0.6; continue; }
          const indent = tag === 'LI' ? 14 : 0; if (/^H/.test(tag)) y -= size * 0.6;
          for (const ln of wrapPdf(text, f, size, PW - 2 * M - indent)) { need(size * 1.4); y -= size * 1.38; pg.drawText(ln, { x: M + indent, y, size, font: f, color: ink }); }
          y -= size * 0.45;
        }
      }
      doc.setTitle(st.rec.title); doc.setProducer('Pagae');
      const bytes = await doc.save(); await A.importBlob(new Blob([bytes], { type: 'application/pdf' }), st.rec.title + ' (PDF).pdf', { open: false });
      A.toast(T('Saved as a new PDF in your library (simplified layout).', 'Kitaplığına yeni PDF olarak kaydedildi (sadeleştirilmiş düzen).'), 3800);
    } catch (e) { A.toast(T('Could not make the PDF: {0}', 'PDF yapılamadı: {0}').replace('{0}', () => e.message || e), 4200); }
  }
  $('dv-back').onclick = () => A.closeReader();
  L.docview = { open, close, view, goTo, present, exitPresent, exportPdf, find, state: st, onBack() { if (!$('dv-present').classList.contains('hidden')) { exitPresent(); return true; } if (!$('dv-sheet').classList.contains('hidden')) { $('dv-sheet').classList.add('hidden'); return true; } return false; } };
})();
