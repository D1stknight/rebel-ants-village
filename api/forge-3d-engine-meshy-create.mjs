import { requireForgeStep } from './_wallet.mjs';
import { enforceRateLimit, isAllowedAssetUrl, isOwnForgePicture } from './_guard.mjs';
import { isAdminRequest } from './_admin-auth.mjs';
import { forgeSculptRequest, meshyCreate } from './_meshy.mjs';
// Meshy v2 (api/_meshy.mjs): Image to 3D for the front alone, Multi-Image to 3D for front + back (+ the sides: no guessed
// back of the head). Builds made before Dec 16 have engineVersion 'meshy_v1_create'.
const MESHY_ENGINE_VERSION = 'meshy_v2_create';

function getRedisConfig() {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '',
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
  };
}

function isRedisConfigured() {
  const { url, token } = getRedisConfig();
  return Boolean(url && token);
}

function getBuildRecordKey(buildId) {
  return `forge:3d-build:v1:${buildId}`;
}

async function redisPipeline(commands) {
  const { url, token } = getRedisConfig();

  if (!url || !token) {
    throw new Error('Redis is not configured');
  }

  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.error || `Redis request failed with status ${response.status}`);
  }

  return Array.isArray(data) ? data : [];
}

function readMeshyCreatePayload(payload) {
  const body = payload || {};
  const buildRequest = body.buildRequest || {};
  const productionReference = body.productionReference || body.selectedConcept || buildRequest.productionReference || {};
  const generationInput = body.generationInput || {};

  const buildId = body.buildId || buildRequest.buildId || null;
  const imageUrl =
    body.imageUrl ||
    productionReference.imageUrl ||
    buildRequest.sourceImage?.imageUrl ||
    buildRequest.sourceImageUrl ||
    null;

  if (!buildId) {
    throw new Error('Missing buildId');
  }

  if (!imageUrl) {
    throw new Error('Missing production reference imageUrl');
  }

  const backImageUrl =
    body.backImageUrl ||
    productionReference.backImageUrl ||
    buildRequest.sourceImage?.backImageUrl ||
    null;

  return {
    buildId,
    imageUrl,
    backImageUrl,
    productionReference,
    generationInput,
    sideImageUrls: Array.isArray(body.sideImageUrls) ? body.sideImageUrls.filter((u) => typeof u === 'string').slice(0, 2) : [],
    requestedOptions: body.options || {}
  };
}

function buildMeshyRequest({ imageUrl, backImageUrl, sideImageUrls, requestedOptions }) {
  // front + back (+ up to two side views): more views, fewer guessed surfaces (mask on the back of the head etc.)
  return forgeSculptRequest({ imageUrl, backImageUrl, sideImageUrls, options: requestedOptions || {} });
}

async function updateBuildWithMeshyTask({ buildId, meshyTaskId, meshyRequest, meshyResponse, meshyEndpoint = 'image-to-3d' }) {
  if (!isRedisConfigured()) {
    return {
      saved: false,
      storage: 'not_configured',
      message: 'Redis env vars are not configured yet.'
    };
  }

  const recordKey = getBuildRecordKey(buildId);
  const recordResult = await redisPipeline([
    ['GET', recordKey]
  ]);

  const rawRecord = recordResult?.[0]?.result || null;

  if (!rawRecord) {
    return {
      saved: false,
      storage: 'redis',
      recordKey,
      message: 'Build record was not found. The Rebel Forge sculpt still started.'
    };
  }

  let buildRecord;
  try {
    buildRecord = JSON.parse(rawRecord);
  } catch(e) {
    throw new Error('Build record could not be parsed');
  }

  const updatedRecord = {
    ...buildRecord,
    status: 'submitted_to_meshy',
    updatedAt: new Date().toISOString(),
    engine: {
      provider: 'meshy',
      engineVersion: MESHY_ENGINE_VERSION,
      taskId: meshyTaskId,
      endpoint: meshyEndpoint,
      api: 'v2',
      status: 'submitted',
      request: meshyRequest,
      response: meshyResponse
    },
    nextStep: 'poll_meshy_status'
  };

  await redisPipeline([
    ['SET', recordKey, JSON.stringify(updatedRecord)]
  ]);

  return {
    saved: true,
    storage: 'redis',
    recordKey,
    buildRecord: updatedRecord
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const apiKey = process.env.MESHY_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        ok: false,
        error: 'Missing MESHY_API_KEY'
      });
    }

    const createPayload = readMeshyCreatePayload(req.body || {});

    // Phase 0 cost guard: players can only start Meshy for an existing build that has no task yet,
    // with our reference images and the default model settings. Admins keep full control.
    const admin = isAdminRequest(req);
    if (!admin) {
      if (!(await enforceRateLimit(req, res, 'meshy-create', 18, 86400, '3D generations today'))) return;   // Dec 16: 9 sculpts a paid forge (SCULPT 3 MORE)
      if (!isAllowedAssetUrl(createPayload.imageUrl) || (createPayload.backImageUrl && !isAllowedAssetUrl(createPayload.backImageUrl))) {
        return res.status(400).json({ ok: false, error: 'Reference images must come from the Forge' });
      }
      const existing = createPayload.buildId ? (await redisPipeline([['GET', getBuildRecordKey(createPayload.buildId)]]))?.[0]?.result : null;
      if (!existing) return res.status(404).json({ ok: false, error: 'Build not found' });
      let rec = {}; try { rec = JSON.parse(existing); } catch (e) {}
      if (rec?.engine?.taskId) return res.status(409).json({ ok: false, error: 'This build already has a 3D generation running or done' });
      // Phase 2: only inside a forge the Rebel's owner started
      if (!(await requireForgeStep(req, res, { collectionKey: rec.collectionKey, tokenId: rec.tokenId, step: 'meshy' }))) return;
      // (Dec 18) and only from this Rebel's own Forge pictures in our store (the ones its forge drew and uploaded), never
      // a picture from anywhere else
      const own = (u) => isOwnForgePicture(u, rec.collectionKey, rec.tokenId);
      if (!own(createPayload.imageUrl) || (createPayload.backImageUrl && !own(createPayload.backImageUrl))) {
        return res.status(400).json({ ok: false, error: 'Reference images must be this Rebel\'s own Forge pictures' });
      }
      const po = createPayload.requestedOptions || {};
      createPayload.requestedOptions = po.pose_mode === 'none' ? { pose_mode: 'none' } : {};
      createPayload.sideImageUrls = (createPayload.sideImageUrls || []).filter((u) => own(u)).slice(0, 2);   // side views must be its Forge pictures too
    }
    const { endpoint: meshyEndpoint, body: meshyRequest } = buildMeshyRequest(createPayload);
    const made = await meshyCreate(meshyEndpoint, meshyRequest, apiKey);

    if (!made.ok) {
      console.error('Meshy create error:', made.status, made.data);
      throw new Error(made.taskId ? made.error : (made.status >= 200 && made.status < 300 ? 'The Rebel Forge sculpt did not start (no task ID)' : `Rebel Forge sculpt failed to start: ${made.error}`));
    }

    const meshyTaskId = made.taskId;
    const meshyData = made.data;

    const storageResult = await updateBuildWithMeshyTask({
      buildId: createPayload.buildId,
      meshyTaskId,
      meshyRequest,
      meshyResponse: meshyData,
      meshyEndpoint
    });
    // Phase 2: the server finisher (api/forge-sweep) watches this build so it finishes even if the player leaves
    try { await redisPipeline([['SADD', 'forge:pending:v1', String(createPayload.buildId)]]); } catch (e) {}

    return res.status(200).json({
      ok: true,
      provider: 'meshy',
      submitted: true,
      buildId: createPayload.buildId,
      meshyTaskId,
      meshyRequest,
      meshyResponse: meshyData,
      storageResult,
      message: 'Rebel Forge sculpt started.'
    });
  } catch (err) {
    console.error('forge-3d-engine-meshy-create error:', err);

    return res.status(500).json({
      ok: false,
      error: 'Could not start the Rebel Forge sculpt',
      detail: err && err.message ? err.message : 'Unknown error'
    });
  }
}
