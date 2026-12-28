/* Pagae 1.0 - Efai's look: five colour styles for the Efai mark, shown everywhere the mark appears (buttons, panels, the Ask pill).
 * Only colours change; the choice is kept on the phone. Also: a page with no text layer (a scan, a photo) is looked at as a
 * picture when you ask about "this page", instead of answering that there is no text. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), KEY = 'lumen.efailook';
  const LOOKS = [['aurora', 'Aurora', ['#93c5fd', '#3b82f6', '#60a5fa']], ['sunset', 'Sunset', ['#fb7185', '#f97316', '#facc15']], ['forest', 'Forest', ['#34d399', '#10b981', '#a3e635']], ['ocean', 'Ocean', ['#a78bfa', '#6366f1', '#c084fc']], ['pearl', 'Pearl', ['#f8fafc', '#cbd5e1', '#94a3b8']]];
  let cur = 'aurora'; try { cur = localStorage.getItem(KEY) || 'aurora'; } catch (e) { /* default */ }
  function apply(id) { const l = LOOKS.find((x) => x[0] === id) || LOOKS[0]; cur = l[0]; const st = document.documentElement.style; l[2].forEach((c, i) => st.setProperty('--ef' + (i + 1), c)); }
  const MARK = (id, c) => `<svg viewBox="0 0 100 100"><defs><linearGradient id="efl-${id}" gradientUnits="userSpaceOnUse" x1="9" y1="53" x2="91" y2="53"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>${document.getElementById('efai-mark') ? document.getElementById('efai-mark').innerHTML.replace(/#efg-e/g, '#efl-' + id) : ''}</svg>`;
  function paint() { const box = $('e-av'); if (!box) return; box.innerHTML = LOOKS.map(([id, n, c]) => `<button type="button" role="radio" aria-checked="${id === cur}" aria-label="${A.esc(T(n))}" data-l="${id}" class="${id === cur ? 'on' : ''}">${MARK(id, c)}</button>`).join(''); }
  apply(cur); paint();
  if ($('e-av')) $('e-av').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; apply(b.dataset.l); try { localStorage.setItem(KEY, cur); } catch (e2) { /* ignore */ } paint(); };
  /** the black hole behind the Efai panel of the reader: the one of the Efai tab, with the same theme and quality (efaisky.js) */
  function hole(canvas, sheet) {
    let on = false; const sk = new L.efaiSky.Sky(canvas, sheet, { visible: () => on, pages: false, talk: () => sheet.classList.contains('talk') });
    return { sync: () => sk.run(), sky: sk, get running() { return sk.running; }, show(v) { if (v === on) return; on = v; sk.show(v); }, feel(w, d) { const W = L.efaiSky.world; if (w === 'ask') W.emit('USER_MESSAGE_SUBMITTED', { kind: (d && d.kind) || 'document' }); else if (w === 'part') W.emit('AI_RESPONSE_STREAMING', { length: d || 0 }); else if (w === 'error') W.emit('AI_ERROR', { why: d || 'model' }); else if (w === 'cancel') W.emit('AI_RESPONSE_INTERRUPTED', { why: 'cancel' }); else sk.state(false, false); } };
  }
  L.efaiLook = { LOOKS, apply, hole, get current() { return cur; } };
})();
