// The NPC Forge's own drawings for Miguel's villagers (Dec 24): bright, friendly ant people with big heads, round eyes and
// soft clothes; kids too. Used only for NPC Forge characters (collection 'npc', admins) that ask for style 'villager';
// every other character's drawing prompts are untouched.
//   front = the same picture with the arms lowered (his pictures hold them straight out; the sculpt and the rig want them
//           down at an angle, clear of the body), back / side = the other views, drawn from that front.
export const isVillager = (gi) => gi?.collectionKey === 'npc' && gi?.style === 'villager';
const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 400);
const extra = (notes) => (clean(notes) ? `\nAlso (the artist's note, for this view): ${clean(notes)}\n` : '');

const SAME = `Keep the character EXACTLY as in Image 1: the same proportions (the big head, the small body, the height of the legs), the same skin colour, the same clothes with every colour, trim, button, embroidery, belt, pouch and shoe, the same soft, polished 3D cartoon style, the same plain light background and the same soft even lighting. Do not restyle, slim, age or grow the character, and add nothing.`;
const ANTENNAE = `Exactly TWO antennae, never a third: the same length, thickness, curl and round tips as in Image 1, attached at the same two points on top of the head (through the hat or scarf where Image 1 shows it).`;
// The hands are said for each view (Dec 25, Miguel: "on the back views it keeps drawing the hands backwards ... the entire hand
// facing as if she was front facing"): one line for every view asked for "four fingers and a thumb", so the back came out with
// the front view's hands. Palms to the thighs in all four: thumbs to the front, so from behind there is no thumb to see.
const HANDS = {
  front: 'The hands hang naturally with the palms facing the thighs: the thumbs point forward, toward the viewer; four relaxed fingers point down.',
  back: 'The hands as described above: no thumbs, no palms, no fingernails visible.',
  side: 'The near hand hangs with its palm facing the thigh: we see the back of that hand, the thumb on the side the character faces, the fingers pointing down.',
};
const RIG = (v) => `This drawing becomes a 3D model that walks and talks:
- The arms hang away from the body: background clearly visible between each arm and the body from the armpit down, no sleeve or hand touching the clothes, the skirt or a pouch.
- ${HANDS[v]} The hands are open and relaxed, below the hips and clear of them. Nothing in the hands.
- The legs are apart with background between them where the clothes allow it. Feet flat, pointing forward.
- Scarf tails, bows, sash ends and pouches lie close to the body, in one place only.
- The mouth is closed or gently smiling as in Image 1; no text, no logo that is not in Image 1.`;
const OUT = (v) => `Output: one single full-body ${v}, head to feet with the whole antennae in frame, centred. Not a collage, not a turnaround sheet, no text, no second character, nothing cropped.`;

export function villagerFrontPrompt({ notes = '' } = {}) {
  return `
Image 1 is the FRONT view of a friendly cartoon ant character for a 3D game. The arms are held out to the sides.
Draw the SAME character from the SAME front view with ONE change: both arms lowered into a neutral A-pose, straight and relaxed, about 40 degrees away from the body, the palms toward the thighs and the thumbs pointing forward, toward us. The sleeves follow the arms naturally.

${SAME}
The face stays exactly the same: the same eyes, brows, freckles, nose, mouth, teeth, moustache or glasses.
${ANTENNAE}

${RIG('front')}
${extra(notes)}
${OUT('front view')}
`.trim();
}

// art (Dec 25, Miguel's Sherwood five): his own picture of the back, its middle only (his arms are straight out with the palms to the
// back, so the hands are cut off before it is sent): the cape, the bow, the hood as he drew them
export function villagerBackPrompt({ notes = '', art = false } = {}) {
  return `
Image 1 is the FRONT view of a friendly cartoon ant character for a 3D game.
Draw the SAME character seen from DIRECTLY BEHIND (a 180-degree turn), for a 3D modelling turnaround: the same pose, the same arm angles, the same height, scale and framing. Left and right swap places: the character's right side is now on the image's right.${art ? `
Image 2 is the ARTIST'S OWN picture of this character's back, cropped to the middle: the head, the body and the legs, without the hands. Everything there is right: draw the back of the head and headwear and the back of the clothes EXACTLY as in Image 2 (a cape, a hood, a bow, straps, the belt, trims and embroidery), and invent nothing else. The arms, the hands, the pose and the framing come from Image 1 and the rules below, never from Image 2.` : ''}

HANDS (critical, the part that usually goes wrong): do NOT copy the hands from Image 1. Image 1 shows them from the front; here we stand behind the character. The palms face the thighs and the thumbs point FORWARD, away from us, so BOTH THUMBS ARE HIDDEN behind the hands. Of each hand we see only its rear outer edge: the little finger is nearest to us, then the edge of the palm and the backs of the relaxed fingers, all pointing down. No thumb shows between a hand and the body, no palm is turned to us, no fingernails.

${SAME} The only things that differ are the ones a view from behind changes: the hands (above), the face and the clothes (below).
From behind there is NO face: no eyes, nose, mouth, cheeks, moustache or spectacle lenses. Show the smooth back of the head in the skin colour, or the back of the hat, hood, cap, headband or headscarf with its one knot where Image 1 implies it.
${art ? 'The clothes from behind come from Image 2' : 'Continue the clothes logically'}: the back of the shirt, vest, tunic or dress, the tie of the apron or sash, the belt and straps going round, the heels of the shoes. Pictures and embroidery on the front of the clothes are not repeated on the back${art ? ' unless Image 2 shows them there' : ''}.
${ANTENNAE}

${RIG('back')}
${extra(notes)}
${OUT('back view')}
`.trim();
}

export function villagerSidePrompt({ side = 'left', hasBack = false, notes = '' } = {}) {
  const FACE = side === 'right' ? 'RIGHT' : 'LEFT', HALF = side === 'right' ? 'LEFT' : 'RIGHT';
  return `
Image 1 is the FRONT view of a friendly cartoon ant character for a 3D game.${hasBack ? ' Image 2 is the same character from BEHIND.' : ''}
Draw the SAME character turned exactly 90 degrees: a true side profile for a 3D modelling turnaround, the same height, scale and framing.
FACING DIRECTION (critical): the character faces the ${FACE} EDGE of the image: the nose, the chest and the toes point ${FACE.toLowerCase()}.
WHICH SIDE IS NEAREST (critical): whatever is on the ${HALF} half of Image 1 (a pouch, a bow, a feather, a knot, a brooch) is on the side nearest to us here; what is only on the other half is hidden or just peeks out behind.

${SAME}
Seen from the side: the round head with one eye in profile, the small nose, the headwear, the near arm hanging straight down beside the body with a little space in front of and behind it, the side of the clothes and one shoe in front of the other at the same height.
${ANTENNAE} From the side they stand up and curl forward; the far one shows just beside the near one.${hasBack ? '\nKnots, bows and tails are where Image 2 has them.' : ''}

${RIG('side')}
${extra(notes)}
${OUT('side view')}
`.trim();
}
