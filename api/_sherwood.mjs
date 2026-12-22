// The Sherwood Colony's Rebels in Universe: the checks behind the portal (rebeluniverse.io/?sherwood=N).
// A Rebel lives in a pack: a token on Robinhood Chain (chain 4663). packOf(rebel) -> the pack's token (0 = the pack is
// still sealed), ownerOf(pack) -> the wallet holding it. The Colony's own site says whether the Rebel's 3D is unlocked
// for whoever holds it now and hands its rig link (colony.rebelants.io/api/unlock-status?ant=N).
// Their rules (Dec 18): a model link only when unlock-status gave it for that Rebel just now (never listed, cached
// publicly or preloaded), unlock-status asked again for every room ticket, their files never changed.
// A player plays a Sherwood Rebel when the wallet holding it is theirs: one of the account's verified wallets in the
// Rebel Economy (the ones staking uses), or one proven inside Universe (api/sherwood-wallet.mjs: the portal only,
// never staking or points; one account per wallet at a time).
import { createPublicClient, http, defineChain, getAddress, recoverMessageAddress, hashMessage, hashTypedData, recoverAddress, decodeAbiParameters, size, parseErc6492Signature } from 'viem';
import { econCall, redis } from './_econ.mjs';

export const SHERWOOD_COUNT = 3333;
export const CONTRACT = (process.env.SHERWOOD_CONTRACT || '0x6c3d22170b3A45981ec4F21a507BD639B98A782d').trim();
const RPC = () => (process.env.SHERWOOD_RPC_URL || 'https://rpc.mainnet.chain.robinhood.com').trim();
const UNLOCK = () => (process.env.SHERWOOD_UNLOCK_URL || 'https://colony.rebelants.io/api/unlock-status').trim();
// the Colony's rig files: random names under /m/ on their own site (anything else is never handed on)
export const RIG_URL = /^https:\/\/colony\.rebelants\.io\/m\/[A-Za-z0-9_-]{8,80}\.glb$/;

// ---- the door itself (Dec 20, Miguel: "we don't want to open the Sherwood door into universe yet. I want to perfect the
// characters first"): closed until Miguel opens it in the Admin Hub (Sherwood door), then he tells the Colony. While it is
// closed only admins go in (to test), whatever a player holds. Each site keeps its own; no setting (or Redis not
// answering before the door was ever read) = closed.
export const DOOR_SITE = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
export const DOOR_KEY = `sherwood:door:v1:${DOOR_SITE}`;
export const DOOR_TRIES = day => `sherwood:door:v1:${DOOR_SITE}:tries:${day}`;   // hash: Rebel number -> times turned away
const DOOR_MS = 15000;
let doorMem = null;
export async function doorState(fresh) {
  if (!fresh && doorMem && Date.now() - doorMem.at < DOOR_MS) return doorMem.v;
  try {
    const [r] = await redis([['GET', DOOR_KEY]]);
    let d = null; try { d = JSON.parse(r?.result || 'null'); } catch (e) { d = null; }
    const v = { open: d?.open === true, at: typeof d?.at === 'string' ? d.at : null };
    doorMem = { at: Date.now(), v };
    return v;
  } catch (e) {
    return doorMem ? doorMem.v : { open: false, at: null };   // the last answer this copy read, else closed
  }
}
export async function setDoor(open) {
  const v = { open: open === true, at: new Date().toISOString() };
  await redis([['SET', DOOR_KEY, JSON.stringify(v)]]);
  doorMem = { at: Date.now(), v };
  return v;
}
// A player turned away by the closed door (the Admin Hub counts who is waiting). Never throws.
export async function noteDoorTry(n) {
  if (!n) return;
  const key = DOOR_TRIES(new Date().toISOString().slice(0, 10));
  try { await redis([['HINCRBY', key, String(n), 1], ['EXPIRE', key, 40 * 86400]]); } catch (e) {}
}

// '7', '0007' -> 7; anything else -> null
export function rebelNumber(v) {
  const s = String(v ?? '').trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= SHERWOOD_COUNT ? n : null;
}

export const robinhood = defineChain({
  id: 4663, name: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.mainnet.chain.robinhood.com'] } },
});
let client = null, clientUrl = '';
export function chainClient() {
  const url = RPC();
  if (!client || clientUrl !== url) { client = createPublicClient({ chain: robinhood, transport: http(url, { timeout: 8000, retryCount: 1 }) }); clientUrl = url; }
  return client;
}
const ABI = [
  { type: 'function', name: 'packOf', stateMutability: 'view', inputs: [{ name: 'rebel', type: 'uint256' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'ownerOf', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] },
];

// Who holds Rebel n: { pack, owner } (pack 0, owner null = still sealed). Kept 10 s per server copy (the chain's
// public endpoint is rate limited); a sale shows within 10 s.
const HOLD_MS = 10000, held = new Map();
export async function holderOf(n) {
  const hit = held.get(n);
  if (hit && Date.now() - hit.at < HOLD_MS) return hit.v;
  const c = chainClient();
  const pack = await c.readContract({ address: CONTRACT, abi: ABI, functionName: 'packOf', args: [BigInt(n)] });
  const v = pack === 0n ? { pack: 0, owner: null }
    : { pack: Number(pack), owner: String(await c.readContract({ address: CONTRACT, abi: ABI, functionName: 'ownerOf', args: [pack] })).toLowerCase() };
  held.set(n, { at: Date.now(), v });
  if (held.size > 500) held.delete(held.keys().next().value);
  return v;
}

// The account's verified wallets in the Rebel Economy (lower case). An account that is not a Rebel Ants player has none.
export async function econWallets(u) {
  const r = await econCall('/api/internal/wallets?userId=' + encodeURIComponent(u), null, 'GET', 6000);
  if (r.ok && Array.isArray(r.data?.wallets)) return r.data.wallets.map(w => String(w?.address || '').toLowerCase()).filter(a => /^0x[0-9a-f]{40}$/.test(a));
  if (r.status === 403 || r.status === 404) return [];
  throw Object.assign(new Error('The Rebel Economy did not answer about wallets'), { status: 503 });
}
// Which account verified this wallet in the Rebel Economy (null: nobody did)
export async function econWalletOwner(addr) {
  const r = await econCall('/api/internal/user-by-wallet?address=' + encodeURIComponent(addr), null, 'GET', 6000);
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error('The Rebel Economy did not answer about the wallet'), { status: 503 });
  return r.data?.verified && r.data.userId ? String(r.data.userId) : null;
}

// ---- wallets proven inside Universe (the portal only) ----
export const WALLET_KEY = a => `sherwood:v1:wallet:${a}`;
export const ACCT_KEY = u => `sherwood:v1:acct:${u}`;
export const PROOF_DAYS = 365;
export async function provenBy(addr) {
  const [r] = await redis([['GET', WALLET_KEY(addr)]]);
  try { return JSON.parse(r?.result || 'null')?.u || null; } catch (e) { return null; }
}
export async function provenWallets(u) {
  const [r] = await redis([['SMEMBERS', ACCT_KEY(u)]]);
  const list = Array.isArray(r?.result) ? r.result.filter(a => /^0x[0-9a-f]{40}$/.test(a)) : [];
  if (!list.length) return [];
  const rows = await redis(list.map(a => ['GET', WALLET_KEY(a)]));     // the wallet's own record decides (it may have moved)
  return list.filter((a, i) => { try { return JSON.parse(rows[i]?.result || 'null')?.u === u; } catch (e) { return false; } }).sort();
}

// Is the wallet holding the Rebel this player's? Verified in the Rebel Economy, or proven here (and not verified by
// another account in the Rebel Economy: one account per wallet).
async function isTheirs(u, owner) {
  let proven = null, provenFailed = false;
  try { proven = await provenBy(owner); } catch (e) { provenFailed = true; }
  if (proven === u) { const other = await econWalletOwner(owner); return !other || other === u; }
  if ((await econWallets(u)).includes(owner)) return true;
  if (provenFailed) throw Object.assign(new Error('Could not read proven wallets'), { status: 503 });
  return false;
}

// The Colony's answer for Rebel n, asked now (never kept).
export async function unlockStatus(n) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  let r, d;
  try {
    r = await fetch(UNLOCK() + '?ant=' + n, { headers: { accept: 'application/json' }, cache: 'no-store', signal: ctl.signal });
    d = await r.json();
  } finally { clearTimeout(t); }
  if (!r.ok || !d || d.ok !== true || Number(d.ant) !== n) throw Object.assign(new Error('The Colony did not answer'), { status: 503 });
  const rig = typeof d.rigUrl === 'string' && RIG_URL.test(d.rigUrl) ? d.rigUrl : null;
  // its moves pack (Dec 22: Universe's other moves in a file beside the rig, the rig untouched): only ever with its rig
  const moves = rig && typeof d.movesUrl === 'string' && RIG_URL.test(d.movesUrl) ? d.movesUrl : null;
  return {
    special: d.special === true, sealed: d.sealed === true, unlocked: d.unlocked === true,
    model: ['ready', 'queued', 'making'].includes(d.model) ? d.model : null,
    holder: typeof d.holder === 'string' && /^0x[0-9a-fA-F]{40}$/.test(d.holder) ? d.holder.toLowerCase() : null,
    rigUrl: rig, movesUrl: moves,
  };
}

// Can player u (economy account id, or null) play Sherwood Rebel n now?
// -> { ok: true, code: 'ok', n, rigUrl, movesUrl (null: no moves pack yet), special } | { ok: false, code } with code one of
//    bad (not a Rebel number), closed (the door is closed: admins only), signin, sealed (still in its pack), not_yours,
//    locked (3D not unlocked for this holder),
//    making (unlocked, the 3D is still being made), unavailable (the chain, the Colony or the economy did not answer).
export async function sherwoodCheck(u, n, opts = {}) {
  if (!n) return { ok: false, code: 'bad' };
  if (!opts.admin && !(await doorState()).open) return { ok: false, code: 'closed', n };
  if (!u) return { ok: false, code: 'signin', n };
  let h;
  try { h = await holderOf(n); } catch (e) { return { ok: false, code: 'unavailable', n, why: 'chain' }; }
  if (!h.pack) return { ok: false, code: 'sealed', n, why: 'chain' };
  try { if (!(await isTheirs(u, h.owner))) return { ok: false, code: 'not_yours', n }; }
  catch (e) { return { ok: false, code: 'unavailable', n, why: 'wallets' }; }
  let s;
  try { s = await unlockStatus(n); } catch (e) { return { ok: false, code: 'unavailable', n, why: 'colony' }; }
  if (s.sealed) return { ok: false, code: 'sealed', n, why: 'colony' };
  // their site and the chain must agree on who holds it now (else its "unlocked" may be for the last holder)
  if (s.holder && s.holder !== h.owner) return { ok: false, code: 'unavailable', n, why: 'holder' };
  if (!s.unlocked) return { ok: false, code: 'locked', n };
  if (!s.rigUrl) return { ok: false, code: 'making', n };
  return { ok: true, code: 'ok', n, rigUrl: s.rigUrl, movesUrl: s.movesUrl, special: s.special };
}

// ---- signatures (the wallet proof) ----
// An ordinary wallet's signature, a smart wallet's own check (ERC-1271, also before it exists on this chain: ERC-6492),
// or a Coinbase Smart Wallet that was never used on Robinhood Chain (its owner key signed the wallet's replay-safe hash;
// Coinbase's wallet factory gives each owner key its wallet address). The same rules as the Colony's unlock signatures.
const CBSW_FACTORY = '0x0BA5ED0c6AA8c49038F819E587E2633c4A9F428a';
const CBSW_CHAINS = [4663, 8453, 1, 84532, 10, 42161, 137, 11155111];
const FACTORY_ABI = [{ type: 'function', name: 'getAddress', stateMutability: 'view', inputs: [{ name: 'owners', type: 'bytes[]' }, { name: 'nonce', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] }];
export async function signedBy(message, signature, wallet) {
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130,}$/.test(signature) || signature.length > 20000) return false;
  const w = wallet.toLowerCase();
  try { if ((await recoverMessageAddress({ message, signature })).toLowerCase() === w) return true; } catch (e) {}
  try { if (await chainClient().verifyMessage({ address: getAddress(w), message, signature })) return true; } catch (e) {}
  try { if (await coinbaseSmartWallet(message, signature, w)) return true; } catch (e) {}
  return false;
}
async function coinbaseSmartWallet(message, signature, w) {
  let sig = signature;
  try { sig = parseErc6492Signature(signature).signature; } catch (e) {}
  let inner;
  try { [{ signatureData: inner }] = decodeAbiParameters([{ type: 'tuple', components: [{ name: 'ownerIndex', type: 'uint256' }, { name: 'signatureData', type: 'bytes' }] }], sig); } catch (e) { return false; }
  if (size(inner) !== 65) return false;                       // a passkey owner signs differently: not handled
  const hash = hashMessage(message), owners = new Set();
  for (const chainId of CBSW_CHAINS) {
    const safe = hashTypedData({ domain: { name: 'Coinbase Smart Wallet', version: '1', chainId, verifyingContract: getAddress(w) },
      types: { CoinbaseSmartWalletMessage: [{ name: 'hash', type: 'bytes32' }] }, primaryType: 'CoinbaseSmartWalletMessage', message: { hash } });
    try { owners.add((await recoverAddress({ hash: safe, signature: inner })).toLowerCase()); } catch (e) {}
  }
  if (owners.has(w)) return true;                             // the holder's own address upgraded to a smart wallet (EIP-7702)
  const c = chainClient();
  for (const owner of owners) for (let nonce = 0; nonce < 3; nonce++) {
    const enc = '0x' + owner.slice(2).padStart(64, '0');
    const addr = await c.readContract({ address: CBSW_FACTORY, abi: FACTORY_ABI, functionName: 'getAddress', args: [[enc], BigInt(nonce)] });
    if (String(addr).toLowerCase() === w) return true;
  }
  return false;
}
