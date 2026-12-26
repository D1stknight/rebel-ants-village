// GET /api/app-stats: Universe's numbers to the Rebel Console's Home, every 15 minutes (Vercel cron, production; bearer
// CRON_SECRET), or by an admin, who also sees them. What they mean: api/_app-stats.mjs.
// Only the live site sends: each report replaces the last one, so a preview would put its own test numbers there. On a
// preview an admin gets the numbers back and nothing is sent.
import crypto from 'node:crypto';
import { isAdminRequest } from './_admin-auth.mjs';
import { econCall } from './_econ.mjs';
import { appStats } from './_app-stats.mjs';

const same = (a, b) => { const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x, y); };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  const secret = String(process.env.CRON_SECRET || ''), given = String(req.headers.authorization || '');
  const cron = secret.length >= 12 && same(given, `Bearer ${secret}`);
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!cron && !admin) return res.status(401).json({ ok: false, error: 'Not allowed' });
  try {
    const { env, day, stats } = await appStats();
    if (env !== 'prod') return res.status(200).json({ ok: true, sent: false, note: 'a preview: nothing is sent', day, stats });
    const r = await econCall('/api/internal/app-stats', { stats }), ok = r.ok && r.data?.ok === true;
    (ok ? console.info : console.warn)('[app-stats]', ok ? 'sent' : `refused ${r.status} ${String(r.data?.error || '').slice(0, 60)}`, day, JSON.stringify(stats));
    return res.status(ok ? 200 : 502).json({ ok, sent: ok, status: r.status, day, stats });
  } catch (e) {
    console.warn('[app-stats] not sent:', String(e?.message || e).slice(0, 160));
    return res.status(502).json({ ok: false, error: 'The numbers could not be sent' });
  }
}
