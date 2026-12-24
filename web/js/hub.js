/* Pagae 1.3 - Faz 5: bottom navigation (Home / Library / Efai / Study / Profile) and workspaces.
 * A workspace is a collection seen as a project: its books, its study decks and an Efai that can answer about all of them.
 * Library stays exactly as before in its own tab. On wide screens (tablets) the bar becomes a side rail. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const hub = $('hub'), nav = $('bnav'); let tab = 'library';
  const pct = (x) => Math.round(x * 100) + '%';
  const books = async () => (await A.db.all()).filter((b) => !b.deleted);
  const progress = (b) => (b.count > 1 ? Math.round(100 * (b.last || 0) / (b.count - 1)) : 0);
  function setTab(t) {
    if (t === 'profile') { const pb = $('btn-profile'); if (pb) pb.click(); return; } // the profile keeps its own sheet
    tab = t; for (const b of nav.querySelectorAll('button')) { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    $('library').classList.toggle('hub-on', t !== 'library'); hub.classList.toggle('hidden', t === 'library');
    if (L.efaiTab) { if (t === 'efai') L.efaiTab.enter(); else L.efaiTab.leave(); }
    if (L.social) { if (t === 'social') L.social.enter(); else L.social.leave(); } if (t === 'social') hub.innerHTML = '';
    if (t === 'home') home(); else if (t === 'efai') efai(); else if (t === 'study') study(); else if (t === 'notes' && L.nbhub) L.nbhub.render();
    hub.scrollTop = 0; try { A.store.set('tab', t); } catch (e) { /* ignore */ }
  }
  const card = (b) => `<button class="hb-book" data-open="${b.id}"><span class="hb-cover" style="background-image:url(${L.app && L.app.coverUrl ? L.app.coverUrl(b, true) : b.thumb || ''})"></span><span class="hb-meta"><b>${esc(b.title)}</b><em>${b.type.toUpperCase()} · ${progress(b)}%</em><i><u style="width:${progress(b)}%"></u></i></span></button>`;
  async function home() {
    const all = await books(), recent = all.slice().sort((a, b) => (b.opened || 0) - (a.opened || 0)), cont = recent.filter((b) => (b.last || 0) > 0 && progress(b) < 100).slice(0, 3), decks = L.study ? await L.study.allDecks() : [], due = decks.reduce((a, d) => a + d.c.due, 0);
    const ws = (L.library ? L.library.colls() : []).map((c) => ({ c, n: all.filter((b) => (b.colls || []).includes(c)).length }));
    let h = `<h1 class="hb-h1">${esc(greet())}</h1>`;
    if (!all.length) h += `<div class="hb-empty"><p>${esc(T('Add your first book: PDF, EPUB, comic, Word, Excel or PowerPoint.', 'İlk kitabını ekle: PDF, EPUB, çizgi roman, Word, Excel ya da PowerPoint.'))}</p><button class="btn primary" data-go="add">${esc(T('Add a file', 'Dosya ekle'))}</button></div>`;
    if (!all.length && L.sampleBook) h += L.sampleBook.home();
    if (cont.length) h += `<h2 class="hb-h2">${esc(T('Continue reading', 'Okumaya devam et'))}</h2><div class="hb-list">${cont.map(card).join('')}</div>`;
    if (decks.length) h += `<button class="hb-due" data-go="study"><b>${due}</b><span>${esc(due ? T('cards and questions are due for review today', 'kart ve soru bugün tekrar bekliyor') : T('Nothing to review today. Well done!', 'Bugün tekrar edilecek bir şey yok. Aferin!'))}</span></button>`;
    const added = all.filter((b) => !cont.includes(b)).sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 4);
    if (added.length) h += `<h2 class="hb-h2">${esc(T('Recently added', 'Son eklenenler'))}</h2><div class="hb-list">${added.map(card).join('')}</div>`;
    if (all.length && L.sampleBook) h += L.sampleBook.home();
    h += `<h2 class="hb-h2">${esc(T('Workspaces', 'Çalışma alanları'))}</h2><div class="hb-ws">${ws.map((w) => `<button data-ws="${esc(w.c)}"><b>${esc(w.c)}</b><em>${w.n} ${esc(T('files', 'dosya'))}</em></button>`).join('')}<button data-go="newws" class="add">+ ${esc(T('New workspace', 'Yeni çalışma alanı'))}</button></div>${ws.length ? '' : `<p class="hb-note">${esc(T('A workspace groups the files of one subject: Efai can answer from all of them and your study progress is shown together.', 'Çalışma alanı bir konunun dosyalarını bir araya getirir: Efai hepsinden yanıt verebilir, çalışma ilerlemen birlikte görünür.'))}</p>`}`;
    hub.innerHTML = h;
  }
  const greet = () => { const hr = new Date().getHours(), n = (A.store.get('profile', {}) || {}).name; const g = hr < 6 ? T('Good night', 'İyi geceler') : hr < 12 ? T('Good morning', 'Günaydın') : hr < 18 ? T('Good afternoon', 'İyi günler') : T('Good evening', 'İyi akşamlar'); return n ? g + ', ' + n : g; };
  /** 3.0: the Efai tab is a conversation now (efaitab.js); this older page stays as its fallback */
  async function efai() {
    if (L.efaiTab) { hub.innerHTML = ''; return; }
    const all = (await books()).filter((b) => TEXT.includes(b.type) && !b.comic && !b.locked), ws = L.library ? L.library.colls() : [];
    let h = `<div class="hb-efai"><span class="spark"><svg viewBox="0 0 100 100"><use href="#efai-mark"/></svg></span><h1 class="hb-h1">${esc(T('Ask Efai', 'Efai’ye sor'))}</h1><p>${esc(T('Open a file and tap Efai to ask about a page, a selection or the whole document. Or ask across several files at once:', 'Bir dosya açıp Efai’ye dokunarak bir sayfa, seçim ya da tüm belge hakkında sor. Ya da birden çok dosyaya aynı anda sor:'))}</p></div>`;
    h += `<button class="btn primary" data-go="multi" ${all.length < 2 ? 'disabled' : ''}>${esc(T('Choose files and ask', 'Dosyaları seç ve sor'))}</button>`;
    if (ws.length) h += `<h2 class="hb-h2">${esc(T('Ask a workspace', 'Bir çalışma alanına sor'))}</h2><div class="hb-ws">${ws.map((c) => `<button data-wsask="${esc(c)}"><b>${esc(c)}</b><em>${all.filter((b) => (b.colls || []).includes(c)).length} ${esc(T('files', 'dosya'))}</em></button>`).join('')}</div>`;
    if (all.length) h += `<h2 class="hb-h2">${esc(T('Or open one file', 'Ya da bir dosya aç'))}</h2><div class="hb-list">${all.sort((a, b) => (b.opened || 0) - (a.opened || 0)).slice(0, 5).map(card).join('')}</div>`;
    hub.innerHTML = h;
  }
  async function study(onlyIds, title) {
    const decks = L.study ? await L.study.allDecks(onlyIds) : [], due = decks.reduce((a, d) => a + d.c.due, 0), tot = decks.reduce((a, d) => a + d.c.total, 0), mast = decks.reduce((a, d) => a + d.c.mastered, 0);
    if (!decks.length) {   // nothing yet: say what this is and start from a book that is already here
      const near = onlyIds ? [] : (await books()).filter((b) => ['pdf', 'epub', 'docx', 'pptx'].includes(b.type) && !b.comic && !b.locked).sort((a, b) => (b.opened || 0) - (a.opened || 0)).slice(0, 4);
      hub.innerHTML = `<h1 class="hb-h1">${esc(title || T('Study', 'Çalışma'))}</h1><p class="hb-lead">${esc(T('Turn a book into questions and flashcards. Pagae brings back what you are about to forget.', 'Bir kitabı soru ve kartlara dönüştür. Pagae, unutmak üzere olduklarını yeniden karşına getirir.'))}</p>`
        + (near.length ? `<h2 class="hb-h2">${esc(T('Start with a book', 'Bir kitapla başla'))}</h2><div class="hb-list">${near.map((b) => card(b).replace('data-open=', 'data-deck=')).join('')}</div>` : onlyIds ? '' : `<button class="btn primary" data-go="add">${esc(T('Add a file', 'Dosya ekle'))}</button>`);
      return;
    }
    let h = `<h1 class="hb-h1">${esc(title || T('Study', 'Çalışma'))}</h1><div class="sd-stats"><div><b>${decks.length}</b><span>${esc(T('Decks', 'Deste'))}</span></div><div><b>${due}</b><span>${esc(T('Due now', 'Tekrar'))}</span></div><div><b>${tot ? pct(mast / tot) : '0%'}</b><span>${esc(T('Mastered', 'Öğrenildi'))}</span></div></div>`;
    h += decks.map((d) => `<button class="sd-deck" data-deck="${d.id}"><span>${esc(d.title)}</span><em>${d.c.total} ${esc(T('items', 'öğe'))} · ${d.c.due} ${esc(T('due', 'tekrar'))} · ${d.acc == null ? '—' : pct(d.acc)} ${esc(T('correct', 'doğru'))}</em></button>`).join('');
    hub.innerHTML = h;
  }
  /** open a book, then run fn once it is really on screen (not after a fixed delay: a slow phone or a big file takes longer) */
  async function openBookThen(id, fn) {
    await A.openFromLibrary(id); const t0 = Date.now(), ld = $('loading');
    while (Date.now() - t0 < 8000 && !(A.current && A.current.id === id && A.active() && A.active().src && (!ld || ld.classList.contains('hidden')))) await new Promise((r) => setTimeout(r, 120));
    await new Promise((r) => setTimeout(r, 450)); if (A.current && A.current.id === id && fn) fn();
  }
  async function askAcross(ids) {
    if (!ids.length) return; L.multidoc.chosen = ids;
    await openBookThen(ids[0], () => { A.chat.open(); A.chat.state.ctx = { kind: 'multi' }; A.chat.renderCtx(); });
  }
  const TEXT = ['pdf', 'epub', 'docx', 'pptx', 'xlsx'];
  async function askWorkspace(c) { const ids = (await books()).filter((b) => (b.colls || []).includes(c) && TEXT.includes(b.type) && !b.comic && !b.locked).map((b) => b.id).slice(0, 5); if (ids.length < 2) { A.toast(T('Put at least 2 files in this workspace first.', 'Önce bu çalışma alanına en az 2 dosya koy.')); return; } return askAcross(ids); }
  hub.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]'); if (o) return A.openFromLibrary(o.dataset.open);
    const d = e.target.closest('[data-deck]'); if (d) return openBookThen(d.dataset.deck, () => L.study.open());
    const w = e.target.closest('[data-ws]'); if (w) { setTab('library'); L.library.setView(w.dataset.ws); return; }
    const wa = e.target.closest('[data-wsask]'); if (wa) return askWorkspace(wa.dataset.wsask);
    const g = e.target.closest('[data-go]'); if (!g) return; const go = g.dataset.go;
    if (go === 'add') $('btn-add').click(); else if (go === 'study') setTab('study');
    else if (go === 'multi') { const ok = await L.multidoc.pick(null); if (ok) askAcross(L.multidoc.chosen); }
    else if (go === 'newws') { const n = await L.promptSheet(T('Name of the workspace', 'Çalışma alanının adı'), '', T('Create', 'Oluştur')); if (!n) return; const c = L.library.colls(); if (!c.includes(n)) { c.push(n); A.store.set('collections', c); } A.toast(T('Workspace created. Add files to it from the ⋮ menu of a book.', 'Çalışma alanı oluşturuldu. Bir kitabın ⋮ menüsünden dosya ekle.'), 3600); home(); }
  });
  nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); });
  // a workspace bar over the shelf when a collection is selected
  L.onShelf = (all) => paintWs(all);
  function paintWs(all) {
    const bar = $('ws-bar'), v = L.library && L.library.view; if (!bar) return; const isWs = v && !['all', 'fav', 'trash'].includes(v);
    bar.classList.toggle('hidden', !isWs); if (!isWs) return; const mine = (all || []).filter((b) => !b.deleted && (b.colls || []).includes(v));
    bar.innerHTML = `<div><b>${esc(v)}</b><em>${mine.length} ${esc(T('files', 'dosya'))}</em></div><button class="sbtn" data-wsa="ask">${esc(T('Ask Efai', 'Efai’ye sor'))}</button><button class="sbtn" data-wsa="study">${esc(T('Study', 'Çalış'))}</button>`;
    bar.onclick = async (e) => { const b = e.target.closest('[data-wsa]'); if (!b) return; const ids = mine.filter((x) => TEXT.includes(x.type) && !x.comic && !x.locked).map((x) => x.id);
      if (b.dataset.wsa === 'ask') { if (ids.length < 2) { if (ids.length === 1) return openBookThen(ids[0], () => A.chat.open({ kind: 'doc' })); A.toast(T('Add files to this workspace first.', 'Önce bu çalışma alanına dosya ekle.')); return; } askAcross(ids.slice(0, 5)); }
      else { tab = 'study'; for (const x of nav.querySelectorAll('button')) x.classList.toggle('on', x.dataset.t === 'study'); $('library').classList.add('hub-on'); hub.classList.remove('hidden'); study(mine.map((x) => x.id), v); } };
  }
  const pc = A.hooks.closed; A.hooks.closed = (...a) => { if (pc) pc(...a); if (tab === 'home') home(); else if (tab === 'study') study(); };
  const ob = window.__lumenBack; window.__lumenBack = () => { if (ob && ob()) return true; if (!A.current && tab !== 'library' && $('library') && !$('library').classList.contains('hidden')) { setTab('library'); return true; } return false; };
  L.hub = { setTab, askAcross, askWorkspace, get tab() { return tab; }, home, study, efai };
  setTab('library');
})();
