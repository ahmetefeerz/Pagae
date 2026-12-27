'use strict';
/* The real cover service (proxy_server/api/cover.js) for the app's tests, with everything outside it made up: the planner, the picture
 * model, the judge and the shared store. No network, no key, no cost. service(o) -> { ai (a Playwright route handler), log, set } */
const fs = require('fs'), path = require('path'), API = path.join(__dirname, '..', 'proxy_server', 'api');
const J = (status, j) => ({ ok: status < 300, status, json: async () => j });
function load(env, fetch) {   // its own fetch and settings, so nothing of this process changes
  const mods = {}, req = (n) => { if (!n.startsWith('./')) return require(n); if (mods[n]) return mods[n].exports; const m = (mods[n] = { exports: {} }); new Function('require', 'module', 'exports', 'process', 'fetch', 'console', fs.readFileSync(path.join(API, n.slice(2) + (n.endsWith('.js') ? '' : '.js')), 'utf8'))(req, m, m.exports, { env }, fetch, { log() {}, error() {}, warn() {} }); return m.exports; };
  return req('./cover.js');
}
const concept = (kind, fit, x) => Object.assign({ kind, idea: 'One strong image that belongs to this book', scene: 'A wide quiet place with one clear object in the lower half', focus: 'the object', composition: 'object low, air above', light: 'soft side light', palette: ['#10243a', '#d9a441', '#f3ead7'], medium: 'painting', title_zone: 'top', fit }, x);
function service(o = {}) {
  const store = new Map(), log = [], S = { on: true, down: false, art: o.art, plan: {}, judge: () => ({ relevance: 9, quality: 9, composition: 9, title_space: 9, professional: 9, thumbnail: 9, unsafe: false, flaws: [] }), image: () => 200, slow: 0, env: Object.assign({ COVER_ON: '1', GEMINI_API_KEY: 'g', GROQ_API_KEY: 'q', UPSTASH_REDIS_REST_URL: 'https://kv.test', UPSTASH_REDIS_REST_TOKEN: 't' }, o.env) };
  const n = (k) => Number(store.get(k) || 0), kv = (c) => { if (c[0] === 'INCR') { store.set(c[1], n(c[1]) + 1); return n(c[1]); } if (c[0] !== 'EVAL') return 1; const N = +c[2], K = c.slice(3, 3 + N), A = c.slice(3 + N).map(Number);
    if (c[1].includes('DECRBY')) { K.forEach((k, i) => store.set(k, n(k) - (i < 2 ? A[0] : 1))); return 1; } if (n(K[0]) + A[0] > A[1] || n(K[1]) + A[0] > A[2]) return -1; if (n(K[2]) >= A[3]) return -2; if (n(K[3]) >= A[4]) return -3; K.forEach((k, i) => store.set(k, n(k) + (i < 2 ? A[0] : 1))); return 1; };
  const fetch = async (url, r) => { const b = JSON.parse(r.body); if (url.startsWith('https://kv.test')) return J(200, { result: kv(b) });
    if (url.includes('groq.com')) { const c = b.messages[b.messages.length - 1].content; if (Array.isArray(c)) { log.push({ step: 'judge', b }); return J(200, { choices: [{ message: { content: JSON.stringify(S.judge(log.filter((x) => x.step === 'judge').length)) } }] }); }
      const book = JSON.parse(c.slice(c.indexOf('{'))); log.push({ step: 'plan', book }); const p = Object.assign({ title: book.title, author: book.author, subtitle: '', publisher: '', genre: 'novel', subject: 'a story', mood: 'calm', themes: [], concepts: [concept('editorial', 9), concept('cinematic', 7), concept('minimal', 5, { title_zone: 'bottom' })] }, S.plan); return J(200, { choices: [{ message: { content: JSON.stringify(p) } }] }); }
    if (url.includes('generativelanguage')) { log.push({ step: 'image', prompt: b.contents[0].parts[0].text }); const k = log.filter((x) => x.step === 'image').length; if (S.slow) await new Promise((q) => setTimeout(q, S.slow)); const st = S.image(k); if (st === 'blocked') return J(200, { promptFeedback: { blockReason: 'SAFETY' } }); if (st !== 200) return J(st, {}); const a = await S.art(k, b.contents[0].parts[0].text); return J(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: a.mime, data: a.data } }] }, finishReason: 'STOP' }] }); }
    throw new Error('unexpected ' + url); };
  const api = load(S.env, fetch), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  S.ai = async (route) => {
    const q = route.request(); if (!/\/api\/cover/.test(q.url())) return route.fulfill({ status: 503, headers: H, body: '{"error":{"message":"blocked in tests"}}' }); if (S.down) return route.abort('connectionfailed'); if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (q.method() === 'GET') log.push({ step: 'get' }); S.env.COVER_ON = S.on ? '1' : '';
    const res = { code: 0, out: '', setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.out = JSON.stringify(b); return this; }, write(s) { this.out += s; }, end() { return this; } };
    await api({ method: q.method(), headers: { origin: 'https://appassets.androidplatform.net', 'x-pagae-id': q.headers()['x-pagae-id'], 'x-forwarded-for': '1.1.1.1' }, body: q.method() === 'POST' ? JSON.parse(q.postData()) : null }, res);
    await route.fulfill({ status: res.code, headers: Object.assign({ 'content-type': 'application/json' }, H), body: res.out }).catch(() => {});
  };
  S.log = log; S.count = (s) => log.filter((x) => x.step === s).length; S.store = store; return S;
}
/** a picture as a model could send it: sky, ground and one object, made in the browser (seeded). kind: calm | bright | busy | blank | framed */
async function paint(browser, seed, kind = 'calm') {
  const p = await browser.newPage(), u = await p.evaluate(([seed, kind]) => { let s = seed * 7919 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, W = 848, H = 1264, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (kind === 'blank') { g.fillStyle = '#223'; g.fillRect(0, 0, W, H); return c.toDataURL('image/png'); }
    const h = Math.floor(r() * 360), b = kind === 'bright', sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, `hsl(${h} 45% ${b ? 88 : 14}%)`); sky.addColorStop(0.7, `hsl(${(h + 30) % 360} 55% ${b ? 72 : 38}%)`); sky.addColorStop(1, `hsl(${(h + 40) % 360} 50% ${b ? 50 : 12}%)`); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 5; k++) { g.fillStyle = `hsl(${(h + 20 + k * 8) % 360} 40% ${b ? 62 - k * 8 : 26 - k * 4}%)`; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 16) g.lineTo(x, H * (0.62 + k * 0.07) + Math.sin(x / (90 + k * 30) + k * r()) * 36 + r() * 8); g.lineTo(W, H); g.fill(); }
    g.fillStyle = `hsl(${(h + 180) % 360} 70% 62%)`; g.beginPath(); g.arc(W * (0.35 + r() * 0.3), H * 0.58, 90, 0, 7); g.fill(); if (kind === 'busy') for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(r() * W, r() * H, 26, 26); }
    if (kind === 'framed') { const f = document.createElement('canvas'); f.width = W; f.height = H; const q = f.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, W, H); q.drawImage(c, 50, 50, W - 100, H - 100); return f.toDataURL('image/png'); } return c.toDataURL('image/png'); }, [seed, kind]); await p.close(); return { mime: 'image/png', data: u.split(',')[1] };
}
module.exports = { service, concept, paint };
