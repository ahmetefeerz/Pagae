/* Lumen 0.14 - compare two PDFs: what was added, what was removed (sentence level, on the phone). */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc, tick = () => new Promise((r) => setTimeout(r, 0));
  const T = (en, tr) => L.i18n.t(en, tr);
  const st = { epoch: 0, res: null, busy: false };
  const MAXS = 2600;
  const sentences = (pages) => { const out = []; pages.forEach((t, p) => { for (const s of String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+(?=[\p{Lu}\d"“(])/u)) { const x = s.trim(); if (x.length >= 12 && /\p{L}{3}/u.test(x)) out.push({ t: x, k: x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), p }); } }); return out; };
  /** LCS over sentence keys (exact match after normalising). Returns the sentences only in a, only in b and the number of shared ones. */
  function diff(a, b) {
    const n = a.length, m = b.length, w = m + 1, dp = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = a[i].k === b[j].k ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    const onlyA = [], onlyB = []; let i = 0, j = 0, same = 0; while (i < n && j < m) { if (a[i].k === b[j].k) { same++; i++; j++; } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) onlyA.push(a[i++]); else onlyB.push(b[j++]); }
    while (i < n) onlyA.push(a[i++]); while (j < m) onlyB.push(b[j++]); return { onlyA, onlyB, same };
  }
  const head = (title) => `<div class="sheet-head"><h2 style="flex:1">${esc(title)}</h2><button class="icon-btn" data-a="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  async function open() {
    const c = A.active(), rec = A.current; if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('Comparing works on PDFs.', 'Karşılaştırma PDF’lerde çalışır.')); return; }
    $('opts-sheet') && $('opts-sheet').classList.add('hidden'); $('cp-sheet').classList.remove('hidden'); st.epoch++;
    const all = (await A.db.all()).filter((b) => !b.deleted && b.id !== rec.id && b.type === 'pdf' && !b.locked).sort((x, y) => (y.opened || 0) - (x.opened || 0));
    $('cp-body').innerHTML = head(T('Compare PDFs', 'PDF karşılaştır')) + `<p class="note">${T('Pick another book from your library. Pagae shows what is new in it and what is missing compared with', 'Kitaplığından başka bir kitap seç. Lumen, şununla kıyasla neyin yeni ve neyin eksik olduğunu gösterir:')} <b>${esc(rec.title)}</b>.</p>` +
      (all.length ? `<div class="cp-list">${all.slice(0, 40).map((b) => `<button class="cp-item" data-a="pick" data-id="${b.id}"><b>${esc(b.title)}</b><span>${b.count || '?'} ${T('pages', 'sayfa')}</span></button>`).join('')}</div>` : `<p class="note">${T('Add another PDF to your library first.', 'Önce kitaplığına başka bir PDF ekle.')}</p>`);
  }
  async function run(id) {
    if (st.busy) return; if (L.nativeShell && L.nativeShell.openCompare) { st.busy = true; const ok = await L.nativeShell.openCompare(id).catch(() => false); st.busy = false; if (ok) { $('cp-sheet').classList.add('hidden'); return; } }
    if (st.busy) return; st.busy = true; const ep = ++st.epoch, c = A.active(), rec = A.current, body = $('cp-body');
    const note = (t) => { body.innerHTML = head(T('Comparing…', 'Karşılaştırılıyor…')) + `<div class="sd-prep"><div class="spinner"></div><p>${esc(t)}</p></div>`; }; note(T('Reading both books…', 'İki kitap okunuyor…'));
    try {
      const other = await A.db.get(id); if (!other || !other.blob) throw new Error(T('That book is not stored on the phone.', 'Bu kitap telefonda saklı değil.'));
      const src2 = await L.openBook(other.blob, other.title), grab = async (src, label) => { const out = []; for (let i = 0; i < src.count; i++) { if (ep !== st.epoch) return null; let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } out.push(t); if (i % 5 === 0) { note(label + ' ' + (i + 1) + ' / ' + src.count); await tick(); } } return out; };
      const pa = await grab(c.src, rec.title); if (!pa) return; const pb = await grab(src2, other.title); if (!pb) return; try { src2.destroy && src2.destroy(); } catch (e) { /* ignore */ }
      let sa = sentences(pa), sb = sentences(pb), cut = false; if (sa.length > MAXS || sb.length > MAXS) { sa = sa.slice(0, MAXS); sb = sb.slice(0, MAXS); cut = true; }
      if (sa.length < 3 || sb.length < 3) throw new Error(T('One of the books has too little text. Scanned? Try OCR first.', 'Kitaplardan birinde çok az metin var. Taranmış mı? Önce OCR dene.'));
      note(T('Finding the differences…', 'Farklar bulunuyor…')); await tick(); const d = diff(sa, sb), tot = d.same + d.onlyA.length + d.onlyB.length; st.res = { d, a: rec.title, b: other.title, cut, sim: Math.round(d.same * 100 / Math.max(1, tot - 0)) }; paint('added');
    } catch (e) { A.toast(e.message, 4500); $('cp-sheet').classList.add('hidden'); }
    st.busy = false;
  }
  function paint(tab) {
    const r = st.res; if (!r) return; const list = tab === 'added' ? r.d.onlyB : r.d.onlyA, show = list.slice(0, 80);
    $('cp-body').innerHTML = head(T('Differences', 'Farklar')) + `<div class="cp-sum"><b>${r.sim}%</b><span>${T('of the sentences are the same', 'cümlelerin aynı olduğu oran')}</span></div><p class="note"><b>A</b> ${esc(r.a)}<br><b>B</b> ${esc(r.b)}</p>` +
      `<div class="seg two"><button data-a="tab" data-k="added" class="${tab === 'added' ? 'on' : ''}">${T('New in B', 'B’de yeni')} (${r.d.onlyB.length})</button><button data-a="tab" data-k="removed" class="${tab === 'removed' ? 'on' : ''}">${T('Only in A', 'Yalnızca A’da')} (${r.d.onlyA.length})</button></div>` +
      `<div class="cp-res">${show.length ? show.map((s) => `<div class="cp-row ${tab}"><small>${T('Page', 'Sayfa')} ${s.p + 1}</small><p>${esc(s.t)}</p></div>`).join('') : `<p class="note">${T('Nothing here.', 'Burada bir şey yok.')}</p>`}${list.length > show.length ? `<p class="note">+ ${list.length - show.length} ${T('more', 'daha')}</p>` : ''}</div>` +
      (r.cut ? `<p class="note">${T('Very long books: only the first part was compared.', 'Çok uzun kitaplar: yalnızca ilk bölüm karşılaştırıldı.')}</p>` : '') + `<button class="btn primary" data-a="share">${T('Share summary', 'Özeti paylaş')}</button>`;
  }
  function summary() { const r = st.res; const f = (l) => l.slice(0, 40).map((s) => `- p.${s.p + 1}: ${s.t}`).join('\n'); return `Pagae - ${r.a} vs ${r.b}\n${r.sim}% same\n\n+ NEW IN B (${r.d.onlyB.length})\n${f(r.d.onlyB)}\n\n- ONLY IN A (${r.d.onlyA.length})\n${f(r.d.onlyA)}`; }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('#cp-sheet [data-a]'); if (!el) { if (e.target === $('cp-sheet')) { st.epoch++; $('cp-sheet').classList.add('hidden'); } return; } const a = el.dataset.a;
    if (a === 'close') { st.epoch++; st.busy = false; $('cp-sheet').classList.add('hidden'); } else if (a === 'pick') run(el.dataset.id); else if (a === 'tab') paint(el.dataset.k);
    else if (a === 'share') { const t = summary(); if (window.LumenNative && window.LumenNative.shareText) { try { window.LumenNative.shareText('Lumen', t); return; } catch (er) { /* fall back */ } } navigator.clipboard && navigator.clipboard.writeText(t).then(() => A.toast(T('Copied', 'Kopyalandı'))); }
  });
  $('o-compare').onclick = open;
  const pc = A.hooks.closed; A.hooks.closed = () => { if (pc) pc(); st.epoch++; $('cp-sheet').classList.add('hidden'); };
  L.compare = { open, diff, sentences, state: st, onBack() { if ($('cp-sheet').classList.contains('hidden')) return false; st.epoch++; st.busy = false; $('cp-sheet').classList.add('hidden'); return true; } };
})();
