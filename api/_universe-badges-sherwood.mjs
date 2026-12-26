// Sherwood's ten badges (village.html, under "Sherwood's own badges"): kept apart from api/_universe-badges.mjs, which its tool
// writes from the 300, so a new run of that tool never drops them. Name -> id, and what the server checks first.
export const SHERWOOD_BADGE_IDS = {
  'Outlaw of Sherwood': 'sher-outlaw', 'Light Fingers': 'sher-light-fingers', 'A Very Small Wall': 'sher-unseen', 'Everybody Pushed': 'sher-vault', 'A Cup With Your Name On': 'sher-feast',
  'Horse Archer': 'sher-horse-archer', 'Full Gallop': 'sher-full-gallop', 'Feet Off the Ground': 'sher-treetop-gold', 'The Forest Told You': 'sher-secrets', 'Seven Good Hiding Places': 'sher-coffers'
};
export const SHERWOOD_CHECKS = { 'sher-coffers': { chestsAll: ['treasure-1', 'silver-1', 'gold-1', 'gold-2', 'iron-1', 'iron-2', 'wood-1'].map((k) => 'sher-chest-' + k) } };
