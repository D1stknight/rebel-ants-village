// assets/village-arrival.js: first-visit films for the villages (Dec 19; Miguel: "also start on the first visit films",
// "just do all the villages but yes start with Ronin").
// The first time a player walks in a village other than the Hub (a first visit: the village was not in the player's
// visited list when the page loaded) a short film plays, about 14 seconds, built in the game like the Hub's opening
// (assets/village-opening.js): on black until what it draws is ready, then the village's own score; the camera opens on the
// village from afar under its title (the faction, the village's name, the faction's motto), moves on to its landmark, cuts
// to a close-up of the village's quest-giver, who says one line chosen by where the player is in the story (the quest that
// brought them here, the end of Book One, else a first welcome), and settles over the player's shoulder into the walk
// camera; when a quest step waits in this village its card comes up there ("CURRENT QUEST"). Esc, Space, Enter, O, a tap or
// Skip ends it after the first second. Once a village a device (localStorage rebelAntsArrival:v1), and again on the next
// visit after the story starts over (again()); ?arrival=1 plays it every time (tests, previews), ?arrival=0 never. Never
// during the Grand Relay (a timed run), a game or playtest jump, an event link, in admin mode or in a room.
// The film owns the walk camera while it plays (camera()), asks for its village's look (grade(): light, haze, contrast,
// vignette, lanterns), holds the weather back from storms and fog (holdWeather()), quiets the village music (duck()), and
// leaves heavy work to the page until it has settled (settling()), as the Hub's does.
// window.VillageArrival = { init(host), walkStarted(), prime(), update(dt), key(e), camera(), grade(), holdWeather(), duck(), skip(),
//   again(), on, prepping, prepLeft(), settling(ms), films, _test }
(function () {
  'use strict';
  const KEY = 'rebelAntsArrival:v1';
  const SPAWN = { x:0, z:20 };
  // the film (seconds, on the score's clock): A the village from afar under its title, B its landmark, C the quest-giver's
  // close-up and line, D over the player's shoulder into the walk camera (the quest card when a step waits here)
  // (Dec 20, Miguel: the line "is so fast I can't read it": the close-up lasts 5 s, the line 4.6 s, about 14 letters a second)
  const T = { fadeIn:1.0, title:.7, titleOut:3.95, B:4.4, C:7.2, say:7.45, sayEnd:12.05, D:12.2, settle:12.7, card:12.35, cardOut:14.05,
    end:14.2, skipAfter:1.0 };
  const PREP = { max:8000, stall:2000, every:120, wait:900, work:6000, cast:26000 }; // (work: more time on black for the page's own, prepWork)
  const B = () => window.BABYLON;
  const clamp01 = u => u <= 0 ? 0 : u >= 1 ? 1 : u;
  const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const easeOut = u => 1 - (1 - clamp01(u)) ** 2;
  const span = (t, a, b) => clamp01((t - a) / (b - a));
  const fadeWin = (t, a, b, fin, fout) => t <= a || t >= b ? 0 : Math.min(ease((t - a) / fin), ease((b - t) / fout));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const turn = (node, yaw, rate, dt) => { if (node) node.rotation.y += wrap(yaw - node.rotation.y) * (1 - Math.exp(-rate * dt)); };
  const vec = (x, y, z) => new (B().Vector3)(x, y, z);
  const param = () => new URLSearchParams(location.search).get('arrival');

  // -- the films. Points are [x, y, z]: y over the ground at that spot, or over the village floor (0) when the shot says
  // abs. A: from / to (the camera) and look / look2 (what it looks at), B the same or an orbit { c, r, y, a0, a1 } (angles
  // round the centre from +z, the camera at height y over the floor) looking at look; C: the quest-giver's close-up from
  // the side `az` (radians from +z: the way from the NPC to the camera), d metres off the face; D: what the player looks
  // at over its shoulder. grade: the village's look (only what is given is laid over the hour's light). fx: what drifts
  // through the shots (leaves, petals, mist, embers, fireflies, snow, spray, sparkles) round `at`. --
  const FILMS = {
    // Sherwood (Dec 24, Miguel: "suspenseful ... a Sherwood rebel hiding and running after stealing the coins ... very
    // cinematic", then "it should be like a story line"): one story without a jump. The heist, the chase, home to the
    // captain's fire that same night, then the sun comes up over the great oak as the camera comes down behind the player.
    // Its own clock (T), shots, cast, night
    sherwood: {
      kick:'THE OUTLAWS OF', name:'SHERWOOD', motto:'Take it from the rich. Give it all back.',
      host:'sher-captain', who:'Captain Redfeather',
      lines:{
        first:'Every coin goes back to the people. Rest now. Tomorrow, someone new is coming.',
        called:'Every coin goes back to the people. Rest now. Tomorrow, help is coming.',
        after:'Every coin goes back to the people. Rest now. Tomorrow, a friend comes back.'
      },
      says:[{ t0:10.25, t1:11.85, who:'The Sheriff', text:'Thief! After him!' }],
      T:{ fadeIn:1.8, title:30.3, titleOut:33.9, B:4, C:23, say:23.3, sayEnd:28.3, D:31.4, settle:36, card:34.4, cardOut:36.6, end:36.8 },
      night:29.4, sunrise:[29.4, 34.6], // (22:36 until the first second; at the second one the village's real hour)
      when:[1, 3.4, 'THE NIGHT BEFORE'],
      cuts:[[4, .14], [7.6, .06], [8.75, .03], [10, .03], [11.9, .05], [14.5, .05], [17.1, .06], [20, .3], [23, .05]], // [second, how long the black lasts]
      shots:[
        { to:4, abs:true, a:[-73, 7, -57], b:[-82, 9.5, -59], look:[-141, 25, -80], look2:[-141, 27, -81], fov:.62 },     // the castle over the river
        { to:7.6, abs:true, a:[-123.7, 26.5, -94.4], b:[-123.8, 26.5, -91.9], look:[-122.4, 26, -82], look2:[-122.5, 26, -80], fov:.62 }, // on the wall: he creeps along, a torch comes
        { to:8.75, abs:true, a:[-125.2, 26.35, -82.9], b:[-124.5, 26.4, -83.4], look:[-121.8, 26.3, -85.6], look2:[-121.8, 26.3, -85.6], fov:.5 }, // his face; a coin slips
        { to:10, abs:true, a:[-123.6, 24.72, -86.9], b:[-123.4, 24.74, -86.7], look:[-122.6, 24.75, -84.6], look2:[-122.6, 24.85, -84], fov:.62 }, // the coin on the stones, the guard turning behind it
        { to:11.9, abs:true, a:[-122.2, 25.5, -85.2], b:[-122.3, 25.6, -84.4], look:[-122.6, 27, -79], look2:[-122.6, 27.1, -79], fov:.6 }, // the Sheriff
        { to:14.5, abs:true, a:[-62.5, 1.6, -34], b:[-60.5, 1.9, -34.2], look:[-84, 4, -36.2], look2:[-74, 3.4, -36.2], fov:.62 }, // over the bridge, torches behind
        { to:17.1, track:{ who:'thief', side:-9.4, ahead:3, up:2.7, look:1.6, back:2.6, tall:{ side:-4.2, ahead:7.4, up:2.6, look:1.7, back:1.6 } }, fov:.56 }, // beside him through the trees
        { to:20, abs:true, a:[-55.2, 2.4, -46.4], b:[-54.6, 2.2, -45.4], look:[-51.4, 2.1, -39], look2:[-51.1, 2, -38.6], tall:{ look:[-51.5, 2.3, -40.6], look2:[-51.3, 2.2, -40.4] }, fov:.6 }, // down in the ferns, the torches go by
        { to:23, a:[14.4, 2.3, -26.4], b:[14.9, 2.2, -25.2], look:[14.6, 1.7, -14], look2:[17.6, 1.6, -18], tall:{ a:[13.6, 2.4, -27.6], b:[14.2, 2.3, -26.4], look:[15.7, 2, -14], look2:[17.6, 1.9, -19] }, fov:.72 }          // home: over the captain's shoulder, the fire, he comes running
      ],
      // the one move that ends the film: up from the captain's face, over the forest as the sun rises, down behind the player
      crane:{ from:28.45, pos:[[6, 6.5, -7], [1, 26, 34]], look:[[4, 9, -36], [-6, 12, -44]], at:[0, .28, .62, 1], fov:.64 },
      cast:{ thief:{ kit:'sher_run_thief', sherwood:17 }, sheriff:{ kit:'sher_sheriff', npc:'sher_sheriff' }, g1:{ kit:'sher_run_guard', npc:'sher_guard' }, g2:{ kit:'sher_run_guard', npc:'sher_guard' }, g3:{ kit:'sher_run_guard', npc:'sher_guard' } },
      loot:[22.95, 16.9, -21.6], // (from this second the sack lies by the captain's fire)
      // who is where at second t: [x, y or null (the ground) or 'b' (the bridge), z, facing x, facing z, extras]; nobody listed = out of sight
      play(t) {
        const L = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u)), W = 24.53, run = (pts, d) => { let i = 0; const len = k => Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]); while (i < pts.length - 2 && d > len(i)) d -= len(i++); const a = pts[i], b = pts[i + 1], l = len(i) || 1, u = Math.min(1, d / l); return [a[0] + (b[0] - a[0]) * u, null, a[1] + (b[1] - a[1]) * u, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
        const sack = { sack:true }, torch = { torch:true };
        if (t >= 4 && t < 10) { // the wall: he creeps along the battlements, stops; the guard comes, stops, turns to go, hears the coin and turns back
          const z = t < 6.6 ? L(-71.4, -77.6, (t - 4) / 2.6) : -77.6, turnBack = t > 9.05, away = t > 6.9 && !turnBack, face = t >= 7.6;
          return { thief:[-121.75, W, L(-89.6, -85.6, (t - 4) / 1.9), face ? -.9 : -.12, face ? .55 : 1, { sack:true, crouch:1, clip:t < 5.9 ? 'game_sneak' : face ? 'idle_looking' : 'game_sneak', still:t >= 5.9 && !face, yaw:face ? (t < 8.45 ? -.1 : .5) : .25 * Math.sin(t * 1.3), nod:t > 8.5 ? .5 : 0 }], g1:[-123.2, W, z, away ? .25 : .05, away ? 1 : -1, torch] };
        }
        if (t >= 10 && t < 11.9) return { sheriff:[-122.7, W, L(-78.4, -79.3, (t - 10) / .5), .06, -1, { clip:'yelling' }], g1:[-123.9, W, -77.2, .05, -1, torch], g2:[-121.7, W, -76.6, 0, -1, torch] };
        if (t >= 11.9 && t < 14.5) { const u = t - 11.9, x = -85.4 + u * 9, g = -98 + u * 9; return { thief:[x, 'b', -36.3, 1, 0, sack], g1:[g, 'b', -35.1, 1, .02, torch], g2:[g - 3.4, 'b', -37.4, 1, 0, torch], g3:[g - 6.4, 'b', -35.8, 1, 0, torch] }; }
        if (t >= 14.5 && t < 17.1) { const R = [[-51, -29], [-42, -24.6], [-34, -19.6], [-24, -18], [-10, -17.4]], d = (t - 14.5) * 8.6; return { thief:[...run(R, 2 + d + 4.6), sack], g1:[...run(R, d), torch], g2:[...run(R, Math.max(0, d - 2.8)), torch] }; }
        if (t >= 17.1 && t < 20) { const u = t - 17.1, q = k => [-64 + u * 8.6 - k, 'b', -33.6 + .5 * Math.sin(k), 1, .12, torch]; return { thief:[-51.3, 'low', -41.1, L(-.95, -.35, (u - 1.1) / 1), -1, { sack:true, crouch:1, clip:'idle_looking' }], g1:q(0), g2:q(3.6), g3:q(6.6) }; }
        if (t >= 20 && t < 23) { const R = [[-6, -11.6], [4, -11.2], [13, -11.6], [18.5, -13.2], [18.3, -17.9]], q = run(R, (t - 20) * 9.6), there = (t - 20) * 9.6 > 28.8; return { thief:[q[0], null, q[2], there ? -.15 : q[3], there ? -1 : q[4], { sack:t < 22.95 }] }; }
        if (t >= 23 && t < 31) return { thief:[20.7, null, -23.3, -.55, 1, { clip:'idle' }] }; // (beside his captain)
        return {};
      },
      coin:[8.5, [-122.35, 25.9, -85.2], [-122.72, 24.6, -84.75]], // the second it slips, from where, to where
      C:{ az:-.42, d:4.6, fov:.5, kitDy:-1.12 },
      D:{ look:[2, 9, -34] },
      grade:{ contrast:1.24, vignette:3.6, exposure:.95, lanterns:1, nightLift:0 },
      day:{ contrast:1.13, vignette:2.3, exposure:1.2 }, // (after the sunrise)
      fx:{ kind:'leaves', at:[4, 0, -20], r:28, col:[.62, .66, .2] },
      score:'/assets/audio/music/arrive-sherwood.mp3'
    },
    ronin: {
      kick:'THE RONIN', name:'RONIN VILLAGE', motto:'Power in silence',
      host:'ronin-guard-01', who:'Ronin Watcher',
      lines:{
        first:'Few climb this high. Fewer leave the same as they came.',
        called:'The Hub sent you. Then keep your voice low, and listen.',
        after:'The colony is awake now. We keep watch all the same.'
      },
      A:{ abs:true, from:[-30, 34, -150], to:[-16, 22, -112], look:[0, 6, -40], look2:[0, 8, -30], fov:.6 },
      B:{ orbit:{ c:[0, 0, -14], r:29, y:6.5, a0:-2.55, a1:-1.95 }, look:[0, 8.5, -14], fov:.72 },
      C:{ az:Math.PI, d:4.4, fov:.5 },
      D:{ look:[0, 4, -14] },
      grade:{ contrast:1.16, vignette:2.5, exposure:1.05, lanterns:1, nightLift:.15 },
      fx:{ kind:'leaves', at:[0, 0, -14], r:22, col:[.62, .1, .07] },
      score:'/assets/audio/music/arrive-ronin.mp3'
    },
    samurai: {
      kick:'THE SAMURAI', name:'SAMURAI VILLAGE', motto:'Loyalty, structure, ancestral pride',
      host:'samurai-captain-01', who:'Samurai Captain',
      lines:{
        first:'Stand tall in this courtyard. Every stone here was laid in order.',
        called:'You come on colony business. Then the Captain will hear it.',
        after:'The colony stands. Our banners stay raised all the same.'
      },
      A:{ from:[40, 17, 12], to:[25, 12, 29], look:[2, 9, 63], look2:[0, 10, 63], fov:.62 },
      B:{ orbit:{ c:[0, 0, 40], r:24, y:6, a0:2.75, a1:2.2 }, look:[0, 7, 60], fov:.7 },
      C:{ az:-3.0, d:4.4, fov:.5 },
      D:{ look:[12, 6, 63] },
      grade:{ contrast:1.12, vignette:2.3, exposure:1.04, lanterns:.5 },
      fx:{ kind:'petals', at:[0, 0, 38], r:26, col:[1, .74, .84] },
      score:'/assets/audio/music/arrive-samurai.mp3'
    },
    shogun: {
      kick:'THE SHOGUN', name:'SHOGUN VILLAGE', motto:'Power through wisdom',
      host:'shogun-steward-01', who:'Shogun Herald',
      lines:{
        first:"You stand below the Shogun's keep. Speak with care, and be heard.",
        called:'The court has waited for word from the Hub. Come up.',
        after:'Wisdom kept the colony whole. The court remembers who helped.'
      },
      A:{ from:[34, 30, -50], to:[16, 22, -16], look:[0, 14, 81.5], look2:[0, 17, 81.5], fov:.6 },
      B:{ orbit:{ c:[-42, 0, -32], r:15, y:4.5, a0:1.85, a1:1.3 }, look:[-42, 2.5, -32], fov:.7 },   // (from the east: a boulder at (-33, -38) filled the old start)
      C:{ az:Math.PI, d:4.4, fov:.5 },
      D:{ look:[0, 8, 81.5] },
      grade:{ contrast:1.14, vignette:2.4, exposure:1.04, lanterns:.6 },
      fx:{ kind:'petals', at:[-42, 0, -32], r:16, col:[.8, .62, .96] },
      score:'/assets/audio/music/arrive-shogun.mp3'
    },
    bushi: {
      kick:'THE BUSHI', name:'BUSHI VILLAGE', motto:'The mind behind the blade',
      host:'bushi-smith-01', who:'Bushi Foreman',
      lines:{
        first:'Every wall here was planned before a single stone was cut.',
        called:'Good. We need another pair of hands, and a clear head.',
        after:'The plan held. Now we sharpen it for the next one.'
      },
      A:{ from:[30, 24, -60], to:[14, 17, -26], look:[0, 6, 38.6], look2:[0, 9, 38.6], fov:.62 },
      B:{ orbit:{ c:[30, 0, 96], r:35, y:12, a0:3.75, a1:3.3 }, look:[30, 14.5, 96], fov:.8 },
      C:{ az:2.07, d:4.4, fov:.5 },
      D:{ look:[0, 5, 38.6] },
      grade:{ contrast:1.12, vignette:2.2, exposure:1.05, lanterns:.5 },
      fx:{ kind:'sparkles', at:[0, 0, 16], r:22, col:[1, .86, .55] },
      score:'/assets/audio/music/arrive-bushi.mp3'
    },
    buke: {
      kick:'THE BUKE', name:'BUKE VILLAGE', motto:'Steadfast unity and defence',
      host:'buke-scholar-01', who:'Buke Engineer',
      lines:{
        first:'Mind the canals. The whole basin breathes through them.',
        called:'The Hub sent you. Good. The braces will not hold themselves.',
        after:'Every wall still standing was raised by many hands.'
      },
      A:{ from:[-30, 26, -62], to:[-14, 18, -28], look:[0, 7, 73], look2:[0, 10, 73], fov:.62 },
      B:{ orbit:{ c:[0, 0, 28], r:26, y:7, a0:-2.6, a1:-2.0 }, look:[0, 5, 50], fov:.7 },
      C:{ az:1.6, d:4.4, fov:.5 },
      D:{ look:[0, 5, 73] },
      grade:{ contrast:1.12, vignette:2.3, exposure:1.04, lanterns:.5 },
      fx:{ kind:'fireflies', at:[0, 0, 30], r:28, col:[.8, 1, .5] },
      score:'/assets/audio/music/arrive-buke.mp3'
    },
    ashigaru: {
      kick:'THE ASHIGARU', name:'ASHIGARU VILLAGE', motto:'Growth through endurance',
      host:'ashigaru-villager-01', who:'Ashigaru Lantern Keeper',
      lines:{
        first:'Welcome, traveller. Out here we grow what the colony eats.',
        called:'The road brought you to us. Good. There is work in the fields.',
        after:'The fields came back greener this year. So did we.'
      },
      A:{ from:[34, 28, -64], to:[16, 20, -32], look:[0, 6, 50], look2:[0, 9, 50], fov:.62 },
      B:{ orbit:{ c:[0, 0, 12], r:26, y:7, a0:2.65, a1:2.05 }, look:[0, 5, 40], fov:.7 },
      C:{ az:2.94, d:4.4, fov:.5 },
      D:{ look:[0, 5, 50] },
      grade:{ contrast:1.1, vignette:2.2, exposure:1.05, lanterns:.5 },
      fx:{ kind:'sparkles', at:[0, 0, 15], r:26, col:[1, .95, .6] },
      score:'/assets/audio/music/arrive-ashigaru.mp3'
    },
    kenshi: {
      kick:'THE KENSHI', name:'KENSHI VILLAGE', motto:'Focus, skill, deadly grace',
      host:'kenshi-trainee-01', who:'Kenshi Duelist',
      lines:{
        first:'Be still. Here, the first cut is the one you never make.',
        called:'You carry questions. Ask them, and keep your guard up.',
        after:'The blade is sheathed. The practice never is.'
      },
      A:{ from:[-30, 24, -55], to:[-14, 17, -22], look:[0, 7, 73], look2:[0, 9, 73], fov:.62 },
      B:{ orbit:{ c:[0, 0, -46], r:19, y:4.5, a0:2.5, a1:1.95 }, look:[0, 12.5, -46], fov:.95 }, // the giant sword
      C:{ az:2.6, d:4.4, fov:.5 },
      D:{ look:[0, 5, 73] },
      grade:{ contrast:1.1, vignette:2.2, exposure:1.03, lanterns:.5 },
      fx:{ kind:'leaves', at:[0, 0, 34], r:22, col:[.56, .8, .42] },
      score:'/assets/audio/music/arrive-kenshi.mp3'
    },
    yamabushi: {
      kick:'THE YAMABUSHI', name:'YAMABUSHI VILLAGE', motto:'The flow of energy through nature',
      host:'yamabushi-monk-01', who:'Yamabushi Seer',
      lines:{
        first:'You climbed through the mist. The mountain let you pass.',
        called:'The roots have been whispering of you. Come, listen.',
        after:'The roots are quiet now. The mountain still watches.'
      },
      A:{ from:[30, 28, -50], to:[14, 20, -18], look:[0, 9, 69], look2:[0, 12, 69], fov:.62 },
      B:{ orbit:{ c:[0, 0, 50], r:22, y:7, a0:2.7, a1:2.15 }, look:[0, 8, 69], fov:.7 },
      C:{ az:2.96, d:4.4, fov:.5 },
      D:{ look:[0, 6, 69] },
      grade:{ contrast:1.12, vignette:2.4, exposure:1.04, lanterns:.8 },
      fx:{ kind:'sparkles', at:[0, 0, 52], r:22, col:[.55, .82, 1] },
      score:'/assets/audio/music/arrive-yamabushi.mp3'
    },
    sohei: {
      kick:'THE SOHEI', name:'SOHEI VILLAGE', motto:'Enlightenment through conflict',
      host:'sohei-bellkeeper-01', who:'Sohei Bell Keeper',
      lines:{
        first:'Every bell here rings for someone. One will ring for you.',
        called:'The bells rang at dawn. They said you would come.',
        after:'Peace sounds best when you remember the noise before it.'
      },
      A:{ from:[30, 24, -52], to:[14, 18, -20], look:[-18, 8, 66], look2:[-22, 10, 66], fov:.62 },
      B:{ orbit:{ c:[-46, 0, 69], r:21, y:7, a0:2.95, a1:2.45 }, look:[-39, 14, 84], fov:.8 },
      C:{ az:2.43, d:4.4, fov:.5 },
      D:{ look:[0, 5, 63] },
      grade:{ contrast:1.12, vignette:2.3, exposure:1.04, lanterns:.5 },
      fx:{ kind:'leaves', at:[-36, 0, 60], r:24, col:[.96, .5, .14] },
      score:'/assets/audio/music/arrive-sohei.mp3'
    },
    wokou: {
      kick:'THE WOKOU', name:'WOKOU VILLAGE', motto:'The power of tides and rebellion',
      host:'wokou-broker-01', who:'Wokou Broker',
      lines:{
        first:'Every crate on this quay has a price. So does every secret.',
        called:'The Hub sent you? Then let us talk terms, quickly.',
        after:'Trade is good again. The tide always turns.'
      },
      A:{ abs:true, from:[10, 14, -104], to:[4, 9, -64], look:[0, 5, 10], look2:[0, 7, 40], fov:.62 },
      B:{ abs:true, from:[6, 5, -26], to:[16, 4.2, -30], look:[30, 2, -55], look2:[32, 3, -57], fov:.66 },
      C:{ az:-2.05, d:4.4, fov:.5 },
      D:{ look:[0, 5, 80] },
      grade:{ contrast:1.12, vignette:2.3, exposure:1.04, lanterns:.5 },
      fx:{ kind:'mist', at:[10, 0, -26], r:12, col:[.86, .9, .95] },
      score:'/assets/audio/music/arrive-wokou.mp3'
    },
    warrior: {
      kick:'THE WARRIORS', name:'WARRIOR VILLAGE', motto:'The will to fight against all odds',
      host:'warrior-sensei-01', who:'Warrior Drill Master',
      lines:{
        first:'On your feet! In this fort, everyone trains. Even guests.',
        called:'The Hub sent a runner. Good. Fall in.',
        after:'We fought for every inch of this ground. We keep it.'
      },
      A:{ from:[-34, 26, -70], to:[-16, 18, -34], look:[0, 5, 36.2], look2:[0, 8, 36.2], fov:.62 },
      B:{ orbit:{ c:[47, 0, 100], r:33, y:6, a0:3.75, a1:3.35 }, look:[47, 11.5, 100], fov:.8 },
      C:{ az:0, d:4.4, fov:.5 },
      D:{ look:[0, 4, 36.2] },
      grade:{ contrast:1.15, vignette:2.5, exposure:1.03, lanterns:.5 },
      fx:{ kind:'embers', at:[0, 0, 10], r:22, col:[1, .55, .2] },
      score:'/assets/audio/music/arrive-warrior.mp3'
    },
    chumpz: {
      kick:'THE CHUMPZ', name:'CHUMPZ VILLAGE', motto:'Good friends, cold drinks, warm sand',
      host:'chumpz-bartender', who:'Big Chain',
      lines:{
        first:'Welcome to the Cove! The sand is warm and the drinks are cold.',
        called:"Hey, you're the one everybody's talking about. Pull up a stool.",
        after:'You made it! The Cove never closes, friend.'
      },
      A:{ abs:true, from:[-6, 9, -104], to:[-3, 6, -66], look:[0, 3, 10], look2:[0, 5, 30], fov:.62 },
      B:{ abs:true, from:[13, 4.6, 3], to:[6, 4.2, 8.5], look:[0, 6.5, 30], look2:[0, 5.5, 30], fov:.68 },
      C:{ az:-2.98, d:4.4, fov:.5 },
      D:{ look:[0, 5, 40] },
      grade:{ contrast:1.08, vignette:2.0, exposure:1.05, lanterns:.5 },
      fx:{ kind:'sparkles', at:[0, 0, 26], r:24, col:[1, .9, .5] },
      score:'/assets/audio/music/arrive-chumpz.mp3'
    },
    'saints-la': {
      kick:'THE SAINTS', name:'SAINTS OF LA', motto:'Look out for your own',
      host:'saints-greeter', who:'Saints Greeter',
      lines:{
        first:'Welcome to the block. Saints look out for their own.',
        called:'Heard you were coming. The whole block has been waiting.',
        after:'The block is alive. Stick around a while.'
      },
      A:{ from:[34, 30, -44], to:[16, 22, -12], look:[0, 10, 62], look2:[0, 13, 62], fov:.62 },
      B:{ orbit:{ c:[0, 0, 6], r:20, y:7, a0:-2.7, a1:-2.15 }, look:[0, 3, 8], fov:.7 },
      C:{ az:-2.6, d:4.4, fov:.5 },
      D:{ look:[0, 6, 62] },
      grade:{ contrast:1.1, vignette:2.2, exposure:1.04, lanterns:.5 },
      fx:{ kind:'sparkles', at:[0, 0, 8], r:22, col:[1, .82, .5] },
      score:'/assets/audio/music/arrive-saints-la.mp3'
    },
    'cute-creepy': {
      kick:'THE MYSTIC MOONS', name:'CUTE & CREEPY', motto:'Where the moon always shines',
      host:'cc-mamoru', who:'Mamoru',
      lines:{
        first:"Don't mind the ghosts, traveller. They only want to say hello.",
        called:'The Coven felt you coming. Come in, come in.',
        after:'Even the moon looks brighter since the colony woke.'
      },
      A:{ from:[-26, 18, -50], to:[-12, 13, -30], look:[0, 9, -10], look2:[0, 11, 6], fov:.62 },
      B:{ orbit:{ c:[0, 0, 46], r:24, y:8, a0:2.55, a1:2.0 }, look:[0, 12, 58], fov:.7 },
      C:{ az:.3, d:4.4, fov:.5, dy:-.8 },
      D:{ look:[0, 6, -10] },
      grade:{ contrast:1.12, vignette:2.4, exposure:1.06, lanterns:1, nightLift:.3 },
      fx:{ kind:'fireflies', at:[0, 0, 40], r:26, col:[.78, .58, 1] },
      score:'/assets/audio/music/arrive-cute-creepy.mp3'
    }
  };

  const S = { H:null, film:null, v:null, on:false, t:0, cam:null, gw:0, ui:null, uiEl:null, cap:'', fov0:.8, head:null, pyaw:null, hid:false,
    fx:null, sky:null, clock:0, prep:null, endedAt:0, phase:'first', quest:null, home:null, warned:{} };
  const A = { buf:null, loading:null, ctx:null, gain:null, src:null, t0:0, playing:false, done:false };
  const warnOnce = (k, e) => { if (!S.warned[k]) { S.warned[k] = true; console.warn('Arrival film: ' + k, e); } };

  // -- when to play --
  function marks() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return null; } }
  // (Dec 25) seen once it has ended, not when it starts: on Miguel's phone the graphics stopped in Yamabushi's film and the
  // refresh then skipped it. '~<village>' counts the starts, so a phone that can't get through a film is spared after two.
  function setTry(v) { const m = marks() || {}; m['~' + v] = (m['~' + v] || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function setMark(v) { const m = marks() || {}; m[v] = Date.now(); delete m['~' + v]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  // the story started over: each village's film plays again on the next visit there
  function again() { const m = marks() || {}; m.reset = Date.now(); for (const k of Object.keys(m)) if (k[0] === '~') delete m[k]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function due(v) {
    const q = param(); if (q === '1') return true; if (q === '0') return false;
    const m = marks(); if (!m) return false;               // (storage blocked: never risk playing it on every load)
    if (m[v] && (!m.reset || m[v] >= m.reset)) return false;
    if (m['~' + v]) return m['~' + v] < 2;                 // (cut off before its end: once more)
    if (m.reset) return true;
    return !!S.H?.firstVisit?.();
  }
  function relayOn() {
    try { if (S.H?.relay?.()) return true; } catch (e) {}
    try { return !!JSON.parse(localStorage.getItem('rebelAntsGrandRelay:v1') || 'null')?.on; } catch (e) { return false; }
  }
  function wanted() {
    const H = S.H; if (!H || !S.film || !H.canRun?.()) return false;
    const q = new URLSearchParams(location.search);
    if (q.get('arrival') !== '1' && (H.jump?.() || q.has('event') || q.has('game') || q.has('play'))) return false;
    if (relayOn() || !due(S.v)) return false;
    const p = H.player?.(); return !!p && Math.hypot(p.position.x - SPAWN.x, p.position.z - SPAWN.z) < 12;
  }
  function init(host) {
    S.H = host; S.v = host?.village; S.film = FILMS[S.v] || null;
    if (!S.film) return;
    if (S.film.T) Object.assign(T, S.film.T); // (a film with its own clock; one village a page)
    injectCss();
    if (due(S.v)) { loadScore(); warmCast(); }
  }
  // the real characters' files come into the browser's cache while the page still loads and the welcome card is up
  function warmCast() {
    const specs = Object.values(S.film.cast || {}).filter(c => c.npc || c.sherwood), seen = new Set();
    setTimeout(async () => { for (const c of specs) try { const m = await S.H.castModel?.(c); for (const u of [m?.url, m?.moves]) if (u && !seen.has(u)) { seen.add(u); await (await fetch(u)).arrayBuffer(); } } catch (e) {} }, 400);
  }
  function walkStarted() { try { if (!S.on && wanted()) start(); } catch (e) { warnOnce('did not start', e); } }

  // -- the score: decoded ahead, played in a context of its own made in the click that starts the walk --
  function loadScore() {
    if (A.loading) return A.loading;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC || !S.film?.score || window._arrivalDt) { A.done = true; return (A.loading = Promise.resolve(null)); }
    A.loading = fetch(S.film.score).then(r => { if (!r.ok) throw new Error('score ' + r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => { const d = new OC(2, 44100, 44100).decodeAudioData(b, ok, no); if (d && d.then) d.then(ok, no); }))
      .then(buf => { A.buf = buf; return buf; })
      .catch(e => { warnOnce('the score did not load', e); return null; })
      .finally(() => { A.done = true; });
    return A.loading;
  }
  function scoreStart() {
    const lvl = Number(S.H.scoreLevel?.()) || 0;
    if (lvl <= 0 || window._arrivalDt) return;
    loadScore();
    if (A.ctx && A.ctx.state !== 'closed' && A.gain) { A.gain.gain.value = Math.min(1, lvl); return; } // (made in the tap: prime)
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      A.ctx = new AC(); A.ctx.resume?.().catch(() => {});
      A.gain = A.ctx.createGain(); A.gain.gain.value = Math.min(1, lvl); A.gain.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; }
  }
  function scoreTick() {
    if (!A.ctx || A.src || !A.buf || A.ctx.state !== 'running' || !S.on || S.prep) return;
    const off = Math.max(0, S.t);
    if (off > A.buf.duration - 1) return;
    const src = A.ctx.createBufferSource(); src.buffer = A.buf; src.connect(A.gain);
    const at = A.ctx.currentTime + .03; src.start(at, off);
    A.src = src; A.t0 = at - off; A.playing = true;
    src.onended = () => { if (A.src === src) { A.playing = false; scoreClose(); } };
  }
  function scoreTime() { return A.src && A.ctx && A.ctx.state === 'running' ? A.ctx.currentTime - A.t0 : null; }
  // Enter Village before the Rebel's model was in (a phone still downloading it): the page starts the film once it is
  // (walkStarted again); the score's sound is made now, inside the tap (phones start sound only in one), and let go when
  // no film came
  function prime() {
    try {
      if (S.on || A.ctx || !S.film || !due(S.v)) return;
      scoreStart();
      const c = A.ctx; if (c) setTimeout(() => { if (A.ctx === c && !S.on) scoreClose(); }, 40000);
    } catch (e) {}
  }
  function scoreClose() { const c = A.ctx; A.ctx = null; A.gain = null; A.src = null; A.playing = false; if (c) { try { c.close(); } catch (e) {} } }
  function scoreStop(fade) {
    if (!A.ctx) return;
    const c = A.ctx, g = A.gain, s = A.src;
    A.ctx = null; A.gain = null; A.src = null; A.playing = false;
    try { if (g) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + fade); } } catch (e) {}
    setTimeout(() => { try { s?.stop(); } catch (e) {} try { c.close(); } catch (e) {} }, fade * 1000 + 120);
  }

  // -- the quest-giver: back at its own place (out of sight, under the black), held still through the film, then free --
  function npc() { const id = S.film?.host; const n = id && S.H?.npc?.(id); return n && !n.isDisposed?.() ? n : null; }
  function holdHost(n) {
    const m = n.metadata || (n.metadata = {});
    S.home = { gameHold:m.gameHold, noTalk:m.noTalk, ry:n.rotation.y };
    if (!m._questPlace) {
      const h = m.home || m.spawn;
      if (h && Number.isFinite(h.x) && Math.hypot(n.position.x - h.x, n.position.z - h.z) > 1.5) {
        const y = S.H.ground?.(h.x, h.z); n.position.set(h.x, Number.isFinite(y) ? y : n.position.y, h.z);
        m.target = null; m.waitUntil = 0;
      }
    }
    m.gameHold = { clip:'idle' }; m.noTalk = true;
  }
  function freeHost() {
    const n = npc(), L = S.home; S.home = null; if (!n || !L) return;
    const m = n.metadata;
    if (L.gameHold) m.gameHold = L.gameHold; else delete m.gameHold;
    if (L.noTalk) m.noTalk = L.noTalk; else delete m.noTalk;
  }
  // the host's face for the close-up: just above its head joint when it has one, read once and kept on its axis
  function headOf(n) {
    let hy = null;
    try {
      const j = n.getDescendants(false).find(d => /(^|[_:])Head$/.test(d.name || ''));
      if (j && j.getAbsolutePosition) { const v = j.getAbsolutePosition(); if (Number.isFinite(v.y) && v.y > n.position.y + .8 && v.y < n.position.y + 6) hy = v.y; }
    } catch (e) {}
    if (hy == null) {
      try { const bb = n.getHierarchyBoundingVectors(true); if (Number.isFinite(bb.max.y) && bb.max.y > n.position.y + 1 && bb.max.y < n.position.y + 7) hy = bb.max.y - .45; } catch (e) {}
    }
    return vec(n.position.x, hy != null ? hy + .24 : n.position.y + 2.62, n.position.z);
  }

  // -- the story: the line and the card --
  function phase() {
    const H = S.H; let q = null;
    try { q = H.questHere?.() || null; } catch (e) {}
    S.quest = q;
    if (q) return 'called';
    try { if (H.bookDone?.()) return 'after'; } catch (e) {}
    return 'first';
  }

  function start() {
    const H = S.H, F = S.film;
    setTry(S.v);
    S.on = true; S.t = 0; S.cap = ''; S.cam = null; S.gw = 0; S.endedAt = 0; S.dLook = null;
    S.fov0 = H.camera?.()?.fov || .8;
    S.phase = phase();
    H.freeze?.(); H.holdCards?.();
    const n = npc(); if (n) { try { holdHost(n); } catch (e) { warnOnce('host', e); } }
    S.head = null;
    const p = H.player?.();
    if (p) { S.pyaw = p.rotation.y; }
    try { makeFx(); } catch (e) { warnOnce('fx', e); }
    try { makeCast(); } catch (e) { warnOnce('cast', e); }
    if (F.night) { S.dark = true; try { H.sky?.(); } catch (e) {} }
    try { if (F.sky) makeSky(); } catch (e) { warnOnce('sky', e); }
    S.prep = { at:performance.now(), last:0, best:Infinity, bestAt:performance.now(), pending:null };
    buildUi();
    document.body.classList.add('vo-on');
    H.markers?.();
    try { H.pickups?.(false); } catch (e) {}
    scoreStart();
    S.cam = shot(0);
  }

  // -- what drifts through the shots: one particle system round the landmark --
  function puffTexture(kind) {
    const BB = B(), N = 64, tx = new BB.DynamicTexture('arrivalFxTex', { width:N, height:N }, S.H.scene, false), g = tx.getContext();
    g.clearRect(0, 0, N, N);
    if (kind === 'leaves' || kind === 'petals') {
      // a leaf (or a petal): a pointed oval with a vein, white (tinted by the particle colour)
      g.save(); g.translate(N / 2, N / 2); g.rotate(-.5);
      g.beginPath(); g.moveTo(0, -27); g.bezierCurveTo(kind === 'leaves' ? 20 : 17, -14, kind === 'leaves' ? 18 : 15, 14, 0, 27);
      g.bezierCurveTo(kind === 'leaves' ? -18 : -15, 14, kind === 'leaves' ? -20 : -17, -14, 0, -27); g.closePath();
      g.fillStyle = 'rgba(255,255,255,1)'; g.fill();
      if (kind === 'leaves') { g.strokeStyle = 'rgba(200,200,200,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 24); g.stroke(); }
      g.restore();
    } else {
      const gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2 - 1);
      const bright = kind === 'fireflies' || kind === 'embers' || kind === 'sparkles';
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(bright ? .25 : .55, `rgba(255,255,255,${bright ? .8 : .55})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, N, N);
    }
    tx.hasAlpha = true; tx.update(false);
    return tx;
  }
  function makeFx() {
    const F = S.film?.fx; if (!F) return;
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.(), k = F.kind;
    const glow = k === 'fireflies' || k === 'embers' || k === 'sparkles';
    const ps = new BB.ParticleSystem('arrivalFx', lite ? 160 : 320, sc);
    ps.particleTexture = puffTexture(k);
    const c = F.at || [0, 0, 0], r = F.r || 18, col = F.col || [1, 1, 1];
    ps.emitter = vec(c[0], 0, c[2]);
    ps.updateSpeed = 1 / 60;
    const fall = k === 'leaves' || k === 'petals' || k === 'snow';
    // (never right in front of the lens: a leaf a metre from the camera fills the picture; a few tries for a place 8 m off)
    ps.startPositionFunction = (wm, pos) => {
      const cp = S.cam?.pos;
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r, x = c[0] + Math.cos(a) * rr, z = c[2] + Math.sin(a) * rr;
        const y = S.H.baseGround?.(x, z) ?? S.H.ground?.(x, z), gy = Number.isFinite(y) ? y : 0;
        pos.set(x, gy + (fall ? 6 + Math.random() * 10 : k === 'mist' ? .2 + Math.random() * 1.6 : .4 + Math.random() * 4), z);
        if (!cp || k === 'mist' || Math.hypot(pos.x - cp.x, pos.y - cp.y, pos.z - cp.z) > 8) return;
      }
    };
    ps.startDirectionFunction = (wm, dir) => {
      if (fall) dir.set(.6 + (Math.random() - .5) * .8, -.5 - Math.random() * .4, (Math.random() - .5) * .8);
      else if (k === 'mist') dir.set(.35 + (Math.random() - .5) * .2, .02, (Math.random() - .5) * .2);
      else if (k === 'embers') dir.set((Math.random() - .5) * .4, .8 + Math.random() * .6, (Math.random() - .5) * .4);
      else dir.set((Math.random() - .5) * .5, (Math.random() - .3) * .4, (Math.random() - .5) * .5);
    };
    ps.minEmitPower = fall ? 1.1 : k === 'mist' ? .5 : .3; ps.maxEmitPower = fall ? 2.0 : k === 'mist' ? .9 : .8;
    ps.gravity = vec(0, fall ? -.25 : k === 'embers' ? .15 : 0, 0);
    ps.minLifeTime = fall ? 5 : k === 'mist' ? 6 : 2.5; ps.maxLifeTime = fall ? 9 : k === 'mist' ? 10 : 5;
    if (k === 'mist') { ps.addSizeGradient(0, 2.4, 3.6); ps.addSizeGradient(1, 5.5, 8); }
    else if (glow) { ps.minSize = .06; ps.maxSize = .16; }
    else { ps.minSize = k === 'snow' ? .06 : .16; ps.maxSize = k === 'snow' ? .14 : .3; }
    ps.minAngularSpeed = fall ? -2.2 : -.4; ps.maxAngularSpeed = fall ? 2.2 : .4; ps.minInitialRotation = 0; ps.maxInitialRotation = Math.PI * 2;
    const a0 = k === 'mist' ? .18 : glow ? 1 : .95;
    ps.addColorGradient(0, new BB.Color4(col[0], col[1], col[2], 0));
    ps.addColorGradient(.12, new BB.Color4(col[0], col[1], col[2], a0));
    ps.addColorGradient(.85, new BB.Color4(col[0], col[1], col[2], a0 * (glow ? .8 : 1)));
    ps.addColorGradient(1, new BB.Color4(col[0], col[1], col[2], 0));
    ps.blendMode = glow ? BB.ParticleSystem.BLENDMODE_ADD : BB.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = (lite ? .5 : 1) * (k === 'mist' ? 26 : fall ? 46 : 40);
    ps.preWarmCycles = 120; ps.preWarmStepOffset = 4;   // (already drifting when the first picture comes)
    // (a leaf or a petal that drifts up to the lens as the camera moves fills the picture: those within 5 m of it fade out)
    const upd = ps.updateFunction;
    if (typeof upd === 'function') ps.updateFunction = particles => {
      upd(particles);
      const cp = S.cam?.pos; if (!cp) return;
      for (const q of particles) { const d = Math.hypot(q.position.x - cp.x, q.position.y - cp.y, q.position.z - cp.z); if (d < 5) q.color.a *= d <= 2.5 ? 0 : (d - 2.5) / 2.5; }
    };
    S.fx = ps;
  }
  function dropFx(later) {
    const ps = S.fx; S.fx = null; if (!ps) return;
    try { ps.stop(); } catch (e) {}
    setTimeout(() => { try { ps.particleTexture?.dispose(); ps.dispose(); } catch (e) {} }, later ? 4000 : 0);
  }

  // -- a film's own cast (Sherwood's heist): kit figures that walk and run by how they are moved, torches that glow, a coin --
  function makeCast() {
    const F = S.film, K = window.SamuraiKit, sc = S.H.scene, BB = B(); if (!F.cast || !K) return; S.cast = {};
    const glow = (n, size, c, a) => { const m = BB.MeshBuilder.CreatePlane('arrivalGlow', { size }, sc), k = new BB.StandardMaterial('arrivalGlow', sc), t = new BB.DynamicTexture('arrivalGlow', 64, sc, false), g = t.getContext(), r = g.createRadialGradient(32, 32, 0, 32, 32, 31); r.addColorStop(0, `rgba(${c},1)`); r.addColorStop(.3, `rgba(${c},.45)`); r.addColorStop(1, `rgba(${c},0)`); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = r; g.fillRect(0, 0, 64, 64); t.update(); k.emissiveTexture = t; k.diffuseColor = k.specularColor = BB.Color3.Black(); k.disableLighting = true; k.alphaMode = BB.Engine.ALPHA_ADD; k.alpha = a; k.backFaceCulling = false; k.fogEnabled = false; m.material = k; m.parent = n; m.isPickable = false; m.metadata = { camSkip:true }; return m; };
    for (const [id, spec] of Object.entries(F.cast)) { const type = spec.kit || spec;
      const n = new BB.TransformNode('arrivalCast_' + id, sc); n.metadata = {}; K.build(n, type, sc, null, true); n.getChildMeshes(false).forEach(m => { m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip:true }; });
      const c = S.cast[id] = { n, on:null, glows:[] }; if (/guard/.test(type)) { const h = n.getChildTransformNodes(false).find(q => q.name.endsWith('_el_r')); if (h) { const a = glow(null, 3.2, '255,150,50', .9); a.billboardMode = 7; c.hand = h; const f = glow(n, 9, '255,140,45', .5); f.rotation.x = Math.PI / 2; f.position.set(0, .07, -1); c.glows.push(a, f); } }
      n.position.set(0, -60, 0); c.glow = glow;
      if (spec.npc || spec.sherwood) realActor(c, spec, id);
    }
    if (F.loot) { const n = S.loot = new BB.TransformNode('arrivalCast_loot', sc); n.metadata = {}; K.build(n, 'sher_film_sack', sc, null, true); n.getChildMeshes(false).forEach(m => { m.isPickable = false; }); n.position.set(0, -60, 0); }
    if (F.coin) { const m = S.coin = BB.MeshBuilder.CreateCylinder('arrivalCoin', { height:.03, diameter:.21, tessellation:18 }, sc), k = m.material = new BB.StandardMaterial('arrivalCoin', sc); k.diffuseColor = new BB.Color3(1, .72, .2); k.emissiveColor = new BB.Color3(.55, .36, .06); k.specularColor = new BB.Color3(1, .9, .6); m.isPickable = false; m.position.y = -60; }
    // the names over things and people stay out of the picture
  }
  // a real character takes a part over from its stand-in while the film waits on black: its rig and moves, what it carries
  async function realActor(c, spec, id) {
    const BB = B(), sc = S.H.scene, run = S.run; S.casting = (S.casting || 0) + 1; let r = null, holder = null;
    try {
      const src = await S.H.castModel?.(spec); if (!src || S.run !== run || !S.cast) return;
      r = await BB.SceneLoader.ImportMeshAsync('', '', src.url, sc, null, '.glb'); if (S.run !== run || !S.cast) throw 0;
      const root = r.meshes[0]; let groups = Object.fromEntries(r.animationGroups.map(g => [g.name, g])); r.animationGroups.forEach(g => g.stop());
      const found = src.sherwood ? window.SherwoodRig.find(r.meshes) : null, cards = new Set(found ? found.cards.map(x => x.mesh) : []);
      holder = new BB.TransformNode('arrivalCast_' + id + '_real', sc); holder.metadata = {}; holder.position.set(0, -60, 0); holder.scaling.setAll(src.scale);
      root.parent = holder; root.rotationQuaternion = null;
      for (const m of r.meshes) { if (m !== root && !cards.has(m)) { m.parent = holder; if (m.rotationQuaternion) m.rotationQuaternion = null; } m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.metadata = { ...(m.metadata || {}), camSkip:true }; const k = m.material; if (k) { if ('maxSimultaneousLights' in k) k.maxSimultaneousLights = 4; k.backFaceCulling = false; if (k.getClassName?.() === 'PBRMaterial') { k.emissiveColor = BB.Color3.Black(); k.emissiveIntensity = 0; } } }
      const ride = found ? window.SherwoodRig.ride(found, sc) : null;
      if (src.moves) try { const more = await window.RebelWeapon.loadMoves({ scene:sc, root, url:src.moves, more:ride ? [...ride.tops, ...ride.meshes] : [] }); groups = { ...more, ...groups }; } catch (e) { warnOnce('moves', e); }
      if (S.run !== run || !S.cast) throw 0;
      Object.values(groups).forEach(g => { g.stop(); g.enableBlending = true; g.blendingSpeed = .14; }); if (ride) window.SherwoodRig.unblend(Object.values(groups), ride);
      const body = r.meshes.find(m => m.skeleton), prop = k => { const n = new BB.TransformNode('arrivalCast_' + id + '_' + k, sc); n.metadata = {}; window.SamuraiKit.build(n, 'sher_film_' + k, sc, null, true); n.getChildMeshes(false).forEach(m => { m.isPickable = false; }); n.setEnabled(false); if (k === 'sack') n.scaling.setAll(src.sherwood ? .66 : 1); return n; };
      const old = c.n, bone = n => body.skeleton.bones.find(b => b.name.replace(/^mixamorig[:_]?/, '') === n);
      c.real = { groups, ride, body, spine:bone('Spine2'), hand:bone('RightHand'), sack:prop('sack'), torch:c.glows.length ? prop('torch') : null, now:null }; c.n = holder; c.glows[1] && (c.glows[1].parent = holder, c.glows[1].scaling.setAll(1), c.glows[1].position.set(0, .04, 0)); c.on = null; c.yaw = null; old.dispose();
      if (c.real.torch) holdTorch(c, root);
      act(c, 'idle');
    } catch (e) { if (e) warnOnce('actor', e); try { r?.meshes.forEach(m => m.dispose()); r?.animationGroups.forEach(g => g.dispose()); r?.transformNodes?.forEach(n => n.dispose()); holder?.dispose(); } catch (_) {} }
    finally { if (S.run === run) S.casting--; }
  }
  // a real guard holds his torch up in a closed fist, whatever the rest of him does (after the moves, every frame)
  function holdTorch(c, root) {
    const BB = B(), V = BB.Vector3, R = c.real, N = {}, fist = []; root.getDescendants(false).forEach(n => { N[n.name.replace(/^mixamorig[:_]?/, '')] = n; });
    for (const a of R.groups.run?.targetedAnimations || []) if (/RightHand(Thumb|Index|Middle|Ring|Pinky)/.test(a.target.name) && a.animation.targetProperty === 'rotationQuaternion') fist.push([a.target, a.animation.getKeys()[0].value.clone()]);
    const aim = (b, k, d) => { const n = N[b], q = N[k]; if (!n || !q) return; const to = V.TransformNormal(V.TransformNormal(d, root.getWorldMatrix()), n.parent.getWorldMatrix().clone().invert()).normalize(), r = n.rotationQuaternion, t = new BB.Quaternion(); BB.Quaternion.FromUnitVectorsToRef(q.position.applyRotationQuaternion(r).normalize(), to, t); n.rotationQuaternion = t.multiply(r); n.computeWorldMatrix(true); };
    const up = new V(-.5, -.62, .6), fore = new V(-.12, .8, .58); R.palm = R.body.skeleton.bones.find(b => /RightHandMiddle1$/.test(b.name)) || R.hand;
    R.hold = S.H.scene.onAfterAnimationsObservable.add(() => {
      if (!c.on || !R.torch.isEnabled()) return; root.computeWorldMatrix(true); N.RightArm?.parent.computeWorldMatrix(true); aim('RightArm', 'RightForeArm', up); aim('RightForeArm', 'RightHand', fore); for (const [n, q] of fist) n.rotationQuaternion?.copyFrom(q);
      R.body.skeleton.prepare(true); const p = boneAt(c, R.palm); R.torch.position.copyFrom(p); c.glows[0].position.set(p.x, p.y + 1.15, p.z);
    });
  }
  function act(c, name, still) {
    const R = c.real, g = R.groups[name] || R.groups.idle; if (!g) return;
    if (R.now !== g) { R.now?.stop(); R.now = g; g.start(true, 1); } if (still && g.isPlaying) g.speedRatio = .02; else g.speedRatio = 1;
  }
  const boneAt = (c, b) => { c.real.body.computeWorldMatrix(true); return B().Vector3.TransformCoordinates(B().Vector3.Zero(), b.getFinalMatrix().multiply(c.real.body.getWorldMatrix())); };
  // each frame: the move that fits how fast it goes (or the one its part names), the sack on its back, the torch in its fist
  function moveReal(c, q, t) {
    const R = c.real, o = q[5] || {}, dt = t - (c.t ?? t), v = c.jump || !(dt > 0) ? c.v || 0 : Math.hypot(c.dx, c.dz) / dt; c.v = (c.v || 0) + (v - (c.v || 0)) * .3;
    act(c, o.clip || (c.v > 5 ? 'run' : c.v > .4 ? 'walk' : 'idle'), o.still);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); R.body.skeleton.prepare(true);
    R.sack.setEnabled(!!o.sack); if (o.sack && R.spine) { const p = boneAt(c, R.spine); const w = R.ride ? .3 : .42; R.sack.position.set(p.x - fx * w, p.y - .02, p.z - fz * w); R.sack.rotation.set(0, c.yaw, .12 * Math.sin(t * 9) * Math.min(1, c.v / 6)); }
    if (R.torch) R.torch.setEnabled(!!o.torch);
  }
  function playCast(t) {
    const F = S.film, H = S.H; if (!S.cast) return; const now = F.play(t) || {};
    for (const [id, c] of Object.entries(S.cast)) {
      const q = now[id]; if (!q) { if (c.on !== false) { c.on = false; c.n.setEnabled(false); c.glows.forEach(m => m.setEnabled(false)); c.real?.sack.setEnabled(false); c.real?.torch?.setEnabled(false); } continue; } if (c.on !== true) { c.on = true; c.n.setEnabled(true); c.glows.forEach(m => m.setEnabled(true)); }
      const br = q[1] === 'b' ? window.SamuraiKit.sherwood?.bridgeTop?.(q[0], q[2]) : null, g = Number.isFinite(q[1]) ? q[1] : Math.max(H.baseGround?.(q[0], q[2]) ?? 0, br ?? -99) - (q[1] === 'low' && c.real ? .22 : 0); // ('low': a real character crouched down)
      c.n.position.set(q[0], g, q[2]);
      const want = Math.atan2(-q[3], -q[4]), far = c.yaw == null || Math.hypot(q[0] - c.x, q[2] - c.z) > 3; c.yaw = far ? want : c.yaw + wrap(want - c.yaw) * .14; c.jump = far; c.dx = q[0] - (c.x ?? q[0]); c.dz = q[2] - (c.z ?? q[2]); c.x = q[0]; c.z = q[2]; c.n.rotation.y = c.yaw + (c.real ? Math.PI : 0); // (the kit's figures face the other way)
      if (c.real) moveReal(c, q, t); c.t = t;
      const m = c.n.metadata; for (const k of ['crouch', 'yaw', 'nod']) m[k] = q[5]?.[k] || 0; m.sack = !!q[5]?.sack; m.torch = !!q[5]?.torch;
      if (c.glows.length) { const f = .82 + .12 * Math.sin(t * 23 + c.x) + .1 * Math.sin(t * 37); c.glows[0].scaling.setAll(f); if (c.real) { const p = c.real.torch.position; c.glows[0].position.set(p.x, p.y + 1.15, p.z); } else { c.hand.computeWorldMatrix(true); c.glows[0].position.copyFrom(B().Vector3.TransformCoordinates(vec(0, -.46, -1.42), c.hand.getWorldMatrix())); } c.glows[1].scaling.setAll(.9 + .1 * f); }
    }
    if (S.loot) { const l = F.loot, on = t >= l[0] && t < 31; S.loot.position.set(l[1], on ? (H.baseGround?.(l[1], l[2]) ?? 0) + .42 : -60, l[2]); }
    if (S.coin) { const [t0, a, b] = F.coin, u = t - t0, fall = .36; let x = -60, y = -60, z = 0, r = 0, spin = 0; if (u >= 0 && t < 10) { const k = Math.min(1, u / fall); x = a[0] + (b[0] - a[0]) * k; z = a[2] + (b[2] - a[2]) * k; y = a[1] + (b[1] - a[1]) * k * k; const v = u - fall; if (v > 0) { y = b[1] + .3 * Math.abs(Math.sin(v * 7.5)) * Math.exp(-v * 3.2); x -= Math.min(.35, v * .4); } r = Math.PI / 2 * Math.exp(-Math.max(0, v - .5) * 2.2); spin = u * 13; } S.coin.position.set(x, y, z); S.coin.rotation.set(r, spin, 0); }
  }
  function dropCast() { for (const c of Object.values(S.cast || {})) { try { c.glows.forEach(m => { m.material.emissiveTexture?.dispose(); m.material.dispose(); m.dispose(); }); const R = c.real; if (R) { Object.values(R.groups).forEach(g => { g.stop(); g.dispose(); }); R.hold && S.H.scene.onAfterAnimationsObservable.remove(R.hold); R.sack.dispose(); R.torch?.dispose(); c.n.getChildMeshes(false).forEach(m => { if (m.material && !m.material.isDisposed?.()) m.material.dispose(false, true); }); R.body.skeleton?.dispose(); } c.n.dispose(); } catch (e) {} } S.cast = null; S.run = (S.run || 0) + 1; S.casting = 0; try { S.loot?.dispose(); } catch (e) {} S.loot = null; try { S.coin?.material.dispose(); S.coin?.dispose(); } catch (e) {} S.coin = null; }
  // the hour the village keeps while the film plays (null: its own)
  function hour(real) {
    const F = S.film; if (!S.on || !F?.night) return null; const w = F.sunrise; if (!w || S.t < w[0]) return S.t < F.night || w ? 22.6 : null;
    const u = dawn(); if (u >= 1 || !Number.isFinite(real)) return null; const to = real > 20.5 ? real : real + 24; return (22.6 + (to - 22.6) * u) % 24; // (forward through the night and the sunrise to the real hour)
  }
  const dawn = () => { const w = S.film?.sunrise; return w ? ease(span(S.t, w[0], w[1])) : S.t >= (S.film?.night || 0) ? 1 : 0; };

  // -- an optional sky dome for the village's look (its colours from the film), laid over the real sky while the film
  // plays; the moon and stars fade under it --
  const SKY_VS = `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void) { vDir = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
  const SKY_FS = `precision highp float;
varying vec3 vDir;
uniform vec3 uSun;
uniform vec3 uHorizon;
uniform vec3 uLow;
uniform vec3 uMid;
uniform vec3 uTop;
uniform vec3 uGlow;
uniform float uW;
void main(void) {
  vec3 d = normalize(vDir);
  float h = d.y;
  float s = max(dot(d, normalize(uSun)), 0.0);
  vec3 c = mix(uHorizon, uLow, smoothstep(0.0, 0.13, h));
  c = mix(c, uMid, smoothstep(0.1, 0.38, h));
  c = mix(c, uTop, smoothstep(0.32, 0.92, h));
  c += uGlow * (pow(s, 1200.0) * 6.0 + pow(s, 70.0) * 0.6 + pow(s, 9.0) * 0.3);
  if (h < 0.0) c = uHorizon;
  gl_FragColor = vec4(c, uW);
}`;
  const SKY_HIDE = ['moon', 'halo', 'starfieldMerged'];
  function makeSky() {
    if (S.sky) return S.sky;
    const BB = B(), sc = S.H.scene, K = S.film.sky;
    if (!BB.Effect.ShadersStore.arrivalSkyVertexShader) { BB.Effect.ShadersStore.arrivalSkyVertexShader = SKY_VS; BB.Effect.ShadersStore.arrivalSkyFragmentShader = SKY_FS; }
    const mesh = BB.MeshBuilder.CreateSphere('arrivalSky', { diameter:1360, segments:24, sideOrientation:BB.Mesh.BACKSIDE }, sc);
    const mat = new BB.ShaderMaterial('arrivalSkyMat', sc, { vertex:'arrivalSky', fragment:'arrivalSky' },
      { attributes:['position'], uniforms:['worldViewProjection', 'uSun', 'uHorizon', 'uLow', 'uMid', 'uTop', 'uGlow', 'uW'], needAlphaBlending:true });
    mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.alphaMode = BB.Engine.ALPHA_COMBINE;
    const c3 = a => new BB.Color3(a[0], a[1], a[2]);
    mat.setVector3('uSun', vec(...(K.sun || [-.28, .12, -.95]))); mat.setColor3('uHorizon', c3(K.low || [.9, .6, .5]));
    mat.setColor3('uLow', c3(K.low || [.9, .6, .5])); mat.setColor3('uMid', c3(K.mid || [.7, .5, .6])); mat.setColor3('uTop', c3(K.top || [.3, .3, .5]));
    mat.setColor3('uGlow', c3(K.glow || [1, .86, .55])); mat.setFloat('uW', 0);
    mesh.material = mat; mesh.infiniteDistance = true; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.alphaIndex = -1000;
    mesh.metadata = { camSkip:true, visualOnly:true, _perfNeverFreeze:true };
    S.sky = { mesh, mat, hidden:SKY_HIDE.map(n => sc.getMeshByName(n)).filter(Boolean) };
    return S.sky;
  }
  function updateSky() {
    const K = S.sky; if (!K) return;
    const w = Math.max(0, S.gw), sc = S.H.scene;
    K.mat.setFloat('uW', w);
    if (sc.fogColor) K.mat.setColor3('uHorizon', sc.fogColor);
    K.mesh.setEnabled(w > 0);
    K.hidden.forEach(m => { if (!m.isDisposed()) m.visibility = 1 - w; });
    if (w <= 0 && !S.on) dropSky();
  }
  function dropSky() {
    const K = S.sky; S.sky = null; if (!K) return;
    K.hidden.forEach(m => { if (!m.isDisposed()) m.visibility = 1; });
    try { K.mesh.dispose(); K.mat.dispose(); } catch (e) {}
  }

  // -- the screen: the black fade, the title, the line, the quest card, Skip (the Hub opening's look: its stylesheet,
  // with the motto added) --
  function injectCss() {
    if (document.getElementById('vaCss')) return;
    const st = document.createElement('style'); st.id = 'vaCss';
    st.textContent = `
#voOverlay .vo-motto{margin-top:.55em;font:600 clamp(10px,1.2vw,15px)/1.4 'Cinzel Decorative',Georgia,serif;letter-spacing:.32em;padding-left:.32em;color:#efe2c4;text-transform:uppercase}
#voOverlay .vo-when{position:absolute;left:50%;bottom:21%;transform:translateX(-50%);opacity:0;font:600 clamp(13px,1.7vw,22px)/1.2 'Cinzel Decorative',Georgia,serif;letter-spacing:.5em;padding-left:.5em;color:#efe2c4;text-shadow:0 1px 4px #000,0 0 16px rgba(0,0,0,.9);white-space:nowrap}
@media (max-aspect-ratio:1/1){#voOverlay .vo-motto{letter-spacing:.2em;padding-left:.2em;text-wrap:balance}#voOverlay .vo-when{white-space:normal;text-align:center;width:90vw;letter-spacing:.28em;padding-left:.28em;text-wrap:balance}}
#voOverlay[data-film="arrival"] .vo-title::before{content:"";position:absolute;inset:-34% -16%;z-index:-1;pointer-events:none;background:radial-gradient(closest-side,rgba(10,8,6,.52),rgba(10,8,6,.3) 58%,rgba(10,8,6,0))}
#voOverlay[data-film="arrival"] .vo-kick,#voOverlay[data-film="arrival"] .vo-motto{text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 12px rgba(0,0,0,.75)}`;
    document.head.appendChild(st);
  }
  function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
  function buildUi() {
    dropUi(true);
    const F = S.film, q = S.quest;
    const d = document.createElement('div'); d.id = 'voOverlay'; d.dataset.film = 'arrival';
    d.innerHTML = '<div class="vo-black"></div><div class="vo-wait" aria-hidden="true"></div>'
      + `<div class="vo-title" aria-hidden="true"><div class="vo-kick">${esc(F.kick)}</div><div class="vo-name">${esc(F.name)}</div><div class="vo-orn"><i></i><span>\u25C6</span><i></i></div><div class="vo-motto">${esc(F.motto)}</div></div>`
      + (F.when ? `<div class="vo-when" aria-hidden="true">${esc(F.when[2])}</div>` : '')
      + '<div class="vo-cap" role="status" aria-live="polite"><div class="vo-who"><i></i><b></b><i></i></div><div class="vo-line"></div></div>'
      + (q ? `<div class="vo-quest"><div class="vo-q-ic"><b></b></div><div><div class="vo-q-k">CURRENT QUEST</div><div class="vo-q-t">${esc(q.title)}</div><div class="vo-q-x">${esc(q.text)}</div></div></div>` : '')
      + '<button type="button" class="vo-skip">Skip \u203a</button>';
    d.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (S.on && S.t >= T.skipAfter) skip(); });
    document.body.appendChild(d);
    S.ui = d; S.uiEl = { black:d.querySelector('.vo-black'), wait:d.querySelector('.vo-wait'), title:d.querySelector('.vo-title'), when:d.querySelector('.vo-when'), cap:d.querySelector('.vo-cap'), quest:d.querySelector('.vo-quest') };
    paintUi(0);
  }
  function hostName() { const n = npc(); return (n?.metadata?.displayName || S.film.who || '').toUpperCase(); }
  function caption(on, extra) {
    const el = S.uiEl?.cap, want = extra ? 'x' + extra.t0 : on ? 'host' : ''; if (!el || S.cap === want) return;
    S.cap = want;
    if (extra) { el.querySelector('.vo-who b').textContent = extra.who; el.querySelector('.vo-line').textContent = extra.text; }
    else if (on) { el.querySelector('.vo-who b').textContent = hostName(); el.querySelector('.vo-line').textContent = S.film.lines[S.phase] || S.film.lines.first; }
  }
  function paintUi(t) {
    const E = S.uiEl; if (!E) return;
    let dark = 1 - ease(t / T.fadeIn); for (const [c, d] of S.film.cuts || []) dark = Math.max(dark, 1 - ease(Math.abs(t - c) / d)); // (a cut dips to black)
    E.black.style.opacity = dark.toFixed(3); if (E.when) E.when.style.opacity = fadeWin(t, S.film.when[0], S.film.when[1], .7, .6).toFixed(3);
    E.title.style.opacity = fadeWin(t, T.title, T.titleOut, .8, .6).toFixed(3);
    E.title.style.transform = `translate(-50%,-50%) scale(${(1.04 - .04 * ease(span(t, T.title, T.titleOut))).toFixed(4)})`;
    const extra = (S.film.says || []).find(q => t >= q.t0 - .2 && t < q.t1 + .2), said = !extra && t >= T.say - .2 && t < T.sayEnd + .3;
    caption(said, extra);
    E.cap.style.opacity = (extra ? fadeWin(t, extra.t0 - .2, extra.t1 + .2, .2, .2) : said ? fadeWin(t, T.say - .2, T.sayEnd + .3, .35, .35) : 0).toFixed(3);
    if (E.quest) {
      E.quest.style.opacity = fadeWin(t, T.card, T.cardOut, .6, .45).toFixed(3);
      E.quest.style.transform = `translateX(${(-14 * (1 - ease(span(t, T.card, T.card + .7)))).toFixed(2)}px)`;
    }
    if (t >= T.skipAfter) S.ui.classList.add('skip');
  }
  function dropUi(now) {
    const d = S.ui; S.ui = null; S.uiEl = null; document.body.classList.remove('vo-on');
    if (!d) { const o = document.getElementById('voOverlay'); if (o?.dataset.film === 'arrival') o.remove(); return; }
    if (now) { d.remove(); return; }
    d.style.pointerEvents = 'none'; d.style.transition = 'opacity .45s'; d.style.opacity = '0';
    setTimeout(() => d.remove(), 600);
  }

  // -- the camera --
  function at(p, abs) {
    if (abs) return vec(p[0], p[1], p[2]);
    const y = S.H.baseGround?.(p[0], p[2]) ?? S.H.ground?.(p[0], p[2]);
    return vec(p[0], (Number.isFinite(y) ? y : 0) + p[1], p[2]);
  }
  function fovFor(f) {
    const a = S.H.aspect?.() || 16 / 9;
    if (a >= 1.7) return f;
    return f * Math.pow(Math.min(1.9, 1.78 / Math.max(.3, a)), .65);
  }
  // a shot's camera at u (0..1 through it): a move from -> to looking from look to look2, or an orbit
  function move(sh, u) {
    const BB = B(), e = u * (1.35 - .35 * u);   // (it starts moving at once and settles a little toward the end)
    if (sh.orbit) {
      const o = sh.orbit, a = o.a0 + (o.a1 - o.a0) * ease(u);
      const c = at([o.c[0], 0, o.c[2]], false);
      return { pos:vec(c.x + Math.sin(a) * o.r, c.y + o.y, c.z + Math.cos(a) * o.r), target:at(sh.look, sh.abs), fov:sh.fov || .7 };
    }
    const pos = BB.Vector3.Lerp(at(sh.from, sh.abs), at(sh.to || sh.from, sh.abs), e);
    const target = BB.Vector3.Lerp(at(sh.look, sh.abs), at(sh.look2 || sh.look, sh.abs), e);
    return { pos, target, fov:sh.fov || .65 };
  }
  function closeUp(u) {
    const F = S.film, n = npc();
    if (!n) return null;
    if (!S.head) S.head = headOf(n);
    const hd = S.head, C = F.C || {}, a = C.az ?? Math.PI, d0 = C.d || 4, d = d0 - .35 * ease(u), dy = C.dy ?? (C.kitDy && !n.getChildMeshes(false).some(m => m.skeleton) ? C.kitDy : 0);   // (dy: a hat or a candle above the face; kitDy: only while the host is a kit figure, not a forged model)
    return { pos:vec(hd.x + Math.sin(a) * d, hd.y - .02 + dy, hd.z + Math.cos(a) * d), target:vec(hd.x, hd.y - .16 + dy, hd.z), fov:C.fov || .5 };
  }
  // where the player looks at the end (the film's D.look), turned up to 45 degrees either way when someone stands between
  // the walk camera's place behind the player and the player (a villager on the spot right behind the spawn); read once
  function dLook() {
    if (S.dLook) return S.dLook;
    const F = S.film, p = S.H.player?.(), P = p ? p.position : vec(SPAWN.x, 0, SPAWN.z);
    const L0 = (F.D && F.D.look) ? at(F.D.look, false) : vec(P.x, P.y + 2, P.z - 30);
    const dx = L0.x - P.x, dz = L0.z - P.z, dist = Math.hypot(dx, dz) || 1, y0 = Math.atan2(dx, dz);
    let others = []; try { others = (S.H.npcs?.() || []).filter(q => q && Number.isFinite(q.x)); } catch (e) {}
    const blocked = yaw => {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), cx = P.x - fx * 9.5, cz = P.z - fz * 9.5;   // (the walk camera sits 9 m behind)
      return others.some(q => {
        const ax = q.x - cx, az = q.z - cz, u = ax * fx + az * fz;
        if (u < -.5 || u > 9.5 - .7) return false;                     // (beside or behind the player: not in the way)
        return Math.abs(ax * fz - az * fx) < 1.7;
      });
    };
    let yaw = y0;
    for (const o of [0, .2, -.2, .4, -.4, .6, -.6, .8, -.8]) { if (!blocked(y0 + o)) { yaw = y0 + o; break; } }
    S.dLook = vec(P.x + Math.sin(yaw) * dist, L0.y, P.z + Math.cos(yaw) * dist);
    return S.dLook;
  }
  function overShoulder(t) {
    const BB = B(), F = S.film, p = S.H.player?.(), P = p ? p.position : vec(SPAWN.x, 0, SPAWN.z);
    const L = dLook();
    const fx0 = L.x - P.x, fz0 = L.z - P.z, fl = Math.hypot(fx0, fz0) || 1, fx = fx0 / fl, fz = fz0 / fl, rx = fz, rz = -fx;
    const p0 = vec(P.x - fx * 4.3 + rx * 1.45, P.y + 3.35, P.z - fz * 4.3 + rz * 1.45), t0 = vec(L.x, Math.max(P.y + 2.4, L.y), L.z);   // (up to the landmark's height: a building ahead shows its roof)
    const end = S.H.followPose?.(yawTo(P, L)) || { pos:p0, target:t0 };
    const u = ease(span(t, T.settle, T.end));
    const f0 = fovFor(.66);
    return { pos:BB.Vector3.Lerp(p0, end.pos, u), target:BB.Vector3.Lerp(t0, end.target, u), fov:f0 + (S.fov0 - f0) * u };
  }
  // from the captain's close-up through the film's points into the walk camera's own pose: one move, no cut
  function crane(t) {
    const F = S.film, K = F.crane, V = B().Vector3, p = S.H.player?.(), P = p ? p.position : vec(SPAWN.x, 0, SPAWN.z), e0 = span(t, K.from, T.end), u = e0 * e0 * (3 - 2 * e0);
    const a = closeUp(1) || move(F.shots[F.shots.length - 1], 1), z = S.H.followPose?.(yawTo(P, dLook())) || overShoulder(T.D), Q = [a.pos, ...K.pos.map(q => at(q, true)), z.pos], G = [a.target, ...K.look.map(q => at(q, true)), z.target];
    let i = 0; while (i < K.at.length - 2 && u >= K.at[i + 1]) i++; const k = (u - K.at[i]) / (K.at[i + 1] - K.at[i]), cr = L => V.Hermite(L[i], tan(L, i).scale(K.at[i + 1] - K.at[i]), L[i + 1], tan(L, i + 1).scale(K.at[i + 1] - K.at[i]), k), tan = (L, n) => n === 0 || n === L.length - 1 ? V.Zero() : L[n + 1].subtract(L[n - 1]).scale(1 / (K.at[n + 1] - K.at[n - 1]));
    const f = fovFor(K.fov), f0 = fovFor(a.fov), fov = u < .3 ? f0 + (f - f0) * ease(u / .3) : f + (S.fov0 - f) * ease((u - .55) / .45); return { pos:cr(Q), target:cr(G), fov };
  }
  function shot(t) {
    const F = S.film;
    let c;
    if (F.shots && t < T.C) { // (a film of its own shots: a -> b looking from look to look2, or beside someone of the cast)
      let i = 0; while (i < F.shots.length - 1 && t >= F.shots[i].to) i++; const up = (S.H.aspect?.() || 1.78) < 1, h = up && F.shots[i].tall ? { ...F.shots[i], ...F.shots[i].tall } : F.shots[i], t0 = i ? F.shots[i - 1].to : 0, u = span(t, t0, h.to), k = h.track && (up && h.track.tall ? { ...h.track, ...h.track.tall } : h.track), w = k && S.cast?.[k.who];
      if (k && w) { const y = w.yaw || 0, dx = -Math.sin(y), dz = -Math.cos(y), P = w.n.position, a = S.trk && S.trk.i === i ? S.trk : (S.trk = { i, dx, dz }); a.dx += (dx - a.dx) * .05; a.dz += (dz - a.dz) * .05; c = { pos:vec(P.x + a.dz * k.side + a.dx * k.ahead, P.y + k.up, P.z - a.dx * k.side + a.dz * k.ahead), target:vec(P.x - a.dx * (k.back || 0), P.y + k.look, P.z - a.dz * (k.back || 0)), fov:h.fov }; }
      else c = move({ abs:h.abs, from:h.a, to:h.b, look:h.look, look2:h.look2, fov:h.fov }, u);
      if (h.a && F.cast && t > 11.9 && t < 20) { const q = .02; c.pos.x += q * Math.sin(t * 9.1); c.pos.y += q * Math.sin(t * 11.7); } // (a hand on the camera while he runs)
    }
    else if (F.crane && t >= F.crane.from) return crane(t);
    else if (t < T.B) c = move(F.A, t / T.B);
    else if (t < T.C) c = move(F.B, span(t, T.B, T.C));
    else if (t < T.D) c = closeUp(span(t, T.C, T.D)) || move(F.B, 1);
    else return overShoulder(t);
    return { pos:c.pos, target:c.target, fov:fovFor(c.fov) };
  }

  // -- the hold on black (as the Hub's opening): until every mesh that can be seen, the host's and the film's own are ready,
  // no NPC model is still on its way, the score is decoded and the page's own heavy work is done; at most 8 s --
  function notReady() {
    const sc = S.H.scene, seen = new Set(); let n = 0;
    const own = [S.sky?.mesh];
    const h = npc(); if (h) own.push(...h.getChildMeshes(false));
    for (const m of own) { if (!m || seen.has(m) || !m.subMeshes?.length) continue; seen.add(m); try { if (!m.isReady(true)) n++; } catch (e) {} }
    try { if (S.fx && !S.fx.isReady()) n++; } catch (e) {}
    for (const m of sc.meshes) {
      if (seen.has(m) || !m.subMeshes?.length || !m.isEnabled() || !m.isVisible || !(m.visibility > 0)) continue;
      const inst = m.getClassName?.() === 'InstancedMesh', src = inst ? m.sourceMesh : m;
      if (!src || seen.has(src)) continue;
      seen.add(src);
      try { if (!src.isReady(true, inst)) n++; } catch (e) {}
    }
    return n;
  }
  function prepTick() {
    const P = S.prep, H = S.H, now = performance.now();
    if (now - P.at > PREP.max + (P.worked ? PREP.work : 0)) {
      // (Dec 20) at the cap the page's own heavy work is still done here, on black, with what has arrived: on the live site
      // models were still downloading when the player walked, the hold never settled, and the minimap's picture then came
      // after the film (the hitch Miguel saw on his phone). The hold then waits for that alone, up to PREP.work more.
      if (!P.worked && !P.late) { P.late = true; let w = 0; try { w = Number(H.prepWork?.()) || 0; } catch (e) {} if (w) { P.worked = true; P.pending = { ...(P.pending || {}), work:w }; return false; } }
      if (S.casting && now - P.at < PREP.cast) return false;   // (Dec 25: the real characters are still coming in: never the stand-ins in their place because of a slow first visit)
      P.why = 'cap'; return true;
    }
    if (now - P.last < PREP.every) return false;
    P.last = now;
    if (P.late) { // (after the cap: only that picture)
      let w = 0; try { w = Number(H.prepWork?.()) || 0; } catch (e) {}
      P.pending = { ...(P.pending || {}), work:w };
      if (!w && !(S.casting && now - P.at < PREP.cast)) { P.why = 'cap'; return true; }
      return false;
    }
    let meshes = 0; try { meshes = notReady(); } catch (e) {}
    const npcs = (S.casting || 0) + (S.film.host && H.npcPending?.(S.film.host) ? 1 : 0) + (Number(H.npcsLoading?.()) || 0);
    const score = A.ctx && !A.done ? 1 : 0;
    let files = 0; try { files = H.scene.getWaitingItemsCount?.() || 0; } catch (e) {}
    let work = 0; try { work = Number(H.busy?.()) || 0; } catch (e) {}
    P.pending = { meshes, npcs, score, files, work };
    if (meshes < P.best) { P.best = meshes; P.bestAt = now; }
    if ((meshes === 0 || now - P.bestAt > PREP.stall) && !npcs && !score && !files) {
      // the page's own heavy work done here, on black, not after the film (the minimap's picture): the hold waits for it
      if (!work && !P.worked) { try { work = Number(H.prepWork?.()) || 0; } catch (e) {} if (work) { P.worked = true; P.pending.work = work; } }
      if (!work) { P.why = meshes ? 'stalled' : 'ready'; return true; }
    }
    return false;
  }

  // -- each frame --
  function update(dt) {
    const H = S.H; if (!H || !S.film) return;
    dt = Math.min(.1, Math.max(0, Number(dt) || 0));
    S.clock += dt;
    if (!S.on) { if (S.gw > 0 || S.sky) { S.gw = Math.max(0, S.gw - dt / 5); try { updateSky(); } catch (e) {} } return; }
    if (!H.canRun?.()) { finish(true); return; }
    if (S.prep) {
      const done = prepTick(), P = S.prep;
      if (S.uiEl?.wait) S.uiEl.wait.style.opacity = !done && performance.now() - P.at > PREP.wait ? '1' : '0';
      if (!done) { frame(0, dt); return; }
      S.prepInfo = { ms:Math.round(performance.now() - P.at), why:P.why, pending:P.pending };
      S.prep = null; dt = 0;
      try { S.fx?.start(); } catch (e) {}
    }
    scoreTick();
    let t = S.t + dt;
    const sa = scoreTime();
    if (sa != null) t = Math.abs(sa - t) > .08 ? sa : t + (sa - t) * .25;
    frame(Math.max(S.t, t), dt);
    S.synced = sa != null ? { t:S.t, at:sa } : null;
  }
  function frame(t, dt) {
    const H = S.H, n = npc(), p = H.player?.();
    S.t = t;
    paintUi(t);
    S.gw = ease(t / .8);
    try { updateSky(); } catch (e) { warnOnce('sky', e); }
    if (S.cast) try { playCast(t); } catch (e) { warnOnce('cast', e); }
    if (S.dark && t >= S.film.night) { const w = S.film.sunrise, over = !w || t >= w[1]; if (over) S.dark = false; if (over || performance.now() - (S.skyAt || 0) > 90) { S.skyAt = performance.now(); try { H.sky?.(); } catch (e) {} } } // (the morning after, or the sun coming up)
    const hide = t < T.D; if (hide !== S.hid) { S.hid = hide; H.hidePlayer?.(hide); }
    S.cam = shot(t);
    // the host faces the camera for its close-up and talks through its line
    if (n) {
      if (t >= T.C - .4 && t < T.D) turn(n, yawTo(n.position, S.cam.pos), 9, dt);
      if (n.metadata) n.metadata.gameHold = { clip:t >= T.say && t < T.sayEnd ? 'talk' : 'idle' };
    }
    // the player comes into the picture at D already facing where the film looks (back to the camera, as the walk begins)
    if (p) {
      if (t < T.D) { if (S.pyaw != null) p.rotation.y = S.pyaw; }
      else p.rotation.y = yawTo(p.position, dLook());
    }
    if (t >= T.end) finish(false);
  }
  function camera() { return S.on ? S.cam : null; }
  // (close: the quest-giver's close-up, lit a little more at night so the face reads)
  const dayGrade = () => { const u = dawn(), a = S.film.grade, b = S.film.day || {}, o = { ...a }; for (const k of Object.keys(b)) o[k] = a[k] + (b[k] - a[k]) * u; return o; };
  function grade() { return S.gw > 0 && S.film?.grade ? { w:S.gw, g:S.film.night ? dayGrade() : S.film.grade, close:S.on && S.t >= T.C && S.t < (S.film.crane?.from || T.D) } : null; }
  // storms, heavy rain and fog would hide the village: the film shows it in calmer weather (the weather fades back after)
  function holdWeather(mode) { if (!S.on) return null; return ['storm', 'heavy-rain', 'fog'].includes(mode) ? (S.film.calm || 'clear') : null; }
  function duck() { return S.on || A.playing; }

  function finish(skipped) {
    if (!S.on) return;
    S.on = false; S.prep = null; S.endedAt = performance.now();
    setMark(S.v);
    const H = S.H, n = npc(), p = H.player?.();
    if (S.hid) { S.hid = false; H.hidePlayer?.(false); }
    dropFx(!skipped); dropCast(); if (S.dark) { S.dark = false; try { H.sky?.(); } catch (e) {} }
    if (skipped) scoreStop(.6);
    if (n) { try { n.metadata.baseRotationY = n.metadata.baseRotationY ?? n.rotation.y; } catch (e) {} }
    freeHost();
    const yaw = p ? (S.film.D?.look ? yawTo(p.position, dLook()) : p.rotation.y) : 0;
    if (p) H.faceCamera?.(yaw);
    const cam = H.camera?.();
    if (cam) {
      if (skipped) { const end = H.followPose?.(yaw); if (end) { cam.position.copyFrom(end.pos); cam.setTarget(end.target); } }
      cam.fov = S.fov0;
    }
    S.cam = null; S.head = null; S.dLook = null;
    caption(false);
    dropUi(false);
    H.markers?.();
    try { H.pickups?.(true); } catch (e) {}
    H.releaseCards?.();
  }
  function skip() { finish(true); }
  function key(e) {
    if (!S.on) return false;
    const k = String(e.key || '').toLowerCase();
    if (k === 'm') return false;
    if (!e.repeat && S.t >= T.skipAfter && ['escape', ' ', 'enter', 'o'].includes(k)) skip();
    return true;
  }

  window.VillageArrival = {
    init, walkStarted, prime, update, key, camera, grade, hour, holdWeather, duck, skip, again,
    get on() { return S.on; },
    get prepping() { return !!(S.on && S.prep); },
    prepLeft: () => S.on && S.prep ? Math.max(0, PREP.max - (performance.now() - S.prep.at)) : 0,
    settling: (ms = 12000) => !!(S.on || (S.endedAt && performance.now() - S.endedAt < ms)),
    films:FILMS,
    _test:{ S, A, T, FILMS, start, finish, frame, wanted, due, shot, phase, notReady, PREP, loadScore,
      seek:t => { if (S.on) { S.prep = null; frame(t, 1 / 30); } } }
  };
})();
