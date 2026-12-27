// Cats and koi for every village (Dec 24, Miguel: the first cats "look like a rock lol"). Sculpted (tools/animals/
// sculpt-animal.py): assets/animals/cat.bin / koi.bin (the -lite ones on phones) and one picture each with four coats.
//  - one draw for all the cats of a village and one for all its koi (thin instances); the shader bends the swimming koi and
//    lets the sleeping cats breathe. CATS / KOI = the coats' order in the picture.
//  - koi: in every pond, canal and moat the terrain has (recipe.village.pools and the stream's pond).
//  - cats: the Hub's by hand (HUB_CATS), elsewhere on roofs and beside a well or a stall, always the same places. A cat on
//    the ground is solid (VillageAnimals.blocks, asked by villagePointBlocked).
(() => {
  const CATS = ['ginger', 'black', 'grey', 'calico'], KOI = ['kohaku', 'sanke', 'ogon', 'showa'], files = {}, VA = { cats: [], koi: [], CATS, KOI };
  let H = null, V3, scene;
  // [coat, x, z, yaw, on a roof]
  const HUB_CATS = [['ginger', 76.2, 8.6, .4, 1], ['black', 87.4, -8.8, 2.1, 1], ['grey', 101.8, 8.4, 4, 1], ['calico', -90.5, 17.5, 1.2, 1], ['black', -133.5, 31.4, 3.3, 1], ['grey', -14, -60, 5.2, 0], ['ginger', 61, 9.5, 2.9, 0], ['calico', 24, 63, .8, 0]];
  // three coats for the roofs, two for the ground (the light ones: a black cat curled up on the stones reads as a rock)
  const COATS = { '': ['ginger', 'black', 'grey', 'calico', 'ginger'], 'cute-creepy': ['black', 'black', 'grey', 'grey', 'calico'], ronin: ['black', 'grey', 'black', 'calico', 'grey'], chumpz: ['ginger', 'grey', 'black', 'calico', 'ginger'], 'saints-la': ['grey', 'black', 'ginger', 'ginger', 'calico'] };
  const rng = s => () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
  const load = kind => files[kind] ||= fetch(`assets/animals/${kind}${H.lite ? '-lite' : ''}.bin`).then(r => { if (!r.ok) throw new Error(kind + ' ' + r.status); return r.arrayBuffer(); }).then(b => {
    const d = new DataView(b), n = d.getUint32(4, true), k = d.getUint32(8, true), pad = q => (q + 3) & ~3; let o = 12;
    const P = Float32Array.from(new Int16Array(b, o, n * 3), v => v / 32767); o = pad(o + n * 6); const U = Float32Array.from(new Uint16Array(b, o, n * 2), v => v / 65535); o += n * 4;
    const N = Float32Array.from(new Int8Array(b, o, n * 3), v => v / 127); o = pad(o + n * 3); return { P, U, N, I: Uint16Array.from(new Uint16Array(b, o, k)) }; });
  const mats = {};
  function material(kind) {
    if (mats[kind]) return mats[kind]; const m = mats[kind] = new BABYLON.CustomMaterial('animal_' + kind, scene), koi = kind === 'koi', t = () => (performance.now() / 1000) % 3600;
    m.diffuseTexture = new BABYLON.Texture(`assets/animals/${kind}.jpg`, scene); m.diffuseTexture.anisotropicFilteringLevel = 4; m.emissiveColor.set(.1, .1, .1); m.metadata = { perfKeepLive: true }; m.maxSimultaneousLights = 4;
    if (koi) { m.specularColor.set(.35, .35, .35); m.specularPower = 60; m.diffuseColor.set(.86, .97, .96); m.forceDepthWrite = true; } else m.specularColor.set(.02, .02, .02);
    m.AddUniform('uTime', 'float', 0); m.AddAttribute('aAnim'); m.Vertex_Definitions('attribute vec4 aAnim;'); // aAnim: phase, pace, the coat's corner of the picture
    m.Vertex_Before_PositionUpdated((koi ? 'float kS = .5 - positionUpdated.z; positionUpdated.x += sin(uTime * aAnim.y + aAnim.x - kS * 4.4) * (.014 + .13 * kS * kS);'
      : 'positionUpdated.y *= 1. + .028 * sin(uTime * aAnim.y + aAnim.x) * smoothstep(.08, .3, positionUpdated.y);') + ' uvUpdated = (uvUpdated + aAnim.zw) * .5;');
    m.onBindObservable.add(() => m.getEffect()?.setFloat('uTime', t())); scene.onBeforeRenderObservable.add(() => { if (m._newUniformInstances) m._newUniformInstances['float-uTime'] = t(); });
    return m;
  }
  // one mesh for n animals: M = their matrices, coats = numbers in the picture's order
  function herd(kind, F, coats, name) {
    const m = new BABYLON.Mesh(name, scene), vd = new BABYLON.VertexData(), n = coats.length, M = new Float32Array(n * 16), A = new Float32Array(n * 4); vd.positions = F.P; vd.normals = F.N; vd.uvs = F.U; vd.indices = F.I; vd.applyToMesh(m);
    m.material = material(kind); m.isPickable = false; m.metadata = { visualOnly: true, camSkip: true }; coats.forEach((c, i) => { BABYLON.Matrix.IdentityReadOnly.copyToArray(M, i * 16); A.set([i * 2.4, kind === 'koi' ? 4.6 + (i % 4) * .7 : 1.25 + (i % 3) * .15, c % 2, c >> 1], i * 4); });
    m.thinInstanceSetBuffer('matrix', M, 16, false); m.thinInstanceRegisterAttribute('aAnim', 4); m.thinInstanceSetBuffer('aAnim', A, 4, false);
    if (kind === 'koi') { m.visibility = .95; m.alphaIndex = 11; } // seen through the water: drawn after it, a little faint
    return { m, M, A };
  }
  // a single animal under a node (the Koi Feeding game, the Kenshi garden room)
  VA.one = async (kind, coat, parent, phase = 0) => { const F = await load(kind), h = herd(kind, F, [coat], 'animal_one_' + kind); h.A[0] = phase; h.m.thinInstanceBufferUpdated('aAnim'); if (parent?.isDisposed?.()) { h.m.dispose(); return null; } h.m.parent = parent; return h.m; };

  // ── the koi ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  function waters() {
    const NT = H.terrain, W = [], ring = (c, a, b, y) => ({ y, area: Math.PI * (b * b - a * a), mid: k => [c[0] + Math.cos(k) * (a + b) / 2, c[1] + Math.sin(k) * (a + b) / 2], edge: (x, z) => { const r = Math.hypot(x - c[0], z - c[1]) || 1, u = b - r < r - a ? -1 : 1; return [Math.min(b - r, r - a), u * (x - c[0]) / r, u * (z - c[1]) / r]; } });
    const disc = (x0, z0, r0, y) => ({ y, area: Math.PI * r0 * r0, mid: k => [x0 + Math.cos(k) * r0 * .5, z0 + Math.sin(k) * r0 * .5], edge: (x, z) => { const r = Math.hypot(x - x0, z - z0) || 1; return [r0 - r, (x0 - x) / r, (z0 - z) / r]; } });
    for (const p of [...(NT?.recipe?.village?.pools || []), ...(H.village === 'samurai' ? [{ r: [-25, -97.6, 25, -94.4], y: .64 }] : H.village === 'shogun' ? [{ r: [-37.6, -72.2, -26.4, -66], y: .36 }] : [])]) { // (and the avenue's koi stream, a kit piece)
      if (p.ring) W.push(p.hole ? ring(p.c, p.ring[0] + .4, p.ring[1] - .4, p.y) : ring(p.c, p.ring[0], p.ring[1], p.y)); else if (p.c) W.push(disc(p.c[0], p.c[1], p.c[2] - .8, p.y));
      else { const [x0, z0, x1, z1] = p.r; W.push({ y: p.y, area: (x1 - x0) * (z1 - z0), mid: k => [(x0 + x1) / 2 + Math.cos(k) * (x1 - x0) * .35, (z0 + z1) / 2 + Math.sin(k) * (z1 - z0) * .2], edge: (x, z) => [[x - x0, 1, 0], [x1 - x, -1, 0], [z - z0, 0, 1], [z1 - z, 0, -1]].reduce((a, b) => b[0] < a[0] ? b : a) }); }
    }
    const w = NT?.water, pond = w?.pond; if (pond) { const y = w.pts?.at?.(-1)?.w; if (Number.isFinite(y)) W.push(disc(pond.x, pond.z, pond.r * .62, y)); }
    return W;
  }
  async function startKoi() {
    const W = waters(); if (!W.length) return; const F = await load('koi'), all = W.reduce((s, w) => s + w.area, 0), max = H.lite ? 12 : 24, R = rng(91), fish = [];
    for (const w of W) { const n = Math.max(H.lite ? 3 : 5, Math.round(Math.min(w.area / 18, max * w.area / all))); for (let i = 0; i < n; i++) { const k = i * 6.283 / n + R() * .3, [x, z] = w.mid(k); fish.push({ w, x, z, h: R() * 6.283, v: .45 + R() * .5, s: 1.05 + R() * .55, t: R() * 9, dy: .16 + (i % 3) * .07, turn: 0 }); } }
    const h = herd('koi', F, fish.map((_, i) => [0, 1, 2, 0, 3][i % 5]), 'villageKoi'), X = new BABYLON.Matrix(), q = new BABYLON.Quaternion(), sc = new V3(), p = new V3(); VA.koi = fish; VA.koiMesh = h.m;
    const swim = dt => { fish.forEach((f, i) => {
      f.t += dt; const [d, nx, nz] = f.w.edge(f.x, f.z), want = Math.sin(f.t * .37 + i) * .5 + Math.sin(f.t * .91 + i * 2) * .3; let turn = want;
      if (d < 1.7) { let a = Math.atan2(nx, nz) - f.h; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 1.2) turn = Math.sign(a) * (d < .7 ? 2.6 : 1.4); }
      f.turn += (turn - f.turn) * Math.min(1, dt * 3); f.h += f.turn * dt; const go = f.v * dt; f.x += Math.sin(f.h) * go; f.z += Math.cos(f.h) * go; if (d < .3) { f.x += nx * dt * .6; f.z += nz * dt * .6; }
      BABYLON.Quaternion.RotationYawPitchRollToRef(f.h, 0, 0, q); sc.setAll(f.s); p.set(f.x, f.w.y - f.dy * f.s - .06, f.z); BABYLON.Matrix.ComposeToRef(sc, q, p, X); X.copyToArray(h.M, i * 16); }); h.m.thinInstanceBufferUpdated('matrix'); };
    swim(.01); h.m.thinInstanceRefreshBoundingInfo(false); h.m.freezeWorldMatrix(); const box = h.m.getBoundingInfo().boundingBox, c = box.centerWorld.clone(), far = box.extendSizeWorld.length() + (H.lite ? 45 : 90);
    h.m.alwaysSelectAsActiveMesh = true; scene.onBeforeRenderObservable.add(() => { const me = H.me(), on = !H.hidden() && !H.fed() && (!me || Math.hypot(me.x - c.x, me.z - c.z) < far && fish.some(f => Math.hypot(me.x - f.x, me.z - f.z) < (H.lite ? 45 : 90))); if (h.m.isEnabled(false) !== on) h.m.setEnabled(on); if (on) swim(Math.min(.05, scene.getEngine().getDeltaTime() / 1000)); });
  }

  // ── the cats ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  const ray = () => new BABYLON.Ray(new V3(), new V3(0, -1, 0), 60);
  function top(ms, x, z, from) { const r = ray(); r.origin.set(x, from, z); const h = scene.pickWithRay(r, m => ms.has(m)); if (!h?.hit) return null; const n = h.getNormal(true); if (!n) return null; if (n.y < 0) n.scaleInPlace(-1); return { y: h.pickedPoint.y, n }; }
  // the piece's own meshes seen from above (its walls and roof)
  const meshesOf = root => new Set(root.getChildMeshes(false).filter(m => m.isEnabled() && (m.sourceMesh || m).getTotalVertices() > 0 && !/glow|leav|bloss|petal|banner|noren|smoke/i.test(m.name + (m.material?.name || ''))));
  function roofSpot(root, R) {
    const ms = meshesOf(root), g = H.ground(root.position.x, root.position.z), s = Math.abs(root.scaling.x) || 1; if (!ms.size) return null;
    for (let i = 0; i < 26; i++) { const a = R() * 6.283, r = (1 + R() * 3.6) * s, x = root.position.x + Math.cos(a) * r, z = root.position.z + Math.sin(a) * r, h = top(ms, x, z, g + 45); if (!h || h.y < g + 2.6 || h.y > g + 11 || h.n.y < .74) continue;
      if ([[.42, 0], [-.42, 0], [0, .42], [0, -.42]].every(([dx, dz]) => { const q = top(ms, x + dx, z + dz, g + 45); return q && Math.abs(q.y - (h.y - (h.n.x * dx + h.n.z * dz) / h.n.y)) < .13; })) return { x, z, y: h.y, n: h.n }; }
    return null;
  }
  function groundSpot(x0, z0, r0, R, ms = null) { // ms: the piece it lies beside (never under its roof or inside)
    for (let i = 0; i < 40; i++) { const a = R() * 6.283, r = r0 + R() * (1 + i * .12), x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, y = H.ground(x, z); if (!Number.isFinite(y) || !H.free(x, z) || (ms && [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]].some(([dx, dz]) => top(ms, x + dx, z + dz, y + 25)))) continue;
      if ([[.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([dx, dz]) => Math.abs(H.ground(x + dx, z + dz) - y) < .06)) return { x, z, y, low: true }; }
    return null;
  }
  async function startCats() {
    const F = await load('cat'), R = rng([...H.village].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)), L = [], add = (coat, s, yaw) => s && L.push({ coat: CATS.indexOf(coat), yaw, s: .92 + R() * .16, ...s }), later = () => new Promise(f => setTimeout(f, 30));
    if (H.village === 'hub') { const ms = new Set(scene.meshes.filter(m => m.isEnabled() && /hub_street|hub_hall|hub_stable|hub_flat|roof/i.test(m.name + (m.material?.name || ''))));
      for (const [c, x, z, a, roof] of HUB_CATS) { if (roof) { const h = top(ms, x, z, 30); add(c, h && { x, z, ...h }, a); } else add(c, groundSpot(x, z, 0, R), a); await later(); }
    } else {
      const P = H.placed(), C = COATS[H.village] || COATS[''], roofs = P.filter(n => /house|hut|shack|cottage|stall|library|market|storehouse|forge/.test(n.metadata.type) && !/great_dojo|rail|warehouse/.test(n.metadata.type)), lows = P.filter(n => /well|stall|market|bench|forge|cottage/.test(n.metadata.type)), pick = A => A.splice(Math.floor(R() * A.length), 1)[0]; let k = 0;
      for (let i = 0; i < (H.lite ? 5 : 8) && k < (H.lite ? 2 : 3) && roofs.length; i++) { const s = roofSpot(pick(roofs), R); if (s && L.every(q => Math.hypot(q.x - s.x, q.z - s.z) > 14)) add(C[k++], s, R() * 6.283); await later(); }
      for (let i = 0, g = 0; i < 6 && g < 2 && lows.length; i++) { const n = pick(lows), s = groundSpot(n.position.x, n.position.z, 2.4, R, meshesOf(n)); if (s && L.every(q => Math.hypot(q.x - s.x, q.z - s.z) > 9)) { add(C[3 + g], s, R() * 6.283); g++; } await later(); }
    }
    if (!L.length) return; const h = herd('cat', F, L.map(c => c.coat), 'villageCats'), X = new BABYLON.Matrix(), q = new BABYLON.Quaternion(), t = new BABYLON.Quaternion();
    L.forEach((c, i) => { BABYLON.Quaternion.RotationYawPitchRollToRef(c.yaw, 0, 0, q); if (c.n) { BABYLON.Quaternion.FromUnitVectorsToRef(V3.Up(), c.n.normalize(), t); t.multiplyToRef(q, q); } BABYLON.Matrix.ComposeToRef(new V3(c.s, c.s, c.s), q, new V3(c.x, c.y - .015, c.z), X); X.copyToArray(h.M, i * 16); });
    h.m.thinInstanceBufferUpdated('matrix'); h.m.thinInstanceRefreshBoundingInfo(false); h.m.freezeWorldMatrix(); h.m.alwaysSelectAsActiveMesh = true; VA.cats = L; VA.catMesh = h.m;
    scene.onBeforeRenderObservable.add(() => { const me = H.me(), on = !H.hidden() && (!me || L.some(c => Math.hypot(me.x - c.x, me.z - c.z) < (H.lite ? 55 : 110))); if (h.m.isEnabled(false) !== on) h.m.setEnabled(on); });
  }
  // a cat asleep on the ground is walked round; whoever stands on one already may step off
  VA.blocks = (x, z, pad = 0, from = null) => VA.cats.some(c => { if (!c.low) return false; const r = .5 * c.s + .42 + pad, d = Math.hypot(x - c.x, z - c.z); return d < r && !(from && Math.hypot(from.x - c.x, from.z - c.z) < r - .02 && d >= Math.hypot(from.x - c.x, from.z - c.z)); });
  // host: scene, village, lite, terrain, me(), hidden(), fed() (the feeding game has the pond), ground(x, z), free(x, z), placed()
  VA.start = host => { H = host; scene = H.scene; V3 = BABYLON.Vector3; const go = (f, ms) => setTimeout(() => f().catch(e => console.warn('[animals]', e)), ms); go(startKoi, 500); go(startCats, 1800); };
  VA.init = host => { H ||= host; scene ||= host.scene; V3 ||= BABYLON.Vector3; };
  window.VillageAnimals = VA;
})();
