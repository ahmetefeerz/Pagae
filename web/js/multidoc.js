/* Pagae 1.3 - Efai across several books (Faz 2). The user picks up to 5 PDFs; for each one the matching passages are found on
 * the phone (BM25 over the kept page text), and only those passages go to Efai with labels like [B2 p.14]. Answers show
 * tappable "Book title, p.14" references that open that book on that page. Book text is read once and kept (L.kv.big). */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  let chosen = [], busy = false;
  const MAX = 5;
  const actions = () => [
    ['compare', T('Compare', 'Karşılaştır'), 'Compare how these books treat the main topic: similarities and differences.'],
    ['common', T('Common topics', 'Ortak konular'), 'Which topics appear in all of these books? List them with what each book says.'],
    ['conflict', T('Contradictions', 'Çelişkiler'), 'Find statements where these books disagree or contradict each other. Quote both sides with references.'],
    ['merge', T('Combined summary', 'Birleşik özet'), 'Write one combined summary of what these books say, organised by topic.'],
    ['table', T('Comparison table', 'Karşılaştırma tablosu'), 'Make a comparison table (Markdown) with one column per book and rows for the key aspects.'],
    ['study', T('Study notes from all', 'Hepsinden çalışma notu'), 'Write compact study notes that combine these books, with headings and bullet points.'],
  ];
  function pick(currentId) {
    return new Promise(async (res) => {
      const all = (await A.db.all()).filter((b) => !b.deleted && ['pdf', 'epub', 'docx', 'pptx', 'xlsx', 'pagae'].includes(b.type) && !b.comic && !b.locked).sort((a, b) => (b.opened || 0) - (a.opened || 0));
      if (!chosen.length && currentId) chosen = [currentId];
      $('md-list').innerHTML = all.length ? all.map((b) => `<label><input type="checkbox" value="${b.id}"${chosen.includes(b.id) ? ' checked' : ''}><span>${esc(b.title)}<small>${b.count || '?'} ${esc(T('pages', 'sayfa'))}</small></span></label>`).join('') : `<p class="note">${esc(T('There are no books with text in your library yet.', 'Kitaplığında henüz metin içeren kitap yok.'))}</p>`;
      const sheet = $('md-sheet'); sheet.classList.remove('hidden');
      $('md-list').onchange = (e) => { const on = [...$('md-list').querySelectorAll('input:checked')]; if (on.length > MAX) { e.target.checked = false; A.toast(T('At most 5 books.', 'En çok 5 kitap.')); } };
      const done = (ok) => { sheet.classList.add('hidden'); if (ok) chosen = [...$('md-list').querySelectorAll('input:checked')].map((i) => i.value); res(ok && chosen.length > 0); };
      $('md-ok').onclick = () => { const n = $('md-list').querySelectorAll('input:checked').length; if (n < 2) { A.toast(T('Choose at least 2 books.', 'En az 2 kitap seç.')); return; } done(true); };
      $('md-close').onclick = () => done(false);
    });
  }
  /** page texts of a book, read once and kept */
  async function pagesOf(rec, note) {
    const ck = 'txt.' + rec.id, c = await L.kv.big.get(ck); if (c && Array.isArray(c.p) && c.p.every((x) => x != null)) return c.p;
    const full = await A.db.get(rec.id), src = await L.openBook(full.blob, rec.title + '.' + (rec.type || 'pdf')), out = [];
    try { for (let i = 0; i < src.count; i++) { let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } out.push(t); if (i % 10 === 0) note(i, src.count); } }
    finally { try { const x = src.close || src.destroy; if (x) x.call(src); } catch (e) { /* ignore */ } }
    await L.kv.big.put(ck, { n: out.length, p: out, at: Date.now() }); return out;
  }
  async function ask(q, label) {
    const C = A.chat; if (busy || !C) return; q = String(q || '').trim(); if (!q) return; const cfg = A.efaiCfg();
    if (chosen.length < 2) { const ok = await pick(A.current && A.current.id); if (!ok) return; }
    busy = true; C.setBusy(true); const hello = $('ch-msgs').querySelector('.hello'); if (hello) hello.remove();
    C.addMsg('user', '<p>' + esc(label || q) + ' · ' + esc(T(`${chosen.length} books`, `${chosen.length} kitap`)) + '</p>');
    const bot = C.addMsg('bot', '<div class="efai-think"><div class="spinner"></div><span></span></div>'), say = (t) => { const s = bot.querySelector('span'); if (s) s.textContent = t; };
    try {
      const recs = (await Promise.all(chosen.map((id) => A.db.get(id)))).filter(Boolean), per = Math.floor(C.BUDGET * 1.4 / recs.length), books = [];
      for (let b = 0; b < recs.length; b++) {
        const r = recs[b]; say(T(`Reading “${r.title}”…`, `“${r.title}” okunuyor…`));
        const pages = await pagesOf(r, (i, n) => say(T(`Reading book ${b + 1}/${recs.length}: page ${i + 1}/${n}`, `Kitap ${b + 1}/${recs.length} okunuyor: sayfa ${i + 1}/${n}`)));
        const idx = new L.Efai.DocIndex(); pages.forEach((t, i) => { if (t && t.trim()) idx.addPage(i, t); }); idx.finish();
        const hits = idx.search(q + ' ' + (label || ''), 6); let used = 0; const parts = [];
        for (const h of hits.sort((a, c) => a.page - c.page)) { if (used > per) break; const t = h.text.replace(/\s+/g, ' ').slice(0, Math.max(300, per - used)); parts.push({ page: h.page, text: t }); used += t.length; }
        if (!parts.length) for (let i = 0; i < pages.length && used < per; i++) if (pages[i] && pages[i].trim()) { const t = pages[i].replace(/\s+/g, ' ').slice(0, 700); parts.push({ page: i, text: t }); used += t.length; } // nothing matched: the opening pages
        books.push({ id: r.id, title: r.title, parts });
      }
      const cloud = (cfg.mode === 'groq' && cfg.groqKey) || (cfg.mode === 'claude' && cfg.key);
      if (!cloud) { bot.innerHTML = '<p>' + esc(T('On-device mode cannot write answers. These passages match best:', 'Cihaz içi mod yazılı yanıt üretemez. En iyi eşleşen bölümler:')) + '</p>' + books.map((b, i) => b.parts.slice(0, 2).map((p) => `<p><button class="cite book" data-b="${i}" data-p="${p.page}">${esc(b.title)}, p.${p.page + 1}</button> ${esc(p.text.slice(0, 220))}…</p>`).join('')).join(''); wire(bot, books); return; }
      const legend = books.map((b, i) => `B${i + 1} = "${b.title}"`).join('\n'), ex = books.map((b, i) => b.parts.map((p) => `[B${i + 1} p.${p.page + 1}] ${p.text}`).join('\n\n')).join('\n\n');
      const system = 'You are Efai, the reading assistant inside the Pagae reader. You get passages from several books, labelled like [B2 p.14]. Use only these passages for claims about the books and cite them exactly in that form after each statement. Never invent a label. If the passages do not cover something, say so. Put general knowledge that is not in the books on a separate line starting with "Outside the books:" (translated). Write in the language requested at the end.';
      const user = `Books:\n${legend}\n\nPassages:\n${ex}\n\nTask: ${q}\n${C.lang(q)}`;
      say(T('Efai is comparing the books…', 'Efai kitapları karşılaştırıyor…'));
      let out;
      if (cfg.mode === 'groq') out = await L.Efai.groqChat({ model: cfg.groqModel, system, messages: [{ role: 'user', content: user }], maxTokens: 1100, onDelta: (t) => { bot.innerHTML = '<div class="md">' + L.efaimd.render(t.replace(/\[B\d+\s*p\.?\s*\d+\]/gi, '')) + '</div>'; } });
      else out = await C.claudeChat(cfg, system, [{ role: 'user', content: user }]);
      const ok = new Set(); books.forEach((b, i) => b.parts.forEach((p) => ok.add(`${i + 1}:${p.page + 1}`)));
      const html = '<div class="md">' + L.efaimd.render(out, (h) => h.replace(/\[B(\d+)\s*p\.?\s*(\d+)\]/gi, (m, bi, pg) => (ok.has(`${bi}:${pg}`) ? `<button class="cite book" data-b="${bi - 1}" data-p="${pg - 1}">${esc(books[bi - 1].title)}, p.${pg}</button>` : ''))) + '</div>';
      bot.innerHTML = html; wire(bot, books);
    } catch (e) { bot.className = 'msg bot err'; bot.innerHTML = '<p>' + esc(e.message || String(e)) + '</p>'; }
    finally { busy = false; C.setBusy(false); }
  }
  function wire(el, books) {
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('.cite.book'); if (!b) return; e.stopPropagation(); const bk = books[+b.dataset.b], pg = +b.dataset.p; if (!bk) return;
      $('chat-sheet').classList.add('hidden');
      if (!A.current || A.current.id !== bk.id) { await A.openFromLibrary(bk.id); await new Promise((r) => setTimeout(r, 900)); }
      if (A.mode === 'viewer' && A.viewer) A.viewer.goTo(pg, true); else if (A.reader) A.reader.goTo(pg);
    }, true);
  }
  L.multidoc = { pick, ask, pagesOf, actions, count: () => chosen.length, get chosen() { return chosen.slice(); }, set chosen(v) { chosen = (v || []).slice(0, MAX); } };
})();
