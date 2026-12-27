/* Pagae 3.0 - the comic options sheet, and the Tools sheet made easier to find things in: a search box, the tools used most on
 * this phone at the top, contents one tap away in every reader, and only the tools that work with the open book. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  // ---- comic options ---------------------------------------------------------------------------------------------
  const sheet = $('cx-sheet'), comic = () => (A.mode === 'comic' ? A.reader : null);
  function paint() {
    const c = comic(); if (!c) return; const o = c.opt;
    for (const s of sheet.querySelectorAll('.seg')) for (const b of s.querySelectorAll('button')) { const on = o[s.dataset.k] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    for (const i of sheet.querySelectorAll('input[data-k]')) i.checked = !!o[i.dataset.k];
    sheet.querySelector('.cx-paged').classList.toggle('hidden', c.strip); sheet.querySelector('.cx-stripped').classList.toggle('hidden', !c.strip); $('cx-scrub').dir = c.rtl ? 'rtl' : 'ltr';
  }
  const open = () => { if (!comic()) return; paint(); sheet.classList.remove('hidden'); }, close = () => sheet.classList.add('hidden');
  sheet.addEventListener('click', (e) => { if (e.target === sheet) return close(); const b = e.target.closest('.seg button'), c = comic(); if (b && c) { c.set(b.parentElement.dataset.k, b.dataset.v); paint(); } });
  sheet.addEventListener('change', (e) => { const c = comic(); if (c && e.target.dataset.k) { c.set(e.target.dataset.k, e.target.checked); paint(); } });
  $('cx-close').onclick = close; $('cx-3d').onclick = () => { close(); A.switchMode('book'); };
  L.comicUi = { open, close };

  // ---- contents: the same button in every reader -------------------------------------------------------------------
  for (const b of document.querySelectorAll('.js-nav')) b.addEventListener('click', () => $('o-nav').click());

  // ---- Tools: search, often used, only what fits the book ----------------------------------------------------------
  const tools = $('opts-sheet'), q = $('ot-q'), often = $('ot-often'), KEY = 'pagae.tooluse', LAST = 'pagae.toollast', PDF = ['o-pdftools', 'o-ocr', 'o-sign', 'o-compare'];
  const use = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const last = () => { try { const v = JSON.parse(localStorage.getItem(LAST)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const plain = (s) => String(s).toLocaleLowerCase(L.i18n.code() === 'tr' ? 'tr' : undefined).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const usable = (b) => !b.classList.contains('hidden') && !(b.classList.contains('vonly') && A.mode !== 'viewer') && !b.classList.contains('ot-na');
  function filter() {
    const words = plain(q.value).split(/\s+/).filter(Boolean); let n = 0; tools.classList.toggle('searching', words.length > 0);
    for (const b of tools.querySelectorAll('.opt-group .opt')) { const hit = !words.length || words.every((w) => plain(b.textContent + ' ' + (b.dataset.also || '')).includes(w)); b.classList.toggle('ot-miss', !hit); if (hit && usable(b)) n++; }
    for (const g of tools.querySelectorAll('.opt-group')) g.classList.toggle('ot-none', ![...g.querySelectorAll('.opt')].some((b) => usable(b) && !b.classList.contains('ot-miss')));
    $('ot-empty').classList.toggle('hidden', n > 0);
  }
  function opened() {
    const c = A.current, pdf = !!c && (c.type === 'pdf' || ['docx', 'xlsx', 'pptx'].includes(c.type)); for (const id of PDF) $(id).classList.toggle('ot-na', !pdf);
    q.value = ''; filter(); const u = use(), l = last(), rank = (id) => (l.includes(id) ? l.indexOf(id) : 1e3 - u[id]), ids = Object.keys(u).filter((id) => $(id) && usable($(id))).sort((a, b) => rank(a) - rank(b)).slice(0, 6); often.classList.toggle('hidden', !ids.length);   // only what this reader has really used: nothing pushes the list down before that
    often.innerHTML = ids.map((id) => `<button class="chip" data-id="${id}">${L.toolIcon ? L.toolIcon(id) : ''}${A.esc($(id).querySelector('b').textContent)}</button>`).join(''); tools.querySelector('.sheet-card').scrollTop = 0;
  }
  q.addEventListener('input', filter); often.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) $(b.dataset.id).click(); });
  tools.addEventListener('click', (e) => { const b = e.target.closest('.opt[id]'); if (!b) return; const u = use(); u[b.id] = (u[b.id] || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(u)); localStorage.setItem(LAST, JSON.stringify([b.id, ...last().filter((x) => x !== b.id)].slice(0, 12))); } catch (x) { /* private mode */ } }, true);
  let was = true; new MutationObserver(() => { const h = tools.classList.contains('hidden'); if (h !== was) { was = h; if (!h) opened(); } }).observe(tools, { attributes: true, attributeFilter: ['class'] });
})();
