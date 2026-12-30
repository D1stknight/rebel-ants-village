// The Sherwood Forge (admin): the Sherwood characters on Miguel's bench, each with its rig, its original sculpt and its
// moves pack, the notes pinned to a moment of a move, the hand settings and where it stands. One list for both sites.
//   GET                              -> { ok, records: [...] }
//   GET ?file=<id>&part=<k>          -> that piece of a file (decrypted, admins only, never cached)
//   POST { op:'save', record }       -> store one record (its files are set by op 'finish' only)
//   POST { op:'remove', id }         -> drop a record and its files
//   POST { op:'start', id, kind, name, size, sha }  -> { ok, file, parts, partBytes }      kind: rig | sculpt | moves | pic
//   POST { op:'part', file, index, data (base64) }  -> { ok }
//   POST { op:'finish', file }       -> { ok, record }   the file goes on its character; the rig it replaces stays as `before`
// THE ART IS SECRET until a pack is opened: the Blob store is public to whoever has a link, so every piece is encrypted
// (AES-256-GCM) before it goes there and only comes back through this route, for admins. The key was made once and lives in
// Redis (both sites read the same one); it is never sent anywhere.
import crypto from 'node:crypto';
import { put, del } from '@vercel/blob';
import { isAdminRequest } from './_admin-auth.mjs';
import { redis } from './_econ.mjs';

const REC = 'sherwood:forge:v1:rec', FILE = 'sherwood:forge:v1:file', KEYK = 'sherwood:forge:v1:key';
const PART = 3 * 1024 * 1024, MAX = { rig: 60, sculpt: 60, moves: 60, pic: 6 };   // MB
const STATUS = new Set(['working', 'checking', 'test', 'fix', 'approved']);
export const config = { api: { bodyParser: { sizeLimit: '6mb' } } };

let dataKey = null;
async function key() {
  if (dataKey) return dataKey;
  await redis([['SET', KEYK, crypto.randomBytes(32).toString('hex'), 'NX']]);
  const [k] = await redis([['GET', KEYK]]);
  const v = k && typeof k === 'object' && 'result' in k ? k.result : k;
  if (!/^[0-9a-f]{64}$/.test(String(v || ''))) throw new Error('The file key could not be read');
  return (dataKey = Buffer.from(v, 'hex'));
}
const val = (r) => (r && typeof r === 'object' && !Array.isArray(r) && 'result' in r ? r.result : r);
async function seal(buf, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', await key(), iv); c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]);
}
async function open(buf, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', await key(), buf.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}

const text = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').slice(0, n);
const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null);
const okId = (v) => /^\d{4}$/.test(String(v || ''));
const okFile = (v) => /^[a-f0-9]{24}$/.test(String(v || ''));
const fit = (o) => (o && typeof o === 'object' ? { along: num(o.along, -1, 1, 0), thumb: num(o.thumb, -1, 1, 0), back: num(o.back, -1, 1, 0), size: num(o.size, 0.01, 2, 1), cuffSize: num(o.cuffSize, 0.01, 3, 1), cuffLen: num(o.cuffLen, 0.01, 5, 1), roll: num(o.roll, -180, 180, 0), tilt: num(o.tilt, -180, 180, 0), swing: num(o.swing, -180, 180, 0), wf: num(o.wf, -1, 1, 0), wb: num(o.wb, -1, 1, 0), fore: num(o.fore, 0.4, 1.7, 1), wrist: num(o.wrist, 0.4, 1.7, 1) } : null);
const ARM_KEYS = ['seat', 'sit_clap', 'sit_laugh', 'idle', 'walk', 'run', 'jump', 'flip_kick', 'sleep', 'wake'];
const MARK_KEYS = ['idle', 'walk', 'run', 'jump', 'flip_kick', 'stand_to_sit', 'sit_idle', 'sit_clap', 'sit_laugh', 'sleep', 'wake'].map((k) => '@' + k);   // '@move' = fixes at spots of a move
const arm = (a) => { const o = {}; for (const s of ['Left', 'Right']) for (const k of ARM_KEYS) { const v = a?.[s]?.[k]; if (v && typeof v === 'object') (o[s] ||= {})[k] = { up: num(v.up, -90, 90, 0), out: num(v.out, -90, 90, 0), aup: num(v.aup, -90, 90, 0), aout: num(v.aout, -90, 90, 0), roll: num(v.roll, -180, 180, 0), tilt: num(v.tilt, -180, 180, 0), swing: num(v.swing, -180, 180, 0) }; } for (const s of ['Left', 'Right']) for (const k of MARK_KEYS) { const L = a?.[s]?.[k]; if (!Array.isArray(L) || !L.length) continue; (o[s] ||= {})[k] = L.slice(0, 40).filter((m) => m && typeof m === 'object').map((m) => ({ t: num(m.t, 0, 60, 0), r: num(m.r, 0.1, 3, 0.7), up: num(m.up, -90, 90, 0), out: num(m.out, -90, 90, 0), aup: num(m.aup, -90, 90, 0), aout: num(m.aout, -90, 90, 0), roll: num(m.roll, -180, 180, 0), tilt: num(m.tilt, -180, 180, 0), swing: num(m.swing, -180, 180, 0) })).sort((x, y) => x.t - y.t); }
  return Object.keys(o).length ? { arm: o } : {}; };
const hands = (h) => (h && typeof h === 'object' ? { Left: fit(h.Left), Right: fit(h.Right), glove: hex(h.glove), cuff: hex(h.cuff), ...arm(h.arm) } : null);
const note = (n) => ({ id: text(n?.id, 20), text: text(n?.text, 600), clip: text(n?.clip, 40), t: num(n?.t, 0, 600, 0), part: text(n?.part, 12), at: num(n?.at, 0, 9e15, 0), done: !!n?.done,
  cam: Array.isArray(n?.cam) && n.cam.length === 6 ? n.cam.map((x) => num(x, -1000, 1000, 0)) : null });
// what the page may change; the files stay as the server has them
function clean(r, was) {
  if (!okId(r?.id)) throw new Error('A character needs its four digit number');
  const out = { id: r.id, set: text(r.set, 12), status: STATUS.has(r.status) ? r.status : 'working', paid: !!r.paid, noCloth: !!r.noCloth,
    notes: (Array.isArray(r.notes) ? r.notes : []).slice(0, 80).map(note), hands: hands(r.hands), handsAt: num(r.handsAt, 0, 9e15, 0),
    qa: r.qa && typeof r.qa === 'object' ? { verdict: ['pass', 'review', 'fail'].includes(r.qa.verdict) ? r.qa.verdict : 'review', reasons: (Array.isArray(r.qa.reasons) ? r.qa.reasons : []).slice(0, 40).map((x) => text(x, 300)), at: num(r.qa.at, 0, 9e15, 0) } : null,
    cost: num(r.cost, 0, 10000, 0), approvedAt: num(r.approvedAt, 0, 9e15, 0), approvedSha: /^[0-9a-f]{64}$/.test(String(r.approvedSha || '')) ? r.approvedSha : '',
    files: was?.files || {}, updatedAt: Date.now() };
  if (JSON.stringify(out).length > 90000) throw new Error('Too many notes on this character');
  return out;
}
async function rec(id) { const s = val((await redis([['HGET', REC, id]]))[0]); return s ? JSON.parse(s) : null; }
async function meta(id) { const s = val((await redis([['HGET', FILE, id]]))[0]); return s ? JSON.parse(s) : null; }
async function partsOf(id) { const a = val((await redis([['HGETALL', `${FILE}:${id}`]]))[0]); const o = {}; if (Array.isArray(a)) for (let i = 0; i + 1 < a.length; i += 2) o[a[i]] = a[i + 1]; else Object.assign(o, a || {}); return o; }
async function drop(id) {
  if (!okFile(id)) return; const urls = Object.values(await partsOf(id)); if (urls.length) { try { await del(urls); } catch (e) { console.warn('[sherwood-forge] old pieces not deleted', id, e?.message); } }
  await redis([['HDEL', FILE, id], ['DEL', `${FILE}:${id}`]]);
}
function looksRight(kind, b) {
  if (kind !== 'pic') return b.subarray(0, 4).toString('latin1') === 'glTF';
  return (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!admin) return res.status(401).json({ ok: false, error: 'Admin login required' });
  try {
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://x').searchParams;
      if (q.has('file')) {
        const id = q.get('file'), k = Number(q.get('part')); const m = okFile(id) ? await meta(id) : null;
        if (!m?.done || !Number.isInteger(k) || k < 0 || k >= m.parts) return res.status(404).json({ ok: false, error: 'No such file' });
        const url = val((await redis([['HGET', `${FILE}:${id}`, String(k)]]))[0]); if (!url) return res.status(404).json({ ok: false, error: 'A piece is missing' });
        const r = await fetch(url); if (!r.ok) return res.status(502).json({ ok: false, error: 'The file store did not answer' });
        const body = await open(Buffer.from(await r.arrayBuffer()), `${id}:${k}`);
        res.setHeader('Content-Type', 'application/octet-stream'); return res.status(200).send(body);
      }
      const a = val((await redis([['HVALS', REC]]))[0]); const records = (Array.isArray(a) ? a : []).map((s) => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
      return res.status(200).json({ ok: true, records });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
    const origin = req.headers.origin; if (origin && new URL(origin).host !== req.headers.host) return res.status(403).json({ ok: false, error: 'Wrong site' });
    const b = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    if (b.op === 'save') { const was = await rec(b.record?.id), r = clean(b.record, was); await redis([['HSET', REC, r.id, JSON.stringify(r)]]); return res.status(200).json({ ok: true, record: r }); }
    if (b.op === 'remove') {
      if (!okId(b.id)) return res.status(400).json({ ok: false, error: 'Bad number' }); const r = await rec(b.id);
      await redis([['HDEL', REC, b.id]]); const f = r?.files || {}; for (const x of [f.rig, f.before, f.sculpt, f.moves, ...(f.pics || [])]) if (x?.file) await drop(x.file);
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'start') {
      const size = Number(b.size); if (!okId(b.id) || !MAX[b.kind] || !(size > 0) || size > MAX[b.kind] * 1048576 || !/^[0-9a-f]{64}$/.test(String(b.sha || ''))) return res.status(400).json({ ok: false, error: 'This file does not fit here' });
      const file = crypto.randomBytes(12).toString('hex'), parts = Math.ceil(size / PART);
      await redis([['HSET', FILE, file, JSON.stringify({ id: b.id, kind: b.kind, name: text(b.name, 80), size, sha: b.sha, parts, at: Date.now() })]]);
      return res.status(200).json({ ok: true, file, parts, partBytes: PART });
    }
    if (b.op === 'part') {
      const m = okFile(b.file) ? await meta(b.file) : null, k = Number(b.index); if (!m || m.done || !Number.isInteger(k) || k < 0 || k >= m.parts) return res.status(400).json({ ok: false, error: 'Unknown upload' });
      const buf = Buffer.from(String(b.data || ''), 'base64'), want = k < m.parts - 1 ? PART : m.size - PART * (m.parts - 1);
      if (buf.length !== want || (k === 0 && !looksRight(m.kind, buf))) return res.status(400).json({ ok: false, error: 'This piece is not right' });
      const { url } = await put(`sherwood-forge/${crypto.randomBytes(16).toString('hex')}.bin`, await seal(buf, `${b.file}:${k}`), { access: 'public', contentType: 'application/octet-stream', addRandomSuffix: true });
      await redis([['HSET', `${FILE}:${b.file}`, String(k), url]]); return res.status(200).json({ ok: true });
    }
    if (b.op === 'finish') {
      const m = okFile(b.file) ? await meta(b.file) : null; if (!m) return res.status(400).json({ ok: false, error: 'Unknown upload' });
      if (Object.keys(await partsOf(b.file)).length !== m.parts) return res.status(409).json({ ok: false, error: 'Some pieces did not arrive' });
      const r = (await rec(m.id)) || clean({ id: m.id }, null), f = { file: b.file, name: m.name, size: m.size, sha: m.sha, parts: m.parts, at: Date.now() }; r.files = r.files || {}; const old = [];
      if (m.kind === 'pic') { r.files.pics = [...(r.files.pics || []), f]; while (r.files.pics.length > 12) old.push(r.files.pics.shift()); }
      else if (m.kind === 'rig') { if (r.files.rig && r.files.rig.sha !== m.sha) { old.push(r.files.before); r.files.before = r.files.rig; } else old.push(r.files.rig); r.files.rig = f; if (r.approvedSha !== m.sha) { r.approvedSha = ''; r.approvedAt = 0; if (r.status === 'approved') r.status = 'test'; } }
      else { old.push(r.files[m.kind]); r.files[m.kind] = f; }
      r.updatedAt = Date.now(); await redis([['HSET', FILE, b.file, JSON.stringify({ ...m, done: true })], ['HSET', REC, r.id, JSON.stringify(r)]]);
      for (const x of old) if (x?.file) await drop(x.file);
      return res.status(200).json({ ok: true, record: r });
    }
    return res.status(400).json({ ok: false, error: 'Unknown op' });
  } catch (e) { console.error('[sherwood-forge]', e?.message); return res.status(500).json({ ok: false, error: text(e?.message || 'Something went wrong', 200) }); }
}
