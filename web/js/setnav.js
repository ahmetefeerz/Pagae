/* Pagae 1.6 - finding your way in Settings. Every setting is still there, with the same controls and the same stored values;
 * they are grouped into sections that open on a tap (Essentials is open), and a search box finds a setting in any language
 * the app speaks, by its name, its explanation or its choices. Other screens can open Settings at a section (L.settings.open). */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id);
  const sheet = $('sheet'), q = $('set-q'); if (!sheet || !q) return;
  const groups = () => Array.from(sheet.querySelectorAll('details.sg')), blocks = () => Array.from(sheet.querySelectorAll('.ss'));
  const fold = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').toLocaleLowerCase();
  // the names of the 13 languages in the language list would match almost anything, so that list is left out
  const words = (el) => { const c = el.cloneNode(true); c.querySelectorAll('#lang-sel').forEach((x) => x.remove()); return fold(c.textContent + ' ' + Array.from(c.querySelectorAll('[aria-label],[placeholder],option')).map((x) => x.getAttribute('aria-label') || x.getAttribute('placeholder') || x.textContent).join(' ')); };
  let before = null;   // which sections were open before a search, put back when the search is cleared
  function filter() {
    const v = fold(q.value.trim());
    if (v && !before) before = groups().map((g) => g.open);
    let found = 0;
    for (const g of groups()) {
      const inTitle = v && fold(g.querySelector('summary').textContent).includes(v); let any = false;
      for (const b of g.querySelectorAll('.ss')) { const m = !v || inTitle || words(b).includes(v); b.classList.toggle('hidden', !m); if (m) any = true; }
      g.classList.toggle('hidden', !!v && !any); if (v && any) { g.open = true; found++; }
    }
    for (const b of sheet.querySelectorAll('.ss-tail')) { const m = !v || words(b).includes(v); b.classList.toggle('hidden', !m); if (v && m) found++; }
    $('set-none').classList.toggle('hidden', !v || found > 0);
    if (!v && before) { groups().forEach((g, i) => { g.open = before[i]; }); before = null; }
  }
  q.addEventListener('input', filter);
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; filter(); } });
  /** Settings opened at a section (or at the section holding an element): the others stay as they were */
  function open(where) {
    if (q.value) { q.value = ''; filter(); }
    const el = typeof where === 'string' ? ($('sg-' + where) || $(where)) : where; if (A.openSheet) A.openSheet(); else sheet.classList.remove('hidden');
    const g = el && (el.matches && el.matches('details.sg') ? el : el.closest && el.closest('details.sg')); if (g) g.open = true;
    if (el) setTimeout(() => { el.scrollIntoView({ block: el === g ? 'start' : 'center' }); }, 60);
  }
  // a section can be opened from the reading options (Accessibility moved here from there in 1.6)
  const oa = $('o-a11y'); if (oa) oa.onclick = () => { $('opts-sheet').classList.add('hidden'); open('a11y'); };
  // 1.8.5: full screen, keep screen on, volume keys and the camera margin moved here from the reading options
  const od = $('o-display'); if (od) od.onclick = () => { $('opts-sheet').classList.add('hidden'); open('basic'); };
  const ea = $('empty-add'); if (ea) ea.onclick = () => $('btn-add').click();
  const es = $('empty-scan'); if (es) es.onclick = () => $('btn-scan').click();
  // Privacy & ads: the ad choices that apply on this phone (the native shell decides), and the way to the Efai questions
  const nat = () => window.LumenNative || null, has = (fn) => { try { const n = nat(); return !!(n && typeof n[fn] === 'function'); } catch (e) { return false; } };
  const adsOn = () => { if (!has('adsOn')) return true; try { return !!nat().adsOn(); } catch (e) { return true; } };
  function paintPrivacy() {
    const ads = L.ads || {}; let pers = false, priv = false;
    try { pers = has('adsPersonal') && adsOn() && typeof ads.personal === 'function'; priv = typeof ads.privacyNeeded === 'function' && !!ads.privacyNeeded(); } catch (e) { /* no choices */ }
    if ($('set-adp-row')) { $('set-adp-row').classList.toggle('hidden', !pers); if (pers) $('set-adp').checked = !!ads.personal(); }
    if ($('set-adpriv-row')) $('set-adpriv-row').classList.toggle('hidden', !priv);
    if ($('set-noads')) $('set-noads').classList.toggle('hidden', adsOn());
  }
  if ($('set-adp')) $('set-adp').onchange = (e) => { if (L.ads) L.ads.personal(e.target.checked); };
  if ($('set-adpriv')) $('set-adpriv').onclick = () => { if (L.ads) L.ads.privacy(); };
  if ($('set-credits')) $('set-credits').onclick = () => { if (L.credits) L.credits.open(); };
  const pg = $('sg-privacy'); if (pg) pg.addEventListener('toggle', () => { if (pg.open) paintPrivacy(); });
  paintPrivacy();
  // a closed section with a control that gets focus (keyboard, or a link to it) opens by itself
  sheet.addEventListener('focusin', (e) => { const g = e.target.closest && e.target.closest('details.sg'); if (g && !g.open && e.target.tagName !== 'SUMMARY') g.open = true; });
  L.settings = { open, filter, get groups() { return groups().map((g) => g.dataset.g); }, blocks };
})();
