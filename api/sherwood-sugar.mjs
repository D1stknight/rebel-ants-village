// Sugar cubes for a Sherwood Rebel (Miguel, Dec 25): found floating in every village, or bought from a shopkeeper for Rebel
// Points; eaten, they feed the Rebel on the Colony's own record (colony.rebelants.io/api/care), the one its NFT shows.
// The pocket belongs to the signed-in account, the same on both sites (as Rebel Points are).
//   GET                                   -> { ok, sugar, price, max, found: ['<village>:<spot>', ...] (today, UTC) }
//   POST { action: 'find', village, spot } -> the same + got (a spot once a day, FIND_DAY a village a day, a full pocket takes no more)
//   POST { action: 'buy', id }             -> the same + balance (id: the page's own for this purchase; asked again with it, never charged twice)
//   POST { action: 'eat', ant }            -> the same + care (the Colony's answer); a cube is only gone when the Rebel took it
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf, econDebit, redis } from './_econ.mjs';
import { rebelNumber } from './_sherwood.mjs';

export const PRICE = 50, MAX = 12, FIND_DAY = 6, SPOTS = 24;
const VILLAGES = new Set(['hub', 'ronin', 'samurai', 'shogun', 'bushi', 'buke', 'ashigaru', 'kenshi', 'yamabushi', 'sohei', 'wokou', 'warrior', 'cute-creepy', 'chumpz', 'saints-la', 'sherwood']);
const COLONY = 'https://colony.rebelants.io/api/care', P = 'sherwood:sugar:v1:';
const day = () => new Date().toISOString().slice(0, 10);
const K = { pocket: u => `${P}c:${u}`, found: u => `${P}f:${u}:${day()}`, bought: u => `${P}b:${u}` };
// a find: counted once a spot and day, at most FIND_DAY in one village
const FIND = `if tonumber(redis.call('GET', KEYS[1]) or '0') >= tonumber(ARGV[2]) then return -1 end
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return 0 end
if redis.call('INCR', KEYS[3]) > tonumber(ARGV[3]) then return 0 end
redis.call('EXPIRE', KEYS[3], 172800) redis.call('SADD', KEYS[2], ARGV[1]) redis.call('EXPIRE', KEYS[2], 172800)
redis.call('INCR', KEYS[1]) return 1`;
// a paid cube goes into the pocket once per purchase id, however often the page asks
const PAID = `if redis.call('ZSCORE', KEYS[2], ARGV[1]) then return 0 end
redis.call('ZADD', KEYS[2], ARGV[2], ARGV[1]) redis.call('ZREMRANGEBYRANK', KEYS[2], 0, -2001) redis.call('INCR', KEYS[1]) return 1`;
const TAKE = `if tonumber(redis.call('GET', KEYS[1]) or '0') < 1 then return 0 end redis.call('DECR', KEYS[1]) return 1`;
const run = async (cmds) => { const d = await redis(cmds); for (const r of d) if (r?.error) throw Object.assign(new Error(r.error), { status: 503 }); return d.map(r => r?.result); };

async function state(u, extra) {
  const [n, f] = await run([['GET', K.pocket(u)], ['SMEMBERS', K.found(u)]]);
  return { ok: true, sugar: Math.max(0, Number(n) || 0), price: PRICE, max: MAX, found: f || [], ...extra };
}
async function feed(ant) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try { const r = await fetch(COLONY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ant }), signal: c.signal }); return r.ok ? await r.json() : null; }
  catch (e) { return null; } finally { clearTimeout(t); }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  const s = econSessionOf(req);
  if (!s?.u) return res.status(401).json({ ok: false, code: 'signin', error: 'Sign in to keep sugar cubes.' });
  if (!(await enforceRateLimit(req, res, `sherwood-sugar:${s.u}`, 300, 600, 'sugar requests'))) return;
  let b = {}; try { b = req.method === 'POST' ? (typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}')) : {}; } catch (e) {}
  try {
    if (req.method === 'GET') return res.status(200).json(await state(s.u));
    if (b.action === 'find') {
      const spot = Number(b.spot); if (!VILLAGES.has(b.village) || !Number.isInteger(spot) || spot < 0 || spot >= SPOTS) return res.status(400).json({ ok: false, error: 'Which cube?' });
      const [got] = await run([['EVAL', FIND, '3', K.pocket(s.u), K.found(s.u), `${K.found(s.u)}:${b.village}`, `${b.village}:${spot}`, String(MAX), String(FIND_DAY)]]);
      return res.status(200).json(await state(s.u, { got: got === 1, ...(got === -1 ? { code: 'full' } : {}) }));
    }
    if (b.action === 'buy') {
      if (!/^[a-z0-9-]{12,40}$/.test(String(b.id || ''))) return res.status(400).json({ ok: false, error: 'Which purchase?' });
      const [had, n] = await run([['ZSCORE', K.bought(s.u), b.id], ['GET', K.pocket(s.u)]]);
      if (had) return res.status(200).json(await state(s.u, { got: true }));
      if (Number(n) >= MAX) return res.status(200).json(await state(s.u, { got: false, code: 'full' }));
      let d;
      try { d = await econDebit({ userId: s.u, amount: PRICE, idempotencyKey: `village:sugar:${s.u}:${b.id}`, reason: 'A sugar cube for a Sherwood Rebel', metadata: { kind: 'sherwood_sugar' } }); }
      catch (e) {
        if (e.code === 'insufficient_balance') return res.status(402).json({ ok: false, code: 'points', error: `A sugar cube costs ${PRICE} Rebel Points.` });
        const sure = e.economyStatus >= 400 && e.economyStatus < 500 && e.economyStatus !== 408 && e.economyStatus !== 429;
        return res.status(sure ? 409 : 502).json({ ok: false, code: sure ? 'refused' : 'retry', error: sure ? 'The shop could not take your Rebel Points.' : 'The Rebel Economy did not answer. Try again: you are never charged twice.' });
      }
      await run([['EVAL', PAID, '2', K.pocket(s.u), K.bought(s.u), b.id, String(Date.now())]]);
      return res.status(200).json(await state(s.u, { got: true, balance: d.newBalance }));
    }
    if (b.action === 'eat') {
      const ant = rebelNumber(b.ant); if (!ant) return res.status(400).json({ ok: false, error: 'Which Rebel?' });
      const [took] = await run([['EVAL', TAKE, '1', K.pocket(s.u)]]);
      if (!took) return res.status(200).json(await state(s.u, { code: 'empty' }));
      const care = await feed(Number(ant));
      if (!care?.ok || !care.fed) await run([['INCR', K.pocket(s.u)]]); // (not hungry yet, or the Colony did not answer: back in the pocket)
      return res.status(200).json(await state(s.u, { care: care?.ok ? care : null }));
    }
    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (e) { return res.status(e.status || 500).json({ ok: false, code: 'retry', error: 'The sugar jar is stuck. Try again in a moment.' }); }
}
