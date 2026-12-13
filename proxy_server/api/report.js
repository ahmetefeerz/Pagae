// Pagae: receives "Report this answer" from the app. Nothing is stored in a database: the report is written to the
// function log (Vercel > Logs, search "PAGAE_REPORT"), where the developer reads it. Size- and rate-limited.
const ORIGIN = 'https://appassets.androidplatform.net';
const hits = new Map();
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN); res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST' || req.headers.origin !== ORIGIN) return res.status(403).json({ error: 'Forbidden' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', day = new Date().toISOString().slice(0, 10), k = ip + day, n = (hits.get(k) || 0) + 1; hits.set(k, n);
  if (hits.size > 5000) hits.clear(); if (n > 20) return res.status(429).json({ error: 'Too many reports' });
  const b = req.body || {}, reason = String(b.reason || ''); if (!['wrong', 'harmful', 'offensive', 'other'].includes(reason)) return res.status(400).json({ error: 'Bad request' });
  const clean = (s, m) => String(s || '').replace(/[\u0000-\u001f]+/g, ' ').slice(0, m);
  console.log('PAGAE_REPORT ' + JSON.stringify({ reason, answer: clean(b.answer, 600), v: clean(b.v, 12), id: clean(b.id, 64), model: clean(b.model, 40), at: clean(b.at, 30) }));
  return res.status(200).json({ ok: true });
};
