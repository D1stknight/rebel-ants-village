// What goes wrong on players' screens (the Admin Hub's dashboard): script errors, startup problems and how long pages
// take to be ready, sent by assets/site-report.js to /api/telemetry and read back by /api/admin-stats.
//   record(events, ip)   -> adds them up in Redis (tele:v1:<prod|dev>:*); numbers, page names and error messages only
//   summary({ hours })   -> the series, the most common errors, the startup problems, the latest reports
// Production and the previews keep apart (like the game boards and the ticker), so a test on a preview never shows on the
// live site's dashboard. Everything a page can make a new Redis field or entry with is bounded (anyone can send reports):
// villages and startup problems from fixed lists, error kinds per day with a cap (SIG_DAY, SIG_IP_DAY), all kept 16 days.
import crypto from 'node:crypto';

export const ENV = process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev';
const P = `tele:v1:${ENV}:`;
const KEEP_S = 16 * 86400; // (hours and days kept 16 days: the dashboard looks back 14)
const KEEP_DAYS = KEEP_S / 86400;
const RECENT = 300, PER_IP = 120, IP_WINDOW_S = 600;
// a day's script errors kept apart by kind (their signature: a count, a sample, when last seen, per UTC day): at most
// SIG_DAY kinds a day, and one address brings at most SIG_IP_DAY new kinds a day. Past either, that day's further new kinds
// are counted together (OTHER: in the hourly totals, not listed one by one), so a flood fills nothing for good and can
// only hide that day's new kinds, and only from SIG_DAY / SIG_IP_DAY addresses or more
const SIG_DAY = 1000, SIG_IP_DAY = 50, OTHER = '~other';
// the villages a page may name and the startup problems it may report (anything else: no village / 'other'), so the
// hourly counts' fields stay a fixed set
export const VILLAGES = ['hub', 'ronin', 'samurai', 'shogun', 'bushi', 'buke', 'ashigaru', 'kenshi', 'yamabushi', 'sohei', 'wokou', 'warrior', 'cute-creepy', 'chumpz', 'saints-la', 'sherwood'];
export const PROBLEMS = ['webgl', 'rig', 'crash', 'gl-lost', 'slow-start'];
export const KINDS = ['err', 'prob', 'ready', 'load'];
export const PAGES = ['village', 'lobby', 'forge', 'admin'];
const OSES = ['ios', 'android', 'mac', 'win', 'linux', 'cros', 'other'], BROWSERS = ['safari', 'chrome', 'firefox', 'edge', 'opera', 'other'];
const READY_BANDS = [5000, 10000, 20000, 40000]; // (ready in under 5 s, 10, 20, 40, or more)
// players' screens in the server's own logs too (console.warn, one line each), so the runtime logs show what goes wrong
// on players' screens without the admin sign-in: every error kind the first time it comes in a UTC day (its HSETNX on
// sigs:<day> answers 1: once, even when two reports race) and every startup problem. At most LOG_HOUR lines an hour per
// site, then one line saying the rest are on the Admin Hub's Issues page. A line names the page, village, device and
// browser, never an address or an account.
const LOG_HOUR = 60;

async function redis(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) throw new Error('Redis is not configured');
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands) });
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data)) throw new Error(data?.error || `Redis request failed with status ${r.status}`);
  return data.map(x => (x && 'result' in x ? x.result : null));
}

const one = (v, set, d) => (set.includes(v) ? v : d);
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null);
// an address as the per-address limits see it (the rule of api/_anthony.mjs netOf): IPv4 as it is, IPv6 by its /64 (one
// home or phone network can pick any address in it), an IPv4-mapped IPv6 address as its IPv4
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
// a text from a page as the patterns below may look at it: at most 1 KB (cut back to a space in its second half, so no
// address or e-mail is left half there for the patterns to miss). A page's message is 400 characters at most.
export const TEXT_MAX = 1024;
export function cap(s, n = TEXT_MAX) {
  const t = String(s == null ? '' : s);
  if (t.length <= n) return t;
  const c = t.slice(0, n), i = Math.max(c.lastIndexOf(' '), c.lastIndexOf('\n'), c.lastIndexOf('\t'));
  return i > n / 2 ? c.slice(0, i) : c;
}
// an error message or source as it may be kept: no query strings, wallet addresses, e-mail addresses or long ids. Cut to
// 1 KB first, and no pattern can run away on what a page sends (its time grows with the text, never its square): an
// address is taken whole and cut at its ? or #, an e-mail's parts are bounded (64 / 253 / 63, the most they can be)
export function scrub(s, max = 300) {
  return cap(s).replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/https?:\/\/[^\s)'"]*/g, (u) => { const i = u.search(/[?#]/); return i < 0 ? u : u.slice(0, i); })
    .replace(/\b0x[a-fA-F0-9]{40}\b/g, '[wallet]').replace(/[^\s@'"()<>]{1,64}@[^\s@'"()<>]{1,253}\.[a-z]{2,63}/gi, '[email]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[id]').replace(/\s+/g, ' ').trim().slice(0, max);
}
// a script address with its line and column kept at the end (scrub would take them with a query string)
export function src(s, max = 160) {
  const t = cap(s), m = t.match(/^(.*?)(:\d{1,9}(?::\d{1,9})?)$/);
  return m ? scrub(m[1], max - m[2].length) + m[2] : scrub(t, max);
}
// a source as file:line (no column, no folders: the same mistake from two builds groups together)
const where = s => src(s).replace(/^.*\//, '').replace(/:(\d+):\d+$/, ':$1');
export const sigOf = (p, m, s) => crypto.createHash('sha256').update(`${p}|${scrub(m).replace(/\d+/g, '#')}|${where(s)}`).digest('base64url').slice(0, 12);

// one event as it is kept, or null (not one of ours)
export function clean(e) {
  if (!e || typeof e !== 'object') return null;
  const k = one(e.k, KINDS, null), p = one(e.p, PAGES, null);
  if (!k || !p) return null;
  const out = { k, p, v: one(e.v, VILLAGES, ''), d: e.d === 'p' ? 'p' : 'd', o: one(e.o, OSES, 'other'), b: one(e.b, BROWSERS, 'other'), l: num(e.l, 0, 2) || 0 };
  if (k === 'err') {
    out.m = scrub(e.m); if (!out.m) return null;
    out.s = src(e.s); out.st = (Array.isArray(e.st) ? e.st : []).slice(0, 5).map(x => src(x, 120)).filter(Boolean);
    out.n = num(e.n, 1, 1000) || 1;
  } else if (k === 'prob') {
    if (!/^[a-z0-9-]{2,24}$/.test(String(e.c))) return null;
    out.c = one(e.c, PROBLEMS, 'other'); out.m = scrub(e.m, 200);
  } else if (k === 'ready') {
    out.ms = num(e.ms, 0, 900000); if (out.ms == null) return null;
  }
  return out;
}

// add a page's reports up (at most 12 a call); a caller past PER_IP in 10 minutes is dropped
export async function record(events, ip, now = Date.now()) {
  const list = (Array.isArray(events) ? events : []).slice(0, 12).map(clean).filter(Boolean);
  if (!list.length) return { ok: true, kept: 0 };
  const net = netOf(ip), hour = Math.floor(now / 3600000), day = Math.floor(now / 86400000);
  const H = P + 'h:' + hour, D = P + 'sig:' + day, S = P + 'sigs:' + day, L = P + 'sigl:' + day;
  const rl = `rl:tele:${net}:${Math.floor(now / 1000 / IP_WINDOW_S)}`, NEW = `rl:tele-new:${net}:${day}`;
  const errs = list.filter(e => e.k === 'err');
  for (const e of errs) e.sig = sigOf(e.p, e.m, e.s);
  const kinds = [...new Set(errs.map(e => e.sig))];
  const first = [['INCRBY', rl, list.length], ['EXPIRE', rl, IP_WINDOW_S + 60]];
  if (kinds.length) first.push(['HLEN', D], ['GET', NEW], ...kinds.map(sig => ['HEXISTS', D, sig]));
  const r1 = await redis(first);
  if (+r1[0] > PER_IP) return { ok: false, limited: true, kept: 0 };
  // the kinds counted under their own signature today: the ones that are already, and new ones while the day and this
  // address have room (the rest go to OTHER)
  const own = new Set();
  let room = SIG_DAY - (+r1[2] || 0), budget = SIG_IP_DAY - (+r1[3] || 0), fresh = 0;
  kinds.forEach((sig, i) => { if (+r1[4 + i] === 1) own.add(sig); else if (room > 0 && budget > 0) { own.add(sig); room--; budget--; fresh++; } });
  const cmds = [], firsts = []; // (firsts: [index of an error kind's HSETNX, its event])
  let recent = 0;
  for (const e of list) {
    if (e.k === 'err') {
      cmds.push(['HINCRBY', H, 'err', e.n], ['HINCRBY', H, 'err:' + e.p, e.n]);
      if (own.has(e.sig)) { cmds.push(['HINCRBY', D, e.sig, e.n], ['HSET', L, e.sig, now], ['HSETNX', S, e.sig, JSON.stringify({ p: e.p, m: e.m, s: e.s, st: e.st, first: now, d: e.d, o: e.o, b: e.b })]); firsts.push([cmds.length - 1, e]); }
      else cmds.push(['HINCRBY', D, OTHER, e.n]);
      cmds.push(['LPUSH', P + 'recent', JSON.stringify({ at: now, k: 'err', p: e.p, v: e.v, d: e.d, o: e.o, b: e.b, m: e.m, s: where(e.s), n: e.n, sig: e.sig })]); recent++;
    } else if (e.k === 'prob') {
      cmds.push(['HINCRBY', H, 'prob:' + e.c, 1], ['HINCRBY', H, 'prob:' + e.c + ':' + e.d, 1]);
      cmds.push(['LPUSH', P + 'recent', JSON.stringify({ at: now, k: 'prob', p: e.p, v: e.v, d: e.d, o: e.o, b: e.b, c: e.c, m: e.m, l: e.l })]); recent++;
    } else if (e.k === 'ready') {
      const band = READY_BANDS.findIndex(x => e.ms < x);
      cmds.push(['HINCRBY', H, `ready:n:${e.p}:${e.v}:${e.d}`, 1], ['HINCRBY', H, `ready:ms:${e.p}:${e.v}:${e.d}`, e.ms], ['HINCRBY', H, `ready:b${band < 0 ? 4 : band}:${e.p}:${e.d}`, 1]);
    } else cmds.push(['HINCRBY', H, `load:${e.p}:${e.d}`, 1]);
  }
  if (fresh) cmds.push(['INCRBY', NEW, fresh], ['EXPIRE', NEW, 2 * 86400]);
  cmds.push(['EXPIRE', H, KEEP_S]);
  if (kinds.length) cmds.push(['EXPIRE', D, KEEP_S], ['EXPIRE', S, KEEP_S], ['EXPIRE', L, KEEP_S]);
  if (recent) cmds.push(['LTRIM', P + 'recent', 0, RECENT - 1]);
  const res = await redis(cmds);
  const lines = [];
  for (const [i, e] of firsts) if (+res[i] === 1) lines.push(`[tele] error ${tag(e)}: ${e.m}${e.s ? ' @ ' + where(e.s) : ''}`);
  for (const e of list) if (e.k === 'prob') lines.push(`[tele] problem ${e.c} ${tag(e)}${e.m ? ': ' + e.m : ''}`);
  if (lines.length) await logLines(lines, hour);
  return { ok: true, kept: list.length, logged: lines.length };
}
const tag = e => `${e.p}${e.v ? '/' + e.v : ''} ${e.d === 'p' ? 'phone' : 'desktop'} ${e.o}/${e.b}`;
async function logLines(lines, hour) {
  const k = P + 'log:' + hour;
  let n;
  try { [n] = await redis([['INCRBY', k, lines.length], ['EXPIRE', k, 7200]]); } catch (e) { return; }
  const before = (+n || 0) - lines.length, room = Math.max(0, LOG_HOUR - before);
  for (const l of lines.slice(0, room)) console.warn(l);
  if (before <= LOG_HOUR && before + lines.length > LOG_HOUR) console.warn(`[tele] more than ${LOG_HOUR} reports this hour: the rest are on the Admin Hub's Issues page`);
}

// the dashboard's view of the last `hours` (1 h to 14 days): a series (an hour a step up to 2 days, else 6 hours), the
// pages' ready times by village and device, the startup problems, the most common errors and the latest reports
export async function summary({ hours = 24, now = Date.now() } = {}) {
  hours = Math.max(1, Math.min(336, Math.round(+hours || 24)));
  const h1 = Math.floor(now / 3600000), h0 = h1 - hours + 1, step = hours <= 48 ? 1 : 6;
  const d1 = Math.floor(now / 86400000), d0 = Math.floor((h0 * 3600000) / 86400000);
  const cmds = [];
  for (let h = h0; h <= h1; h++) cmds.push(['HGETALL', P + 'h:' + h]);
  for (let d = d0; d <= d1; d++) cmds.push(['HGETALL', P + 'sig:' + d]);
  cmds.push(['LRANGE', P + 'recent', 0, 59], ['TTL', P + 'sigs'], ['TTL', P + 'sigl']);
  const res = await redis(cmds);
  const nH = h1 - h0 + 1, nD = d1 - d0 + 1;
  const pairs = a => { const o = {}; if (Array.isArray(a)) for (let i = 0; i + 1 < a.length; i += 2) o[a[i]] = +a[i + 1] || 0; else if (a && typeof a === 'object') for (const [k, v] of Object.entries(a)) o[k] = +v || 0; return o; };
  const series = [], ready = {}, problems = {}, totals = { err: 0, loads: 0, ready: 0, errByPage: {}, loadsByPage: {} }, bands = { d: [0, 0, 0, 0, 0], p: [0, 0, 0, 0, 0] };
  let cur = null;
  for (let i = 0; i <= h1 - h0; i++) {
    const h = h0 + i, f = pairs(res[i]), t = Math.floor(h / step) * step * 3600000;
    if (!cur || cur.t !== t) { cur = { t, err: 0, prob: 0, loads: 0, readyN: 0, readyMs: 0 }; series.push(cur); }
    for (const [k, v] of Object.entries(f)) {
      const a = k.split(':');
      if (k === 'err') { cur.err += v; totals.err += v; }
      else if (a[0] === 'err' && a.length === 2) totals.errByPage[a[1]] = (totals.errByPage[a[1]] || 0) + v;
      else if (a[0] === 'prob' && a.length === 2) { cur.prob += v; problems[a[1]] = problems[a[1]] || { n: 0, d: 0, p: 0 }; problems[a[1]].n += v; }
      else if (a[0] === 'prob' && a.length === 3) { problems[a[1]] = problems[a[1]] || { n: 0, d: 0, p: 0 }; problems[a[1]][a[2] === 'p' ? 'p' : 'd'] += v; }
      else if (a[0] === 'load') { cur.loads += v; totals.loads += v; totals.loadsByPage[a[1]] = (totals.loadsByPage[a[1]] || 0) + v; }
      else if (a[0] === 'ready' && (a[1] === 'n' || a[1] === 'ms')) {
        const key = `${a[2]}:${a[3]}:${a[4]}`, r = ready[key] = ready[key] || { p: a[2], v: a[3], d: a[4], n: 0, ms: 0 };
        r[a[1]] += v; if (a[1] === 'n') { cur.readyN += v; totals.ready += v; } else cur.readyMs += v;
      } else if (a[0] === 'ready' && /^b\d$/.test(a[1])) { const b = +a[1].slice(1), d = a[3] === 'p' ? 'p' : 'd'; if (a[2] === 'village' && b < 5) bands[d][b] += v; }
    }
  }
  const sigCount = {};
  let otherErrors = 0; // (the errors of days that had more new kinds than they keep: counted, not listed)
  for (let i = 0; i < nD; i++) for (const [k, v] of Object.entries(pairs(res[nH + i]))) { if (k === OTHER) otherErrors += v; else sigCount[k] = (sigCount[k] || 0) + v; }
  const top = Object.entries(sigCount).sort((a, b) => b[1] - a[1]).slice(0, 25);
  let errors = [];
  if (top.length) {
    // each kind's sample from the oldest day it is kept in (16 days: so "first seen" is its first time in those days, and
    // the dashboard's new-error alert stays right), its last time from the newest day in the range; the undated hashes
    // from before samples were kept per day fill in until they end
    const ids = top.map(t => t[0]), kept = [];
    for (let d = d1 - KEEP_DAYS + 1; d <= d1; d++) kept.push(d);
    const rd = await redis([...kept.map(d => ['HMGET', P + 'sigs:' + d, ...ids]), ...Array.from({ length: nD }, (_, i) => ['HMGET', P + 'sigl:' + (d0 + i), ...ids]),
      ['HMGET', P + 'sigs', ...ids], ['HMGET', P + 'sigl', ...ids]]);
    const nK = kept.length, oldS = rd[nK + nD] || [], oldL = rd[nK + nD + 1] || [];
    const parse = x => { try { const v = x ? JSON.parse(x) : null; return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
    errors = top.map(([sig, n], i) => {
      let s = null, last = +oldL[i] || 0;
      for (const raw of [oldS[i], ...kept.map((_, j) => rd[j]?.[i])]) { const x = parse(raw); if (x && (!s || (+x.first || Infinity) < (+s.first || Infinity))) s = x; }
      for (let j = 0; j < nD; j++) last = Math.max(last, +rd[nK + j]?.[i] || 0);
      return { sig, n, last: last || null, ...(s || {}) };
    });
  }
  // the undated sample and last-seen hashes from before they were kept per day: nothing writes them now, and they end 16
  // days after the first read since (until then they fill in samples as above)
  const undated = [P + 'sigs', P + 'sigl'].filter((k, i) => +res[nH + nD + 1 + i] === -1);
  if (undated.length) try { await redis(undated.map(k => ['EXPIRE', k, KEEP_S])); } catch (e) {}
  const recent = (res[nH + nD] || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
  const readyList = Object.values(ready).map(r => ({ ...r, avgMs: r.n ? Math.round(r.ms / r.n) : null })).sort((a, b) => b.n - a.n);
  return { ok: true, env: ENV, at: now, hours, step, series: series.map(s => ({ t: s.t, err: s.err, prob: s.prob, loads: s.loads, readyMs: s.readyN ? Math.round(s.readyMs / s.readyN) : null, readyN: s.readyN })),
    totals, ready: readyList, readyBands: bands, problems, errors, otherErrors, recent };
}
