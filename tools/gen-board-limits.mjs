// node tools/gen-board-limits.mjs [--check]: writes api/_board-limits.mjs, the most each game's shared top 10 (api/game-board.mjs)
// takes: for a game that scores, the highest score the game can give (from its own rules: assets/games/<type>.js and the
// game's settings in the layouts); for a time trial (course, chase, gather, relay, stealth), the fastest time its
// course allows. Every limit sits at or above what a perfect run can reach, never below it (a limit too low would turn a
// real best away). Run it after adding a game, or after changing a game's levels or scoring (as tools/gen-game-list.mjs).
// --check: exit 1 when the file it would write differs from the one in the repo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'api/_board-limits.mjs');

// the games (village.html GAME_LIST: [id, title, village, type]) and their settings in the layouts
const html = fs.readFileSync(path.join(ROOT, 'village.html'), 'utf8');
const GAMES = JSON.parse(html.match(/const GAME_LIST = (\[.*?\]);\n/s)[1]);
const defs = {};
const walk = (o) => {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(walk); return; }
  const g = o.spotConfig?.game || (o.game?.type && o.game?.id ? o.game : null);
  if (g?.id && g?.type) defs[g.id] = g;
  for (const k in o) walk(o[k]);
};
const layouts = ['assets/world-layout.json', ...fs.readdirSync(path.join(ROOT, 'assets/world-layouts')).filter(f => f.endsWith('.json')).map(f => 'assets/world-layouts/' + f)];
for (const f of layouts) walk(JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')));

// a module's array of levels (or scores) as data: the literal after `const NAME = [`, read with every other name as 0
const src = {};
const modSrc = (type) => (src[type] ??= fs.readFileSync(path.join(ROOT, 'assets/games', type + '.js'), 'utf8'));
function arrayOf(type, name) {
  const s = modSrc(type), m = new RegExp(`\\bconst ${name} = \\[`).exec(s);
  if (!m) return null;
  let i = m.index + m[0].length - 1, depth = 0, q = null;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (q) { if (c === '\\') { j++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && s[j + 1] === '/') { j = s.indexOf('\n', j); continue; }
    if (c === '[' || c === '{' || c === '(') depth++;
    else if (c === ']' || c === '}' || c === ')') { depth--; if (!depth) { i = [i, j]; break; } }
  }
  const text = s.slice(i[0], i[1] + 1);
  const any = new Proxy({}, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in globalThis ? globalThis[k] : 0) });
  return new Function('P', `with (P) { return (${text}); }`)(any);
}
const levelsOf = (type) => {
  for (const n of ['LEVELS', 'GARDENS', 'LV']) { const a = arrayOf(type, n); if (Array.isArray(a)) return a; }
  throw new Error(`${type}: no level list`);
};
const nLevels = (type) => levelsOf(type).length;
const scoreTop = (type, name, dflt) => { // the highest of SCORE[k] ?? dflt(k) over the levels
  const sc = arrayOf(type, name) || [], n = nLevels(type);
  let top = 0; for (let k = 0; k < n; k++) top = Math.max(top, sc[k] ?? dflt(k));
  return top;
};
const round1 = (v) => Math.round(v * 10) / 10;

// ---- the rules: one per game type (comments: where the number comes from) ----
const RUN = 8.4; // m/s, a running Rebel (nothing in Universe is faster on foot)
const PUZZLE20 = ['akari', 'canals', 'channels', 'fleet', 'grants', 'hashi', 'hidato', 'kenken', 'loop', 'moons', 'pearls', 'pegs',
  'shadows', 'sky', 'tents', 'ferry', 'mahjong', 'iceslide', 'knight', 'nonogram', 'pipes', 'potion', 'push', 'silent', 'sudoku', 'valet',
  'graves', 'mastermind', 'scales']; // score (k + 1) * 20 (+ 10 for no hints / the fewest moves)
const lineOf = (P) => { let n = 0; for (let i = 1; i < P.length; i++) n += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return n; };
const RULES = {
  // time trials: the fastest time a run could take
  course: (d) => ({ k: 't', min: round1(0.75 * (d.length || lineOf([d.start, ...(d.gates || [])])) / RUN) }),   // its taut route at a run, less a quarter for gate corners (Sherwood's: gate to gate)
  valleyrace: (d) => ({ k: 't', min: round1(0.75 * (lineOf([...d.trail, d.trail[0]])) / 13.3) }), // on horseback: a perfect ride goes 13.3 m/s
  chase: (d) => ({ k: 't', min: round1(0.45 * d.medals[0]) }),        // gold is a bot that follows the loop; no human halves it
  gather: (d) => ({ k: 't', min: round1(0.45 * d.medals[0]) }),
  stealth: (d) => ({ k: 't', min: round1(0.45 * d.medals[0]) }),
  relay: (d) => ({ k: 't', min: round1(0.45 * (d.medals || [195])[0]) }),
  // structured scores
  riddle: (d) => ({ max: d.ask || d.riddles.length }),                  // one point a riddle asked
  debts: (d) => ({ max: 20 * (d.ask || 6) }),                           // 20 a debt named
  tend: () => ({ max: 100 }), bowl: () => ({ max: 100 }), brew: () => ({ max: 100 }), crane: () => ({ max: 100 }), // percent / capped at 100
  bowling: () => ({ max: 300 }),                                        // a perfect game
  sequence: (d) => ({ max: d.max || 10 }),                              // the longest tune it plays
  highlow: (d) => ({ max: d.calls || 20 }),                             // the longest streak: every call right
  hoops: () => ({ max: 30 }),                                           // 5 racks of 5, the money ball 2
  shells: (d) => { const R = d.rounds || 20; return { max: 10 * R + R * (R + 1) }; }, // 10 + 2 x the round, every round
  pong: () => ({ max: 160 }),                                           // 6 cups x 15 + 40 + 5 a cup left
  treasure: (d) => ({ max: 50 * (d.chests || 4) + (d.seconds || 90) }), // 50 a chest + a point a second left
  tameshigiri: (d) => ({ max: 15 * (d.mats || 20) }),                   // 10 a perfect cut x 1.5 in a row
  plant: (d) => ({ max: 15 * (d.rows || 3) * (d.per || 7) }),           // 15 a straight seedling
  claw: (d) => ({ max: 50 * (d.tries || 5) }),                          // the golden prize every try
  fishing: (d) => ({ max: (d.casts || 5) * Math.max(150, ...(d.fish || []).map(f => +f.pts || 0)) }), // the best fish every cast
  four: () => ({ max: 90 }), reversi: () => ({ max: 80 }),              // the hardest opponent's points + 10
  quickdraw: () => ({ max: 230 }),                                      // 5 wins x 20 + 20 + 20 + level 10 x 10
  crossing: () => ({ max: 1000 }),                                      // 20 a crossing in 81 s (bounded at 40) + lives + 2 a second
  chop: () => ({ max: 750 }),                                           // 20 logs x two 15-point chops + 2 a second left
  drill: () => ({ max: 85 * 5 * 30 }),                                  // level 10: 85 s, 30 a strike (doubled after 5), 5 a second
  forge: () => ({ max: 320 }),                                          // 6 folds x (heat 10 + 3 strikes x 10) x 1.3 quench
  guard: () => ({ max: 7500 }),                                         // 130 arrows (x2 in volleys) x 20 + 10 x the wave, 20 waves
  koi: () => ({ max: 600 }),                                            // 8 koi fed full (gold 61) + 20 + 3 a second left
  bamboo: () => ({ max: 3100 }),                                        // a toss each 0.42 s for 60 s, 3 a toss, 7 each
  ghosts: () => ({ max: 6300 }),                                        // 2 ghosts each 0.45 s for 40 s, 35 each
  leaves: () => ({ max: 1800 }),                                        // a leaf each 0.126 s for 45 s, 5 each
  roots: () => ({ max: 600 }),                                          // a root each 0.64 s for 75 s, 5 each
  shuriken: () => ({ max: 7800 }),                                      // a target each 0.35 s for 45 s, 20 x 3 each
  skip: (d) => ({ max: 400 * (d.stones || 10) }),                       // 12 a skip + a metre out
  spar: () => ({ max: 2000 }),                                          // 3 rounds of blocks and counters
  surf: () => ({ max: 4000 }),                                          // 4 waves of rings (20) + 20 a wave ridden
  toss: (d) => {                                                        // every shot on the best target + 5 in a streak; ball 80 shots, others 50
    const best = Math.max(10, ...(d.targets || []).map(t => t.points ?? 10 * (t.mult || 1)));
    return { max: (d.item === 'ball' ? 80 : 50) * (best + 5) };
  },
  trick: () => ({ max: 720 }),                                          // 11 doors x 50 + 50 + 120 s left
  tug: () => ({ max: 200 }),                                            // 60 + 40 s left + 2 a pull in a row
  siege: (d) => ({ max: 700 + 15 * (d.stones || 20) }),                 // 5 towers (20 + metres) + 15 a stone left
  archery: (d) => ({ max: (d.arrows || 10) * 10 * 3 }),                 // a bullseye every arrow on the x2 gold (x3 to spare)
  dance: () => ({ max: 3000 }),                                         // 256 notes x 4.5 x 2 (song 10)
  drums: () => ({ max: 110000 }),                                       // 256 notes x 100 x 4
  merge: () => ({ max: 500000 }),                                       // past a 32768 crate
  blocks: () => ({ max: 1000000 }),
  stack: () => ({ max: 1000 }),                                         // 3 a stone
  cartrob: (d) => ({ max: 5 * (120 + Math.ceil(lineOf(d.road))) }),     // 5 carts: 100 + 20 + a point a metre of road left
  giveback: (d) => ({ max: 5 * (10 * d.doors.length + 20) }),           // 5 days: 10 a door + 20 for all of them
  staff: () => ({ max: 2000 }),                                         // 5 guards x (100 + 10 a heart left + 5 a block and a hit)
  vault: () => ({ max: 500 + arrayOf('vault', 'BOLTS').reduce((n, b) => n + b.t, 0) }), // 5 bolts x 100 + the seconds left
  horsebow: (d) => ({ max: (d.marks || 12) * (d.laps || 3) * (10 + 5) * 2 * 1.5 }),     // every target gold, at a gallop, in a row
  // level puzzles: the last level's points + its bonus
  memory: () => ({ max: scoreTop('memory', 'SCORE', k => 20 * (k + 1)) }),
  nim: () => ({ max: scoreTop('nim', 'SCORE', k => 25 * (k + 1)) }),
  queens: () => ({ max: scoreTop('queens', 'SCORE', k => 20 * (k + 1)) }),
  rake: () => ({ max: scoreTop('rake', 'SCORE', k => 30 * (k + 1)) }),
  slide: () => ({ max: scoreTop('slide', 'SCORE', k => 30 * (k + 1)) }),
  sprouts: () => ({ max: scoreTop('sprouts', 'SCORE', k => 20 * (k + 1)) + 15 }),
  stones: () => ({ max: scoreTop('stones', 'SCORE', k => 30 * (k + 1)) + 15 }),
  basins: () => ({ max: scoreTop('basins', 'SCORE', k => 20 * (k + 1)) + 10 }),
  tiles: () => ({ max: scoreTop('tiles', 'SCORE', () => 100) }),
  mural: () => ({ max: Math.max(...arrayOf('mural', 'BASE')) }),
  mirrors: () => ({ max: 25 * nLevels('mirrors') + 15 }),
  lookout: () => ({ max: scoreTop('lookout', 'SCORE', () => 30) + Math.max(...levelsOf('lookout').map(L => Math.ceil(+L.sec || 0))) }),
  lock: (d) => ({ max: 10 * nLevels('lock') + 5 * Math.max(d.tries || 8, ...levelsOf('lock').map(L => +L.tries || 0)) }),
  dig: () => ({ max: 20 * nLevels('dig') + 5 * Math.max(...levelsOf('dig').map(L => +L.digs || 0)) })
};
for (const t of PUZZLE20) RULES[t] ??= () => ({ max: 20 * nLevels(t) + 10 });
// the action games' limits come from their timings and spawn rates (not from a formula of the score itself): half again
// on top, so a quicker game than the code reads (a level added, a faster spawn) never turns a real best away
const SPARE = new Set(['bamboo', 'ghosts', 'leaves', 'roots', 'shuriken', 'koi', 'guard', 'chop', 'crossing', 'drill', 'spar', 'surf',
  'skip', 'siege', 'trick', 'tug', 'dance', 'drums', 'stack', 'merge', 'blocks', 'forge', 'tameshigiri']);

const out = {}, problems = [];
for (const [id, title, village, type] of GAMES) {
  const d = defs[id], rule = RULES[type];
  if (!d) { problems.push(`${id}: not in any layout`); continue; }
  if (!rule) { problems.push(`${id}: no rule for type ${type}`); continue; }
  const r = rule(d);
  const lim = r.k === 't' ? { k: 't', min: r.min } : { k: 's', max: Math.ceil(r.max * (SPARE.has(type) ? 1.5 : 1)) };
  if (lim.k === 't' ? !(lim.min > 0) : !(lim.max > 0)) problems.push(`${id}: bad limit ${JSON.stringify(lim)}`);
  out[id] = { ...lim, t: title, v: village };
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

const body = `// Written by tools/gen-board-limits.mjs (run it again after changing games): the most a game's shared top 10 takes.
// k 's' = a score (higher is better), at most max; k 't' = a time trial in seconds (lower is better), at least min;
// t: the game's title, v: its village (the Admin Hub's Leaderboards page).
export const BOARD_LIMITS = {
${Object.entries(out).map(([id, l]) => `  ${JSON.stringify(id)}: ${JSON.stringify(l)}`).join(',\n')}
};
`;
if (process.argv.includes('--check')) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (now !== body) { console.error('api/_board-limits.mjs is out of date: run node tools/gen-board-limits.mjs'); process.exit(1); }
  console.log('api/_board-limits.mjs is up to date'); process.exit(0);
}
fs.writeFileSync(OUT, body);
console.log(`api/_board-limits.mjs: ${Object.keys(out).length} games (${Object.values(out).filter(l => l.k === 't').length} time trials)`);
