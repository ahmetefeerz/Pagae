/* Pagae 2.2 — Reading to Notes and Efai's note assistant.
 * L.nbclip: a passage selected in the reader goes into the book's own notebook ("<Book> — notes", nb.book = the book id) as a
 *   quote plus a "#book:<id>:<page>" link that opens the book at that page. The notebook is created on first use.
 * L.nbai: Efai on a notebook page (or the selected text). Only when the person asks; nothing is added until they choose
 *   "Insert below" or "New page"; the page itself is never rewritten. Cloud use goes through the same one-time consent as chat. */
(function () {
  'use strict';
  const L = window.Lumen = window.Lumen || {};
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  const $ = (id) => document.getElementById(id);
  const A = () => L.app, N = () => L.nb;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---- Reading to Notes ------------------------------------------------------------------------------------------------
  /** the notebook kept for a book: a record with nbBook === bookId that still exists */
  async function bookNotebook(bookId) {
    const all = await A().db.all().catch(() => []);
    return all.find((r) => r.type === 'notebook' && r.nbBook === bookId && !r.deleted) || null;
  }
  function clipBlocks(o) {
    const n = N(), page = Math.max(0, o.page | 0), quote = n.escH(String(o.text || '').trim().slice(0, 4000)).replace(/\n+/g, '<br>');
    const when = new Date().toLocaleDateString();
    return [n.blk('quote', quote), n.blk('p', `<a href="#book:${o.bookId}:${page}">${n.escH(T('Page {0}', 'Sayfa {0}').replace('{0}', page + 1))}</a> · ${n.escH(when)}`)];
  }
  async function writeBack(rec, nb) {
    const n = N(), blob = await n.pack(nb);
    rec.blob = blob; rec.size = blob.size; rec.modified = Date.now(); rec.count = rec.nbPages = n.live(nb).length; rec.thumb = n.cover(nb, 360); rec.thumbHi = n.cover(nb, 600);
    await A().db.put(rec); const back = await A().db.get(rec.id); if (!back || !back.blob || back.blob.size !== blob.size) throw new Error('not kept');
    n.index(rec, nb);
  }
  /** adds the passage; returns the notebook record or null */
  async function clip(o) {
    const n = N(), app = A(); if (!n || !app || !o || !o.bookId || !String(o.text || '').trim()) return null;
    const blocks = clipBlocks(o);
    let rec = await bookNotebook(o.bookId);
    const ed = L.nbedit;
    if (rec && ed && ed.isOpen && ed.state.rec && ed.state.rec.id === rec.id) { ed.insertBlocks(blocks); return rec; } // open right now: through the editor (one undo step)
    if (!rec) {
      const nb = n.create({ title: T('{0} — notes', '{0} — notlar').replace('{0}', String(o.bookTitle || T('Book', 'Kitap')).slice(0, 60)), template: 'booksum' });
      nb.book = o.bookId; nb.pages[0].blocks.push(...blocks);
      rec = await ed.createNew({ noOpen: true }, nb); if (!rec) return null;
      rec.nbBook = o.bookId; await app.db.put(rec).catch(() => {}); return rec;
    }
    const full = await app.db.get(rec.id); const nb = full && full.blob ? await n.unpack(full.blob).catch(() => null) : null;
    if (!nb) { app.toast(T('That notebook could not be opened, so nothing was added.', 'O not defteri açılamadı; hiçbir şey eklenmedi.'), 4200); return null; }
    const pg = n.ordered(nb)[0]; if (!pg) return null;
    pg.p.blocks.push(...blocks); pg.p.updated = Date.now();
    try { await writeBack(full, nb); } catch (e) { app.toast(T('Not enough storage to save the note.', 'Notu kaydetmek için yeterli depolama yok.'), 4200); return null; }
    return full;
  }
  async function clipFromReader() {
    const app = A(), t = (app.hlSelectionText && app.hlSelectionText()) || '', pg = app.hlSelectionPage ? app.hlSelectionPage() : null, b = app.current;
    const x = $('hl-x'); if (x) x.click();
    if (!t || !b) { app.toast(T('Select some text first.', 'Önce biraz metin seç.')); return; }
    const rec = await clip({ text: t, page: pg != null ? pg : (b.last || 0), bookId: b.id, bookTitle: b.title });
    if (rec) app.toast(T('Added to “{0}”.', '“{0}” defterine eklendi.').replace('{0}', rec.title), 3200);
  }
  { const b = $('hl-note'); if (b) b.addEventListener('click', () => { clipFromReader(); }); }

  // ---- Efai note assistant ---------------------------------------------------------------------------------------------
  const ACTS = {
    sum: [() => T('Summarize', 'Özetle'), 'Summarize these notes in 4-7 short bullet points.'],
    clar: [() => T('Explain simply', 'Basitçe açıkla'), 'Explain these notes more simply and clearly, as short paragraphs. Keep every fact; add nothing that is not implied.'],
    key: [() => T('Key points', 'Anahtar noktalar'), 'List the key concepts and terms in these notes with a one-line definition each, as bullet points.'],
    quiz: [() => T('Test questions', 'Test soruları'), 'Write 5 exam-style questions about these notes. After them, a heading "Answers" with short answers.'],
    cards: [() => T('Flashcards', 'Bilgi kartları'), 'Write 6-10 flashcards from these notes as a table with two columns: Question | Answer.'],
    gaps: [() => T('What is missing?', 'Eksik ne?'), 'Point out what is missing or unclear in these notes (bullet points), and briefly explain each missing piece.'],
    org: [() => T('Organize under headings', 'Başlıklara ayır'), 'Reorganize these notes under clear headings (## for headings) with bullet points under them. Keep all the content.'],
    math: [() => T('Tidy the math', 'Matematiği düzenle'), 'Rewrite the formulas and calculations in these notes neatly, one step per line, using plain text math (x^2, sqrt(x), a/b). Explain each step briefly.'],
    plan: [() => T('Study plan', 'Çalışma planı'), 'Make a short study plan for learning these notes: a to-do list (- [ ] items) in a sensible order, with a rough time for each.'],
  };
  const st = { busy: false, ctl: null, out: '', act: '' };
  function sourceText(sel) {
    if (sel && sel.trim()) return sel.trim().slice(0, 6000);
    const ed = L.nbedit, p = ed && ed.cur && ed.cur(); if (!p) return '';
    return (p.title ? p.title + '\n' : '') + N().pageText(ed.state.nb, p).slice(0, 6000);
  }
  function open(sel) {
    const src = sourceText(sel), app = A();
    if (!src || src.length < 20) { app.toast(T('Write a little more on this page first — Efai needs some notes to work with.', 'Önce bu sayfaya biraz daha yaz — Efai’nin çalışacak notlara ihtiyacı var.'), 3800); return; }
    st.src = src; st.out = ''; draw();
    $('lib-sheet').classList.remove('hidden');
  }
  function draw(state) {
    $('ls-title').textContent = T('Efai · study these notes', 'Efai · bu notları çalış');
    const mode = A().efaiCfg ? A().efaiCfg().mode : 'groq';
    let h = `<p class="note">${esc(T('Efai reads {0} characters of this page. You see the result first; your notes are not changed.', 'Efai bu sayfanın {0} karakterini okur. Sonucu önce sen görürsün; notların değişmez.').replace('{0}', st.src.length))}</p>`;
    if (mode === 'device') h += `<p class="note">${esc(T('Efai is set to stay on the phone. Allow cloud answers in Settings → Efai to use the note assistant.', 'Efai telefonda kalacak şekilde ayarlı. Not asistanını kullanmak için Ayarlar → Efai’den bulut yanıtlarına izin ver.'))}</p>`;
    h += `<div class="nbai-acts">${Object.entries(ACTS).map(([k, v]) => `<button class="chip${st.act === k ? ' on' : ''}" data-ai="${k}" ${st.busy || mode === 'device' ? 'disabled' : ''}>${esc(v[0]())}</button>`).join('')}</div>`;
    if (state === 'busy') h += `<div class="nbai-out" aria-live="polite">${esc(T('Efai is working…', 'Efai çalışıyor…'))}</div><div class="nt-actions"><button class="btn ghost" id="nbai-stop" style="margin-top:0">${esc(T('Stop', 'Durdur'))}</button></div>`;
    else if (state && state.err) h += `<div class="nbai-out err" role="alert">${esc(state.err)}</div>`;
    else if (st.out) h += `<div class="nbai-out" id="nbai-out">${preview(st.out)}</div><div class="nt-actions"><button class="btn ghost" id="nbai-copy" style="margin-top:0">${esc(T('Copy', 'Kopyala'))}</button><button class="btn ghost" id="nbai-page" style="margin-top:0">${esc(T('New page', 'Yeni sayfa'))}</button><button class="btn primary" id="nbai-ins" style="margin-top:0">${esc(T('Insert below', 'Altına ekle'))}</button></div>`;
    $('ls-body').innerHTML = h;
    $('ls-body').querySelectorAll('[data-ai]').forEach((b) => { b.onclick = () => run(b.dataset.ai); });
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('nbai-stop', () => { if (st.ctl) st.ctl.abort(); });
    on('nbai-copy', () => { if (navigator.clipboard) navigator.clipboard.writeText(st.out).then(() => A().toast(T('Copied', 'Kopyalandı'), 1200)).catch(() => {}); });
    on('nbai-ins', () => insert(false)); on('nbai-page', () => insert(true));
  }
  /** preview of the Markdown as the blocks it will become */
  function preview(md) {
    const nb = N().fromMarkdown(md, 'x'), out = [];
    for (const p of nb.pages) { if (nb.pages.length > 1) out.push(`<h3>${esc(p.title)}</h3>`); for (const b of p.blocks) out.push(blockHtml(b)); }
    return out.join('');
  }
  function blockHtml(b) {
    const x = b.x || '';
    if (b.t === 'h1' || b.t === 'h2' || b.t === 'h3') return `<h4>${x}</h4>`;
    if (b.t === 'ul' || b.t === 'ol') return `<div class="li">• ${x}</div>`;
    if (b.t === 'todo') return `<div class="li">${b.ck ? '☑' : '☐'} ${x}</div>`;
    if (b.t === 'quote') return `<blockquote>${x}</blockquote>`;
    if (b.t === 'callout') return `<blockquote>${N().calloutIcon(b)} ${x}</blockquote>`;
    if (b.t === 'code') return `<pre>${x}</pre>`;
    if (b.t === 'table') return `<table>${(b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
    if (b.t === 'hr') return '<hr>';
    return x ? `<p>${x}</p>` : '';
  }
  async function run(k) {
    if (st.busy) return; const app = A(), cfg = app.efaiCfg ? app.efaiCfg() : { mode: 'groq', groqModel: 'openai/gpt-oss-20b' };
    try { if (L.aiConsent) await L.aiConsent(cfg.mode === 'claude' ? 'claude' : 'groq'); } catch (e) { draw({ err: e.message }); return; }
    st.busy = true; st.act = k; st.ctl = new AbortController(); draw('busy');
    const lang = (L.i18n && L.i18n.code && L.i18n.code() !== 'en') ? `Answer in ${L.i18n.name()}.` : 'Answer in the same language as the notes.';
    try {
      const out = await L.Efai.groqChat({ model: cfg.groqModel || 'openai/gpt-oss-20b', system: 'You are Efai, the study assistant inside the Pagae notebook. You work only from the student\'s notes below. Reply in Markdown (## headings, - bullets, - [ ] to-dos, | tables |). Do not invent facts beyond the notes; if the notes are too thin, say so briefly. ' + lang, messages: [{ role: 'user', content: ACTS[k][1] + '\n\nNotes:\n"""\n' + st.src + '\n"""' }], signal: st.ctl.signal, maxTokens: 900, temperature: 0.3 });
      st.out = String(out || '').trim(); st.busy = false;
      if (!st.out) { draw({ err: T('Efai returned nothing. Try again.', 'Efai bir şey döndürmedi. Yeniden dene.') }); return; }
      draw();
    } catch (e) {
      st.busy = false; draw({ err: e && e.name === 'AbortError' ? T('Stopped.', 'Durduruldu.') : T('Efai could not answer: {0}', 'Efai yanıt veremedi: {0}').replace('{0}', (e && e.message) || 'network') });
    }
  }
  function insert(asPage) {
    const ed = L.nbedit; if (!st.out || !ed || !ed.isOpen) return;
    const nb = N().fromMarkdown(st.out, ACTS[st.act] ? ACTS[st.act][0]() : 'Efai'), blocks = [];
    for (const p of nb.pages) { if (nb.pages.length > 1) blocks.push(N().blk('h2', N().escH(p.title))); blocks.push(...p.blocks); }
    if (!asPage) blocks.unshift(N().blk('p', `<i>${N().escH(T('Efai · {0}', 'Efai · {0}').replace('{0}', ACTS[st.act] ? ACTS[st.act][0]() : ''))}</i>`));
    ed.insertBlocks(blocks, { asPage, title: 'Efai · ' + (ACTS[st.act] ? ACTS[st.act][0]() : '') });
    $('lib-sheet').classList.add('hidden'); A().toast(asPage ? T('Added as a new page.', 'Yeni sayfa olarak eklendi.') : T('Added below. Undo removes it.', 'Altına eklendi. Geri al kaldırır.'), 2600);
  }

  L.nbclip = { clip, bookNotebook, clipBlocks };
  L.nbai = { open, run, insert, ACTS, get state() { return st; } };
})();
