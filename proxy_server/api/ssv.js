// Pagae: AdMob rewarded-ad server-side verification. Google calls this URL (set as the SSV callback of the rewarded ad unit)
// when a person has watched an ad to the end; only then, and only once per transaction id, are Efai credits added.
// The call is checked with Google's public keys (ECDSA P-256 / SHA-256 over the query string before "&signature=").
// env ADMOB_REWARDED_UNIT (optional): accept callbacks only for this ad unit ("ca-app-pub-…/…" or its number).
const crypto = require('crypto');
const credits = require('./_credits');
const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
let cache = { at: 0, keys: new Map() };

async function keys(force) {
  if (!force && cache.keys.size && Date.now() - cache.at < 12 * 3600e3) return cache.keys;   // Google: no longer than 24 h
  const r = await fetch(KEYS_URL); if (!r.ok) throw new Error('keys ' + r.status);
  const j = await r.json(), m = new Map();
  for (const k of (j && j.keys) || []) { try { m.set(String(k.keyId), crypto.createPublicKey({ key: Buffer.from(k.base64, 'base64'), format: 'der', type: 'spki' })); } catch (e) { /* skip a key we cannot read */ } }
  if (!m.size) throw new Error('no keys'); cache = { at: Date.now(), keys: m }; return m;
}
const b64 = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4), 'base64');

/** the raw query string checked as Google signed it; returns the decoded parameters or throws */
async function verify(rawQuery) {
  const at = rawQuery.indexOf('&signature='); if (at < 0) throw new Error('unsigned');
  const content = rawQuery.slice(0, at), p = new URLSearchParams(rawQuery), sig = p.get('signature') || '', kid = p.get('key_id') || '';
  if (!sig || !kid) throw new Error('unsigned');
  let k = (await keys()).get(kid); if (!k) k = (await keys(true)).get(kid); if (!k) throw new Error('unknown key');
  if (!crypto.verify('sha256', Buffer.from(content, 'utf8'), { key: k, dsaEncoding: 'der' }, b64(sig))) throw new Error('bad signature');
  return p;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  const raw = String(req.url || '').split('?')[1] || '';
  let p; try { p = await verify(raw); } catch (e) { console.warn('ssv refused:', e.message); return res.status(400).json({ ok: false }); }
  const unit = process.env.ADMOB_REWARDED_UNIT || '', got = p.get('ad_unit') || '';
  if (unit && got !== unit && !unit.endsWith('/' + got)) { console.warn('ssv: other ad unit', got); return res.status(200).json({ ok: false, reason: 'unit' }); }
  const id = p.get('user_id') || '', tx = p.get('transaction_id') || '';
  // answered 200 even when nothing is added: Google retries anything else, and these cannot get better by retrying
  if (!/^[a-z0-9-]{16,64}$/i.test(id) || !/^[A-Za-z0-9._-]{4,128}$/.test(tx)) return res.status(200).json({ ok: false, reason: 'ids' });
  if (!credits.enabled()) { console.error('ssv: no credit store connected'); return res.status(503).json({ ok: false }); }   // Google retries
  try { const g = await credits.grant(id, tx); return res.status(200).json({ ok: true, granted: g.granted }); }
  catch (e) { console.error('ssv grant failed', e.message); return res.status(503).json({ ok: false }); }
};
module.exports.verify = verify;
module.exports._reset = () => { cache = { at: 0, keys: new Map() }; };
