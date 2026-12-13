/* Pagae 0.19 - final polish: a clearly visible "Ask" button, suggestions (library strip + question starters), and the support area.
   Ads: only a clean boundary. Nothing is shown or loaded until the native side reports an ad service (LumenNative.adsReady()). */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- Ask button: opens the question chat straight away ----------------------------------------------
  const ask = $('ask-fab');
  if (ask) ask.onclick = () => { if (A.chat) A.chat.open(); else { const b = $('efai-chat'); if (b) b.click(); } };

  // ---- library suggestions ---------------------------------------------------------------------------------
  const TIPS = () => [
    { k: 'pen', t: T('Write on the book', 'Kitabın üstüne yaz'), s: T('Tap the pen button while reading. Turn the animated pen on or off in the draw bar.', 'Okurken kalem düğmesine dokun. Animasyonlu kalem çizim çubuğundan açılıp kapanır.') },
    { k: 'tpl', t: T('Ready-made stamps', 'Hazır kalıplar'), s: T('Stars, checks, tables and Cornell notes are one tap away in the draw bar.', 'Yıldız, onay, tablo ve Cornell notu çizim çubuğunda tek dokunuşla.') },
    { k: 'quiz', t: T('Turn a book into a quiz', 'Kitabı sınava çevir'), s: T('Open a book, tap Tools and choose Study mode.', 'Bir kitabı aç, Araçlar’a dokun ve Çalışma modunu seç.') },
    { k: 'scan', t: T('Scan a document', 'Belge tara'), s: T('Pick A4 or ID card, drag the corners, save as a searchable PDF.', 'A4 ya da kimlik seç, köşeleri sürükle, aranabilir PDF olarak kaydet.'), a: 'btn-scan' },
    { k: 'night', t: T('Prefer a dark PDF?', 'Koyu PDF mi istersin?'), s: T('Tools → Paper & page look. PDFs open in their original colours by default.', 'Araçlar → Kağıt ve sayfa görünümü. PDF’ler varsayılan olarak orijinal renkte açılır.') },
    { k: 'lang', t: T('Your language', 'Kendi dilin'), s: T('Pagae speaks 13 languages. Tap your profile picture → Language.', 'Pagae 13 dil konuşur. Profil resmine dokun → Dil.'), a: 'btn-lang' },
    { k: 'theme', t: T('Change your reading room', 'Okuma odanı değiştir'), s: T('Settings → Theme: nine rooms, or add your own photo.', 'Ayarlar → Tema: dokuz oda ya da kendi fotoğrafın.'), a: 'btn-settings' },
    { k: 'ask', t: T('Ask your book', 'Kitabına sor'), s: T('Open a book and tap Ask. Efai answers and shows the pages it used.', 'Bir kitabı aç ve Sor’a dokun. Efai cevaplar ve kullandığı sayfaları gösterir.') }];
  function day() { return Math.floor(Date.now() / 864e5); }
  function sugg(books) {
    const box = $('lib-sugg'); if (!box) return;
    const live = (books || []).filter((b) => !b.trash && !b.deleted).sort((a, b) => (b.opened || 0) - (a.opened || 0));
    if (!live.length) { box.innerHTML = ''; box.classList.add('hidden'); return; }   // 2.4: an empty shelf has its own guide; tips on top of it were clutter
    const cards = []; const last = live.find((b) => b.count > 1 && (b.last || 0) > 0 && (b.last || 0) < b.count - 1) || live[0];
    if (last) { const pct = last.count > 1 ? Math.round(100 * (last.last || 0) / (last.count - 1)) : 0;
      cards.push(`<button class="sg main" data-open="${esc(last.id)}"><small>${esc(T('Continue reading', 'Okumaya devam et'))}</small><b>${esc(last.title)}</b><span>${esc(T('Page', 'Sayfa'))} ${(last.last || 0) + 1} / ${last.count}${pct ? ' · ' + pct + '%' : ''}</span><i style="width:${pct}%"></i></button>`); }
    const tips = TIPS(), n = day(); for (let k = 0; k < (last ? 2 : 3); k++) { const t = tips[(n + k) % tips.length];
      cards.push(`<button class="sg" data-tip="${t.k}" ${t.a ? `data-act="${t.a}"` : ''}><small>${esc(T('Tip', 'İpucu'))}</small><b>${esc(t.t)}</b><span>${esc(t.s)}</span></button>`); }
    box.innerHTML = cards.join(''); box.classList.toggle('hidden', !cards.length);
  }
  const box = $('lib-sugg');
  if (box) box.onclick = (e) => {
    const b = e.target.closest('.sg'); if (!b) return;
    if (b.dataset.open) { const c = document.querySelector(`.card[data-id="${CSS.escape(b.dataset.open)}"]`); if (c) c.click(); return; }
    if (b.dataset.act) { const x = $(b.dataset.act); if (x) x.click(); }
  };
  const prevShelf = A.hooks.shelf; A.hooks.shelf = (books) => { if (prevShelf) prevShelf(books); sugg(books); };

  // support, ads and Efai questions: credits.js
})();

/* Movable floating buttons (Efai, pen, rotate): drag anywhere, they snap to the nearest side edge and remember where they were.
   A short tap still works as a normal tap. */
(() => {
  const L = window.Lumen, KEY = 'lumen.fabpos';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode */ } };
  const safe = () => { const cs = getComputedStyle(document.documentElement), n = (v) => parseFloat(cs.getPropertyValue(v)) || 0; return { t: n('--sat'), r: n('--sar'), b: n('--sab'), l: n('--sal') }; };
  const M = 10;
  function place(el, pos) { // pos: {side:'l'|'r', y: 0..1}
    if (!pos || el.offsetWidth === 0) return; const s = safe(), W = innerWidth, H = innerHeight, w = el.offsetWidth, h = el.offsetHeight;
    const top = s.t + 60, bot = H - s.b - h - 70, y = Math.round(top + Math.min(1, Math.max(0, pos.y)) * Math.max(0, bot - top));
    const x = pos.side === 'l' ? s.l + M : W - s.r - w - M;
    Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', marginTop: '0' });
  }
  function movable(el, id) {
    if (!el) return; let st = null, moved = false;
    const apply = () => place(el, saved[id]);
    new MutationObserver(() => { if (!el.classList.contains('hidden')) requestAnimationFrame(apply); }).observe(el, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', () => setTimeout(apply, 120));
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => { const r = el.getBoundingClientRect(); st = { x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top }; moved = false; });
    el.addEventListener('pointermove', (e) => {
      if (!st) return; if (!moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 9) return;
      if (!moved) { moved = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } el.classList.add('dragging'); }
      const W = innerWidth, H = innerHeight;
      Object.assign(el.style, { left: Math.min(W - el.offsetWidth, Math.max(0, e.clientX - st.ox)) + 'px', top: Math.min(H - el.offsetHeight, Math.max(0, e.clientY - st.oy)) + 'px', right: 'auto', bottom: 'auto', marginTop: '0' });
    });
    const end = () => {
      if (!st) return; st = null; if (!moved) return; el.classList.remove('dragging');
      const r = el.getBoundingClientRect(), s = safe(), top = s.t + 60, bot = innerHeight - s.b - r.height - 70;
      saved[id] = { side: r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r', y: bot > top ? (r.top - top) / (bot - top) : 0 }; store();
      el.classList.add('snap'); place(el, saved[id]); setTimeout(() => el.classList.remove('snap'), 260);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
  }
  L.setFabSide = (id, side) => { const el = document.getElementById(id === 'ask' ? 'ask-fab' : id); saved[id] = { side, y: saved[id] && saved[id].y != null ? saved[id].y : 0.82 }; store(); if (el) place(el, saved[id]); };
  movable(document.getElementById('ask-fab'), 'ask'); movable(document.getElementById('book-pen'), 'pen'); movable(document.getElementById('rot-btn'), 'rot');
  L.resetFabs = () => { saved = {}; store(); ['ask-fab', 'book-pen', 'rot-btn'].forEach((id) => { const el = document.getElementById(id); if (el) ['left', 'top', 'right', 'bottom', 'marginTop'].forEach((k) => { el.style[k] = ''; }); }); };
})();

/* volume keys turn pages (Moon+ / ReadEra style), only while a book is open and the option is on */
(() => {
  const L = window.Lumen, A = L.app, cb = document.getElementById('s-volkeys'), K = 'lumen.volkeys';
  const on = () => { try { return localStorage.getItem(K) === '1'; } catch (e) { return false; } };
  const sync = () => { try { if (window.LumenNative && LumenNative.setVolKeys) LumenNative.setVolKeys(!!(on() && A.current)); } catch (e) { /* ignore */ } };
  if (cb) { cb.checked = on(); cb.onchange = () => { try { localStorage.setItem(K, cb.checked ? '1' : '0'); } catch (e) { /* ignore */ } sync(); }; }
  L.volKey = (d) => { if (!A.current) return; if (A.mode === 'viewer' && A.viewer) A.viewer.step(d); else if (A.reader) A.reader.go(d > 0); };
  const po = A.hooks.opened, pc = A.hooks.closed;
  A.hooks.opened = (...a) => { if (po) po(...a); sync(); };
  A.hooks.closed = () => { if (pc) pc(); setTimeout(sync, 0); };
  const r = document.getElementById('s-fabreset'); if (r) r.onclick = () => { if (L.resetFabs) L.resetFabs(); A.toast(L.i18n.t('Buttons are back in their places.')); };
})();

/* Study mode button in the top bar: only for PDFs (it was hard to find inside the options sheet) */
(() => {
  const A = window.Lumen.app, show = () => { const on = !!(A.current && A.current.type === 'pdf'); for (const b of document.querySelectorAll('.js-study')) b.classList.toggle('hidden', !on); };
  const po = A.hooks.opened, pc = A.hooks.closed;
  A.hooks.opened = (...a) => { if (po) po(...a); show(); };
  A.hooks.closed = () => { if (pc) pc(); show(); };
})();
