// Admin Hub "Help a player" (admins; this site's players only).
//   GET ?q=<part of a name>  -> { ok, players [{ u, n, at }] } (20 newest that match; no q = the 20 newest)
//   GET ?u=<account>         -> { ok, player { u, n, at, now, helped, waiting }, story { main, side, done, chests, secrets, finds, badges, games, points } | null }
//   POST { u, q, step }      -> leaves help: the player's own game finishes that step the next time it talks to the server (a minute or so while they play,
//                               else as they come back), only if they are still on it. { u, cancel: true } takes it back.
import { isAdminRequest } from './_admin-auth.mjs';
import { redis } from './_econ.mjs';
import { SITE, WHO, HELP } from './_players.mjs';
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } }, len = (a) => (Array.isArray(a) ? a.length : 0);
const ACCOUNT = /^[A-Za-z0-9_:-]{1,80}$/, ID = /^[a-z0-9-]{1,80}$/i;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdminRequest(req)) return res.status(401).json({ ok: false, error: 'Admin only' });
  try {
    if (req.method === 'GET' && !req.query?.u) {
      const q = String(req.query?.q || '').trim().toLowerCase().slice(0, 60), [r] = await redis([['HGETALL', WHO]]), f = r?.result || [], out = [];
      for (let i = 0; i < f.length; i += 2) { const d = parse(f[i + 1]); if (d && (!q || `${d.n} ${d.un || ''} ${f[i]}`.toLowerCase().includes(q))) out.push({ u: f[i], n: d.n, at: d.at }); }
      return res.status(200).json({ ok: true, total: f.length / 2, players: out.sort((a, b) => b.at - a.at).slice(0, 20) });
    }
    const b = req.method === 'POST' ? (typeof req.body === 'string' ? parse(req.body) : req.body) || {} : null, u = String((b || req.query).u || '');
    if (!ACCOUNT.test(u)) return res.status(400).json({ ok: false, error: 'Which player?' });
    if (req.method === 'POST') {
      if (b.cancel) { await redis([['HDEL', HELP, u]]); return res.status(200).json({ ok: true, waiting: null }); }
      if (!ID.test(String(b.q || '')) || !ID.test(String(b.step || ''))) return res.status(400).json({ ok: false, error: 'Which step?' });
      const [w] = await redis([['HEXISTS', WHO, u]]); if (!Number(w?.result)) return res.status(404).json({ ok: false, error: 'That player is not on the list' });
      const help = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), q: String(b.q), step: String(b.step), at: Date.now() };
      await redis([['HSET', HELP, u, JSON.stringify(help)]]); return res.status(200).json({ ok: true, waiting: help });
    }
    if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET or POST' });
    const [w, h, st] = await redis([['HGET', WHO, u], ['HGET', HELP, u], ['GET', `story:v1:${SITE}:${u}`]]), who = parse(w?.result || 'null');
    if (!who) return res.status(404).json({ ok: false, error: 'That player is not on the list' });
    const k = parse(st?.result || 'null')?.keys, p = k && parse(k['rebelAntsProgression:v1'] || '{}'), chain = k && parse(k['rebelAntsTutorialQuestChain:v1'] || '{}'), side = k && parse(k['rebelAntsSideQuests:v1'] || '{}');
    const games = Object.values(p?.games || {});
    return res.status(200).json({ ok: true, player: { u, ...who, waiting: parse(h?.result || 'null') }, story: k ? {
      main: chain?.questId ? { q: chain.questId, step: chain.step, finished: chain.completed === true } : null, side: Object.entries(side?.active || {}).map(([q, s]) => ({ q, step: s?.step })), done: len(chain?.completedQuestIds) + len(side?.done),
      chests: len(p?.chestsOpened), secrets: len(p?.secretsFound), finds: len(p?.collectiblesFound), badges: len(p?.badges), badgeNames: (p?.badges || []).slice(-60), games: { played: games.length, cleared: games.filter((g) => g?.cleared).length }, villages: p?.villagesVisited || [] } : null });
  } catch (e) { console.error('[player-help]', e.message); return res.status(e.status || 500).json({ ok: false, error: e.message || 'It did not work' }); }
}
