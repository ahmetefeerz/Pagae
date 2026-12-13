/* Pagae 0.20 - profile: avatar in the library's top-left, name + photo (kept on this phone only), quick links. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), KEY = 'lumen.profile';
  let pf = {}; try { pf = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { pf = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pf)); } catch (e) { A.toast(T('Could not save the photo (storage full).', 'Fotoğraf kaydedilemedi (depolama dolu).')); } };
  const SIL = '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4"/><path d="M4 21c1.2-4 4.4-6 8-6s6.8 2 8 6z"/></svg>';
  function face(el) {
    if (!el) return; el.style.backgroundImage = pf.photo ? `url(${pf.photo})` : '';
    const ini = (pf.name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    el.innerHTML = pf.photo ? '' : (ini ? `<b>${A.esc(ini)}</b>` : SIL); el.classList.toggle('has-photo', !!pf.photo);
  }
  const paint = () => { face($('av-face')); face($('pf-face')); $('pf-rm').classList.toggle('hidden', !pf.photo); };
  async function stats() {
    try { const all = (await A.db.all()).filter((b) => !b.trash);
      const done = all.filter((b) => b.count > 1 && (b.last || 0) >= b.count - 1).length, pages = all.reduce((n, b) => n + Math.min((b.last || 0) + 1, b.count || 0), 0);
      $('pf-stats').innerHTML = [[all.length, T('Books', 'Kitap')], [done, T('Finished', 'Biten')], [pages, T('Pages read', 'Okunan sayfa')]].map(([n, l]) => `<div><b>${n}</b><span>${A.esc(l)}</span></div>`).join('');
    } catch (e) { $('pf-stats').innerHTML = ''; }
  }
  const open = () => { $('pf-name').value = pf.name || ''; paint(); stats(); $('prof-sheet').classList.remove('hidden'); };
  const close = () => $('prof-sheet').classList.add('hidden');
  $('btn-profile').onclick = open; $('pf-close').onclick = close;
  $('prof-sheet').addEventListener('click', (e) => { if (e.target === $('prof-sheet')) close(); });
  ['btn-stats', 'btn-lang'].forEach((id) => $(id).addEventListener('click', close, true));
  $('pf-settings').onclick = () => { close(); $('btn-settings').click(); };
  $('pf-support').onclick = () => { close(); $('btn-settings').click(); setTimeout(() => { const b = $('btn-support'); if (b) b.scrollIntoView({ block: 'center' }); }, 150); };
  $('pf-name').oninput = () => { pf.name = $('pf-name').value.slice(0, 40); save(); paint(); };
  $('pf-photo').onclick = () => $('pf-file').click();
  $('pf-rm').onclick = () => { delete pf.photo; save(); paint(); };
  $('pf-file').onchange = async () => {
    const f = $('pf-file').files[0]; $('pf-file').value = ''; if (!f) return;
    try { const bm = await createImageBitmap(f), S = 192, c = document.createElement('canvas'); c.width = c.height = S;
      const k = Math.max(S / bm.width, S / bm.height), w = bm.width * k, h = bm.height * k; c.getContext('2d').drawImage(bm, (S - w) / 2, (S - h) / 2, w, h);
      pf.photo = c.toDataURL('image/jpeg', 0.85); save(); paint();
    } catch (e) { A.toast(T('This image could not be opened.', 'Bu görsel açılamadı.')); }
  };
  paint(); L.profile = { get: () => Object.assign({}, pf) };
})();
