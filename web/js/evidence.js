/* Pagae 5.1 - "the book opens its own answer". Efai's answers name a page; this finds, on the phone and without asking any
 * model, the sentence of that page which says the same thing, turns to it and lights it up. What it cannot find it does not
 * pretend to have found: the page still opens and the reader is told that only the page is known.
 *   find(pageText, claim) -> {start, len, text, score} or null      show(page, claim) -> turns there, true when a sentence is lit */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, T = (en, tr) => L.i18n.t(en, tr), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  const fold = (s) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  /** the words of a text by their first letters, so that endings (kitap, kitabın; cell, cells) do not hide a match */
  function stems(s) {
    const out = new Set();
    for (const w of fold(s).match(/[\p{L}\p{N}]+/gu) || []) {
      if (CJK.test(w)) { for (let i = 0; i < w.length - 1; i++) out.add(w.slice(i, i + 2)); continue; }
      if (w.length >= 3 || /\d/.test(w)) out.add(/^\d/.test(w) ? w : w.slice(0, w.length > 7 ? 5 : w.length > 5 ? 4 : w.length));
    }
    return out;
  }
  /** [{start, len}] of the sentences; a page without full stops is cut at 320 characters */
  function sentences(t) {
    const out = [], re = /[.!?…]+["'”’»)\]]*(?=\s+[^\p{Ll}\s])|[。！？]|\n{2,}/gu; let a = 0, m;
    const add = (x, y) => { while (x < y && /\s/.test(t[x])) x++; while (y > x && /\s/.test(t[y - 1])) y--; while (y - x > 480) { let c = t.lastIndexOf(' ', x + 320); if (c <= x + 80) c = x + 320; out.push({ start: x, len: c - x }); x = c + 1; } if (y - x >= 12) out.push({ start: x, len: y - x }); };
    while ((m = re.exec(t))) { add(a, m.index + m[0].length); a = m.index + m[0].length; } add(a, t.length); return out;
  }
  function find(text, claim) {
    text = String(text || ''); claim = String(claim || '').trim(); if (!text.trim() || !claim) return null; const c = stems(claim); if (c.size < 2) return null;
    const ss = sentences(text).map((s) => Object.assign(s, { st: stems(text.substr(s.start, s.len)) })); if (!ss.length) return null;
    const df = new Map(); for (const s of ss) for (const w of s.st) df.set(w, (df.get(w) || 0) + 1);
    const weight = (w) => Math.log(1 + ss.length / (df.get(w) || 0.6)); let whole = 0; for (const w of c) whole += df.has(w) ? weight(w) : weight(w) * 0.5;
    const rate = (st) => { let hit = 0, own = 0, n = 0; for (const w of st) { const v = weight(w); own += v; if (c.has(w)) { hit += v; n++; } } return { v: own && whole ? 2 * hit / (own + whole) : 0, n }; };
    let best = null; const need = c.size <= 4 ? 2 : 3;
    ss.forEach((s, i) => {
      const one = rate(s.st); if (one.n >= need && (!best || one.v > best.score)) best = { start: s.start, len: s.len, score: one.v };
    });
    const alone = best ? best.score : 0;
    ss.forEach((s, i) => {
      const x = ss[i + 1]; if (!x || s.len + x.len > 520) return; const two = rate(new Set([...s.st, ...x.st]));   // a thought may need two sentences, but only when that says clearly more
      if (two.n >= need && (!best || two.v > Math.max(best.score, alone * 1.18))) best = { start: s.start, len: x.start + x.len - s.start, score: two.v };
    });
    if (!best || best.score < 0.3) return null; best.text = text.substr(best.start, best.len); return best;
  }
  // ---- 5.2: the answer is in another language than the book. Numbers, names and words both languages took from the same root still meet:
  //      "mitokondri" and "mitochondria", "1905", "Einstein". That only points at the nearest sentence, so it needs a clear winner and is said to be a guess
  const root = (w) => w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch|c|q|x/g, 'k').replace(/[yj]/g, 'i').replace(/w/g, 'v').replace(/(.)\1+/g, '$1').slice(0, 5);
  function anchors(s) { const out = new Map(); for (const w of fold(s).match(/[\p{Script=Latin}\p{N}]+/gu) || []) { if (/^\d/.test(w)) { if (w.length > 1) out.set(w, w.length > 2 ? 1.6 : 0.9); } else if (w.length >= 5) out.set(root(w), 1); } return out; }
  function near(text, claim) {
    text = String(text || ''); const lg = L.tts ? L.tts.guess : () => ''; if (lg(text) === lg(String(claim || ''))) return null; const c = anchors(String(claim || '')); if (!c.size) return null; const ss = sentences(text).map((s) => Object.assign(s, { a: anchors(text.substr(s.start, s.len)) })), df = new Map(); for (const s of ss) for (const w of s.a.keys()) df.set(w, (df.get(w) || 0) + 1);
    const top = ss.map((s) => { let v = 0, n = 0; for (const [w, k] of c) if (s.a.has(w)) { v += k * Math.log(1 + ss.length / df.get(w)); n++; } return { s, v: v / Math.sqrt(1 + s.len / 160), n }; }).filter((x) => x.n >= 2).sort((a, b) => b.v - a.v);
    if (!top.length || (top[1] && top[0].v < top[1].v * 1.3)) return null; const { s, v } = top[0]; return { start: s.start, len: s.len, score: v, guess: true, text: text.substr(s.start, s.len) };
  }
  /** what an answer says just before one of its page buttons */
  function claimOf(btn) {
    const box = btn.closest('p,td,th,blockquote,.msg'); if (!box || btn.classList.contains('alt')) return ''; let t = '';
    const r = document.createRange(); r.setStart(box, 0); r.setEndBefore(btn);
    for (const part of r.cloneContents().childNodes) t += part.nodeType === 1 && part.classList.contains('cite') ? '\u0001' : part.nodeType === 1 && part.querySelector('.cite') ? [...part.childNodes].map((n) => (n.nodeType === 1 && n.classList.contains('cite') ? '\u0001' : n.textContent)).join('') : part.textContent;
    const seg = t.split('\u0001').map((x) => x.trim()).filter((x) => x.length > 8).pop() || ''; const s = sentences(seg); return s.length > 2 ? seg.slice(s[s.length - 2].start) : seg;
  }
  /** page buttons whose sentence was found get a mark; idx is the book's text that is already on the phone */
  function mark(root, idx) {
    if (!idx || !idx.pages) return; for (const b of root.querySelectorAll('.cite:not(.alt):not(.book)')) { const c = claimOf(b), f = c && find(idx.pages.get(+b.dataset.p), c); b.classList.toggle('sure', !!f); if (f) b.setAttribute('aria-label', b.textContent + ', ' + T('shows the sentence', 'cümleyi gösterir')); }
  }

  let off = 0, guessed = false;
  function clear() { clearTimeout(off); off = 0; const v = A.viewer; if (v && v.search && v.search.evidence) v.setSearch(null, null, -1); for (const x of document.querySelectorAll('.sh.ev')) x.classList.remove('ev'); const r = A.reader; if (r && r.sel && r.sel.evidence) r.clearSel(); }
  /** the scrolling view: its own search marks draw the sentence */
  async function inViewer(page, claim) {
    const v = A.viewer; v.goTo(page, false); let p = null; for (let k = 0; k < 60; k++) { p = v.pages[page]; if (p && p.textDone && p.el.querySelector('.textLayer').firstChild) break; await wait(60); }
    if (A.viewer !== v || !p || !p.textDone) return false; const w = document.createTreeWalker(p.el.querySelector('.textLayer'), NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n, text = ''; const starts = [];
    while ((n = w.nextNode())) { if (n.nodeType === 1) { if (n.tagName === 'BR' && !/\s$/.test(text)) text += ' '; } else if (n.data.length) { if (text && !/\s$/.test(text) && n.parentNode.tagName !== 'MARK') text += ' '; starts.push(text.length); text += n.data; } }
    const f = find(text, claim) || near(text, claim); if (!f) return false; guessed = !!f.guess;
    v.setSearch({ evidence: true, cache: new Map([[page, { text, starts, n: starts.length }]]) }, [{ page, start: f.start, len: f.len }], 0); p.el.querySelector('.sh').classList.add('ev'); await v.reveal(0, page); return !!p.el.querySelector('.sr');
  }
  /** the book: the pages turn there, then the sentence is lit the way a selection is */
  async function inBook(page, claim) {
    const r = A.reader; r.goTo(page); let i = -1;
    for (let k = 0; k < 60; k++) { await wait(80); if (A.reader !== r) return false; if (r.curl && r.curl.busy) continue; i = -1; for (let q = Math.max(0, r.cur - 1); q <= r.cur + 2; q++) if (r._pg(q) === page && r.visiblePages().includes(page)) { i = q; break; } if (i >= 0) break; }
    if (i < 0 || !r.src || !r.src.words) return false; const words = await r.src.words(page).catch(() => []); if (!words.length || A.reader !== r) return false;
    let text = ''; const at = words.map((w) => { const s = text.length ? text.length + 1 : 0; text += (text ? ' ' : '') + w.t; return s; }), f = find(text, claim) || near(text, claim); if (!f) return false; guessed = !!f.guess;
    let a = at.findIndex((s, k) => s + words[k].t.length > f.start), b = a; while (b + 1 < at.length && at[b + 1] < f.start + f.len) b++; if (a < 0) return false;
    await wait(200); if (A.reader !== r || r.sel || !r.visiblePages().includes(page) || (r.curl && r.curl.busy)) return false; r._selSet(i, words, a, b); r.sel.evidence = true; return true;
  }
  async function show(page, claim) {
    clear(); const go = A.chat && A.chat.goPage; if (A.chat) { const s = document.getElementById('chat-sheet'); if (s) s.classList.add('hidden'); } let ok = false;
    try { if (claim && A.mode === 'viewer' && A.viewer) ok = await inViewer(page, claim); else if (claim && A.mode === 'book' && A.reader && A.reader._selSet) ok = await inBook(page, claim); else { if (go) go(page); return false; } } catch (e) { console.warn('evidence', e); }
    if (ok && guessed) A.toast(T('The book is in another language. This is the nearest sentence.', 'Kitap başka bir dilde. En yakın cümle bu.'), 3200);
    if (ok) off = setTimeout(clear, 14000); else if (claim) A.toast(T('This is the page. The exact sentence could not be found.', 'Sayfa bu; ama cümlenin kendisini bulamadım.'), 3200);
    return ok;
  }
  { const pc = A.hooks.closed; A.hooks.closed = () => { clearTimeout(off); off = 0; if (pc) pc(); }; }
  L.evidence = { find, near, show, mark, claimOf, clear, stems, sentences };
})();
