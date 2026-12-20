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
    return cards.length ? { body, bodies, skeleton: sk, cards } : null;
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
      let fx = K.x - H.x, fz = K.z - H.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;   // forward: toward the knees
      const sx = fz, sz = -fx, hw = Math.abs((UL.x - UR.x) * sx + (UL.z - UR.z) * sz), kf = (K.x - H.x) * fx + (K.z - H.z) * fz;
      const fam = new Set(sk.bones.filter(b => /(Hips|UpLeg)$/.test(b.name)).map(b => b.getIndex()));
      const cells = new Map(), v = new window.BABYLON.Vector3(), o = new window.BABYLON.Vector3(), w = new window.BABYLON.Vector3(), M = new window.BABYLON.Matrix();
      for (const m of r.bodies) {
        const P = m.getVerticesData('position'), I = m.getVerticesData('matricesIndices'), W = m.getVerticesData('matricesWeights');
        if (!P || !I || !W) continue;
        const T = sk.getTransformMatrices(m), n = P.length / 3;
        for (let i = 0; i < n; i++) {
          let wf = 0; for (let k = 0; k < 4; k++) if (fam.has(I[i * 4 + k])) wf += W[i * 4 + k];
          if (wf < .6) continue;   // (the buttocks and the thighs' undersides)
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); o.set(0, 0, 0); let ws = 0;
          for (let k = 0; k < 4; k++) { const x = W[i * 4 + k]; if (!x) continue; window.BABYLON.Matrix.FromArrayToRef(T, I[i * 4 + k] * 16, M); window.BABYLON.Vector3.TransformCoordinatesToRef(v, M, w); o.addInPlace(w.scaleInPlace(x)); ws += x; }
          if (!ws) continue; o.scaleInPlace(1 / ws);
          const dx = o.x - H.x, dz = o.z - H.z, si = dx * sx + dz * sz, f = dx * fx + dz * fz;
          if (o.y >= H.y || Math.abs(si) > .6 * hw + .02 || f < -.12 || f > .4 * kf) continue;
          const key = Math.floor(si / .01) + ':' + Math.floor(f / .01), c = cells.get(key);
          if (c === undefined || o.y < c) cells.set(key, o.y);
        }
      }
      const ys = [...cells.values()].sort((a, b) => a - b);
      if (ys.length >= 8 && stand - H.y > .05) r.seat = { y: ys[Math.floor(ys.length * .1)], stand, sit: H.y, hips };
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

  window.SherwoodRig = { SCALE, find, ride, unblend, seat };
})();
