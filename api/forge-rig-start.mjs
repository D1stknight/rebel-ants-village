// Start the automated Forge Rigger for a stored Meshy build: POST {buildId, force?}
// Admin-only extras: sourceUrl (rig a different static GLB for this build, e.g. a TRELLIS.2 source in the repo) and
// skirtfix (TRELLIS mode: open-cloth cleanup, hand/skirt webbing cut, bridge faces cut) and headUp (degrees to raise
// the chin, for models whose mask sits low and reads as looking down) and headUrl (a separately generated head GLB,
// e.g. image-to-3D of the head crop, that replaces the body's own head before rigging), armorUrl + anchorsUrl (part-built
// characters: a separately generated armour set fitted onto the body) and cutBridges (cut hand-to-robe bridge faces).
// One rig per build (idempotent). Re-rigging an already rigged build (force) is admin-only.
// Rebel Forge gloves (Oct 18, rigger 2.33): POST {buildId, gloves: {Left, Right, glove, cuff}} (the NPC Forge hand fit)
// re-rigs a rigged Rebel with its holder's glove fit: same sculpt and rig options, today's worker, no Rebel Forge credits
// and no forge used (3 a day per Rebel). The Rebel's holder or an admin; never #001. A re-rig keeps the fit.
// Oct 20 (rigger 2.36): a build of a friend collection (Chumpz, Saints: assets/friend-collections.json) is rigged as a
// player with its species' body fixes (job.sh FORGE_FRIEND), never with the Rebels' head sizing.
// Oct 26 (rigger 2.40): POST {rebel001: true, force?} (admin) rigs Rebel #001's own body on its own joints (see below).
// Oct 26 (rigger 2.41): POST {buildId, force: true, jaw: true} (admin) re-rigs a build of Rebel #001 with a jaw joint (the cloth
// over its mouth opens when a voice app turns it; job.sh FORGE_JAW). Later re-rigs of that build keep it; no other Rebel gets one.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAdminRequest } from './_admin-auth.mjs';
import { getToken } from './_nft.mjs';
import { getCollection } from './_collections.mjs';
import { requireForgeStep, walletOf, holderOf, TOKEN_ID } from './_wallet.mjs';
import { enforceRateLimit } from './_guard.mjs';
import { Sandbox, creds, REPO, WORKER_KEY, FW, JOB_DIR, JOB_TIMEOUT_MS, redis, getJson, buildKey, loadBuild, updateRigging, sourceGlbUrl, sanitize, body, jointsEnv, anthonyEnv, chibiEnv, villagerEnv, cuffEnv, neckCutEnv, dropLooseEnv, capeEnv, armClearEnv, bookFixEnv, bookJointsEnv, handFitEnv, gloveAlignEnv, riggerNum, GLOVE_ALIGN_FROM } from './_forge-rig.mjs';

const SOURCE_OK = /^https:\/\/(raw\.githubusercontent\.com\/D1stknight\/rebel-ants-village\/[\w.-]+\/assets\/forge\/sources\/[\w.-]+\.glb|[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[\w./-]+\.glb)$/;
// sculpts mended by hand (free, no new sculpt): every rig of that build is made from the mended file in this repo. A Re-sculpt
// is a new build, so it never gets an old mend. Fennick: his smile, goatee, a smooth cheek and the back where the tail was (tools/npc-fennick-face.py)
const MENDED = { build_1798212437279: 'npc_fennick_mended_v3.glb', build_1798229992108: 'npc_barley_mended_v1.glb' };
const ANCHORS_OK = /^https:\/\/raw\.githubusercontent\.com\/D1stknight\/rebel-ants-village\/[\w.-]+\/assets\/forge\/sources\/[\w.-]+\.json$/;
// v2.9 head size: only plain and hair heads are checked against #262. A helmet, hood, space helmet or mask (full face
// or ninja wrap) means the head is never touched. Unknown traits -> not checked.
async function headAutoFor(rec) {
  try {
    if (!rec?.tokenId) return false;
    const tok = await getToken(rec.collectionKey || 'battle_for_colony', String(rec.tokenId));
    if (!tok?.traits?.length) return false;
    const tr = Object.fromEntries(tok.traits.map((x) => [x.trait_type, String(x.value || '')]));
    const has = (k) => tr[k] && !/^none$/i.test(tr[k]);
    const gear = has('Ranger Helmets') || has('Full Face Masks') || has('Ninja Masks') || /Kimono-Head/i.test(tr['Heads'] || '') || /Helmet|Hat/i.test(tr['Head Accessories'] || '');
    return !gear;
  } catch (e) { return false; }
}
// a friend collection's species (ape / human) for its players' rigs, '' for the Rebels; Universe's own characters (no NFT,
// forged by an admin from their artist's turnaround: Vicky's dolls, Nov 3) rig like the Saints
const OWN_COLLECTIONS = { universe: 'human' };
async function friendSpeciesOf(rec) {
  if (OWN_COLLECTIONS[rec?.collectionKey]) return OWN_COLLECTIONS[rec.collectionKey];
  try { const c = await getCollection(rec?.collectionKey || 'battle_for_colony'); return c?.friend ? c.species : ''; } catch (e) { return ''; }
}
const DAILY_LIMIT = parseInt(process.env.FORGE_RIG_DAILY_LIMIT || '200', 10);
// v2.18 NPC Forge hands panel: per hand offsets (fractions of the hand length) and size, glove / cuff colours (#rrggbb);
// v2.20 per hand cuff width and length (factors); v2.34 the width from 0.1 (the Rebel Forge's slim cuffs); v2.46 every
// size from 0.01 to 2 (Miguel: 1 % to 200 %)
function cleanHandFit(h) {
  if (!h || typeof h !== 'object') return null;
  const side = (s) => {
    const o = h[s]; if (!o || typeof o !== 'object') return null;
    const n = (k, lo, hi, d) => { const v = Number(o[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    const r = { along: n('along', -0.6, 0.6, 0), thumb: n('thumb', -0.6, 0.6, 0), back: n('back', -0.6, 0.6, 0), size: n('size', 0.01, 2, 1), cuffSize: n('cuffSize', 0.01, 2, 1), cuffLen: n('cuffLen', 0.01, 2, 1) };
    return r.along || r.thumb || r.back || r.size !== 1 || r.cuffSize !== 1 || r.cuffLen !== 1 ? r : null;
  };
  const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null);
  const out = { Left: side('Left'), Right: side('Right'), glove: hex(h.glove), cuff: hex(h.cuff) };
  return out.Left || out.Right || out.glove || out.cuff ? out : null;
}
// the job's env for a build's rig options
function optionEnv({ skirtfix, up, headUrl, armorUrl, anchorsUrl, cutBridges, hs, headAuto, npc, npcSpecies, friend, hf }) {
  return { ...(friend && !npc ? { FORGE_FRIEND: friend } : {}), ...(skirtfix ? { FORGE_SKIRTFIX: '1', FORGE_KEEP_TEAR: '', FORGE_KEEP_BRIDGE: '' } : {}), ...(up ? { FORGE_HEAD_UP: String(up) } : {}), ...(headUrl ? { FORGE_HEAD_URL: String(headUrl) } : {}), ...(armorUrl ? { FORGE_ARMOR_URL: String(armorUrl), FORGE_ANCHORS_URL: String(anchorsUrl) } : {}), ...(cutBridges && !skirtfix ? { FORGE_KEEP_TEAR: '', FORGE_KEEP_BRIDGE: '' } : {}), ...(hs !== null ? { FORGE_HEAD_SCALE: String(hs) } : {}), ...(headAuto ? { FORGE_HEAD_AUTO: '1' } : {}), ...(npc ? { FORGE_NPC: '1' } : {}), ...(npcSpecies ? { FORGE_NPC_SPECIES: npcSpecies } : {}), ...handFitEnv(hf) };
}
// one rig job in a fresh sandbox from the worker image
async function runJob(worker, buildId, src, name, env) {
  const sandbox = await Sandbox.create({
    source: { type: 'snapshot', snapshotId: worker.snapshotId },
    persistent: false,
    resources: { vcpus: 2 },
    timeout: JOB_TIMEOUT_MS,
    tags: { purpose: 'forge-rig-job', build: String(buildId).slice(0, 200) },
    ...creds()
  });
  const cmd = await sandbox.runCommand({
    cmd: 'bash',
    args: ['-c', `mkdir -p ${JOB_DIR} && bash ${FW}/job.sh "$SRC_URL" "$RIG_NAME" ${JOB_DIR}`],
    env: { SRC_URL: src, RIG_NAME: name, ...env },
    sudo: true,
    detached: true
  });
  return { sandbox, cmd };
}

// ---- Rebel Forge gloves ----
const GLOVES_DAILY = Math.max(1, parseInt(process.env.FORGE_GLOVES_DAILY || '3', 10));   // glove re-rigs per Rebel per day
const BLOB = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;
const fitKey = (h) => JSON.stringify(cleanHandFit(h));   // null = the automatic gloves
const hexOf = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null);
// #001 is the master: its gloves are never refitted
const isMaster = (rec) => (rec.collectionKey || 'battle_for_colony') === 'battle_for_colony' && /^0*1$/.test(String(rec.tokenId || ''));
async function startGloves(req, res, rec, buildId, admin, gloves) {
  const cur = rec.forgeRig || {}, rigUrl = rec.output?.forgeRigGlbUrl || '';
  if (cur.options?.npc) return res.status(400).json({ ok: false, error: 'NPC hands are fitted in the NPC Forge' });
  // Oct 22: Saints players fit their gloves too (rigger 2.36 gloves on a human: the same fit as the NPC Forge's hands);
  // Oct 25 Chumpz players too (the same gloves, on an ape)
  const friend = cur.options?.friend || (await friendSpeciesOf(rec)) || '';
  const noun = friend === 'ape' ? 'Chumpz' : friend ? 'Saint' : 'Rebel';
  if (isMaster(rec)) return res.status(403).json({ ok: false, error: 'Rebel #001 keeps its gloves', code: 'master' });
  if (!BLOB.test(rigUrl)) return res.status(409).json({ ok: false, error: `Forge this ${noun} first`, code: 'no_rig' });
  if (cur.status === 'running') return res.status(200).json({ ok: true, forgeRig: cur, alreadyRunning: true });
  const hf = cleanHandFit(gloves);
  if (fitKey(hf) === fitKey(cur.options?.handFit)) return res.status(200).json({ ok: true, forgeRig: cur, alreadyDone: true });
  const col = rec.collectionKey || 'battle_for_colony', tok = String(rec.tokenId || '');
  if (!admin) {
    const wallet = walletOf(req);
    if (!wallet) return res.status(401).json({ ok: false, error: 'Sign in with your wallet to forge its gloves', code: 'wallet_required' });
    if (!TOKEN_ID.test(tok)) return res.status(400).json({ ok: false, error: 'This build has no Rebel token', code: 'bad_token' });
    const h = await holderOf(col, tok, wallet, { fresh: true });
    if (!h.holder) return res.status(403).json({ ok: false, error: `Only the wallet that holds this ${noun} (or its delegate.xyz delegate) can forge its gloves`, code: 'not_owner' });
    if (!(await enforceRateLimit(req, res, 'rig-gloves', 6, 86400, 'glove forgings today'))) return;
    const day = new Date().toISOString().slice(0, 10), rk = `forge:gloves:count:${col}:${tok}:${day}`, gk = `forge:rig:count:${day}`;
    const [n, , g] = await redis([['INCR', rk], ['EXPIRE', rk, 172800], ['INCR', gk], ['EXPIRE', gk, 172800]]);
    if (Number(n?.result || 0) > GLOVES_DAILY) return res.status(429).json({ ok: false, error: `A ${noun}'s gloves can be forged ${GLOVES_DAILY} times a day. Try again tomorrow.`, code: 'gloves_daily' });
    if (Number(g?.result || 0) > DAILY_LIMIT) return res.status(429).json({ ok: false, error: 'Daily rig limit reached, try again tomorrow' });
  }
  const lockKey = `forge:rig:start-lock:${buildId}`;
  const [lock] = await redis([['SET', lockKey, '1', 'NX', 'EX', 60]]);
  if (lock?.result !== 'OK') return res.status(409).json({ ok: false, error: 'These gloves are already being forged', code: 'starting' });
  try {
    const worker = await getJson(WORKER_KEY);
    if (!worker?.snapshotId) throw Object.assign(new Error('Rig worker is not built yet'), { status: 503 });
    // the rig as it was made (options, source), only the gloves new
    const o = cur.options || {}, hs = o.headScale == null || o.headScale === '' ? null : Number(o.headScale);
    const src = cur.sourceGlbUrl || sourceGlbUrl(rec);
    if (!src) throw Object.assign(new Error('Build has no stored GLB'), { status: 409 });
    // the head as the rig has it (Dec 17: it was worked out again from the NFT's traits, so a rig made before the head step,
    // v2.9, got a head auto-size its holder never saw); friends: no head auto-size, as their forge
    const headAuto = hs === null && !friend ? o.headAuto === true : false;
    const up = Number(o.headUp || 0);
    // v2.46 the glove stays on the line the rig has: a rig from before 2.46 keeps its glove where it is, so the Gloves
    // card's preview is what the holder gets (an admin re-rig puts an old rig's gloves on the forearm line)
    const align = !friend && !!o.gloveAlign && riggerNum(worker.version) >= GLOVE_ALIGN_FROM;
    const { sandbox, cmd } = await runJob(worker, buildId, src, `rebel${sanitize(rec.tokenId || rec.rebelId, 'x')}`,
      { ...optionEnv({ skirtfix: o.skirtfix, up, headUrl: o.headUrl, armorUrl: o.armorUrl, anchorsUrl: o.anchorsUrl, cutBridges: o.cutBridges, hs, headAuto, npc: false, npcSpecies: '', friend, hf }), ...chibiEnv(rec), ...neckCutEnv(rec), ...dropLooseEnv(rec), ...capeEnv(rec), ...armClearEnv(rec), ...bookFixEnv(rec), ...bookJointsEnv(rec), ...gloveAlignEnv(align) });
    // prev: the rig as it is, put back if the job fails; rigHistory: every rig this build had, linked to the new one when
    // it is done (saved characters keep the URL they were saved with)
    const prev = { ...cur }; delete prev.gloves;
    const at = new Date().toISOString();
    // the sculpt's own glove / cuff colours (the Forge's "Forged" swatch once a rig has other colours): sent by the page
    // while the rig still has them
    const was = cur.options?.handFit || {}, sent = (gloves && typeof gloves === 'object' && gloves.auto) || {};
    const autoColors = { glove: cur.autoColors?.glove || (!was.glove && hexOf(sent.glove)) || null, cuff: cur.autoColors?.cuff || (!was.cuff && hexOf(sent.cuff)) || null };
    const next = await updateRigging(buildId, {
      engine: 'forge-rigger', status: 'running', progress: 'starting', sandboxName: sandbox.name, cmdId: cmd.cmdId,
      workerCommit: worker.commit || null, sourceGlbUrl: src,
      options: { ...o, headUp: up, headScale: hs, headAuto, npc: false, handFit: hf, species: null, friend: friend || null, gloveAlign: align },
      gloves: { from: rigUrl, by: admin ? 'admin' : 'holder', startedAt: at, prev },
      rigHistory: [...new Set([...(cur.rigHistory || []), rigUrl])].filter((u) => BLOB.test(u)).slice(-20), autoColors,
      startedAt: at, finishedAt: null, error: null
    });
    try { await redis([['SADD', 'forge:pending:v1', String(buildId)]]); } catch (e) {}
    const { prev: _p, ...g } = next.forgeRig.gloves;
    return res.status(200).json({ ok: true, forgeRig: { ...next.forgeRig, gloves: g } });
  } catch (err) {
    try { await redis([['DEL', lockKey]]); } catch (e) {}
    return res.status(err.status || 500).json({ ok: false, error: err?.message || String(err) });
  }
}

// ---- Rebel #001 on the Forge Rigger (Oct 26, rigger 2.40) ----
// #001 (the master) was never forged from its NFT art: it plays the starter ant. An admin rigs its own body: the starter
// mesh in the Forge A-pose (assets/forge/sources/rebel001_apose.glb, tools/make-rebel001-source.mjs) on its own
// skeleton's joints (rebel001_apose.joints.json -> FORGE_JOINTS: the silhouette landmarks put its right shoulder 9-10 cm
// back toward the quiver and the arm tore the side), its own glove colour and a Rebel's triangle count (its mesh has 553k
// triangles: FORGE_DECIMATE 0.14 gives ~82k). One build (master001), made on the first press, re-rigged in place after;
// its rig options keep the joints, so re-rigs and the moves / games packs (forge-rig-moves) make the same skeleton.
// The source is read at the deploy's own commit. Its gloves are never refitted (startGloves).
const M1 = { col: 'battle_for_colony', tok: '1', file: 'assets/forge/sources/rebel001_apose', glove: '#3b2a5c', decimate: 0.14 };
const M1_LIST = `forge:3d-builds:v1:${M1.col}:${M1.tok}`;
async function rebel001Joints() {
  const f = M1.file + '.joints.json';   // vercel.json includeFiles
  for (const p of [path.join(process.cwd(), f), fileURLToPath(new URL('../' + f, import.meta.url))]) {
    try { const j = JSON.parse(await fs.readFile(p, 'utf8')); if (j && Object.keys(j).length === 29) return j; } catch (e) {}
  }
  return null;
}
async function rebel001Build() {
  const [l] = await redis([['LRANGE', M1_LIST, 0, 24]]);
  const ids = Array.isArray(l?.result) ? l.result : [];
  const rows = ids.length ? await redis(ids.map((id) => ['GET', buildKey(id)])) : [];
  for (const r of rows) { try { const b = r?.result ? JSON.parse(r.result) : null; if (b?.master001) return b; } catch (e) {} }
  return null;
}
async function startRebel001(req, res, { force, rec }) {
  if (!isAdminRequest(req)) return res.status(401).json({ ok: false, error: 'Rigging Rebel #001 is admin only' });
  rec = rec || await rebel001Build();
  const cur = rec?.forgeRig || {};
  if (cur.status === 'running' && !force) return res.status(200).json({ ok: true, buildId: rec.buildId, forgeRig: cur, alreadyRunning: true });
  if (cur.status === 'succeeded' && !force) return res.status(200).json({ ok: true, buildId: rec.buildId, forgeRig: cur, alreadyDone: true });
  // a re-rig keeps the joints of its source (both from the commit the build was made at); the first rig reads this deploy's
  const joints = cur.options?.joints || await rebel001Joints();
  if (!joints) return res.status(500).json({ ok: false, error: 'This deploy has no #001 joints file' });
  const sha = String(process.env.VERCEL_GIT_COMMIT_SHA || '');
  if (!rec && !/^[0-9a-f]{40}$/.test(sha)) return res.status(500).json({ ok: false, error: "This deploy has no commit to read #001's source from" });
  const lockKey = 'forge:rig:start-lock:rebel001';
  const [lock] = await redis([['SET', lockKey, '1', 'NX', 'EX', 60]]);
  if (lock?.result !== 'OK') return res.status(409).json({ ok: false, error: '#001 is already being started', code: 'starting' });
  try {
    const worker = await getJson(WORKER_KEY);
    if (!worker?.snapshotId) throw Object.assign(new Error('Rig worker is not built yet'), { status: 503 });
    if (!rec) {
      const src = `https://raw.githubusercontent.com/${REPO}/${sha}/${M1.file}.glb`, now = new Date().toISOString();
      rec = { buildId: `build_${Date.now()}`, buildVersion: 'rebel001_master_v1', status: 'completed_stored_in_rebel_blob', createdAt: now, updatedAt: now,
        sourceConceptId: 'rebel001_master', sourceConceptType: 'rebel001_master', rebelId: 'rebel_1', tokenId: M1.tok, collectionKey: M1.col, bodyType: 'universal_ant_v1',
        master001: true, sourceImage: { imageStorage: 'site', imageUrl: null, imageBlobPath: null, backImageUrl: null },
        output: { glbUrl: src, rebelGlbUrl: src, source: 'rebel001_master' },
        note: "Rebel #001's own body (the starter ant, assets/character/ant_idle_c.glb) in the Forge A-pose, rigged on its own skeleton's joints" };
      await redis([['SET', buildKey(rec.buildId), JSON.stringify(rec)], ['LPUSH', M1_LIST, rec.buildId], ['LTRIM', M1_LIST, 0, 24]]);
    }
    const buildId = rec.buildId, src = cur.sourceGlbUrl || sourceGlbUrl(rec);
    const hf = cleanHandFit({ glove: M1.glove, cuff: M1.glove });
    const o = { skirtfix: false, headUp: 0, headUrl: null, armorUrl: null, anchorsUrl: null, cutBridges: false, headScale: null, headAuto: false, npc: false, handFit: hf, species: null, friend: null,
      master001: true, joints, decimate: M1.decimate, gloveAlign: false };
    const { sandbox, cmd } = await runJob(worker, buildId, src, 'rebel1', { ...optionEnv({ up: 0, hs: null, hf }), ...jointsEnv(o), FORGE_ANTHONY: '1', ...gloveAlignEnv(false) });
    // a re-rig: the rig it replaces leads to the new one (forge-rig-status links rigHistory), so a saved #001 follows it
    const rigHistory = [...new Set([...(cur.rigHistory || []), rec.output?.forgeRigGlbUrl])].filter((u) => BLOB.test(u || '')).slice(-20);
    const next = await updateRigging(buildId, {
      engine: 'forge-rigger', status: 'running', progress: 'starting', sandboxName: sandbox.name, cmdId: cmd.cmdId, workerCommit: worker.commit || null, sourceGlbUrl: src,
      options: o, ...(rigHistory.length ? { rigHistory } : {}), startedAt: new Date().toISOString(), finishedAt: null, error: null
    });
    try { await redis([['SADD', 'forge:pending:v1', String(buildId)]]); } catch (e) {}
    return res.status(200).json({ ok: true, buildId, forgeRig: next.forgeRig });
  } catch (err) {
    try { await redis([['DEL', lockKey]]); } catch (e) {}
    return res.status(err.status || 500).json({ ok: false, error: err?.message || String(err) });
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const { buildId, force, sourceUrl, skirtfix, headUp, headUrl, armorUrl, anchorsUrl, cutBridges, headScale, npc, handFit, species, gloves, rebel001, jaw, tailOff } = body(req);
  if (rebel001 === true) {
    try { return await startRebel001(req, res, { force: !!force }); } catch (err) { return res.status(500).json({ ok: false, error: err?.message || String(err) }); }
  }
  if (!buildId) return res.status(400).json({ ok: false, error: 'Missing buildId' });
  try {
    const rec = await loadBuild(buildId);
    const admin = isAdminRequest(req);
    if (gloves !== undefined) return await startGloves(req, res, rec, buildId, admin, gloves);
    if (rec.master001) return await startRebel001(req, res, { force: !!force, rec });   // a re-rig of #001's build: its own joints again
    if ((sourceUrl || skirtfix || headUp || headUrl || armorUrl || anchorsUrl || cutBridges || headScale || npc || handFit) && !admin) return res.status(401).json({ ok: false, error: 'sourceUrl / skirtfix / headUp / headUrl / armorUrl / anchorsUrl / cutBridges / headScale / npc / handFit require admin' });
    if (jaw !== undefined && !admin) return res.status(401).json({ ok: false, error: 'jaw requires admin' });
    if (jaw !== undefined && jaw !== true && jaw !== false) return res.status(400).json({ ok: false, error: 'jaw must be true or false' });
    if (jaw === true && (npc || !isMaster(rec))) return res.status(400).json({ ok: false, error: 'Only Rebel #001 has a jaw', code: 'jaw_001_only' });
    // Dec 17 an admin re-rig (force) of a player character keeps what its rig was made with, unless the request sends
    // something else: the sculpt it was rigged from, its head (a set scale, the head auto-size it had, or none for a rig
    // made before the head step, v2.9) and its skirt / head / armour fixes. Before, a re-rig dropped them: #4's 0.9 head
    // scale went, and old plain heads (#893, #1555) got a head auto-size. NPC re-rigs send their own (the NPC Forge).
    const cur = rec.forgeRig || {};
    const keep = !!force && admin && !npc && !!cur.options && typeof cur.options === 'object';
    const ko = keep ? cur.options : {};
    const given = (v) => !(v === undefined || v === null || v === '');
    const pick = (v, k) => (given(v) ? v : ko[k]);
    const eSkirt = !!pick(skirtfix, 'skirtfix'), eCut = !!pick(cutBridges, 'cutBridges');
    const eHeadUrl = pick(headUrl, 'headUrl') || null, eArmor = pick(armorUrl, 'armorUrl') || null, eAnchors = pick(anchorsUrl, 'anchorsUrl') || null;
    const eHs = pick(headScale, 'headScale'), eUp = pick(headUp, 'headUp');
    const hs = !given(eHs) ? null : Number(eHs); if (hs !== null && (!Number.isFinite(hs) || hs < 0.8 || hs > 1.1)) return res.status(400).json({ ok: false, error: 'headScale must be 0.8..1.1' });
    const up = Number(eUp || 0); if (!Number.isFinite(up) || up < -20 || up > 25) return res.status(400).json({ ok: false, error: 'headUp must be -20..25 degrees' });
    if (sourceUrl && !SOURCE_OK.test(String(sourceUrl))) return res.status(400).json({ ok: false, error: 'sourceUrl must be a GLB in this repo or our Blob store' });
    if (eHeadUrl && !SOURCE_OK.test(String(eHeadUrl))) return res.status(400).json({ ok: false, error: 'headUrl must be a GLB in this repo or our Blob store' });
    if (eArmor && !SOURCE_OK.test(String(eArmor))) return res.status(400).json({ ok: false, error: 'armorUrl must be a GLB in this repo or our Blob store' });
    if (!!eArmor !== !!eAnchors || (eAnchors && !ANCHORS_OK.test(String(eAnchors)))) return res.status(400).json({ ok: false, error: 'armorUrl needs anchorsUrl (a .json in assets/forge/sources)' });
    const sha = String(process.env.VERCEL_GIT_COMMIT_SHA || ''), mended = MENDED[buildId] && /^[0-9a-f]{40}$/.test(sha) ? `https://raw.githubusercontent.com/D1stknight/rebel-ants-village/${sha}/assets/forge/sources/${MENDED[buildId]}` : null;
    const src = sourceUrl || mended || (keep && cur.sourceGlbUrl) || sourceGlbUrl(rec);
    if (!src) return res.status(409).json({ ok: false, error: 'Build has no stored GLB yet (run forge-3d-store-glb first)' });
    // v2.18 the NPC Forge's hand fit; a Rebel's re-rig keeps the gloves its holder forged (Rebel Forge gloves)
    const hf = npc ? cleanHandFit(handFit) : cleanHandFit(handFit !== undefined ? handFit : cur.options?.handFit);
    // v2.41 #001's jaw: asked for, or kept from the rig it replaces
    const withJaw = !npc && isMaster(rec) && (jaw !== undefined ? jaw : !!cur.options?.jaw);
    if (cur.status === 'running' && !(force && admin)) return res.status(200).json({ ok: true, forgeRig: cur, alreadyRunning: true });
    if (cur.status === 'succeeded' && !(force && admin)) return res.status(200).json({ ok: true, forgeRig: cur, alreadyDone: true });
    if (force && !admin) return res.status(401).json({ ok: false, error: 'Re-rigging requires admin' });

    // Phase 0: per-visitor limit first (so one visitor can't burn the global cap), then the global daily cap. Admins skip both.
    if (!admin) {
      // Phase 2: only inside a forge the Rebel's owner started
      if (!(await requireForgeStep(req, res, { collectionKey: rec.collectionKey, tokenId: rec.tokenId, step: 'rig' }))) return;
      if (!(await enforceRateLimit(req, res, 'rig-start', 6, 86400, 'rig jobs today'))) return;
      const day = new Date().toISOString().slice(0, 10);
      const [cnt] = await redis([['INCR', `forge:rig:count:${day}`], ['EXPIRE', `forge:rig:count:${day}`, 172800]]);
      if (Number(cnt?.result || 0) > DAILY_LIMIT) return res.status(429).json({ ok: false, error: 'Daily rig limit reached, try again tomorrow' });
    }

    const worker = await getJson(WORKER_KEY);
    if (!worker?.snapshotId) return res.status(503).json({ ok: false, error: 'Rig worker is not built yet' });

    // v2.13 NPC Forge (admin): the NPC clip set instead of the fight / weapon moves (job.sh FORGE_NPC)
    const name = npc ? `npc_${sanitize(rec.tokenId || rec.rebelId, 'x')}` : `rebel${sanitize(rec.tokenId || rec.rebelId, 'x')}`;
    const friend = npc ? '' : await friendSpeciesOf(rec);   // v2.36 Chumpz / Saints players
    const headAuto = hs === null && !npc && !friend ? (keep ? ko.headAuto === true : await headAutoFor(rec)) : false;
    // v2.23 NPC species (the NPC Forge's collection): Chumpz are apes, Saints are humans, from the page or the NPC's key
    // (chumpz_ / saints_). Only those get FORGE_NPC_SPECIES; Rebel villagers (ants) run exactly as before.
    const npcSpecies = !npc ? '' : ['ape', 'human'].includes(String(species)) ? String(species) : String(species) === 'ant' ? '' : /^chumpz_/.test(rec.tokenId || '') ? 'ape' : /^(saints|sher|kid|vil)_/.test(rec.tokenId || '') ? 'human' : '';   // (villagers: the body handling Sanguira and Elaria proved with their big heads and bare hands)
    // v2.46 a Rebel's gloves on its forearm's own line: every new rig and every re-rig on a 2.46+ worker (never NPCs,
    // friends or #001, whose gloves stay as they are)
    const align = !npc && !friend && !isMaster(rec) && riggerNum(worker.version) >= GLOVE_ALIGN_FROM;
    const { sandbox, cmd } = await runJob(worker, buildId, src, name, { ...cuffEnv(rec), ...optionEnv({ skirtfix: eSkirt, up, headUrl: eHeadUrl, armorUrl: eArmor, anchorsUrl: eAnchors, cutBridges: eCut, hs, headAuto, npc, npcSpecies, friend, hf }), ...(withJaw ? { FORGE_JAW: '1' } : {}), ...chibiEnv(rec), ...(npc ? villagerEnv(rec, tailOff !== false) : {}), ...(npc ? bookJointsEnv(rec) : { ...anthonyEnv(rec), ...neckCutEnv(rec), ...dropLooseEnv(rec), ...capeEnv(rec), ...armClearEnv(rec), ...bookFixEnv(rec), ...bookJointsEnv(rec) }), ...gloveAlignEnv(align) });
    // Dec 17 an admin re-rig of a rigged player character keeps the rig it replaces (prev) until the new one is done: a job
    // that fails, times out or does not pass the rig checks (when the old rig did) puts it back (forge-rig-status), so a
    // character in play never loses a working rig
    const at = new Date().toISOString(), oldRig = rec.output?.forgeRigGlbUrl || '';
    const rerig = force && admin && !npc && cur.status === 'succeeded' && BLOB.test(oldRig) ? { from: oldRig, by: 'admin', startedAt: at, prev: (({ rerig: _r, ...p }) => p)(cur) } : null;
    const next = await updateRigging(buildId, {
      engine: 'forge-rigger',
      status: 'running',
      progress: 'starting',
      sandboxName: sandbox.name,
      cmdId: cmd.cmdId,
      workerCommit: worker.commit || null,
      sourceGlbUrl: src,
      options: { skirtfix: eSkirt, headUp: up || 0, headUrl: eHeadUrl, armorUrl: eArmor, anchorsUrl: eAnchors, cutBridges: eCut, headScale: hs, headAuto, npc: !!npc, handFit: hf, species: npcSpecies || null, friend: friend || null, gloveAlign: align, ...(npc && villagerEnv(rec).FORGE_NO_SPINE_ALIGN ? { tailOff: tailOff !== false } : {}), ...(withJaw ? { jaw: true } : {}) },
      // #001 (and, Nov 3, any admin re-rig of a player character: rigger 2.44's head / neck fix): the rig a re-rig replaces
      // leads to the new one (forge-rig-status links rigHistory), so saved characters follow it. NPCs keep their own
      // approvals (the NPC Forge approves a new rig).
      ...((isMaster(rec) || (force && admin && !npc)) && BLOB.test(rec.output?.forgeRigGlbUrl || '') ? { rigHistory: [...new Set([...(cur.rigHistory || []), rec.output.forgeRigGlbUrl])].filter((u) => BLOB.test(u || '')).slice(-20) } : {}),
      rerig,
      startedAt: at,
      finishedAt: null,
      error: null
    });
    try { await redis([['SADD', 'forge:pending:v1', String(buildId)]]); } catch (e) {}   // Phase 2: the finisher collects the result
    const fr = next.forgeRig, out = fr.rerig ? { ...fr, rerig: (({ prev: _p, ...n }) => n)(fr.rerig) } : fr;
    return res.status(200).json({ ok: true, forgeRig: out });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
}
