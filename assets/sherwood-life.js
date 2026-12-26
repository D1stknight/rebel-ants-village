// A Sherwood Rebel lives in Universe as it does in the little forest of its NFT (Dec 25, Miguel: "everything that happens in the
// NFT window should happen here also"; the Colony's lib/world3d.js): it gets hungry (the same record: colony.rebelants.io/api/care,
// so a sugar cube given here counts there), has moods and says so, tires of being poked, and sleeps: in the leaf tent, whose two
// leaf doors unroll and close, or late at night where it was left, under a leaf that drifts down. Two nudges wake it, grumpy.
// Its eyes are painted on and cannot close: that is why sleep is always covered. Only for a player who came as a Sherwood Rebel.
(function () {
  const COLONY = 'https://colony.rebelants.io', S = { on: null, care: null, careAt: 0, say: 0, murmur: 14, grumpy: 0, annoyed: 0, taps: [], input: 0, talk: [0, 0], leaf: null, doors: null, dk: 0, snore: 0, buf: [], feeding: false, cube: null };
  let H = null, B = null, el = null, pill = null, home = null, obs = null;
  const now = () => performance.now() / 1000, pick = a => a[Math.floor(Math.random() * a.length)], ease = u => u * u * (3 - 2 * u), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const HRS = { full: 2, peckish: 13, hungry: 32, sulking: 60 };
  const belly = () => { const c = S.care; if (!c) return 1; return c.state === 'sulking' ? 0 : Math.max(0, Math.min(1, 1 - ((typeof c.hours === 'number' ? c.hours : HRS[c.state] || 0) + (now() - S.careAt) / 3600) / 48)); };
  const night = () => { const h = H.hour(); return h >= 22 || h < 6; }, asleep = () => S.on && S.on.phase !== 'wake';

  // ---- what it says: a line over its head, its mouth moving about as long as the words take
  function say(text, sec = 3.4) {
    if (!el) return; el.textContent = text; el.classList.add('on'); S.say = now() + sec;
    const n = (String(text).match(/[\p{L}\p{N}]/gu) || []).length; S.talk = n > 1 ? [now(), now() + Math.min(sec, .45 + n * .06)] : [0, 0];
  }
  const okay = kind => {   // may it do that now? (as in the NFT: asleep, just woken, sulking, or poked too often)
    const t = now(); S.input = t;
    if (S.on) { nudge(); return false; }
    if (t < S.annoyed) { say('🙄 Give me a minute.'); return false; }
    if (t < S.grumpy && /clap|laugh|dance|cheer/.test(kind)) { say(pick(['😒 Not now. I just woke up.', '😒 Too early for that.'])); return false; }
    if (S.care?.state === 'sulking') { say(pick(['😤 Not in the mood.', '😤 Feed me first. 🍬'])); return false; }
    S.taps = S.taps.filter(x => t - x < 8); S.taps.push(t);
    if (S.taps.length > 6) { S.taps = []; S.annoyed = t + 10; say('🙄 Okay, enough. Give me a minute.', 4); return false; }
    return true;
  };

  // ---- hunger: the Colony's own record of this Rebel
  function setCare(c) { if (!c || !c.ok) return; S.care = c; S.careAt = now(); drawPill(); }
  const readCare = () => fetch(`${COLONY}/api/care?ant=${H.ant}`, { cache: 'no-store' }).then(r => r.json()).then(setCare).catch(() => {});
  function drawPill() {
    const c = S.care; if (!pill || !c) return; const b = belly(), bar = pill.querySelector('b'), hue = b > .83 ? 150 : b > .58 ? 60 + (b - .58) / .25 * 90 : b > .3 ? 25 + (b - .3) / .28 * 35 : b / .3 * 25;
    bar.style.width = Math.max(4, b * 100) + '%'; bar.style.backgroundColor = `hsl(${hue.toFixed(0)},100%,${b > .83 ? 62 : 56}%)`; pill.classList.toggle('low', b < .3);
    pill.querySelector('em').textContent = !c.canFeed ? 'Full for now' : S.sugar === 0 ? 'Find or buy sugar' : 'Give a sugar cube'; pill.querySelector('u').textContent = S.sugar == null ? '' : S.sugar; home.classList.toggle('show', pill.classList.contains('show') && homesick()); pill.title = c.feeds ? `Fed ${c.feeds} ${c.feeds === 1 ? 'time' : 'times'}${c.streak > 1 ? ` · ${c.streak} day streak` : ''}` : 'Not fed yet. Be the first.'; pill.setAttribute('aria-label', `${Math.round(b * 100)} percent full. ${pill.querySelector('em').textContent}`);
  }
  async function feed() {
    if (S.feeding || !S.care) return; S.input = now(); if (!S.care.canFeed) { say("😊 I'm full, thank you!"); return; }
    if (S.sugar === 0) { say(pick(["🍬 The pocket's empty! Look for the floating cubes.", '🍬 No sugar left. A shopkeeper might sell us one?']), 4.5); return; }
    S.feeding = true; const was = S.care.state; let c = null;
    if (S.sugar > 0) { const r = await jar({ action: 'eat', ant: H.ant }); c = r?.care || null; }
    else try { c = await (await fetch(`${COLONY}/api/care`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ant: H.ant }) })).json(); } catch (e) {}
    S.feeding = false; if (!c || !c.ok) { say('…the cube rolled away. Try again?', 4); return; }
    setCare(c); if (!c.fed) { say("😊 I'm full, thank you!"); return; }
    cube(); setTimeout(() => { munch(); say(asleep() ? '😴 …mmh… sugar…' : was === 'sulking' ? '😌 Finally. Thank you.' : pick(['😋 Yum! Thank you!', '😋 Sugar! My favourite!', '💚 Thank you!']), 4.2); if (!S.on) H.happy(); }, 700);
  }
  function cube() {
    const s = H.scene, m = B.MeshBuilder.CreateBox('sherCube', { size: .2 }, s), k = m.material = new B.StandardMaterial('sherCube', s); k.diffuseColor = new B.Color3(1, 1, 1); k.emissiveColor = new B.Color3(.5, .52, .56); m.isPickable = false; m.metadata = { camSkip: true };
    const t0 = now(), o = s.onBeforeRenderObservable.add(() => { const u = (now() - t0) / .7, p = head(); if (u >= 1) { s.onBeforeRenderObservable.remove(o); k.dispose(); m.dispose(); return; } m.position.set(p.x, p.y + 2.4 * (1 - u * u), p.z); m.rotation.set(u * 5, u * 4, 0); });
  }

  // ---- its sugar: a pocket kept on the player's account (api/sherwood-sugar), filled by the cubes that float in every village
  // (assets/sugar-spots.json: open ground anyone can walk to; six of a village's 24 a day) and by the shopkeepers, for Rebel Points
  const jar = async b => { try { const r = await fetch('/api/sherwood-sugar', b ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : { credentials: 'same-origin', cache: 'no-store' }), d = await r.json(); if (d?.ok) { S.sugar = d.sugar; S.max = d.max; S.price = d.price; S.found = d.found || []; drawPill(); } return d; } catch (e) { return null; } };
  const homesick = () => !H.wild() && !!S.care && (S.care.state === 'sulking' || belly() < .42);
  const today = () => { let a = 2166136261; for (const c of H.village + new Date().toISOString().slice(0, 10)) a = Math.imul(a ^ c.charCodeAt(0), 16777619); const l = [...Array(24).keys()]; for (let i = 23; i > 0; i--) { a = Math.imul(a ^ (a >>> 15), 2246822519) + i | 0; const j = (a >>> 0) % (i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, 6); };
  async function scatter() {
    let all = null; try { all = (await (await fetch('assets/sugar-spots.json')).json())[H.village]; } catch (e) {} if (!all || S.sugar == null) return;
    const s = H.scene, box = B.MeshBuilder.CreateBox('sherSugar', { size: .44 }, s), ring = B.MeshBuilder.CreateTorus('sherSugarRing', { diameter: 1.25, thickness: .045, tessellation: 28 }, s), m = new B.StandardMaterial('sherSugar', s), g = new B.StandardMaterial('sherSugarRing', s);
    m.diffuseColor = new B.Color3(1, 1, 1); m.emissiveColor = new B.Color3(.55, .56, .6); m.specularColor = new B.Color3(.6, .6, .6); g.disableLighting = true; g.emissiveColor = new B.Color3(1, .82, .36); box.material = m; ring.material = g;
    for (const q of [box, ring]) { q.isVisible = false; q.isPickable = false; q.metadata = { camSkip: true, _perfNeverFreeze: true }; }
    S.cubes = today().filter(i => !S.found.includes(H.village + ':' + i)).map(i => { const [x, z] = all[i], y = H.ground(x, z), c = box.createInstance('sherSugar_' + i), r = ring.createInstance('sherSugarRing_' + i); for (const q of [c, r]) { q.isPickable = false; q.metadata = { camSkip: true, _perfNeverFreeze: true }; q.position.set(x, y + 1.35, z); } return { i, x, y, z, c, r, ph: i * 1.7 }; });
  }
  function sugarFrame() {
    if (!S.cubes?.length) return; const t = now(), p = H.me().position, show = H.outdoors(); 
    for (const q of S.cubes) {
      const d = Math.hypot(p.x - q.x, p.z - q.z), on = show && d < 90 && !q.gone; if (q.c.isEnabled() !== on) { q.c.setEnabled(on); q.r.setEnabled(on); } if (!on) continue;
      if (q.take) { const u = Math.min(1, (t - q.take) / .45), h = head(); q.c.position.set(q.x + (h.x - q.x) * u, q.y + 1.35 + (h.y - q.y - 1.35) * u + Math.sin(u * Math.PI) * .7, q.z + (h.z - q.z) * u); q.c.scaling.setAll(1 - u * .6); q.r.scaling.setAll(1 + u * 1.5); if (u >= 1) q.gone = true; continue; }
      q.c.position.y = q.r.position.y = q.y + 1.35 + Math.sin(t * 1.6 + q.ph) * .14; q.c.rotation.set(.5, t * 1.1 + q.ph, .35); q.r.rotation.set(Math.sin(t * .9 + q.ph) * .25, 0, Math.cos(t * .8 + q.ph) * .25);
      if (d < 1.9 && Math.abs(p.y - q.y) < 2.4 && !S.taking && t > (S.fullT || 0) && !S.on && H.free()) grab(q);
    }
  }
  async function grab(q) {
    if (S.sugar >= (S.max || 12)) { S.fullT = now() + 12; say(`🍬 My pocket is full. ${S.sugar} cubes!`); return; }
    S.taking = true; const d = await jar({ action: 'find', village: H.village, spot: q.i }); S.taking = false;
    if (!d?.ok) { S.fullT = now() + 6; return; } q.take = now(); chime(); if (d.got) say(pick(['🍬 Sugar!', '🍬 Ooh! Mine!', '🍬 Into the pocket.', `🍬 That makes ${d.sugar}!`]), 2.6);
  }
  const SELLS = /^(hub-shop-|hub-town-corwin$|chumpz-(bartender|barnacle)$|saints-shopkeeper$|cc-mochi$|sher-tavernkeep$|[a-z]+-town-(?!(kid|maple|rowan|berry|taro|hana|kenta|pip)$))/;
  async function buy() {   // the same purchase id until the shop has answered for sure: never paid twice
    const KEY = 'rebelAntsSugarBuy:v1'; let id = null; try { id = localStorage.getItem(KEY); } catch (e) {}
    if (!id) { id = 'c' + Array.from(crypto.getRandomValues(new Uint8Array(12)), v => v.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(KEY, id); } catch (e) {} }
    const d = await jar({ action: 'buy', id }); if (d && (d.ok || (d.code !== 'retry' && d.code !== 'signin'))) try { localStorage.removeItem(KEY); } catch (e) {}
    if (d?.ok && d.got) { chime(); H.paid(d.balance); return `Here you go, one sugar cube! That makes ${d.sugar} in your pocket.`; }
    if (d?.code === 'full') return `Your little one's pocket is full: ${d.sugar} cubes. Feed them first!`;
    return d?.error || 'The till is stuck. Try again: you are never charged twice.';
  }
  function chime() { const c = ctx(); if (!c || !(vol() > 0)) return; [1046, 1318, 1568].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .07; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.11 * vol(), t + .012); g.gain.exponentialRampToValueAtTime(.0004, t + .42); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .45); }); }

  // ---- sounds: the NFT's own snore recordings, from the Colony's site
  const ctx = () => H.audio(), vol = () => H.level();
  function loadSnores() { if (S.asked) return; S.asked = true; const c = ctx(); if (!c) return; for (let i = 1; i <= 6; i++) fetch(`${COLONY}/lib/snd/snore${i}.mp3?v=3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).then(b => S.buf.push(b)).catch(() => {}); }
  function snore() { const c = ctx(); if (!c || !S.buf.length || !(vol() > 0)) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = pick(S.buf); g.gain.value = (.5 + Math.random() * .12) * vol(); s.connect(g); g.connect(c.destination); s.start(); }
  function munch() { const c = ctx(); if (!c || !(vol() > 0)) return; for (let i = 0; i < 4; i++) { const n = c.createBuffer(1, c.sampleRate * .07, c.sampleRate), d = n.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 2); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 900; g.gain.value = .22 * vol(); s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + i * .16); } }

  // ---- where its joints are drawn
  const at = b => { const r = H.ride(); r.body.computeWorldMatrix(true); return B.Vector3.TransformCoordinates(B.Vector3.Zero(), b.getFinalMatrix().multiply(r.body.getWorldMatrix())); };
  const bone = re => H.ride().skeleton.bones.find(b => re.test(b.name));
  const head = () => { const h = S.head || (S.head = bone(/(^|[:_])Head$/)), p = at(h), q = S.top || (S.top = bone(/HeadTop_End$/)); return q ? B.Vector3.Lerp(p, at(q), .5) : p; };

  // ---- the tent (kit sher_leaf_tent: its mouth to its own -z) and its two leaf doors: rolled up under the ridge by day; when the
  // Rebel sleeps inside they unroll from both sides and meet in the middle (the NFT's doorShape, in its own measures, set to this size)
  const DH = 2.05, DW = 1.15, NU = 10, NL = 40, SC = [3.2 / DW, 4.42 / DH, 2.1];
  function tent() { if (S.tent && !S.tent.isDisposed()) return S.tent; return S.tent = H.find('sher_leaf_tent'); }
  const inTent = (x, y, z) => B.Vector3.TransformCoordinates(new B.Vector3(x, y, z), tent().getWorldMatrix());
  function makeDoors() {
    const s = H.scene, T = tent(); if (S.doors || !T) return; const mat = new B.StandardMaterial('sherDoor_leaves', s); mat.diffuseTexture = H.leafTexture(); mat.specularColor = new B.Color3(.05, .06, .04); mat.backFaceCulling = false; mat.twoSidedLighting = true;
    const hold = new B.TransformNode('sherTentDoors', s); hold.parent = T; hold.position.set(0, 0, -3.42); hold.rotation.y = Math.PI; hold.scaling.set(...SC); hold.metadata = {};
    S.doors = [-1, 1].map(sg => {
      const n = (NU + 1) * (NL + 1), P = new Float32Array(n * 3), U = [], I = [];
      for (let j = 0; j <= NL; j++) for (let i = 0; i <= NU; i++) { U.push(sg < 0 ? i / NU / 2 : 1 - i / NU / 2, 1 - j / NL); if (j < NL && i < NU) { const a = j * (NU + 1) + i; I.push(a, a + 1, a + NU + 2, a, a + NU + 2, a + NU + 1); } }
      const m = new B.Mesh('sherTentDoor_leaves', s), d = new B.VertexData(); d.positions = P; d.normals = new Float32Array(n * 3); d.uvs = U; d.indices = I; d.applyToMesh(m, true); m.parent = hold; m.material = mat; m.isPickable = false; m.metadata = { camSkip: true, _perfNeverFreeze: true, perfKeepLive: true, sg, P, I }; m.alwaysSelectAsActiveMesh = false; return m;
    });
    shapeDoors(0);
  }
  function shapeDoors(k) {   // 0 rolled up, 1 closed
    for (const m of S.doors) {
      const { sg, P, I } = m.metadata, z0 = sg > 0 ? .012 : 0, hem = .015, rb = .07, Lv = DH - hem - rb, La = Math.PI / 2 * rb, L = Lv + La + .05, lu = k * L; let o = 0;
      const path = q => q <= Lv ? [DH - q, z0] : q <= Lv + La ? [hem + rb - Math.sin((q - Lv) / rb) * rb, z0 + rb - Math.cos((q - Lv) / rb) * rb] : [hem, z0 + rb + (q - Lv - La)];
      for (let j = 0; j <= NL; j++) for (let i = 0; i <= NU; i++) {
        const u = i / NU, l = j / NL * L; let y, z;   // u: 0 at the side pole, 1 at the middle; l: down the cloth from the ridge
        if (l <= lu) [y, z] = path(l); else { const p = path(lu), a = (lu - Lv) / rb, r = .045 + .03 * (1 - k), th = (l - lu) / r, dz = lu <= Lv ? 0 : lu <= Lv + La ? Math.sin(a) : 1, dy = lu <= Lv ? -1 : lu <= Lv + La ? -Math.cos(a) : 0, ny = lu <= Lv ? 0 : lu <= Lv + La ? Math.sin(a) : 1, nz = lu <= Lv ? 1 : lu <= Lv + La ? Math.cos(a) : 0; y = p[0] + ny * r * (1 - Math.cos(th)) + dy * r * Math.sin(th); z = p[1] + nz * r * (1 - Math.cos(th)) + dz * r * Math.sin(th); }
        y = Math.min(DH, Math.max(.012, y)); const hw = DW * (1 - Math.min(1, y / DH)) + .05; P[o++] = sg * ((1 - u) * hw - u * .03); P[o++] = y; P[o++] = z;
      }
      const N = m.metadata.N || (m.metadata.N = new Float32Array(P.length)); B.VertexData.ComputeNormals(P, I, N); m.updateVerticesData('position', P); m.updateVerticesData('normal', N); m.refreshBoundingInfo();
    }
  }

  // ---- the leaf that drifts down over a sleeper out in the open
  // where every point of its body is drawn now (hat, antennae and all)
  function bodyPoints(each) {
    const r = H.ride(), v = new B.Vector3(), o = new B.Vector3(), w = new B.Vector3(), M = new B.Matrix(); r.skeleton.prepare(true);
    for (const m of r.bodies) {
      const P = m.getVerticesData('position'), I = m.getVerticesData('matricesIndices'), W = m.getVerticesData('matricesWeights'); if (!P || !I || !W) continue;
      const T = r.skeleton.getTransformMatrices(m), Q = m.computeWorldMatrix(true), n = P.length / 3, st = Math.max(1, Math.floor(n / 30000));
      for (let i = 0; i < n; i += st) {
        v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); o.set(0, 0, 0); let ws = 0;
        for (let k = 0; k < 4; k++) { const x = W[i * 4 + k]; if (!x) continue; B.Matrix.FromArrayToRef(T, I[i * 4 + k] * 16, M); B.Vector3.TransformCoordinatesToRef(v, M, w); o.addInPlace(w.scaleInPlace(x)); ws += x; }
        if (ws) { o.scaleInPlace(1 / ws); B.Vector3.TransformCoordinatesToRef(o, Q, w); each(w.x, w.y, w.z); }
      }
    }
  }
  const leafWide = v => Math.pow(Math.sin(Math.PI * Math.pow(Math.max(.0001, 1 - v), .8)), .45);   // the leaf's outline, stem (v 1) to tip
  // Shaped on the body it lands on, as the NFT's is, but over all of it: the body seen from above is a field of heights, the leaf is let
  // down on it like wet cloth (never steeper than SLOPE), and it is as big as it takes for its edge to reach the ground all round.
  function makeLeaf() {
    const me = H.me(), s = H.scene, h = head(), hip = at(bone(/(^|[:_])Hips$/)), floor = me._terrainY ?? me.position.y, dx = h.x - hip.x, dz = h.z - hip.z, yaw = Math.hypot(dx, dz) < .05 ? me.rotation.y : Math.atan2(dx, dz), c = Math.cos(yaw), n = Math.sin(yaw);
    const CELL = .05, SLOPE = 1.7, pts = []; let x0 = 1e3, x1 = -1e3, z0 = 1e3, z1 = -1e3, high = 0;
    bodyPoints((x, y, z) => { const a = x - me.position.x, b = z - me.position.z, X = a * c - b * n, Z = a * n + b * c, Y = y - floor; pts.push(X, Y, Z); x0 = Math.min(x0, X); x1 = Math.max(x1, X); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); high = Math.max(high, Y); });
    if (!pts.length) return;
    const pad = high / SLOPE + .3; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad; const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, get = (F, x, z) => x < 0 || x >= nx || z < 0 || z >= nz ? 0 : F[z * nx + x];
    let C = new Float32Array(nx * nz);
    for (let i = 0; i < pts.length; i += 3) { const ix = Math.round((pts[i] - x0) / CELL), iz = Math.round((pts[i + 2] - z0) / CELL); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = (iz + b) * nx + ix + a; if (pts[i + 1] > C[k]) C[k] = pts[i + 1]; } }
    const hard = C.slice(), d1 = SLOPE * CELL, d2 = d1 * 1.4142;
    for (let t = 0; t < 2; t++) { for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) C[z * nx + x] = Math.max(C[z * nx + x], get(C, x - 1, z) - d1, get(C, x, z - 1) - d1, get(C, x - 1, z - 1) - d2, get(C, x + 1, z - 1) - d2); for (let z = nz - 1; z >= 0; z--) for (let x = nx - 1; x >= 0; x--) C[z * nx + x] = Math.max(C[z * nx + x], get(C, x + 1, z) - d1, get(C, x, z + 1) - d1, get(C, x + 1, z + 1) - d2, get(C, x - 1, z + 1) - d2); }
    for (let t = 0; t < 3; t++) { const F = C.slice(); for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) { const k = z * nx + x; C[k] = Math.max(hard[k], (F[k] * 2 + F[k - 1] + F[k + 1] + F[k - nx] + F[k + nx]) / 6); } }
    // the smallest leaf whose outline goes round everything that stands off the ground
    const up = []; let ux0 = 1e3, ux1 = -1e3, uz0 = 1e3, uz1 = -1e3; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) if (C[z * nx + x] > .05) { const X = x0 + x * CELL, Z = z0 + z * CELL; up.push(X, Z); ux0 = Math.min(ux0, X); ux1 = Math.max(ux1, X); uz0 = Math.min(uz0, Z); uz1 = Math.max(uz1, Z); }
    const mx = (ux0 + ux1) / 2, mz = (uz0 + uz1) / 2, half = (uz1 - uz0) / 2; let best = null;
    for (let g = 1.04; g < 1.7; g += .06) for (let o = -.1; o < .11; o += .05) { const Z = half * g, zc = mz + o * half; let X = 0; for (let i = 0; i < up.length; i += 2) { const v = (up[i + 1] - zc + Z) / (2 * Z); X = v <= .004 || v >= .996 ? 1e3 : Math.max(X, Math.abs(up[i] - mx) / leafWide(v)); if (X > 50) break; } if (X < 50 && (!best || X * Z < best.X * best.Z)) best = { X, Z, zc }; }
    if (!best) return; const X = best.X * 1.02, Z = best.Z, zc = best.zc, nu = 40, nv = 60, P = [], U = [], I = [], flat = [], lie = [], us = [], vs = []; let top = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, v = j / nv, x = u * leafWide(v) * X, z = (v * 2 - 1) * Z, fx = Math.max(0, Math.min(nx - 1.001, (x + mx - x0) / CELL)), fz = Math.max(0, Math.min(nz - 1.001, (z + zc - z0) / CELL)), a = Math.floor(fx), b = Math.floor(fz), p = fx - a, q = fz - b, k = b * nx + a;
      const y = (C[k] * (1 - p) + C[k + 1] * p) * (1 - q) + (C[k + nx] * (1 - p) + C[k + nx + 1] * p) * q, rib = .02 * (1 - Math.min(1, Math.abs(u) * 9)), wx = me.position.x + (x + mx) * c + (z + zc) * n, wz = me.position.z - (x + mx) * n + (z + zc) * c, gr = Math.max(-.3, Math.min(.3, H.ground(wx, wz) - floor));   // (uneven ground: its edge follows it)
      lie.push(Math.max(y + .055, gr + .03) + rib); top = Math.max(top, y); flat.push(X * (.12 * u * u - .06 * Math.cos(v * 3.1)) + rib); us.push(u); vs.push(v); P.push(x, 0, z); U.push(i / nu, v); if (j < nv && i < nu) { const e = j * (nu + 1) + i; I.push(e, e + 1, e + nu + 2, e, e + nu + 2, e + nu + 1); }
    }
    for (let i = 0; i < flat.length; i++) flat[i] += top + .1;
    const m = new B.Mesh('sherSleepLeaf', s), d = new B.VertexData(), N = new Array(P.length).fill(0); Object.assign(d, { positions: P, normals: N, uvs: U, indices: I }); d.applyToMesh(m, true); const k = m.material = new B.StandardMaterial('sherSleepLeaf', s); k.diffuseTexture = H.leafTexture(); k.specularColor = new B.Color3(.05, .06, .04); k.backFaceCulling = false; k.twoSidedLighting = true;
    m.isPickable = false; m.metadata = { camSkip: true, _perfNeverFreeze: true }; m.rotationQuaternion = null; m.alwaysSelectAsActiveMesh = true;
    return S.leaf = { m, P, N, I, flat, lie, us, vs, sm: -1, size: [X, Z, top], x: me.position.x + mx * c + zc * n, y: floor, z: me.position.z - mx * n + zc * c, yaw, t0: now(), seed: Math.random() * 6 };
  }
  // flat and soft in the air, its edges lagging behind each swing; it clings to the body as it lands
  function shapeLeaf(L, sm, ph, e) {
    if (L.sm === 1) return; const a = .16 * L.size[0] * e; for (let i = 0; i < L.us.length; i++) { const u = L.us[i], v = L.vs[i]; L.P[i * 3 + 1] = L.flat[i] + (L.lie[i] - L.flat[i]) * sm + (a ? a * (u * u * Math.sin(ph) + .7 * u * Math.cos(ph) * (1.2 - v) + .3 * Math.sin(v * 7 - ph * 3.1) * (.35 + Math.abs(u))) : 0); }
    B.VertexData.ComputeNormals(L.P, L.I, L.N); L.m.updateVerticesData('position', L.P); L.m.updateVerticesData('normal', L.N); L.sm = sm;
  }
  function leafFrame() {
    const L = S.leaf; if (!L) return; if (L.off) { const u = (now() - L.off) / .7; if (u >= 1) { L.m.material.dispose(); L.m.dispose(); S.leaf = null; return; } L.m.position.set(L.x + u * 3, L.y + u * 2.4, L.z + u * 1.4); L.m.rotation.set(u * 2, L.yaw, u * 3); return; }
    const u = Math.min(1, (now() - L.t0) / 4.6), e = 1 - Math.min(1, u / .8), q = Math.max(0, Math.min(1, (u - .74) / .26)), ph = u * 9.9 + L.seed, sw = Math.sin(ph) * e, c = Math.cos(L.yaw), n = Math.sin(L.yaw);
    shapeLeaf(L, u >= 1 ? 1 : ease(q), ph, e);
    L.m.position.set(L.x + sw * 1.2 * c, L.y + e * e * .7 + e * 4.4 + .008 * (1 + Math.sin(now() * 1.3)) * (1 - e), L.z - sw * 1.2 * n); L.m.rotation.set(Math.sin(ph * .5 + 1) * e * .28, L.yaw + e * .5 * Math.sin(ph * .31), -Math.cos(ph) * e * .5 - sw * .2);
  }

  // ---- to bed and up again
  const free = () => H.ride() && H.free() && !S.on && H.has('sleep');
  const byTent = () => { const T = tent(); if (!T || !H.me()) return false; const p = B.Vector3.TransformCoordinates(H.me().position, T.getWorldMatrix().clone().invert()); return Math.abs(p.x) < 3.2 && p.z > -6.4 && p.z < 1.5; };
  function lie(o, blend) {   // o: the bed (x, z, yaw, how high) or null: right where it stands
    S.on = Object.assign(S.on || {}, { phase: 'lie', t: now(), pokes: 0, poked: -9 }); H.play('sleep', true, 1, blend); loadSnores();
    if (o) Object.assign(S.on, o); S.snore = now() + (S.on.tent ? 5.2 : 6.4);
  }
  // into bed (Miguel: "he skated into the tent instead of walking in and laying down"): on foot to the bed, a turn to the door,
  // down onto its edge, legs up, back onto the pillow; the same the other way in the morning, then out on foot. z = along the
  // tent, r = how high he is raised (the bed is .5 high, a seat on its edge lower)
  const EDGE = -1.05, PILLOW = 1.95, HEAD_BACK = 1.2;
  function bedSteps(steps, end) { const o = S.on, p = B.Vector3.TransformCoordinates(new B.Vector3(o.x, 0, o.z), tent().getWorldMatrix().clone().invert()); Object.assign(o, { phase: 'bed', q: steps, k: 0, lz: p.z, lr: H.ride().raise || 0, qt: 0, end }); }
  function bedFrame(o, r, t) {
    const q = o.q[o.k]; if (!o.qt) { o.qt = t; o.z0 = o.lz; o.r0 = o.lr; o.y0 = o.yaw; q.d = q.go() || q.d; }
    const u = Math.min(1, (t - o.qt) / q.d), e = ease(u); o.lz = o.z0 + (q.z - o.z0) * e; o.lr = o.r0 + (q.r - o.r0) * e; o.yaw = o.y0 + wrap(o.out - o.y0) * e; r.raise = o.lr; const p = inTent(0, 0, o.lz); o.x = p.x; o.z = p.z;
    if (u >= 1) { o.qt = 0; if (++o.k >= o.q.length) o.end(o); }
  }
  function intoBed() {
    bedSteps([{ z: EDGE - .6, r: 0, d: .8, foot: true, go: () => H.walk() }, { z: EDGE + .05, r: .2, d: 1.7, go: () => H.play('stand_to_sit', false, 1.3) }, { z: .25, r: .5, d: .85, go: () => { H.play('wake', true, 1, .045); } }],
      o => { o.from = o.yaw; o.lie0 = o.lz; lie(null, .04); });
  }
  function outOfBed() {
    bedSteps([{ z: EDGE + .05, r: .2, d: .8, go: () => { H.play('sit_idle', true, 1, .05); } }, { z: EDGE - .6, r: 0, d: 1.5, go: () => H.play('stand_to_sit', false, -1.45) }],
      o => { const f = inTent(0, 0, -5); Object.assign(o, { phase: 'walk', path: [[o.x, o.z], [f.x, f.z], [f.x, f.z]], leg: 0, d: 0, wt: 0, done: true }); H.idle(); H.walk(); });
  }
  function toTent() {
    if (!free()) return false; const T = tent(), me = H.me(); makeDoors(); loadSnores(); H.stop();
    const f = inTent(0, 0, -5), i = inTent(0, 0, EDGE - .6), out = Math.atan2(f.x - i.x, f.z - i.z);
    S.on = { tent: true, phase: 'walk', t: now(), x: me.position.x, z: me.position.z, yaw: me.rotation.y, out, high: .5, path: [[me.position.x, me.position.z], [f.x, f.z], [i.x, i.z]], leg: 0 }; H.walk(); H.camera(out, .3); return true;
  }
  function here() { if (!free()) return false; const me = H.me(); H.stop(); S.on = { tent: false, x: me.position.x, z: me.position.z, yaw: me.rotation.y, high: 0 }; lie(); return true; }
  function nudge() {   // the first one is ignored, the second wakes it
    const o = S.on, t = now(); if (!o || o.phase === 'wake') return; if (o.phase === 'walk') { S.on = null; H.idle(); return; }
    if (o.phase !== 'lie') return; if (t - o.t < 1.2 || t - o.poked < 1.1) return; if (!o.pokes) { o.pokes = 1; o.poked = t; say('💤 …five more minutes…', 3); return; }
    wake(false);
  }
  function wake(morning) {
    const o = S.on, t = now(); if (!o || o.phase !== 'lie') return; o.phase = 'wake'; o.t = t; if (S.leaf) S.leaf.off = t; o.len = H.play('wake', false) || .8; S.murmur = t + 8;
    if (morning) say(pick(['☀️ *yaaawn* Morning!', '☀️ Mmm… is it morning already?', '☀️ *stretch* Good morning!']), 4); else { S.grumpy = t + 24; say("😤 Okay, okay. I'm up.", 3.6); }
  }
  function frame() {
    if (S.turn && !S.on && H?.me()) { const u = now() - S.turn; if (u > .9 || !H.idleNow()) S.turn = 0; else H.me().rotation.y += wrap(H.towardCamera() - H.me().rotation.y) * .14; }   // (it turns round to tell you)
    const o = S.on, me = H?.me(), r = H?.ride(); if (!me || !r) return; const t = now(); H.unhold?.(false);
    // the doors: down 1.3 s after it lies in the tent, up again as it wakes
    if (S.doors) { const want = o && o.tent && o.phase === 'lie' && t - o.t > 1.3, dt = Math.min(.1, t - (S.ft || t)), k = Math.max(0, Math.min(1, S.dk + dt * (want ? 1 / 3.6 : -1 / .8))); if (k !== S.dk) { S.dk = k; shapeDoors(k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); } }
    S.ft = t; leafFrame(); sugarFrame();
    if (!o) { if (r.raise) r.raise = 0; return; }
    if (!H.still()) { S.on = null; r.raise = 0; if (S.leaf) S.leaf.off = t; return; }   // (a room, a game, the walk left)
    if (o.phase === 'walk') {
      const a = o.path[o.leg], b = o.path[o.leg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01; o.d = (o.d || 0) + Math.min(.1, t - (o.wt || t)) * 3.1; o.wt = t; const u = Math.min(1, o.d / L);
      o.x = a[0] + (b[0] - a[0]) * u; o.z = a[1] + (b[1] - a[1]) * u; if (L > .2) o.yaw += wrap(Math.atan2(b[0] - a[0], b[1] - a[1]) - o.yaw) * .2; r.raise = 0;
      if (u >= 1) { o.leg++; o.d = 0; if (o.done) { S.on = null; H.idle(); return; } if (o.leg >= o.path.length - 1) intoBed(); }
    } else if (o.phase === 'bed') { bedFrame(o, r, t);
    } else if (o.phase === 'lie') {
      const u = ease(Math.min(1, (t - o.t) / .9));
      if (o.tent) {   // turned to the door, its head on the pillow (measured from its own joints once it lies)
        o.yaw = o.from + wrap(o.out - o.from) * u; r.raise = o.high; if (!o.set) { const p = inTent(0, 0, o.lie0 + (PILLOW - HEAD_BACK - o.lie0) * u); o.x = p.x; o.z = p.z; }
        if (u >= 1 && !o.set) { const f = [Math.sin(o.out), Math.cos(o.out)], h = head(), dh = (h.x - me.position.x) * f[0] + (h.z - me.position.z) * f[1], p = inTent(0, 0, PILLOW); o.set = [o.x, o.z, p.x - f[0] * dh, p.z - f[1] * dh, t]; }
        if (o.set) { const q = ease(Math.min(1, (t - o.set[4]) / .8)); o.x = o.set[0] + (o.set[2] - o.set[0]) * q; o.z = o.set[1] + (o.set[3] - o.set[1]) * q; }
      } else if (t - o.t > 1.8 && !S.leaf) makeLeaf();
      if (t > S.snore) { S.snore = t + 3.6 + Math.random() * .4; snore(); }
      if (!o.tent && o.auto && !night()) wake(true);
    } else if (t - o.t > o.len) { if (o.tent) outOfBed(); else { S.on = null; r.raise = 0; H.idle(); return; } }
    H.stop(); me.position.x = o.x; me.position.z = o.z; me.rotation.y = o.yaw;
  }

  // ---- the moods: what it murmurs by itself (the NFT's lines)
  function murmur() {
    const t = now(), st = S.care?.state, b = belly(), w = H.weather(); let gap = 50, x = null;
    if (t >= S.grumpy && homesick()) { gap = st === 'sulking' ? 15 : 22; if (H.idleNow()) S.turn = t; x = pick(st === 'sulking' ? ["😤 I want to go home. NOW.", "😤 I'm not taking one more step for you. …Okay, a small one.", '😭 I miss my tent.', '😤 Sherwood has sugar. Just saying.', '🏠 Home. Home. Home. Home.'] : ["🥺 Can we go home? I'm hungry.", '🏠 I miss my campfire…', '🍬 I smell sugar somewhere around here…', "🥺 My tummy says it's time to go home.", '🛍️ That shopkeeper looks like they have sugar…']); }
    else if (t < S.grumpy) { gap = 10; x = pick(['😒 I was dreaming…', '🥱 *yawn*', '😒 So sleepy…']); }
    else if (st === 'sulking') { gap = 16; x = pick(['😤 Hmph.', '😤 You forgot about me.', '🍬 …', "😤 I'm not talking to you."]); }
    else if (st === 'hungry' && b < .22) { gap = 14; x = pick(["😠 I said I'm HUNGRY.", '😠 Hello?! Sugar. Now.', '😠 Look at that bar. LOOK at it.', '🫃 *grrrrowl*', '😠 One cube. Is that so hard?', "😤 I'm this close to sulking."]); }
    else if (st === 'hungry' && b < .42) { gap = 20; x = pick(["😟 I'm really hungry now.", '🍬 Please? Just one cube.', '🫃 *grrowl* …that was my tummy.', "😟 The bar's going red, you know.", "🍬 I can't think about anything but sugar."]); }
    else if (st === 'hungry') { gap = 26; x = pick(["🍬 I'm hungry…", '🍬 Got a sugar cube?', 'My tummy is rumbling…', '🍬 Is that bar getting low?']); }
    else if (H.byFire()) { gap = 13; S.tale = (S.tale || 0) + 1; x = ['They say the Sheriff counts his gold twice every night.', 'I once followed a firefly all the way to the old well.', 'The owl on the great oak knows every secret in Sherwood.', 'When it snows, the whole colony sleeps closer to the fire.', 'Someone left a sugar cube on my stump this morning. Was it you?', '🔥 Throw another log on?'][S.tale % 6]; }
    else if (/rain|storm/.test(w)) { gap = 18; x = pick(['💧 Drip. Drip. Drip.', '☔ Who ordered this weather?', "🌧️ I'm wet all the way through.", "☔ Rebels don't rust… I hope.", "🌧️ The Sheriff's rain, I bet.", '💧 My antennae are dripping.', '💦 Squelch, squelch.', '☔ Can we go somewhere dry?']); }
    else if (/snow|cold/.test(w)) { gap = 18; x = pick(['🥶 T-t-too cold.', '❄️ Who took my scarf?', "🥶 My teeth won't stop chattering.", '🥶 I c-c-can see my breath.', "⛄ Maybe I'll build a snow ant.", '🥶 My antennae are freezing.', "❄️ I can't feel my feet."]); }
    else if (st === 'peckish') { gap = 45; x = pick(['A sugar cube would be nice 🍬', 'Is it snack time yet?']); }
    else if (st === 'full') { gap = 55; x = pick(['😊', '🎵 La la la…', 'I love this spot.', '💚']); }
    S.murmur = t + gap * (.8 + Math.random() * .4); if (x) say(x);
  }
  function tick() {
    const t = now(), quiet = !H.clear(); { const was = pill.classList.contains('show'); pill.classList.toggle('show', !!S.care && !quiet); if (was !== pill.classList.contains('show')) drawPill(); } if (t - (S.drawn || 0) > 5) { S.drawn = t; drawPill(); }
    if (quiet) { S.input = Math.max(S.input, t - 20); el.classList.remove('on'); return; }
    if (tent() && !S.doors) makeDoors();
    if (!S.on && t > S.murmur && t > S.say && !window.SherwoodVisitors?._test.V?.chat) murmur();
    if (!S.on && H.wild() && night() && t - S.input > 75 && t > S.grumpy && free() && H.level0()) { if (here()) S.on.auto = true; }
    if (asleep() && S.on.phase === 'lie' && t > S.say) { el.textContent = '💤'; el.classList.add('on'); } else if (t > S.say) el.classList.remove('on');
  }
  const MOUTHS = ['small', 'mid', 'wide', 'oh', 'small', 'closed', 'mid'];
  function draw() {   // the line stays over its head; the mouth moves while it speaks
    const r = H.ride(); if (!r || !H.me()) return; const t = now();
    if (t < S.talk[1] && r.tops.size && !asleep()) { const m = MOUTHS[Math.floor((t - S.talk[0]) * 9) % MOUTHS.length]; for (const n of r.tops) { const k = /mouth_(closed|small|mid|wide|oh)/.exec(n.name); if (k) n.scaling.setAll(k[1] === m ? 1 : 0); } }
    if (!el.classList.contains('on')) return;
    const p = head(), s = H.scene, e = s.getEngine(), q = B.Vector3.Project(new B.Vector3(p.x, p.y + (S.on ? 1.1 : 1), p.z), B.Matrix.Identity(), s.getTransformMatrix(), s.activeCamera.viewport.toGlobal(innerWidth, innerHeight));
    const w = el.offsetWidth / 2 + 8; el.style.transform = `translate(${Math.max(w, Math.min(innerWidth - w, q.x)).toFixed(1)}px,${Math.max(96, Math.min(innerHeight - 40, q.y)).toFixed(1)}px) translate(-50%,-100%)`; el.style.visibility = q.z > 0 && q.z < 1 ? '' : 'hidden';
  }

  window.SherwoodLife = {
    init(host) {
      if (H || !host?.ride?.()) return; H = host; B = window.BABYLON; S.input = now(); S.murmur = now() + 16;
      const css = document.createElement('style'); css.textContent = `#shSay{position:fixed;left:0;top:0;z-index:22;padding:7px 12px;border-radius:14px;background:rgba(8,26,16,.86);border:1px solid #ffffff3d;color:#eafff3;font:600 14px system-ui,sans-serif;max-width:min(62vw,250px);width:max-content;text-align:center;line-height:1.3;pointer-events:none;opacity:0;transition:opacity .25s}#shSay.on{opacity:1}
#shCare{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:21;display:none;align-items:center;gap:9px;min-height:44px;padding:0 16px 0 13px;border-radius:99px;background:rgba(8,26,16,.82);border:1px solid #ffffff33;color:#eafff3;font:600 13px system-ui,sans-serif;cursor:pointer}#shCare.show{display:flex}#shCare i{width:74px;height:8px;border-radius:99px;background:#ffffff26;overflow:hidden}#shCare b{display:block;height:100%;border-radius:99px;transition:width .6s,background-color .6s}#shCare em{font-style:normal}#shCare.low{border-color:#ff6b6bcc}#shCare u{text-decoration:none;color:#ffe08a}#shCare u:empty{display:none}#shHome{position:fixed;left:50%;bottom:74px;transform:translateX(-50%);z-index:21;display:none;min-height:44px;padding:0 16px;border-radius:99px;background:rgba(58,34,10,.88);border:1px solid #ffcf7a88;color:#ffeccb;font:600 13px system-ui,sans-serif;cursor:pointer}#shHome.show{display:block}#shHome:focus-visible,#shCare:focus-visible{outline:2px solid #d4ff3a;outline-offset:2px}
html.vt-touch #shCare{left:36px;bottom:auto;top:calc(262px + env(safe-area-inset-top,0px));transform:none;padding:0 11px}html.vt-touch #shHome{left:36px;bottom:auto;top:calc(314px + env(safe-area-inset-top,0px));transform:none}html.vt-touch #shCare em{display:none}html.vt-touch #shCare i{width:52px}body.in-game #shCare,body.in-game #shHome,body.va-on #shHome,body.vo-on #shHome,body.va-on #shCare,body.vo-on #shCare,body.vc-open.vt-open #shCare{display:none}@media(max-height:500px){html.vt-touch #shCare{top:206px}html.vt-touch #shHome{top:206px;left:190px}}`; document.head.appendChild(css);
      el = document.createElement('div'); el.id = 'shSay'; el.setAttribute('aria-live', 'off'); document.body.appendChild(el);
      pill = document.createElement('button'); pill.id = 'shCare'; pill.type = 'button'; pill.innerHTML = '<span aria-hidden="true">🍬</span><i><b></b></i><em></em><u></u>'; pill.onclick = () => { pill.blur(); feed(); }; document.body.appendChild(pill);
      home = document.createElement('button'); home.id = 'shHome'; home.type = 'button'; home.textContent = '🏠 Take me home'; home.onclick = () => { home.blur(); H.home(); }; document.body.appendChild(home);
      for (const k of ['keydown', 'pointerdown']) document.addEventListener(k, () => { S.input = now(); }, { passive: true, capture: true });
      jar().then(() => scatter()).catch(() => {}); readCare(); setInterval(() => { if (!document.hidden) readCare(); }, 600000); setInterval(() => { try { tick(); } catch (e) { if (!S.warned) { S.warned = 1; console.warn('[sherwood life]', e); } } }, 250);
      obs = H.scene.onAfterAnimationsObservable.add(() => { try { draw(); } catch (e) {} });
    },
    get on() { return !!S.on; }, frame() { if (H) frame(); }, okay: k => !H || okay(k),
    key(k) { if (!S.on) return false; nudge(); return true; },
    prompt() { return !H ? '' : S.on ? (S.on.phase === 'lie' ? (S.on.pokes ? 'Press O to Wake up' : 'Press O to Nudge') : '') : byTent() && free() ? 'Press O to Sleep in the tent' : ''; },
    use() { if (!H) return false; if (S.on) { nudge(); return true; } return byTent() ? toTent() : false; },
    // a shopkeeper's talk box: what to write on its sugar button, and the sale
    sells: id => !!H && S.sugar != null && SELLS.test(String(id || '')) ? `🍬 Buy a sugar cube · ${S.price} points` : '', buy,
    dots: () => !H || !S.cubes || S.sugar >= (S.max || 12) ? [] : S.cubes.filter(q => !q.gone && !q.take).map(q => ({ x: q.x, z: q.z, color: '#ffffff' })),
    // hungry to the point of sulking and away from home: it will walk, it won't run
    tired() { if (!H || H.wild() || S.care?.state !== 'sulking' || H.playing()) return false; if (now() > S.say) say(pick(["😤 Run? On an empty stomach? No.", "😤 I'm walking. That's all you get.", '😤 Sugar first. Then we run.'])); return true; },
    get walking() { return !!S.on && (S.on.phase === 'walk' || (S.on.phase === 'bed' && !!S.on.q[S.on.k]?.foot)); }, // (on foot by itself: the page keeps its walk going)
    get care() { return S.care; }, say, feed, _test: { S, points: bodyPoints, here, toTent, nudge, wake, tent, shapeDoors, scatter, today, buy, homesick, SELLS, setCare, belly, murmur }
  };
})();
