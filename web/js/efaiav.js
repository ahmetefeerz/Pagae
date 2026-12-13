/* Pagae 1.2 - Efai's look: pick a built-in avatar or your own picture, hide the floating button, choose its side.
 * Every Efai icon in the app uses the SVG symbol #efai-mark, so changing that one symbol changes all of them.
 * This only changes the picture: the assistant itself is the same. Saved on this phone (localStorage lumen.efaiav). */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), KEY = 'lumen.efaiav';
  const sym = $('efai-mark'); if (!sym) return;
  const ORIGINAL = sym.innerHTML;
  const AV = [
    { id: 'classic', n: () => T('Classic', 'Klasik'), svg: ORIGINAL },
    { id: 'minimal', n: () => T('Minimal', 'Sade'), svg: '<circle cx="50" cy="50" r="40" fill="none" stroke="url(#efg-e)" stroke-width="10"/><circle cx="50" cy="50" r="12" fill="url(#efg-s)"/>' },
    { id: 'friendly', n: () => T('Friendly', 'Sevimli'), svg: '<circle cx="50" cy="52" r="40" fill="url(#efg-e)"/><circle cx="36" cy="46" r="6" fill="#fff"/><circle cx="64" cy="46" r="6" fill="#fff"/><path d="M34 64q16 14 32 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M84 6Q85 15 94 16 85 17 84 26 83 17 74 16 83 15 84 6Z" fill="url(#efg-s)"/>' },
    { id: 'pro', n: () => T('Professional', 'Profesyonel'), svg: '<rect x="10" y="10" width="80" height="80" rx="18" fill="none" stroke="url(#efg-e)" stroke-width="8"/><path d="M62 32H42v36h20M42 50h16" fill="none" stroke="url(#efg-e)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' },
    { id: 'spark', n: () => T('Spark', 'Kıvılcım'), svg: '<path d="M50 6Q54 44 94 50 54 56 50 94 46 56 6 50 46 44 50 6Z" fill="url(#efg-s)"/>' },
    { id: 'book', n: () => T('Book', 'Kitap'), svg: '<path d="M10 24c14-6 28-6 40 4 12-10 26-10 40-4v56c-14-6-28-6-40 4-12-10-26-10-40-4z" fill="none" stroke="url(#efg-e)" stroke-width="8" stroke-linejoin="round"/><path d="M50 28v56" stroke="url(#efg-e)" stroke-width="6"/><path d="M80 4Q81 12 89 13 81 14 80 22 79 14 71 13 79 12 80 4Z" fill="url(#efg-s)"/>' },
    { id: 'owl', n: () => T('Owl', 'Baykuş'), svg: '<path d="M20 30 30 14 40 26h20l10-12 10 16v34a30 30 0 0 1-60 0z" fill="url(#efg-e)"/><circle cx="38" cy="50" r="11" fill="#fff"/><circle cx="62" cy="50" r="11" fill="#fff"/><circle cx="38" cy="50" r="5" fill="#222"/><circle cx="62" cy="50" r="5" fill="#222"/><path d="M45 64l5 7 5-7z" fill="#f5b942"/>' },
  ];
  let cfg = { id: 'classic', img: '', fab: true, side: '' };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { A.toast(T('Could not save: storage is full.', 'Kaydedilemedi: depolama dolu.')); } };
  function apply() {
    if (cfg.id === 'custom' && cfg.img) sym.innerHTML = `<clipPath id="efai-clip"><circle cx="50" cy="50" r="48"/></clipPath><image href="${cfg.img}" x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid slice" clip-path="url(#efai-clip)"/>`;
    else sym.innerHTML = (AV.find((a) => a.id === cfg.id) || AV[0]).svg;
    document.body.classList.toggle('no-fab', !cfg.fab);
  }
  function paint() {
    const g = $('av-grid'); if (!g) return;
    g.innerHTML = AV.map((a) => `<button data-a="${a.id}" role="radio" aria-checked="${cfg.id === a.id}" class="${cfg.id === a.id ? 'on' : ''}"><svg viewBox="0 0 100 100">${a.svg}</svg><span>${A.esc(a.n())}</span></button>`).join('')
      + `<button data-a="custom" role="radio" aria-checked="${cfg.id === 'custom'}" class="${cfg.id === 'custom' ? 'on' : ''}">${cfg.img ? `<img src="${cfg.img}" alt="">` : '<svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.6"><circle cx="12" cy="12" r="10"/><path d="M12 7v10M7 12h10"/></svg>'}<span>${A.esc(T('Your picture', 'Kendi resmin'))}</span></button>`;
    $('av-fab').checked = cfg.fab;
    for (const b of document.querySelectorAll('#av-side button')) b.classList.toggle('on', b.dataset.s === (cfg.side || 'l'));
  }
  $('av-grid').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'custom') { $('av-file').click(); return; } cfg.id = b.dataset.a; save(); apply(); paint(); };
  $('av-file').onchange = (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const img = new Image(), u = URL.createObjectURL(f);
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 160; const s = Math.min(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160); URL.revokeObjectURL(u); cfg.img = c.toDataURL('image/jpeg', 0.85); cfg.id = 'custom'; save(); apply(); paint(); };
    img.onerror = () => { URL.revokeObjectURL(u); A.toast(T('That picture could not be read.', 'Bu resim okunamadı.')); };
    img.src = u;
  };
  $('av-fab').onchange = (e) => { cfg.fab = e.target.checked; save(); apply(); };
  $('av-side').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cfg.side = b.dataset.s; save(); if (L.setFabSide) L.setFabSide('ask', cfg.side); paint(); };
  document.querySelectorAll('#btn-settings, .js-settings, #o-more').forEach((b) => b.addEventListener('click', () => setTimeout(paint, 30)));
  apply(); paint();
  L.efaiAvatar = { apply, paint, get config() { return Object.assign({}, cfg); }, list: AV.map((a) => a.id) };
})();
