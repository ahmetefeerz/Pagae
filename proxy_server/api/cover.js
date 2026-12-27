// Book covers for Pagae: GET says whether the service is open; POST does one step of a cover.
//  step "plan"  : facts and a little text of a book -> Groq text model -> a signed art direction (three concepts)
//  step "image" : a signed plan + which concept -> Gemini picture model. Gemini gets the art direction only, never the book
//  step "judge" : a small picture of the finished cover -> Groq vision model -> a score and what to do better
// Nothing about a book is stored or logged here. Money is guarded in front of every picture: the price is reserved in the shared
// store (Upstash / Vercel KV), against a daily and a monthly budget, a daily count per phone and a count per book; it is given back
// when no picture came. Without the shared store, or without COVER_ON=1, the service stays closed: a counter that lives in one
// server instance cannot hold a budget.
const C = require('./_cover');
const ORIGIN = 'https://appassets.androidplatform.net';
const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '', KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const deny = (res, code, why, extra) => res.status(code).json({ error: Object.assign({ code: why }, extra || {}) });
const day = () => new Date().toISOString().slice(0, 10);

async function kv(cmd) { const r = await fetch(KV_URL, { method: 'POST', headers: { authorization: 'Bearer ' + KV_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd) }); const j = await r.json(); if (!r.ok || (j && j.error)) throw new Error('kv ' + r.status); return j.result; }
// KEYS: day usd, month usd, phone, book  ARGV: price and budgets in 1/10000 USD, counts. All or nothing, in one step
const RESERVE = `
local d, m = tonumber(redis.call('GET', KEYS[1]) or '0'), tonumber(redis.call('GET', KEYS[2]) or '0')
local p, b = tonumber(redis.call('GET', KEYS[3]) or '0'), tonumber(redis.call('GET', KEYS[4]) or '0')
if d + tonumber(ARGV[1]) > tonumber(ARGV[2]) or m + tonumber(ARGV[1]) > tonumber(ARGV[3]) then return -1 end
if p >= tonumber(ARGV[4]) then return -2 end
if b >= tonumber(ARGV[5]) then return -3 end
redis.call('INCRBY', KEYS[1], ARGV[1]); redis.call('EXPIRE', KEYS[1], 172800)
redis.call('INCRBY', KEYS[2], ARGV[1]); redis.call('EXPIRE', KEYS[2], 3456000)
redis.call('INCR', KEYS[3]); redis.call('EXPIRE', KEYS[3], 90000)
redis.call('INCR', KEYS[4]); redis.call('EXPIRE', KEYS[4], 2592000)
return 1`;
const RELEASE = `
for i = 1, 2 do if redis.call('EXISTS', KEYS[i]) == 1 then redis.call('DECRBY', KEYS[i], ARGV[1]) end end
for i = 3, 4 do if redis.call('EXISTS', KEYS[i]) == 1 then redis.call('DECR', KEYS[i]) end end
return 1`;
const keysFor = (id, ck) => { const d = day(); return ['cv:usd:' + d, 'cv:usd:' + d.slice(0, 7), 'cv:id:' + id + ':' + d, 'cv:bk:' + id + ':' + ck]; };
const cents = (usd) => String(Math.round(usd * 10000));
async function count(key, ttl) { const n = Number(await kv(['INCR', key])); if (n === 1) await kv(['EXPIRE', key, String(ttl)]); return n; }

async function post(url, headers, body, ms) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, headers), body: JSON.stringify(body), signal: ac.signal }); let j = null; try { j = await r.json(); } catch (e) { /* not JSON */ } return { ok: r.ok, status: r.status, j }; }
  catch (e) { return { ok: false, status: e.name === 'AbortError' ? 504 : 502, j: null }; } finally { clearTimeout(t); }
}
const groq = (body, ms) => post('https://api.groq.com/openai/v1/chat/completions', { authorization: 'Bearer ' + process.env.GROQ_API_KEY }, body, ms);
const answer = (r) => { const m = r.j && r.j.choices && r.j.choices[0] && r.j.choices[0].message; return (m && m.content) || ''; };

/** one picture: the models in order, then the other provider. {mime, data, model} | {blocked} | {status} */
async function draw(cfg, prompt, reserve) {
  let last = { status: 502 };
  for (const model of cfg.models) {
    const hold = await reserve(C.priceOf(model, cfg)); if (hold.no) return hold;
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY }, C.geminiBody(prompt, cfg.size), 52000);
    if (r.ok) { const im = C.readImage(r.j); if (!im.blocked) return Object.assign(im, { model }); await hold.back(); return { blocked: true, why: im.why }; }
    last = { status: r.status }; if (r.status === 504) break;   // too slow: the picture may still be made and billed, so the money stays counted
    await hold.back(); if (r.status === 400) break;   // a refused request will be refused again
  }
  if (cfg.alt && last.status !== 504) {
    const hold = await reserve(cfg.price); if (hold.no) return hold;
    const r = await post(cfg.alt.url, { authorization: 'Bearer ' + process.env.COVER_ALT_KEY }, { model: cfg.alt.model, prompt, n: 1, size: '1024x1536' }, 52000), d = r.j && r.j.data && r.j.data[0] && r.j.data[0].b64_json;
    if (r.ok && d) return { mime: d.startsWith('/9j/') ? 'image/jpeg' : d.startsWith('UklG') ? 'image/webp' : 'image/png', data: d, model: cfg.alt.model };
    await hold.back(); last = { status: r.ok ? 502 : r.status };
  }
  return last;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'content-type, x-pagae-id, x-pagae-v'); res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET' && req.method !== 'POST') return deny(res, 405, 'method');
  if (req.method === 'POST' && req.headers.origin !== ORIGIN) return deny(res, 403, 'forbidden');
  const cfg = C.config(process.env), open = cfg.on && !!KV_URL && !!KV_TOKEN && cfg.models.length > 0;
  if (req.method === 'GET') return res.status(200).json({ on: open, auto: cfg.auto, kinds: C.KINDS });
  if (!open) return deny(res, 503, 'off');
  const id = String(req.headers['x-pagae-id'] || ''), ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x'; if (!/^[a-z0-9-]{16,64}$/i.test(id)) return deny(res, 403, 'forbidden');
  const b = req.body; if (!b || typeof b !== 'object') return deny(res, 400, 'bad');
  try {
    const d = day(), [nId, nIp] = await Promise.all([count(`cv:rq:${id}:${d}`, 90000), count(`cv:ip:${ip}:${d}`, 90000)]);
    if (nId > 120 || nIp > 400) return deny(res, 429, 'phone');
    if (b.step === 'plan') {
      const book = C.readBook(b.book), ck = String(b.ck || ''); if (!book || !/^[a-f0-9]{16,40}$/.test(ck)) return deny(res, 400, 'bad');
      if (await count(`cv:pl:${id}:${d}`, 90000) > 25) return deny(res, 429, 'phone');
      const r = await groq({ model: cfg.planModel, messages: C.planMessages(book), max_tokens: 3200, temperature: 0.7, reasoning_effort: 'low' }, 40000);
      if (!r.ok) return deny(res, r.status === 429 ? 429 : 502, r.status === 429 ? 'busy' : 'upstream');
      const plan = C.readPlan(C.firstJson(answer(r)), book); if (!plan) return deny(res, 502, 'plan');
      return res.status(200).json({ plan: { title: plan.title, subtitle: plan.subtitle, author: plan.author, publisher: plan.publisher, genre: plan.genre, order: C.bestOrder(plan), concepts: plan.concepts.map((c) => ({ kind: c.kind, zone: c.zone, palette: c.palette })) }, token: C.sign(plan, ck, id, cfg.secret, Date.now()), auto: cfg.auto });
    }
    const p = C.unsign(b.token, id, cfg.secret, Date.now()); if (!p) return deny(res, 400, 'token');
    const c = p.c[parseInt(b.concept, 10)]; if (!c) return deny(res, 400, 'bad');
    if (b.step === 'image') {
      const keys = keysFor(id, p.ck);
      const reserve = async (usd) => {
        const n = Number(await kv(['EVAL', RESERVE, '4', ...keys, cents(usd), cents(cfg.dayUsd), cents(cfg.monthUsd), String(cfg.perInstall), String(cfg.perBook)]));
        if (n !== 1) return { no: n === -1 ? 'budget' : n === -2 ? 'phone' : 'book' };
        return { back: () => kv(['EVAL', RELEASE, '4', ...keys, cents(usd)]).catch((e) => console.error('release failed', e.message)) };
      };
      const im = await draw(cfg, C.imagePrompt(p, c, (Array.isArray(b.flaws) ? b.flaws : []).filter((f) => C.FLAWS.includes(f)).slice(0, 3)), reserve);
      if (im.no) return deny(res, 429, im.no); if (im.blocked) return deny(res, 422, 'blocked'); if (!im.data) return deny(res, im.status === 429 ? 429 : 502, im.status === 429 ? 'busy' : 'upstream');
      console.log('cover picture', im.model, C.priceOf(im.model, cfg)); // what it cost, not what it shows
      // written in pieces: a whole answer over 4.5 MB would be refused by the platform
      const head = `{"mime":"${im.mime}","data":"`, all = head + im.data + '"}'; res.status(200); res.setHeader('Content-Type', 'application/json');
      for (let i = 0; i < all.length; i += 262144) res.write(all.slice(i, i + 262144)); return res.end();
    }
    if (b.step === 'judge') {
      const ok = (s) => typeof s === 'string' && s.length < 700000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s); if (!ok(b.cover) || (b.art !== undefined && !ok(b.art))) return deny(res, 400, 'bad');
      const r = await groq({ model: cfg.judgeModel, messages: C.judgeMessages(p, c, { cover: b.cover, art: b.art }), max_tokens: 900, temperature: 0 }, 40000);
      if (!r.ok) return deny(res, r.status === 429 ? 429 : 502, r.status === 429 ? 'busy' : 'upstream'); const v = C.readJudge(C.firstJson(answer(r))); return v ? res.status(200).json(v) : deny(res, 502, 'judge');
    }
    return deny(res, 400, 'bad');
  } catch (e) { console.error('cover', e.message); return deny(res, 503, 'off'); }
};
