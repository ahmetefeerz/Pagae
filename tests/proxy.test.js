#!/usr/bin/env node
/* Unit test of proxy_server/api/chat.js with a fake Groq: node tests/proxy.test.js */
'use strict';
const path = require('path'); let upstream = [];
global.fetch = async (url, o) => { upstream.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; };
process.env.DAILY_LIMIT = '30'; process.env.GROQ_API_KEY = 'test';
const h = require(path.join(__dirname, '..', 'proxy_server', 'api', 'chat.js'));
const call = async (o = {}) => { const res = { code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await h({ method: 'POST', headers: Object.assign({ origin: 'https://appassets.androidplatform.net', 'x-pagae-id': o.id || 'install-aaaaaaaaaaaa', 'x-forwarded-for': o.ip || '1.1.1.1' }, o.headers || {}), body: o.body || { model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: 'hi' }] } }, res); return res; };
let fail = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
(async () => {
  ok((await call({ headers: { origin: 'https://evil.example' } })).code === 403, 'foreign origin refused');
  ok((await call({ headers: { 'x-pagae-id': '!!' } })).code === 403, 'malformed install id refused');
  ok((await call({ headers: { 'x-pagae-id': '' }, id: '', ip: '9.9.9.9' })).code === 200, 'old app (no id) still served');
  ok((await call({ body: { model: 'gpt-4', messages: [{ role: 'user', content: 'x' }] }, id: 'install-model-0000001' })).code === 400, 'unknown model refused');
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
  ok((await call({ body: { model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: img } }] }] }, id: 'install-img-00000001' })).code === 400, 'image refused for a text model');
  ok((await call({ body: { model: 'qwen/qwen3.8-27b', messages: [{ role: 'user', content: [{ type: 'text', text: 'what' }, { type: 'image_url', image_url: { url: img } }] }] }, id: 'install-img-00000002' })).code === 200, 'image accepted for the vision model');
  ok((await call({ body: { model: 'qwen/qwen3.8-27b', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://x.example/a.png' } }] }] }, id: 'install-img-00000003' })).code === 400, 'remote image URLs refused');
  let codes = []; for (let i = 0; i < 22; i++) codes.push((await call({ id: 'install-burst-0000001', ip: '2.2.2.' + i })).code);
  ok(codes.slice(0, 20).every((c) => c === 200) && codes[20] === 429, 'per-install minute limit (20)');
  let last; for (let i = 0; i < 40; i++) last = await call({ id: 'install-day-' + String(i).padStart(9, '0'), ip: '3.3.' + i + '.1' });
  ok(last.code === 429 && last.body.error.code === 'daily', 'global daily budget stops all calls');
  console.log(fail ? `\n${fail} failed` : '\nall passed'); process.exit(fail ? 1 : 0);
})();
