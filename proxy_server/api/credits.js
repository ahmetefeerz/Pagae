// Pagae: the Efai question credits of one install id (balance, welcome gift, what was earned and used). Same origin and id
// rules as chat.js; reading makes the record (and its welcome gift) on first sight.
const credits = require('./_credits');
const ORIGIN = 'https://appassets.androidplatform.net';
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN); res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'x-pagae-id, x-pagae-v');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: { message: 'GET only' } });
  if (req.headers.origin !== ORIGIN) return res.status(403).json({ error: { message: 'Forbidden' } });
  const id = String(req.headers['x-pagae-id'] || ''); if (!/^[a-z0-9-]{16,64}$/i.test(id)) return res.status(403).json({ error: { message: 'Forbidden' } });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (!credits.enabled()) return res.status(200).json({ enabled: false });
  try { return res.status(200).json(Object.assign({ enabled: true }, await credits.read(id, ip))); }
  catch (e) { console.error('credits read failed', e.message); return res.status(503).json({ error: { message: 'Credits unavailable' } }); }
};
