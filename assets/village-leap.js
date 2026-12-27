// Jumping down and up, in every village (Dec 26, Miguel: "you get close to the edge and you see the O for jump but you also see a
// circular glow on the floor of where you land ... jump up and high ... with the flips"). Out of doors only.
// Close to an edge or to something high, facing it: a glowing circle lies where the Rebel would land; O (when nothing else wants it) or
// Space leaps there. Landings are the floors the walk knows (terraces, decks, the ground) and the tops of solid things
// (roofs, walls, boulders), found with short rays against the pieces near by. On such a top the Rebel "perches": it walks on
// what the rays find, stops at the edge, and jumps off. A drop never hurts. From a pier or a quay it dives into deep water, and
// from the water it climbs back up. No jumps in games, races, the saddle or rooms.
(() => {
  const L = window.Leap = { on: null, perch: null, aim: null };
  const UP = 7.2, DOWN = 16, FAR = 7.6, G = 22, STEP = .85, FLAT = .6, SKIP = /leaf|leaves|foliage|blossom|canopy|tree|pine|grass|flower|glow|halo|beam|ray|mist|fog|smoke|fire|flame|water|sea|sky|star|moon|particle|npc|quest|marker|glint|banner|noren|rope|cloth|net|shadow|terrain|gnd|ground|skirt|footprint|print|bird|petal|rain|snow|spark|portal|vortex|player|leap|climbRing|proxy|collision/i;
  // the tops it may land on (Dec 26, Miguel, on a food truck: "weird things that he will get stuck on no"): buildings, walls and
  // boulders. Not carts, cars, stalls, chests, wells, lamps, statues, trees, tables or anything else small or odd.
  const TOP = /house|hut|shack|cottage|hall|dojo|library|archive|forge$|storehouse|_bar$|bait_shop|smokehouse|casino|manor|crypt|_gate$|gatehouse|_wall|palisade|tower|turret|keep|castle|cliff|rock_1|burrow|pagoda|shrine|stable|_mill$|boathouse|workshop|apartments|garage$|_hq$|arena|lookout|nest|snag|shroom|lighthouse|dragon_ship|_pier|_dock|hub_street|comedy_club|barn|stores$|toll_booth/;
  const NOT = /truck|car_|stall|market|chest|_door|window|lantern|lamp|wheel|sails|path_gate|orange_gate|village_gate|banner|sign|neon|cart|crane|statue|giant|target|table|command_hall/;
  const okTop = (m) => { let n = m, t = ''; for (; n; n = n.parent) t = n.metadata?.type || (/^(.+?)RootClone/.exec(n.name || '') || [])[1] || t; return !!t && TOP.test(t) && !NOT.test(t); };
  let H = null, V3, list = [], listAt = 0, scanAt = 0, mark = null, turn = 0, lx = 1e9, lz = 1e9; const air = new Map();
  L.init = (host) => { H = host; V3 = H.B.Vector3; };

  // ---- what is solid near the Rebel (boxes first, triangles only where the box is hit) ----
  function solids() {
    const now = performance.now(), p = H.me().position; if (now - listAt < 1200 && Math.hypot(p.x - lx, p.z - lz) < 2.5) return list; listAt = now; lx = p.x; lz = p.z; list = [];
    for (const m of H.scene.meshes) {
      if (!m.isEnabled() || !m.isVisible || m.visibility < .5 || m.skeleton || m.hasThinInstances || !m.getTotalVertices?.() || m.metadata?.camSkip || m.metadata?.samKitTemplate) continue;
      const bb = m.getBoundingInfo().boundingBox, a = bb.minimumWorld, b = bb.maximumWorld;
      if (a.x > p.x + 11 || b.x < p.x - 11 || a.z > p.z + 11 || b.z < p.z - 11 || b.x - a.x > 140 || b.z - a.z > 140) continue;
      if (SKIP.test(m.name || '') || SKIP.test(m.material?.name || '') || (m.material && m.material.alpha < .6)) continue;
      list.push({ m, a, b, ok: okTop(m) });
    }
    return list;
  }
  function ray(from, dir, len) {
    const r = new H.B.Ray(from, dir, len), x1 = from.x + dir.x * len, y1 = from.y + dir.y * len, z1 = from.z + dir.z * len; let best = null;
    for (const { m, a, b, ok } of solids()) {
      if (Math.max(from.x, x1) < a.x || Math.min(from.x, x1) > b.x || Math.max(from.z, z1) < a.z || Math.min(from.z, z1) > b.z || Math.max(from.y, y1) < a.y || Math.min(from.y, y1) > b.y || m.isDisposed()) continue;
      const h = r.intersectsMesh(m, false); if (h.hit && h.distance <= len && (!best || h.distance < best.distance)) { best = h; best.okTop = ok; }
    }
    return best;
  }
  const DN = () => new V3(0, -1, 0);
  // the top of whatever is under (x, z), looking down from y0; { y, n }
  function topAt(x, z, y0, len) { const h = ray(new V3(x, y0, z), DN(), len); if (!h) return null; let n = h.getNormal(true); if (!n) return null; if (n.y < 0) n = n.scale(-1); return { y: y0 - h.distance, n, ok: h.okTop }; }
  const open = (from, to) => { const d = to.subtract(from), l = d.length(); return l < .05 || !ray(from, d.scale(1 / l), l); };
  // a floor the walk knows, wide enough to land on
  function stands(x, z, y) {
    for (const [a, b] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { if (H.blocked(x + a, z + b, y)) return false; if (!H.floors(x + a, z + b).some((f) => Math.abs(f - y) < .6)) return false; }
    const w = H.water(x, z); return w == null || w - y < 1.1;
  }
  function perches(x, z, y0, len, lo, hi) {
    for (let i = 0; i < 2; i++) { // (a second look under an eave or a beam that is too high)
      const t = topAt(x, z, y0, len); if (!t) return null;
      if (t.y > hi) { len -= y0 - t.y + .3; y0 = t.y - .3; if (len <= 0) return null; continue; }
      if (t.y < lo || t.n.y < FLAT || !t.ok) return null;
      for (const [a, b] of [[.42, 0], [-.42, 0], [0, .42], [0, -.42]]) { const q = topAt(x + a, z + b, t.y + .7, 1.4); if (!q || Math.abs(q.y - t.y) > .5) return null; }
      return t;
    }
    return null;
  }

  // ---- where a jump would land ----
  function look() {
    const P = H.me().position, y = H.y(), yaw = H.me().rotation.y;
    let edge = 0, wall = 0, hy = y; // the first drop, the first thing in the way, straight ahead
    for (let d = .4; d <= 3.01 && !edge && !wall; d += .2) {
      const x = P.x + Math.sin(yaw) * d, z = P.z + Math.cos(yaw) * d;
      if (L.perch) { const t = topAt(x, z, hy + .8, 1.6); if (t) hy = t.y; else if (topAt(x, z, hy + 3.4, 2.7)) wall = d; else edge = d; } // (up a slope it just walks)
      else if (H.blocked(x, z, y)) wall = d; else { const f = H.floors(x, z).filter((q) => q <= y + STEP); if (Math.max(...f, -99) < y - 1.15) edge = d; else if (H.floors(x, z).some((q) => q > y + STEP && q < y + (H.swimming() ? 4.4 : 2.6))) wall = d; }
    }
    const near = edge || wall; if (!near) return null;
    const down = () => {
      if (near > 2.1) return null;
      for (const da of [0, .3, -.3]) for (let d = near + 1.5; d <= FAR; d += .4) {
        const a = yaw + da, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, c = [];
        const t = perches(x, z, y + .6, DOWN + 1, y - DOWN, y - 1.15); if (t) c.push({ y: t.y, n: t.n, perch: true });
        for (const f of H.floors(x, z)) if (f <= y - 1.15 && f >= y - DOWN) c.push({ y: f });
        const w = H.deep(x, z); if (w != null && w < y - .8 && w > y - DOWN) c.push({ y: w, water: true }); // (a dive)
        c.sort((p, q) => q.y - p.y);
        for (const k of c.slice(0, 2)) { if (!k.perch && !k.water && !stands(x, z, k.y)) continue; if (k.perch && c.some((q) => !q.perch && Math.abs(q.y - k.y) < .3)) continue;
          if (!open(new V3(P.x, y + 1.9, P.z), new V3(x, y + 1.9, z)) || !open(new V3(x, y + 1.9, z), new V3(x, k.y + .6, z))) break; return { x, z, ...k, up: false }; }
      }
      return null;
    };
    const up = () => {
      if (!open(new V3(P.x, y + 2.4, P.z), new V3(P.x, y + 5, P.z))) return null; // (under a roof)
      for (const da of [0, .25, -.25]) for (let d = near + .3; d <= Math.min(FAR, near + 3.6); d += .45) {
        const a = yaw + da, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, c = [];
        for (const f of H.floors(x, z)) if (f > y + STEP + .15 && f <= y + UP) c.push({ y: f });
        const t = perches(x, z, y + UP + 1.5, UP + 1, y + 1.1, y + UP); if (t && !c.some((q) => Math.abs(q.y - t.y) < .3)) c.push({ y: t.y, n: t.n, perch: true });
        c.sort((p, q) => q.y - p.y);
        for (const k of c) { if (!k.perch && !stands(x, z, k.y)) continue; const hy = k.y + 1.3;
          if (!open(new V3(P.x, y + 2.4, P.z), new V3(P.x, hy + 1.5, P.z)) || !open(new V3(P.x, hy, P.z), new V3(x, hy, z)) || !open(new V3(x, k.y + .3, z), new V3(x, k.y + 3, z))) continue; return { x, z, ...k, up: true }; }
      }
      return null;
    };
    return H.swimming() ? up() : edge ? down() || up() : up() || down();
  }
  function show(t) {
    if (!t) { mark?.setEnabled(false); return; }
    const B = H.B;
    if (!mark) {
      mark = new B.TransformNode('leapMark', H.scene); const tex = new B.DynamicTexture('leapMarkTex', 256, H.scene, true), c = tex.getContext();
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 126); for (const [o, a] of [[0, .5], [.45, .16], [.68, .22], [.78, 1], [.84, 1], [.93, .25], [1, 0]]) g.addColorStop(o, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, 256, 256); tex.hasAlpha = true; tex.update();
      const m = new B.StandardMaterial('leapMarkMat', H.scene); m.opacityTexture = tex; m.diffuseColor = m.specularColor = B.Color3.Black(); m.emissiveColor = new B.Color3(1, .8, .32); m.disableLighting = true; m.backFaceCulling = false; m.zOffset = -4; m.fogEnabled = false; m.metadata = { perfKeepLive: true };
      const d = B.MeshBuilder.CreateGround('leapMarkDisc', { width: 3, height: 3 }, H.scene); d.material = m; d.parent = mark; d.position.y = .07;
      const s = B.MeshBuilder.CreateCylinder('leapMarkBeam', { diameter: 2.3, height: 1.5, tessellation: 28, cap: 0 }, H.scene), bt = new B.DynamicTexture('leapBeamTex', { width: 4, height: 64 }, H.scene, false), bc = bt.getContext(), bg = bc.createLinearGradient(0, 0, 0, 64);
      bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(1, 'rgba(255,255,255,.5)'); bc.fillStyle = bg; bc.fillRect(0, 0, 4, 64); bt.hasAlpha = true; bt.update();
      const bm = m.clone('leapBeamMat'); bm.opacityTexture = bt; bm.alphaMode = 1; s.material = bm; s.parent = mark; s.position.y = .8; mark.beam = s;
      // the same circle, faint, through the edge or the Rebel that hides it
      const g2 = d.clone('leapMarkGhost'), gm = m.clone('leapGhostMat'); gm.opacityTexture = tex; gm.alpha = .42; gm.zOffset = 0; g2.material = gm; g2.parent = mark; g2.renderingGroupId = 1;
      for (const q of [d, s, g2]) { q.isPickable = false; q.receiveShadows = false; q.metadata = { camSkip: true }; }
    }
    mark.setEnabled(true); mark.position.set(t.x, t.y, t.z); const k = 1 + Math.sin(performance.now() / 210) * .06; mark.scaling.set(k, 1, k);
    if (t.n) { const up = V3.Up(), q = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(up, t.n, q); mark.rotationQuaternion = q; } else mark.rotationQuaternion = B.Quaternion.Identity();
  }

  // ---- the leap ----
  // when a move's feet are off the ground, read from its hips' height: up through standing height, over the top, back down
  function airOf(name) {
    if (air.has(name)) return air.get(name); const g = H.group(name); if (!g) return null;
    const t = g.targetedAnimations.find((q) => /Hips$/.test(q.target?.name || '') && q.animation.targetProperty === 'position'); let r = null;
    if (t) { const K = t.animation.getKeys(), v = K.map((k) => k.value), ax = ['x', 'y', 'z'].map((a) => Math.max(...v.map((q) => q[a])) - Math.min(...v.map((q) => q[a]))), a = 'xyz'[ax.indexOf(Math.max(...ax))];
      let s = v.map((q) => q[a]); const base = s[0]; let top = 0; s.forEach((q, i) => { if (Math.abs(q - base) > Math.abs(s[top] - base) && Math.sign(q - base) === Math.sign(base || 1)) top = i; });
      const over = (q) => (q - base) * Math.sign(base || 1) > Math.abs(s[top] - base) * .12; let i = top, j = top; while (i > 0 && over(s[i - 1])) i--; while (j < s.length - 1 && over(s[j + 1])) j++;
      if (top > 0) r = { a: (K[i].frame - g.from) / 60, b: (K[j].frame - g.from) / 60 }; }
    if (!r || r.b - r.a < .15) r = { a: (g.to - g.from) / 60 * .3, b: (g.to - g.from) / 60 * .7 };
    air.set(name, r); return r;
  }
  L.go = () => {
    if (L.on) return true; if (!H || !H.free() || !L.aim) return false;
    const t = L.aim, P = H.me().position, y = H.y(), rise = t.y - y, v = Math.sqrt(2 * G * (Math.max(0, rise) + (Math.abs(rise) > 2.5 ? 1.5 : 1))), T = (v + Math.sqrt(Math.max(0, v * v - 2 * G * rise))) / G;
    const big = rise > 1.6 || rise < -2.4, set = (big ? (rise > 0 ? ['front_flip', 'backflip', 'spin_flip_kick'] : ['front_flip', 'spin_flip_kick', 'backflip']) : ['jump_run', 'jump']).filter((n) => H.group(n)), name = set.length ? set[big ? turn++ % set.length : 0] : 'jump', A = airOf(name) || { a: .3, b: .8 };
    H.begin(); L.perch = null; const wind = .2, speed = Math.min(2.4, Math.max(.45, (A.b - A.a) / T));
    L.on = { t: 0, T, v, y, x: P.x, z: P.z, to: t, wind, yaw: Math.atan2(t.x - P.x, t.z - P.z), name };
    H.play(name, { from: Math.max(0, A.a - wind * speed), speed }); show(t); return true;
  };
  // the height of the feet this frame while leaping, else null
  L.frame = (dt) => {
    if (!H) return null; const c = L.on, me = H.me();
    if (!c) {
      const now = performance.now();
      if (now > scanAt) { scanAt = now + 130; let t = null; if (H.free()) { try { t = look(); } catch (e) { t = null; } } L.aim = t; }
      show(L.aim); return null;
    }
    c.t += Math.min(dt, .05); let d = c.yaw - me.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); me.rotation.y += d * (1 - Math.exp(-16 * dt)); show(c.to);
    const f = c.t - c.wind; if (f <= 0) return c.y;
    const k = Math.min(1, f / c.T), kx = c.to.up ? (() => { const q = Math.max(0, (k - .1) / .9); return q * q * (3 - 2 * q); })() : k;
    me.position.x = c.x + (c.to.x - c.x) * kx; me.position.z = c.z + (c.to.z - c.z) * kx;
    if (k >= 1) { L.on = null; L.aim = null; scanAt = performance.now() + 350; show(null); if (c.to.perch) L.perch = { y: c.to.y }; H.land(c.to.y - (c.to.water ? .7 : 0)); return c.to.y - (c.to.water ? .7 : 0); }
    return c.y + c.v * f - G * f * f / 2;
  };
  // on a top the walk doesn't know: its height under the Rebel (null = the walk's own floors count)
  L.floor = (x, z) => {
    if (!H) return null; if (L.on) return H.y(); const p = L.perch; if (!p) return null;
    const f = H.floors(x, z).find((q) => Math.abs(q - p.y) < .35); if (f != null && !H.blocked(x, z, f)) { L.perch = null; return null; }
    const t = topAt(x, z, p.y + 1.2, 2.6); if (!t) { L.perch = null; return null; } p.y = t.y; return t.y;
  };
  // a step on such a top: { x, z, blocked }, or null when the walk's own rules count
  L.step = (a, b) => {
    const p = L.perch; if (!p) return null;
    const can = (x, z) => { const dx = x - a.x, dz = z - a.z, l = Math.hypot(dx, dz); if (l < 1e-6) return true; const nx = x + dx / l * .3, nz = z + dz / l * .3, t = topAt(nx, nz, p.y + 1.1, 2); if (!t || t.n.y < .5) return false; return !ray(new V3(a.x, p.y + 1.3, a.z), new V3(dx / l, 0, dz / l), l + .45); };
    if (can(b.x, b.z)) return { x: b.x, z: b.z, blocked: false }; if (can(b.x, a.z)) return { x: b.x, z: a.z, blocked: true }; if (can(a.x, b.z)) return { x: a.x, z: b.z, blocked: true }; return { x: a.x, z: a.z, blocked: true };
  };
  // how much further down the camera looks (radians): over the edge, while a jump down is offered and through its flight
  let tl = 0; L.tilt = (dt) => { const t = L.on ? L.on.to : L.aim, w = t && !t.up ? Math.min(.42, .22 + (H.y() - t.y) * .03) : 0; tl += (w - tl) * (1 - Math.exp(-3 * Math.min(dt, .1))); return tl < .002 ? 0 : tl; };
  L.reset = () => { L.on = L.perch = L.aim = null; show(null); };
  L.prompt = () => (L.aim && !L.on ? (L.aim.up ? (H.swimming() ? 'Press O to Climb out' : 'Press O to Jump up') : L.aim.water ? 'Press O to Dive in' : 'Press O to Jump down') : null);
  L._test = { look, solids: () => solids().length, airOf, topAt };
})();
