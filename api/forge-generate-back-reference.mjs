import { requireForgeStep } from './_wallet.mjs';
import { enforceRateLimit } from './_guard.mjs';
import { forgeImageEdit, fetchImageAsDataUrl } from './_forge-image.mjs';
import { buildRigFriendlyRules, viewMatchLines } from './_forge-rig-rules.mjs';
import { isVillager, villagerBackPrompt } from './_villager-views.mjs';

// Back view of a Forge production reference, for Meshy multi-image-to-3D.
// A single front image makes Meshy guess the back, which puts faces, eye patches and visors on the back of the head.
// Front + back removes the guess.

const DEFAULT_SIZE = '1024x1536';

function buildBackViewPrompt(generationInput = {}) {
  const colony = generationInput.colony || 'Rebel Ant';
  if (generationInput.species && generationInput.species !== 'ant') return buildSpeciesBackPrompt(generationInput);
  return `
Image 1 is the FRONT view of a stylised Rebel Ant game character in a neutral A-pose.
Draw the SAME character seen from DIRECTLY BEHIND (a 180-degree turn), for a 3D modelling turnaround.

Match Image 1 exactly:
- Same pose (A-pose, arms out at the same angle), same height, same scale, same framing, head-to-feet in frame.
- Same outfit, same colours, same materials, same art style and line-work, same plain light-grey background, same soft even lighting.
- Mirror left and right correctly: the character's right side is now on the image's right.

The back of the head (very important):
- The face is ONLY on the front. From behind there are NO eyes, NO visor, NO eye patch, NO goggles lenses, NO mouth or teeth and NO face mask front.
- Show what would really be on the back of this head: the back of the skull, the head-wrap or bandana knot and its tails, hair, the back of the helmet or skull cap, and mask straps.
- Antennae: the same two antennae, attached at the same place on top of the head, the same length, seen from behind. Do not bend them sideways and do not add a bar or frame between them.

The back of the body:
- Continue the outfit logically: the back of the robe, vest or armour, the knot of the sash or belt, back plates, and the backs of the sleeves, legs and footwear.
- Keep anything worn on the back (quiver, scabbard strap, cape) only if Image 1 clearly implies it. No weapons in the hands.
- Colony: ${colony}.

${viewMatchLines(generationInput, { view: 'back' }).join('\n')}

${buildRigFriendlyRules(generationInput, { view: 'back' })}

Output: one single full-body back view. Not a collage, not a turnaround sheet, no text, no extra characters, no cropped limbs.
`.trim();
}

// friend-collection characters (Chumpz apes, Saints humans): Image 1 is a finished, realistic 3D-rendered front view
function buildSpeciesBackPrompt(generationInput = {}) {
  const sp = generationInput.species, human = sp === 'human';
  // Nov 4: Universe's own characters (Vicky's dolls) keep their stylised look: their skin, makeup and render style
  const own = generationInput.collectionKey === 'universe';
  const style = own ? 'the same stylised 3D render style as Image 1 (the same skin colour and finish, the same hair, fabric and leather)' : `the same realistic 3D render style (real ${human ? 'skin, hair' : 'fur'}, fabric and leather)`;
  return `
Image 1 is the FRONT view of a ${own ? 'stylised' : 'realistic'} 3D-rendered ${sp} game character (${generationInput.name || 'a ' + sp}), standing in a neutral pose.
Draw the SAME character seen from DIRECTLY BEHIND (a 180-degree turn), for a 3D modelling turnaround.

Match Image 1 exactly:
- Same pose, same arm angles, same height, same scale, same framing, head-to-feet in frame.
- Same outfit, colours, materials and ${style}, same plain light-grey background, same soft even lighting.
- Mirror left and right correctly: the character's right side is now on the image's right.

The back of the head (very important):
- The face is ONLY on the front. From behind there are NO eyes, NO teeth, NO face, NO glasses lenses: show the back of the skull ${human ? 'with its hair (or bare skin, or the back of the headwear)' : 'covered in fur'}, the backs of both ears, glasses arms or straps, and the back of any cap or hat with its adjustable strap and the opening above it.

The back of the body:
- Continue the outfit logically: the back of the shirt, jacket or ${human ? 'hoodie' : 'fur'}, the knot or back of any bandana or scarf, straps crossing the back, the back pockets, the backs of the legs and the heels of the shoes.
- Printed text and logos that are on the front are NOT repeated on the back.
- No weapons, nothing in the hands.

${viewMatchLines(generationInput, { view: 'back' }).join('\n')}

${buildRigFriendlyRules(generationInput, { view: 'back' })}

Output: one single full-body back view. Not a collage, not a turnaround sheet, no text, no extra characters, no cropped limbs.
`.trim();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  // Phase 0 cost guard: OpenAI image generations per visitor per day (admins unlimited).
  if (!(await enforceRateLimit(req, res, 'img-back', 15, 86400, 'image generations today'))) return;
  // Phase 2: paid steps only run inside a forge the Rebel's owner started (admins pass)
  { const gi = (req.body || {}).generationInput || {}; if (!(await requireForgeStep(req, res, { collectionKey: gi.collectionKey, tokenId: gi.tokenId, step: 'back' }))) return; }

  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Missing OPENAI_API_KEY' });

    const { generationInput, productionImageDataUrl, productionImageUrl, notes, artBackDataUrl } = req.body || {};

    let frontImage = null;
    if (typeof productionImageDataUrl === 'string' && productionImageDataUrl.startsWith('data:image/')) {
      frontImage = productionImageDataUrl;
    } else if (typeof productionImageUrl === 'string' && /^https:\/\//.test(productionImageUrl)) {
      frontImage = await fetchImageAsDataUrl(productionImageUrl);
    }
    if (!frontImage) return res.status(400).json({ ok: false, error: 'Missing production reference image' });

    const art = isVillager(generationInput) && typeof artBackDataUrl === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(artBackDataUrl) ? artBackDataUrl : null;
    const prompt = isVillager(generationInput) ? villagerBackPrompt({ notes, art: !!art }) : buildBackViewPrompt(generationInput || {});
    const { imageBase64, imageModel, attempts } = await forgeImageEdit({
      apiKey,
      prompt,
      images: art ? [frontImage, art] : [frontImage],
      size: DEFAULT_SIZE
    });

    return res.status(200).json({
      ok: true,
      generated: true,
      mode: 'back_reference',
      backPlan: {
        view: 'back',
        size: DEFAULT_SIZE,
        imageModel,
        imageModelAttempts: attempts,
        tokenId: generationInput?.tokenId || null,
        colony: generationInput?.colony || null,
        nextStep: 'upload_back_reference_then_meshy_multi_image'
      },
      backImage: {
        mimeType: 'image/png',
        base64: imageBase64,
        dataUrl: `data:image/png;base64,${imageBase64}`
      }
    });
  } catch (err) {
    console.error('forge-generate-back-reference error:', err);
    return res.status(500).json({
      ok: false,
      error: 'Could not generate back view',
      detail: err && err.message ? err.message : 'Unknown error'
    });
  }
}
