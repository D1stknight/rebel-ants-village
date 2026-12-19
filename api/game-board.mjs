// Shared leaderboards for the village mini-games: the top 10 of every game, one entry per wallet (its best).
//   GET  ?game=<id>&kind=s|t                          -> { ok, game, kind, top: [{ rank, name, tag, value, at, you }], you, signedIn }
//   POST { action:'start', game }                      -> { ok, run }: the game opened (village.html runMiniGameInstance)
//   POST { game, kind, value, rebel: { col, id } }     -> the same as GET, after keeping this wallet's best (needs a wallet session)
//   POST { action:'admin-list' }                       -> every board's top 10 with full wallets, the refused posts, the blocked wallets (admin)
//   POST { action:'remove', game, kind, wallet }       -> drops one entry (admin)
//   POST { action:'block' | 'unblock', wallet, purge } -> a wallet that may not post (purge: off every board too) (admin)
// kind 's' = points (higher is better), 't' = seconds of a time trial (lower is better). Posting needs the wallet sign-in
// (the ra_wallet cookie): guests see the boards but don't post. The name shown is the Rebel's ("Rebel #262") when the
// signed-in wallet holds it (owner or delegate), else just "Rebel"; the tag is the wallet, shortened. Boards are kept per
// deploy (production / previews), so scores from dev tests never show on the live site.
// Dec 19 (a score was whatever the browser sent): a post needs a run of that game the server saw open (POST start, kept
// RUN_TTL_S; one post a run, at least MIN_S after it opened), the game's own board kind, and a value the game can give
// (api/_board-limits.mjs: at most its highest score, a time trial at least its fastest time and no longer than the run has
// been open). Refused posts are kept for the Admin Hub's Leaderboards page, where a wallet can also be blocked.
import { enforceRateLimit } from './_guard.mjs';
import { isAdminRequest } from './_admin-auth.mjs';
import { walletOf, holderOf, redis, isAddr } from './_wallet.mjs';
import { econSessionOf } from './_econ.mjs';
import { BOARD_LIMITS } from './_board-limits.mjs';

const ENV = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
const P = `games:board:v1:${ENV}`;
const GAME = /^[a-z0-9][a-z0-9-]{1,63}$/;
const COL = /^[a-z0-9_]{2,40}$/;
const MAX_BOARDS = 800;                     // the game list is ~160; this only stops junk ids from making keys forever
const LABEL = { battle_for_colony: 'Rebel', chumpz: 'Chumpz', saints: 'Saint' };
const short = (a) => (isAddr(a) ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
export const RUN_TTL_S = 4 * 3600;          // a run kept this long (the Grand Relay crosses every village before it posts)
export const RUN_KEEP = 8;                  // the newest open runs a wallet keeps (one a game)
export const MIN_S = 3;                     // a post this soon after its run opened is refused
const SLACK_S = 2;                          // a time trial may read this much longer than the run has been open
const REFUSED_KEEP = 200;
const K = {
  run: (w) => `${P}:run:${w}`, blocked: `${P}:blocked`, refused: `${P}:refused`, index: `${P}:index`,
  board: (kind, game) => `${P}:${kind}:${game}`, who: (kind, game) => `${P}:who:${kind}:${game}`
};

function valueOf(kind, v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (kind === 's') return n >= 0 && n <= 1e7 ? Math.round(n) : null;
  return n >= 0.5 && n <= 36000 ? Math.round(n * 10) / 10 : null;           // seconds, to the tenth
}

// Universe's board badges (top 10, top 3, #1): the best place this wallet reached on a board, kept under the Rebel
// Economy account signed in beside it (games:board:v1:<env>:rank:<account> { '<kind>:<game>': place }), so the badge
// sender can check a board badge against what the board itself said (api/_universe-badge-send.mjs)
export const rankKey = (u) => `${P}:rank:${u}`;
async function noteRank(req, game, kind, out) {
  const r = out?.you?.rank;
  if (!(r >= 1 && r <= 10)) return;
  let s = null; try { s = econSessionOf(req); } catch (e) { s = null; }
  if (!s?.u) return;
  const k = rankKey(s.u), f = `${kind}:${game}`;
  try {
    const [old] = await redis([['HGET', k, f]]);
    if (old?.result != null && Number(old.result) <= r) return;
    await redis([['HSET', k, f, String(r)], ['EXPIRE', k, String(60 * 60 * 24 * 400)]]);
  } catch (e) {}
}

async function board(game, kind, wallet) {
  const z = K.board(kind, game), who = K.who(kind, game);
  const [top, mine, myScore] = await redis([
    [kind === 's' ? 'ZREVRANGE' : 'ZRANGE', z, '0', '9', 'WITHSCORES'],
    wallet ? [kind === 's' ? 'ZREVRANK' : 'ZRANK', z, wallet] : ['PING'],
    wallet ? ['ZSCORE', z, wallet] : ['PING']
  ]);
  const flat = Array.isArray(top?.result) ? top.result : [];
  const rows = [];
  for (let i = 0; i + 1 < flat.length; i += 2) rows.push({ wallet: String(flat[i]), value: Number(flat[i + 1]) });
  const info = rows.length ? (await redis([['HMGET', who, ...rows.map((r) => r.wallet)]]))[0]?.result || [] : [];
  const out = rows.map((r, i) => {
    let d = {}; try { d = JSON.parse(info[i] || '{}') || {}; } catch (e) {}
    return { rank: i + 1, name: String(d.n || 'Rebel'), tag: short(r.wallet), value: r.value, at: d.at || null, you: !!wallet && r.wallet === wallet };
  });
  const rank = Number.isInteger(mine?.result) ? mine.result + 1 : null;
  return { ok: true, game, kind, top: out, you: wallet && rank ? { rank, value: Number(myScore?.result) } : null, signedIn: !!wallet };
}

// ---- runs: the games a wallet has open (the newest RUN_KEEP, one a game) ----
async function runsOf(w) {
  const [g] = await redis([['GET', K.run(w)]]);
  let a = []; try { a = JSON.parse(g?.result || '[]'); } catch (e) { a = []; }
  const now = Date.now();
  return (Array.isArray(a) ? a : []).filter((r) => r && typeof r.g === 'string' && Number.isFinite(r.t) && now - r.t < RUN_TTL_S * 1000);
}
const saveRuns = (w, list) => redis([list.length ? ['SET', K.run(w), JSON.stringify(list.slice(-RUN_KEEP)), 'EX', String(RUN_TTL_S)] : ['DEL', K.run(w)]]);
// an open run of the game keeps its start (Play again; the Grand Relay opens again on its last page to show the total)
export async function startRun(w, game) {
  const list = await runsOf(w), open = list.find((r) => r.g === game);
  if (open) return open.t;
  const t = Date.now();
  await saveRuns(w, [...list, { g: game, t }]);
  return t;
}
async function refuse(res, status, code, error, note) {
  try {
    console.warn('[game-board] refused', JSON.stringify({ code, ...note, w: short(note.w) }));
    await redis([['LPUSH', K.refused, JSON.stringify({ code, at: new Date().toISOString(), ...note })], ['LTRIM', K.refused, '0', String(REFUSED_KEEP - 1)], ['EXPIRE', K.refused, String(60 * 60 * 24 * 30)]]);
  } catch (e) {}
  return res.status(status).json({ ok: false, code, error });
}

async function adminList() {
  const [idx, blk, ref] = await redis([['SMEMBERS', K.index], ['SMEMBERS', K.blocked], ['LRANGE', K.refused, '0', String(REFUSED_KEEP - 1)]]);
  const boards = (idx?.result || []).map((s) => { const i = String(s).indexOf(':'); return { kind: s.slice(0, i), game: s.slice(i + 1) }; })
    .filter((b) => (b.kind === 's' || b.kind === 't') && GAME.test(b.game));
  const tops = boards.length ? await redis(boards.map((b) => [b.kind === 's' ? 'ZREVRANGE' : 'ZRANGE', K.board(b.kind, b.game), '0', '9', 'WITHSCORES'])) : [];
  boards.forEach((b, i) => {
    const flat = Array.isArray(tops[i]?.result) ? tops[i].result : [];
    b.top = []; for (let j = 0; j + 1 < flat.length; j += 2) b.top.push({ rank: j / 2 + 1, wallet: String(flat[j]), value: Number(flat[j + 1]) });
    const lim = BOARD_LIMITS[b.game]; b.title = lim?.t || b.game; b.village = lim?.v || ''; b.limit = lim ? (lim.k === 't' ? { min: lim.min } : { max: lim.max }) : null;
  });
  const withRows = boards.filter((b) => b.top.length);
  const infos = withRows.length ? await redis(withRows.map((b) => ['HMGET', K.who(b.kind, b.game), ...b.top.map((t) => t.wallet)])) : [];
  withRows.forEach((b, i) => {
    const info = infos[i]?.result || [];
    b.top.forEach((t, j) => { let d = {}; try { d = JSON.parse(info[j] || '{}') || {}; } catch (e) {} t.name = String(d.n || 'Rebel'); t.at = d.at || null; });
  });
  const refused = (ref?.result || []).map((s) => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean)
    .map((x) => ({ ...x, title: BOARD_LIMITS[x.game]?.t || x.game }));
  withRows.sort((a, b) => String(b.top.reduce((m, t) => (t.at > m ? t.at : m), '')).localeCompare(String(a.top.reduce((m, t) => (t.at > m ? t.at : m), ''))));
  return { ok: true, env: ENV, boards: withRows, refused, blocked: (blk?.result || []).map(String).sort() };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})) : {};
    const q = req.method === 'GET' ? (req.query || {}) : body;
    const action = req.method === 'POST' ? String(body.action || '') : '';

    // ---- the Admin Hub's Leaderboards page ----
    if (action === 'admin-list' || action === 'remove' || action === 'block' || action === 'unblock') {
      if (!isAdminRequest(req)) return res.status(401).json({ ok: false, error: 'Admin authentication required' });
      if (action === 'admin-list') return res.status(200).json(await adminList());
      const w = String(body.wallet || '').toLowerCase();
      if (!isAddr(w)) return res.status(400).json({ ok: false, error: 'wallet must be an address' });
      if (action === 'remove') {
        const game = String(body.game || ''), kind = body.kind === 't' ? 't' : 's';
        if (!GAME.test(game)) return res.status(400).json({ ok: false, error: 'Unknown game' });
        await redis([['ZREM', K.board(kind, game), w], ['HDEL', K.who(kind, game), w]]);
        return res.status(200).json(await board(game, kind, null));
      }
      if (action === 'unblock') { await redis([['SREM', K.blocked, w]]); return res.status(200).json({ ok: true, wallet: w, blocked: false }); }
      await redis([['SADD', K.blocked, w]]);
      let removed = 0;
      if (body.purge) {
        const [idx] = await redis([['SMEMBERS', K.index]]);
        const list = (idx?.result || []).map(String).filter((s) => /^[st]:/.test(s));
        if (list.length) {
          const out = await redis(list.flatMap((s) => { const kind = s[0], game = s.slice(2); return [['ZREM', K.board(kind, game), w], ['HDEL', K.who(kind, game), w]]; }));
          removed = out.filter((r, i) => i % 2 === 0 && Number(r?.result) > 0).length;
        }
      }
      return res.status(200).json({ ok: true, wallet: w, blocked: true, removed });
    }

    const game = String(q.game || ''), kind = q.kind === 't' ? 't' : 's';
    if (!GAME.test(game)) return res.status(400).json({ ok: false, error: 'Unknown game' });
    const wallet = walletOf(req);

    if (req.method === 'GET') {
      // per wallet when signed in (players behind one shared address don't use up each other's allowance)
      if (!(await enforceRateLimit(req, res, wallet ? `game-board-get:${wallet}` : 'game-board-get', 1500, 3600, 'leaderboard requests'))) return;
      const out = await board(game, kind, wallet);
      if (wallet) await noteRank(req, game, kind, out);
      return res.status(200).json(out);
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

    const lim = BOARD_LIMITS[game];
    if (action === 'start') {
      if (!wallet) return res.status(401).json({ ok: false, error: 'Sign in with your wallet to post scores', signedIn: false });
      if (!lim) return res.status(400).json({ ok: false, error: 'Unknown game' });
      if (!(await enforceRateLimit(req, res, `game-board-start:${wallet}`, 600, 3600, 'game starts'))) return;
      return res.status(200).json({ ok: true, run: await startRun(wallet, game) });
    }
    if (action) return res.status(400).json({ ok: false, error: 'Unknown action' });

    if (!wallet) return res.status(401).json({ ok: false, error: 'Sign in with your wallet to post scores', signedIn: false });
    if (!(await enforceRateLimit(req, res, `game-board-post:${wallet}`, 300, 3600, 'score posts'))) return;
    if (!lim) return res.status(400).json({ ok: false, error: 'Unknown game' });
    if (kind !== lim.k) return res.status(400).json({ ok: false, error: 'Wrong board for this game' });
    const value = valueOf(kind, body.value);
    if (value == null) return res.status(400).json({ ok: false, error: 'Score out of range' });
    const note = { game, kind, value, w: wallet };

    const [blk] = await redis([['SISMEMBER', K.blocked, wallet]]);
    if (Number(blk?.result) === 1) return refuse(res, 403, 'blocked', 'This wallet may not post scores', note);
    const list = await runsOf(wallet), run = list.find((r) => r.g === game);
    if (!run) return refuse(res, 409, 'no_run', 'Play the game to post a score', note);
    const open = (Date.now() - run.t) / 1000;
    if (open < MIN_S) return refuse(res, 409, 'too_fast', 'Play the game to post a score', { ...note, open: Math.round(open * 10) / 10 });
    await saveRuns(wallet, list.filter((r) => r !== run));               // one post a run
    const fits = kind === 's' ? value <= lim.max : value >= lim.min && value <= open + SLACK_S;
    if (!fits) return refuse(res, 422, 'implausible', 'That score is not one this game can give', { ...note, open: Math.round(open), limit: kind === 's' ? lim.max : lim.min });

    const z = K.board(kind, game);
    const [known, count, prev] = await redis([['SISMEMBER', K.index, `${kind}:${game}`], ['SCARD', K.index], ['ZSCORE', z, wallet]]);
    if (!known?.result && Number(count?.result || 0) >= MAX_BOARDS) return res.status(400).json({ ok: false, error: 'Too many boards' });
    const old = prev?.result == null ? null : Number(prev.result);
    const better = old == null || (kind === 's' ? value > old : value < old);
    if (better) {
      // the Rebel's name only when this wallet holds it (owner or delegate.xyz delegate)
      const col = COL.test(String(body.rebel?.col || '')) ? String(body.rebel.col) : 'battle_for_colony';
      const id = /^\d{1,7}$/.test(String(body.rebel?.id ?? '')) ? String(Number(body.rebel.id)) : null;
      let name = 'Rebel';
      if (id) { try { const h = await holderOf(col, id, wallet); if (h.holder) name = `${LABEL[col] || 'Rebel'} #${id.padStart(3, '0')}`; } catch (e) {} }
      await redis([
        ['ZADD', z, String(value), wallet],
        ['HSET', K.who(kind, game), wallet, JSON.stringify({ n: name, at: new Date().toISOString() })],
        ['SADD', K.index, `${kind}:${game}`]
      ]);
    }
    const out = await board(game, kind, wallet);
    await noteRank(req, game, kind, out);
    return res.status(200).json({ ...out, posted: true, improved: better, previous: old });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message || 'Leaderboard failed' });
  }
}
