// assets/village-opening.js: the Hub's opening scene (Dec 16; the plan's "first five minutes", from the review).
// The first time a new player walks in the Hub (the Hub Journey's first step, nothing done yet) a short film plays,
// shot like Miguel's reference "The First Warning": a golden sunset over the square, the camera pushing in through the
// north torii toward the great cherry tree under the title "REBEL ANTS UNIVERSE / HUB VILLAGE"; the ground shakes, birds
// burst from the crown; at ground level red cracks glow out across the paving from the roots, embers rising; an Ashigaru
// scout runs in (the camera tracking in front of him), stops and turns to the player in close-up ("Red dust, from the
// roots. Just like the old stories."); the Hub Guide turns to the player ("The tunnels have started breathing again.");
// over the player's shoulder the NEW QUEST card comes up and the camera settles behind the Rebel. About 24 seconds with
// its own score (assets/audio/music/hub-opening.mp3; the village music waits meanwhile). Esc, Space, Enter, O, a tap or
// Skip ends it after the first moment. Once a device (localStorage rebelAntsOpening:v1) until the story starts over
// (again(): the journal's Start over, or a start over on another device reaching this one); ?opening=1 plays it again,
// ?opening=0 never (tests, previews).
// The film owns the walk camera while it plays (camera(): village.html's render loop) and asks for a golden-hour light
// (gradeWeight(): applyWeatherLighting, the lanterns' factor), clear weather (holdClear()) and quiet village music
// (duck()); afterwards the light eases back to the real hour over a few seconds.
// Before its clock starts the film holds on black (PREP) until what it draws is ready: every mesh that can be seen has
// its shaders built (a first play built some 80 of them while it ran, the cracks' and dust's at their own moments:
// hitches the music's clock then jumped over), the models still loading are in (the villagers', the Hub Guide's and
// the scout's above all) and the score is decoded; at most 8 s (2 s without progress: something that never gets
// ready). village.html holds back its own heavy work meanwhile (the minimap's top-down picture, Ant-Thony's model,
// other players' models, the games pack).
// While the first step lasts the Hub Guide stands by the tree (talking to him is the step); after the scene the scout
// waits beside him. Both go back to their own places, out of sight, once the guide has been spoken to and the player is
// 45 m away or in a room, and at once in admin mode (a layout save never keeps where the scene put them).
// The cracks keep a faint glow round the tree while the first two steps last (the red dust leads to the roots).
// The Hub Journey's second step (Red Dust at the Roots): what the red dust pushed up, a glowing root memory between the
// roots of the great tree with a little red dust still rising round it, drawn while that step lasts; walking up to it
// picks it up (host.collect: the step's collect event). Not a layout collectible: it never counts toward the collections.
// window.VillageOpening = { init(host), walkStarted(), prime(), update(dt), key(e), look(), shake(), camera(), gradeWeight(),
//   holdClear(), duck(), skip(), lines(npc), guideTarget(want), again(), on }
(function () {
  'use strict';
  const KEY = 'rebelAntsOpening:v1';
  const GUIDE = 'hub-ashigaru-villager-01', SCOUT = 'hub-ashigaru-villager-1779749970314-104';
  const TREE = { x:-1.51, z:-2.41 };                         // the great cherry tree in the middle of the square
  const SPAWN = { x:0, z:20 };
  const GUIDE_AT = { x:-5.5, z:12.5 }, SCOUT_AT = { x:-3.2, z:10.3 };
  const RUN = [[-25, 3.5], [-15, 6.8], [-3.2, 10.3]];         // the scout's run, in from the west side of the square
  const SCORE = '/assets/audio/music/hub-opening.mp3';
  // the film (seconds, on the score's clock): A the push-in (title, the shake, the birds on the first drum hit at 4.0),
  // B the cracks at ground level, C tracking the running scout, D the scout's close-up, E the guide's close-up, F over the
  // player's shoulder with the quest card, easing into the walk camera by the end
  const T = { fadeIn:1.2, title:.9, titleOut:3.9, rumble:2.6, hit:4.0, birds:4.0, shotB:5.2, cracks:5.35, cracksFull:7.8,
    embers:5.4, embersEnd:12.6, dust:5.0, dustEnd:9.5, after:7.75, run:8.6, shotC:9.0, arrive:12.4, shotD:12.4,
    say1:12.85, say1End:16.65, shotE:16.8, turn:16.9, say2:17.25, say2End:20.45, shotF:20.55, settle:21.55, card:20.85, cardOut:23.45,
    end:23.95, skipAfter:1.2 }; // (Dec 20, Miguel: the lines were "so fast I can't read it": about 14 letters a second now)
  const PREP = { max:8000, stall:2000, every:120, wait:900, work:6000 }; // ms: the hold on black before the film's clock starts (work: more for the page's own, prepWork)
  const SAY = { scout:['Ashigaru Scout', 'Red dust, from the roots. Just like the old stories.'], guide:['Hub Guide', 'The tunnels have started breathing again.'] };
  const QUEST = { title:'The First Step', text:'Talk to the Hub Guide.' };
  const LINES = {
    scout:['Red dust came up between the roots. The old stories say it rises when the tunnels below wake.', 'Talk to the Hub Guide. Nobody knows the old stories better.'],
    guide:['You felt it too. The ground has not shaken like that since before the colony was built.',
      'Red dust from the roots means the tunnels beneath us are waking.',
      'Go and look between the roots of the great tree. Whatever the ground pushed up, bring it into the light.']
  };
  const MEM_ID = 'hub-red-dust-memory';
  const MEM_AT = { x:-0.82, z:7.87 };                         // at the roots, on the spawn's side of the trunk (0.6 m in from where a Rebel can stand)
  const MEM_REACH = 2.1;
  const RELEASE_M = 45;
  const CRACK_R = 18;                                          // the cracks' ground patch: 36 m square round the tree
  const S = { H:null, on:false, t:0, cam:null, gw:0, birds:null, dust:null, embers:null, crk:null, sky:null, ui:null, uiEl:null, cap:'', tick:9,
    canopy:null, warned:false, mem:null, fov0:.8, heads:{}, pyaw:null, clock:0, hid:false };
  const A = { buf:null, loading:null, ctx:null, gain:null, src:null, t0:0, playing:false, tremor:false };
  const B = () => window.BABYLON;
  const clamp01 = u => u <= 0 ? 0 : u >= 1 ? 1 : u;
  const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const turn = (node, yaw, rate, dt) => { if (node) node.rotation.y += wrap(yaw - node.rotation.y) * (1 - Math.exp(-rate * dt)); };
  const param = () => new URLSearchParams(location.search).get('opening');
  const vec = (x, y, z) => new (B().Vector3)(x, y, z);
  const span = (t, a, b) => clamp01((t - a) / (b - a));
  // in over fin from a, out over fout up to b
  const fadeWin = (t, a, b, fin, fout) => t <= a || t >= b ? 0 : Math.min(ease((t - a) / fin), ease((b - t) / fout));

  function init(host) { S.H = host; injectCss(); if (host?.village === 'hub' && mayPlay()) loadScore(); }

  // -- the two NPCs: put by the tree, given back. What each was doing is kept on the NPC itself (metadata._openingHome):
  // the village makes its NPCs again as the layout loads, and a new one simply starts at its own place --
  function npc(id) { const n = S.H?.npc?.(id); return n && !n.isDisposed?.() ? n : null; }
  function putAt(n, at, ry) {
    const y = S.H.ground?.(at.x, at.z);
    n.position.set(at.x, Number.isFinite(y) ? y : n.position.y, at.z);
    if (ry != null) n.rotation.y = ry;
    const m = n.metadata, v = vec(at.x, n.position.y, at.z);
    m.spawn = v.clone(); m.home = v.clone(); m.wanderOrigin = v.clone(); m.target = null; m.waitUntil = 0;
  }
  function place(id, at, ry, extra) {
    const n = npc(id); if (!n) return null;
    const m = n.metadata || (n.metadata = {});
    if (!m._openingHome) m._openingHome = { x:n.position.x, y:n.position.y, z:n.position.z, ry:n.rotation.y, spawn:m.spawn, home:m.home, wanderOrigin:m.wanderOrigin,
      base:m.baseRotationY, behavior:m.behavior, name:m.displayName, speed:m.animationSpeed, noTalk:m.noTalk };
    putAt(n, at, ry);
    m.behavior = 'idle'; m.baseRotationY = ry; Object.assign(m, extra || {});
    return n;
  }
  const isPlaced = id => !!npc(id)?.metadata?._openingHome;
  function giveBack(id) {
    const n = npc(id), L = n?.metadata?._openingHome; if (!L) return;
    const m = n.metadata;
    delete m._openingHome; delete m.gameHold; delete m._questHidden;
    n.position.set(L.x, L.y, L.z); n.rotation.y = L.ry;
    m.spawn = L.spawn; m.home = L.home; m.wanderOrigin = L.wanderOrigin; m.target = null;
    m.baseRotationY = L.base; m.behavior = L.behavior; m.displayName = L.name; m.animationSpeed = L.speed;
    if (L.noTalk) m.noTalk = L.noTalk; else delete m.noTalk;
  }
  function hold(n, clip) { if (n) n.metadata.gameHold = { clip }; }
  function far(id) {
    const p = S.H.player?.(), n = npc(id);
    return !p || !n || Math.hypot(p.position.x - n.position.x, p.position.z - n.position.z) > RELEASE_M;
  }
  // every half second (every frame in admin mode): the guide by the tree while the first step lasts, both home after it
  function sync() {
    const H = S.H; if (!H || H.village !== 'hub') return;
    if (H.admin?.()) { giveBack(GUIDE); giveBack(SCOUT); return; }
    if (S.on) return;
    const first = !!H.firstStep?.(), away = id => H.inRoom?.() || far(id);
    if (first) { if (!isPlaced(GUIDE)) place(GUIDE, GUIDE_AT, yawTo(GUIDE_AT, SPAWN)); }
    else if (isPlaced(GUIDE) && away(GUIDE)) giveBack(GUIDE);
    if (!first && isPlaced(SCOUT) && away(SCOUT)) giveBack(SCOUT);
  }

  // -- when to play --
  // (Dec 25) seen once it has ended; 'try:1' = cut off before its end (the page died): it plays once more, not a third time
  function seen() { try { const v = localStorage.getItem(KEY); return !!v && v !== 'try:1'; } catch (e) { return true; } }
  function mayPlay() { const q = param(); return q === '1' || (q !== '0' && !seen()); }
  // the story started over: the film plays again on the next first walk in the Hub
  function again() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function wanted() {
    const H = S.H, q = param();
    if (!H || H.village !== 'hub' || q === '0' || !H.canRun?.()) return false;
    if (q === '1') return true;
    if (H.jump?.() || !H.firstStep?.()) return false;
    if (seen()) return false;
    const p = H.player?.(); return !!p && Math.hypot(p.position.x - SPAWN.x, p.position.z - SPAWN.z) < 12;
  }
  function walkStarted() { try { if (!S.on && wanted()) start(); } catch (e) { console.warn('Opening scene did not start', e); } }

  // -- the score: fetched and decoded ahead (no sound context needed for that), played in a context of its own that is
  // made in the click that starts the walk (phones only start sound inside a tap); the film follows its clock --
  function loadScore() {
    if (A.loading) return A.loading;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC || window._openingDt) { A.done = true; return (A.loading = Promise.resolve(null)); }
    A.loading = fetch(SCORE).then(r => { if (!r.ok) throw new Error('score ' + r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => { const d = new OC(2, 44100, 44100).decodeAudioData(b, ok, no); if (d && d.then) d.then(ok, no); }))
      .then(buf => { A.buf = buf; return buf; })
      .catch(e => { console.warn('Opening: the score did not load', e); return null; })
      .finally(() => { A.done = true; });
    return A.loading;
  }
  function scoreStart() {
    const lvl = Number(S.H.scoreLevel?.()) || 0;
    if (lvl <= 0 || window._openingDt) { A.tremor = true; S.H.sound?.('tremor'); return; }
    loadScore();
    if (A.ctx && A.ctx.state !== 'closed' && A.gain) { A.gain.gain.value = Math.min(1, lvl); return; } // (made in the tap: prime)
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      A.ctx = new AC(); A.ctx.resume?.().catch(() => {});
      A.gain = A.ctx.createGain(); A.gain.gain.value = Math.min(1, lvl); A.gain.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; A.tremor = true; S.H.sound?.('tremor'); }
  }
  // the source starts once the context runs and the score is decoded, at the film's own time (a late start stays in step)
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
  // no film came (never the tremor sound early)
  function prime() {
    try {
      if (S.on || A.ctx || !S.H || S.H.village !== 'hub' || !mayPlay()) return;
      const lvl = Number(S.H.scoreLevel?.()) || 0;
      if (lvl <= 0 || window._openingDt) return;
      scoreStart();
      const c = A.ctx; if (c) setTimeout(() => { if (A.ctx === c && !S.on) scoreClose(); }, 40000);
    } catch (e) {}
  }
  function scoreClose() { const c = A.ctx; A.ctx = null; A.gain = null; A.src = null; A.playing = false; if (c) { try { c.close(); } catch (e) {} } }
  function scoreStop(fade) {
    if (A.tremor) { A.tremor = false; S.H.stopSound?.(); }
    if (!A.ctx) return;
    const c = A.ctx, g = A.gain, s = A.src;
    A.ctx = null; A.gain = null; A.src = null; A.playing = false;
    try { if (g) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + fade); } } catch (e) {}
    setTimeout(() => { try { s?.stop(); } catch (e) {} try { c.close(); } catch (e) {} }, fade * 1000 + 120);
  }

  function start() {
    const H = S.H;
    try { localStorage.setItem(KEY, localStorage.getItem(KEY) ? 'try:2' : 'try:1'); } catch (e) {}
    S.on = true; S.t = 0; S.cap = ''; S.cam = null; S.gw = 0; S.heads = {};
    S.fov0 = H.camera?.()?.fov || .8;
    H.freeze?.(); H.holdCards?.();
    const g = place(GUIDE, GUIDE_AT, yawTo(GUIDE_AT, TREE), { noTalk:true });
    const s = place(SCOUT, { x:RUN[0][0], z:RUN[0][1] }, yawTo({ x:RUN[0][0], z:RUN[0][1] }, { x:RUN[1][0], z:RUN[1][1] }),
      { noTalk:true, displayName:'Ashigaru Scout', animationSpeed:{ ...(npc(SCOUT)?.metadata?.animationSpeed || {}), run:.85 } });
    hold(g, 'idle'); hold(s, 'idle'); if (s) s.metadata._questHidden = true; // (out of sight until he runs in: the NPC loop hides him)
    const p = H.player?.();
    if (p) { p.rotation.y = yawTo(p.position, TREE); S.pyaw = p.rotation.y; }
    S.canopy = canopy();
    // everything the film draws is made now, under the black (its shaders compile before the first picture)
    try { window._newTerrain?.birds?.setVisible(false); } catch (e) {}   // (the village's own flocks keep out of the film: its birds burst from the tree)
    try { makeCracks(); } catch (e) { console.warn('Opening: cracks', e); }
    try { makeBirds(); } catch (e) { console.warn('Opening: birds', e); }
    try { makeEmbers(); } catch (e) { console.warn('Opening: embers', e); }
    try { makeDust(); } catch (e) { console.warn('Opening: dust', e); }   // (started at its moment)
    try { makeSky(); } catch (e) { console.warn('Opening: the sky', e); }
    S.dustOn = false;
    S.prep = { at:performance.now(), last:0, best:Infinity, bestAt:performance.now(), pending:null };
    buildUi();
    document.body.classList.add('vo-on');
    H.markers?.(); // (the quest markers hide while it plays)
    scoreStart();
    S.cam = shot(0);
  }

  // the great tree's crown: where the birds start
  function canopy() {
    const BB = B(), sc = S.H.scene;
    let lo = null, hi = null;
    try {
      const root = [...sc.transformNodes, ...sc.meshes].find(n => /^cherry_blossomRootClone/.test(n.name) && Math.hypot(n.position.x - TREE.x, n.position.z - TREE.z) < 3);
      if (root) { const v = root.getHierarchyBoundingVectors(true); lo = v.min; hi = v.max; }
    } catch (e) {}
    if (!lo || !Number.isFinite(hi.y) || hi.y - lo.y < 4) { lo = new BB.Vector3(TREE.x - 8, 0, TREE.z - 8); hi = new BB.Vector3(TREE.x + 8, 17, TREE.z + 8); }
    const h = hi.y - lo.y, cx = (lo.x + hi.x) / 2, cz = (lo.z + hi.z) / 2;
    return { cx, cz, r:Math.max(3, Math.min(hi.x - lo.x, hi.z - lo.z) * .3), y0:lo.y + Math.min(14, h * .3), y1:lo.y + Math.min(25, h * .55), h, top:hi.y, ground:lo.y };
  }

  // -- the birds: one thin-instanced mesh of V-shaped birds that flap (the scale in y goes through zero) --
  function makeBirds() {
    dropBirds();
    const BB = B(), sc = S.H.scene, c = S.canopy, n = S.H.lite?.() ? 24 : 40;
    const mesh = new BB.Mesh('openingBirds', sc), vd = new BB.VertexData(), normals = [];
    // a gull-wing silhouette (raised at the elbow, swept back to the tips) with a slim body and a fanned tail:
    // it reads as a bird at any size, where a kite shape read as a black shard
    vd.positions = [0, 0, .32,  -.06, 0, .06,  .06, 0, .06,  -.05, 0, -.12,  .05, 0, -.12,  -.11, 0, -.34,  .11, 0, -.34,
      -.40, .15, .04,  -.42, .13, -.14,  -.82, .03, -.25,   .40, .15, .04,  .42, .13, -.14,  .82, .03, -.25];
    vd.indices = [0, 1, 2,  1, 3, 2,  2, 3, 4,  3, 5, 4,  4, 5, 6,   1, 7, 3,  3, 7, 8,  7, 9, 8,   2, 4, 10,  4, 11, 10,  10, 11, 12];
    BB.VertexData.ComputeNormals(vd.positions, vd.indices, normals); vd.normals = normals; vd.applyToMesh(mesh);
    const mat = new BB.StandardMaterial('openingBirdMat', sc);
    mat.diffuseColor = new BB.Color3(.06, .05, .05); mat.emissiveColor = new BB.Color3(.04, .03, .03); mat.specularColor = BB.Color3.Black(); mat.backFaceCulling = false;
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { camSkip:true };
    // they burst out of the crown away from the opening shot's camera (north of the tree): out to the sides and
    // into the sunset, never toward the lens, in a few loose flocks
    const birds = [], flocks = [-2.9, -2.2, -1.57, -.95, -.25].map(f => f + (Math.random() - .5) * .2);
    for (let i = 0; i < n; i++) {
      const fa = flocks[i % flocks.length], a = fa + (Math.random() - .5) * .9, r = c.r * (.3 + Math.random() * .7);
      const dir = fa + (Math.random() - .5) * .5, sp = 7 + Math.random() * 3.5;
      birds.push({ p0:new BB.Vector3(c.cx + Math.cos(a) * r, c.y0 + Math.random() * (c.y1 - c.y0), c.cz + Math.sin(a) * r), p:new BB.Vector3(),
        v0:new BB.Vector3(Math.cos(dir) * sp, 2.6 + Math.random() * 2.6, Math.sin(dir) * sp), v:new BB.Vector3(),
        t0:T.birds + (i % flocks.length) * .1 + Math.random() * .35, f:7 + Math.random() * 3, ph:Math.random() * 6.3, bend:(Math.random() - .5) * .9,
        s:1.15 + Math.random() * .45 });
    }
    const buf = new Float32Array(16 * n);
    mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
    S.birds = { mesh, mat, birds, buf, m:new BB.Matrix(), q:new BB.Quaternion(), s:new BB.Vector3() };
    updateBirds();
  }
  // where each bird is at the film's time (worked out from its start, so a seek or a skipped frame lands right)
  function updateBirds() {
    const W = S.birds; if (!W) return;
    const BB = B(), t = S.t;
    W.birds.forEach((b, i) => {
      const age = t - b.t0, live = age >= 0 && age < 6.5;
      if (live) {
        // a slow curve in the flat (the heading turns at b.bend rad/s) and a climb that eases off
        const th = b.bend * age, c = Math.cos(th), s = Math.sin(th), k = Math.abs(b.bend) > 1e-3 ? 1 / b.bend : 0;
        const ix = k ? Math.sin(th) * k : age, iz = k ? (1 - Math.cos(th)) * k : 0;
        const vx = b.v0.x, vz = b.v0.z, climb = b.v0.y * age - .175 * age * age;
        b.p.set(b.p0.x + vx * ix - vz * iz, b.p0.y + Math.max(climb, .6 * age), b.p0.z + vx * iz + vz * ix);
        b.v.set(vx * c - vz * s, Math.max(.6, b.v0.y - .35 * age), vx * s + vz * c);
        const hs = Math.hypot(b.v.x, b.v.z), flap = Math.sin(age * b.f * Math.PI * 2 + b.ph);
        BB.Quaternion.RotationYawPitchRollToRef(Math.atan2(b.v.x, b.v.z), -Math.atan2(b.v.y, hs) * .5, 0, W.q);
        W.s.set(b.s, b.s * flap, b.s);
        BB.Matrix.ComposeToRef(W.s, W.q, b.p, W.m);
      } else BB.Matrix.ScalingToRef(0, 0, 0, W.m);
      W.m.copyToArray(W.buf, 16 * i);
    });
    W.mesh.thinInstanceBufferUpdated('matrix');
  }
  function dropBirds() { const W = S.birds; S.birds = null; if (W) { try { W.mesh.dispose(); W.mat.dispose(); } catch (e) {} } }

  // -- soft puffs: the red dust between the roots and round the memory --
  function dustTexture() {
    const BB = B(), tx = new BB.DynamicTexture('openingDustTex', { width:64, height:64 }, S.H.scene, false), g = tx.getContext();
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); tx.hasAlpha = true; tx.update(false);
    return tx;
  }
  function makeDust() {
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.();
    const ps = new BB.ParticleSystem('openingDust', lite ? 360 : 640, sc);
    ps.particleTexture = dustTexture();
    ps.emitter = new BB.Vector3(TREE.x, 0, TREE.z);
    ps.updateSpeed = 1 / 60; // life and speed in seconds and metres
    ps.startPositionFunction = (wm, pos) => {
      const a = Math.random() * Math.PI * 2, r = 5.4 + Math.random() * 4.4, x = TREE.x + Math.cos(a) * r, z = TREE.z + Math.sin(a) * r, y = S.H.ground?.(x, z);
      pos.set(x, (Number.isFinite(y) ? y : 0) + .05 + Math.random() * .35, z);
    };
    ps.startDirectionFunction = (wm, dir) => dir.set((Math.random() - .5) * .7 + .15, .55 + Math.random() * .8, (Math.random() - .5) * .7);
    ps.minEmitPower = .7; ps.maxEmitPower = 1.3;
    ps.gravity = new BB.Vector3(0, -.18, 0);
    ps.minLifeTime = 2.2; ps.maxLifeTime = 3.8;
    ps.addSizeGradient(0, .45, .8); ps.addSizeGradient(1, 1.5, 2.4);
    ps.minScaleX = .8; ps.maxScaleX = 1.25; ps.minScaleY = .8; ps.maxScaleY = 1.25;
    ps.minAngularSpeed = -.6; ps.maxAngularSpeed = .6; ps.minInitialRotation = 0; ps.maxInitialRotation = Math.PI;
    ps.addColorGradient(0, new BB.Color4(.72, .2, .11, 0));
    ps.addColorGradient(.14, new BB.Color4(.74, .21, .12, .5), new BB.Color4(.58, .15, .09, .42));
    ps.addColorGradient(1, new BB.Color4(.45, .14, .08, 0));
    ps.blendMode = BB.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = lite ? 80 : 130;
    S.dust = ps;
  }
  function dropDust(later) {
    const ps = S.dust; S.dust = null; if (!ps) return;
    try { ps.stop(); } catch (e) {}
    setTimeout(() => { try { ps.dispose(); } catch (e) {} }, later ? 5000 : 0);
  }

  // -- the cracks: red lines glowing out across the paving from the roots. One ground patch (it follows the ground's
  // own heights) with a texture drawn once (R = the hot core of each line, G = its glow), revealed outward from the
  // trunk by the shader; embers rise from the lines already lit --
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function crackLines() {
    const rnd = rng(20261216), lines = [], pts = [];
    const K = 12;
    const walk = (x, z, ang, len, w, lvl) => {
      const line = { pts:[[x, z]], w, lvl };
      let a = ang, drift = (rnd() - .5) * .5;
      for (let s = 0; s < len; s += .32) {
        drift += (rnd() - .5) * .22; drift *= .86;
        a += drift * .35 + (rnd() < .07 ? (rnd() - .5) * 1.1 : 0); // a sharp kink now and then
        const radial = Math.atan2(z - TREE.z, x - TREE.x);
        a += wrap(radial - a) * (lvl ? .02 : .09);               // main lines keep heading outward
        x += Math.cos(a) * .32; z += Math.sin(a) * .32;
        const r = Math.hypot(x - TREE.x, z - TREE.z);
        if (r > CRACK_R - .6) break;
        line.pts.push([x, z]);
        if (!lvl && rnd() < .09 && s > 1.2) {
          const side = rnd() < .5 ? -1 : 1;
          walk(x, z, a + side * (.45 + rnd() * .6), 1.4 + rnd() * 4.2, w * .62, 1);
        }
      }
      lines.push(line);
    };
    for (let i = 0; i < K; i++) {
      const ang = i / K * Math.PI * 2 + (rnd() - .5) * .38, r0 = 5.2 + rnd() * 1.3;
      walk(TREE.x + Math.cos(ang) * r0, TREE.z + Math.sin(ang) * r0, ang, 6.5 + rnd() * 7, .15 + rnd() * .05, 0);
    }
    // the paving between them: tile edges cracked open near the main lines
    const mains = lines.filter(L => !L.lvl);
    const near = (x, z) => { let best = 1e9; for (const L of mains) for (let k = 0; k < L.pts.length; k += 2) { const dx = L.pts[k][0] - x, dz = L.pts[k][1] - z, d = dx * dx + dz * dz; if (d < best) best = d; } return Math.sqrt(best); };
    const cell = 1.35, n = Math.ceil(CRACK_R * 2 / cell) + 1, jit = [];
    for (let i = 0; i <= n; i++) { jit[i] = []; for (let j = 0; j <= n; j++) jit[i][j] = [TREE.x - CRACK_R + i * cell + (rnd() - .5) * .5, TREE.z - CRACK_R + j * cell + (rnd() - .5) * .5]; }
    const edge = (p, q) => {
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, r = Math.hypot(mx - TREE.x, mz - TREE.z), d = near(mx, mz);
      if (r < 4.6 || r > CRACK_R - 1 || d > 2.4 || rnd() > (1 - d / 2.4) * .95) return;
      const kx = mx + (rnd() - .5) * .3, kz = mz + (rnd() - .5) * .3;
      lines.push({ pts:[p, [kx, kz], q], w:.035 + rnd() * .03, lvl:2 });
    };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { if (i < n) edge(jit[i][j], jit[i + 1][j]); if (j < n) edge(jit[i][j], jit[i][j + 1]); }
    for (const L of lines) for (let k = 0; k < L.pts.length; k += (L.lvl === 2 ? 1 : 2)) {
      const [x, z] = L.pts[k]; pts.push({ x, z, r:Math.hypot(x - TREE.x, z - TREE.z), lvl:L.lvl });
    }
    return { lines, pts };
  }
  function crackTexture(N) {
    const BB = B(), sc = S.H.scene, geo = crackLines();
    const tx = new BB.DynamicTexture('openingCrackTex', { width:N, height:N }, sc, true), g = tx.getContext();
    const px = x => (x - (TREE.x - CRACK_R)) / (CRACK_R * 2) * N, pz = z => (1 - (z - (TREE.z - CRACK_R)) / (CRACK_R * 2)) * N, m = N / (CRACK_R * 2);
    const stroke = (ctx, L, width, style) => {
      ctx.beginPath(); ctx.moveTo(px(L.pts[0][0]), pz(L.pts[0][1]));
      for (let k = 1; k < L.pts.length; k++) ctx.lineTo(px(L.pts[k][0]), pz(L.pts[k][1]));
      ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke();
    };
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round'; return [c, x]; };
    const [gc, gx] = mk(), [cc, cx] = mk();
    for (const L of geo.lines) {
      const w = L.w * m;
      // the glow: wide soft strokes in green (a blur that works on every browser)
      const gk = L.lvl === 2 ? .55 : 1;
      stroke(gx, L, w * 9 + 10, `rgba(0,255,0,${.07 * gk})`);
      stroke(gx, L, w * 5 + 6, `rgba(0,255,0,${.13 * gk})`);
      stroke(gx, L, w * 2.4 + 3, `rgba(0,255,0,${.24 * gk})`);
      // the hot core in red
      stroke(cx, L, Math.max(1, w), `rgba(255,0,0,${L.lvl === 2 ? .62 : L.lvl === 1 ? .9 : 1})`);
    }
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'lighter'; g.drawImage(gc, 0, 0); g.drawImage(cc, 0, 0); g.globalCompositeOperation = 'source-over';
    tx.update(true);
    tx.wrapU = tx.wrapV = BB.Texture.CLAMP_ADDRESSMODE;
    return { tx, pts:geo.pts };
  }
  const CRACK_VS = `precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vW;
void main(void) { vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = viewProjection * w; }`;
  const CRACK_FS = `precision highp float;
varying vec3 vW;
uniform sampler2D crackTex;
uniform vec4 uA;
uniform vec4 uB;
uniform vec3 uCam;
void main(void) {
  vec2 uv = (vW.xz - (uA.xy - vec2(uA.z * 0.5))) / uA.z;
  vec4 t = texture2D(crackTex, uv);
  float d = length(vW.xz - uA.xy);
  float on = 1.0 - smoothstep(uA.w - 1.4, uA.w, d);
  float band = exp(-pow((d - uA.w + 0.6) / 0.9, 2.0)) * uB.w;
  float pulse = 0.8 + 0.2 * sin(uB.x * 5.3 - d * 0.85) + 0.06 * sin(uB.x * 17.0 + d * 3.1);
  vec3 col = t.r * vec3(1.0, 0.52, 0.17) * (1.45 + 1.3 * band) + t.g * vec3(0.92, 0.15, 0.04) * (1.0 + 0.7 * band);
  float rim = 1.0 - smoothstep(uA.z * 0.43, uA.z * 0.5, d);
  float dist = length(vW - uCam), fog = exp(-pow(dist * uB.z, 2.0));
  gl_FragColor = vec4(col * on * pulse * uB.y * rim * fog, 1.0);
}`;
  function makeCracks() {
    if (S.crk) return S.crk;
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.();
    if (!BB.Effect.ShadersStore.openingCracksVertexShader) { BB.Effect.ShadersStore.openingCracksVertexShader = CRACK_VS; BB.Effect.ShadersStore.openingCracksFragmentShader = CRACK_FS; }
    const { tx, pts } = crackTexture(lite ? 512 : 1024);
    // the patch follows the ground (a grid lifted 4 cm), so bumps in the paving never swallow it
    const n = lite ? 40 : 64, size = CRACK_R * 2, positions = [], indices = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = TREE.x - CRACK_R + i / n * size, z = TREE.z - CRACK_R + j / n * size;
      const y = S.H.baseGround?.(x, z) ?? S.H.ground?.(x, z);
      positions.push(x, (Number.isFinite(y) ? y : 0) + .04, z);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; indices.push(a, c, b, b, c, d); }
    const mesh = new BB.Mesh('openingCracks', sc), vd = new BB.VertexData();
    vd.positions = positions; vd.indices = indices; vd.applyToMesh(mesh);
    const mat = new BB.ShaderMaterial('openingCracksMat', sc, { vertex:'openingCracks', fragment:'openingCracks' },
      { attributes:['position'], uniforms:['world', 'viewProjection', 'uA', 'uB', 'uCam'], samplers:['crackTex'], needAlphaBlending:true });
    mat.setTexture('crackTex', tx);
    mat.alphaMode = BB.Engine.ALPHA_ADD; mat.disableDepthWrite = true; mat.backFaceCulling = false; mat.zOffset = -2;
    mat.setVector4('uA', new BB.Vector4(TREE.x, TREE.z, size, 0));
    mat.setVector4('uB', new BB.Vector4(0, 0, 0, 0));
    mat.setVector3('uCam', BB.Vector3.Zero());
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
    mesh.metadata = { camSkip:true, visualOnly:true, _perfNeverFreeze:true, walkLightOff:true };
    S.crk = { mesh, mat, tx, pts, reveal:0, bright:0, band:0, fade:0 };
    return S.crk;
  }
  function setCracks(reveal, bright, band) {
    const C = S.crk; if (!C) return;
    const BB = B(), sc = S.H.scene, cam = sc.activeCamera;
    C.reveal = reveal; C.bright = bright; C.band = band;
    C.mat.setVector4('uA', new BB.Vector4(TREE.x, TREE.z, CRACK_R * 2, reveal));
    C.mat.setVector4('uB', new BB.Vector4(S.clock || 0, bright, sc.fogMode ? (sc.fogDensity || 0) : 0, band));
    if (cam) C.mat.setVector3('uCam', cam.position);
    C.mesh.setEnabled(bright > .002);
  }
  function dropCracks() {
    const C = S.crk; S.crk = null; if (!C) return;
    try { C.mesh.dispose(); C.mat.dispose(); C.tx.dispose(); } catch (e) {}
  }
  // the embers: bright sparks rising from the lit lines
  function makeEmbers() {
    if (S.embers || !S.crk) return;
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.(), C = S.crk;
    const ps = new BB.ParticleSystem('openingEmbers', lite ? 220 : 480, sc);
    ps.particleTexture = dustTexture();
    ps.emitter = new BB.Vector3(TREE.x, 0, TREE.z);
    ps.updateSpeed = 1 / 60;
    ps.startPositionFunction = (wm, pos) => {
      const lim = (S.crk ? S.crk.reveal : 0) - .4;
      let p = null;
      for (let k = 0; k < 6 && !p; k++) { const q = C.pts[Math.floor(Math.random() * C.pts.length)]; if (q && q.r < lim) p = q; }
      if (!p) { pos.set(0, -999, 0); return; }
      const y = S.H.ground?.(p.x, p.z);
      pos.set(p.x + (Math.random() - .5) * .2, (Number.isFinite(y) ? y : 0) + .06, p.z + (Math.random() - .5) * .2);
    };
    ps.startDirectionFunction = (wm, dir) => dir.set((Math.random() - .5) * .5, 1, (Math.random() - .5) * .5);
    ps.minEmitPower = .5; ps.maxEmitPower = 1.6;
    ps.gravity = new BB.Vector3(0, .12, 0);
    ps.minLifeTime = .9; ps.maxLifeTime = 2.2;
    ps.minSize = .05; ps.maxSize = .14;
    ps.addColorGradient(0, new BB.Color4(1, .78, .35, 1));
    ps.addColorGradient(.4, new BB.Color4(1, .4, .1, .9));
    ps.addColorGradient(1, new BB.Color4(.6, .08, .02, 0));
    ps.blendMode = BB.ParticleSystem.BLENDMODE_ADD;
    ps.emitRate = 0;
    ps.start();
    S.embers = ps;
  }
  function dropEmbers(later) {
    const ps = S.embers; S.embers = null; if (!ps) return;
    try { ps.stop(); } catch (e) {}
    setTimeout(() => { try { ps.dispose(); } catch (e) {} }, later ? 2600 : 0);
  }
  // after the film: the cracks keep a faint glow while the guide waits and the red dust is still to be found; they go
  // once the memory is picked up (or in a room, admin mode, another step)
  function crackAfterWanted() {
    const H = S.H;
    return !!(H && H.village === 'hub' && !S.on && seen() && !H.admin?.() && !H.inRoom?.() && (H.firstStep?.() || H.redDustStep?.()));
  }
  function updateCracksAfter(dt) {
    if (S.on) return;
    const want = crackAfterWanted();
    if (want && !S.crk) { try { makeCracks(); } catch (e) { return; } S.crk.fade = 0; }
    const C = S.crk; if (!C) return;
    C.fade = want ? Math.min(1, C.fade + dt / 2) : Math.max(0, C.fade - dt / 3);
    if (!want && C.fade <= 0 && C.bright < .01) { dropCracks(); dropEmbers(false); return; }
    if (!S.embers && want) makeEmbers();
    if (S.embers) S.embers.emitRate = want ? (S.H.lite?.() ? 10 : 18) * C.fade : 0;
    // (from the film's full glow it settles to the faint one over a couple of seconds)
    setCracks(CRACK_R, C.bright + (.42 * C.fade - C.bright) * (1 - Math.exp(-dt * 1.4)), 0);
  }

  // -- the sky: a sunset dome over the real sky while the grade is on (gold at the horizon, rose, a dusky violet
  // overhead, the low sun's glow toward the south-west, behind the tree from the north gate). It hides only what lies
  // past 680 m (the far haze, whose colour its horizon matches); the moon and stars fade under it --
  const SKY_VS = `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void) { vDir = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
  const SKY_FS = `precision highp float;
varying vec3 vDir;
uniform vec3 uSun;
uniform vec3 uHorizon;
uniform float uW;
void main(void) {
  vec3 d = normalize(vDir);
  float h = d.y;
  float s = max(dot(d, normalize(uSun)), 0.0);
  vec3 low = mix(vec3(0.97, 0.55, 0.45), vec3(1.0, 0.7, 0.36), pow(s, 4.0));
  vec3 c = mix(uHorizon, low, smoothstep(0.0, 0.13, h));
  c = mix(c, vec3(0.78, 0.45, 0.52), smoothstep(0.1, 0.38, h));
  c = mix(c, vec3(0.3, 0.26, 0.45), smoothstep(0.32, 0.92, h));
  c += vec3(1.0, 0.86, 0.55) * (pow(s, 1200.0) * 6.0 + pow(s, 70.0) * 0.6 + pow(s, 9.0) * 0.3);
  if (h < 0.0) c = uHorizon;
  gl_FragColor = vec4(c, uW);
}`;
  const SUN_DIR = [-.28, .12, -.95];
  const SKY_HIDE = ['moon', 'halo', 'starfieldMerged'];
  function makeSky() {
    if (S.sky) return S.sky;
    const BB = B(), sc = S.H.scene;
    if (!BB.Effect.ShadersStore.openingSkyVertexShader) { BB.Effect.ShadersStore.openingSkyVertexShader = SKY_VS; BB.Effect.ShadersStore.openingSkyFragmentShader = SKY_FS; }
    const mesh = BB.MeshBuilder.CreateSphere('openingSky', { diameter:1360, segments:24, sideOrientation:BB.Mesh.BACKSIDE }, sc);
    const mat = new BB.ShaderMaterial('openingSkyMat', sc, { vertex:'openingSky', fragment:'openingSky' },
      { attributes:['position'], uniforms:['worldViewProjection', 'uSun', 'uHorizon', 'uW'], needAlphaBlending:true });
    mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.alphaMode = BB.Engine.ALPHA_COMBINE;
    mat.setVector3('uSun', new BB.Vector3(...SUN_DIR)); mat.setColor3('uHorizon', new BB.Color3(.93, .62, .47)); mat.setFloat('uW', 0);
    mesh.material = mat; mesh.infiniteDistance = true; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.alphaIndex = -1000;
    mesh.metadata = { camSkip:true, visualOnly:true, _perfNeverFreeze:true };
    S.sky = { mesh, mat, hidden:SKY_HIDE.map(n => sc.getMeshByName(n)).filter(Boolean) };
    return S.sky;
  }
  function updateSky() {
    const w = Math.max(0, S.gw);
    if (w <= 0 && !S.on) { dropSky(); return; }   // (kept, switched off, while the film is on: built once)
    const K = makeSky(), sc = S.H.scene;
    K.mat.setFloat('uW', w);
    if (sc.fogColor) K.mat.setColor3('uHorizon', sc.fogColor);
    K.mesh.setEnabled(w > 0);
    K.hidden.forEach(m => { if (!m.isDisposed()) m.visibility = 1 - w; });
  }
  function dropSky() {
    const K = S.sky; S.sky = null; if (!K) return;
    K.hidden.forEach(m => { if (!m.isDisposed()) m.visibility = 1; });
    try { K.mesh.dispose(); K.mat.dispose(); } catch (e) {}
  }

  // -- the screen: the black fade, the title, the lines said, the quest card, Skip; the walking screen's buttons
  // fade out meanwhile --
  function injectCss() {
    if (document.getElementById('voCss')) return;
    const st = document.createElement('style'); st.id = 'voCss';
    st.textContent = `
#voOverlay{position:fixed;inset:0;z-index:9000;touch-action:none;user-select:none;-webkit-user-select:none}
#voOverlay .vo-black{position:absolute;inset:0;background:#000;opacity:1}
#voOverlay .vo-wait{position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;border:2px solid rgba(226,184,92,.2);
  border-top-color:rgba(226,184,92,.85);opacity:0;transition:opacity .5s;animation:voSpin 1.1s linear infinite}
@keyframes voSpin{to{transform:rotate(360deg)}}
#voOverlay .vo-title{position:absolute;left:50%;top:66%;transform:translate(-50%,-50%);width:min(92vw,760px);text-align:center;opacity:0;
  color:#f4ead6;text-shadow:0 2px 18px rgba(0,0,0,.85),0 0 2px rgba(0,0,0,.7)}
#voOverlay .vo-kick{font:700 clamp(10px,1.35vw,16px)/1.4 'Cinzel Decorative',Georgia,serif;letter-spacing:.4em;color:#f0dcaa;margin-bottom:.3em;padding-left:.4em}
#voOverlay .vo-name{font:700 clamp(30px,5.4vw,66px)/1.05 'Cinzel Decorative',Georgia,serif;letter-spacing:.09em;padding-left:.09em;white-space:nowrap}
#voOverlay .vo-orn{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:.7em;color:#d8b36a;font-size:clamp(9px,.9vw,12px)}
#voOverlay .vo-orn i{display:block;height:1px;width:clamp(60px,10vw,140px);background:linear-gradient(90deg,transparent,#d8b36a)}
#voOverlay .vo-orn i:last-child{background:linear-gradient(90deg,#d8b36a,transparent)}
#voOverlay .vo-cap{position:absolute;left:50%;bottom:calc(max(24px,env(safe-area-inset-bottom,0px)) + 7vh);transform:translateX(-50%);width:min(90vw,820px);
  text-align:center;opacity:0;text-shadow:0 2px 14px rgba(0,0,0,.95),0 0 3px rgba(0,0,0,.9)}
#voOverlay .vo-who{display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:6px;font:700 clamp(9px,1vw,12px)/1.4 'Cinzel Decorative',Georgia,serif;
  letter-spacing:.24em;color:#e2b85c}
#voOverlay .vo-who i{display:block;height:1px;width:clamp(28px,5vw,64px);background:linear-gradient(90deg,transparent,rgba(226,184,92,.85))}
#voOverlay .vo-who i:last-child{background:linear-gradient(90deg,rgba(226,184,92,.85),transparent)}
#voOverlay .vo-line{color:#fbf5e8;font:400 clamp(16px,2.15vw,25px)/1.38 'Noto Serif JP',Georgia,serif;text-wrap:balance}
#voOverlay .vo-quest{position:absolute;left:max(22px,env(safe-area-inset-left,0px));top:max(20px,env(safe-area-inset-top,0px));display:flex;gap:14px;align-items:flex-start;
  opacity:0;color:#f6efe0;text-shadow:0 2px 10px rgba(0,0,0,.9);padding:12px 22px 13px 16px;border-left:2px solid rgba(226,184,92,.9);
  background:linear-gradient(90deg,rgba(12,8,10,.82),rgba(12,8,10,.62) 70%,rgba(12,8,10,0));border-radius:2px}
#voOverlay .vo-q-ic{flex:none;width:28px;height:28px;margin-top:3px;border:1px solid rgba(226,184,92,.85);transform:rotate(45deg);display:grid;place-items:center;
  background:rgba(10,8,6,.35);box-shadow:0 0 12px rgba(226,184,92,.35)}
#voOverlay .vo-q-ic b{display:block;width:9px;height:9px;background:#e2b85c}
#voOverlay .vo-q-k{font:700 clamp(10px,.95vw,12px)/1.4 'Cinzel Decorative',Georgia,serif;letter-spacing:.24em;color:#f0c86a}
#voOverlay .vo-q-t{font:700 clamp(17px,1.9vw,23px)/1.2 'Cinzel Decorative',Georgia,serif;letter-spacing:.02em;margin-top:1px}
#voOverlay .vo-q-x{font:400 clamp(12px,1.15vw,14px)/1.45 'Noto Serif JP',Georgia,serif;color:#ece3d2;margin-top:2px}
#voOverlay .vo-skip{position:absolute;right:max(18px,env(safe-area-inset-right,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));height:34px;padding:0 16px;
  border-radius:17px;border:1px solid rgba(255,255,255,.38);background:rgba(0,0,0,.32);color:#fff;font:600 13px/32px system-ui,sans-serif;letter-spacing:.04em;
  cursor:pointer;opacity:0;transition:opacity .4s}
#voOverlay.skip .vo-skip{opacity:.85}
@media (max-aspect-ratio:1/1){#voOverlay .vo-title{top:70%}#voOverlay .vo-name{font-size:clamp(26px,9.4vw,52px);white-space:normal;text-wrap:balance;letter-spacing:.05em;padding-left:.05em}#voOverlay .vo-cap{bottom:calc(max(24px,env(safe-area-inset-bottom,0px)) + 9vh)}}
body.vo-on #hud,body.vo-on #selectedRebelPanel,body.vo-on #rebelHudBtn,body.vo-on #questLine,body.vo-on #questBtn,body.vo-on #miniMap,body.vo-on #photoBtn,
body.vo-on #clipBtn,body.vo-on #returnHubBtn,body.vo-on #backToLobbyBtn,body.vo-on #wb,body.vo-on #interactionPrompt,body.vo-on #vtouch,body.vo-on #vcBtn,
body.vo-on #vcVoice,body.vo-on #vcChat,body.vo-on #vcVoiceTip,body.vo-on #vvBadge,body.vo-on #vsLive,body.vo-on #vsBar,body.vo-on #currentVillageBadge,
body.vo-on #toast,body.vo-on #ctrlBtn,body.vo-on #mobHubBtn,body.vo-on #td,body.vo-on #weatherDebugBadge,body.vo-on #footstepDebugBadge{opacity:0!important;
  pointer-events:none!important;transition:opacity .4s}`;
    document.head.appendChild(st);
  }
  function buildUi() {
    dropUi(true);
    const d = document.createElement('div'); d.id = 'voOverlay';
    d.innerHTML = '<div class="vo-black"></div><div class="vo-wait" aria-hidden="true"></div>'
      + '<div class="vo-title" aria-hidden="true"><div class="vo-kick">REBEL ANTS UNIVERSE</div><div class="vo-name">HUB VILLAGE</div><div class="vo-orn"><i></i><span>\u25C6</span><i></i></div></div>'
      + '<div class="vo-cap" role="status" aria-live="polite"><div class="vo-who"><i></i><b></b><i></i></div><div class="vo-line"></div></div>'
      + `<div class="vo-quest"><div class="vo-q-ic"><b></b></div><div><div class="vo-q-k">NEW QUEST</div><div class="vo-q-t">${QUEST.title}</div><div class="vo-q-x">${QUEST.text}</div></div></div>`
      + '<button type="button" class="vo-skip">Skip \u203a</button>';
    d.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (S.on && S.t >= T.skipAfter) skip(); });
    document.body.appendChild(d);
    S.ui = d; S.uiEl = { black:d.querySelector('.vo-black'), wait:d.querySelector('.vo-wait'), title:d.querySelector('.vo-title'), cap:d.querySelector('.vo-cap'), quest:d.querySelector('.vo-quest') };
    paintUi(0);
  }
  function caption(who) {
    const el = S.uiEl?.cap; if (!el || S.cap === (who || '')) return;
    S.cap = who || '';
    if (who) { el.querySelector('.vo-who b').textContent = SAY[who][0].toUpperCase(); el.querySelector('.vo-line').textContent = SAY[who][1]; }
  }
  // every frame from the film's time (no CSS transitions: a frame-by-frame recording and a seek both land right)
  function paintUi(t) {
    const E = S.uiEl; if (!E) return;
    E.black.style.opacity = (1 - ease(t / T.fadeIn)).toFixed(3);
    E.title.style.opacity = fadeWin(t, T.title, T.titleOut, .8, .6).toFixed(3);
    E.title.style.transform = `translate(-50%,-50%) scale(${(1.04 - .04 * ease(span(t, T.title, T.titleOut))).toFixed(4)})`;
    const who = t >= T.say1 - .2 && t < T.say1End + .3 ? 'scout' : t >= T.say2 - .2 && t < T.say2End + .3 ? 'guide' : '';
    caption(who);
    const ca = who === 'scout' ? fadeWin(t, T.say1 - .2, T.say1End + .3, .35, .35) : who === 'guide' ? fadeWin(t, T.say2 - .2, T.say2End + .3, .35, .35) : 0;
    E.cap.style.opacity = ca.toFixed(3);
    E.quest.style.opacity = fadeWin(t, T.card, T.cardOut, .6, .45).toFixed(3);
    E.quest.style.transform = `translateX(${(-14 * (1 - ease(span(t, T.card, T.card + .7)))).toFixed(2)}px)`;
    if (t >= T.skipAfter) S.ui.classList.add('skip');
  }
  function dropUi(now) {
    const d = S.ui; S.ui = null; S.uiEl = null; document.body.classList.remove('vo-on');
    if (!d) { document.getElementById('voOverlay')?.remove(); return; }
    if (now) { d.remove(); return; }
    d.style.pointerEvents = 'none'; d.style.transition = 'opacity .45s'; d.style.opacity = '0';
    setTimeout(() => d.remove(), 600);
  }

  // -- the root memory (the Hub Journey's second step) --
  function memWanted() {
    const H = S.H;
    return !!(H && H.village === 'hub' && !S.on && !H.admin?.() && !H.inRoom?.() && H.redDustStep?.());
  }
  function makeMemory() {
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.();
    const y0 = S.H.ground?.(MEM_AT.x, MEM_AT.z);
    const root = new BB.TransformNode('redDustMemory', sc);
    root.position.set(MEM_AT.x, Number.isFinite(y0) ? y0 : 0, MEM_AT.z);
    root.metadata = { type:'red_dust_memory', camSkip:true };
    const float = new BB.TransformNode('redDustMemoryFloat', sc); float.parent = root; float.position.y = 1.05;
    const mats = [];
    const mat = (name, col, emi, alpha) => {
      const m = new BB.StandardMaterial(name, sc);
      m.diffuseColor = col; m.emissiveColor = emi; m.specularColor = BB.Color3.Black(); m.disableLighting = alpha != null;
      if (alpha != null) m.alpha = alpha;
      mats.push(m); return m;
    };
    const parts = [];
    const own = mesh => { mesh.isPickable = false; mesh.metadata = { camSkip:true }; mesh.parent = float; parts.push(mesh); return mesh; };
    // the seed: an ember of red amber with a hot core
    const seed = own(BB.MeshBuilder.CreateSphere('redDustSeed', { diameter:.34, segments:16 }, sc));
    seed.scaling.set(1, 1.35, 1);
    seed.material = mat('redDustSeedMat', new BB.Color3(.55, .1, .05), new BB.Color3(.95, .28, .1));
    const core = own(BB.MeshBuilder.CreateSphere('redDustCore', { diameter:.2, segments:10 }, sc));
    core.scaling.set(1, 1.3, 1);
    core.material = mat('redDustCoreMat', new BB.Color3(1, .7, .35), new BB.Color3(1, .78, .42), .85);
    // the rootlets it was pulled out of: a few thin curling tubes hanging under it
    const rootMat = mat('redDustRootMat', new BB.Color3(.22, .08, .05), new BB.Color3(.42, .1, .05));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + .4, path = [];
      for (let k = 0; k <= 8; k++) {
        const u = k / 8, r = .05 + u * (.16 + .05 * (i % 3)), tw = a + u * 1.3 * (i % 2 ? 1 : -1);
        path.push(new BB.Vector3(Math.cos(tw) * r, -.16 - u * (.34 + .07 * (i % 3)), Math.sin(tw) * r));
      }
      const tube = own(BB.MeshBuilder.CreateTube('redDustRoot' + i, { path, radiusFunction:(k, d) => .018 * (1 - k / 9) + .003, tessellation:6, cap:BB.Mesh.CAP_END }, sc));
      tube.material = rootMat;
    }
    // the glow round it and a warm patch on the ground under it
    const tex = dustTexture();
    const glowMat = mat('redDustGlowMat', BB.Color3.Black(), new BB.Color3(1, .36, .14), 1);
    glowMat.opacityTexture = tex; glowMat.emissiveTexture = null; glowMat.alphaMode = BB.Engine.ALPHA_ADD; glowMat.backFaceCulling = false;
    const glow = own(BB.MeshBuilder.CreatePlane('redDustGlow', { size:1.5 }, sc));
    glow.billboardMode = BB.Mesh.BILLBOARDMODE_ALL; glow.material = glowMat;
    const padMat = mat('redDustPadMat', BB.Color3.Black(), new BB.Color3(.85, .22, .08), .8);
    padMat.opacityTexture = tex; padMat.alphaMode = BB.Engine.ALPHA_ADD; padMat.backFaceCulling = false;
    const pad = BB.MeshBuilder.CreateDisc('redDustPad', { radius:1.25, tessellation:32 }, sc);
    pad.parent = root; pad.position.y = .06; pad.rotation.x = Math.PI / 2; pad.isPickable = false; pad.metadata = { camSkip:true }; pad.material = padMat; parts.push(pad);
    // a little red dust still rising round it
    const ps = new BB.ParticleSystem('redDustMemoryDust', lite ? 60 : 120, sc);
    ps.particleTexture = tex;
    ps.emitter = root;
    ps.updateSpeed = 1 / 60;
    ps.startPositionFunction = (wm, pos) => {
      const a = Math.random() * Math.PI * 2, r = .35 + Math.random() * 1.0;
      pos.set(root.position.x + Math.cos(a) * r, root.position.y + .05 + Math.random() * .2, root.position.z + Math.sin(a) * r);
    };
    ps.startDirectionFunction = (wm, dir) => dir.set((Math.random() - .5) * .25, .45 + Math.random() * .5, (Math.random() - .5) * .25);
    ps.minEmitPower = .5; ps.maxEmitPower = .9;
    ps.gravity = new BB.Vector3(0, -.05, 0);
    ps.minLifeTime = 1.8; ps.maxLifeTime = 3.2;
    ps.addSizeGradient(0, .22, .36); ps.addSizeGradient(1, .7, 1.1);
    ps.addColorGradient(0, new BB.Color4(.72, .2, .11, 0));
    ps.addColorGradient(.2, new BB.Color4(.78, .24, .12, .55), new BB.Color4(.6, .16, .09, .45));
    ps.addColorGradient(1, new BB.Color4(.45, .14, .08, 0));
    ps.blendMode = BB.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = lite ? 14 : 26;
    ps.start();
    S.mem = { root, float, seed, core, glow, pad, parts, mats, tex, ps, t:0, pick:0, done:false };
  }
  function dropMemory(later) {
    const M = S.mem; S.mem = null; if (!M) return;
    try { M.ps.stop(); } catch (e) {}
    const kill = () => { try { M.ps.dispose(); } catch (e) {} try { M.parts.forEach(p => p.dispose()); M.mats.forEach(m => m.dispose()); M.tex.dispose(); M.float.dispose(); M.root.dispose(); } catch (e) {} };
    if (later) { M.parts.forEach(p => { try { p.setEnabled(false); } catch (e) {} }); setTimeout(kill, 3500); } else kill();
  }
  function updateMemory(dt) {
    const want = memWanted();
    if (!want) { if (S.mem && !S.mem.pick) dropMemory(false); return; }
    if (!S.mem) makeMemory();
    const M = S.mem, H = S.H; M.t += dt;
    const p = H.player?.();
    if (!M.pick) {
      M.float.position.y = 1.05 + Math.sin(M.t * 1.7) * .08;
      M.float.rotation.y += dt * .9;
      const k = .85 + .15 * Math.sin(M.t * 3.1);
      M.core.scaling.set(k, k * 1.3, k);
      M.glow.scaling.setAll(.92 + .1 * Math.sin(M.t * 2.3));
      if (p && H.canRun?.() && Math.hypot(p.position.x - M.root.position.x, p.position.z - M.root.position.z) <= MEM_REACH) { M.pick = 1e-6; H.pickSound?.(); }
      return;
    }
    // picked up: it rises toward the Rebel's hands, flares and goes; then the step's collect event
    M.pick += dt;
    const u = Math.min(1, M.pick / .75);
    M.float.position.y = 1.05 + ease(u) * .7;
    M.float.rotation.y += dt * 6;
    const s = Math.max(0, 1 - ease(Math.max(0, u - .35) / .65));
    M.seed.scaling.set(s, s * 1.35, s); M.core.scaling.set(s, s * 1.3, s);
    M.glow.scaling.setAll(1 + ease(u) * 1.4);
    M.glow.material.alpha = 1 - ease(Math.max(0, u - .5) / .5);
    if (u >= 1 && !M.done) {
      M.done = true;
      dropMemory(true);
      try { H.collect?.(MEM_ID); } catch (e) { console.warn('Red dust memory', e); }
    }
  }
  function guideTarget(want) {
    if (String(want || '').toLowerCase() !== MEM_ID || !S.mem || S.mem.pick) return null;
    return { node:S.mem.root, label:'Root Memory' };
  }

  // -- the film camera --
  function scoutPath(t) {
    const L1 = Math.hypot(RUN[1][0] - RUN[0][0], RUN[1][1] - RUN[0][1]), L2 = Math.hypot(RUN[2][0] - RUN[1][0], RUN[2][1] - RUN[1][1]), L = L1 + L2;
    const u = clamp01((t - T.run) / (T.arrive - T.run)), a = .12, b = .22, vmax = 1 / (1 - a / 2 - b / 2);
    const f = vmax * (u < a ? u * u / (2 * a) : u < 1 - b ? u - a / 2 : (1 - a / 2 - b / 2) - (1 - u) * (1 - u) / (2 * b)), s = f * L;
    const [p, q, d] = s <= L1 ? [RUN[0], RUN[1], s / L1] : [RUN[1], RUN[2], (s - L1) / L2];
    // the heading turns smoothly through the bend (for the camera in front of him)
    const d1 = [(RUN[1][0] - RUN[0][0]) / L1, (RUN[1][1] - RUN[0][1]) / L1], d2 = [(RUN[2][0] - RUN[1][0]) / L2, (RUN[2][1] - RUN[1][1]) / L2];
    const w = ease((s - (L1 - 3)) / 6), hx = d1[0] + (d2[0] - d1[0]) * w, hz = d1[1] + (d2[1] - d1[1]) * w, hl = Math.hypot(hx, hz) || 1;
    return { x:p[0] + (q[0] - p[0]) * d, z:p[1] + (q[1] - p[1]) * d, yaw:Math.atan2(q[0] - p[0], q[1] - p[1]), hx:hx / hl, hz:hz / hl };
  }
  function groundY(x, z) { const y = S.H.ground?.(x, z); return Number.isFinite(y) ? y : 0; }
  // the face of an NPC for its close-up: just above its head joint (a Forge rig's mixamorig_Head) when it has one, read
  // once and kept on the body's axis (the frame stays steady while the NPC talks)
  function headOf(id) {
    if (S.heads[id]) return S.heads[id];
    const n = npc(id); if (!n) return null;
    let hy = null;
    try {
      const j = n.getDescendants(false).find(d => /(^|[_:])Head$/.test(d.name || ''));
      if (j && j.getAbsolutePosition) { const v = j.getAbsolutePosition(); if (Number.isFinite(v.y) && v.y > n.position.y + 1 && v.y < n.position.y + 5) hy = v.y; }
    } catch (e) {}
    const h = vec(n.position.x, hy != null ? hy + .26 : n.position.y + 2.62, n.position.z);
    S.heads[id] = h;
    return h;
  }
  // a medium close-up (head and shoulders) of an NPC turned to the player, the camera `turn` rad round to its right
  // (so the great trunk stays out of the background) and `d` m off its face
  function closeUp(id, at, turnBy, d) {
    const hd = headOf(id) || vec(at.x, 2.9, at.z), P = S.H.player?.()?.position || vec(SPAWN.x, 0, SPAWN.z);
    const a = Math.atan2(P.x - hd.x, P.z - hd.z) + turnBy;
    return { pos:vec(hd.x + Math.sin(a) * d, hd.y - .04, hd.z + Math.cos(a) * d), target:vec(hd.x, hd.y - .2, hd.z) };
  }
  function shakeAt(t) {
    let a = t >= T.rumble && t < T.hit ? .05 + .07 * span(t, T.rumble, T.hit) : 0;
    if (t >= T.hit && t < T.shotB) a = .3 * (1 - .4 * span(t, T.hit, T.shotB));
    if (t >= T.shotB && t < 6.8) a = .24 * (1 - ease(span(t, T.shotB, 6.8)));
    if (t >= T.after && t < T.after + .7) a = .14 * (1 - ease(span(t, T.after, T.after + .7)));
    if (a <= .001) return null;
    return vec(a * (.6 * Math.sin(t * 61) + .4 * Math.sin(t * 89 + 1)), a * .7 * Math.sin(t * 73 + 2), a * .8 * Math.sin(t * 53 + .5));
  }
  // the screen's shape: a tall phone sees a wider slice than the 16:9 the shots are framed for
  function fovFor(f) {
    const a = S.H.aspect?.() || 16 / 9;
    if (a >= 1.7) return f;
    return f * Math.pow(Math.min(1.9, 1.78 / Math.max(.3, a)), .65);
  }
  function shot(t) {
    const BB = B(), L = (a, b, u) => BB.Vector3.Lerp(a, b, u);
    let pos, target, fov;
    if (t < T.shotB) {                                   // A: the push-in through the square's north gateway
      const u = t / T.shotB, e = u * (1.35 - .35 * u);
      pos = L(vec(.45, 3.0, 58), vec(.2, 2.4, 31), e);
      target = vec(-1.5, 11.5 + 2.5 * e, -2.4);
      fov = .64;
    } else if (t < T.shotC) {                            // B: the roots at ground level, the cracks coming out toward us
      const u = span(t, T.shotB, T.shotC), e = .15 * u + .85 * ease(u);
      pos = L(vec(7.4, .66, 15.2), vec(5.2, .6, 12.2), e);
      target = L(vec(-1.5, 1.5, -2.4), vec(-1.6, 1.15, -2.4), e);
      fov = .82;
    } else if (t < T.shotD) {                            // C: in front of the running scout
      const q = scoutPath(t), y = groundY(q.x, q.z), rx = q.hz, rz = -q.hx;
      pos = vec(q.x + q.hx * 5.8 + rx * 1.3, y + 1.75, q.z + q.hz * 5.8 + rz * 1.3);
      target = vec(q.x + q.hx * .5, y + 1.65, q.z + q.hz * .5);
      fov = .7;
    } else if (t < T.shotE) {                            // D: the scout turned to the player, from his right-front
      const e = ease(span(t, T.shotD, T.shotE));
      ({ pos, target } = closeUp(SCOUT, SCOUT_AT, .82, 3.5 - .35 * e));
      fov = .5;
    } else if (t < T.shotF) {                            // E: the Hub Guide turned to the player, from his right-front
      const e = ease(span(t, T.shotE, T.shotF));
      ({ pos, target } = closeUp(GUIDE, GUIDE_AT, .72, 3.65 - .35 * e));
      fov = .5;
    } else {                                             // F: over the player's shoulder, then behind the Rebel
      const p = S.H.player?.(), P = p ? p.position : vec(SPAWN.x, 0, SPAWN.z);
      const fx0 = TREE.x - P.x, fz0 = TREE.z - P.z, fl = Math.hypot(fx0, fz0) || 1, fx = fx0 / fl, fz = fz0 / fl, rx = fz, rz = -fx;
      const p0 = vec(P.x - fx * 4.3 + rx * 1.45, P.y + 3.35, P.z - fz * 4.3 + rz * 1.45), t0 = vec(TREE.x, P.y + 2.4, TREE.z);
      const end = S.H.followPose?.(yawTo(P, GUIDE_AT)) || { pos:p0, target:t0 };
      const u = ease(span(t, T.settle, T.end));
      pos = L(p0, end.pos, u); target = L(t0, end.target, u);
      const f0 = fovFor(.66);
      return { pos, target, fov:f0 + (S.fov0 - f0) * u };
    }
    const sh = shakeAt(t);
    if (sh) { target.addInPlace(sh); pos.addInPlace(sh.scale(.25)); }
    return { pos, target, fov:fovFor(fov) };
  }

  // -- the hold on black: true once the film can start (PREP) --
  // what can be seen that is not ready yet (its shaders still to build, a texture still loading): every enabled, visible
  // mesh (an instance through its source), the film's own (the cracks, birds and sky are off until their moment), the
  // Hub Guide's and the scout's meshes (the scout is out of sight until he runs in) and the dust and embers
  function notReady() {
    const sc = S.H.scene, seen = new Set(); let n = 0;
    const own = [S.crk?.mesh, S.birds?.mesh, S.sky?.mesh];
    for (const id of [GUIDE, SCOUT]) { const r = npc(id); if (r) own.push(...r.getChildMeshes(false)); }
    for (const m of own) { if (!m || seen.has(m) || !m.subMeshes?.length) continue; seen.add(m); try { if (!m.isReady(true)) n++; } catch (e) {} }
    for (const ps of [S.dust, S.embers]) { try { if (ps && !ps.isReady()) n++; } catch (e) {} }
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
    const npcs = [GUIDE, SCOUT].filter(id => H.npcPending?.(id)).length + (Number(H.npcsLoading?.()) || 0);
    const score = A.ctx && !A.done ? 1 : 0;   // (music on: the score still decoding)
    let files = 0; try { files = H.scene.getWaitingItemsCount?.() || 0; } catch (e) {}   // (models and pictures still loading)
    let work = 0; try { work = Number(H.busy?.()) || 0; } catch (e) {}   // (the page's own heavy work: the minimap's picture, a model on its way)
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
    const H = S.H; if (!H) return;
    dt = Math.min(.1, Math.max(0, Number(dt) || 0));
    S.clock += dt;
    S.tick += dt;
    if (H.admin?.() || S.tick > .5) { S.tick = 0; try { sync(); } catch (e) { if (!S.warned) { S.warned = true; console.warn('Opening: NPC places', e); } } }
    try { updateMemory(dt); } catch (e) { if (!S.memWarned) { S.memWarned = true; console.warn('Opening: the root memory', e); } }
    try { updateCracksAfter(dt); } catch (e) { if (!S.crkWarned) { S.crkWarned = true; console.warn('Opening: the cracks', e); } }
    if (!S.on) { if (S.gw > 0 || S.sky) { S.gw = Math.max(0, S.gw - dt / 6); try { updateSky(); } catch (e) {} } return; }
    if (!H.canRun?.()) { finish(true); return; }
    // on black until what the film draws is ready (its clock and the score start after)
    if (S.prep) {
      const done = prepTick(), P = S.prep;
      if (S.uiEl?.wait) S.uiEl.wait.style.opacity = !done && performance.now() - P.at > PREP.wait ? '1' : '0';
      if (!done) { frame(0, dt); return; }
      S.prepInfo = { ms:Math.round(performance.now() - P.at), why:P.why, pending:P.pending };
      S.prep = null; dt = 0;
    }
    // the film's clock: the score's own once it plays (a slow frame never puts the pictures behind the music)
    scoreTick();
    let t = S.t + dt;
    const at = scoreTime();
    if (at != null) t = Math.abs(at - t) > .08 ? at : t + (at - t) * .25;
    frame(Math.max(S.t, t), dt);
    S.synced = at != null ? { t:S.t, at } : null; // (the film's time and the score's, read together: tests)
  }
  // the film at time t (also a seek for tests: _test.seek(t))
  function frame(t, dt) {
    const H = S.H, g = npc(GUIDE), s = npc(SCOUT), p = H.player?.(), lite = !!H.lite?.();
    S.t = t;
    paintUi(t);
    S.gw = ease(t / .8);
    try { updateSky(); } catch (e) { if (!S.skyWarned) { S.skyWarned = true; console.warn('Opening: the sky', e); } }
    // the Rebel stays out of the shots until the last one (over its shoulder)
    const hide = t < T.shotF; if (hide !== S.hid) { S.hid = hide; H.hidePlayer?.(hide); }
    // birds, dust, cracks, embers
    updateBirds();
    if (S.dust && !S.dustOn && t >= T.dust && t < T.dustEnd) { S.dust.start(); S.dustOn = true; }
    if (S.dust && t >= T.dustEnd && S.dust.isStarted?.()) S.dust.stop();
    const reveal = t < T.cracks ? 0 : 4.4 + (CRACK_R - 4.4) * ease(span(t, T.cracks, T.cracksFull));
    const bright = t < T.cracks ? 0 : Math.min(1, span(t, T.cracks, T.cracks + .35)) * (t > T.shotF ? .85 : 1);
    setCracks(reveal, bright, 1 - span(t, T.cracksFull - .4, T.cracksFull + .8));
    if (S.embers) S.embers.emitRate = t >= T.embers && t < T.embersEnd ? (lite ? 60 : 140) : t >= T.embersEnd ? (lite ? 14 : 26) : 0;
    // the guide looks round at the shaking, watches the scout come, then turns to the player
    if (g) {
      const want = t < T.run + .8 ? yawTo(g.position, TREE) : t < T.turn ? yawTo(g.position, s ? s.position : SCOUT_AT) : p ? yawTo(g.position, p.position) : g.rotation.y;
      turn(g, want, t < T.turn ? 2.6 : 4.2, dt);
      hold(g, t > T.hit - .1 && t < T.run ? 'look_around' : t >= T.say2 && t < T.say2End ? 'talk' : 'idle');
    }
    // the scout runs in, stops by the guide and turns to the player to tell it, then to the guide
    if (s) {
      if (t >= T.run && s.metadata._questHidden) delete s.metadata._questHidden;
      if (t >= T.run && t < T.arrive) {
        const q = scoutPath(t), y = groundY(q.x, q.z);
        s.position.set(q.x, y, q.z); turn(s, q.yaw, 10, dt); hold(s, 'run');
      } else if (t >= T.arrive) {
        if (Math.hypot(s.position.x - SCOUT_AT.x, s.position.z - SCOUT_AT.z) > .01) s.position.set(SCOUT_AT.x, groundY(SCOUT_AT.x, SCOUT_AT.z), SCOUT_AT.z);
        const want = t < T.say1End + .2 ? (p ? yawTo(s.position, p.position) : 0) : g ? yawTo(s.position, g.position) : 0;
        turn(s, want, t < T.say1End ? 7 : 3, dt);
        hold(s, t >= T.say1 && t < T.say1End ? 'talk' : 'idle');
      }
    }
    // the Rebel looks at the tree, then turns to the guide while the camera settles behind it
    if (p) {
      if (t < T.settle) { if (S.pyaw != null) p.rotation.y = S.pyaw; }
      else turn(p, yawTo(p.position, GUIDE_AT), 2.2, dt);
    }
    S.cam = shot(t);
    if (t >= T.end) finish(false);
  }
  function look() { return null; }   // (the film has its own camera; the hold look stays out of it)
  function shake() { return null; }  // (the film shakes its own camera)
  function camera() { return S.on ? S.cam : null; }
  function gradeWeight() { return S.gw; }
  function holdClear() { return S.on; }
  function duck() { return S.on || A.playing; }

  function finish(skipped) {
    if (!S.on) return;
    S.on = false; S.prep = null; S.endedAt = performance.now();
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    const H = S.H, g = npc(GUIDE), s = npc(SCOUT), p = H.player?.();
    if (S.hid) { S.hid = false; H.hidePlayer?.(false); }
    dropBirds(); dropDust(!skipped);
    if (skipped) scoreStop(.6); // (else the score plays its last chord out under the walk)
    if (S.embers) S.embers.emitRate = H.lite?.() ? 10 : 18;
    if (S.crk) S.crk.fade = 1;
    // the end of the scene: the scout beside the guide, the guide facing the player, waiting to be spoken to
    if (s) { delete s.metadata._questHidden; putAt(s, SCOUT_AT, g ? yawTo(SCOUT_AT, GUIDE_AT) : 0); s.metadata.baseRotationY = s.rotation.y; delete s.metadata.gameHold; delete s.metadata.noTalk; }
    if (g) { const ry = p ? yawTo(GUIDE_AT, p.position) : yawTo(GUIDE_AT, SPAWN); putAt(g, GUIDE_AT, ry); g.metadata.baseRotationY = ry; delete g.metadata.gameHold; delete g.metadata.noTalk; }
    const yaw = p ? yawTo(p.position, GUIDE_AT) : 0;
    if (p) H.faceCamera?.(yaw);
    // the walk camera takes over where the film left it (after a skip: a cut straight to behind the Rebel)
    const cam = H.camera?.();
    if (cam) {
      if (skipped) { const end = H.followPose?.(yaw); if (end) { cam.position.copyFrom(end.pos); cam.setTarget(end.target); } }
      cam.fov = S.fov0;
    }
    S.cam = null;
    caption('');
    dropUi(false);
    H.markers?.();
    H.releaseCards?.();
  }
  function skip() { finish(true); }
  function key(e) {
    if (!S.on) return false;
    const k = String(e.key || '').toLowerCase();
    if (k === 'm') return false; // admin mode (the scene ends itself)
    if (!e.repeat && S.t >= T.skipAfter && ['escape', ' ', 'enter', 'o'].includes(k)) skip();
    return true;
  }
  // what the guide and the scout say while the first step lasts (village.html getTutorialDialogueLines)
  function lines(n) {
    const id = n?.metadata?.npcId;
    if (id === SCOUT && isPlaced(SCOUT)) return LINES.scout.slice();
    if (id === GUIDE && isPlaced(GUIDE) && seen()) return LINES.guide.slice();
    return null;
  }

  window.VillageOpening = {
    init, walkStarted, prime, update, key, look, shake, skip, lines, guideTarget, camera, gradeWeight, holdClear, duck, again,
    get on() { return S.on; },
    // on black before its clock starts (the page may still do heavy work then: nothing of it shows)
    get prepping() { return !!(S.on && S.prep); },
    prepLeft: () => S.on && S.prep ? Math.max(0, PREP.max - (performance.now() - S.prep.at)) : 0, // (ms the hold on black can still last)
    // the film, or the first moments after it (heavy loads wait so the hand-over to the walk stays smooth: Dec 19,
    // Miguel: "as soon as the video finishes there is major lag for a quick couple of seconds")
    settling: (ms = 12000) => !!(S.on || (S.endedAt && performance.now() - S.endedAt < ms)),
    _test:{ S, A, T, sync, start, finish, frame, wanted, shot, GUIDE, SCOUT, KEY, GUIDE_AT, SCOUT_AT, RUN, MEM_AT, MEM_ID, makeMemory, dropMemory,
      seek:t => { if (S.on) { S.prep = null; frame(t, 1 / 30); } }, cracks:() => S.crk, loadScore, notReady, PREP }
  };
})();
