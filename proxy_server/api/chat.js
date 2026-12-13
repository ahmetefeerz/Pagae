// Pagae Efai proxy: keeps the Groq key on the server.
// Defences (none of them needs the app to hold a secret):
//  - Origin must be the app's WebView origin (stops ordinary web pages; a script can fake it, so the limits below matter)
//  - per-install, per-IP and per-day limits; shared across server instances when Upstash/Vercel KV is connected
//    (env UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, or KV_REST_API_URL + KV_REST_API_TOKEN), otherwise per instance
//  - a global daily request budget (env DAILY_LIMIT, default 4000) so the bill can never run away
//  - whitelisted models, capped sizes; images only for the vision model, at most 2 per request, ~1.5 MB each
//  - Efai question credits (_credits.js): every action costs one, given back when the model call fails
const credits = require('./_credits');
const TEXT_MODELS = new Set(['openai/gpt-oss-20b', 'openai/gpt-oss-120b']);
const VISION_MODEL = process.env.VISION_MODEL || 'qwen/qwen3.8-27b';
const ORIGIN = 'https://appassets.androidplatform.net';
const DAILY = Math.max(1, parseInt(process.env.DAILY_LIMIT || '4000', 10));
const PER_INSTALL_MIN = +process.env.PER_INSTALL_MIN || 20, PER_IP_MIN = +process.env.PER_IP_MIN || 40, PER_INSTALL_DAY = 400;
const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

const mem = new Map();
function memIncr(key, ttlSec) {
  const now = Date.now(), e = mem.get(key);
  if (!e || e.exp < now) { mem.set(key, { n: 1, exp: now + ttlSec * 1000 }); if (mem.size > 20000) for (const [k, v] of mem) if (v.exp < now) mem.delete(k); return 1; }
  e.n++; return e.n;
}
async function incr(key, ttlSec) {
  if (!KV_URL || !KV_TOKEN) return memIncr(key, ttlSec);
  try {
    const r = await fetch(KV_URL + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + KV_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify([['INCR', key], ['EXPIRE', key, String(ttlSec), 'NX']]) });
    const j = await r.json(); const n = Number(j && j[0] && j[0].result); return Number.isFinite(n) ? n : memIncr(key, ttlSec);
  } catch (e) { return memIncr(key, ttlSec); }
}
const deny = (res, code, msg, extra) => res.status(code).json({ error: Object.assign({ message: msg }, extra || {}) });

function checkMessages(b) {
  if (!Array.isArray(b.messages) || b.messages.length < 1 || b.messages.length > 40) return 'Bad request';
  const vision = b.model === VISION_MODEL; let total = 0, images = 0;
  for (const m of b.messages) {
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) return 'Bad request';
    if (typeof m.content === 'string') { total += m.content.length; continue; }
    if (!vision || m.role !== 'user' || !Array.isArray(m.content) || m.content.length > 4) return 'Bad request';
    for (const p of m.content) {
      if (p && p.type === 'text' && typeof p.text === 'string') total += p.text.length;
      else if (p && p.type === 'image_url' && p.image_url && typeof p.image_url.url === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(p.image_url.url) && p.image_url.url.length < 2100000) images++;
      else return 'Bad request';
    }
  }
  if (images > 2) return 'Too many images';
  if (total > 30000) return 'Too much text';
  return '';
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-pagae-id, x-pagae-v, x-pagae-act');
  res.setHeader('Access-Control-Expose-Headers', 'x-pagae-credits, x-pagae-left');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return deny(res, 405, 'POST only');
  if (req.headers.origin !== ORIGIN) return deny(res, 403, 'Forbidden');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  // app versions before 1.2 send no install id: they are counted per IP (transition only)
  const raw = String(req.headers['x-pagae-id'] || ''), id = /^[a-z0-9-]{16,64}$/i.test(raw) ? raw : (raw ? '' : 'legacy-' + ip);
  if (!id) return deny(res, 403, 'Forbidden');
  const day = new Date().toISOString().slice(0, 10), minute = Math.floor(Date.now() / 60000);
  const [nIp, nId, nIdDay, nDay] = await Promise.all([incr(`ip:${ip}:${minute}`, 90), incr(`id:${id}:${minute}`, 90), incr(`idd:${id}:${day}`, 90000), incr(`day:${day}`, 90000)]);
  if (nDay > DAILY) return deny(res, 429, 'Daily limit reached', { code: 'daily' });
  if (nIdDay > PER_INSTALL_DAY) return deny(res, 429, 'Daily limit for this phone reached', { code: 'daily_user' });
  if (nIp > PER_IP_MIN || nId > PER_INSTALL_MIN) return deny(res, 429, 'Too many requests. Wait a minute.', { code: 'minute' });
  const b = req.body;
  if (!b || typeof b !== 'object' || !(TEXT_MODELS.has(b.model) || b.model === VISION_MODEL)) return deny(res, 400, 'Bad request');
  const bad = checkMessages(b); if (bad) return deny(res, bad === 'Too much text' ? 413 : 400, bad);
  const body = {
    model: b.model, messages: b.messages.map((m) => ({ role: m.role, content: m.content })),
    max_tokens: Math.min(Math.max(parseInt(b.max_tokens) || 400, 1), 1600),
    temperature: Math.min(Math.max(Number(b.temperature) || 0.2, 0), 1), stream: !!b.stream,
  };
  if (TEXT_MODELS.has(b.model)) { if (['low', 'medium'].includes(b.effort)) body.reasoning_effort = b.effort; body.max_tokens = Math.min(body.max_tokens + (body.reasoning_effort === 'medium' ? 1200 : 500), 3200); }
  // the credit: taken now, given back below if the model cannot answer; if the credit store itself fails, Efai stays open
  let paid = { ok: true, charged: false, balance: null }; const act = String(req.headers['x-pagae-act'] || '');
  try { paid = await credits.charge(id, ip, act); } catch (e) { console.error('credits unavailable', e.message); }
  if (!paid.ok) return deny(res, 402, paid.code === 'credits' ? 'No Efai questions left. Watch a short ad to get ' + credits.REWARD + ' more.' : 'This question has made too many calls.', { code: paid.code, balance: paid.balance });
  if (paid.balance !== null && paid.balance !== undefined) res.setHeader('x-pagae-credits', String(paid.balance));
  const giveBack = async () => { if (!paid.charged) return; try { const bal = await credits.refund(id, paid.act); if (bal !== null) res.setHeader('x-pagae-credits', String(bal)); } catch (e) { console.error('refund failed', e.message); } };
  let up;
  try { up = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.GROQ_API_KEY }, body: JSON.stringify(body) }); }
  catch (e) { await giveBack(); return deny(res, 502, 'Upstream unreachable'); }
  if (!up.ok) {
    await giveBack();
    let msg = 'Upstream error'; try { const j = await up.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) { /* ignore */ }
    return deny(res, up.status === 401 ? 502 : up.status, msg);
  }
  res.setHeader('x-pagae-left', String(Math.max(0, PER_INSTALL_DAY - nIdDay)));
  if (!body.stream) { const j = await up.json(); return res.status(200).json(j); }
  res.status(200); res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-cache, no-transform');
  const rd = up.body.getReader();
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; res.write(Buffer.from(value)); } } catch (e) { /* client left */ }
  res.end();
};
