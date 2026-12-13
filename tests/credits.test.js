#!/usr/bin/env node
/* Efai question credits against a real Redis (the Lua scripts run as on Upstash): node tests/credits.test.js
 * Needs redis-server on the PATH. Upstash's REST API is imitated over a small RESP client; Groq and Google's key file are fakes. */
'use strict';
const path = require('path'), net = require('net'), crypto = require('crypto'), { spawn } = require('child_process');
const PORT = 16000 + Math.floor(Math.random() * 2000);

// ---- a tiny RESP client -------------------------------------------------------------------------------------------
function resp(port) {
  const sock = net.connect(port, '127.0.0.1'); let buf = Buffer.alloc(0); const waiting = [];
  const parse = (b, i) => {   // -> [value, next] or null when incomplete
    const nl = b.indexOf('\r\n', i); if (nl < 0) return null; const t = String.fromCharCode(b[i]), line = b.toString('utf8', i + 1, nl);
    if (t === '+') return [line, nl + 2]; if (t === '-') return [new Error(line), nl + 2]; if (t === ':') return [Number(line), nl + 2];
    if (t === '$') { const n = Number(line); if (n < 0) return [null, nl + 2]; if (b.length < nl + 2 + n + 2) return null; return [b.toString('utf8', nl + 2, nl + 2 + n), nl + 4 + n]; }
    if (t === '*') { const n = Number(line); if (n < 0) return [null, nl + 2]; const out = []; let j = nl + 2; for (let k = 0; k < n; k++) { const r = parse(b, j); if (!r) return null; out.push(r[0]); j = r[1]; } return [out, j]; }
    throw new Error('resp ' + t);
  };
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); for (;;) { const r = parse(buf, 0); if (!r) break; buf = buf.slice(r[1]); waiting.shift()(r[0]); } });
  return { cmd: (args) => new Promise((res) => { waiting.push(res); sock.write('*' + args.length + '\r\n' + args.map((a) => { const s = Buffer.from(String(a)); return '$' + s.length + '\r\n' + s + '\r\n'; }).join('')); }), close: () => sock.end(), ready: new Promise((r) => sock.on('connect', r)) };
}

// ---- fakes ----------------------------------------------------------------------------------------------------------
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY_ID = '777', keyFile = { keys: [{ keyId: Number(KEY_ID), pem: '', base64: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }] };
let r, groqFail = 0, groqCalls = 0, kvDown = false;
process.env.UPSTASH_REDIS_REST_URL = 'https://kv.test'; process.env.UPSTASH_REDIS_REST_TOKEN = 't'; process.env.GROQ_API_KEY = 'x'; process.env.PER_INSTALL_MIN = '1000'; process.env.PER_IP_MIN = '1000';
global.fetch = async (url, o) => {
  if (String(url).startsWith('https://kv.test')) {
    if (kvDown) throw new Error('kv down');
    const out = await r.cmd(JSON.parse(o.body)); return { ok: !(out instanceof Error), status: 200, json: async () => (out instanceof Error ? { error: out.message } : { result: out }) };
  }
  if (String(url).includes('verifier-keys.json')) return { ok: true, status: 200, json: async () => keyFile };
  if (String(url).includes('api.groq.com')) { groqCalls++; if (groqFail > 0) { groqFail--; return { ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) }; } return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; }
  throw new Error('unexpected fetch ' + url);
};
const API = path.join(__dirname, '..', 'proxy_server', 'api'), chat = require(path.join(API, 'chat.js')), cr = require(path.join(API, 'credits.js')), ssv = require(path.join(API, 'ssv.js'));
const mkRes = () => ({ code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } });
const H = (id, ip, act) => Object.assign({ origin: 'https://appassets.androidplatform.net', 'x-pagae-id': id, 'x-forwarded-for': ip || '1.1.1.1' }, act ? { 'x-pagae-act': act } : {});
const ask = async (id, act, ip) => { const res = mkRes(); await chat({ method: 'POST', headers: H(id, ip, act), body: { model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: 'hi' }] } }, res); return res; };
const read = async (id, ip) => { const res = mkRes(); await cr({ method: 'GET', headers: H(id, ip) }, res); return res.body; };
const signed = (params) => { const q = params.map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'); const sig = crypto.sign('sha256', Buffer.from(q), { key: privateKey, dsaEncoding: 'der' }).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return q + '&signature=' + sig + '&key_id=' + KEY_ID; };
const reward = async (id, tx, tamper) => { let q = signed([['ad_network', '5450213213286189855'], ['ad_unit', '1234567890'], ['reward_amount', '5'], ['reward_item', 'questions'], ['timestamp', String(Date.now())], ['transaction_id', tx], ['user_id', id]]); if (tamper) q = q.replace('reward_amount=5', 'reward_amount=50'); const res = mkRes(); await ssv({ method: 'GET', url: '/api/ssv?' + q }, res); return res; };

let fail = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
(async () => {
  const srv = spawn('redis-server', ['--port', String(PORT), '--save', '', '--appendonly', 'no'], { stdio: 'ignore' });
  await new Promise((res) => setTimeout(res, 400)); r = resp(PORT); await r.ready;
  try {
    const A = 'install-aaaaaaaaaaaaaaaa';
    let s = await read(A); ok(s.enabled && s.balance === 5 && s.gift === 5 && s.used === 0, 'first sight: a welcome gift of 5 questions ' + JSON.stringify(s));
    s = await read(A); ok(s.balance === 5 && s.gift === 5, 'reading again gives no second gift');
    let res = await ask(A, 'act-one-000001'); ok(res.code === 200 && res.headers['x-pagae-credits'] === '4', 'a question costs one credit (4 left)');
    for (let k = 0; k < 4; k++) res = await ask(A, 'act-same-00000' + 2); ok(res.code === 200 && res.headers['x-pagae-credits'] === '3', 'several calls of one action cost one credit');
    for (let k = 0; k < 12; k++) res = await ask(A, 'act-same-000002'); ok(res.code === 402 && res.body.error.code === 'action', 'an action cannot make calls without end');
    groqFail = 1; res = await ask(A, 'act-fail-000003'); ok(res.code === 500 && res.headers['x-pagae-credits'] === '3', 'a failed answer gives the credit back');
    res = await ask(A, 'act-fail-000003'); ok(res.code === 200 && res.headers['x-pagae-credits'] === '2', 'retrying the failed question costs it once');
    res = await ask(A); ok(res.code === 200 && res.headers['x-pagae-credits'] === '1', 'a call without an action id is one question');
    res = await ask(A, 'act-last-000004'); ok(res.headers['x-pagae-credits'] === '0', 'last credit used');
    const before = groqCalls; res = await ask(A, 'act-none-000005');
    ok(res.code === 402 && res.body.error.code === 'credits' && res.body.error.balance === 0 && groqCalls === before, 'no credits: refused without calling the model');
    s = await read(A); ok(s.balance === 0 && s.used === 5, 'never below zero; used counted ' + JSON.stringify(s));

    res = await reward(A, 'tx-0001'); s = await read(A); ok(res.code === 200 && res.body.granted && s.balance === 5 && s.earned === 5 && s.ads === 1 && s.last > 0, 'a verified reward adds exactly 5');
    res = await reward(A, 'tx-0001'); s = await read(A); ok(res.code === 200 && !res.body.granted && s.balance === 5, 'the same reward twice adds nothing');
    res = await reward(A, 'tx-0002', true); s = await read(A); ok(res.code === 400 && s.balance === 5, 'a changed callback fails the signature');
    res = mkRes(); await ssv({ method: 'GET', url: '/api/ssv?ad_unit=1&transaction_id=tx-3&user_id=' + A }, res); ok(res.code === 400, 'an unsigned callback is refused');
    process.env.ADMOB_REWARDED_UNIT = 'ca-app-pub-1/999'; res = await reward(A, 'tx-0004'); s = await read(A); ok(!res.body.ok && s.balance === 5, 'another ad unit adds nothing'); delete process.env.ADMOB_REWARDED_UNIT;

    const B = 'install-bbbbbbbbbbbbbbbb'; await read(B);
    const all = await Promise.all(Array.from({ length: 20 }, (_, k) => ask(B, 'act-par-' + String(k).padStart(6, '0'))));
    s = await read(B); ok(all.filter((x) => x.code === 200).length === 5 && all.filter((x) => x.code === 402).length === 15 && s.balance === 0 && s.used === 5, '20 questions at once with 5 credits: exactly 5 answered');

    const gifts = []; for (let k = 0; k < 5; k++) gifts.push((await read('install-ip' + k + '-cccccccccccc', '7.7.7.7')).gift);
    ok(gifts.join(',') === '5,5,5,0,0', 'at most three welcome gifts per IP and day: ' + gifts);
    const N = 'install-dddddddddddddddd'; await reward(N, 'tx-new-1'); s = await read(N); ok(s.balance === 5 && s.gift === 0, 'a reward before any question: 5, no gift added afterwards');

    kvDown = true; res = await ask(A, 'act-down-000006'); ok(res.code === 200, 'credit store down: Efai stays open'); kvDown = false;
    res = mkRes(); await cr({ method: 'GET', headers: H('bad id') }, res); ok(res.code === 403, 'credits: malformed id refused');
    res = mkRes(); await cr({ method: 'GET', headers: Object.assign(H(A), { origin: 'https://evil.example' }) }, res); ok(res.code === 403, 'credits: foreign origin refused');
  } finally { r.close(); srv.kill(); }
  console.log(fail ? `\n${fail} failed` : '\nall passed'); process.exit(fail ? 1 : 0);
})();
