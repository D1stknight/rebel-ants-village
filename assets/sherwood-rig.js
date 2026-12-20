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
    return cards.length ? { body, skeleton: sk, cards } : null;
  }

  // hang them on anchors under the body (call once the body is where it stays); { meshes: Set, dispose() } or null
  function ride(found, scene) {
    if (!found || !scene) return null;
    const B = window.BABYLON, { body, skeleton, cards } = found, anchors = new Map(), meshes = new Set(), tops = new Set();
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
    const place = () => {
      if (body.isDisposed()) return;
      skeleton.prepare(true);   // (this frame's pose: the render prepares it again later)
      for (const [bone, a] of anchors) bone.getFinalMatrix().decompose(a.scaling, a.rotationQuaternion, a.position);
    };
    place();
    // the body's box from its skinned rest pose: a Sherwood rig's positions are stored as small whole numbers (mesh
    // quantization: the real size is in the skin), so a box worked out from the raw numbers (refreshBoundingInfo() without
    // the skeleton) is a 2-unit cube round the feet: the name tag sat in the head, and a close camera could cull the head
    try { body.refreshBoundingInfo({ applySkeleton: true, applyMorph: false }); } catch (e) {}
    const obs = scene.onBeforeRenderObservable.add(place);
    return { meshes, tops, anchors, dispose() { try { scene.onBeforeRenderObservable.remove(obs); } catch (e) {} } };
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

  window.SherwoodRig = { SCALE, find, ride, unblend };
})();
