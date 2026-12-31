/* Lumen 0.7 - "Ask Efai": questions about the open book, answered from passages found on the phone (BM25) by Groq Cloud
 * (or Claude). Answers cite pages as [p.N]; only pages that were actually sent to the model become tappable links. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc;
  const show = (id) => $(id).classList.remove('hidden'), hide = (id) => $(id).classList.add('hidden');
  const BUDGET = 8500; // characters of book text per question (about 2,200 tokens): friendly to the free tier
  const st = { rec: null, src: null, idx: null, building: null, hist: [], busy: false, abort: null, epoch: 0 };
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const quick = () => (uiTr()
    ? [['Bu sayfayı özetle', 'Bu sayfayı özetle.'], ['Kitabı özetle', 'Bu kitabı kısaca özetle.'], ['Ana kavramlar', 'Bu kitaptaki en önemli kavramlar neler?'], ['Sonuçlar', 'Kitabın sonuçları neler?'], ['Basitçe anlat', 'Bu sayfayı yeni başlayan biri gibi sade anlat.']]
    : [['Summarize this page', 'Summarize this page'], ['Summarize the book', 'Give a short summary of this book.'], ['Key concepts', 'What are the most important concepts in this book?'], ['Conclusions', 'What are the conclusions?'], ['Explain simply', 'Explain this page like I am a beginner.']].map(([a, b]) => [L.i18n.t(a), L.i18n.code() === 'en' ? b : b + ' Answer in ' + L.i18n.name() + '.']));
  const histKey = () => 'lumen.chat.' + (st.rec && st.rec.id);
  const loadHist = () => { try { return JSON.parse(L.kv.getItem(histKey()) || '[]'); } catch (e) { return []; } };
  const saveHist = () => { try { L.kv.setItem(histKey(), JSON.stringify(st.hist.slice(-30))); } catch (e) { /* full */ } };
  const curPage = () => { const c = A.active(); const p = c && c.visiblePages ? c.visiblePages()[0] : 0; return p || 0; };
  const goPage = (p) => { hide('chat-sheet'); if (A.mode === 'doc' && L.docview) L.docview.goTo(p); else if (A.mode === 'viewer') A.viewer.goTo(p, true); else if (A.reader) A.reader.goTo(p); };
  /** language of the answer: the setting if it is fixed, else the language the question is written in */
  /** the answer language is its own setting (Settings → Efai), independent of the app language: auto (the question's), the app's, or one of the 12 */
  const ANS = { tr: 'Turkish (Türkçe)', en: 'English', de: 'German (Deutsch)', es: 'Spanish (Español)', fr: 'French (Français)', it: 'Italian (Italiano)', pt: 'Portuguese (Português)', ru: 'Russian (Русский)', ar: 'Arabic (العربية)', hi: 'Hindi (हिन्दी)', ja: 'Japanese (日本語)', ko: 'Korean (한국어)', zh: 'Chinese (中文)' };
  /** [made]: a ready task of the app (a chip), whose English wording says nothing about the reader: the app's language then (3.1) */
  const lang = (q, made) => { const l = A.efaiCfg().lang; if (l === 'ui' || (made && !ANS[l])) return 'Answer in ' + (ANS[L.i18n.code()] || 'English') + '.'; if (ANS[l]) return 'Answer in ' + ANS[l] + '.';
    const d = L.Efai.detectLang(q || ''); return d === 'tr' ? 'Answer in Turkish (Türkçe).' : d === 'en' ? 'Answer in English.' : 'Answer in the same language as the question.'; };


  // ---- Pagae 1.2: one Efai panel - context (selection / page / pages / whole document) + grouped actions ------------------
  const VISION = 'qwen/qwen3.8-27b';
  st.ctx = { kind: 'page' }; st.tab = 'understand'; st.sel = null;
  const uiLang = () => { const l = A.efaiCfg().lang; return ANS[l] || ({ tr: 'Turkish', de: 'German', fr: 'French', es: 'Spanish', pt: 'Portuguese', it: 'Italian', ru: 'Russian', ar: 'Arabic', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', hi: 'Hindi' }[L.i18n.code()] || 'English'); };
  const ACTIONS = () => ({
    understand: [['explain', T('Explain', 'Açıkla'), 'Explain this clearly, step by step.'], ['simplify', T('Simplify', 'Sadeleştir'), 'Explain this to a complete beginner, in simple everyday words.'], ['summary', T('Summarize', 'Özetle'), 'Summarize this in 3 to 5 short bullet points.'], ['examples', T('Give examples', 'Örnek ver'), 'Give 2 or 3 concrete examples that make this easier to understand.'], ['translate', T('Translate', 'Çevir'), 'Translate this text into {LANG}. Keep the meaning exact. Output only the translation.']],
    analyze: [['image', T('Analyze the image', 'Görseli analiz et'), 'VISION:Look at this page. Describe and explain the images, diagrams or figures on it: what they show and what the reader should learn from them.'], ['chart', T('Interpret the chart', 'Grafiği yorumla'), 'VISION:Interpret the chart or graph on this page: what is measured, the trend, the key numbers and the conclusion.'], ['table', T('Explain the table', 'Tabloyu açıkla'), 'Explain the table in this text: what the columns mean and what the important values show.'], ['formula', T('Explain the formula', 'Formülü açıkla'), 'Find the formulas or equations here. Explain each symbol and what the formula means. If values are given, solve it step by step.'], ['facts', T('Key information', 'Önemli bilgiler'), 'Extract the most important facts, numbers, dates and names as a short list.']],
    study: [['quiz', T('Make a quiz', 'Test oluştur'), 'Write 5 multiple-choice questions (A–D) about this text, then an answer key with a one-line explanation for each.'], ['cards', T('Flashcards', 'Kartlar'), 'Write 8 flashcards as "Q: … / A: …" pairs covering the key ideas of this text.'], ['concepts', T('Key concepts', 'Ana kavramlar'), 'List the key concepts and terms in this text, each with a one-line definition.'], ['notes', T('Revision notes', 'Tekrar notu'), 'Write compact revision notes for this text with short headings and bullet points.'], ['studymode', T('Study mode', 'Çalışma modu'), 'STUDY']],
  });
  // 3.0: a comic page has no text to search: Efai looks at the picture of the page itself (with "What just happened?", at the page before it too)
  const isComic = () => !!((st.rec && st.rec.comic) || (st.src && st.src.comic));
  const COMIC = () => [
    ['scene', T('Explain the scene', 'Sahneyi açıkla'), 'VISION:This is a page of a comic. Explain what happens on it, panel by panel in reading order: who does what, the mood, and anything a reader could easily miss.'],
    ['who', T('Who is here?', 'Burada kimler var?'), 'VISION:This is a page of a comic. List the characters visible on this page. For each: how they look, what they do here, and the name if it is written on the page. If a name is not written, say so instead of guessing.'],
    ['before', T('What just happened?', 'Az önce ne oldu?'), 'VISION2:These are two pages of a comic, the previous page and the current page. Retell briefly what happened on the first one and how it leads to the second.'],
    ['bubbles', T('Read the speech bubbles', 'Balonları oku'), 'VISION:This is a page of a comic. Write out the text of the speech bubbles and captions in reading order, one per line, with the speaker in front when it is clear.'],
    ['trbubbles', T('Translate the bubbles', 'Balonları çevir'), 'VISION:This is a page of a comic. Translate the speech bubbles and captions into {LANG}, in reading order, one per line, with the speaker in front when it is clear. Output only the translation.']];
  const TABS = () => [['understand', T('Understand', 'Anla')], ['analyze', T('Analyze', 'Analiz')], ['study', T('Study', 'Çalış')]];
  function renderCtx() {
    const cp = curPage() + 1, k = st.ctx.kind, r = st.ctx.range;
    const chips = [['sel', T('Selection', 'Seçim'), !st.sel], ['page', T('This page', 'Bu sayfa') + ' · ' + cp, false], ['chap', st.ctx.chap ? st.ctx.chap : T('Chapter', 'Bölüm'), !(st.src && st.src.pdf)], ['range', r && !st.ctx.chap ? T('Pages', 'Sayfalar') + ' ' + r[0] + '–' + r[1] : T('Page range', 'Sayfa aralığı'), false], ['doc', T('Whole document', 'Tüm belge'), false], ['multi', L.multidoc && L.multidoc.count() ? T('Several books', 'Birden çok kitap') + ' · ' + L.multidoc.count() : T('Several books', 'Birden çok kitap'), false]];
    const kk = st.ctx.chapKind ? 'chap' : k, com = isComic(); if (com) chips.splice(0, chips.length, chips[1]);
    $('ch-ctx').innerHTML = chips.map(([id, lab, dis]) => `<button data-c="${id}" role="radio" aria-checked="${kk === id}" class="${kk === id ? 'on' : ''}"${dis ? ' disabled' : ''}>${esc(lab)}</button>`).join('');
    $('ch-range').classList.toggle('hidden', !(k === 'range' && !r)); $('ch-chap').classList.toggle('hidden', k !== 'chap' || !!st.ctx.range);
    if (k === 'multi') { $('ch-tabs').innerHTML = ''; $('ch-quick').innerHTML = L.multidoc.actions().map(([id, l, q]) => `<button data-a="${id}" data-q="${esc(q)}" data-l="${esc(l)}">${esc(l)}</button>`).join(''); $('ch-in').placeholder = T('Ask across the chosen books…', 'Seçilen kitaplara sor…'); return; }
    $('ch-tabs').innerHTML = k === 'doc' || com ? '' : TABS().map(([id, lab]) => `<button data-t="${id}" role="tab" aria-selected="${st.tab === id}" class="${st.tab === id ? 'on' : ''}">${esc(lab)}</button>`).join('');
    const acts = com ? COMIC() : k === 'doc' ? quick().map(([l, q]) => [null, l, q]).concat([['find', T('Which pages?', 'Hangi sayfalarda?'), 'FIND'], ['character', T('Who was this?', 'Bu kimdi?'), 'WHO'], ['studymode', T('Study mode', 'Çalışma modu'), 'STUDY']]) : ACTIONS()[st.tab].filter((a) => !((k === 'sel' || (st.src && /docx|xlsx|pptx/.test(st.src.type))) && a[2].startsWith('VISION')));
    $('ch-quick').innerHTML = acts.map(([id, l, q]) => `<button data-a="${id || ''}" data-q="${esc(q)}" data-l="${esc(l)}">${esc(l)}</button>`).join('');
    $('ch-in').placeholder = k === 'sel' ? T('Ask about the selected text…', 'Seçilen metin hakkında sor…') : k === 'page' ? T('Ask about this page…', 'Bu sayfa hakkında sor…') : k === 'range' ? T('Ask about these pages…', 'Bu sayfalar hakkında sor…') : T('Ask about this book...', 'Bu kitap hakkında sor...');
  }
  async function showChapters() {
    const box = $('ch-chap'); box.innerHTML = '<p class="ch-ctxnote">' + esc(T('Reading the contents…', 'İçindekiler okunuyor…')) + '</p>'; box.classList.remove('hidden');
    let o = []; try { o = await L.loadOutline(st.src.pdf.doc); } catch (e) { /* none */ }
    const n = st.src.count, top = o.filter((x) => x.page >= 0 && x.depth <= 1);
    if (!top.length) { box.innerHTML = '<p class="ch-ctxnote">' + esc(T('This PDF has no table of contents. Use a page range instead.', 'Bu PDF’te içindekiler yok. Sayfa aralığı kullan.')) + '</p>'; return; }
    const ch = top.map((x, i) => { const nx = top.slice(i + 1).find((y) => y.depth <= x.depth && y.page > x.page); return { t: x.title, a: x.page + 1, b: Math.max(x.page + 1, (nx ? nx.page : n)), d: x.depth }; });
    box.innerHTML = ch.map((c, i) => `<button data-i="${i}" style="padding-left:${10 + c.d * 14}px">${esc(c.t)}<span>${c.a}–${c.b}</span></button>`).join('');
    box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const c = ch[+b.dataset.i]; let bb = c.b; if (bb - c.a > 29) { bb = c.a + 29; A.toast(T('Long chapter: Efai reads its first 30 pages.', 'Uzun bölüm: Efai ilk 30 sayfasını okur.'), 3200); } st.ctx = { kind: 'range', range: [c.a, bb], chap: c.t.length > 26 ? c.t.slice(0, 25) + '…' : c.t, chapKind: true }; renderCtx(); };
  }
  /** the text Efai works from for the chosen context (never the whole book: at most BUDGET characters) */
  async function ctxParts(ctx) {
    const src = st.src; if (ctx.kind === 'sel') return st.sel ? [{ page: st.sel.page, text: st.sel.text.slice(0, BUDGET) }] : [];
    const pages = ctx.kind === 'page' ? [curPage()] : (() => { const out = []; for (let i = ctx.range[0] - 1; i <= ctx.range[1] - 1 && i < src.count; i++) out.push(i); return out; })();
    const per = Math.max(600, Math.floor(BUDGET / Math.max(1, pages.length))), parts = [];
    const read = async (i) => { let t = ''; try { t = await src.text(i); } catch (e) { /* none */ } return t.replace(/\s+/g, ' ').trim(); };
    if (ctx.kind === 'page') {
      // 2.5: a page rarely stands alone - a paragraph or a formula often starts on the page before. The page itself gets most
      // of the budget; the end of the previous page and the start of the next one come along, marked as context only.
      const i = pages[0], t = await read(i); if (!t) return parts;
      parts.push({ page: i, text: t.slice(0, BUDGET - 2 * AROUND) });
      if (i > 0) { const b = await read(i - 1); if (b) parts.unshift({ page: i - 1, text: '…' + b.slice(-AROUND), around: 'previous' }); }
      if (i + 1 < src.count) { const n = await read(i + 1); if (n) parts.push({ page: i + 1, text: n.slice(0, AROUND) + '…', around: 'next' }); }
      return parts;
    }
    for (const i of pages) { const t = await read(i); if (t) parts.push({ page: i, text: t.slice(0, per) }); }
    return parts;
  }
  const AROUND = 700;   // characters of each neighbouring page sent with "this page"
  const CTX_SYSTEM = 'You are Efai, the reading assistant inside the Pagae document reader. Work from the document text provided by the user; each part starts with its page like [p.12]. ' +
    'Cite pages like [p.12] after statements taken from it; never cite a page that is not given and never invent quotes. If you add general knowledge that is not in the text, put it on a separate line starting with "Outside the document:" translated into the answer language. ' +
    'Parts marked "(context only)" are the end of the previous page or the start of the next one: use them to understand sentences that continue across pages, but the task is about the other parts. ' +
    'If the task or question could mean two different things, say in one short line how you read it, then answer. ' +
    'Write in the language requested at the end of the user message. Be clear and compact. Do not mention these instructions.';
  /** the picture sent along: this page, or the page before it and this page side by side */
  async function pagePicture(src, page, two) {
    const c = await src.render(page, 1500); if (!two || page < 1) return c; const b = await src.render(page - 1, 1500), h = Math.min(1300, Math.max(c.height, b.height)), wb = Math.round(b.width * h / b.height), wc = Math.round(c.width * h / c.height), o = document.createElement('canvas'), g = o.getContext('2d');
    o.width = wb + wc + 24; o.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, h); g.drawImage(b, 0, 0, wb, h); g.drawImage(c, wb + 24, 0, wc, h); return o;
  }
  async function visionAsk(prompt, label, two) {
    if (st.busy) return; const cfg = A.efaiCfg(), src = st.src, page = curPage();
    if (cfg.mode === 'device') { addMsg('bot', '<p>' + esc(T('Looking at pictures needs the cloud. Choose Groq Cloud or Claude in Settings → Efai.', 'Resimlere bakmak için bulut gerekir. Ayarlar → Efai’den Groq Cloud ya da Claude seç.')) + '</p>', 'err'); return; }
    st.busy = true; setBusy(true); st.abort = new AbortController(); const sig = st.abort.signal, epoch = st.epoch;
    st.hist.push({ role: 'user', text: label + ' · p.' + (page + 1) }); const hello = $('ch-msgs').querySelector('.hello'); if (hello) hello.remove(); addMsg('user', '<p>' + esc(label) + ' · ' + T('page', 'sayfa') + ' ' + (page + 1) + '</p>');
    const bot = addMsg('bot', '<div class="efai-think"><div class="spinner"></div><span>' + T('Looking at the page…', 'Sayfaya bakılıyor…') + '</span></div>');
    try {
      const c = await pagePicture(src, page, two); let q = 0.85, url = c.toDataURL('image/jpeg', q); while (url.length > 1900000 && q > 0.4) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
      const lng = 'Answer in ' + uiLang() + '.'; let out;
      if (cfg.mode === 'claude') {
        if (L.aiConsent) await L.aiConsent('claude');
        const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: sig, headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: cfg.model, max_tokens: 800, system: CTX_SYSTEM, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: url.split(',')[1] } }, { type: 'text', text: prompt + '\n' + lng }] }] }) });
        if (!res.ok) throw new Error('Claude request failed (' + res.status + ')'); const j = await res.json(); out = (j.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n').trim();
      } else out = await L.Efai.groqChat({ model: VISION, system: 'You are Efai, the reading assistant inside the Pagae document reader. You see one page of the user\'s document as an image. Describe only what is visible; if something is unreadable, say so. Do not invent numbers.', messages: [{ role: 'user', content: [{ type: 'text', text: prompt + '\n' + lng }, { type: 'image_url', image_url: { url } }] }], signal: sig, maxTokens: 800, onDelta: (t) => { if (epoch === st.epoch) liveTo(bot, t); feel('part', t.length); } });
      if (epoch !== st.epoch) return; if (!out) throw new Error(T('Efai returned an empty answer.', 'Efai boş yanıt döndürdü.'));
      st.hist.push({ role: 'bot', text: out + ' [p.' + (page + 1) + ']', pages: [page + 1], cited: [page + 1] }); saveHist(); bot.remove(); renderHist();
    } catch (e) { st.hist.pop(); feel(e.name === 'AbortError' ? 'cancel' : 'error', e.offline ? 'network' : 'model'); if (e.name === 'AbortError') { bot.remove(); return; } bot.className = 'msg bot err'; bot.innerHTML = '<p>' + esc(e.message) + '</p>'; }
    finally { st.busy = false; st.abort = null; setBusy(false); }
  }
  /** "Which pages talk about X?" - answered on the phone from the book index, no AI needed */
  async function findPages() {
    const topic = $('ch-in').value.trim(); if (!topic) { $('ch-in').placeholder = T('Type a topic, then tap “Which pages?”', 'Bir konu yaz, sonra “Hangi sayfalarda?”ya dokun'); $('ch-in').focus(); return; }
    $('ch-in').value = ''; const hello = $('ch-msgs').querySelector('.hello'); if (hello) hello.remove();
    addMsg('user', '<p>' + esc(T('Which pages talk about', 'Hangi sayfalarda geçiyor:')) + ' “' + esc(topic) + '”</p>');
    const idx = await buildIndex(), hits = idx.search(topic, 12), byPage = new Map();
    for (const c of hits) if (!byPage.has(c.page)) byPage.set(c.page, c.text);
    if (!byPage.size) { addMsg('bot', '<p>' + esc(T('I could not find this topic in the book.', 'Bu konuyu kitapta bulamadım.')) + '</p>'); return; }
    const pages = [...byPage.keys()].sort((a, b) => a - b);
    addMsg('bot', '<p>' + esc(T('Found on these pages (searched on your phone):', 'Şu sayfalarda bulundu (telefonda arandı):')) + '</p>' + pages.map((pg) => `<p><button class="cite" data-p="${pg}">p.${pg + 1}</button> ${esc(byPage.get(pg).replace(/\s+/g, ' ').slice(0, 140))}…</p>`).join(''));
  }
  /** "Who was this?" - a character or person, told only from the pages already read, so nothing ahead is given away */
  function whoIs() {
    const name = ($('ch-in').value.trim() || (st.sel ? st.sel.text : '')).slice(0, 80); if (!name) { $('ch-in').placeholder = T('Type a name, then tap “Who was this?”', 'Bir ad yaz, sonra “Bu kimdi?”ye dokun'); $('ch-in').focus(); return; }
    $('ch-in').value = ''; return ask(`Who is "${name}" in this book? Say who they are, how they are connected to others and what they have done so far. The reader is on page ${curPage() + 1}: use only the excerpts, and say nothing about what comes later.`, { label: T('Who was this?', 'Bu kimdi?') + ' ' + name, search: name, upTo: curPage() });
  }
  function runAction(b) {
    const q = b.dataset.q, l = b.dataset.l;
    if (q === 'STUDY') { hide('chat-sheet'); const sb = $('o-study'); if (sb) sb.click(); return; }
    if (/^VISION2?:/.test(q)) return visionAsk(q.replace(/^VISION2?:/, '').replace('{LANG}', uiLang()), l, q[6] === '2');
    if (q === 'WHO') return whoIs();
    if (q === 'FIND') return findPages();
    if (st.ctx.kind === 'multi') return L.multidoc.ask(q.replace('{LANG}', uiLang()), l);
    if (st.ctx.kind === 'doc' && !b.dataset.a) return ask(q);
    return ask(q.replace('{LANG}', uiLang()), { label: l, action: b.dataset.a });
  }
  /** "Q: … / A: …" pairs from an Efai answer -> cards in this book's study deck (Pagae 1.3) */
  const CARD_RE = /(?:^|\n)\s*(?:[-*\d.)]+\s*)?(?:\*\*)?(?:Q|S|Soru|Question|F|Frage|P|Pregunta)\s*\d*\s*[:：]\s*(?:\*\*)?([^\n]+?)\s*(?:\/|\n\s*(?:[-*]\s*)?(?:\*\*)?)\s*(?:A|C|Cevap|Answer|Antwort|R|Respuesta)\s*\d*\s*[:：]\s*(?:\*\*)?([^\n]+)/gi;
  function offerCards(text, page) {
    const cards = []; let m; CARD_RE.lastIndex = 0; while ((m = CARD_RE.exec(text))) cards.push({ f: m[1].replace(/\*\*/g, '').trim(), b: m[2].replace(/\*\*/g, '').trim(), p: page });
    const last = [...$('ch-msgs').querySelectorAll('.msg.bot')].pop(); if (!cards.length || !last || !L.study || !L.study.addCards) return;
    const b = document.createElement('button'); b.className = 'btn small'; b.textContent = T(`Save ${cards.length} cards to my deck`, `${cards.length} kartı desteme kaydet`);
    b.onclick = () => { const n = L.study.addCards(cards, 'efai'); b.disabled = true; b.textContent = n ? T(`${n} cards saved to Study mode`, `${n} kart Çalışma moduna kaydedildi`) : T('These cards are already in your deck', 'Bu kartlar zaten destende'); };
    last.appendChild(b);
  }
  // one-time permission before any text leaves the phone (Settings → Efai can change the mode later)
  let consentP = null;
  // the Efai tab talks to another service than the assistant inside books, so it asks for itself
  L.aiConsent = (prov) => {
    const web = prov === 'efai', key = web ? 'pagae.efai.ok' : 'lumen.aiok';
    try { if (localStorage.getItem(key) === '1') return Promise.resolve(); } catch (e) { return Promise.resolve(); }
    if (consentP) return consentP;
    consentP = new Promise((res, rej) => {
      $('aic-prov').textContent = web ? T('Provider: the Efai server of efeerzurum.com.tr, which passes your message to an AI model provider and does not store the conversation.', 'Sağlayıcı: efeerzurum.com.tr’nin Efai sunucusu. Mesajını bir yapay zekâ model sağlayıcısına iletir, sohbeti saklamaz.') : prov === 'claude' ? T('Provider: Anthropic Claude, with your own API key, directly from this phone.', 'Sağlayıcı: Anthropic Claude, kendi API anahtarınla, doğrudan bu telefondan.') : T('Provider: Groq, through Pagae’s own server, which does not store your text.', 'Sağlayıcı: Groq, metnini saklamayan Pagae sunucusu üzerinden.');
      show('aic-sheet');
      $('aic-yes').onclick = () => { try { localStorage.setItem(key, '1'); } catch (e) { /* ignore */ } hide('aic-sheet'); consentP = null; res(); };
      $('aic-no').onclick = () => { hide('aic-sheet'); consentP = null; if (!web) A.store.set('efaiMode', 'device'); const e = new Error(web ? T('Nothing was sent. Efai needs your permission to answer from the cloud.', 'Hiçbir şey gönderilmedi. Efai’nin buluttan yanıt verebilmesi için iznin gerekiyor.') : T('Efai stays on the phone. You can allow cloud answers in Settings → Efai.', 'Efai telefonda kalıyor. Bulut yanıtlarına Ayarlar → Efai’den izin verebilirsin.')); e.final = true; rej(e); };
    });
    return consentP;
  };

  // ---- index of the book -----------------------------------------------------------------------------
  async function buildIndex() {
    const src = st.src; if (st.idx && st.idx.src === src) return st.idx;
    if (st.building && st.building.src === src) return st.building.p;
    const epoch = st.epoch, idx = new L.Efai.DocIndex(); idx.src = src;
    const p = (async () => {
      let chars = 0; const ck = 'txt.' + (st.rec && st.rec.id); let cache = null, fresh = 0; // Pagae 1.2: page text is kept, so a book is read only once
      try { const c = await L.kv.big.get(ck); if (c && c.n === src.count && Array.isArray(c.p)) cache = c.p; } catch (e) { /* none */ }
      if (!cache) cache = new Array(src.count).fill(null);
      for (let i = 0; i < src.count; i++) {
        if (epoch !== st.epoch) throw new Error('closed');
        let t = cache[i]; if (t == null) { t = ''; try { t = await src.text(i); } catch (e) { /* skip page */ } cache[i] = t; fresh++; } chars += t.length; if (t.trim()) idx.addPage(i, t);
        if (cache[i + 1] == null && i % 4 === 0) { $('ch-note').textContent = T(`Reading the book on your phone… ${i + 1} of ${src.count}`, `Kitap telefonunda okunuyor… ${i + 1} / ${src.count}`); await new Promise((r) => setTimeout(r, 0)); }
      }
      idx.finish(); idx.chars = chars; st.idx = idx; st.building = null; if (fresh && st.rec) L.kv.big.put(ck, { n: src.count, p: cache, at: Date.now() }); return idx;
    })();
    st.building = { src, p }; return p;
  }

  // ---- messages --------------------------------------------------------------------------------------
  const citeBtns = (allowed) => (h) => h.replace(/\[p\.?\s*(\d+(?:\s*[,–-]\s*\d+)*)\]|\(p\.?\s*(\d+)\)/gi, (m, a, b) => {
    const nums = (a || b).split(/\s*[,–-]\s*/).map(Number), ok = nums.filter((n) => allowed.has(n));
    if (!ok.length) return '';
    return ok.map((n) => `<button class="cite" data-p="${n - 1}">p.${n}</button>`).join('');
  });
  /** Efai 2.0: answers as readable text (efaimd.js): tables, lists, code, formulas; never raw "|" or "<br>" */
  function linkify(text, allowed) { return '<div class="md">' + L.efaimd.render(text, citeBtns(allowed)) + '</div>'; }
  /** a streaming answer: the same look, citations hidden until it is complete */
  const liveTo = (bot, t) => { let d = bot.firstElementChild; if (!d || !d._parts || bot.childElementCount !== 1) { bot.innerHTML = '<div class="md"></div>'; d = bot.firstElementChild; } L.efaimd.into(d, t.replace(/\[p\.?\s*\d+(?:\s*[,–-]\s*\d+)*\]/gi, '').replace(/\[(?:p\.?[\d,–\s-]*)?$/i, '')); };
  function addMsg(role, html, cls) { const d = document.createElement('div'); d.className = 'msg ' + role + (cls ? ' ' + cls : ''); d.innerHTML = html; $('ch-msgs').appendChild(d); $('ch-msgs').scrollTop = $('ch-msgs').scrollHeight; return d; }
  function renderHist() {
    $('ch-msgs').innerHTML = ''; { const cb = $('ch-cont'); if (cb) cb.classList.toggle('hidden', !st.hist.length || !L.efaiTab); } talk();
    if (!st.hist.length) addMsg('bot', '<p>' + (isComic() ? T('Ask me about this page. I look at the picture: the scene, the characters, the speech bubbles.', 'Bu sayfa hakkında sor. Resme bakarım: sahneye, karakterlere, konuşma balonlarına.') : T('Ask me anything about this book. I look up the relevant passages, then answer from them and show the pages I used.', 'Bu kitap hakkında istediğini sor. İlgili bölümleri bulur, onlara dayanarak yanıtlar ve kullandığım sayfaları gösteririm.')) + '</p>', 'hello');
    for (const m of st.hist) { if (m.role === 'user') addMsg('user', '<p>' + esc(m.text) + '</p>'); else addMsg('bot', linkify(m.text, new Set(m.pages || [])) + sourcesHtml(m.pages || [], m.cited, m.offline)); }
    if (L.evidence && st.idx) L.evidence.mark($('ch-msgs'), st.idx);
  }
  const sourcesHtml = (pages, cited, offline) => (pages && pages.length ? `<div class="srcs"><span>${offline ? T('Closest pages', 'En yakın sayfalar') : T('Pages used', 'Kullanılan sayfalar')}:</span> ${pages.slice(0, 8).map((n) => `<button class="cite alt" data-p="${n - 1}">p.${n}</button>`).join('')}</div>` : '');

  // ---- context for a question -------------------------------------------------------------------------
  function gather(q, idx, extra, o = {}) {
    if (o.upTo != null) { const out = []; let n = 0; for (const c of idx.search(o.search || q, 60)) { if (c.page > o.upTo || n > BUDGET || out.length >= 10) continue; const x = c.text.replace(/\s+/g, ' ').trim(); out.push({ page: c.page, text: x }); n += x.length; } out.sort((a, b) => a.page - b.page); out.hits = out.length; return out; }
    const cur = curPage(), pm = /(?<![\p{L}\p{N}])(?:page|p\.|sayfa|s\.)\s*(\d{1,4})(?!\d)/iu.exec(q) || /(?<!\d)(\d{1,4})\s*\.?\s*sayfa/iu.exec(q);
    const here = /(?<![\p{L}])(?:this page|current page|bu sayfa|şu sayfa|bulunduğum sayfa|okuduğum sayfa|ekrandaki sayfa)/iu.test(q) || /(?<![\p{L}])(?:this (?:paragraph|section|part)|explain like|beginner|bu (?:paragraf|bölüm|kısım)|yeni başlayan|sade(?:ce)? anlat|basitçe anlat)/iu.test(q);
    const broad = /summar|özet|overview|about this (book|document)|what is this|conclusion|sonuç|main (idea|argument|point)|key (concept|point|idea)|important concept|takeaway|action item|ne anlat|neyi anlat|konusu|ana (fikir|düşünce|tema)|temel (kavram|fikir)|önemli (kavram|nokta)|kavramlar|hakkında (kısaca|genel)|kitap(ta)? ne/iu.test(q);
    const parts = []; let used = 0; const push = (page, text) => { const t = text.replace(/\s+/g, ' ').trim(); if (!t || used > BUDGET) return; const room = Math.min(t.length, BUDGET - used); parts.push({ page, text: t.slice(0, room) }); used += room; };
    if (pm) { const n = Math.min(idx.pages.size ? Math.max(...idx.pages.keys()) + 1 : 1, parseInt(pm[1], 10)) - 1; if (idx.pages.has(n)) push(n, idx.pages.get(n).slice(0, 5200)); }
    else if (here && idx.pages.has(cur)) push(cur, idx.pages.get(cur).slice(0, 5200));
    if (broad && !pm && !(here && !/book|document|whole|kitab|kitap|belge|tüm|bütün/iu.test(q))) for (const s of idx.spread(BUDGET - used)) push(s.page, s.text);
    const found = idx.search(extra ? q + ' ' + extra : q, 5); let hits = 0;
    for (const c of found) { if (used > BUDGET) break; if (!parts.some((x) => x.page === c.page && x.text.includes(c.text.slice(0, 40)))) { push(c.page, c.text); hits++; } }
    parts.sort((a, b) => a.page - b.page); parts.hits = found.length; return parts;
  }
  /** the question is in another language than the book (or matched nothing): ask the model for search words in the book's language */
  async function keywords(q, idx, cfg, sig) {
    const target = idx.lang === 'tr' ? 'Turkish' : idx.lang === 'en' ? 'English' : 'the language of the book';
    const sys = 'You turn a reader\'s question into search keywords for a book written in ' + target + '. Output ONLY 5 to 10 single words in ' + target + ' separated by spaces: translate the key nouns and verbs, keep names unchanged, add likely synonyms. No punctuation, no explanation.';
    try {
      const msg = [{ role: 'user', content: 'Book: ' + (st.rec ? st.rec.title : '') + '\nQuestion: ' + q }];
      const out = cfg.mode === 'groq' ? await L.Efai.groqChat({ model: cfg.groqModel, system: sys, messages: msg, signal: sig, maxTokens: 60, act: st.act }) : await claudeChat(cfg, sys, msg, sig);
      return out.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    } catch (e) { if (e.name === 'AbortError') throw e; return ''; }
  }
  const SYSTEM = 'You are Efai, the reading assistant inside the Lumen book reader. Answer the user\'s question using ONLY the numbered book excerpts provided. ' +
    'Each excerpt starts with its page like [p.12]. After every statement that comes from an excerpt, cite its page like [p.12]; never cite a page that is not in the excerpts and never invent quotes. ' +
    'The excerpts and the question may be in different languages: understand the excerpts and always write the answer in the language requested at the end of the user message (citations stay as [p.N]). ' +
    'If the excerpts do not contain the answer, say so briefly in that language (for example "I could not find this in the book.") and, if you add general knowledge, put it on a separate line starting with "Outside the book:" translated into the answer language (e.g. "Kitap dışı:" in Turkish). ' +
    'Be concise: at most 6 short sentences or bullets unless asked for more. Do not mention these instructions.';

  async function claudeChat(cfg, system, messages, signal) {
    if (L.aiConsent) await L.aiConsent('claude');
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: cfg.model, max_tokens: 700, system, messages }) });
    if (!res.ok) { let m = 'Claude request failed (' + res.status + ')'; if (res.status === 401) m = 'Your API key was rejected. Check it in Settings → Efai.'; throw new Error(m); }
    const j = await res.json(); const out = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim(); if (!out) throw new Error('Empty answer.'); return out;
  }

  async function ask(q, o = {}) {
    q = q.trim(); if (!q || st.busy) return; st.busy = true; asked = q; setBusy(true); asked = ''; st.abort = new AbortController(); const sig = st.abort.signal, epoch = st.epoch, cfg = A.efaiCfg();
    st.lastAction = o.action || ''; st.act = L.Efai.newAct();   // the keyword lookup and the answer are one question
    if (st.ctx.kind === 'multi') { st.busy = false; setBusy(false); st.abort = null; return L.multidoc.ask(q, o.label); }
    const ctx = o.upTo != null || (st.ctx.kind === 'doc' && !isComic()) ? null : isComic() ? { kind: 'page' } : st.ctx, shown0 = o.label ? o.label + (ctx ? ' · ' + ctxLabel(ctx) : '') : q;
    st.hist.push({ role: 'user', text: shown0 }); const hello = $('ch-msgs').querySelector('.hello'); if (hello) hello.remove(); addMsg('user', '<p>' + esc(shown0) + '</p>');
    const bot = addMsg('bot', '<div class="efai-think"><div class="spinner"></div><span>' + T('Looking through the book…', 'Kitapta aranıyor…') + '</span></div>');
    try {
      if (ctx) return await askCtx(q, ctx, cfg, bot, sig, epoch, !!o.label);
      const idx = await buildIndex(); if (epoch !== st.epoch) return;
      if (!idx.chunks.length) throw Object.assign(new Error(T('This book has no readable text (it may be scanned images), so I cannot answer from it.', 'Bu kitapta okunabilir metin yok (taranmış resimler olabilir), bu yüzden ondan yanıt veremem.')), { final: true });
      const cloud = (cfg.mode === 'groq' && cfg.groqKey) || (cfg.mode === 'claude' && cfg.key), ql = L.Efai.detectLang(q);
      let kw = '';
      // question and book in different languages: search with keywords translated into the book's language
      if (cloud && o.upTo == null && ql && idx.lang && ql !== idx.lang) kw = await keywords(q, idx, cfg, sig);
      let parts = gather(q, idx, kw, o);
      if (cloud && o.upTo == null && !kw && !parts.hits && !parts.length) { kw = await keywords(q, idx, cfg, sig); if (kw) parts = gather(q, idx, kw); }
      if (epoch !== st.epoch) return;
      if (!parts.length && o.upTo == null) { // nothing matched: still give the model the page being read and an outline of the book rather than a dead end
        const cp = curPage(); if (idx.pages.has(cp)) parts.push({ page: cp, text: idx.pages.get(cp).replace(/\s+/g, ' ').slice(0, 3500) });
        for (const s of idx.spread(4500)) if (!parts.some((x) => x.page === s.page)) parts.push(s);
        parts.sort((a, b) => a.page - b.page);
      }
      if (!parts.length) throw Object.assign(new Error(o.upTo != null ? T('That name does not appear in the pages you have read so far.', 'Bu ad, şu ana kadar okuduğun sayfalarda geçmiyor.') : T('I could not find anything about that in the book.', 'Bu konuda kitapta bir şey bulamadım.')), { final: true });
      const pages = [...new Set(parts.map((p) => p.page + 1))];
      if (!cloud) { // offline fallback: show the closest passages
        const msg = (cfg.mode === 'device' ? T('On-device mode shows the closest passages instead of a written answer.', 'Cihaz içi modda yazılı yanıt yerine en yakın bölümler gösterilir.') : T('Add your free Groq key in Settings → Efai to get written answers.', 'Yazılı yanıt için Ayarlar → Efai bölümünden Groq anahtarı ekle.')) + '\n\n' + parts.slice(0, 4).map((p) => '**p.' + (p.page + 1) + '** ' + p.text.slice(0, 280) + '…').join('\n\n');
        st.hist.push({ role: 'bot', text: msg.replace(/\*\*p\.(\d+)\*\*/g, '[p.$1]'), pages: parts.slice(0, 4).map((p) => p.page + 1), offline: true }); saveHist(); bot.remove(); renderHist(); return;
      }
      const ex = parts.map((p) => `[p.${p.page + 1}] ${p.text}`).join('\n\n'), prior = st.hist.slice(0, -1).filter((m) => m.text).slice(-4).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 500) }));
      const user = `Book excerpts:\n${ex}\n\nQuestion: ${q}\n${lang(q, !!o.label)}`, sent = Math.round((SYSTEM.length + user.length + prior.reduce((a, m) => a + m.content.length, 0)) / 3.6);
      bot.innerHTML = '<div class="efai-think"><div class="spinner"></div><span>' + T('Efai is thinking…', 'Efai düşünüyor…') + '</span></div>';
      let out;
      if (cfg.mode === 'groq') out = await L.Efai.groqChat({ key: cfg.groqKey, model: cfg.groqModel, system: SYSTEM, messages: prior.concat([{ role: 'user', content: user }]), signal: sig, maxTokens: 600, act: st.act, onDelta: (t) => { if (epoch === st.epoch) { liveTo(bot, t); feel('part', t.length); $('ch-msgs').scrollTop = $('ch-msgs').scrollHeight; } } });
      else out = await claudeChat(cfg, SYSTEM, prior.concat([{ role: 'user', content: user }]), sig);
      if (epoch !== st.epoch) return;
      const allowed = new Set(pages), cited = [...out.matchAll(/p\.?\s*(\d+)/gi)].map((m) => +m[1]).filter((n) => allowed.has(n)), shown = [...new Set(cited.length ? cited : pages)];
      st.hist.push({ role: 'bot', text: out, pages: pages, cited: shown, tokens: sent }); saveHist(); bot.remove(); renderHist();
      const last = $('ch-msgs').lastElementChild; if (last) { const f = document.createElement('div'); f.className = 'foot'; f.textContent = T('Answered from {0} pages of this book', 'Bu kitabın {0} sayfasına bakarak yanıtladı').replace('{0}', new Set(pages).size); f.title = sent.toLocaleString() + ' tokens · ' + (cfg.mode === 'groq' ? cfg.groqModel : cfg.model); last.appendChild(f); }
    } catch (e) {
      if (e.scan) { st.hist.pop(); bot.remove(); const um = $('ch-msgs').querySelectorAll('.msg.user'); if (um.length) um[um.length - 1].remove(); setTimeout(() => visionAsk(q + '\nThis page has no text layer (it is a scan or a photo). Answer from what is visible on the page.', o.label || q), 0); return; }
      feel(e.name === 'AbortError' ? 'cancel' : 'error', e.offline ? 'network' : 'model');
      st.hist.pop(); if (e.name === 'AbortError' || epoch !== st.epoch) { bot.remove(); if (!$('ch-msgs').children.length) renderHist(); return; }
      bot.className = 'msg bot err'; bot.innerHTML = '<p>' + esc(e.message) + '</p>' + (e.final ? '' : '<button class="retry btn small" data-q="' + esc(q) + '" data-l="' + esc(o.label || '') + '">' + T('Try again', 'Tekrar dene') + '</button>');
      if (/^Efai (stays on|telefonda)/.test(e.message) || e.final) { /* nothing to retry */ }
    } finally { st.busy = false; st.abort = null; setBusy(false); }
  }
  const ctxLabel = (c) => (c.kind === 'sel' ? T('selection', 'seçim') : c.kind === 'page' ? T('page', 'sayfa') + ' ' + (curPage() + 1) : (c.chap ? '“' + c.chap + '”, ' : '') + T('pages', 'sayfalar') + ' ' + c.range[0] + '–' + c.range[1]);
  async function askCtx(q, ctx, cfg, bot, sig, epoch, made) {
    const parts = await ctxParts(ctx); if (epoch !== st.epoch) return;
    if (!parts.length && ctx && ctx.kind === 'page' && st.src && st.src.render && cfg.mode !== 'device') throw Object.assign(new Error('scan'), { scan: true });   // no text layer: look at the page as a picture instead
    if (!parts.length) throw Object.assign(new Error(T('There is no readable text here (it may be a scanned page). Try “Analyze the image” or text recognition (OCR).', 'Burada okunabilir metin yok (taranmış sayfa olabilir). “Görseli analiz et”i ya da metin tanımayı (OCR) dene.')), { final: true });
    const cloud = (cfg.mode === 'groq' && cfg.groqKey) || (cfg.mode === 'claude' && cfg.key);
    if (!cloud) { const msg = T('On-device mode cannot write answers. Here is the text Efai would use:', 'Cihaz içi mod yazılı yanıt üretemez. Efai’nin kullanacağı metin:') + '\n\n' + parts.slice(0, 3).map((p) => '[p.' + (p.page + 1) + '] ' + p.text.slice(0, 600)).join('\n\n'); st.hist.push({ role: 'bot', text: msg, pages: parts.map((p) => p.page + 1), offline: true }); saveHist(); bot.remove(); renderHist(); return; }
    const pages = [...new Set(parts.map((p) => p.page + 1))], ex = parts.map((p) => `[p.${p.page + 1}]${p.around ? ' (context only)' : ''} ${p.text}`).join('\n\n');
    const user = `${ctx.kind === 'sel' ? 'Selected text' : 'Document text'} (${ctxLabel(ctx)}):\n${ex}\n\nTask: ${q}\n${lang(q, made)}`;
    // 2.5: the last exchange goes along, so a follow-up such as "shorter" or "another example" knows what it refers to
    const h = st.hist.slice(0, -1), pq = h[h.length - 2], pa = h[h.length - 1];       // only a complete question + answer pair (both APIs want user/assistant turns)
    const prior = pq && pa && pq.role === 'user' && pa.role !== 'user' && pq.text && pa.text && !pa.offline ? [{ role: 'user', content: pq.text.slice(0, 600) }, { role: 'assistant', content: pa.text.slice(0, 600) }] : [];
    bot.innerHTML = '<div class="efai-think"><div class="spinner"></div><span>' + T('Efai is thinking…', 'Efai düşünüyor…') + '</span></div>';
    let out;
    if (cfg.mode === 'groq') out = await L.Efai.groqChat({ model: cfg.groqModel, system: CTX_SYSTEM, messages: prior.concat([{ role: 'user', content: user }]), signal: sig, maxTokens: 900, act: st.act, onDelta: (t) => { if (epoch === st.epoch) { liveTo(bot, t); feel('part', t.length); $('ch-msgs').scrollTop = $('ch-msgs').scrollHeight; } } });
    else out = await claudeChat(cfg, CTX_SYSTEM, prior.concat([{ role: 'user', content: user }]), sig);
    if (epoch !== st.epoch) return;
    const allowed = new Set(pages), cited = [...out.matchAll(/p\.?\s*(\d+)/gi)].map((m) => +m[1]).filter((n) => allowed.has(n));
    st.hist.push({ role: 'bot', text: out, pages, cited: [...new Set(cited.length ? cited : pages)] }); saveHist(); bot.remove(); renderHist();
    if (st.lastAction === 'cards') offerCards(out, parts[0] ? parts[0].page : curPage());
  }
  function setBusy(b) { const sh = $('ch-send').closest('.sheet'); if (sh) sh.classList.toggle('ch-busy', b); $('ch-send').setAttribute('aria-label', b ? T('Stop', 'Durdur') : T('Send', 'Gönder')); feel(b ? 'ask' : 'done', { kind: asked ? L.EfaiWorld.kind(asked, { doc: true }) : 'document' }); $('ch-send').classList.toggle('stop', b); $('ch-in').disabled = false; }

  // 4.0: the same black hole as in the Efai tab (efailook.js draws it); it turns while Efai works and dims behind the conversation
  let hole = null, asked = ''; const feel = (w, d) => { if (hole) hole.feel(w, d); };
  const talk = () => { $('chat-sheet').classList.toggle('talk', !!st.hist.length); if (hole) hole.sync(); };
  new MutationObserver(() => { const on = !$('chat-sheet').classList.contains('hidden'); if (on && !hole && L.efaiLook && L.efaiLook.hole) hole = L.efaiLook.hole($('ch-bh'), $('chat-sheet')); if (hole) hole.show(on); }).observe($('chat-sheet'), { attributes: true, attributeFilter: ['class'] });

  const sentNote = (cfg) => (cfg.mode === 'claude' ? T('Only the parts needed for your question are sent to Claude, never the whole book.', 'Claude’a yalnızca soruna gereken bölümler gönderilir, kitabın tamamı asla.') : T('Only the parts needed for your question are sent to Efai, never the whole book.', 'Efai’ye yalnızca soruna gereken bölümler gönderilir, kitabın tamamı asla.'));
  // ---- open / close ----------------------------------------------------------------------------------
  async function open(o = {}) {
    const c = A.active(); if (!c || !c.src) return; const rec = A.current;
    const selText = o.sel !== undefined ? o.sel : ((A.hlSelectionText && A.hlSelectionText()) || ''), selPage = A.hlSelectionPage ? A.hlSelectionPage() : null;
    if (st.rec !== rec || st.src !== c.src) { st.epoch++; st.rec = rec; st.src = c.src; st.idx = null; st.building = null; st.hist = loadHist(); st.ctx = { kind: 'page' }; }
    st.sel = selText && selText.trim() ? { text: selText.trim(), page: selPage != null ? selPage : curPage() } : null;
    st.ctx = o.kind ? { kind: o.kind } : st.sel ? { kind: 'sel' } : (st.ctx.kind === 'sel' ? { kind: 'page' } : st.ctx);
    hide('efai-sheet'); show('chat-sheet'); renderHist(); const cfg = A.efaiCfg();
    if (L.credits) { const old = document.querySelector('#chat-sheet .cr-welcome'); if (old) old.remove(); L.credits.refresh().then(() => { const g = L.credits.giftNote(); if (g && !$('chat-sheet').classList.contains('hidden')) $('ch-msgs').before(g); }); }
    $('ch-in').placeholder = T('Ask about this book...', 'Bu kitap hakkında sor...');
    $('ch-sub').textContent = rec.title.length > 34 ? rec.title.slice(0, 33) + '…' : rec.title;
    renderCtx();
    const cloud = (cfg.mode === 'groq' && cfg.groqKey) || (cfg.mode === 'claude' && cfg.key);
    $('ch-note').textContent = cloud ? sentNote(cfg) : (cfg.mode === 'device' ? T('On-device mode: Efai shows the closest passages. Choose Groq Cloud in Settings for written answers.', 'Cihaz içi mod: Efai en yakın bölümleri gösterir. Yazılı yanıt için Ayarlar’dan Groq Cloud’u seç.') : T('Add your free Groq key in Settings → Efai for written answers. Until then you get the closest passages.', 'Yazılı yanıt için Ayarlar → Efai bölümüne Groq anahtarı ekle. O zamana kadar en yakın bölümler gösterilir.'));
    if (isComic()) { $('ch-note').textContent = T('Efai looks at the picture of the page you are on. Nothing else is sent.', 'Efai, bulunduğun sayfanın resmine bakar. Başka bir şey gönderilmez.'); return; }
    buildIndex().then((i) => { if (!st.busy) $('ch-note').textContent = (cloud ? sentNote(cfg) : $('ch-note').textContent.replace(/^Reading.*$/, '')) + (i.chunks.length ? '' : T(' This book has no readable text.', ' Bu kitapta okunabilir metin yok.')); }).catch(() => {});
  }
  $('efai-chat').onclick = () => open({ kind: 'doc' });
  $('ch-ctx').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const k = b.dataset.c;
    if (k === 'multi') { const ok = await L.multidoc.pick(st.rec && st.rec.id); if (!ok) return; st.ctx = { kind: 'multi' }; renderCtx(); return; }
    st.ctx = { kind: k }; if (k === 'range') setTimeout(() => $('ch-rin').focus(), 60); renderCtx(); if (k === 'chap') showChapters();
  });
  $('ch-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.tab = b.dataset.t; renderCtx(); } });
  const useRange = () => { const n = st.src ? st.src.count : 1, m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec($('ch-rin').value); if (!m) { A.toast(T('Type pages like 12-18.', 'Sayfaları 12-18 gibi yaz.')); return; } let a = Math.max(1, Math.min(n, +m[1])), b = Math.max(1, Math.min(n, +(m[2] || m[1]))); if (a > b) [a, b] = [b, a]; if (b - a > 29) { b = a + 29; A.toast(T('At most 30 pages at a time.', 'Tek seferde en çok 30 sayfa.')); } st.ctx = { kind: 'range', range: [a, b] }; renderCtx(); };
  $('ch-rgo').onclick = useRange; $('ch-rin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useRange(); } });
  { const hb = $('hl-efai'); if (hb) hb.onclick = () => { const t = (A.hlSelectionText && A.hlSelectionText()) || '', pg = A.hlSelectionPage ? A.hlSelectionPage() : null; const x = $('hl-x'); if (x) x.click(); open({ sel: t, kind: t ? 'sel' : 'page' }); if (pg != null && st.sel) st.sel.page = pg; }; }
  // the same conversation goes on in the Efai tab, with the book at hand
  { const b = document.createElement('button'); b.id = 'ch-cont'; b.type = 'button'; b.className = 'icon-btn hidden'; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>'; b.title = T('Continue in the Efai tab', 'Efai sekmesinde sürdür'); b.setAttribute('aria-label', b.title); $('ch-clear').before(b);
    b.onclick = async () => { const id = st.rec && st.rec.id; if (!id || st.busy || !L.efaiTab) return; hide('chat-sheet'); A.closeReader(); L.hub.setTab('efai'); L.efaiTab.fromBook(id); }; }
  $('ch-close').onclick = () => hide('chat-sheet');
  $('chat-sheet').addEventListener('click', (e) => { if (e.target === $('chat-sheet')) hide('chat-sheet'); });
  $('ch-clear').onclick = async () => { if (!st.hist.length) return; if (await L.confirmSheet('Clear this conversation?', 'Clear')) { st.hist = []; saveHist(); renderHist(); } };
  $('ch-form').addEventListener('submit', (e) => { e.preventDefault(); if (st.busy) { st.abort && st.abort.abort(); return; } const q = $('ch-in').value; $('ch-in').value = ''; $('ch-in').style.height = ''; ask(q); });
  $('ch-in').addEventListener('input', (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px'; });
  $('ch-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('ch-form').requestSubmit(); } });
  $('ch-quick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) runAction(b); });
  $('ch-msgs').addEventListener('click', (e) => { const cp = e.target.closest('.md-copy'); if (cp) { const code = cp.closest('.md-code').querySelector('code').textContent; (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => { cp.textContent = L.i18n.t('Copied'); }, () => {}); return; } const c = e.target.closest('.cite'); if (c) { const p = parseInt(c.dataset.p, 10), claim = L.evidence ? L.evidence.claimOf(c) : ''; return void (claim ? L.evidence.show(p, claim) : goPage(p)); } const r = e.target.closest('.retry'); if (r) { r.closest('.msg').remove(); ask(r.dataset.q, r.dataset.l ? { label: r.dataset.l } : {}); } });
  A.hooks.opened && 0;
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); st.epoch++; if (st.abort) st.abort.abort(); st.rec = st.src = st.idx = st.building = null; st.hist = []; hide('chat-sheet'); };
  A.chat = { ask, open, state: st, gather, visionAsk, ctxParts, addMsg, setBusy, lang, uiLang, BUDGET, claudeChat, renderCtx, goPage };
})();
