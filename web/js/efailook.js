/* Pagae 1.0 - Efai's look: five colour styles for the Efai mark, shown everywhere the mark appears (buttons, panels, the Ask pill).
 * Only colours change; the choice is kept on the phone. Also: a page with no text layer (a scan, a photo) is looked at as a
 * picture when you ask about "this page", instead of answering that there is no text. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), KEY = 'lumen.efailook';
  const LOOKS = [['aurora', 'Aurora', ['#93c5fd', '#3b82f6', '#60a5fa']], ['sunset', 'Sunset', ['#fb7185', '#f97316', '#facc15']], ['forest', 'Forest', ['#34d399', '#10b981', '#a3e635']], ['ocean', 'Ocean', ['#a78bfa', '#6366f1', '#c084fc']], ['pearl', 'Pearl', ['#f8fafc', '#cbd5e1', '#94a3b8']]];
  let cur = 'aurora'; try { cur = localStorage.getItem(KEY) || 'aurora'; } catch (e) { /* default */ }
  function apply(id) { const l = LOOKS.find((x) => x[0] === id) || LOOKS[0]; cur = l[0]; const st = document.documentElement.style; l[2].forEach((c, i) => st.setProperty('--ef' + (i + 1), c)); }
  const MARK = (id, c) => `<svg viewBox="0 0 100 100"><defs><linearGradient id="efl-${id}" gradientUnits="userSpaceOnUse" x1="9" y1="53" x2="91" y2="53"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs><ellipse cx="50" cy="53" rx="41" ry="12.5" fill="none" stroke="url(#efl-${id})" stroke-width="3.2" stroke-linecap="round"/><g transform="rotate(-33 50 50)"><path fill-rule="evenodd" stroke="none" d="M50 27c24.300 0 44 10.300 44 23s-19.700 23-44 23S6 62.700 6 50s19.700-23 44-23Zm2.500 3.800c-21.800 0-39.500 8.600-39.500 19.200s17.700 19.200 39.500 19.200S92 60.600 92 50s-17.700-19.200-39.500-19.200Z" fill="url(#efg-r)"/></g><path stroke="none" d="M50 32c1 12.200 4.300 16.300 22 18-17.700 1.700-21 5.800-22 18-1-12.200-4.300-16.300-22-18 17.700-1.700 21-5.800 22-18Z" fill="url(#efg-s)"/></svg>`;
  function paint() { const box = $('e-av'); if (!box) return; box.innerHTML = LOOKS.map(([id, n, c]) => `<button type="button" role="radio" aria-checked="${id === cur}" aria-label="${A.esc(T(n))}" data-l="${id}" class="${id === cur ? 'on' : ''}">${MARK(id, c)}</button>`).join(''); }
  apply(cur); paint();
  if ($('e-av')) $('e-av').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; apply(b.dataset.l); try { localStorage.setItem(KEY, cur); } catch (e2) { /* ignore */ } paint(); };
  /** the black hole behind the Efai panel of the reader: the one of the Efai tab, with the same theme and quality (efaisky.js) */
  function hole(canvas, sheet) {
    let on = false; const sk = new L.efaiSky.Sky(canvas, sheet, { visible: () => on, pages: false, talk: () => sheet.classList.contains('talk') });
    return { sync: () => sk.run(), sky: sk, get running() { return sk.running; }, show(v) { if (v === on) return; on = v; sk.show(v); }, feel(w) { if (w === 'ask') sk.state(true, false); else { sk.state(false, false); sk.feel('done'); } } };
  }
  L.efaiLook = { LOOKS, apply, hole, get current() { return cur; } };
})();
