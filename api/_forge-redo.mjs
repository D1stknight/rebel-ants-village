// Free redos (Dec 23, Miguel: "i want to see if there is something that we need to redo"): an admin looks at a player's
// forge (admin.html #forges, api/forge-review.mjs) and can give the Rebel's holder one more forge for free. The holder
// sees the note on the Forge's first card; the forge then costs no points, uses none of the Rebel's forges and never
// counts toward the day's limits. The character they have stays until they pick the new one.
// One record per Rebel, bound to the wallet that owned it when it was given (a sale ends it):
//   forge:redo:v1:<col>:<tok> { id, owner, at, note, state: ready | open | used, opens, openAt, usedAt }
// ready -> open (its 24 h window started) -> used (a character was rigged in it) or back to ready (nothing came of it), at
// most MAX_OPENS windows, since each one costs drawings and Meshy credits. Every change is a compare-and-set.
import crypto from 'crypto';
import { redis } from './_wallet.mjs';
import { windowResult } from './_forge-charge.mjs';

export const MAX_OPENS = 3, NOTE_MAX = 200;
const TTL = 180 * 86400, WINDOW_MS = 24 * 3600e3, WAIT_MAX_MS = 24 * 3600e3;
export const redoKey = (col, tok) => `forge:redo:v1:${col}:${tok}`;
const CAS = "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0";
const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

async function read(col, tok) { const [r] = await redis([['GET', redoKey(col, tok)]]); return { raw: r?.result || null, rec: parse(r?.result) }; }
async function swap(col, tok, raw, rec) {
  const next = JSON.stringify(rec), [r] = await redis([['EVAL', CAS, '1', redoKey(col, tok), raw, next, String(TTL)]]);
  return Number(r?.result) === 1 ? next : null;
}

// a window that ended: a character rigged in it = used; still sculpting or rigging = wait (a day at most); else the redo
// is there again, up to MAX_OPENS windows
async function settle(col, tok, cur) {
  const { raw, rec } = cur;
  if (!rec || rec.state !== 'open' || Date.now() < rec.openAt + WINDOW_MS) return cur;
  const w = await windowResult({ col, tok, startedAt: rec.openAt });
  if (w === 'busy' && Date.now() < rec.openAt + WINDOW_MS + WAIT_MAX_MS) return cur;
  const next = w === 'rigged' || rec.opens >= MAX_OPENS ? { ...rec, state: 'used', usedAt: Date.now() } : { ...rec, state: 'ready' };
  const nraw = await swap(col, tok, raw, next);
  return nraw ? { raw: nraw, rec: next } : read(col, tok);
}

export const redoView = (rec) => rec && { state: rec.state, at: rec.at, note: rec.note || '', opens: rec.opens || 0, openAt: rec.openAt || null, usedAt: rec.usedAt || null };
// what the admin page shows of it (any owner)
export async function redoState(col, tok) { return redoView((await settle(col, tok, await read(col, tok))).rec); }
// the holder's redo that can start now, or null
export async function readyRedo(col, tok, owner) {
  const { rec } = await settle(col, tok, await read(col, tok));
  return rec && rec.state === 'ready' && owner && rec.owner === owner ? { note: rec.note || '', at: rec.at } : null;
}

export async function grantRedo({ col, tok, owner, note }) {
  const cur = await settle(col, tok, await read(col, tok));
  if (cur.rec && cur.rec.owner === owner && cur.rec.state !== 'used') return { ok: false, code: 'already', redo: redoView(cur.rec) };
  const rec = { id: crypto.randomBytes(8).toString('hex'), owner, at: Date.now(), note: String(note || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX), state: 'ready', opens: 0 };
  if (cur.raw) { if (!(await swap(col, tok, cur.raw, rec))) return { ok: false, code: 'busy' }; }
  else {
    const [r] = await redis([['SET', redoKey(col, tok), JSON.stringify(rec), 'NX', 'EX', String(TTL)]]);
    if (r?.result !== 'OK') return { ok: false, code: 'busy' };
  }
  return { ok: true, redo: redoView(rec) };
}
// taken back before it was started (one already open runs to its end)
export async function cancelRedo(col, tok) {
  const { raw, rec } = await settle(col, tok, await read(col, tok));
  if (!rec || rec.state !== 'ready') return { ok: false, code: rec?.state === 'open' ? 'open' : 'none', redo: redoView(rec) };
  return (await swap(col, tok, raw, { ...rec, state: 'used', usedAt: Date.now(), cancelled: true })) ? { ok: true } : { ok: false, code: 'busy' };
}

// start the holder's redo: open() opens the forge window; when it can't, the redo is there again
export async function startRedo({ col, tok, owner, wallet, open }) {
  const { raw, rec } = await settle(col, tok, await read(col, tok));
  if (!rec || rec.state !== 'ready' || rec.owner !== owner) return null;
  const next = { ...rec, state: 'open', openAt: Date.now(), opens: (rec.opens || 0) + 1, wallet };
  const nraw = await swap(col, tok, raw, next);
  if (!nraw) return { ok: false, code: 'busy' };
  try { return { ok: true, open: await open() }; }
  catch (e) { await swap(col, tok, nraw, rec).catch(() => {}); throw e; }
}
