// Universe's own numbers for the Rebel Console's Home (POST <economy>/api/internal/app-stats, sent by api/app-stats.mjs):
// counts only, never a name, a wallet or an account. Days are Eastern (New York).
//   players   distinct players (a room ticket: api/mp-ticket.mjs). A guest is one player per browser tab. Eastern days are kept
//             since SINCE; the days before it come from the dashboard's UTC days (kept 40 days), so 'all' starts mid November 2026
//   forged    characters whose forge came out with a rig (Rebels, Chumpz, Saints; not Universe's own), each counted once,
//             by the time of its first such forge: the sorted set stats:v1:forged, one for every site like the forges
//             themselves; noteForged adds one as its rig is done, and a full look once a day catches any that slipped by
//   sherwood  distinct signed-in players who entered the Sherwood village, and those who came by the door in their NFT;
//             counted since the day this was added (Dec 26, 2026)
// Nothing is sold for money inside Universe (Rebel Points are sold by the economy's own shop), so there is no 'sales'.
import { redis, etDay, etKey, allKey, utcKey, ENV } from './_site-stats.mjs';

const SINCE = '2026-12-26', DAY = 86400000;
const FORGED = 'stats:v1:forged', LOOKED = 'stats:v1:forged:looked', LIST = 'forge:3d-builds:v1:';
const NOT_PLAYERS = new Set(['npc', 'universe', 'book_cast']);
const idTime = (id) => Number(/^build_(\d{12,14})/.exec(String(id))?.[1]) || 0;

// a forge's rig is done (api/forge-rig-status.mjs)
export async function noteForged(rec) {
  try {
    const col = String(rec?.collectionKey || ''), tok = String(rec?.tokenId || ''), at = idTime(rec?.buildId) || Date.parse(rec?.createdAt || '') || Date.now();
    if (!/^[a-z0-9_]{1,60}$/.test(col) || !/^\d{1,78}$/.test(tok) || NOT_PLAYERS.has(col)) return;
    await redis([['ZADD', FORGED, 'NX', at, `${col}:${tok}`]], 1500);
  } catch (e) { /* (the daily look finds it) */ }
}
async function lookAtForges() {
  const [got] = await redis([['SET', LOOKED, '1', 'NX', 'EX', 86400]]);
  if (got !== 'OK') return;
  try {
    const keys = new Set(); let cur = '0', n = 0;
    do { const [r] = await redis([['SCAN', cur, 'MATCH', LIST + '*', 'COUNT', 500]]); cur = String(r?.[0] ?? '0'); for (const k of r?.[1] || []) keys.add(k); } while (cur !== '0' && ++n < 400);
    const all = [...keys].map((k) => { const [col, tok] = k.slice(LIST.length).split(':'); return { k, col, tok }; }).filter((x) => !NOT_PLAYERS.has(x.col) && /^[a-z0-9_]{1,60}$/.test(x.col) && /^\d{1,78}$/.test(x.tok || ''));
    for (let i = 0; i < all.length; i += 40) {
      const part = all.slice(i, i + 40), lists = await redis(part.map((x) => ['LRANGE', x.k, 0, 24])), ids = part.flatMap((x, j) => (lists[j] || []).map((id) => ({ ...x, id }))), add = [];
      for (let j = 0; j < ids.length; j += 30) {
        const p2 = ids.slice(j, j + 30), recs = await redis(p2.map((x) => ['GET', `forge:3d-build:v1:${x.id}`]));
        p2.forEach((x, q) => { let b = null; try { b = JSON.parse(recs[q] || 'null'); } catch (e) {} if (b?.output?.forgeRigGlbUrl || b?.forgeRig?.forgeRigGlbUrl) add.push([idTime(x.id) || Date.parse(b.createdAt || '') || 0, `${x.col}:${x.tok}`]); });
      }
      // (LT: its first forge that came out, whichever is read first)
      if (add.length) await redis(add.filter((a) => a[0] > 0).map((a) => ['ZADD', FORGED, 'LT', a[0], a[1]]));
    }
  } catch (e) { await redis([['DEL', LOOKED]]).catch(() => {}); throw e; }
}
// midnight in New York at the start of that Eastern day, in ms
export function etMidnight(day) {
  for (const h of [4, 5]) { const t = Date.parse(day + 'T00:00:00Z') + h * 3600000; if (etDay(t) === day && etDay(t - 1) !== day) return t; }
  return Date.parse(day + 'T05:00:00Z');
}
const back = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * DAY).toISOString().slice(0, 10);

export async function appStats(now = Date.now()) {
  const today = etDay(now), days = (n) => Array.from({ length: n }, (_, i) => back(today, i));
  const utc = (day) => utcKey('players', Math.floor(Date.parse(day + 'T00:00:00Z') / DAY));
  const keysOf = (n) => days(n).flatMap((d) => (d >= SINCE ? [etKey('players', d)] : [])).concat(days(n).filter((d) => d <= SINCE && n > 1).map(utc));
  // the days from before, once into the total
  const [first] = await redis([['SET', allKey('players:from-before'), '1', 'NX']]);
  if (first === 'OK') { const old = []; for (let i = 0; i < 41; i++) old.push(utc(back(SINCE, i))); try { await redis([['PFMERGE', allKey('players'), allKey('players'), ...old]]); } catch (e) { await redis([['DEL', allKey('players:from-before')]]).catch(() => {}); throw e; } }
  await lookAtForges();
  const sher = (name, n) => ['PFCOUNT', ...days(n).map((d) => etKey(name, d))];
  const r = (await redis([
    ['PFCOUNT', ...keysOf(1)], ['PFCOUNT', ...keysOf(7)], ['PFCOUNT', ...keysOf(30)], ['PFCOUNT', allKey('players')],
    ['ZCOUNT', FORGED, etMidnight(today), '+inf'], ['ZCOUNT', FORGED, etMidnight(back(today, 6)), '+inf'], ['ZCARD', FORGED],
    sher('sherwood', 1), sher('sherwood', 7), ['PFCOUNT', allKey('sherwood')], sher('nftdoor', 1), sher('nftdoor', 7), ['PFCOUNT', allKey('nftdoor')]
  ])).map((x) => { const v = Math.round(Number(x)); if (x == null || !(v >= 0)) throw new Error('a count could not be read'); return v; });
  return { env: ENV, day: today, stats: {
    players: { today: r[0], d7: r[1], d30: r[2], all: Math.max(r[2], r[3]) },
    forged: { today: r[4], d7: r[5], all: r[6] },
    sherwood: { visitorsToday: r[7], visitors7d: r[8], visitorsAll: r[9], nftDoorToday: r[10], nftDoor7d: r[11], nftDoorAll: r[12] }
  } };
}

// The same Sherwood numbers for Universe's own dashboard (api/admin-stats.mjs), and one a day for the last 14 (Eastern days)
export async function sherwoodStats(now = Date.now()) {
  const today = etDay(now), list = Array.from({ length: 14 }, (_, i) => back(today, 13 - i)), keys = (name, n) => list.slice(-n).map((d) => etKey(name, d));
  const r = (await redis(['nftdoor', 'sherwood'].flatMap((name) => [['PFCOUNT', ...keys(name, 7)], ['PFCOUNT', allKey(name)], ...list.map((d) => ['PFCOUNT', etKey(name, d)])]), 5000)).map((x) => { if (x == null) throw new Error('a count could not be read'); return Math.round(Number(x)) || 0; });
  const of = (i) => ({ today: r[i + 15], d7: r[i], all: r[i + 1] });
  return { since: SINCE, door: of(0), visitors: of(16), days: list.map((day, i) => ({ day, door: r[2 + i], visitors: r[18 + i] })) };
}
