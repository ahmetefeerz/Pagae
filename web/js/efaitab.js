/* Pagae 3.0 - the Efai tab: conversations with the Efai that also lives on efeerzurum.com.tr, in the same look (the black hole, the
 * starfield, the headline), laid out for a phone. Books and files can come along: only the passages a question needs are sent.
 * What the tab offered before (asking several files, a workspace) is under the plus button. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, W = L.efaiWeb, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const I = { page: 'M7 3.5h7.5L18.500 7.500v13H7zM14.500 3.500v4h4M9.800 12h5.700M9.800 15.500h5.700', nopage: 'M7 7v13.500h11.500V19M7.800 3.500h6.700L18.500 7.500v8M14.500 3.500v4h4M4 4l16.500 16.500', skip: 'M6 6l7 6-7 6zM16.500 6v12', mute: 'M5 9v6h4l5 4V5L9 9zM17 9.500l4.500 5M21.500 9.500l-4.500 5', hole: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 3.500v17M12 7.500h5.800M12 12h8.500M12 16.500h5.800', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.500l1.700 1.700M16.800 16.800l1.700 1.700M5.500 18.500l1.700-1.700M16.800 7.200l1.700-1.700', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-5 15-5 16 0', menu: 'M4 7h16M4 12h16M4 17h10', plus: 'M12 5v14M5 12h14', dots: '', send: 'M12 19V5M5 12l7-7 7 7', stop: 'M7 7h10v10H7z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', again: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6', say: 'M5 9v6h4l5 4V5L9 9zM17 9a4 4 0 0 1 0 6', flag: 'M5 21V4h11l-2 4 2 4H5', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', x: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4', down: 'M12 5v14M6 13l6 6 6-6', book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11', file: 'M7 3h7l4 4v14H7zM14 3v4h4', files: 'M8 3h10v14H8zM5 7v14h10', mic: 'M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', folder: 'M4 6h6l2 2h8v11H4z' };
  /** 4.6: a choice in a menu shows its object (feel.js); small buttons keep their line drawings */
  const THING = { file: 'doc', files: 'compare', book: 'book', trash: 'trash', search: 'search', gear: 'settings', hole: 'efai', user: 'profile', pin: 'bookmark', edit: 'create', share: 'share', folder: 'file', mic: 'mic', say: 'sound', copy: 'blank', plus: 'newchat' };
  const menuArt = (k) => (L.ob && THING[k] ? L.ob(THING[k]) : svg(k));
  const svg = (k) => (k === 'dots' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="5.500" cy="12" r="1.700"/><circle cx="12" cy="12" r="1.700"/><circle cx="18.500" cy="12" r="1.700"/></g></svg>' : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`);
  const MODES = () => [['auto', T('Automatic', 'Otomatik'), T('Fast or Thinking, chosen by the question.', 'Soruya göre Hızlı ya da Düşünerek seçilir.')], ['fast', T('Fast', 'Hızlı'), T('The quickest answers, for everyday questions.', 'Günlük sorular için en hızlı yanıt.')], ['think', T('Thinking', 'Düşünerek'), T('The larger model: analysis, code, several steps.', 'Daha büyük model; analiz, kod ve çok adımlı sorular için.')], ['creative', T('Creative', 'Yaratıcı'), T('Ideas, stories, brainstorming; a freer style.', 'Fikir, hikâye ve beyin fırtınası; daha serbest üslup.')]];
  const FOLLOW = () => [['explain', T('Explain', 'Açıkla'), T('Can you explain that in more detail?', 'Bunu daha ayrıntılı açıklar mısın?')], ['shorter', T('Shorter', 'Daha kısa'), T('Say that much more briefly.', 'Bunu çok daha kısa anlat.')], ['example', T('Give an example', 'Örnek ver'), T('Can you give a realistic example of that?', 'Buna gerçekçi bir örnek verir misin?')]];
  const STARTERS = () => [T('How do black holes form? Tell me briefly.', 'Kara delikler nasıl oluşur? Kısaca anlat.'), T('Make a 25-minute study plan to help me focus today.', 'Bugün odaklanmak için 25 dakikalık bir çalışma planı yap.'), T('How can I remember more of what I read?', 'Okuduklarımı daha iyi nasıl hatırlarım?')];
  const CONN = () => ({ checking: T('Checking…', 'Kontrol ediliyor…'), connected: T('Connected', 'Bağlı'), limited: T('Limited', 'Kısıtlı'), not_configured: T('Not available', 'Kullanılamıyor'), unreachable: T('No connection', 'Bağlantı yok') });
  const st = { conv: null, mode: A.store.get('efTabMode', 'auto'), conn: 'checking', busy: null, doc: null, live: '', edit: -1, err: null, on: false, checkedAt: 0, speaking: '' };
  let el = null, sk = null;

  function build() {
    el = document.createElement('section'); el.id = 'ef'; el.className = 'ef hidden'; el.setAttribute('aria-label', 'EFAI');
    el.innerHTML = `<div class="ef-sky" aria-hidden="true"><canvas id="ef-bh"></canvas></div>
<header class="ef-bar"><button class="ef-ic" data-x="side" aria-label="${esc(T('Conversations', 'Sohbetler'))}">${svg('menu')}</button><div class="ef-id"><b>EFAI</b><span class="ef-conn" role="status"><i></i><span></span></span></div>
<button class="ef-mode" data-x="mode" aria-haspopup="menu"><i></i><span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button><button class="ef-ic" data-x="more" aria-haspopup="menu" aria-label="${esc(T('More', 'Diğer'))}">${svg('dots')}</button></header>
<button class="ef-ic ef-look" data-x="looks" aria-label="${esc(T('The black hole', 'Kara delik') + ': ' + T('Theme and quality', 'Tema ve kalite'))}">${svg('hole')}</button><button class="ef-ic ef-look ef-snd" data-x="sound"></button><button class="ef-ic ef-look ef-pg" data-x="pages"></button>
<button type="button" class="ef-skip" data-x="skip">${svg('skip')}${esc(T('Skip', 'Atla'))}</button>
<button class="ef-door-sp" data-x="space">${svg('hole')}${esc(T('Explore SPACE', 'SPACE’i keşfet'))}</button><div class="ef-log" id="ef-log" role="log" aria-label="${esc(T('Conversation', 'Sohbet'))}"></div><button class="ef-jump hidden" data-x="down" aria-label="${esc(T('To the end', 'En alta in'))}">${svg('down')}</button>
<form class="ef-form" id="ef-form"><div class="ef-att hidden" id="ef-att"></div><div class="ef-row"><button type="button" class="ef-ic" data-x="add" aria-haspopup="menu" aria-label="${esc(T('Add a book or a file', 'Kitap ya da dosya ekle'))}">${svg('plus')}</button><textarea id="ef-in" rows="1" maxlength="7500" enterkeyhint="send" placeholder="${esc(T('Write to EFAI…', 'EFAI’ye yaz…'))}" aria-label="${esc(T('Your message', 'Mesajın'))}"></textarea><button type="button" class="ef-ic ef-mic hidden" data-x="mic" aria-label="${esc(T('Speak', 'Konuş'))}">${svg('mic')}</button><button class="ef-send" id="ef-send" aria-label="${esc(T('Send', 'Gönder'))}">${svg('send')}</button></div>
<p class="ef-foot"></p></form>
<div class="ef-scrim hidden" data-x="close"></div><aside class="ef-side" id="ef-side" aria-label="${esc(T('Conversations', 'Sohbetler'))}" inert></aside><div class="ef-menu hidden" id="ef-menu" role="menu"></div><input type="file" id="ef-file" class="hidden" accept=".pdf,.epub,.docx,.xlsx,.pptx,.txt,.md,.csv,.json,.html,application/pdf,application/epub+zip,text/*">`;
    $('library').appendChild(el); if (window.LumenNative && (window.LumenNative.voiceStart || window.LumenNative.voiceAsk)) el.querySelector('.ef-mic').classList.remove('hidden');
    el.addEventListener('click', onClick); $('ef-form').addEventListener('submit', (e) => { e.preventDefault(); if (st.busy) stop(); else send($('ef-in').value); });
    const ta = $('ef-in'); ta.addEventListener('input', () => { if (L.efaiVoice.on) L.efaiVoice.stop(); grow(); feel('type'); }); ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!st.busy) send(ta.value); } });
    ta.addEventListener('focus', () => { kb.base = Math.max(kb.base, innerHeight); }); addEventListener('resize', onResize); $('ef-log').addEventListener('scroll', jump, { passive: true });
    $('ef-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) attachFile(f); });
  }
  const grow = () => { const ta = $('ef-in'); ta.style.height = 'auto'; ta.style.height = Math.min(132, ta.scrollHeight) + 'px'; $('ef-send').classList.toggle('ready', !!ta.value.trim() || !!st.busy); };
  // the keyboard takes the bottom of the screen: the tab bar gives way so the text box sits right above it
  const kb = { base: 0, t: 0 };
  function onResize() { if (!st.on) return; if (document.activeElement !== $('ef-in')) kb.base = innerHeight; document.body.classList.toggle('ef-kb', innerHeight < kb.base * 0.8); clearTimeout(kb.t); kb.t = setTimeout(sky, 260); if (atEnd) toEnd(); }

  // ---- the black hole ------------------------------------------------------------------------------------------------
  /** the scene, its camera and its quality: efaisky.js */
  let asked = 0; const talking = () => !!(st.conv && st.conv.messages.length), kbOn = () => document.body.classList.contains('ef-kb');
  function sky() { if (!st.on) return; if (!sk) { sk = new L.efaiSky.Sky($('ef-bh'), el, { visible: () => st.on && !A.current && !(L.efaiObserve && L.efaiObserve.on), talk: talking, space: () => L.efaiSpaceUi && L.efaiSpaceUi.space() }); sk.touch($('ef-log')); if (papers() && !L.efaiSky.calm() && !talking() && !st.doc && (!A.store.get(TOLD, 0) || L.efaiSky.wset.tale)) tale(); } if (kbOn() && sk.tale.opening) sk.skip(); sk.fit(kbOn()); }
  function run() { if (sk) sk.state(st.busy && !st.live, st.busy && st.live); }
  /** typing, a new part of the answer, the end of it: what the hole answers to */
  function feel(what, n) { if (sk && st.on) sk.feel(what, n); }
  /** 4.7: what really happens in the talk, told to the one world (efworld.js) that the scene, the camera and the sound listen to */
  const tell = (e, d) => L.efaiSky.world.emit(e, d);
  const whole = (c, o) => tell('CONVERSATION_CHANGED', Object.assign({ id: c ? c.id : '', answers: c ? c.messages.filter((m) => m.role === 'assistant').length : 0 }, o));
  /** the two themes and the quality, from the menu or the round button in the sky */
  function looks() { closeMenus(); const m = $('ef-menu'); m.innerHTML = `<p>${esc(T('The black hole', 'Kara delik'))}</p><div class="efp"></div>`; L.efaiSky.picker(m.querySelector('.efp')); m.classList.remove('hidden'); el.querySelector('.ef-scrim').classList.remove('hidden'); const f = m.querySelector('[aria-checked=true]'); if (f) f.focus({ preventScroll: true }); }

  // ---- pages or none, and the first opening ------------------------------------------------------------------------------
  /** the switch for the book and the pages: one tap, here, in SPACE, in the menu and in the settings, always the same one */
  const papers = () => L.efaiSky.wset.paper !== false;
  function pgLook() { const b = el && el.querySelector('.ef-pg'); if (!b) return; const on = papers(); b.innerHTML = svg(on ? 'page' : 'nopage'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', T('Book pages', 'Kitap sayfaları')); }
  function pages(v) { L.efaiSky.setWorld('paper', v === undefined ? !papers() : v); A.toast(papers() ? T('Pages are back', 'Sayfalar geri geldi') : T('Efai without pages', 'Efai artık sayfasız'), 1500); }
  document.addEventListener('efai-pages', pgLook);
  /** the first time Efai is opened (or when it is asked for again) a book is read, and the hole draws its pages in. The words of the page wait for it; the text box
   *  does not: writing, "Skip" and the back key end it at once */
  const TOLD = 'efaiTold'; let lit = 0;
  const mayTell = () => st.on && !!sk && !sk.failed && papers() && !L.efaiSky.calm() && !talking() && !st.busy && !st.doc && !kbOn() && !A.current && !document.hidden && !(L.efaiSpaceUi && L.efaiSpaceUi.on) && !document.querySelector('.sheet:not(.hidden)') && !el.classList.contains('talk');
  function stage(what) { clearTimeout(lit); el.classList.toggle('ef-tale', what === 'on' || what === 'wait'); el.classList.toggle('ef-dark', what === 'wait'); if (what === 'wait') lit = setTimeout(() => stage('off'), 7000); if (what === 'off' && st.hint) { st.hint = false; hint(); } }
  function tale() { const go = () => { if (!mayTell() || !sk.opening()) { stage('off'); return; } if (!A.store.get(TOLD, 0)) { A.store.set(TOLD, 1); st.hint = true; } }; sk.ontale = stage; stage('wait'); sk.withPages(go); }
  /** once, after the first opening: where the pages can be switched off */
  function hint() { const b = el.querySelector('.ef-pg'); if (!b || talking()) return; const n = document.createElement('p'); n.className = 'ef-hint'; n.setAttribute('role', 'status'); n.textContent = T('Pages on or off with one tap', 'Sayfaları tek dokunuşla aç, kapat'); b.after(n); setTimeout(() => n.remove(), 6500); }
  /** plays it again: from the settings, from anywhere */
  L.efaiTale = () => { for (const s of document.querySelectorAll('.sheet:not(.hidden)')) s.classList.add('hidden'); if (!papers()) L.efaiSky.setWorld('paper', true); if (L.efaiSpaceUi && L.efaiSpaceUi.on) L.efaiSpaceUi.close(); if (!st.on) L.hub.setTab('efai'); closeMenus(); if (talking()) fresh(); setTimeout(() => { if (sk) tale(); }, 420); };

  // ---- showing -------------------------------------------------------------------------------------------------------
  /** the system bars above and below the page: the colour of the scene here, the app's own colour everywhere else */
  function bars() { const N = window.LumenNative; if (!N || !N.setBarColor) return; const cs = getComputedStyle(document.documentElement), m = document.querySelector('meta[name=theme-color]'); try { if (st.on) N.setBarColor(cs.getPropertyValue('--e-solid').trim(), false); else if (m) N.setBarColor(m.content, document.documentElement.classList.contains('light-ui')); } catch (e) { /* older app */ } }
  function enter() { setTimeout(foot, 0);
    if (!el) build(); if (!st.on) tell('PLACE_CHANGED', { place: 'efai' }); st.on = true; kb.base = innerHeight; sndLook(); pgLook(); el.classList.remove('hidden'); document.body.classList.add('ef-on'); bars(); render(); if (sk) sk.show(true); else requestAnimationFrame(sky);
    if (Date.now() - st.checkedAt > 60000 || st.conn !== 'connected') check();
  }
  function leave() { if (!st.on) return; if (sk && sk.tale.opening) sk.skip(); stage('off'); if (L.efaiSpaceUi) L.efaiSpaceUi.close(); L.efaiFilm.close(); st.on = false; L.efaiVoice.stop(); if (st.speaking !== '') quiet(); closeMenus(); el.classList.add('hidden'); document.body.classList.remove('ef-on', 'ef-kb'); bars(); if (sk) sk.show(false); }
  async function check() { st.conn = 'checking'; bar(); st.conn = await W.status(); st.checkedAt = Date.now(); bar(); }
  function bar() { if (!el) return; const c = el.querySelector('.ef-conn'); c.dataset.s = st.conn; c.querySelector('span').textContent = CONN()[st.conn] + (st.conv && st.conv.title ? ' · ' + st.conv.title : ''); const m = MODES().find((x) => x[0] === st.mode) || MODES()[0]; el.querySelector('.ef-mode span').textContent = m[1]; el.querySelector('.ef-mode').dataset.m = m[0]; el.querySelector('.ef-mode').setAttribute('aria-label', T('Answer mode', 'Yanıt modu') + ': ' + m[1]); }
  const md = (t) => '<div class="md">' + L.efaimd.render(L.efaiSpaceUi ? L.efaiSpaceUi.clean(t) : t) + '</div>';
  /** SPACE: the same hole, to explore (efspaceui.js) */
  function space(o) { closeMenus(); if (sk && sk.tale.opening) sk.skip(); L.efaiSpaceUi.open({ el, sky: sk, send, pages, shown: () => { render(); }, busy: () => !!st.busy }, o); }
  const act = (k, x, label, i) => `<button data-x="${x}" data-i="${i}" aria-label="${esc(label)}" title="${esc(label)}">${svg(k)}</button>`;
  function message(m, i, last) {
    if (m.role === 'user') return `<article class="ef-msg me" aria-label="${esc(T('You', 'Sen'))}">${m.files ? `<p class="ef-chip">${svg('book')}<span>${esc(m.files)}</span></p>` : ''}<div class="ef-t">${esc(m.content)}</div><div class="ef-acts">${act('copy', 'copy', T('Copy', 'Kopyala'), i)}${st.busy ? '' : act('edit', 'edit', T('Edit and send again', 'Düzenle ve yeniden gönder'), i)}</div></article>`;
    return `<article class="ef-msg ai" aria-label="EFAI"><p class="ef-who">EFAI${m.mode ? '<span>' + esc(m.mode) + '</span>' : ''}</p>${md(m.content)}${m.cut ? `<p class="ef-note">${esc(T('Stopped here.', 'Burada durduruldu.'))}</p>` : ''}<div class="ef-acts">${act('copy', 'copy', T('Copy', 'Kopyala'), i)}${act('share', 'share', T('Share', 'Paylaş'), i)}${L.tts ? act(st.speaking === String(i) ? 'stop' : 'say', 'say', T('Read aloud', 'Sesli oku'), i) : ''}${last && !st.busy ? act('again', 'again', T('Answer again', 'Yeniden üret'), i) : ''}${act('flag', 'flag', T('Report', 'Bildir'), i)}</div></article>`;
  }
  /** the first screen shows as many suggestions as there is room for, so that the two book doors under them are on the screen (3.1) */
  function fit() { const box = $('ef-log'), ul = box.querySelector('ul'); if (!box.clientHeight || !ul) return; for (const li of ul.children) li.hidden = false; for (let k = ul.children.length - 1; k > 0 && box.scrollHeight > box.clientHeight + 2; k--) ul.children[k].hidden = true; }
  addEventListener('resize', () => { if (el && st.on && el.querySelector('.ef-hello')) fit(); });
  function render() {
    if (!el) return; bar(); const c = st.conv, talk = !!(c && c.messages.length); el.classList.toggle('talk', talk); let h = '';
    if (!talk) h = `<div class="ef-hello"><h1>${esc(T('Drop a question into the black hole.', 'Kara deliğe bir soru bırak.'))}</h1><p>${esc(T('Write, or add a book; the answer flows in as it is written.', 'Yaz ya da bir kitap ekle; yanıt akarak gelir.'))}</p><ul>${(L.efaiSpaceUi && L.efaiSpaceUi.on ? L.efaiSpaceUi.starters() : STARTERS()).map((s) => `<li><button data-x="start">${esc(s)}</button></li>`).join('')}</ul><div class="ef-doors"><button data-x="add">${menuArt('book')}${esc(T('Ask a book', 'Kitaba sor'))}</button><button data-x="multi">${menuArt('files')}${esc(T('Compare several books', 'Birden çok kitabı karşılaştır'))}</button></div></div>`;
    else {
      h = c.messages.map((m, i) => message(m, i, i === c.messages.length - 1)).join('');
      if (st.busy) h += `<article class="ef-msg ai live" id="ef-live" aria-busy="true"><p class="ef-who">EFAI</p><div class="ef-think"><i></i><i></i><i></i><span>${esc(st.note || T('Thinking…', 'Düşünüyor…'))}</span></div></article>`;
      else if (st.err) h += `<div class="ef-err" role="alert"><p>${esc(st.err.message)}</p><button data-x="retry">${esc(T('Try again', 'Tekrar dene'))}</button></div>`;
      else if (c.messages[c.messages.length - 1].role !== 'user') h += `<div class="ef-follow">${FOLLOW().map(([k, l]) => `<button data-x="follow" data-k="${k}">${esc(l)}</button>`).join('')}</div>`;
      else h += `<div class="ef-follow"><button data-x="retry">${esc(T('Try again', 'Tekrar dene'))}</button></div>`;
    }
    $('ef-log').innerHTML = h; if (!talk) fit(); att(); const s = $('ef-send'); s.innerHTML = svg(st.busy ? 'stop' : 'send'); s.setAttribute('aria-label', st.busy ? T('Stop', 'Durdur') : T('Send', 'Gönder')); s.classList.toggle('stop', !!st.busy); grow(); if (talk) toEnd(); run();
  }
  function att() { const b = $('ef-att'), d = st.doc; if (st.edit >= 0) { b.classList.remove('hidden'); b.innerHTML = `${svg('edit')}<span><b>${esc(T('Editing your message', 'Mesajını düzenliyorsun'))}</b><em>${esc(T('Sending it replaces the messages after it.', 'Gönderince sonrasındaki mesajların yerini alır.'))}</em></span><button type="button" class="ef-ic" data-x="unedit" aria-label="${esc(T('Cancel', 'Vazgeç'))}">${svg('x')}</button>`; return; } b.classList.toggle('hidden', !d); if (d) b.innerHTML = `${svg(d.book ? 'book' : 'file')}<span><b>${esc(d.name)}</b><em>${esc(d.loading ? d.loading : T('Only the passages your question needs are sent.', 'Yalnızca sorunun gerektirdiği bölümler gönderilir.'))}</em></span><button type="button" class="ef-ic" data-x="undoc" aria-label="${esc(T('Remove', 'Kaldır'))}">${svg('x')}</button>`; }
  let atEnd = true; const toEnd = () => { const l = $('ef-log'); l.scrollTop = l.scrollHeight; atEnd = true; jump(); };
  function jump() { const l = $('ef-log'), far = l.scrollHeight - l.scrollTop - l.clientHeight; atEnd = far < 60; el.querySelector('.ef-jump').classList.toggle('hidden', far < 240 || !el.classList.contains('talk')); }
  let liveAt = 0, liveT = 0;
  function live() { const f = () => { liveT = 0; liveAt = performance.now(); const b = $('ef-live'); if (!b || !st.live) return; const keep = atEnd; let d = b.querySelector(':scope > .md'); if (!d) { b.innerHTML = '<p class="ef-who">EFAI</p><div class="md"></div>'; d = b.lastElementChild; } L.efaimd.into(d, L.efaiSpaceUi ? L.efaiSpaceUi.clean(st.live) : st.live); if (keep) toEnd(); }; if (!liveT) liveT = setTimeout(f, Math.max(0, 70 - (performance.now() - liveAt))); }

  // ---- asking --------------------------------------------------------------------------------------------------------
  const persist = () => { const c = st.conv; if (!c) return; c.updated = Date.now(); if (!W.convs.put(c)) A.toast(T('Could not save: storage is full.', 'Kaydedilemedi: depolama dolu.')); };
  async function send(text, o = {}) {
    text = String(text || '').trim(); if (!text || st.busy) return; if (st.doc && st.doc.loading) { A.toast(T('The book is still being read…', 'Kitap hâlâ okunuyor…')); return; }
    const c = st.conv || (st.conv = W.convs.fresh()); if (st.edit >= 0) { c.messages = c.messages.slice(0, st.edit); st.edit = -1; } $('ef-in').value = ''; $('ef-in').blur();
    const m = { role: 'user', content: text, at: Date.now() }; if (st.doc && (!c.doc || c.doc.key !== st.doc.key)) m.files = st.doc.name; if (o.task) m.task = o.task; c.messages.push(m); if (!c.title) c.title = W.convs.title(text);
    if (st.doc) { c.doc = { key: st.doc.key, name: st.doc.name, book: st.doc.book || null }; if (st.doc.pages && !st.doc.book) L.kv.big.put('efdoc.' + c.id, { p: st.doc.pages }); }
    persist(); await answer();
  }
  async function answer() {
    const c = st.conv, q = c.messages[c.messages.length - 1]; if (!c || st.busy || !q || q.role !== 'user') return;
    const ac = st.busy = new AbortController(), mode = st.mode; st.err = null; st.live = ''; st.note = ''; const id = ++asked; whole(c, { look: false }); tell('USER_MESSAGE_SUBMITTED', { id, kind: L.EfaiWorld.kind(q.content, { doc: !!c.doc, voice: st.spoken }) }); st.spoken = false; render();
    const mine = () => st.busy === ac;
    try {
      let doc = null; if (c.doc) { const d = await docOf(c); if (d && d.pages) { tell('AI_TOOL_ACTIVITY', { id, name: 'document' }); st.note = T('Looking through the book…', 'Kitapta aranıyor…'); const n = $('ef-live'); if (n) n.querySelector('span').textContent = st.note; doc = { name: d.name, text: passages(d, c.messages) }; } }
      if (ac.signal.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      const msgs = c.messages.map((m) => ({ role: m.role, content: m.content })); if (mode === 'creative') msgs[msgs.length - 1].content = '[' + 'Creative mode: original, vivid and bold ideas; offer a few different options when that helps.' + ']\n\n' + q.content; const U = L.efaiSpaceUi, tip = U && U.hint(); if (tip) msgs[msgs.length - 1].content = tip + '\n\n' + msgs[msgs.length - 1].content; let shown = false;
      const lang = A.efaiCfg().lang, tier = W.tierFor(mode, q.content);
      const r = await W.chat({ messages: msgs, tier, task: q.task || 'chat', language: lang === 'ui' ? L.i18n.code() : lang, attachment: doc && doc.text ? doc : null, signal: ac.signal, onText: (t) => { const first = !st.live; st.live = t; if (first) { tell('AI_FIRST_TOKEN_RECEIVED', { id }); run(); } if (U && !shown && t.length > 24) { shown = true; if (st.conv === c) U.guide(t, q.content); } feel('part', t.length); if (st.conv === c) live(); } });
      if (U && !shown && st.conv === c) U.guide(r.text, q.content); if (U) r.text = U.clean(r.text);
      c.messages.push({ role: 'assistant', content: r.text, at: Date.now(), mode: doc || tier === 'fast' ? T('Fast', 'Hızlı') : T('Thinking', 'Düşünerek') }); st.conn = 'connected'; st.checkedAt = Date.now(); tell('AI_RESPONSE_COMPLETED', { id }); if (st.conv === c) whole(c, { look: false }); if (L.efaiSky.wset.autoRead && st.on && !A.current && !document.hidden && st.conv === c) { const i = c.messages.length - 1; setTimeout(() => { if (st.on && st.conv === c && !st.busy && c.messages.length === i + 1) read(i); }, 700); }
      if (!st.on || A.current) A.toast(T('Efai has answered. You will find it in the Efai tab.', 'Efai yanıtladı. Yanıtı Efai sekmesinde bulabilirsin.'), 3600);
    } catch (e) {
      const part = L.efaiSpaceUi ? L.efaiSpaceUi.clean(e.partial || st.live) : e.partial || st.live;
      if (part) c.messages.push({ role: 'assistant', content: part, at: Date.now(), cut: true });
      if (e.name === 'AbortError' || part) tell('AI_RESPONSE_INTERRUPTED', { id, why: e.name === 'AbortError' ? 'cancel' : 'cut' }); else tell('AI_ERROR', { id, why: e.offline ? 'network' : 'model' });
      if (e.name !== 'AbortError') { st.err = part ? null : e; if (e.offline) st.conn = 'unreachable'; if (part) A.toast(e.message); }
    } finally { const m = mine(), wrote = m && !!st.live; if (m) { st.busy = null; st.live = ''; st.note = ''; } save(c); render(); if (wrote) feel('done'); }
  }
  /** the conversation that was answered may no longer be the one on screen */
  function save(c) { if (c === st.conv) return persist(); if (W.convs.get(c.id)) { c.updated = Date.now(); W.convs.put(c); } }
  function stop() { if (st.busy) st.busy.abort(); }

  // ---- books and files -----------------------------------------------------------------------------------------------
  /** the parts of the document this question needs: the whole of a short one, else the best passages plus an outline */
  function passages(d, messages) {
    const cap = W.LIMIT.attachment, all = d.pages.map((t, i) => [i, String(t || '').replace(/\s+/g, ' ').trim()]).filter((x) => x[1]), lab = (i, t) => `[p.${i + 1}] ${t}`, sum = all.reduce((s, x) => s + x[1].length + 9, 0);
    if (sum <= cap) return all.map(([i, t]) => lab(i, t)).join('\n\n');
    if (!d.idx) { d.idx = new L.Efai.DocIndex(); all.forEach(([i, t]) => d.idx.addPage(i, t)); d.idx.finish(); }
    const qs = messages.filter((m) => m.role === 'user').slice(-2).map((m) => m.content).join(' '), pm = /(?:page|p\.|sayfa|s\.)\s*(\d{1,4})|(\d{1,4})\s*\.?\s*(?:sayfa|page)/iu.exec(qs), parts = new Map(); let used = 0;
    const add = (i, t) => { if (used + t.length > cap - 200) return; const o = parts.get(i) || []; if (o.some((x) => x.includes(t.slice(0, 60)))) return; o.push(t); parts.set(i, o); used += t.length + 10; };
    if (pm) { const n = +(pm[1] || pm[2]) - 1, t = all.find((x) => x[0] === n); if (t) add(n, t[1].slice(0, 9000)); }
    for (const h of d.idx.search(qs, 14)) add(h.page, h.text); for (const s of d.idx.spread(Math.max(2000, cap - used - 1500))) add(s.page, s.text);
    return [...parts.entries()].sort((a, b) => a[0] - b[0]).map(([i, t]) => lab(i, t.join(' … '))).join('\n\n');
  }
  async function docOf(c) {
    if (st.doc && st.doc.key === c.doc.key && st.doc.pages) return st.doc;
    if (c.doc.book) { const rec = await A.db.get(c.doc.book); if (rec && !rec.locked) { const d = { key: c.doc.key, name: c.doc.name, book: c.doc.book, pages: await L.multidoc.pagesOf(rec, () => {}) }; if (st.conv === c) st.doc = d; return d; } return null; }
    const b = await L.kv.big.get('efdoc.' + c.id); if (!b || !b.p) return null; const d = { key: c.doc.key, name: c.doc.name, pages: b.p }; if (st.conv === c) st.doc = d; return d;
  }
  async function attachBook(id) {
    const rec = await A.db.get(id); if (!rec) return; const d = st.doc = { key: 'b:' + id, name: rec.title, book: id, loading: T('Reading the book…', 'Kitap okunuyor…') }; att();
    try { d.pages = await L.multidoc.pagesOf(rec, (i, n) => { d.loading = T('Reading page', 'Okunan sayfa') + ' ' + (i + 1) + ' / ' + n; if (st.doc === d) att(); }); if (!d.pages.some((t) => t && t.trim())) throw new Error(T('This book has no readable text (it may be scanned images), so I cannot answer from it.', 'Bu kitapta okunabilir metin yok (taranmış resimler olabilir), bu yüzden ondan yanıt veremem.')); d.loading = ''; if (st.doc === d) att(); }
    catch (e) { if (st.doc === d) { st.doc = null; att(); } A.toast(e.message || String(e), 4200); }
  }
  async function attachFile(f) {
    const d = st.doc = { key: 'f:' + f.name + f.size, name: f.name, loading: T('Reading the file…', 'Dosya okunuyor…') }; att();
    try {
      if (f.size > 60e6) throw new Error(T('This file is too large.', 'Bu dosya çok büyük.'));
      if (/\.(txt|md|markdown|csv|json|html?|log|xml|py|js|kt|java|c|cpp|sql)$/i.test(f.name) || /^text\//.test(f.type)) { let t = await f.text(); if (/\.html?$/i.test(f.name)) t = new DOMParser().parseFromString(t, 'text/html').body.textContent; d.pages = t.match(/[\s\S]{1,3000}/g) || []; }
      else { const src = await L.openBook(f, f.name); d.pages = []; try { for (let i = 0; i < src.count; i++) { d.pages.push(await src.text(i).catch(() => '')); if (i % 10 === 0 && st.doc === d) { d.loading = T('Reading page', 'Okunan sayfa') + ' ' + (i + 1) + ' / ' + src.count; att(); } } } finally { const x = src.close || src.destroy; if (x) try { x.call(src); } catch (e) { /* closed */ } } }
      if (!d.pages.some((t) => t && t.trim())) throw new Error(T('There is no readable text in this file.', 'Bu dosyada okunabilir metin yok.')); d.loading = ''; if (st.doc === d) att();
    } catch (e) { if (st.doc === d) { st.doc = null; att(); } A.toast(e.message || String(e), 4200); }
  }

  // ---- menus and the list of conversations ---------------------------------------------------------------------------
  function closeMenus() { if (!el) return false; const side = $('ef-side').classList.contains('open'), was = side || !$('ef-menu').classList.contains('hidden'); $('ef-side').classList.remove('open'); $('ef-side').inert = true; $('ef-menu').classList.add('hidden'); el.querySelector('.ef-scrim').classList.add('hidden'); return was; }
  let menuDo = null;
  function menu(items, title) {
    closeMenus(); const m = $('ef-menu'); m.innerHTML = (title ? `<p>${esc(title)}</p>` : '') + items.map(([k, label, sub, icon, on], i) => (k === null ? '<hr>' : `<button role="${on === undefined ? 'menuitem' : 'menuitemradio'}"${on === undefined ? '' : ` aria-checked="${!!on}"`} data-x="pick" data-n="${i}" class="${on ? 'on' : ''}${icon === 'trash' ? ' bad' : ''}">${icon ? menuArt(icon) : '<i></i>'}<span><b>${esc(label)}</b>${sub ? '<em>' + esc(sub) + '</em>' : ''}</span></button>`)).join('');
    m.classList.remove('hidden'); el.querySelector('.ef-scrim').classList.remove('hidden'); return new Promise((res) => { menuDo = (i) => { closeMenus(); res(items[i] ? items[i][0] : null); }; });
  }
  const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24), c = L.i18n.code(); try { const f = new Intl.RelativeTimeFormat(c, { numeric: 'auto', style: 'short' }); return m < 60 ? f.format(-m, 'minute') : h < 24 ? f.format(-h, 'hour') : d < 7 ? f.format(-d, 'day') : new Date(t).toLocaleDateString(c, { day: 'numeric', month: 'short' }); } catch (e) { return new Date(t).toLocaleDateString(); } };
  /** conversations held inside books appear here too */
  async function bookChats() { const out = []; for (const b of await A.db.all()) { if (b.deleted) continue; let h = []; try { h = JSON.parse(L.kv.getItem('lumen.chat.' + b.id) || '[]'); } catch (e) { /* damaged */ } if (h.length) out.push({ id: b.id, title: b.title, n: h.length, h }); } return out; }
  async function side(q = '') {
    const s = $('ef-side'), list = W.convs.list(q), f = L.Efai.fold(q), books = (await bookChats()).filter((b) => !f || L.Efai.fold(b.title).includes(f)), row = (c) => `<li><button class="ef-item${st.conv && st.conv.id === c.id ? ' on' : ''}" data-x="open" data-id="${c.id}"><b>${c.pinned ? svg('pin') : ''}${esc(c.title || T('Conversation', 'Sohbet'))}</b><em>${esc(ago(c.updated))}${c.doc ? ' · ' + esc(c.doc.name) : ''}</em></button><button class="ef-ic" data-x="cmenu" data-id="${c.id}" aria-label="${esc(T('Options', 'Seçenekler'))}">${svg('dots')}</button></li>`;
    const body = (list.length ? `<ul>${list.map(row).join('')}</ul>` : `<p class="ef-none">${esc(q ? T('No conversation matches.', 'Eşleşen sohbet yok.') : T('No conversations yet. Ask your first question; it will appear here.', 'Henüz sohbet yok. İlk sorunu sor, burada görünsün.'))}</p>`) + (books.length ? `<h3>${esc(T('Asked inside books', 'Kitapların içinde sorulanlar'))}</h3><ul>${books.map((b) => `<li><button class="ef-item" data-x="bookchat" data-id="${b.id}"><b>${svg('book')}${esc(b.title)}</b><em>${b.n} ${esc(T('messages', 'mesaj'))}</em></button></li>`).join('')}</ul>` : '');
    if (s.classList.contains('open')) { s.querySelector('.ef-lists').innerHTML = body; return; }
    closeMenus(); s.innerHTML = `<div class="ef-side-top"><button class="ef-new" data-x="new">${svg('plus')}${esc(T('New conversation', 'Yeni sohbet'))}</button><button class="ef-ic" data-x="close" aria-label="${esc(T('Close', 'Kapat'))}">${svg('x')}</button></div><label class="ef-find">${svg('search')}<input type="search" id="ef-q" placeholder="${esc(T('Search conversations', 'Sohbetlerde ara'))}" aria-label="${esc(T('Search conversations', 'Sohbetlerde ara'))}"></label><div class="ef-lists">${body}</div>`;
    s.inert = false; s.classList.add('open'); el.querySelector('.ef-scrim').classList.remove('hidden'); let t = 0; $('ef-q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => side(e.target.value), 140); };
  }
  function open(id) { const c = W.convs.get(id); if (!c) return; if (st.busy) { tell('AI_RESPONSE_INTERRUPTED', { why: 'cancel' }); stop(); } st.busy = null; st.live = ''; st.conv = c; st.edit = -1; st.err = null; st.doc = c.doc ? { key: c.doc.key, name: c.doc.name, book: c.doc.book } : null; closeMenus(); whole(c); render(); if (c.doc) docOf(c); }
  function fresh() { if (st.busy) { tell('AI_RESPONSE_INTERRUPTED', { why: 'cancel' }); stop(); } st.busy = null; st.live = ''; st.conv = null; st.edit = -1; st.err = null; st.doc = null; closeMenus(); whole(null, { fresh: true }); render(); }
  /** a conversation from inside a book goes on here, with the book at hand */
  async function fromBook(id) {
    const b = (await bookChats()).find((x) => x.id === id); if (!b) return false; const old = W.convs.all().find((c) => c.from === id && c.n === b.n); if (old) { open(old.id); return true; }
    const rec = await A.db.get(id), c = W.convs.fresh(); c.title = b.title; c.from = id; c.n = b.n; if (rec && !rec.comic && !rec.locked) c.doc = { key: 'b:' + id, name: b.title, book: id };   // the pictures of a comic cannot come along
    c.messages = b.h.filter((m) => m.text).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })); W.convs.put(c); open(c.id); return true;
  }
  const asText = (c) => c.title + '\n\n' + c.messages.map((m) => (m.role === 'user' ? T('You', 'Sen') : 'EFAI') + ':\n' + (m.role === 'user' ? m.content : L.efaimd.plain(m.content))).join('\n\n');
  async function share(title, text) { try { if (window.LumenNative && window.LumenNative.shareText) { window.LumenNative.shareText(title, text); return; } if (navigator.share) { await navigator.share({ title, text }); return; } } catch (e) { if (e.name === 'AbortError') return; } copy(text); }
  function copy(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => A.toast(T('Copied', 'Kopyalandı'), 1400), () => { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); A.toast(T('Copied', 'Kopyalandı'), 1400); } catch (e) { /* no clipboard */ } t.remove(); }); }
  async function convMenu(id) {
    const c = id ? W.convs.get(id) : st.conv, has = c && c.messages.length, it = []; if (!id) it.push(['new', T('New conversation', 'Yeni sohbet'), '', 'plus']);
    if (has) it.push(['rename', T('Rename', 'Yeniden adlandır'), '', 'edit'], ['pin', c.pinned ? T('Unpin', 'Sabitlemeyi kaldır') : T('Pin', 'Sabitle'), '', 'pin'], ['share', T('Share the conversation', 'Sohbeti paylaş'), '', 'share'], ['del', T('Delete', 'Sil'), '', 'trash']);
    if (!id && W.convs.all().length) it.push(['clear', T('Delete all conversations', 'Tüm sohbetleri sil'), '', 'trash']);
    if (!id && L.social && L.account.open.on) it.push(['sync', T('Efai conversations on all my devices', 'Efai sohbetleri tüm cihazlarımda'), L.chatSync.on() ? T('On', 'Açık') : T('Off', 'Kapalı'), 'again']);
    if (!id) it.push([null], ['looks', T('The black hole', 'Kara delik'), T('Theme and quality', 'Tema ve kalite'), 'hole'], ['pages', T('Book pages', 'Kitap sayfaları'), papers() ? T('On', 'Açık') : T('Off', 'Kapalı'), 'book'], ['find', T('Search the library', 'Kitaplıkta ara'), '', 'search'], ['set', T('Settings', 'Ayarlar'), '', 'gear'], ['prof', T('Profile', 'Profil'), '', 'user']);
    const k = await menu(it, id ? c.title : ''); if (!k) return; if (k === 'looks') { looks(); return; } if (k === 'pages') { pages(); return; } if (k === 'find') { L.hub.setTab('library'); setTimeout(() => $('lib-q') && $('lib-q').focus(), 60); return; } if (k === 'set') { $('btn-settings').click(); return; } if (k === 'prof') { L.hub.setTab('profile'); return; } if (k === 'sync') { L.hub.setTab('social'); L.social.go(L.account.me ? 'settings' : 'auth', {}); return; }
    if (k === 'new') fresh(); else if (k === 'share') share(c.title, asText(c)); else if (k === 'rename') { const n = await L.promptSheet(T('Name of the conversation', 'Sohbetin adı'), c.title, T('Save', 'Kaydet')); if (n && n.trim()) { c.title = n.trim().slice(0, 80); W.convs.put(c); if (st.conv && st.conv.id === c.id) st.conv.title = c.title; bar(); } }
    else if (k === 'pin') { c.pinned = !c.pinned; W.convs.put(c); if (st.conv && st.conv.id === c.id) st.conv.pinned = c.pinned; }
    else if (k === 'del') { if (await L.confirmSheet(T('Delete this conversation?', 'Bu sohbet silinsin mi?'), T('Delete', 'Sil'))) { W.convs.remove(c.id); if (st.conv && st.conv.id === c.id) fresh(); } }
    else if (k === 'clear') { if (await L.confirmSheet(L.chatSync && L.chatSync.on() ? T('Delete all conversations on all your devices?', 'Tüm cihazlarındaki bütün sohbetler silinsin mi?') : T('Delete all conversations on this phone?', 'Bu telefondaki tüm sohbetler silinsin mi?'), T('Delete', 'Sil'))) { W.convs.clear(); fresh(); } }
  }
  const TXT = ['pdf', 'epub', 'docx', 'pptx', 'xlsx', 'pagae'];
  /** several books at once; with fewer than two that can be read it says what is missing instead of hiding the way in */
  async function several() {
    const n = (await A.db.all()).filter((b) => !b.deleted && TXT.includes(b.type) && b.type !== 'epub' && !b.locked && !b.comic).length; if (n < 2) { A.toast(T('Add at least two PDF or Office files to your library first.', 'Önce kitaplığına en az iki PDF ya da Office dosyası ekle.'), 4200); return; }
    if (await L.multidoc.pick(null)) L.hub.askAcross(L.multidoc.chosen);
  }
  async function addMenu() {
    const all = (await A.db.all()).filter((b) => !b.deleted && TXT.includes(b.type) && !b.locked && !b.comic).sort((a, b) => (b.opened || 0) - (a.opened || 0)), office = all.filter((b) => b.type !== 'epub'), ws = L.library ? L.library.colls() : [];
    const it = [['file', T('A file on this phone', 'Telefondaki bir dosya'), 'PDF, EPUB, Word, Excel, PowerPoint, TXT', 'file']]; it.push(['multi', T('Compare several books', 'Birden çok kitabı karşılaştır'), T('Answers with book and page references', 'Kitap ve sayfa göstererek yanıtlar'), 'files']);
    for (const c of ws) if (office.some((b) => (b.colls || []).includes(c))) it.push(['ws:' + c, T('Ask a workspace', 'Bir çalışma alanına sor') + ': ' + c, '', 'folder']);
    if (all.length) it.push([null]); for (const b of all.slice(0, 30)) it.push(['b:' + b.id, b.title, (b.count || '?') + ' ' + T('pages', 'sayfa'), 'book']);
    const k = await menu(it, T('Add a book or a file', 'Kitap ya da dosya ekle')); if (!k) return;
    if (k === 'file') $('ef-file').click(); else if (k === 'multi') several(); else if (k.startsWith('ws:')) L.hub.askWorkspace(k.slice(3)); else attachBook(k.slice(2));
  }
  /** reads the message aloud; only one at a time */
  async function read(i) { const c = st.conv, m = c && c.messages[i], id = String(i); if (!m) return; st.speaking = id; const keep = atEnd; render(); if (!keep) { const n = $('ef-log').querySelectorAll('.ef-msg')[i]; if (n) n.scrollIntoView({ block: 'nearest' }); } const my = st.sayNo = (st.sayNo || 0) + 1; try { await L.efaiVoice.say(L.efaimd.plain(m.content), {}); } catch (er) { /* voice missing */ } if (my === st.sayNo && st.speaking === id) { st.speaking = ''; render(); } }
  function quiet() { st.speaking = ''; st.sayNo = (st.sayNo || 0) + 1; L.efaiVoice.hush(); render(); }
  const sndLook = () => { const b = el && el.querySelector('.ef-snd'); if (!b) return; const on = L.efaiSound.set.on; b.innerHTML = svg(on ? 'say' : 'mute'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', T('Sound of the surroundings', 'Ortam sesi')); };
  /** the microphone: listens inside the app; a phone without that service opens its own window for it */
  function mic(b) {
    const V = L.efaiVoice, ta = $('ef-in'); if (V.on) { V.finish(); return; } if (st.speaking !== '') quiet(); const before = ta.value.trim() ? ta.value.trimEnd() + ' ' : '', put = (t) => { ta.value = (before + t).slice(0, 7500); grow(); };
    const ok = V.listen({
      look: (s) => { b.classList.toggle('on', !!s); b.dataset.s = s; b.setAttribute('aria-label', s ? T('Done speaking', 'Konuşmayı bitir') : T('Speak', 'Konuş')); ta.placeholder = s === 'hear' ? T('Listening…', 'Dinliyorum…') : s ? T('One moment…', 'Bir saniye…') : T('Write to EFAI…', 'EFAI’ye yaz…'); if (!s) b.style.removeProperty('--lv'); },
      level: (v) => b.style.setProperty('--lv', v.toFixed(2)), part: put, text: (t) => { put(t); st.spoken = true; if (L.efaiSky.wset.sendSpoken && !st.busy) send(ta.value); else ta.focus(); }, fail: (why, text) => { ta.value = before.trimEnd(); grow(); A.toast(text, 3600); },
    });
    if (!ok) { try { window.LumenNative.voiceAsk(L.i18n.code()); } catch (er) { /* none */ } }
  }
  L._voice = (text) => { if (!el || !text) return; st.spoken = true; const ta = $('ef-in'); ta.value = (ta.value ? ta.value.trimEnd() + ' ' : '') + text; grow(); ta.focus(); };
  async function onClick(e) {
    const cp = e.target.closest('.md-copy'); if (cp) { copy(cp.closest('.md-code').querySelector('code').textContent); return; }
    const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x, c = st.conv, m = c && b.dataset.i !== undefined ? c.messages[+b.dataset.i] : null;
    if (x === 'side') side(); else if (x === 'close') { closeMenus(); if (menuDo) { const f = menuDo; menuDo = null; f(-1); } } else if (x === 'pick') { const f = menuDo; menuDo = null; if (f) f(+b.dataset.n); }
    else if (x === 'new') fresh(); else if (x === 'open') open(b.dataset.id); else if (x === 'bookchat') fromBook(b.dataset.id); else if (x === 'cmenu') convMenu(b.dataset.id); else if (x === 'more') convMenu(); else if (x === 'looks') looks(); else if (x === 'space') space();
    else if (x === 'mode') { const k = await menu(MODES().map(([id, l, s]) => [id, l, s, '', id === st.mode]), T('Answer mode', 'Yanıt modu')); if (k) { st.mode = k; A.store.set('efTabMode', k); bar(); } }
    else if (x === 'add') addMenu(); else if (x === 'multi') several(); else if (x === 'undoc') { st.doc = null; if (c) { delete c.doc; if (c.messages.length) persist(); } att(); }
    else if (x === 'pages') pages(); else if (x === 'skip') { if (sk) sk.skip(); stage('off'); } else if (x === 'mic') mic(b); else if (x === 'sound') { L.efaiSound.change('on', !L.efaiSound.set.on); sndLook(); A.toast(L.efaiSound.set.on ? T('Sound of the surroundings: on', 'Ortam sesi açık') : T('Sound of the surroundings: off', 'Ortam sesi kapalı'), 1500); }
    else if (x === 'start') send(b.textContent); else if (x === 'follow') { const f = FOLLOW().find((y) => y[0] === b.dataset.k); if (f) send(f[2], { task: f[0] }); } else if (x === 'down') toEnd();
    else if (x === 'retry') answer(); else if (x === 'again') { if (c && c.messages.length && c.messages[c.messages.length - 1].role !== 'user') { c.messages.pop(); persist(); answer(); } }
    else if (x === 'copy') { if (L.feel) L.feel.done(b); copy(m.role === 'user' ? m.content : L.efaimd.plain(m.content)); } else if (x === 'share') share('EFAI', L.efaimd.plain(m.content)); else if (x === 'flag') { if (L.report && L.report.open) L.report.open(L.efaimd.plain(m.content)); }
    else if (x === 'edit') { const i = +b.dataset.i, ta = $('ef-in'); ta.value = m.content; st.edit = i; att(); grow(); ta.focus(); }
    else if (x === 'unedit') { st.edit = -1; $('ef-in').value = ''; att(); grow(); }
    else if (x === 'say') { if (st.speaking === b.dataset.i) quiet(); else read(+b.dataset.i); }
  }
  const ob = window.__lumenBack; window.__lumenBack = () => { if (st.on && !A.current && el.classList.contains('ef-tale')) { if (sk) sk.skip(); stage('off'); return true; } if (st.on && !A.current && L.efaiSpaceUi && (L.efaiSpaceUi.on || L.efaiFilm.on) && document.querySelector('.sheet:not(.hidden)') === null) { if (closeMenus()) return true; return L.efaiSpaceUi.back(); } if (st.on && !A.current && document.querySelector('.sheet:not(.hidden)') === null) { if (menuDo) { const f = menuDo; menuDo = null; f(-1); return true; } if (closeMenus()) return true; if (st.conv && st.conv.messages.length) { fresh(); return true; } } return ob ? ob() : false; };
  /** says truthfully where the conversations are: only here, or also as encrypted copies when the member asked for that */
  function foot() { const f = el && el.querySelector('.ef-foot'); if (f) f.textContent = L.chatSync && L.chatSync.on() ? T('EFAI can make mistakes; check important facts. Encrypted copies of your conversations are kept in your account.', 'EFAI hata yapabilir; önemli bilgileri doğrula. Sohbetlerinin şifreli kopyaları hesabında saklanır.') : T('EFAI can make mistakes; check important facts. The server does not keep your conversations.', 'EFAI hata yapabilir; önemli bilgileri doğrula. Sunucu sohbet içeriğini saklamaz.'); }
  /** the conversations changed underneath (another device): the open one is shown again, unless something is being written */
  function refresh() { if (!el || !st.conv || st.busy || !st.conv.messages.length) return; const c = W.convs.get(st.conv.id); if (!c) { fresh(); return; } if (c.messages.length !== st.conv.messages.length || c.title !== st.conv.title) { st.conv = c; render(); } }
  L.efaiTab = { pages, bars, space, menus: closeMenus, refresh, enter, leave, send, open, fresh, fromBook, attachBook, attachFile, passages, state: st, get hole() { return sk && sk.bh; }, get sky() { return sk; } };
})();
