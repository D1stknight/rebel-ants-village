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

// (Dec 18) the same check and the new last chest in one Redis step: claims sent at the same moment each passed against
// the same last chest before any of them noted itself, so a script could wait, then claim any number of chests at once.
// Now each claim takes the pace in turn (the loser waits like any too-fast claim); a claim that pays nothing gives
// the pace back (restore). Reads the JSON the older code wrote too.
const PACE_LUA = `
local raw = redis.call('GET', KEYS[1])
if raw then
  local v = string.match(raw, '"v":"(.-)"')
  local x = tonumber(string.match(raw, '"x":(%-?[%d%.]+)'))
  local z = tonumber(string.match(raw, '"z":(%-?[%d%.]+)'))
  local t = tonumber(string.match(raw, '"t":(%d+)'))
  if t then
    local need
    if v == ARGV[3] and x and z then
      need = math.sqrt((tonumber(ARGV[1]) - x) ^ 2 + (tonumber(ARGV[2]) - z) ^ 2) / tonumber(ARGV[5]) - tonumber(ARGV[6])
    else
      need = tonumber(ARGV[7])
    end
    local dt = (tonumber(ARGV[4]) - t) / 1000
    if dt < need then return {0, tostring(math.max(1, math.ceil(need - dt)))} end
  end
end
redis.call('SET', KEYS[1], ARGV[8], 'EX', '86400')
return {1, raw or ''}`;
const RESTORE_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  if ARGV[2] == '' then redis.call('DEL', KEYS[1]) else redis.call('SET', KEYS[1], ARGV[2], 'EX', '86400') end
  return 1
end
return 0`;
const jsonStr = (v) => JSON.stringify(String(v ?? '')).slice(1, -1);
export async function chestPaceTake(u, id, village, t = Date.now()) {
  const p = chestAt(id);
  if (!p) return { ok: true, restore: async () => {} };
  const v = String(village || '');
  const next = JSON.stringify({ v, x: p[0], z: p[1], t });
  if (!/^[a-z0-9-]{0,40}$/.test(v)) return { ok: false, wait: 1 };
  const [r] = await redis([['EVAL', PACE_LUA, '1', PKEYS.pace(u), String(p[0]), String(p[1]), jsonStr(v), String(t), String(RUN_SPEED), String(SLACK_S), String(VILLAGE_S), next]]);
  const out = r?.result || [];
  if (Number(out[0]) !== 1) return { ok: false, wait: Math.max(1, Number(out[1]) || 1) };
  const prev = String(out[1] || '');
  return { ok: true, restore: async () => { await redis([['EVAL', RESTORE_LUA, '1', PKEYS.pace(u), next, prev]]).catch(() => {}); } };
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
