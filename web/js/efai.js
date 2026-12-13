/* Efai - Lumen's reading assistant. Summarises what is on the page you are reading.
 *  - Default: fully on-device extractive summary (works offline, nothing leaves the phone).
 *  - Optional: Claude (Anthropic API) for a fluent, abstractive summary, using the user's own API key.
 *    The key is stored only on this device. Comics/scans without text are sent as an image to Claude. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});

  const STOP = new Set(('a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i you he she we they them his her our your their not no do does did have has had will would can could should may might than then so such also into over under about after before between more most other some any each very just there here which who whom what when where why how ' +
    've bir ve veya ama ile için bu şu o da de mi mı mu mü ne çok daha en gibi kadar ise ki ya hem her tüm bazı olan olarak olarak oldu olur olmuş var yok ben sen biz siz onlar bunu şunu onu bunlar şunlar diye göre sonra önce ancak fakat çünkü ayrıca'
  ).split(' '));
  const TR = /[çğıöşüÇĞİÖŞÜ]/;

  const words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
  const stem = (w) => w.replace(/(ing|ed|es|s|lar|ler|ın|in|un|ün|da|de|ta|te|ı|i|u|ü)$/u, '');

  // ---- retrieval text handling (separate from the summariser above, which keeps the original spelling) ----------------------
  /** lower-case with Turkish rules, then drop accents: ç ğ ı ö ş ü -> c g i o s u, so "Fırtına" and "firtina" are the same word */
  const fold = (s) => s.replace(/İ/g, 'i').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}+/gu, '');
  const EN_W = new Set('the and of to is in that it with for as was are this be on at by from or an which have has had not but they his her you we what who did does how why when where about were been will would can'.split(' '));
  const TR_W = new Set('bir ve bu da de ile icin ne mi gibi daha cok olan oldu ama ancak sonra kadar her ya ki ben sen biz nasil neden nerede hangi kim kac var yok icinde diye gore ise olarak onun bunu'.split(' '));
  /** 'tr', 'en' or '' (unknown / too little text) */
  function detectLang(text) {
    const s = text.slice(0, 4000), ws = fold(s).match(/[a-z]+/g) || []; if (ws.length < 2) return '';
    let en = 0, tr = 0; for (const w of ws) { if (EN_W.has(w)) en++; if (TR_W.has(w)) tr++; }
    tr += 2 * (s.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length; const best = Math.max(en, tr);
    if (best / ws.length < 0.06 && best < 4) return '';
    return tr > en ? 'tr' : en > tr ? 'en' : '';
  }
  const ASKW = 'kim kime kimi kimde ne nedir nerede nerde nasil neden niye kimin hangisi hangi kacinci kitap kitapta kitabin kitabi metin metinde anlat anlatiyor anlatir anlatildi soyle soru lutfen bana bize bahset bahsediyor yazar yazmis sayfa sayfada belge belgede';
  const STOPF = new Set([...STOP].map(fold).concat(ASKW.split(' ')));
  const enStem = (w) => { const r = w.replace(/(ing|ed|es|s)$/, ''); return r.length >= 3 ? r : w; };
  /** search terms: folded, without stop words; Turkish is agglutinative ("fenerinde", "fenerden") so there the first 5 letters stand for the word */
  function terms(s, tr) {
    const out = []; for (const w of (fold(s).match(/[\p{L}\p{N}]+/gu) || [])) { if (w.length < 3 || /^\d+$/.test(w) || STOPF.has(w)) continue; out.push(tr ? w.slice(0, 5) : enStem(w)); }
    return out;
  }

  function sentences(text) {
    const flat = text.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const parts = flat.split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}"“(])/u).map((s) => s.trim()).filter((s) => s.length >= 25);
    return parts.length ? parts : (flat.length >= 25 ? [flat] : []);
  }

  /** Extractive summary: TF-weighted sentence scoring + position bonus. Returns { bullets, keywords, lang }. */
  function summarizeLocal(text, maxBullets = 4) {
    const lang = TR.test(text) ? 'tr' : 'en', sents = sentences(text);
    if (!sents.length) return null;
    const tf = new Map(); for (const w of words(text)) { const k = stem(w); tf.set(k, (tf.get(k) || 0) + 1); }
    const max = Math.max(1, ...tf.values());
    const scored = sents.map((s, i) => {
      const ws = words(s); if (!ws.length) return { s, i, score: 0 };
      let sc = 0; for (const w of ws) sc += (tf.get(stem(w)) || 0) / max;
      sc = sc / Math.sqrt(ws.length + 4);                                  // favour dense, not just long, sentences
      if (i === 0) sc *= 1.35; if (s.length > 320) sc *= 0.7; if (s.length < 45) sc *= 0.8;
      return { s, i, score: sc };
    });
    const n = Math.min(maxBullets, Math.max(1, Math.ceil(sents.length / 3)));
    const picked = scored.slice().sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
    const keywords = [...tf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => {
      const full = words(text).find((w) => stem(w) === k); return full || k;
    });
    return { bullets: picked, keywords, lang };
  }

  const API = 'https://api.anthropic.com/v1/messages';
  const SYSTEM = 'You are Efai, the reading assistant inside the Lumen book reader. Summarise the page the reader is looking at. ' +
    'Write 3 to 5 short bullet points that capture the key ideas, then one line starting with "Key terms:" listing up to 5 terms. ' +
    'Be faithful to the page; do not invent facts. Reply in the language of the page unless told otherwise. Use plain text, bullets start with "• ".';

  async function summarizeClaude({ key, model, text, imageDataUrl, language, pages, signal, fetchImpl }) {
    if (L.aiConsent) await L.aiConsent('claude');
    const content = [];
    if (imageDataUrl) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageDataUrl.split(',')[1] } });
    const ask = (language && language !== 'auto' ? 'Reply in ' + (language === 'tr' ? 'Turkish' : 'English') + '.\n' : '') + 'Pages: ' + pages + '\n' +
      (text ? '\nPage text:\n"""\n' + text.slice(0, 12000) + '\n"""' : '\n(The page is an image; read it and summarise it.)');
    content.push({ type: 'text', text: ask });
    const res = await (fetchImpl || fetch)(API, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 500, system: SYSTEM, messages: [{ role: 'user', content }] }),
    });
    if (!res.ok) {
      let msg = 'Claude request failed (' + res.status + ')';
      try { const j = await res.json(); if (j.error && j.error.message) msg += ': ' + j.error.message; } catch (e) { /* ignore */ }
      if (res.status === 401) msg = 'Your API key was rejected. Check it in Settings → Efai.';
      throw new Error(msg);
    }
    const j = await res.json(), out = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
    if (!out) throw new Error('Claude returned an empty answer.');
    return out;
  }


  // ---- Groq Cloud (OpenAI-compatible chat API). Runs in the cloud, so the phone only sends a few KB of text. ----
  /** anonymous random id of this installation (no account, no device data); lets the proxy share the daily allowance fairly */
  const installId = () => { let v = null; try { v = localStorage.getItem('lumen.iid'); if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)); localStorage.setItem('lumen.iid', v); } } catch (e) { v = 'nostore-' + Date.now().toString(36) + 'abcdefgh'; } return v; };
  L.installId = installId; let legacyProxy = false;
  const GROQ = 'https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/chat'; // our own proxy: the Groq key lives on the server, never in the app
  L.GROQ_MODELS = [['openai/gpt-oss-20b', 'GPT-OSS 20B (fast, simple)'], ['openai/gpt-oss-120b', 'GPT-OSS 120B (better answers, slower)']];
  /** one Efai action (a question, a translation, a quiz): its calls share this id and cost one question together */
  //  ({id}: a long task that runs out of calls on one question moves on to a new id, shared by its next calls too)
  const actId = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  const newAct = () => ({ id: actId() });
  // ---- 2.5: Efai usage on this phone - how long answers take and how much text goes out, kept only here --------------
  //  Nothing is sent anywhere: the last 100 calls are kept in localStorage so the reader (and a developer looking at the
  //  diagnostics) can see real latency and size. Tokens are estimated from characters (about 3.6 per token).
  const USAGE_KEY = 'lumen.efai.usage';
  const usage = {
    all() { try { const a = JSON.parse(localStorage.getItem(USAGE_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
    record(r) { try { const a = usage.all(); a.push(r); localStorage.setItem(USAGE_KEY, JSON.stringify(a.slice(-100))); } catch (e) { /* storage full or private mode */ } },
    clear() { try { localStorage.removeItem(USAGE_KEY); } catch (e) { /* none */ } },
    /** {calls, ok, failed, p50, p95 (ms to the whole answer), first (median ms to the first streamed text), tokIn, tokOut (sums)} over the kept calls */
    summary() {
      const a = usage.all(), ok = a.filter((r) => r.ok), ms = ok.map((r) => r.ms).sort((x, y) => x - y), fs = ok.filter((r) => r.first > 0).map((r) => r.first).sort((x, y) => x - y);
      const q = (s, p) => (s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : 0);
      return { calls: a.length, ok: ok.length, failed: a.length - ok.length, p50: q(ms, 0.5), p95: q(ms, 0.95), first: q(fs, 0.5), tokIn: Math.round(a.reduce((s, r) => s + (r.cin || 0), 0) / 3.6), tokOut: Math.round(ok.reduce((s, r) => s + (r.cout || 0), 0) / 3.6) };
    },
  };
  const charsOf = (system, messages) => (system || '').length + messages.reduce((s, m) => s + (typeof m.content === 'string' ? m.content.length : (m.content || []).reduce((t, p) => t + (p && p.type === 'text' ? p.text.length : 0), 0)), 0);

  async function groqChat(o) {
    const t0 = Date.now(), first = { ms: 0 }, cin = charsOf(o.system, o.messages || []);
    const onDelta = o.onDelta && ((t) => { if (!first.ms) first.ms = Date.now() - t0; o.onDelta(t); });
    const rec = (ok, out, status) => usage.record({ t: t0, ms: Date.now() - t0, first: first.ms, model: o.model || 'openai/gpt-oss-20b', cin, cout: (out || '').length, ok, status: status || 0, stream: !!o.onDelta });
    try { const out = await groqCall(Object.assign({}, o, { onDelta: o.onDelta ? onDelta : undefined })); rec(true, out, 200); return out; }
    catch (e) { if (e.name !== 'AbortError') rec(false, '', e.status || (e.offline ? -1 : 0)); throw e; }
  }

  async function groqCall({ key, model, system, messages, signal, maxTokens = 600, temperature = 0.2, effort, onDelta, fetchImpl, act, _again }) {
    act = act || newAct();
    const body = { model: model || 'openai/gpt-oss-20b', messages: [{ role: 'system', content: system }].concat(messages), max_tokens: maxTokens, temperature, stream: !!onDelta }; if (!Array.isArray((messages[messages.length - 1] || {}).content)) body.effort = effort || 'low'; // low reasoning by default: answers cost less and arrive sooner
    if (L.aiConsent) await L.aiConsent('groq'); // one-time, explicit permission before anything leaves the phone
    let res;
    const send = (plain) => (fetchImpl || fetch)(GROQ, { method: 'POST', signal, headers: plain ? { 'content-type': 'application/json' } : { 'content-type': 'application/json', 'x-pagae-id': installId(), 'x-pagae-v': L.VERSION || '', 'x-pagae-act': act.id }, body: JSON.stringify(body) });
    try { res = await send(legacyProxy); }
    catch (e) {
      if (e.name === 'AbortError') throw e;
      // an older proxy refuses the extra headers in the CORS preflight: try once without them before calling it offline
      if (!legacyProxy) { try { res = await send(true); legacyProxy = true; } catch (e2) { if (e2.name === 'AbortError') throw e2; } }
      if (!res) { const err = new Error('Could not reach Efai. Check your internet connection.'); err.offline = true; throw err; }
    }
    try { const left = res.headers && res.headers.get('x-pagae-credits'); if (left !== null && left !== undefined && L.credits) L.credits.note(left); } catch (e) { /* no header */ }
    if (!res.ok) {
      let msg = 'Efai request failed (' + res.status + ')', raw = '', code = '', bal = 0;
      try { const j = await res.json(); if (j.error && j.error.message) { msg += ': ' + j.error.message; raw = j.error.message; code = j.error.code || ''; bal = j.error.balance; } } catch (e) { /* ignore */ }
      if (res.status === 402 && code === 'action' && !_again) { act.id = actId(); return groqCall({ key, model, system, messages, signal, maxTokens, temperature, effort, onDelta, fetchImpl, act, _again: true }); }   // a very long task: the next part is a new question
      if (res.status === 402) { if (L.credits) L.credits.empty(bal); const err = new Error(L.i18n.t('You have no Efai questions left. Watch a short ad to get 5 new questions.', 'Efai soru hakkın tükendi. Bir reklam izleyerek 5 yeni soru hakkı kazanabilirsin.')); err.status = 402; err.credits = true; throw err; }
      if (res.status === 400 && Array.isArray(body.messages) && body.messages.some((m) => Array.isArray(m.content))) msg = 'Looking at pictures is not available on the Efai server yet. Please try again later.';
      else if (res.status === 401 || res.status === 403 || res.status === 502) msg = 'Efai cloud is unavailable right now. Try again later.';
      else if (res.status === 429) msg = /daily_user/.test(raw + (res.headers.get('x-pagae-code') || '')) || raw === 'Daily limit for this phone reached' ? 'You have used today’s Efai allowance on this phone. It resets tomorrow.' : raw === 'Daily limit reached' ? 'Efai has reached its daily limit for everyone. Please try again tomorrow.' : 'Efai is busy (rate limit). Wait a minute and try again.';
      else if (res.status === 413) msg = 'That was too much text for the model. Ask about a smaller part of the book.';
      const err = new Error(msg); err.status = res.status; err.upstream = raw; throw err;
    }
    if (!onDelta) { const j = await res.json(), out = ((j.choices || [])[0] || {}).message; if (!out || !out.content) throw new Error('Efai returned an empty answer.'); return out.content.trim(); }
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '', all = '';
    for (;;) {
      const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let k; while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        try { const t = JSON.parse(d).choices[0].delta.content; if (t) { all += t; onDelta(all); } } catch (e) { /* partial */ }
      }
    }
    if (!all.trim()) throw new Error('Efai returned an empty answer.'); return all.trim();
  }

  // ---- document retrieval (on the phone): split pages into passages and rank them with BM25 -------------------------
  class DocIndex {
    constructor() { this.chunks = []; this.df = new Map(); this.avg = 1; this.pages = new Map(); this.lang = ''; this.tr = false; this.decided = false; this._buf = []; this._n = 0; }
    /** the first pages are held back until the book's language is known, so every page is indexed the same way */
    addPage(i, text) {
      if (this.decided) return this._addPage(i, text);
      this._buf.push([i, text]); this._n += text.length; if (this._n >= 3000) this._decide();
    }
    _decide() { this.lang = detectLang(this._buf.map((x) => x[1]).join(' ')); this.tr = this.lang === 'tr'; this.decided = true; const b = this._buf; this._buf = []; for (const [i, t] of b) this._addPage(i, t); }
    _addPage(i, text) {
      this.pages.set(i, text); const paras = text.split(/\n{2,}|(?<=[.!?])\s{2,}/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 20);
      let cur = ''; const flush = () => { if (cur.trim().length > 20) this._add(i, cur.trim()); cur = ''; };
      for (const p of (paras.length ? paras : [text.replace(/\s+/g, ' ').trim()])) { if ((cur + ' ' + p).length > 900) { flush(); } cur += (cur ? ' ' : '') + p; while (cur.length > 1400) { this._add(i, cur.slice(0, 1000)); cur = cur.slice(900); } }
      flush();
    }
    _add(page, text) { const toks = terms(text, this.tr), tf = new Map(); for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1); this.chunks.push({ page, text, tf, len: toks.length || 1 }); for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1); }
    finish() { if (!this.decided) this._decide(); this.avg = this.chunks.reduce((a, c) => a + c.len, 0) / Math.max(1, this.chunks.length); }
    search(q, k = 5) {
      const qt = [...new Set(terms(q, this.tr))]; if (!qt.length || !this.chunks.length) return []; const N = this.chunks.length;
      const sc = this.chunks.map((c) => { let s = 0; for (const t of qt) { const f = c.tf.get(t) || 0; if (!f) continue; const idf = Math.log(1 + (N - (this.df.get(t) || 0) + 0.5) / ((this.df.get(t) || 0) + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * c.len / this.avg)); } return { c, s }; }).filter((x) => x.s > 0);
      return sc.sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.c);
    }
    /** evenly spread passages over the whole book (for "summarize the book" style questions) */
    spread(budgetChars) {
      const pages = [...this.pages.keys()].sort((a, b) => a - b); if (!pages.length) return []; const per = Math.max(250, Math.floor(budgetChars / Math.min(pages.length, 24))), step = Math.max(1, Math.ceil(pages.length / 24)), out = [];
      for (let k = 0; k < pages.length; k += step) { const t = this.pages.get(pages[k]).replace(/\s+/g, ' ').trim(); if (t) out.push({ page: pages[k], text: t.slice(0, per) }); }
      return out;
    }
  }

  const SUM_SYS = SYSTEM; L.EFAI_SYSTEM = SUM_SYS;
  L.Efai = { summarizeLocal, summarizeClaude, sentences, groqChat, newAct, DocIndex, words, detectLang, fold, terms, usage };
})();
