// Village terrain v1 (Oct 2026). The Terrain Lab's "look 3" for the real villages:
// a 513² heightmap (seeded noise + water erosion), a painted ground material (grass / dirt / rock / roads by slope,
// height and where water runs), far mountains, swaying grass and pines / rocks scattered by slope.
// Each village gets a recipe; only the hub has one so far. Loaded by village.html (hub default; ?terrain=old turns it off).
/* global BABYLON */

// Saints of LA: the city round the Saints' block (placed by the terrain as thin instances): quarter-block lots on every
// block of the grid, a downtown cluster behind on the left, towers and the sign on the hills, palms, street lights,
// utility poles and parked cars along the curbs. Grid: streets every 132 m (x) / 144 m (z), 14 m wide, 4 m sidewalks.
// Sherwood's trails (the plan's map) as short straight pieces of a smooth line: [x0, z0, x1, z1, half width]
function trail(P, w) {
  const out = [], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); let p0 = P[0];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 5));
    for (let k = 1; k <= n; k++) { const p = [cr(a[0], b[0], c[0], d[0], k / n), cr(a[1], b[1], c[1], d[1], k / n)]; out.push([p0[0], p0[1], p[0], p[1], w]); p0 = p; }
  }
  return out;
}
const SHER_TRAILS = [
  ...trail([[0, -20], [-18, -18], [-36, -22], [-50, -31], [-70, -36]], 2.3),                                  // the oak to the bridge's place
  ...trail([[-91, -36], [-108, -35], [-122, -26], [-132, -10], [-140, -4]], 2.3),                             // the bridge to the hamlet
  ...trail([[-132, -10], [-142, -23], [-153, -34], [-152, -46], [-144, -57], [-144, -68]], 2.6),              // up the castle's rock
  ...trail([[-32, -20.5], [-40, -11], [-46, -4]], 1.7), ...trail([[2, -14], [16, -10], [30, 4], [39, 17]], 1.6), // to the paddock, to the archery range
  ...trail([[3, -27], [8, -22], [15, -19]], 1.7), ...trail([[17, -20], [17.5, -29], [15, -36], [11.5, -38]], 1.6),           // the oak's door to the fire, the fire to the vault
  ...trail([[15, -36], [21, -48], [25, -60], [25, -69]], 1.5), ...trail([[21, -48], [13, -62], [8, -78]], 1.4), ...trail([[-18, -18], [-24, -28], [-34, -44], [-36.5, -60]], 1.5), // under the treetops: to the three ladders
  ...trail([[-.5, 10], [-6, 20], [-14, 30]], 1.5), ...trail([[-140, -4], [-130, 13], [-112, 22], [-84, 26]], 1.9) // to the hollow, the hamlet to the mill
];
// places kept free for the next steps: [x, z, radius]; and the view from the oak's decks over the river to the castle
const SHER_KEEP = [[0, -36, 30], [36, -71, 18], [9, -91, 18], [-30, -71, 20], [-43, -38, 9], [-52, -48, 9], [20, -21, 15], [44, 24, 17], [-14, 36, 9], [0, 40, 15], [-50, 5, 20], [-80, -36, 17], [-75, 26, 13], [-143, -6, 27], [-144, -84, 42]];
// under the rope bridges (step 4) no tree stands: [x0, z0, x1, z1]
const SHER_AIR = [[10, -40, 36, -71], [36, -71, 9, -91], [9, -91, -30, -71], [-30, -71, -30, -31]];
// step 5: kept clear of trees (the cart's turning place, the booth, the road's bend), and the castle yard of ferns and flowers
const SHER_OPEN = [[-46, -28, 8], [-57, -29, 5], [-132, -13, 6], [-141, 8, 6]], SHER_YARD = [[-144, -86, 25], [-144, -62, 8]];
const segDist = (x, z, a, b, c, d) => { const vx = c - a, vz = d - b, t = Math.max(0, Math.min(1, ((x - a) * vx + (z - b) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a - t * vx, z - b - t * vz); };
const sherValley = (x, z) => x > -192 && x < -60 && z > -128 && z < 82;
const sherFree = (x, z, m) => !SHER_KEEP.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] + (m ? 0 : -k[2] * .45)) && !SHER_TRAILS.some(t => segDist(x, z, t[0], t[1], t[2], t[3]) < t[4] + m * .6 + .6)
  && !(m && SHER_AIR.some(t => segDist(x, z, t[0], t[1], t[2], t[3]) < 8)) && (!m || (segDist(x, z, 0, -36, -144, -84) > 13 && segDist(x, z, 0, -36, -140, -6) > 10 && segDist(x, z, 0, 50, 0, -30) > 9));

// the castle rock's cliffs: a stretch of cliff wherever the rock falls away steeply, its foot in the ground, clear of the road
function sherCliffs(h) {
  const out = [], r = rng(9091);
  for (let k = 0; k < 21; k++) {
    const a = (k + r() * .5) / 21 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let d = 15; while (d < 60 && h(-144 + c * d, -84 + s * d) > 11) d += .5;
    const x = -144 + c * d, z = -84 + s * d, q = .78 + r() * .42; if (SHER_TRAILS.some(t => segDist(x, z, t[0], t[1], t[2], t[3]) < 9)) continue;
    out.push([x, z, Math.atan2(-c, -s) + (r() - .5) * .5, q, 18.4 - 16 * q - r() * 4.5]);
  }
  return out;
}

function saintsCity() {
  const r = (() => { let q = 77; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  const SX = [-198, -66, 66, 198], SZ = [-196, -52, 92, 236], BX = [-132, 0, 132], BZ = [-124, 20, 164];
  const lots = { sl_lot_a: [], sl_lot_b: [], sl_lot_c: [], sl_lot_d: [] }, towers = { sl_tower_a: [], sl_tower_b: [], sl_tower_c: [] };
  for (const bx of BX) for (const bz of BZ) {
    if (bx === 0 && bz === 20) continue; // the Saints' block
    for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
      const x = bx + qx * 27.5, z = bz + qz * 30.5, yaw = qz < 0 ? 0 : Math.PI;
      const lot = lots[['sl_lot_a', 'sl_lot_b', 'sl_lot_c', 'sl_lot_d'][Math.floor(r() * 4)]];
      if (!(bx === 0 && bz === 164 && qx < 0 && qz < 0)) lot.push([x, z, yaw, 1]); // (the fairground stands on that one: layout sl_fairground)
    }
  }
  // downtown on the skyline, back left beyond the last street
  for (const [x, z, k, sc] of [[-210, 292, 'sl_tower_b', 1], [-176, 310, 'sl_tower_a', 1.15], [-140, 296, 'sl_tower_c', 1], [-238, 318, 'sl_tower_c', .95], [-112, 318, 'sl_tower_a', .85], [-196, 334, 'sl_tower_a', 1.05], [-150, 336, 'sl_tower_b', 1.2], [-82, 300, 'sl_tower_c', .8], [-262, 296, 'sl_tower_a', .9]]) towers[k].push([x, z, r() * .3, sc]);
  const nearStreet = (v, S, m) => S.some(s => Math.abs(v - s) < m);
  const palms = [], tallPalms = [], lights = [], poles = [], cars = { sl_car_blue: [], sl_car_gold: [], sl_car_red: [], sl_car_black: [], sl_car_white: [], sl_car_purple: [] };
  const carKinds = Object.keys(cars);
  // Crosswalk Rush's crossing (x 20 on the street south of the block): no pole or streetlight on its curbs (from the
  // game's camera the pole stood right in front of the Rebel at the start, the light at the far end of the crossing)
  const onCrossing = (px, sz) => sz === -52 && Math.abs(px - 20) < 3;
  for (const sx of SX) for (const sd of [-1, 1]) for (let z = -232; z <= 232; z += 24) {
    if (nearStreet(z, SZ, 15)) continue;
    (Math.abs(sx) < 100 || r() < .6 ? tallPalms : palms).push([sx + sd * 9.4, z + (r() - .5) * 3, r() * 6.28, .85 + r() * .3]);
    if ((z / 24 | 0) % 2 === 0) lights.push([sx + sd * 8.6, z + 12, sd < 0 ? -Math.PI / 2 : Math.PI / 2, 1]);
    if (Math.abs(sx) < 140 && Math.abs(z) < 150 && r() < .55) cars[carKinds[Math.floor(r() * 6)]].push([sx + sd * 5.2, z + 6, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 1]);
  }
  for (const sz of SZ) for (const sd of [-1, 1]) for (let x = -232; x <= 232; x += 24) {
    if (nearStreet(x, SX, 15)) continue;
    (Math.abs(sz - 20) < 100 || r() < .6 ? tallPalms : palms).push([x + (r() - .5) * 3, sz + sd * 9.4, r() * 6.28, .85 + r() * .3]);
    // the lamp arm reaches toward the piece's -z: yaw 0 on the north sidewalk puts the lamp over the street (yaw pi had
    // it over the sidewalk; Oct 18, Miguel: "some of the street lights ... pointing the wrong way")
    if (onCrossing(x + 12, sz)) {} else if (sd < 0) poles.push([x + 12, sz - 9.8, 0, 1]); else if ((x / 24 | 0) % 2 === 0) lights.push([x + 12, sz + 8.6, 0, 1]);
    if (Math.abs(x) < 150 && Math.abs(sz - 20) < 160 && r() < .55) cars[carKinds[Math.floor(r() * 6)]].push([x + 6, sz + sd * 5.2, sd < 0 ? 0 : Math.PI, 1]);
  }
  const E = (kit, at, o = {}) => ({ kit, at, count: Math.max(1, at.length), minSq: 0, maxSq: 360, road: 0, ...o });
  return [
    ...Object.entries(lots).map(([k, at]) => E(k, at, { blockBox: [25, 28] })),
    ...Object.entries(towers).map(([k, at]) => E(k, at, { sink: 3, blockBox: [16, 16] })),
    E('sl_hills_sign', [[150, 322, 0, 1.6]], { sink: 1 }),
    E('sl_palm_tall', tallPalms, { block: .5, cull: 300 }), E('chz_palm', palms, { block: .4, cull: 260 }),
    E('sl_streetlight', lights, { block: .3, cull: 240 }), E('sl_util_pole', poles, { block: .35, cull: 240 }),
    ...Object.entries(cars).map(([k, at]) => E(k, at, { blockBox: [3.9, 1.4], cull: 220 }))
  ];
}

// Sohei: the pagoda, the gates up the hill and the shrine are kept clear of trees and rocks ([x, z, r])
const SLA5_OPEN = [];
const SHO5_OPEN = [[-52,-91,18],[-24,-91,18],[-52,-71,18],[-24,-71,18],[-64,-81,14],[-38,-103,12],[-58,-103,12],[-18,-103,12]];
const WOK5_OPEN = [[-108,-64,12],[-92,-41,6],[-64,-25,5],[60,-16,15],[-57,-18,5],[75,-25,6]];
const SAM5_OPEN = [[0,-96,34],[-30,-96,9],[30,-96,9],[0,-114,18],[0,-74,14],[-21,-55,7],[21,-55,7]];
const YAM5_OPEN = [[-98,46,15],[-92,93,15],[-46,121,15],[-116,-26,20],[-104,-84,20],[112,-34,20],[104,-92,20],[62,134,20],[128,96,20],[-134,128,20],[4,146,20],[0,92,13],[-34,88,7],[-61,46,6],[-80,46,6]];
const BUKE5_OPEN = [[-72,-73,5],[72,-73,5],[-76,-62,5],[75,-62,5],[74,-48,5],[73,-37,5],[74,-13,5],[74,-5,5],[-76,26,5],[-75,42,5],[-77,52,5],[72,60,5],[73,70,5],[-59,97,5],[-52,100,5],[-35,100,5],[33,98,5],[59,100,5],[-77,-68,5],[75,-68,5],[76,-58,5],[75,-14,5],[76,-4,5],[-78,32,5],[-76,39,5],[73,59,5],[74,70,5],[-75,83,5],[75,83,5],[-49,105,5],[36,100,5],[46,105,5],[-78,-67,5],[77,-67,5],[76,-47,5],[-86,20,5],[-84,27,5],[-78,39,5],[-80,51,5],[-84,59,5],[-85,72,5],[-78,85,5],[77,85,5],[-60,99,5],[-49,107,5],[-39,109,5],[-2,99,5],[47,106,5],[58,106,5],[-79,-72,5],[77,-72,5],[-80,-62,5],[78,-62,5],[-78,-50,5],[77,-50,5],[75,-38,5],[77,-13,5],[79,-6,5],[81,5,5],[81,21,5],[80,28,5],[77,42,5],[-84,53,5],[76,53,5],[-87,62,5],[75,62,5],[-87,75,5],[77,76,5],[-84,82,5],[79,82,5],[-62,100,5],[-48,109,5],[-40,112,5],[-3,99,5],[37,106,5],[59,107,5],[-18,99,13],[18,99,13],[70,-25,8],[82,-25,8],[76,26,8],[76,40,8],[76,13,8],[71,50,6]];
const ASHI5_OPEN = [[57,-124,40],[34,-128,30],[80,-128,30],[19,-113,8],[95,-112,8],[106,-123,5],[105,-109,5],[100,-102,5],[93,-97,5],[81,-94,5],[57,-93,5],[33,-94,5],[21,-97,5],[14,-102,5],[9,-109,5],[8,-123,5],[9,-138,5],[14,-145,5],[21,-150,5],[33,-153,5],[57,-153,5],[81,-153,5],[93,-150,5],[100,-145,5],[105,-138,5]];
const WARRIOR_OPEN = [[-55,-106,36],[47,98,20],[24,83,9]];
const BUSHI_OPEN = [[-38,-90,25],[30,96,15],[27,79,8],[-12,-70,5],[12,-70,5],[-118,96,9],[-96,132,9],[-58,156,9],[-18,168,9],[26,160,9],[62,164,9],[98,150,9],[124,116,9]];
const SOHEI_OPEN = [[10, 103, 6], [14, 107, 6], [17, 113, 6], [19, 119, 6], [22, 125, 6], [26, 130, 6], [30, 135, 6], [34, 140, 6], [39, 145, 6], [43, 150, 6], [45, 156, 6], [48, 161, 6], [50, 168, 6], [-30, 114, 17], [51, 175, 10], [0, 95, 9]];
export const TERRAIN_RECIPES = {
  hub: {
    seed: 1337, dropSeed: 99, drops: 70000,
    hills: 0.85,            // rolling hills between the courtyard and the dojos
    flatHalf: 112,          // the courtyard square stays flat at 0
    hillStart: 112, hillFull: 190,
    wallStart: 295,         // mountain wall at the edge of the map (all placed objects sit inside 290)
    palette: {
      grassA: [0.30, 0.37, 0.16], grassB: [0.50, 0.50, 0.24], wet: [0.20, 0.30, 0.14],
      dirt: [0.46, 0.36, 0.24], rockTint: [0.92, 0.90, 0.86]
    },
    grass: { count: 90000, base: [0.16, 0.26, 0.08], tip: [0.62, 0.68, 0.30] },
    pines: { file: 'pine_1.glb', count: 300, scale: [2.2, 4.2], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 240, scale: [1.0, 3.2], body: 0.75, settle: .9, sink: .1 },
    // A stream that leaves the north-east mountain wall as a waterfall, drops into a plunge pool and winds down to a pond
    // outside the courtyard corner. Points are [x, z]; the route keeps 20 m clear of every placed object.
    water: {
      path: [[326, 322], [312, 309], [304.2, 301.2], [286, 282], [270, 262], [257, 250], [240, 238], [224, 216], [207, 207], [192, 188], [178, 176], [163, 160]],
      lip: 1, pool: 2, halfW: 3.4, depth: 1.1, poolR: 8, pondR: 15
    },
    // The square (Hub refresh, step 2): cobbles out to the wall, a ring stream round the middle, then three broad stone
    // steps down to the great cherry tree, shallow enough to walk everywhere. Gardens in the corners. The steps' stone and
    // the stream's banks are the kit's hub_terraces; the bridges stand at the four compass points.
    // The arrival terrace over the north road, under the old shrine gate (kit: hub_grand_stairs, _torii, hub_ant_guardian)
    terrace: { r: [-26, 122.4, 26, 158], h: 6, front: 1.2, side: 17, back: 24 },
    sunk: true, // things placed in the dip go down with it
    village: {
      rect: [-111, -111, 111, 111], res: 1, wall: .9,
      terraces: [], ramps: [],
      digs: [{ ring: [0, 0, 48, 56], depth: 1, edge: 2.4 },
        { c: [0, 0, 43], depth: .45, edge: .9 }, { c: [0, 0, 33], depth: .45, edge: .9 }, { c: [0, 0, 23], depth: .45, edge: .9 }],
      pools: [{ c: [0, 0, 55.4], ring: [48.6, 55.4], y: -.42, hole: true }],
      pave: [['r', -112, -112, 112, 112]],
      beds: [[52, 52, 11], [-52, 52, 11], [52, -52, 11], [-52, -52, 11], [90, 30, 8], [-90, 30, 8], [90, -30, 8], [-90, -30, 8], [40, 92, 8], [-40, 92, 8], [-34, -94, 7], [34, -94, 7]],
      grass: 3600, flowers: 700
    },
    flowers: { count: 260, stem: [0.16, 0.3, 0.1], petal: [0.96, 0.66, 0.78] }
  },
  // Ronin: the unseen elite. A shut-in valley under tall jagged black cliffs, near-black pines, dead trees, ash-grey
  // peaks, crimson spider lilies, heavy cold mist and a dim sun. Matte black and crimson, like their armour.
  // Ronin: the forgotten clan, elite and silent; the ones who save everything. A walled fortress on a mountain top at
  // night: dark granite cliffs falling into blue mist, waterfalls from the crags, black pines; inside, grey cobbled
  // terraces climb from the tower gate to the round plaza with the giant bonsai and the well, the training yard and the
  // dojo at the top, the two-storey library (west) and the strategy hall (east). Lanterns everywhere, crimson banners.
  // Always moonlit (hour). From Miguel's four Ronin images.
  ronin: {
    seed: 7331, dropSeed: 41, drops: 70000, roads: false,
    hour: 21.5, moon: { sun: 1.1, hemi: 5, color: [.52, .6, .92] }, // the village keeps its own night
    hills: 1.55, shape: { fbm: 30, ridge: 36, wall: 200,
      spires: [{ from: 116, cell: 60, chance: .48, radius: [11, 20], height: [38, 90] },
               { from: 360, cell: 150, chance: .5, radius: [40, 70], height: [110, 230] }] },
    flatHalf: 96, hillStart: 100, hillFull: 210, wallStart: 230,
    mesa: { drop: 48, cliff: 6, wobble: 3, fade: [170, 260],
      pieces: [{ r: [-66, -56, 66, 74], round: 18 }, { r: [-11, -92, 11, -50], round: 6 }] },
    falls: { count: 7, ring: [108, 290], minDrop: 24, spacing: 60, width: [5, 9] },
    mist: { layers: [[-40, .62], [-31, .38], [-22, .18]], color: [.34, .4, .6], glow: .08 },
    palette: {
      grassA: [0.12, 0.17, 0.12], grassB: [0.2, 0.24, 0.16], wet: [0.08, 0.12, 0.09],
      dirt: [0.34, 0.31, 0.28], rockTint: [0.74, 0.75, 0.8], highTint: [0.82, 0.84, 0.92], peak: [0.66, 0.68, 0.74]
    },
    grass: { count: 60000, base: [0.05, 0.09, 0.05], tip: [0.24, 0.3, 0.18] },
    flowers: { count: 900, stem: [0.04, 0.08, 0.04], petal: [0.8, 0.06, 0.07] }, // red spider lilies
    pines: { file: 'pine_1.glb', count: 380, scale: [2.2, 4.2], trunk: 0.32, settle: .35, sink: .15, tint: [0.42, 0.5, 0.45] },
    rocks: { file: 'rock_1.glb', count: 360, scale: [1.2, 3.8], body: 0.75, settle: .9, sink: .1, tint: [0.55, 0.56, 0.6], minSq: 70 },
    extras: [ // black pines along the rim of the fortress, off the paving
      { file: 'pine_1.glb', count: 40, scale: [1.5, 2.6], body: .32, settle: .35, sink: .15, minSq: 0, maxSq: 112, maxSlope: .3, road: 0, village: true, tint: [0.42, 0.5, 0.45] }
    ],
    fog: { density: .0019, day: [.3, .34, .44], night: [.1, .13, .22] },
    light: { sun: 1, hemi: 1 },
    sky: { turbidity: 10, luminance: .6, rayleigh: 1.4, mieCoefficient: .007 },
    court: { texture: 'stone', court: [1.25, 1.25, 1.3], plaza: [1.15, 1.15, 1.2], path: [1.2, 1.2, 1.25] },
    village: {
      rect: [-70, -96, 70, 78], res: .9, wall: .9,
      terraces: [
        { r: [-63, -52, 63, 71], h: 2.6 },     // the fortress: gate court, plaza, houses
        { r: [-60, -10, -30, 32], h: 5.4 },    // library terrace (west)
        { r: [30, -10, 60, 32], h: 5.4 },      // strategy hall terrace (east)
        { r: [-24, 12, 24, 34], h: 5 },        // training yard
        { r: [-63, 40, 63, 71], h: 8 }         // dojo terrace and the back houses
      ],
      ramps: [
        { r: [-5, -64, 5, -52], axis: 'z', from: 0, to: 2.6 },     // stone stairs up to the gate
        { r: [-6, 5, 6, 12], axis: 'z', from: 2.6, to: 5 },        // plaza -> training yard
        { r: [-6, 33, 6, 40], axis: 'z', from: 5, to: 8 },         // training yard -> dojo (starts inside the yard's edge)
        { r: [-31, 0, -22, 8], axis: 'x', from: 5.4, to: 2.6 },    // plaza -> library terrace
        { r: [22, 0, 31, 8], axis: 'x', from: 2.6, to: 5.4 },      // plaza -> strategy terrace
        { r: [-52, 31, -45, 40], axis: 'z', from: 5.4, to: 8 }, { r: [45, 31, 52, 40], axis: 'z', from: 5.4, to: 8 }
      ],
      pave: [['r', -61, -50, 61, 69], ['r', -9, -90, 9, -50], ['r', -6, -65, 6, -51]],
      grass: 2600, flowers: 300
    }
  },
  // Samurai: the disciplined core of the colony, crimson and gold. Golden-hour light, terraced green hills with stone
  // risers, bamboo groves, cherry trees and pink flower beds, pines, and tall karst stone pillars with a waterfall
  // pouring from the north-west cliffs. Cobblestone courtyard.
  samurai: {
    seed: 2468, dropSeed: 17, drops: 60000,
    hills: .9, shape: { fbm: 26, ridge: 18, wall: 80,
      spires: [{ from: 285, cell: 46, chance: .75, radius: [9, 18], height: [45, 115] },
               { from: 420, cell: 120, chance: .8, radius: [28, 55], height: [90, 260] }] },
    flatHalf: 112, hillStart: 112, hillFull: 175, wallStart: 285,
    terraces: { step: 3.2, sharp: .86, from: 118, to: 260 },
    palette: {
      grassA: [0.22, 0.32, 0.13], grassB: [0.40, 0.42, 0.19], wet: [0.15, 0.25, 0.11],
      dirt: [0.50, 0.40, 0.28], rockTint: [0.86, 0.85, 0.82], highTint: [1.0, 1.0, .9], peak: [0.74, 0.73, 0.7]
    },
    grass: { count: 85000, base: [0.12, 0.22, 0.06], tip: [0.6, 0.62, 0.28] },
    flowers: { count: 6500, stem: [0.12, 0.25, 0.08], petal: [0.98, 0.62, 0.74] },
    pines: { file: 'pine_1.glb', count: 170, keepOut: SAM5_OPEN, scale: [2.0, 3.8], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 200, keepOut: SAM5_OPEN, scale: [1.0, 3.0], body: 0.75, settle: .9, sink: .1, tint: [1.15, 1.08, .95], minSq: 245 }, // none on the terraces
    extras: [
      { file: 'bamboo.glb', count: 170, keepOut: SAM5_OPEN, scale: [.8, 1.25], body: .35, settle: .3, sink: .1, cull: 260, maxSlope: .5,
        clump: { freq: .012, ox: 77, above: .12 } },
      { file: 'cherry_blossom.glb', count: 14, keepOut: SAM5_OPEN, scale: [.75, 1.05], body: .9, trunkFromMesh: true, settle: .6, sink: .2, cull: 230, minSq: 125, maxSq: 230, maxSlope: .35, road: 12 }
    ],
    water: {
      path: [[-330, 318], [-316, 304], [-307.5, 295.5], [-290, 276], [-272, 252], [-252, 236], [-234, 214], [-214, 202], [-197, 184], [-180, 171], [-166, 158]],
      lip: 1, pool: 2, halfW: 3.6, depth: 1.1, poolR: 8, pondR: 15
    },
    fog: { density: .0019, day: [.84, .8, .72], night: [.05, .05, .1] },
    light: { sun: 1.05, hemi: .95, tint: [1.0, .92, .8] },
    sky: { turbidity: 7, luminance: 1, rayleigh: 2.2, mieCoefficient: .006 },
    court: { texture: 'stone', court: [1.55, 1.45, 1.3], plaza: [1.3, 1.2, 1.08], path: [1.2, 1.1, .98] },
    // The village itself is built into the ground (from Miguel's art): the great dojo on a high stone terrace at the
    // back, the library and forge on a west terrace, the guest house on an east one, ramps up from a cobbled plaza,
    // cobbled roads and lanes, grass and flower beds everywhere else (the flat cobble courtyard is not used).
    // Rects are [x0, z0, x1, z1]; ramps climb along their axis from 'from' to 'to' (metres).
    village: {
      rect: [-66, -62, 66, 92], res: .8, wall: 1.1,
      terraces: [
        { r: [-30, 38, 30, 88], h: 4.6 },  // great dojo + training yard
        { r: [-60, 26, -27, 88], h: 2.8 }, // library + forge
        { r: [26, 30, 60, 88], h: 2.2 }    // guest house
      ],
      ramps: [
        { r: [-6, 25, 6, 38], axis: 'z', from: 0, to: 4.6 },
        { r: [-45, 15, -36, 26], axis: 'z', from: 0, to: 2.8 },
        { r: [17, 33, 26, 41], axis: 'x', from: 0, to: 2.2 }
      ],
      // cobble: [x0, z0, x1, z1, halfWidth] lanes, ['c', x, z, r] circles, ['r', x0, z0, x1, z1] rects
      pave: [
        [0, -112, 0, 30, 3.6], ['c', 0, 19, 13], ['r', -7, 24, 7, 39], ['r', -28, 39.5, 28, 80],
        [-19, -36, -19, 15, 2.4], [19, -36, 19, 10, 2.4], [-3, -20, -19, -20, 2.2], [3, -20, 19, -20, 2.2],
        [-19, -31, -37, -31, 1.4], [-19, -9, -37, -9, 1.4], [-19, 5, -37, 5, 1.4], [19, -31, 37, -31, 1.4], [19, -9, 37, -9, 1.4],
        [-8, 12, -40.5, 15, 2.2], ['r', -45, 14, -36, 27], [-40.5, 26, -40.5, 70, 2.0], [-40.5, 47, -33, 47, 1.6],
        [9, 25, 17, 37, 2.0], ['r', 16, 33, 27, 41], [27, 37, 35, 45, 1.8]
      ],
      grass: 18000, flowers: 1800
    }
  },
  // Wokou: sea raiders' harbour. A bay to the south (the sea runs out to the horizon, rocky islets offshore), a
  // stone quay with piers, the village rising on terraces up a rocky pine slope: training yard, dojo on top.
  wokou: {
    seed: 5150, dropSeed: 23, drops: 60000,
    hills: .95, shape: { fbm: 28, ridge: 30, wall: 70 },
    flatHalf: 86, hillStart: 86, hillFull: 150, wallStart: 290,
    coast: { shore: -32, headland: -72, bayHalf: 56, headWidth: 70, wobble: 10, beach: .16, cliff: 1.4, depth: 26, shelf: .22, islets: true },
    sea: { y: -3, deck: 0, waves: .18, shallow: [.2, .62, .58], mid: [.03, .3, .42], deep: [.01, .09, .19], sky: [.72, .84, .93] },
    palette: {
      grassA: [0.34, 0.37, 0.19], grassB: [0.52, 0.49, 0.29], wet: [0.2, 0.28, 0.14],
      dirt: [0.64, 0.54, 0.38], sand: [0.84, 0.76, 0.57], rockTint: [1.08, 1.06, 1.03], highTint: [1.0, 1.0, .95], peak: [0.82, 0.82, 0.8]
    },
    grass: { count: 60000, base: [0.16, 0.22, 0.08], tip: [0.66, 0.62, 0.36] },
    pines: { file: 'pine_1.glb', keepOut: WOK5_OPEN, count: 260, scale: [1.8, 3.2], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', keepOut: WOK5_OPEN, count: 420, scale: [1.2, 3.8], body: 0.75, settle: .9, sink: .1, tint: [1.12, 1.1, 1.06], minSq: 90 },
    fog: { density: .0015, day: [.8, .86, .92], night: [.04, .05, .1] },
    light: { sun: 1.08, hemi: 1.0, tint: [1.0, .97, .9] },
    sky: { turbidity: 5, luminance: 1, rayleigh: 2.4, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.55, 1.45, 1.3], plaza: [1.3, 1.2, 1.08], path: [1.2, 1.1, .98] },
    village: {
      rect: [-78, -60, 78, 106], res: .8, wall: 1.1,
      terraces: [
        { r: [-52, -30, 52, 40], h: 0, abs: true }, // stone quay along the bay
        { r: [-28, 58, 28, 104], h: 4.2, abs: true }, // dojo
        { r: [-74, 34, -25, 104], h: 2.6, abs: true }, // hall
        { r: [25, 30, 74, 92], h: 2.2, abs: true }  // trading house
      ],
      digs: [{ r: [-50, -66, 50, -29], h: -7.5, edge: .6 }], // deep water right up to the quay wall
      ramps: [
        { r: [-6, 48, 6, 58], axis: 'z', from: 0, to: 4.2 },
        { r: [-48, 24, -40, 34], axis: 'z', from: 0, to: 2.6 },
        { r: [17, 40, 25, 48], axis: 'x', from: 0, to: 2.2 }
      ],
      pave: [['r', 49.5, -25, 70, -6.5], 
        ['r', -50, -30, 50, -19], [0, -30, 0, 23, 3.4], ['c', 0, 12, 13], [0, 49, 0, 58, 3.4], ['r', -7, 47, 7, 59],
        [-21, 23, 21, 23, 1.6], [-21, 49, 21, 49, 1.6], [-21, 23, -21, 49, 1.6], [21, 23, 21, 49, 1.6],
        [-8, 5, -37, 5, 2.0], [8, 5, 39, 5, 2.0], [-30, -19, -30, 5, 1.8], [30, -19, 30, 5, 1.8],
        ['r', -26, 58.5, 26, 100], [-13, 16, -44, 20, 2.0], ['r', -49, 23, -39, 35], [-44, 34, -44, 74, 2.0], [-44, 52, -36, 52, 1.6],
        [9, 18, 17, 44, 2.0], ['r', 16, 39, 26, 49], [26, 44, 37, 53, 1.8]
      ],
      dirt: [['r', -19, 25, 19, 47]],
      grass: 14000, flowers: 0
    }
  },
  // Yamabushi: mountain mystics. The village stands on a cliff-top mesa above a deep ravine full of blue mist: a cobbled
  // lower plaza behind the gate, stone stairs up a retaining wall (burrow arches) to the dojo terrace with its training
  // yard, a rope bridge out to a rock pillar. Stone pillars rise out of the mist, waterfalls pour off the cliffs, and the
  // highest peaks of all the villages ring the valley. From Miguel's three Yamabushi images.
  yamabushi: {
    seed: 8642, dropSeed: 31, drops: 70000, roads: false,
    hills: 1.5, shape: { fbm: 30, ridge: 34, wall: 190,
      spires: [{ from: 118, cell: 64, chance: .42, radius: [12, 22], height: [40, 95] },
               { from: 380, cell: 150, chance: .5, radius: [40, 70], height: [100, 220] }] },
    flatHalf: 100, hillStart: 100, hillFull: 220, wallStart: 235,
    // the mesa: inside these shapes the ground stays up; outside it drops 52 m into the ravine (fading out by the peaks)
    mesa: { drop: 52, cliff: 7, wobble: 3, fade: [175, 265],
      pieces: [{ r: [-64, -62, 64, 88], round: 16 }, { r: [-13, -86, 13, -56], round: 6 }, { c: [100, 54, 13] }] },
    falls: { count: 6, ring: [112, 300], minDrop: 24, spacing: 65, width: [5, 9] },
    mist: { layers: [[-42, .7], [-33, .45], [-24, .22]], color: [.7, .8, .95], glow: .35 },
    palette: {
      grassA: [0.2, 0.33, 0.15], grassB: [0.36, 0.42, 0.2], wet: [0.14, 0.24, 0.13],
      dirt: [0.52, 0.43, 0.3], rockTint: [0.9, 0.94, 0.98], highTint: [0.95, 1.0, 1.02], peak: [0.9, 0.93, 0.97]
    },
    grass: { count: 70000, base: [0.1, 0.2, 0.07], tip: [0.5, 0.6, 0.3] },
    flowers: { count: 2600, stem: [0.1, 0.22, 0.08], petal: [0.62, 0.76, 1.0] },
    pines: { file: 'pine_1.glb', count: 330, keepOut: YAM5_OPEN, scale: [2.0, 3.8], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 380, keepOut: YAM5_OPEN, scale: [1.2, 3.6], body: 0.75, settle: .9, sink: .1, tint: [.82, .95, .8], minSq: 70 }, // mossy boulders
    extras: [ // pines along the rim of the mesa, off the paving
      { file: 'pine_1.glb', count: 46, keepOut: YAM5_OPEN, scale: [1.6, 2.8], body: .32, settle: .35, sink: .15, minSq: 0, maxSq: 115, maxSlope: .3, road: 0, village: true }
    ],
    fog: { density: .0016, day: [.66, .75, .86], night: [.04, .05, .1] },
    light: { sun: 1.02, hemi: 1.0, tint: [.96, .98, 1.04] },
    sky: { turbidity: 6, luminance: 1, rayleigh: 2.6, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.45, 1.42, 1.38], plaza: [1.25, 1.22, 1.18], path: [1.15, 1.12, 1.08] },
    village: {
      rect: [-74, -92, 116, 98], res: 1, wall: 1.1,
      terraces: [
        { r: [-90, -60, 90, 110], h: 4 },     // lower plaza (gate, well, houses)
        { r: [-90, 24, 120, 110], h: 10.5 }   // dojo terrace + the bridge pillar
      ],
      ramps: [
        { r: [-5, -72, 5, -60], axis: 'z', from: 0, to: 4 },     // stairs up from the landing to the gate
        { r: [-6, 10, 6, 24], axis: 'z', from: 4, to: 10.5 }    // great stairs up to the dojo terrace
      ],
      pave: [
        ['r', -58, -58, 58, 22.5], ['r', -11, -84, 11, -60], ['r', -6, -73, 6, -59], ['r', -7, 9, 7, 25],
        ['r', -58, 25.5, 58, 84], ['r', 56, 50.5, 68, 57.5], ['c', 100, 54, 10]
      ],
      dirt: [['r', -20, 30, 20, 52]],
      grass: 7000, flowers: 700
    }
  },
  // Buke: noble defenders of the inner colonies. A fortified village set into a rocky canyon: the only way in is up a
  // gorge to a gatehouse between stone bastions and stake palisades; inside, terraces climb from the gate yard to a
  // cobbled well plaza crossed by stone canals, the archive and the strategy hall, the training yard, and the great
  // hall at the top, with tunnels into the cliffs all round. Moss, olive-khaki grass, grey rock. From Miguel's images.
  buke: {
    seed: 3579, dropSeed: 57, drops: 60000, roads: false,
    hills: 1.1, shape: { fbm: 28, ridge: 26, wall: 110 },
    flatHalf: 100, hillStart: 100, hillFull: 190, wallStart: 250,
    // a basin: the ground rises 42 m in rock cliffs all round the village pieces (main basin + the gorge to the gate)
    mesa: { drop: -42, cliff: 9, wobble: 2, bulge: 3, fade: [140, 230], rockAbove: 11.5,
      pieces: [{ r: [-72, -80, 72, 96], round: 22 }, { r: [-15, -112, 15, -78], round: 6 }] },
    palette: {
      grassA: [0.3, 0.35, 0.16], grassB: [0.46, 0.45, 0.25], wet: [0.18, 0.26, 0.12],
      dirt: [0.55, 0.45, 0.3], rockTint: [0.93, 0.91, 0.87], highTint: [1.0, 1.0, .92], peak: [0.82, 0.8, 0.77]
    },
    grass: { count: 60000, base: [0.14, 0.2, 0.07], tip: [0.6, 0.58, 0.3] },
    pines: { file: 'pine_1.glb', count: 300, keepOut: BUKE5_OPEN, scale: [1.8, 3.4], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 360, keepOut: BUKE5_OPEN, scale: [1.2, 3.4], body: 0.75, settle: .9, sink: .1, tint: [.9, .98, .84], minSq: 80 }, // mossy
    extras: [ // pines and shrubs on the unpaved edges of the terraces
      { file: 'pine_1.glb', count: 40, keepOut: BUKE5_OPEN, scale: [1.2, 2.2], body: .3, settle: .35, sink: .15, minSq: 0, maxSq: 110, maxSlope: .3, road: 0, village: true }
    ],
    fog: { density: .0014, day: [.82, .8, .74], night: [.04, .05, .1] },
    light: { sun: 1.06, hemi: .98, tint: [1.0, .95, .86] },
    sky: { turbidity: 6, luminance: 1, rayleigh: 2.2, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.45, 1.38, 1.28], plaza: [1.25, 1.18, 1.08], path: [1.15, 1.08, .98] },
    village: {
      rect: [-82, -114, 82, 104], res: 1, wall: 1.1,
      terraces: [
        { r: [-95, -40, 95, 130], h: 2.5 },  // well plaza with the canals
        { r: [-95, 14, 95, 130], h: 6 },     // archive, strategy hall, training yard
        { r: [-95, 54, 95, 130], h: 10 }     // great hall
      ],
      ramps: [
        { r: [-6, -48, 6, -40], axis: 'z', from: 0, to: 2.5 },
        { r: [-7, 4, 7, 14], axis: 'z', from: 2.5, to: 6 },
        { r: [-53, 4, -46, 14], axis: 'z', from: 2.5, to: 6 }, { r: [46, 4, 53, 14], axis: 'z', from: 2.5, to: 6 },
        { r: [-6, 44, 6, 54], axis: 'z', from: 6, to: 10 }
      ],
      digs: [{ r: [-48, -28, -10, -22], h: 0, edge: .5 }, { r: [10, -28, 48, -22], h: 0, edge: .5 }], // stone canals
      pools: [{ r: [-47.7, -27.7, -10.3, -22.3], y: 1.7 }, { r: [10.3, -27.7, 47.7, -22.3], y: 1.7 }],
      pave: [
        ['r', -14, -112, 14, -78], ['r', -62, -78, 62, -40.5], ['r', -7, -49, 7, -39], ['r', -64, -39.5, 64, 13.5], ['r', -8, 3, 8, 15],
        ['r', -54, 3, -45, 15], ['r', 45, 3, 54, 15], ['r', -64, 14.5, 64, 53.5], ['r', -7, 43, 7, 55], ['r', -62, 54.5, 62, 90]
      ],
      dirt: [['r', -18, 20, 18, 42]],
      grass: 6000, flowers: 0
    }
  },
  // Kenshi: swordmasters, calm and precise. A walled compound on a stone platform in open golden grassland, a still lake
  // to the north, bamboo groves and pines, cherry trees here and there: gate up stone stairs, a well pavilion on the
  // cobbled plaza, houses, the library and the strategy hall, a raised training yard, the dojo terrace with the forge
  // and a watchtower. Teal + gold banners, a cool teal haze. From Miguel's four Kenshi images.
  kenshi: {
    seed: 9137, dropSeed: 71, drops: 60000, roads: false,
    hills: .5, shape: { fbm: 24, ridge: 12, wall: 70 },
    flatHalf: 80, hillStart: 100, hillFull: 210, wallStart: 300,
    coast: { north: true, shore: -168, headland: 0, bayHalf: 500, headWidth: 1, wobble: 24, beach: .08, cliff: .2, depth: 9, shelf: .12, islets: false },
    sea: { y: -1.2, deck: 0, waves: .05, surf: 'calm', shallow: [.2, .42, .44], mid: [.07, .28, .36], deep: [.03, .16, .26], sky: [.7, .8, .86] }, // the lake
    palette: {
      grassA: [0.34, 0.39, 0.19], grassB: [0.5, 0.5, 0.28], wet: [0.22, 0.3, 0.14],
      dirt: [0.62, 0.53, 0.38], sand: [0.7, 0.66, 0.52], rockTint: [0.96, 0.96, 0.95], highTint: [1.0, 1.0, .94], peak: [0.84, 0.84, 0.82]
    },
    grass: { count: 80000, base: [0.2, 0.24, 0.08], tip: [0.72, 0.66, 0.36] },
    flowers: { count: 2200, stem: [0.14, 0.24, 0.08], petal: [0.97, 0.76, 0.86] },
    pines: { file: 'pine_1.glb', count: 320, scale: [2.0, 3.6], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 200, scale: [1.0, 2.8], body: 0.75, settle: .9, sink: .1, tint: [1.08, 1.06, 1.02], minSq: 110 },
    extras: [
      { file: 'bamboo.glb', count: 260, scale: [.8, 1.3], body: .35, settle: .3, sink: .1, cull: 260, maxSlope: .5, minSq: 104, road: 0, clump: { freq: .014, ox: 31, above: .1 } },
      { file: 'cherry_blossom.glb', count: 10, scale: [.7, 1.0], body: .9, trunkFromMesh: true, settle: .6, sink: .2, cull: 230, minSq: 112, maxSq: 220, maxSlope: .35, road: 0 },
      { file: 'pine_1.glb', count: 34, scale: [1.0, 1.8], body: .3, settle: .35, sink: .15, minSq: 0, maxSq: 92, maxSlope: .3, road: 0, village: true } // bonsai-sized pines in the gardens
    ],
    fog: { density: .0012, day: [.78, .85, .86], night: [.04, .05, .1] },
    light: { sun: 1.06, hemi: .98, tint: [1.0, .95, .86] },
    sky: { turbidity: 5, luminance: 1, rayleigh: 2.4, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.45, 1.4, 1.32], plaza: [1.25, 1.2, 1.12], path: [1.15, 1.1, 1.02] },
    village: {
      rect: [-75, -80, 75, 95], res: .8, wall: .6, // crisp stone walls
      terraces: [
        { r: [-72, -66, 72, 92], h: 3.2 },   // the walled compound
        { r: [-28, 12, 28, 46], h: 4.8 },    // training yard
        { r: [-72, 54, 72, 92], h: 6 }       // dojo terrace (forge, watchtower)
      ],
      ramps: [
        { r: [-6, -78, 6, -66], axis: 'z', from: 0, to: 3.2 },
        { r: [-6, 4, 6, 12], axis: 'z', from: 3.2, to: 4.8 },
        { r: [-6, 46, 6, 54], axis: 'z', from: 4.8, to: 6 },
        { r: [-50, 47, -44, 54], axis: 'z', from: 3.2, to: 6 }, { r: [44, 47, 50, 54], axis: 'z', from: 3.2, to: 6 }
      ],
      pave: [
        ['r', -7, -79, 7, -65], ['r', -30, -64, 30, 11.5], ['r', -66, -58, -34, -30], ['r', 34, -58, 66, -30], ['r', -66, -22, -34, 4], ['r', 34, -22, 66, 4],
        ['r', -66, 14, -32, 46], ['r', 32, 14, 66, 46], ['r', -7, 3, 7, 13], ['r', -7, 45, 7, 55], ['r', -51, 46, -43, 55], ['r', 43, 46, 51, 55],
        ['r', -30, 46, 30, 53.5], ['r', -66, 56, 66, 88], [-30, -26, -66, -26, 2], [30, -26, 66, -26, 2], [-30, 8, -49, 13, 2], [30, 8, 49, 13, 2]
      ],
      dirt: [['r', -26, 14, 26, 44]],
      rake: [{ ring: [0, 29, 10] }, { r: [-26, 14, 26, 44], axis: 'x' }],
      grass: 7000, flowers: 700
    }
  },
  // Sohei: monastic warriors. A walled temple compound on forested hills in autumn: white plaster walls with tiled
  // copings on a stone base, a gate up stone steps, a front court with four houses either side of a central garden,
  // the library and the hall either side of the raked-sand training yard, the dojo on the back terrace, a bell tower
  // on its own platform, a pond and a zen garden. Gold + cream banners, golden haze. From Miguel's four Sohei images.
  sohei: {
    seed: 6291, dropSeed: 19, drops: 60000, roads: false,
    hills: .8, shape: { fbm: 22, ridge: 10, wall: 55 }, // rounded wooded hills
    flatHalf: 88, hillStart: 96, hillFull: 190, wallStart: 280,
    palette: {
      grassA: [0.29, 0.37, 0.16], grassB: [0.45, 0.47, 0.23], wet: [0.18, 0.27, 0.12],
      dirt: [0.8, 0.72, 0.55], rockTint: [0.95, 0.93, 0.9], highTint: [1.0, .98, .9], peak: [0.8, 0.79, 0.76]
    },
    grass: { count: 70000, base: [0.14, 0.22, 0.07], tip: [0.62, 0.6, 0.3] },
    flowers: { count: 2600, stem: [0.14, 0.22, 0.07], petal: [0.96, 0.5, 0.16] },
    pines: { file: 'pine_1.glb', count: 560, keepOut: SOHEI_OPEN, scale: [2.0, 3.6], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 200, keepOut: SOHEI_OPEN, scale: [1.0, 3.0], body: 0.75, settle: .9, sink: .1, tint: [1.02, 1.0, .96], minSq: 96 },
    extras: [
      { file: 'bamboo.glb', count: 240, keepOut: SOHEI_OPEN, scale: [.8, 1.3], body: .35, settle: .3, sink: .1, cull: 260, maxSlope: .5, minSq: 92, road: 0, clump: { freq: .014, ox: 53, above: .08 } },
      { file: 'cherry_blossom.glb', count: 16, keepOut: SOHEI_OPEN, scale: [.65, .95], body: .9, trunkFromMesh: true, settle: .6, sink: .2, cull: 230, minSq: 96, maxSq: 200, maxSlope: .35, road: 0, tint: [1.35, .62, .22] }, // autumn maples
      { file: 'pine_1.glb', count: 40, scale: [.9, 1.6], body: .3, settle: .35, sink: .15, minSq: 0, maxSq: 80, maxSlope: .3, road: 0, village: true } // garden pines
    ],
    fog: { density: .0014, day: [.86, .82, .7], night: [.04, .05, .1] },
    light: { sun: 1.07, hemi: .98, tint: [1.0, .93, .8] },
    sky: { turbidity: 6, luminance: 1, rayleigh: 2.2, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.45, 1.4, 1.3], plaza: [1.25, 1.2, 1.1], path: [1.15, 1.1, 1.0] },
    village: {
      rect: [-70, -80, 70, 90], res: .8, wall: .6,
      terraces: [
        { r: [-66, -60, 66, 86], h: 3 },     // the compound (front court, houses, garden)
        { r: [-66, -4, 66, 30], h: 4.5 },    // library, hall, training yard
        { r: [-66, 36, 66, 86], h: 6.5 },    // dojo terrace, pond, zen garden, shop
        { r: [-58, 58, -34, 80], h: 8.5 }    // bell tower platform
      ],
      ramps: [
        { r: [-6, -74, 6, -60], axis: 'z', from: 0, to: 3 },
        { r: [-6, -10, 6, -4], axis: 'z', from: 3, to: 4.5 }, { r: [-54, -10, -46, -4], axis: 'z', from: 3, to: 4.5 }, { r: [46, -10, 54, -4], axis: 'z', from: 3, to: 4.5 },
        { r: [-6, 30, 6, 36], axis: 'z', from: 4.5, to: 6.5 }, { r: [-54, 30, -46, 36], axis: 'z', from: 4.5, to: 6.5 }, { r: [46, 30, 54, 36], axis: 'z', from: 4.5, to: 6.5 },
        { r: [-34, 64, -28, 72], axis: 'x', from: 8.5, to: 6.5 } // down from the bell tower platform
      ],
      digs: [{ r: [-56, 38, -38, 52], depth: 1.4, edge: .5 }], // the pond
      pools: [{ r: [-55.6, 38.4, -38.4, 51.6], y: 6 }],
      pave: [
        ['r', -7, -75, 7, -59], ['r', -14, -58, 14, -50], ['r', -62, -50, -14, -24], ['r', 14, -50, 62, -24], ['r', -14, -50, -6, -3], ['r', 6, -50, 14, -3],
        ['r', -62, -24, -50, -3], ['r', 50, -24, 62, -3], ['r', -7, -11, 7, -3], ['r', -55, -11, -45, -3], ['r', 45, -11, 55, -3],
        ['r', -62, -3, -27, 29.5], ['r', 27, -3, 62, 29.5], ['r', -27, -3, 27, 0], ['r', -7, 29, 7, 37], ['r', -55, 29, -45, 37], ['r', 45, 29, 55, 37],
        ['r', -30, 36.5, 62, 64], ['r', -62, 53, -30, 57], ['r', -35, 63, -27, 73], ['r', -57, 58.5, -35, 79.5], ['r', -22, 64, 22, 84]
      ],
      dirt: [['r', -24, 2, 24, 28]],
      rake: [{ r: [-24, 2, 24, 28], axis: 'x' }],
      grass: 7000, flowers: 500
    }
  },
  // Bushi: tactical officers, the mind behind the blade. A square stone fortress on dry, rocky hill country: walls
  // with tiled copings, corner and gate towers; inside, rows of houses either side of the gate road, the well pavilion,
  // the raised raked-sand training yard in the middle, the dojo on its stone terrace at the back, the library and the
  // forge (west), the strategy hall and the storehouse (east). Crimson + gold banners. From Miguel's four Bushi images.
  bushi: {
    seed: 5179, dropSeed: 27, drops: 60000, roads: false,
    hills: .95, shape: { fbm: 26, ridge: 26, wall: 120 },
    flatHalf: 84, hillStart: 92, hillFull: 200, wallStart: 260,
    palette: {
      grassA: [0.36, 0.33, 0.2], grassB: [0.5, 0.43, 0.27], wet: [0.26, 0.27, 0.15],
      dirt: [0.62, 0.5, 0.34], yard: [0.47, 0.42, 0.33], rockTint: [1.0, .97, .92], highTint: [1.0, .97, .88], peak: [0.84, 0.82, 0.78]
    },
    grass: { count: 60000, base: [0.22, 0.21, 0.09], tip: [0.72, 0.62, 0.36] },
    flowers: { count: 1200, stem: [0.18, 0.22, 0.08], petal: [0.95, 0.84, 0.4] },
    pines: { file: 'pine_1.glb', count: 420, keepOut: BUSHI_OPEN, scale: [1.4, 3.0], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 460, keepOut: BUSHI_OPEN, scale: [1.2, 4.4], body: 0.75, settle: .9, sink: .1, tint: [1.75, 1.68, 1.55], minSq: 74 }, // pale granite outcrops
    fog: { density: .0011, day: [.8, .84, .86], night: [.04, .05, .1] },
    light: { sun: 1.12, hemi: .96, tint: [1.0, .95, .84] },
    sky: { turbidity: 4, luminance: 1, rayleigh: 2.6, mieCoefficient: .004 },
    court: { texture: 'stone', court: [1.5, 1.46, 1.38], plaza: [1.32, 1.28, 1.2], path: [1.2, 1.16, 1.08] },
    village: {
      rect: [-66, -94, 66, 74], res: .9, wall: .6,
      terraces: [
        { r: [-62, -64, 62, 70], h: 1.2 },     // the fortress platform (walls stand on its edge)
        { r: [-17, -14, 17, 12], h: 2 },       // the raised sand training yard
        { r: [-27, 26, 27, 50], h: 4.4 }       // the dojo terrace
      ],
      ramps: [
        { r: [-5, -73, 5, -64], axis: 'z', from: 0, to: 1.2 },     // steps up to the gate
        { r: [-5, -17, 5, -14], axis: 'z', from: 1.2, to: 2 },     // yard steps (front)
        { r: [-5, 12, 5, 15], axis: 'z', from: 2, to: 1.2 },       // yard steps (back)
        { r: [-6, 18, 6, 26], axis: 'z', from: 1.2, to: 4.4 }      // great stairs to the dojo
      ],
      pave: [['r', -60, -62, 60, -12.9], ['r', -60, 10.9, 60, 68], ['r', -60, -13, -15.9, 11], ['r', 15.9, -13, 60, 11], ['r', -5, -92, 5, -62]], // round the sand yard
      beds: [[-55, -22, 3.6], [55, -21, 3.6], [-55.5, 24, 4.4], [55.5, 24, 4.4], [-54, 59, 3.4], [54, 59, 3.6], [-30, 60, 3.4], [30, 60, 2.6], [-14, 60, 4.4], [14, 60, 4.4], [-25, 30, 2.8], [25, 30, 2.8], [-28, -15, 2.4], [-23, -40.4, 2.6], [23, -40.4, 2.6], [-36, -40.4, 2.6], [36, -40.4, 2.6], [-21, 47, 3], [21, 47, 3]], // grass round the pines
      dirt: [['r', -15.5, -12.5, 15.5, 10.5]],
      rake: [{ ring: [0, -1, 9.5] }, { r: [-15.5, -12.5, 15.5, 10.5], axis: 'x' }],
      grass: 2400, flowers: 200
    }
  },
  // Ashigaru: the foot soldiers. A round fort on a low mound in dry grassland: a palisade of sharpened stakes, a moat
  // with rocky banks, a gate between two towers over a plank bridge; inside a dirt plaza with a covered well, the dojo
  // with its fenced training yard, the archive (scroll banner) and the strategy hall (board banner), watchtowers,
  // houses and a workshop shed under shade trees. Crimson + gold banners. From Miguel's four Ashigaru images.
  ashigaru: {
    seed: 4417, dropSeed: 23, drops: 50000, roads: false,
    hills: .55, shape: { fbm: 26, ridge: 9, wall: 60 }, // rolling dry plains, mountains far off
    flatHalf: 96, hillStart: 104, hillFull: 230, wallStart: 300,
    palette: {
      grassA: [0.4, 0.4, 0.18], grassB: [0.54, 0.5, 0.26], wet: [0.3, 0.33, 0.15],
      dirt: [0.64, 0.5, 0.33], rockTint: [0.98, 0.95, 0.9], highTint: [1.0, .97, .9], peak: [0.82, 0.8, 0.76]
    },
    grass: { count: 70000, base: [0.24, 0.24, 0.08], tip: [0.78, 0.68, 0.34] },
    flowers: { count: 1200, stem: [0.2, 0.24, 0.08], petal: [0.96, 0.82, 0.3] },
    pines: { file: 'pine_1.glb', count: 300, keepOut: ASHI5_OPEN, scale: [1.6, 3.2], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 220, keepOut: ASHI5_OPEN, scale: [.8, 2.6], body: 0.75, settle: .9, sink: .1, tint: [1.06, 1.02, .96], minSq: 100 },
    extras: [
      { file: 'tree_1.glb', count: 150, keepOut: ASHI5_OPEN, scale: [.8, 1.4], body: .5, settle: .5, sink: .15, cull: 280, maxSlope: .45, minSq: 100, road: 0, clump: { freq: .012, ox: 17, above: -.05 } }
    ],
    fog: { density: .0011, day: [.82, .84, .82], night: [.04, .05, .1] },
    light: { sun: 1.12, hemi: .96, tint: [1.0, .94, .8] },
    sky: { turbidity: 4, luminance: 1, rayleigh: 2.6, mieCoefficient: .004 },
    court: { texture: 'stone', court: [1.4, 1.36, 1.28], plaza: [1.25, 1.2, 1.1], path: [1.15, 1.1, 1.0] },
    village: {
      rect: [-94, -114, 94, 94], res: .9, wall: .6,
      terraces: [{ c: [0, 0, 70], h: 2.4, edge: 3.6 }],  // the fort's mound: a grassy bank, flat inside r 66
      digs: [{ ring: [0, 0, 72, 85], depth: 3.6, edge: 5.6 }], // the moat: a V-shaped ditch, a stream at the bottom
      pools: [{ c: [0, 0, 86], ring: [76.5, 80.5], y: -2.75 }],
      ramps: [],
      pave: [['c', 0, -6, 3.6]], // stones round the well
      dirt: [
        ['c', 0, -6, 24], [0, -66, 0, -24, 4.5], [0, 16, 0, 40, 5], ['r', -21, 15, 21, 36],       // plaza, gate road, dojo yard
        [-18, -14, -33, 10, 3], [18, -14, 33, 10, 3], [-14, -22, -36, -44, 2.6], [14, -22, 36, -44, 2.6], // to the halls and houses
        [-20, 4, -44, 34, 2.6], [20, 4, 44, 34, 2.6],
        [0, -86, 0, -114, 3.2]                                                                       // the road out, past the bridge
      ],
      grass: 9000, flowers: 400
    }
  },
  // Sherwood (being built, Dec 2026; its door is closed): a green valley split by a river. West (the giant oak's side, x > -60)
  // is deep oak wood, the outlaws'; east is the Sheriff's: open meadow, a place for the hamlet, the castle's rock with a
  // road winding up it. The plan's map: right is -x, down is +z, 1 map unit = .27 m, the great oak at (0, -36).
  // Steps 1-2 of the approved plan; the bridge, the mill, the houses and the castle come later on the places kept free.
  sherwood: {
    seed: 7219, dropSeed: 53, drops: 50000, roads: false,
    hills: .8, shape: { fbm: 30, ridge: 10, wall: 60 },
    flatHalf: 78, hillStart: 84, hillFull: 200, wallStart: 290,
    valley: { box: [-182, -98, 66, 66], soft: 62, roll: 1.3, rollFrom: -98 }, // the hills stay off the valley floor; the east meadow rolls a little
    crag: { c: [-144, -84], r: [34, 28], h: 18, road: [[-132, -10, 0], [-142, -23, 4.4], [-153, -34, 9.6], [-152, -46, 14], [-144, -57, 18], [-144, -68, 18]], roadW: 3.4 },
    river: {
      path: [[-122, -268], [-82, -218], [-50, -170], [-62, -125], [-85, -85], [-80, -36], [-65, 6], [-64, 34], [-80, 66], [-112, 110], [-130, 160], [-98, 214], [-62, 262]],
      halfW: 8, wobble: 1.6, depth: 2.5, y: -1, bank: .3, rapids: { z: [40, 54], drop: 1 },
      shallow: [.13, .25, .21], deep: [.04, .15, .16]
    },
    rockShade: { rockAbove: -60 }, // natural granite on every steep face (no dressed terrace walls here)
    palette: {
      grassA: [0.2, 0.27, 0.1], grassB: [0.32, 0.36, 0.15], wet: [0.14, 0.2, 0.085],
      dirt: [0.36, 0.29, 0.2], yard: [0.34, 0.275, 0.195], rockTint: [.96, .94, .88], highTint: [0.9, 0.95, .85], peak: [0.7, 0.74, 0.68]
    },
    grass: { count: 90000, base: [0.11, 0.16, 0.05], tip: [0.38, 0.46, 0.18] },
    flowers: { count: 2600, stem: [0.12, 0.26, 0.08], petal: [0.66, 0.5, 0.9] },
    pines: { kit: 'sher_tree_far', count: 620, scale: [1, 1.9], trunk: .8, settle: .8, sink: .2, only: (x, z) => !sherValley(x, z) },
    rocks: { kit: 'sher_rock', count: 150, scale: [.8, 2.6], body: .85, settle: .9, sink: .1, minSq: 70 },
    extras: [
      { kit: 'sher_tree', count: 78, scale: [.95, 1.5], keepOut: SHER_OPEN, crown: 1, body: .8, settle: .8, sink: .2, cull: 280, maxSlope: .5, minSq: 0, maxSq: 100, road: 0, water: 5, only: (x, z) => x > -58 && sherFree(x, z, 5) },   // the outlaws' wood
      { kit: 'sher_tree', count: 30, scale: [.8, 1.3], keepOut: SHER_OPEN, crown: 1, body: .8, settle: .8, sink: .2, maxSlope: .4, minSq: 80, road: 0, water: 7, only: (x, z) => sherValley(x, z) && x < -88 && sherFree(x, z, 5) }, // a few on the Sheriff's meadow
      { kit: 'sher_cliff', count: 60, at: h => sherCliffs(h), blockBox: [5.5, 2.4] },
      { kit: 'sher_rock', count: 80, scale: [.6, 2.1], body: .85, settle: .5, sink: .1, minSq: 40, road: 0, water: -3, maxSlope: 1.2, only: (x, z, d) => d < 2.5 }, // boulders in the river and along it
      { kit: 'sher_fern', count: 420, scale: [.8, 1.7], keepOut: SHER_YARD, body: .5, settle: .3, sink: .03, minSq: 0, road: 0, water: .6, maxSlope: .7, cull: 130, soft: true, shadow: false, clump: { freq: .045, ox: 19, above: -.02 }, only: (x, z, d) => (d < 7 && Math.abs(z) < 130) || (x > -58 && Math.max(Math.abs(x), Math.abs(z)) < 104 && sherFree(x, z, 0)) },
      { kit: 'sher_bells', count: 260, scale: [.9, 1.5], keepOut: SHER_YARD, body: .5, settle: .3, sink: .02, minSq: 0, road: 0, water: 1.5, maxSlope: .5, cull: 110, soft: true, shadow: false, clump: { freq: .035, ox: 31, above: .06 }, only: (x, z) => z > -125 && z < 80 && x > -180 && x < 80 }
    ],
    fog: { density: .0019, day: [.76, .84, .78], night: [.03, .06, .08] },
    fireflies: [[14, -22, 17, 60], [-6, 2, 16, 26], [-62, -44, 16, 26]], // [x, z, radius, how many]: the clearing, the path, the river
    golden: { sun: 2.3, color: [1, .68, .35], hemi: 1.1, hemiColor: [1, .84, .66], fog: [.93, .74, .52] }, // long golden evenings (Miguel's pick); the sun sets behind the castle
    moon: { sun: 1.1, hemi: 3.6, color: [.5, .62, .95] },
    startPitch: .1, // the walk starts looking up into the oak
    light: { sun: 1.25, hemi: 1.7, tint: [1.0, .95, .84] }, // (more sky light than elsewhere: most of the houses stand in the crown's shade)
    sky: { turbidity: 4, luminance: 1, rayleigh: 2.4, mieCoefficient: .004 },
    village: {
      rect: [-186, -128, 72, 70], res: 1.15, wall: .6, terraces: [], digs: [], ramps: [], pave: [['r', -164, -103, -124, -69], ['r', -146.8, -70, -141.2, -57]],
      dirt: [[0, 50, -.5, 6, 2.6], [-.5, 6, 1.5, -26, 2.4], ['c', 1, -27.5, 4], ['c', 15, -19, 5.4], ...SHER_TRAILS],
      grass: 11000, flowers: 700
    }
  },
  // Warrior: battle-tested frontline veterans. A square fort of sharpened stakes in open golden grassland with oak
  // trees and rocks, a dry ditch all round, a gate tower over the cobbled road, corner watchtowers; inside on bare
  // dirt: rows of tiled houses with gardens, a covered well, the fenced sand training yard (chalk lines), the great
  // dojo on its stone base, the forge with its stone chimney, the thatched storehouse, a two-storey house and a hall.
  // Green + gold banners, torches everywhere. From Miguel's four Warrior images.
  warrior: {
    seed: 6203, dropSeed: 41, drops: 50000, roads: false,
    hills: .45, shape: { fbm: 30, ridge: 5, wall: 34 }, // rolling dry plains, soft wooded hills, mountains far off
    flatHalf: 92, hillStart: 104, hillFull: 250, wallStart: 315, // (wallStart must stay under 352)
    palette: {
      grassA: [0.42, 0.38, 0.2], grassB: [0.55, 0.47, 0.27], wet: [0.3, 0.31, 0.16],
      dirt: [0.58, 0.47, 0.33], yard: [0.47, 0.4, 0.3], rockTint: [1.0, .97, .92], highTint: [1.0, .96, .88], peak: [0.82, 0.8, 0.76]
    },
    grass: { count: 70000, base: [0.26, 0.23, 0.09], tip: [0.78, 0.66, 0.38] },
    flowers: { count: 900, stem: [0.22, 0.24, 0.08], petal: [0.96, 0.84, 0.36] },
    pines: { file: 'pine_1.glb', count: 40, keepOut: WARRIOR_OPEN, scale: [1.6, 3.0], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 320, keepOut: WARRIOR_OPEN, scale: [.8, 2.6], body: 0.75, settle: .9, sink: .1, tint: [1.3, 1.24, 1.14], minSq: 82 },
    extras: [
      // crown 10.4 m at scale 1; kept off the Siege Engine's camera (12 m behind the trebuchet at (20, -92), all its turns)
      { file: 'tree_1.glb', count: 320, scale: [.8, 1.4], body: .5, settle: .5, sink: .15, cull: 300, maxSlope: .45, minSq: 84, road: 0, clump: { freq: .011, ox: 23, above: -.1 }, crown: 10.4, keepOut: [[19, -80, 6], ...WARRIOR_OPEN] }
    ],
    fog: { density: .001, day: [.82, .85, .86], night: [.04, .05, .1] },
    light: { sun: 1.14, hemi: .96, tint: [1.0, .94, .8] },
    sky: { turbidity: 4, luminance: 1, rayleigh: 2.4, mieCoefficient: .004 },
    court: { texture: 'stone', court: [1.4, 1.36, 1.28], plaza: [1.25, 1.2, 1.1], path: [1.15, 1.1, 1.0] },
    village: {
      rect: [-80, -100, 80, 84], res: .9, wall: .6,
      terraces: [{ r: [-64, -64, 64, 68], h: .5, edge: 1.2 }],       // the fort's ground, a little above the plain
      digs: [{ rr: [-73, -73, 73, 77, 7], depth: 2.6, edge: 3.4 }],   // the dry ditch outside the palisade
      ramps: [{ r: [-5, -78, 5, -64], axis: 'z', from: 0, to: .5 }],  // the causeway over the ditch to the gate
      pave: [['r', -6.5, -96, 6.5, -34], ['r', -15, -34, 15, -21.5], ['r', -4.5, 10, 4.5, 22.4], ['c', 17, -27.5, 3.4]], // road, the square before the yard, to the dojo stairs, the well
      dirt: [['r', -64, -64, 64, 68]],
      chalk: [[-7, -15.5, -7, 6.5, .22], [7, -15.5, 7, 6.5, .22]],
      grass: 5000, flowers: 300
    }
  },
  // Shogun: the commanders. A castle on a forested hilltop: battered stone walls with white plaster parapets and
  // corner turrets, the gatehouse up stone stairs; the lower court with houses, a covered well, a garden pond with an
  // arched bridge; a walled middle terrace (central and side stairs) with the raked-sand yard, the great dojo, the
  // library and the strategy hall; the top terrace with the keep, a shrine and the storehouse. Purple + gold banners.
  // From Miguel's four Shogun images.
  shogun: {
    seed: 8513, dropSeed: 37, drops: 60000, roads: false,
    hills: 1.15, shape: { fbm: 34, ridge: 22, wall: 90 }, // forested mountains all round
    flatHalf: 98, hillStart: 104, hillFull: 220, wallStart: 270,
    mesa: { drop: 30, cliff: 5, wobble: 3, fade: [170, 260],
      pieces: [{ r: [-72, -66, 72, 102], round: 20 }, { r: [-13, -104, 13, -60], round: 6 }] },
    palette: {
      grassA: [0.24, 0.32, 0.15], grassB: [0.36, 0.4, 0.2], wet: [0.17, 0.25, 0.12],
      dirt: [0.6, 0.52, 0.4], yard: [0.56, 0.5, 0.4], rockTint: [0.92, 0.92, 0.9], highTint: [0.96, 0.97, .94], peak: [0.8, 0.8, 0.8]
    },
    grass: { count: 70000, base: [0.12, 0.18, 0.06], tip: [0.5, 0.56, 0.26] },
    flowers: { count: 1400, stem: [0.12, 0.22, 0.08], petal: [0.86, 0.5, 0.78] },
    pines: { file: 'pine_1.glb', count: 560, keepOut: SHO5_OPEN, scale: [1.8, 3.6], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 300, keepOut: SHO5_OPEN, scale: [1.2, 3.6], body: 0.75, settle: .9, sink: .1, tint: [1.15, 1.13, 1.1], minSq: 80 },
    extras: [
      { file: 'pine_1.glb', count: 46, scale: [.9, 1.6], body: .3, settle: .35, sink: .15, minSq: 0, maxSq: 96, maxSlope: .3, road: 0, village: true }, // garden pines
      { file: 'cherry_blossom.glb', count: 7, scale: [.45, .65], body: .9, trunkFromMesh: true, settle: .6, sink: .2, cull: 230, minSq: 0, maxSq: 70, maxSlope: .3, road: 0, village: true, tint: [1.35, .42, .3] } // red maples in the gardens
    ],
    fog: { density: .0011, day: [.78, .84, .9], night: [.05, .05, .12] },
    light: { sun: 1.1, hemi: .98, tint: [1.0, .96, .88] },
    sky: { turbidity: 3.5, luminance: 1, rayleigh: 2.2, mieCoefficient: .004 },
    court: { texture: 'stone', court: [1.45, 1.42, 1.36], plaza: [1.3, 1.26, 1.2], path: [1.2, 1.16, 1.1] },
    village: {
      rect: [-72, -104, 72, 100], res: .9, wall: .7,
      terraces: [
        { r: [-66, -60, 66, 98], h: 3 },      // the castle court (walls on its edge): houses, the well, the pond
        { r: [-62, 4, 62, 60], h: 7.5 },      // middle terrace: yard, dojo, library, strategy hall
        { r: [-58, 66, 58, 96], h: 12.5 }     // top terrace: the keep, the shrine, the storehouse
      ],
      ramps: [
        { r: [-6, -72, 6, -60], axis: 'z', from: 0, to: 3 },       // stone stairs up to the gate
        { r: [-6, -6, 6, 4.5], axis: 'z', from: 3, to: 7.5 },      // central stairs (inner gate)
        { r: [-48, -6, -40, 4.5], axis: 'z', from: 3, to: 7.5 }, { r: [40, -6, 48, 4.5], axis: 'z', from: 3, to: 7.5 },
        { r: [-46, 52, -38, 66.5], axis: 'z', from: 7.5, to: 12.5 }, { r: [38, 52, 46, 66.5], axis: 'z', from: 7.5, to: 12.5 }
      ],
      digs: [{ c: [-42, -32, 7.4], depth: 1.6, edge: 1.4 }],  // the garden pond
      pools: [{ c: [-42, -32, 7], y: 2.5 }],
      pave: [
        ['r', -6.5, -104, 6.5, -6], ['c', 0, -32, 7.5], [-6, -32, -30, -32, 2], [6, -32, 52, -32, 2], [-6, -14, -44, -14, 2.2], [6, -14, 44, -14, 2.2], [-44, -14, -44, -6, 2.2], [44, -14, 44, -6, 2.2],
        ['r', -62, 4, 62, 9.4], ['r', -62, 31.6, 62, 60], ['r', -62, 9, -22.6, 32], ['r', 22.6, 9, 62, 32], ['r', -58, 60, 58, 96]
      ],
      dirt: [['r', -22, 10, 22, 31]],
      rake: [{ ring: [-16.5, 15.5, 4.5] }, { ring: [16.5, 15.5, 4.5] }, { r: [-22, 10, 22, 31], axis: 'x' }],
      grass: 6000, flowers: 500
    }
  },
  // Cute & Creepy (friend collection): a haunted hilltop village under a purple moon, always night, fog pooling
  // below the cliffs and drifting through the lanes: an iron gate with pumpkin pillars up wooden steps, cobbled
  // winding lanes, a giant dead tree with hanging lanterns by the well, the witch's cottage with its cauldron, the
  // library, the game hall, crooked cottages, a graveyard with a crypt (back left), the gothic manor with its scarecrow yard.
  // From Miguel's four Cute & Creepy images.
  'cute-creepy': {
    seed: 6669, dropSeed: 13, drops: 60000, roads: false,
    hour: 22.5, moon: { sun: .85, hemi: 3.4, color: [.56, .5, .82] }, // the village keeps its own night
    moonDisc: { pos: [-150, 170, 430], size: 3.2, color: [.8, .68, .98], halo: [.42, .3, .62] }, // the big purple moon behind the manor
    dawn: { fog: [.5, .31, .37], sun: 1.05, color: [1, .7, .48], hemi: 1.15, hemiColor: [.95, .78, .8] }, // the Harvest Festival's first dawn (Moon Tales 20)
    hills: 1.3, shape: { fbm: 30, ridge: 30, wall: 160,
      spires: [{ from: 120, cell: 70, chance: .4, radius: [10, 18], height: [30, 70] }] },
    flatHalf: 96, hillStart: 100, hillFull: 210, wallStart: 240,
    mesa: { drop: 34, cliff: 6, wobble: 4, fade: [170, 260],
      pieces: [{ r: [-70, -62, 70, 80], round: 26 }, { r: [-8, -98, 8, -58], round: 4 }] },
    mist: { layers: [[-30, .62], [-23, .45], [-15, .32]], color: [.4, .34, .58], glow: .1 },
    groundFog: { area: [-80, -95, 80, 85], y: [.6, 3.2], count: 420, size: [9, 20], color: [.5, .44, .68], alpha: .3 }, // fog banks drifting through the lanes
    palette: {
      grassA: [0.13, 0.12, 0.13], grassB: [0.21, 0.17, 0.2], wet: [0.1, 0.09, 0.11],
      dirt: [0.3, 0.25, 0.22], yard: [0.32, 0.26, 0.22], rockTint: [0.62, 0.58, 0.68], highTint: [0.72, 0.68, 0.8], peak: [0.6, 0.58, 0.66]
    },
    grass: { count: 60000, base: [0.06, 0.05, 0.06], tip: [0.3, 0.24, 0.26] },
    flowers: { count: 700, stem: [0.06, 0.07, 0.04], petal: [0.95, 0.42, 0.08] },
    pines: { file: 'pine_1.glb', count: 360, scale: [2.0, 3.8], trunk: 0.32, settle: .35, sink: .15, tint: [0.32, 0.3, 0.42] },
    rocks: { file: 'rock_1.glb', count: 340, scale: [1.2, 3.8], body: 0.75, settle: .9, sink: .1, tint: [0.5, 0.47, 0.56], minSq: 76 },
    fog: { density: .0034, day: [.14, .11, .21], night: [.13, .1, .2] },
    light: { sun: 1, hemi: 1 },
    sky: { turbidity: 10, luminance: .6, rayleigh: 1.4, mieCoefficient: .007 },
    court: { texture: 'stone', court: [1.05, .98, 1.1], plaza: [1.0, .94, 1.06], path: [1.05, .98, 1.1] },
    village: {
      rect: [-72, -98, 72, 82], res: .9, wall: .8,
      terraces: [
        { r: [-66, -58, 66, 76], h: 1.2 },     // the village court
        { r: [-64, 26, -38, 72], h: 2.2 },     // the graveyard (back left)
        { r: [-34, 40, 34, 74], h: 3.6 },      // the manor terrace
        { r: [34, 30, 66, 74], h: 2.6 }        // the witch's corner (back right)
      ],
      ramps: [
        { r: [-4, -70, 4, -58], axis: 'z', from: 0, to: 1.2 },      // wooden steps up to the gate
        { r: [-38.5, 28, -31, 33.5], axis: 'x', from: 2.2, to: 1.2 },  // into the graveyard
        { r: [-6, 33, 6, 40.5], axis: 'z', from: 1.2, to: 3.6 },     // up to the manor
        { r: [26, 34, 34.5, 41], axis: 'x', from: 1.2, to: 2.6 }     // up to the witch's cottage
      ],
      pave: [['r', -6, -98, 6, -56], ['r', -64, -56, 64, 11.5], ['r', -64, 11.5, -20.5, 25.5], ['r', 20.5, 11.5, 64, 40], ['r', -20.5, 32.5, 20.5, 40], ['r', -37.5, 25.5, -20.5, 40], ['r', -34, 40, 34, 74], ['r', 34, 30, 64, 74], [-31, 30.75, -40, 30.75, 2.2]],
      dirt: [['r', -20, 12, 20, 32], [-40, 30.75, -61, 30.75, 1.6], [-51, 30.75, -51, 68, 1.6]],
      grass: 5000, flowers: 400
    }
  },
  // Chumpz (friend collection: the apes): a tropical banana-bar village on a sandy shore above a turquoise lagoon:
  // boardwalk docks with piers, rowboats and sailboats, the two-storey banana bar with its stage, the bait & book
  // shop, the dice hall, colourful tin-roofed shacks, a fish smokehouse, the giant banana over the well; palms and
  // banana groves on jungle hills behind, islands out in the bay. From Miguel's four Chumpz images.
  chumpz: {
    seed: 7071, dropSeed: 17, drops: 50000, roads: false,
    hills: 1.05, shape: { fbm: 30, ridge: 24, wall: 110 }, // jungle hills, rocky peaks behind
    flatHalf: 84, hillStart: 90, hillFull: 200, wallStart: 280,
    coast: { shore: -40, headland: -64, bayHalf: 88, headWidth: 80, wobble: 9, beach: .12, cliff: .9, depth: 14, shelf: .12, islets: true },
    sea: { y: -1.6, deck: .8, waves: .1, surf: 'calm', shallow: [.13, .56, .53], mid: [.03, .38, .47], deep: [.02, .22, .38], sky: [.76, .88, .95] },
    palette: {
      grassA: [0.2, 0.36, 0.1], grassB: [0.34, 0.46, 0.16], wet: [0.14, 0.28, 0.1],
      dirt: [0.74, 0.62, 0.44], yard: [0.68, 0.58, 0.42], sand: [0.86, 0.78, 0.58], rockTint: [0.96, 0.92, 0.86], highTint: [1.0, .98, .9], peak: [0.8, 0.78, 0.74]
    },
    grass: { count: 70000, base: [0.08, 0.2, 0.05], tip: [0.46, 0.66, 0.22] },
    flowers: { count: 1800, stem: [0.1, 0.24, 0.06], petal: [0.96, 0.3, 0.42] }, // hibiscus
    pines: { kit: 'chz_palm', count: 720, scale: [.9, 1.5], trunk: 0.35, settle: .3, sink: .1 },
    rocks: { file: 'rock_1.glb', count: 260, scale: [1.0, 3.2], body: 0.75, settle: .9, sink: .1, tint: [1.05, 1.0, .92], minSq: 82 },
    extras: [
      { kit: 'chz_banana', count: 900, scale: [.9, 1.5], body: .4, settle: .3, sink: .05, cull: 220, maxSlope: .5, minSq: 86, road: 0, clump: { freq: .016, ox: 13, above: -.05 } },
      { kit: 'chz_palm', count: 60, scale: [1.0, 1.4], body: .35, settle: .3, sink: .1, minSq: 0, maxSq: 84, maxSlope: .4, road: 0, water: 1, village: true }, // palms in the village and on the beach
      { kit: 'chz_banana', count: 90, scale: [.7, 1.1], body: .4, settle: .3, sink: .05, minSq: 0, maxSq: 84, maxSlope: .4, road: 0, village: true }
    ],
    fog: { density: .0012, day: [.78, .88, .94], night: [.04, .06, .12] },
    light: { sun: 1.16, hemi: 1.0, tint: [1.0, .95, .84] },
    sky: { turbidity: 3, luminance: 1, rayleigh: 2.2, mieCoefficient: .004 },
    court: { texture: 'stone', court: [1.45, 1.38, 1.26], plaza: [1.3, 1.24, 1.12], path: [1.2, 1.14, 1.04] },
    village: {
      rect: [-74, -48, 74, 76], res: .8, wall: .8,
      terraces: [{ r: [-70, -38, 70, 72], h: .8, abs: true, edge: 1.2 }], // the sandy village ground above the shore
      digs: [{ r: [-66, -54, 66, -38.5], h: -3.4, edge: 1.2 }],            // the lagoon right up to the boardwalk
      ramps: [],
      pave: [[0, -36, 0, -14, 3.2], ['c', 0, -2, 11], [0, 9, 0, 22, 3.6], [-9, -6, -34, -16, 2.2], [9, -6, 34, -16, 2.2], [-8, 4, -36, 18, 2], [8, 4, 36, 18, 2], [0, 22, -26, 46, 1.8], [0, 22, 26, 46, 1.8]],
      dirt: [['c', 0, -2, 27], ['r', -70, -38, 70, -22], ['c', 0, 28, 20], [-20, -12, -50, 4, 7], [20, -12, 50, 4, 7], [-14, 34, -46, 48, 6], [14, 34, 46, 48, 6]],
      grass: 4000, flowers: 600
    }
  },
  // Saints of LA (friend collection): a city block in Los Angeles under the Hollywood hills, downtown towers behind.
  // Streets all round (a grid painted by the terrain shader: asphalt, yellow centre lines, crosswalks, sidewalks with
  // red curbs at the corners); the Saints' block rises in concrete terraces: street level in front (the garage with
  // lowriders, the market tent, the apartments), steps up to the court plaza (basketball court, the library, the game
  // hall), the grand stairs up to the HQ terrace (the art-deco HQ, the arena). From Miguel's four Saints images.
  'saints-la': {
    seed: 9311, dropSeed: 23, drops: 20000, roads: false,
    hills: .55, shape: { fbm: 24, ridge: 14, wall: 12 }, // the soft dry hills round the basin
    flatHalf: 252, hillStart: 258, hillFull: 348, wallStart: 296,
    palette: {
      grassA: [0.24, 0.27, 0.13], grassB: [0.33, 0.31, 0.17], wet: [0.2, 0.24, 0.12],
      dirt: [0.62, 0.56, 0.46], yard: [0.6, 0.56, 0.5], rockTint: [0.52, 0.48, 0.4], highTint: [0.86, .84, .7], peak: [0.6, 0.58, 0.46]
    },
    grass: { count: 30000, base: [0.2, 0.24, 0.08], tip: [0.62, 0.6, 0.32] },
    flowers: { count: 500, stem: [0.14, 0.26, 0.08], petal: [0.9, 0.28, 0.6] }, // bougainvillea
    pines: { file: 'pine_1.glb', count: 140, scale: [1.0, 1.8], trunk: 0.32, settle: .35, sink: .15 },
    rocks: { file: 'rock_1.glb', count: 120, scale: [1.0, 2.6], body: 0.75, settle: .9, sink: .1, tint: [1.2, 1.12, 1.0], minSq: 262 },
    extras: saintsCity(),
    fog: { density: .0009, day: [.86, .84, .78], night: [.05, .06, .12] },
    light: { sun: 1.05, hemi: .92, tint: [1.0, .93, .8] },
    sky: { turbidity: 5, luminance: 1, rayleigh: 2.0, mieCoefficient: .005 },
    court: { texture: 'stone', court: [1.45, 1.42, 1.36], plaza: [1.3, 1.26, 1.2], path: [1.2, 1.16, 1.1] },
    city: { gx: 132, gz: 144, cx: -66, cz: -52, w: 14, sw: 4, extent: 246 },
    village: {
      rect: [-59, -45, 59, 85], res: .8, wall: .7,
      terraces: [
        { r: [-55, -22, 55, 40], h: 2.0 },  // the court plaza: basketball court, the library, the game hall
        { r: [-55, 40, 55, 81], h: 4.6 }    // the HQ terrace: the art-deco HQ and the arena
      ],
      ramps: [
        { r: [-7, -31, 7, -21], axis: 'z', from: 0, to: 2.0 },  // steps up from the street
        { r: [-7, 29, 7, 41], axis: 'z', from: 2.0, to: 4.6 }   // the grand stairs to the HQ
      ],
      pave: [['r', -59, -45, 59, 85]],
      grass: 0, flowers: 0
    }
  }
};

// The courtyard village of a recipe: terrace height, cobble paving and wall test, all from the spec above.
export function makeVillageShape(V, baseAt = () => 0) {
  const [X0, Z0, X1, Z1] = V.rect, wall = V.wall;
  const rectD = (r, x, z) => { const dx = Math.max(r[0] - x, x - r[2]), dz = Math.max(r[1] - z, z - r[3]); return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz); };
  const inside = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
  // signed distance to a terrace / dig (negative inside): r = rectangle, c = [x, z, radius] disc, ring = [x, z, r0, r1]
  // rr = [x0, z0, x1, z1, w]: a square ring w wide just inside the rectangle (a ditch round a square fort)
  const shapeD = (t, x, z) => t.c ? Math.hypot(x - t.c[0], z - t.c[1]) - t.c[2]
    : t.ring ? (rho => Math.max(t.ring[2] - rho, rho - t.ring[3]))(Math.hypot(x - t.ring[0], z - t.ring[1]))
    : t.rr ? Math.max(rectD(t.rr.slice(0, 4), x, z), -rectD([t.rr[0] + t.rr[4], t.rr[1] + t.rr[4], t.rr[2] - t.rr[4], t.rr[3] - t.rr[4]], x, z)) : rectD(t.r, x, z);
  // final height over a base ground b: terraces rise h above it ('abs' terraces: to height h, e.g. a quay over a
  // beach), ramps climb from the base; the base stays wherever it is already higher
  const apply = (x, z, b) => {
    if (!inside(x, z)) return b;
    let y = b;
    for (const t of V.terraces) { const d = shapeD(t, x, z); if (d < 0) { const w = smooth(0, t.edge ?? wall, -d); y = Math.max(y, t.abs ? b + (t.h - b) * w : b + t.h * w); } }
    for (const t of V.digs || []) { const d = shapeD(t, x, z); if (d >= 0) continue; if (t.depth != null) y -= t.depth * smooth(0, t.edge ?? wall, -d); else y = Math.min(y, b + (Math.min(b, t.h) - b) * smooth(0, t.edge ?? wall, -d)); } // dredged harbour; depth: a pond dug into a terrace
    for (const R of V.ramps) {
      const r = R.r, a = R.axis === 'x' ? 0 : 1, lo = r[a], hi = r[a + 2], u = a ? z : x, v = a ? x : z, vlo = r[1 - a], vhi = r[3 - a];
      // a wall-width before its start the ramp holds its start height: the terrace it leaves falls off over that width
      // at its edge, and that dip read as a wall (blocked stairs up to the dojos)
      if (u < lo - wall || u > hi + wall || v < vlo - .3 || v > vhi + .3) continue;
      const t = Math.max(0, Math.min(1, (u - lo) / (hi - lo))), side = smooth(0, .3, Math.min(v - vlo + .3, vhi + .3 - v));
      y = Math.max(y, b + (R.from + (R.to - R.from) * t) * side);
    }
    return y;
  };
  const h = (x, z) => apply(x, z, baseAt(x, z));
  const segD = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)); return Math.hypot(x - ax - t * vx, z - az - t * vz); };
  const pave = (x, z) => {
    let p = 0;
    for (const q of V.pave) {
      let d;
      if (q[0] === 'c') d = Math.hypot(x - q[1], z - q[2]) - q[3];
      else if (q[0] === 'r') d = rectD(q.slice(1), x, z);
      else d = segD(x, z, q[0], q[1], q[2], q[3]) - q[4];
      p = Math.max(p, 1 - smooth(-.4, .6, d));
    }
    for (const b of V.beds || []) p *= smooth(-.5, .5, Math.hypot(x - b[0], z - b[1]) - b[2]); // round garden beds cut out of the paving
    return p;
  };
  // steep stone faces (terrace walls, ramp sides) are not walkable
  const isWall = (x, z) => { if (!inside(x, z)) return false; const e = .35, y = h(x, z); return Math.max(Math.abs(h(x + e, z) - y), Math.abs(h(x - e, z) - y), Math.abs(h(x, z + e) - y), Math.abs(h(x, z - e) - y)) / e > 1.1; };
  const dirt = (x, z) => {
    let p = 0;
    for (const q of V.dirt || []) { const d = q[0] === 'c' ? Math.hypot(x - q[1], z - q[2]) - q[3] : q[0] === 'r' ? rectD(q.slice(1), x, z) : segD(x, z, q[0], q[1], q[2], q[3]) - q[4]; p = Math.max(p, 1 - smooth(-.4, .6, d)); }
    return p;
  };
  return { rect: V.rect, inside, apply, h, pave, dirt, isWall };
}

// ── seeded noise ─────────────────────────────────────────
function makeNoise(seed) {
  const perm = new Uint8Array(512);
  let s = seed; const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y) => { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v) * .5; };
  function perlin(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
    return (1 - v) * ((1 - u) * grad(perm[a], x, y) + u * grad(perm[b], x - 1, y)) + v * ((1 - u) * grad(perm[a + 1], x, y - 1) + u * grad(perm[b + 1], x - 1, y - 1));
  }
  const fbm = (x, y, o = 5) => { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * perlin(x * f, y * f); f *= 2.03; a *= .5; } return s; };
  const ridged = (x, y, o = 5) => { let s = 0, a = .5, f = 1, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(perlin(x * f + 17, y * f - 9)); n *= n * w; w = Math.min(1, n * 2); s += a * n; f *= 2.1; a *= .5; } return s; };
  return { perlin, fbm, ridged };
}
// scattered models with a phone copy in /assets/buildings/lite/ (the same meshes, smaller pictures: tools/lite-glb.py)
const LITE_FILES = new Set(['pine_1.glb', 'cherry_blossom.glb']);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = seed => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export const SIZE = 700, N = 513, CELL = SIZE / (N - 1), SUBDIV = 256;

export function makeBaseHeight(recipe) {
  const { fbm, ridged } = makeNoise(recipe.seed), cap = makeCoastCap(recipe);
  return (x, z) => {
    const r = Math.hypot(x, z), s = Math.max(Math.abs(x), Math.abs(z));
    const wx = x + 45 * fbm(x * .004 + 5.2, z * .004 + 1.3, 3), wz = z + 45 * fbm(x * .004 - 3.7, z * .004 + 8.1, 3);
    const sh = recipe.shape || {}, hills = ((fbm(wx * .0075, wz * .0075) * (sh.fbm ?? 30) + ridged(wx * .011, wz * .011) * (sh.ridge ?? 16)) + 5) * recipe.hills;
    const ring = smooth(recipe.hillStart, recipe.hillFull, s);
    const wall = smooth(recipe.wallStart, 352, s) * (30 + ridged(wx * .0055 + 3, wz * .0055) * (sh.wall ?? 70));
    const far = smooth(360, 1300, r) * (40 + ridged(x * .0022, z * .0022) * 260);
    let base = Math.max(0, hills) * ring + wall + far;
    if (sh.spires) for (const sp of sh.spires) base += spireHeight(sp, x, z, s, recipe.seed);
    return cap ? Math.min(base, cap(x, z)) : base;
  };
}

// Coast (recipe.coast + recipe.sea): south of a wavy shoreline the land is capped down into a sea bed. Near the shore
// the cap rises gently (beach) in the bay and steeply (cliffs) on the headlands; out at sea a few rocky islets.
export function makeCoastCap(recipe) {
  const C = recipe.coast, seaY = recipe.sea?.y ?? -3; if (!C) return null;
  const { fbm, ridged } = makeNoise(recipe.seed + 101);
  return (x, z) => {
    const ax = Math.abs(x), zz = C.north ? -z : z; // north: the water lies to the north (a lake behind the village)
    const shore = C.shore + C.headland * smooth(C.bayHalf, C.bayHalf + C.headWidth, ax) + C.wobble * fbm(x * .012 + 3, 7.7, 3);
    const d = shore - zz; // > 0: out to sea
    const slope = C.beach + (C.cliff - C.beach) * smooth(C.bayHalf - 10, C.bayHalf + 30, ax) * (.6 + .8 * fbm(x * .02, z * .02 + 5, 2));
    let y = d <= 0 ? seaY + slope * -d : seaY - Math.min(C.depth, 1.2 + d * C.shelf);
    if (C.islets && d > 110) { // rocky islets standing out of the sea, well out past the harbour
      const r = ridged(x * .011 + 9, z * .011 - 4, 3), m = smooth(.74, .9, r + .2 * fbm(x * .04, z * .04, 2)) * smooth(110, 170, d);
      y = Math.max(y, y + Math.sqrt(m) * (C.depth + 5 + 9 * r));
    }
    return y;
  };
}

// Mesa (recipe.mesa): the ground stays up inside the pieces (rounded rects { r, round } and circles { c: [x, z, r] }) and
// (a negative drop makes a basin instead: the ground rises in cliffs all round the pieces, a village in a canyon)
// falls away in a cliff outside them, `drop` metres down into a ravine; the drop fades out again towards the peaks.
// dist(x, z): metres outside the nearest piece (negative inside); cut(x, z): how far the ground is lowered there.
export function makeMesa(recipe) {
  const M = recipe.mesa; if (!M) return null;
  const { fbm, ridged } = makeNoise(recipe.seed + 303);
  const pieceD = (p, x, z) => {
    if (p.c) return Math.hypot(x - p.c[0], z - p.c[1]) - p.c[2];
    const rr = p.round || 0, [x0, z0, x1, z1] = p.r, dx = Math.max(x0 + rr - x, x - x1 + rr, 0), dz = Math.max(z0 + rr - z, z - z1 + rr, 0);
    const out = Math.hypot(dx, dz) - rr;
    return dx > 0 || dz > 0 ? out : Math.max(x0 - x, x - x1, z0 - z, z - z1);
  };
  const dist = (x, z) => { let d = Infinity; for (const p of M.pieces) d = Math.min(d, pieceD(p, x, z)); return d + (M.wobble || 0) * fbm(x * .035 + 7, z * .035 - 3, 3); };
  const cut = (x, z) => {
    let d = dist(x, z); if (d <= 0) return 0;
    d += smooth(0, 4, d) * (M.bulge ?? 7) * fbm(x * .045 + 11, z * .045 - 2, 3); if (d <= 0) return 0; // the face bulges and recedes below the lip
    // the face: steep in places, slanting rock in others, broken by a few ledges (where pines can stand)
    const w = M.cliff * (.5 + 3.4 * Math.max(0, fbm(x * .016 + 1, z * .016 - 6, 2) + .3)), p = smooth(0, w, d), q = p * 4, ledge = (Math.floor(q) + smooth(.55, 1, q - Math.floor(q))) / 4;
    const face = (p + (ledge - p) * smooth(-.1, .3, fbm(x * .03 - 4, z * .03 + 2, 2))) * (1 - smooth(M.fade[0], M.fade[1], d));
    return face * (M.drop - 7 * ridged(x * .05, z * .05, 3) * (1 - smooth(w, w + 30, d)));
  };
  return { dist, cut };
}

// Karst stone pillars (steep sides, rounded tops), one per jittered grid cell, fading in from `from` metres out.
function spireHeight(sp, x, z, s, seed) {
  const fade = smooth(sp.from, sp.from + sp.cell, s); if (fade <= 0) return 0;
  const hsh = (a, b, k) => { let h = (a * 374761393 + b * 668265263 + (seed + k) * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const ci = Math.floor(x / sp.cell), cj = Math.floor(z / sp.cell); let best = 0;
  for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) {
    if (hsh(a, b, 7) > sp.chance) continue;
    const cx = (a + .2 + .6 * hsh(a, b, 1)) * sp.cell, cz = (b + .2 + .6 * hsh(a, b, 2)) * sp.cell;
    const r = sp.radius[0] + (sp.radius[1] - sp.radius[0]) * hsh(a, b, 3), ht = sp.height[0] + (sp.height[1] - sp.height[0]) * hsh(a, b, 4);
    const ang = Math.atan2(z - cz, x - cx), wob = 1 + .18 * Math.sin(3 * ang + 6 * hsh(a, b, 5)) + .1 * Math.sin(5 * ang + 6 * hsh(a, b, 6));
    const d = Math.hypot(x - cx, z - cz) / (r * wob); if (d >= 1) continue;
    const v = ht * (1 - smooth(.62, 1, d)) * (1 - .18 * d * d);
    if (v > best) best = v;
  }
  return best * fade;
}

// A valley's river (recipe.river): a smooth line through its points, its level (flat but for the rapids), and for every map
// cell the distance to its middle and the level there. Worked out from the recipe alone, so the ground is cut the same way
// wherever it is made. halfW is the water's half width at its level; the bed is a soft bowl, the banks rise gently.
export function makeRiver(recipe) {
  const W = recipe.river; if (!W) return null;
  const { fbm } = makeNoise(recipe.seed + 404), pts = trail(W.path, 0).flatMap(([a, b, c, d]) => { const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b))); return Array.from({ length: n }, (_, k) => ({ x: a + (c - a) * k / n, z: b + (d - b) * k / n, kind: 'river' })); });
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l;
    p.w = W.y - (W.rapids ? W.rapids.drop * smooth(W.rapids.z[0], W.rapids.z[1], p.z) : 0);
  });
  const reach = 46, near = new Float32Array(N * N).fill(1e9), lev = new Float32Array(N * N), dist = new Float32Array(N * N).fill(255), wet = new Float32Array(N * N);
  for (const p of pts) {
    const i0 = Math.max(0, Math.ceil((p.x - reach + SIZE / 2) / CELL)), i1 = Math.min(N - 1, Math.floor((p.x + reach + SIZE / 2) / CELL)), j0 = Math.max(0, Math.ceil((p.z - reach + SIZE / 2) / CELL)), j1 = Math.min(N - 1, Math.floor((p.z + reach + SIZE / 2) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, d = Math.hypot(i * CELL - SIZE / 2 - p.x, j * CELL - SIZE / 2 - p.z); if (d < near[k]) { near[k] = d; lev[k] = p.w; } }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (near[k] > reach) continue; const d = near[k] - W.halfW + W.wobble * 2 * fbm((i * CELL) * .05, (j * CELL) * .05, 2); dist[k] = d; wet[k] = 1 - smooth(-1, 5, d); }
  const cut = H => { for (let k = 0; k < H.length; k++) { const e = dist[k]; if (e === 255) continue; H[k] = Math.min(H[k], e > 0 ? lev[k] + e * W.bank + e * e * .02 : lev[k] - W.depth * smooth(0, W.halfW * .72, -e)); } };
  return { river: true, pts, halfW: W.halfW, wet, dist, lev, cut };
}
// The rock a castle stands on (recipe.crag): a flat grassy top, broken cliffs with ledges, and a road climbing its side.
function makeCrag(recipe) {
  const C = recipe.crag, { fbm } = makeNoise(recipe.seed + 505), road = trail(C.road.map(p => [p[0], p[1]]), 0), n = road.length;
  let len = 0; const at = [0], key = [0]; road.forEach(q => at.push(len += Math.hypot(q[2] - q[0], q[3] - q[1])));
  C.road.forEach((p, i) => { if (!i) return; let best = 0, bd = 1e9; road.forEach((q, k) => { const d = Math.hypot(q[2] - p[0], q[3] - p[1]); if (d < bd) { bd = d; best = at[k + 1]; } }); key.push(best); });
  const hAt = s => { let i = 1; while (i < key.length - 1 && s > key[i]) i++; const t = Math.max(0, Math.min(1, (s - key[i - 1]) / (key[i] - key[i - 1] || 1))); return C.road[i - 1][2] + (C.road[i][2] - C.road[i - 1][2]) * t; };
  return (x, z, y) => {
    const dx = (x - C.c[0]) / C.r[0], dz = (z - C.c[1]) / C.r[1], q = Math.hypot(dx, dz); if (q > 2.6) return y;
    const e = (q - 1) * (C.r[0] + C.r[1]) / 2 + 9 * fbm(x * .045 + 3, z * .045 - 7, 3), w = 5 + 7 * Math.max(0, fbm(x * .03 - 5, z * .03 + 9, 2) + .25);
    const p = smooth(0, w, e), l = p * 3, ledge = (Math.floor(l) + smooth(.5, 1, l - Math.floor(l))) / 3, face = p + (ledge - p) * .8;
    y = Math.max(y, y + (C.h - y) * (1 - face) + (e > 0 && p < 1 ? 1.6 * fbm(x * .16, z * .16, 2) * (1 - p) : 0));
    let bd = 1e9, s = 0;
    for (let i = 0; i < n; i++) { const r = road[i], vx = r[2] - r[0], vz = r[3] - r[1], t = Math.max(0, Math.min(1, ((x - r[0]) * vx + (z - r[1]) * vz) / (vx * vx + vz * vz || 1))), d = Math.hypot(x - r[0] - t * vx, z - r[1] - t * vz); if (d < bd) { bd = d; s = at[i] + t * (at[i + 1] - at[i]); } }
    if (bd > 30) return y;
    const h = hAt(s), o = Math.max(0, bd - C.roadW); return Math.max(Math.min(y, h + o * 1.9), h - o * .9 - o * o * .03);
  };
}

// Heightmap with droplet erosion; roads along the two axes follow a smoothed copy of the land; courtyard flat.
// The heightmap in two parts. heightmapBase: the seeded noise, the water erosion, terraces, roads, coast and mesa, i.e. the
// ground before the village is built into it, which is the slow part (tens of thousands of eroding drops). It is pre-built
// per village into assets/terrain/<village>.bin (tools/bake-terrain.mjs) and loaded by loadHeightmapBase; buildHeightmap
// then does the rest (the village's terraces and paving, the river) exactly as before, so a village from its file is the
// same to the bit as one worked out here.
export function heightmapBase(recipe) {
  const baseHeight = makeBaseHeight(recipe);
  const H = new Float32Array(N * N), flow = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = baseHeight(i * CELL - SIZE / 2, j * CELL - SIZE / 2);
  const R = 2, brush = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dy); if (d <= R) brush.push([dx, dy, 1 - d / (R + .5)]); }
  const bsum = brush.reduce((s, b) => s + b[2], 0); brush.forEach(b => b[2] /= bsum);
  const rnd = rng(recipe.dropSeed);
  const hAt = (x, y) => { const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i; return { h: H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + N] * (1 - u) * v + H[k + N + 1] * u * v, gx: (H[k + 1] - H[k]) * (1 - v) + (H[k + N + 1] - H[k + N]) * v, gy: (H[k + N] - H[k]) * (1 - u) + (H[k + N + 1] - H[k + 1]) * u }; };
  for (let n = 0; n < recipe.drops; n++) {
    let x = rnd() * (N - 3) + 1, y = rnd() * (N - 3) + 1, dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let step = 0; step < 40; step++) {
      const i = x | 0, j = y | 0; if (i < 2 || j < 2 || i > N - 3 || j > N - 3) break;
      const u = x - i, v = y - j, s = hAt(x, y);
      dx = dx * .05 - s.gx * .95; dy = dy * .05 - s.gy * .95; const len = Math.hypot(dx, dy); if (len < 1e-6) break; dx /= len; dy /= len;
      const nx = x + dx, ny = y + dy; if (nx < 2 || ny < 2 || nx > N - 3 || ny > N - 3) break;
      const dh = hAt(nx, ny).h - s.h, cap = Math.max(-dh, .01) * speed * water * 4;
      flow[j * N + i] += water;
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .3; sed -= dep; const k = j * N + i;
        H[k] += dep * (1 - u) * (1 - v); H[k + 1] += dep * u * (1 - v); H[k + N] += dep * (1 - u) * v; H[k + N + 1] += dep * u * v;
      } else { const er = Math.min((cap - sed) * .3, -dh); for (const [bx, by, w] of brush) { const k = (j + by) * N + i + bx; const take = Math.min(H[k], er * w); H[k] -= take; sed += take; } }
      speed = Math.sqrt(Math.max(0, speed * speed + dh * -4)); water *= .99; x = nx; y = ny;
    }
  }
  const blur = (src, rad) => {
    const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
    for (let j = 0; j < N; j++) { let acc = 0, cnt = 0; for (let i = -rad; i < N + rad; i++) { if (i + rad < N) { acc += src[j * N + i + rad]; cnt++; } if (i - rad - 1 >= 0) { acc -= src[j * N + i - rad - 1]; cnt--; } if (i >= 0 && i < N) tmp[j * N + i] = acc / cnt; } }
    for (let i = 0; i < N; i++) { let acc = 0, cnt = 0; for (let j = -rad; j < N + rad; j++) { if (j + rad < N) { acc += tmp[(j + rad) * N + i]; cnt++; } if (j - rad - 1 >= 0) { acc -= tmp[(j - rad - 1) * N + i]; cnt--; } if (j >= 0 && j < N) out[j * N + i] = acc / cnt; } }
    return out;
  };
  // rice-paddy style terraces: the hills step up in flat shelves with short steep (stone-painted) risers
  if (recipe.terraces) {
    const T = recipe.terraces;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, sq = Math.max(Math.abs(x), Math.abs(z)), k = j * N + i;
      const w = smooth(T.from, T.from + 12, sq) * (1 - smooth(T.to - 25, T.to, sq)); if (w <= 0) continue;
      const q = H[k] / T.step, fl = Math.floor(q), tq = (fl + smooth(T.sharp, 1, q - fl)) * T.step;
      H[k] = H[k] * (1 - w) + tq * w;
    }
  }
  const soft = blur(blur(H, 9), 9);
  const path = new Uint8Array(N * N);
  const f0 = recipe.flatHalf;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, s = Math.max(Math.abs(x), Math.abs(z)), k = j * N + i;
    const road = recipe.roads === false ? 1e9 : Math.min(Math.abs(x), Math.abs(z));
    if (s > f0 - 8) { const w = 1 - smooth(4, 16, road); if (w > 0) H[k] = H[k] * (1 - w) + soft[k] * w; path[k] = Math.round((1 - smooth(3, 6.5, road)) * 255); }
    H[k] *= smooth(f0, f0 + 16, s);
  }
  // courtyard village: terraces raised out of the flat courtyard, cobble wherever the spec paves
  const coast = makeCoastCap(recipe);
  if (coast) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = Math.min(H[k], coast(i * CELL - SIZE / 2, j * CELL - SIZE / 2)); }
  const mesa = makeMesa(recipe);
  if (mesa) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] -= mesa.cut(i * CELL - SIZE / 2, j * CELL - SIZE / 2); }
  // a valley floor, a castle's rock and a river (Sherwood)
  if (recipe.valley) {
    const V = recipe.valley, [x0, z0, x1, z1] = V.box, { fbm } = makeNoise(recipe.seed + 606);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, k = j * N + i, m = smooth(0, V.soft, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
      if (m < 1) H[k] = H[k] * m + (1 - m) * V.roll * Math.max(0, fbm(x * .022, z * .022, 2) + .25) * smooth(0, 24, V.rollFrom - x);
    }
  }
  if (recipe.crag) { const crag = makeCrag(recipe); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = crag(i * CELL - SIZE / 2, j * CELL - SIZE / 2, H[k]); } }
  const river = makeRiver(recipe);
  if (river) { river.cut(H); for (let k = 0; k < path.length; k++) { const d = river.dist[k]; if (d < 1.6) path[k] = Math.max(path[k], Math.round(215 * (1 - smooth(.2, 1.6, d)))); } } // gravel at the water
  return { H, flow, path };
}
// where water runs, as the ground mask's red channel (0-255, before the river's wet banks are added): the drops' flow on a
// log scale against the most-run cell; null if no water ran anywhere (the mask stays 0 then, as it always did)
export function flowToR(flow) {
  let fmax = 0; for (let k = 0; k < flow.length; k++) fmax = Math.max(fmax, Math.log1p(flow[k]));
  if (!(fmax > 0)) return null;
  const r = new Uint8Array(flow.length);
  for (let k = 0; k < flow.length; k++) r[k] = Math.round(255 * Math.min(1, Math.log1p(flow[k]) / (fmax * .7)));
  return r;
}
export function buildHeightmap(recipe, base) {
  base = base || heightmapBase(recipe);
  const { H, path } = base, flowR = base.flowR !== undefined ? base.flowR : flowToR(base.flow), baseHeight = makeBaseHeight(recipe), f0 = recipe.flatHalf;
  let pave = null; const Hb = new Float32Array(H); // ground before the village is built into it
  if (recipe.village) {
    const V = makeVillageShape(recipe.village); pave = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, k = j * N + i;
      if (Math.max(Math.abs(x), Math.abs(z)) > f0 + 4 && !V.inside(x, z)) continue; // (a village may reach past the flat square)
      if (V.inside(x, z)) H[k] = V.apply(x, z, H[k]);
      pave[k] = Math.round(255 * V.pave(x, z));
      const dt = V.dirt(x, z); if (dt > 0) path[k] = Math.max(path[k], Math.round(230 * dt));
    }
  }
  const water = recipe.water ? carveWater(H, recipe.water) : makeRiver(recipe);
  // a terrace raised out of the hills (recipe.terrace: { r, h, front, side, back }): level at h inside r, a drop at its
  // front (-z, behind the kit's retaining wall), banks at its sides; whatever already stands higher stays. After the
  // river, so the scattered decor keeps its places (it stands on the new ground)
  if (recipe.terrace) {
    const { r: [x0, z0, x1, z1], h, front, side, back } = recipe.terrace, a0 = Math.max(0, ((x0 - side + SIZE / 2) / CELL) | 0), a1 = Math.min(N - 1, Math.ceil((x1 + side + SIZE / 2) / CELL));
    for (let j = 0; j < N; j++) for (let i = a0; i <= a1; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, ox = Math.max(0, x0 - x, x - x1) / side, oz = z < z0 ? (z0 - z) / (ox > 0 ? 10.5 : front) : z > z1 ? (z - z1) / back : 0, d = Math.hypot(ox, oz);
      if (d >= 1) continue; const k = j * N + i; if (H[k] < h) H[k] += (h - H[k]) * (1 - smooth(0, 1, d));
    }
  }
  return { H, Hb, flowR, path, pave, baseHeight, water };
}

// ── River + waterfall ─────────────────────────────────────
// The stream follows a smooth curve through the control points. Water levels: a calm upper stream at the lip, a fall
// straight down into the plunge pool, then a level that only ever goes down (never above the ground beside it) to the
// pond. The ground is cut to a river bed with soft banks; around the pool the banks are steep (a small cliff bowl).
const hBil = (H, x, z) => {
  const fx = Math.min(N - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), fz = Math.min(N - 1.001, Math.max(0, (z + SIZE / 2) / CELL));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i;
  return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + N] * (1 - u) * v + H[k + N + 1] * u * v;
};
function carveWater(H, W) {
  const P = W.path, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const pts = [], ctrlAt = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(2, Math.ceil(len));
    ctrlAt[i] = pts.length;
    for (let k = 0; k < n; k++) { const t = k / n; pts.push({ x: cr(a[0], b[0], c[0], d[0], t), z: cr(a[1], b[1], c[1], d[1], t) }); }
  }
  ctrlAt[P.length - 1] = pts.length; pts.push({ x: P[P.length - 1][0], z: P[P.length - 1][1] });
  let acc = 0; pts.forEach((p, i) => { if (i) acc += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = acc; });
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l; });
  const cross = p => { let m = Infinity; for (let o = -(W.halfW + 2); o <= W.halfW + 2; o += 1) m = Math.min(m, hBil(H, p.x - p.dz * o, p.z + p.dx * o)); return m; };
  const iLip = ctrlAt[W.lip], iPool = ctrlAt[W.pool], last = pts.length - 1;
  const pool = { x: pts[iPool].x, z: pts[iPool].z, r: W.poolR }, pond = { x: pts[last].x, z: pts[last].z, r: W.pondR };
  let wTop = Infinity; for (let i = 0; i <= iLip; i++) wTop = Math.min(wTop, cross(pts[i]) - 1);
  // the pool sits below all the ground its surface covers
  let wPool = Infinity; for (let a = 0; a < 6.28; a += .3) for (let r = 0; r <= W.poolR * 1.3 + 1.4; r += 1.5) wPool = Math.min(wPool, hBil(H, pool.x + Math.cos(a) * r, pool.z + Math.sin(a) * r) - .4);
  const fallLen = Math.max(3, Math.hypot(pts[iLip].x - pool.x, pts[iLip].z - pool.z) - W.poolR * 1.1);
  for (let i = 0; i <= last; i++) {
    const p = pts[i];
    if (i <= iLip) { p.w = wTop; p.kind = 'stream'; }
    else if (i < iPool && p.s - pts[iLip].s < fallLen) { p.w = wTop + (wPool - wTop) * (p.s - pts[iLip].s) / fallLen; p.kind = 'fall'; }
    else if (i < iPool) { p.w = wPool; p.kind = 'fall'; p.inPool = true; }
    else { p.w = i === iPool ? wPool : Math.min(pts[i - 1].w - .015, cross(p) - .7); p.kind = 'river'; }
  }
  // the pond sits below all the ground its water covers outside its shoreline (Nov 3: on the Hub pond's low south-west side
  // the ground was a metre under the water, so the water hung over it); the river's last stretch runs down to it
  const shoreAt = (c, a, seed) => c.r * (1 + .22 * Math.sin(3 * a + seed) + .12 * Math.sin(5 * a + seed * 2.3) + .06 * Math.sin(9 * a + seed * .7));
  let wRim = Infinity;
  for (let a = 0; a < 6.283; a += .05) for (let d = shoreAt(pond, a, 4.1); d <= pond.r * 1.45 + 1.4; d += .5) wRim = Math.min(wRim, hBil(H, pond.x + Math.cos(a) * d, pond.z + Math.sin(a) * d) - .3);
  const drop = pts[last].w - wRim, run = Math.max(30, drop / .04);
  if (drop > 0) for (let i = iPool + 1; i <= last; i++) pts[i].w -= drop * (1 - smooth(0, run, pts[last].s - pts[i].s));
  pool.w = wPool; pond.w = pts[last].w;
  const wet = new Float32Array(N * N), dist = new Float32Array(N * N).fill(255);
  let G = H, marking = true; // (the array cut, and whether the wet mask is marked: see Hdecor below)
  const cut = (k, target) => { if (target < G[k]) G[k] = target; };
  const bank = (d, w, halfW, depth, slope) => w + .25 - (depth + .25) * (1 - smooth(halfW * .4, halfW + 1.2, d)) + Math.max(0, d - (halfW + 1.2)) * slope;
  // the river comes down to the pond's own level where it meets the pond's shoreline (Nov 3, Miguel's shots: once the
  // pond was lowered to its rim, the river still came down to it only at the pond's middle, so its last 30 m hung up
  // to 3.7 m over the pond's bowl and over its water): from the shoreline back up the river its level rises at most
  // .15 a metre (gentler than the banks, so nothing below cuts them), never above where it was (a river that already
  // meets its pond at its level, e.g. Samurai's, stays as it was)
  let iShore = -1, wOld = null;
  for (let i = iPool + 1; i <= last && iShore < 0; i++) { const p = pts[i]; if (Math.hypot(p.x - pond.x, p.z - pond.z) < shoreAt(pond, Math.atan2(p.z - pond.z, p.x - pond.x), 4.1)) iShore = i; }
  if (iShore > 0 && pts[iShore].w - pond.w > .5) {
    wOld = pts.map(p => p.w);
    for (let i = iShore; i < last; i++) pts[i].w = pond.w + .05;
    for (let i = iShore - 1; i > iPool; i--) { const w = pts[i + 1].w + .15 * (pts[i + 1].s - pts[i].s); if (w >= pts[i].w) break; pts[i].w = w; }
  } else iShore = -1;
  const visit = (cx, cz, R, fn) => {
    const i0 = Math.max(0, Math.floor((cx - R + SIZE / 2) / CELL)), i1 = Math.min(N - 1, Math.ceil((cx + R + SIZE / 2) / CELL));
    const j0 = Math.max(0, Math.floor((cz - R + SIZE / 2) / CELL)), j1 = Math.min(N - 1, Math.ceil((cz + R + SIZE / 2) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * CELL - SIZE / 2 - cx, j * CELL - SIZE / 2 - cz); if (d <= R) fn(j * N + i, d); }
  };
  const mark = (k, d, edge) => { if (!marking) return; if (d < dist[k]) dist[k] = d; const wv = 1 - smooth(edge, edge + 5, d); if (wv > wet[k]) wet[k] = wv; };
  const bankW = 12, lipP = pts[iLip];
  // cells behind the lip line (within 40 m of it) belong to the upper stream; nothing below may cut them
  const aboveLip = k => { const x = (k % N) * CELL - SIZE / 2 - lipP.x, z = ((k / N) | 0) * CELL - SIZE / 2 - lipP.z; return x * x + z * z < 1600 && x * lipP.dx + z * lipP.dz < .4; };
  // pool and pond: irregular shorelines (radius wobbles with the angle)
  const shore = (c, k, seed, amp = 1) => { const i = k % N, j = (k / N) | 0, a = Math.atan2(j * CELL - SIZE / 2 - c.z, i * CELL - SIZE / 2 - c.x); return c.r * (1 + amp * (.22 * Math.sin(3 * a + seed) + .12 * Math.sin(5 * a + seed * 2.3) + .06 * Math.sin(9 * a + seed * .7))); };
  // plunge pool: a near-vertical rock bowl
  // steep only on the fall side; open and gentle downstream so the fall can be seen
  const upX = (lipP.x - pool.x) / Math.hypot(lipP.x - pool.x, lipP.z - pool.z), upZ = (lipP.z - pool.z) / Math.hypot(lipP.x - pool.x, lipP.z - pool.z);
  const carveAll = () => {
    for (const p of pts) {
      const steep = p.kind !== 'river' ? 2.2 : .6;
      visit(p.x, p.z, W.halfW + 1.2 + bankW, (k, d) => {
        if (p.kind !== 'stream' && aboveLip(k)) return; // only the upper stream shapes the ground behind the lip: a cliff
        cut(k, bank(d, p.w, W.halfW, p.inPool ? 0 : p.kind === 'fall' ? 1.8 : W.depth, steep)); mark(k, d - W.halfW, 0);
      });
    }
    visit(pool.x, pool.z, pool.r * 1.3 + 1.5 + 22, (k, d) => {
      if (aboveLip(k)) return;
      const x = (k % N) * CELL - SIZE / 2 - pool.x, z = ((k / N) | 0) * CELL - SIZE / 2 - pool.z, c = d > .01 ? (x * upX + z * upZ) / d : 1;
      const r = shore(pool, k, 1.3, .5); cut(k, bank(d, pool.w, r, W.depth + .5, .45 + 4.5 * smooth(-.1, .6, c))); mark(k, d - r, 0);
    });
    visit(pond.x, pond.z, pond.r * 1.45 + 1.5 + 16, (k, d) => { const r = shore(pond, k, 4.1); cut(k, bank(d, pond.w, r, W.depth + .6, .45)); mark(k, d - r, 0); });
  };
  // the ground as it was before the river's run-down, for the scattered trees, rocks and grass to decide where they go
  // (they come one after another from one random sequence, so one choice changed near the river moved every tree in
  // the Hub): they stay where they were, standing on the ground as it is
  let Hdecor = null;
  if (wOld) {
    const wNew = pts.map(p => p.w); pts.forEach((p, i) => { p.w = wOld[i]; });
    Hdecor = new Float32Array(H); G = Hdecor; marking = false; carveAll();
    pts.forEach((p, i) => { p.w = wNew[i]; }); G = H; marking = true;
  }
  carveAll();
  return { pts, iLip, iPool, iShore, pool, pond, halfW: W.halfW, wet, dist, Hdecor };
}

// Height read from a CreateGround-style vertex grid, triangle by triangle (exactly what is drawn).
export function makeGridSampler(pos, n, size) {
  const cell = size / n;
  const tri = (a, b, c, x, z) => {
    const ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) return null;
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
    return (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) ? null : l1 * pos[a + 1] + l2 * pos[b + 1] + l3 * pos[c + 1];
  };
  return (x, z) => {
    if (Math.abs(x) > size / 2 || Math.abs(z) > size / 2) return null;
    const col = Math.min(n - 1, Math.max(0, Math.floor((x + size / 2) / cell))), row = Math.min(n - 1, Math.max(0, Math.floor((size / 2 - z) / cell)));
    const v = (c, r) => (c + r * (n + 1)) * 3;
    const t1 = tri(v(col + 1, row + 1), v(col + 1, row), v(col, row), x, z); if (t1 !== null) return t1;
    const t2 = tri(v(col, row + 1), v(col + 1, row + 1), v(col, row), x, z); return t2 !== null ? t2 : 0;
  };
}

// The hub's previous terrain (120-subdivision mesh, hash noise), so placed objects keep the same height above ground.
export function makeOldHubSampler() {
  const hash = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); };
  const sn = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz); return hash(ix, iz) * (1 - ux) * (1 - uz) + hash(ix + 1, iz) * ux * (1 - uz) + hash(ix, iz + 1) * (1 - ux) * uz + hash(ix + 1, iz + 1) * ux * uz; };
  const f = (x, z) => sn(x * .012, z * .012) * 4 + sn(x * .028, z * .028) * 2 + sn(x * .065, z * .065) * .8 + sn(x * .15, z * .15) * .3;
  const n = 120, pos = new Float32Array((n + 1) * (n + 1) * 3);
  for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) {
    const x = col * 700 / n - 350, z = (n - row) * 700 / n - 350, k = (col + row * (n + 1)) * 3, d = Math.hypot(x, z);
    pos[k] = x; pos[k + 2] = z; pos[k + 1] = (f(x, z) - 3.5) * Math.max(0, Math.min(1, (d - 100) / 55));
  }
  return makeGridSampler(pos, n, 700);
}

// ── Babylon side ─────────────────────────────────────────
// A village's heightmap base, packed (api/terrain-base.mjs works it out once and sends it gzipped; the CDN and the browser
// keep it): [ 'RATH' | u32 header length | header JSON | arrays ], H (the ground before the village, Float32) as its bit
// patterns' deltas (wrapping u32) in 4 byte planes, flowR and path (Uint8) as they are. code = the SHA-256 of this
// module's bytes, so a base is only ever used by the very code that made it.
export function packHeightmapBase(base, code, village) {
  const flowR = base.flowR || flowToR(base.flow); if (!flowR) return null;
  const arrays = [['H', 'f32', base.H], ['flowR', 'u8', flowR], ['path', 'u8', base.path]];
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, village, code, n: N, arrays: arrays.map(([k, t, a]) => [k, t, a.length]) }));
  const size = 8 + head.length + arrays.reduce((s, [, t, a]) => s + a.length * (t === 'f32' ? 4 : 1), 0), out = new Uint8Array(size);
  out.set([82, 65, 84, 72]); new DataView(out.buffer).setUint32(4, head.length, true); out.set(head, 8);
  let at = 8 + head.length;
  for (const [, t, a] of arrays) {
    if (t === 'u8') { out.set(a, at); at += a.length; continue; }
    const u = new Uint32Array(a.buffer, a.byteOffset, a.length), n = u.length;
    for (let k = 0, prev = 0; k < n; k++) { const d = (u[k] - prev) >>> 0; prev = u[k]; out[at + k] = d & 255; out[at + n + k] = (d >>> 8) & 255; out[at + 2 * n + k] = (d >>> 16) & 255; out[at + 3 * n + k] = d >>> 24; }
    at += n * 4;
  }
  return out;
}
// unpackHeightmapBase(raw): the unzipped bytes back to { H, flowR, path }, or null when they are for another version of
// this module or another village
export function unpackHeightmapBase(raw, code, village) {
  const bytes = new Uint8Array(raw), dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RATH') return null;
  const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  if (head.v !== 1 || head.code !== code || head.village !== village || head.n !== N) return null;
  const out = {}; let at = 8 + hl;
  for (const [key, type, len] of head.arrays) {
    if (len !== N * N) return null;
    if (type === 'u8') { out[key] = bytes.slice(at, at + len); at += len; continue; }
    const u = new Uint32Array(len);
    for (let k = 0, prev = 0; k < len; k++) { prev = (prev + (bytes[at + k] | bytes[at + len + k] << 8 | bytes[at + 2 * len + k] << 16 | bytes[at + 3 * len + k] << 24)) >>> 0; u[k] = prev; }
    out[key] = new Float32Array(u.buffer); at += len * 4;
  }
  return out.H && out.flowR && out.path && at === bytes.length ? out : null;
}
// loadHeightmapBase(village): the village's heightmap base from the site (its address names this module's version, the
// SHA-256 of the bytes the browser loaded, so a cached copy is never stale); null when the site has none, the browser
// can't unzip it or it doesn't match (the village's terrain is then worked out here, the same). ?terrainBake=0 skips it.
export async function loadHeightmapBase(village) {
  try {
    if (typeof DecompressionStream !== 'function' || !globalThis.crypto?.subtle || new URLSearchParams(location.search).get('terrainBake') === '0') return null;
    const code = await fetch(import.meta.url, { cache: 'force-cache' }).then(r => r.ok ? r.arrayBuffer() : null);
    if (!code) return null;
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', code))].map(b => b.toString(16).padStart(2, '0')).join('');
    const file = await fetch('/api/terrain-base?village=' + encodeURIComponent(village) + '&v=' + hash).then(r => r.ok ? r.blob() : null);
    if (!file) return null;
    const raw = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return unpackHeightmapBase(raw, hash, village);
  } catch (e) { console.warn('Pre-built terrain not used', e); return null; }
}

export function createVillageTerrain(scene, baseRecipe, opts = {}) {
  const t0 = performance.now();
  const recipe = { ...baseRecipe, grass: { ...baseRecipe.grass }, pines: { ...baseRecipe.pines }, rocks: { ...baseRecipe.rocks }, deadTrees: baseRecipe.deadTrees && { ...baseRecipe.deadTrees }, flowers: baseRecipe.flowers && { ...baseRecipe.flowers } };
  const c = opts.counts || {};
  if (Number.isFinite(c.grass)) recipe.grass.count = c.grass;
  if (Number.isFinite(c.pines)) recipe.pines.count = c.pines;
  if (Number.isFinite(c.rocks)) recipe.rocks.count = c.rocks;
  const hm = buildHeightmap(recipe, opts.heightmapBase || null);
  const H0 = hm.H, H = new Float32Array(H0), path0 = hm.path, path = new Uint8Array(path0);
  const HD0 = hm.water?.Hdecor || null, HD = HD0 && new Float32Array(HD0); // (the decor's ground: carveWater)
  const ground = BABYLON.MeshBuilder.CreateGround('gnd', { width: SIZE, height: SIZE, subdivisions: SUBDIV, updatable: true }, scene);
  let pos = ground.getVerticesData(BABYLON.VertexBuffer.PositionKind);
  let sampler = null, decorSampler = null;
  const VS = recipe.village ? makeVillageShape(recipe.village, (x, z) => hBil(hm.Hb, x, z)) : null;
  function fillHeights(Hx, pos) {
    for (let row = 0; row <= SUBDIV; row++) for (let col = 0; col <= SUBDIV; col++) pos[(col + row * (SUBDIV + 1)) * 3 + 1] = Hx[(SUBDIV - row) * 2 * N + col * 2];
    // under the village's own fine ground the big mesh is pushed down out of sight
    // (kept below the lowest point of the fine ground around each vertex, so it never shows through a step or the sea bed)
    // (within one cell of the edge only just under it: a deep dip there showed as a dark groove along the village's edge)
    if (VS) { const [X0, Z0, X1, Z1] = VS.rect, cell = SIZE / SUBDIV;
      for (let k = 0; k < pos.length; k += 3) if (VS.inside(pos[k], pos[k + 2])) {
        let lo = Infinity; for (const dx of [-2.8, 0, 2.8]) for (const dz of [-2.8, 0, 2.8]) lo = Math.min(lo, VS.h(pos[k] + dx, pos[k + 2] + dz));
        const edge = Math.min(pos[k] - X0, X1 - pos[k], pos[k + 2] - Z0, Z1 - pos[k + 2]);
        pos[k + 1] = edge < cell * 1.05 ? Math.min(pos[k + 1], lo) - .12 : Math.min(-2, lo - 1.5);
      } }
  }
  function writeHeights() {
    pos = ground.getVerticesData(BABYLON.VertexBuffer.PositionKind, true, true) || pos;
    fillHeights(H, pos);
    ground.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
    ground.createNormals(true);
    ground.refreshBoundingInfo();
    sampler = makeGridSampler(pos.slice(), SUBDIV, SIZE);
    if (HD) { const pd = pos.slice(); fillHeights(HD, pd); decorSampler = makeGridSampler(pd, SUBDIV, SIZE); }
  }
  writeHeights();

  // mask: R = where water runs, G = roads and building yards, B = village cobble, A = 0 on the village's terrace walls
  const wallA = new Uint8Array(N * N).fill(255);
  if (VS) { const [X0, Z0, X1, Z1] = VS.rect;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2; if (x > X0 && x < X1 && z > Z0 && z < Z1 && VS.isWall(x, z)) wallA[j * N + i] = 0; } }
  const mask = new Uint8Array(N * N * 4);
  function writeMask() { for (let k = 0; k < N * N; k++) { mask[k * 4] = hm.flowR ? Math.max(hm.flowR[k], hm.water ? Math.round(255 * Math.min(1, hm.water.wet[k])) : 0) : 0; mask[k * 4 + 1] = path[k]; mask[k * 4 + 2] = hm.pave ? hm.pave[k] : 0; mask[k * 4 + 3] = wallA[k]; } }
  writeMask();
  const maskTex = new BABYLON.RawTexture(mask, N, N, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, false, false, BABYLON.Texture.BILINEAR_SAMPLINGMODE);
  maskTex.wrapU = maskTex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
  const material = makeTerrainMaterial(scene, maskTex, recipe.palette, recipe.village, recipe.sea, recipe.mesa || recipe.rockShade, recipe.city);
  ground.material = material;

  // horizon: the same land continues into far mountains (sunk under the main terrain inside the square)
  const far = BABYLON.MeshBuilder.CreateGround('terrainFar', { width: 3200, height: 3200, subdivisions: 160, updatable: true }, scene);
  const fp = far.getVerticesData(BABYLON.VertexBuffer.PositionKind);
  for (let i = 0; i < fp.length; i += 3) { const x = fp[i], z = fp[i + 2]; fp[i + 1] = hm.baseHeight(x, z) - ((Math.abs(x) < 352 && Math.abs(z) < 352) ? 8 : 0); }
  far.updateVerticesData(BABYLON.VertexBuffer.PositionKind, fp);
  // keep only the ring outside the village square: inside, the far mesh (20 m cells) would poke up through river cuts
  { const idx = far.getIndices(), keep = [], out = i => Math.max(Math.abs(fp[i * 3]), Math.abs(fp[i * 3 + 2])) >= 345;
    for (let t = 0; t < idx.length; t += 3) if (out(idx[t]) || out(idx[t + 1]) || out(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    far.setIndices(keep); }
  far.createNormals(true);
  far.material = material; far.isPickable = false; far.metadata = { type: 'visual_backdrop', visualOnly: true };
  far.freezeWorldMatrix();

  const waterDepth = hm.water ? waterDepthMap(scene, hm.water, hm.water.river ? (x, z) => VS.inside(x, z) ? VS.h(x, z) : sampler(x, z) : (x, z) => sampler(x, z)) : null;
  const waterMeshes = hm.water ? (hm.water.river ? buildRiver(scene, hm.water, waterDepth, recipe.river) : buildWater(scene, hm.water, waterDepth)) : [];
  if (recipe.village?.pools) waterMeshes.push(...buildPools(scene, recipe.village.pools, (x, z) => VS.inside(x, z) ? VS.h(x, z) : sampler(x, z)));
  const seaY = recipe.sea ? (recipe.sea.y ?? -3) : null;
  const sea = recipe.sea ? buildSea(scene, recipe.sea, H0, seaY) : null;
  const mesa = makeMesa(recipe), mist = recipe.mist ? buildMist(scene, recipe.mist) : null;
  if (recipe.groundFog) buildGroundFog(scene, recipe.groundFog);

  // The village's own ground: a fine grid (0.8 m) so terrace walls and ramps come out crisp. Named 'pa…' so the
  // admin placement/snap rays (which look for the courtyard and 'pa' path meshes) land on it.
  let villageGround = null;
  if (VS) {
    const [X0, Z0, X1, Z1] = VS.rect, res = recipe.village.res || 1;
    const nx = Math.round((X1 - X0) / res), nz = Math.round((Z1 - Z0) / res);
    villageGround = BABYLON.MeshBuilder.CreateGround('paVillageGround', { width: X1 - X0, height: Z1 - Z0, subdivisionsX: nx, subdivisionsY: nz, updatable: false }, scene);
    villageGround.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); villageGround.bakeCurrentTransformIntoVertices();
    const vp = villageGround.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    for (let k = 0; k < vp.length; k += 3) vp[k + 1] = VS.h(vp[k], vp[k + 2]);
    villageGround.setVerticesData(BABYLON.VertexBuffer.PositionKind, vp, false);
    villageGround.createNormals(true); villageGround.refreshBoundingInfo();
    villageGround.material = material; villageGround.receiveShadows = true;
    villageGround.metadata = { type: 'village_ground', villageGround: true, terrainShadow: true };
    villageGround.freezeWorldMatrix();
    // a skirt hanging 3 m down from the fine ground's edge hides the hairline gap to the big terrain around it
    { const pos = [], idx = [], step = res, edge = [];
      for (let x = X0; x < X1; x += step) edge.push([x, Z0]); for (let z = Z0; z < Z1; z += step) edge.push([X1, z]);
      for (let x = X1; x > X0; x -= step) edge.push([x, Z1]); for (let z = Z1; z > Z0; z -= step) edge.push([X0, z]);
      edge.forEach(([x, z], k) => { const y = VS.h(x, z); pos.push(x, y, z, x, y - 3, z); if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k); });
      const n = edge.length; idx.push(2 * n - 2, 2 * n - 1, 0, 2 * n - 1, 1, 0);
      for (let i = idx.length - 3; i >= 0; i -= 3) idx.push(idx[i], idx[i + 2], idx[i + 1]); // both faces
      // normals point up, so the strip shades like the ground beside it (computed from both faces they cancelled out:
      // a black hairline round every village)
      const sk = new BABYLON.Mesh('villageGroundSkirt', scene), vd = new BABYLON.VertexData(), nrm = pos.map((_, i) => i % 3 === 1 ? 1 : 0);
      vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(sk);
      sk.material = material; sk.isPickable = false; sk.metadata = { type: 'visual_backdrop', visualOnly: true }; sk.freezeWorldMatrix(); }
  }

  const T = {
    recipe, ground, far, material, maskTex, subdiv: SUBDIV, buildMs: Math.round(performance.now() - t0), prebuilt: !!opts.heightmapBase,
    // a flat stone ground material that takes the same weather (the Hub's courtyard, plaza and paths)
    wetMaterial(name, paveK) { return makeWetGroundMaterial(scene, name, material.metadata.wx, paveK); },
    // the weather on the ground (village.html, every frame): { wet, snow, rain } 0..1, sky / sun Color3, sunDir Vector3 (toward the sun)
    setWeather(o) {
      const W = material.metadata.wx;
      W.v.set(o.wet || 0, o.snow || 0, (performance.now() / 1000) % 1000, o.rain || 0);
      if (o.sky) W.sky.copyFrom(o.sky);
      if (o.sun) W.sun.copyFrom(o.sun);
      if (o.sunDir) W.dir.copyFrom(o.sunDir);
    },
    villageGround, villageShape: VS, sea, seaY,
    // the sea is not walkable (piers and boats add their own walk surfaces)
    seaBlocks(x, z) { return seaY !== null && T.heightAt(x, z) < seaY + .35; },
    // nor is anything off the edge of a mesa (bridges add their own walk surfaces)
    // (a canyon basin only blocks its steep cliff faces: climb out by stairs and the land above is walkable)
    mesa, mist, falls: [], mesaBlocks(x, z) {
      if (!mesa || mesa.dist(x, z) <= .6) return false;
      if (recipe.mesa.drop > 0) return true;
      const y = T.heightAt(x, z); return Math.max(Math.abs(T.heightAt(x + .5, z) - y), Math.abs(T.heightAt(x, z + .5) - y)) / .5 > 1.1;
    },
    heightAt: (x, z) => (VS && VS.inside(x, z)) ? VS.h(x, z) : sampler(x, z),
    // the ground the scattered decor decides by (carveWater's Hdecor), else none: the ground itself
    decorGroundAt: HD ? (x, z) => (VS && VS.inside(x, z)) ? VS.h(x, z) : decorSampler(x, z) : null,
    oldHeightAt: opts.oldHeightAt || null,
    pads: [], decor: null, decorBlockers: null, water: hm.water, waterMeshes, waterDepth,
    // 0..1 loudness of running water heard at (x, z): the fall carries ~120 m, the stream ~35 m
    waterSoundAt(x, z) {
      let v = 0;
      for (const p of recipe.village?.pools || []) { // canals, ponds, a moat (ring: [r0, r1] of the water around c)
        let d;
        if (p.c) { const rho = Math.hypot(x - p.c[0], z - p.c[1]); d = p.ring ? Math.max(0, p.ring[0] - rho, rho - p.ring[1]) : Math.max(0, rho - p.c[2]); }
        else { const [x0, z0, x1, z1] = p.r; d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); }
        v = Math.max(v, .3 * Math.max(0, 1 - d / 28) ** 1.5);
      }
      for (const f of T.falls) v = Math.max(v, .8 * Math.max(0, 1 - Math.hypot(x - f.x, z - f.z) / 170) ** 1.6); // cliff waterfalls carry far
      const Wt = hm.water; if (!Wt) return v;
      const f = Wt.river ? null : Wt.pts[Wt.iLip + 2] || Wt.pts[Wt.iLip];
      if (f) v = Math.max(v, Math.max(0, 1 - Math.hypot(x - f.x, z - f.z) / 120) ** 1.6);
      for (let i = 0; i < Wt.pts.length; i += 6) { const p = Wt.pts[i]; v = Math.max(v, .35 * Math.max(0, 1 - Math.hypot(x - p.x, z - p.z) / 35) ** 1.5); }
      return v;
    },
    // 0..1 loudness of the surf heard at (x, z): full at the shoreline, fading out ~170 m away (0 without a sea)
    surfSoundAt(x, z) {
      if (seaY === null) return 0;
      if (!T._shoreDist) T._shoreDist = shoreDistanceField(T.heightAt, seaY);
      const S = T._shoreDist, u = (x + SIZE / 2) / S.cell, v = (z + SIZE / 2) / S.cell;
      if (u < 0 || v < 0 || u > S.n - 1 || v > S.n - 1) return 0;
      const i = Math.min(S.n - 2, Math.floor(u)), j = Math.min(S.n - 2, Math.floor(v)), fu = u - i, fv = v - j, D = S.d, n = S.n;
      const d = (D[j * n + i] * (1 - fu) + D[j * n + i + 1] * fu) * (1 - fv) + (D[(j + 1) * n + i] * (1 - fu) + D[(j + 1) * n + i + 1] * fu) * fv;
      return Math.max(0, 1 - Math.max(0, d - 6) / 170) ** 1.2;
    },
    // what the ground is at (x, z), as the terrain shader paints it (for footsteps): 'stone' (the village's paving and
    // terrace walls, rock faces, a city's streets and sidewalks), 'dirt' (yards, roads), 'sand' (a beach), 'mud' (a wet
    // stream bank), else 'grass'
    surfaceAt(x, z) {
      const e = .7, y = T.heightAt(x, z), gx = (T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), gz = (T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e);
      const slope = 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz);
      if (VS && VS.inside(x, z)) {
        if (VS.isWall(x, z) || (VS.pave(x, z) > .5 && slope < .4)) return 'stone';
        if (VS.dirt(x, z) > .5) return 'dirt';
      }
      if (slope > .38) return 'stone';
      const C = recipe.city;
      if (C && Math.max(Math.abs(x), Math.abs(z)) < C.extent && slope < .12) {
        const md = (v, g) => Math.abs((((v + g / 2) % g) + g) % g - g / 2);
        const dx = md(x - C.cx, C.gx), dz = md(z - C.cz, C.gz);
        if (dx <= C.w / 2 + C.sw || dz <= C.w / 2 + C.sw) return 'stone';
      }
      if (seaY !== null && y < seaY + 1.2 && slope < .45) return 'sand';
      const i = Math.round((x + SIZE / 2) / CELL), j = Math.round((z + SIZE / 2) / CELL);
      if (i >= 0 && j >= 0 && i < N && j < N && mask[(j * N + i) * 4 + 1] > 128) return 'dirt';
      if (hm.water && T.waterEdgeDist(x, z) < 2.5) return 'mud';
      return 'grass';
    },
    // the river's level where its water stands (a valley's river), else null: wading and swimming
    riverLevelAt(x, z) {
      const Wt = hm.water; if (!Wt?.river) return null;
      const i = Math.round((x + SIZE / 2) / CELL), j = Math.round((z + SIZE / 2) / CELL);
      return i < 0 || j < 0 || i >= N || j >= N || Wt.dist[j * N + i] > 1 ? null : Wt.lev[j * N + i];
    },
    // metres from the water's edge (negative = in the water), 255 when far away
    waterEdgeDist(x, z) {
      if (!hm.water) return 255;
      const i = Math.round((x + SIZE / 2) / CELL), j = Math.round((z + SIZE / 2) / CELL);
      if (i < 0 || j < 0 || i >= N || j >= N) return 255;
      return hm.water.dist[j * N + i];
    },
    // Height of the flat yard a building of this footprint gets at (x, z): the average untouched ground under it.
    padHeightAt(x, z, radius, from = H0) {
      if (VS && VS.inside(x, z)) return VS.h(x, z); // the village's terraces are already flat
      const rIn = radius + 2;
      let sum = 0, cnt = 0;
      const i0 = Math.max(0, Math.floor((x - rIn + SIZE / 2) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + rIn + SIZE / 2) / CELL));
      const j0 = Math.max(0, Math.floor((z - rIn + SIZE / 2) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + rIn + SIZE / 2) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (Math.hypot(i * CELL - SIZE / 2 - x, j * CELL - SIZE / 2 - z) <= rIn * .7) { sum += from[j * N + i]; cnt++; } }
      return cnt ? sum / cnt : null;
    },
    // Flat yards under buildings. pads: [{x, z, radius}] (radius = building footprint). Rebuilt from the untouched map
    // each time, so loading the layout again gives the same ground.
    applyPads(pads) {
      H.set(H0); path.set(path0); if (HD) HD.set(HD0);
      const kept = [];
      for (const p of pads) {
        const rIn = p.radius + 2, rOut = rIn + 14;
        const i0 = Math.max(0, Math.floor((p.x - rOut + SIZE / 2) / CELL)), i1 = Math.min(N - 1, Math.ceil((p.x + rOut + SIZE / 2) / CELL));
        const j0 = Math.max(0, Math.floor((p.z - rOut + SIZE / 2) / CELL)), j1 = Math.min(N - 1, Math.ceil((p.z + rOut + SIZE / 2) / CELL));
        const y = T.padHeightAt(p.x, p.z, p.radius);
        if (y === null) continue;
        if (VS && VS.inside(p.x, p.z)) { kept.push({ ...p, y, rIn, rOut }); continue; } // no yard inside the village
        const yd = HD ? T.padHeightAt(p.x, p.z, p.radius, HD0) : 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(i * CELL - SIZE / 2 - p.x, j * CELL - SIZE / 2 - p.z), k = j * N + i;
          const w = 1 - smooth(rIn, rOut, d), below = recipe.terrace && p.z > recipe.terrace.r[1] && Math.abs(p.x) < 60 && j * CELL - SIZE / 2 < recipe.terrace.r[1]; // (a yard up on the terrace stops at its edge)
          if (w > 0) { if (!below) H[k] = H[k] * (1 - w) + y * w; if (HD) HD[k] = HD[k] * (1 - w) + yd * w; }
          const yard = (1 - smooth(rIn - 1, rIn + 4, d)) * 190; if (!below && yard > path[k]) path[k] = yard;
        }
        kept.push({ ...p, y, rIn, rOut });
      }
      T.pads = kept;
      writeHeights(); writeMask(); maskTex.update(mask); waterDepth?.refresh();
      return kept;
    },
    // grass, pines and rocks, away from the courtyard, roads, building yards and placed objects
    async buildDecor(avoid = []) {
      if (T.decor) return T.decor;
      T.decor = await buildDecor(scene, T, avoid);
      return T.decor;
    },
    decorBlocksPoint(x, z, padding = 0) {
      if (VS && VS.isWall(x, z)) return true;
      if (T.mesaBlocks(x, z)) return true; // the cliff edge
      const g = T.decorBlockers; if (!g) return false;
      const cx = Math.floor((x + 400) / 20), cz = Math.floor((z + 400) / 20);
      for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) {
        const list = g.get(a * 1000 + b); if (!list) continue;
        for (const o of list) { const dx = x - o.x, dz = z - o.z, rr = o.r + padding; if (dx * dx + dz * dz <= rr * rr) return true; }
      }
      return false;
    }
  };
  if (recipe.falls) T.falls = buildFalls(scene, T, recipe.falls);
  if (recipe.fireflies) T.fireflies = buildFireflies(scene, T, recipe.fireflies);
  if (recipe.birds !== false) T.birds = buildBirds(scene, T, recipe.birds || {});
  return T;
}

// weather on a ground material (Oct 25): the rain rings on puddles and the wet sheen / sky mirror, shared by the terrain
// and the flat courtyard stone of villages without a ground of their own (the Hub). They read the globals gPud / gWet.
const WX_RIPPLES = `
    if (gPud > 0.01 && uWx.w > 0.01) {
      vec2 rp = vPositionW.xz * 2.2, base = floor(rp), g = vec2(0.0);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 cell = base + vec2(float(i), float(j));
        float h = th2(cell), ph = fract(uWx.z * (0.8 + 0.6 * h) + h * 7.0);
        vec2 d = rp - (cell + vec2(th2(cell + 3.1), th2(cell + 7.7)));
        float r = length(d), R = ph * 1.1;
        float w = exp(-pow((r - R) * 9.0, 2.0)) * (1.0 - ph) * step(th2(cell + 11.3), uWx.w * 0.9 + 0.1);
        g += (d / max(r, 0.001)) * w * sin((r - R) * 30.0);
      }
      normalW = normalize(normalW + vec3(g.x, 0.0, g.y) * 0.35 * gPud);
    }
  `;
const WX_SHEEN = `
    if (gWet + gPud > 0.001) {
      vec3 eyeV = normalize(vEyePosition.xyz - vPositionW);
      float fr = pow(1.0 - max(dot(normalW, eyeV), 0.0), 5.0);
      color.rgb = mix(color.rgb, uWxSky, clamp(gPud * (0.22 + 0.73 * fr) + gWet * 0.16 * fr, 0.0, 0.95));
      color.rgb += uWxSun * pow(max(dot(normalW, normalize(uWxSunDir + eyeV)), 0.0), 90.0) * (gPud * 0.9 + gWet * 0.12);
    }
  `;
function addWxUniforms(m, WX) {
  m.AddUniform('uWx', 'vec4', WX.v); m.AddUniform('uWxSky', 'vec3', WX.sky); m.AddUniform('uWxSun', 'vec3', WX.sun); m.AddUniform('uWxSunDir', 'vec3', WX.dir);
}

// a flat stone ground (a StandardMaterial with its texture) that wets, puddles and takes snow like the terrain
// (paveK 1: paving, more puddles and less snow)
function makeWetGroundMaterial(scene, name, WX, paveK = 1) {
  const m = new BABYLON.CustomMaterial(name, scene);
  m.metadata = { perfKeepLive: true };
  addWxUniforms(m, WX);
  m.Fragment_Definitions(`
    float gPud = 0.0, gWet = 0.0;
    float th2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float tvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th2(i),th2(i+vec2(1.,0.)),f.x), mix(th2(i+vec2(0.,1.)),th2(i+vec2(1.,1.)),f.x), f.y); }
    float tfbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*tvn(p); p*=2.03; a*=.5; } return s; }
  `);
  m.Fragment_Custom_Diffuse(`
    {
      float wetK = uWx.x * (1.0 - uWx.y), pk = ${Number(paveK).toFixed(2)};
      float pn = tfbm(vPositionW.xz * 0.2 + vec2(13.1, 7.7)) + 0.1 * tvn(vPositionW.xz * 1.3) + 0.08 * pk;
      float thr = mix(0.76, 0.64, wetK);
      gPud = smoothstep(thr, thr + 0.045, pn) * smoothstep(0.3, 0.9, wetK);
      gWet = wetK;
      // the stone's colour is over 1 (lit stone clamps at its texture), so the water darkens the texture itself
      baseColor.rgb *= mix(1.0, 0.6, wetK);
      baseColor.rgb = mix(baseColor.rgb, baseColor.rgb * vec3(0.42, 0.46, 0.5), gPud);
      // snow: the thin even dusting (and a cold day's frost), then drifts that grow and join as it piles up (see the terrain)
      float mic = tvn(vPositionW.xz * 0.8), sp = tfbm(vPositionW.xz * 0.09 + vec2(3.7, 9.1)) * 0.8 + mic * 0.2;
      float sn = max(clamp(uWx.y * (0.7 + 0.3 * mic) * (1.0 - 0.6 * pk) * 1.3, 0.0, 1.0),
        smoothstep(sp - 0.12, sp + 0.05, (uWx.y * (1.0 - 0.15 * pk) - 0.3) * 1.9));
      diffuseColor = mix(diffuseColor, vec3(1.0), sn);
      baseColor.rgb = mix(baseColor.rgb, vec3(0.9, 0.93, 0.97), sn);
    }
  `);
  m.Fragment_Before_Lights(WX_RIPPLES);
  m.Fragment_Before_Fog(WX_SHEEN);
  return m;
}

function makeTerrainMaterial(scene, maskTex, P, V, SEA, MESA, CITY) {
  const vr = V ? V.rect : [0, 0, 0, 0];
  const v3 = a => `vec3(${a.map(n => n.toFixed(3)).join(',')})`, f = v => Number(v).toFixed(2);
  const m = new BABYLON.CustomMaterial('terrainMat', scene);
  m.metadata = { perfKeepLive: true }; // backdrop meshes share it; village.html's static optimizer must not freeze it to 2 lights
  m.specularColor = new BABYLON.Color3(.03, .03, .03);
  // (until a picture has arrived its average colour stands in: with nothing bound the browser refuses to draw the ground at all)
  for (const [n, file, rgb] of [['uGrassTex', 'assets/ground_diffuse.jpg', [114, 97, 36]], ['uRockTex', 'assets/stone_diffuse.jpg', [121, 102, 81]]]) {
    const soon = BABYLON.RawTexture.CreateRGBTexture(new Uint8Array(rgb), 1, 1, scene, false), t = new BABYLON.Texture(file, scene);
    m.AddUniform(n, 'sampler2D', soon); const swap = () => { m._newSamplerInstances['sampler2D-' + n] = t; soon.dispose(); };
    if (t.isReady()) swap(); else t.onLoadObservable.addOnce(swap);
  }
  m.AddUniform('uMaskTex', 'sampler2D', maskTex);
  // weather on the ground (Oct 25): x wetness, y snow cover, z time, w rain (0..1); the sky the puddles mirror, the sun's
  // colour and the way to it (village.html sets them every frame through T.setWeather)
  const WX = { v: new BABYLON.Vector4(0, 0, 0, 0), sky: new BABYLON.Color3(.62, .68, .74), sun: new BABYLON.Color3(0, 0, 0), dir: new BABYLON.Vector3(0, 1, 0) };
  addWxUniforms(m, WX);
  m.metadata.wx = WX;
  m.Fragment_Definitions(`
    float gRoad = 0.0, gPave = 0.0, gSlope = 0.0, gMicro = 0.5, gPud = 0.0, gWet = 0.0, gSnow = 0.0;
    float th2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float tvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th2(i),th2(i+vec2(1.,0.)),f.x), mix(th2(i+vec2(0.,1.)),th2(i+vec2(1.,1.)),f.x), f.y); }
    float tfbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*tvn(p); p*=2.03; a*=.5; } return s; }
    vec3 terrainColor(vec3 pw, vec3 nw){
      vec2 p = pw.xz;
      float slope = 1.0 - clamp(nw.y, 0.0, 1.0);
      vec4 mask = texture2D(uMaskTex, clamp(p/700.0 + 0.5, 0.0, 1.0));
      float inside = step(abs(p.x), 350.0) * step(abs(p.y), 350.0);
      float wet = mask.r * inside, road = mask.g * inside, pave = mask.b * inside;
      float vil = step(${vr[0].toFixed(1)}, p.x) * step(p.x, ${vr[2].toFixed(1)}) * step(${vr[1].toFixed(1)}, p.y) * step(p.y, ${vr[3].toFixed(1)});
      float macro = tfbm(p*0.018), micro = tfbm(p*0.4);
      gRoad = road; gPave = pave; gSlope = slope; gMicro = micro;
      vec3 grass = mix(${v3(P.grassA)}, ${v3(P.grassB)}, smoothstep(0.3,0.75,macro));
      grass = mix(grass, ${v3(P.wet)}, wet*0.8);
      float gl = dot(texture2D(uGrassTex, p*0.33).rgb, vec3(0.333)), gl2 = dot(texture2D(uGrassTex, p*0.047).rgb, vec3(0.333));
      grass *= (0.6 + 0.8*mix(gl, gl2, 0.45)) * (0.9 + 0.2*micro);
      vec3 dirt = ${v3(P.dirt)} * (0.8 + 0.4*micro);
      vec3 bw = pow(abs(nw), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
      vec3 rock = texture2D(uRockTex, pw.zy*0.05).rgb*bw.x + texture2D(uRockTex, pw.xz*0.05).rgb*bw.y + texture2D(uRockTex, pw.xy*0.05).rgb*bw.z;
      rock *= ${v3(P.rockTint)}; rock = mix(rock, rock*vec3(0.72,0.78,0.7), wet);
      // village yards: a darker raked sand with fine grain (the palette dirt was near white in full sun)
      vec3 yard = ${v3(P.yard || (d => d.map(v => v * .6 * .8 + (d[0] + d[1] + d[2]) / 3 * .6 * .2))(P.dirt))} * (0.84 + 0.26*micro) * (0.9 + 0.2*tvn(p*3.1));
      ${(V?.rake || []).map(k => k.ring
        ? `{ float d = length(p - vec2(${k.ring[0].toFixed(1)}, ${k.ring[1].toFixed(1)})); yard *= 1.0 - 0.16 * step(d, ${k.ring[2].toFixed(1)}) * smoothstep(0.35, 1.0, sin(d * 12.566)); }`
        : `{ float inR = step(${k.r[0].toFixed(1)}, p.x) * step(p.x, ${k.r[2].toFixed(1)}) * step(${k.r[1].toFixed(1)}, p.y) * step(p.y, ${k.r[3].toFixed(1)}); yard *= 1.0 - 0.13 * inR * smoothstep(0.35, 1.0, sin(p.${k.axis === 'x' ? 'x' : 'y'} * 12.566)); }`).join('\n      ')}
      ${(V?.chalk || []).map(k => `{ vec2 a = vec2(${k[0].toFixed(1)}, ${k[1].toFixed(1)}), b = vec2(${k[2].toFixed(1)}, ${k[3].toFixed(1)}), ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); float d = length(p - a - ab * t); yard = mix(yard, vec3(0.8, 0.77, 0.68) * (0.9 + 0.15*micro), 0.85 * (1.0 - smoothstep(${(k[4] / 2).toFixed(2)}, ${(k[4] / 2 + .05).toFixed(2)}, d)) * (0.75 + 0.25*tvn(p*2.3))); }`).join('\n      ')}
      dirt = mix(dirt, yard, vil);
      vec3 col = mix(grass, dirt, clamp(road + smoothstep(0.17,0.3,slope)*0.55*(1.0-wet), 0.0, 1.0));
      // village cobble (warm, like the courtyard stone) and finer, lighter stone on the terrace walls
      vec3 cob = texture2D(uRockTex, p*0.16).rgb;
      cob = mix(vec3(dot(cob, vec3(0.333))), cob, 0.55) * vec3(1.02,0.98,0.9) * (0.85 + 0.25*macro);
      // city plazas: light concrete slabs
      ${CITY ? 'cob = vec3(0.5, 0.485, 0.45) * (0.86 + 0.2*micro) * (1.0 - 0.2*max(step(0.95, fract(p.x/1.2)), step(0.95, fract(p.y/1.2))));' : ''}
      // ramps read as stone steps: a dark riser line every 0.38 m of height
      cob *= 1.0 - 0.45 * vil * smoothstep(0.12, 0.2, slope) * (1.0 - smoothstep(0.45, 0.6, slope)) * smoothstep(0.8, 0.95, fract(pw.y / 0.38));
      col = mix(col, cob, smoothstep(0.25, 0.75, pave) * (1.0 - smoothstep(0.3, 0.5, slope)));
      vec3 wallStone = (texture2D(uRockTex, pw.zy*0.22).rgb*bw.x + texture2D(uRockTex, pw.xz*0.22).rgb*bw.y + texture2D(uRockTex, pw.xy*0.22).rgb*bw.z);
      wallStone = mix(vec3(dot(wallStone, vec3(0.333))), wallStone, 0.3) * vec3(1.0,0.99,0.95);
      ${MESA ? `// mesa cliffs: coarse granite with rain streaks running down, moss on the ledges
      vec3 granite = texture2D(uRockTex, pw.zy*0.016).rgb*bw.x + texture2D(uRockTex, pw.xz*0.016).rgb*bw.y + texture2D(uRockTex, pw.xy*0.016).rgb*bw.z;
      granite = mix(vec3(dot(granite, vec3(0.333))), granite, 0.4) * ${v3(P.rockTint)};
      granite *= 0.72 + 0.5 * tfbm(vec2((pw.x + pw.z) * 0.22, pw.y * 0.012));
      granite = mix(granite, ${v3(P.grassA)} * 0.8, smoothstep(0.45, 0.8, nw.y) * 0.7 + smoothstep(0.6, 0.9, tfbm(pw.xz*0.07 + pw.y*0.03)) * 0.35);
      float natural = max(smoothstep(-0.5, -4.0, pw.y), smoothstep(${(MESA.rockAbove ?? 1e4).toFixed(1)}, ${((MESA.rockAbove ?? 1e4) + 2).toFixed(1)}, pw.y));
      rock = mix(rock, granite, natural);` : ''}
      rock = mix(rock, wallStone, vil${MESA ? ' * (1.0 - natural)' : ''});
      col = mix(col, rock, max(smoothstep(0.3, 0.46, slope + (micro-0.5)*0.14), vil * smoothstep(0.75, 0.2, mask.a)${MESA ? ' * (1.0 - natural)' : ''})); // terrace walls: stone all the way up
      col = mix(col, col*${v3(P.highTint || [1.12, 1.04, .78])}, smoothstep(30.0, 70.0, pw.y)*(1.0 - smoothstep(0.3,0.45,slope)));
      col = mix(col, ${v3(P.peak || [.9, .92, .95])}, smoothstep(150.0, 230.0, pw.y + micro*20.0)*(1.0-smoothstep(0.45,0.6,slope)));
      ${SEA ? `// shore: sand on the beach and under the water, darker and greener as it gets deeper
      float seaY = ${(SEA.y ?? -3).toFixed(2)};
      vec3 sand = ${v3(P.sand || [.78, .7, .52])} * (0.85 + 0.3*micro);
      col = mix(col, sand, smoothstep(seaY + 1.8, seaY + 0.5, pw.y + (micro-0.5)*0.8) * (1.0 - smoothstep(0.35, 0.6, slope)));
      col *= mix(vec3(1.0), vec3(0.62, 0.78, 0.8), smoothstep(seaY, seaY - 8.0, pw.y));` : ''}
      ${CITY ? `// city (recipe.city): a grid of asphalt streets with yellow centre lines, lane dashes and crosswalks, concrete
      // sidewalks round every block, the curb line painted red at the corners
      {
        float k = (1.0 - smoothstep(${f(CITY.extent)}, ${f(CITY.extent + 12)}, max(abs(p.x), abs(p.y)))) * (1.0 - smoothstep(0.08, 0.16, slope));
        float gx = ${f(CITY.gx)}, gz = ${f(CITY.gz)}, W = ${f(CITY.w / 2)}, SW = ${f(CITY.sw)};
        float dx = abs(mod(p.x - (${f(CITY.cx)}) + gx*0.5, gx) - gx*0.5), dz = abs(mod(p.y - (${f(CITY.cz)}) + gz*0.5, gz) - gz*0.5);
        float onX = step(dx, W), onZ = step(dz, W), street = max(onX, onZ);
        vec3 asph = vec3(0.13, 0.13, 0.14) * (0.8 + 0.35*micro) * (0.92 + 0.12*tvn(p*1.7));
        float yl = (step(0.1, dx) - step(0.26, dx)) * onX * (1.0 - onZ) + (step(0.1, dz) - step(0.26, dz)) * onZ * (1.0 - onX);
        asph = mix(asph, vec3(0.7, 0.54, 0.14), yl * 0.9);
        float dash = (1.0 - step(0.1, abs(dx - W*0.5))) * step(0.5, fract(p.y / 6.0)) * onX * (1.0 - onZ) + (1.0 - step(0.1, abs(dz - W*0.5))) * step(0.5, fract(p.x / 6.0)) * onZ * (1.0 - onX);
        asph = mix(asph, vec3(0.62), dash * 0.8);
        float cwX = onX * step(W + 0.6, dz) * (1.0 - step(W + 3.6, dz)) * step(0.5, fract(p.x / 1.1)) * step(dx, W - 0.4);
        float cwZ = onZ * step(W + 0.6, dx) * (1.0 - step(W + 3.6, dx)) * step(0.5, fract(p.y / 1.1)) * step(dz, W - 0.4);
        asph = mix(asph, vec3(0.66), max(cwX, cwZ) * 0.9);
        float side = (1.0 - street) * max(step(dx, W + SW), step(dz, W + SW));
        float jt = max(step(0.95, fract(p.x / 1.5)), step(0.95, fract(p.y / 1.5)));
        vec3 walk = vec3(0.47, 0.455, 0.43) * (0.88 + 0.18*micro) * (1.0 - 0.22*jt);
        float curb = (1.0 - street) * max(step(dx, W + 0.35), step(dz, W + 0.35)), corner = step(dx, W + 9.0) * step(dz, W + 9.0);
        walk = mix(walk, mix(vec3(0.38, 0.38, 0.37), vec3(0.55, 0.12, 0.1), corner), curb);
        col = mix(col, asph, street * k);
        col = mix(col, walk, side * k);
      }` : ''}
      return col;
    }
  `);
  m.Fragment_Custom_Diffuse(`
    diffuseColor = terrainColor(vPositionW, normalize(vNormalW));
    {
      // rain: the ground darkens as it soaks, puddles gather on flat ground (more on worn paths and yards);
      // snow lies on what faces up, thinner on paths; a snowy ground does not look wet
      vec3 nw = normalize(vNormalW);
      float wetK = uWx.x * (1.0 - uWx.y);
      float pn = tfbm(vPositionW.xz * 0.2 + vec2(13.1, 7.7)) + 0.1 * tvn(vPositionW.xz * 1.3) + 0.08 * max(gRoad, gPave);
      float thr = mix(0.76, 0.64, wetK); // the wetter, the bigger the puddles
      gPud = smoothstep(thr, thr + 0.045, pn) * smoothstep(0.93, 0.995, nw.y) * smoothstep(0.3, 0.9, wetK);
      gWet = wetK;
      diffuseColor *= mix(1.0, 0.6, wetK * (1.0 - 0.4 * smoothstep(0.3, 0.6, gSlope)));
      diffuseColor = mix(diffuseColor, diffuseColor * vec3(0.42, 0.46, 0.5), gPud);
      // snow: first a thin even dusting (also a cold day's frost), then drifts that grow and join as it piles up, until
      // the paths and yards are white too (Oct 27: on paving it stayed a pale wash: "i dont really see the snow on the floor")
      float pv = max(gRoad, gPave), sp = tfbm(vPositionW.xz * 0.09 + vec2(3.7, 9.1)) * 0.8 + gMicro * 0.2;
      float dust = clamp(uWx.y * (0.7 + 0.3 * gMicro) * (1.0 - 0.6 * pv) * 1.3, 0.0, 1.0);
      float drift = smoothstep(sp - 0.12, sp + 0.05, (uWx.y * (1.0 - 0.15 * pv) - 0.3) * 1.9);
      gSnow = max(dust, drift) * smoothstep(0.5, 0.8, nw.y);
      diffuseColor = mix(diffuseColor, vec3(0.9, 0.93, 0.97) * (0.92 + 0.08 * gMicro), gSnow);
    }
  `);
  // rain rings on the puddles: in each 45 cm cell a drop lands now and then and its ring spreads (they bend the normal);
  // wet ground and puddles mirror the sky (more at a glancing look) and catch the sun
  m.Fragment_Before_Lights(WX_RIPPLES);
  m.Fragment_Before_Fog(WX_SHEEN);
  return m;
}

// Instances are split into 16 map tiles (each tile one mesh) so tiles behind the camera are skipped.
function tileOf(x, z) { return Math.min(3, Math.max(0, Math.floor((x + 350) / 175))) * 4 + Math.min(3, Math.max(0, Math.floor((z + 350) / 175))); }

async function buildDecor(scene, T, avoid) {
  const R = T.recipe, rnd = rng(R.seed * 7 + 3), { fbm } = makeNoise(R.seed + 11);
  const meshes = [], blockers = new Map(), cullTiles = []; // cullTiles: map tiles switched off beyond a distance
  const addBlocker = (x, z, r) => { const key = Math.floor((x + 400) / 20) * 1000 + Math.floor((z + 400) / 20); if (!blockers.has(key)) blockers.set(key, []); blockers.get(key).push({ x, z, r }); };
  const h = T.heightAt, dh = T.decorGroundAt || h; // (where to go is decided on dh, the height to stand at read from h)
  const slopeAt = (x, z) => { const y = dh(x, z); return Math.hypot(dh(x + 2, z) - y, dh(x, z + 2) - y) / 2; };
  // avoid grid: placed objects and building yards
  const av = new Map();
  const addAvoid = (x, z, r) => { for (let a = Math.floor((x - r + 400) / 20); a <= Math.floor((x + r + 400) / 20); a++) for (let b = Math.floor((z - r + 400) / 20); b <= Math.floor((z + r + 400) / 20); b++) { const k = a * 1000 + b; if (!av.has(k)) av.set(k, []); av.get(k).push({ x, z, r }); } };
  avoid.forEach(o => addAvoid(o.x, o.z, o.r));
  T.pads.forEach(p => addAvoid(p.x, p.z, p.rIn + 4));
  const clear = (x, z, extra = 0) => { const list = av.get(Math.floor((x + 400) / 20) * 1000 + Math.floor((z + 400) / 20)); if (!list) return true; for (const o of list) { const rr = o.r + extra; if ((x - o.x) ** 2 + (z - o.z) ** 2 < rr * rr) return false; } return true; };
  const sq = (x, z) => Math.max(Math.abs(x), Math.abs(z)), roadD = R.roads === false ? () => 1e9 : (x, z) => Math.min(Math.abs(x), Math.abs(z));
  const villagePave = T.villageShape ? T.villageShape.pave : () => 1;
  // inside (or within m of) a village pool, pond or dug bed
  const villageWet = (x, z, m) => [...(R.village?.pools || []), ...(R.village?.digs || [])].some(p => {
    if (p.c) return Math.hypot(x - p.c[0], z - p.c[1]) < p.c[2] + m && (!p.ring || Math.hypot(x - p.c[0], z - p.c[1]) > p.ring[0] - m);
    if (p.ring) { const rho = Math.hypot(x - p.ring[0], z - p.ring[1]); return rho > p.ring[2] - m && rho < p.ring[3] + m; }
    if (p.rr) { const r = p.rr, w = r[4]; return x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m && !(x > r[0] + w + m && x < r[2] - w - m && z > r[1] + w + m && z < r[3] - w - m); }
    const r = p.r; return x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m;
  });
  // a village whose ground reaches out over its valley: nothing grows on its trails or cliffs (else as before)
  const onTrail = R.valley ? (x, z) => T.villageShape.inside(x, z) && (T.villageShape.dirt(x, z) > .1 || T.villageShape.isWall(x, z)) : () => false;
  const dry = (x, z, m = .8) => T.seaY === null || T.seaY === undefined || dh(x, z) > T.seaY + m; // above the sea
  const m4 = new BABYLON.Matrix(), q = new BABYLON.Quaternion(), S = new BABYLON.Vector3(), P = new BABYLON.Vector3();

  function fillTiles(protoParts, buffers, counts, name) {
    for (let t = 0; t < 16; t++) {
      if (!counts[t]) continue;
      protoParts.forEach((proto, pi) => {
        // Each tile gets its OWN copy of the geometry. Babylon keeps a mesh's thin-instance matrices on its geometry,
        // so tiles sharing one geometry all drew the last tile's matrices (with their own counts, reading past the end:
        // the long stray triangles, and pines/rocks/flowers in the wrong places).
        const m = new BABYLON.Mesh(`${name}_${t}_${pi}`, scene);
        BABYLON.VertexData.ExtractFromMesh(proto).applyToMesh(m);
        m.sideOrientation = proto.sideOrientation; // (which side of a face is the outside: without it the rocks and trunks from files were drawn inside out)
        m.material = proto.material; m.useVertexColors = proto.useVertexColors; m.hasVertexAlpha = proto.hasVertexAlpha;
        m.isVisible = true; m.setEnabled(true);
        m.thinInstanceSetBuffer('matrix', buffers[t].slice(0, counts[t] * 16), 16, true);
        m.thinInstanceRefreshBoundingInfo(false);
        m.isPickable = false; m.metadata = { type: 'terrain_decor', visualOnly: true };
        m.freezeWorldMatrix();
        meshes.push(m);
      });
    }
    protoParts.forEach(p => p.setEnabled(false));
  }

  // grass clump: 3 tapered blades, dark base, light tip
  {
    const G = R.grass, bp = [], bc = [], bi = [];
    for (let b = 0; b < 3; b++) {
      const a = b * 2.1 + .3, ox = Math.cos(a) * .08, oz = Math.sin(a) * .08, w = .05, hgt = .55 + b * .12, lean = .18;
      const dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w, base = bp.length / 3;
      bp.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + Math.cos(a) * lean, hgt, oz + Math.sin(a) * lean);
      bc.push(...G.base, 1, ...G.base, 1, ...G.tip, 1); bi.push(base, base + 1, base + 2);
    }
    const blade = new BABYLON.Mesh('terrainGrass', scene);
    const vd = new BABYLON.VertexData(); vd.positions = bp; vd.colors = bc; vd.indices = bi;
    const nrm = []; BABYLON.VertexData.ComputeNormals(bp, bi, nrm); vd.normals = nrm.map((v, i) => i % 3 === 1 ? 1 : v * .2); vd.applyToMesh(blade);
    const gm = new BABYLON.CustomMaterial('terrainGrassMat', scene); gm.backFaceCulling = false; gm.specularColor = BABYLON.Color3.Black(); gm.AddUniform('uTime', 'float', 0);
    gm.Vertex_After_WorldPosComputed(`worldPos.x += sin(uTime*1.7 + worldPos.x*0.13 + worldPos.z*0.07) * 0.16 * position.y; worldPos.z += cos(uTime*1.3 + worldPos.x*0.05 + worldPos.z*0.11) * 0.08 * position.y;`);
    gm.AddUniform('uWx', 'vec4', T.material.metadata.wx.v); // the ground's weather: wet blades darker, snowy ones white
    gm.Fragment_Custom_Diffuse(`baseColor.rgb *= mix(1.0, 0.72, uWx.x * (1.0 - uWx.y)); baseColor.rgb = mix(baseColor.rgb, vec3(0.88, 0.91, 0.95), clamp(uWx.y * 0.85, 0.0, 1.0));`);
    gm.onBindObservable.add(() => gm.getEffect()?.setFloat('uTime', performance.now() / 1000));
    scene.onBeforeRenderObservable.add(() => { if (gm._newUniformInstances) gm._newUniformInstances['float-uTime'] = performance.now() / 1000; });
    blade.material = gm; blade.useVertexColors = true; blade.hasVertexAlpha = false;
    const count = G.count, per = Math.ceil(count / 16) * 3, bufs = [...Array(16)].map(() => new Float32Array(per * 16)), cnt = new Array(16).fill(0);
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 6) {
      tries++;
      const x = (rnd() - .5) * 690, z = (rnd() - .5) * 690;
      if (sq(x, z) < R.flatHalf + 2 || roadD(x, z) < 5 || T.waterEdgeDist(x, z) < 1.2 || !dry(x, z) || onTrail(x, z)) continue;
      if (fbm(x * .02, z * .02, 3) < -.12 + rnd() * .1) continue;
      if (!clear(x, z, -1)) continue;
      const y = h(x, z), y0 = dh(x, z), sl = Math.abs(dh(x + 1, z) - y0) + Math.abs(dh(x, z + 1) - y0); if (sl > .8) continue;
      const t = tileOf(x, z); if (cnt[t] >= per) continue;
      const s = .8 + rnd() * .8; BABYLON.Quaternion.FromEulerAnglesToRef(0, rnd() * 6.28, 0, q);
      S.set(s, s * (.8 + rnd() * .6), s); P.set(x, y - .02, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); m4.copyToArray(bufs[t], cnt[t] * 16); cnt[t]++; placed++;
    }
    // the village's lawns and beds: everywhere in the courtyard that is not cobble, wall or a placed object
    const VS = T.villageShape, vg = VS ? (R.village.grass || 0) : 0;
    for (let n = 0, tr = 0; n < vg && tr < vg * 8; tr++) {
      const x = (rnd() - .5) * 2 * (R.flatHalf + 2), z = (rnd() - .5) * 2 * (R.flatHalf + 2);
      if (villagePave(x, z) > .12 || VS.dirt(x, z) > .1 || VS.isWall(x, z) || !clear(x, z, -.5) || !dry(x, z, 1.2) || (R.river && T.waterEdgeDist(x, z) < 1.2)) continue; // not on cobble or dirt yards
      if (fbm(x * .05, z * .05, 3) < -.3 + rnd() * .1) continue;
      const t = tileOf(x, z); if (cnt[t] >= per) continue;
      const s = .75 + rnd() * .7; BABYLON.Quaternion.FromEulerAnglesToRef(0, rnd() * 6.28, 0, q);
      S.set(s, s * (.8 + rnd() * .6), s); P.set(x, h(x, z) - .02, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); m4.copyToArray(bufs[t], cnt[t] * 16); cnt[t]++; n++;
    }
    const before = meshes.length;
    fillTiles([blade], bufs, cnt, 'terrainGrass');
    // grass tiles far from the camera are switched off (blades there are smaller than a pixel)
    meshes.slice(before).forEach(m => { const t = +m.name.split('_')[1]; cullTiles.push({ m, x: -262.5 + Math.floor(t / 4) * 175, z: -262.5 + (t % 4) * 175, d: 150 }); });
    let lastCull = 0;
    scene.onBeforeRenderObservable.add(() => {
      const now = performance.now(); if (now - lastCull < 400) return; lastCull = now;
      const c = scene.activeCamera?.globalPosition; if (!c) return;
      for (const g of cullTiles) { const dx = Math.max(0, Math.abs(c.x - g.x) - 87.5), dz = Math.max(0, Math.abs(c.z - g.z) - 87.5), on = dx * dx + dz * dz < g.d * g.d; if (g.m.isEnabled() !== on) g.m.setEnabled(on); }
    });
  }

  // red spider lilies (or any small flower): a stalk and six thin petals, in clumps
  function buildFlowers(F) {
    const bp = [], bc = [], bi = [], tri = (a, b, c, col) => { const o = bp.length / 3; bp.push(...a, ...b, ...c); bc.push(...col, 1, ...col, 1, ...col, 1); bi.push(o, o + 1, o + 2); };
    tri([-.02, 0, 0], [.02, 0, 0], [0, .55, 0], F.stem); tri([0, 0, -.02], [0, 0, .02], [0, .55, 0], F.stem);
    for (let i = 0; i < 6; i++) { const a = i * 1.047, cx = Math.cos(a), cz = Math.sin(a); tri([0, .55, 0], [cx * .16 - cz * .03, .6, cz * .16 + cx * .03], [cx * .26, .68, cz * .26], F.petal); }
    const flower = new BABYLON.Mesh('terrainFlower', scene), vd = new BABYLON.VertexData(), nrm = [];
    BABYLON.VertexData.ComputeNormals(bp, bi, nrm); vd.positions = bp; vd.colors = bc; vd.indices = bi; vd.normals = nrm.map((v, i) => i % 3 === 1 ? 1 : v * .2); vd.applyToMesh(flower);
    // own material: same wind as the grass, and the petals keep a faint glow of their own colour even in the dark
    const fm = new BABYLON.CustomMaterial('terrainFlowerMat', scene); fm.backFaceCulling = false; fm.specularColor = BABYLON.Color3.Black(); fm.AddUniform('uTime', 'float', 0);
    fm.Vertex_After_WorldPosComputed(`worldPos.x += sin(uTime*1.7 + worldPos.x*0.13 + worldPos.z*0.07) * 0.12 * position.y; worldPos.z += cos(uTime*1.3 + worldPos.x*0.05 + worldPos.z*0.11) * 0.06 * position.y;`);
    fm.Fragment_Before_FragColor(`color.rgb = max(color.rgb, vColor.rgb * 0.55);`);
    fm.AddUniform('uWx', 'vec4', T.material.metadata.wx.v);
    fm.Fragment_Custom_Diffuse(`baseColor.rgb *= mix(1.0, 0.75, uWx.x * (1.0 - uWx.y)); baseColor.rgb = mix(baseColor.rgb, vec3(0.88, 0.91, 0.95), clamp(uWx.y * 0.6, 0.0, 1.0));`);
    fm.onBindObservable.add(() => fm.getEffect()?.setFloat('uTime', performance.now() / 1000));
    scene.onBeforeRenderObservable.add(() => { if (fm._newUniformInstances) fm._newUniformInstances['float-uTime'] = performance.now() / 1000; });
    flower.material = fm; flower.useVertexColors = true; flower.hasVertexAlpha = false;
    const per = Math.ceil(F.count / 16) * 4, bufs = [...Array(16)].map(() => new Float32Array(per * 16)), cnt = new Array(16).fill(0);
    let placed = 0, tries = 0;
    while (placed < F.count && tries < F.count * 30) {
      tries++;
      const x = (rnd() - .5) * 680, z = (rnd() - .5) * 680;
      if (sq(x, z) < R.flatHalf + 4 || roadD(x, z) < 4 || T.waterEdgeDist(x, z) < 1 || !dry(x, z, 1.5) || onTrail(x, z)) continue;
      if (fbm(x * .03 + 40, z * .03, 3) < .18) continue; // clumps
      if (!clear(x, z, 0) || slopeAt(x, z) > .5) continue;
      const t = tileOf(x, z); if (cnt[t] >= per) continue;
      const sc = .8 + rnd() * .6; BABYLON.Quaternion.FromEulerAnglesToRef(0, rnd() * 6.28, 0, q);
      S.set(sc, sc * (.85 + rnd() * .4), sc); P.set(x, h(x, z) - .02, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); m4.copyToArray(bufs[t], cnt[t] * 16); cnt[t]++; placed++;
    }
    const VS = T.villageShape, vf = VS ? (R.village.flowers || 0) : 0;
    for (let n = 0, tr = 0; n < vf && tr < vf * 40; tr++) {
      const [X0, Z0, X1, Z1] = VS.rect, x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0);
      if (villagePave(x, z) > .05 || VS.dirt(x, z) > .1 || VS.isWall(x, z) || !clear(x, z, .3) || !dry(x, z, 1.5) || (R.river && T.waterEdgeDist(x, z) < 1)) continue;
      if (fbm(x * .08 + 40, z * .08, 3) < .12) continue; // beds
      const t = tileOf(x, z); if (cnt[t] >= per) continue;
      const sc = .75 + rnd() * .55; BABYLON.Quaternion.FromEulerAnglesToRef(0, rnd() * 6.28, 0, q);
      S.set(sc, sc * (.85 + rnd() * .4), sc); P.set(x, h(x, z) - .02, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); m4.copyToArray(bufs[t], cnt[t] * 16); cnt[t]++; n++;
    }
    fillTiles([flower], bufs, cnt, 'terrainFlower');
  }

  async function scatter(spec, ok, blockR, cast) {
    let parts;
    if (spec.build) parts = [spec.build(scene)];
    else if (spec.kit) parts = window.SamuraiKit?.protoMeshes?.(scene, spec.kit) || []; // a procedural kit plant (palms, bananas)
    else {
      const lite = window._liteGraphics && LITE_FILES.has(spec.file); // (phones: the same meshes with smaller pictures)
      const res = await BABYLON.SceneLoader.ImportMeshAsync('', lite ? '/assets/buildings/lite/' : '/assets/buildings/', spec.file, scene);
      parts = res.meshes.filter(mm => mm.getTotalVertices() > 0);
      parts.forEach(mm => { mm.setParent(null); mm.bakeCurrentTransformIntoVertices(); });
      res.meshes.filter(mm => mm.getTotalVertices() === 0).forEach(mm => mm.dispose());
    }
    if (spec.tint) parts.forEach(mm => { // darker version of the shared model, for this village only
      const m = mm.material; if (!m) return; const c = m.clone(m.name + '_tint'); mm.material = c;
      const t = new BABYLON.Color3(...spec.tint);
      if (c.albedoColor) c.albedoColor = c.albedoColor.multiply(t); if (c.diffuseColor) c.diffuseColor = c.diffuseColor.multiply(t);
    });
    // trunk circles from the model's bark, as wide as it is at body height (WalkGen.trunkCircles, as for the village's own
    // trees: the cherry trunk flares out wide at its foot, well off the pivot), made for each tree's own scale and ground
    // lift (the flare's outline changes fast with height) and widened by about the body's half-width; else one circle at
    // the pivot
    let trunk = null;
    if (spec.trunkFromMesh && globalThis.WalkGen?.trunkCircles) {
      const bark = parts.filter(mm => /bark|trunk/i.test(mm.name)), T3 = [];
      (bark.length ? bark : parts).forEach(mm => { const p = mm.getVerticesData(BABYLON.VertexBuffer.PositionKind), ix = mm.getIndices(); if (p && ix) for (const i of ix) T3.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); });
      const tris = new Float32Array(T3);
      trunk = (s, lift) => globalThis.WalkGen.trunkCircles(tris, { scale: s, lift: Math.max(0, lift) }).map(c => ({ x: c.x, z: c.z, r: c.r + .4 }));
    }
    const per = spec.count, bufs = [...Array(16)].map(() => new Float32Array(per * 16)), cnt = new Array(16).fill(0);
    let k = 0, t = 0;
    if (spec.at) for (const [x, z, yaw = 0, s = 1, y] of typeof spec.at === 'function' ? spec.at(h) : spec.at) {
      const tile = tileOf(x, z); if (cnt[tile] >= per) continue;
      BABYLON.Quaternion.FromEulerAnglesToRef(0, yaw, 0, q); S.set(s, s, s); P.set(x, y ?? h(x, z) - (spec.sink ?? 0) * s, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); m4.copyToArray(bufs[tile], cnt[tile] * 16); cnt[tile]++; k++;
      if (spec.block) addBlocker(x, z, spec.block * s);
      if (spec.blockBox) { // [halfX, halfZ] in the piece's own frame: circles of the short half-size covering it
        const [hx, hz] = spec.blockBox.map(v => v * s), r = Math.min(hx, hz), c = Math.cos(yaw), sn = Math.sin(yaw);
        const nx = Math.max(1, Math.ceil(hx / r)), nz = Math.max(1, Math.ceil(hz / r));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const lx = -hx + r + (nx > 1 ? i * (2 * hx - 2 * r) / (nx - 1) : hx - r), lz = -hz + r + (nz > 1 ? j * (2 * hz - 2 * r) / (nz - 1) : hz - r); addBlocker(x + lx * c + lz * sn, z - lx * sn + lz * c, r * 1.15); }
      }
    }
    while (!spec.at && k < spec.count && t < spec.count * 40) {
      t++;
      const x = (rnd() - .5) * 680, z = (rnd() - .5) * 680; if (!ok(x, z) || !clear(x, z, 2)) continue;
      const s = spec.scale[0] + rnd() * (spec.scale[1] - spec.scale[0]), yaw = rnd() * 6.28; BABYLON.Quaternion.FromEulerAnglesToRef(0, yaw, 0, q);
      // a view kept open (keepOut [x, z, r]: no crown (spec.crown x scale) within r of the point): the tree is drawn and
      // counted but not planted, so every other tree stays where it was
      if (spec.keepOut && spec.keepOut.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + (spec.crown || 0) * s)) { k++; addAvoid(x, z, blockR * s + 1); continue; }
      // sit on the lowest ground under the base so the downhill side never floats
      let low = h(x, z); const rr = (spec.settle || .3) * s;
      for (let a = 0; a < 8; a++) low = Math.min(low, h(x + Math.cos(a * .785) * rr, z + Math.sin(a * .785) * rr));
      S.set(s, s, s); P.set(x, low - (spec.sink ?? .15) * s, z);
      BABYLON.Matrix.ComposeToRef(S, q, P, m4); const tile = tileOf(x, z); m4.copyToArray(bufs[tile], cnt[tile] * 16); cnt[tile]++; k++;
      const circles = trunk ? trunk(s, h(x, z) - P.y) : [];
      if (circles.length) { const c = Math.cos(yaw), sn = Math.sin(yaw); for (const tr of circles) addBlocker(x + tr.x * c + tr.z * sn, z - tr.x * sn + tr.z * c, tr.r); }
      else if (!spec.soft) addBlocker(x, z, blockR * s); // (soft: ferns and flowers, walked through)
      addAvoid(x, z, blockR * s + 1);
    }
    const before = meshes.length;
    fillTiles(parts, bufs, cnt, 'terrain_' + (spec.file ? spec.file.replace('.glb', '') : spec.kit || spec.name));
    if (cast) meshes.slice(before).forEach(m => cast(m));
    return k;
  }
  const pinesPlaced = await scatter(R.pines, (x, z) => dry(x, z, 2.5) && sq(x, z) > R.flatHalf + 38 && roadD(x, z) > 9 && T.waterEdgeDist(x, z) > 4 && slopeAt(x, z) < .55 && fbm(x * .006 + 9, z * .006, 3) > -.02 && (!R.pines.only || R.pines.only(x, z)), R.pines.trunk, T.castShadow);
  const rocksPlaced = await scatter(R.rocks, (x, z) => { const s = slopeAt(x, z); return sq(x, z) > (R.rocks.minSq ?? R.flatHalf + 13) && roadD(x, z) > 7 && T.waterEdgeDist(x, z) > .5 && s > .22 && s < .9 && !onTrail(x, z); }, R.rocks.body, T.castShadow);
  if (R.deadTrees) await scatter({ ...R.deadTrees, name: 'deadTree', build: makeDeadTreeProto }, (x, z) => dry(x, z, 2) && sq(x, z) > R.flatHalf + 20 && roadD(x, z) > 8 && T.waterEdgeDist(x, z) > 3 && slopeAt(x, z) < .7, R.deadTrees.trunk, T.castShadow);
  if (R.flowers) buildFlowers(R.flowers);
  // extra scattered models (bamboo groves, cherry trees ...), optionally in clumps and switched off far away
  for (const ex of R.extras || []) {
    const before = meshes.length;
    await scatter(ex, (x, z) => {
      const q = sq(x, z); if (q < (ex.minSq ?? R.flatHalf + 20) || q > (ex.maxSq ?? 340) || roadD(x, z) < (ex.road ?? 8)) return false;
      if (T.waterEdgeDist(x, z) < (ex.water ?? 3) || slopeAt(x, z) > (ex.maxSlope ?? .55) || !dry(x, z, 2)) return false;
      if (ex.village && (villagePave(x, z) > .05 || T.villageShape?.isWall(x, z) || T.mesaBlocks(x, z) || villageWet(x, z, 2) || (T.villageShape?.dirt(x, z) ?? 0) > .02)) return false; // the village's unpaved rim, never in its sand yards or water
      if (ex.only && (!ex.only(x, z, T.waterEdgeDist(x, z)) || onTrail(x, z))) return false;
      return !ex.clump || fbm(x * ex.clump.freq + ex.clump.ox, z * ex.clump.freq, 3) > ex.clump.above;
    }, ex.body, ex.shadow === false ? null : T.castShadow);
    if (ex.cull) meshes.slice(before).forEach(m => { const t = +m.name.split('_').slice(-2)[0]; cullTiles.push({ m, x: -262.5 + Math.floor(t / 4) * 175, z: -262.5 + (t % 4) * 175, d: ex.cull }); });
  }
  T.decorBlockers = blockers;
  return { meshes, pinesPlaced, rocksPlaced };
}

// ── Water surfaces ───────────────────────────────────────
// Plain lit materials (no reflection passes, so almost free): a tiling ripple normal map scrolls along the stream,
// fast and pale on the waterfall. Spray and mist at the foot of the fall are two small particle systems.
function makeRippleNormalTex(scene) {
  const S = 128, data = new Uint8Array(S * S * 4), TAU = Math.PI * 2;
  const waves = [[3, 1, .9, .3], [1, 4, .7, 1.7], [5, -2, .45, 2.9], [-2, 7, .3, .8], [8, 3, .2, 4.1]];
  const h = (x, y) => waves.reduce((acc, [a, b, amp, ph]) => acc + amp * Math.sin(TAU * (a * x + b * y) / S + ph), 0);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let nx = -(h(x + 1, y) - h(x - 1, y)) * 1.6, ny = -(h(x, y + 1) - h(x, y - 1)) * 1.6, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * S + x) * 4; data[k] = (nx * .5 + .5) * 255; data[k + 1] = (ny * .5 + .5) * 255; data[k + 2] = (nz * .5 + .5) * 255; data[k + 3] = 255;
  }
  const t = new BABYLON.RawTexture(data, S, S, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, true, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return t;
}
function softDotTex(scene) {
  const t = new BABYLON.DynamicTexture('waterSprayTex', { width: 64, height: 64 }, scene, false), c = t.getContext();
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); t.update(); t.hasAlpha = true; return t;
}
// The water's depth under its own surface, from the ground as drawn (Nov 3): one small texture over the stream, river, pool
// and pond, so the water fades out where it gets shallow instead of ending in a hard sheet over the ground. Each cell takes
// the level of the water nearest it (a stream or river point's; the pool's and pond's inside their shores), stored as
// (level - ground + 1) / 4 (-1 .. 3 m in 1.6 cm steps). refresh() works it out again when the ground changes (yards).
function waterDepthMap(scene, Wt, groundAt) {
  const S = .6, P = Wt.pts.filter(p => p.kind !== 'fall'), reach = Wt.halfW + 4;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  const grow = (x, z, r) => { x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r); };
  P.forEach(p => grow(p.x, p.z, reach)); for (const c of [Wt.pool, Wt.pond].filter(Boolean)) grow(c.x, c.z, c.r * 1.45 + 3);
  const nx = Math.ceil((x1 - x0) / S) + 1, nz = Math.ceil((z1 - z0) / S) + 1, lev = new Float32Array(nx * nz).fill(NaN), best = new Float32Array(nx * nz).fill(Infinity);
  const stamp = (cx, cz, r, w, from) => {
    const i0 = Math.max(0, Math.floor((cx - r - x0) / S)), i1 = Math.min(nx - 1, Math.ceil((cx + r - x0) / S));
    const j0 = Math.max(0, Math.floor((cz - r - z0) / S)), j1 = Math.min(nz - 1, Math.ceil((cz + r - z0) / S));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(x0 + i * S - cx, z0 + j * S - cz), k = j * nx + i; if (d <= r && d - from < best[k]) { best[k] = d - from; lev[k] = w; } }
  };
  P.forEach(p => stamp(p.x, p.z, reach, p.w, 0));
  for (const c of [Wt.pool, Wt.pond].filter(Boolean)) stamp(c.x, c.z, c.r * 1.45 + 3, c.w, c.r);
  const data = new Uint8Array(nx * nz * 4);
  const tex = new BABYLON.RawTexture(data, nx, nz, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, false, false, BABYLON.Texture.BILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
  const refresh = () => {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, g = Number.isNaN(lev[k]) ? null : groundAt(x0 + i * S, z0 + j * S);
      data[k * 4] = g == null ? 0 : Math.round(255 * Math.min(1, Math.max(0, (lev[k] - g + 1) / 4))); data[k * 4 + 3] = 255;
    }
    tex.update(data);
  };
  refresh();
  return { tex, box: new BABYLON.Vector4(x0 - S / 2, z0 - S / 2, nx * S, nz * S), refresh, at: (x, z) => { const i = Math.round((x - x0) / S), j = Math.round((z - z0) / S); return i < 0 || j < 0 || i >= nx || j >= nz ? null : data[(j * nx + i) * 4] / 255 * 4 - 1; } };
}
// the same picture for one flat piece of water (a canal, a moat, a pond) over the ground in a box
function flatDepthMap(scene, x0, z0, x1, z1, y, groundAt) {
  const S = Math.max(.4, Math.max(x1 - x0, z1 - z0) / 320), nx = Math.ceil((x1 - x0) / S) + 1, nz = Math.ceil((z1 - z0) / S) + 1, data = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 4; data[k] = Math.round(255 * Math.min(1, Math.max(0, (y - groundAt(x0 + i * S, z0 + j * S) + 1) / 4))); data[k + 3] = 255; }
  const tex = new BABYLON.RawTexture(data, nx, nz, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, false, false, BABYLON.Texture.BILINEAR_SAMPLINGMODE); tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
  return { tex, box: new BABYLON.Vector4(x0 - S / 2, z0 - S / 2, nx * S, nz * S) };
}
// Soft ripples for the stream, river, pool and pond: tileable value noise (four octaves) as a normal map, so the light
// breaks into small glints instead of the long streaks of a few crossing sine waves.
function makeNoiseNormalTex(scene) {
  const S = 256, h = new Float32Array(S * S); let seed = 1013904223;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const [cells, amp] of [[6, 1], [12, .5], [24, .26], [48, .13]]) {
    const g = Float32Array.from({ length: cells * cells }, rnd), at = (i, j) => g[(j % cells) * cells + (i % cells)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = x / S * cells, fy = y / S * cells, i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      h[y * S + x] += amp * ((at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv);
    }
  }
  const data = new Uint8Array(S * S * 4), k = 9;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = -(h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * k, ny = -(h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k, l = Math.hypot(nx, ny, 1), o = (y * S + x) * 4;
    data[o] = (nx / l * .5 + .5) * 255; data[o + 1] = (ny / l * .5 + .5) * 255; data[o + 2] = (1 / l * .5 + .5) * 255; data[o + 3] = 255;
  }
  const t = new BABYLON.RawTexture(data, S, S, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, true, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return t;
}
// The stream, river, pool and pond (Nov 3, Miguel: "the water looks really fake and it also looks like its floating in the
// air"): clear where it is shallow and gone at its edge, darker as it deepens, the sky's colour off it at a glancing look
// (uSky follows the fog colour: dark at night), soft ripples (the noise normal map drifting with the flow, a second, bigger
// layer drifting with the wind), small sun and moon glints kept over the alpha. One depth read and one more noise read per
// water pixel.
function makeWaterMaterial(scene, name, depth, noiseTex, flow, look = {}) {
  const c3 = (a, b) => `vec3(${(a || b).join(', ')})`;
  const m = new BABYLON.CustomMaterial(name, scene), sky = new BABYLON.Color3(.5, .6, .7);
  m.diffuseColor = new BABYLON.Color3(1, 1, 1); m.emissiveColor = new BABYLON.Color3(0, 0, 0);
  m.specularColor = new BABYLON.Color3(.75, .78, .75); m.specularPower = 320; m.useSpecularOverAlpha = true;
  m.alpha = .999; m.backFaceCulling = false;
  const b = noiseTex.clone(); b.level = .35; m.bumpTexture = b;
  m.AddUniform('uWDepth', 'sampler2D', depth.tex); m.AddUniform('uWNoise', 'sampler2D', noiseTex); m.AddUniform('uWBox', 'vec4', depth.box);
  m.AddUniform('uSky', 'vec3', sky); m.AddUniform('uWTime', 'float', 0);
  m.Fragment_Definitions(`float wDepth(vec2 p){ return texture2D(uWDepth, clamp((p - uWBox.xy) / uWBox.zw, 0.0, 1.0)).r * 4.0 - 1.0; }`);
  m.Fragment_Before_Lights(`
    { float fadeR = 1.0 / (1.0 + length(vEyePosition.xyz - vPositionW) * 0.025);
      vec3 n2 = texture2D(uWNoise, vPositionW.xz / 17.0 + vec2(uWTime * 0.011, -uWTime * 0.008)).xyz * 2.0 - 1.0;
      normalW = normalize(normalW + vec3(n2.x, 0.0, n2.y) * 0.3 * fadeR); }
  `);
  m.Fragment_Custom_Diffuse(`diffuseColor = mix(${c3(look.shallow, [0.2, 0.31, 0.27])}, ${c3(look.deep, [0.05, 0.15, 0.18])}, smoothstep(0.1, 1.5, wDepth(vPositionW.xz)));${look.foam || ''}`);
  m.Fragment_Custom_Alpha(`alpha = 0.9 * smoothstep(0.02, 1.2, wDepth(vPositionW.xz));`);
  m.Fragment_Before_Fog(`
    { vec3 eW = normalize(vEyePosition.xyz - vPositionW), rW = reflect(-eW, normalW);
      float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(normalW, eW), 0.0, 1.0), 5.0), edge = smoothstep(0.0, 0.1, wDepth(vPositionW.xz));
      vec3 skyR = mix(uSky, uSky * vec3(0.72, 0.86, 1.08) + vec3(0.0, 0.015, 0.04), smoothstep(0.0, 0.7, rW.y));
      color.rgb = mix(color.rgb, skyR, fr * 0.85);
      color.a = max(color.a, fr * 0.9 * edge); }
  `);
  m.metadata = { perfKeepLive: true };
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    b.vOffset -= dt * flow; sky.copyFrom(scene.fogColor);
    if (m._newUniformInstances) m._newUniformInstances['float-uWTime'] = performance.now() / 1000;
  });
  m.onBindObservable.add(() => m.getEffect()?.setFloat('uWTime', performance.now() / 1000));
  return m;
}
function buildWater(scene, Wt, depth) {
  const meshes = [], normalTex = makeRippleNormalTex(scene);
  const mk = (name, diffuse, emissive, alpha, scale) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = new BABYLON.Color3(...diffuse); m.emissiveColor = new BABYLON.Color3(...emissive);
    m.specularColor = new BABYLON.Color3(.85, .88, .85); m.specularPower = 90; m.alpha = alpha;
    const b = normalTex.clone(); b.uScale = scale[0]; b.vScale = scale[1]; b.level = .55; m.bumpTexture = b;
    m.backFaceCulling = false;
    return m;
  };
  const noiseTex = makeNoiseNormalTex(scene), waterMat = makeWaterMaterial(scene, 'waterMat', depth, noiseTex, .12), pondMat = makeWaterMaterial(scene, 'pondWaterMat', depth, noiseTex, .02);
  const fallMat = mk('waterfallMat', [.5, .64, .7], [.13, .18, .21], .9, [1, 1]);
  // ribbon between two sample indices; uv: u across (metres / 6), v along (metres / 6)
  function ribbon(name, i0, i1, mat, widen = .8) {
    const pos = [], uv = [], idx = [], P = Wt.pts, hw = Wt.halfW + widen;
    let v = 0;
    for (let i = i0; i <= i1; i++) {
      const p = P[i]; if (i > i0) { const q = P[i - 1]; v += Math.hypot(p.x - q.x, p.z - q.z, p.w - q.w) / 6; }
      pos.push(p.x - p.dz * hw, p.w, p.z + p.dx * hw, p.x + p.dz * hw, p.w, p.z - p.dx * hw);
      uv.push(0, v, hw * 2 / 6, v);
      if (i > i0) { const b = (i - i0) * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
    }
    const m = new BABYLON.Mesh(name, scene), vd = new BABYLON.VertexData(), nrm = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
    vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv; vd.applyToMesh(m);
    m.material = mat; return m;
  }
  function disc(name, c, mat) {
    const m = BABYLON.MeshBuilder.CreateDisc(name, { radius: c.r * (c === Wt.pool ? 1.2 : 1.45) + 1.4, tessellation: 48 }, scene); // the bank draws the shoreline
    m.rotation.x = Math.PI / 2; m.position.set(c.x, c.w, c.z); m.material = mat;
    const p = m.getVerticesData(BABYLON.VertexBuffer.PositionKind), uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] / 6, p[i + 1] / 6); // ripples in metres, like the river's
    m.setVerticesData(BABYLON.VertexBuffer.UVKind, uv);
    return m;
  }
  const P = Wt.pts, last = P.length - 1;
  meshes.push(ribbon('waterStream', 0, Wt.iLip, waterMat));
  const iFallEnd = Math.min(Wt.iPool, P.findIndex((p, i) => i > Wt.iLip && p.inPool) + 1 || Wt.iPool);
  Wt.iFallEnd = iFallEnd;
  meshes.push(ribbon('waterFall', Wt.iLip, iFallEnd, fallMat, 1.0));
  // the river ribbon starts at the pool's edge and ends inside the pond (less double-layered water); a river brought
  // down to its pond's level ends just past the shoreline (over the pond's water it would lie on it, layer over layer)
  const near = (p, c, f) => Math.hypot(p.x - c.x, p.z - c.z) < c.r * f;
  let iRiver0 = Wt.iPool; while (iRiver0 < last && near(P[iRiver0], Wt.pool, .85)) iRiver0++;
  let iRiver1 = last; while (iRiver1 > iRiver0 && near(P[iRiver1], Wt.pond, .35)) iRiver1--;
  if (Wt.iShore > iRiver0) iRiver1 = Math.min(iRiver1, Wt.iShore);
  meshes.push(ribbon('waterRiver', Math.max(Wt.iPool, iRiver0 - 1), Math.min(last, iRiver1 + 1), waterMat));
  meshes.push(disc('waterPool', Wt.pool, pondMat));
  meshes.push(disc('waterPond', Wt.pond, pondMat));
  meshes.forEach(m => { m.isPickable = false; m.receiveShadows = true; m.metadata = { type: 'terrain_water', visualOnly: true, walkLightOff: m.material !== fallMat }; m.alphaIndex = 10; m.freezeWorldMatrix(); });
  // flow: the stream ripples drift downstream, the fall pours
  const fb = fallMat.bumpTexture; fb.uScale = 3.5; fb.vScale = .45; fb.level = 1.6;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    fb.vOffset -= dt * 1.4;
  });
  // spray + mist where the fall hits the pool
  const tex = softDotTex(scene), hit = P[Math.max(Wt.iLip, iFallEnd - 1)];
  const at = new BABYLON.Vector3(hit.x, Wt.pool.w + .2, hit.z);
  const spray = new BABYLON.ParticleSystem('waterfallSpray', 160, scene);
  spray.particleTexture = tex; spray.emitter = at.clone();
  spray.minEmitBox = new BABYLON.Vector3(-2.5, 0, -2.5); spray.maxEmitBox = new BABYLON.Vector3(2.5, .3, 2.5);
  spray.color1 = new BABYLON.Color4(.92, .96, 1, .55); spray.color2 = new BABYLON.Color4(.85, .92, .96, .35); spray.colorDead = new BABYLON.Color4(.9, .95, 1, 0);
  spray.minSize = .5; spray.maxSize = 1.6; spray.minLifeTime = .7; spray.maxLifeTime = 1.5; spray.emitRate = 110;
  spray.direction1 = new BABYLON.Vector3(-1.5, 3.5, -1.5); spray.direction2 = new BABYLON.Vector3(1.5, 6, 1.5); spray.gravity = new BABYLON.Vector3(0, -7, 0);
  spray.minEmitPower = .8; spray.maxEmitPower = 1.6; spray.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD; spray.start();
  const mist = new BABYLON.ParticleSystem('waterfallMist', 40, scene);
  mist.particleTexture = tex; mist.emitter = at.clone();
  mist.minEmitBox = new BABYLON.Vector3(-4, 0, -4); mist.maxEmitBox = new BABYLON.Vector3(4, 1, 4);
  mist.color1 = new BABYLON.Color4(.9, .94, .97, .16); mist.color2 = new BABYLON.Color4(.85, .9, .95, .1); mist.colorDead = new BABYLON.Color4(.9, .94, .97, 0);
  mist.minSize = 4; mist.maxSize = 8; mist.minLifeTime = 3; mist.maxLifeTime = 5; mist.emitRate = 9;
  mist.direction1 = new BABYLON.Vector3(-.4, .5, -.4); mist.direction2 = new BABYLON.Vector3(.4, 1.1, .4); mist.minEmitPower = .4; mist.maxEmitPower = .9;
  mist.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD; mist.start();
  return meshes;
}

// A valley's river (makeRiver): one ribbon a little wider than its water (the banks draw the shoreline), white over the rapids.
function buildRiver(scene, Wt, depth, R) {
  const z = R.rapids?.z, foam = z ? `
    { float rk = smoothstep(${(z[0] - 5).toFixed(1)}, ${(z[0] + 2).toFixed(1)}, vPositionW.z) * (1.0 - smoothstep(${z[1].toFixed(1)}, ${(z[1] + 9).toFixed(1)}, vPositionW.z));
      if (rk > 0.0) { vec2 fp = vPositionW.xz * vec2(0.16, 0.05) - vec2(0.0, uWTime * 0.16); float fm = texture2D(uWNoise, fp).r * 0.6 + texture2D(uWNoise, fp * 2.3 + 0.37).g * 0.4;
        diffuseColor = mix(diffuseColor, vec3(0.86, 0.93, 0.92), rk * smoothstep(0.5, 0.62, fm) * 0.85); } }` : '';
  const m = makeWaterMaterial(scene, 'riverWaterMat', depth, makeNoiseNormalTex(scene), .16, { shallow: R.shallow, deep: R.deep, foam });
  const pos = [], uv = [], idx = [], nrm = [], hw = Wt.halfW + 3.4, P = Wt.pts.filter((_, i) => i % 2 === 0); let v = 0;
  P.forEach((p, i) => {
    if (i) v += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) / 6;
    pos.push(p.x - p.dz * hw, p.w, p.z + p.dx * hw, p.x + p.dz * hw, p.w, p.z - p.dx * hw); uv.push(0, v, hw / 3, v); nrm.push(0, 1, 0, 0, 1, 0);
    if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
  });
  const g = new BABYLON.Mesh('waterRiver', scene), vd = new BABYLON.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv; vd.applyToMesh(g);
  g.material = m; g.isPickable = false; g.receiveShadows = true; g.metadata = { type: 'terrain_water', visualOnly: true, walkLightOff: true }; g.alphaIndex = 10; g.freezeWorldMatrix();
  return [g];
}

// Still water in the village's canals and ponds (recipe.village.pools: [{ r: [x0, z0, x1, z1], y }]): flat rippling planes
// over the dug beds (village.digs), like the stream's water.
function buildPools(scene, pools, groundAt) {
  // the same water as the stream's and the ponds' (makeWaterMaterial): clear at the edge, darker with depth, the sky on it
  const noise = makeNoiseNormalTex(scene), look = p => {
    const c = p.c || [(p.r[0] + p.r[2]) / 2, (p.r[1] + p.r[3]) / 2], hx = p.c ? p.c[2] : (p.r[2] - p.r[0]) / 2, hz = p.c ? p.c[2] : (p.r[3] - p.r[1]) / 2;
    return makeWaterMaterial(scene, p.hole ? 'streamWaterMat' : 'canalWaterMat', flatDepthMap(scene, c[0] - hx - 1, c[1] - hz - 1, c[0] + hx + 1, c[1] + hz + 1, p.y, groundAt), noise, .04, p.hole ? { shallow: [.16, .34, .33], deep: [.04, .19, .22] } : {});
  };
  return pools.map((p, i) => {
    let g; // a rectangle (r), or a disc (c: [x, z, radius]; a moat: the ground hides all but the ring)
    if (p.hole) { // a ring stream round lower ground: only the ring is water
      const A = [], B = []; for (let k = 0; k <= 128; k++) { const a = k / 128 * Math.PI * 2; for (const [L, q] of [[A, p.ring[0]], [B, p.ring[1]]]) L.push(new BABYLON.Vector3(p.c[0] + Math.cos(a) * q, p.y, p.c[1] + Math.sin(a) * q)); }
      g = BABYLON.MeshBuilder.CreateRibbon('canalWater_' + i, { pathArray: [A, B] }, scene); const w = g.getVerticesData('position'), uv = []; for (let k = 0; k < w.length; k += 3) uv.push(w[k] / 5, w[k + 2] / 5); g.setVerticesData('uv', uv); }
    else if (p.c) { g = BABYLON.MeshBuilder.CreateDisc('canalWater_' + i, { radius: p.c[2], tessellation: 96 }, scene); g.rotation.x = Math.PI / 2; g.position.set(p.c[0], p.y, p.c[1]); }
    else { const [x0, z0, x1, z1] = p.r; g = BABYLON.MeshBuilder.CreateGround('canalWater_' + i, { width: x1 - x0, height: z1 - z0 }, scene); g.position.set((x0 + x1) / 2, p.y, (z0 + z1) / 2); } { const u = g.getVerticesData('uv'); if (!p.hole) { const s = p.c ? p.c[2] / 3 : 1, a = p.r ? (p.r[2] - p.r[0]) / 6 : s, b = p.r ? (p.r[3] - p.r[1]) / 6 : s; for (let k = 0; k < u.length; k += 2) { u[k] *= a; u[k + 1] *= b; } g.setVerticesData('uv', u); } } g.material = look(p); g.isPickable = false; g.receiveShadows = true;
    g.metadata = { type: 'terrain_water', visualOnly: true, walkLightOff: true }; g.alphaIndex = 10; g.freezeWorldMatrix();
    return g;
  });
}

// ── Fireflies ────────────────────────────────────────────
// Small lights drifting over the grass after dark (recipe.fireflies), one particle system; setNight(true / false) from
// village.html's lights.
function buildFireflies(scene, T, spots) {
  const total = spots.reduce((n, s) => n + s[3], 0), ps = new BABYLON.ParticleSystem('terrainFireflies', total, scene); let on = false;
  ps.particleTexture = softDotTex(scene); ps.emitter = BABYLON.Vector3.Zero(); ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
  ps.startPositionFunction = (world, p) => { let k = Math.random() * total, s = spots[0]; for (const q of spots) { if (k < q[3]) { s = q; break; } k -= q[3]; } const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * s[2], x = s[0] + Math.cos(a) * d, z = s[1] + Math.sin(a) * d; p.set(x, T.heightAt(x, z) + .4 + Math.random() * 3.2, z); };
  ps.startDirectionFunction = (world, d) => d.set(Math.random() - .5, (Math.random() - .5) * .5, Math.random() - .5);
  ps.minEmitPower = .3; ps.maxEmitPower = .9; ps.minLifeTime = 3; ps.maxLifeTime = 6; ps.emitRate = total / 4.5; ps.gravity = BABYLON.Vector3.Zero(); ps.minSize = .16; ps.maxSize = .3; ps.updateSpeed = .012;
  for (const [t, a] of [[0, 0], [.18, .95], [.34, .15], [.52, .9], [.7, .2], [.86, .85], [1, 0]]) ps.addColorGradient(t, new BABYLON.Color4(.85, 1, .38, a));
  return { ps, setNight(v) { if (v === on) return; on = v; if (v) ps.start(); else ps.stop(); } };
}

// ── Birds ────────────────────────────────────────────────
// A few small flocks circling high over the village (recipe.birds: { flocks, perFlock, color } or false). One mesh of
// thin instances (one draw call); each bird is a V of two wings, flapped by squashing its instance matrix in height, so
// a frame costs ~25 matrix updates. setVisible(false) roosts them (night, storms).
function buildBirds(scene, T, B) {
  const flocks = B.flocks ?? 3, per = B.perFlock ?? 8, rnd = rng((T.recipe.seed || 1) * 31 + 7), col = B.color || [.08, .07, .07];
  const m = new BABYLON.Mesh('villageBirds', scene), vd = new BABYLON.VertexData();
  vd.positions = [0, 0, .32, 0, 0, -.34, -.95, .28, -.12, .95, .28, -.12, 0, 0, -.34, -.16, 0, -.62, .16, 0, -.62];
  vd.indices = [0, 1, 2, 0, 3, 1, 4, 5, 6]; const nrm = []; BABYLON.VertexData.ComputeNormals(vd.positions, vd.indices, nrm); vd.normals = nrm; vd.applyToMesh(m);
  const mat = new BABYLON.StandardMaterial('villageBirdsMat', scene);
  mat.diffuseColor = new BABYLON.Color3(...col); mat.emissiveColor = new BABYLON.Color3(...col.map(v => v * .6)); mat.specularColor = BABYLON.Color3.Black();
  mat.backFaceCulling = false; mat.freeze(); m.material = mat; m.isPickable = false; m.metadata = { type: 'visual_backdrop', visualOnly: true };
  const F = [];
  for (let f = 0; f < flocks; f++) {
    const a0 = rnd() * 6.28, r = 50 + rnd() * 90, cx = Math.cos(a0) * (20 + rnd() * 60), cz = Math.sin(a0) * (20 + rnd() * 60);
    const ground = Math.max(0, T.heightAt(cx, cz) ?? 0);
    F.push({ cx, cz, r, y: ground + 38 + rnd() * 30, w: (.035 + rnd() * .03) * (rnd() < .5 ? -1 : 1), a: rnd() * 6.28,
      birds: [...Array(per)].map((_, i) => ({ dx: (rnd() - .5) * 14, dy: (rnd() - .5) * 5, dz: -i * 2.4 - rnd() * 2, ph: rnd() * 6.28, rate: 7 + rnd() * 3, s: 1.3 + rnd() * .5, glide: rnd() * 20 })) });
  }
  const n = flocks * per, buf = new Float32Array(n * 16), M4 = new BABYLON.Matrix(), q = new BABYLON.Quaternion(), S = new BABYLON.Vector3(), P = new BABYLON.Vector3();
  m.thinInstanceSetBuffer('matrix', buf, 16, false); m.alwaysSelectAsActiveMesh = true;
  let visible = true, t0 = performance.now();
  scene.onBeforeRenderObservable.add(() => {
    if (!visible) return;
    const t = (performance.now() - t0) / 1000; let k = 0;
    for (const fl of F) {
      const ang = fl.a + t * fl.w, fx = fl.cx + Math.cos(ang) * fl.r, fz = fl.cz + Math.sin(ang) * fl.r, heading = Math.atan2(-Math.sin(ang) * Math.sign(fl.w), Math.cos(ang) * Math.sign(fl.w));
      const ch = Math.cos(heading), sh = Math.sin(heading);
      for (const b of fl.birds) {
        const cyc = (t + b.glide) % 9, flap = cyc < 6 ? Math.cos(t * b.rate + b.ph) : .55; // flap, then a short glide
        P.set(fx + b.dx * ch + b.dz * sh, fl.y + b.dy + Math.sin(t * .7 + b.ph) * 1.2, fz - b.dx * sh + b.dz * ch);
        BABYLON.Quaternion.FromEulerAnglesToRef(0, heading, Math.sin(ang * 2) * .15, q); S.set(b.s, b.s * flap, b.s);
        BABYLON.Matrix.ComposeToRef(S, q, P, M4); M4.copyToArray(buf, 16 * k++);
      }
    }
    m.thinInstanceBufferUpdated('matrix');
  });
  return { mesh: m, setVisible(v) { if (v === visible) return; visible = v; m.setEnabled(v); } };
}

// ── Cliff waterfalls and valley mist (mesa villages) ──────────
// Waterfalls are found where flat ground ends in a tall cliff facing the village (recipe.falls: how many, in which
// ring, how tall at least, how far apart); each is a ribbon laid down the rock face from the lip, streaks pouring,
// with spray-mist at the foot. Returns [{ x, z, top, bottom }] (the sound follows them).
function buildFalls(scene, T, F) {
  const h = T.heightAt, rnd = rng(T.recipe.seed * 13 + 5), cands = [], out = [];
  const grad = (x, z) => [(h(x + 1.5, z) - h(x - 1.5, z)) / 3, (h(x, z + 1.5) - h(x, z - 1.5)) / 3];
  for (let x = -336; x <= 336; x += 6) for (let z = -336; z <= 336; z += 6) {
    const r = Math.hypot(x, z); if (r < F.ring[0] || r > F.ring[1]) continue;
    const [gx, gz] = grad(x, z); if (Math.hypot(gx, gz) > .4) continue; // the lip: fairly flat ground on top
    const ux = -x / r, uz = -z / r, y = h(x, z), y1 = h(x + ux * 10, z + uz * 10), y2 = h(x + ux * 40, z + uz * 40);
    if (y < -15 || y - y1 < 8 || y - y2 < F.minDrop) continue; // a cliff right in front, towards the village
    cands.push({ x, z, ux, uz, score: y - y2 + rnd() * 6 });
  }
  cands.sort((a, b) => b.score - a.score);
  const tex = new BABYLON.DynamicTexture('fallStreakTex', { width: 64, height: 256 }, scene, true), c = tex.getContext(), img = c.createImageData(64, 256), r2 = rng(77);
  const col = [...Array(64)].map(() => .45 + .55 * r2());
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const k = (y * 64 + x) * 4, edge = Math.min(1, Math.min(x, 63 - x) / 9), a = col[x] * (.7 + .3 * Math.sin(y * .1 + x * 1.7)) * edge;
    img.data[k] = 235; img.data[k + 1] = 244; img.data[k + 2] = 250; img.data[k + 3] = Math.round(255 * a);
  }
  c.putImageData(img, 0, 0); tex.update(); tex.hasAlpha = true; tex.wrapU = tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  const mat = new BABYLON.StandardMaterial('cliffFallMat', scene);
  mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.diffuseColor = new BABYLON.Color3(.85, .92, .97);
  mat.emissiveColor = new BABYLON.Color3(.32, .38, .44); mat.specularColor = new BABYLON.Color3(.3, .3, .3); mat.backFaceCulling = false;
  mat.transparencyMode = BABYLON.Material.MATERIAL_ALPHABLEND; mat.disableDepthWrite = true;
  const dot = softDotTex(scene);
  for (const cd of cands) {
    if (out.length >= F.count) break;
    if (out.some(o => Math.hypot(o.lx - cd.x, o.lz - cd.z) < F.spacing)) continue;
    // walk from the lip down the face (small steps, steered downhill), the ribbon 0.7 m off the rock
    let px = cd.x, pz = cd.z, dx = cd.ux, dz = cd.uz, flat = 0;
    const P = [], y0 = h(px, pz);
    for (let n = 0; n < 400; n++) {
      const [gx, gz] = grad(px, pz), gl = Math.hypot(gx, gz), y = h(px, pz);
      if (gl > .05) { dx = dx * .7 - gx / gl * .3; dz = dz * .7 - gz / gl * .3; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
      const nl = Math.hypot(gx, 1, gz); P.push([px - gx / nl * .7, y + .7 / nl, pz - gz / nl * .7]);
      flat = gl < .3 && y0 - y > 10 ? flat + 1 : 0;
      if (flat > 5 || y < -46) break;
      const st = gl > 2 ? .35 : .9; px += dx * st; pz += dz * st;
    }
    if (P.length < 8 || y0 - P[P.length - 1][1] < F.minDrop * .8) continue;
    const w = F.width[0] + rnd() * (F.width[1] - F.width[0]), pos = [], uv = [], idx = [];
    let v = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], tx = b[0] - a[0], tz = b[2] - a[2], tl = Math.hypot(tx, tz) || 1;
      const sx = -tz / tl * w / 2, sz = tx / tl * w / 2, spread = 1 + .5 * i / P.length;
      if (i) v += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]) / 14;
      pos.push(P[i][0] - sx * spread, P[i][1], P[i][2] - sz * spread, P[i][0] + sx * spread, P[i][1], P[i][2] + sz * spread);
      uv.push(0, v, w / 6, v);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const m = new BABYLON.Mesh('cliffFall_' + out.length, scene), vd = new BABYLON.VertexData(), nrm = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, nrm); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv; vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.alphaIndex = 12; m.metadata = { type: 'terrain_water', visualOnly: true }; m.freezeWorldMatrix();
    const foot = P[P.length - 1], ps = new BABYLON.ParticleSystem('cliffFallMist_' + out.length, 30, scene);
    ps.particleTexture = dot; ps.emitter = new BABYLON.Vector3(foot[0], foot[1] + 1, foot[2]);
    ps.minEmitBox = new BABYLON.Vector3(-w / 2, 0, -w / 2); ps.maxEmitBox = new BABYLON.Vector3(w / 2, 2, w / 2);
    ps.color1 = new BABYLON.Color4(.92, .96, 1, .22); ps.color2 = new BABYLON.Color4(.85, .9, .96, .14); ps.colorDead = new BABYLON.Color4(.9, .95, 1, 0);
    ps.minSize = 6; ps.maxSize = 13; ps.minLifeTime = 3; ps.maxLifeTime = 5.5; ps.emitRate = 7;
    ps.direction1 = new BABYLON.Vector3(-.5, .6, -.5); ps.direction2 = new BABYLON.Vector3(.5, 1.4, .5); ps.minEmitPower = .5; ps.maxEmitPower = 1.2;
    ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD; ps.start();
    const mid = P[Math.floor(P.length / 2)];
    out.push({ x: mid[0], z: mid[2], lx: cd.x, lz: cd.z, top: y0, bottom: foot[1], mesh: m });
  }
  scene.onBeforeRenderObservable.add(() => { tex.vOffset -= Math.min(.05, scene.getEngine().getDeltaTime() / 1000) * 1.3; });
  return out;
}
// Fog banks drifting along the ground (recipe.groundFog { area: [x0, z0, x1, z1], y: [lo, hi], count, size: [a, b],
// color, alpha }): a particle system of big soft billboards that fade in, wander slowly and fade out.
function buildGroundFog(scene, G) {
  const S = 128, t = new BABYLON.DynamicTexture('groundFogTex', { width: S, height: S }, scene, true), c = t.getContext(), img = c.createImageData(S, S);
  const { perlin } = makeNoise(777);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S - .5, v = y / S - .5, r = Math.hypot(u, v) * 2, n = perlin(x / 22, y / 22) * .5 + perlin(x / 9, y / 9) * .25;
    const a = Math.max(0, Math.min(1, (1 - r) * 1.3 + n)) * Math.max(0, 1 - r) ** .8, k = (y * S + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * a);
  }
  c.putImageData(img, 0, 0); t.update(); t.hasAlpha = true;
  const ps = new BABYLON.ParticleSystem('groundFog', G.count || 260, scene), [x0, z0, x1, z1] = G.area, [ylo, yhi] = G.y || [.4, 2.6];
  ps.particleTexture = t; ps.emitter = new BABYLON.Vector3(0, 0, 0);
  ps.minEmitBox = new BABYLON.Vector3(x0, ylo, z0); ps.maxEmitBox = new BABYLON.Vector3(x1, yhi, z1);
  const col = G.color || [.5, .44, .66], a = G.alpha ?? .22;
  ps.addColorGradient(0, new BABYLON.Color4(...col, 0)); ps.addColorGradient(.25, new BABYLON.Color4(...col, a));
  ps.addColorGradient(.75, new BABYLON.Color4(...col, a)); ps.addColorGradient(1, new BABYLON.Color4(...col, 0));
  ps.minSize = G.size?.[0] ?? 8; ps.maxSize = G.size?.[1] ?? 18; ps.minLifeTime = 26; ps.maxLifeTime = 44;
  ps.emitRate = (G.count || 260) / 35; ps.direction1 = new BABYLON.Vector3(-.5, 0, -.3); ps.direction2 = new BABYLON.Vector3(.6, .04, .4);
  ps.minEmitPower = .2; ps.maxEmitPower = .6; ps.minAngularSpeed = -.05; ps.maxAngularSpeed = .05; ps.minInitialRotation = 0; ps.maxInitialRotation = 6.28;
  ps.gravity = BABYLON.Vector3.Zero(); ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD; ps.updateSpeed = .016;
  ps.preWarmCycles = 160; ps.preWarmStepOffset = 14; // full of fog from the first frame
  ps.start(); return ps;
}

// Mist lying in the ravine (recipe.mist): a few huge soft cloud layers at fixed heights, drifting slowly. Lit by the
// scene (dark at night) with a little glow of their own, so the valley keeps a faint blue shimmer after dark.
function buildMist(scene, M) {
  const S = 256, mk = (i) => {
    const t = new BABYLON.DynamicTexture('valleyMistTex_' + i, { width: S, height: S }, scene, true), c = t.getContext(), img = c.createImageData(S, S);
    const { perlin } = makeNoise(4242 + i * 17), per = (x, y, f) => { // tileable noise: blend of four shifted copies
      const u = x / S, v = y / S, n = (a, b) => perlin(a * f, b * f);
      return n(u, v) * (1 - u) * (1 - v) + n(u + 1, v) * u * (1 - v) + n(u, v + 1) * (1 - u) * v + n(u + 1, v + 1) * u * v;
    };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = per(x, y, 4) * .6 + per(x, y, 8) * .3 + per(x, y, 16) * .15, a = Math.min(1, Math.max(0, .55 + n * 1.6));
      const k = (y * S + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * a);
    }
    c.putImageData(img, 0, 0); t.update(); t.hasAlpha = true; t.wrapU = t.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE; return t;
  };
  const layers = M.layers.map(([y, alpha], i) => {
    const g = BABYLON.MeshBuilder.CreateGround('valleyMist_' + i, { width: 1500, height: 1500, subdivisions: 1 }, scene);
    g.position.y = y; g.isPickable = false; g.metadata = { type: 'visual_backdrop', visualOnly: true };
    const m = new BABYLON.StandardMaterial('valleyMistMat_' + i, scene), tx = mk(i);
    tx.uScale = tx.vScale = 7 + i * 2.3; tx.uOffset = i * .37; tx.vOffset = i * .61;
    m.diffuseTexture = tx; m.useAlphaFromDiffuseTexture = true; m.diffuseColor = new BABYLON.Color3(...M.color);
    m.emissiveColor = new BABYLON.Color3(...M.color.map(v => v * (M.glow ?? .3))); m.specularColor = BABYLON.Color3.Black();
    m.alpha = alpha; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = BABYLON.Material.MATERIAL_ALPHABLEND;
    g.material = m; g.alphaIndex = 5 + i; g.freezeWorldMatrix();
    return { g, tx, sp: .0016 * (1 + i * .6) };
  });
  scene.onBeforeRenderObservable.add(() => { const dt = Math.min(.05, scene.getEngine().getDeltaTime() / 1000); for (const L of layers) { L.tx.uOffset += dt * L.sp; L.tx.vOffset += dt * L.sp * .4; } });
  return layers;
}

// A gnarled dead tree (trunk and bare branches, one mesh), about 4.6 m tall at scale 1.
// ── Sea (coastal villages) ─────────────────────────────────
// Metres to the nearest shoreline (sea cells next to land) on a 4 m grid over the map: two-pass chamfer distance.
function shoreDistanceField(heightAt, seaY) {
  const cell = 4, n = Math.floor(SIZE / cell) + 1, wet = new Uint8Array(n * n), d = new Float32Array(n * n).fill(1e9);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) wet[j * n + i] = heightAt(i * cell - SIZE / 2, j * cell - SIZE / 2) < seaY ? 1 : 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; if (!wet[k]) continue;
    if ((i > 0 && !wet[k - 1]) || (i < n - 1 && !wet[k + 1]) || (j > 0 && !wet[k - n]) || (j < n - 1 && !wet[k + n])) d[k] = 0;
  }
  const a = cell, b = cell * Math.SQRT2, relax = (k, k2, w) => { if (d[k2] + w < d[k]) d[k] = d[k2] + w; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    if (i > 0) relax(k, k - 1, a);
    if (j > 0) { relax(k, k - n, a); if (i > 0) relax(k, k - n - 1, b); if (i < n - 1) relax(k, k - n + 1, b); }
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i;
    if (i < n - 1) relax(k, k + 1, a);
    if (j < n - 1) { relax(k, k + n, a); if (i < n - 1) relax(k, k + n + 1, b); if (i > 0) relax(k, k + n - 1, b); }
  }
  return { cell, n, d };
}

// One big gently-waving surface at sea level. Colour and see-through come from the depth of the ground under each
// point (a small depth texture): clear turquoise in the shallows (the sand shows through), deep blue further out,
// a moving foam line where the water meets the shore, sky tint at grazing angles, sparkle from the ripple normals.
function buildSea(scene, S, H, seaY) {
  const data = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) { const d = seaY - H[k]; data[k * 4] = Math.round(255 * Math.min(1, Math.max(0, (d + 1) / 25))); data[k * 4 + 3] = 255; }
  const depthTex = new BABYLON.RawTexture(data, N, N, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, false, false, BABYLON.Texture.BILINEAR_SAMPLINGMODE);
  depthTex.wrapU = depthTex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
  const sea = BABYLON.MeshBuilder.CreateGround('seaSurface', { width: 3200, height: 3200, subdivisions: 240 }, scene);
  sea.position.y = seaY; sea.isPickable = false; sea.metadata = { type: 'visual_backdrop', visualOnly: true, sea: true };
  const m = new BABYLON.CustomMaterial('seaMat', scene);
  m.diffuseColor = new BABYLON.Color3(1, 1, 1); m.specularColor = new BABYLON.Color3(.8, .78, .72); m.specularPower = 320;
  m.emissiveColor = new BABYLON.Color3(.0, .02, .03); m.alpha = .999; m.backFaceCulling = false;
  m.AddUniform('uDepthTex', 'sampler2D', depthTex); m.AddUniform('uTime', 'float', 0);
  const c3 = a => `vec3(${a.map(n => n.toFixed(3)).join(',')})`;
  m.Vertex_Before_PositionUpdated(`positionUpdated.y += sin(position.x*0.07 + uTime*1.05)*${(S.waves ?? .2).toFixed(3)} + sin(position.z*0.095 - uTime*0.85)*${((S.waves ?? .2) * .7).toFixed(3)} + sin((position.x + position.z)*0.23 + uTime*1.9)*0.05;`);
  // wave normals: a few travelling waves in different directions, summed (no texture, so no visible tiling)
  m.Fragment_Before_Lights(`
    vec2 wp = vPositionW.xz; float tt = uTime; vec2 g = vec2(0.0);
    const int NW = 7; vec3 W[7];
    W[0] = vec3(0.71, 0.70, 0.21); W[1] = vec3(-0.45, 0.89, 0.33); W[2] = vec3(0.95, -0.31, 0.52); W[3] = vec3(-0.83, -0.55, 0.81);
    W[4] = vec3(0.2, 0.98, 1.3); W[5] = vec3(0.6, -0.8, 2.1); W[6] = vec3(-0.98, 0.17, 3.3);
    for (int i = 0; i < NW; i++) { float k = W[i].z, ph = dot(W[i].xy, wp) * k + tt * sqrt(9.8 * k) * 0.55 + float(i) * 1.7; g += W[i].xy * cos(ph) * (0.17 / (1.0 + float(i) * 0.7)); }
    float fade = 1.0 / (1.0 + length(vEyePosition.xyz - vPositionW) * 0.004);
    normalW = normalize(vec3(-g.x * fade, 1.0, -g.y * fade));
  `);
  m.Fragment_Definitions(`
    float seaDepth(vec2 p){ vec2 uv = p / 700.0 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 40.0; return texture2D(uDepthTex, uv).r * 25.0 - 1.0; }
  `);
  m.Fragment_Custom_Diffuse(`
    float dSea = seaDepth(vPositionW.xz);
    vec3 wc = mix(${c3(S.shallow || [.2, .66, .62])}, ${c3(S.mid || [.04, .38, .52])}, smoothstep(0.4, 5.0, dSea));
    wc = mix(wc, ${c3(S.deep || [.02, .13, .27])}, smoothstep(5.0, 22.0, dSea));
    diffuseColor = wc * 0.7;
  `);
  m.Fragment_Custom_Alpha(`alpha = mix(0.32, 0.95, smoothstep(0.2, 8.0, seaDepth(vPositionW.xz)));`);
  m.Fragment_Before_FragColor(`
    float dS = seaDepth(vPositionW.xz);
    float fn = sin(vPositionW.x*0.7 + uTime*1.3) * sin(vPositionW.z*0.9 - uTime*1.1);
    color.rgb *= 1.0 + clamp(dot(normalW.xz, vec2(0.75, 0.55)) * 1.7, -0.24, 0.32); // the waves' lit and shaded sides
    float foam = clamp((1.0 - smoothstep(0.0, 0.85, dS + fn*0.22)) * (0.6 + 0.4*sin(uTime*1.7 - dS*8.0)), 0.0, 1.0);
    vec3 eyeV = normalize(vEyePosition.xyz - vPositionW);
    float fres = pow(1.0 - clamp(eyeV.y, 0.0, 1.0), 5.0);
    vec3 skyC = ${c3(S.sky || [.7, .82, .9])};
    #ifdef FOG
    skyC = mix(skyC, vFogColor, 0.35) * clamp(dot(vFogColor, vec3(0.45)), 0.12, 1.0); // (dark at night)
    #endif
    color.rgb = mix(color.rgb, skyC, fres * 0.6);
    color.rgb = mix(color.rgb, vec3(0.95, 0.97, 0.96), foam * 0.85);
    color.a = max(color.a, foam * 0.9);
  `);
  sea.material = m;
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    if (m._newUniformInstances) m._newUniformInstances['float-uTime'] = t;
  });
  m.onBindObservable.add(() => m.getEffect()?.setFloat('uTime', performance.now() / 1000));
  return { mesh: sea, material: m, depthTex };
}

function makeDeadTreeProto(scene) {
  const parts = [], cyl = (h, top, bot, x, y, z, rx, rz) => { const c = BABYLON.MeshBuilder.CreateCylinder('dt', { height: h, diameterTop: top, diameterBottom: bot, tessellation: 6 }, scene); c.position.set(x, y, z); c.rotation.x = rx; c.rotation.z = rz; parts.push(c); };
  cyl(4.4, .26, .55, 0, 2.15, 0, 0, .08);
  [[-.5, 2.9, .1, .25, .9, 1.4, .2], [.55, 3.2, -.1, -.2, -.85, 1.2, .18], [-.3, 3.75, -.05, -.15, .55, 1.0, .15], [.3, 3.95, .1, .2, -.5, .9, .13], [.4, 2.3, .15, .3, -1.1, .9, .15], [-.75, 3.55, .2, .4, 1.25, .7, .1], [.8, 3.75, -.2, -.35, -1.3, .6, .09]]
    .forEach(([x, y, z, rx, rz, h, d]) => cyl(h, d * .4, d, x, y, z, rx, rz));
  const m = BABYLON.Mesh.MergeMeshes(parts, true, true);
  m.name = 'terrainDeadTree';
  const mat = new BABYLON.StandardMaterial('terrainDeadTreeMat', scene);
  mat.diffuseColor = new BABYLON.Color3(.075, .06, .05); mat.specularColor = new BABYLON.Color3(.02, .02, .02);
  m.material = mat;
  return m;
}
