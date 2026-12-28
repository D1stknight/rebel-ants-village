// Life in the Hub and its night show (Hub refresh, step 6). window.HubLife.start(host), called by village.html in the Hub only.
//  - villagers with something to do: shopping, carrying crates, sweeping; children chasing each other.
//    They are scenery: no names, no talk, nobody is held up by them (they stop and look when you stand in their way).
//  - at sunset (the player's own clock) the lamps light in a wave from the great tree outward, about a minute; all night paper
//    lanterns rise over the tree (in rain they wait under the shops' roofs), light runs up its roots into the blossoms, and the
//    red dust of the story shows between them.
// Everything of the night show is two draws: one cloud of cards moved by the graphics card, one mesh of veins.
(function () {
  const V3 = () => BABYLON.Vector3, HL = { on: false, folk: [], wave: null };
  let H = null, scene = null;

  // ── the people ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // path: places to go to in turn, [x, z, seconds to stay, where to look [x, z], what to do there]
  const FOLK = [
    { who: 'shopper', path: [[66, 3.2], [70.6, 4.7, 7, [70.6, 9], 'talking'], [81.8, 4.6, 6, [81.8, 9], 'nod_yes'], [96.2, 4.7, 8, [96.2, 9], 'talking'], [109, 2.6], [101.8, -4.6, 6, [101.8, -9], 'nod_yes'], [81.8, -4.7, 8, [81.8, -9], 'talking'], [66, -3]] },
    { who: 'gent', path: [[107.4, -4.6, 8, [107.4, -9], 'talking'], [87.4, -4.6, 9, [87.4, -9], 'nod_yes'], [76.2, -4.6, 6, [76.2, -9], 'talking'], [72, 0], [87.4, 4.6, 8, [87.4, 9], 'talking'], [107.4, 4.6, 7, [107.4, 9], 'nod_yes']], from: 3 },
    { who: 'porter', carry: true, speed: 1.75, path: [[112, 1], [92, 1.2], [70, 1], [63.5, 0, 4, [58, 0]], [70, -1], [92, -1.2], [112, -1, 5, [118, 0]]], from: 2, lite: true },
// she works her way along: a few strokes, a step or two, the next few
    { who: 'sweeper', broom: true, speed: 1.7, path: [[9, 79.3, 5, [7.1, 80.1]], [7.1, 80.1, 5, [5.2, 79.3]], [5.2, 79.3, 5, [3.3, 80.1]], [3.3, 80.1, 5, [1.4, 79.3]], [1.4, 79.3, 5, [-0.5, 80.1]], [-0.5, 80.1, 5, [-2.4, 79.3]], [-2.4, 79.3, 5, [-4.3, 80.1]], [-4.3, 80.1, 5, [-6.2, 79.3]], [-6.2, 79.3, 5, [-8.1, 80.1]], [-8.1, 80.1, 5, [-10, 79.3]], [-10, 79.3, 5, [-10, 75.7]], [-10, 75.7, 5, [-8.1, 76.5]], [-8.1, 76.5, 5, [-6.2, 75.7]], [-6.2, 75.7, 5, [-4.3, 76.5]], [-4.3, 76.5, 5, [-2.4, 75.7]], [-2.4, 75.7, 5, [-0.5, 76.5]], [-0.5, 76.5, 5, [1.4, 75.7]], [1.4, 75.7, 5, [3.3, 76.5]], [3.3, 76.5, 5, [5.2, 75.7]], [5.2, 75.7, 5, [7.1, 76.5]], [7.1, 76.5, 5, [9, 75.7]], [9, 75.7, 5, [9, 79.3]]], lite: true },
    { who: 'porter', carry: true, speed: 1.7, path: [[-131, 15, 5, [-131, 24]], [-128, 4], [-116, .5], [-94, .5], [-74, 1.5, 6, [-62, 0]], [-94, -1.5], [-116, -1], [-129, 2]], from: 3 },
    { who: 'visitor', path: [[-86, 11, 9, [-94, 13]], [-80, 21, 8, [-86, 26]], [-76, 0, 5, [-96, 0]], [-83, -16, 9, [-90, -20]], [-76, 4]] },
    // Maple reads: the book shop, then the bakery
    { who: 'kid-maple', tall: 2.05, speed: 1.3, lite: true, path: [[85.8, -5.2, 12, [87.2, -9], 'nod_yes'], [91, -3.2], [97.8, 5.2, 9, [96.4, 9], 'talking'], [90.5, 2.4, 5, [87.4, 9]], [84, -2.4]] }
  ];
  // Miguel's own kids (Dec 25; light copies of the forged ones: make them again after one is approved anew)
  const KIDS = [{ who: 'kid-taro', at: 0, lite: true }, { who: 'kid-berry', at: -2.7, lite: true }, { who: 'kid-hana', at: -5.2, lite: true }, { who: 'kid-rowan', at: -8.8, lite: true }], KID = 2.05;
  const files = new Map(), file = who => { if (!files.has(who)) files.set(who, BABYLON.SceneLoader.LoadAssetContainerAsync('assets/npcs/crowd/', who + '.glb', scene).then(c => { c.materials.forEach(m => { m.metadata = { ...(m.metadata || {}), perfKeepLive: true }; m.maxSimultaneousLights = 4; if (m.emissiveColor) m.emissiveColor.set(0, 0, 0); }); return c; })); return files.get(who); };

  async function person(spec, tall, kid) {
    const c = await file(spec.who), id = 'hubFolk' + HL.folk.length, e = c.instantiateModelsToScene(n => id + '_' + n, false, { doNotInstantiate: true }), root = new BABYLON.TransformNode(id, scene), P = { ...spec, root, e, kid, clips: {}, i: spec.from || 0, wait: 0, v: 0, yaw: 0, ready: false };
    e.rootNodes.forEach(n => { n.parent = root; }); const M = root.getChildMeshes(false); M.forEach(m => { m.isPickable = false; m.receiveShadows = false; m.alwaysSelectAsActiveMesh = false; m.metadata = { ...(m.metadata || {}), camSkip: true, visualOnly: true }; });
    for (const g of e.animationGroups) { P.clips[g.name.slice(id.length + 1).split('_Armature')[0].split('.')[0]] = g; g.stop(); g.enableBlending = true; g.blendingSpeed = .08; }
    P.clips.idle?.start(true); P.now = 'idle'; root.computeWorldMatrix(true); M.forEach(m => m.computeWorldMatrix(true)); const sm = M.find(m => m.skeleton); sm.refreshBoundingInfo(true); const b = sm.getBoundingInfo().boundingBox, h = b.maximumWorld.y - b.minimumWorld.y; root.scaling.setAll(tall / h); P.k = tall / 3.2; P.sm = sm;
    P.rig = H.rig(M); HL.folk.push(P); if (spec.carry) { P.prop = new BABYLON.TransformNode(id + '_crate', scene); P.prop.parent = root; P.prop.scaling.setAll(h / tall); H.kit(P.prop, 'hub_crate'); P.prop.position.set(0, 1.28 * h / tall, .96 * h / tall); }
    if (spec.broom) { P.prop = new BABYLON.TransformNode(id + '_broom', scene); P.prop.rotationQuaternion = new BABYLON.Quaternion(); H.kit(P.prop, 'hub_broom'); }
    P.prop?.getChildMeshes(false).forEach(m => { m.isPickable = false; }); if (spec.path) { const q = spec.path[P.i]; root.position.set(q[0], H.ground(q[0], q[1]), q[1]); } return P;
  }
  function play(P, name, speed = 1) { const g = P.clips[name] || P.clips.idle; if (P.now !== name) { P.clips[P.now]?.stop(); g.start(true, speed); P.now = name; } else g.speedRatio = speed; }
  function show(P, on) { if (P.root.isEnabled(false) === on) return on; P.root.setEnabled(on); P.prop?.setEnabled(on); P.litM?.setEnabled(on); const g = P.clips[P.now]; if (on) g?.play(true); else g?.pause(); return on; }

  // the children: round and round on the level ring under the great tree, one always about to be caught
  const RING = 38.5; let runT = 0, runDir = 1, runNext = 14;
  function kidsStep(dt) {
    runT += dt * runDir * 4.4 / RING; runNext -= dt; if (runNext < 0) { runDir *= -1; runNext = 12 + Math.random() * 14; }
    HL.folk.forEach((P, k) => { if (!P.kid) return; const gap = P.at * (1 + .22 * Math.sin(performance.now() / 1300 + k)), a = runT + gap * runDir * 1.0 / RING, r = RING + Math.sin(a * 5 + k * 1.7) * 1.1, x = Math.sin(a) * r, z = Math.cos(a) * r, dx = x - P.root.position.x, dz = z - P.root.position.z, d = Math.hypot(dx, dz); if (!seen(P, x, z)) { P.root.position.x = x; P.root.position.z = z; return; }
      if (d > 6) { P.root.position.x = x; P.root.position.z = z; } else { const me = H.me(), near = me && Math.hypot(me.x - x, me.z - z) < 1.6, s = Math.min(1, dt * (near ? .4 : 4)); P.root.position.x += dx * s; P.root.position.z += dz * s; if (d > .02) turn(P, Math.atan2(dx, dz), dt * 1.6); }
      const v = dt > 0 ? Math.min(8, Math.hypot(dx, dz) * Math.min(1, dt * 4) / dt) : 0; P.v += (v - P.v) * Math.min(1, dt * 6); play(P, P.v > 1 ? 'run' : 'idle', P.v > 1 ? Math.max(.7, P.v / 4.4) : 1); feet(P, dt); });
  }
  const turn = (P, to, dt) => { const d = Math.atan2(Math.sin(to - P.yaw), Math.cos(to - P.yaw)); P.yaw += d * Math.min(1, dt * 5); P.root.rotation.y = P.yaw; return Math.abs(d); };
  const feet = (P, dt) => { const y = H.ground(P.root.position.x, P.root.position.z), q = P.root.position; q.y = Math.abs(y - q.y) > 1 ? y : q.y + (y - q.y) * Math.min(1, dt * 12); };
  const seen = (P, x, z) => { const me = H.me(); return show(P, !H.hidden() && !!me && Math.hypot(me.x - x, me.z - z) < H.far); };
  function folkStep(dt) {
    for (const P of HL.folk) {
      if (P.kid) continue; const p = P.root.position; if (!seen(P, p.x, p.z)) continue; const q = P.path[P.i], dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz), me = H.me(); let want = 0, clip = 'idle';
      if (P.wait > 0) { P.wait -= dt; if (q[3]) turn(P, Math.atan2(q[3][0] - p.x, q[3][1] - p.z), dt * .8); clip = q[4] || 'idle'; if (P.wait <= 0) P.i = (P.i + 1) % P.path.length; }
      else if (d < .25) { if (q[2]) P.wait = q[2] * (.8 + Math.random() * .5); else P.i = (P.i + 1) % P.path.length; want = P.v; }
      else { const off = turn(P, Math.atan2(dx, dz), dt); want = off > .9 ? .3 : P.speed || 1.9; }
      if (me && want > 0) { const rx = me.x - p.x, rz = me.z - p.z, f = rx * Math.sin(P.yaw) + rz * Math.cos(P.yaw); if (f > -.2 && f < 2.2 && Math.abs(rx * Math.cos(P.yaw) - rz * Math.sin(P.yaw)) < .9) { want = 0; turn(P, Math.atan2(rx, rz), dt * .5); } }
      P.v += Math.max(-4 * dt, Math.min(2.5 * dt, want - P.v)); if (P.wait <= 0) { const s = Math.min(d, P.v * dt); p.x += Math.sin(P.yaw) * s; p.z += Math.cos(P.yaw) * s; } else P.v = 0;
      if (P.v > .12) play(P, 'walk', Math.max(.35, P.v / 2.3)); else play(P, clip); feet(P, dt); if (P.broom) { P.go = Math.max(0, Math.min(1, (P.go || 0) + (P.v > .3 ? dt : -dt) * 4)); P.sweep = P.go >= 1 ? 0 : ((P.sweep || 0) + dt / 1.3) % 1; litter(P, dt); }
    }
  }
  // what she sweeps: petals fallen from the great tree, one draw. The broom's head knocks them on; new ones fall where she goes next
  function litter(P, dt) {
    const N = H.lite ? 10 : 18, R = Math.random, o = P.root.position; if (!P.lit) {
      const m = P.litM = BABYLON.MeshBuilder.CreateDisc(P.root.name + '_petals', { radius: .06, tessellation: 7 }, scene), t = m.material = new BABYLON.StandardMaterial('hubPetalLitter', scene); t.diffuseColor.set(.72, .27, .42); t.specularColor.set(0, 0, 0); t.emissiveColor.set(.1, .05, .07); t.backFaceCulling = false; t.metadata = { perfKeepLive: true };
      m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.metadata = { visualOnly: true, camSkip: true, perfKeepLive: true }; P.litB = new Float32Array(N * 16); m.thinInstanceSetBuffer('matrix', P.litB, 16, false); P.lit = Array.from({ length: N }, () => ({ x: 1e5, z: 1e5, h: 0, vx: 0, vz: 0, vh: 0, a: R() * 6.28, b: 0, s: .7 + R() * .6 }));
    }
    const T = P.tip, on = !!T && T.down, vx = on && P.tip0 && dt > 0 ? (T.x - P.tip0.x) / dt : 0, vz = on && P.tip0 && dt > 0 ? (T.z - P.tip0.z) / dt : 0; P.tip0 = on ? { x: T.x, z: T.z } : null;
    P.lit.forEach((q, k) => {
      if (Math.hypot(q.x - o.x, q.z - o.z) > 4.6) { const a = P.yaw + (R() - .5) * 2, d = .6 + R() * 2.6; q.x = o.x + Math.sin(a) * d; q.z = o.z + Math.cos(a) * d; q.h = q.b0 && k % 3 === 0 ? 1.5 + R() * 1.5 : 0; q.b0 = 1; q.b = 0; q.vx = q.vz = 0; q.vh = 0; }
      if (on && q.h < .15 && Math.hypot(q.x - T.x, q.z - T.z) < .42) { q.vx = Math.max(-3, Math.min(3, vx * .75)) + (R() - .5) * .6 + Math.sin(P.yaw) * .5; q.vz = Math.max(-3, Math.min(3, vz * .75)) + (R() - .5) * .6 + Math.cos(P.yaw) * .5; q.vh = .5 + R() * .7; }
      if (q.h > 0 || q.vh > 0) { q.vh = Math.max(-.7, q.vh - 3.2 * dt); q.h = Math.max(0, q.h + q.vh * dt); q.a += dt * 3; q.b = Math.min(.9, q.h * 2); if (!q.h) q.vh = 0; }
      const f = Math.exp(-dt * (q.h ? 1.2 : 6)); q.vx *= f; q.vz *= f; q.x += q.vx * dt; q.z += q.vz * dt;
      BABYLON.Matrix.ComposeToRef(new BABYLON.Vector3(q.s, q.s * .75, q.s), BABYLON.Quaternion.RotationYawPitchRoll(q.a, Math.PI / 2 - q.b, 0), new BABYLON.Vector3(q.x, H.ground(q.x, q.z) + .025 + k * .0006 + q.h, q.z), litM); litM.copyToArray(P.litB, k * 16);
    });
    P.litM.thinInstanceBufferUpdated('matrix');
  }
  const litM = new BABYLON.Matrix();
  // arms for a crate or a broom, bent on the drawn skeleton after the moves (two-bone reach, as the riders' arms)
  // a hand's joints; sgn: which way its palm looks (the resting fingers bend toward it)
  function handOf(sk, m, side, at) {
    const V = V3(), j = n => { const b = sk.bones.find(q => q.name.endsWith(side + 'Hand' + n)); return { bone: b, node: b.getTransformNode() }; }, F = n => [1, 2, 3, 4].map(k => j(n + k)), h = { M: j('Middle1'), I: j('Index1'), K: j('Pinky1'), fingers: ['Index', 'Middle', 'Ring', 'Pinky'].map(F), thumb: F('Thumb') };
    const w = at(m.c), a = at(h.M).subtract(w), c = V.Cross(a, at(h.I).subtract(at(h.K))); h.L = a.length(); h.sgn = V.Dot(at(h.fingers[1][3]).subtract(at(h.M)), c) > 0 ? 1 : -1; return h;
  }
  function armsPose() {
    if (H.hidden()) return; const V = V3();
    for (const P of HL.folk) {
      if (!P.rig || !(P.carry || P.broom) || !P.root.isEnabled(false)) continue; const r = P.rig, sk = r.sk, wm = r.sm.getWorldMatrix(), inv = new BABYLON.Matrix(), Q = new BABYLON.Quaternion(); for (const n of H.chain(r.sm)) n.computeWorldMatrix(true); sk.prepare(true);
      const at = j => V.TransformCoordinates(V.Zero(), j.bone.getFinalMatrix().multiply(wm)), turnJ = (j, from, to) => { const b0 = j.bone.getParent(); (b0 ? b0.getFinalMatrix().multiply(wm) : wm).invertToRef(inv); const a = V.TransformCoordinates(from, inv).subtractInPlace(j.node.position), b = V.TransformCoordinates(to, inv).subtractInPlace(j.node.position); if (a.lengthSquared() < 1e-12 || b.lengthSquared() < 1e-12) return; BABYLON.Quaternion.FromUnitVectorsToRef(a.normalize(), b.normalize(), Q); j.node.rotationQuaternion = Q.multiply(j.node.rotationQuaternion || BABYLON.Quaternion.Identity()); sk.prepare(true); };
      const f = new V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), R = new V(f.z, 0, -f.x), o = P.root.position, on = (a, s, y) => o.add(f.scale(a * P.k)).addInPlace(R.scale(s * P.k)).addInPlace(new V(0, y * P.k, 0)); let T;
      const up = V.Up(), hands = P.hands ||= [r.limbs[0], r.limbs[2]].map((m, i) => handOf(r.sk, m, i ? 'Right' : 'Left', at)), palm = (h, q) => V.Cross(q.fwd, q.across).scaleInPlace(h.sgn), wrist = (h, q) => q.G.subtract(q.fwd.scale(h.L * (q.fist ? .86 : .8))).subtractInPlace(palm(h, q).scale(h.L * (q.fist ? .3 : .24))); let goal;
      if (P.broom) { // both fists round the stick, thumbs up it
// a stroke: across the ground to her left, quick; then lifted and brought back. On the way to the next spot it's carried
        const u = P.sweep || 0, e = q => q * q * (3 - 2 * q), go = e(P.go || 0), hit = u < .46, s = (hit ? 1 - 2 * e(u / .46) : -1 + 2 * e((u - .46) / .54)) * (1 - go), lift = (hit ? 0 : Math.sin((u - .46) / .54 * Math.PI) * .2) * (1 - go) + .16 * go;
        // her back goes with it: a little bent over the work, the chest turning with the broom
        const back = P.back ||= ['Spine', 'Spine1', 'Spine2'].map(n => { const b = sk.bones.find(q => q.name.endsWith(n)); return b && { bone: b, node: b.getTransformNode() }; }).filter(Boolean);
        for (const j of back) { const n = j.node, z = n.rotationQuaternion; j.was = z.clone(); const c = at(j), a = s * .15 - .02, l = .075 * (1 - go); turnJ(j, c.add(f), c.add(f.scale(Math.cos(a))).addInPlace(R.scale(Math.sin(a)))); turnJ(j, c.add(up), c.add(up.scale(Math.cos(l))).addInPlace(f.scale(Math.sin(l)))); }
        const tip = on(1.35 - .12 * s * s, .08 + .72 * s, .02 + lift), top = on(.62, .06 + .2 * s, 1.62), dir = top.subtract(tip), L = dir.length(); dir.scaleInPlace(1 / L);
        goal = (h, right, A) => { const G = tip.add(dir.scale(L * (right ? .76 : 1.0))), a = G.subtract(A); a.subtractInPlace(dir.scale(V.Dot(a, dir))).normalize(); return { G, fwd: a, across: dir, fist: true }; };
        // the arms are short: the stick comes to where both hands reach it
        for (let k = 0; k < 8; k++) [r.limbs[0], r.limbs[2]].forEach((m, i) => { const A = at(m.a), B = at(m.b), q = goal(hands[i], V.Dot(A.subtract(o), R) > 0, A), v = wrist(hands[i], q).subtract(A), D = v.length(), over = D - (V.Distance(A, B) + V.Distance(B, at(m.c))) * .975; if (over > 0) { v.scaleInPlace(-over / D); v.y = 0; tip.addInPlace(v); } });
        P.tip = { x: tip.x, z: tip.z, down: lift < .05 }; P.prop.position.copyFrom(tip); BABYLON.Quaternion.FromUnitVectorsToRef(up, dir, P.prop.rotationQuaternion); P.prop.scaling.set(P.k, P.k * .78, P.k); P.prop.computeWorldMatrix(true);
      } else goal = (h, right) => { // the crate rests on both palms, the fingers under it
        const fwd = f.scale(.94).addInPlace(R.scale(right ? -.34 : .34)).normalize(); return { G: on(.82, right ? .4 : -.4, 1.2), fwd, across: V.Cross(up, fwd).scaleInPlace(h.sgn), fist: false }; };
      [r.limbs[0], r.limbs[2]].forEach((m, i) => {
        const h = hands[i], A = at(m.a), B = at(m.b), C = at(m.c), right = V.Dot(A.subtract(o), R) > 0, q = goal(h, right, A), n = palm(h, q), G = wrist(h, q);
        const la = V.Distance(A, B), lb = V.Distance(B, C), d0 = V.Distance(A, G), v = G.subtract(A).scaleInPlace(1 / (d0 || 1)), d = Math.min((la + lb) * .985, d0), x = (la * la - lb * lb + d * d) / (2 * d), y = Math.sqrt(Math.max(0, la * la - x * x)), out = right ? 1 : -1, p = new V(0, -1, 0).addInPlace(R.scale(out * .6)); p.subtractInPlace(v.scale(V.Dot(p, v))); p.normalize(); turnJ(m.a, B, A.add(v.scale(x)).addInPlace(p.scale(y))); turnJ(m.b, at(m.c), A.add(v.scale(d))); h.short = (d0 - d) / P.k;
        const frame = () => { const w = at(m.c), a = at(h.M).subtract(w).normalize(), b = at(h.I).subtract(at(h.K)); b.subtractInPlace(a.scale(V.Dot(a, b))).normalize(); return [a, b]; }, turnF = (j, a, b, a1, b1) => { const b0 = j.bone.getParent(); b0.getFinalMatrix().multiply(wm).invertToRef(inv); const D = q => V.TransformNormal(q, inv).normalize(), k = (x, y) => { const X = D(x), Y = D(y); Y.subtractInPlace(X.scale(V.Dot(X, Y))).normalize(); return BABYLON.Quaternion.RotationQuaternionFromAxis(X, Y, V.Cross(X, Y)); }; j.node.rotationQuaternion = k(a1, b1).multiply(BABYLON.Quaternion.Inverse(k(a, b))).multiply(j.node.rotationQuaternion); sk.prepare(true); };
        // half of the hand's turn about the forearm is the forearm's own
        let [a, b] = frame(); const ax = at(m.c).subtract(at(m.b)).normalize(), flat = z => z.subtract(ax.scale(V.Dot(ax, z))).normalize(), b0 = flat(b), b1 = flat(q.across), tw = Math.atan2(V.Dot(V.Cross(b0, b1), ax), V.Dot(b0, b1)) * .5, M = BABYLON.Matrix.RotationAxis(ax, tw); turnF(m.b, ax, b0, ax, V.TransformNormal(b0, M));
        [a, b] = frame(); turnF(m.c, a, b, q.fwd, q.across);
        // the fingers: worked out once (they hang on the hand), then only set
        if (!h.set) { h.set = []; const bend = q.fist ? [68, 88, 62] : [4, 8, 6]; for (const g of h.fingers) { let t = 0; for (let k = 0; k < 3; k++) { t += bend[k] * Math.PI / 180; turnJ(g[k], at(g[k + 1]), at(g[k]).add(q.fwd.scale(Math.cos(t))).addInPlace(n.scale(Math.sin(t)))); h.set.push([g[k].node, g[k].node.rotationQuaternion.clone()]); } }
          const T = q.fist ? [[.5, .75, .45], [.55, .8, -.2], [.2, .7, -.7]] : [[.7, .1, .7], [.85, .1, .5], [.95, .1, .3]]; for (let k = 0; k < 3; k++) { const z = q.fwd.scale(T[k][0]).addInPlace(n.scale(T[k][1])).addInPlace(q.across.scale(T[k][2])).normalize(); turnJ(h.thumb[k], at(h.thumb[k + 1]), at(h.thumb[k]).add(z)); h.set.push([h.thumb[k].node, h.thumb[k].node.rotationQuaternion.clone()]); } }
        else for (const [n, u] of h.set) n.rotationQuaternion = u.clone();
      });
      sk.prepare(true);
    }
  }

  // ── the night ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  const WAVE = { secs: 60, reach: 190 }, TREE = [-2, -2];
  // how far the lamps' light has come from the tree (metres); past `reach` = every lamp is lit
  const front = () => HL.wave == null ? 1e4 : Math.min(1, (performance.now() - HL.wave) / 1000 / WAVE.secs) ** .85 * WAVE.reach;
  HL.lit = (x, z) => { if (HL.wave == null) return 1; const f = front(); if (f >= WAVE.reach) { HL.wave = null; return 1; } return Math.max(0, Math.min(1, (f - Math.hypot(x - TREE[0], z - TREE[1])) / 5)); };
  HL.litAll = () => HL.wave == null ? 1 : Math.max(0, Math.min(1, (front() - 20) / 90)); // (windows and paper lamps the whole village shares)
  HL.sunset = () => { if (HL.on) HL.wave = performance.now(); };
  function cloud() { // every light card of the night: kind 0 lamp haloes, 1 paper lanterns, 2 red dust
    const P = [], U = [], C = [], D = [], I = [], add = (x, y, z, kind, size, col, seed, bx = 0, by = 0, bz = 0) => { const b = P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); U.push(u, v); C.push(col[0], col[1], col[2], kind); D.push(size, seed, bx, by); D.length; E.push(bz); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }, E = [];
    for (const [x, y, z, s, c] of H.lamps()) add(x, y, z, 0, s, c, Math.hypot(x - TREE[0], z - TREE[1]));
    const n = H.lite ? 26 : 52, warm = [[1, .62, .24], [1, .5, .3], [1, .74, .4], [1, .42, .42]];
    for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 36 + (i * 7 % 13), s = (i + .5) / n, hx = 63 + (i >> 1) % 16 * 3.1, hz = (i % 2 ? 1 : -1) * (5.1 + (i >> 5) * .7); add(TREE[0] + Math.cos(a) * r, 1, TREE[1] + Math.sin(a) * r, 1, 1.7 + (i % 4) * .3, warm[i % 4], s, hx, 4.15, hz); }
    for (let i = 0; i < (H.lite ? 40 : 90); i++) { const a = i * 2.39996, r = 3 + (i * 11 % 17); add(TREE[0] + Math.cos(a) * r, -1.2, TREE[1] + Math.sin(a) * r, 2, .1 + (i % 5) * .03, [1, .12, .06], (i * .618) % 1); }
    const m = new BABYLON.Mesh('hubNight_glow', scene), d = new BABYLON.VertexData(); d.positions = P; d.uvs = U; d.colors = C; d.indices = I; d.applyToMesh(m); m.setVerticesData('info', D, false, 4); m.setVerticesData('homeZ', E, false, 1); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.metadata = { visualOnly: true, camSkip: true, perfKeepLive: true };
    const S = BABYLON.Effect.ShadersStore; S.hubNightVertexShader = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; attribute vec4 info; attribute float homeZ; uniform mat4 view; uniform mat4 projection; uniform float time; uniform float night; uniform float front; uniform float rain; uniform vec4 fogInfo; varying vec2 vUV; varying vec4 vC; varying float vA; varying float vK;
void main() { vec3 p = position; float k = color.a, s = info.x, a = 1.0; vK = k; vC = color; vUV = uv;
  if (k < .5) { float d = front - info.y, lit = clamp(d / 5.0, 0.0, 1.0), pop = d > 0.0 ? exp(-d / 7.0) : 0.0; if (front > 500.0) pop = 0.0; a = night * lit * (.62 + .05 * sin(time * 3.0 + info.y)) + pop * 1.1 * night; s *= 1.0 + 1.7 * pop; }
  else if (k < 1.5) { float t = fract(time / 74.0 + info.y), y = t * 82.0, tw = 1.0 - .42 * smoothstep(0.0, 34.0, y); vec2 c = vec2(-2.0); p.xz = c + (p.xz - c) * tw + vec2(sin(time * .21 + info.y * 40.0), cos(time * .17 + info.y * 60.0)) * (1.0 + t * 3.0) + vec2(t * t * 9.0, t * 4.0); p.y = 1.0 + y; float up = smoothstep(0.0, .03, t) * (1.0 - smoothstep(.8, 1.0, t)); vec3 h = vec3(info.z, info.w + .08 * sin(time * 1.3 + info.y * 50.0), homeZ); p = mix(p, h, step(.5, rain)); s *= mix(1.0, .36, step(.5, rain)); a = night * mix(up, .34 * step(.5, fract(info.y * 26.0)), step(.5, rain)) * step(info.y * 60.0, front); }
  else { float t = fract(time / 9.0 + info.y); p.y += t * 3.4; p.x += sin(time * .7 + info.y * 30.0) * .5; p.z += cos(time * .6 + info.y * 50.0) * .5; a = night * sin(3.14159 * t) * .85; }
  vA = a; vec4 v = view * vec4(p, 1.0); float dist = length(v.xyz); v.xy += uv * s * (k < .5 ? 1.0 : 1.0); if (k < .5) v.z -= .5; float f = 1.0; if (fogInfo.x == 1.0) f = exp(-dist * fogInfo.w); else if (fogInfo.x == 2.0) f = exp(-pow(dist * fogInfo.w, 2.0)); vA *= mix(1.0, clamp(f, 0.0, 1.0), .7); gl_Position = a < .004 ? vec4(2.0, 2.0, 2.0, 1.0) : projection * v; }`;
    S.hubNightFragmentShader = `precision highp float; varying vec2 vUV; varying vec4 vC; varying float vA; varying float vK;
void main() { vec2 p = vUV; float r = length(p); vec3 c = vC.rgb; float a;
  if (vK > .5 && vK < 1.5) { float w = .36 + .1 * p.y - .1 * smoothstep(.45, .75, p.y); float body = smoothstep(w, w - .05, abs(p.x)) * smoothstep(-.56, -.5, p.y) * smoothstep(.62, .5, p.y); float fire = exp(-dot(p - vec2(0.0, -.34), p - vec2(0.0, -.34)) * 7.0), rib = .9 + .1 * smoothstep(.0, .4, abs(fract(p.y * 5.0) - .5) * 2.0); vec3 paper = c * (.42 + .75 * fire) * rib + vec3(1.0, .85, .5) * fire * .5; float halo = pow(max(0.0, 1.0 - r), 2.2) * .38; gl_FragColor = vec4(mix(c * halo, paper, body) * vA, 1.0); return; }
  a = vK < .5 ? pow(max(0.0, 1.0 - r), 2.4) * .8 + pow(max(0.0, 1.0 - r * 2.6), 2.0) * .5 : pow(max(0.0, 1.0 - r), 1.6); gl_FragColor = vec4(c * a * vA, 1.0); }`;
    const t = new BABYLON.ShaderMaterial('hubNightMat', scene, { vertex: 'hubNight', fragment: 'hubNight' }, { attributes: ['position', 'uv', 'color', 'info', 'homeZ'], uniforms: ['view', 'projection', 'time', 'night', 'front', 'rain', 'fogInfo'], needAlphaBlending: true }); t.alphaMode = BABYLON.Engine.ALPHA_ONEONE; t.backFaceCulling = false; t.disableDepthWrite = true; t.metadata = { perfKeepLive: true }; m.material = t; return m;
  }
  function veins() { // light in the roots and up the trunk: thin tubes, a pulse running along each from the root's end to the crown
    const V = V3(), P = [], U = [], I = [], bark = H.bark(), curves = H.roots(), ray = new BABYLON.Ray(new V(), new V(), 14);
    for (const m of bark) m.computeWorldMatrix(true); // (up the trunk: a point on the bark every metre, feeling inward from outside)
    for (let k = 0; k < 20; k++) { const a0 = k / 20 * 6.2832, c = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = .9 + t * (11 + k * 7 % 6), a = a0 + (Math.sin(k * 2.1 + t * 4) - Math.sin(k * 2.1)) * .3, q = H.trunk(y); ray.direction.set(-Math.cos(a), 0, -Math.sin(a)); ray.origin.set(q[0] + Math.cos(a) * 11, y - 1.35, q[1] + Math.sin(a) * 11); let best = null; for (const m of bark) { const h = ray.intersectsMesh(m); if (h.hit && (!best || h.distance < best.distance)) best = h; } if (!best || (c.length && V.Distance(best.pickedPoint, c[c.length - 1]) > 2.4)) break; c.push(best.pickedPoint.subtract(ray.direction.scale(.07))); } for (let r = 0; r < 2; r++) for (let i = 1; i < c.length - 1; i++) c[i] = c[i].scale(.5).addInPlace(c[i - 1].scale(.25)).addInPlace(c[i + 1].scale(.25)).addInPlace(new V(Math.cos(a0), 0, Math.sin(a0)).scaleInPlace(.012)); if (c.length > 6) curves.push({ c, u0: 1, w: .045 }); }
    for (const { c, u0, w } of curves) { let L = 0; const n = c.length; for (let i = 0; i < n; i++) { const d = c[Math.min(n - 1, i + 1)].subtract(c[Math.max(0, i - 1)]).normalize(), s = V.Cross(d, V.Up()).normalize(), u = V.Cross(s, d); if (i) L += V.Distance(c[i], c[i - 1]); const b = P.length / 3, ww = w * (1 - .75 * i / n * u0); for (let j = 0; j < 4; j++) { const a = j * 1.5708, q = c[i].add(s.scale(Math.cos(a) * ww)).addInPlace(u.scale(Math.sin(a) * ww)); P.push(q.x, q.y, q.z); U.push(L + u0 * 16, u0 + i / n); } if (i) for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; I.push(b - 4 + j, b + j, b - 4 + e, b - 4 + e, b + j, b + e); } } }
    if (!P.length) return null; const m = new BABYLON.Mesh('hubVeins_glow', scene), d = new BABYLON.VertexData(); d.positions = P; d.uvs = U; d.indices = I; d.applyToMesh(m); m.isPickable = false; m.metadata = { visualOnly: true, camSkip: true, perfKeepLive: true }; m.freezeWorldMatrix();
    const S = BABYLON.Effect.ShadersStore; S.hubVeinsVertexShader = 'precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 viewProjection; varying vec2 vUV; void main() { vUV = uv; gl_Position = viewProjection * vec4(position, 1.0); }';
    S.hubVeinsFragmentShader = 'precision highp float; varying vec2 vUV; uniform float time; uniform float night; uniform float front; void main() { float p = pow(.5 + .5 * sin(vUV.x * .38 - time * 1.5), 5.0), q = smoothstep(0.0, 1.0, (front - 2.0 - vUV.x * .6) / 4.0); vec3 c = mix(vec3(1.0, .3, .1), vec3(1.0, .36, .56), clamp(vUV.y * .6, 0.0, 1.0)); gl_FragColor = vec4(c * (.14 + .8 * p) * night * q * (1.0 - .85 * smoothstep(1.55, 2.0, vUV.y)), 1.0); }';
    const t = new BABYLON.ShaderMaterial('hubVeinsMat', scene, { vertex: 'hubVeins', fragment: 'hubVeins' }, { attributes: ['position', 'uv'], uniforms: ['viewProjection', 'time', 'night', 'front'], needAlphaBlending: true }); t.alphaMode = BABYLON.Engine.ALPHA_ONEONE; t.backFaceCulling = false; t.disableDepthWrite = true; t.metadata = { perfKeepLive: true }; m.material = t; return m;
  }

  HL.start = host => {
    if (HL.on) return; HL.on = true; H = host; scene = host.scene; let last = 0, was = null, night = 0, nm = null, vm = null;
    const later = (f, ms) => setTimeout(() => { try { f(); } catch (e) { console.warn('[hub life]', e); } }, ms);
    later(() => { nm = HL.night = cloud(); }, 900); const vein = (n = 0) => later(() => { if (!H.bark().length && n < 30) return vein(n + 1); vm = HL.veins = veins(); }, n ? 1500 : 2600); vein();
    if (!H.calm) later(() => { const all = [...FOLK.filter(q => !H.lite || q.lite).map(q => () => person(q, q.tall || 3.2)), ...KIDS.filter(q => !H.lite || q.lite).map(q => () => person(q, KID, true))]; all.reduce((p, f) => p.then(f).catch(e => console.warn('[hub life]', e)), Promise.resolve()).then(() => { HL.ready = true; }); /* the moves (and their blends) never see the back as armsPose left it */ scene.onBeforeAnimationsObservable.add(() => { for (const P of HL.folk) for (const j of P.back || []) if (j.was) { j.node.rotationQuaternion.copyFrom(j.was); j.was = null; } }); const pose = scene.onAfterAnimationsObservable.add(() => { try { armsPose(); } catch (e) { scene.onAfterAnimationsObservable.remove(pose); console.warn('[hub life] arms', e); } }); }, 3500);
    const petals = []; let leafAt = 0;
    scene.onBeforeRenderObservable.add(() => {
      const now = performance.now(), dt = Math.min(.1, last ? (now - last) / 1000 : 0); last = now; const hid = H.hidden(), dark = H.dark(), hr = H.hour(), T = now * .001 % 5000;
      // sunset, seen as it comes: the wave starts (a page opened in the first minutes after it shows it too)
      if (was != null && was < 17 && hr >= 17 && hr < 17.2 || (HL.due && !hid && H.walking())) { HL.due = false; HL.sunset(); } if (was == null && hr >= 17 && hr < 17.08) HL.due = true; was = hr; HL.lit(0, 0);
      const to = Math.max(0, Math.min(1, (dark - .2) / .45)) * (HL.due ? 0 : 1); night += (Math.max(to, HL.wave != null ? .75 : 0) - night) * Math.min(1, dt * (HL.wave != null ? 1.2 : .8)); const f = front(), on = !hid && night > .01;
      if (nm) { if (nm.isEnabled(false) !== on) nm.setEnabled(on); if (on) { const m = nm.material; m.setFloat('time', T); m.setFloat('night', night); m.setFloat('front', f); m.setFloat('rain', H.wet() ? 1 : 0); m.setVector4('fogInfo', H.fog()); } }
      if (vm) { if (vm.isEnabled(false) !== on) vm.setEnabled(on); if (on) { const m = vm.material; m.setFloat('time', T); m.setFloat('night', night); m.setFloat('front', f); } }
      if (now - leafAt > 120) { leafAt = now; if (!petals.length) for (const m of H.blossoms()) { m.unfreeze?.(); petals.push(m); } const g = night * Math.min(1, Math.max(0, (f - 18) / 10)) * (.8 + .2 * Math.sin(T * 1.5)); for (const m of petals) m.emissiveColor?.set(.12 * g, .035 * g, .06 * g); }
      if (HL.folk.length) { kidsStep(hid ? 0 : dt); folkStep(dt); }
    });
  };
  window.HubLife = HL;
})();
