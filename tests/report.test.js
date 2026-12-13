#!/usr/bin/env node
/* Unit test of proxy_server/api/report.js: node tests/report.test.js */
'use strict';
const path = require('path'); const lines = []; const olog = console.log; 
const h = require(path.join(__dirname, '..', 'proxy_server', 'api', 'report.js'));
const call = async (o = {}) => { const res = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  console.log = (s) => lines.push(String(s)); try { await h({ method: o.method || 'POST', headers: Object.assign({ origin: 'https://appassets.androidplatform.net', 'x-forwarded-for': o.ip || '1.1.1.1' }, o.headers || {}), body: o.body }, res); } finally { console.log = olog; } return res; };
let fail = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
(async () => {
  ok((await call({ headers: { origin: 'https://evil.example' }, body: { reason: 'wrong' } })).code === 403, 'foreign origin refused');
  ok((await call({ method: 'GET' })).code === 403, 'GET refused');
  ok((await call({ body: { reason: 'spam' } })).code === 400, 'unknown reason refused');
  const r = await call({ body: { reason: 'harmful', answer: 'x'.repeat(5000) + '\nsecond', v: '2.0.0', id: 'abc', extra: 'SHOULD-NOT-BE-LOGGED' } });
  const line = lines[lines.length - 1] || '';
  ok(r.code === 200 && line.startsWith('PAGAE_REPORT '), 'accepted and logged'); const j = JSON.parse(line.slice(13));
  ok(j.answer.length === 600 && !line.includes('SHOULD-NOT') && Object.keys(j).sort().join() === 'answer,at,id,model,reason,v', 'answer cut to 600 chars, unknown fields dropped');
  let codes = []; for (let i = 0; i < 22; i++) codes.push((await call({ ip: '7.7.7.7', body: { reason: 'other' } })).code);
  ok(codes.slice(0, 20).every((c) => c === 200) && codes[20] === 429, '20 reports a day per address');
  console.log(fail ? `\n${fail} failed` : '\nall passed'); process.exit(fail ? 1 : 0);
})();
