// Meshy's v2 API (Dec 2026). Meshy freezes v1 on Jan 15, 2027 and switches it off on March 15, 2027, so every Forge
// sculpt goes through v2: POST /v2/image-to-3d or /v2/multi-image-to-3d (202 + the task object), GET /v2/tasks/{id}
// (any task, the ones made on v1 too). What changed for us:
// - the geometry model is `ai_model` ('meshy-7.5' since Dec 25, Miguel's pick; Meshy retires meshy-6 on Jan 28, 2027),
// - texturing needs its own `texture_model`: v2 textures with Meshy 7 ('meshy-7', PBR maps) or 'meshy-n1'; there is no
//   Meshy 6 texturing on v2 (Multi-Image to 3D takes only those two),
// - the results live under `output` (output.model_urls.glb, output.thumbnail_url), the error under task_error.
// normalizeTask() also puts model_urls / thumbnail_url at the top, where the pages and records read them from v1.

export const MESHY_V2 = 'https://api.meshy.ai/openapi/v2';
export const MESHY_MODELS = ['meshy-6', 'meshy-7.5', 'meshy-7.1', 'latest', 'meshy-6-lite'];
export const MESHY_DEFAULT_MODEL = 'meshy-7.5';
export const MESHY_TEXTURE_MODEL = 'meshy-7';

export function meshyModel(m) { return MESHY_MODELS.includes(m) ? m : MESHY_DEFAULT_MODEL; }

function clampInt(v, lo, hi, d) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; }

// a Forge character's sculpt: the front alone, or up to four views (front, back, the sides) of the same character
export function forgeSculptRequest({ imageUrl, backImageUrl, sideImageUrls, options }) {
  const o = options || {};
  const views = [imageUrl, backImageUrl, ...(sideImageUrls || [])].filter(Boolean).slice(0, 4);
  const textured = o.should_texture !== false;
  const body = {
    ...(views.length > 1 ? { image_urls: views } : { image_url: imageUrl }),
    ai_model: meshyModel(o.ai_model),
    // Meshy redraws our pictures before it sculpts unless told not to (its default): the NPC Forge sends the drawings as they are
    ...(o.image_enhancement === false ? { image_enhancement: false } : {}),
    should_texture: textured,
    ...(textured ? { texture_model: MESHY_TEXTURE_MODEL } : {}),
    enable_pbr: textured && o.enable_pbr !== false,
    should_remesh: o.should_remesh !== false,
    topology: o.topology === 'triangle' ? 'triangle' : 'quad',
    // 30k flattened armor relief into the normal map; ~90k keeps silhouette detail while staying village-friendly
    target_polycount: clampInt(o.target_polycount || process.env.FORGE_MESHY_POLYCOUNT || 90000, 100, 300000, 90000),
    // 'none' keeps the reference image's own pose (Meshy's forced A-pose spread #4998's bulky arms far from the body)
    ...(o.pose_mode === 'none' ? {} : { pose_mode: o.pose_mode === 't-pose' ? 't-pose' : 'a-pose' }),
    target_formats: ['glb']
  };
  return { endpoint: views.length > 1 ? 'multi-image-to-3d' : 'image-to-3d', body };
}

// a weapon or prop from its reference picture (the admin weapon tool): a triangle mesh, colour only. v2 has no
// symmetry setting (v1's symmetry_mode is gone); the reference pictures are drawn straight on
export function weaponMeshRequest({ imageUrl, polycount }) {
  return {
    endpoint: 'image-to-3d',
    body: {
      image_url: imageUrl,
      ai_model: MESHY_DEFAULT_MODEL,
      should_texture: true,
      texture_model: MESHY_TEXTURE_MODEL,
      enable_pbr: false,
      should_remesh: true,
      topology: 'triangle',
      target_polycount: clampInt(polycount || 24000, 100, 300000, 24000),
      target_formats: ['glb']
    }
  };
}

function errorText(data, status) {
  const e = data?.error;
  return (typeof e === 'object' ? e?.message : null) || data?.message || (typeof e === 'string' ? e : null) || `status ${status}`;
}

export async function meshyCreate(endpoint, body, apiKey, fetchImpl = fetch) {
  if (endpoint !== 'image-to-3d' && endpoint !== 'multi-image-to-3d') throw new Error('Unknown Meshy endpoint');
  const r = await fetchImpl(`${MESHY_V2}/${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  const taskId = data?.id || data?.result || data?.task_id || null;
  return { ok: r.ok && !!taskId, status: r.status, data, taskId, error: r.ok && taskId ? null : errorText(data, r.status) };
}

export async function meshyGetTask(taskId, apiKey, fetchImpl = fetch) {
  const r = await fetchImpl(`${MESHY_V2}/tasks/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: r.ok ? normalizeTask(data) : data, error: r.ok ? null : errorText(data, r.status) };
}

// a v2 task with its results also where v1 kept them (model_urls, thumbnail_url at the top)
export function normalizeTask(task) {
  const t = task && typeof task === 'object' ? task : {};
  return {
    ...t,
    model_urls: t.output?.model_urls || t.model_urls || null,
    thumbnail_url: t.output?.thumbnail_url || t.thumbnail_url || null
  };
}
