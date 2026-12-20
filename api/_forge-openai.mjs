// OpenAI, the Forge's drawings (Dec 20; Miguel: "before I open it up and announce it yes do the OpenAI safety also").
// OpenAI has no balance to read, so the Forge learns OpenAI's state from what OpenAI answers:
// - noteOpenAI(): each drawing (api/_forge-image.mjs) and each check records how OpenAI answered, per site
//   (forge:openai:v1:<prod|dev> { ok, at, why, code, status, by }). A refusal for the account itself marks OpenAI refused:
//   the key refused (401, or 403 on every image model), out of credit (insufficient_quota), a spending limit reached
//   (billing_hard_limit_reached / billing_not_active), or no OPENAI_API_KEY on the deploy. Then the Forge rests
//   (api/_forge-rest.mjs): no new forge takes points. Anything else (one model or one picture refused, a rate limit, a
//   timeout, OpenAI's own errors) changes nothing.
// - checkOpenAI(): a one-line ask (a fraction of a cent) that tells working from refused, at most once every CHECK_MS for the
//   whole site (a lock in Redis). openaiGate() runs it:
//   'charge'  before a forge takes points, when OpenAI's last answer is older than CHECK_MS (so a key that stopped working
//             or an account out of credit is found before anyone pays);
//   'look'    when someone opens the Forge, only while OpenAI is refused (the Forge opens again by itself once it works);
//   'admin'   the Admin Hub: whenever the last answer is older than CHECK_MS.
//   A check that gets no clear answer (a timeout, OpenAI's own error) leaves the state as it was: unknown = open, as with
//   Meshy credits that could not be read.
const SITE = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
const K = { st: `forge:openai:v1:${SITE}`, lock: `forge:openai:v1:${SITE}:check-lock` };
export const CHECK_MS = 10 * 60 * 1000;
const MEM_MS = 20000, KEEP_S = 30 * 86400, ASK_MS = 8000, OK_WRITE_MS = 60000;
const MODEL = process.env.FORGE_RESPONSES_MODEL || 'gpt-5.5';

async function redis(commands, ms = 1500) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) throw new Error('Redis is not configured');
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands), signal: AbortSignal.timeout(ms) });
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data)) throw new Error(data?.error || `Redis ${r.status}`);
  return data.map((x) => (x && 'result' in x ? x.result : null));
}
const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

// OpenAI's answer -> { code, why } when it refuses the account itself, else null
export function accountRefusal(status, data) {
  const e = (data && data.error) || {}, code = String(e.code || ''), type = String(e.type || ''), msg = String(e.message || '').slice(0, 160);
  if (code === 'insufficient_quota' || type === 'insufficient_quota') return { code: 'insufficient_quota', why: 'OpenAI says the account is out of credit' };
  if (code === 'billing_hard_limit_reached' || code === 'billing_not_active' || type === 'billing_not_active') return { code: code || type, why: "OpenAI's spending limit for this key's project was reached" };
  if (status === 401) return { code: code || 'invalid_api_key', why: 'OpenAI refused the key (OPENAI_API_KEY)' };
  if (status === 403) return { code: code || 'forbidden', why: 'OpenAI refused this account' + (msg ? ': ' + msg : '') };
  return null;
}

const MEM = { at: 0, v: null, wroteOkAt: 0 };
export function _forgetOpenAIForTests() { MEM.at = 0; MEM.v = null; MEM.wroteOkAt = 0; }
// how OpenAI last answered: { ok, at, why?, code?, status?, by } | null (never yet)
export async function openaiState({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && MEM.v && now - MEM.at < MEM_MS) return MEM.v;
  try { const [s] = await redis([['GET', K.st]]); MEM.v = parse(s); MEM.at = now; } catch (e) { if (!MEM.v) return null; }
  return MEM.v;
}
// record an answer. A working answer is written at most once a minute per instance (every drawing would otherwise write)
export async function noteOpenAI(ok, info = {}) {
  const now = Date.now(), v = ok ? { ok: true, at: now, by: info.by || 'drawing' } : { ok: false, at: now, why: info.why || 'OpenAI refused', code: info.code || '', status: info.status || 0, by: info.by || 'drawing' };
  if (ok && MEM.v?.ok && now - MEM.wroteOkAt < OK_WRITE_MS) { MEM.v = v; MEM.at = now; return v; }
  const was = MEM.v;
  MEM.v = v; MEM.at = now; if (ok) MEM.wroteOkAt = now;
  try { await redis([['SET', K.st, JSON.stringify(v), 'EX', String(KEEP_S)]]); } catch (e) { console.warn('[forge-openai] not noted', e.message); }
  if (!ok && (!was || was.ok)) console.warn('[forge-openai] refused:', v.why, v.code || v.status);
  else if (ok && was && !was.ok) console.log('[forge-openai] working again');
  return v;
}

// the one-line ask: { ok: true } | { ok: false, refused: { code, why, status } } | { ok: false, error } (no clear answer)
async function ask(fetchImpl = fetch) {
  const key = process.env.OPENAI_API_KEY || '';
  if (!key) return { ok: false, refused: { code: 'no_key', why: 'OPENAI_API_KEY is not set on this deploy', status: 0 } };
  let r;
  try {
    r = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, input: 'Reply with the word OK.', max_output_tokens: 16, store: false }), signal: AbortSignal.timeout(ASK_MS)
    });
  } catch (e) { return { ok: false, error: e?.name === 'TimeoutError' ? `OpenAI did not answer in ${ASK_MS / 1000} s` : 'OpenAI could not be reached' }; }
  const data = await r.json().catch(() => null);
  if (r.ok) return { ok: true };
  const refused = accountRefusal(r.status, data);
  return refused ? { ok: false, refused: { ...refused, status: r.status } } : { ok: false, error: `OpenAI answered ${r.status}` };
}

// a check now (one at a time for the whole site; a request that finds another check running keeps the state it has).
// A check with no clear answer keeps the state and its time (checkedAt), so the next one waits CHECK_MS too.
export async function checkOpenAI({ fetchImpl } = {}) {
  let mine = true;
  try { const [got] = await redis([['SET', K.lock, String(Date.now()), 'NX', 'PX', String(ASK_MS + 4000)]]); mine = got === 'OK'; } catch (e) {}
  if (!mine) return openaiState({ fresh: true });
  try {
    const a = await ask(fetchImpl);
    if (a.ok) return await noteOpenAI(true, { by: 'check' });
    if (a.refused) return await noteOpenAI(false, { ...a.refused, by: 'check' });
    console.warn('[forge-openai] check: no clear answer,', a.error);
    const cur = await openaiState({ fresh: true });
    if (cur) {
      const v = { ...cur, checkedAt: Date.now() }; MEM.v = v; MEM.at = Date.now();
      await redis([['SET', K.st, JSON.stringify(v), 'EX', String(KEEP_S)]]).catch(() => {});
      return v;
    }
    return null;
  } finally { redis([['DEL', K.lock]]).catch(() => {}); }
}

// -> { refused, known, state }. mode 'charge' | 'look' | 'admin' (above)
export async function openaiGate({ mode = 'look', fetchImpl } = {}) {
  let s = await openaiState();
  const old = !s || Date.now() - Math.max(s.at || 0, s.checkedAt || 0) > CHECK_MS;
  if (old && (mode === 'charge' || mode === 'admin' || (s && !s.ok))) s = await checkOpenAI({ fetchImpl }) || s;
  return { refused: !!(s && !s.ok), known: !!s, state: s || null };
}
