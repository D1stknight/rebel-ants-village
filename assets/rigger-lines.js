// Which Forge Rigger change is for which characters (Dec 25, Miguel: "everything updates once for everything but you dont
// know what worker update pertains to which one, so every character says they need a new re-rig"). The rig worker is one
// image with one version number, but most changes are switched on for one set of characters only (api/_forge-rig.mjs, the
// envs; job.sh). A character needs a re-rig only when something newer than its rig is FOR IT.
// EVERY NEW RIGGER VERSION GETS A LINE HERE (or on its own API-only change: `at`, when dev had it).
//   v = the version, for = the sets below ('npc:<key>' / 'book:<token>' = that character only), what = in Miguel's words;
//   small = only some moves or a detail: a re-rig is optional; mend = the NPC Forge's "Mend the snaps" gives it too;
//   at = a change of the site, not of the rigger: rigs started before that moment don't have it.
// Not listed: changes of the moves / games packs only (2.30, 2.31, 2.42, 2.43: "Make the missing" there says who lacks them)
// and fixes for jobs that stopped (2.50).
(function (root) {
  const SETS = {
    rebels: 'Rebels', 1: '#001', chumpz: 'Chumpz players', saints: 'Saints players', universe: 'Sanguira and Elaria', book: 'The book',
    new: 'Villagers, kids and Sherwood', 'npc-rebel': 'Rebel Ants NPCs', 'npc-chumpz': 'Chumpz NPCs', 'npc-saints': 'Saints NPCs'
  };
  const BOOK_HANDS = ['101', '102', '103', '104', '105', '106', '107', '108', '109', '110'].map((t) => 'book:' + t);
  const LOG = [
    { v: '2.82', for: ['book:106', 'book:107'], what: 'round, smooth wrist cuffs that follow the arm' },
    { v: '2.81', for: ['npc:sher_keeper'], what: 'a round, smooth wrist that runs into his sleeve, a shorter arm' },
    { v: '2.80', for: ['book:104', 'book:106'], what: 'the whole face turns with the head' },
    { v: '2.80', for: ['book:105'], what: 'stands straight' },
    { v: '2.80', for: ['book:107'], what: 'the whole face turns with the head, stands straight, his own knees' },
    { v: '2.79', for: ['npc:sher_captain'], what: 'the cape starts under his hood' },
    { v: '2.77', for: ['npc:sher_keeper'], what: 'no spike at the wrists, purple wrist bands' },
    { v: '2.76', for: ['npc:sher_guard', 'npc:sher_captain'], what: 'a cape of his own' },
    { v: '2.75', for: ['npc:sher_sheriff', 'npc:sher_keeper'], what: 'a cape on his shoulders that flows' },
    { v: '2.72', for: ['npc:sher_sheriff', 'npc:sher_keeper'], what: 'his shoulders, elbows and hands are found where they are' },
    { v: '2.72', for: ['npc:sher_miller'], what: 'no more tail, a clean back' },
    { v: '2.71', for: ['npc:kid_berry'], what: 'no more spikes on the skirt, smaller hands' },
    { v: '2.71', for: ['new', 'npc-rebel', 'npc-chumpz', 'npc-saints'], small: true, what: 'closed fists when running; skirts stay smooth' },
    { v: '2.70', for: ['npc:kid_taro', 'npc:kid_berry', 'npc:kid_hana', 'npc:kid_maple'], what: 'a clean back where the tail was' },
    { v: '2.70', for: ['npc:kid_rowan'], what: 'the collar stays flat on the shoulders' },
    { v: '2.69', for: ['new'], what: 'no more small tick in the legs while standing' },
    { v: '2.68', for: ['npc:vil_fennick'], what: 'his smile and goatee stay on his face' },
    { v: '2.67', for: ['npc:vil_sage'], what: 'her hood and cape no longer hide her arms' },
    { v: '2.66', for: ['new'], what: 'boots stay on the floor when they walk' },
    { v: '2.65', for: ['new'], what: 'they stand as straight as in the rest pose' },
    { v: '2.63', for: ['new'], what: 'hands stay out of the clothes, layers move together' },
    { v: '2.62', for: ['new'], what: 'hands as big as drawn, bare forearms whole' },
    { v: '2.61', for: ['npc:vil_corwin'], what: 'the tail step leaves his vest alone' },
    { v: '2.60', for: ['new'], what: 'cloth no longer opens at a seam (the scarf)' },
    { v: '2.59', for: ['new'], what: 'a clean back where the tail came off' },
    { v: '2.56', for: BOOK_HANDS, at: '2026-12-25T16:44:44Z', what: 'hands stay outside the coat and off the mask' },
    { v: '2.56', for: ['book:111'], what: 'hands outside his coat and off his mask, the cape sways' },
    { v: '2.55', for: ['book:111'], what: 'the cape stays whole at the shoulders' },
    { v: '2.52', for: ['book:110'], what: 'loose bits of his bandana taken off' },
    { v: '2.51', for: ['book:108', 'book:109'], what: 'the mask is its own piece, with a neck' },
    { v: '2.49', for: ['rebels', 'book'], small: true, what: 'a cleaner glove where the sleeve end is ragged' },
    { v: '2.48', for: ['rebels', 'book'], small: true, what: 'a dark edge inside the sleeve end' },
    { v: '2.47', for: ['rebels', 'book'], what: 'no color shards at the end of the sleeve' },
    { v: '2.46', for: ['rebels', 'book'], what: 'gloves straight on the forearm' },
    { v: '2.45', for: ['universe'], what: 'joints that fit big-headed bodies' },
    { v: '2.44', for: ['rebels', '1', 'chumpz', 'saints', 'universe', 'book'], mend: true, what: 'the head no longer spins in the jump and the roundhouse' },
    { v: '2.41', for: ['1'], what: 'his jaw' },
    { v: '2.39', for: ['chumpz'], what: 'they stand straight, better shoulders, calm ears' },
    { v: '2.38', for: ['saints'], what: 'better shoulders, no hunch in the fight stance' },
    { v: '2.35', for: ['npc-chumpz', 'npc-saints'], what: 'the glove starts at the narrow wrist, no fur or skin beside it' },
    { v: '2.32', for: ['npc:chumpz_bartender'], what: 'his sweater sleeves stay on his arms' },
    { v: '2.29', for: ['npc-rebel', 'npc-chumpz', 'npc-saints'], small: true, what: 'four new party dances' },
    { v: '2.27', for: ['npc-chumpz', 'npc-saints'], what: 'gloves straight at the wrist' },
    { v: '2.22', for: ['npc-rebel'], small: true, what: 'steadier legs under a long skirt (Wokou)' },
    { v: '2.21', for: ['npc-rebel'], what: 'cuffs stay in the sleeves' }
  ];
  const num = (v) => { const m = /^(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? m[1] * 1000 + +m[2] : 0; };
  // a character's set and its own name in `for`: collection 'npc' takes its NPC Forge key as the token
  function setOf(col, tok) {
    const t = String(tok || '');
    if (col === 'npc') return /^(sher|kid|vil)_/.test(t) ? 'new' : /^chumpz_/.test(t) ? 'npc-chumpz' : /^saints_/.test(t) ? 'npc-saints' : 'npc-rebel';
    if (col === 'book_cast') return 'book';
    if (['chumpz', 'saints', 'universe'].includes(col)) return col;
    return /^0*1$/.test(t) ? '1' : 'rebels';
  }
  const mine = (e, col, tok) => e.for.includes(setOf(col, tok)) || (col === 'npc' && e.for.includes('npc:' + tok)) || (col === 'book_cast' && e.for.includes('book:' + tok));
  // r = { v: the rigger that made the rig, start: when it was made, mended }. state: ok | small (optional) | newer | unknown
  function check(col, tok, r) {
    const all = LOG.filter((e) => mine(e, col, tok)), latest = all[0]?.v || null, set = setOf(col, tok), out = { set, label: SETS[set], latest, missing: [], state: 'ok' };
    if (!num(r?.v)) return { ...out, state: 'unknown' };
    out.missing = all.filter((e) => (num(e.v) > num(r.v) || (e.at && Date.parse(r.start || 0) < Date.parse(e.at))) && !(e.mend && r.mended));
    out.state = !out.missing.length ? 'ok' : out.missing.every((e) => e.small) ? 'small' : 'newer';
    return out;
  }
  const latestOf = (set) => LOG.find((e) => e.for.includes(set) || (set === 'book' && e.for.some((x) => x.startsWith('book:')))) || null;   // the newest change for a whole set
  const NPCS = { vil_fennick: 'Fennick', vil_sage: 'Sage', vil_corwin: 'Corwin', sher_sheriff: 'the Sheriff', sher_keeper: 'the Keeper', sher_miller: 'Barley', sher_guard: 'the Castle Guard', sher_captain: 'the Captain', chumpz_bartender: 'Big Chain' }, BOOK = { 108: 'Buke', 109: 'Bushi', 110: 'Warrior', 111: 'Yamabushi' };
  // who a change is for, as words
  function whoFor(e) {
    if (e.for === BOOK_HANDS) return 'The book, but Yamabushi';
    return e.for.map((x) => (x.startsWith('npc:') ? NPCS[x.slice(4)] || x.slice(4) : x.startsWith('book:') ? `the book's ${BOOK[x.slice(5)] || x.slice(5)}` : SETS[x])).join(', ');
  }
  const since = (v) => LOG.filter((e) => num(e.v) > num(v));   // what a rebuild from v would bring
  root.RiggerLines = { SETS, LOG, num, setOf, check, latestOf, whoFor, since };
})(typeof window !== 'undefined' ? window : globalThis);
