// Deer outside the villages (Dec 26, Miguel: "make sure the deer look realistic like we did with the horses"). Sculpted
// (tools/animals/sculpt-deer.py): assets/animals/deer.bin (deer-lite.bin on phones), one picture + a pale one (Cute & Creepy). HERDS: a village's herds,
// { at [x, z], r, who, tame }: they graze and wander inside r, look up when someone comes near, walk off when they come close and
// run from a runner, never through a wall, a tree or water, and come home once it is quiet. Scenery: nothing to press, not solid.
(() => {
  const MEADOW = ['stag', 'doe', 'doe', 'fawn'];
  const HERDS = { kenshi: [{ at: [13, -99], r: 6, tame: true, who: ['stag', 'doe'] }, { at: [106, -20], r: 17, who: MEADOW }, { at: [-104, 74], r: 14, who: ['doe', 'fawn'] }],
    hub: [{ at: [-39, 90], r: 5, tame: true, who: ['doe', 'fawn'] }, { at: [118, -36], r: 13, who: MEADOW }], samurai: [{ at: [12, -67], r: 6, tame: true, who: ['doe', 'fawn'] }, { at: [-82, -44], r: 12, who: MEADOW }], bushi: [{ at: [-7, -103], r: 6, tame: true, who: ['stag', 'doe'] }, { at: [-82, -12], r: 13, who: MEADOW }], ashigaru: [{ at: [12, -109], r: 6, tame: true, who: ['doe', 'fawn'] }, { at: [-88, -42], r: 13, who: MEADOW }], sohei: [{ at: [12, -98], r: 6, tame: true, who: ['stag', 'doe'] }, { at: [83, -12], r: 13, who: MEADOW }], warrior: [{ at: [-12, -90], r: 6, tame: true, who: ['stag', 'doe'] }, { at: [-82, -12], r: 13, who: MEADOW }], wokou: [{ at: [-30, 24], r: 6, tame: true, who: ['doe', 'fawn'] }, { at: [-36, 75], r: 10, who: MEADOW }], chumpz: [{ at: [45, -12], r: 6, tame: true, who: ['stag', 'doe'] }, { at: [77, 8], r: 12, who: MEADOW }], sherwood: [{ at: [18, 54], r: 12, who: MEADOW }],
    // (the first of a village's herds is the pair by its entrance: used to people)
    // no meadow inside their cliffs and streets: a pair that is used to people (tame), on a small lawn
    ronin: [{ at: [-42, 66], r: 5, tame: true, who: ['stag', 'doe'] }], shogun: [{ at: [54, -18], r: 5, tame: true, who: ['doe', 'fawn'] }], buke: [{ at: [-66, 48], r: 6, tame: true, who: ['stag', 'doe'] }], yamabushi: [{ at: [24, 63], r: 6, tame: true, who: ['doe', 'fawn'] }],
    'cute-creepy': [{ at: [48, -18], r: 5, tame: true, who: ['pale'] }], 'saints-la': [{ at: [132, 159], r: 9, who: MEADOW }] };
  // size, tint (the picture's), pace
  const KIND = { stag: [1.12, [.7, .72, .76]], doe: [1, [.84, .88, .95]], fawn: [.62, [.95, .98, 1.02]], pale: [1.14, [.95, .97, 1], 1] };
  const BONES = [['body', -1, [0, 0, 0]], ['neck', 0, [0, -.78, 1.612]], ['neck2', 1, [0, -1.001, 1.95]], ['head', 2, [0, -1.144, 2.223]], ['tail', 0, [0, .819, 1.781]], ['fl', 0, [-.276, -.611, 1.3]], ['flk', 5, [-.276, -.645, .689]], ['flh', 6, [-.33, -.697, .182]], ['fr', 0, [.244, -.611, 1.3]], ['frk', 8, [.244, -.627, .689]], ['frh', 9, [.273, -.642, .182]], ['hl', 0, [-.221, .416, 1.417]], ['hlk', 11, [-.221, .715, .78]], ['hlh', 12, [-.309, .564, .182]], ['hr', 0, [.221, .468, 1.417]], ['hrk', 14, [.226, .803, .78]], ['hrh', 15, [.265, .824, .182]]];
  const AT = {}, REL = {}; for (const [n, q, c] of BONES) { AT[n] = c; REL[n] = q < 0 ? c : c.map((v, k) => v - BONES[q][2][k]); }
  const VD = window.VillageDeer = { all: [], HERDS, start }; let H, B, scene;
  const ease = (x, p, q) => { const u = Math.min(1, Math.max(0, (x - p) / (q - p))); return u * u * (3 - 2 * u); }, turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  async function mesh() {
    const r = await fetch(`assets/animals/deer${H.lite ? '-lite' : ''}.bin`); if (!r.ok) throw new Error('deer ' + r.status); const buf = await r.arrayBuffer(), d = new DataView(buf), n = d.getUint32(4, true), ni = d.getUint32(8, true); let o = 12;
    const take = (T, c) => { const a = new T(buf, o, c); o += Math.ceil(a.byteLength / 4) * 4; return a; }, P = take(Int16Array, n * 3), U = take(Uint16Array, n * 2), J = take(Uint8Array, n * 4), W = take(Uint8Array, n * 4), N = take(Int8Array, n * 3), I = take(Uint16Array, ni), v = new B.VertexData(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) { pos[i] = P[i] / 32767 * 4; pos[i + 1] = P[i + 2] / 32767 * 4; pos[i + 2] = P[i + 1] / 32767 * 4; nor[i] = N[i] / 127; nor[i + 1] = N[i + 2] / 127; nor[i + 2] = N[i + 1] / 127; }
    v.positions = pos; v.normals = nor; v.uvs = Float32Array.from(U, q => q / 65535); v.matricesIndices = Float32Array.from(J); v.matricesWeights = Float32Array.from(W, q => q / 255); v.indices = I; const m = new B.Mesh('deerSource', scene); v.applyToMesh(m); m.setEnabled(false); m.isPickable = false; return m;
  }
  const mats = {}, tex = f => { const x = new B.Texture('assets/animals/' + f + '.jpg', scene, false, true); x.anisotropicFilteringLevel = 4; return x; }; let coat = null, bump = null;
  function material(kind) {
    if (mats[kind]) return mats[kind]; const m = mats[kind] = new B.StandardMaterial('deer_' + kind, scene); m.diffuseTexture = KIND[kind][2] ? tex('deer-pale') : coat ||= tex('deer'); if (!H.lite) m.bumpTexture = bump ||= tex('deer-normal');
    m.diffuseColor = new B.Color3(...KIND[kind][1]); m.specularColor = new B.Color3(.05, .045, .04); m.specularPower = 18; m.metadata = { perfKeepLive: true }; m.emissiveColor = KIND[kind][2] ? new B.Color3(.26, .3, .4) : new B.Color3(.085, .08, .075); return m;
  }
  // a stag's antlers: a beam that sweeps back, out and up, with three tines, on each side of the head
  function antlers(head, name) {
    const P = [], I = [], tube = (pts, r0, r1) => { const K = 6, base = P.length / 3; pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], t = B.Vector3.FromArray(q).subtract(B.Vector3.FromArray(o)).normalize(), a = B.Vector3.Cross(t, Math.abs(t.y) < .9 ? B.Axis.Y : B.Axis.X).normalize(), b = B.Vector3.Cross(t, a), r = r0 + (r1 - r0) * i / (pts.length - 1); for (let k = 0; k < K; k++) { const c = Math.cos(k / K * 6.2832) * r, s = Math.sin(k / K * 6.2832) * r; P.push(p[0] + a.x * c + b.x * s, p[1] + a.y * c + b.y * s, p[2] + a.z * c + b.z * s); } });
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < K; k++) { const a = base + i * K + k, b = base + i * K + (k + 1) % K; I.push(a, b, a + K, b, b + K, a + K); } };
    for (const s of [-1, 1]) { const m = l => l.map(([x, y, z]) => [x * s, y, z]); tube(m([[.075, .19, -.08], [.12, .32, -.02], [.23, .5, .07], [.33, .7, .1], [.36, .9, .04], [.31, 1.08, -.05]]), .034, .012); tube(m([[.095, .25, -.055], [.12, .33, -.2], [.12, .45, -.3]]), .024, .007); tube(m([[.25, .54, .08], [.32, .62, -.06], [.33, .74, -.13]]), .021, .006); tube(m([[.35, .8, .075], [.43, .9, .14], [.45, 1.02, .15]]), .019, .006); }
    const v = new B.VertexData(), N = []; v.positions = P; v.indices = I; B.VertexData.ComputeNormals(P, I, N); v.normals = N; const a = new B.Mesh(name, scene); v.applyToMesh(a); let m = scene.getMaterialByName('deer_antler'); if (!m) { m = new B.StandardMaterial('deer_antler', scene); m.diffuseColor = new B.Color3(.5, .4, .3); m.specularColor = new B.Color3(.08, .07, .06); m.backFaceCulling = false; m.metadata = { perfKeepLive: true }; } a.material = m; a.parent = head; a.scaling.setAll(.84); a.position.y = .03; a.isPickable = false; a.metadata = { camSkip: true }; return a;
  }
  function deer(src, kind, herd, i) {
    const root = new B.TransformNode('deer_' + VD.all.length, scene), N = {}, k = KIND[kind][0], nodes = BONES.map(([n, q]) => { const o = N[n] = new B.TransformNode(root.name + '_' + n, scene), j = REL[n]; o.parent = q < 0 ? root : N[BONES[q][0]]; o.position.set(j[0], j[2], j[1]); return o; });
    const m = new B.Mesh(root.name + '_coat', scene), sk = new B.Skeleton(root.name + '_sk', root.name + '_sk', scene); src.geometry.applyToMesh(m); BONES.forEach(([n, q], b) => { const j = REL[n]; new B.Bone(n, sk, q < 0 ? null : sk.bones[q], B.Matrix.Translation(j[0], j[2], j[1])).linkTransformNode(nodes[b]); });
    m.skeleton = sk; m.numBoneInfluencers = 4; m.material = material(kind); m.parent = root; m.isPickable = false; m.metadata = { camSkip: true, visualOnly: true }; m.receiveShadows = false; m.buildBoundingInfo(new B.Vector3(-.8, 0, -2.2), new B.Vector3(.8, 3.4, 1.4)); root.scaling.setAll(k); H.shade?.(root, 1.5, 3);
    if (kind === 'stag' || kind === 'pale') antlers(N.head, root.name + '_antlers'); if (kind === 'fawn') N.head.scaling.setAll(1.14);
    const a = i * 2.4 + herd.at[0], d = { root, N, kind, k, herd, ph: i * 1.9 + herd.at[1], g: i, v: 0, z: 1, look: 0, st: 'graze', until: 0, want: 0, yaw: a, sk }; const p = spot(herd, 1) || herd.at; root.position.set(p[0], H.ground(p[0], p[1]), p[1]); root.rotation.y = a; if (!H.grass(p[0], p[1])) { d.st = 'alert'; d.z = 0; } VD.all.push(d); return d;
  }
  const free = (x, z) => H.free(x, z), clear = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / .9); for (let i = 1; i <= n; i++) if (!free(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false; return true; };
  function spot(h, k, from) { for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * h.r * k, x = h.at[0] + Math.cos(a) * r, z = h.at[1] + Math.sin(a) * r; if (!free(x, z) || VD.all.some(d => Math.hypot(d.root.position.x - x, d.root.position.z - z) < 2.6)) continue; if (!from || clear(from.x, from.z, x, z)) return [x, z]; } return null; }
  function away(d, me) { // the best clear way: away from the player, a little toward home
    const p = d.root.position, b = Math.atan2(p.x - me.x, p.z - me.z), hd = Math.atan2(d.herd.at[0] - p.x, d.herd.at[1] - p.z), far = Math.hypot(d.herd.at[0] - p.x, d.herd.at[1] - p.z); let best = null;
    for (let i = 0; i < 15; i++) { const a = b + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .22; for (const L of [22, 14, 7, 3.5]) { const x = p.x + Math.sin(a) * L, z = p.z + Math.cos(a) * L; if (!clear(p.x, p.z, x, z)) continue; const s = L - Math.abs(turnTo(b, a)) * 5 - Math.abs(turnTo(hd, a)) * Math.min(1, far / 30) * 6; if (!best || s > best[0]) best = [s, x, z]; break; } }
    return best && [best[1], best[2]];
  }
  function think(d, now, me, mv) {
    const p = d.root.position, dist = me ? Math.hypot(me.x - p.x, me.z - p.z) : 1e9, tame = d.herd.tame, scare = tame ? (mv > 6 ? 4 : 1.9) : mv > 6 ? 17 : 9.5; d.dist = dist;
    if (dist < scare && (d.st !== 'flee' || now > d.until)) { const t = away(d, me); if (t) { d.st = 'flee'; d.to = t; d.want = tame ? (mv > 6 || dist < 1.4 ? 4.8 : 1.4) : mv > 6 || dist < 5 ? 9.8 : 4.8; d.until = now + .9; return; } }
    if (d.st === 'flee' || d.st === 'walk') { if (Math.hypot(d.to[0] - p.x, d.to[1] - p.z) > 1) return; d.st = 'alert'; d.want = 0; d.until = now + 2.5 + Math.random() * 3; return; }
    if (dist < scare + (tame ? 3.5 : 7)) { d.st = 'alert'; d.want = 0; d.until = now + 2 + Math.random() * 2; return; }
    if (now < d.until) return;
    if ((d.st === 'graze' || !H.grass(p.x, p.z)) && Math.random() < .55 || Math.hypot(d.herd.at[0] - p.x, d.herd.at[1] - p.z) > d.herd.r * 1.15) { const t = spot(d.herd, 1, p); if (t) { d.st = 'walk'; d.to = t; d.want = .95 + Math.random() * .2; return; } }
    d.st = d.st === 'graze' && Math.random() < .5 || !H.grass(p.x, p.z) ? 'alert' : 'graze'; d.until = now + (d.st === 'graze' ? 7 + Math.random() * 9 : 2 + Math.random() * 3);
  }
  function move(d, dt, now, me) {
    const p = d.root.position; d.v += (d.want - d.v) * Math.min(1, dt * (d.want > 4 ? 5 : d.want > d.v ? 3 : 4)); if (d.want === 0 && d.v < .05) d.v = 0;
    if (d.v && d.to) {
      const h = Math.atan2(d.to[0] - p.x, d.to[1] - p.z) + Math.PI, w = turnTo(d.yaw, h), rate = d.st === 'flee' ? 7.5 : 2.2; d.yaw += Math.max(-rate * dt, Math.min(rate * dt, w)); const s = d.v * dt * (Math.abs(w) > 1.2 ? .4 : 1), x = p.x - Math.sin(d.yaw) * s, z = p.z - Math.cos(d.yaw) * s;
      if (free(x, z) || !free(p.x, p.z)) { p.x = x; p.z = z; d.go = s; d.stuck = 0; } else { d.go = 0; if ((d.stuck = (d.stuck || 0) + dt) > .4) { d.st = 'alert'; d.want = 0; d.until = now + 1; d.stuck = 0; } }
    } else d.go = 0;
    const y = H.ground(p.x, p.z), f = H.ground(p.x - Math.sin(d.yaw) * .7, p.z - Math.cos(d.yaw) * .7), b = H.ground(p.x + Math.sin(d.yaw) * .7, p.z + Math.cos(d.yaw) * .7); p.y += (y - p.y) * Math.min(1, dt * 10); d.slope = (d.slope || 0) + (Math.atan2(f - b, 1.4) - (d.slope || 0)) * Math.min(1, dt * 5); d.root.rotation.set(d.slope * .8, d.yaw, 0);
    const seen = me && d.st !== 'graze' && d.v < 2 ? Math.max(-1.1, Math.min(1.1, d.dist < 24 ? turnTo(d.yaw + Math.PI, Math.atan2(me.x - p.x, me.z - p.z)) : .5 * Math.sin(now * .35 + d.ph))) : 0; d.look += (seen - d.look) * Math.min(1, dt * 3);
  }
  // four beats at a walk, bounding at a run; every hoof stays where it stands while the body passes over it (as the horses do)
  function pose(d, dt, t) {
    const N = d.N, v = d.v / d.k, A = Math.min(1, v / .7), R = ease(v, 2.6, 4.6), mix = (w, g) => w + (g - w) * R; d.z += ((d.st === 'graze' && !d.v ? 1 : 0) - d.z) * Math.min(1, dt * (d.st === 'graze' ? 1.4 : 3.4)); const z = ease(d.z, 0, 1), nib = z * (.05 * Math.sin(t * 2.6 + d.ph) * Math.max(0, Math.sin(t * .5 + d.ph)));
    const len = mix(.85 + .28 * v, 2.7 + .3 * v), on = mix(.6, .2), r = len * on / 2, up = mix(.13, .4); d.g += (d.go || 0) / d.k / len * Math.PI * 2; const pitch = R * .1 * Math.sin(d.g + .6) - .1 * z, by = -A * mix(.06, .12) + A * (.012 * Math.sin(d.g * 2) + R * .2 * Math.max(0, Math.sin(d.g + 2))) - .07 * z; N.body.position.y = by; N.body.rotation.x = pitch;
    for (const [l, w, ga] of [['hl', 0, 0], ['fl', 1.57, 3.2], ['hr', 3.14, .5], ['fr', 4.71, 3.75]]) {
      const q = (d.g + mix(w, ga)) / 6.28319, u = q - Math.floor(q), f = l[0] === 'f', h = AT[l], K = REL[l + 'k'], F = REL[l + 'h'], b = AT[l + 'h'], l1 = Math.hypot(K[1], K[2]), l2 = Math.hypot(F[1], F[2]), e = Math.max(0, (u - on) / (1 - on)), S = Math.min(1, v / .3);
      const go = u < on ? r - 2 * r * u / on : -r + 2 * r * (e - .13 * Math.sin(6.28319 * e)), fx = go * S - (b[1] - h[1]) + (f ? .1 * z * (l === 'fl' ? 1 : -.7) : 0), dn = h[2] - b[2] + by - h[1] * pitch - (u < on ? 0 : S * up * (f ? 1 : .85) * Math.sin(Math.PI * e) ** 1.3);
      const D = Math.min(Math.hypot(fx, dn), l1 + l2 - .003), al = Math.atan2(fx, dn), be = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))), t1 = al + (f ? be : -be), t2 = Math.atan2(D * Math.sin(al) - l1 * Math.sin(t1), D * Math.cos(al) - l1 * Math.cos(t1)), up1 = t1 - Math.atan2(-K[1], -K[2]) - pitch, sh = t2 - Math.atan2(-F[1], -F[2]);
      N[l].rotation.x = up1; N[l + 'k'].rotation.x = sh - pitch - up1; N[l + 'h'].rotation.x = -sh - (u < on ? 0 : S * mix(.7, 1.1) * Math.sin(Math.PI * Math.min(1, e * 1.15)));
    }
    const br = .02 * (1 - z) * Math.sin(t * .9 + d.ph), nod = A * .05 * Math.sin(d.g * 2 + .8); N.neck.rotation.x = -1.24 * z - .3 * R + br + nod + nib; N.neck2.rotation.x = -.98 * z - .15 * R + nod * .5; N.head.rotation.x = 1.2 * z + .38 * R - nod + nib * 2;
    for (const n of ['neck2', 'head']) { const j = REL[n], q = 1 + .2 * z; N[n].position.set(j[0] * q, j[2] * q, j[1] * q); }
    N.neck.rotation.y = d.look * .3; N.neck2.rotation.y = d.look * .3; N.head.rotation.y = d.look * .4 * (1 - z) + z * .1 * Math.sin(t * .6 + d.ph); const fl = Math.max(0, Math.sin(t * .8 + d.ph * 3) - .75) * 4; N.tail.rotation.z = fl * .5 * Math.sin(t * 16); N.tail.rotation.x = -.06 * A - .9 * R;
  }
  function start(host) {
    const L = HERDS[host.village]; if (!L || VD.on) return; VD.on = true; H = host; B = window.BABYLON; scene = host.scene;
    mesh().then(src => { for (const h of H.lite ? L.slice(0, 2) : L) h.who.slice(0, H.lite ? 2 : 9).forEach((w, i) => deer(src, w, h, i)); }).catch(e => console.warn('[deer]', e));
    let last = performance.now() / 1000, at = 0, lp = null, mv = 0; const far = H.lite ? 75 : 115;
    scene.onBeforeRenderObservable.add(() => {
      const t = performance.now() / 1000, dt = Math.min(.1, t - last); last = t; if (!VD.all.length) return; const me = H.me(), out = !H.hidden(), eye = scene.activeCamera?.globalPosition;
      if (me && lp && dt > 0) { const q = Math.hypot(me.x - lp.x, me.z - lp.z) / dt; mv += ((q < 30 ? q : 0) - mv) * Math.min(1, dt * 5); } lp = me && { x: me.x, z: me.z }; const tick = t > at; if (tick) at = t + .25;
      for (const d of VD.all) { const p = d.root.position, on = out && !!eye && Math.hypot(eye.x - p.x, eye.z - p.z) < far; if (d.root.isEnabled(false) !== on) d.root.setEnabled(on); if (!on) continue; if (tick) think(d, t, me, mv); move(d, dt, t, me); pose(d, dt, t); }
    });
  }
})();
