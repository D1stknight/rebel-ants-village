// What Ant-Thony knows about Universe (Nov 1, admin): docs/anthony-universe-guide.txt (tools/gen-anthony-guide.mjs, at
// most 24,000 characters), deployed with this function, sent to the Rebel Economy with this app's key (POST
// /api/anthony/knowledge { text }). The economy keeps it per app key, so the dev preview (Preview key) and
// rebeluniverse.io (Production key) each send their own. Since Dec 17 each site sends it by itself after an update
// (api/_anthony-guide.mjs: before Ant-Thony answers, and when this card reads); Send sends it again by hand.
//   GET                    -> { ok, guide: { chars, sha }, stored: { chars, at } | null, sent: { sha, chars, at, auto? } | null, current, auto }
//   POST { action:'send' } -> { ok, chars, at }
//   POST { action:'creator' } -> his dad = the Universe account signed in in this browser; { action:'creator-clear' }
import { isAdminRequest } from './_admin-auth.mjs';
import { econCall } from './_econ.mjs';
import { creator, setCreator } from './_anthony.mjs';
import { econSessionOf, isNameSession } from './_econ.mjs';
import { guide, readSent, sendGuide, ensureGuide } from './_anthony-guide.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdminRequest(req)) return res.status(401).json({ ok: false, error: 'Admin only' });
  let g;
  try { g = await guide(); } catch (e) { return res.status(500).json({ ok: false, error: 'The guide file is not in this deploy' }); }
  try {
    const b = req.method === 'POST' ? (typeof req.body === 'object' && req.body ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })()) : {};
    // his dad: the Universe account signed in in this browser (Discord or a name), or none
    if (req.method === 'POST' && b.action === 'creator') {
      const se = econSessionOf(req);
      if (!se) return res.status(400).json({ ok: false, error: 'Sign in to Universe in this browser first (Discord or your name), then press it again.' });
      const v = { u: String(se.u), d: isNameSession(se) ? null : String(se.d), name: String(se.n || se.un || '').slice(0, 64), kind: isNameSession(se) ? 'name' : 'discord', at: new Date().toISOString() };
      await setCreator(v);
      return res.status(200).json({ ok: true, creator: { name: v.name, kind: v.kind, at: v.at } });
    }
    if (req.method === 'POST' && b.action === 'creator-clear') { await setCreator(null); return res.status(200).json({ ok: true, creator: null }); }
    if (req.method === 'POST') {
      const s = await sendGuide();
      if (!s.ok) return res.status(s.status).json({ ok: false, error: s.error });
      return res.status(200).json(s);
    }
    if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET or POST' });
    // sent by itself: this deploy's guide goes first when this site last sent another one
    const auto = await ensureGuide();
    const read = () => econCall('/api/anthony/knowledge', null, 'GET', 10000).catch((e) => ({ ok: false, status: e.status || 502, data: {} }));
    let r = await read();
    // the economy's copy is not this deploy's (cleared, or another site's key sent it): send again, once
    if (r.ok && r.data?.ok && auto.state === 'current' && Number(r.data.chars || 0) !== g.chars) {
      const again = await ensureGuide({ force: true });
      if (again.state === 'sent') { auto.state = 'resent'; r = await read(); }
    }
    const s = await readSent().catch(() => null);
    const stored = r.ok && r.data?.ok ? { chars: r.data.chars || 0, at: r.data.at || null, app: r.data.app || null } : null;
    const dad = await creator(true).catch(() => null);
    return res.status(200).json({ ok: true, guide: { chars: g.chars, sha: g.sha }, stored, storedError: stored ? null : (r.data?.error || `economy ${r.status}`), sent: s, current: !!(s && g.shas.includes(s.sha) && stored && stored.chars === g.chars),
      auto: { state: auto.state, ...(auto.error ? { error: auto.error } : {}) }, creator: dad ? { name: dad.name, kind: dad.kind, at: dad.at } : null });
  } catch (e) { return res.status(e.status || 500).json({ ok: false, error: e.message }); }
}
