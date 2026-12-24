/* Lumen 0.11 - document analysis ("what is in this PDF?") and quote cards (a selected passage as a shareable picture). */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc, tick = () => new Promise((r) => setTimeout(r, 0));
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const fmtSize = (b) => (!b ? T('Unknown', 'Bilinmiyor') : b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  // ---- document analysis -----------------------------------------------------------------------------------------
  const di = { busy: false, epoch: 0 };
  async function analyse() {
    const c = A.active(), rec = A.current; if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('Analysis works on PDFs.', 'Analiz PDF’lerde çalışır.')); return; }
    $('opts-sheet').classList.add('hidden'); $('di-sheet').classList.remove('hidden'); $('di-title').textContent = T('Document analysis', 'Belge analizi'); const ep = ++di.epoch, src = c.src, body = $('di-body');
    body.innerHTML = `<div class="sd-prep"><div class="spinner"></div><p id="di-note">${T('Reading the document…', 'Belge okunuyor…')}</p></div>`;
    const pages = []; let outline = []; try { outline = (await src.pdf.doc.getOutline()) || []; } catch (e) { /* none */ }
    for (let i = 0; i < src.count; i++) { if (ep !== di.epoch) return; let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } pages.push(t); if (i % 4 === 0) { const n = $('di-note'); if (n) n.textContent = T(`Reading the document… ${i + 1} of ${src.count}`, `Belge okunuyor… ${i + 1} / ${src.count}`); await tick(); } }
    if (ep !== di.epoch) return; const text = pages.join('\n'), words = (text.match(/[\p{L}\p{N}]+/gu) || []).length, empty = pages.filter((t) => t.replace(/\s+/g, '').length < 30).length, lang = L.Efai.detectLang(text.slice(0, 6000));
    const an = L.StudyCore.analyze(pages), sum = text.length > 200 ? L.Efai.summarizeLocal(text.slice(0, 40000), 1) : null, mins = Math.round(words / (lang === 'tr' ? 190 : 230));
    const kind = { qbank: T('Question bank', 'Soru bankası'), text: T('Text / textbook', 'Metin / ders kitabı'), slides: T('Slides / short notes', 'Slayt / kısa notlar'), scan: T('Scanned (no text)', 'Taranmış (metin yok)') }[an.kind];
    const top = outline.slice(0, 10).map((o) => o.title).filter(Boolean), flags = [];
    if (empty > 0 && empty >= src.count * 0.3) flags.push([T(`${empty} of ${src.count} pages have no text: they look scanned.`, `${src.count} sayfanın ${empty} tanesinde metin yok: taranmış görünüyor.`), 'ocr']);
    else if (empty > 0) flags.push([T(`${empty} pages have no text (images or blank pages).`, `${empty} sayfada metin yok (resim ya da boş sayfa).`), '']);
    if (!outline.length && src.count > 40) flags.push([T('No table of contents inside the file. Navigation uses page numbers only.', 'Dosyada içindekiler yok. Gezinme yalnızca sayfa numaralarıyla.'), '']);
    if (rec.size > 80 * 1048576) flags.push([T('Large file: opening may be slow on older phones.', 'Büyük dosya: eski telefonlarda açılış yavaş olabilir.'), '']);
    if (rec.locked) flags.push([T('Password protected.', 'Şifreli.'), '']);
    if (!flags.length) flags.push([T('No problems found.', 'Sorun bulunamadı.'), 'ok']);
    const row = (k, v) => `<div class="di-row"><span>${k}</span><b>${esc(String(v))}</b></div>`;
    body.innerHTML = `<div class="sd-kind"><span class="chip">${esc(kind)}</span>${lang ? `<span class="chip">${lang === 'tr' ? 'Türkçe' : 'English'}</span>` : ''}</div>` +
      row(T('Pages', 'Sayfa'), src.count) + row(T('Size', 'Boyut'), fmtSize(rec.size || 0)) + row(T('Words', 'Kelime'), words.toLocaleString()) + row(T('Reading time', 'Okuma süresi'), mins >= 60 ? T('{0} h {1} min', '{0} sa {1} dk').replace('{0}', Math.floor(mins / 60)).replace('{1}', mins % 60) : T('{0} min', '{0} dk').replace('{0}', mins)) + row(T('Pages with text', 'Metinli sayfa'), (src.count - empty) + ' / ' + src.count) + row(T('Contents entries', 'İçindekiler girişi'), outline.length) +
      (an.kind === 'qbank' ? row(T('Ready-made questions', 'Hazır soru'), an.bank.items.length) : '') +
      (sum && sum.keywords.length ? `<h3>${T('Key terms', 'Anahtar terimler')}</h3><div class="chips">${sum.keywords.map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div>` : '') +
      (top.length ? `<h3>${T('Structure', 'Yapı')}</h3><ol class="di-ol">${top.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : '') +
      `<h3>${T('Health', 'Sağlık')}</h3>${flags.map((f) => `<p class="di-flag ${f[1] === 'ok' ? 'ok' : ''}">${esc(f[0])}</p>`).join('')}` +
      `<div class="sd-row">${flags.some((f) => f[1] === 'ocr') ? `<button class="btn primary" data-a="ocr">${T('Recognise text (OCR)', 'Metni tanı (OCR)')}</button>` : `<button class="btn primary" data-a="study">${T('Open study mode', 'Çalışma modunu aç')}</button>`}<button class="btn ghost" data-a="tools">${T('PDF tools', 'PDF araçları')}</button></div>`;
  }
  $('o-analyse').onclick = analyse;
  $('di-close').onclick = () => { di.epoch++; $('di-sheet').classList.add('hidden'); };
  $('di-sheet').addEventListener('click', (e) => { if (e.target === $('di-sheet')) return $('di-close').click(); const b = e.target.closest('[data-a]'); if (!b) return; $('di-close').click(); if (b.dataset.a === 'ocr') L.ocr.open(); else if (b.dataset.a === 'study') L.study.open(); else if (b.dataset.a === 'tools') L.pdftools.open(); });

  // ---- quote cards ------------------------------------------------------------------------------------------------
  const qc = { text: '', page: null, style: 0, wrapped: null };
  const STYLES = [{ n: ['Night', 'Gece'], bg: ['#0f1226', '#2b1f55'], fg: '#ffffff', sub: '#c9d0ff', glow: 'rgba(116,130,245,.45)', font: 'Georgia,"Times New Roman",serif' }, { n: ['Paper', 'Kâğıt'], bg: ['#f4ecd8', '#e6d9b8'], fg: '#2b2418', sub: '#7a6a48', glow: 'rgba(255,255,255,.55)', font: 'Georgia,"Times New Roman",serif' }, { n: ['Aurora', 'Aurora'], bg: ['#0b3b4a', '#7b2f7a'], fg: '#ffffff', sub: '#ffd9f2', glow: 'rgba(255,170,220,.35)', font: 'system-ui,sans-serif' }];
  function lines(x, text, maxW) { const out = []; let line = ''; for (const w of text.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
  function drawCard(cv, s, text, title, page) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, S = STYLES[s]; const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.bg[0]); g.addColorStop(1, S.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const gl = x.createRadialGradient(W * 0.75, H * 0.12, 10, W * 0.75, H * 0.12, W * 0.8); gl.addColorStop(0, S.glow); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
    const pad = 100, maxW = W - pad * 2, maxH = H - 560; let fs = 66, ls; const t = text.length > 520 ? text.slice(0, 517) + '…' : text;
    for (; fs >= 34; fs -= 2) { x.font = `italic ${fs}px ${S.font}`; ls = lines(x, t, maxW); if (ls.length * fs * 1.38 <= maxH) break; }
    x.fillStyle = S.sub; x.font = `700 220px ${S.font}`; x.fillText('“', pad - 10, 330); x.fillStyle = S.fg; x.font = `italic ${fs}px ${S.font}`; x.textAlign = 'left';
    const y0 = 400 + Math.max(0, (maxH - ls.length * fs * 1.38) / 2); ls.forEach((l, i) => x.fillText(l, pad, y0 + i * fs * 1.38));
    x.fillStyle = S.sub; x.font = '600 38px system-ui,sans-serif'; const cap = title.replace(/\.pdf$/i, '') + (page != null ? ' · p.' + (page + 1) : ''); let c2 = cap; while (x.measureText(c2).width > maxW && c2.length > 8) c2 = c2.slice(0, -2); x.fillText('— ' + (c2 === cap ? c2 : c2 + '…'), pad, H - 190);
    x.font = '700 34px system-ui,sans-serif'; x.fillStyle = S.fg; x.globalAlpha = 0.75; x.fillText('PAGAE', pad, H - 110); x.globalAlpha = 1;
  }
  function wrapData() {
    const db = (L.focus && L.focus.data && L.focus.data()) || { days: {}, books: {} }, key = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const days = []; for (let i = 6; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const e = db.days[key(t.getTime())] || {}; days.push({ d: t, sec: e.sec || 0, pages: e.pages || 0 }); }
    let st = 0; const t = new Date(); if (((db.days[key(t.getTime())] || {}).sec || 0) < 120) t.setDate(t.getDate() - 1); while (((db.days[key(t.getTime())] || {}).sec || 0) >= 120 && st < 3650) { st++; t.setDate(t.getDate() - 1); }
    const top = Object.values(db.books || {}).filter((b) => b.n).sort((a, b) => (b.far / b.n) - (a.far / a.n))[0];
    return { days, mins: Math.round(days.reduce((n, d) => n + d.sec, 0) / 60), pages: days.reduce((n, d) => n + d.pages, 0), streak: st, active: days.filter((d) => d.sec >= 120).length, book: top ? top.t : '' };
  }
  function drawWrapped(cv, s, w) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, S = STYLES[s]; const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.bg[0]); g.addColorStop(1, S.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const gl = x.createRadialGradient(W * 0.2, H * 0.1, 10, W * 0.2, H * 0.1, W * 0.9); gl.addColorStop(0, S.glow); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
    const pad = 100, sans = 'system-ui,sans-serif'; x.textAlign = 'left'; x.fillStyle = S.sub; x.font = `700 36px ${sans}`; x.fillText(T('MY WEEK IN BOOKS', 'KİTAPLARLA HAFTAM'), pad, 150);
    x.fillStyle = S.fg; x.font = `800 230px ${sans}`; x.fillText(String(w.mins), pad, 400); const mw = x.measureText(String(w.mins)).width; x.font = `600 52px ${sans}`; x.fillStyle = S.sub; x.fillText(T('minutes read', 'dakika okudum'), pad + mw + 28, 400);
    const kp = [[w.pages, T('pages', 'sayfa')], [w.streak, T('day streak', 'gün seri')], [w.active + '/7', T('active days', 'aktif gün')]];
    kp.forEach((k, i) => { const cx = pad + i * 290; x.fillStyle = S.fg; x.font = `800 84px ${sans}`; x.fillText(String(k[0]), cx, 560); x.fillStyle = S.sub; x.font = `500 34px ${sans}`; x.fillText(k[1], cx, 610); });
    const max = Math.max(600, ...w.days.map((d) => d.sec)), bw = 100, gap = (W - pad * 2 - bw * 7) / 6, base = 1060, bh = 330;
    w.days.forEach((d, i) => { const h = Math.max(d.sec ? 10 : 4, d.sec / max * bh), bx = pad + i * (bw + gap); x.globalAlpha = d.sec ? 1 : 0.28; x.fillStyle = S.fg; x.beginPath(); x.roundRect ? x.roundRect(bx, base - h, bw, h, 18) : x.rect(bx, base - h, bw, h); x.fill(); x.globalAlpha = 1; x.fillStyle = S.sub; x.font = `600 32px ${sans}`; x.textAlign = 'center'; x.fillText(d.d.toLocaleDateString(uiTr() ? 'tr' : 'en', { weekday: 'short' }).slice(0, 3), bx + bw / 2, base + 56); }); x.textAlign = 'left';
    if (w.book) { x.fillStyle = S.sub; x.font = `500 34px ${sans}`; x.fillText(T('Currently deep into', 'Şu an en çok ilerlediğim'), pad, 1165); x.fillStyle = S.fg; x.font = `italic 46px ${S.font}`; let b = w.book.replace(/\.pdf$/i, ''); while (x.measureText(b).width > W - pad * 2 && b.length > 8) b = b.slice(0, -2) + '…'; x.fillText(b, pad, 1222); }
    x.font = `700 34px ${sans}`; x.fillStyle = S.fg; x.globalAlpha = 0.75; x.fillText('PAGAE', pad, H - 60); x.globalAlpha = 1;
  }
  function paintCard() { if (qc.wrapped) drawWrapped($('qc-canvas'), qc.style, qc.wrapped); else drawCard($('qc-canvas'), qc.style, qc.text, A.current ? A.current.title : '', qc.page); $('qc-styles').innerHTML = STYLES.map((s, i) => `<button data-i="${i}" class="${i === qc.style ? 'on' : ''}">${s.n[uiTr() ? 1 : 0]}</button>`).join(''); $('qc-title').textContent = qc.wrapped ? T('Reading summary', 'Okuma özeti') : T('Quote card', 'Alıntı kartı'); $('qc-share').textContent = T('Share', 'Paylaş'); }
  function openCard() { const t = A.hlSelectionText && A.hlSelectionText(); if (!t) return; qc.wrapped = null; qc.text = t; qc.page = A.hlSelectionPage ? A.hlSelectionPage() : null; document.getElementById('hl-x').click(); $('qc-sheet').classList.remove('hidden'); paintCard(); }
  $('hl-card').addEventListener('click', openCard);
  function openWrapped() { $('opts-sheet').classList.add('hidden'); qc.wrapped = wrapData(); $('qc-sheet').classList.remove('hidden'); paintCard(); }
  $('o-wrapped').onclick = openWrapped;
  $('qc-close').onclick = () => $('qc-sheet').classList.add('hidden'); $('qc-sheet').addEventListener('click', (e) => { if (e.target === $('qc-sheet')) $('qc-close').click(); });
  $('qc-styles').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { qc.style = +b.dataset.i; paintCard(); } });
  $('qc-share').onclick = async () => {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; if (qc.wrapped) drawWrapped(cv, qc.style, qc.wrapped); else drawCard(cv, qc.style, qc.text, A.current ? A.current.title : '', qc.page); const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); if (!blob) return; const name = qc.wrapped ? 'pagae-week.png' : 'pagae-quote.png';
    if (window.LumenNative && window.LumenNative.shareFile) { const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); try { window.LumenNative.shareFile(name, 'image/png', b64); return; } catch (e) { /* fall back */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('qc-post').onclick = async () => {   // the passage as text, or the week's summary as a picture
    $('qc-sheet').classList.add('hidden'); if (!L.social) return; if (qc.wrapped) { const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; drawWrapped(cv, qc.style, qc.wrapped); L.social.compose({ title: T('Reading summary', 'Okuma özeti'), image: cv, whole: true }); return; }
    L.social.compose(Object.assign(L.social.from(), { quote: qc.text, page: qc.page == null ? 0 : qc.page + 1 }));
  };
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); di.epoch++; $('di-sheet').classList.add('hidden'); $('qc-sheet').classList.add('hidden'); };
  L.extras = { analyse, openCard, openWrapped, wrapData, onBack() { for (const [id, b] of [['qc-sheet', 'qc-close'], ['di-sheet', 'di-close']]) if (!$(id).classList.contains('hidden')) { $(b).click(); return true; } return false; } };
})();
