// Efai question credits, kept on the server (Upstash Redis / Vercel KV REST) so a changed copy of the open-source app cannot
// give itself questions. One record per install id (a hash): bal, gift, earned, used, ads, last (last reward, ms), since.
//  - first sight of an install id: a welcome gift (GIFT questions), at most GIFTS_PER_IP new gifts per IP and day
//  - every Efai action costs one credit; an action may make several calls (retrieval, long translations): they share an
//    action id (header x-pagae-act) and cost nothing more, up to ACT_MAX calls within ACT_TTL seconds
//  - a call that fails upstream gives the credit back
//  - a rewarded ad adds REWARD credits once per AdMob transaction id, only after Google's signed callback (ssv.js)
// Every change is one Lua script, so concurrent calls can never take the balance below zero or count anything twice.
const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const GIFT = 5, REWARD = 5, GIFTS_PER_IP = 3, ACT_TTL = 900, ACT_MAX = 12, KEEP = 31536000;

const ENSURE = `
local h = KEYS[1]
if redis.call('EXISTS', h) == 0 then
  local g = 0
  if ARGV[1] == '1' then
    local n = redis.call('INCR', KEYS[2]); if n == 1 then redis.call('EXPIRE', KEYS[2], 90000) end
    if n <= tonumber(ARGV[3]) then g = tonumber(ARGV[2]) end
  end
  redis.call('HSET', h, 'bal', g, 'gift', g, 'earned', 0, 'used', 0, 'ads', 0, 'last', 0, 'since', ARGV[4])
end
redis.call('EXPIRE', h, ${KEEP})`;
// KEYS: record, gift-per-ip counter, action  ARGV: gift?, GIFT, GIFTS_PER_IP, now, ACT_TTL, ACT_MAX
const CHARGE = ENSURE + `
local a = redis.call('GET', KEYS[3])
local bal = tonumber(redis.call('HGET', h, 'bal'))
if a then
  if tonumber(a) >= tonumber(ARGV[6]) then return {-2, bal} end
  redis.call('INCR', KEYS[3]); return {0, bal}
end
if bal < 1 then return {-1, bal} end
redis.call('HINCRBY', h, 'bal', -1); redis.call('HINCRBY', h, 'used', 1)
redis.call('SET', KEYS[3], 1, 'EX', tonumber(ARGV[5]))
return {1, bal - 1}`;
// KEYS: record, action — only the call that took the credit gives it back
const REFUND = `
if redis.call('EXISTS', KEYS[1]) == 0 then return {0, 0} end
redis.call('DEL', KEYS[2])
local b = redis.call('HINCRBY', KEYS[1], 'bal', 1); redis.call('HINCRBY', KEYS[1], 'used', -1)
return {1, b}`;
// KEYS: record, transaction  ARGV: amount, now
const GRANT = `
if redis.call('SET', KEYS[2], 1, 'NX', 'EX', 2592000) == false then return {0, tonumber(redis.call('HGET', KEYS[1], 'bal') or '0')} end
if redis.call('EXISTS', KEYS[1]) == 0 then redis.call('HSET', KEYS[1], 'bal', 0, 'gift', 0, 'earned', 0, 'used', 0, 'ads', 0, 'last', 0, 'since', ARGV[2]) end
local b = redis.call('HINCRBY', KEYS[1], 'bal', tonumber(ARGV[1])); redis.call('HINCRBY', KEYS[1], 'earned', tonumber(ARGV[1]))
redis.call('HINCRBY', KEYS[1], 'ads', 1); redis.call('HSET', KEYS[1], 'last', ARGV[2]); redis.call('EXPIRE', KEYS[1], ${KEEP})
return {1, b}`;
// KEYS: record, gift-per-ip counter  ARGV: gift?, GIFT, GIFTS_PER_IP, now
const READ = ENSURE + `
return redis.call('HGETALL', h)`;

const enabled = () => !!(KV_URL && KV_TOKEN);
async function kv(cmd) {
  const r = await fetch(KV_URL, { method: 'POST', headers: { authorization: 'Bearer ' + KV_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json(); if (!r.ok || (j && j.error)) throw new Error('kv ' + r.status + ' ' + (j && j.error)); return j.result;
}
const evalScript = (script, keys, args) => kv(['EVAL', script, String(keys.length), ...keys, ...args.map(String)]);
const day = () => new Date().toISOString().slice(0, 10);
const rec = (id) => 'cr:' + id;
const giftKey = (ip) => 'crgift:' + ip + ':' + day();
const ACT = /^[A-Za-z0-9_-]{8,64}$/;

/** takes a credit for this call (or lets it share its action's credit). {ok, charged, balance, code} */
async function charge(id, ip, act) {
  if (!enabled()) return { ok: true, charged: false, balance: null };
  const a = ACT.test(act || '') ? act : 'one-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const [st, bal] = await evalScript(CHARGE, [rec(id), giftKey(ip), 'cract:' + id + ':' + a], ['1', GIFT, GIFTS_PER_IP, Date.now(), ACT_TTL, ACT_MAX]);
  if (st === -1) return { ok: false, code: 'credits', balance: bal };
  if (st === -2) return { ok: false, code: 'action', balance: bal };
  return { ok: true, charged: st === 1, balance: bal, act: a };
}
async function refund(id, act) { if (!enabled()) return null; const [, bal] = await evalScript(REFUND, [rec(id), 'cract:' + id + ':' + act], []); return bal; }
async function grant(id, tx) { if (!enabled()) return null; const [done, bal] = await evalScript(GRANT, [rec(id), 'crtx:' + tx], [REWARD, Date.now()]); return { granted: done === 1, balance: bal }; }
/** the record of an install id (made, with its welcome gift, on first sight) */
async function read(id, ip) {
  if (!enabled()) return null;
  const flat = await evalScript(READ, [rec(id), giftKey(ip)], ['1', GIFT, GIFTS_PER_IP, Date.now()]), o = {};
  for (let k = 0; k < flat.length; k += 2) o[flat[k]] = Number(flat[k + 1]) || 0;
  return { balance: o.bal, gift: o.gift, earned: o.earned, used: o.used, ads: o.ads, last: o.last, since: o.since, reward: REWARD };
}
module.exports = { enabled, charge, refund, grant, read, GIFT, REWARD, ACT_MAX };
