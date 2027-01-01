// The Sherwood Forge's rigging (admin): each character is rigged on a cloud machine of its own, several at once; the page may be closed.
//   GET                         -> { ok, worker, kit, jobs }   also collects what has finished
//   POST { op:'setup' }         -> builds the machine every rig starts from (the kit must be uploaded first: sherwood-forge.mjs kind 'kit')
//   POST { op:'find', ids }     -> looks for the joints on each sculpt (a minute); the page shows them as dots to confirm
//   POST { op:'rig', ids }      -> the whole rig from each character's confirmed `build` (record), about an hour
//   POST { op:'stop', id } / { op:'clear', id }
// Only Sherwood's: its own machine image, keys and limits; the Rebel and NPC Forges share nothing with it but the account.
import fs from 'node:fs';
import { isAdminRequest } from './_admin-auth.mjs';
import { redis } from './_econ.mjs';
import { Sandbox, creds, readText } from './_forge-rig.mjs';
import { KITK, val, rec, getPiece, keep } from './_sherwood-store.mjs';

const WK = 'sherwood:rig:v1:worker', JOBS = 'sherwood:rig:v1:jobs', DAY = 'sherwood:rig:v1:day:';
const S = '/vercel/sandbox', AT_ONCE = 6, PER_DAY = 60, LIMIT = { find: 12, rig: 180 };   // minutes
const DOLLARS_A_MINUTE = 0.0107;   // 4 CPUs + 8 GB, busy all the time: $0.128 a CPU hour, $0.0212 a GB hour (Jan 2027)
export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

const one = async (...c) => val((await redis([c]))[0]);
const json = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const worker = async () => json(await one('GET', WK)) || {};
const setWorker = (w) => one('SET', WK, JSON.stringify(w));
const jobs = async () => { const a = await one('HVALS', JOBS); return (Array.isArray(a) ? a : []).map(json).filter(Boolean); };
const setJob = (j) => one('HSET', JOBS, j.id, JSON.stringify(j));
const okId = (v) => /^\d{4}$/.test(String(v || ''));
const gone = async (name) => { try { await (await Sandbox.get({ name, ...creds() })).delete({ deleteOrphanSnapshots: true }); } catch (e) { console.warn('[sherwood-rig] machine not deleted', name, e?.message); } };
async function copyIn(box, file, parts, to) {
  for (let k = 0; k < parts; k += 4) await box.writeFiles(await Promise.all([0, 1, 2, 3].filter((i) => k + i < parts).map(async (i) => ({ path: `${to}.${String(k + i).padStart(2, '0')}`, content: await getPiece(file, k + i) }))));
}

async function setup() {
  const kit = json(await one('GET', KITK)); if (!kit) throw new Error('Upload the rigging kit first');
  const w = await worker(); if (w.setup?.status === 'running' && Date.now() - w.setup.at < 40 * 60e3) return w;
  const box = await Sandbox.create({ image: 'vercel/sandbox/ubuntu', persistent: false, resources: { vcpus: 4 }, timeout: 40 * 60e3, tags: { purpose: 'sherwood-rig-setup' }, ...creds() });
  await copyIn(box, kit.file, kit.parts, `${S}/kit.tgz`);
  await box.writeFiles([{ path: `${S}/setup.sh`, content: fs.readFileSync(new URL('../sherwood-rig-setup.sh', import.meta.url)), mode: 0o755 }]);
  await box.runCommand({ cmd: 'bash', args: ['-c', `bash ${S}/setup.sh ${kit.sha} > ${S}/setup.log 2>&1 || echo failed > ${S}/FAILED`], sudo: true, detached: true });
  w.setup = { box: box.name, at: Date.now(), status: 'running', kit: kit.sha }; await setWorker(w); return w;
}
async function checkSetup() {
  const w = await worker(), s = w.setup; if (s?.status !== 'running') return w;
  let box; try { box = await Sandbox.get({ name: s.box, ...creds() }); } catch (e) { s.status = 'failed'; s.error = 'The machine is gone'; await setWorker(w); return w; }
  const log = (await readText(box, `${S}/setup.log`)) || ''; s.log = log.split('\n').slice(-6).join('\n').slice(-900);
  if (await readText(box, `${S}/READY`)) {
    if (!(await one('SET', `${WK}:lock`, '1', 'NX', 'EX', '240'))) return w;
    const snap = await box.snapshot({ expiration: 0 }); Object.assign(w, { snapshotId: snap.snapshotId || snap.id, kit: s.kit, builtAt: Date.now() }); s.status = 'done'; s.seconds = Math.round((Date.now() - s.at) / 1000);
  } else if (await readText(box, `${S}/FAILED`)) { s.status = 'failed'; s.error = s.log.slice(-300); try { await box.stop(); } catch (e) { /* stops by itself */ } }
  else if (Date.now() - s.at > 40 * 60e3) { s.status = 'failed'; s.error = 'It took too long'; }
  await setWorker(w); return w;
}

async function start(id, mode) {
  if (!okId(id)) return { id, error: 'Bad number' };
  const w = await worker(); if (!w.snapshotId) return { id, error: 'Build the rigging machine first' };
  const r = await rec(id); if (!r?.files?.sculpt) return { id, error: 'No sculpt on this character' };
  if (mode === 'rig' && !(r.build?.ok && r.build.mouth)) return { id, error: 'Confirm the dots and the mouth first' };
  const was = json(await one('HGET', JOBS, id)); if (was?.status === 'running') return { id, error: 'Already working on it' };
  if ((await jobs()).filter((j) => j.status === 'running').length >= AT_ONCE) return { id, error: `${AT_ONCE} are running already` };
  const day = DAY + new Date().toISOString().slice(0, 10), n = Number(await one('INCR', day)); await one('EXPIRE', day, String(3 * 86400)); if (n > PER_DAY) return { id, error: `The day's limit (${PER_DAY}) is reached` };
  if (!(await one('SET', `${JOBS}:lock:${id}`, '1', 'NX', 'EX', '120'))) return { id, error: 'Already starting' };
  if (json(await one('HGET', JOBS, id))?.status === 'running') { await one('DEL', `${JOBS}:lock:${id}`); return { id, error: 'Already working on it' }; }
  const j = { id, mode, status: 'running', at: Date.now(), progress: 'starting the machine', found: was?.found || null, report: null }; await setJob(j);
  try {
    // kept for 3 days after it ends, so a rig that finishes with the page closed is still there to collect
    const box = await Sandbox.create({ source: { type: 'snapshot', snapshotId: w.snapshotId }, persistent: true, snapshotExpiration: 3 * 86400e3, resources: { vcpus: 4 }, timeout: LIMIT[mode] * 60e3, tags: { purpose: `sherwood-${mode}` }, ...creds() });
    j.box = box.name; await setJob(j); const f = r.files.sculpt; await copyIn(box, f.file, f.parts, `${S}/job/sculpt.glb`);
    await box.writeFiles([{ path: `${S}/job/opt.json`, content: JSON.stringify({ ...(r.build || {}), id, sculptSha: f.sha }) }]);
    await box.runCommand({ cmd: 'bash', args: [`${S}/kitroot/run.sh`, mode], sudo: true, detached: true });
    j.sculpt = f.sha; j.progress = 'started'; await setJob(j); return { id, ok: true };
  } catch (e) { j.status = 'failed'; j.error = String(e?.message || e).slice(0, 300); await setJob(j); if (j.box) await gone(j.box); return { id, error: j.error }; }
  finally { await one('DEL', `${JOBS}:lock:${id}`).catch(() => {}); }
}
async function collect(j) {
  if (j.status !== 'running' || !j.box) { if (j.status === 'running' && Date.now() - j.at > 6 * 60e3) { j.status = 'failed'; j.error = 'The machine did not start'; await setJob(j); } return j; }
  if (!(await one('SET', `${JOBS}:get:${j.id}`, '1', 'NX', 'EX', '8'))) return j;
  let box; try { box = await Sandbox.get({ name: j.box, ...creds() }); } catch (e) { j.status = 'failed'; j.error = 'The machine is gone'; await setJob(j); return j; }
  const J = `${S}/job`, done = ((await readText(box, `${J}/DONE`)) || '').trim();
  if (!done) {
    const p = ((await readText(box, `${J}/progress`)) || '').trim(); if (p) j.progress = p.slice(0, 120);
    if (Date.now() - j.at > (LIMIT[j.mode] + 3) * 60e3) { j.status = 'failed'; j.error = `It took too long (at: ${j.progress})`; await gone(j.box); }
    await setJob(j); return j;
  }
  await one('SET', `${JOBS}:get:${j.id}`, '1', 'EX', '280');
  const now = json(await one('HGET', JOBS, j.id)); if (now?.status !== 'running' || now.box !== j.box) return now || j;   // collected meanwhile
  const spent = Number(((await readText(box, `${J}/seconds`)) || '').trim()) || Math.round((Date.now() - j.at) / 1000); j.seconds = spent; j.dollars = Math.round(spent / 60 * DOLLARS_A_MINUTE * 100) / 100;
  if (done !== 'ok') { j.status = 'failed'; j.error = done.slice(0, 300); j.log = ((await readText(box, `${J}/log.txt`)) || '').slice(-2500); }
  else if (j.mode === 'find') { j.found = json(await readText(box, `${J}/out/joints.json`)); j.status = j.found ? 'found' : 'failed'; if (!j.found) j.error = 'No joints came back'; }
  else {
    const buf = await box.readFileToBuffer({ path: `${J}/out/rig.glb` }), rep = json(await readText(box, `${J}/out/report.json`)), r = await rec(j.id);
    if (!r) { j.status = 'failed'; j.error = 'This character was removed'; }
    else if (!buf?.length || buf.subarray(0, 4).toString('latin1') !== 'glTF') { j.status = 'failed'; j.error = 'The rig did not come back whole'; }
    else {
      r.qa = rep ? { verdict: rep.verdict === 'pass' ? 'pass' : 'review', reasons: (rep.reasons || []).slice(0, 40).map((x) => String(x).replace(/[<>]/g, '').slice(0, 300)), at: Date.now() } : null;
      r.status = 'test'; r.hands = null; r.handsAt = 0; r.cost = Math.round(((r.cost || 0) + j.dollars) * 100) / 100;
      await keep(r, 'rig', `sherwood-${j.id}.glb`, buf); j.status = 'done'; j.report = r.qa;
    }
  }
  j.ended = Date.now(); await setJob(j); await gone(j.box); return j;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  let admin = false; try { admin = isAdminRequest(req); } catch (e) { admin = false; }
  if (!admin) return res.status(401).json({ ok: false, error: 'Admin login required' });
  try {
    if (req.method === 'GET') {
      const [w, L] = await Promise.all([checkSetup(), jobs()]), kit = json(await one('GET', KITK));
      const out = await Promise.all(L.map((j) => collect(j).catch((e) => { console.warn('[sherwood-rig] collect', j.id, e?.message); return j; })));
      const n = Number(await one('GET', DAY + new Date().toISOString().slice(0, 10))) || 0;
      return res.status(200).json({ ok: true, worker: { ready: !!w.snapshotId, builtAt: w.builtAt || 0, kit: w.kit || '', setup: w.setup ? { status: w.setup.status, at: w.setup.at, error: w.setup.error || '', log: w.setup.log || '', seconds: w.setup.seconds || 0 } : null }, kit: kit ? { sha: kit.sha, at: kit.at, size: kit.size } : null, jobs: out.map(({ box, ...j }) => j), today: n, perDay: PER_DAY, atOnce: AT_ONCE });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
    const origin = req.headers.origin; if (origin && new URL(origin).host !== req.headers.host) return res.status(403).json({ ok: false, error: 'Wrong site' });
    const b = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    if (b.op === 'setup') { await setup(); return res.status(200).json({ ok: true }); }
    if (b.op === 'find' || b.op === 'rig') {
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))].slice(0, AT_ONCE), out = []; if (!ids.length) return res.status(400).json({ ok: false, error: 'Pick a character' });
      for (let k = 0; k < ids.length; k += 3) out.push(...await Promise.all(ids.slice(k, k + 3).map((id) => start(id, b.op)))); return res.status(200).json({ ok: true, started: out });
    }
    if (b.op === 'stop' || b.op === 'clear') {
      if (!okId(b.id)) return res.status(400).json({ ok: false, error: 'Bad number' }); const j = json(await one('HGET', JOBS, b.id)); if (!j) return res.status(200).json({ ok: true });
      if (j.status === 'running' && j.box) await gone(j.box);
      if (b.op === 'clear') await one('HDEL', JOBS, b.id); else if (j.status === 'running') { j.status = 'stopped'; j.ended = Date.now(); await setJob(j); }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false, error: 'Unknown op' });
  } catch (e) { console.error('[sherwood-rig]', e?.message); return res.status(500).json({ ok: false, error: String(e?.message || 'Something went wrong').replace(/[<>]/g, '').slice(0, 240) }); }
}
