import { isAdminRequest } from './_admin-auth.mjs';
import { enforceRateLimit } from './_guard.mjs';
import { meshyGetTask } from './_meshy.mjs';
// Meshy v2 reads every task at GET /v2/tasks/{id}, the ones made on v1 too (api/_meshy.mjs)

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

function readStatusPayload(payload) {
  const body = payload || {};
  const buildId = body.buildId || body.buildRequest?.buildId || null;
  const meshyTaskId = body.meshyTaskId || body.taskId || body.buildRequest?.engine?.taskId || null;

  if (!buildId) {
    throw new Error('Missing buildId');
  }

  return {
    buildId,
    meshyTaskId
  };
}

async function loadBuildRecord(buildId) {
  if (!isRedisConfigured()) {
    throw new Error('Redis is not configured');
  }

  const recordKey = getBuildRecordKey(buildId);
  const recordResult = await redisPipeline([
    ['GET', recordKey]
  ]);

  const rawRecord = recordResult?.[0]?.result || null;

  if (!rawRecord) {
    throw new Error('Build record not found');
  }

  try {
    return {
      recordKey,
      rawRecord,
      buildRecord: JSON.parse(rawRecord)
    };
  } catch(e) {
    throw new Error('Build record could not be parsed');
  }
}

function normalizeMeshyStatus(status) {
  const normalized = String(status || '').toUpperCase();

  if (normalized === 'SUCCEEDED' || normalized === 'SUCCESS') {
    return 'completed';
  }

  if (normalized === 'FAILED' || normalized === 'ERROR' || normalized === 'CANCELED' || normalized === 'CANCELLED' || normalized === 'EXPIRED') {
    return 'failed';
  }

  if (normalized === 'PENDING') {
    return 'meshy_pending';
  }

  if (normalized === 'IN_PROGRESS' || normalized === 'PROCESSING') {
    return 'meshy_in_progress';
  }

  return 'submitted_to_meshy';
}

function extractGlbUrl(meshyData) {
  return (
    meshyData?.model_urls?.glb ||
    meshyData?.model_urls?.GLB ||
    meshyData?.output?.model_urls?.glb ||
    meshyData?.result?.model_urls?.glb ||
    meshyData?.glb_url ||
    null
  );
}

async function updateBuildRecordWithMeshyStatus({ recordKey, rawRecord, buildRecord, buildId, meshyTaskId, meshyData }) {
  const meshyStatus = meshyData?.status || meshyData?.task_status || meshyData?.state || 'unknown';
  const nextStatus = normalizeMeshyStatus(meshyStatus);
  const glbUrl = extractGlbUrl(meshyData);

  const updatedRecord = {
    ...buildRecord,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
    engine: {
      ...(buildRecord.engine || {}),
      provider: 'meshy',
      taskId: meshyTaskId,
      status: meshyStatus,
      lastCheckedAt: new Date().toISOString(),
      response: meshyData,
      modelUrls: meshyData?.model_urls || buildRecord.engine?.modelUrls || null,
      glbUrl: glbUrl || buildRecord.engine?.glbUrl || null
    },
    output: {
      ...(buildRecord.output || {}),
      glbUrl: glbUrl || buildRecord.output?.glbUrl || null,
      source: glbUrl ? 'meshy' : buildRecord.output?.source || null
    },
    nextStep: glbUrl ? 'download_or_store_glb' : 'poll_meshy_status'
  };

  // (Dec 18) written only if the record is still the one read before asking Meshy: a store, a rig or another poll that
  // changed it meanwhile is never overwritten with the older copy; then the record as it is now is answered
  const wrote = await redisPipeline([
    ['EVAL', CAS_SET, '1', recordKey, rawRecord, JSON.stringify(updatedRecord)]
  ]);
  if (Number(wrote?.[0]?.result) !== 1) {
    const now = await loadBuildRecord(buildId);
    return now.buildRecord;
  }

  return updatedRecord;
}

const CAS_SET = "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2]) return 1 end return 0";

// (Dec 18) a build whose sculpt is stored in our Blob store (or rigged) is past Meshy: its record is answered as it is,
// without asking Meshy or writing (a late poll used to put Meshy's short-lived link and status back over the stored ones)
function pastMeshy(rec) {
  return Boolean(rec?.output?.rebelGlbUrl || rec?.forgeRig || rec?.status === 'completed_stored_in_rebel_blob');
}

function answerOf(buildId, meshyTaskId, rec, meshyData) {
  const meshyStatus = meshyData?.status || meshyData?.task_status || meshyData?.state || rec?.engine?.status || 'unknown';
  return {
    ok: true,
    provider: 'meshy',
    buildId,
    meshyTaskId,
    meshyStatus,
    buildStatus: rec.status,
    glbUrl: rec.output?.glbUrl || null,
    meshyResponse: meshyData || rec.engine?.response || null,
    buildRecord: rec,
    message: rec.output?.glbUrl
      ? 'Rebel Forge sculpt is complete. GLB URL is ready.'
      : 'Rebel Forge sculpt is still processing.'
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

    const admin = isAdminRequest(req);
    // (Dec 18) a forge polls each sculpt every 8 s (three at a time, up to three rounds): 1,200 an hour per address is
    // several forges' worth; each poll costs a Meshy API call, so it can't be used to flood Meshy any more
    if (!admin && !(await enforceRateLimit(req, res, 'meshy-status', 1200, 3600, 'sculpt checks'))) return;

    const statusPayload = readStatusPayload(req.body || {});
    const { recordKey, rawRecord, buildRecord } = await loadBuildRecord(statusPayload.buildId);
    // Phase 0: players can only poll the task that belongs to this build.
    const meshyTaskId = (admin ? statusPayload.meshyTaskId : null) || buildRecord.engine?.taskId || null;

    if (pastMeshy(buildRecord) && !(admin && statusPayload.meshyTaskId)) {
      return res.status(200).json(answerOf(statusPayload.buildId, buildRecord.engine?.taskId || null, buildRecord, null));
    }

    if (!meshyTaskId) {
      return res.status(400).json({
        ok: false,
        error: 'Missing Rebel Forge sculpt task ID'
      });
    }

    const got = await meshyGetTask(meshyTaskId, apiKey);
    const meshyData = got.data;

    if (!got.ok) {
      console.error('Meshy status error:', got.status, meshyData);
      throw new Error(`Rebel Forge sculpt check failed: ${got.error}`);
    }

    const updatedBuildRecord = await updateBuildRecordWithMeshyStatus({
      recordKey,
      rawRecord,
      buildRecord,
      buildId: statusPayload.buildId,
      meshyTaskId,
      meshyData
    });

    return res.status(200).json(answerOf(statusPayload.buildId, meshyTaskId, updatedBuildRecord, meshyData));
  } catch (err) {
    console.error('forge-3d-engine-meshy-status error:', err);

    return res.status(500).json({
      ok: false,
      error: 'Could not check the Rebel Forge sculpt',
      detail: err && err.message ? err.message : 'Unknown error'
    });
  }
}
