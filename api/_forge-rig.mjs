// Shared helpers for the automated Forge Rigger (Vercel Sandbox worker).
// The worker image is a sandbox snapshot built by forge-worker/setup.sh; each rig job starts a fresh sandbox from it.
import { Sandbox } from '@vercel/sandbox';

export const REPO = 'D1stknight/rebel-ants-village';
export const WORKER_KEY = 'forge:rig-worker:v1';          // { snapshotId, commit, builtAt, setup: {...} }
export const PACK_KEY = 'forge:rig-worker:pack:v1';       // { "mixamo/jab.npz": url, ... }
export const FW = '/vercel/sandbox/fw';
export const JOB_DIR = '/vercel/sandbox/job';
export const JOB_TIMEOUT_MS = 20 * 60 * 1000;

function redisConfig() {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '',
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
  };
}

export async function redis(commands) {
  const { url, token } = redisConfig();
  if (!url || !token) throw new Error('Redis is not configured');
  const r = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands)
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error || `Redis request failed with status ${r.status}`);
  return Array.isArray(data) ? data : [];
}

export async function getJson(key) {
  const [res] = await redis([['GET', key]]);
  return res?.result ? JSON.parse(res.result) : null;
}

export async function setJson(key, value) {
  await redis([['SET', key, JSON.stringify(value)]]);
}

export const buildKey = (buildId) => `forge:3d-build:v1:${buildId}`;

export async function loadBuild(buildId) {
  const rec = await getJson(buildKey(buildId));
  if (!rec) throw new Error('Build record not found');
  return rec;
}

// Merge a rigging update into the build record (re-reads first so parallel writers are not clobbered).
export async function updateRigging(buildId, patch, outputPatch) {
  const rec = await loadBuild(buildId);
  const next = {
    ...rec,
    updatedAt: new Date().toISOString(),
    forgeRig: { ...(rec.forgeRig || {}), ...patch },
    output: outputPatch ? { ...(rec.output || {}), ...outputPatch } : rec.output
  };
  await setJson(buildKey(buildId), next);
  return next;
}

// Write the build's forgeRig as given (nothing of the one there is kept): putting a rig back exactly as it was.
export async function replaceRigging(buildId, forgeRig, outputPatch) {
  const rec = await loadBuild(buildId);
  const next = { ...rec, updatedAt: new Date().toISOString(), forgeRig, output: outputPatch ? { ...(rec.output || {}), ...outputPatch } : rec.output };
  await setJson(buildKey(buildId), next);
  return next;
}

// Dec 17 an admin re-rig of a rigged player character keeps the rig it replaces on its note (forgeRig.rerig.prev) until
// the new one is done (forge-rig-start). The finisher that collects the job (forge-rig-status: a page watching it, or
// forge-sweep's cron, which runs the production site's code) closes the note, or puts the old rig back when the job failed
// or its rig does not pass the checks the old one passed. A finisher from before the note (the production site's code
// until dev -> main) collects the job without either: settleRerig() does it on the next read of the build.
const RIG_BLOB = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;
export const rerigOpen = (fr) => !!(fr?.rerig?.prev && fr.rerig.startedAt === fr.startedAt && !fr.rerig.doneAt && !fr.rerig.failedAt);
export const rerigQaError = (qa) => `The new rig did not pass the checks (${(qa?.reasons || []).slice(0, 2).join('; ') || 'QA'})`;
// the old rig back exactly as it was (the job's own keys go), with what happened on the note
export function rerigPutBack(buildId, fr, note, outputPatch) {
  const { prev, ...n } = fr.rerig;
  return replaceRigging(buildId, { ...prev, rerig: { ...n, ...note } }, outputPatch);
}
export async function settleRerig(buildId, rec) {
  if (!rec?.forgeRig || rec.forgeRig.status === 'running' || !rerigOpen(rec.forgeRig)) return rec;
  const [lock] = await redis([['SET', `forge:rig:settle:${buildId}`, '1', 'NX', 'EX', 30]]);
  if (lock?.result !== 'OK') return rec;
  try {
    const cur = await loadBuild(buildId), f = cur.forgeRig;   // again, under the lock
    if (!f || f.status === 'running' || !rerigOpen(f)) return cur;
    const { prev, ...n } = f.rerig, at = f.finishedAt || new Date().toISOString();
    const url = f.forgeRigGlbUrl || null, made = f.status === 'succeeded' && RIG_BLOB.test(url || '') && url !== n.from;
    const was = prev.qa?.verdict || prev.verdict, qaFail = made && (f.qa?.verdict || f.verdict) === 'fail' && was !== 'fail';
    if (made && !qaFail) {
      if (RIG_BLOB.test(n.from || '')) { try { await redis([['SET', `forge:rig-latest:v1:${n.from}`, url]]); } catch (e) {} }
      return updateRigging(buildId, { rerig: { ...n, doneAt: at, url } });
    }
    let outputPatch;
    if (made) {
      // the other finisher saved a rig that does not pass the checks: the rigs that led to it lead to the old one again
      const back = [...new Set([...(f.rigHistory || []), n.from])].filter((u) => RIG_BLOB.test(u || '') && u !== url);
      try { if (back.length) await redis(back.map((u) => (u === n.from ? ['DEL', `forge:rig-latest:v1:${u}`] : ['SET', `forge:rig-latest:v1:${u}`, n.from]))); } catch (e) {}
      outputPatch = { forgeRigGlbUrl: n.from, ...(prev.thumbUrl ? { forgeRigThumbUrl: prev.thumbUrl } : {}) };
    }
    const error = qaFail ? rerigQaError(f.qa) : f.status === 'failed' ? f.error || 'the re-rig did not finish' : 'the re-rig did not finish';
    return rerigPutBack(buildId, f, { failedAt: at, error, ...(f.failedStep ? { failedStep: f.failedStep, logTail: f.logTail } : {}) }, outputPatch);
  } finally { try { await redis([['DEL', `forge:rig:settle:${buildId}`]]); } catch (e) {} }
}

export function sanitize(value, fallback) {
  return String(value || fallback || 'unknown').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || fallback || 'unknown';
}

export function sourceGlbUrl(rec) {
  return rec?.output?.rebelGlbUrl || rec?.output?.glbUrl || null;
}

// v2.40 a build rigged on known joints (Rebel #001's own skeleton, forge-rig-start { rebel001 }): every job of that
// build (re-rigs, the moves / games packs) gets the same joints and triangle count, so they all make the same skeleton
export function jointsEnv(o) {
  return { ...(o?.joints ? { FORGE_JOINTS: JSON.stringify(o.joints) } : {}), ...(o?.decimate ? { FORGE_DECIMATE: String(o.decimate) } : {}) };
}

// v2.42 Ant-Thony's own moves (forge-worker/anim/clips_anthony.json: the stand-up set, sitting idle / talking, a wave,
// a stair climb) go into Rebel #001's games pack only: every job of a battle_for_colony token 1 build that makes a
// games pack (a re-rig, a games run) sets FORGE_ANTHONY. Other Rebels' jobs are unchanged.
export const isRebel001 = (rec) => (rec?.collectionKey || 'battle_for_colony') === 'battle_for_colony' && /^0*1$/.test(String(rec?.tokenId || '')) && !rec?.forgeRig?.options?.npc;
export const anthonyEnv = (rec) => (isRebel001(rec) ? { FORGE_ANTHONY: '1' } : {});

// v2.45 Universe's own characters (collection universe: Vicky's dolls) are chibi: a big head, short legs. Every job of
// such a build (the rig, re-rigs, glove fits, the moves / games packs) finds the neck and the crotch with landmarks.py's
// chibi rules (FORGE_CHIBI), so they all make the same skeleton. Everyone else's jobs are unchanged.
// (a Universe character painted grown from its artwork, bodyType 'universe_grown', has a normal body: the usual landmarks)
// (Dec 24) and the villagers (NPC Forge keys sher_..., kid_..., vil_...): Miguel's drawings have the same big heads
export const chibiEnv = (rec) => ((rec?.collectionKey === 'universe' && rec.bodyType !== 'universe_grown') || (rec?.collectionKey === 'npc' && /^(sher|kid|vil)_/.test(String(rec.tokenId || ''))) ? { FORGE_CHIBI: '1' } : {});

// v2.57 (Dec 25) the same villagers keep the straight back of their sculpt (as Saints and Chumpz players since 2.37): turned
// onto the ant master's spine, Pip leaned 13 degrees back in every move. And no tail (taildrop.py) unless the card says keep it.
// v2.71 HAND_MAX: the longest hand (x the height) for a villager with thin bare arms: Berry's usual one stood out round the wrist
const HAND_MAX = { kid_berry: '0.115' };
const CUFFS = { sher_keeper: '0.412,0.110,0.349' };   // v2.77 his wrist bands took the gold of the sleeve's edge (sent first, so a colour picked in the Hands panel wins)
export const cuffEnv = (rec) => (rec?.collectionKey === 'npc' && CUFFS[rec.tokenId] ? { FORGE_CUFF_RGB: CUFFS[rec.tokenId] } : {});
const CAPES = { sher_sheriff: 'sheriff', sher_keeper: 'keeper', sher_guard: 'guard', sher_captain: 'captain' };   // v2.73 a cape added to the finished rig (addcape.py STYLES)
export const villagerEnv = (rec, tailOff) => (rec?.collectionKey === 'npc' && /^(sher|kid|vil)_/.test(String(rec.tokenId || '')) ? { FORGE_NO_SPINE_ALIGN: '1', FORGE_HEAD_CHEST_REST: '1', FORGE_SEAMWELD: '1', FORGE_OWN_HAND: '1', FORGE_UNDERLAYER: '1', FORGE_STAND_TALL: '1', FORGE_BOOT_FLOOR: '1', FORGE_ARM_CLEAR: '1', ...(HAND_MAX[rec.tokenId] ? { FORGE_HAND_MAX: HAND_MAX[rec.tokenId] } : {}), ...(CAPES[rec.tokenId] ? { FORGE_ADD_CAPE: CAPES[rec.tokenId] } : {}), ...(tailOff ? { FORGE_TAIL_OFF: '1' } : {}) } : {});

// v2.51 the 11 characters of the book (collection book_cast, forged by an admin from pictures of the Playground's models):
// masks and helmets that hang over the collar come out of the sculpt as one skin with it. Their rigs (first rig, re-rigs,
// glove fits) get neckcut.py. It changes the finished rig.glb only, so the moves / games packs need nothing.
// Only Buke (108) and Bushi (109) need it: a character whose mask is clear of the collar (Warrior 110) is better without,
// the cut went through his bandana's loose end.
const NECK_CUT_FOR = new Set(['108', '109']);
export const neckCutEnv = (rec) => (rec?.collectionKey === 'book_cast' && NECK_CUT_FOR.has(String(rec.tokenId)) ? { FORGE_NECK_CUT: '1' } : {});

// v2.52 the book's Warrior (110): the loose end of his bandana came out of the sculpt as a scrap in the air behind his head.
// Every job of his builds (rig, re-rigs, moves / games packs) takes it off the source first, so they all measure the same body.
const DROP_LOOSE_FOR = new Set(['110']);
export const dropLooseEnv = (rec) => (rec?.collectionKey === 'book_cast' && DROP_LOOSE_FOR.has(String(rec.tokenId)) ? { FORGE_DROP_LOOSE: '1' } : {});
// v2.53 the book's Yamabushi (111): his cape swings on its own spring chains instead of riding his shoulders.
const CAPE_FOR = new Set(['111']);
export const capeEnv = (rec) => (rec?.collectionKey === 'book_cast' && CAPE_FOR.has(String(rec.tokenId)) ? { FORGE_CAPE: '1', FORGE_ARM_CLEAR: '1' } : {});   // v2.56 and his hands stay outside his coat and off his mask
// Dec 25 every other book character (101 Ronin .. 110 Warrior): only the hand step, no cape (111 has it above). Ronin's
// guard fist sat 3 cm off his mask and his hand brushed into his coat in the walk; with it 10 cm, and outside the coat.
const ARM_CLEAR_FOR = new Set(['101', '102', '103', '104', '105', '106', '107', '108', '109', '110']);
export const armClearEnv = (rec) => (rec?.collectionKey === 'book_cast' && ARM_CLEAR_FOR.has(String(rec.tokenId)) ? { FORGE_ARM_CLEAR: '1' } : {});
// v2.54 the book's Yamabushi: his big shoulder armour hid the shoulders from the landmarks (the joints came out half way down
// the upper arm, a 29 cm arm: fists on his chest in the fight stance). This one sculpt gets its shoulders, collar bones and
// elbows by hand; every other joint is the one landmarks found. Another sculpt of him goes back to landmarks.
// v2.80 the book's Wokou: his long torn coat hid his legs from the side, so the knees came out 10 cm back, in the coat, and every
// move bent them some 40 deg too far ("not standing straight"): his own knees and ankles here.
const BOOK_JOINTS = { build_1798230323431: {"Hips":[0.0,-0.093,0.8124],"Spine":[0.0,-0.1403,0.9677],"Spine1":[0.0,-0.1003,1.1541],"Spine2":[0.0,-0.0682,1.3404],"Neck":[0.0,-0.0566,1.5047],"Head":[0.0,-0.0738,1.5958],"HeadTop_End":[0.0,-0.0738,1.7119],"LeftArm":[0.1776,-0.0583,1.4136],"LeftShoulder":[0.0622,-0.0759,1.4236],"LeftHand":[0.4399,-0.1404,0.9666],"LeftForeArm":[0.3239,-0.0659,1.1691],"Left_handC":[0.4769,-0.1736,0.9019],"Left_tip":[0.5221,-0.195,0.8229],"LeftUpLeg":[0.11,-0.0441,0.7828],"LeftFoot":[0.2101,-0.052,0.0727],"LeftLeg":[0.15,-0.05,0.53],"LeftToeBase":[0.2101,-0.2124,0.035],"LeftToe_End":[0.2101,-0.2936,0.03],"RightArm":[-0.1788,-0.0577,1.4136],"RightShoulder":[-0.0626,-0.0697,1.4236],"RightHand":[-0.4402,-0.1416,0.9666],"RightForeArm":[-0.3247,-0.0673,1.1691],"Right_handC":[-0.4771,-0.1752,0.9019],"Right_tip":[-0.5221,-0.1924,0.8229],"RightUpLeg":[-0.055,-0.0674,0.7828],"RightFoot":[-0.2121,-0.052,0.0727],"RightLeg":[-0.15,-0.05,0.53],"RightToeBase":[-0.2121,-0.2125,0.035],"RightToe_End":[-0.2121,-0.2941,0.03]},
  build_1798078215064: {"Hips":[0.0,-0.0294,0.8108],"Spine":[0.0,0.0766,0.941],"Spine1":[0.0,0.0491,1.0972],"Spine2":[0.0,-0.0173,1.2534],"Neck":[0.0,-0.0302,1.4616],"Head":[0.0,-0.1032,1.6118],"HeadTop_End":[0.0,-0.1032,1.7299],"LeftArm":[0.175,0.015,1.375],"LeftShoulder":[0.06,0.01,1.385],"LeftHand":[0.48,-0.0934,1.0317],"LeftForeArm":[0.35,-0.03,1.195],"Left_handC":[0.5328,-0.1147,0.9747],"Left_tip":[0.5974,-0.1093,0.905],"LeftUpLeg":[0.11,0.0227,0.7908],"LeftFoot":[0.2235,-0.0357,0.0798],"LeftLeg":[0.1668,-0.042,0.4353],"LeftToeBase":[0.2235,-0.1486,0.035],"LeftToe_End":[0.2235,-0.2239,0.03],"RightArm":[-0.175,0.015,1.375],"RightShoulder":[-0.06,0.005,1.385],"RightHand":[-0.4551,-0.0733,1.0615],"RightForeArm":[-0.34,-0.025,1.205],"Right_handC":[-0.52,-0.1113,0.9911],"Right_tip":[-0.5994,-0.1083,0.905],"RightUpLeg":[-0.085,0.0268,0.7908],"RightFoot":[-0.2232,-0.029,0.0907],"RightLeg":[-0.1541,-0.0473,0.4408],"RightToeBase":[-0.2232,-0.146,0.035],"RightToe_End":[-0.2232,-0.2239,0.03]} };
// v2.80 the book's Shogun, Ashigaru, Sohei, Wokou (rigger/bookfix.py): faces that turn with the head as one piece, a straighter stand
const BOOK_FIX_FOR = new Set(['104', '105', '106', '107']);
export const bookFixEnv = (rec) => (rec?.collectionKey === 'book_cast' && BOOK_FIX_FOR.has(String(rec.tokenId)) ? { FORGE_BOOK_FIX: String(rec.tokenId) } : {});
export const bookJointsEnv = (rec) => (rec?.collectionKey === 'book_cast' && BOOK_JOINTS[rec.buildId] ? { FORGE_JOINTS: JSON.stringify(BOOK_JOINTS[rec.buildId]) } : rec?.collectionKey === 'npc' && NPC_JOINTS[rec.buildId] ? { FORGE_JOINTS: JSON.stringify(NPC_JOINTS[rec.buildId]) } : {});
// The Keeper (Dec 25): his open hands are sculpted out to the side, so the wrist was looked for in the fingers. Measured along the arm; this sculpt only.
const NPC_JOINTS = { build_1798230010775: {"Hips":[0.0,-0.0094,0.5392],"Spine":[0.0,-0.0378,0.6662],"Spine1":[0.0,-0.0206,0.8186],"Spine2":[0.0,0.0213,0.971],"Neck":[0.0,-0.0492,1.0962],"Head":[0.0,0.0459,1.1653],"HeadTop_End":[0.0,0.0459,1.6358],"LeftArm":[0.179,0.022,1.022],"LeftShoulder":[0.0625,0.0026,1.0319],"LeftHand":[0.505,0.006,0.762],"LeftForeArm":[0.337,0.027,0.895],"Left_handC":[0.585,-0.01,0.718],"Left_tip":[0.672,-0.032,0.646],"LeftUpLeg":[0.0825,0.011,0.5205],"LeftFoot":[0.161,0.0208,0.1235],"LeftLeg":[0.1217,0.0203,0.322],"LeftToeBase":[0.161,-0.1159,0.035],"LeftToe_End":[0.161,-0.2071,0.03],"RightArm":[-0.161,0.022,1.022],"RightShoulder":[-0.0564,0.0115,1.0305],"RightHand":[-0.488,0.006,0.763],"RightForeArm":[-0.319,0.028,0.896],"Right_handC":[-0.567,-0.01,0.718],"Right_tip":[-0.66,-0.032,0.646],"RightUpLeg":[-0.0825,0.0075,0.5205],"RightFoot":[-0.147,0.0203,0.1235],"RightLeg":[-0.1147,0.017,0.322],"RightToeBase":[-0.147,-0.1162,0.035],"RightToe_End":[-0.147,-0.2072,0.03]} };

// v2.46 a Rebel's gloves on its forearm's own line (handswap ALIGN; never NPCs, Chumpz / Saints / Universe players or
// #001). Every job says whether it may (FORGE_GLOVE_ALIGN 1 / 0) and the build records what its rig had
// (options.gloveAlign), so a later pack (a moves or games run, maybe on another worker version) makes the same skeleton
// as the rig it goes with. A rig from before 2.46 has none: its packs stay without it.
export const riggerNum = (v) => { const m = /^(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? Number(m[1]) * 1000 + Number(m[2]) : 0; };
export const GLOVE_ALIGN_FROM = 2046;
export const gloveAlignEnv = (on) => ({ FORGE_GLOVE_ALIGN: on ? '1' : '0' });

// the rigger version of each worker commit (forge-worker/manifest.json there), kept in Redis once read
export async function riggerVersions(commits) {
  const out = {}; if (!commits.length) return out;
  const kept = await redis(commits.map((c) => ['GET', `forge:rigger-version:v1:${c}`]));
  await Promise.all(commits.map(async (c, i) => {
    let v = kept[i]?.result || null;
    if (!v) {
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${c}/forge-worker/manifest.json`, { signal: AbortSignal.timeout(4000) });
        const m = r.ok ? (await r.json())?.version : null; v = typeof m === 'string' && /^\d+\.\d+$/.test(m) ? m : null;
      } catch (e) { v = null; }
      if (v) { try { await redis([['SET', `forge:rigger-version:v1:${c}`, v]]); } catch (e) {} }
    }
    out[c] = v;
  }));
  return out;
}

// the glove fit a rig was made with (forge-rig-start: the Rebel Forge's gloves, the NPC Forge's hands), as the job's env.
// A pack made later gets it too, so its hand and finger joints sit where the rig's do.
const srgb01 = (hex) => { const x = parseInt(hex.slice(1), 16); return [(x >> 16) & 255, (x >> 8) & 255, x & 255].map((c) => (c / 255).toFixed(3)).join(','); };
export function handFitEnv(hf) {
  if (!hf || typeof hf !== 'object') return {};
  const fit = { ...(hf.Left ? { Left: hf.Left } : {}), ...(hf.Right ? { Right: hf.Right } : {}) };
  const hex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
  return { ...(Object.keys(fit).length ? { FORGE_HAND_FIT: JSON.stringify(fit) } : {}), ...(hex(hf.glove) ? { FORGE_GLOVE_RGB: srgb01(hf.glove) } : {}), ...(hex(hf.cuff) ? { FORGE_CUFF_RGB: srgb01(hf.cuff) } : {}) };
}

// Credentials: Vercel OIDC inside the deployment (default). If OIDC is off for the project, set
// FORGE_SANDBOX_TOKEN (a Vercel access token) and the team/project ids are filled in from the system env.
export function creds() {
  const token = process.env.FORGE_SANDBOX_TOKEN;
  if (!token) return {};
  return { token, teamId: process.env.FORGE_SANDBOX_TEAM_ID || 'team_7tWG3HhBf0Ir5h0Hhz9ZAarq', projectId: process.env.VERCEL_PROJECT_ID || 'prj_CjuIvsLXKinzfIgUkmSkyWhKWqtc' };
}

export async function getSandbox(name) {
  return Sandbox.get({ name, ...creds() });
}

export async function readText(sandbox, path) {
  try {
    const buf = await sandbox.readFileToBuffer({ path });
    return buf ? buf.toString('utf8') : null;
  } catch (e) {
    return null;
  }
}

export function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

export { Sandbox };
