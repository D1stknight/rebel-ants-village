// GET /api/admin-meshy[?fresh=1] -> { ok, balance, at, perSculpt } | { ok: false, error }   (admins only)
// The Meshy credits left, for the NPC Forge's header (Dec 25; Miguel: "are you able to add how many meshy points we have left
// live?"). The same reading as the Admin Hub's Services page (api/_forge-rest.mjs: Meshy is asked about once a minute);
// fresh=1 asks Meshy now (after a sculpt, or a tap on the number). Reading costs no credits.
import { isAdminRequest } from './_admin-auth.mjs';
import { meshyBalance, MESHY_PER_VERSION } from './_forge-rest.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!admin) return res.status(401).json({ ok: false, error: 'Admin login required' });
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  const fresh = new URL(req.url, 'http://x').searchParams.get('fresh') === '1';
  const b = await meshyBalance({ fresh });
  return res.status(200).json(b.ok ? { ok: true, balance: b.balance, at: b.at, perSculpt: MESHY_PER_VERSION } : { ok: false, error: b.error || 'Could not read the credits' });
}
