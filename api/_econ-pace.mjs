// Dec 16: how fast an account can collect Universe's one-time Rebel Points. The browser says what happened (this chest
// opened, that game cleared); these checks make a script that only says so as slow as playing:
//   - a chest claimed sooner after the account's last chest than a Rebel could run there is refused for now (the page
//     keeps it and sends it again once that time has passed)
//   - a game's first clear needs a run of that game started on the server (api/econ-run) at least GAME_MIN_S before it;
//     an account keeps its newest RUN_KEEP runs
//   - an account's first NEW_DAYS days: one-time awards past NEW_CAP points a UTC day are held and paid on a later day
//     (_econ-ledger.mjs award / payOwed)
// Keys: econ:v1:pace:<u> (the last chest: village, x, z, time), econ:v1:run:<u> (the open runs: [{ g: game, t }]),
// econ:v1:first:<u> (when the account first collected here), econ:v1:newday:<u>:<day> (a new account's one-time points
// that day).
import CATALOG from './_econ-catalog.mjs';
import { redis } from './_econ.mjs';

export const RUN_SPEED = 9;          // m/s: a running Rebel covers 8.4
export const SLACK_S = 2;
export const VILLAGE_S = 12;         // a chest in another village: at least a gate and a village load away
export const GAME_MIN_S = Math.max(5, parseInt(process.env.ECON_GAME_MIN_S || '15', 10));
export const RUN_TTL_S = 4 * 3600;   // a run kept this long (the Grand Relay crosses every village)
export const NEW_DAYS = 7;
export const NEW_CAP = Math.max(500, parseInt(process.env.ECON_NEW_ACCOUNT_DAILY || '4000', 10));
const P = 'econ:v1';
export const PKEYS = {
  pace: (u) => `${P}:pace:${u}`, run: (u) => `${P}:run:${u}`, first: (u) => `${P}:first:${u}`, newday: (u, day) => `${P}:newday:${u}:${day}`
};
const parse = (r) => { try { return r?.result ? JSON.parse(r.result) : null; } catch (e) { return null; } };

export function chestAt(id) { const a = CATALOG.chestAt?.[id]; return Array.isArray(a) && a.length === 2 ? a : null; }

// a chest claim now: { ok: true, next } (next: what to remember once it is paid or held) or { ok: false, wait } (seconds
// until a Rebel could have reached it from the account's last chest)
export async function chestPace(u, id, village, t = Date.now()) {
  const p = chestAt(id);
  if (!p) return { ok: true, next: null };
  const [g] = await redis([['GET', PKEYS.pace(u)]]);
  const prev = parse(g);
  if (prev && Number.isFinite(prev.t)) {
    const need = prev.v === village ? Math.hypot(p[0] - prev.x, p[1] - prev.z) / RUN_SPEED - SLACK_S : VILLAGE_S;
    const dt = (t - prev.t) / 1000;
    if (dt < need) return { ok: false, wait: Math.max(1, Math.ceil(need - dt)) };
  }
  return { ok: true, next: { v: village, x: p[0], z: p[1], t } };
}
export async function notePace(u, next) {
  if (next) await redis([['SET', PKEYS.pace(u), JSON.stringify(next), 'EX', '86400']]).catch(() => {});
}

// the games an account has open (the newest RUN_KEEP): a run is opened when the game starts (api/econ-run), so a
// clear that pays came at least GAME_MIN_S after its game opened. More than one is kept so a quick clear whose award
// waits a few seconds still finds its run after the player opens the next game.
export const RUN_KEEP = 3;
async function runs(u) {
  const [g] = await redis([['GET', PKEYS.run(u)]]);
  const list = parse(g);
  return Array.isArray(list) ? list.filter((r) => r && typeof r.g === 'string' && Number.isFinite(r.t)) : [];
}
export async function startRun(u, game, t = Date.now()) {
  const list = (await runs(u)).filter((r) => r.g !== game);
  list.push({ g: game, t });
  await redis([['SET', PKEYS.run(u), JSON.stringify(list.slice(-RUN_KEEP)), 'EX', String(RUN_TTL_S)]]);
}
// a first clear of game now: { ok: true } or { ok: false, code: 'no_run' | 'too_fast', wait }
export async function checkRun(u, game, t = Date.now()) {
  const r = (await runs(u)).find((x) => x.g === game);
  if (!r) return { ok: false, code: 'no_run' };
  const s = (t - r.t) / 1000;
  if (s < GAME_MIN_S) return { ok: false, code: 'too_fast', wait: Math.max(1, Math.ceil(GAME_MIN_S - s)) };
  return { ok: true };
}
export async function endRun(u, game) {
  try {
    const list = (await runs(u)).filter((r) => r.g !== game);
    await redis([list.length ? ['SET', PKEYS.run(u), JSON.stringify(list), 'EX', String(RUN_TTL_S)] : ['DEL', PKEYS.run(u)]]);
  } catch (e) {}
}

// whether the account is in its first NEW_DAYS days here. An account that already had awards before this check came
// in (claimed set not empty) counts as established; any other starts its first week now.
export async function isNewAccount(u, t = Date.now()) {
  const [f, c] = await redis([['GET', PKEYS.first(u)], ['SCARD', `${P}:claimed:${u}`]]);
  let first = Number(f?.result);
  if (!f?.result) {
    first = Number(c?.result) > 0 ? 1 : t;
    await redis([['SET', PKEYS.first(u), String(first), 'NX']]).catch(() => {});
  }
  return t - first < NEW_DAYS * 86400e3;
}
