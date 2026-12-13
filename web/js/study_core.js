/* Lumen 0.10 - study mode, logic only (no DOM): reads what kind of PDF this is, parses ready-made question banks on the phone,
 * cuts text books into teachable sections, checks what the AI wrote against the book text, and schedules repetition.
 * The idea: spend AI tokens only where they add value, and never trust them without a check. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), E = () => L.Efai;
  const fold = (s) => E().fold(s);
  const norm = (s) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const LET = 'ABCDE';

  // ---------------------------------------------------------------------------------------------------------------
  // 1. question banks ("soru bankası"): numbered questions with A-E options and an answer key somewhere
  // ---------------------------------------------------------------------------------------------------------------
  const KEY_HEAD = /^(?:cevap(?:lar)?(?:\s+anahtar[i]?)?|yanit(?:lar)?(?:\s+anahtar[i]?)?|dogru\s+cevap(?:lar)?|answer\s*keys?|answers|solutions?\s+key)\b/;
  const KEY_LINE = /^(?:\s*\d{1,3}\s*[-.):=]?\s*[A-E](?![A-Za-z])[\s,;|]*)+$/;
  const Q_START = /^\s*(\d{1,3})\s*[.)]\s*(\S.*)$/;
  const OPT_AT = /(?:^|\s)\(?([A-E])[.)]\s+/g;
  const INLINE_ANS = /^(?:dogru\s+)?(?:cevap|yanit|answer)\s*[:=-]\s*\(?([A-E])\b/;
  const EXPL = /^(?:cozum|aciklama|solution|explanation)\s*[:=-]?\s*(.*)$/;
  const FIG = /(sekil|grafik|tablo|figure|diagram|resim|harita|gorsel|chart)/;
  const isHeading = (t) => { const s = t.trim(); if (s.length < 3 || s.length > 70 || /[.?!:;,]$/.test(s) || /^\d/.test(s)) return false; const letters = s.replace(/[^\p{L}]/gu, ''); if (!letters) return false; const up = (s.match(/\p{Lu}/gu) || []).length; return up / letters.length > 0.6 || /^(?:test|unite|bolum|konu|chapter|unit|deneme|ders)\b/.test(fold(s)); };

  function optionPieces(t) { // [{letter,text}] pieces of a line, text before the first marker has letter ''
    const marks = []; let m; OPT_AT.lastIndex = 0;
    while ((m = OPT_AT.exec(t))) marks.push({ i: m.index + (m[0].length - m[0].trimStart().length), end: m.index + m[0].length, l: m[1] });
    const atStart = marks.length && /^\s*\(?[A-E][.)]\s/.test(t) && marks[0].i === 0 || (marks.length && t.slice(0, marks[0].i).trim() === '');
    if (!marks.length || (!atStart && marks.length < 2)) return [{ letter: '', text: t.trim() }];
    const out = []; if (marks[0].i > 0 && t.slice(0, marks[0].i).trim()) out.push({ letter: '', text: t.slice(0, marks[0].i).trim() });
    marks.forEach((k, j) => out.push({ letter: k.l, text: t.slice(k.end, j + 1 < marks.length ? marks[j + 1].i : t.length).trim() }));
    return out;
  }

  function parseBank(pages) {
    const lines = []; pages.forEach((txt, p) => { for (const t of (txt || '').split('\n')) { const s = t.replace(/\s+/g, ' ').trim(); if (s) lines.push({ p, t: s, f: fold(s) }); } });
    // answer key: a heading followed by lines made only of "1-A 2-C ..." pairs, else a dense tail of such lines
    let keyStart = -1;
    for (let i = lines.length - 1; i >= 0; i--) { if (KEY_HEAD.test(lines[i].f) && lines.slice(i + 1, i + 30).filter((x) => KEY_LINE.test(x.t)).length >= 2) { keyStart = i; break; } }
    if (keyStart < 0) { let j = lines.length, n = 0; while (j > 0 && (KEY_LINE.test(lines[j - 1].t) || (j >= 2 && KEY_HEAD.test(lines[j - 1].f)))) { j--; if (KEY_LINE.test(lines[j].t)) n++; } if (n >= 3) keyStart = j; }
    const keyRuns = []; if (keyStart >= 0) {
      let prev = 1e9; for (const ln of lines.slice(keyStart)) { if (!KEY_LINE.test(ln.t)) continue; const re = /(\d{1,3})\s*[-.):=]?\s*([A-E])(?![A-Za-z])/g; let m; while ((m = re.exec(ln.t))) { const n = +m[1]; if (n <= prev) keyRuns.push({}); keyRuns[keyRuns.length - 1][n] = LET.indexOf(m[2]); prev = n; } }
    }
    let body = lines; if (keyStart >= 0) { let miss = 0, end = lines.length; for (let i = keyStart + 1; i < lines.length; i++) { if (KEY_LINE.test(lines[i].t)) miss = 0; else if (++miss >= 12) { end = i - miss + 1; break; } } body = lines.slice(0, keyStart).concat(lines.slice(end)); lines.length = end; }
    const items = []; let cur = null, prevNum = 1e9, run = -1, topic = '', pendingTopic = '';
    const close = () => { if (!cur) return; const opts = cur.opts.filter((o) => o.text); const seq = cur.opts.map((o) => o.l).join(''); if (cur.opts.length >= 3 && LET.startsWith(seq) && opts.length === cur.opts.length && cur.stem.length >= 8) items.push(cur); cur = null; };
    for (const ln of body) {
      const q = Q_START.exec(ln.t), sol = EXPL.exec(ln.f), ia = INLINE_ANS.exec(ln.f);
      if (q && !(cur && cur.opts.length === 0 && cur.stem.length < 6 && false)) {
        const n = +q[1], first = optionPieces(q[2]);
        // a numbered line only starts a question when the number goes on (or restarts at 1) - otherwise it is a list item in the text
        if (!cur || cur.opts.length >= 3 || n === (cur.num + 1)) { close(); if (n <= prevNum && n !== prevNum + 1) { run++; } else if (run < 0) run = 0; prevNum = n; cur = { num: n, run, stem: '', opts: [], p: ln.p, tp: pendingTopic || topic, e: '', a: -1 }; if (pendingTopic) { topic = pendingTopic; pendingTopic = ''; cur.tp = topic; } for (const pc of first) add(pc); continue; }
      }
      if (!cur) { if (isHeading(ln.t)) pendingTopic = ln.t; continue; }
      if (ia && cur.opts.length >= 2) { cur.a = LET.indexOf(ia[1]); continue; }
      if (cur.opts.length >= 3 && isHeading(ln.t) && !optionPieces(ln.t)[0].letter) { pendingTopic = ln.t; cur.inE = false; continue; }
      if (sol && cur.opts.length >= 2) { cur.inE = true; const o = ln.t.replace(/^[^:=\-]*[:=\-]?\s*/, ''); if (o) cur.e += o + ' '; continue; }
      if (cur.inE) { cur.e += ln.t + ' '; continue; }
      for (const pc of optionPieces(ln.t)) add(pc);
    }
    function add(pc) { if (!cur) return; if (pc.letter) { cur.opts.push({ l: pc.letter, text: pc.text }); } else if (cur.opts.length) { cur.opts[cur.opts.length - 1].text += ' ' + pc.text; } else cur.stem += (cur.stem ? ' ' : '') + pc.text; }
    close();
    // numbering runs of questions vs the key
    const qRuns = new Set(items.map((x) => x.run)).size;
    let resolved = 0;
    for (const it of items) {
      if (it.a < 0 && keyRuns.length) { const kr = keyRuns.length === qRuns ? keyRuns[it.run] : (keyRuns.length === 1 ? keyRuns[0] : null); if (kr && kr[it.num] != null) it.a = kr[it.num]; }
      if (it.a >= 0 && it.a < it.opts.length) resolved++; else it.a = -1;
    }
    if (keyRuns.length && keyRuns.length !== qRuns && keyRuns.length !== 1) { // different run counts: pair by position when the totals agree
      const flat = keyRuns.flatMap((r) => Object.keys(r).map(Number).sort((a, b) => a - b).map((k) => r[k]));
      if (flat.length === items.length) { resolved = 0; items.forEach((it, i) => { it.a = flat[i] < it.opts.length ? flat[i] : -1; if (it.a >= 0) resolved++; }); }
    }
    const multi = qRuns > 1;
    return { items: items.map((it) => ({ q: it.stem.trim(), o: it.opts.map((o) => o.text.trim()), a: it.a, e: it.e.trim().slice(0, 500), p: it.p, tp: it.tp || (multi ? 'Test ' + (it.run + 1) : ''), fig: FIG.test(fold(it.stem)) })), resolved, hasKey: keyRuns.length > 0, runs: qRuns };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 2. what kind of document is this?
  // ---------------------------------------------------------------------------------------------------------------
  function analyze(pages) {
    const chars = pages.reduce((a, t) => a + (t || '').length, 0), withText = pages.filter((t) => (t || '').trim().length > 80).length;
    const lang = E().detectLang(pages.filter(Boolean).slice(0, 8).join(' ')) || '';
    if (!chars || withText < Math.max(1, pages.length * 0.15)) return { kind: 'scan', lang, chars, pages: pages.length };
    const bank = parseBank(pages);
    if (bank.items.length >= 8 && bank.items.length >= pages.length * 0.5) return { kind: 'qbank', lang, chars, pages: pages.length, bank };
    const avg = chars / Math.max(1, withText), lines = pages.join('\n').split('\n').filter((x) => x.trim()), ll = lines.reduce((a, x) => a + x.length, 0) / Math.max(1, lines.length);
    return { kind: avg < 650 && ll < 60 ? 'slides' : 'text', lang, chars, pages: pages.length, bank: bank.items.length >= 3 ? bank : null };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 3. sections of a text book, ranked by how teachable they look
  // ---------------------------------------------------------------------------------------------------------------
  const CUES = /(is defined as|are defined as|refers to|is called|are called|is known as|are known as|consists of|is the process|denir|tanimlanir|tanimidir|adlandirilir|anlamina gelir|ifade eder|olarak bilinir|teorem|theorem|kural|kuralı|law of|principle|ilke|formul|ozellikleri|avantaj|dezavantaj|sonuc olarak|therefore|because|cunku|nedeniyle|farki|difference between)/;
  const JUNK = /(icindekiler|contents|kaynakca|references|bibliography|dizin|index|onsoz|preface|acknowledg)/;
  function cleanPage(t) { return (t || '').replace(/\n(?=[a-zçğıöşü,;])/g, ' ').replace(/\s+/g, ' ').trim(); }
  function sections(pages) {
    const out = []; let cur = null;
    const flush = () => { if (cur && cur.text.length >= 500) out.push(cur); cur = null; };
    pages.forEach((raw, p) => {
      const t = cleanPage(raw), f = fold(t);
      const junk = t.length < 300 || /\.{5,}|…{3,}/.test(t) || (t.replace(/\D/g, '').length / Math.max(1, t.length) > 0.35) || (t.length < 1200 && JUNK.test(f.slice(0, 80)));
      if (junk) { flush(); return; }
      let rest = t; while (rest.length) {
        const room = 3200 - (cur ? cur.text.length : 0), cut = rest.length <= room ? rest.length : (() => { const w = rest.slice(0, room), k = Math.max(w.lastIndexOf('. '), w.lastIndexOf('? '), w.lastIndexOf('! ')); return k > room * 0.5 ? k + 1 : room; })();
        if (!cur) cur = { p0: p, p1: p, text: '' }; cur.text += (cur.text ? ' ' : '') + rest.slice(0, cut).trim(); cur.p1 = p; rest = rest.slice(cut).trim();
        if (cur.text.length >= 1800) flush();
      }
    });
    flush();
    return out.map((s, i) => { const f = fold(s.text), cues = (f.match(new RegExp(CUES.source, 'g')) || []).length, toks = new Set(f.match(/[a-z]{5,}/g) || []); s.id = 's' + s.p0 + '-' + s.p1 + '-' + i; s.score = cues * 2 + toks.size / Math.sqrt(s.text.length / 100) + (/\d/.test(s.text) ? 1 : 0); return s; });
  }
  /** sections to teach from, in book order, dropping the least informative quarter */
  function pickSections(secs, max = 40) {
    if (!secs.length) return []; const sorted = secs.map((s) => s.score).sort((a, b) => a - b), cut = sorted[Math.floor(sorted.length * 0.25)] || 0;
    let keep = secs.filter((s) => s.score >= cut); if (keep.length > max) { const top = new Set(keep.slice().sort((a, b) => b.score - a.score).slice(0, max).map((s) => s.id)); keep = keep.filter((s) => top.has(s.id)); }
    return keep;
  }
  /** the sentences most likely to be the important facts: they steer the model toward what matters */
  function keySentences(text, n = 3) {
    return E().sentences(text).map((s) => ({ s, k: (fold(s).match(new RegExp(CUES.source, 'g')) || []).length * 2 + (/\d/.test(s) ? 0.5 : 0) + Math.min(s.length, 200) / 400 })).filter((x) => x.k >= 1.5 && x.s.length < 260).sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.s);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 4. asking the model, and checking what it wrote
  // ---------------------------------------------------------------------------------------------------------------
  const GEN_SYSTEM = 'You write exam-quality study material from ONE textbook excerpt. Rules: use ONLY facts stated in the excerpt. Every item has a "quote": a verbatim passage (at most 140 characters) copied exactly from the excerpt that proves the answer. Questions must stand alone: never write "the text", "the excerpt" or "the author". ' +
    'Multiple-choice: exactly 4 plausible options of similar length, exactly one correct, distractors are realistic misconceptions or neighbouring facts; never "all of the above" / "none of the above". Prefer why / how / which-is-different / apply questions over trivia when the excerpt allows. ' +
    'Flashcards: "f" is a term or short question, "b" the answer in at most 25 words. Explanations "e": one sentence, at most 25 words. Write EVERYTHING (topic, questions, options, explanations, flashcards) in the language named on the "Language:" line of the user message, never in another language, even if you think another is more common. ' +
    'Flashcard fronts must stand alone ("What does the mitochondrion do?" not "What does it do?"). ' +
    'True/false ("tf"): "s" is a clear statement that is either exactly true or clearly false according to the excerpt (make roughly half false by changing one key fact), "v" true or false. Short answer ("sa"): "q" a question answerable in at most 12 words, "a" the model answer, "k" 1-4 keywords a correct answer must contain. ' +
    'Reply with ONLY this JSON: {"topic":"2-4 word topic","mcq":[{"q":"","o":["","","",""],"a":0,"e":"","quote":"","d":2}],"cards":[{"f":"","b":"","quote":""}],"tf":[{"s":"","v":true,"e":"","quote":""}],"sa":[{"q":"","a":"","k":[""],"e":"","quote":""}]} where d is 1 easy, 2 medium, 3 hard. Leave out the lists you were not asked for. If the excerpt has nothing teachable return {"topic":"","mcq":[],"cards":[]}.';
  /** o (Pagae 1.3): { types: ['mcq','tf','sa','cards'], diff: 1|2|3 } */
  function genPrompt(sec, subject, nq, nc, lang, o = {}) {
    const ks = keySentences(sec.text), ty = o.types || ['mcq', 'cards'], want = [];
    if (ty.includes('mcq')) want.push(`${nq} multiple-choice questions`); if (ty.includes('tf')) want.push(`${Math.max(2, nq - 1)} true/false statements`); if (ty.includes('sa')) want.push(`${Math.max(1, nq - 2)} short-answer questions`); if (ty.includes('cards')) want.push(`${nc} flashcards`);
    const diff = o.diff === 1 ? '\nDifficulty: easy (direct recall of stated facts).' : o.diff === 3 ? '\nDifficulty: hard (application, comparison, cause and effect; still answerable from the excerpt).' : '';
    return `Subject: ${subject || 'unknown'}\nLanguage: ${lang === 'tr' ? 'Turkish (Türkçe)' : lang === 'en' ? 'English' : 'the same language as the excerpt'}\nPages: ${sec.p0 + 1}${sec.p1 > sec.p0 ? '-' + (sec.p1 + 1) : ''}\nWrite ${want.join(', ') || nq + ' multiple-choice questions'}.${diff}` + (ks.length ? `\nLikely key facts:\n${ks.map((x) => '- ' + x).join('\n')}` : '') + `\n\nExcerpt:\n"""\n${sec.text}\n"""`;
  }
  /** parse JSON from a model reply, also when it was cut off in the middle of an item */
  function parseJson(text) {
    if (!text) return null; const a = text.indexOf('{'); if (a < 0) return null; let s = text.slice(a); const b = s.lastIndexOf('}'); if (b >= 0) { try { return JSON.parse(s.slice(0, b + 1)); } catch (e) { /* try to repair */ } }
    s = s.replace(/,\s*([}\]])/g, '$1');
    for (let cut = s.lastIndexOf('}'); cut > 0; cut = s.lastIndexOf('}', cut - 1)) { const head = s.slice(0, cut + 1); for (const tail of [']}', '],"cards":[]}', ']}]}', '}]}', ']}]}']) { try { const j = JSON.parse(head + tail); if (j && typeof j === 'object') return j; } catch (e) { /* next */ } } }
    return null;
  }
  const tokSet = (s) => new Set(norm(s).split(' ').filter(Boolean));
  function quoteOK(quote, secNorm, secTok) {
    const q = norm(quote || ''); if (q.length < 12) return false; if (secNorm.includes(q)) return true;
    const w = q.split(' ').filter(Boolean); if (w.length < 4) return false; let hit = 0; for (const x of w) if (secTok.has(x)) hit++;
    if (hit / w.length < 0.85) return false;
    // words must also appear close together, in order (a re-ordered list of words from the page is not evidence)
    let pos = -1, ok = 0; for (const x of w) { const k = secNorm.indexOf(' ' + x + ' ', pos + 1); if (k >= 0 && k - pos < 160) { ok++; pos = k; } } return ok / w.length >= 0.8;
  }
  const jaccard = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / Math.max(1, a.size + b.size - i); };
  const BAD_OPT = /^(all|none|both|hepsi|hicbiri|yukaridakilerin)\b.*\b(above|these|them|dogru|dogrudur|yanlis)\b|^(a ve b|b ve c|a and b|all of the above|none of the above)$/;
  /** turn a model reply into checked items; returns { items, topic, dropped } */
  function validate(reply, sec, existing, shuffle = true, lang = '') {
    const j = typeof reply === 'string' ? parseJson(reply) : reply, items = [], res = { items, topic: '', dropped: 0 };
    if (!j) { res.dropped = -1; return res; } res.topic = String(j.topic || '').slice(0, 40);
    const secN = ' ' + norm(sec.text) + ' ', secT = tokSet(sec.text), seen = (existing || []).map((x) => tokSet(x.q));
    const dup = (q) => { const t = tokSet(q); if (seen.some((s) => jaccard(s, t) >= 0.7)) return true; seen.push(t); return false; };
    for (const m of Array.isArray(j.mcq) ? j.mcq : []) {
      try {
        const q = String(m.q || '').trim(), o = (Array.isArray(m.o) ? m.o : []).map((x) => String(x || '').trim()), a = Number.isInteger(m.a) ? m.a : parseInt(m.a, 10);
        const nn = new Set(o.map(norm)), dl = E().detectLang(q + '. ' + o.join('. '));
        if (lang && dl && dl !== lang) { res.dropped++; continue; }
        if (q.length < 12 || q.length > 320 || o.length !== 4 || o.some((x) => !x || x.length > 180) || nn.size !== 4 || !(a >= 0 && a < 4) || BAD_OPT.test(norm(o[a])) || o.some((x) => BAD_OPT.test(norm(x))) || /\b(the text|the excerpt|the passage|metne gore|parcaya gore|yazara gore)\b/.test(fold(q)) || !quoteOK(m.quote, secN, secT)) { res.dropped++; continue; }
        const an = norm(o[a]); if (an.length >= 8 && norm(q).includes(an)) { res.dropped++; continue; } // the question gives the answer away
        if (dup(q)) { res.dropped++; continue; }
        let opts = o.slice(), ans = a; if (shuffle) { const idx = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [idx[i], idx[k]] = [idx[k], idx[i]]; } opts = idx.map((i) => o[i]); ans = idx.indexOf(a); }
        items.push({ t: 'q', q, o: opts, a: ans, e: String(m.e || '').trim().slice(0, 240), d: [1, 2, 3].includes(+m.d) ? +m.d : 2, quote: String(m.quote).trim().slice(0, 160) });
      } catch (e) { res.dropped++; }
    }
    for (const c of Array.isArray(j.cards) ? j.cards : []) {
      const f = String(c.f || '').trim(), b = String(c.b || '').trim();
      const cl = E().detectLang(f + '. ' + b);
      if ((lang && cl && cl !== lang) || f.length < 2 || f.length > 200 || b.length < 2 || b.length > 300 || !quoteOK(c.quote, secN, secT) || dup(f)) { res.dropped++; continue; }
      items.push({ t: 'c', q: f, o: [], a: -1, e: b, d: 2, quote: String(c.quote).trim().slice(0, 160) });
    }
    const lab = lang === 'tr' ? ['Doğru', 'Yanlış'] : ['True', 'False'];
    for (const m of Array.isArray(j.tf) ? j.tf : []) {
      const q = String(m.s || '').trim(), v = m.v === true || m.v === 'true', tl = E().detectLang(q);
      if ((lang && tl && tl !== lang) || q.length < 12 || q.length > 300 || typeof m.v === 'undefined' || !quoteOK(m.quote, secN, secT) || dup(q)) { res.dropped++; continue; }
      items.push({ t: 'q', kind: 'tf', q, o: lab.slice(), a: v ? 0 : 1, e: String(m.e || '').trim().slice(0, 240), d: 1, quote: String(m.quote).trim().slice(0, 160) });
    }
    for (const m of Array.isArray(j.sa) ? j.sa : []) {
      const q = String(m.q || '').trim(), a = String(m.a || '').trim(), k = (Array.isArray(m.k) ? m.k : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4), sl = E().detectLang(q + '. ' + a);
      if ((lang && sl && sl !== lang) || q.length < 8 || q.length > 260 || a.length < 1 || a.length > 160 || !quoteOK(m.quote, secN, secT) || dup(q)) { res.dropped++; continue; }
      items.push({ t: 's', q, o: [], a: -1, e: a, k: k.length ? k : [a], why: String(m.e || '').trim().slice(0, 240), d: 2, quote: String(m.quote).trim().slice(0, 160) });
    }
    return res;
  }
  /** short answers are checked on the phone: share of keywords (folded, stem-tolerant) found in the user's answer */
  function checkShort(user, it) {
    const u = ' ' + norm(user) + ' ', ks = (it.k && it.k.length ? it.k : [it.e]).map(norm).filter(Boolean); if (!ks.length || !u.trim()) return 0;
    let hit = 0; for (const k of ks) { const w = k.split(' ').filter(Boolean); const ok = w.filter((x) => u.includes(' ' + x.slice(0, Math.max(4, x.length - 3)))).length / w.length; if (ok >= 0.6) hit++; }
    return hit / ks.length;
  }

  // question banks without an answer key: the model solves them (clearly labelled as AI answers)
  const SOLVE_SYSTEM = 'You are an exam tutor. For each numbered multiple-choice question give the single best answer letter and a one-sentence reason (at most 20 words) in the language of the question. If a question needs a figure or table you cannot see, answer "?". Reply with ONLY JSON: [{"n":1,"a":"C","e":"..."}]';
  const solvePrompt = (batch) => batch.map((it, i) => `${i + 1}. ${it.q}\n${it.o.map((o, k) => LET[k] + ') ' + o).join('\n')}`).join('\n\n');
  function parseSolve(reply, n) {
    let j = null; try { const a = reply.indexOf('['), b = reply.lastIndexOf(']'); j = JSON.parse(reply.slice(a, b + 1)); } catch (e) { const obj = parseJson(reply); j = obj && Array.isArray(obj.answers) ? obj.answers : null; }
    const out = new Array(n).fill(null); for (const r of Array.isArray(j) ? j : []) { const k = (parseInt(r.n, 10) || 0) - 1, a = LET.indexOf(String(r.a || '').trim().toUpperCase()[0]); if (k >= 0 && k < n && a >= 0) out[k] = { a, e: String(r.e || '').slice(0, 200) }; } return out;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 5. spaced repetition (Leitner boxes) and sessions
  // ---------------------------------------------------------------------------------------------------------------
  const DAY = 864e5, BOX_DAYS = [0, 1, 3, 7, 16, 35, 80];
  function grade(it, g, now = Date.now()) { // g: 0 again, 1 hard, 2 good, 3 easy (quiz answers use 0 and 2)
    const b = it.box || 0; it.n = (it.n || 0) + 1; it.last = now; if (g >= 2) it.ok = (it.ok || 0) + 1; else if (g === 0) it.bad = (it.bad || 0) + 1;
    it.box = g === 0 ? 0 : g === 1 ? Math.max(1, Math.min(b, 2)) : Math.min(6, b + (g === 3 ? 2 : 1));
    it.due = it.box === 0 ? now : now + BOX_DAYS[it.box] * DAY; return it;
  }
  const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const usable = (it) => it.t === 'c' || it.t === 's' || (it.a >= 0 && (it.o.length >= 3 || (it.kind === 'tf' && it.o.length === 2)));
  function topicStats(items) {
    const m = new Map(); for (const it of items) { const k = it.tp || '-'; const r = m.get(k) || { topic: k, n: 0, seen: 0, ok: 0, bad: 0, box: 0 }; r.n++; if (it.n) { r.seen++; r.ok += it.ok || 0; r.bad += it.bad || 0; } r.box += it.box || 0; m.set(k, r); }
    return [...m.values()].map((r) => ({ ...r, acc: r.ok + r.bad ? r.ok / (r.ok + r.bad) : null, mastery: r.n ? r.box / (r.n * 6) : 0 })).sort((a, b) => (a.acc == null ? 2 : a.acc) - (b.acc == null ? 2 : b.acc));
  }
  function buildSession(items, o = {}) {
    const now = o.now || Date.now(), n = o.n || 10; let pool = items.filter(usable); if (o.topic) pool = pool.filter((x) => (x.tp || '-') === o.topic); if (o.only) pool = pool.filter((x) => x.t === o.only);
    if (o.mode === 'exam') return shuf(pool.filter((x) => x.t === 'q')).slice(0, n);
    const due = pool.filter((x) => x.n && x.due <= now).sort((a, b) => a.due - b.due), fresh = shuf(pool.filter((x) => !x.n)), weak = pool.filter((x) => x.n && x.due > now && (x.bad || 0) > (x.ok || 0)), out = [];
    const take = (arr, k) => { for (const x of arr) { if (out.length >= k) break; if (!out.includes(x)) out.push(x); } };
    take(due, Math.ceil(n * 0.7)); take(fresh, Math.max(out.length, Math.ceil(n * 0.7)) + (due.length ? 0 : n)); take(weak, n); take(pool.filter((x) => !out.includes(x)).sort((a, b) => (a.due || 0) - (b.due || 0)), n);
    return shuf(out.slice(0, n));
  }
  const counts = (items, now = Date.now()) => { const u = items.filter(usable); return { total: u.length, q: u.filter((x) => x.t === 'q').length, c: u.filter((x) => x.t === 'c').length, s: u.filter((x) => x.t === 's').length, due: u.filter((x) => x.n && x.due <= now).length, fresh: u.filter((x) => !x.n).length, mastered: u.filter((x) => (x.box || 0) >= 4).length }; };

  L.StudyCore = { checkShort, parseBank, analyze, sections, pickSections, keySentences, GEN_SYSTEM, genPrompt, parseJson, validate, quoteOK, SOLVE_SYSTEM, solvePrompt, parseSolve, grade, buildSession, topicStats, counts, usable, norm, BOX_DAYS };
})();
