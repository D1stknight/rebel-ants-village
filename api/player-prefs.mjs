// A signed-in player's own settings that follow the account to every device and to both sites (Dec 16, Miguel: "Skipping
// the teaching should also be in forge. I keep having myself to go through it every time"): forgeTipsOff = the Forge's
// tip bubbles stay off (assets/forge-tour.js: "Skip the tips" / "Turn off tips").
//   GET                           -> { ok, signedIn, prefs: { forgeTipsOff } }   (guests: signedIn false, prefs {})
//   POST { forgeTipsOff: bool }   -> { ok, prefs }                               (signed in only, else 401)
// Signed in = the ra_econ session (api/_econ.mjs). Redis econ:v1:prefs:<economy account>, a hash kept 400 days; production
// and the previews share it, like the rest of econ:v1 (the same accounts).
import { enforceRateLimit } from './_guard.mjs';
import { econSessionOf, redis } from './_econ.mjs';

const TTL = 400 * 86400;
const keyOf = (u) => `econ:v1:prefs:${u}`;

async function readPrefs(u) {
  const [h] = await redis([['HGETALL', keyOf(u)]]);
  const arr = Array.isArray(h?.result) ? h.result : [], o = {};
  for (let i = 0; i + 1 < arr.length; i += 2) o[arr[i]] = arr[i + 1];
  return { forgeTipsOff: o.forgeTipsOff === '1' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const s = econSessionOf(req);
    if (req.method === 'GET') {
      if (!s) return res.status(200).json({ ok: true, signedIn: false, prefs: {} });
      if (!(await enforceRateLimit(req, res, `prefs-get:${s.u}`, 600, 3600, 'settings reads'))) return;
      return res.status(200).json({ ok: true, signedIn: true, prefs: await readPrefs(s.u) });
    }
    if (req.method === 'POST') {
      if (!s) return res.status(401).json({ ok: false, error: 'Sign in to keep settings on your account.' });
      if (!(await enforceRateLimit(req, res, `prefs-set:${s.u}`, 120, 3600, 'settings changes'))) return;
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch (e) { body = null; } }
      if (!body || typeof body.forgeTipsOff !== 'boolean') return res.status(400).json({ ok: false, error: 'forgeTipsOff must be true or false' });
      await redis([['HSET', keyOf(s.u), 'forgeTipsOff', body.forgeTipsOff ? '1' : '0'], ['EXPIRE', keyOf(s.u), TTL]]);
      return res.status(200).json({ ok: true, prefs: { forgeTipsOff: body.forgeTipsOff } });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (e) {
    return res.status(e.status && e.status < 600 ? e.status : 500).json({ ok: false, error: e.status ? e.message : 'Settings are not available right now' });
  }
}
