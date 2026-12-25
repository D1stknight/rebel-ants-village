// The Forge rests while Meshy credits are low (Dec 19; Miguel: "add the meshy credits to my admin hub, but is there something
// that can tell me how many people are waiting for forge to come back after the forge is resting message?").
// - Meshy's balance: GET /v2/balance -> { balance }, the credits of the account that owns MESHY_API_KEY (/v1/balance when v2
//   has none). Kept 60 s in Redis (forge:meshy:balance:v1) and 20 s in each instance, so the Forge pages and the Admin Hub ask
//   Meshy about once a minute; 4 s at most a read. A read that fails = unknown: the Forge stays open (Meshy may still sculpt).
// - Resting: credits under REST_BELOW (FORGE_MESHY_MIN, default 270 = the nine versions one forge may make). New forges are
//   refused before anything is charged (admins excepted); forges already open carry on (a sculpt Meshy refuses gives the
//   points back when the window ends, as before).
// - Who waited: a holder who opens the Forge for their Rebel, or presses Begin, while it rests goes in
//   forge:rest:v1:<site>:wait:<since> (wallet -> { at, col, tok }, one entry a wallet); the rest's start in :now { since },
//   the last rest in :last { since, until, waited }. Holders turned away by the day's limit (SITE_DAILY paid forges a day):
//   forge:rest:v1:<site>:full:<UTC day>. Each site keeps its own lists (the live site and the dev preview).
// - (Dec 20) The Forge also rests while OpenAI (its drawings) refuses the account: out of credit, the key refused, a
//   spending limit (api/_forge-openai.mjs). forgeRest({ openai: 'charge' }) checks OpenAI before a forge takes points when
//   its last answer is older than 10 minutes; reads ('look') only check again while it is refused, so the Forge opens by
//   itself once OpenAI works. why = 'meshy' | 'openai' | 'both'.
import { MESHY_V2 } from './_meshy.mjs';
import { openaiGate } from './_forge-openai.mjs';

export const MESHY_PER_VERSION = 30;                                  // a version: Meshy 7.5 shape + Meshy 7 textures (30 on Meshy 6 too)
export const MESHY_PER_SET = 3 * MESHY_PER_VERSION;                   // each forge sculpts three versions at a time
export const MESHY_PER_FORGE_MAX = 3 * MESHY_PER_SET;                 // up to three sets (9 versions: STEP_MAX.meshy)
export const REST_BELOW = Math.max(0, parseInt(process.env.FORGE_MESHY_MIN || String(MESHY_PER_FORGE_MAX), 10) || 0);
export const SITE_DAILY = Math.max(1, parseInt(process.env.FORGE_SITE_DAILY || '40', 10));
export const RESTING_TEXT = 'The Forge is resting. Come back soon: nothing was charged.';
const SITE = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
const P = `forge:rest:v1:${SITE}:`;
const K = { bal: 'forge:meshy:balance:v1', now: P + 'now', last: P + 'last', wait: (since) => `${P}wait:${since}`, full: (day) => `${P}full:${day}` };
const CACHE_S = 60, MEM_MS = 20000, KEEP_S = 30 * 86400, FULL_KEEP_S = 3 * 86400, READ_MS = 4000;
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

async function redis(commands, ms = 2500) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) throw new Error('Redis is not configured');
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands), signal: AbortSignal.timeout(ms) });
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data)) throw new Error(data?.error || `Redis ${r.status}`);
  return data.map((x) => (x && 'result' in x ? x.result : null));
}
const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

async function readMeshy(fetchImpl = fetch) {
  const key = process.env.MESHY_API_KEY || '', t0 = Date.now(), done = (o) => ({ at: Date.now(), ms: Date.now() - t0, ...o });
  if (!key) return done({ ok: false, error: 'MESHY_API_KEY is not set on this deploy' });
  for (const [api, base] of [['v2', MESHY_V2], ['v1', 'https://api.meshy.ai/openapi/v1']]) {
    let r;
    try { r = await fetchImpl(`${base}/balance`, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(READ_MS) }); }
    catch (e) { console.warn('[meshy-balance] no answer', e?.name || e?.message); return done({ ok: false, error: e?.name === 'TimeoutError' ? `Meshy did not answer in ${READ_MS / 1000} s` : 'Meshy could not be reached' }); }
    if (r.status === 404 && api === 'v2') continue;                   // (no v2 address: the v1 one)
    const j = await r.json().catch(() => null), n = Number(j?.balance ?? j?.credits ?? j?.data?.balance);
    if (r.ok && j && Number.isFinite(n)) { console.log('[meshy-balance]', n, api); return done({ ok: true, balance: n, api }); }
    console.warn('[meshy-balance] failed', api, r.status);
    return done({ ok: false, error: r.status === 401 || r.status === 403 ? 'Meshy refused the key (MESHY_API_KEY)' : r.ok ? 'Meshy answered without a balance' : `Meshy answered ${r.status}` });
  }
  return done({ ok: false, error: 'Meshy has no balance address' });
}

const MEM = { at: 0, v: null, closedAt: 0 };
export function _forgetForTests() { MEM.at = 0; MEM.v = null; MEM.closedAt = 0; }   // (tests: as a fresh instance)
// -> { ok, balance, at (when Meshy was read), ms, api } | { ok: false, error, at }
export async function meshyBalance({ fresh = false, fetchImpl } = {}) {
  const now = Date.now();
  if (!fresh && MEM.v && now - MEM.at < MEM_MS) return MEM.v;
  if (!fresh) {
    try { const [c] = await redis([['GET', K.bal]], 1500); const v = parse(c); if (v?.ok && now - v.at < CACHE_S * 1000) { MEM.v = v; MEM.at = now; return v; } } catch (e) {}
  }
  const v = await readMeshy(fetchImpl);
  MEM.v = v; MEM.at = now;
  if (v.ok) redis([['SET', K.bal, JSON.stringify(v), 'EX', String(CACHE_S)]], 1500).catch(() => {});
  return v;
}

// a rest that is over: kept as the last one (when it started and ended, how many waited)
async function closeRest() {
  const [cur] = await redis([['GET', K.now]]);
  const r = parse(cur); if (!r?.since) return;
  const [n] = await redis([['HLEN', K.wait(r.since)]]);
  await redis([['SET', K.last, JSON.stringify({ since: r.since, until: Date.now(), waited: Number(n) || 0 }), 'EX', String(KEEP_S)], ['DEL', K.now]]);
}

// -> { resting, why, known, balance, openai } (unknown credits or an unknown OpenAI = open)
// opts: { fresh, fetchImpl, openai: 'look' (default) | 'charge' (before points are taken) | 'admin' }
export async function forgeRest(opts = {}) {
  const [b, o] = await Promise.all([
    meshyBalance(opts),
    openaiGate({ mode: opts.openai || 'look', fetchImpl: opts.fetchImpl }).catch(() => ({ refused: false, known: false, state: null }))
  ]);
  const low = !!(b.ok && b.balance < REST_BELOW), refused = !!o.refused, resting = low || refused;
  try {
    if (resting) await redis([['SET', K.now, JSON.stringify({ since: Date.now() }), 'NX', 'EX', String(KEEP_S)]], 1500);
    else if (b.ok && Date.now() - MEM.closedAt > MEM_MS) { MEM.closedAt = Date.now(); await closeRest(); }
  } catch (e) {}
  return { resting, why: low && refused ? 'both' : low ? 'meshy' : refused ? 'openai' : null, known: !!b.ok, balance: b.ok ? b.balance : null, openai: o.state };
}

const addr = (w) => (/^0x[0-9a-fA-F]{40}$/.test(String(w || '')) ? String(w).toLowerCase() : '');
// a holder turned away while the Forge rests (one entry a wallet: its latest Rebel and time). Called right after forgeRest()
// said resting, which noted the rest's start; a rest that ended in between notes nobody.
export async function noteWaiting({ wallet, col, tok }) {
  const w = addr(wallet); if (!w) return;
  try {
    const [cur] = await redis([['GET', K.now]]);
    const since = parse(cur)?.since; if (!since) return;
    await redis([['HSET', K.wait(since), w, JSON.stringify({ at: Date.now(), col, tok })], ['EXPIRE', K.wait(since), String(KEEP_S)]]);
  } catch (e) { console.warn('[forge-rest] waiting not noted', e.message); }
}
// a holder turned away because the day's paid forges were all taken
export async function noteFull({ wallet, col, tok }) {
  const w = addr(wallet); if (!w) return;
  try { await redis([['HSET', K.full(utcDay()), w, JSON.stringify({ at: Date.now(), col, tok })], ['EXPIRE', K.full(utcDay()), String(FULL_KEEP_S)]]); }
  catch (e) { console.warn('[forge-rest] full not noted', e.message); }
}

const listOf = (flat) => {
  const out = [];
  for (let i = 0; Array.isArray(flat) && i + 1 < flat.length; i += 2) { const v = parse(flat[i + 1]) || {}; out.push({ wallet: flat[i], at: Number(v.at) || 0, col: String(v.col || ''), tok: String(v.tok || '') }); }
  return out.sort((a, b) => b.at - a.at);
};
// the Admin Hub's Forge part: Meshy credits, what they cover, the rest now / the last one, who waited, who found it full today
export async function restInfo({ fresh = false, fetchImpl } = {}) {
  const b = await meshyBalance({ fresh, fetchImpl });
  const st = await forgeRest({ openai: 'admin', fetchImpl });         // (notes a rest's start / end from this read too)
  const [cur, last, full] = await redis([['GET', K.now], ['GET', K.last], ['HGETALL', K.full(utcDay())]]);
  const r = parse(cur);
  let rest = null;
  if (r?.since) { const [all] = await redis([['HGETALL', K.wait(r.since)]]); const list = listOf(all); rest = { since: r.since, waiting: list.length, list: list.slice(0, 60) }; }
  const fl = listOf(full);
  return {
    ok: true, meshy: b.ok ? { ok: true, balance: b.balance, at: b.at, api: b.api } : { ok: false, error: b.error, at: b.at },
    perVersion: MESHY_PER_VERSION, perSet: MESHY_PER_SET, perForgeMax: MESHY_PER_FORGE_MAX, restBelow: REST_BELOW,
    siteDaily: SITE_DAILY, dayNeed: SITE_DAILY * MESHY_PER_SET, dayNeedMax: SITE_DAILY * MESHY_PER_FORGE_MAX,
    resting: st.resting, restWhy: st.why, openai: st.openai, rest, last: parse(last), fullToday: { day: utcDay(), count: fl.length, list: fl.slice(0, 60) }
  };
}
