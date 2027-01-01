// The Sherwood Forge's own store, shared by its page's route (sherwood-forge.mjs) and its rigging (sherwood-rig.mjs):
// files in sealed 3 MB pieces (AES-256-GCM) in the Blob store, their records and the characters' list in Redis.
// THE ART IS SECRET until a pack is opened: nothing goes to the Blob store unsealed, and no link ever leaves the server.
import crypto from 'node:crypto';
import { put, del } from '@vercel/blob';
import { redis } from './_econ.mjs';

export const REC = 'sherwood:forge:v1:rec', FILE = 'sherwood:forge:v1:file', KEYK = 'sherwood:forge:v1:key', KITK = 'sherwood:forge:v1:kit';
export const PART = 3 * 1024 * 1024;

let dataKey = null;
async function key() {
  if (dataKey) return dataKey;
  await redis([['SET', KEYK, crypto.randomBytes(32).toString('hex'), 'NX']]);
  const [k] = await redis([['GET', KEYK]]);
  const v = k && typeof k === 'object' && 'result' in k ? k.result : k;
  if (!/^[0-9a-f]{64}$/.test(String(v || ''))) throw new Error('The file key could not be read');
  return (dataKey = Buffer.from(v, 'hex'));
}
export const val = (r) => (r && typeof r === 'object' && !Array.isArray(r) && 'result' in r ? r.result : r);
export async function seal(buf, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', await key(), iv); c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]);
}
export async function open(buf, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', await key(), buf.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}

export const okFile = (v) => /^[a-f0-9]{24}$/.test(String(v || ''));
export async function rec(id) { const s = val((await redis([['HGET', REC, id]]))[0]); return s ? JSON.parse(s) : null; }
export async function meta(id) { const s = val((await redis([['HGET', FILE, id]]))[0]); return s ? JSON.parse(s) : null; }
export async function partsOf(id) { const a = val((await redis([['HGETALL', `${FILE}:${id}`]]))[0]); const o = {}; if (Array.isArray(a)) for (let i = 0; i + 1 < a.length; i += 2) o[a[i]] = a[i + 1]; else Object.assign(o, a || {}); return o; }
export async function drop(id) {
  if (!okFile(id)) return; const urls = Object.values(await partsOf(id)); if (urls.length) { try { await del(urls); } catch (e) { console.warn('[sherwood-store] old pieces not deleted', id, e?.message); } }
  await redis([['HDEL', FILE, id], ['DEL', `${FILE}:${id}`]]);
}
export const putPiece = async (file, k, buf) => {
  const { url } = await put(`sherwood-forge/${crypto.randomBytes(16).toString('hex')}.bin`, await seal(buf, `${file}:${k}`), { access: 'public', contentType: 'application/octet-stream', addRandomSuffix: true });
  await redis([['HSET', `${FILE}:${file}`, String(k), url]]);
};
// one piece of a finished file, opened
export async function getPiece(file, k) {
  const url = val((await redis([['HGET', `${FILE}:${file}`, String(k)]]))[0]); if (!url) throw new Error('A piece of the file is missing');
  const r = await fetch(url); if (!r.ok) throw new Error('The file store did not answer');
  return open(Buffer.from(await r.arrayBuffer()), `${file}:${k}`);
}
// a finished upload goes on its character (r is changed); answers the files it replaces, to be dropped once the record is saved
export function place(r, m, f) {
  r.files = r.files || {}; const old = [];
  if (m.kind === 'pic') { r.files.pics = [...(r.files.pics || []), f]; while (r.files.pics.length > 12) old.push(r.files.pics.shift()); }
  else if (m.kind === 'rig') { if (r.files.rig && r.files.rig.sha !== m.sha) { old.push(r.files.before); r.files.before = r.files.rig; } else old.push(r.files.rig); r.files.rig = f; if (r.approvedSha !== m.sha) { r.approvedSha = ''; r.approvedAt = 0; if (r.status === 'approved') r.status = 'test'; } }
  else { old.push(r.files[m.kind]); r.files[m.kind] = f; }
  r.updatedAt = Date.now(); return old;
}
// a file made on the server (the rig a machine finished): sealed, stored and placed on its character
export async function keep(r, kind, name, buf) {
  const file = crypto.randomBytes(12).toString('hex'), parts = Math.ceil(buf.length / PART), sha = crypto.createHash('sha256').update(buf).digest('hex'), m = { id: r.id, kind, name, size: buf.length, sha, parts, at: Date.now() };
  for (let k = 0; k < parts; k += 4) await Promise.all([0, 1, 2, 3].filter((i) => k + i < parts).map((i) => putPiece(file, k + i, buf.subarray((k + i) * PART, (k + i + 1) * PART))));
  const old = place(r, m, { file, name, size: m.size, sha, parts, at: m.at });
  await redis([['HSET', FILE, file, JSON.stringify({ ...m, done: true })], ['HSET', REC, r.id, JSON.stringify(r)]]);
  for (const x of old) if (x?.file) await drop(x.file);
}
