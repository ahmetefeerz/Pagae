/* Onboarding: four welcome pages at the first start (4.0), the full tour with only the features you pick (from Settings and the
   profile), and one-time tips that appear
   next to the real controls the first time they matter. Progress is saved; Settings can replay everything. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en) => L.i18n.t(en), esc = A.esc;
  const KEY = 'lumen.onboard', TIPS = 'lumen.tips';
  const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const F = [
    { id: 'book', img: 'book', t: 'A real book, with a cover', d: 'Your PDF opens as a hardcover: the cover swings open, pages bend and cast shadows, and the light follows your phone.' },
    { id: 'efai', img: 'efai', t: 'Efai answers from your book', d: 'Ask about a page, a chapter, the whole book or several books at once. Every answer shows the page it came from, and scanned pages are read as pictures.' },
    { id: 'study', img: 'study', t: 'Turn reading into study', d: 'Efai makes flashcards and tests from what you read. Pagae brings them back just before you would forget.' },
    { id: 'viewer', img: 'view', t: 'A fast PDF viewer underneath', d: 'Smooth scrolling, one or two pages, search, contents and thumbnails. Switch between book and viewer at any time.' },
    { id: 'office', img: 'office', t: 'Word, Excel and PowerPoint', d: 'Open office files next to your PDFs, search them, and ask Efai about them in the same way.' },
    { id: 'editor', img: 'edit', t: 'Edit and convert PDFs', d: 'Add text, pictures and your signature, merge and split, compress, or turn pages into images. Your original is never changed.' },
    { id: 'custom', img: 'paper', t: 'Paper that suits your eyes', d: 'Eight paper colours and three night themes; the edges of the book change with them. Saved for every book.' },
    { id: 'notes', img: 'notes', t: 'Notes that stay with the page', d: 'Highlight, underline, draw and add sticky notes, then find them all in one list.' },
  ];
  let root = null, steps = [], at = 0, picked = new Set(F.map((f) => f.id));
  const finish = (how) => { if (root) { root.classList.add('out'); const r = root; setTimeout(() => r.remove(), 260); root = null; } wr(KEY, { v: 1, done: how === 'done', skipped: how === 'skip', at: Date.now(), features: [...picked] }); document.body.classList.remove('tour-on'); if (before && before.isConnected && before.focus) before.focus({ preventScroll: true }); before = null; if (how === 'guide' && L.guide) L.guide.open(true); };
  /** the four welcome pages: hello and the language, then what one can do here */
  const SHORT = [
    { kind: 'hello' },
    { kind: 'art', art: 'read', t: 'Read it like a real book', d: 'PDF, EPUB, comics and Office files open with pages that really turn. You can also scroll them.' },
    { kind: 'art', art: 'efai', t: 'Understand it with Efai', d: 'Ask about a page or the whole book: the answer shows the page it came from. Efai can also turn it into cards and tests.' },
    { kind: 'last', art: 'create', t: 'Create your own', d: 'Notebooks, documents with pictures, drawings and motion, and clean scans from the camera.' },
  ];
  function slide(s) {
    if (s.kind === 'hello') return `<div class="tr-hero"><img src="icon.png" alt="" class="tr-logo"><h1>${T('Read. Understand. Create.')}</h1><p>${T('PDF, EPUB and comics become real books, and Efai, the assistant inside, helps you understand and remember what you read.')}</p><label class="tr-lang"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c3 2.500 3 14.500 0 17M12 3.500c-3 2.500-3 14.500 0 17"/></svg><select data-lang aria-label="${T('Language')}">${L.i18n.LANGS.map(([c, n]) => `<option value="${c}"${c === L.i18n.code() ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>`;
    if (s.kind === 'art' || s.kind === 'last') return `${L.tourArt.svg(s.art)}<h2>${T(s.t)}</h2><p class="tr-sub">${T(s.d)}</p>${s.kind === 'last' ? `<div class="tr-end"><button class="btn primary" data-go="done">${T('Start reading')}</button><button class="btn ghost" data-go="guide">${T('Open the welcome guide')}</button></div>` : ''}`;
    if (s.kind === 'welcome') return `<div class="tr-hero"><img src="icon.png" alt="" class="tr-logo"><h1>${T('Read. Understand. Create.')}</h1><p>${T('PDF, EPUB and comics become real books, and Efai, the assistant inside, helps you understand and remember what you read.')}</p></div>`;
    if (s.kind === 'pick') return `<h2>${T('What would you like to explore?')}</h2><p class="tr-sub">${T('Pick the features you care about. You can replay this any time from Settings.')}</p><div class="tr-chips" role="group">${F.map((f) => `<button class="tr-chip${picked.has(f.id) ? ' on' : ''}" data-f="${f.id}" aria-pressed="${picked.has(f.id)}">${T(f.t)}</button>`).join('')}</div>`;
    if (s.kind === 'end') return `<div class="tr-hero"><div class="tr-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h1>${T('You are ready')}</h1><p>${T('Little tips will appear the first time you use a feature. Open Settings any time to replay the tour.')}</p><div class="tr-end"><button class="btn primary" data-go="done">${T('Start reading')}</button><button class="btn ghost" data-go="guide">${T('Open the welcome guide')}</button></div></div>`;
    const f = s.f; return `${L.tourArt.svg(f.id)}<h2>${T(f.t)}</h2><p class="tr-sub">${T(f.d)}</p>`;
  }
  let full = false;
  function plan() { steps = !full ? SHORT.slice() : [{ kind: 'welcome' }, { kind: 'pick' }, ...F.filter((f) => picked.has(f.id)).map((f) => ({ kind: 'feat', f })), { kind: 'end' }]; }
  function paint(dir) {
    const s = steps[at], last = at === steps.length - 1, body = root.querySelector('.tr-body');
    body.className = 'tr-body ' + (dir > 0 ? 'in-r' : dir < 0 ? 'in-l' : ''); body.innerHTML = slide(s); void body.offsetWidth; body.classList.add('go');
    count();
    root.querySelector('.tr-hint').classList.toggle('show', !swiped && at < 2 && !last);
    root.querySelector('[data-n="back"]').style.visibility = at ? 'visible' : 'hidden'; const nx = root.querySelector('[data-n="next"]'); nx.style.visibility = last ? 'hidden' : 'visible'; nx.textContent = at === 0 && full ? T('Start tour') : T('Next');
    root.querySelector('.tr-skip').style.visibility = last ? 'hidden' : 'visible';
  }
  function count() {
    root.querySelector('.tr-dots').innerHTML = steps.map((_, i) => `<button class="${i === at ? 'on' : ''}" data-dot="${i}" tabindex="-1" aria-label="${T('Step')} ${i + 1}"></button>`).join('');
    root.querySelector('.tr-count').textContent = (at + 1) + ' / ' + steps.length;
  }
  let swiped = false, sliding = false, before = null;
  /** go one step with the slide leaving in the swipe direction */
  function move(dir, fromDx) {
    if (sliding || !root) return; const to = at + dir; if (to < 0 || to > steps.length - 1) { snap(); return; }
    const body = root.querySelector('.tr-body'); sliding = true;
    body.style.transition = 'transform .22s cubic-bezier(.3,.6,.4,1), opacity .22s'; body.style.transform = `translateX(${-dir * innerWidth * 0.6}px)`; body.style.opacity = '0';
    try { if (navigator.vibrate) navigator.vibrate(6); } catch (e) { /* optional */ }
    setTimeout(() => { if (!root) return; body.style.transition = ''; body.style.transform = ''; body.style.opacity = ''; at = to; paint(dir); sliding = false; }, fromDx ? 160 : 200);
  }
  function snap() { const body = root && root.querySelector('.tr-body'); if (!body) return; body.style.transition = 'transform .25s cubic-bezier(.2,.9,.3,1.2), opacity .25s'; body.style.transform = ''; body.style.opacity = ''; setTimeout(() => { if (body) body.style.transition = ''; }, 260); }
  /** the page follows the finger; a quick flick or a drag past 22% of the width turns it */
  let dragEnd = 0;
  function swipe(el) {
    el.addEventListener('click', (e) => { if (performance.now() - dragEnd < 350) { e.stopPropagation(); e.preventDefault(); } }, true); // a drag that starts on a chip must not toggle it
    let x0 = 0, y0 = 0, t0 = 0, dx = 0, on = false, horiz = null, id = null;
    el.addEventListener('pointerdown', (e) => { if (sliding || e.target.closest('.tr-foot, .tr-skip, .tr-dots, a, input, select')) return; on = true; horiz = null; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); dx = 0; });
    el.addEventListener('pointermove', (e) => {
      if (!on || e.pointerId !== id) return; const mx = e.clientX - x0, my = e.clientY - y0;
      if (horiz === null && Math.hypot(mx, my) > 8) { horiz = Math.abs(mx) > Math.abs(my); if (horiz) try { el.setPointerCapture(id); } catch (er) { /* ignore */ } }
      if (!horiz) return; dx = mx; const edge = (dx > 0 && at === 0) || (dx < 0 && at === steps.length - 1), d = edge ? dx * 0.3 : dx;
      const body = el.querySelector('.tr-body'); body.style.transition = 'none'; body.style.transform = `translateX(${d}px) rotate(${d / 90}deg)`; body.style.opacity = String(1 - Math.min(0.55, Math.abs(d) / innerWidth));
      const ph = body.querySelector('.tr-art'); if (ph) ph.style.transform = `translateX(${d * 0.15}px)`;
    });
    const end = (e) => {
      if (!on || (e && e.pointerId !== id)) return; on = false; if (!horiz) return; const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const ph = el.querySelector('.tr-art'); if (ph) ph.style.transform = '';
      if (Math.abs(dx) > 10) { dragEnd = performance.now(); }
      if (Math.abs(dx) > innerWidth * 0.22 || (v > 0.45 && Math.abs(dx) > 30)) { swiped = true; move(dx < 0 ? 1 : -1, dx); } else snap();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  /** the native tour when the app has it: what was picked and how it ended come back to nativeTourBack */
  /** "-x-full" (a private-use language subtag) asks the native screen for the full tour */
  function startNative() { try { const N = window.LumenNative; return !!(N && N.nativeTour && N.nativeTour((document.documentElement.lang || 'en') + (full ? '-x-full' : ''))); } catch (e) { return false; } }
  L.nativeTourBack = (json) => { let o = null; try { o = JSON.parse(json); } catch (e) { o = null; } if (!o || typeof o !== 'object') return 0; const ids = F.map((f) => f.id);
    if (typeof o.lang === 'string' && L.i18n && L.i18n.LANGS.some((x) => x[0] === o.lang) && o.lang !== L.i18n.code()) L.i18n.set(o.lang); picked = new Set((Array.isArray(o.features) ? o.features : []).filter((x) => ids.includes(x))); if (!picked.size) picked = new Set(ids); const how = ['done', 'skip', 'guide'].includes(o.how) ? o.how : 'skip';
    wr(KEY, { v: 1, done: how === 'done', skipped: how === 'skip', at: Date.now(), features: [...picked], native: 1 }); if (how === 'guide' && L.guide) L.guide.open(true); return 1; };
  function start(whole) {
    if (root) return; full = !!whole; if (startNative()) return; picked = new Set(F.map((f) => f.id)); plan(); at = 0; document.body.classList.add('tour-on');
    before = document.activeElement; root = document.createElement('div'); root.id = 'tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', T('Welcome tour'));
    root.innerHTML = `<button class="tr-skip" aria-label="${T('Skip the tour')}">${T('Skip')}</button><div class="tr-body"></div><div class="tr-foot"><button class="btn ghost" data-n="back">${T('Back')}</button><div class="tr-dots" aria-hidden="true"></div><button class="btn primary" data-n="next">${T('Next')}</button></div>`;
    root.insertAdjacentHTML('beforeend', `<p class="tr-hint" aria-hidden="true"><span class="tr-hand"></span>${T('Swipe to move between pages')}</p><span class="tr-count" aria-live="polite"></span>`);
    document.body.appendChild(root); root.classList.toggle('short', !full); paint(0); swipe(root);
    root.addEventListener('change', async (e) => { const s = e.target.closest('[data-lang]'); if (!s) return; await L.i18n.set(s.value); if (!root) return; root.querySelector('.tr-skip').textContent = T('Skip'); root.querySelector('[data-n="back"]').textContent = T('Back'); root.querySelector('.tr-hint').lastChild.textContent = T('Swipe to move between pages'); paint(0); });
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-f]'); if (c) { const id = c.dataset.f; if (picked.has(id)) { if (picked.size > 1) picked.delete(id); } else picked.add(id); plan(); c.classList.toggle('on', picked.has(id)); c.setAttribute('aria-pressed', String(picked.has(id))); count(); return; }
      const g = e.target.closest('[data-go]'); if (g) return finish(g.dataset.go === 'guide' ? 'guide' : 'done');
      if (e.target.closest('.tr-skip')) return finish('skip');
      const d = e.target.closest('[data-dot]'); if (d) { const i = +d.dataset.dot; if (i !== at) { const dir = i > at ? 1 : -1; at = i; paint(dir); } return; }
      const n = e.target.closest('[data-n]'); if (!n) return; if (n.dataset.n === 'next') move(1); else if (n.dataset.n === 'back') move(-1);
    });
    root.querySelector('[data-n="next"]').focus();
  }
  document.addEventListener('keydown', (e) => { if (!root) return; if (e.key === 'Tab') { const f = [...root.querySelectorAll('button:not([tabindex="-1"]),select,a[href]')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden'), k = f.indexOf(document.activeElement); if (f.length && (k < 0 || k === (e.shiftKey ? 0 : f.length - 1))) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; } if (e.key === 'Escape') finish('skip'); else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); });
  const ob = window.__lumenBack; window.__lumenBack = () => { if (root) { finish('skip'); return true; } if (bubble) { hideTip(); return true; } return ob ? ob() : false; };

  // ---- one-time tips next to the real controls --------------------------------------------------------------
  let bubble = null, tipT = 0;
  const seen = () => rd(TIPS) || {};
  function hideTip() { clearTimeout(tipT); if (bubble) { const b = bubble; b.classList.add('out'); setTimeout(() => b.remove(), 200); bubble = null; } }
  function busy() { return root || bubble || document.querySelector('.sheet:not(.hidden)'); }
  /** show a tip once; anchor = element or css selector or { x, y } (fractions of the screen) */
  function tip(id, anchor, text, ms) {
    const sn = seen(); if (sn.off || sn[id] || busy()) return false;
    let el = typeof anchor === 'string' ? document.querySelector(anchor) : (anchor && anchor.nodeType ? anchor : null), r;
    if (el) { r = el.getBoundingClientRect(); if (!r.width || !r.height) el = null; }
    const W = innerWidth, H = innerHeight, ax = el ? r.left + r.width / 2 : W * ((anchor && anchor.x) || 0.5), ay = el ? (r.top + r.bottom) / 2 : H * ((anchor && anchor.y) || 0.5);
    bubble = document.createElement('div'); bubble.className = 'tip'; bubble.setAttribute('role', 'status');
    bubble.innerHTML = `<p>${esc(text)}</p><div class="tip-b"><button data-t="ok" class="btn small">${T('Got it')}</button><button data-t="off" class="link-btn">${T('No more tips')}</button></div><i class="tip-arrow"></i>`;
    document.body.appendChild(bubble); const bw = Math.min(280, W - 24); bubble.style.width = bw + 'px'; const bh = bubble.offsetHeight, below = ay < H * 0.5;
    let left = Math.max(12, Math.min(W - bw - 12, ax - bw / 2)), top = below ? (el ? r.bottom + 14 : ay + 10) : (el ? r.top - bh - 14 : ay - bh - 10); top = Math.max(8, Math.min(H - bh - 8, top));
    bubble.style.left = left + 'px'; bubble.style.top = top + 'px'; const ar = bubble.querySelector('.tip-arrow'); ar.style.left = Math.max(14, Math.min(bw - 14, ax - left)) + 'px'; ar.classList.toggle('up', below && !!el); ar.classList.toggle('down', !below && !!el); if (!el) ar.remove();
    // it belongs to what is on the screen now: when the book closes, a sheet opens or its button goes away, so does the tip (it may come again)
    const own = bubble, book = A.current; const watch = setInterval(() => { if (bubble !== own) return clearInterval(watch); if (A.current !== book || document.querySelector('.sheet:not(.hidden)') || (el && el.offsetParent === null && getComputedStyle(el).position !== 'fixed')) { clearInterval(watch); const s2 = seen(); if (!s2[id]) { delete s2[id]; wr(TIPS, s2); } hideTip(); } }, 150);
    bubble.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const s2 = seen(); s2[id] = 1; if (b.dataset.t === 'off') s2.off = 1; wr(TIPS, s2); hideTip(); });
    sn[id] = 0; tipT = setTimeout(() => { const s2 = seen(); s2[id] = 1; wr(TIPS, s2); hideTip(); }, ms || 9000); return true;
  }
  const visible = (sel) => [...document.querySelectorAll(sel)].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !b.closest('.chrome.off'); });   // a button in a bar that has slid away is not there to be pointed at
  const chain = (name, fn) => { const o = A.hooks[name]; A.hooks[name] = (...a) => { if (o) o(...a); fn(...a); }; };
  chain('opened', () => {
    if (rd(KEY) === null && !rd(TIPS)) { /* the tour decides */ }
    setTimeout(() => { if (!A.current || document.querySelector('.sheet:not(.hidden)')) return; if (A.mode === 'viewer') tip('efai', visible('.js-efai'), T('Ask Efai about this page, a chapter or the whole document. It answers from the text and shows the page.')); else if (A.mode === 'book') tip('ask', visible('#ask-fab') || visible('.js-efai'), T('Ask Efai about this book. Reading options let you close the book and change paper and graphics quality.')); else if (A.mode === 'comic') tip('comic', { x: 0.5, y: 0.45 }, T('Tap the sides or swipe to turn pages. Double-tap or pinch to zoom, tap the middle for the menu.')); if (!bubble && A.mode !== 'comic') tip('tools3', visible('.js-tools'), T('Everything for this book is in Tools: contents, highlights, drawing, study and more. Type there to find a tool.')); }, 3400);
  });
  for (const b of document.querySelectorAll('.js-draw')) b.addEventListener('click', () => setTimeout(() => { if (A.mode === 'viewer') tip('editor', '#dr-insert', T('Text boxes, pictures, signatures, extra pages and PDF export are in this row.'), 11000); }, 450));
  $('s-tour').onclick = () => { $('sheet').classList.add('hidden'); wr(TIPS, {}); start(true); };
  { const b = $('pf-tour'); if (b) b.onclick = () => { $('prof-sheet').classList.add('hidden'); start(true); }; }
  // fresh install: run the four welcome pages; people updating from an older version only get the tips
  const fresh = () => rd(KEY) === null && localStorage.getItem('lumen.guide') === null;
  setTimeout(async () => { if (!fresh()) return; try { if (window.LumenNative && window.LumenNative.openedWithFile && window.LumenNative.openedWithFile()) return; } catch (e) { /* an older app */ }   /* 5.1: a file was opened from another app; the tour waits for the next start */ try { const all = await A.db.all(); if (all && all.length) return; } catch (e) { return; } start(false); }, 450);
  L.onboard = { start: () => start(true), welcome: () => start(false), tip, reset: () => { wr(TIPS, {}); wr(KEY, null); }, willRun: () => fresh() || !!root };
})();
