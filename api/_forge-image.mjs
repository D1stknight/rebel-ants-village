// Shared OpenAI image-edit helper for Forge (not a route: files starting with "_" are ignored by Vercel).
// Uses the Responses API image_generation tool and pins the image model to GPT Image 2.5.
// Tries the best model first, then falls back so a model/param rejection never breaks Forge.

import { lookup as dnsLookup } from 'dns/promises';
import { isIP } from 'net';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { accountRefusal, noteOpenAI } from './_forge-openai.mjs';

export const FORGE_RESPONSES_MODEL = process.env.FORGE_RESPONSES_MODEL || 'gpt-5.5';

const PRIMARY_IMAGE_MODEL = process.env.FORGE_IMAGE_MODEL || 'gpt-image-2.5-sunburst';

export const FORGE_IMAGE_MODEL_CHAIN = [...new Set([
  PRIMARY_IMAGE_MODEL,
  'gpt-image-2.5-flare',
  'gpt-image-2'
])];

const REPO_RAW = 'https://raw.githubusercontent.com/D1stknight/rebel-ants-village/dev';

export const FORGE_REFERENCE_URLS = {
  // Outfit / lower-body design references (BODY-ONLY)
  body: {
    armored: `${REPO_RAW}/assets/forge-references/body/navy-wave-kimono.png`,
    gi: `${REPO_RAW}/assets/forge-references/body/orange-shinobi-layered.png`,
    tactical: `${REPO_RAW}/assets/forge-references/body/pale-pink-tactical-kimono.png`,
    robe: `${REPO_RAW}/assets/forge-references/body/red-kimono-clean.png`
  },
  // Grey clay FRONT + SIDE of #262, the standard Rebel body (9/28, Miguel: #262 is the best character): PROPORTIONS ONLY
  proportions: `${REPO_RAW}/assets/forge-references/proportions-262-clay.jpg`,
  // Oct 20 friend collections: the finished look of a forged character of that species (STYLE + PROPORTIONS ONLY).
  // Apes: Miguel's Chumpz Racer render. Humans: none yet (the Saints' NPC renders are not the look he wants).
  friendStyle: { ape: `${REPO_RAW}/assets/forge/sources/chumpz_racer_production_ref_v1.png` }
};

// Nov 5: the reference pictures ship with the site, so they are read from this deploy's own files (with GitHub
// unreachable, Nov 5: the repository hidden, every painting failed on the GitHub address). The address stays each
// picture's name and is fetched only when the file is missing. Literal paths: the bundler puts each picture in every
// function that imports this module.
const SITE_PICTURES = {
  [FORGE_REFERENCE_URLS.body.armored]: new URL('../assets/forge-references/body/navy-wave-kimono.png', import.meta.url),
  [FORGE_REFERENCE_URLS.body.gi]: new URL('../assets/forge-references/body/orange-shinobi-layered.png', import.meta.url),
  [FORGE_REFERENCE_URLS.body.tactical]: new URL('../assets/forge-references/body/pale-pink-tactical-kimono.png', import.meta.url),
  [FORGE_REFERENCE_URLS.body.robe]: new URL('../assets/forge-references/body/red-kimono-clean.png', import.meta.url),
  [FORGE_REFERENCE_URLS.proportions]: new URL('../assets/forge-references/proportions-262-clay.jpg', import.meta.url),
  [FORGE_REFERENCE_URLS.friendStyle.ape]: new URL('../assets/forge/sources/chumpz_racer_production_ref_v1.png', import.meta.url)
};
const PICTURE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

async function sitePictureAsDataUrl(imageUrl) {
  const file = SITE_PICTURES[imageUrl];
  if (!file) return null;
  const type = PICTURE_TYPES[path.extname(file.pathname).toLowerCase()];
  const rel = imageUrl.slice(REPO_RAW.length + 1);
  for (const at of [file]) {   // no process.cwd() fallback: built from a variable, it made the bundler copy the whole repo into the function
    try {
      return `data:${type};base64,${(await readFile(at)).toString('base64')}`;
    } catch (e) {}
  }
  console.warn('Forge reference picture: no site copy of', rel);
  return null;
}

// Phase 0 SSRF guard: public https hosts only (no localhost / IP literals / internal names).
function assertPublicImageUrl(imageUrl) {
  let u;
  try { u = new URL(imageUrl); } catch (e) { throw new Error('Invalid image URL'); }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || !h.includes('.') || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') ||
      /^[0-9.]+$/.test(h) || h.includes(':') || h.startsWith('[')) {
    throw new Error('Image URL must be a public https address');
  }
  return u;
}

// (Dec 18) the name must also lead to public addresses only (a public-looking name can point at a private or cloud-
// internal one), each redirect is checked the same way before it is followed, and a picture is read up to 25 MB
const MAX_PICTURE = 25 * 1024 * 1024, MAX_HOPS = 3;
export function isPrivateIp(ip) {
  const v = String(ip || '').toLowerCase();
  if (isIP(v) === 4) {
    const [a, b] = v.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (isIP(v) === 6) {
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (m) return isPrivateIp(m[1]);
    return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || /^ff/.test(v) || v.startsWith('::ffff:') || v.startsWith('64:ff9b:');
  }
  return true;
}
async function assertPublicHost(u, lookupImpl = dnsLookup) {
  let addrs;
  try { addrs = await lookupImpl(u.hostname, { all: true }); } catch (e) { throw new Error('Image host not found'); }
  if (!addrs?.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error('Image URL must be a public https address');
}
async function readCapped(response) {
  if (Number(response.headers.get('content-length') || 0) > MAX_PICTURE) throw new Error('Image is too large');
  const reader = response.body?.getReader?.();
  if (!reader) { const b = Buffer.from(await response.arrayBuffer()); if (b.length > MAX_PICTURE) throw new Error('Image is too large'); return b; }
  const parts = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_PICTURE) { try { await reader.cancel(); } catch (e) {} throw new Error('Image is too large'); }
    parts.push(value);
  }
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}
// GET a public picture: every hop checked (https, a public name and public addresses), at most 3 redirects, 20 s, 25 MB
export async function fetchPublicPicture(imageUrl, { lookupImpl } = {}) {
  let url = String(imageUrl);
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const u = assertPublicImageUrl(url);
    await assertPublicHost(u, lookupImpl);
    const response = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif' } });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location');
      if (!next) throw new Error('Could not fetch image. Status: ' + response.status);
      url = new URL(next, u.href).href;
      continue;
    }
    if (!response.ok) throw new Error('Could not fetch image. Status: ' + response.status + ' (' + imageUrl + ')');
    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim();
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(contentType)) throw new Error('Unsupported image type: ' + (contentType || 'unknown'));
    return `data:${contentType};base64,${(await readCapped(response)).toString('base64')}`;
  }
  throw new Error('Image URL redirects too many times');
}

export async function fetchImageAsDataUrl(imageUrl) {
  const site = await sitePictureAsDataUrl(imageUrl);
  if (site) return site;
  return fetchPublicPicture(imageUrl);
}

function buildAttempts() {
  const attempts = [];
  for (const model of FORGE_IMAGE_MODEL_CHAIN) {
    attempts.push({ model, quality: 'high', input_fidelity: 'high' });
    attempts.push({ model, quality: 'high' });
  }
  attempts.push({}); // last resort: previous behaviour (tool picks its default model)
  return attempts;
}

// images: array of data URLs, in the order the prompt refers to them (Image 1, Image 2, ...)
export async function forgeImageEdit({ apiKey, prompt, images, size = '1024x1536' }) {
  const tried = [], refusals = [];

  for (const extra of buildAttempts()) {
    const tool = { type: 'image_generation', action: 'edit', size, ...extra };

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: FORGE_RESPONSES_MODEL,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: prompt },
              ...images.map(imageUrl => ({ type: 'input_image', image_url: imageUrl }))
            ]
          }
        ],
        tools: [tool]
      })
    });

    let data = null;
    try { data = await response.json(); } catch (e) { data = null; }

    const label = extra.model ? `${extra.model}${extra.input_fidelity ? '+fidelity' : ''}` : 'default';

    if (!response.ok) {
      const message = data?.error?.message || ('status ' + response.status);
      tried.push(`${label}: ${message}`);
      // (Dec 20) the account itself refused: the Forge rests until OpenAI works again (api/_forge-openai.mjs). Out of credit,
      // a spending limit or the key refused (401) is the same for every model: no other model is tried. A 403 counts only
      // when every model refused (one model can be closed to an account).
      const acct = accountRefusal(response.status, data);
      if (acct && response.status !== 403) {
        await noteOpenAI(false, { ...acct, status: response.status });
        throw new Error(`OpenAI image edit failed (${label}): ${message}`);
      }
      refusals.push(acct ? { ...acct, status: response.status } : null);
      // 4xx = this model/param combo was rejected -> try the next one. 5xx/429 = real failure.
      if (response.status >= 400 && response.status < 500 && response.status !== 429) continue;
      throw new Error(`OpenAI image edit failed (${label}): ${message}`);
    }
    await noteOpenAI(true);

    const call = (data?.output || []).find(item => item.type === 'image_generation_call' && item.result);
    if (!call) {
      // The request was accepted but no image came back (refusal or text-only reply). Don't burn more calls.
      throw new Error(`OpenAI returned no image (${label})` + (tried.length ? ' after: ' + tried.join(' | ') : ''));
    }

    return {
      imageBase64: call.result,
      imageModel: extra.model || 'responses-default',
      revisedPrompt: call.revised_prompt || null,
      attempts: tried
    };
  }

  if (refusals.length && refusals.every(Boolean)) await noteOpenAI(false, refusals[refusals.length - 1]);
  throw new Error('All image model attempts failed: ' + tried.join(' | '));
}

// A short text answer about images (no image generation), e.g. "which way does this profile face?".
export async function forgeVisionAsk({ apiKey, prompt, images }) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: FORGE_RESPONSES_MODEL,
      input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }, ...images.map(imageUrl => ({ type: 'input_image', image_url: imageUrl }))] }]
    })
  });
  let data = null; try { data = await response.json(); } catch (e) { data = null; }
  if (!response.ok) {
    const acct = accountRefusal(response.status, data);
    if (acct) await noteOpenAI(false, { ...acct, status: response.status });
    throw new Error('vision check failed: ' + (data?.error?.message || response.status));
  }
  await noteOpenAI(true);
  const text = data?.output_text || (data?.output || []).flatMap(o => o.content || []).map(c => c.text || '').join(' ');
  return String(text || '').trim();
}
