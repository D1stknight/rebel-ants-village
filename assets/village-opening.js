// assets/village-opening.js: the Hub's opening scene (Dec 16; the plan's "first five minutes", from the review).
// The first time a new player walks in the Hub (the Hub Journey's first step, nothing done yet): the ground shakes, birds
// burst from the great cherry tree, red dust rises between its roots, an Ashigaru scout runs in ("Red dust, from the
// roots. Just like the old stories.") and the Hub Guide turns to the player: "The tunnels have started breathing again."
// About 14 seconds; Esc, Space, Enter, O, a tap or Skip ends it after the first moment. Once a device
// (localStorage rebelAntsOpening:v1); ?opening=1 plays it again, ?opening=0 never (tests, previews).
// While the first step lasts the Hub Guide stands by the tree (talking to him is the step); after the scene the scout
// waits beside him. Both go back to their own places, out of sight, once the guide has been spoken to and the player is
// 45 m away or in a room, and at once in admin mode (a layout save never keeps where the scene put them).
// The Hub Journey's second step (Red Dust at the Roots): what the red dust pushed up, a glowing root memory between the
// roots of the great tree with a little red dust still rising round it, drawn while that step lasts; walking up to it
// picks it up (host.collect: the step's collect event). Not a layout collectible: it never counts toward the collections.
// window.VillageOpening = { init(host), walkStarted(), update(dt), key(e), look(), shake(), skip(), lines(npc),
//   guideTarget(want), on }
(function () {
  'use strict';
  const KEY = 'rebelAntsOpening:v1';
  const GUIDE = 'hub-ashigaru-villager-01', SCOUT = 'hub-ashigaru-villager-1779749970314-104';
  const TREE = { x:-1.51, z:-2.41 };                         // the great cherry tree in the middle of the square
  const SPAWN = { x:0, z:20 };
  const GUIDE_AT = { x:-5.5, z:12.5 }, SCOUT_AT = { x:-3.2, z:10.3 };
  const RUN = [[-25, 3.5], [-15, 6.8], [-3.2, 10.3]];         // the scout's run, in from the west side of the square
  const T = { birds:.8, dust:1.0, dustEnd:5.6, roots:2.1, look1:3.5, run:3.0, arrive:6.9, look2:6.6, say1:7.0, say1End:9.5,
    turn:9.2, look3:9.2, say2:9.8, say2End:13.6, end:14.4, skipAfter:1.2 };
  const SAY = { scout:['Ashigaru Scout', 'Red dust, from the roots. Just like the old stories.'], guide:['Hub Guide', 'The tunnels have started breathing again.'] };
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
  const S = { H:null, on:false, t:0, look:null, birds:null, dust:null, ui:null, cap:'', tick:9, canopy:null, warned:false, mem:null };
  const B = () => window.BABYLON;
  const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const turn = (node, yaw, rate, dt) => { if (node) node.rotation.y += wrap(yaw - node.rotation.y) * (1 - Math.exp(-rate * dt)); };
  const param = () => new URLSearchParams(location.search).get('opening');

  function init(host) { S.H = host; injectCss(); }

  // -- the two NPCs: put by the tree, given back. What each was doing is kept on the NPC itself (metadata._openingHome):
  // the village makes its NPCs again as the layout loads, and a new one simply starts at its own place --
  function npc(id) { const n = S.H?.npc?.(id); return n && !n.isDisposed?.() ? n : null; }
  function putAt(n, at, ry) {
    const y = S.H.ground?.(at.x, at.z);
    n.position.set(at.x, Number.isFinite(y) ? y : n.position.y, at.z);
    if (ry != null) n.rotation.y = ry;
    const m = n.metadata, v = new (B().Vector3)(at.x, n.position.y, at.z);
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
  function wanted() {
    const H = S.H, q = param();
    if (!H || H.village !== 'hub' || q === '0' || !H.canRun?.()) return false;
    if (q === '1') return true;
    if (H.jump?.() || !H.firstStep?.()) return false;
    try { if (localStorage.getItem(KEY)) return false; } catch (e) { return false; }
    const p = H.player?.(); return !!p && Math.hypot(p.position.x - SPAWN.x, p.position.z - SPAWN.z) < 12;
  }
  function walkStarted() { try { if (!S.on && wanted()) start(); } catch (e) { console.warn('Opening scene did not start', e); } }

  function start() {
    const H = S.H;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    S.on = true; S.t = 0; S.cap = ''; S.look = null;
    H.freeze?.(); H.holdCards?.();
    const g = place(GUIDE, GUIDE_AT, yawTo(GUIDE_AT, TREE), { noTalk:true });
    const s = place(SCOUT, { x:RUN[0][0], z:RUN[0][1] }, yawTo({ x:RUN[0][0], z:RUN[0][1] }, { x:RUN[1][0], z:RUN[1][1] }),
      { noTalk:true, displayName:'Ashigaru Scout', animationSpeed:{ ...(npc(SCOUT)?.metadata?.animationSpeed || {}), run:.85 } });
    hold(g, 'idle'); hold(s, 'idle'); if (s) s.metadata._questHidden = true; // (out of sight until he runs in: the NPC loop hides him)
    S.canopy = canopy();
    S.look = S.canopy.focus.clone();
    buildUi();
    document.body.classList.add('vo-on');
    H.markers?.(); // (the quest markers hide while it plays)
    H.sound?.('tremor');
  }

  // the great tree's crown: where the birds start, where the camera looks first
  function canopy() {
    const BB = B(), sc = S.H.scene;
    let lo = null, hi = null;
    try {
      const root = [...sc.transformNodes, ...sc.meshes].find(n => /^cherry_blossomRootClone/.test(n.name) && Math.hypot(n.position.x - TREE.x, n.position.z - TREE.z) < 3);
      if (root) { const v = root.getHierarchyBoundingVectors(true); lo = v.min; hi = v.max; }
    } catch (e) {}
    if (!lo || !Number.isFinite(hi.y) || hi.y - lo.y < 4) { lo = new BB.Vector3(TREE.x - 8, 0, TREE.z - 8); hi = new BB.Vector3(TREE.x + 8, 17, TREE.z + 8); }
    const h = hi.y - lo.y, cx = (lo.x + hi.x) / 2, cz = (lo.z + hi.z) / 2;
    return { cx, cz, r:Math.max(3, Math.min(hi.x - lo.x, hi.z - lo.z) * .3), y0:lo.y + Math.min(14, h * .3), y1:lo.y + Math.min(25, h * .55), h,
      focus:new BB.Vector3((cx + TREE.x) / 2, lo.y + Math.min(15, h * .36), (cz + TREE.z) / 2), roots:new BB.Vector3(TREE.x, lo.y + 1.6, TREE.z) };
  }

  // -- the birds: one thin-instanced mesh of V-shaped birds that flap (the scale in y goes through zero) --
  function makeBirds() {
    const BB = B(), sc = S.H.scene, c = S.canopy, n = S.H.lite?.() ? 12 : 20;
    const mesh = new BB.Mesh('openingBirds', sc), vd = new BB.VertexData(), normals = [];
    vd.positions = [0, 0, .36, -.66, .18, -.06, .66, .18, -.06, 0, .02, -.32, 0, -.05, 0];
    vd.indices = [0, 1, 4, 4, 1, 3, 0, 4, 2, 4, 3, 2];
    BB.VertexData.ComputeNormals(vd.positions, vd.indices, normals); vd.normals = normals; vd.applyToMesh(mesh);
    const mat = new BB.StandardMaterial('openingBirdMat', sc);
    mat.diffuseColor = new BB.Color3(.08, .07, .07); mat.emissiveColor = new BB.Color3(.05, .045, .045); mat.specularColor = BB.Color3.Black(); mat.backFaceCulling = false;
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { camSkip:true };
    const birds = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = c.r * (.3 + Math.random() * .7);
      const dir = a + (Math.random() - .5) * .6, sp = 6.5 + Math.random() * 3.5;
      birds.push({ p:new BB.Vector3(c.cx + Math.cos(a) * r, c.y0 + Math.random() * (c.y1 - c.y0), c.cz + Math.sin(a) * r),
        v:new BB.Vector3(Math.cos(dir) * sp, 2.4 + Math.random() * 2.6, Math.sin(dir) * sp), t0:T.birds + Math.random() * .8, f:8 + Math.random() * 4, ph:Math.random() * 6.3, bend:(Math.random() - .5) * 1.1 });
    }
    const buf = new Float32Array(16 * n);
    mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
    S.birds = { mesh, mat, birds, buf, m:new BB.Matrix(), q:new BB.Quaternion(), s:new BB.Vector3(), z:BB.Vector3.Zero() };
    updateBirds(0);
  }
  function updateBirds(dt) {
    const W = S.birds; if (!W) return;
    const BB = B(), t = S.t;
    W.birds.forEach((b, i) => {
      const live = t >= b.t0 && t < b.t0 + 6.5;
      if (live) {
        const c = Math.cos(b.bend * dt), s = Math.sin(b.bend * dt), vx = b.v.x * c - b.v.z * s, vz = b.v.x * s + b.v.z * c; // a slow curve
        b.v.x = vx; b.v.z = vz; b.v.y = Math.max(.6, b.v.y - .35 * dt);
        b.p.addInPlace(b.v.scale(dt));
        const hs = Math.hypot(b.v.x, b.v.z), flap = Math.sin((t - b.t0) * b.f * Math.PI * 2 + b.ph);
        BB.Quaternion.RotationYawPitchRollToRef(Math.atan2(b.v.x, b.v.z), -Math.atan2(b.v.y, hs) * .5, 0, W.q);
        W.s.set(1.45, 1.45 * flap, 1.45);
        BB.Matrix.ComposeToRef(W.s, W.q, b.p, W.m);
      } else BB.Matrix.ScalingToRef(0, 0, 0, W.m);
      W.m.copyToArray(W.buf, 16 * i);
    });
    W.mesh.thinInstanceBufferUpdated('matrix');
  }
  function dropBirds() { const W = S.birds; S.birds = null; if (W) { try { W.mesh.dispose(); W.mat.dispose(); } catch (e) {} } }

  // -- the red dust: soft puffs rising between the roots (a ring round the trunk), drifting and fading --
  function dustTexture() {
    const BB = B(), tx = new BB.DynamicTexture('openingDustTex', { width:64, height:64 }, S.H.scene, false), g = tx.getContext();
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); tx.hasAlpha = true; tx.update(false);
    return tx;
  }
  function makeDust() {
    const BB = B(), sc = S.H.scene, lite = !!S.H.lite?.();
    const ps = new BB.ParticleSystem('openingDust', lite ? 500 : 900, sc);
    ps.particleTexture = dustTexture();
    ps.emitter = new BB.Vector3(TREE.x, 0, TREE.z);
    ps.updateSpeed = 1 / 60; // life and speed in seconds and metres
    ps.startPositionFunction = (wm, pos) => {
      const a = Math.random() * Math.PI * 2, r = 5.2 + Math.random() * 4.4, x = TREE.x + Math.cos(a) * r, z = TREE.z + Math.sin(a) * r, y = S.H.ground?.(x, z);
      pos.set(x, (Number.isFinite(y) ? y : 0) + .05 + Math.random() * .35, z);
    };
    ps.startDirectionFunction = (wm, dir) => dir.set((Math.random() - .5) * .7 + .15, .55 + Math.random() * .8, (Math.random() - .5) * .7);
    ps.minEmitPower = .7; ps.maxEmitPower = 1.3;
    ps.gravity = new BB.Vector3(0, -.18, 0);
    ps.minLifeTime = 2.4; ps.maxLifeTime = 4.4;
    ps.addSizeGradient(0, .45, .8); ps.addSizeGradient(1, 1.5, 2.4);
    ps.minScaleX = .8; ps.maxScaleX = 1.25; ps.minScaleY = .8; ps.maxScaleY = 1.25;
    ps.minAngularSpeed = -.6; ps.maxAngularSpeed = .6; ps.minInitialRotation = 0; ps.maxInitialRotation = Math.PI;
    ps.addColorGradient(0, new BB.Color4(.72, .2, .11, 0));
    ps.addColorGradient(.14, new BB.Color4(.74, .21, .12, .66), new BB.Color4(.58, .15, .09, .56));
    ps.addColorGradient(1, new BB.Color4(.45, .14, .08, 0));
    ps.blendMode = BB.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = lite ? 120 : 210;
    S.dust = ps;
  }
  function dropDust(later) {
    const ps = S.dust; S.dust = null; if (!ps) return;
    try { ps.stop(); } catch (e) {}
    setTimeout(() => { try { ps.dispose(); } catch (e) {} }, later ? 5000 : 0);
  }

  // -- the screen: black bars, the line said, Skip; the walking screen's buttons fade out meanwhile --
  function injectCss() {
    if (document.getElementById('voCss')) return;
    const st = document.createElement('style'); st.id = 'voCss';
    st.textContent = `
#voOverlay{position:fixed;inset:0;z-index:9000;touch-action:none;user-select:none;-webkit-user-select:none}
#voOverlay .vo-bar{position:absolute;left:0;right:0;height:11vh;background:#000;transition:transform .7s cubic-bezier(.2,.7,.2,1)}
#voOverlay .vo-top{top:0;transform:translateY(-101%)}
#voOverlay .vo-bot{bottom:0;transform:translateY(101%)}
#voOverlay.on .vo-top,#voOverlay.on .vo-bot{transform:none}
#voOverlay .vo-cap{position:absolute;left:50%;bottom:calc(11vh + 26px);transform:translate(-50%,6px);width:max-content;max-width:min(760px,calc(100vw - 40px));
  text-align:center;color:#f6eedb;font:400 clamp(17px,2.3vw,25px)/1.4 'Noto Serif JP',Georgia,serif;text-shadow:0 2px 12px rgba(0,0,0,.95),0 0 3px rgba(0,0,0,.9);
  opacity:0;transition:opacity .45s,transform .45s;text-wrap:balance}
#voOverlay .vo-cap.on{opacity:1;transform:translate(-50%,0)}
#voOverlay .vo-cap b{display:block;margin-bottom:4px;font:700 clamp(11px,1.1vw,13px)/1.4 'Cinzel Decorative',serif;letter-spacing:.16em;color:#e0b23a}
#voOverlay .vo-skip{position:absolute;right:max(18px,env(safe-area-inset-right,0px));bottom:calc(5.5vh - 17px);height:34px;padding:0 16px;border-radius:17px;
  border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.35);color:#fff;font:600 13px/32px system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;opacity:0;transition:opacity .4s}
#voOverlay.skip .vo-skip{opacity:.9}
body.vo-on #hud,body.vo-on #selectedRebelPanel,body.vo-on #rebelHudBtn,body.vo-on #questLine,body.vo-on #questBtn,body.vo-on #miniMap,body.vo-on #photoBtn,
body.vo-on #clipBtn,body.vo-on #returnHubBtn,body.vo-on #backToLobbyBtn,body.vo-on #wb,body.vo-on #interactionPrompt,body.vo-on #vtouch,body.vo-on #vcBtn,
body.vo-on #vcVoice,body.vo-on #vcChat,body.vo-on #vcVoiceTip,body.vo-on #vvBadge,body.vo-on #vsLive,body.vo-on #vsBar,body.vo-on #currentVillageBadge,
body.vo-on #toast{opacity:0!important;pointer-events:none!important;transition:opacity .4s}
@media (prefers-reduced-motion:reduce){#voOverlay .vo-bar,#voOverlay .vo-cap{transition:none}}`;
    document.head.appendChild(st);
  }
  function buildUi() {
    dropUi(true);
    const d = document.createElement('div'); d.id = 'voOverlay';
    d.innerHTML = '<div class="vo-bar vo-top"></div><div class="vo-bar vo-bot"></div><div class="vo-cap" role="status" aria-live="polite"><b></b><span></span></div><button type="button" class="vo-skip">Skip \u203a</button>';
    d.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (S.on && S.t >= T.skipAfter) skip(); });
    document.body.appendChild(d);
    S.ui = d;
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('on')));
  }
  function caption(who) {
    const el = S.ui?.querySelector('.vo-cap'); if (!el || S.cap === (who || '')) return;
    S.cap = who || '';
    if (!who) { el.classList.remove('on'); return; }
    el.querySelector('b').textContent = SAY[who][0]; el.querySelector('span').textContent = SAY[who][1];
    el.classList.add('on');
  }
  function dropUi(now) {
    const d = S.ui; S.ui = null; document.body.classList.remove('vo-on');
    if (!d) { document.getElementById('voOverlay')?.remove(); return; }
    if (now) { d.remove(); return; }
    d.classList.remove('on', 'skip'); d.querySelector('.vo-cap')?.classList.remove('on'); d.style.pointerEvents = 'none';
    setTimeout(() => d.remove(), 800);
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

  // -- each frame --
  function scoutPos(t) {
    const L1 = Math.hypot(RUN[1][0] - RUN[0][0], RUN[1][1] - RUN[0][1]), L2 = Math.hypot(RUN[2][0] - RUN[1][0], RUN[2][1] - RUN[1][1]), L = L1 + L2;
    const u = Math.min(1, Math.max(0, (t - T.run) / (T.arrive - T.run))), a = .12, b = .22, vmax = 1 / (1 - a / 2 - b / 2);
    const f = vmax * (u < a ? u * u / (2 * a) : u < 1 - b ? u - a / 2 : (1 - a / 2 - b / 2) - (1 - u) * (1 - u) / (2 * b)), s = f * L;
    const [p, q, d] = s <= L1 ? [RUN[0], RUN[1], s / L1] : [RUN[1], RUN[2], (s - L1) / L2];
    return { x:p[0] + (q[0] - p[0]) * d, z:p[1] + (q[1] - p[1]) * d, yaw:Math.atan2(q[0] - p[0], q[1] - p[1]) };
  }
  function update(dt) {
    const H = S.H; if (!H) return;
    dt = Math.min(.1, Math.max(0, Number(dt) || 0));
    S.tick += dt;
    if (H.admin?.() || S.tick > .5) { S.tick = 0; try { sync(); } catch (e) { if (!S.warned) { S.warned = true; console.warn('Opening: NPC places', e); } } }
    try { updateMemory(dt); } catch (e) { if (!S.memWarned) { S.memWarned = true; console.warn('Opening: the root memory', e); } }
    if (!S.on) return;
    if (!H.canRun?.()) { finish(true); return; }
    S.t += dt;
    const t = S.t, BB = B(), g = npc(GUIDE), s = npc(SCOUT), p = H.player?.();
    if (S.ui && t >= T.skipAfter) S.ui.classList.add('skip');
    // birds and dust
    if (!S.birds && t >= T.birds - .3 && t < T.birds + 7) makeBirds();  // (they burst from T.birds over 0.8 s, once the camera looks up)
    if (S.birds) { updateBirds(dt); if (t > T.birds + 7.4) dropBirds(); }
    if (!S.dust && t >= T.dust && t < T.dustEnd) { makeDust(); S.dust.start(); }
    if (S.dust && t >= T.dustEnd && S.dust.isStarted?.()) S.dust.stop();
    // the guide looks round at the shaking, watches the scout come, then turns to the player
    if (g) {
      const want = t < 4.4 ? yawTo(g.position, TREE) : t < T.turn ? yawTo(g.position, s ? s.position : SCOUT_AT) : p ? yawTo(g.position, p.position) : g.rotation.y;
      turn(g, want, t < 4.4 ? 2.2 : 3.4, dt);
      hold(g, t > .7 && t < 3.6 ? 'look_around' : t >= T.say2 && t < T.say2End ? 'talk' : 'idle');
    }
    // the scout runs in, stops by the guide, and tells him
    if (s) {
      if (t >= T.run && s.metadata._questHidden) delete s.metadata._questHidden;
      if (t >= T.run && t < T.arrive) {
        const q = scoutPos(t), y = H.ground?.(q.x, q.z);
        s.position.set(q.x, Number.isFinite(y) ? y : s.position.y, q.z); turn(s, q.yaw, 10, dt); hold(s, 'run');
      } else if (t >= T.arrive) {
        if (Math.hypot(s.position.x - SCOUT_AT.x, s.position.z - SCOUT_AT.z) > .01) { const y = H.ground?.(SCOUT_AT.x, SCOUT_AT.z); s.position.set(SCOUT_AT.x, Number.isFinite(y) ? y : s.position.y, SCOUT_AT.z); }
        turn(s, g ? yawTo(s.position, g.position) : 0, 5, dt);
        hold(s, t >= T.say1 && t < T.say1End ? 'talk' : 'idle');
      }
    }
    // what the camera looks at (eased): the shaking crown, the running scout, the two of them, the guide
    let want = t < T.roots ? S.canopy.focus : S.canopy.roots;
    if (t >= T.look1 && s && t < T.look2) want = s.position.add(new BB.Vector3(0, 2.1, 0));
    else if (t >= T.look2 && t < T.look3 && s && g) want = BB.Vector3.Center(s.position, g.position).add(new BB.Vector3(0, 2.3, 0));
    else if (t >= T.look3 && g) want = g.position.add(new BB.Vector3(0, 2.6, 0));
    S.look = S.look ? BB.Vector3.Lerp(S.look, want, 1 - Math.exp(-2.6 * dt)) : want.clone();
    // the Rebel turns to look too (nothing else moves it now)
    if (p) turn(p, yawTo(p.position, S.look), 1.6, dt);
    caption(t >= T.say1 && t < T.say1End ? 'scout' : t >= T.say2 && t < T.say2End ? 'guide' : '');
    if (t >= T.end) finish(false);
  }
  // the camera shakes with the ground (added to where it looks): strongest in the first two seconds, a small aftershock
  function shake() {
    if (!S.on) return null;
    const t = S.t, A = ease((t - .2) / .5) * (1 - ease((t - 2.3) / 1.6)) + .35 * ease((t - 5.2) / .3) * (1 - ease((t - 5.6) / .7));
    if (A <= .001) return null;
    const BB = B(), k = .34 * A;
    return new BB.Vector3(k * (.6 * Math.sin(t * 31.4) + .4 * Math.sin(t * 47 + 1)), k * .7 * Math.sin(t * 39 + 2), k * .8 * Math.sin(t * 27 + .5));
  }
  function look() { return S.on && S.look ? S.look.clone() : null; }

  function finish(skipped) {
    if (!S.on) return;
    S.on = false;
    const H = S.H, g = npc(GUIDE), s = npc(SCOUT), p = H.player?.();
    dropBirds(); dropDust(!skipped);
    if (skipped) H.stopSound?.();
    // the end of the scene: the scout beside the guide, the guide facing the player, waiting to be spoken to
    if (s) { delete s.metadata._questHidden; putAt(s, SCOUT_AT, g ? yawTo(SCOUT_AT, GUIDE_AT) : 0); s.metadata.baseRotationY = s.rotation.y; delete s.metadata.gameHold; delete s.metadata.noTalk; }
    if (g) { const ry = p ? yawTo(GUIDE_AT, p.position) : yawTo(GUIDE_AT, SPAWN); putAt(g, GUIDE_AT, ry); g.metadata.baseRotationY = ry; delete g.metadata.gameHold; delete g.metadata.noTalk; }
    if (p && g) H.faceCamera?.(yawTo(p.position, g.position));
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
    if (id === GUIDE && isPlaced(GUIDE)) { try { if (localStorage.getItem(KEY)) return LINES.guide.slice(); } catch (e) {} }
    return null;
  }

  window.VillageOpening = {
    init, walkStarted, update, key, look, shake, skip, lines, guideTarget,
    get on() { return S.on; },
    _test:{ S, T, sync, start, finish, wanted, GUIDE, SCOUT, KEY, GUIDE_AT, SCOUT_AT, RUN, MEM_AT, MEM_ID, makeMemory, dropMemory }
  };
})();
