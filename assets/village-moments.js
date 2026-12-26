// What moves in a village and its moment at night (Dec 26, the plain villages' plan). One entry a village in PLAN:
// leaves { at [x, z], half, top, colors }: leaves drifting over the square; lanterns { box [x0, z0, x1, z1], y, n }: paper lanterns
// floating on the water after dark. Two draws at most; out of doors only, asleep when far away.
(() => {
  const PLAN = {
    kenshi: { leaves: { at: [0, -30], half: 34, top: 15, colors: ['#c8401c', '#e07a24', '#a82414'] }, lanterns: { box: [-46, 180, 46, 232], y: -1.2, n: 46 } }
  };
  const VM = window.VillageMoments = { init };
  function init(H) {
    const P = PLAN[H.village]; if (!P || VM.on) return; VM.on = true; const B = H.B, scene = H.scene; let leaf = null, lan = null;
    if (P.leaves) {
      const L = P.leaves, t = new B.DynamicTexture('momentLeaf', 32, scene, false), c = t.getContext(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(16, 1); c.quadraticCurveTo(30, 12, 16, 31); c.quadraticCurveTo(2, 12, 16, 1); c.fill(); t.hasAlpha = true; t.update();
      const p = leaf = new B.ParticleSystem('momentLeaves', H.lite ? 45 : 110, scene), col = L.colors.map((h) => B.Color3.FromHexString(h)); p.particleTexture = t; p.emitter = new B.Vector3(L.at[0], H.ground(L.at[0], L.at[1]) + L.top, L.at[1]);
      p.minEmitBox = new B.Vector3(-L.half, -4, -L.half); p.maxEmitBox = new B.Vector3(L.half, 2, L.half); p.direction1 = new B.Vector3(-1.6, -1, -.8); p.direction2 = new B.Vector3(-.5, -.5, .9); p.minEmitPower = 1; p.maxEmitPower = 1.7; p.gravity = new B.Vector3(-.05, -.12, .02);
      p.minLifeTime = 8; p.maxLifeTime = 12; p.emitRate = H.lite ? 5 : 11; p.minSize = .2; p.maxSize = .36; p.minAngularSpeed = -2.4; p.maxAngularSpeed = 2.4; p.minInitialRotation = 0; p.maxInitialRotation = 6.3; p.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
      p.startDirectionFunction = null; p.addColorGradient(0, new B.Color4(1, 1, 1, 0)); p.addColorGradient(.08, new B.Color4(col[0].r, col[0].g, col[0].b, 1), new B.Color4(col[1].r, col[1].g, col[1].b, 1)); p.addColorGradient(.9, new B.Color4(col[2].r, col[2].g, col[2].b, 1), new B.Color4(col[1].r, col[1].g, col[1].b, 1)); p.addColorGradient(1, new B.Color4(col[2].r, col[2].g, col[2].b, 0));
    }
    if (P.lanterns) {
      const L = P.lanterns, n = H.lite ? Math.round(L.n * .55) : L.n, t = new B.DynamicTexture('momentPaper', { width: 64, height: 64 }, scene, true), c = t.getContext(), g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#ffb14e'); g.addColorStop(.6, '#ffdf96'); g.addColorStop(1, '#fff3c8'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#4a2410'; c.fillRect(0, 0, 64, 4); c.fillRect(0, 60, 64, 4); c.fillRect(0, 0, 4, 64); c.fillRect(60, 0, 4, 64); t.update();
      const m = new B.StandardMaterial('momentLanternMat', scene); m.disableLighting = true; m.emissiveTexture = t; m.diffuseColor = m.specularColor = B.Color3.Black(); m.emissiveColor = B.Color3.Black(); m.metadata = { perfKeepLive: true };
      const box = B.MeshBuilder.CreateBox('momentLanterns', { width: .85, depth: .85, height: 1.05 }, scene); box.material = m;
      const gt = new B.DynamicTexture('momentGlow', 64, scene, false), gc = gt.getContext(), r = gc.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,90,1)'); r.addColorStop(.35, 'rgba(255,140,40,.4)'); r.addColorStop(1, 'rgba(255,120,20,0)'); gc.fillStyle = r; gc.fillRect(0, 0, 64, 64); gt.hasAlpha = true; gt.update();
      const gm = new B.StandardMaterial('momentGlowMat', scene); gm.disableLighting = true; gm.diffuseTexture = gt; gm.useAlphaFromDiffuseTexture = true; gm.emissiveColor = new B.Color3(1, .62, .24); gm.specularColor = B.Color3.Black(); gm.alphaMode = 1; gm.disableDepthWrite = true; gm.zOffset = -2; gm.metadata = { perfKeepLive: true };
      const pool = B.MeshBuilder.CreateGround('momentLanternGlow', { width: 5, height: 5 }, scene); pool.material = gm;
      for (const q of [box, pool]) { q.isPickable = false; q.receiveShadows = false; q.alwaysSelectAsActiveMesh = true; q.metadata = { camSkip: true, samKitTemplate: true }; q.setEnabled(false); }
      const S = Array.from({ length: n }, (_, i) => { const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123; return { u: a - Math.floor(a), v: b - Math.floor(b), k: i * 2.4 }; });
      lan = { L, S, box, pool, a: new Float32Array(n * 16), b: new Float32Array(n * 16), m, gm }; lan.box.thinInstanceSetBuffer('matrix', lan.a, 16, false); lan.pool.thinInstanceSetBuffer('matrix', lan.b, 16, false);
    }
    let at = 0; scene.onBeforeRenderObservable.add(() => {
      const now = performance.now(), me = H.me(), out = H.outdoors() && me, d2 = (x, z) => (me ? Math.hypot(me.position.x - x, me.position.z - z) : 1e9);
      if (leaf && now > at) { at = now + 700; const on = out && d2(P.leaves.at[0], P.leaves.at[1]) < 95; if (on && !leaf.isStarted()) leaf.start(); else if (!on && leaf.isStarted()) { leaf.stop(); leaf.reset(); } }
      if (lan) { const f = Math.max(0, Math.min(1, (H.night() - .55) / .3)), on = f > 0 && H.outdoors(); if (lan.box.isEnabled() !== on) { lan.box.setEnabled(on); lan.pool.setEnabled(on); } if (!on) return;
        const { L, S, a, b } = lan, T = now / 1000, W = L.box[2] - L.box[0], D = L.box[3] - L.box[1]; lan.gm.alpha = .85 * f;
        for (let i = 0; i < S.length; i++) { const s = S[i], x = L.box[0] + ((s.u * W + T * (.1 + s.v * .12)) % W), e = Math.min(1, (x - L.box[0]) / 4, (L.box[2] - x) / 4) * f, z = L.box[1] + s.v * D + Math.sin(T * .12 + s.k) * 2, y = L.y + .36 + Math.sin(T * .9 + s.k) * .07, r = s.k + T * .06, c = Math.cos(r) * e, d = Math.sin(r) * e, o = i * 16;
          a[o] = c; a[o + 2] = -d; a[o + 5] = e; a[o + 8] = d; a[o + 10] = c; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; b[o] = e; b[o + 5] = 1; b[o + 10] = e; b[o + 12] = x; b[o + 13] = L.y + .1; b[o + 14] = z; b[o + 15] = 1; }
        lan.box.thinInstanceBufferUpdated('matrix'); lan.pool.thinInstanceBufferUpdated('matrix'); }
    });
  }
})();
