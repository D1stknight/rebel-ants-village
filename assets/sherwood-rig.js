// Sherwood Rebels in Universe (the Colony's rigs, played through the Sherwood door): their size beside the Rebels, and the
// meshes that hang on a joint.
//
// The joint meshes: a Sherwood rig's five talking mouths (mouth_closed, mouth_small, mouth_mid, mouth_wide, mouth_oh) are
// small meshes on nodes hung on the Head joint (the Colony's MOUTHS.txt); the closed one shows, the other four sit at scale 0,
// and every clip keys those scales (sit_laugh swaps them). Universe hangs a rig's meshes straight under the player's root
// (village.html, and village-multiplayer.js for other players), which left the five of them at the feet, all showing.
// SherwoodRig.ride: each such mesh keeps its own node chain, whose top (the node on the joint) hangs on an anchor under the
// rig's body that takes the joint's drawn place every frame (the bone's final matrix: where the skin is drawn), so the closed
// mouth sits on the face and shows, hides and goes with the body. No cross-fading on those nodes' scale keys (MOUTHS.txt
// rule 1: a mouth at a partial scale shrinks off the face), never culled (rule 2).
(function () {
  'use strict';
  // a Sherwood Rebel's size against a Rebel's (Miguel, Dec 20: #17 "looks super big compare to the other characters, these
  // guys should look a bit tinier"); dev previews and local runs can try another with ?swscale=0.5..1.2
  let SCALE = 0.8;
  try {
    const q = parseFloat(new URLSearchParams(location.search).get('swscale'));
    if (q >= 0.5 && q <= 1.2 && /-git-|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) SCALE = q;
  } catch (e) {}

  // the meshes under a joint of the rig's skeleton (not skinned): { body, skeleton, cards: [{ mesh, top, bone }] } or null
  function find(meshes) {
    const body = (meshes || []).find(m => m && m.skeleton), sk = body && body.skeleton;
    if (!sk) return null;
    const byNode = new Map();
    for (const b of sk.bones) if (b._linkedTransformNode) byNode.set(b._linkedTransformNode, b);
    const cards = [];
    for (const m of meshes) {
      if (!m || m.skeleton || !(m.getTotalVertices && m.getTotalVertices() > 0)) continue;
      let top = m, n = m.parent, bone = null;
      while (n) { bone = byNode.get(n) || null; if (bone) break; top = n; n = n.parent; }
      if (bone) cards.push({ mesh: m, top, bone });
    }
    const bodies = meshes.filter(m => m && m.skeleton === sk);
    return { body, bodies, skeleton: sk, cards };   // (no cards: a masked Rebel without a talking mouth, #0106: its size, box and seat all the same)
  }

  // hang them on anchors under the body (call once the body is where it stays); { meshes: Set, dispose() } or null
  function ride(found, scene) {
    if (!found || !scene) return null;
    const B = window.BABYLON, { body, skeleton, cards } = found, bodies = found.bodies || [body], anchors = new Map(), meshes = new Set(), tops = new Set();
    for (const c of cards) {
      let a = anchors.get(c.bone);
      if (!a) {
        a = new B.TransformNode(body.name + '_on_' + c.bone.name, scene);
        a.parent = body; a.rotationQuaternion = new B.Quaternion();
        anchors.set(c.bone, a);
      }
      if (c.top.parent !== a) c.top.parent = a;   // (its own place on the joint is its local transform: kept)
      c.mesh.alwaysSelectAsActiveMesh = true;
      meshes.add(c.mesh); tops.add(c.top);
    }
    const r = { meshes, tops, anchors, body, bodies, skeleton, seat: undefined, seatH: null, lift: 0 };
    const place = () => {
      if (body.isDisposed()) return;
      skeleton.prepare(true);   // (this frame's pose: the render prepares it again later)
      for (const [bone, a] of anchors) bone.getFinalMatrix().decompose(a.scaling, a.rotationQuaternion, a.position);
      if (r.seat) lift(r);
    };
    place();
    // the body's box from its skinned rest pose: a Sherwood rig's positions are stored as small whole numbers (mesh
    // quantization: the real size is in the skin), so a box worked out from the raw numbers (refreshBoundingInfo() without
    // the skeleton) is a 2-unit cube round the feet: the name tag sat in the head, and a close camera could cull the head
    for (const m of bodies) { try { m.refreshBoundingInfo({ applySkeleton: true, applyMorph: false }); } catch (e) {} }
    const obs = scene.onBeforeRenderObservable.add(place);
    r.dispose = () => { try { scene.onBeforeRenderObservable.remove(obs); } catch (e) {} };
    return r;
  }

  // On a chair. Universe's chairs (the Comedy Club's) are a Rebel's height; a Sherwood rig sits on the Colony's lower stool,
  // so on a chair its body went down through the seat (#17 at this size: 22 cm). seat(): once, before any move plays, the
  // underside of its seat in its own sit_idle's first frame (its buttocks and thighs, the lowest point of each 1 cm column,
  // as the Colony's rig tester measures it: colony-rigging tools/seatcalc.py) and the hips' height standing (the lower of
  // idle's and stand_to_sit's first frames: the sit starts from a blend of the two) and seated. While it sits (r.seatH =
  // the chair's top over the body's root, in metres; null = not on a chair) the body rises so its seat rests on the
  // chair, in step with how far the hips have gone down: none while it stands, all of it once seated, so sitting down and
  // standing up stay smooth; the mouths go with the body. prefix: the groups' name prefix (other players' copies).
  // r.seat.stool: the stool the rig tester sits it on (seatcalc.py, the tester's makeStool), in the rig's units: its middle
  // (x, z: the buttocks, the cells from 15 cm behind the hips to the hips within 1.5 cm of their 10th-percentile height),
  // its top (the seat's underside, at least .09) and its radius (9 cm short of the shins, .10-.30). On a club stool of that
  // size it sits as the Colony made it: feet on the floor, no lift (stools() below).
  const SKIP_UNDER = 0;   // (on the cushion's top, as a Rebel sits)
  const STILL = .06;       // (the first 6 % of the way down lifts nothing: a sit that starts from a walk or a breath of idle dips a little)
  function seat(r, groups, prefix = '') {
    if (!r || r.seat !== undefined) return r ? r.seat : null;
    r.seat = null;
    const sk = r.skeleton, bone = re => sk.bones.find(b => re.test(b.name));
    const hips = bone(/(^|[:_])Hips$/), ul = bone(/LeftUpLeg$/), ur = bone(/RightUpLeg$/), kl = bone(/LeftLeg$/), kr = bone(/RightLeg$/);
    const group = name => (groups || []).find(x => x.name === prefix + name);
    const g = group('sit_idle'), gs = group('stand_to_sit'), gi = group('idle');
    if (!g || !hips || !ul || !ur || !kl || !kr) return null;
    const keep = [...r.tops].map(t => [t, t.scaling.clone()]);
    try {
      const at = b => b.getFinalMatrix().getTranslation();   // (the rig's own units: glTF metres, as its body's vertices)
      sk.prepare(true); let stand = at(hips).y;
      const first = x => { x.start(false, 1, x.from, x.to); x.pause(); x.goToFrame(x.from); sk.prepare(true); const y = at(hips).y; x.stop(); return y; };
      if (gs) stand = first(gs);
      if (gi) stand = Math.min(stand, first(gi));
      g.start(false, 1, g.from, g.to); g.pause(); g.goToFrame(g.from);
      sk.prepare(true);
      const H = at(hips), K = at(kl).add(at(kr)).scaleInPlace(.5), UL = at(ul), UR = at(ur);
      // measured as the rig tester measures it (colony-rigging tools/seatcalc.py), in its frame: glTF's, x to the rig's left,
      // z forward (this body's own axes may run the other way: mx / mz), over the body's own points (its Material_0 part: not
      // the gloves, cuffs or bracer linings), 1 cm columns, numpy's 10th percentile (linear between neighbours)
      const mx = UL.x >= UR.x ? 1 : -1, mz = K.z >= H.z ? 1 : -1, hx = H.x * mx, hz = H.z * mz, kz = K.z * mz, hw = Math.abs(UL.x - UR.x);
      const own = r.bodies.filter(m => m.material && m.material.name === 'Material_0'), meshes = own.length ? own : r.bodies;
      const lowA = new Map(), lowB = new Map(), v = new window.BABYLON.Vector3(), o = new window.BABYLON.Vector3(), w = new window.BABYLON.Vector3(), M = new window.BABYLON.Matrix();
      for (const m of meshes) {
        const P = m.getVerticesData('position'), I = m.getVerticesData('matricesIndices'), W = m.getVerticesData('matricesWeights');
        if (!P || !I || !W) continue;
        const T = sk.getTransformMatrices(m), n = P.length / 3;
        for (let i = 0; i < n; i++) {
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); o.set(0, 0, 0); let ws = 0;
          for (let k = 0; k < 4; k++) { const x = W[i * 4 + k]; if (!x) continue; window.BABYLON.Matrix.FromArrayToRef(T, I[i * 4 + k] * 16, M); window.BABYLON.Vector3.TransformCoordinatesToRef(v, M, w); o.addInPlace(w.scaleInPlace(x)); ws += x; }
          if (!ws) continue; o.scaleInPlace(1 / ws);
          const x = o.x * mx, y = o.y, z = o.z * mz;
          if (y >= H.y || Math.abs(x - hx) >= .6 * hw + .02) continue;
          const key = Math.floor(x / .01) + ':' + Math.floor(z / .01);
          if (z > hz - .12 && z < hz + .4 * (kz - hz)) { const c = lowA.get(key); if (!c || y < c[1]) lowA.set(key, [x, y, z]); }   // (the seat: the buttocks and thighs)
          if (z > hz - .15 && z < hz) { const c = lowB.get(key); if (!c || y < c[1]) lowB.set(key, [x, y, z]); }   // (the buttocks: the stool's middle)
        }
      }
      const pct = (vals, q) => { const a = vals.slice().sort((p, q2) => p - q2), at2 = q * (a.length - 1), lo = Math.floor(at2), hi = Math.ceil(at2); return a[lo] + (a[hi] - a[lo]) * (at2 - lo); };
      const A = [...lowA.values()], Bc = [...lowB.values()];
      if (A.length >= 8 && stand - H.y > .05) {
        const y = pct(A.map(c => c[1]), .1);
        let stool = null;
        if (Bc.length >= 4) {
          const yb = pct(Bc.map(c => c[1]), .1), top = Bc.filter(c => c[1] < yb + .015);
          const bx = top.reduce((a, c) => a + c[0], 0) / top.length, bz = top.reduce((a, c) => a + c[2], 0) / top.length;
          stool = { x: bx * mx, z: bz * mz, top: Math.max(.09, y), rad: Math.min(.3, Math.max(.1, kz - bz - .09)) };   // (back in this body's own axes)
        }
        r.seat = { y, stand, sit: H.y, hips, stool, frame: [mx, mz] };
      }
    } catch (e) { r.seat = null; }
    try { g.stop(); sk.returnToRest(); for (const [t, s] of keep) t.scaling.copyFrom(s); sk.prepare(true); } catch (e) {}
    return r.seat;
  }
  function lift(r) {
    const S = r.seat, k = (r.body.parent && r.body.parent.scaling.y) || 1;
    let L = 0;
    if (r.seatH != null) {
      const want = Math.max(0, (r.seatH - SKIP_UNDER) / k - S.y), hy = S.hips.getFinalMatrix().m[13];
      const p = Math.min(1, Math.max(0, (S.stand - hy) / (S.stand - S.sit)));
      L = want * Math.max(0, (p - STILL) / (1 - STILL));
    }
    if (r.raise > 0) L = r.raise / k;   // (lying on a bed: assets/sherwood-life.js)
    if (Math.abs(L - r.lift) < 1e-4) return;
    r.lift = L; for (const b of r.bodies) b.position.y = L;
  }

  // no cross-fading on the joint nodes' own keys (their scale: which mouth shows); call after the groups' blending is set
  function unblend(groups, ridden) {
    if (!ridden || !ridden.tops.size) return 0;
    let n = 0;
    for (const g of groups || []) for (const ta of g.targetedAnimations || []) {
      if (ridden.tops.has(ta.target) && ta.animation) { ta.animation.enableBlending = false; n++; }
    }
    return n;
  }

  // ── Stools (Dec 20): the Comedy Club keeps two small round stools at each table for Sherwood Rebels (SamuraiKit.rooms
  // room_hub_comedy stools: [x, z, facing, golden]); Rebels keep the chairs. Their sit moves were made for the stool in the
  // Colony's rig tester, so on a chair their tucked-back shins went into the seat. A stool takes its sitter's own tester stool
  // (the tester's makeStool, colony-rigging tester/index.html: a .05 thick top at the seat's underside, its middle under the
  // buttocks, legs at .7 of its radius; here three thinner legs, STOOL_LEGS), at the sitter's size here, taking it as they sit
  // down and going back to the usual one (STOOL_IDLE, the middle of ~30 finished Sherwood rigs) once they are up; the
  // sitter is placed so its buttocks are on the stool's middle, as in the tester. Everyone sees the same: other players'
  // copies fit the stool under them (under()). The top is the club's purple cushion on a black plate (the front row's
  // plate gold, a little wider: the golden seats); one hidden source mesh per part, each stool's parts their instances.
  // stools(holder, list, { scene, mat(name) -> the room's material or null, scale }) ->
  //   { items, sources, fit(i, ride, who), leave(who), under(ride), place(i, ride, root), dims(ride, item), dispose() }
  const STOOL_IDLE = { top: .22, rad: .155 }, STOOL_EASE = .45, STOOL_SNAP = .12;
  // the legs: three, one straight back and two at the sides a little back (the stool's own x / z, +z the sitter's front), at
  // .7 of its radius like the tester's, .03 thick at the top and .025 at the floor (x the sitter's size). The tester's four
  // corner legs stood where the shins go in the seated laugh on 19 of 26 finished rigs; these on none (scratchpad legs.py)
  const STOOL_LEGS = [[0, -1], [.94, -.34], [-.94, -.34]], STOOL_LEG_W = .03;
  function stools(holder, list, o = {}) {
    const B = window.BABYLON, scene = o.scene || holder.getScene(), K0 = o.scale || 1.9 * SCALE;
    const mat = (name, col) => {
      const m = o.mat && o.mat(name); if (m) return m;
      const s2 = new B.StandardMaterial('stool_' + name, scene); s2.diffuseColor = new B.Color3(...col); s2.specularColor = new B.Color3(.05, .05, .05); return s2;
    };
    const park = new B.TransformNode('stoolSources', scene); park.parent = holder; park.position.y = -10000;
    const src = (mesh, m) => { mesh.parent = park; mesh.material = m; mesh.isPickable = false; mesh.receiveShadows = true; return mesh; };
    const disc = name => B.MeshBuilder.CreateCylinder(name, { height: 1, diameter: 2, tessellation: 40 }, scene);
    const black = mat('lacquer_black', [.04, .04, .05]);
    const S = {
      top: src(disc('stoolTop'), mat('cushion', [.36, .1, .26])),
      plate: src(disc('stoolPlate'), black),
      gold: src(disc('stoolGold'), mat('gold', [.8, .62, .2])),
      leg: src(B.MeshBuilder.CreateCylinder('stoolLeg', { height: 1, diameterTop: 1, diameterBottom: .83, tessellation: 12 }, scene), black)
    };
    const idle = { top: STOOL_IDLE.top * K0, rad: STOOL_IDLE.rad * K0, k: K0 };
    const items = (list || []).map(([x, z, yaw, gold], i) => {
      const node = new B.TransformNode('clubStool_' + i, scene); node.parent = holder; node.position.set(x, 0, z); node.rotation.y = yaw || 0;
      const inst = (s2, n) => { const m = s2.createInstance('clubStool_' + i + '_' + n); m.parent = node; m.isPickable = false; return m; };
      const it = { i, x, z, gold: !!gold, node, top: inst(S.top, 'top'), plate: inst(gold ? S.gold : S.plate, 'plate'), legs: STOOL_LEGS.map((l, j) => inst(S.leg, 'leg' + j)),
        cur: { ...idle }, from: null, want: idle, t0: 0, who: null };
      shape(it, it.cur);
      return it;
    });
    // one stool at d (metres: top over the floor, radius, the sitter's size k for the plate's and legs' thickness)
    function shape(it, d) {
      const thT = .032 * d.k, thP = .018 * d.k, rim = it.gold ? .014 * d.k : 0, lh = Math.max(.01, d.top - thT - thP), lr = .7 * d.rad, lw = STOOL_LEG_W * d.k;
      const parts = [it.top, it.plate, ...it.legs];
      for (const m of parts) m.unfreezeWorldMatrix();
      it.top.position.set(0, d.top - thT / 2, 0); it.top.scaling.set(d.rad, thT, d.rad);
      it.plate.position.set(0, d.top - thT - thP / 2, 0); it.plate.scaling.set(d.rad + rim, thP, d.rad + rim);
      it.legs.forEach((m, j) => { const [ux, uz] = STOOL_LEGS[j]; m.position.set(ux * lr, lh / 2, uz * lr); m.scaling.set(lw, lh, lw); });
      it.node.computeWorldMatrix(true);
      for (const m of parts) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }   // (still until the next sitter: no per-frame matrices)
    }
    // the sitter's stool in metres (its own tester stool at its size here), or the usual one. The tester stands the stool on
    // the floor the rig's root stands on; here the root can stand a little over the room's floor (a club player: 2.5 cm),
    // so the top goes up by that much: the seat then rests on it exactly as in the tester
    function dims(r, it) {
      const st = r && r.seat && r.seat.stool, par = r && r.body && r.body.parent, k = (par && par.scaling.y) || K0;
      if (!st) return idle;
      let off = 0;
      if (par && it) { try { off = par.getAbsolutePosition().y - it.node.getAbsolutePosition().y; } catch (e) { off = 0; } }
      off = Math.min(.1, Math.max(-.05, off || 0));
      return { top: off + st.top * k, rad: st.rad * k, k };
    }
    let obs = null;
    const same = (a, b) => Math.abs(a.top - b.top) < 1e-3 && Math.abs(a.rad - b.rad) < 1e-3 && Math.abs(a.k - b.k) < 1e-3;   // (a millimetre: a sitter's tiny moves never restart it)
    function ease(it, d, dur = STOOL_EASE) {
      if (same(it.want, d)) return;
      it.from = { ...it.cur }; it.want = d; it.t0 = performance.now(); it.dur = dur;
      if (!obs) obs = scene.onBeforeRenderObservable.add(step);
    }
    function step() {
      const now = performance.now(); let busy = false;
      for (const it of items) {
        if (!it.from) continue;
        if (it.node.isDisposed()) { it.from = null; continue; }   // (the room went while it eased: nothing left to shape)
        const u = Math.min(1, (now - it.t0) / ((it.dur || STOOL_EASE) * 1000)), e = u * u * (3 - 2 * u);
        it.cur = { top: it.from.top + (it.want.top - it.from.top) * e, rad: it.from.rad + (it.want.rad - it.from.rad) * e, k: it.from.k + (it.want.k - it.from.k) * e };
        shape(it, it.cur);
        if (u >= 1) it.from = null; else busy = true;
      }
      if (!busy && obs) { scene.onBeforeRenderObservable.remove(obs); obs = null; }
    }
    // the stool under a sitter's buttocks (its body's own measure, in the world), within 30 cm, or null
    function under(r) {
      const st = r && r.seat && r.seat.stool; if (!st || !r.body || r.body.isDisposed()) return null;
      const p = B.Vector3.TransformCoordinates(new B.Vector3(st.x, 0, st.z), r.body.computeWorldMatrix(true));
      let best = null, bd = .3;
      for (const it of items) { const c = it.node.getAbsolutePosition(), d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = it.i; } }
      return best;
    }
    const stop = () => { if (obs) { scene.onBeforeRenderObservable.remove(obs); obs = null; } };
    holder.onDisposeObservable.add(stop);   // (the room's own dispose takes the stools with it: the easing stops too)
    return {
      items, sources: Object.values(S), dims, under,
      // a sitter (who: 'me' or another player's id) on stool i: it takes the sitter's size at once (STOOL_SNAP: before the
      // sit-down's first steps, so the usual stool's wider top is never round the legs); it leaves any other stool it held
      fit(i, r, who) {
        const it = items[i]; if (!it) return;
        for (const x of items) if (x !== it && x.who === who) { x.who = null; ease(x, idle); }
        const fresh = it.who !== who; it.who = who; ease(it, dims(r, it), fresh ? STOOL_SNAP : STOOL_EASE);
      },
      leave(who) { for (const it of items) if (it.who === who) { it.who = null; ease(it, idle); } },
      // the root's x / z (its rotation already set) that put the sitter's buttocks on stool i's middle
      place(i, r, root) {
        const it = items[i], st = r && r.seat && r.seat.stool; if (!it || !root) return null;
        const c = it.node.getAbsolutePosition().clone();
        if (!st || !r.body) return { x: c.x, z: c.z };
        root.position.x = c.x; root.position.z = c.z; root.computeWorldMatrix(true);
        const p = B.Vector3.TransformCoordinates(new B.Vector3(st.x, 0, st.z), r.body.computeWorldMatrix(true));
        return { x: c.x + (c.x - p.x), z: c.z + (c.z - p.z) };
      },
      dispose() { stop(); for (const it of items) if (!it.node.isDisposed()) it.node.dispose(); if (!park.isDisposed()) park.dispose(); }
    };
  }

  window.SherwoodRig = { SCALE, find, ride, unblend, seat, stools, STOOL_IDLE, STOOL_LEGS, STOOL_LEG_W };
})();
