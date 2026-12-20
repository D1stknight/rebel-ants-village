// GET  /api/sherwood-door            (admin) -> { ok, site, open, at, days: [{ day, rebels, tries, top: [[n, tries], ...] }] }
// POST /api/sherwood-door { open }   (admin) -> the same
// The Admin Hub's Sherwood door page (admin.html #sherwood): open or close the door from the Sherwood forest into
// Universe (api/_sherwood.mjs doorState). Closed: only admins go in. Each site keeps its own; a change reaches every
// function within 15 seconds. The days list the Rebels turned away by the closed door (no accounts or wallets).
import { isAdminRequest } from './_admin-auth.mjs';
import { redis } from './_econ.mjs';
import { DOOR_SITE, DOOR_TRIES, doorState, setDoor } from './_sherwood.mjs';

const DAYS = 7;
async function view() {
  const d = await doorState(true), days = [];
  for (let i = 0; i < DAYS; i++) days.push(new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10));
  let rows = [];
  try { rows = await redis(days.map(day => ['HGETALL', DOOR_TRIES(day)])); } catch (e) { rows = []; }
  const list = days.map((day, i) => {
    const flat = Array.isArray(rows[i]?.result) ? rows[i].result : [], pairs = [];
    for (let k = 0; k + 1 < flat.length; k += 2) { const n = Number(flat[k]), c = Number(flat[k + 1]); if (n >= 1 && n <= 3333 && c > 0) pairs.push([n, c]); }
    pairs.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return { day, rebels: pairs.length, tries: pairs.reduce((t, p) => t + p[1], 0), top: pairs.slice(0, 40) };
  });
  return { ok: true, site: DOOR_SITE, open: d.open, at: d.at, days: list };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!admin) return res.status(401).json({ ok: false, error: 'Admin login required' });
  try {
    if (req.method === 'GET') return res.status(200).json(await view());
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
    if (!b || typeof b.open !== 'boolean') return res.status(400).json({ ok: false, error: 'Say open: true or false' });
    await setDoor(b.open);
    console.info('[sherwood-door]', JSON.stringify({ open: b.open }));
    return res.status(200).json(await view());
  } catch (e) {
    return res.status(503).json({ ok: false, error: e?.message || 'The door setting could not be saved' });
  }
}
