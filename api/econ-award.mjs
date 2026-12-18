// Rebel points for the signed-in village player, decided here (api/_econ-ledger.mjs), paid by the Rebel Economy.
//   POST { kind:'chest'|'game'|'riddle'|'find', id } -> { ok, paid, held, already, capped, balance, today, cap, owed }
//   or 200 { ok: false, code: 'too_fast', wait, retry: true } (a chest sooner than a Rebel could run there from the
//   last one, or a clear sooner than GAME_MIN_S after its game opened: send it again after wait seconds), or
//   { ok: false, code: 'no_run', retry: false } (a first clear whose game never opened a run: api/econ-run)
// The browser only says what happened (this chest opened, that game cleared); the amount comes from the catalog and
// every one-time award pays once per account. Guests (no ra_econ session) get 401: their points stay practice points.
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf } from './_econ.mjs';
import { award, payOwed, ID, lookup, KEYS } from './_econ-ledger.mjs';
import { chestPaceTake, checkRun, endRun } from './_econ-pace.mjs';
import { redis } from './_econ.mjs';
import { bump } from './_site-stats.mjs';

const KINDS = new Set(['chest', 'game', 'riddle', 'find']);

// RAAP dev only: a player who shares confirmed experiences with their Rebel gets this award written down as it
// happened, once (_raap-universe-events.mjs), under the consent in force just before the claim (read first, checked
// again at the append). Loaded only when a RAAP connection is set; never changes the award or the answer.
const raapDeps = async () => ({ env: process.env, now: () => Math.floor(Date.now() / 1000), redis: (await import('./_raap-universe-http.mjs')).redis });
async function consentBefore(u) {
  try { return await (await import('./_raap-universe-events.mjs')).consentInForce(u, await raapDeps()); }
  catch (e) { console.warn('[econ-award] shared experience consent', e.message); return null; }
}
async function shareExperience(u, kind, id, r, info, consent) {
  try {
    await (await import('./_raap-universe-events.mjs')).recordClaim({ u, kind, id, sourceId: kind === 'find' ? info.ikey.slice('village:find:'.length, -(u.length + 1)) : id,
      village: lookup(kind, id)?.village, units: r.paid || r.held, settled: info.settled, transactionId: info.transactionId, at: Math.floor(info.at / 1000),
      origin: 'OWNER_PLAYED', requestId: null, consent }, await raapDeps());
  } catch (e) { console.warn('[econ-award] shared experience', e.message); }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  try {
    const s = econSessionOf(req);
    if (!s) return res.status(401).json({ ok: false, signedIn: false, error: 'Sign in to keep your Rebel points' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const kind = String(body.kind || ''), id = String(body.id || '');
    if (!KINDS.has(kind) || !ID.test(id)) return res.status(400).json({ ok: false, error: 'Unknown award' });
    if (!(await enforceRateLimit(req, res, `econ-award:${s.u}`, 400, 3600, 'awards'))) return;
    await payOwed(s.u).catch((e) => console.warn('[econ-award] owed', e.message));
    // as fast as playing (_econ-pace.mjs): a chest no sooner than a Rebel could run to it from the account's last one,
    // a first clear no sooner than GAME_MIN_S after its game opened. An award the account already has answers as before.
    let pace = null;
    if (kind === 'chest' || kind === 'game') {
      const [had] = await redis([['SISMEMBER', KEYS.claimed(s.u), `${kind}:${id}`]]);
      if (Number(had?.result) !== 1) {
        if (kind === 'chest') {
          // (Dec 18) checked and taken in one step: claims sent together are taken one at a time
          pace = await chestPaceTake(s.u, id, lookup(kind, id)?.village);
          if (!pace.ok) return res.status(200).json({ ok: false, signedIn: true, kind, id, code: 'too_fast', wait: pace.wait, retry: true });
        } else {
          const run = await checkRun(s.u, id);
          if (!run.ok) return res.status(200).json({ ok: false, signedIn: true, kind, id, code: run.code, wait: run.wait || 0, retry: run.code === 'too_fast' });
        }
      }
    }
    const consent = process.env.RAAP_UNIVERSE_DEV_CONNECTION ? await consentBefore(s.u) : null;
    const info = {};
    let r;
    try { r = await award(s.u, kind, id, info); } catch (e) { if (pace?.restore) await pace.restore(); throw e; }
    if (kind === 'chest' && pace?.restore && !(r.paid || r.held)) await pace.restore();   // nothing paid: the pace goes back
    if (kind === 'game' && (r.paid || r.held || r.already)) await endRun(s.u, id);
    if (r.paid || r.held) await bump(r.paid ? { ['pts:' + kind]: r.paid, ['awards:' + kind]: 1 } : { ['held:' + kind]: r.held }); // (the dashboard)
    if (info.settled && consent) await shareExperience(s.u, kind, id, r, info, consent);
    return res.status(200).json({ ok: true, signedIn: true, kind, id, ...r });
  } catch (e) {
    console.error('[econ-award]', e.message, e.code || '');
    return res.status(e.status || 500).json({ ok: false, signedIn: true, error: e.message || 'The award did not go through', retry: !(e.status >= 400 && e.status < 500) });
  }
}
