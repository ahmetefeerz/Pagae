/* Pagae 2.1 - the Notes tab: quick actions (new notebook, quick note, search, import), recent pages, pinned and favourite pages,
 * tags, nested folders and every notebook; search over titles, text, tags and attached file names with the notebook each hit is
 * in; the create sheet (name, template, classic or 3D view, paper, colour) and "Save & export" for a notebook or one page
 * (Pagae notebook, PDF with the handwriting, PNG, JPG, Markdown, plain text). Everything stays on the phone. */
(() => {
  const L = window.Lumen, A = L.app, N = L.nb, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const hub = $('hub'), FKEY = 'nbFolders';
  const st = { q: '', folder: null, searchT: 0 };
  const folders = () => { const f = A.store.get(FKEY, []); return Array.isArray(f) ? f : []; };
  const setFolders = (f) => A.store.set(FKEY, f);
  const notebooks = async () => (await A.db.all()).filter((b) => b.type === 'notebook' && !b.deleted);
  const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return T('just now', 'az önce'); if (m < 60) return T('{0} min ago', '{0} dk önce').replace('{0}', m); const h = Math.round(m / 60); if (h < 24) return T('{0} h ago', '{0} sa önce').replace('{0}', h); return new Date(t).toLocaleDateString(); };
  const UNT = () => T('Untitled page', 'Adsız sayfa');
  const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = L.ob ? { nb: L.ob('notebook'), quick: L.ob('quick'), find: L.ob('search'), imp: L.ob('imp'), folder: L.ob('file') } : { nb: ic('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18M9 8h7M9 12h7"/>'), quick: ic('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'), find: ic('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'), imp: ic('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'), folder: ic('<path d="M3 7h6l2 2h10v10H3z"/>') };

  // ---- the tab ------------------------------------------------------------------------------------------------------------
  async function render() {
    if (!L.hub || L.hub.tab !== 'notes') return;
    const all = await notebooks(), ids = new Set(all.map((b) => b.id)), byId = new Map(all.map((b) => [b.id, b]));
    for (const b of all) if (!N.readIdx()[b.id]) await reindex(b); // notebooks restored from a backup get their search entry
    const focusQ = document.activeElement && document.activeElement.id === 'nh-q';
    let h = (L.hub.backTo ? L.hub.backTo('notes') : '') + `<h1 class="hb-h1">${esc(T('Notes', 'Notlar'))}</h1>`
      + `<label class="nh-search">${ic('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>')}<input id="nh-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(T('Search titles, text, #tags and files', 'Başlık, metin, #etiket ve dosya ara'))}" value="${esc(st.q)}" aria-label="${esc(T('Search notes', 'Notlarda ara'))}"></label>`;
    if (st.q.trim()) { h += results(N.search(st.q, ids)); hub.innerHTML = h; keepFocus(focusQ); return; }
    h += `<div class="nh-quick"><button data-nh="new">${ICON.nb}<span>${esc(T('New notebook', 'Yeni not defteri'))}</span></button><button data-nh="quick">${ICON.quick}<span>${esc(T('Quick note', 'Hızlı not'))}</span></button><button data-nh="find">${ICON.find}<span>${esc(T('Search', 'Ara'))}</span></button><button data-nh="import">${ICON.imp}<span>${esc(T('Import', 'İçe aktar'))}</span></button></div>`;
    const marked = await marks();
    if (!all.length) {
      h += `<div class="hb-empty nh-empty"><b>${esc(T('No notebooks yet', 'Henüz not defteri yok'))}</b><p>${esc(T('A notebook keeps typed notes, to-dos, pictures, files and voice recordings, and opens as a real book you can write in by hand.', 'Not defteri yazılı notları, yapılacakları, resimleri, dosyaları ve ses kayıtlarını tutar; elle yazabileceğin gerçek bir kitap olarak da açılır.'))}</p><button class="btn primary" data-nh="new">${esc(T('Create a notebook', 'Not defteri oluştur'))}</button><button class="btn ghost" data-nh="sample">${esc(T('Open a sample notebook', 'Örnek not defterini aç'))}</button></div>`;
      hub.innerHTML = h + marked; return;
    }
    const pages = N.allPages(ids), recent = pages.slice().sort((a, b) => (b.u || 0) - (a.u || 0)).slice(0, 5), starred = pages.filter((p) => p.pin || p.fav).sort((a, b) => (b.pin - a.pin) || (b.u - a.u)).slice(0, 12);
    const tags = new Map(); for (const p of pages) for (const t of p.g) tags.set(t, (tags.get(t) || 0) + 1);
    if (recent.length) h += `<h2 class="hb-h2">${esc(T('Recent', 'Son kullanılanlar'))}</h2><div class="nh-pages">${recent.map(pageRow).join('')}</div>`;
    if (starred.length) h += `<h2 class="hb-h2">${esc(T('Pinned & favourites', 'Sabitlenenler ve favoriler'))}</h2><div class="nh-pages">${starred.map(pageRow).join('')}</div>`;
    if (tags.size) h += `<h2 class="hb-h2">${esc(T('Tags', 'Etiketler'))}</h2><div class="nh-tags">${[...tags].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, n]) => `<button data-nhtag="${esc(t)}">#${esc(t)} <em>${n}</em></button>`).join('')}</div>`;
    // folders: the current folder's path, its subfolders and its notebooks
    const fs = folders(); if (st.folder && !fs.some((f) => f.id === st.folder)) st.folder = null;
    const path = []; for (let f = fs.find((x) => x.id === st.folder); f && path.length < 8; f = fs.find((x) => x.id === f.parent)) path.unshift(f);
    const sub = fs.filter((f) => (f.parent || null) === st.folder).sort((a, b) => a.name.localeCompare(b.name));
    const inHere = all.filter((b) => (fs.some((f) => f.id === b.nbFolder) ? b.nbFolder : null) === st.folder).sort((a, b) => (b.modified || b.opened || 0) - (a.modified || a.opened || 0));
    const count = (fid) => { const kids = new Set([fid]); let grew = true; while (grew) { grew = false; for (const f of fs) if (f.parent && kids.has(f.parent) && !kids.has(f.id)) { kids.add(f.id); grew = true; } } return all.filter((b) => kids.has(b.nbFolder)).length; };
    h += `<h2 class="hb-h2 nh-fh"><span>${esc(T('Notebooks', 'Not defterleri'))}</span><button class="sbtn" data-nh="newfolder">+ ${esc(T('Folder', 'Klasör'))}</button></h2>`;
    if (path.length) h += `<nav class="nb-crumb nh-crumb"><button data-nhf="">${esc(T('All', 'Tümü'))}</button>${path.map((f) => `<span>›</span><button data-nhf="${f.id}">${esc(f.name)}</button>`).join('')}<button class="sbtn" data-nhfm="${st.folder}" aria-label="${esc(T('Folder options', 'Klasör seçenekleri'))}">⋮</button></nav>`;
    h += `<div class="nh-grid">${sub.map((f) => `<button class="nh-folder" data-nhf="${f.id}">${ICON.folder}<b>${esc(f.name)}</b><em>${count(f.id)} ${esc(T('notebooks', 'not defteri'))}</em></button>`).join('')}${inHere.map(card).join('')}</div>`;
    if (!sub.length && !inHere.length) h += `<p class="hb-note">${esc(T('This folder is empty. Create a notebook here, or move one in from its ⋮ menu.', 'Bu klasör boş. Burada bir not defteri oluştur ya da ⋮ menüsünden birini taşı.'))}</p>`;
    h += `<p class="hb-note">${esc(T('Notebooks are stored only on this phone and are part of Pagae\'s backup. There is no cloud sync.', 'Not defterleri yalnızca bu telefonda saklanır ve Pagae yedeğine dahildir. Bulut eşitlemesi yoktur.'))}</p>`;
    hub.innerHTML = h + marked; void byId; keepFocus(focusQ);
  }
  /** 3.1: highlights, notes and drawings made in books: people look for them under Notes, so each book that has some is listed here */
  async function marks() {
    const by = new Map(), read = (k) => { try { const v = JSON.parse(L.kv.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }, keys = L.kv.keys('lumen.hl.');
    for (const b of await A.db.all()) { if (b.deleted || b.type === 'notebook') continue; const K = 'lumen.hl.' + b.id, l = keys.filter((k) => k === K || (b.type === 'epub' && k.startsWith(K))).flatMap(read); if (l.length) by.set(b.id, { b, l }); }
    if (!by.size) return ''; const rows = [...by.values()].sort((x, y) => (y.b.opened || 0) - (x.b.opened || 0)).slice(0, 30);
    const one = ({ b, l }) => { const n = l.filter((a) => a.type === 'note').length, last = l.filter((a) => a.text).slice(-1)[0]; return `<button class="nh-page" data-nhb="${esc(b.id)}"><span class="nh-dot" style="background:var(--accent)"></span><span class="nh-pm"><b>${esc(b.title)}</b><em>${esc(T('Marks: {0} · notes: {1}', '{0} işaret · {1} not').replace('{0}', l.length).replace('{1}', n))}${last ? ' · ' + esc(String(last.text).slice(0, 90)) : ''}</em></span></button>`; };
    return `<h2 class="hb-h2">${esc(T('In your books', 'Kitaplarındaki işaretler'))}</h2><div class="nh-pages">${rows.map(one).join('')}</div>`;
  }
  async function openMarks(id) { await A.openFromLibrary(id); if (A.current && String(A.current.id) === String(id)) { const b = document.querySelector('.js-hl'); if (b) b.click(); } }
  function keepFocus(on) { if (!on) return; const q = $('nh-q'); if (q) { q.focus(); const n = q.value.length; q.setSelectionRange(n, n); } }
  const pageRow = (p) => `<button class="nh-page" data-nhp="${p.nb}|${p.id}"><span class="nh-dot" style="background:${esc(p.color || '#888')}"></span><span class="nh-pm"><b>${p.pin ? '📌 ' : ''}${esc(p.t || UNT())}${p.fav ? ' ★' : ''}</b><em>${esc(p.nbTitle)} · ${esc(ago(p.u))}</em></span></button>`;
  const card = (b) => `<div class="nh-card"><button class="nh-open" data-nho="${b.id}"><span class="nh-cover" style="background-image:url(${b.thumb || ''})"></span><b>${esc(b.title)}</b><em>${esc(T('{0} pages', '{0} sayfa').replace('{0}', b.nbPages || b.count || 1))} · ${esc(ago(b.modified || b.added))}</em></button><button class="nh-more" data-nhm="${b.id}" aria-label="${esc(T('Notebook options', 'Not defteri seçenekleri'))}">⋮</button></div>`;
  function results(list) {
    const W = { title: T('in the title', 'başlıkta'), tag: T('tag', 'etiket'), text: T('in the text', 'metinde'), file: T('attached file', 'ekli dosya'), notebook: T('notebook name', 'not defteri adı') };
    if (!list.length) return `<div class="hb-empty"><p>${esc(T('Nothing found. Search looks in page titles, typed text, tags and the names of attached files - not in handwriting or inside pictures.', 'Bir şey bulunamadı. Arama sayfa başlıklarına, yazılı metne, etiketlere ve ekli dosya adlarına bakar; el yazısına ve resimlerin içine bakmaz.'))}</p></div>`;
    return `<p class="hb-note">${esc(T('{0} results', '{0} sonuç').replace('{0}', list.length))}</p><div class="nh-pages">${list.map((r) => `<button class="nh-page" data-nhp="${r.nb}|${r.pid}"><span class="nh-dot" style="background:${esc(r.color || '#888')}"></span><span class="nh-pm"><b>${esc(r.title || UNT())}</b><em>${esc(r.nbTitle)} · ${esc(W[r.where] || '')}</em>${r.snippet ? `<i>${esc(r.snippet)}</i>` : ''}</span></button>`).join('')}</div>`;
  }
  async function reindex(rec) { try { const f = await A.db.get(rec.id); if (f && f.blob) { const nb = await N.unpack(f.blob); if (nb) N.index(f, nb); } } catch (e) { /* a damaged file stays out of search */ } }

  // ---- actions --------------------------------------------------------------------------------------------------------------
  hub.addEventListener('input', (e) => { if (e.target.id !== 'nh-q') return; st.q = e.target.value; clearTimeout(st.searchT); st.searchT = setTimeout(render, 180); });
  hub.addEventListener('click', async (e) => {
    if (!L.hub || L.hub.tab !== 'notes') return; const t = e.target;
    const bk = t.closest('[data-nhb]'); if (bk) return openMarks(bk.dataset.nhb);
    const p = t.closest('[data-nhp]'); if (p) { const [nb, pid] = p.dataset.nhp.split('|'); return openNb(nb, { pid, classic: true }); }
    const o = t.closest('[data-nho]'); if (o) return openNb(o.dataset.nho, {});
    const m = t.closest('[data-nhm]'); if (m) return nbMenu(m.dataset.nhm);
    const tg = t.closest('[data-nhtag]'); if (tg) { st.q = '#' + tg.dataset.nhtag; return render(); }
    const f = t.closest('[data-nhf]'); if (f) { st.folder = f.dataset.nhf || null; return render(); }
    const fm = t.closest('[data-nhfm]'); if (fm) return folderMenu(fm.dataset.nhfm);
    const a = t.closest('[data-nh]'); if (!a) return; const k = a.dataset.nh;
    if (k === 'new') createSheet(); else if (k === 'quick') quickNote(); else if (k === 'find') { const q = $('nh-q'); if (q) q.focus(); } else if (k === 'import') importPick();
    else if (k === 'sample') { const nb = N.sample(); await L.nbedit.createNew({}, nb); }
    else if (k === 'newfolder') { const n = await L.promptSheet(T('Folder name', 'Klasör adı'), '', T('Create', 'Oluştur')); if (!n || !n.trim()) return; const fs = folders(); fs.push({ id: N.uid('d'), name: n.trim().slice(0, 60), parent: st.folder }); setFolders(fs); render(); }
  });
  async function openNb(id, opts) { const rec = await A.db.get(id); if (!rec || rec.deleted) { A.toast(T('This notebook is no longer in the library.', 'Bu not defteri artık kitaplıkta değil.')); N.unindex(id); render(); return; } await L.nbedit.open(rec, opts); }
  function sheet(title, html, onClick) {
    $('ls-title').textContent = title; $('ls-body').innerHTML = html; $('lib-sheet').classList.remove('hidden');
    $('ls-body').querySelectorAll('[data-nb]').forEach((b) => { b.onclick = () => { $('lib-sheet').classList.add('hidden'); onClick(b.dataset.nb); }; });
  }
  const opt = (id, t, sub) => `<button class="opt" data-nb="${id}"><b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button>`;
  async function nbMenu(id) {
    const rec = await A.db.get(id); if (!rec) return;
    sheet(rec.title, opt('classic', T('Open', 'Aç'), T('The classic editor.', 'Klasik düzenleyici.')) + opt('book', T('Open as a 3D book', '3B kitap olarak aç'), T('Turn the pages and write by hand.', 'Sayfaları çevir ve elle yaz.')) + opt('viewer', T('Open in the page view', 'Sayfa görünümünde aç'), T('Lighter on slower phones.', 'Yavaş telefonlarda daha hafif.'))
      + opt('ren', T('Rename', 'Yeniden adlandır')) + opt('move', T('Move to folder', 'Klasöre taşı')) + opt('dup', T('Duplicate', 'Çoğalt')) + opt('exp', T('Save & export', 'Kaydet ve dışa aktar'), 'PDF · PNG · JPG · Markdown · HTML · TXT · Pagae') + opt('del', T('Move to trash', 'Çöp kutusuna taşı'), T('You can restore it from the library\'s trash.', 'Kitaplığın çöp kutusundan geri alabilirsin.')),
      async (a) => {
        if (a === 'classic') openNb(id, { classic: true }); else if (a === 'book' || a === 'viewer') openNb(id, { view: a });
        else if (a === 'exp') exportSheet(rec);
        else if (a === 'ren') { const v = await L.promptSheet(T('Notebook name', 'Not defteri adı'), rec.title, T('Save', 'Kaydet')); if (!v || !v.trim()) return; await edit(rec, (nb) => { nb.title = v.trim().slice(0, 80); }); render(); }
        else if (a === 'move') setTimeout(() => sheet(T('Move to folder', 'Klasöre taşı'), opt('__none', T('No folder', 'Klasörsüz')) + treeOpts(), async (fid) => { rec.nbFolder = fid === '__none' ? null : fid; await A.db.put(rec); render(); }), 0);
        else if (a === 'dup') { try { const nb = await N.unpack(rec.blob); nb.title = rec.title + ' ' + T('(copy)', '(kopya)'); const r = await L.nbedit.createNew({ noOpen: true, folder: rec.nbFolder }, nb); if (r) { A.toast(T('Notebook duplicated. Handwriting stays with the original.', 'Not defteri çoğaltıldı. El yazısı orijinalde kalır.'), 3200); render(); } } catch (e) { A.toast(e.message || T('Could not read the file.', 'Dosya okunamadı.')); } }
        else if (a === 'del') { if (!(await L.confirmSheet(T('Move "{0}" to the trash?', '"{0}" çöp kutusuna taşınsın mı?').replace('{0}', rec.title), T('Move to trash', 'Çöp kutusuna taşı')))) return; rec.deleted = Date.now(); await A.db.put(rec); N.unindex(id); A.renderShelf(); render(); }
      });
  }
  /** rewrites a stored notebook that is not open in the editor (rename) */
  async function edit(rec, fn) {
    const nb = await N.unpack(rec.blob); if (!nb) return false; fn(nb); const blob = await N.pack(nb);
    rec.blob = blob; rec.size = blob.size; rec.title = nb.title; rec.modified = Date.now(); rec.thumb = N.cover(nb, 360); rec.thumbHi = N.cover(nb, 600);
    await A.db.put(rec); N.index(rec, nb); return true;
  }
  function treeOpts() { const fs = folders(), out = []; const walk = (pid, d) => { for (const f of fs.filter((x) => (x.parent || null) === pid).sort((a, b) => a.name.localeCompare(b.name))) { out.push(opt(f.id, ' '.repeat(d) + '📁 ' + f.name)); if (d < 8) walk(f.id, d + 1); } }; walk(null, 0); return out.join(''); }
  function folderMenu(fid) {
    const fs = folders(), f = fs.find((x) => x.id === fid); if (!f) return;
    sheet(f.name, opt('ren', T('Rename', 'Yeniden adlandır')) + opt('sub', T('New folder inside', 'İçine yeni klasör')) + opt('del', T('Delete folder', 'Klasörü sil'), T('Its notebooks and folders move up one level; nothing is deleted.', 'İçindeki not defterleri ve klasörler bir üst düzeye taşınır; hiçbir şey silinmez.')), async (a) => {
      if (a === 'ren') { const v = await L.promptSheet(T('Folder name', 'Klasör adı'), f.name, T('Save', 'Kaydet')); if (v && v.trim()) { f.name = v.trim().slice(0, 60); setFolders(fs); render(); } }
      else if (a === 'sub') { const n = await L.promptSheet(T('Folder name', 'Klasör adı'), '', T('Create', 'Oluştur')); if (n && n.trim()) { fs.push({ id: N.uid('d'), name: n.trim().slice(0, 60), parent: f.id }); setFolders(fs); render(); } }
      else if (a === 'del') { for (const x of fs) if (x.parent === f.id) x.parent = f.parent || null; for (const b of await notebooks()) if (b.nbFolder === f.id) { b.nbFolder = f.parent || null; await A.db.put(b); } setFolders(fs.filter((x) => x.id !== f.id)); st.folder = f.parent || null; render(); }
    });
  }

  // ---- creating -----------------------------------------------------------------------------------------------------------
  /** the only required thing is nothing at all: every field has a default, so "Create" works straight away */
  function createSheet(pre = {}) {
    const s = Object.assign({ title: '', template: 'blank', view: 'classic', paper: '', color: N.COLORS[Math.floor(Math.random() * N.COLORS.length)] }, pre);
    const paperName = (k) => ({ lined: T('Lined', 'Çizgili'), grid: T('Grid', 'Kareli'), dot: T('Dotted', 'Noktalı'), blank: T('Blank', 'Düz') }[k] || k);
    const draw = () => {
      const tp = N.TEMPLATES[s.template], paper = s.paper || (tp && tp.paper) || 'lined';
      $('ls-title').textContent = T('New notebook', 'Yeni not defteri');
      $('ls-body').innerHTML = `<label class="nb-lbl">${esc(T('Name', 'Ad'))}<input id="nc-t" class="pt-in" maxlength="80" placeholder="${esc(T('Untitled notebook', 'Adsız not defteri'))}" value="${esc(s.title)}"></label>`
        + `<div class="nb-lbl">${esc(T('Template', 'Şablon'))}<div class="nc-tpl">${Object.entries(N.TEMPLATES).map(([k, v]) => `<button data-tp="${k}" class="${k === s.template ? 'on' : ''}" aria-pressed="${k === s.template}">${esc(v.n())}</button>`).join('')}</div></div>`
        + `<div class="nb-lbl">${esc(T('Opens in', 'Açılış görünümü'))}<div class="seg two">${[['classic', T('Classic', 'Klasik')], ['3d', T('3D book', '3B kitap')]].map(([k, n]) => `<button data-v="${k}" class="${k === s.view ? 'on' : ''}" aria-pressed="${k === s.view}">${esc(n)}</button>`).join('')}</div><span class="note">${esc(s.view === '3d' ? T('Turn real pages and write with pens. Back always brings you to the classic editor; you can change this later.', 'Gerçek sayfaları çevir ve kalemle yaz. Geri her zaman klasik düzenleyiciye getirir; sonradan değiştirebilirsin.') : T('Type, add blocks and organise pages. The 3D book is one tap away at any time.', 'Yaz, blok ekle ve sayfaları düzenle. 3B kitap her an bir dokunuş uzakta.'))}</span></div>`
        + `<div class="nb-lbl">${esc(T('Paper', 'Kâğıt'))}<div class="seg">${N.PAPERS.map((k) => `<button data-p="${k}" class="${k === paper ? 'on' : ''}" aria-pressed="${k === paper}">${esc(paperName(k))}</button>`).join('')}</div></div>`
        + `<div class="nb-lbl">${esc(T('Cover colour', 'Kapak rengi'))}<div class="nb-colors">${N.COLORS.map((c) => `<button data-c="${c}" class="${c === s.color ? 'on' : ''}" style="background:${c}" aria-label="${c}" aria-pressed="${c === s.color}"></button>`).join('')}</div></div>`
        + `<div class="nt-actions"><button class="btn ghost" id="nc-no" style="margin-top:0">${esc(T('Cancel', 'Vazgeç'))}</button><button class="btn primary" id="nc-ok" style="margin-top:0">${esc(T('Create', 'Oluştur'))}</button></div>`;
      const q = (sel) => $('ls-body').querySelectorAll(sel);
      $('nc-t').oninput = (e) => { s.title = e.target.value; };
      $('nc-t').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('nc-ok').click(); } };
      q('[data-tp]').forEach((b) => { b.onclick = () => { s.template = b.dataset.tp; s.paper = ''; draw(); }; });
      q('[data-v]').forEach((b) => { b.onclick = () => { s.view = b.dataset.v; draw(); }; });
      q('[data-p]').forEach((b) => { b.onclick = () => { s.paper = b.dataset.p; draw(); }; });
      q('[data-c]').forEach((b) => { b.onclick = () => { s.color = b.dataset.c; draw(); }; });
      $('nc-no').onclick = () => $('lib-sheet').classList.add('hidden');
      $('nc-ok').onclick = async () => { $('lib-sheet').classList.add('hidden'); await L.nbedit.createNew({ title: s.title, template: s.template, view: s.view, paper, color: s.color, folder: st.folder }); };
    };
    draw(); $('lib-sheet').classList.remove('hidden');
  }
  /** Quick note: a new page at the top of the "Quick notes" notebook (made the first time), ready to type */
  async function quickNote() {
    let rec = (await notebooks()).find((b) => b.nbQuick);
    if (!rec) { rec = await L.nbedit.createNew({ title: T('Quick notes', 'Hızlı notlar'), noOpen: true }); if (!rec) return; rec.nbQuick = true; await A.db.put(rec); }
    await L.nbedit.open(rec, { classic: true }); const ed = L.nbedit.state; if (!ed.nb) return;
    const p = N.newPage(new Date().toLocaleString(L.i18n.code ? L.i18n.code() : undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
    ed.nb.pages.unshift(p); ed.pid = p.id; L.nbedit.render(); await L.nbedit.save();
    setTimeout(() => { const x = document.querySelector('#nb-blocks .nb-x'); if (x) x.focus(); }, 60);
  }
  /** Markdown, text and Pagae notebook files become notebooks (app.importBlob does the work and the honest error messages) */
  function importPick() {
    const inp = $('nb-import'); inp.value = '';
    inp.onchange = async () => {
      const fs = Array.from(inp.files || []); inp.value = ''; let ok = 0;
      for (const f of fs) { const r = await A.importBlob(f, f.name, { quiet: fs.length > 1, folder: st.folder }); if (r) ok++; }
      if (fs.length > 1) A.toast(T('{0} of {1} files imported.', '{0}/{1} dosya içe aktarıldı.').replace('{0}', ok).replace('{1}', fs.length), 3600);
      render();
    };
    inp.click();
  }

  // ---- Save & export --------------------------------------------------------------------------------------------------------
  async function loadNb(rec, nbOpen) {
    if (nbOpen) return { rec, nb: nbOpen };
    const f = await A.db.get(rec.id); if (!f || !f.blob || !f.blob.size) throw new Error(T('Could not read the file.', 'Dosya okunamadı.'));
    const nb = await N.unpack(f.blob); if (!nb) throw new Error(T('This notebook file is damaged.', 'Bu not defteri dosyası bozuk.')); return { rec: f, nb };
  }
  /** the book pages of the whole notebook or of some of its pages, with the handwriting moved to its page first */
  async function bookPages(rec, nb, pids) {
    const src = N.source(nb), before = JSON.stringify(nb.bookMap || []); N.remapInk(rec.id, nb, src.map);
    if (JSON.stringify(nb.bookMap) !== before) { if (L.nbedit.state.nb === nb) { await L.nbedit.save(); } else { const blob = await N.pack(nb); rec.blob = blob; rec.size = blob.size; await A.db.put(rec); } }
    const want = pids && new Set(pids), idx = []; src.map.forEach(([pid], i) => { if (!want || want.has(pid)) idx.push(i); });
    return { src, idx, ann: new L.Annots(rec.id) };
  }
  async function pageImage(bp, i, h, mime, q) { const c = await bp.src.render(i, h); bp.ann.paint(i, c); const b = await new Promise((r) => c.toBlob(r, mime, q)); c.width = c.height = 0; if (!b) throw new Error(T('Could not prepare the pages.', 'Sayfalar hazırlanamadı.')); return b; }
  const prog = (k, n) => A.toast(T('Preparing page {0} of {1}…', 'Sayfa hazırlanıyor: {0}/{1}…').replace('{0}', k).replace('{1}', n), 1400);
  async function makePdf(rec, nb, pids) {
    const bp = await bookPages(rec, nb, pids); if (!window.PDFLib) await L.pdftools.loadLib(); const doc = await PDFLib.PDFDocument.create(), W = 595.28, H = W / N.ASPECT;
    doc.setTitle(nb.title); doc.setCreator('Pagae');
    for (let k = 0; k < bp.idx.length; k++) { if (k % 3 === 0) prog(k + 1, bp.idx.length); const jpg = await pageImage(bp, bp.idx[k], 1600, 'image/jpeg', 0.88); const img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer())); doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H }); await new Promise((r) => setTimeout(r, 0)); }
    bp.src.close(); return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  async function makeImages(rec, nb, pids, mime, ext, base) {
    const bp = await bookPages(rec, nb, pids), out = [];
    for (let k = 0; k < bp.idx.length; k++) { prog(k + 1, bp.idx.length); out.push({ blob: await pageImage(bp, bp.idx[k], 2000, mime, 0.9), name: L.share.fileName(base + (bp.idx.length > 1 ? ' - ' + String(k + 1).padStart(2, '0') : ''), ext) }); await new Promise((r) => setTimeout(r, 0)); }
    bp.src.close(); return out;
  }
  /** one sheet for a notebook or for one page: the format, then where it goes (the same choices as books get in 2.0) */
  async function exportSheet(rec0, pids, nbOpen) {
    let rec, nb; try { ({ rec, nb } = await loadNb(rec0, nbOpen)); } catch (e) { A.toast(e.message, 3600); return; }
    const one = pids && pids.length === 1 && N.pageById(nb, pids[0]), base = one ? nb.title + ' - ' + (one.title || UNT()) : nb.title, fn = L.share.fileName;
    const send = (blob, ext, mime) => (a) => L.native.sendFile(blob, fn(base, ext), mime, a);
    const fmts = [
      { id: 'pdf', label: 'PDF', sub: T('Every page as it looks in the book, with your handwriting.', 'Her sayfa kitapta göründüğü gibi, el yazınla.'), make: async () => send(await makePdf(rec, nb, pids), 'pdf', 'application/pdf') },
      { id: 'png', label: 'PNG', sub: T('One picture per page, with your handwriting.', 'Her sayfa bir resim, el yazınla.'), make: () => imgs('image/png', 'png') },
      { id: 'jpg', label: 'JPG', sub: T('Smaller pictures, one per page.', 'Daha küçük resimler, her sayfa bir tane.'), make: () => imgs('image/jpeg', 'jpg') },
      { id: 'md', label: 'Markdown', sub: T('The typed text with headings, lists and links. Handwriting, pictures and recordings are not included.', 'Başlık, liste ve bağlantılarıyla yazılı metin. El yazısı, resimler ve kayıtlar dahil değildir.'), make: async () => send(new Blob([N.toMarkdown(nb, pids)], { type: 'text/markdown' }), 'md', 'text/markdown') },
      { id: 'txt', label: 'TXT', sub: T('Plain text only.', 'Yalnızca düz metin.'), make: async () => send(new Blob([N.toText(nb, pids)], { type: 'text/plain' }), 'txt', 'text/plain') },
      { id: 'html', label: 'HTML', sub: T('A web page with the text, tables and pictures. Opens in any browser or in Word.', 'Metin, tablo ve resimleriyle bir web sayfası. Her tarayıcıda ya da Word\'de açılır.'), make: async () => send(new Blob([await N.toHtml(nb, pids)], { type: 'text/html' }), 'html', 'text/html') },
      { id: 'docx', label: 'Word (DOCX)', sub: T('A Word document with headings, lists, tables and pictures. Edit it in Word, Google Docs or LibreOffice.', 'Başlık, liste, tablo ve resimleriyle bir Word belgesi. Word, Google Dokümanlar ya da LibreOffice’te düzenle.'), make: async () => send(await N.toDocx(nb, pids), 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') },
    ];
    if (!one) fmts.push({ id: 'nb', label: 'Pagae', sub: T('The whole notebook in one file that Pagae can open again, with pictures, files and recordings.', 'Pagae\'nin yeniden açabileceği tek dosyada bütün not defteri; resimler, dosyalar ve kayıtlarla.'), make: async () => { const f = nbOpen ? (await L.nbedit.flush(), await A.db.get(rec.id)) : rec; return send(f.blob, N.KIND, N.TYPE); } });
    async function imgs(mime, ext) {
      const files = await makeImages(rec, nb, pids, mime, ext, base);
      if (files.length === 1) return (a) => L.native.sendFile(files[0].blob, files[0].name, mime, a);
      return (a) => (a === 'share' || !L.native.android ? L.native.sendFiles(files, mime) : (async () => { for (const f of files) await L.native.sendFile(f.blob, f.name, mime, 'download'); A.toast(T('{0} pictures saved to Download/Pagae.', '{0} resim Download/Pagae klasörüne kaydedildi.').replace('{0}', files.length), 3600); })());
    }
    let fmt = 0; const nat = L.native && L.native.android;
    const acts = [['download', T('Save to phone'), nat ? T('Into Download/Pagae. You will see where it went.') : T('Downloads it in this browser.')], ['save', T('Save as…'), T('Pick the folder and the file name yourself.')], ['share', T('Share', 'Paylaş'), T('Send it with another app.')]];
    if (nat) acts.push(['open', T('Open in another app'), T('Opens a copy in an app of your choice.')]);
    const draw = () => {
      $('ls-title').textContent = T('Save & export');
      $('ls-body').innerHTML = `<p class="note sh-what">${esc(base)}</p><div class="nc-tpl nx-fmt" role="radiogroup" aria-label="${esc(T('Format'))}">${fmts.map((f, i) => `<button role="radio" aria-checked="${i === fmt}" class="${i === fmt ? 'on' : ''}" data-f="${i}">${esc(f.label)}</button>`).join('')}</div><p class="note">${esc(fmts[fmt].sub)}</p>`
        + acts.map(([id, t, sub]) => `<button class="opt" data-x="${id}"><b>${esc(t)}</b><span>${esc(sub)}</span></button>`).join('')
        + `<p class="note sh-lib">${esc(T('The file name will be "{0}".', 'Dosya adı "{0}" olacak.').replace('{0}', fn(base, fmts[fmt].id === 'nb' ? N.KIND : fmts[fmt].id)))}</p>`;
      $('ls-body').querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { fmt = +b.dataset.f; draw(); }; });
      $('ls-body').querySelectorAll('[data-x]').forEach((b) => { b.onclick = async () => { $('lib-sheet').classList.add('hidden'); try { A.toast(T('Preparing…', 'Hazırlanıyor…'), 1400); const run = await fmts[fmt].make(); await run(b.dataset.x); } catch (e) { console.error(e); A.toast((e && e.message) || T('Could not prepare the file.', 'Dosya hazırlanamadı.'), 4200); } }; });
    };
    draw(); $('lib-sheet').classList.remove('hidden');
  }

  L.nbhub = { render, createSheet, exportSheet, quickNote, openTag(tag) { st.q = '#' + tag; L.hub.setTab('notes'); }, openSearch() { L.hub.setTab('notes'); setTimeout(() => { const q = $('nh-q'); if (q) q.focus(); }, 50); }, get state() { return st; } };
})();
