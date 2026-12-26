// Ant-Thony in Universe (Nov 1): Rebel #001 roams the villages and answers players. His brain and voice live in the
// Rebel Economy (rebel-economy-core: POST /api/anthony/reply, /api/anthony/voice, /api/anthony/knowledge, with this
// app's Authorized App key, the same REBEL_ECONOMY_SERVICE_KEY the points use). These helpers keep the routes small:
// who is asking (the ra_econ session: the economy account id the points use), per-player and per-site limits (his
// replies cost the economy; it also caps Universe at 4,000 a day), the once-a-day greeting, and a signature on every
// line he says, so his voice only ever speaks lines his brain gave (never text a page made up).
import crypto from 'node:crypto';
import { econSessionOf, redis } from './_econ.mjs';
import { clientIp } from './_guard.mjs';

const env = (k) => String(process.env[k] || '').trim();
export const SITE = env('VERCEL_ENV') === 'production' ? 'prod' : 'dev';
export const VILLAGE_NAMES = {
  hub: 'Hub Village', ronin: 'Ronin', samurai: 'Samurai', shogun: 'Shogun', bushi: 'Bushi', buke: 'Buke', ashigaru: 'Ashigaru',
  kenshi: 'Kenshi', yamabushi: 'Yamabushi', sohei: 'Sohei', wokou: 'Wokou', warrior: 'Warrior', 'cute-creepy': 'Cute & Creepy',
  chumpz: 'Chumpz Cove', 'saints-la': 'Saints of LA', sherwood: 'Sherwood'
};
export const ECON_USER = /^[a-z0-9]{10,40}$/i;   // (the economy's member.userId rule)
const day = () => new Date().toISOString().slice(0, 10);
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 24);

// an address as the limits see it: IPv4 as it is, IPv6 by its /64 (a home or phone network holds a whole /64 and can pick
// any address in it), an IPv4-mapped IPv6 address (::ffff:1.2.3.4) as its IPv4. Anything else as it came.
export function netOf(ip) {
  const s = String(ip || '').toLowerCase().slice(0, 64);
  if (!s.includes(':')) return s || 'unknown';
  if (/^(::|0{1,4}:0{1,4}:0{1,4}:0{1,4}:0{1,4}:)ffff:\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s)) return s.slice(s.lastIndexOf(':') + 1);
  const halves = s.split('::');
  if (halves.length > 2) return s;
  const head = halves[0] ? halves[0].split(':') : [], tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const groups = halves.length === 2 ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return s;
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':') + '::/64';
}

// who is talking: a signed-in player (their economy account and name) or a guest. A guest's limits, greeting and voice
// lines go by their address only (id 'ip:...'): the page's guest key is the page's own choice, so a new one must never
// start them over. The guest key only keeps two guests on one wifi apart in their talks with him (conv).
export function asker(req, guestKey) {
  const s = econSessionOf(req);
  if (s?.u && ECON_USER.test(String(s.u))) return { id: 'u:' + s.u, conv: 'u:' + s.u, userId: String(s.u), name: String(s.n || s.un || 'a rebel').slice(0, 40), signedIn: true,
    discordId: /^\d{5,25}$/.test(String(s.d || '')) ? String(s.d) : null };   // (a Discord player: he remembers them across his apps)
  const ip = hash(netOf(clientIp(req)));
  const gk = /^[A-Za-z0-9_-]{16,64}$/.test(String(guestKey || '')) ? String(guestKey) : '';
  return { id: 'ip:' + ip, conv: 'g:' + hash(ip + '|' + gk), ip, userId: null, name: 'a guest', signedIn: false };
}

// fixed windows: every [key, limit, seconds] must be under its limit (each counted). Fails open: the economy caps too.
export async function underLimits(list) {
  try {
    const now = Math.floor(Date.now() / 1000), keys = list.map(([k, , s]) => `anthony:rl:v1:${SITE}:${k}:${Math.floor(now / s)}`);
    const r = await redis(list.flatMap(([, , s], i) => [['INCR', keys[i]], ['EXPIRE', keys[i], s + 60]]));
    return list.every(([, lim], i) => Number(r[i * 2]?.result || 0) <= lim);
  } catch (e) { return true; }
}

// the once-a-day greeting: true the first time today for this player (a guest: for their address)
export async function firstGreetToday(who) {
  try {
    const r = await redis([['SET', `anthony:greet:v1:${SITE}:${day()}:${who.id}`, '1', 'NX', 'EX', 90000]]);
    return r?.[0]?.result === 'OK';
  } catch (e) { return false; }
}

// his talk with each player, kept here and never taken from a page (a page that sent "his earlier lines" could put words
// in his mouth, and then in his voice): the last lines between them, the player's questions as asked and his replies as
// given, until 30 minutes after the last one. Players by account; guests by address + guest key.
const CONV_LINES = 10, CONV_S = 1800;
const convKey = (who) => `anthony:conv:v1:${SITE}:${who.conv}`;
export async function convLines(who) {
  if (!who?.conv) return [];
  try {
    const r = await redis([['LRANGE', convKey(who), -CONV_LINES, -1]]);
    return (Array.isArray(r?.[0]?.result) ? r[0].result : []).map((x) => { try { return JSON.parse(x); } catch (e) { return null; } })
      .filter((l) => (l?.w === 'me' || l?.w === 'him') && typeof l.t === 'string' && l.t);
  } catch (e) { return []; }
}
// lines = [{ w: 'me' | 'him', t }] in the order they were said
export async function convAdd(who, lines) {
  const items = (lines || []).filter((l) => l?.t).map((l) => JSON.stringify({ w: l.w === 'me' ? 'me' : 'him', t: String(l.t).slice(0, 900) }));
  if (!who?.conv || !items.length) return;
  const k = convKey(who);
  try { await redis([['RPUSH', k, ...items], ['LTRIM', k, -CONV_LINES, -1], ['EXPIRE', k, CONV_S]]); } catch (e) {}
}

// his dad (Nov 2, Miguel: "he should call me dad, he should know its me from discord and that im the creator of
// everything including him"): the account set from the Admin Hub's Ant-Thony card (I'm his dad: the signed-in Universe
// account in that browser), one for every site (the economy's accounts are the same everywhere). Kept a minute in memory
const CREATOR = 'anthony:creator:v1';
let creatorMem = { at: 0, v: null };
export async function creator(fresh) {
  if (!fresh && Date.now() - creatorMem.at < 60000) return creatorMem.v;
  try { const r = await redis([['GET', CREATOR]]); creatorMem = { at: Date.now(), v: r?.[0]?.result ? JSON.parse(r[0].result) : null }; }
  catch (e) { creatorMem = { at: Date.now() - 50000, v: creatorMem.v }; }
  return creatorMem.v;
}
export async function setCreator(v) { await redis(v ? [['SET', CREATOR, JSON.stringify(v)]] : [['DEL', CREATOR]]); creatorMem = { at: Date.now(), v: v || null }; }
export async function isCreator(who) {
  if (!who?.signedIn) return false;
  const c = await creator(); if (!c) return false;
  return (!!c.u && c.u === who.userId) || (!!c.d && !!who.discordId && c.d === who.discordId);
}
// what his brain hears about his dad (with every line he says to him)
export const DAD = 'This player is Miguel, your dad: 1stKnight on Discord, also called Knight. He founded Rebel Ants and created everything here: the Rebel Ants NFTs, Rebel Universe and its villages, the Rebel Economy and its apps, and you, Ant-Thony (Rebel #001). Call him Dad, talk to him like his son and biggest fan, warm and funny, never formal.';

// his voice speaks only lines his brain gave: each reply carries a token for exactly that line and the player it was
// given to (who.id: their account; a guest: their address), good for one use within 10 minutes (the voice route claims
// it), so a token passed around or sent again makes nobody's voice line
const secret = () => env('VILLAGE_SESSION_SECRET');
const VOICE_S = 600;
const mac = (exp, nonce, id, text) => crypto.createHmac('sha256', secret()).update(`anthony-voice:v2:${SITE}:${exp}:${nonce}:${id}:${text}`).digest('base64url');
export function voiceToken(text, who) {
  if (!secret() || !who?.id) return null;
  const exp = Math.floor(Date.now() / 1000) + VOICE_S, nonce = crypto.randomBytes(12).toString('base64url');
  return `${exp}.${nonce}.${mac(exp, nonce, who.id, text)}`;
}
// -> the token's end (unix seconds) when it is for this text and this player and not past it, else 0
export function voiceTokenOk(text, token, who) {
  if (!secret() || !who?.id) return 0;
  const m = /^(\d{10})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ''));
  if (!m || Number(m[1]) < Date.now() / 1000) return 0;
  const a = Buffer.from(m[3]), b = Buffer.from(mac(m[1], m[2], who.id, text));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? Number(m[1]) : 0;
}
// one use: true the first time a token is claimed (a hash of it kept until it ends), false after. Throws when Redis can't
// keep it: the voice route then says no (a line that can't be marked as said could be said again)
export async function claimVoiceToken(token, exp) {
  const k = `anthony:voice:said:v1:${SITE}:${crypto.createHash('sha256').update(String(token)).digest('base64url').slice(0, 32)}`;
  const r = await redis([['SET', k, '1', 'NX', 'EX', Math.max(1, exp - Math.floor(Date.now() / 1000) + 5)]]);
  if (r?.[0]?.error) throw new Error(r[0].error);
  return r?.[0]?.result === 'OK';
}

// the economy's voice answers a WAV (or JSON on an error)
// opts.temperature: how much he varies his delivery (the economy's 0.2-1.2; its own default 0.5 is steady)
export async function econVoice(text, ms = 85000, opts = {}) {
  const base = env('REBEL_ECONOMY_URL').replace(/\/+$/, ''), key = env('REBEL_ECONOMY_SERVICE_KEY');
  if (!base || !key) return { ok: false, status: 503, error: 'The Rebel Economy link is not set up yet' };
  const t = +opts.temperature, body = { text: await speakable(text), ...(t >= .2 && t <= 1.2 ? { temperature: Math.round(t * 100) / 100 } : {}) };
  let r;
  try { r = await fetch(`${base}/api/anthony/voice`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }); }
  catch (e) { return { ok: false, status: 504, error: 'His voice did not answer' }; }
  if (!r.ok || !/audio\//.test(r.headers.get('content-type') || '')) { const d = await r.json().catch(() => ({})); return { ok: false, status: r.status === 401 ? 503 : 502, error: d.error || `voice ${r.status}` }; }
  return { ok: true, wav: Buffer.from(await r.arrayBuffer()), ms: r.headers.get('x-voice-ms') || '' };
}

// ---- how he says words (Nov 4, Miguel after the first show: "some pronunciations are not right") ----
// A list kept in the Admin Hub's set maker (one for every site: anthony:sayas:v1), [written, said] pairs, whole words,
// any case, applied to every line before his voice says it (the captions keep the written words); the economy's own list
// (LOL, NFT, Ant-Thony...) runs after it. Usernames written together are said as words (MetaLineman, 1stKnight, big_chain).
export const SAY_AS_DEFAULT = [
  ['Chumpz', 'Chumps'], ['Sohei', 'So-hay'], ['Yamabushi', 'Yah-mah-boo-shee'], ['Bushi', 'Boo-shee'], ['Buke', 'Boo-keh'],
  ['Kenshi', 'Ken-shee'], ['Ashigaru', 'Ah-shee-gah-roo'], ['Wokou', 'Woh-koh'], ['C&C', 'C and C'], ['Cute & Creepy', 'Cute and Creepy'],
  ['NPCs', 'N-P-Cs'], ['NPC', 'N-P-C'], ['XP', 'X-P'], ['UTC', 'U-T-C'], ['3D', 'three-D'], ['Hold Em', "Hold 'em"],
  ['rebeluniverse.io', 'rebel universe dot I-O'], ['rebelants.io', 'rebel ants dot I-O'], ['#001', 'zero zero one']
];
const SAY_KEY = 'anthony:sayas:v1';
let sayMem = { at: 0, v: null };
export async function sayAsList(fresh) {
  if (!fresh && Date.now() - sayMem.at < 60000 && sayMem.v) return sayMem.v;
  try { const r = await redis([['GET', SAY_KEY]]); const v = r?.[0]?.result ? JSON.parse(r[0].result) : null; sayMem = { at: Date.now(), v: Array.isArray(v) ? v : SAY_AS_DEFAULT }; }
  catch (e) { sayMem = { at: Date.now() - 50000, v: sayMem.v || SAY_AS_DEFAULT }; }
  return sayMem.v;
}
export function cleanSayAs(list) {
  return (Array.isArray(list) ? list : []).map((x) => [clean(x?.[0], 60), clean(x?.[1], 120)]).filter(([a, b]) => a && b && a.toLowerCase() !== b.toLowerCase()).slice(0, 200);
}
export async function setSayAs(list) { const v = cleanSayAs(list); await redis([['SET', SAY_KEY, JSON.stringify(v)]]); sayMem = { at: Date.now(), v }; return v; }
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function sayWith(list, text) {
  let t = String(text || '');
  // the longest first (Cute & Creepy before C&C); whole words (a written form that starts or ends with a symbol: as it is)
  for (const [a, b] of [...list].sort((x, y) => y[0].length - x[0].length)) {
    const pre = /^\w/.test(a) ? '\\b' : '(?<![\\w#&])', post = /\w$/.test(a) ? '\\b' : '(?![\\w])';
    t = t.replace(new RegExp(pre + reEsc(a) + post, 'gi'), b);
  }
  // usernames written together: MetaLineman -> Meta Lineman, 1stKnight -> 1st Knight, big_chain -> big chain
  return t.replace(/\b[\w]+\b/g, (w) => (/[a-z][A-Z]|\d[A-Z]|_/.test(w) ? w.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\d)([A-Z])/g, '$1 $2').replace(/_+/g, ' ') : w));
}
export async function speakable(text) { return sayWith(await sayAsList(), text); }

// clean text from a page: one line, no control characters
export const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
