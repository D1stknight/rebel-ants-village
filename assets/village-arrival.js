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
  const PREP = { max:8000, stall:2000, every:120, wait:900, work:6000 }; // (work: more time on black for the page's own, prepWork)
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
    sherwood: {
      kick:'THE OUTLAWS OF', name:'SHERWOOD', motto:'Take it from the rich. Give it all back.',
      host:'sher-captain', who:'Captain Redfeather',
      lines:{
        first:'A new face. Good. The Sheriff already knows all of ours.',
        called:'There you are. Sit by the fire. There is work for quick hands.',
        after:'The colony is awake, they say. We never really went to bed.'
      },
      A:{ abs:true, from:[27, 43, 66], to:[13, 36, 50], look:[-44, 6, -60], look2:[-36, 8, -58], fov:.64 },
      B:{ abs:true, from:[31, 5.5, -1], to:[26.5, 11.5, -8], look:[0, 9, -36], look2:[0, 13.5, -36], fov:.7 },
      C:{ az:-.42, d:4.6, fov:.5, kitDy:-1.12 },
      D:{ look:[2, 9, -34] },
      grade:{ contrast:1.13, vignette:2.3, exposure:1.2, lanterns:.8, nightLift:.1 },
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
      B:{ orbit:{ c:[0, 0, 14], r:24, y:7, a0:2.55, a1:2.0 }, look:[0, 6, 38.6], fov:.7 },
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
      B:{ orbit:{ c:[0, 0, 34], r:20, y:6, a0:-2.6, a1:-2.05 }, look:[0, 3, 40], fov:.7 },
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
      B:{ orbit:{ c:[-46, 0, 69], r:20, y:6, a0:2.2, a1:1.55 }, look:[-46, 7, 69], fov:.7 },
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
      B:{ orbit:{ c:[0, 0, 8], r:24, y:7, a0:-2.55, a1:-2.0 }, look:[0, 4, 30], fov:.7 },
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
  function setMark(v) { const m = marks() || {}; m[v] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  // the story started over: each village's film plays again on the next visit there
  function again() { const m = marks() || {}; m.reset = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function due(v) {
    const q = param(); if (q === '1') return true; if (q === '0') return false;
    const m = marks(); if (!m) return false;               // (storage blocked: never risk playing it on every load)
    if (m[v] && (!m.reset || m[v] >= m.reset)) return false;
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
    injectCss();
    if (due(S.v)) loadScore();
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
    setMark(S.v);
    S.on = true; S.t = 0; S.cap = ''; S.cam = null; S.gw = 0; S.endedAt = 0; S.dLook = null;
    S.fov0 = H.camera?.()?.fov || .8;
    S.phase = phase();
    H.freeze?.(); H.holdCards?.();
    const n = npc(); if (n) { try { holdHost(n); } catch (e) { warnOnce('host', e); } }
    S.head = null;
    const p = H.player?.();
    if (p) { S.pyaw = p.rotation.y; }
    try { makeFx(); } catch (e) { warnOnce('fx', e); }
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
      + '<div class="vo-cap" role="status" aria-live="polite"><div class="vo-who"><i></i><b></b><i></i></div><div class="vo-line"></div></div>'
      + (q ? `<div class="vo-quest"><div class="vo-q-ic"><b></b></div><div><div class="vo-q-k">CURRENT QUEST</div><div class="vo-q-t">${esc(q.title)}</div><div class="vo-q-x">${esc(q.text)}</div></div></div>` : '')
      + '<button type="button" class="vo-skip">Skip \u203a</button>';
    d.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (S.on && S.t >= T.skipAfter) skip(); });
    document.body.appendChild(d);
    S.ui = d; S.uiEl = { black:d.querySelector('.vo-black'), wait:d.querySelector('.vo-wait'), title:d.querySelector('.vo-title'), cap:d.querySelector('.vo-cap'), quest:d.querySelector('.vo-quest') };
    paintUi(0);
  }
  function hostName() { const n = npc(); return (n?.metadata?.displayName || S.film.who || '').toUpperCase(); }
  function caption(on) {
    const el = S.uiEl?.cap, want = on ? 'host' : ''; if (!el || S.cap === want) return;
    S.cap = want;
    if (on) { el.querySelector('.vo-who b').textContent = hostName(); el.querySelector('.vo-line').textContent = S.film.lines[S.phase] || S.film.lines.first; }
  }
  function paintUi(t) {
    const E = S.uiEl; if (!E) return;
    E.black.style.opacity = (1 - ease(t / T.fadeIn)).toFixed(3);
    E.title.style.opacity = fadeWin(t, T.title, T.titleOut, .8, .6).toFixed(3);
    E.title.style.transform = `translate(-50%,-50%) scale(${(1.04 - .04 * ease(span(t, T.title, T.titleOut))).toFixed(4)})`;
    const said = t >= T.say - .2 && t < T.sayEnd + .3;
    caption(said);
    E.cap.style.opacity = (said ? fadeWin(t, T.say - .2, T.sayEnd + .3, .35, .35) : 0).toFixed(3);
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
  function shot(t) {
    const F = S.film;
    let c;
    if (t < T.B) c = move(F.A, t / T.B);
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
      P.why = 'cap'; return true;
    }
    if (now - P.last < PREP.every) return false;
    P.last = now;
    if (P.late) { // (after the cap: only that picture)
      let w = 0; try { w = Number(H.prepWork?.()) || 0; } catch (e) {}
      P.pending = { ...(P.pending || {}), work:w };
      if (!w) { P.why = 'cap'; return true; }
      return false;
    }
    let meshes = 0; try { meshes = notReady(); } catch (e) {}
    const npcs = (S.film.host && H.npcPending?.(S.film.host) ? 1 : 0) + (Number(H.npcsLoading?.()) || 0);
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
  function grade() { return S.gw > 0 && S.film?.grade ? { w:S.gw, g:S.film.grade, close:S.on && S.t >= T.C && S.t < T.D } : null; }
  // storms, heavy rain and fog would hide the village: the film shows it in calmer weather (the weather fades back after)
  function holdWeather(mode) { if (!S.on) return null; return ['storm', 'heavy-rain', 'fog'].includes(mode) ? (S.film.calm || 'clear') : null; }
  function duck() { return S.on || A.playing; }

  function finish(skipped) {
    if (!S.on) return;
    S.on = false; S.prep = null; S.endedAt = performance.now();
    const H = S.H, n = npc(), p = H.player?.();
    if (S.hid) { S.hid = false; H.hidePlayer?.(false); }
    dropFx(!skipped);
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
    init, walkStarted, prime, update, key, camera, grade, holdWeather, duck, skip, again,
    get on() { return S.on; },
    get prepping() { return !!(S.on && S.prep); },
    prepLeft: () => S.on && S.prep ? Math.max(0, PREP.max - (performance.now() - S.prep.at)) : 0,
    settling: (ms = 12000) => !!(S.on || (S.endedAt && performance.now() - S.endedAt < ms)),
    films:FILMS,
    _test:{ S, A, T, FILMS, start, finish, frame, wanted, due, shot, phase, notReady, PREP, loadScore,
      seek:t => { if (S.on) { S.prep = null; frame(t, 1 / 30); } } }
  };
})();
