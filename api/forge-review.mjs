// The Admin Hub's Forges page (Dec 23, admin.html #forges): every Rebel (or Chumpz, Saint, ...) forged in the Rebel Forge,
// the one forged last first, with what its holder got, so an admin can spot the ones that came out wrong.
//   GET  ?page=N -> { ok, site, total, page, pages, rebels: [{ col, tok, at, thumb, nft, holder (a wallet made one its
//        character), public, review, redo, forges: [{ at, session, paid: { status, amount, wallet } | null, redo, art: { front, back },
//        versions: [{ id, at, status, glb, rig, thumb, rigStatus, qa, active }] }] }] }   newest forge and version first
//   POST { action: 'mark', col, tok, mark: 'good' | 'redo' | null, note } a mark is for what is there now: a newer forge asks again
//   POST { action: 'grant', col, tok, note }  a free redo for the wallet that owns it now (api/_forge-redo.mjs)
//   POST { action: 'cancel', col, tok }       takes back one not started yet
// Forge records are shared by the live site and the previews, so both admins show the same list. Nothing here deletes.
import { isAdminRequest } from './_admin-auth.mjs';
import { redis, ownerOf, TOKEN_ID } from './_wallet.mjs';
import { OWN_STORE_RE } from './_guard.mjs';
import { grantRedo, cancelRedo, redoState, NOTE_MAX } from './_forge-redo.mjs';

const PER_PAGE = 24, KEEP_MS = 20e3, DAY = 86400e3;
const LIST = 'forge:3d-builds:v1:', ACTIVE = 'forge:active-character:v1:', REVIEW = 'forge:review:v1';
const NO_NFT = new Set(['npc', 'universe', 'book_cast']);                // Universe's own characters: made by admins, no holder
const COL = /^[a-z0-9_]{1,60}$/;
const own = new RegExp('^' + OWN_STORE_RE);
const pic = (u) => (typeof u === 'string' && own.test(u) ? u : null);
const json = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const site = () => (process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev');

async function scan(match) {
  const keys = []; let cursor = '0', n = 0;
  do {
    const [r] = await redis([['SCAN', cursor, 'MATCH', match, 'COUNT', '500']]), [c, ks] = r?.result || ['0', []];
    cursor = String(c); keys.push(...(ks || []));
  } while (cursor !== '0' && ++n < 400);
  return [...new Set(keys)];
}
async function many(cmds, size) {
  const parts = []; for (let i = 0; i < cmds.length; i += size) parts.push(cmds.slice(i, i + size));
  const out = []; for (let i = 0; i < parts.length; i += 4) out.push(...(await Promise.all(parts.slice(i, i + 4).map((p) => redis(p)))).flat());
  return out.map((r) => r?.result ?? null);
}
const idTime = (id) => Number(/^build_(\d{12,14})/.exec(String(id))?.[1]) || 0;

// every Rebel with a build (its build ids, newest first) and the characters in play; kept a few seconds, so the page's
// calls for each part don't scan again
let MEM = null;
async function index(fresh) {
  if (!fresh && MEM && Date.now() - MEM.t < KEEP_MS) return MEM;
  const [lists, chars] = await Promise.all([scan(LIST + '*'), scan(ACTIVE + '*')]);
  const keys = lists.map((k) => { const m = k.slice(LIST.length).split(':'); return { k, col: m[0], tok: m.slice(1).join(':') }; }).filter((x) => COL.test(x.col) && !NO_NFT.has(x.col) && TOKEN_ID.test(x.tok));
  const ids = await many(keys.map((x) => ['LRANGE', x.k, '0', '24']), 200);
  const rebels = keys.map((x, i) => ({ col: x.col, tok: x.tok, ids: ids[i] || [], at: Math.max(0, ...(ids[i] || []).map(idTime)) })).filter((x) => x.ids.length).sort((a, b) => b.at - a.at);
  const active = new Map(), recs = await many(chars.map((k) => ['GET', k]), 100);
  chars.forEach((k, i) => {
    const a = json(recs[i]); if (!a?.activeForgeBuildId) return;
    const e = active.get(a.activeForgeBuildId) || { holder: false, public: false };
    if (k.startsWith(ACTIVE + 'local_testing_wallet:')) e.public = true; else e.holder = true;
    active.set(a.activeForgeBuildId, e);
  });
  return (MEM = { t: Date.now(), rebels, active });
}

function versionOf(b, id, active) {
  const o = b.output || {}, fr = b.forgeRig || {}, a = active.get(id);
  return { id, at: Date.parse(b.createdAt || '') || idTime(id), status: String(b.status || ''), glb: pic(o.rebelGlbUrl || o.glbUrl), rig: pic(o.forgeRigGlbUrl), thumb: pic(o.forgeRigThumbUrl),
    rigStatus: fr.status || null, qa: fr.qa?.verdict || null, active: a ? (a.holder ? 'holder' : 'public') : null };
}
async function rebelRows(part, active) {
  const builds = await many(part.flatMap((r) => r.ids.map((id) => ['GET', `forge:3d-build:v1:${id}`])), 40);
  const lists = await many(part.map((r) => ['LRANGE', `forge:charge:v1:rebel:${r.col}:${r.tok}`, '0', '19']), 200);
  const cids = lists.flatMap((l) => l || []);
  const crec = await many(cids.flatMap((id) => [['GET', `forge:charge:v1:rec:${id}`], ['GET', `forge:charge:v1:st:${id}`]]), 100);
  const charge = new Map(cids.map((id, i) => [id, { ...(json(crec[2 * i]) || {}), status: crec[2 * i + 1] }]));
  const marks = part.length ? await many([['HMGET', REVIEW, ...part.map((r) => `${r.col}:${r.tok}`)]], 1) : [[]];
  const redos = await Promise.all(part.map((r) => redoState(r.col, r.tok).catch(() => null)));
  let n = 0;
  return part.map((r, i) => {
    const forges = new Map();
    for (const id of r.ids) {
      const b = json(builds[n++]); if (!b) continue;
      const session = String(b.sourceConceptId || '').replace(/_prod.*$/, '') || id;           // a forge's rounds share their session
      if (!forges.has(session)) forges.set(session, { session, art: { front: pic(b.sourceImage?.imageUrl), back: pic(b.sourceImage?.backImageUrl) }, versions: [] });
      forges.get(session).versions.push(versionOf(b, id, active));
    }
    const pays = (lists[i] || []).map((id) => charge.get(id)).filter((c) => c?.startedAt);
    const fs = [...forges.values()].map((f) => {
      f.versions.sort((a, b) => b.at - a.at); f.at = f.versions[0].at;
      const first = f.versions[f.versions.length - 1].at;
      const p = pays.find((c) => first >= c.startedAt - 5e3 && first <= c.startedAt + DAY);
      f.paid = p ? { status: p.status, amount: p.amount || 0, wallet: p.wallet || null } : null;
      f.redo = !f.paid && !!redos[i]?.openAt && first >= redos[i].openAt - 5e3 && first <= redos[i].openAt + DAY;
      return f;
    }).sort((a, b) => b.at - a.at);
    const all = fs.flatMap((f) => f.versions), shown = all.find((v) => v.active === 'holder') || all.find((v) => v.rig) || all[0] || null;
    const m = json(marks[0]?.[i]), newest = all.reduce((t, v) => Math.max(t, v.at), 0);
    return { col: r.col, tok: r.tok, at: newest || r.at, shown: shown?.id || null, thumb: shown?.thumb || fs[0]?.art.front || null, holder: all.some((v) => v.active === 'holder'), public: all.some((v) => v.active === 'public'),
      review: m ? { mark: m.mark, note: m.note || '', at: m.at, old: newest > (m.newest || 0) } : null, redo: redos[i], forges: fs };
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!admin) return res.status(401).json({ ok: false, error: 'Admin login required' });
  try {
    if (req.method === 'GET') {
      const page = Math.max(0, Math.min(1e4, parseInt(req.query?.page || '0', 10) || 0)), ix = await index(page === 0);
      const rows = await rebelRows(ix.rebels.slice(page * PER_PAGE, (page + 1) * PER_PAGE), ix.active);
      return res.status(200).json({ ok: true, site: site(), total: ix.rebels.length, page, pages: Math.ceil(ix.rebels.length / PER_PAGE), rebels: rows });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
    let b = req.body; if (typeof b === 'string') b = json(b); b = b || {};
    const col = String(b.col || ''), tok = String(b.tok || ''), note = String(b.note || '').trim();
    if (!COL.test(col) || !TOKEN_ID.test(tok) || NO_NFT.has(col)) return res.status(400).json({ ok: false, error: 'Which forge?' });
    if (note.length > NOTE_MAX) return res.status(400).json({ ok: false, error: `Keep the note under ${NOTE_MAX} characters` });
    const [l] = await redis([['LRANGE', `${LIST}${col}:${tok}`, '0', '24']]), newest = Math.max(0, ...(l?.result || []).map(idTime));
    if (!newest) return res.status(404).json({ ok: false, error: 'Nothing was forged for it yet' });
    const field = `${col}:${tok}`;
    // (the records' createdAt can sit a moment after the id's time: a second of slack, versions of a set are seconds apart)
    const setMark = (mark) => redis([['HSET', REVIEW, field, JSON.stringify({ mark, note, at: Date.now(), newest: newest + 1000 })]]);
    if (b.action === 'mark') {
      if (b.mark === null) await redis([['HDEL', REVIEW, field]]);
      else if (b.mark === 'good' || b.mark === 'redo') await setMark(b.mark);
      else return res.status(400).json({ ok: false, error: 'Mark it good or redo' });
    } else if (b.action === 'grant') {
      const owner = await ownerOf(col, tok).catch(() => null);
      if (!owner) return res.status(502).json({ ok: false, error: 'Could not read who holds it on the chain. Try again.' });
      const g = await grantRedo({ col, tok, owner, note });
      if (!g.ok) return res.status(409).json({ ok: false, error: g.code === 'already' ? 'This holder already has a free redo waiting' : 'Try again', code: g.code });
      await setMark('redo');
      console.info('[forge-review] free redo given', field);
    } else if (b.action === 'cancel') {
      const c = await cancelRedo(col, tok);
      if (!c.ok) return res.status(409).json({ ok: false, error: c.code === 'open' ? 'The holder has already started it' : 'There is no free redo waiting', code: c.code });
      console.info('[forge-review] free redo taken back', field);
    } else return res.status(400).json({ ok: false, error: 'Unknown action' });
    const ix = await index(false), r = ix.rebels.find((x) => x.col === col && x.tok === tok) || { col, tok, ids: l.result, at: newest };
    return res.status(200).json({ ok: true, rebel: (await rebelRows([r], ix.active))[0] });
  } catch (e) {
    console.warn('[forge-review]', e?.message);
    return res.status(503).json({ ok: false, error: 'The Forge records did not answer. Try again.' });
  }
}
