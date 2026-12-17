// A game opened by the signed-in Universe player (village.html startMiniGame): its first clear pays only once the game
// has been open GAME_MIN_S (api/econ-award, _econ-pace.mjs). POST { game } -> { ok }. Guests: 401 (they earn practice
// points on the device). Games the catalog doesn't pay (no first-clear points) answer ok without a run.
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf } from './_econ.mjs';
import { ID, lookup } from './_econ-ledger.mjs';
import { startRun } from './_econ-pace.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  try {
    const s = econSessionOf(req);
    if (!s) return res.status(401).json({ ok: false, signedIn: false });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const game = String(body.game || '');
    if (!ID.test(game)) return res.status(400).json({ ok: false, error: 'Unknown game' });
    if (!lookup('game', game)) return res.status(200).json({ ok: true, run: false });
    if (!(await enforceRateLimit(req, res, `econ-run:${s.u}`, 600, 3600, 'game starts'))) return;
    await startRun(s.u, game);
    return res.status(200).json({ ok: true, run: true });
  } catch (e) {
    console.error('[econ-run]', e.message);
    return res.status(500).json({ ok: false, error: 'The game start did not reach the server' });
  }
}
