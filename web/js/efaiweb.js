/* Pagae 3.0 - the client of the Efai service that also runs efeerzurum.com.tr (protocol v1), and the conversations kept on this
 * phone. There is no key in the app: an anonymous installation id is exchanged for a short-lived token.
 *   L.efaiWeb.status()                    -> 'connected' | 'limited' | 'not_configured' | 'unreachable'
 *   L.efaiWeb.chat({ messages, tier, task, language, attachment, signal, onText }) -> { text, role }
 *   L.efaiWeb.convs                       -> the conversations (list, get, put, remove, search) */
(() => {
  'use strict';
  const L = window.Lumen, T = (en, tr) => L.i18n.t(en, tr), TOKEN = 'pagae.efai.token', KEY = 'pagae.efai.convs';
  const LIMIT = { history: 20, message: 7800, total: 46000, attachment: 23500, convs: 200 };
  const TEXT = {
    UNAUTHORIZED: () => T('Your session has expired. Send the message again.', 'Oturum süresi doldu. Mesajı tekrar göndermeyi dene.'),
    RATE_LIMITED: () => T('That was too fast, or today’s limit is reached. Wait a little and try again.', 'Çok hızlı gidiyorsun ya da günlük sınıra ulaşıldı. Biraz bekleyip tekrar dene.'),
    QUOTA_EXHAUSTED: () => T('The free AI quota is used up or busy. Try again a little later.', 'Ücretsiz yapay zekâ kotası dolu ya da meşgul. Biraz sonra tekrar dene.'),
    PAYLOAD_TOO_LARGE: () => T('This conversation has become too long. Start a new one.', 'Konuşma çok uzadı. Yeni bir sohbet başlat.'),
    BAD_REQUEST: () => T('The request was not accepted. Shorten the message and try again.', 'İstek kabul edilmedi. Mesajı kısaltıp tekrar dene.'),
  };
  const down = () => T('The AI provider is not answering right now. Try again shortly.', 'Yapay zekâ sağlayıcısı geçici olarak yanıt vermiyor. Birazdan tekrar dene.');
  function fail(code, retry) { const e = new Error((TEXT[code] || down)()); e.code = code; e.retryAfter = retry || 0; return e; }
  const failOf = (r) => { let j = {}; try { j = JSON.parse(r.text); } catch (e) { /* no body */ } return fail(j.code || (r.status === 401 ? 'UNAUTHORIZED' : r.status === 429 ? 'RATE_LIMITED' : r.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'UPSTREAM_UNAVAILABLE'), j.retryAfterSec); };

  async function token(fresh, signal) {
    if (!fresh) try { const t = JSON.parse(localStorage.getItem(TOKEN) || 'null'); if (t && t.exp > Date.now() / 1000 + 60) return t.token; } catch (e) { /* damaged: ask again */ }
    const r = await L.net.request({ base: 'efai', path: '/v1/session', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ installId: L.installId().padEnd(16, '0').slice(0, 64) }), signal });
    if (r.status !== 200) throw failOf(r); const j = JSON.parse(r.text);
    try { localStorage.setItem(TOKEN, JSON.stringify({ token: j.token, exp: j.expiresAtEpochSec })); } catch (e) { /* storage full */ } return j.token;
  }
  let info = null;
  async function status(signal) {
    try { const r = await L.net.request({ base: 'efai', path: '/v1/status', signal }); if (r.status !== 200) return 'unreachable'; info = JSON.parse(r.text); if (!info.configured) return 'not_configured'; const n = Object.values(info.roles || {}).filter(Boolean).length; return n >= 4 ? 'connected' : n ? 'limited' : 'not_configured'; }
    catch (e) { return 'unreachable'; }
  }
  /** the last messages that fit the server's limits, starting with one of the reader's */
  function fit(messages) {
    let out = messages.slice(-LIMIT.history).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content || '').slice(0, LIMIT.message) })).filter((m) => m.content.trim());
    let n = out.reduce((s, m) => s + m.content.length, 0); while (out.length > 1 && n > LIMIT.total) n -= out.shift().content.length;
    while (out.length > 1 && out[0].role !== 'user') out.shift(); return out;
  }
  /** reads the event stream piece by piece, however the pieces are cut */
  function reader(on) {
    let buf = '', ev = '';
    return (piece) => {
      buf += piece; let k;
      while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).replace(/\r$/, ''); buf = buf.slice(k + 1);
        if (line.startsWith('event:')) ev = line.slice(6).trim(); else if (line.startsWith('data:')) { let d; try { d = JSON.parse(line.slice(5)); } catch (e) { continue; } on(ev, d); }
      }
    };
  }
  const SERVER_LANGS = ['tr', 'en', 'de', 'fr', 'es', 'ar'];
  async function chat(o) {
    if (L.aiConsent) await L.aiConsent('efai');
    const body = { messages: fit(o.messages), tier: o.attachment ? 'fast' : o.tier || 'fast', task: o.task || 'chat', stream: true };   // the service reads documents only in its fast role
    if (o.attachment) body.attachment = { name: o.attachment.name.slice(0, 110), text: o.attachment.text.slice(0, LIMIT.attachment) };
    if (SERVER_LANGS.includes(o.language)) body.language = o.language;
    let text = '', role = '', bad = null, ended = false; const rd = reader((ev, d) => { if (ev === 'delta' && d.text) { text += d.text; if (o.onText) o.onText(text); } else if (ev === 'meta') role = String(d.modelRole || ''); else if (ev === 'error') bad = d; else if (ev === 'done') ended = true; });
    const send = async (t) => L.net.request({ base: 'efai', path: '/v1/chat', method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify(body), signal: o.signal, onText: rd });
    let r = await send(await token(false, o.signal)); if (r.status === 401) r = await send(await token(true, o.signal));
    if (r.status !== 200) throw failOf(r);
    if (bad) { const e = text ? new Error(T('The answer was cut off. Try again.', 'Yanıt yarıda kesildi. Tekrar dene.')) : fail(bad.code, bad.retryAfterSec); e.partial = text; throw e; }
    if (!text.trim()) throw new Error(T('The answer came back empty. Try again.', 'Yanıt boş geldi. Tekrar dene.'));
    return { text: text.trim(), role, whole: ended };
  }

  // ---- conversations -------------------------------------------------------------------------------------------------
  const fold = (s) => L.Efai.fold(String(s || ''));
  const convs = {
    all() { try { const a = JSON.parse(L.kv.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((c) => c && c.id && Array.isArray(c.messages)) : []; } catch (e) { return []; } },
    save(a) { a.sort((x, y) => y.updated - x.updated); const keep = a.filter((c) => c.pinned).concat(a.filter((c) => !c.pinned).slice(0, LIMIT.convs)); return L.kv.setItem(KEY, JSON.stringify(keep)) !== false; },
    get(id) { return convs.all().find((c) => c.id === id) || null; },
    put(c) { const a = convs.all().filter((x) => x.id !== c.id); a.push(c); return convs.save(a); },
    remove(id) { convs.save(convs.all().filter((c) => c.id !== id)); if (L.kv.big) L.kv.big.del('efdoc.' + id); },
    clear() { for (const c of convs.all()) if (L.kv.big) L.kv.big.del('efdoc.' + c.id); convs.save([]); },
    /** pinned first, then the newest; the search also looks into the messages */
    list(q) { const a = convs.all().sort((x, y) => (+!!y.pinned - +!!x.pinned) || y.updated - x.updated), f = fold(q).trim(); return f ? a.filter((c) => fold(c.title).includes(f) || c.messages.some((m) => fold(m.content).includes(f))) : a; },
    title(text) { const s = String(text).replace(/\s+/g, ' ').trim(); return s.length > 48 ? s.slice(0, 47).trimEnd() + '…' : s; },
    fresh() { const now = Date.now(); return { id: 'c' + now.toString(36) + Math.random().toString(36).slice(2, 8), title: '', created: now, updated: now, messages: [] }; },
  };
  /** which model answers: long or analytical questions and code go to the larger one (same rule as the site) */
  const HEAVY = /(analiz|karşılaştır|kanıtla|ispat|hesapla|optimiz|mimari|tasarla|algoritma|debug|hata ayıkla|neden|adım adım|türet|derive|prove|compare|analy[sz]e|architecture|algorithm|step by step|why)/i;
  const tierFor = (mode, q) => (mode === 'fast' ? 'fast' : mode === 'think' || mode === 'creative' ? 'deep' : q.length > 320 || /```|\bfunction\b|\bclass\b|def |=>|;\s*$/m.test(q) || HEAVY.test(q) ? 'deep' : 'fast');
  L.efaiWeb = { status, chat, convs, tierFor, fit, reader, LIMIT, get info() { return info; } };
})();
