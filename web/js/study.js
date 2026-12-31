/* Lumen 0.10 - study mode (screen). Turns the open PDF into a quiz + flashcard deck that lives on the phone:
 *  - question banks are parsed locally (no AI needed),  - text books are cut into sections and questions are written section by
 *  section by Groq, each one checked against the book text,  - repetition (Leitner boxes), exams with a timer, weak topics. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, C = L.StudyCore, $ = (id) => document.getElementById(id), esc = A.esc;
  /** AI-written study text (questions, options, explanations): formulas and stray HTML shown as readable text (efaimd.js), then escaped */
  const mx = (v) => esc(L.efaimd ? L.efaimd.texInline(L.efaimd.html(String(v == null ? '' : v))).replace(/\*\*(.+?)\*\*/g, '$1') : v);
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const S = { rec: null, src: null, deck: null, pages: null, view: 'home', gen: null, ses: null, busy: '', note: '', epoch: 0, topic: '' };
  const DEF = { model: 'openai/gpt-oss-120b', n: 10, timed: true, types: ['mcq', 'cards'], diff: 2 };
  const cfgGet = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem('lumen.study.cfg') || '{}')); } catch (e) { return Object.assign({}, DEF); } };
  const cfgSet = (o) => { try { localStorage.setItem('lumen.study.cfg', JSON.stringify(Object.assign(cfgGet(), o))); } catch (e) { /* ignore */ } };
  const key = () => 'lumen.study.' + S.rec.id;
  const save = () => { try { L.kv.setItem(key(), JSON.stringify(S.deck)); return true; } catch (e) { A.toast(T('Storage is full: the deck could not be saved.', 'Depolama dolu: deste kaydedilemedi.')); return false; } };
  const load = () => { try { const d = JSON.parse(L.kv.getItem(key()) || 'null'); return d && d.v === 1 ? d : null; } catch (e) { return null; } };
  const goPage = (p) => { $('study-sheet').classList.add('hidden'); if (A.mode === 'viewer') A.viewer.goTo(p, true); else if (A.reader) A.reader.goTo(p); };
  const pct = (x) => Math.round(x * 100) + '%';
  const LET = 'ABCDE';

  // ---- reading the book -------------------------------------------------------------------------------------------
  async function readPages(note) {
    if (S.pages && S.pages.src === S.src) return S.pages.list;
    const out = [], src = S.src, ep = S.epoch;
    for (let i = 0; i < src.count; i++) { if (ep !== S.epoch) throw new Error('closed'); let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } out.push(t); if (i % 4 === 0) { note && note(i + 1, src.count); await tick(); } }
    S.pages = { src, list: out }; return out;
  }
  const mkItem = (o) => Object.assign({ id: S.deck.seq++, box: 0, due: 0, n: 0, ok: 0, bad: 0 }, o);

  async function prepare() {
    S.view = 'prep'; render();
    try {
      const pages = await readPages((i, n) => { S.note = T(`Reading the book… ${i} of ${n}`, `Kitap okunuyor… ${i} / ${n}`); const el = $('sd-prep-note'); if (el) el.textContent = S.note; });
      const an = C.analyze(pages), d = { v: 1, kind: an.kind, lang: an.lang, subject: '', title: S.rec.title, created: Date.now(), seq: 1, items: [], secDone: {}, bank: null, limit: 12 };
      S.deck = d;
      if (an.bank) { d.bank = { total: an.bank.items.length, resolved: an.bank.resolved, hasKey: an.bank.hasKey }; for (const b of an.bank.items) if (an.kind === 'qbank' || b.a >= 0) d.items.push(mkItem({ t: 'q', q: b.q, o: b.o, a: b.a, e: b.e, p: b.p, tp: b.tp, fig: b.fig, src: 'bank' })); }
      save(); S.view = 'home'; render();
    } catch (e) { if (e.message !== 'closed') { S.view = 'home'; S.deck = null; $('sd-body').innerHTML = `<p class="note">${esc(e.message)}</p>`; } }
  }

  // ---- talking to the model -----------------------------------------------------------------------------------------
  const cloudOk = () => A.efaiCfg().mode !== 'device';
  async function ai(system, user, o = {}) {
    for (let attempt = 0; ; attempt++) {
      try { return await L.Efai.groqChat({ model: o.model || cfgGet().model, system, messages: [{ role: 'user', content: user }], signal: o.signal, act: o.act, maxTokens: o.maxTokens || 1400, temperature: o.temperature == null ? 0.3 : o.temperature, effort: o.effort }); }
      catch (e) {
        if (e.name === 'AbortError' || attempt >= 3 || e.status !== 429) throw e;
        const m = /try again in ([\d.]+)\s*(ms|s|m)/i.exec(e.upstream || ''), wait = Math.min(60, m ? (+m[1]) * (m[2] === 'ms' ? 0.001 : m[2] === 'm' ? 60 : 1) + 1.5 : 22);
        if (o.onWait) o.onWait(Math.ceil(wait)); await new Promise((r, j) => { const t = setTimeout(r, wait * 1000); if (o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); j(Object.assign(new Error('abort'), { name: 'AbortError' })); }); });
      }
    }
  }
  async function subjectOf(pages, signal, act) {
    const d = S.deck; if (d.subject) return d.subject; const mid = Math.floor(pages.length / 2), snip = [pages[Math.min(1, pages.length - 1)], pages[mid], pages[Math.max(0, pages.length - 2)]].map((t) => (t || '').replace(/\s+/g, ' ').slice(0, 350)).join(' | ');
    try { const out = await ai('Reply with ONLY JSON {"subject":"the school/university subject of this book in 1-4 words, in the language of the text"}', 'Title: ' + S.rec.title + '\nSamples: ' + snip, { model: 'openai/gpt-oss-20b', maxTokens: 80, temperature: 0, signal, act }); const j = C.parseJson(out); d.subject = String((j && j.subject) || '').slice(0, 40) || S.rec.title; } catch (e) { if (e.name === 'AbortError') throw e; d.subject = S.rec.title; }
    return d.subject;
  }

  // ---- generating questions from a text book ----------------------------------------------------------------------------
  async function generate(more) {
    if (S.gen || !cloudOk()) return; const ep = S.epoch, ctl = new AbortController(), d = S.deck, cfg = cfgGet(), act = L.Efai.newAct();   // one task: its calls share questions
    S.gen = { ctl, done: 0, total: 0, msg: T('Reading the book…', 'Kitap okunuyor…'), err: '', added: 0, dropped: 0 }; if (more) d.limit = (d.limit || 12) + 12; save(); render();
    try {
      const pages = await readPages((i, n) => { S.gen.msg = T(`Reading the book… ${i} of ${n}`, `Kitap okunuyor… ${i} / ${n}`); paintGen(); });
      const rg = S.genRange, secs = C.pickSections(C.sections(pages).filter((x) => !rg || (x.p0 + 1 >= rg[0] && x.p0 + 1 <= rg[1])), 60), todo = secs.filter((s) => !((s.id + (cfg.types.join('') + cfg.diff)) in d.secDone) && !(cfg.types.join('') === 'mcqcards' && cfg.diff === 2 && s.id in d.secDone)).slice(0, Math.max(0, d.limit - Object.keys(d.secDone).length));
      if (!secs.length) throw Object.assign(new Error(T('I could not find enough teachable text in this book.', 'Bu kitapta çalışma sorusu çıkarılacak kadar metin bulamadım.')), { final: true });
      S.gen.total = todo.length; if (!todo.length) { S.gen = null; render(); A.toast(T('Every selected section is done. Tap “More questions”.', 'Seçilen tüm bölümler tamam. “Daha fazla soru”ya dokun.')); return; }
      const subject = await subjectOf(pages, ctl.signal, act); let fails = 0;
      for (const sec of todo) {
        if (ep !== S.epoch || ctl.signal.aborted) break; S.gen.msg = T(`Writing questions · pages ${sec.p0 + 1}-${sec.p1 + 1}`, `Sorular yazılıyor · sayfa ${sec.p0 + 1}-${sec.p1 + 1}`); paintGen();
        try {
          const nq = sec.text.length > 1500 ? 5 : 3, nc = sec.text.length > 1500 ? 2 : 1, lang = L.Efai.detectLang(sec.text) || d.lang, prompt = C.genPrompt(sec, subject, nq, nc, lang, { types: cfg.types, diff: cfg.diff }); let res = null;
          for (let t = 0; t < 2 && !res; t++) { const reply = await ai(C.GEN_SYSTEM, prompt, { signal: ctl.signal, act, effort: cfg.model.endsWith('120b') ? 'medium' : 'low', maxTokens: 1800, onWait: (s) => { S.gen.msg = T(`The free AI quota is full, continuing in ${s} s…`, `Ücretsiz yapay zekâ kotası doldu, ${s} sn sonra devam…`); paintGen(); } }); const v = C.validate(reply, sec, d.items, true, lang); if (v.dropped !== -1) res = v; }
          if (res) { for (const it of res.items) { d.items.push(mkItem(Object.assign(it, { p: sec.p0, tp: res.topic || 'Genel', src: 'ai' }))); S.gen.added++; } S.gen.dropped += res.dropped; fails = 0; }
          d.secDone[cfg.types.join('') === 'mcqcards' && cfg.diff === 2 ? sec.id : sec.id + cfg.types.join('') + cfg.diff] = res ? res.items.length : 0; if (!res) fails++;
        } catch (e) { if (e.name === 'AbortError') break; if (e.credits) throw Object.assign(e, { final: true }); if (!sec.retried && (e.offline || e.status >= 500)) { sec.retried = true; todo.push(sec); await new Promise((r) => setTimeout(r, 2500)); continue; } S.gen.err = e.message; if (++fails >= 3) break; }
        S.gen.done++; save(); if (ep === S.epoch) paintGen(true);
      }
      if (fails >= 3 && !S.gen.err) S.gen.err = T('The model did not return usable answers. Try again later.', 'Model kullanılabilir yanıt vermedi. Sonra tekrar dene.');
    } catch (e) { if (e.name !== 'AbortError' && e.message !== 'closed') S.gen = Object.assign(S.gen || {}, { err: e.message }); }
    const g = S.gen; S.gen = null; if (ep !== S.epoch) return; if (g && g.err) A.toast(g.err, 4200); else if (g) A.toast(T(`${g.added} new items added.`, `${g.added} yeni öğe eklendi.`) + (g.dropped > 0 ? T(` ${g.dropped} were dropped by the accuracy check.`, ` ${g.dropped} tanesi doğruluk denetiminde elendi.`) : ''), 3600); render();
  }
  async function solveMissing() {
    if (S.gen || !cloudOk()) return; const ep = S.epoch, ctl = new AbortController(); S.gen = { ctl, done: 0, total: 0, msg: '', err: '', added: 0, dropped: 0, solve: true };
    const todo = S.deck.items.filter((x) => x.t === 'q' && x.a < 0 && !x.fig), act = L.Efai.newAct(); S.gen.total = Math.ceil(todo.length / 6); render();
    try {
      for (let i = 0; i < todo.length && !ctl.signal.aborted && ep === S.epoch; i += 6) {
        const batch = todo.slice(i, i + 6); S.gen.msg = T(`Solving questions ${i + 1}-${i + batch.length} of ${todo.length}`, `Sorular çözülüyor ${i + 1}-${i + batch.length} / ${todo.length}`); paintGen();
        const out = C.parseSolve(await ai(C.SOLVE_SYSTEM, C.solvePrompt(batch), { signal: ctl.signal, act, effort: 'medium', maxTokens: 900, temperature: 0, onWait: (s) => { S.gen.msg = T(`Quota full, continuing in ${s} s…`, `Kota doldu, ${s} sn sonra devam…`); paintGen(); } }), batch.length);
        batch.forEach((it, k) => { if (out[k]) { it.a = out[k].a; it.e = it.e || out[k].e; it.src = 'ai-solved'; S.gen.added++; } }); S.gen.done++; save();
      }
    } catch (e) { if (e.name !== 'AbortError') A.toast(e.message, 4000); }
    const g = S.gen; S.gen = null; if (ep === S.epoch) { if (g && g.added) A.toast(T(`${g.added} questions solved by AI. Double-check them.`, `${g.added} soru yapay zekâ ile çözüldü. Kontrol et.`), 4200); render(); }
  }

  // ---- sessions -------------------------------------------------------------------------------------------------------------
  function start(mode, o = {}) {
    const cfg = cfgGet(), n = mode === 'exam' ? cfg.n : (o.n || 10), items = C.buildSession(S.deck.items, { mode, n, topic: o.topic || S.topic, only: o.only });
    if (!items.length) { A.toast(T('Nothing to study here yet.', 'Burada henüz çalışılacak bir şey yok.')); return; }
    S.ses = { mode, items, i: 0, res: [], t0: Date.now(), limit: mode === 'exam' && cfg.timed ? Math.round(items.filter((x) => x.t === 'q').length * 72) : 0, picked: null, shown: false, retried: new Set() };
    S.view = 'play'; render(); clearInterval(S.timer); if (S.ses.limit) S.timer = setInterval(() => { const left = S.ses ? S.ses.limit - Math.round((Date.now() - S.ses.t0) / 1000) : 0; const el = $('sd-timer'); if (el) el.textContent = fmtT(Math.max(0, left)); if (left <= 0) finish(); }, 1000);
  }
  const fmtT = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function cur() { return S.ses && S.ses.items[S.ses.i]; }
  function pick(k) {
    const s = S.ses, it = cur(); if (!it || s.picked != null) return; s.picked = k; const ok = k === it.a;
    s.res.push({ id: it.id, ok, pick: k }); C.grade(it, ok ? 2 : 0); save();
    if (s.mode !== 'exam') { s.shown = true; if (!ok && !s.retried.has(it.id)) { s.retried.add(it.id); s.items.push(it); } } render();
  }
  function rate(g) { const s = S.ses, it = cur(); if (!it) return; C.grade(it, g); s.res.push({ id: it.id, ok: g >= 2, pick: g, card: true }); if (g === 0 && !s.retried.has(it.id)) { s.retried.add(it.id); s.items.push(it); } save(); next(); }
  function next() { const s = S.ses; s.i++; s.picked = null; s.shown = false; s.typed = ''; s.score = 0; if (s.i >= s.items.length) return finish(); render(); }
  function finish() {
    clearInterval(S.timer); const s = S.ses; if (!s) return; s.done = true; s.secs = Math.round((Date.now() - s.t0) / 1000);
    const first = new Map(); for (const r of s.res) if (!first.has(r.id)) first.set(r.id, r); const f = [...first.values()];
    if (f.length) { S.deck.hist = (S.deck.hist || []).concat([{ t: Date.now(), m: s.mode, n: f.length, ok: f.filter((r) => r.ok).length, secs: s.secs }]).slice(-120); save(); } // learning history (Pagae 1.3)
    S.view = 'result'; render();
  }
  function endSession() { clearInterval(S.timer); S.ses = null; S.view = 'home'; render(); }

  // ---- drawing ----------------------------------------------------------------------------------------------------------------
  const KIND = () => ({ qbank: T('Question bank', 'Soru bankası'), text: T('Study text', 'Ders metni'), slides: T('Slides / short notes', 'Slayt / kısa notlar'), scan: T('Scanned pages', 'Taranmış sayfalar') });
  function render() {
    const body = $('sd-body'); if (!body || !S.rec) return; $('sd-sub').textContent = S.rec.title.length > 40 ? S.rec.title.slice(0, 39) + '…' : S.rec.title;
    $('sd-title').textContent = S.view === 'play' ? (S.ses.mode === 'exam' ? T('Exam', 'Sınav') : T('Study', 'Çalışma')) : S.view === 'result' ? T('Result', 'Sonuç') : T('Study mode', 'Çalışma modu');
    if (S.view === 'prep') body.innerHTML = `<div class="sd-prep"><div class="spinner"></div><p id="sd-prep-note">${esc(S.note || T('Reading the book…', 'Kitap okunuyor…'))}</p><p class="note">${T('Working out what kind of document this is.', 'Belgenin türü anlaşılıyor.')}</p></div>`;
    else if (S.view === 'play') body.innerHTML = playHtml(); else if (S.view === 'result') body.innerHTML = resultHtml(); else if (S.view === 'stats') body.innerHTML = statsHtml(); else if (S.view === 'add') body.innerHTML = addHtml(); else body.innerHTML = homeHtml();
    if (S.view === 'stats') $('sd-title').textContent = T('Progress', 'İlerleme'); else if (S.view === 'add') $('sd-title').textContent = T('Your cards', 'Kartların');
  }
  function homeHtml() {
    const d = S.deck; if (!d) return ''; const c = C.counts(d.items), cfg = cfgGet(), ts = C.topicStats(d.items.filter(C.usable)), noKey = d.items.filter((x) => x.t === 'q' && x.a < 0 && !x.fig).length, g = S.gen;
    if (d.kind === 'scan') return `<p class="sd-lead">${T('This PDF has no readable text (it looks scanned), so I cannot write questions from it yet. Text recognition (OCR) can read it on your phone.', 'Bu PDF’de okunabilir metin yok (taranmış görünüyor), bu yüzden henüz soru çıkaramıyorum. Telefonunda metin tanıma (OCR) ile okuyabilirsin.')}</p><button class="btn primary" data-a="ocr">${T('Recognise the text (OCR)', 'Metni tanı (OCR)')}</button><button class="btn ghost" data-a="reset">${T('Check again', 'Yeniden denetle')}</button>`;
    let h = `<div class="sd-kind"><span class="chip">${esc(KIND()[d.kind] || d.kind)}</span>${d.subject ? `<span class="chip">${esc(d.subject)}</span>` : ''}</div>`;
    if (d.kind === 'qbank' && d.bank) h += `<p class="sd-lead">${T(`Found ${d.bank.total} ready-made questions` + (d.bank.hasKey ? `, ${d.bank.resolved} with answers from the key.` : ', but no answer key.'), `${d.bank.total} hazır soru bulundu` + (d.bank.hasKey ? `, ${d.bank.resolved} tanesi cevap anahtarından eşleşti.` : ', ama cevap anahtarı yok.'))} ${T('No AI was used for this.', 'Bunun için yapay zekâ kullanılmadı.')}</p>`;
    h += `<div class="sd-stats"><div><b>${c.q}</b><span>${T('Questions', 'Soru')}</span></div><div><b>${c.c}</b><span>${T('Cards', 'Kart')}</span></div><div><b>${c.due}</b><span>${T('Due now', 'Tekrar')}</span></div><div><b>${c.total ? pct(c.mastered / c.total) : '0%'}</b><span>${T('Mastered', 'Öğrenildi')}</span></div></div>`;
    if (S.topic) h += `<div class="sd-filter"><span>${T('Topic', 'Konu')}: <b>${esc(S.topic === '-' ? T('General', 'Genel') : S.topic)}</b></span><button data-a="topic" data-v="">${T('All topics', 'Tüm konular')}</button></div>`;
    h += `<button class="btn ${c.q ? 'primary' : 'ghost'}" data-a="test" ${c.q ? '' : 'disabled'}>${T('Take a test', 'Test çöz')}${c.q ? ' · ' + Math.min(10, c.q) + ' ' + T('questions', 'soru') : ''}</button>`;
    h += `<div class="sd-row"><button class="btn ghost" data-a="exam" ${c.q >= 3 ? '' : 'disabled'}>${T('Start exam', 'Sınav başlat')}</button><button class="btn ghost" data-a="study" ${c.total ? '' : 'disabled'}>${T('Review all', 'Tümünü tekrar et')}${c.due ? ' · ' + c.due : ''}</button></div>`;
    h += `<div class="sd-row"><button class="btn ghost" data-a="cards" ${c.c ? '' : 'disabled'}>${T('Flashcards', 'Kartlar')}${c.c ? ' · ' + c.c : ''}</button>${c.s ? `<button class="btn ghost" data-a="short">${T('Short answers', 'Kısa cevap')} · ${c.s}</button>` : ''}</div>`;
    h += `<div class="sd-row"><button class="btn ghost" data-a="add">${T('Add my own cards', 'Kendi kartımı ekle')}</button><button class="btn ghost" data-a="stats">${T('Progress', 'İlerleme')}</button></div>`;
    h += `<div class="sd-exam"><span>${T('Exam length', 'Sınav uzunluğu')}</span><div class="seg" id="sd-n">${[10, 20, 40].map((n) => `<button data-a="n" data-v="${n}" class="${cfg.n === n ? 'on' : ''}">${n}</button>`).join('')}</div><label class="sd-sw"><input type="checkbox" data-a="timed" ${cfg.timed ? 'checked' : ''}> ${T('Timed (about 70 s per question)', 'Süreli (soru başı yaklaşık 70 sn)')}</label></div>`;
    if (noKey && d.kind === 'qbank') h += `<div class="sd-box"><b>${T(`${noKey} questions have no answer`, `${noKey} sorunun cevabı yok`)}</b><p class="note">${T('AI can solve them. These answers are labelled “AI” because they can be wrong.', 'Yapay zekâ çözebilir. Yanlış olabileceği için bu cevaplar “AI” etiketiyle gösterilir.')}</p><button class="btn small" data-a="solve" ${g || !cloudOk() ? 'disabled' : ''}>${T('Solve with AI', 'Yapay zekâ ile çöz')}</button></div>`;
    h += genBlock(d, g, cfg);
    if (ts.length > 1 || (ts.length === 1 && ts[0].topic !== '-')) h += `<h3>${T('Topics', 'Konular')}</h3><div class="sd-topics">${ts.slice(0, 14).map((t) => `<button data-a="topic" data-v="${esc(t.topic)}" class="${S.topic === t.topic ? 'on' : ''}"><span>${esc(t.topic === '-' ? T('General', 'Genel') : t.topic)}</span><i><u style="width:${Math.round((t.acc == null ? 0 : t.acc) * 100)}%"></u></i><em>${t.acc == null ? t.n : pct(t.acc)}</em></button>`).join('')}</div><p class="note">${T('Topics are sorted weakest first. Tap one to study only that topic.', 'Konular en zayıftan başlayarak sıralı. Birine dokunursan yalnızca o konuyu çalışırsın.')}</p>`;
    h += `<p class="note">${T('The deck stays on this phone. Only the passage being turned into questions is sent to the AI.', 'Deste bu telefonda kalır. Yapay zekâya yalnızca sorulara çevrilen bölüm gönderilir.')}</p><button class="btn ghost" data-a="del">${T('Delete this deck', 'Bu desteyi sil')}</button>`;
    return h;
  }
  function genBlock(d, g, cfg) {
    const secDone = Object.keys(d.secDone).length, nai = d.items.filter((x) => x.src === 'ai').length;
    let h = `<h3>${d.kind === 'qbank' ? T('Add AI questions', 'Yapay zekâ ile soru ekle') : T('Questions from the text', 'Metinden sorular')}</h3>`;
    if (!cloudOk()) return h + `<p class="note">${T('Efai is in on-device mode. Choose Groq Cloud in Settings to write questions with AI.', 'Efai cihaz içi modda. Yapay zekâ ile soru yazmak için Ayarlar’dan Groq Cloud’u seç.')}</p>`;
    h += `<div class="seg two" id="sd-model"><button data-a="model" data-v="openai/gpt-oss-20b" class="${cfg.model.endsWith('/gpt-oss-20b') ? 'on' : ''}">${T('Fast', 'Hızlı')}</button><button data-a="model" data-v="openai/gpt-oss-120b" class="${cfg.model.endsWith('120b') ? 'on' : ''}">${T('Best quality', 'En kaliteli')}</button></div>`;
    const ty = cfg.types || ['mcq', 'cards'], TY = [['mcq', T('Multiple choice', 'Çoktan seçmeli')], ['tf', T('True / false', 'Doğru / yanlış')], ['sa', T('Short answer', 'Kısa cevap')], ['cards', T('Flashcards', 'Kartlar')]];
    h += `<p class="sd-lab">${T('Question types', 'Soru türleri')}</p><div class="sd-types">${TY.map(([id, l]) => `<button data-a="type" data-v="${id}" class="${ty.includes(id) ? 'on' : ''}" aria-pressed="${ty.includes(id)}">${l}</button>`).join('')}</div>`;
    h += `<p class="sd-lab">${T('Difficulty', 'Zorluk')}</p><div class="seg" id="sd-diff">${[[1, T('Easy', 'Kolay')], [2, T('Medium', 'Orta')], [3, T('Hard', 'Zor')]].map(([v, l]) => `<button data-a="diff" data-v="${v}" class="${(cfg.diff || 2) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    h += `<p class="sd-lab">${T('Only these pages (empty = the whole book)', 'Yalnızca bu sayfalar (boş = tüm kitap)')}</p><input id="sd-range" class="sd-in" inputmode="numeric" placeholder="${T('e.g. 20-45', 'örn. 20-45')}" value="${S.genRange ? S.genRange[0] + '-' + S.genRange[1] : ''}">`;
    if (g) h += `<div class="sd-gen" id="sd-gen"><div class="bar-prog"><i style="width:${g.total ? Math.round(g.done / g.total * 100) : 3}%"></i></div><p class="note" id="sd-gen-msg">${esc(g.msg)}</p><button class="btn ghost" data-a="stop">${T('Stop', 'Durdur')}</button></div>`;
    else h += `<button class="btn ${nai ? 'ghost' : 'primary'}" data-a="gen">${secDone ? T('More questions', 'Daha fazla soru') : T('Create questions with AI', 'Yapay zekâ ile soru üret')}</button><p class="note">${secDone ? T(`${secDone} sections done · ${nai} items. `, `${secDone} bölüm tamam · ${nai} öğe. `) : ''}${T('Only the most informative sections are used, 12 at a time. Every question is checked against the book text, and invented ones are dropped.', 'Yalnızca en bilgi dolu bölümler, 12’şer 12’şer kullanılır. Her soru kitap metniyle denetlenir, uydurma olanlar elenir.')}</p>`;
    return h;
  }
  function paintGen(full) { if (!S.gen) return; if (full && S.view === 'home') return render(); const m = $('sd-gen-msg'), b = document.querySelector('#sd-gen .bar-prog i'); if (m) m.textContent = S.gen.msg; if (b) b.style.width = (S.gen.total ? Math.round(S.gen.done / S.gen.total * 100) : 3) + '%'; }
  const srcTag = (it) => (it.src === 'ai-solved' ? `<span class="sd-tag warn">${T('AI answer: check it', 'AI cevabı: kontrol et')}</span>` : '');
  const seePage = (it) => `<button class="sd-fig" data-a="page" data-v="${it.p}">${T('See page ' + (it.p + 1), 'Sayfa ' + (it.p + 1) + '’de gör')}</button>`;
  function playHtml() {
    const s = S.ses, it = cur(); if (!it) return ''; const exam = s.mode === 'exam', total = s.items.length;
    let h = `<div class="sd-top"><span>${s.i + 1} / ${total}</span>${s.limit ? `<b id="sd-timer">${fmtT(Math.max(0, s.limit - Math.round((Date.now() - s.t0) / 1000)))}</b>` : ''}<span class="sd-topic">${esc(it.tp && it.tp !== '-' ? it.tp : '')}</span><button class="btn small ghost" data-a="end">${exam ? T('Finish', 'Bitir') : T('Stop', 'Durdur')}</button></div><div class="bar-prog"><i style="width:${Math.round(s.i / total * 100)}%"></i></div>`;
    const nextBtn = `<button class="btn primary" data-a="next">${s.i + 1 >= total ? T('Finish', 'Bitir') : T('Next', 'Sonraki')}</button>`;
    if (it.t === 'q') {
      h += `<p class="sd-q">${mx(it.q)}</p>${it.fig ? `<button class="sd-fig" data-a="page" data-v="${it.p}">${T('This question has a figure or table: see page ' + (it.p + 1), 'Bu soruda şekil/tablo var: sayfa ' + (it.p + 1) + '’e bak')}</button>` : ''}${srcTag(it)}<div class="sd-opts">`;
      it.o.forEach((o, k) => { let cls = ''; if (s.picked != null) { if (exam) cls = k === s.picked ? 'sel' : ''; else cls = k === it.a ? 'good' : k === s.picked ? 'bad' : 'dim'; } h += `<button class="sd-opt ${cls}" data-a="pick" data-v="${k}" ${s.picked != null ? 'disabled' : ''}><b>${LET[k]}</b><span>${mx(o)}</span></button>`; });
      h += '</div>';
      if (s.picked != null && !exam) h += `<div class="sd-fb ${s.picked === it.a ? 'ok' : 'no'}"><b>${s.picked === it.a ? T('Correct', 'Doğru') : T('Not quite', 'Yanlış')}</b>${it.e ? `<p>${mx(it.e)}</p>` : ''}${it.quote ? `<blockquote>“${esc(it.quote)}”</blockquote>` : ''}${seePage(it)}</div>${nextBtn}`;
      if (s.picked != null && exam) h += nextBtn;
    } else if (it.t === 's') {
      h += `<p class="sd-q">${mx(it.q)}</p>`;
      if (!s.shown) h += `<textarea id="sd-ans" class="sd-in sd-ta" rows="2" placeholder="${T('Type your answer…', 'Cevabını yaz…')}"></textarea><button class="btn primary" data-a="check">${T('Check', 'Kontrol et')}</button>`;
      else { const sc = s.score || 0; h += `<div class="sd-fb ${sc >= 0.6 ? 'ok' : 'no'}"><b>${sc >= 0.6 ? T('Looks right', 'Doğru görünüyor') : sc > 0 ? T('Partly right', 'Kısmen doğru') : T('Not quite', 'Pek değil')}</b><p>${T('Your answer', 'Cevabın')}: ${esc(s.typed || '—')}</p><p>${T('Model answer', 'Örnek cevap')}: <b>${mx(it.e)}</b></p>${it.why ? `<p>${mx(it.why)}</p>` : ''}${it.quote ? `<blockquote>“${esc(it.quote)}”</blockquote>` : ''}${seePage(it)}</div><p class="note">${T('Checked on your phone by keywords. How did it go?', 'Telefonda anahtar kelimelerle denetlendi. Nasıl geçti?')}</p><div class="sd-grades"><button data-a="rate" data-v="0">${T('Wrong', 'Yanlış')}</button><button data-a="rate" data-v="1">${T('Hard', 'Zor')}</button><button data-a="rate" data-v="2">${T('Right', 'Doğru')}</button><button data-a="rate" data-v="3">${T('Easy', 'Kolay')}</button></div>`; }
    } else {
      h += `<div class="sd-card ${s.shown ? 'flip' : ''}"><p class="sd-q">${mx(it.q)}</p>${s.shown ? `<div class="sd-back"><p>${mx(it.e)}</p>${it.quote ? `<blockquote>“${esc(it.quote)}”</blockquote>` : ''}${seePage(it)}</div>` : ''}</div>`;
      h += s.shown ? `<div class="sd-grades"><button data-a="rate" data-v="0">${T('Forgot', 'Bilmedim')}</button><button data-a="rate" data-v="1">${T('Hard', 'Zor')}</button><button data-a="rate" data-v="2">${T('Good', 'İyi')}</button><button data-a="rate" data-v="3">${T('Easy', 'Kolay')}</button></div>` : `<button class="btn primary" data-a="show">${T('Show answer', 'Cevabı göster')}</button>`;
    }
    return h;
  }
  function resultHtml() {
    const s = S.ses, qs = s.res.filter((r) => !r.card), cs = s.res.filter((r) => r.card), first = new Map(); for (const r of qs) if (!first.has(r.id)) first.set(r.id, r);
    const fq = [...first.values()], fok = fq.filter((r) => r.ok).length, ratio = fq.length ? fok / fq.length : 0, byId = new Map(S.deck.items.map((x) => [x.id, x]));
    const tp = new Map(); for (const r of fq) { const it = byId.get(r.id), k = (it && it.tp) || '-'; const v = tp.get(k) || { ok: 0, n: 0 }; v.n++; if (r.ok) v.ok++; tp.set(k, v); }
    const wrong = fq.filter((r) => !r.ok).map((r) => byId.get(r.id)).filter(Boolean), deg = Math.round(ratio * 360);
    let h = `<div class="sd-score"><div class="sd-ring" style="background:conic-gradient(var(--accent) ${deg}deg,rgba(255,255,255,.1) 0)"><div><b>${fq.length ? pct(ratio) : '—'}</b><span>${fq.length ? fok + ' / ' + fq.length : ''}</span></div></div><p>${fq.length ? (ratio >= 0.85 ? T('Excellent!', 'Harika!') : ratio >= 0.6 ? T('Good progress.', 'İyi gidiyorsun.') : T('Keep going: repetition will fix this.', 'Devam: tekrar bunu düzeltir.')) : T(`${cs.length} cards reviewed.`, `${cs.length} kart tekrar edildi.`)} · ${fmtT(s.secs)}</p></div>`;
    if (tp.size > 1) h += `<h3>${T('By topic', 'Konulara göre')}</h3><div class="sd-topics static">${[...tp.entries()].map(([k, v]) => `<div><span>${esc(k === '-' ? T('General', 'Genel') : k)}</span><i><u style="width:${Math.round(v.ok / v.n * 100)}%"></u></i><em>${v.ok}/${v.n}</em></div>`).join('')}</div>`;
    if (wrong.length) h += `<h3>${T('To review', 'Gözden geçir')} (${wrong.length})</h3>` + wrong.slice(0, 30).map((it) => { const r = first.get(it.id); return `<div class="sd-wrong"><p>${mx(it.q)}</p><p class="no">${T('Your answer', 'Cevabın')}: ${mx(it.o[r.pick] || '—')}</p><p class="ok">${T('Correct', 'Doğru')}: ${mx(it.o[it.a] || '')}</p>${it.e ? `<p class="why">${mx(it.e)}</p>` : ''}${seePage(it)}</div>`; }).join('');
    h += `<div class="sd-row">${wrong.length ? `<button class="btn primary" data-a="redo">${T('Retry the wrong ones', 'Yanlışları tekrar çöz')}</button>` : ''}<button class="btn ghost" data-a="share">${T('Share result', 'Sonucu paylaş')}</button></div><button class="btn ghost" data-a="end">${T('Back', 'Geri')}</button>`;
    S.lastResult = { ratio, ok: fok, n: fq.length, secs: s.secs, topics: [...tp.entries()].map(([k, v]) => ({ k, ok: v.ok, n: v.n })), wrong: wrong.map((x) => x.id), exam: s.mode === 'exam' };
    return h;
  }

  // ---- Pagae 1.3: progress and your own cards ----------------------------------------------------------------------------------------
  function statsHtml() {
    const d = S.deck, hist = d.hist || [], c = C.counts(d.items), ts = C.topicStats(d.items.filter(C.usable)).filter((t) => t.acc != null), now = Date.now();
    const tot = hist.reduce((a, x) => a + x.n, 0), ok = hist.reduce((a, x) => a + x.ok, 0), mins = Math.round(hist.reduce((a, x) => a + x.secs, 0) / 60);
    const week = hist.filter((x) => now - x.t < 7 * 864e5), streak = (() => { let n = 0; for (let k = 0; k < 60; k++) { const day = new Date(now - k * 864e5).toDateString(); if (hist.some((x) => new Date(x.t).toDateString() === day)) n++; else if (k > 0) break; } return n; })();
    let h = `<div class="sd-stats"><div><b>${hist.length}</b><span>${T('Sessions', 'Oturum')}</span></div><div><b>${tot ? pct(ok / tot) : '—'}</b><span>${T('Correct', 'Doğru')}</span></div><div><b>${mins}</b><span>${T('Minutes', 'Dakika')}</span></div><div><b>${streak}</b><span>${T('Day streak', 'Gün serisi')}</span></div></div>`;
    const last = hist.slice(-14);
    if (last.length) h += `<h3>${T('Last sessions', 'Son oturumlar')}</h3><div class="sd-bars" role="img" aria-label="${T('Accuracy of the last sessions', 'Son oturumların doğruluk oranı')}">${last.map((x) => `<i style="height:${Math.max(6, Math.round(x.ok / x.n * 100))}%" title="${new Date(x.t).toLocaleDateString()} · ${x.ok}/${x.n}"><em>${Math.round(x.ok / x.n * 100)}</em></i>`).join('')}</div><p class="note">${T('Percent correct per session, oldest on the left.', 'Oturum başına doğru yüzdesi; en eski solda.')}</p>`;
    else h += `<p class="note">${T('Finish a test or a review to start your history.', 'Geçmişin başlaması için bir test ya da tekrar bitir.')}</p>`;
    const weak = ts.filter((t) => t.acc < 0.7).slice(0, 5), repeat = d.items.filter((x) => (x.bad || 0) >= 2).sort((a, b) => b.bad - a.bad).slice(0, 8);
    const tip = c.due ? T(`${c.due} items are due for review today.`, `Bugün ${c.due} öğenin tekrar zamanı.`) : c.fresh ? T(`${c.fresh} items are still new: a short test will start them.`, `${c.fresh} öğe hâlâ yeni: kısa bir test başlatır.`) : T('Everything is up to date. Come back tomorrow.', 'Her şey güncel. Yarın tekrar gel.');
    h += `<div class="sd-box"><b>${T('Recommendation', 'Öneri')}</b><p>${esc(tip)}${weak.length ? ' ' + esc(T(`Weakest topic: ${weak[0].topic === '-' ? 'General' : weak[0].topic}.`, `En zayıf konu: ${weak[0].topic === '-' ? 'Genel' : weak[0].topic}.`)) : ''}</p>${weak.length ? `<button class="btn small" data-a="topicgo" data-v="${esc(weak[0].topic)}">${T('Practise this topic', 'Bu konuyu çalış')}</button>` : ''}</div>`;
    if (weak.length) h += `<h3>${T('Weak topics', 'Zayıf konular')}</h3><div class="sd-topics static">${weak.map((t) => `<div><span>${esc(t.topic === '-' ? T('General', 'Genel') : t.topic)}</span><i><u style="width:${Math.round(t.acc * 100)}%"></u></i><em>${pct(t.acc)}</em></div>`).join('')}</div>`;
    if (repeat.length) h += `<h3>${T('Repeated mistakes', 'Tekrarlanan hatalar')}</h3>` + repeat.map((it) => `<div class="sd-wrong"><p>${mx(it.q)}</p><p class="ok">${T('Answer', 'Cevap')}: ${esc(it.t === 'q' ? it.o[it.a] || '' : it.e)}</p><p class="no">${T(`Wrong ${it.bad} times`, `${it.bad} kez yanlış`)}</p>${it.p != null ? seePage(it) : ''}</div>`).join('') + `<button class="btn primary" data-a="mistakes">${T('Practise these', 'Bunları çalış')}</button>`;
    h += `<h3>${T('All your decks', 'Tüm destelerin')}</h3><div id="sd-alldecks"><p class="note">…</p></div><button class="btn ghost" data-a="home">${T('Back', 'Geri')}</button>`;
    setTimeout(paintAllDecks, 0); return h;
  }
  /** every study deck on the phone, for the Study tab and workspaces (Pagae 1.3) */
  async function allDecks(ids) {
    const books = new Map((await A.db.all()).filter((b) => !b.deleted).map((b) => [b.id, b])), rows = [];
    for (const k of L.kv.keys('lumen.study.')) { if (k === 'lumen.study.cfg') continue; const id = k.slice(12), b = books.get(id); if (!b || (ids && !ids.includes(id))) continue; let d = null; try { d = JSON.parse(L.kv.getItem(k)); } catch (e) { /* skip */ } if (!d || !d.items) continue; const h = d.hist || []; rows.push({ id, title: b.title, c: C.counts(d.items), last: h.length ? h[h.length - 1].t : 0, acc: h.length ? h.reduce((a, x) => a + x.ok, 0) / Math.max(1, h.reduce((a, x) => a + x.n, 0)) : null }); }
    return rows.sort((a, b) => b.c.due - a.c.due || b.last - a.last);
  }
  async function paintAllDecks() {
    const box = $('sd-alldecks'); if (!box) return; const books = new Map((await A.db.all()).filter((b) => !b.deleted).map((b) => [b.id, b])), rows = [];
    for (const k of L.kv.keys('lumen.study.')) { if (k === 'lumen.study.cfg') continue; const id = k.slice(12), b = books.get(id); if (!b) continue; let d = null; try { d = JSON.parse(L.kv.getItem(k)); } catch (e) { /* skip */ } if (!d || !d.items) continue; const c = C.counts(d.items), h = d.hist || []; rows.push({ id, t: b.title, c, last: h.length ? h[h.length - 1].t : 0 }); }
    rows.sort((a, b) => b.c.due - a.c.due || b.last - a.last);
    box.innerHTML = rows.length ? rows.map((r) => `<button class="sd-deck" data-a="opendeck" data-v="${r.id}"><span>${esc(r.t)}</span><em>${r.c.total} ${T('items', 'öğe')} · ${r.c.due} ${T('due', 'tekrar')} · ${r.c.total ? pct(r.c.mastered / r.c.total) : '0%'}</em></button>`).join('') : `<p class="note">${T('No other decks yet.', 'Henüz başka deste yok.')}</p>`;
  }
  function addHtml() {
    const mine = S.deck.items.filter((x) => x.src === 'me' || x.src === 'efai');
    let h = `<p class="note">${T('Write a question or term on the front and the answer on the back. Your cards join the repetition schedule.', 'Ön yüze soru ya da terimi, arka yüze cevabı yaz. Kartların tekrar planına katılır.')}</p>
      <label class="sd-lab" for="sd-f">${T('Front', 'Ön yüz')}</label><textarea id="sd-f" class="sd-in sd-ta" rows="2"></textarea>
      <label class="sd-lab" for="sd-b">${T('Back', 'Arka yüz')}</label><textarea id="sd-b" class="sd-in sd-ta" rows="3"></textarea>
      <label class="sd-lab" for="sd-tp">${T('Topic (optional)', 'Konu (isteğe bağlı)')}</label><input id="sd-tp" class="sd-in" list="sd-tps"><datalist id="sd-tps">${[...new Set(S.deck.items.map((x) => x.tp).filter((x) => x && x !== '-'))].map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <label class="sd-lab" for="sd-pg">${T('Source page (optional)', 'Kaynak sayfa (isteğe bağlı)')}</label><input id="sd-pg" class="sd-in" inputmode="numeric" value="${curPage() + 1}">
      <button class="btn primary" data-a="savecard">${T('Add card', 'Kartı ekle')}</button>`;
    if (mine.length) h += `<h3>${T('Your cards', 'Kartların')} (${mine.length})</h3>` + mine.slice().reverse().map((it) => `<div class="sd-wrong"><p><b>${mx(it.q)}</b></p><p>${mx(it.e)}</p><button class="link-btn" data-a="delcard" data-v="${it.id}">${T('Delete', 'Sil')}</button></div>`).join('');
    return h + `<button class="btn ghost" data-a="home">${T('Back', 'Geri')}</button>`;
  }
  const curPage = () => (A.mode === 'viewer' && A.viewer ? A.viewer.cur : A.reader ? A.reader.visiblePages()[0] || 0 : 0);
  const newDeck = () => ({ v: 1, kind: 'text', lang: '', subject: '', title: S.rec.title, created: Date.now(), seq: 1, items: [], secDone: {}, bank: null, limit: 12, hist: [] });
  /** cards from elsewhere (Efai panel) join this book's deck */
  function addCards(list, src = 'efai') {
    const rec = A.current; if (!rec) return 0; if (S.rec !== rec) { S.rec = rec; S.src = A.active() && A.active().src; S.deck = load(); S.view = 'home'; S.ses = null; }
    if (!S.deck) S.deck = newDeck(); let n = 0; const have = new Set(S.deck.items.map((x) => x.q.trim().toLowerCase()));
    for (const c of list) { const f = String(c.f || '').trim(), b = String(c.b || '').trim(); if (!f || !b || have.has(f.toLowerCase())) continue; S.deck.items.push(mkItem(Object.assign({ t: 'c', q: f.slice(0, 300), o: [], a: -1, e: b.slice(0, 400), p: c.p != null ? c.p : curPage(), tp: c.tp || '-', src }, c.qt ? { qt: String(c.qt).slice(0, 300) } : {}, c.hl ? { hl: c.hl } : {}))); have.add(f.toLowerCase()); n++; }
    save(); return n;
  }

  /** The mark a card was made from is gone: a card that was never asked goes with it, one that was answered is the reader's own work and stays.
   *  An undo of the mark brings the card back. Decks of other books are never touched. */
  const gone = new Map();
  if (L.Annots && L.Annots.watch) L.Annots.watch.add((id, there) => {
    const rec = A.current; if (!rec) return; const k = 'lumen.study.' + rec.id, live = S.rec === rec && S.deck, back = there && gone.get(id); if (there && !back) return;
    let d = live ? S.deck : null; if (!d) try { d = JSON.parse(L.kv.getItem(k) || 'null'); } catch (e) { return; } if (!d || !d.items) return;
    if (back) { gone.delete(id); const have = new Set(d.items.map((x) => x.id)); d.items.push(...back.filter((x) => !have.has(x.id))); }
    else { const out = d.items.filter((x) => x.hl === id && !x.n); if (!out.length) return; gone.set(id, out); d.items = d.items.filter((x) => !out.includes(x)); A.toast(T('The card made from this mark is out of the deck too.', 'Bu işaretten yapılan kart da desteden çıktı.'), 3600); }
    try { L.kv.setItem(k, JSON.stringify(d)); } catch (e) { /* storage full: the deck in memory is right */ }
  });

  // ---- share card ---------------------------------------------------------------------------------------------------------------
  async function shareCard() {
    const r = S.lastResult; if (!r) return; const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, '#12142a'); g.addColorStop(1, '#2a1f4d'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    const glow = x.createRadialGradient(780, 260, 20, 780, 260, 620); glow.addColorStop(0, 'rgba(116,130,245,.45)'); glow.addColorStop(1, 'rgba(116,130,245,0)'); x.fillStyle = glow; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = '#c9d0ff'; x.font = '600 40px system-ui,sans-serif'; x.fillText('LUMEN · ' + (r.exam ? T('EXAM RESULT', 'SINAV SONUCU') : T('STUDY SESSION', 'ÇALIŞMA')), 80, 130);
    x.fillStyle = '#fff'; x.font = '700 58px system-ui,sans-serif'; wrap(x, S.rec.title.replace(/\.pdf$/i, ''), 80, 230, 920, 70, 2);
    const cx = 540, cy = 640, R = 250; x.lineWidth = 46; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = '#7482f5'; x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.005, r.ratio)); x.stroke();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 190px system-ui,sans-serif'; x.fillText(Math.round(r.ratio * 100) + '%', cx, cy + 40); x.font = '500 46px system-ui,sans-serif'; x.fillStyle = '#c9d0ff'; x.fillText(r.ok + ' / ' + r.n + ' ' + T('correct', 'doğru') + ' · ' + fmtT(r.secs), cx, cy + 120);
    const best = r.topics.filter((t) => t.k !== '-').sort((a, b) => b.ok / b.n - a.ok / a.n)[0]; if (best) { x.font = '500 42px system-ui,sans-serif'; x.fillStyle = '#fff'; x.fillText(T('Strongest topic: {0}', 'En güçlü konu: {0}').replace('{0}', () => best.k.slice(0, 34)), cx, 1040); }
    x.font = '600 38px system-ui,sans-serif'; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillText(T('PDF, EPUB and comics as real books', 'PDF, EPUB ve çizgi roman, gerçek kitap gibi'), cx, 1230);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png')); if (!blob) return; const name = 'pagae-result.png';
    if (window.LumenNative && window.LumenNative.shareFile) { const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); try { window.LumenNative.shareFile(name, 'image/png', b64); return; } catch (e) { /* fall back */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function wrap(x, text, px, py, mw, lh, max) { const w = text.split(/\s+/); let line = '', n = 0; x.textAlign = 'left'; for (const word of w) { const t = line ? line + ' ' + word : word; if (x.measureText(t).width > mw && line) { x.fillText(n + 1 === max ? line + '…' : line, px, py + n * lh); n++; line = word; if (n >= max) return; } else line = t; } if (line) x.fillText(line, px, py + n * lh); }

  // ---- events -------------------------------------------------------------------------------------------------------------------
  $('sd-body').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === 'test') start('study', { only: 'q', n: 10 }); else if (a === 'study') start('study'); else if (a === 'cards') start('study', { only: 'c' }); else if (a === 'exam') start('exam');
    else if (a === 'short') start('study', { only: 's' });
    else if (a === 'check') { const s2 = S.ses, it = cur(), t = ($('sd-ans') || {}).value || ''; s2.typed = t.trim(); s2.score = C.checkShort(t, it); s2.shown = true; render(); }
    else if (a === 'stats') { S.view = 'stats'; render(); } else if (a === 'add') { S.view = 'add'; render(); } else if (a === 'home') { S.view = 'home'; render(); }
    else if (a === 'savecard') { const f = $('sd-f').value.trim(), bk = $('sd-b').value.trim(); if (!f || !bk) { A.toast(T('Write both sides of the card.', 'Kartın iki yüzünü de yaz.')); return; } const pg = parseInt($('sd-pg').value, 10); addCards([{ f, b: bk, tp: $('sd-tp').value.trim() || '-', p: pg > 0 ? pg - 1 : null }], 'me'); A.toast(T('Card added.', 'Kart eklendi.')); render(); }
    else if (a === 'delcard') { S.deck.items = S.deck.items.filter((x) => String(x.id) !== v); save(); render(); }
    else if (a === 'type') { const c0 = cfgGet(), set = new Set(c0.types || ['mcq', 'cards']); if (set.has(v)) { if (set.size > 1) set.delete(v); } else set.add(v); cfgSet({ types: ['mcq', 'tf', 'sa', 'cards'].filter((x) => set.has(x)) }); render(); }
    else if (a === 'diff') { cfgSet({ diff: +v }); render(); }
    else if (a === 'topicgo') { S.topic = v; start('study'); }
    else if (a === 'mistakes') { const items = S.deck.items.filter((x) => (x.bad || 0) >= 2).slice(0, 15); if (items.length) { S.ses = { mode: 'study', items, i: 0, res: [], t0: Date.now(), limit: 0, picked: null, shown: false, retried: new Set() }; S.view = 'play'; render(); } }
    else if (a === 'opendeck') { if (A.current && A.current.id === v) { S.view = 'home'; render(); return; } $('study-sheet').classList.add('hidden'); A.noAsk = true; try { await A.openFromLibrary(v); } finally { A.noAsk = false; } setTimeout(open, 900); }
    else if (a === 'pick') pick(+v); else if (a === 'show') { S.ses.shown = true; render(); } else if (a === 'rate') rate(+v); else if (a === 'next') next();
    else if (a === 'end') { if (S.view === 'play' && S.ses.mode === 'exam' && S.ses.res.length) finish(); else endSession(); }
    else if (a === 'redo') { const ids = new Set(S.lastResult.wrong), items = S.deck.items.filter((x) => ids.has(x.id)); S.ses = { mode: 'study', items, i: 0, res: [], t0: Date.now(), limit: 0, picked: null, shown: false, retried: new Set() }; S.view = 'play'; render(); }
    else if (a === 'share') shareCard(); else if (a === 'page') { const it = cur(), say = it && it.p === +v ? it.qt || (it.t === 'c' ? it.q + ' ' + it.e : [it.q, (it.o || [])[it.a] || '', it.e || ''].join(' ')) : ''; if (say && L.evidence && (A.mode === 'viewer' || A.mode === 'book')) { $('study-sheet').classList.add('hidden'); L.evidence.show(+v, say); } else goPage(+v); }
    else if (a === 'topic') { S.topic = v || ''; render(); } else if (a === 'n') { cfgSet({ n: +v }); render(); } else if (a === 'timed') cfgSet({ timed: b.checked }); else if (a === 'model') { cfgSet({ model: v }); render(); }
    else if (a === 'gen') { const m = /^\s*(\d+)\s*[-–]\s*(\d+)\s*$/.exec(($('sd-range') || {}).value || ''); S.genRange = m ? [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])] : null; } if (a === 'gen') generate(Object.keys(S.deck.secDone).length > 0); else if (a === 'solve') solveMissing(); else if (a === 'stop') { if (S.gen) S.gen.ctl.abort(); }
    else if (a === 'ocr') { if (L.ocr) L.ocr.open(); } else if (a === 'reset') { try { L.kv.removeItem(key()); } catch (er) { /* ignore */ } S.deck = null; prepare(); }
    else if (a === 'del') { if (await L.confirmSheet(T('Delete this study deck?', 'Bu çalışma destesi silinsin mi?'), T('Delete', 'Sil'))) { try { L.kv.removeItem(key()); } catch (er) { /* ignore */ } S.deck = null; prepare(); } }
  });
  async function open() {
    const c = A.active(); if (!c || !c.src) return; const rec = A.current;
    if (!['pdf', 'epub', 'docx', 'pptx', 'pagae'].includes(c.src.type) || c.src.comic) { A.toast(T('Study mode needs a book with text.', 'Çalışma modu için metinli bir kitap gerekir.')); return; }
    if (S.rec !== rec || S.src !== c.src) { S.epoch++; if (S.gen) S.gen.ctl.abort(); S.gen = null; S.busy = ''; S.rec = rec; S.src = c.src; S.pages = null; S.ses = null; S.topic = ''; S.deck = load(); S.view = 'home'; }
    ['opts-sheet', 'efai-sheet'].forEach((id) => $(id).classList.add('hidden')); $('study-sheet').classList.remove('hidden');
    if (!S.deck) prepare(); else { if (S.view === 'prep') S.view = 'home'; render(); }
  }
  $('o-study').onclick = open; $('efai-study').onclick = open; for (const tb of document.querySelectorAll('.js-study')) tb.onclick = open;
  $('sd-close').onclick = () => { if (S.view === 'play') { clearInterval(S.timer); S.ses = null; S.view = 'home'; } $('study-sheet').classList.add('hidden'); };
  $('study-sheet').addEventListener('click', (e) => { if (e.target === $('study-sheet')) $('sd-close').click(); });
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); S.epoch++; if (S.gen) S.gen.ctl.abort(); S.gen = null; S.busy = ''; clearInterval(S.timer); S.rec = S.src = S.deck = S.pages = S.ses = null; S.view = 'home'; $('study-sheet').classList.add('hidden'); };
  L.study = { open, addCards, allDecks, state: S, onBack() { if ($('study-sheet').classList.contains('hidden')) return false; if (S.view === 'play') { if (S.ses.mode === 'exam' && S.ses.res.length) finish(); else endSession(); return true; } $('sd-close').click(); return true; } };
})();
