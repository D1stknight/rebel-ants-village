// The Sherwood portal's door (rebeluniverse.io/?sherwood=N): can the signed-in player play Sherwood Rebel N now?
// GET ?n=<Rebel number> -> { ok, code, n, rigUrl?, special? }
//   code: ok | bad | signin | sealed (still in its pack) | not_yours | locked (3D not unlocked for this holder)
//         | making (the 3D is still being made) | unavailable (the chain, the Colony or the Rebel Economy did not answer)
// The rig link only to a player who passes every check, as the Colony gave it just now (their rule); never stored.
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf } from './_econ.mjs';
import { rebelNumber, sherwoodCheck } from './_sherwood.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  if (!(await enforceRateLimit(req, res, 'sherwood-check', 60, 600, 'checks'))) return;
  const n = rebelNumber(req.query?.n), s = econSessionOf(req);
  const r = await sherwoodCheck(s?.u || null, n);
  // One line per check in the runtime logs (the Rebel number, the answer and which side gave it; no account or wallet).
  const line = JSON.stringify({ n: n || null, code: r.code, why: r.why || null, signedIn: !!s?.u });
  if (r.code === 'unavailable') console.warn('[sherwood-check] unavailable', line); else console.info('[sherwood-check]', line);
  const out = { ok: r.ok, code: r.code, n: n || null };
  if (r.ok) { out.rigUrl = r.rigUrl; out.special = !!r.special; }
  return res.status(200).json(out);
}
