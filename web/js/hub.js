/* Bottom navigation and workspaces. Since 4.0 there are five tabs: Home, Library, Efai, Create and Pejo. The notes page belongs to
 * Create and the study page to Home (each has a way back at its top); the profile is the picture at the top left.
 * A workspace is a collection seen as a project: its books, its study decks and an Efai that can answer about all of them.
 * Library stays exactly as before in its own tab. On wide screens (tablets) the bar becomes a side rail. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const hub = $('hub'), nav = $('bnav'); let tab = 'library';
  const pct = (x) => Math.round(x * 100) + '%';
  let drawn = '', known = [];   // the shelf as it was last read: a tab can be drawn at once and filled in
  const books = async () => (known = (await A.db.all()).filter((b) => !b.deleted));
  const progress = (b) => (b.count > 1 ? Math.round(100 * (b.last || 0) / (b.count - 1)) : 0);
  /** pages without a tab of their own light the tab they belong to */
  const UNDER = { notes: 'create', study: 'home', albums: 'create' };
  function lit(t) { const at = UNDER[t] || t; for (const b of nav.querySelectorAll('button')) { const on = b.dataset.t === at; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); } }
  /** the way back at the top of such a page */
  const backTo = (t) => { const p = UNDER[t]; return p ? `<button class="hb-back" data-tab="${p}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>${esc(p === 'create' ? T('Create', 'Oluştur') : T('Home', 'Ana sayfa'))}</span></button>` : ''; };
  /** 4.7: every screen has its place: Home, Library and Create lie side by side, Efai lies further in. What arrives comes a short way from there. Only opacity and
   *  position, so nothing is laid out again; the screen can be used from the first moment */
  const PLACE = { home: 0, study: 0.5, library: 1, efai: 2, create: 3, notes: 3.3, albums: 3.6, social: 4 };
  function arrive(from, to) {
    if (from === to || !hub.animate || document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const deep = to === 'efai' || from === 'efai', way = (PLACE[to] > PLACE[from] ? 1 : -1) * (document.dir === 'rtl' || document.documentElement.dir === 'rtl' ? -1 : 1);
    const at = to === 'efai' ? 'none' : deep ? 'scale(1.018)' : `translateX(${way * 18}px)`, what = to === 'library' ? ['shelf', 'lib-tools', 'lib-sugg'].map($) : to === 'efai' ? [$('ef')] : [hub];
    for (const x of what) if (x) x.animate([{ opacity: to === 'efai' ? 0 : 0.2, transform: at }, { opacity: 1, transform: 'none' }], { duration: to === 'efai' ? 260 : 210, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function setTab(t) {
    if (t === 'profile') { const pb = $('btn-profile'); if (pb) pb.click(); return; } // the profile keeps its own sheet
    if (tab === 'home' && t !== 'home') stash();
    const from = tab; tab = t; lit(t); if (t === 'home' || t === 'library') try { A.store.set('startTab', t); } catch (e) { /* ignore */ }
    $('library').classList.toggle('hub-on', t !== 'library'); hub.classList.toggle('hidden', t === 'library');
    if (L.efaiTab) { if (t === 'efai') L.efaiTab.enter(); else L.efaiTab.leave(); }
    if (L.social) { if (t === 'social') L.social.enter(); else L.social.leave(); } if (t === 'social') hub.innerHTML = '';
    if (t === 'home') home(); else if (t === 'efai') efai(); else if (t === 'study') study(); else if (t === 'create') create(); else if (t === 'notes' && L.nbhub) L.nbhub.render(); else if (t === 'albums') albums();
    if (t !== 'home') hub.scrollTop = 0; try { A.store.set('tab', t); } catch (e) { /* ignore */ } arrive(from, t);
  }
  /** 4.3: My Albums; its code comes with the first visit */
  const albumUi = () => L.pgd.need('view', 'album', 'albumtpl', 'albumui').then(() => L.pgd.albumui);
  async function albums() { if (!hub.querySelector('.ab-top')) hub.innerHTML = backTo('albums') + `<h1 class="hb-h1">${esc(T('My Albums', 'Albümlerim'))}</h1><p class="hb-note" role="status">${esc(T('Opening…', 'Açılıyor…'))}</p>`; try { await (await albumUi()).render(hub); } catch (e) { console.error(e); if (tab === 'albums') hub.innerHTML += `<p class="hb-note">${esc(T('The albums could not be opened. Please try again.', 'Albümler açılamadı. Lütfen yeniden dene.'))}</p>`; } }
  /** 4.6: the things of Home and Create are objects made in Blender (feel.js); the line drawings below stay for a page without them */
  const THING = { file: 'file', doc: 'create', scan: 'scan', nb: 'notebook', study: 'study', quick: 'quick', album: 'album', blank: 'blank', book: 'book', slides: 'slides', lesson: 'lesson', film: 'film', import: 'imp', samples: 'sample' };
  const thing = (k) => (L.ob && THING[k] ? L.ob(THING[k]) : icon(IC[k] || IC.blank));
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M12.500 11.500v6M9.500 14.500h6"/>', doc: '<path d="M12.500 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.500"/><path d="M9.500 14.500l.7-3L18 3.700l2.300 2.300-7.800 7.800z"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>', nb: '<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18M9.500 8h6M9.500 12h6"/>',
    study: '<path d="M3 9l9-4.500L21 9l-9 4.500z"/><path d="M7 11.500V16c2.500 2.300 7.500 2.300 10 0v-4.500M21 9v5"/>', quick: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', album: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.600"/><path d="M4 17l5-4 3.500 2.500L16 12l4.500 4"/>',
    blank: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>', book: '<path d="M12 6.500C9.500 4.700 6.500 4.500 3.500 5v13.500c3-.5 6-.3 8.500 1.500 2.500-1.800 5.500-2 8.500-1.500V5c-3-.5-6-.3-8.500 1.500z"/><path d="M12 6.500V20"/>', slides: '<rect x="3" y="4.500" width="18" height="12" rx="1.500"/><path d="M12 16.500V20M8.500 20h7M8 12.500l2.500-2.500 2 2 3.500-3.500"/>',
    lesson: '<path d="M4 4.500h16v11h-8L7.500 20v-4.500H4z"/><path d="M9 10l2 2 4-4"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.200v5.600l4.800-2.800zM3 9h3M3 15h3M18 9h3M18 15h3"/>', import: '<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500M5 20h14"/>',
  };
  /** the documents that can be made; the same list on the Create tab and in the + sheet */
  const KINDS = () => [['blank', T('Blank page', 'Boş sayfa'), T('Write, draw and place anything', 'Yaz, çiz, istediğini yerleştir')], ['book', T('Book', 'Kitap'), T('Text runs on from page to page', 'Metin sayfadan sayfaya akar')], ['slides', T('Slides', 'Slayt'), T('Wide pages that move', 'Hareketli, geniş sayfalar')],
    ['lesson', T('Lesson', 'Ders'), T('Questions and answers on the page', 'Sorular ve yanıtlar sayfada')], ['film', T('Moving story', 'Hareketli anlatım'), T('Scenes that play like a film', 'Film gibi oynayan sahneler')], ['import', T('From a file', 'Dosyadan'), T('Start with a file you have', 'Elindeki bir dosyayla başla')]];
  const kindIcon = (k) => thing(IC[k] ? k : 'blank');
  async function newDoc(kind) { try { await L.pgd.app.create(kind ? { kind } : {}); } catch (e) { console.error(e); A.toast(T('The document editor could not be opened. Please try again.', 'Belge düzenleyici açılamadı. Lütfen yeniden dene.'), 3600); } }
  const quickNote = () => L.nbedit.createNew({ title: T('Quick note', 'Hızlı not') + ' · ' + new Date().toLocaleDateString(), template: 'blank' });
  const typeName = (b) => (L.library && L.library.typeLabel ? L.library.typeLabel(b) : b.type.toUpperCase()), art = (b, big) => (A.coverUrl ? A.coverUrl(b, !big) : (big && b.thumbHi) || b.thumb || '');
  const card = (b) => `<button class="hb-book" data-open="${b.id}"><span class="hb-cover" style="background-image:url(${art(b)})"></span><span class="hb-meta"><b>${esc(b.title)}</b><em>${esc(typeName(b))} · ${progress(b)}%</em><i><u style="width:${progress(b)}%"></u></i></span></button>`;
  /** the book to go on with, large */
  const hero = (b) => { const pc = progress(b), on = (b.last || 0) > 0; return `<button class="hb-book hb-hero" data-open="${b.id}"><span class="hb-cover" style="background-image:url(${art(b, true)})"></span><span class="hb-meta"><em>${esc(on ? T('Continue reading', 'Okumaya devam et') : T('Ready to read', 'Okunmaya hazır'))}</em><b>${esc(b.title)}</b><em>${esc(b.count > 1 ? T('Page {0} of {1}', 'Sayfa {0} / {1}').replace('{0}', (b.last || 0) + 1).replace('{1}', b.count) : typeName(b))}</em><i><u style="width:${pc}%"></u></i><span class="hb-go">${esc(on ? T('Continue', 'Devam et') : T('Open', 'Aç'))}</span></span></button>`; };
  /** 4.5: the shelf at the top of Home (homestage.js). The strip of covers is ordinary HTML that scrolls by itself; where the phone can, the
   *  3D books are drawn in place of the flat covers and follow it. The card underneath tells about the book in the middle */
  const RAIL = 12; let shown = [], mid = 0, paint = '', mark = null, kept = null;
  const heroFor = (s) => (s.smp ? `<button class="hb-book hb-hero" data-sample="${s.smp}"><span class="hb-meta"><em>${esc(T('Sample document', 'Örnek belge'))}</em><b>${esc(s.title)}</b><em>${esc(s.about)}</em><span class="hb-go">${esc(T('Open', 'Aç'))}</span></span></button>` : hero(s.b).replace(/<span class="hb-cover".*?<\/span>/, ''));
  const start = (list) => (list.length > 1 ? 1 : 0);   // the book to go on with, with a neighbour on each side
  const stage = (list) => `<section class="hs"><div class="hs-stage"><div class="hs-rail" dir="ltr" role="group" aria-label="${esc(T('Your books', 'Kitapların'))}">${list.map((s, i) => `<button type="button" ${s.smp ? `data-sample="${s.smp}"` : `data-open="${s.id}"`} data-i="${i}" aria-label="${esc(s.title)}"><img alt="" decoding="async"${i > 2 ? ' loading="lazy"' : ''} src="${esc(s.art)}"></button>`).join('')}</div></div><div class="hs-card">${heroFor(list[start(list)])}</div></section>`;
  const railOf = () => hub.querySelector('.hs-rail'), pitchOf = (r) => (r.firstElementChild ? r.firstElementChild.offsetWidth : 1);
  /** the book in the middle has changed: its card, not more than that */
  function middle(i, quiet) { const c = hub.querySelector('.hs-card'), s = shown[i]; if (!c || !s || (i === mid && !quiet)) return; mid = i; c.innerHTML = heroFor(s); if (!quiet) { c.classList.remove('turn'); void c.offsetWidth; c.classList.add('turn'); } }
  let asked = false; const follow = () => { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; const r = railOf(); if (r) middle(Math.max(0, Math.min(shown.length - 1, Math.round(r.scrollLeft / pitchOf(r))))); }); };
  /** Home is put aside as it is, with its pictures and its place, and comes back the same */
  function stash() { if (!mark || hub.firstElementChild !== mark) return; const r = railOf(), s = hub.querySelector('.hb-smp'); kept = { top: hub.scrollTop, left: r ? r.scrollLeft : 0, smp: s ? s.scrollLeft : 0, nodes: [...hub.childNodes] }; hub.replaceChildren(); if (L.homeStage) L.homeStage.rest(); }
  function unstash() { const k = kept; kept = null; if (!k) return; hub.replaceChildren(...k.nodes); place(k); alive(); }
  const place = (k) => { const r = railOf(), s = hub.querySelector('.hb-smp'); if (r && k.left) r.scrollLeft = k.left; if (s && k.smp) s.scrollLeft = k.smp; hub.scrollTop = k.top || 0; };
  const alive = () => { const sec = hub.querySelector('.hs'); return sec && L.homeStage ? L.homeStage.mount(sec, shown) : Promise.resolve(false); };
  const act = (go, ic, name) => `<button data-${go}><i>${thing(ic)}</i><span>${esc(name)}</span></button>`;
  async function home() {
    if (kept) unstash(); else if (!mark || hub.firstElementChild !== mark) hub.scrollTop = 0;
    const all = await books(), recent = all.slice().sort((a, b) => (b.opened || 0) - (a.opened || 0)), going = recent.filter((b) => (b.last || 0) > 0 && progress(b) < 100), first = going[0] || recent[0], cont = going.filter((b) => b !== first).slice(0, 2), rest = recent.filter((b) => b !== first), row = first ? [...rest.slice(0, 1), first, ...rest.slice(1)].slice(0, RAIL).map((b) => ({ id: b.id, title: b.title, art: art(b, true), b })) : L.pgd.app.covers().map((s) => ({ id: 'smp-' + s.name, smp: s.name, title: s.title, about: s.about, art: s.art })), decks = (L.study ? await L.study.allDecks() : []).filter((d) => d.c.total > 0), due = decks.reduce((a, d) => a + d.c.due, 0);
    const ws = (L.library ? L.library.colls() : []).map((c) => ({ c, n: all.filter((b) => (b.colls || []).includes(c)).length }));
    let h = `<h1 class="hb-h1">${esc(greet())}</h1>`;
    if (!first) h += `<p class="hb-lead">${esc(T('Open a book of your own, make a document, or start with a sample.', 'Kendi kitabını aç, bir belge yap ya da bir örnekle başla.'))}</p>`;
    h += stage(row);
    h += `<div class="hb-acts" role="group" aria-label="${esc(T('Quick actions', 'Hızlı işlemler'))}">${act('go="file"', 'file', T('Open a file', 'Dosya aç'))}${act('tab="create"', 'doc', T('New document', 'Yeni belge'))}${act('go="scan"', 'scan', T('Scan', 'Tara'))}${act('tab="notes"', 'nb', T('Notebooks', 'Not defterleri'))}</div>`;
    h += `<div class="hb-smph"><h2 class="hb-h2">${esc(T('Sample documents', 'Örnek belgeler'))}</h2><button type="button" data-go="samples">${esc(T('What is inside?', 'İçinde ne var?'))}</button></div>${L.pgd.app.shelf(!all.length)}`;
    if (!all.length && L.sampleBook) h += L.sampleBook.home();
    h += `<button class="hb-due" data-go="study">${decks.length ? `<b>${due}</b>` : `<i>${thing('study')}</i>`}<span>${decks.length ? esc(due ? T('cards and questions are due for review today', 'kart ve soru bugün tekrar bekliyor') : T('Nothing to review today. Well done!', 'Bugün tekrar edilecek bir şey yok. Aferin!')) : `<strong>${esc(T('Study', 'Çalışma'))}</strong>${esc(T('Turn a book into questions and flashcards', 'Bir kitabı soru ve kartlara dönüştür'))}`}</span></button>`;
    if (cont.length) h += `<h2 class="hb-h2">${esc(T('Also reading', 'Bunlar da sürüyor'))}</h2><div class="hb-list">${cont.map(card).join('')}</div>`;
    const added = all.filter((b) => b !== first && !cont.includes(b)).sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 4);
    if (added.length) h += `<h2 class="hb-h2">${esc(T('Recently added', 'Son eklenenler'))}</h2><div class="hb-list">${added.map(card).join('')}</div>`;
    if (all.length && L.sampleBook) h += L.sampleBook.home();
    if (all.length || ws.length) h += `<h2 class="hb-h2">${esc(T('Workspaces', 'Çalışma alanları'))}</h2><div class="hb-ws">${ws.map((w) => `<button data-ws="${esc(w.c)}"><b>${esc(w.c)}</b><em>${w.n} ${esc(T('files', 'dosya'))}</em></button>`).join('')}<button data-go="newws" class="add">+ ${esc(T('New workspace', 'Yeni çalışma alanı'))}</button></div>${ws.length ? '' : `<p class="hb-note">${esc(T('A workspace groups the files of one subject: Efai can answer from all of them and your study progress is shown together.', 'Çalışma alanı bir konunun dosyalarını bir araya getirir: Efai hepsinden yanıt verebilir, çalışma ilerlemen birlikte görünür.'))}</p>`}`;
    if (tab !== 'home') return; const same = mark && hub.firstElementChild === mark;
    if (!same || paint !== h) {   // drawn anew only when something is different; the place on the page and the book in the middle stay
      const s = hub.querySelector('.hb-smp'), was = same && shown[mid] ? shown[mid].id : '', k = { top: same ? hub.scrollTop : 0, smp: same && s ? s.scrollLeft : 0 }; hub.innerHTML = paint = h; mark = hub.firstElementChild; shown = row; mid = start(row);
      const at = row.findIndex((x) => x.id === was), i = at < 0 ? mid : at, r = railOf(); r.addEventListener('scroll', follow, { passive: true }); k.left = i * pitchOf(r); place(k); if (i !== mid) middle(i, true);
    }
    await alive();
  }
  /** everything that can be made, and what was made before */
  async function create() { if (!hub.querySelector('.cr-efai')) paintCreate(known); paintCreate(await books()); }
  function paintCreate(all) {
    const mine = all.filter((b) => b.type === 'pagae').sort((a, b) => (b.modified || b.opened || 0) - (a.modified || a.opened || 0)).slice(0, 6), nbs = all.filter((b) => b.type === 'notebook').length;
    const row = (go, ic, name, sub) => `<button class="cr-row" data-${go}><i>${thing(ic)}</i><span><b>${esc(name)}</b><em>${esc(sub)}</em></span></button>`;
    let h = `<h1 class="hb-h1">${esc(T('Create', 'Oluştur'))}</h1><button class="cr-efai" data-new="efai"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#efai-mark"/></svg><span><b>${esc(T('Make it with Efai', 'Efai ile yap'))}</b><em>${esc(T('Say what you need. Efai writes and lays out the pages, you change what you like.', 'Ne istediğini söyle. Efai sayfaları yazıp düzenlesin, sen dilediğini değiştir.'))}</em></span></button>`;
    h += `<div class="cr-rows cr-album">${row('go="album"', 'album', T('My Albums', 'Albümlerim'), T('3D photo books from photos, slides or Efai', 'Fotoğraf, sunum ya da Efai ile 3D albümler'))}</div>`;
    h += `<h2 class="hb-h2">${esc(T('New document', 'Yeni belge'))}</h2><div class="cr-kinds">${KINDS().map(([k, n, d]) => `<button data-new="${k}"><i>${kindIcon(k)}</i><b>${esc(n)}</b><em>${esc(d)}</em></button>`).join('')}</div>`;
    if (mine.length) h += `<h2 class="hb-h2">${esc(T('Your documents', 'Belgelerin'))}</h2><div class="hb-list">${mine.map((b) => `<button class="hb-book" data-open="${b.id}"><span class="hb-cover" style="background-image:url(${art(b)})"></span><span class="hb-meta"><b>${esc(b.title)}</b><em>${esc(T('{0} pages', '{0} sayfa').replace('{0}', b.count || 1))} · ${esc(new Date(b.modified || b.added || Date.now()).toLocaleDateString())}</em></span></button>`).join('')}</div>`;
    h += `<h2 class="hb-h2">${esc(T('Notes and more', 'Notlar ve diğerleri'))}</h2><div class="cr-rows">${row('go="samples"', 'samples', T('Sample documents', 'Örnek belgeler'), T('See what a Pagae document can do, then change it.', 'Bir Pagae belgesinin neler yapabildiğini gör, sonra değiştir.'))}${row('tab="notes"', 'nb', T('Notebooks', 'Not defterleri'), nbs ? T('{0} notebooks, pages, tags and search', '{0} not defteri, sayfalar, etiketler ve arama').replace('{0}', nbs) : T('Typed and handwritten notes, tags and search', 'Yazılı ve elle notlar, etiketler ve arama'))}${row('go="notebook"', 'blank', T('Notebook from a template', 'Şablondan not defteri'), T('Lecture, planner, reading journal and more', 'Ders, planlayıcı, okuma günlüğü ve daha fazlası'))}${row('go="quick"', 'quick', T('Quick note', 'Hızlı not'), T('Straight to an empty page', 'Doğrudan boş bir sayfaya'))}${row('go="scan"', 'scan', T('Scan a document', 'Belge tara'), T('Use the camera to make a clean PDF.', 'Kamerayla temiz bir PDF yap.'))}${row('tab="study"', 'study', T('Study cards', 'Çalışma kartları'), T('Turn a book into questions and flashcards', 'Bir kitabı soru ve kartlara dönüştür'))}</div>`;
    if (tab === 'create' && !(hub.querySelector('.cr-efai') && drawn === h)) { hub.innerHTML = h; drawn = h; }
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
      const near = onlyIds ? [] : (await books()).filter((b) => ['pdf', 'epub', 'docx', 'pptx', 'pagae'].includes(b.type) && !b.comic && !b.locked).sort((a, b) => (b.opened || 0) - (a.opened || 0)).slice(0, 4);
      hub.innerHTML = (onlyIds ? '' : backTo('study')) + `<h1 class="hb-h1">${esc(title || T('Study', 'Çalışma'))}</h1><p class="hb-lead">${esc(T('Turn a book into questions and flashcards. Pagae brings back what you are about to forget.', 'Bir kitabı soru ve kartlara dönüştür. Pagae, unutmak üzere olduklarını yeniden karşına getirir.'))}</p>`
        + (!near.length && !onlyIds && L.sampleBook ? `<button class="btn primary" data-go="studysample">${esc(T('Try it with the sample book', 'Örnek kitapla dene'))}</button><p class="hb-note hb-mid">${esc(T('An illustrated book about black holes. It is already on your phone.', 'Kara delikler üzerine resimli bir kitap. Zaten telefonunda.'))}</p>` : '') + (near.length ? `<h2 class="hb-h2">${esc(T('Start with a book', 'Bir kitapla başla'))}</h2><div class="hb-list">${near.map((b) => card(b).replace('data-open=', 'data-deck=')).join('')}</div>` : onlyIds ? '' : `<button class="btn ${L.sampleBook ? 'ghost' : 'primary'}" data-go="file">${esc(T('Use my own file', 'Kendi dosyamı kullan'))}</button>`)
        + (near.length && L.sampleBook ? `<button class="btn ghost" data-go="studysample">${esc(T('Try it with the sample book', 'Örnek kitapla dene'))}</button>` : '');
      return;
    }
    let h = (onlyIds ? '' : backTo('study')) + `<h1 class="hb-h1">${esc(title || T('Study', 'Çalışma'))}</h1><div class="sd-stats"><div><b>${decks.length}</b><span>${esc(T('Decks', 'Deste'))}</span></div><div><b>${due}</b><span>${esc(T('Due now', 'Tekrar'))}</span></div><div><b>${tot ? pct(mast / tot) : '0%'}</b><span>${esc(T('Mastered', 'Öğrenildi'))}</span></div></div>`;
    h += decks.map((d) => `<button class="sd-deck" data-deck="${d.id}"><span>${esc(d.title)}</span><em>${d.c.total} ${esc(T('items', 'öğe'))} · ${d.c.due} ${esc(T('due', 'tekrar'))} · ${d.acc == null ? '—' : pct(d.acc)} ${esc(T('correct', 'doğru'))}</em></button>`).join('');
    if (tab === 'study' || onlyIds) hub.innerHTML = h;
  }
  /** open a book, then run fn once it is really on screen (not after a fixed delay: a slow phone or a big file takes longer) */
  /** open a book for a task (study, ask Efai) without the question how to read it */
  const quietly = async (fn) => { A.noAsk = true; try { return await fn(); } finally { A.noAsk = false; } };
  async function openBookThen(id, fn) {
    await quietly(() => A.openFromLibrary(id)); const t0 = Date.now(), ld = $('loading');
    while (Date.now() - t0 < 8000 && !(A.current && A.current.id === id && A.active() && A.active().src && (!ld || ld.classList.contains('hidden')))) await new Promise((r) => setTimeout(r, 120));
    await new Promise((r) => setTimeout(r, 450)); if (A.current && A.current.id === id && fn) fn();
  }
  async function askAcross(ids) {
    if (!ids.length) return; L.multidoc.chosen = ids;
    await openBookThen(ids[0], () => { A.chat.open(); A.chat.state.ctx = { kind: 'multi' }; A.chat.renderCtx(); });
  }
  const TEXT = ['pdf', 'epub', 'docx', 'pptx', 'xlsx', 'pagae'];
  async function askWorkspace(c) { const ids = (await books()).filter((b) => (b.colls || []).includes(c) && TEXT.includes(b.type) && !b.comic && !b.locked).map((b) => b.id).slice(0, 5); if (ids.length < 2) { A.toast(T('Put at least 2 files in this workspace first.', 'Önce bu çalışma alanına en az 2 dosya koy.')); return; } return askAcross(ids); }
  hub.addEventListener('click', async (e) => {
    if (tab === 'albums' && e.target.closest('[data-ab]')) { (await albumUi()).onClick(e); return; }
    let o = e.target.closest('[data-open],[data-sample]'); if (o) {
      const r = o.closest('.hs') && railOf(); if (r) { const under = e.detail && o.dataset.i && L.homeStage ? L.homeStage.hit(e.clientX) : -1, i = under >= 0 ? under : o.dataset.i ? +o.dataset.i : mid; if (under >= 0) o = r.children[i]; if (i !== mid) r.scrollTo({ left: i * pitchOf(r), behavior: document.documentElement.classList.contains('rm') ? 'auto' : 'smooth' }); if (L.homeStage) L.homeStage.open(i); }
      if (o.dataset.open) return A.openFromLibrary(o.dataset.open); if (hub.dataset.busy) return; hub.dataset.busy = '1'; try { await L.pgd.app.openSample(o.dataset.sample); } catch (x) { console.error(x); A.toast(T('This sample could not be opened.', 'Bu örnek açılamadı.'), 3600); } finally { delete hub.dataset.busy; } return;
    }
    const d = e.target.closest('[data-deck]'); if (d) return openBookThen(d.dataset.deck, () => L.study.open());
    const w = e.target.closest('[data-ws]'); if (w) { setTab('library'); L.library.setView(w.dataset.ws); return; }
    const wa = e.target.closest('[data-wsask]'); if (wa) return askWorkspace(wa.dataset.wsask);
    const tb = e.target.closest('[data-tab]'); if (tb) return setTab(tb.dataset.tab);
    const nd = e.target.closest('[data-new]'); if (nd) return newDoc(nd.dataset.new);
    const g = e.target.closest('[data-go]'); if (!g) return; const go = g.dataset.go;
    if (go === 'add') $('btn-add').click(); else if (go === 'file') $('picker').click(); else if (go === 'scan') $('btn-scan').click(); else if (go === 'album') setTab('albums');
    else if (go === 'notebook') L.nbhub.createSheet(); else if (go === 'quick') quickNote(); else if (go === 'sample') L.sampleBook.open(); else if (go === 'samples') L.pgd.app.samples();
    else if (go === 'studysample') { const id = await quietly(() => L.sampleBook.open()); if (id) openBookThen(id, () => L.study.open()); } else if (go === 'study') setTab('study');
    else if (go === 'multi') { const ok = await L.multidoc.pick(null); if (ok) askAcross(L.multidoc.chosen); }
    else if (go === 'newws') { const n = await L.promptSheet(T('Name of the workspace', 'Çalışma alanının adı'), '', T('Create', 'Oluştur')); if (!n) return; const c = L.library.colls(); if (!c.includes(n)) { c.push(n); A.store.set('collections', c); } A.toast(T('Workspace created. Add files to it from the ⋮ menu of a book.', 'Çalışma alanı oluşturuldu. Bir kitabın ⋮ menüsünden dosya ekle.'), 3600); home(); }
  });
  // a cover of a sample, on Home or on the empty shelf
  document.addEventListener('click', async (e) => { const b = e.target.closest('.hb-smp [data-smp]'); if (!b) return; const row = b.parentElement; if (row.dataset.busy) return; row.dataset.busy = '1'; b.classList.add('wait'); try { await L.pgd.app.openSample(b.dataset.smp); } catch (x) { console.error(x); A.toast(T('This sample could not be opened.', 'Bu örnek açılamadı.'), 3600); } finally { delete row.dataset.busy; b.classList.remove('wait'); } });
  nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t === tab && (tab === 'home' || tab === 'library')) { const s = tab === 'home' ? hub : $('shelf'); if (s.scrollTop > 40) { s.scrollTo({ top: 0, behavior: document.documentElement.classList.contains('rm') ? 'auto' : 'smooth' }); return; } } setTab(b.dataset.t); });
  // a workspace bar over the shelf when a collection is selected
  L.onShelf = (all) => paintWs(all);
  function paintWs(all) {
    const bar = $('ws-bar'), v = L.library && L.library.view; if (!bar) return; const isWs = v && !['all', 'fav', 'trash'].includes(v);
    bar.classList.toggle('hidden', !isWs); if (!isWs) return; const mine = (all || []).filter((b) => !b.deleted && (b.colls || []).includes(v));
    bar.innerHTML = `<div><b>${esc(v)}</b><em>${mine.length} ${esc(T('files', 'dosya'))}</em></div><button class="sbtn" data-wsa="ask">${esc(T('Ask Efai', 'Efai’ye sor'))}</button><button class="sbtn" data-wsa="study">${esc(T('Study', 'Çalış'))}</button>`;
    bar.onclick = async (e) => { const b = e.target.closest('[data-wsa]'); if (!b) return; const ids = mine.filter((x) => TEXT.includes(x.type) && !x.comic && !x.locked).map((x) => x.id);
      if (b.dataset.wsa === 'ask') { if (ids.length < 2) { if (ids.length === 1) return openBookThen(ids[0], () => A.chat.open({ kind: 'doc' })); A.toast(T('Add files to this workspace first.', 'Önce bu çalışma alanına dosya ekle.')); return; } askAcross(ids.slice(0, 5)); }
      else { tab = 'study'; lit('study'); $('library').classList.add('hub-on'); hub.classList.remove('hidden'); study(mine.map((x) => x.id), v); } };
  }
  const pc = A.hooks.closed; A.hooks.closed = (...a) => { if (pc) pc(...a); refresh(); };
  /** the page behind a document that was just closed, with what has changed */
  function refresh() { if (tab === 'home') home(); else if (tab === 'study') study(); else if (tab === 'create') create(); else if (tab === 'albums') albums(); }
  document.addEventListener('lumen-lang', () => { if (!A.current && ['home', 'create', 'study', 'notes', 'albums'].includes(tab)) setTab(tab); if (L.library) L.library.setView(L.library.view); });   // drawn with T(): drawn again in the new language
  const ob = window.__lumenBack; window.__lumenBack = () => { if (ob && ob()) return true; if (!A.current && tab !== 'library' && $('library') && !$('library').classList.contains('hidden')) { setTab(UNDER[tab] || 'library'); return true; } return false; };
  // searching from another tab: the shelf is where the results are
  $('lib-q').addEventListener('input', (e) => { if (tab !== 'library' && e.target.value.trim()) setTab('library'); });
  L.hub = { setTab, refresh, askAcross, askWorkspace, get tab() { return tab; }, home, study, efai, create, newDoc, quickNote, KINDS, kindIcon, backTo };
  // 4.5: with books on the shelf the app begins on Home, unless the reader left it from the library
  const wanted = A.store.get('startTab', 'home'); setTab('library'); if (wanted !== 'library') A.store.set('startTab', wanted);
  L.hub.first = wanted === 'library' ? null : (async () => {
    if (L.kv) await L.kv.ready; const all = await books(); if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    if (!all.length || tab !== 'library' || A.current || (L.onboard && L.onboard.willRun())) return; tab = 'home'; lit('home'); $('library').classList.add('hub-on'); hub.classList.remove('hidden'); await home();
  })();
})();
