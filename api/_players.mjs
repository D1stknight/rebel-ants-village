// Who plays (Dec 26, the Admin Hub's Help a player): each signed-in player's name, when they last played and where they are
// in the story, noted with their story saves (api/story-save.mjs), and the help an admin left for them. One hash a site.
import { redis } from './_econ.mjs';
export const SITE = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
export const WHO = `players:v1:${SITE}`, HELP = `players:v1:${SITE}:help`;
const t = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const id = (v) => (/^[a-z0-9-]{1,80}$/i.test(String(v || '')) ? String(v) : null);
const at = (v) => (v && id(v.q) ? { q: id(v.q), title: t(v.title, 90), step: id(v.step), text: t(v.text, 200) } : null);
// { village, main { q, title, step, text }, side [the same, 12 at most] } as the page says it (shown as text, never trusted for more)
export const cleanNow = (n) => (n && typeof n === 'object' ? { village: id(n.village), main: at(n.main), side: (Array.isArray(n.side) ? n.side : []).slice(0, 12).map(at).filter(Boolean) } : null);
// notes the visit and hands back the help waiting for this player ({ id, q, step }); never fails a story save
export async function seen(s, { now, helped } = {}) {
  try {
    const [was, h] = await redis([['HGET', WHO, s.u], ['HGET', HELP, s.u]]);
    let old = {}, help = null; try { old = JSON.parse(was?.result || '{}') || {}; } catch (e) { old = {}; } try { help = JSON.parse(h?.result || 'null'); } catch (e) { help = null; }
    const doc = { n: t(s.n || s.un, 60) || old.n || 'Player', un: t(s.un, 60), at: Date.now(), now: cleanNow(now) || old.now || null, ...(old.helped ? { helped: old.helped } : {}) };
    const out = [['HSET', WHO, s.u, '']];
    if (help && helped && help.id === String(helped)) { doc.helped = { q: help.q, step: help.step, at: Date.now() }; out.push(['HDEL', HELP, s.u]); help = null; }
    out[0][3] = JSON.stringify(doc); await redis(out); return help;
  } catch (e) { console.warn('[players]', e.message); return null; }
}
