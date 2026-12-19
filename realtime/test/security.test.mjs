// node test/security.test.mjs   (env PORT, SPORT, KEEP=1 leaves the dev server running)
// The fixes from the security review before the rooms open to everyone (Dec 18). Starts the room server locally
// (wrangler dev --env dev, test keys, its own storage, small limits so they are reached with a few bots) and checks:
// names (no direction, invisible or control characters, two marks at most, no markup, slurs starred, nobody passes for
// the team) in the rooms, groups and event halls; reports from signed-in players only; floods of frames that are too big
// or binary closed like any other flood (4008); a full event hall (HALL_MAX, 3 here) turns others away with a reason
// (sfull, 4006) but never its hosts, its speakers or a page coming back for the same account; voice (a stand-in for the
// Realtime SFU as in voice.test.mjs): publishing again closes the old track first, PUB_MAX new sessions per account in
// PUB_WIN, then 'busy' without an SFU call, a failed publish leaves nothing marked as published; the public events list
// kept in the worker (EVENTS_CACHE_S, 3 here: a burst of asks reaches the desk once; an admin change shows at once);
// a slow control desk (the test-only admin command test-slow, TEST_HOOKS): players come in unchecked, move and read as
// anyone, but their chat, voice, reports, invites, searches, group and hall actions get 'retry' until the desk answers;
// then a ban sends them away (in the background soon after the join, or on their next such action) and a mute is told;
// filling a village: a copy past the copies limit only while someone is in it, GUEST_MAX guests (2 here) and IP_MAX
// sockets from one address (6 here; an IPv6 address by its /64) per copy, past those the next copy with room.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanName, impersonates } from '../src/chat.js';

const PORT = +process.env.PORT || 8805, SPORT = +process.env.SPORT || 8806, ROOT = fileURLToPath(new URL('..', import.meta.url));
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const PUB = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url');
const ADMIN = crypto.generateKeyPairSync('ed25519');
const ADMIN_PUB = ADMIN.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url');
const STATE = fs.mkdtempSync(path.join(os.tmpdir(), 'security-test-'));
const ticket = (o = {}) => {
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ v: 1, site: 'dev', sub: 'u:' + crypto.randomBytes(6).toString('hex'), n: 'Bot', k: 'discord', av: '', village: 'hub', look: { t: 'starter' }, iat: now, exp: now + 120, ...o })).toString('base64url');
  return body + '.' + crypto.sign(null, Buffer.from(body), privateKey).toString('base64url');
};
const uidOf = sub => crypto.createHash('sha256').update('rebel-universe:uid:v1:' + sub).digest('base64url').slice(0, 16);
let pass = 0, fail = 0;
const ok = (c, what, x) => { if (c) { pass++; console.log('  ok  ', what); } else { fail++; console.log('  FAIL', what, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function sock(url, t) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}${url}`, ['rebel-universe.v1', 't.' + t]);
    const b = { ws, msgs: [], waiters: [], closed: null, reason: '' };
    ws.onmessage = e => { const m = JSON.parse(e.data); for (const w of b.waiters) if (w(m)) return; b.msgs.push(m); };
    ws.onopen = () => resolve(b); ws.onerror = () => reject(new Error('socket error')); ws.onclose = e => { b.closed = e.code; b.reason = e.reason; };
    b.send = o => ws.send(typeof o === 'string' ? o : JSON.stringify(o));
    b.next = (pred, ms = 5000) => new Promise((yes, no) => {
      const i = b.msgs.findIndex(pred); if (i >= 0) return yes(b.msgs.splice(i, 1)[0]);
      const to = setTimeout(() => { b.waiters = b.waiters.filter(w => w !== f); no(new Error('timeout')); }, ms);
      const f = m => { if (!pred(m)) return false; clearTimeout(to); b.waiters = b.waiters.filter(w => w !== f); yes(m); return true; };
      b.waiters.push(f);
    });
    b.none = async (pred, ms = 700) => { await sleep(ms); return !b.msgs.some(pred); };
    b.close = () => { try { ws.close(); } catch (e) {} };
  });
}
// an account (sub, its code u), its tickets, and its sockets: the room of a village, a group, an event's hall
function who(n, o = {}) {
  const sub = o.sub || 'u:' + crypto.randomBytes(6).toString('hex');
  const P = { n, sub, u: uidOf(sub), o, t: (x = {}) => ticket({ sub, n, ...o, ...x }) };
  P.join = async (village = 'hub', q = '') => { P.room = await sock(`/v1/room?village=${village}${q}`, P.t({ village })); P.hi = await P.room.next(m => m.t === 'hi'); P.id = P.hi.you; return P; };
  P.group = async id => { P.g = await sock('/v1/group?id=' + id, P.t()); P.ghi = await P.g.next(m => m.t === 'ghi'); return P.g; };
  P.enter = async id => { P.s = await sock('/v1/stage?id=' + id, P.t()); P.shi = await P.s.next(m => m.t === 'shi'); return P.s; };
  P.close = () => { P.room?.close(); P.g?.close(); P.s?.close(); };
  return P;
}
const command = (cmd, args = {}) => {
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ v: 1, typ: 'mp-admin', site: 'dev', cmd, args, iat: now, exp: now + 60, nonce: crypto.randomBytes(12).toString('base64url') })).toString('base64url');
  return body + '.' + crypto.sign(null, Buffer.from(body), ADMIN.privateKey).toString('base64url');
};
const admin = async (cmd, args) => (await fetch(`http://127.0.0.1:${PORT}/v1/admin`, { method: 'POST', body: command(cmd, args) })).json();
// the server's close: the socket closing (local wrangler dev leaves a close the room starts outside a socket event half
// done, so the page itself also closes on a kick: see village-multiplayer.js)
const closing = async (b, ms = 3000) => { const t0 = Date.now(); while (b.closed == null && b.ws.readyState < 2 && Date.now() - t0 < ms) await sleep(50); return b.closed != null || b.ws.readyState >= 2; };
const CLUB = { village: 'hub', room: 'hub_comedy_club', label: "Antthony's Comedy Club" };
// the stand-in SFU (sdp strings only; a track with mid 'bad' is refused), every call kept
const sfu = { sessions: new Map(), calls: [], token: 'test-secret' }; let mid = 0;
const srv = http.createServer(async (req, res) => {
  const body = await new Promise(r => { let b = ''; req.on('data', d => (b += d)); req.on('end', () => r(b)); });
  const send = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.headers.authorization !== 'Bearer ' + sfu.token) return send(401, { errorCode: 'unauthorized' });
  const m = /^\/v1\/apps\/[^/]+\/sessions\/(new|([^/]+)\/(tracks\/new|renegotiate|tracks\/close))$/.exec(req.url); if (!m) return send(404, {});
  let b = null; try { b = body ? JSON.parse(body) : null; } catch (e) {}
  const op = m[1] === 'new' ? 'new' : m[3] === 'tracks/new' ? 'tracks' : m[3] === 'renegotiate' ? 'reneg' : 'close';
  sfu.calls.push({ op, id: m[2] || null, body: b });
  if (op === 'new') { const id = crypto.randomBytes(8).toString('hex'); sfu.sessions.set(id, { local: new Map() }); return send(200, { sessionId: id }); }
  const ss = sfu.sessions.get(m[2]); if (!ss) return send(404, { errorCode: 'not_found_session_error' });
  if (op === 'tracks' && b?.sessionDescription?.type === 'offer') {
    if ((b.tracks || []).some(t => t.mid === 'bad')) return send(200, { sessionDescription: { type: 'answer', sdp: 'answer' }, tracks: b.tracks.map(t => ({ mid: t.mid, errorCode: 'bad_track' })) });
    for (const t of b.tracks || []) ss.local.set(t.trackName, t.mid);
    return send(200, { sessionDescription: { type: 'answer', sdp: 'answer' }, tracks: b.tracks.map(t => ({ mid: t.mid, trackName: t.trackName })) });
  }
  if (op === 'tracks') { const out = (b?.tracks || []).map(t => sfu.sessions.get(t.sessionId)?.local.has(t.trackName) ? { mid: String(++mid), trackName: t.trackName, sessionId: t.sessionId } : { trackName: t.trackName, sessionId: t.sessionId, errorCode: 'not_found_track_error' }); return send(200, { requiresImmediateRenegotiation: out.some(o => o.mid), sessionDescription: { type: 'offer', sdp: 'offer' }, tracks: out }); }
  return send(200, { tracks: [] });
}).listen(SPORT, '127.0.0.1');
const OFFER = 'v=0\r\n' + 'a=x'.repeat(300);
// a raw socket that says where it comes from (CF-Connecting-IP: local wrangler keeps it when it is sent): its hello (the
// first text frame), the socket kept open until destroyed
const rawJoin = (village, t, ip, q = '') => new Promise(res => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path: `/v1/room?village=${village}${q}`, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), 'Sec-WebSocket-Protocol': 'rebel-universe.v1, t.' + t, 'CF-Connecting-IP': ip } });
  req.on('upgrade', (r, sock, head) => {
    let buf = Buffer.from(head || []);
    const parse = () => {
      while (buf.length >= 2) {
        const op = buf[0] & 15; let len = buf[1] & 127, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        const body = buf.subarray(off, off + len); buf = buf.subarray(off + len);
        if (op === 1) { let m = null; try { m = JSON.parse(body.toString()); } catch (e) {} if (m && m.t === 'hi') { sock.removeAllListeners('data'); sock.resume(); return res({ sock, hi: m }); } }
      }
    };
    sock.on('data', d => { buf = Buffer.concat([buf, d]); parse(); }); parse();
  });
  req.on('response', r => { r.resume(); res({ status: r.statusCode }); });
  req.on('error', e => res({ error: e.message }));
  req.end();
});
// a raw upgrade request: the status the worker answers (101 / 4xx / 5xx)
const upgrade = (p, headers = {}) => new Promise(res => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path: p, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), ...headers } });
  req.on('upgrade', (r, sock) => { sock.destroy(); res({ status: 101 }); });
  req.on('response', r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res({ status: r.statusCode, body: b })); });
  req.on('error', e => res({ status: 0, error: e.message }));
  req.end();
});

console.log('names (chat.js cleanName, no server)');
const U = 'Ab3dEfGhIjKlMnOp';
ok(cleanName('Mi\u200bgu\ufeffel', U) === 'Miguel', 'zero-width characters go');
ok(cleanName('evil\u202egnp.exe', U) === 'evilgnp.exe' && cleanName('a\u2066b\u2069c\u202ad', U) === 'abcd', 'direction overrides and isolates go');
ok(cleanName('Tab\there\nnew\u0007line', U) === 'Tab here new line', 'control characters become a space, one line');
ok(cleanName('  lots    of   space ', U) === 'lots of space', 'whitespace collapsed and trimmed');
{ const z = cleanName('Z\u0301\u0302\u0303\u0304\u0305alg\u0306\u0307\u0308\u0309o', U); ok(!/\p{M}{3}/u.test(z) && z.startsWith('\u0179'), 'stacked marks: two at most on a letter', z); }
ok(cleanName('\u0301\u0301hi', U) === 'hi', 'marks with no letter under them go');
ok(cleanName('<b>Bold</b>', U) === 'Bold' && cleanName('a<script>alert(1)</script>b', U) === 'a alert(1) b', 'markup tags go');
ok(cleanName('I <3 ants', U) === 'I \u20393 ants' && !/[<>]/.test(cleanName('<img src=x onerror=alert(1)//', U)), 'a lone < or > is never sent (‹ ›)');
ok(cleanName('x'.repeat(60), U).length === 40, '40 characters at most');
ok(cleanName('nigger', U) === 'n*****' && cleanName('f u c k you', U) === 'f*** you', 'slurs and swear words starred (spaced-out letters too)');
for (const n of ['Rebel Ants Team', 'rebel_ants-team!', 'Ant-Thony', 'AntThony2', 'Moderator Max', 'ADMIN', 'Administrator', 'The Official One', 'Staff', 'Mod', 'MOD!', 'm0d', '4dm1n', 'St4ff', '\u1d00\u1d05\u1d0d\u026a\u0274', '\u0430dmin', '\u0391D\u039c\u0399\u039d', '\ud835\udcd0\ud835\udced\ud835\udcf6\ud835\udcf2\ud835\udcf7', '\uff2d\uff4f\uff44', 'Ad\u200bmin', 'A d m i n', 'S.T.A.F.F', 'Admin_Bob', 'AdminBob', 'xXAdminXx', 'St@ff', 'Admin2', 'Head Mods', 'TheRebelAntsTeam'])
  ok(cleanName(n, U) === 'Rebel Ab3d', `"${n}" passes for the team: "Rebel " + the first 4 characters of the account's code`, cleanName(n, U));
for (const n of ['Anthony', 'Modding', 'Badminton', 'Staffordshire', 'Unofficial', 'Admiral Ant', 'Moderato', 'Miguel', 'vitalik.eth', 'Rebel #262', 'Nguy\u1ec5n V\u0103n A', '\u0645\u062d\u0645\u062f', '\ud83d\udc1c Ant Fan \ud83d\udc1c'])
  ok(cleanName(n, U) === n.normalize('NFKC') && !impersonates(n), `"${n}" stays as it is`, cleanName(n, U));
ok(cleanName('', U) === 'Rebel' && cleanName('   \u200b\u3164\u2800', U) === 'Rebel' && cleanName(undefined, U) === 'Rebel' && cleanName(42, U) === 'Rebel', 'nothing left: Rebel');
ok(['Mi\u200bguel', 'Rebel Ants Team', 'f u c k', 'x'.repeat(60), 'Z\u0301\u0302\u0303\u0304', '<b>B</b>'].every(n => cleanName(cleanName(n, U), U) === cleanName(n, U)), 'cleaning a clean name changes nothing');

const dev = spawn(ROOT + 'node_modules/.bin/wrangler', ['dev', '--env', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', `TICKET_KEYS:${JSON.stringify({ dev: [PUB] })}`, '--var', `ADMIN_KEYS:${JSON.stringify({ dev: [ADMIN_PUB] })}`, '--var', 'ALLOW_NO_ORIGIN:1',
  '--var', 'HALL_MAX:3', '--var', 'EVENTS_CACHE_S:3', '--var', 'TEST_HOOKS:1', '--var', 'RECHECK_MS:1500', '--var', 'GUEST_MAX:2', '--var', 'IP_MAX:6', '--var', 'COPIES_CACHE_S:1', '--var', `REALTIME_API:http://127.0.0.1:${SPORT}/v1`, '--var', 'REALTIME_APP_ID:testapp', '--var', `REALTIME_APP_SECRET:${sfu.token}`, '--persist-to', STATE, '--show-interactive-dev-session=false', '--log-level', 'warn'],
  { cwd: ROOT, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
const stop = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch (e) {} try { srv.close(); } catch (e) {} };
process.on('exit', () => { if (!process.env.KEEP) { stop(); try { fs.rmSync(STATE, { recursive: true, force: true }); } catch (e) {} } });
let out = ''; dev.stdout.on('data', d => (out += d)); dev.stderr.on('data', d => (out += d));
try { await fetch(`http://127.0.0.1:${PORT}/v1/health`); console.log(`port ${PORT} is already in use`); process.exit(1); } catch (e) {}
const t0 = Date.now(); let up = false;
while (Date.now() - t0 < 90000 && !up) { await sleep(500); try { up = (await fetch(`http://127.0.0.1:${PORT}/v1/health`)).ok; } catch (e) {} }
if (!up) { console.log('dev server did not start\n' + out.slice(-3000)); stop(); process.exit(1); }
console.log('dev server up in', ((Date.now() - t0) / 1000).toFixed(1), 's');
try {
  console.log('names in the rooms, groups and event halls');
  const Ev = who('Ev\u202eil\u200b <b>One</b>'), Team = who('Rebel Ants Team'), Fan = who('Plain Fan'), Gt = who('\u0410dmin', { k: 'guest', sub: 'g:' + crypto.randomBytes(6).toString('hex') });
  await Fan.join('kenshi'); await Ev.join('kenshi'); await Team.join('kenshi'); await Gt.join('kenshi');
  ok(Gt.hi.peers.find(p => p.u === Ev.u)?.n === 'Evil One' && Gt.hi.peers.find(p => p.u === Team.u)?.n === 'Rebel ' + Team.u.slice(0, 4), "the hello's peers: the names cleaned, the team's name not taken", Gt.hi.peers.map(p => p.n));
  const j = await Fan.room.next(m => m.t === 'j' && m.u === Gt.u); ok(j.n === 'Rebel ' + Gt.u.slice(0, 4), 'a guest called "\u0410dmin" (a Cyrillic A) comes in as Rebel + its code', j.n);
  Team.room.send({ t: 'c', ch: 'v', x: 'hello all' });
  const c1 = await Fan.room.next(m => m.t === 'c'); ok(c1.m.n === 'Rebel ' + Team.u.slice(0, 4) && c1.m.x === 'hello all', 'a chat line carries the cleaned name', c1.m);
  const N2 = who('Late Fan'); await N2.join('kenshi');
  ok(N2.hi.hist.some(m => m.n === 'Rebel ' + Team.u.slice(0, 4)) && !JSON.stringify(N2.hi).includes('Rebel Ants Team'), 'the history a newcomer gets has it too');
  const ga = await Ev.group('new'), gid = Ev.ghi.g; ga.send({ t: 'gi', u: Team.u, n: 'Team' }); await ga.next(m => m.t === 'gi');
  await Team.group(gid);
  ok(Team.ghi.members.every(m => m.n === 'Evil One' || m.n === 'Rebel ' + Team.u.slice(0, 4)), 'a group: the members\' names cleaned', Team.ghi.members.map(m => m.n));
  const now = Date.now(), ev = await admin('event-save', { title: 'Names Night', place: CLUB, starts: now - 60000, ends: now + 3600000 });
  await Ev.enter(ev.ev.id); await Fan.enter(ev.ev.id);
  Ev.s.send({ t: 'sc', x: 'hi hall' });
  ok((await Fan.s.next(m => m.t === 'sc')).m.n === 'Evil One', 'an event hall: chat lines carry the cleaned name');

  console.log('reports: signed-in players only');
  Gt.room.send({ t: 'rp', i: c1.m.i, why: 'abuse' });
  ok((await Gt.room.next(m => m.t === 'cx' || m.t === 'rpok')).why === 'guest', 'a guest\'s report in a room: refused (cx guest)');
  Gt.room.send({ t: 'rp', id: Team.id, why: 'spam' });
  ok((await Gt.room.next(m => m.t === 'cx' || m.t === 'rpok')).why === 'guest', 'a guest\'s report of a player: refused too');
  const lineI = (await Ev.s.next(m => m.t === 'sc')).m.i;
  await Gt.enter(ev.ev.id); Gt.s.send({ t: 'rp', i: lineI, why: 'abuse' });
  ok((await Gt.s.next(m => m.t === 'scx' || m.t === 'rpok')).why === 'guest', 'a guest\'s report in an event hall: refused (scx guest)');
  Fan.room.send({ t: 'rp', i: c1.m.i, why: 'abuse' });
  ok((await Fan.room.next(m => m.t === 'cx' || m.t === 'rpok')).t === 'rpok', 'a signed-in player\'s report: taken');
  await sleep(300);
  const rps = await admin('reports');
  ok(rps.rows.filter(r => r.room === 'dev:kenshi:1').length === 1 && !rps.rows.some(r => r.by?.k === 'guest'), 'the desk has the signed-in report only', rps.rows.map(r => r.by));
  for (const P of [Ev, Team, Fan, Gt, N2]) P.close();

  console.log('floods: every frame counts (too big, binary)');
  const W = who('Watcher'), Big = who('Big Frames'), Bin = who('Binary Frames'), Few = who('A Few Big Ones');
  await W.join('bushi'); await Big.join('bushi'); await Bin.join('bushi'); await Few.join('bushi');
  for (let k = 0; k < 5; k++) Few.room.send('x'.repeat(2000));
  await sleep(500); ok(Few.room.ws.readyState === 1 && Few.room.closed == null, 'a few frames over 1 KB: dropped, the socket stays');
  for (let k = 0; k < 120; k++) Big.room.send('{"t":"s","pad":"' + 'x'.repeat(2000) + '"}');
  await sleep(800); ok(Big.room.closed === 4008, 'a flood of frames over 1 KB closes the socket (4008)', Big.room.closed);
  ok((await W.room.next(m => m.t === 'l' && m.id === Big.id).catch(() => null))?.id === Big.id, 'the others hear it leave at once');
  for (let k = 0; k < 120; k++) Bin.room.ws.send(new Uint8Array(64));
  await sleep(800); ok(Bin.room.closed === 4008, 'a flood of binary frames closes the socket (4008)', Bin.room.closed);
  ok((await W.room.next(m => m.t === 'l' && m.id === Bin.id).catch(() => null))?.id === Bin.id, 'and it leaves');
  const ev2 = await admin('event-save', { title: 'Flood Night', place: CLUB, starts: Date.now() - 60000, ends: Date.now() + 3600000 });
  const Hb = who('Hall Flood'), Hw = who('Hall Watch'); await Hw.enter(ev2.ev.id); await Hb.enter(ev2.ev.id);
  await Hw.s.next(m => m.t === 'sn' && m.n === 2, 6000); Hw.s.msgs.length = 0;
  for (let k = 0; k < 120; k++) Hb.s.send('x'.repeat(2000));
  await sleep(800); ok(Hb.s.closed === 4008, 'an event hall: a flood of big frames closes the socket (4008)', Hb.s.closed);
  ok((await Hw.s.next(m => m.t === 'sn' && m.n === 1, 6000).catch(() => null))?.n === 1, 'and the hall counts it out');
  const ga2 = await W.group('new'), gid2 = W.ghi.g; ga2.send({ t: 'gi', u: Few.u, n: 'Few' }); await ga2.next(m => m.t === 'gi');
  await Few.group(gid2);
  for (let k = 0; k < 120; k++) Few.g.ws.send(new Uint8Array(64));
  await sleep(800); ok(Few.g.closed === 4008, 'a group: a flood of binary frames closes the socket (4008)', Few.g.closed);
  ok((await W.g.next(m => m.t === 'gon' && m.u === Few.u && m.on === false).catch(() => null)) != null, 'the group sees the member go offline');
  for (const P of [W, Big, Bin, Few, Hb, Hw]) P.close();
  await admin('event-delete', { id: ev.ev.id }); await admin('event-delete', { id: ev2.ev.id });

  console.log('a full event hall (HALL_MAX 3 here)');
  const ev3 = await admin('event-save', { title: 'Packed Night', place: CLUB, starts: Date.now() - 60000, ends: Date.now() + 3600000 });
  const Hh = who('Hosty'), A1 = who('Aud One'), A2 = who('Aud Two'), A3 = who('Aud Three'), A4 = who('Aud Four'), A5 = who('Aud Five');
  await admin('event-host', { id: ev3.ev.id, sub: Hh.sub, u: Hh.u, n: 'Hosty' });
  await A1.enter(ev3.ev.id); await A2.enter(ev3.ev.id); await A3.enter(ev3.ev.id);
  const s4 = await sock('/v1/stage?id=' + ev3.ev.id, A4.t()), f4 = await s4.next(m => m.t === 'sfull' || m.t === 'shi').catch(() => null); await sleep(500);
  ok(f4?.t === 'sfull' && f4.id === ev3.ev.id && f4.max === 3 && f4.title === 'Packed Night' && s4.closed === 4006 && s4.reason === 'full', 'three in: the fourth is told the hall is full (sfull) and closed 4006', [f4, s4.closed, s4.reason]);
  const A2b = await sock('/v1/stage?id=' + ev3.ev.id, A2.t()), h2b = await A2b.next(m => m.t === 'shi' || m.t === 'sfull').catch(() => null);
  ok(h2b?.t === 'shi' && h2b.n === 3, 'a page coming back for the same account gets in (its old socket goes)', h2b);
  await sleep(300); ok(A2.s.closed === 4001 || A2.s.msgs.some(m => m.t === 'sdup'), '(the old socket is told)');
  await Hh.enter(ev3.ev.id); ok(Hh.shi?.host === true && Hh.shi.n === 4, 'the host still gets in', Hh.shi?.n);
  A1.s.send({ t: 'hand', on: true }); await Hh.s.next(m => m.t === 'shands' && m.hands.some(h => h.u === A1.u));
  Hh.s.send({ t: 'up', u: A1.u }); await A3.s.next(m => m.t === 'sspk' && m.speakers.some(x => x.u === A1.u));
  A1.s.close(); await sleep(600);
  const s5 = await sock('/v1/stage?id=' + ev3.ev.id, A5.t()), f5 = await s5.next(m => m.t === 'sfull' || m.t === 'shi').catch(() => null);
  ok(f5?.t === 'sfull', 'full again (three audience sockets): someone new is turned away', f5?.t);
  await A1.enter(ev3.ev.id); ok(A1.shi?.t === 'shi' && A1.shi.speakers.some(x => x.u === A1.u), 'a speaker on stage comes back in, full or not');
  for (const P of [Hh, A1, A2, A3]) P.close(); A2b.close();
  await admin('event-delete', { id: ev3.ev.id });

  console.log('voice: one producer session at a time, a few new ones per account');
  const V = who('Voicey'), V2 = who('Other Voice'), Lis = who('Listener');
  await V.join('sohei'); await V2.join('sohei'); await Lis.join('sohei');
  const calls0 = sfu.calls.length;
  for (let k = 1; k <= 6; k++) { V.room.send({ t: 'vp', sdp: OFFER, mid: String(k) }); const r = await V.room.next(m => m.t === 'vp'); if (r.no) { ok(false, 'publish ' + k, r); break; } }
  const made = sfu.calls.slice(calls0);
  const news = made.filter(c => c.op === 'new').length, closes = made.filter(c => c.op === 'close');
  ok(news === 6, 'six publishes: six producer sessions', news);
  ok(closes.length === 5 && closes.every(c => c.body.force === true && c.body.tracks.length === 1), 'each publish again closed the old track first (5 closes)', closes.map(c => c.body));
  const before7 = sfu.calls.length;
  V.room.send({ t: 'vp', sdp: OFFER, mid: '7' });
  ok((await V.room.next(m => m.t === 'vp')).no === 'busy' && sfu.calls.length === before7, 'the seventh in 10 minutes: busy, and the SFU is not asked', sfu.calls.length - before7);
  V.room.close(); await sleep(400); await V.join('sohei');
  V.room.send({ t: 'vp', sdp: OFFER, mid: '8' });
  ok((await V.room.next(m => m.t === 'vp')).no === 'busy', 'a new socket for the same account: still busy (counted per account)');
  V2.room.send({ t: 'vp', sdp: OFFER, mid: '1' });
  ok(!(await V2.room.next(m => m.t === 'vp')).no, 'another account publishes as usual');
  ok((await Lis.room.next(m => m.t === 'vo' && m.key === V2.id && m.on)).on, '(the others are told it has a voice)');
  V2.room.send({ t: 'vp', sdp: OFFER, mid: 'bad' });
  ok((await V2.room.next(m => m.t === 'vp')).no === 'sfu', 'publishing again, refused by the SFU: sfu');
  ok((await Lis.room.next(m => m.t === 'vo' && m.key === V2.id && m.on === false).catch(() => null)) != null, 'the others are told its voice is off (its old track was closed first)');
  const Late = who('Late Listener'); await Late.join('sohei');
  ok(!Late.hi.peers.find(x => x.id === V2.id)?.vo, 'a newcomer\'s hello does not mark it as published', Late.hi.peers.find(x => x.id === V2.id));
  for (const P of [V, V2, Lis, Late]) P.close();

  console.log('the public events list, kept in the worker');
  const evs = async origin => { const r = await fetch(`http://127.0.0.1:${PORT}/v1/events`, origin ? { headers: { origin } } : {}); return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
  const ev4 = await admin('event-save', { title: 'Cached Night', place: CLUB, starts: Date.now() - 60000, ends: Date.now() + 3600000 });
  const l1 = await evs();
  ok(l1.status === 200 && l1.live.some(e => e.id === ev4.ev.id), 'an event just made is on the list at once (the admin command passed through: the kept list forgotten)', l1.live);
  const burst = await Promise.all(Array.from({ length: 40 }, () => evs()));
  ok(burst.every(b => b.status === 200 && b.now === l1.now), 'forty asks at once: one answer from the desk (the same "now" in all)', [...new Set(burst.map(b => b.now))]);
  await sleep(1200); const l2 = await evs('http://127.0.0.1:8765'), l3 = await evs('https://evil.example');
  ok(l2.now === l1.now && l2.cors === 'http://127.0.0.1:8765' && !l3.cors, 'a second later: still the kept answer, CORS per ask (an allowed origin, not another site)', [l2.now, l2.cors, l3.cors]);
  await sleep(2300); const l4 = await evs();
  ok(l4.now > l1.now && l4.live.some(e => e.id === ev4.ev.id), 'after EVENTS_CACHE_S the desk is asked again', [l1.now, l4.now]);
  await admin('event-delete', { id: ev4.ev.id });
  ok(!(await evs()).live.some(e => e.id === ev4.ev.id), 'deleted: gone from the list at once');

  console.log('a slow control desk: players come in unchecked');
  ok((await admin('test-slow', { secs: 1, ms: 1 })).ok, '(the test hook is on here: TEST_HOOKS)');
  const Wt = who('Desk Watch'), Bn = who('Banned Idle'), Bc = who('Banned Chatty'), Mt = who('Muted Max'), Ck = who('Clean Kim');
  const G1 = who('Group Lead'), G2 = who('Group Two'), G3 = who('Group Maker'), Hsam = who('Hall Sam'), Hban = who('Hall Banned');
  for (const P of [Bn, Bc, Hban]) await admin('ban', { sub: P.sub, hours: 1, n: P.n });
  await admin('mute', { sub: Mt.sub, minutes: 10, n: Mt.n });
  await Wt.join('ashigaru');
  const gs = await G1.group('new'), gidS = G1.ghi.g; gs.send({ t: 'gi', u: G2.u, n: 'G2' }); await gs.next(m => m.t === 'gi');
  const ev5 = await admin('event-save', { title: 'Slow Desk Night', place: CLUB, starts: Date.now() - 60000, ends: Date.now() + 3600000 });
  // a banned account that just stands there: the background check sends it away once the desk answers again
  await admin('test-slow', { secs: 60, ms: 4000 });
  const tj = Date.now(); await Bn.join('ashigaru');
  ok(Bn.hi?.t === 'hi' && Date.now() - tj >= 2000, 'the desk does not answer in time: a banned account comes in all the same (after 2.5 s)', Date.now() - tj);
  await admin('test-slow', { secs: 0 });
  const kb = await Bn.room.next(m => m.t === 'kick', 8000).catch(() => null);
  ok(kb?.why === 'banned' && kb.until > Date.now(), 'soon after, the background check finds the ban: told (kick, banned)', kb);
  ok(await closing(Bn.room) && (await Wt.room.next(m => m.t === 'l' && m.id === Bn.id).catch(() => null)) != null, 'and closed (4003): the others see it go', Bn.room.closed);
  // the desk slow again: what waits for it
  await admin('test-slow', { secs: 60, ms: 4000 });
  await Bc.join('ashigaru'); await Mt.join('ashigaru'); await Ck.join('ashigaru');
  ok([Bc, Mt, Ck].every(P => P.hi?.t === 'hi') && Mt.hi.mute === 0, 'a banned, a muted and a clean account come in unchecked (the mute not known yet)');
  Ck.room.send({ t: 's', p: [3, 0, 3], r: 0, a: 'idle', i: null, f: 1 });
  ok((await Wt.room.next(m => m.t === 'u' && m.id === Ck.id).catch(() => null)) != null, 'unchecked players move as anyone');
  Ck.room.send({ t: 'c', ch: 'v', x: 'hello while the desk sleeps' }); Ck.room.send({ t: 'rp', id: Wt.id, why: 'spam' });
  Ck.room.send({ t: 'vp', sdp: OFFER, mid: '1' }); Ck.room.send({ t: 'find', q: 'desk' }); Ck.room.send({ t: 'gx', u: Wt.u, g: gidS });
  const rc1 = await Ck.room.next(m => m.t === 'cx', 8000).catch(() => null), rc2 = await Ck.room.next(m => m.t === 'cx', 8000).catch(() => null);
  ok(rc1?.why === 'retry' && rc2?.why === 'retry', 'the chat and a report: refused, try again (cx retry)', [rc1, rc2]);
  ok((await Ck.room.next(m => m.t === 'vp').catch(() => null))?.no === 'retry', 'voice: vp no retry');
  ok((await Ck.room.next(m => m.t === 'found').catch(() => null))?.why === 'retry', 'a search: found why retry');
  ok((await Ck.room.next(m => m.t === 'gxr').catch(() => null))?.why === 'retry', 'a far invite: gxr why retry');
  ok(await Wt.room.none(m => m.t === 'c', 300), 'nobody got the line');
  await G2.group(gidS); ok(G2.ghi?.t === 'ghi', 'a member invited earlier opens the group (unchecked)');
  G2.g.send({ t: 'gc', x: 'group hi' }); ok((await G2.g.next(m => m.t === 'gcx', 8000).catch(() => null))?.why === 'retry', 'the group chat: gcx retry');
  G2.g.send({ t: 'gp', v: 'ashigaru', c: 1, i: null, p: [1, 2] });
  ok((await gs.next(m => m.t === 'gp' && m.u === G2.u).catch(() => null)) != null, 'where they are still reaches the group');
  ok((await upgrade('/v1/group?id=new', { 'Sec-WebSocket-Protocol': `rebel-universe.v1, t.${G3.t()}` })).status === 503, 'a new group is not made while the desk does not answer (503: it counts the groups an account makes)');
  await Hsam.enter(ev5.ev.id); await Hban.enter(ev5.ev.id);
  ok(Hsam.shi?.t === 'shi' && Hban.shi?.t === 'shi', 'an event hall lets them in (unchecked, a banned one too)');
  Hsam.s.send({ t: 'sc', x: 'hall hi' }); Hsam.s.send({ t: 'hand', on: true });
  const sx1 = await Hsam.s.next(m => m.t === 'scx', 8000).catch(() => null), sx2 = await Hsam.s.next(m => m.t === 'scx', 8000).catch(() => null);
  ok(sx1?.why === 'retry' && sx2?.why === 'retry', 'the hall: its chat and a raised hand get scx retry', [sx1, sx2]);
  // the desk answers again: each next action asks it and goes through, or the ban / mute applies
  await admin('test-slow', { secs: 0 });
  Ck.room.send({ t: 'c', ch: 'v', x: 'hello again' });
  ok((await Wt.room.next(m => m.t === 'c' && m.m.id === Ck.id).catch(() => null))?.m.x === 'hello again', 'the desk answers: the clean player\'s chat goes through');
  Mt.room.send({ t: 'c', ch: 'v', x: 'can I talk' });
  const cmM = await Mt.room.next(m => m.t === 'cm').catch(() => null), cxM = await Mt.room.next(m => m.t === 'cx').catch(() => null);
  ok(cmM?.until > Date.now() && cxM?.why === 'muted', 'the muted one is told (cm) and cannot write (muted)', [cmM, cxM]);
  Bc.room.send({ t: 'c', ch: 'v', x: 'let me in' });
  const kc = await Bc.room.next(m => m.t === 'kick').catch(() => null);
  ok(kc?.why === 'banned' && await closing(Bc.room), 'the banned one is sent away (kick banned, closed 4003)', [kc, Bc.room.closed]);
  ok(await Wt.room.none(m => m.t === 'c' && m.m.id === Bc.id, 300), '(its line reached nobody)');
  G2.g.send({ t: 'gc', x: 'group hi again' });
  ok((await gs.next(m => m.t === 'gc' && m.m.u === G2.u).catch(() => null))?.m.x === 'group hi again', 'the group chat goes through');
  Hsam.s.send({ t: 'sc', x: 'hall hi again' });
  ok((await Hban.s.next(m => m.t === 'sc' && m.m.u === Hsam.u).catch(() => null))?.m.x === 'hall hi again', 'the hall chat goes through');
  Hban.s.send({ t: 'hand', on: true });
  const kh = await Hban.s.next(m => m.t === 'kick', 8000).catch(() => null);
  ok(kh?.why === 'banned' && await closing(Hban.s), 'the banned one in the hall is sent away (kick banned, closed 4003)', [kh, Hban.s.closed]);
  for (const P of [Wt, Bn, Bc, Mt, Ck, G1, G2, Hsam, Hban]) P.close();
  await admin('event-delete', { id: ev5.ev.id });

  console.log('filling a village: sockets from one address (IP_MAX 6 here)');
  const raws = [], rj = async (ip, q) => { const r = await rawJoin('wokou', ticket({ village: 'wokou' }), ip, q); if (r.sock) raws.push(r.sock); return r.hi?.room?.copy ?? r.status ?? r.error; };
  const a6 = []; for (let k = 0; k < 6; k++) a6.push(await rj('203.0.113.7'));
  ok(a6.every(c => c === 1), 'six sockets from one address: copy 1', a6);
  ok(await rj('203.0.113.7') === 2, 'the seventh from that address goes to copy 2');
  ok(await rj('198.51.100.9') === 1, 'another address still gets copy 1');
  ok(await rj('::ffff:203.0.113.7') === 2, 'the same IPv4 address written as IPv6 counts as the same (copy 2)');
  const v6 = []; for (let k = 1; k <= 6; k++) v6.push(await rj('2001:db8:5:5::' + k));
  ok(v6.every(c => c === 1), 'six IPv6 addresses of one /64: copy 1', v6);
  ok(await rj('2001:db8:5:5:ffff:1:2:3') === 2 && await rj('2001:db8:5:6::1') === 1, 'another address in that /64 goes to copy 2, another /64 gets copy 1');
  for (const x of raws) x.destroy(); await sleep(500);

  console.log('filling a village: guests (GUEST_MAX 2 here)');
  const gsub = () => 'g:' + crypto.randomBytes(6).toString('hex');
  const Ga = who('Guest A', { k: 'guest', sub: gsub() }), Gb = who('Guest B', { k: 'guest', sub: gsub() }), Gc = who('Guest C', { k: 'guest', sub: gsub() }), Sg = who('Signed Sal');
  await Ga.join('warrior'); await Gb.join('warrior'); await Gc.join('warrior'); await Sg.join('warrior');
  ok(Ga.hi.room.copy === 1 && Gb.hi.room.copy === 1 && Gc.hi.room.copy === 2, 'two guests fill copy 1\'s guest places: the third guest goes to copy 2', [Ga.hi.room.copy, Gb.hi.room.copy, Gc.hi.room.copy]);
  ok(Sg.hi.room.copy === 1, 'a signed-in player still gets copy 1');
  const GbRoom = Gb.room; await Gb.join('warrior');
  ok(Gb.hi.room.copy === 1, 'a guest page coming back takes its old socket\'s place in copy 1', Gb.hi.room);
  for (const P of [Ga, Gb, Gc, Sg]) P.close(); GbRoom.close();

  console.log('filling a village: a copy asked for past the copies limit');
  ok((await admin('cfg-set', { copies: 2 })).cfg.copies === 2, 'copies set to 2'); await sleep(1300);
  const Kp = who('Copy Two'), Kf = who('Friend Of Two'), Kx = who('Far Copy'), Ky = who('Empty Copy');
  await Kp.join('buke', '&copy=2'); ok(Kp.hi.room.copy === 2, 'within the limit: copy 2 asked for, copy 2 (as before)');
  await admin('cfg-set', { copies: 1 }); await sleep(1300);
  await Kf.join('buke', '&copy=2'); ok(Kf.hi.room.copy === 2 && Kf.hi.peers.some(x => x.u === Kp.u), 'past the limit (1) a copy someone is in still opens (Go to them)', Kf.hi.room);
  await Kx.join('buke', '&copy=9'); ok(Kx.hi.room.copy === 1, 'an empty copy past the limit: placed as anyone else (copy 1)', Kx.hi.room);
  const on9 = await admin('online');
  ok(!on9.rooms.some(r => r.room === 'dev:buke:9'), 'copy 9 was never opened', on9.rooms.map(r => r.room));
  Kp.close(); Kf.close(); await sleep(500);
  await Ky.join('buke', '&copy=2'); ok(Ky.hi.room.copy === 1, 'once copy 2 is empty, asking for it past the limit: copy 1', Ky.hi.room);
  for (const P of [Kx, Ky]) P.close();
  await admin('cfg-set', { copies: 24 }); await sleep(1300);
} catch (e) { fail++; console.log('  FAIL (threw)', e.stack || e); }
console.log(`\n${pass} passed, ${fail} failed`);
if (fail && process.env.LOGS) console.log('--- dev server output ---\n' + out.slice(-4000));
if (!process.env.KEEP) stop();
await sleep(300);
process.exit(fail ? 1 : 0);
