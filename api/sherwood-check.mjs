// The Sherwood portal's door (rebeluniverse.io/?sherwood=N): can the signed-in player play Sherwood Rebel N now?
// GET ?n=<Rebel number> -> { ok, code, n, rigUrl?, movesUrl?, special?, door? }
//   code: ok | bad | closed (the door is closed: admins only, Admin Hub > Sherwood door) | signin | sealed (still in its
//         pack) | not_yours | locked (3D not unlocked for this holder) | making (the 3D is still being made)
//         | unavailable (the chain, the Colony or the Rebel Economy did not answer)
//   door: 'closed' when an admin is let in while the door is closed (the lobby says so)
// The rig link and its moves pack's only to a player who passes every check, as the Colony gave it just now (their rule); never stored.
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf } from './_econ.mjs';
import { isAdminRequest } from './_admin-auth.mjs';
import { mayVisit } from './_sherwood-pass.mjs';
import { rebelNumber, sherwoodCheck, doorState, noteDoorTry } from './_sherwood.mjs';
import { bump } from './_site-stats.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  if (!(await enforceRateLimit(req, res, 'sherwood-check', 60, 600, 'checks'))) return;
  const n = rebelNumber(req.query?.n), s = econSessionOf(req);
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  // ?pass=1: may this player walk into Sherwood as any character? (Miguel, Dec 25: only himself; everyone else comes as their own Sherwood Rebel)
  if (req.query?.pass) return res.status(200).json({ ok: true, pass: admin || await mayVisit(s) });
  const r = await sherwoodCheck(s?.u || null, n, { admin });
  if (r.code === 'closed') await noteDoorTry(n);
  if (r.ok && s?.u && req.query?.door) await bump({}, { nftdoor: 'u:' + s.u }); // (walked in from the NFT's door: the Rebel Console's numbers)
  // One line per check in the runtime logs (the Rebel number, the answer and which side gave it; no account or wallet).
  const line = JSON.stringify({ n: n || null, code: r.code, why: r.why || null, signedIn: !!s?.u, admin });
  if (r.code === 'unavailable') console.warn('[sherwood-check] unavailable', line); else console.info('[sherwood-check]', line);
  const out = { ok: r.ok, code: r.code, n: n || null };
  if (r.ok) { out.rigUrl = r.rigUrl; if (r.movesUrl) out.movesUrl = r.movesUrl; out.special = !!r.special; }
  if (admin && n && !(await doorState()).open) out.door = 'closed';
  return res.status(200).json(out);
}
