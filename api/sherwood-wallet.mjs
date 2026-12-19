// The Sherwood portal's wallet proof: a player shows a wallet is theirs by signing a message, so they can play the
// Sherwood Rebels it holds in Universe. The Sherwood Colony's rules (Dec 18): one account per wallet at a time (a proof
// from another account moves it; a wallet another account verified in the Rebel Economy is refused), the message names
// the account and has a one-time code and an expiry, a signed message and never a transaction, smart wallets accepted
// (ERC-1271 / ERC-6492, Coinbase Smart Wallet), and it counts for the portal only: never staking or points (kept in
// Universe's own store, never sent to the Rebel Economy).
//   GET                                        -> { ok, wallets: [address] }   (this account's proven wallets)
//   POST { action: 'challenge', address }      -> { ok, nonce, message, until }
//   POST { action: 'prove', nonce, signature } -> { ok, address } | { ok: false, code: expired | signature | taken | unavailable }
//   POST { action: 'forget', address }         -> { ok }
import crypto from 'crypto';
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf, redis } from './_econ.mjs';
import { signedBy, econWalletOwner, provenWallets, WALLET_KEY, ACCT_KEY, PROOF_DAYS } from './_sherwood.mjs';

const NONCE_S = 600, NONCE_KEY = n => `sherwood:v1:nonce:${n}`;
const ADDR = /^0x[0-9a-fA-F]{40}$/;
// the short code the journal's account card shows (api/econ-me.mjs acct)
const acctCode = u => crypto.createHash('sha256').update('universe-acct:' + u).digest('base64url').slice(0, 12);
const clean = v => String(v || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 64);

export function proofMessage({ name, code, address, nonce, until }) {
  return [
    'Rebel Universe: Sherwood portal',
    'I hold this wallet and want to play its Sherwood Rebels in Rebel Universe.',
    `Account: ${name} (${code})`,
    `Wallet: ${address}`,
    `Code: ${nonce}`,
    `Valid until: ${until}`,
    'Signing this is free. It sends nothing and moves nothing. It counts only for the Sherwood portal, never for staking or points.',
  ].join('\n');
}

// the wallet becomes this account's; the account it belonged to before loses it
const PROVE_LUA = `
local old = redis.call('GET', KEYS[1])
if old then
  local ok, o = pcall(cjson.decode, old)
  if ok and type(o) == 'table' and type(o.u) == 'string' and o.u ~= ARGV[1] then redis.call('SREM', ARGV[4] .. o.u, ARGV[3]) end
end
redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[5]))
redis.call('SADD', KEYS[2], ARGV[3])
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[5]))
return 1`;
const FORGET_LUA = `
local old = redis.call('GET', KEYS[1])
if old then
  local ok, o = pcall(cjson.decode, old)
  if ok and type(o) == 'table' and o.u == ARGV[1] then redis.call('DEL', KEYS[1]) end
end
redis.call('SREM', KEYS[2], ARGV[2])
return 1`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  const s = econSessionOf(req);
  if (!s) return res.status(401).json({ ok: false, code: 'signin', error: 'Sign in first' });
  try {
    if (req.method === 'GET') {
      if (!(await enforceRateLimit(req, res, 'sherwood-wallets', 120, 600, 'requests'))) return;
      return res.status(200).json({ ok: true, wallets: await provenWallets(s.u) });
    }
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (b.action === 'challenge') {
      if (!(await enforceRateLimit(req, res, 'sherwood-challenge', 20, 600, 'wallet proofs'))) return;
      if (!ADDR.test(String(b.address || ''))) return res.status(400).json({ ok: false, error: 'Bad wallet address' });
      const address = String(b.address).toLowerCase(), nonce = crypto.randomBytes(12).toString('hex');
      const until = new Date(Date.now() + NONCE_S * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const message = proofMessage({ name: clean(s.n || s.un) || 'Rebel', code: acctCode(s.u), address, nonce, until });
      await redis([['SET', NONCE_KEY(nonce), JSON.stringify({ u: s.u, a: address, m: message, exp: Date.now() + NONCE_S * 1000 }), 'EX', NONCE_S]]);
      return res.status(200).json({ ok: true, nonce, message, until });
    }
    if (b.action === 'prove') {
      if (!(await enforceRateLimit(req, res, 'sherwood-prove', 20, 600, 'wallet proofs'))) return;
      const nonce = String(b.nonce || '');
      if (!/^[0-9a-f]{24}$/.test(nonce)) return res.status(400).json({ ok: false, error: 'Bad code' });
      const [g] = await redis([['GETDEL', NONCE_KEY(nonce)]]);        // one use, whatever happens next
      let c = null; try { c = JSON.parse(g?.result || 'null'); } catch (e) {}
      if (!c || c.u !== s.u || !(c.exp > Date.now())) return res.status(200).json({ ok: false, code: 'expired' });
      if (!(await signedBy(c.m, String(b.signature || ''), c.a))) return res.status(200).json({ ok: false, code: 'signature' });
      let other;
      try { other = await econWalletOwner(c.a); } catch (e) { return res.status(200).json({ ok: false, code: 'unavailable' }); }
      if (other && other !== s.u) return res.status(200).json({ ok: false, code: 'taken' });
      const ttl = PROOF_DAYS * 86400;
      await redis([['EVAL', PROVE_LUA, 2, WALLET_KEY(c.a), ACCT_KEY(s.u), s.u, JSON.stringify({ u: s.u, at: Date.now() }), c.a, 'sherwood:v1:acct:', ttl]]);
      return res.status(200).json({ ok: true, address: c.a });
    }
    if (b.action === 'forget') {
      if (!(await enforceRateLimit(req, res, 'sherwood-forget', 30, 600, 'requests'))) return;
      if (!ADDR.test(String(b.address || ''))) return res.status(400).json({ ok: false, error: 'Bad wallet address' });
      const a = String(b.address).toLowerCase();
      await redis([['EVAL', FORGET_LUA, 2, WALLET_KEY(a), ACCT_KEY(s.u), s.u, a]]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (e) {
    return res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : 'Could not do that right now' });
  }
}
