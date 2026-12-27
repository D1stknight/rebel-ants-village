// Horse archery (Dec 24, Sherwood; Miguel: "a game where he rides the horse and shoots arrows"): the horse follows the ring
// trail by itself, three laps round the fields; you aim and shoot at the marks on both sides. Lap 1 straw targets, lap 2 some
// slide from side to side, lap 3 more of them move and gold ones count double. At a gallop every hit counts half as much
// again, and hits in a row add up. def: { trail: [[x, z], ...] a closed line of world points, marks (how many), laps, pass }
(function () {
  const G = {
    title: 'Horse Archery',
    howTo: { lines: ['The horse knows the way. You shoot.', 'Aim at a target. <b>Hold</b> to draw the bow, <b>let go</b> to shoot. A full draw flies true, a short one falls low.', '<b>Gallop</b> and every hit counts half as much again.', 'Hits in a row add 1 more point each, up to 5. A miss starts the row again.', 'Three laps. Gold targets on the last one count double.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, scene = ctx.scene, def = ctx.def, V3 = B.Vector3, LAPS = def.laps || 3, touch = !!window.VillageTouch?.on;
      // the trail: a closed smooth line, a point every half metre
      const R = def.trail, P = []; for (let i = 0; i < R.length; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => R[(i + k + R.length) % R.length]), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / .5)); for (let k = 0; k < n; k++) { const t = k / n; P.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } }
      const cum = [0]; for (let i = 1; i <= P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1])); const LEN = cum[P.length];
      const at = s => { s = ((s % LEN) + LEN) % LEN; let lo = 0, hi = P.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const u = (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1), a = P[lo], b = P[(lo + 1) % P.length]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
      const dir = s => { const a = at(s - 1.2), b = at(s + 1.2), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
      const gy = (x, z) => ctx.ground(x, z), rnd = (a, b) => a + Math.random() * (b - a);
      const flat = (k, c, e = 0, a = 1) => ctx.mat(k, n => { const m = new B.StandardMaterial(n, scene); m.diffuseColor = new B.Color3(...c); m.emissiveColor = new B.Color3(...c).scale(e); m.specularColor = new B.Color3(.04, .04, .04); m.backFaceCulling = false; if (a < 1) m.alpha = a; return m; });
      const own = m => { ctx.add(m); m.parent = null; m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip: true, fitSkip: true }; return m; };
      // the trail on the ground: a trodden strip, and posts with ribbons along both sides
      { const W = 1.7, L = [], Rr = []; for (let s = 0; s <= LEN + .01; s += 1.5) { const p = at(s), d = dir(s); for (const [arr, sd] of [[L, -1], [Rr, 1]]) { const x = p[0] + d[1] * W * sd, z = p[1] - d[0] * W * sd; arr.push(new V3(x, gy(x, z) + .07, z)); } }
        const t = own(B.MeshBuilder.CreateRibbon('hbTrail', { pathArray: [L, Rr] }, scene)); t.material = flat('hbDirt', [.2, .15, .1], .03, .62); t.receiveShadows = false;
        const post = own(B.MeshBuilder.CreateCylinder('hbPost', { height: 1.3, diameter: .13, tessellation: 6 }, scene)), rib = own(B.MeshBuilder.CreatePlane('hbRib', { width: .5, height: .26 }, scene)); post.material = flat('hbWood', [.4, .27, .14]); rib.material = flat('hbRib', [.62, .1, .08], .12); const mp = [], mr = [];
        for (let s = 0; s < LEN - 4; s += 13) for (const sd of [-1, 1]) { const p = at(s), d = dir(s), x = p[0] + d[1] * 2.5 * sd, z = p[1] - d[0] * 2.5 * sd, y = gy(x, z); mp.push(B.Matrix.Translation(x, y + .65, z)); mr.push(B.Matrix.RotationY(Math.atan2(d[0], d[1])).multiply(B.Matrix.Translation(x + d[1] * .28 * sd, y + 1.14, z - d[0] * .28 * sd))); }
        for (const [m, L2] of [[post, mp], [rib, mr]]) { const f = new Float32Array(L2.length * 16); L2.forEach((q, i) => q.copyToArray(f, i * 16)); m.thinInstanceSetBuffer('matrix', f, 16, true); m.alwaysSelectAsActiveMesh = true; } }
      // the horse and the bow
      const horse = ctx.kit('sher_horse_' + (def.horse || 'bay')); horse.parent = null; window.SamuraiKit.horseSaddle?.(horse, scene, 'sherwood');
      const h = { n: horse, x: P[0][0], z: P[0][1], h: 0, v: 0 }, bow = { aim: new V3(), pull: 0, w: 0 };
      const bowN = own(new B.TransformNode('hbBow', scene)), wood = flat('hbBow', [.34, .17, .07], .05), arc = []; for (let i = 0; i <= 14; i++) { const u = i / 7 - 1; arc.push(new V3(0, u * .92, -.34 * u * u - (Math.abs(u) > .85 ? -.1 * (Math.abs(u) - .85) / .15 : 0))); }
      const stave = B.MeshBuilder.CreateTube('hbStave', { path: arc, radiusFunction: i => .042 - .022 * Math.abs(i / 7 - 1), tessellation: 7, cap: 3 }, scene); stave.material = wood; stave.parent = bowN; const wrap = B.MeshBuilder.CreateCylinder('hbWrap', { height: .26, diameter: .1, tessellation: 8 }, scene); wrap.material = flat('hbGreen', [.13, .32, .14]); wrap.parent = bowN;
      const cord = [0, 1].map(() => { const m = own(B.MeshBuilder.CreateCylinder('hbCord', { height: 1, diameter: 1, tessellation: 4 }, scene)); m.material = flat('hbCord', [.9, .88, .8], .4); m.rotationQuaternion = new B.Quaternion(); return m; });
      const arrowSrc = (() => { const L = 1.35, sh = B.MeshBuilder.CreateCylinder('a', { height: L, diameter: .034, tessellation: 6 }, scene); sh.rotation.x = Math.PI / 2; sh.position.z = L / 2; sh.material = flat('hbShaft', [.5, .34, .17]); const hd = B.MeshBuilder.CreateCylinder('b', { height: .16, diameterTop: 0, diameterBottom: .08, tessellation: 5 }, scene); hd.rotation.x = Math.PI / 2; hd.position.z = L + .06; hd.material = flat('hbSteel', [.7, .72, .78], .1); const fl = [0, 1, 2].map(k => { const p = B.MeshBuilder.CreatePlane('c', { width: .09, height: .26 }, scene); p.rotation.set(Math.PI / 2, 0, k * 2.094); p.position.set(Math.sin(k * 2.094) * .04, Math.cos(k * 2.094) * .04, .16); p.material = flat('hbFeather', [.25, .7, .3], .3); return p; }); const m = B.Mesh.MergeMeshes([sh, hd, ...fl], true, true, undefined, false, true); own(m); m.isVisible = false; return m; })();
      const mkArrow = () => { const a = arrowSrc.createInstance('hbArrow'); a.parent = null; a.isPickable = false; a.rotationQuaternion = new B.Quaternion(); a.metadata = { fitSkip: true }; return a; }, point = (n, d) => { const q = B.Quaternion.RotationYawPitchRoll(Math.atan2(d.x, d.z), -Math.asin(Math.max(-1, Math.min(1, d.y))), 0); n.rotationQuaternion.copyFrom(q); };
      const nocked = mkArrow(); bowN.rotationQuaternion = new B.Quaternion();
      const rod = (m, a, b, w) => { const v = b.subtract(a), l = v.length() || .01; m.position.copyFrom(a.add(b).scaleInPlace(.5)); m.scaling.set(w, l, w); B.Quaternion.FromUnitVectorsToRef(V3.Up(), v.scale(1 / l), m.rotationQuaternion); };
      bow.after = size => { // the arms are placed: the bow in the fist, the string to the other hand, the arrow between
        if (!bow.grip) return; const k = size / 3.4, w = bow.w, low = bow.f.scale(.75).addInPlace(V3.Up().scale(-.25)).addInPlace(bow.side.scale(-.45)).normalize(), d = V3.Lerp(low, bow.dir, w).normalize(); point(bowN, d); bowN.rotationQuaternion.multiplyInPlace(B.Quaternion.RotationAxis(V3.Forward(), .25 * (1 - w) - .95 * (bow.cant || 0))); bowN.position.copyFrom(bow.grip); bowN.scaling.setAll(k * 1.12); bowN.computeWorldMatrix(true);
        const T = [1, -1].map(q => V3.TransformCoordinates(new V3(0, q * .92, -.24), bowN.getWorldMatrix())), mid = V3.Lerp(T[0].add(T[1]).scaleInPlace(.5), bow.nock || bow.grip, w > .6 && st.phase === 'ride' && st.reload <= 0 ? Math.min(1, bow.pull * 1.6) : 0); cord.forEach((c, i) => rod(c, T[i], mid, .012));
        nocked.setEnabled(w > .6 && st.reload <= 0); if (nocked.isEnabled()) { nocked.position.copyFrom(mid); const q = bow.grip.add(V3.Up().scale(.05 * k)).subtract(mid).normalize(); point(nocked, q); nocked.scaling.setAll(k); }
      };
      // the marks: straw targets left and right, turned to meet the rider
      const N = def.marks || 12, marks = []; for (let i = 0; i < N; i++) { const s = (i + .8) * LEN / N, sd = i % 2 ? 1 : -1; let off = [6.5, 9, 7.5][i % 3], x, z; const p = at(s), d = dir(s), c = at(s - 13);
        for (let k = 0; k < 8; k++) { x = p[0] + d[1] * off * sd; z = p[1] - d[0] * off * sd; const g = gy(x, z), pg = gy(p[0], p[1]); if (Math.abs(g - pg) < 2.2 && clear(x, z)) break; off = k % 2 ? 6 + k : 5; }
        const n = ctx.kit('ashi_target'); n.parent = null; n.position.set(x, gy(x, z), z); n.rotation.y = Math.atan2(x - c[0], z - c[1]); n.scaling.setAll(1.75); const gold = own(B.MeshBuilder.CreateTorus('hbGold', { diameter: 2.35, thickness: .2, tessellation: 28 }, scene)); gold.parent = n; gold.scaling.setAll(1 / 1.75); gold.position.set(0, 1.25, -.02); gold.rotation.x = Math.PI / 2; gold.material = flat('hbGoldM', [1, .78, .2], .75); gold.setEnabled(false);
        marks.push({ n, s, x, z, ax: Math.cos(n.rotation.y), az: -Math.sin(n.rotation.y), amp: 0, sp: rnd(1.3, 1.9), ph: rnd(0, 6), down: 0, hit: false, gold, r: .62 * 1.75, seen: false }); }
      function clear(x, z) { try { return !def.solid?.some(([a, b, r]) => Math.hypot(a - x, b - z) < r); } catch (e) { return true; } }
      const st = { phase: 'ready', t: 0, s: 0, v: 0, gallop: true, lap: 0, score: 0, hits: 0, shots: 0, streak: 0, best: 0, held: false, pull: 0, reload: 0, ax: null, ay: null, flying: [], stuck: [], look: 0, up: 0, n: 3 };
      const canvas = ctx.engine.getRenderingCanvas();
      const setLap = () => marks.forEach((m, i) => { m.down = 0; m.hit = false; m.seen = false; m.amp = st.lap === 1 ? (i % 3 === 1 ? 1.6 : 0) : st.lap === 2 ? (i % 2 ? 2.1 : 0) : 0; m.isGold = st.lap === LAPS - 1 && i % 4 === 2; m.gold.setEnabled(m.isGold); m.n.setEnabled(true); m.n.rotation.x = 0; for (const a of st.stuck) a.dispose(); if (i === marks.length - 1) st.stuck.length = 0; });
      const hud = () => { H.score(st.score); H.info(`Lap ${Math.min(st.lap + 1, LAPS)} / ${LAPS} · ${st.hits} hits${st.streak > 1 ? ` · ${st.streak} in a row` : ''}`); };
      // the buttons for a thumb: gallop on and off; everywhere else aims and shoots
      const btn = document.createElement('button'); btn.type = 'button'; btn.style.cssText = 'position:absolute;left:18px;bottom:' + (touch ? 92 : 24) + 'px;width:104px;height:56px;border-radius:14px;border:1px solid #c9a24a;color:#ffe9b0;font:700 15px Georgia,serif;touch-action:none;pointer-events:auto;user-select:none;-webkit-user-select:none'; const paint = () => { btn.textContent = st.gallop ? 'GALLOP' : 'TROT'; btn.style.background = st.gallop ? 'rgba(120,70,14,.92)' : 'rgba(14,18,12,.88)'; };
      const toggle = () => { if (st.phase === 'done') return; st.gallop = !st.gallop; paint(); ctx.note(st.gallop ? 520 : 390, 'lantern'); }; btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toggle(); }); document.getElementById('gameHud').appendChild(btn); paint();
      const centre = m => V3.TransformCoordinates(new V3(0, 1.25, -.1), m.n.computeWorldMatrix(true)), normal = m => V3.TransformNormal(new V3(0, 0, -1), m.n.getWorldMatrix()).normalize();
      function aimAt() { // what the pointer is on: a mark, else the ground, else far off
        const ray = ctx.ray(st.ax ?? canvas.clientWidth / 2, st.ay ?? canvas.clientHeight * .45); let best = null, bt = 70; for (const m of marks) { if (m.down) continue; const C = centre(m), Q = normal(m), dn = V3.Dot(ray.direction, Q); if (Math.abs(dn) < .05) continue; const t = V3.Dot(C.subtract(ray.origin), Q) / dn; if (t > 1 && t < bt) { const p = ray.origin.add(ray.direction.scale(t)); if (V3.Distance(p, C) < m.r * 1.5) { bt = t; best = { p, m }; } } }
        if (best) return best; for (let t = 4; t < 60; t += 1.5) { const p = ray.origin.add(ray.direction.scale(t)); if (p.y < gy(p.x, p.z)) return { p, m: null }; } return { p: ray.origin.add(ray.direction.scale(60)), m: null };
      }
      const press = on => { if (st.phase === 'ride' && on && st.reload <= 0) st.held = true; else if (!on && st.held) { st.held = false; if (st.phase === 'ride' && st.pull > .22) loose(); else st.pull = 0; } };
      function loose() {
        const a = aimAt(), pull = Math.min(1, st.pull), from = (bow.grip ? bow.grip.clone() : ctx.player.world().add ? ctx.player.world() : new V3(h.x, horse.position.y + 4, h.z)), sp = 34 + 30 * pull, to = a.p.clone(); if (pull < .92) to.y -= (1 - pull) * 1.6; // a short draw falls low
        const D = V3.Distance(from, to), T = Math.max(.08, D / sp), lead = a.m ? moveOf(a.m, T) : 0; if (a.m) { to.x += a.m.ax * lead * .5; to.z += a.m.az * lead * .5; } const v = to.subtract(from).scaleInPlace(1 / T); v.y += 4.9 * T; const n = mkArrow(); n.position.copyFrom(from); point(n, v.normalizeToNew()); st.flying.push({ n, v, t: 0, T, m: a.m, g: st.v > 9.5 }); st.shots++; st.pull = 0; st.reload = .42; ctx.sound('whoosh'); return a;
      }
      const slide = (m, t) => m.amp * Math.sin(t * m.sp + m.ph), moveOf = (m, T) => slide(m, st.t + T) - slide(m, st.t);
      function land(f) {
        const p = f.n.position; let hit = null; for (const m of marks) { if (m.down) continue; const C = centre(m), d = V3.Distance(p, C); if (d < m.r * 1.12) { hit = { m, d }; break; } }
        const sc = ctx.screenOf(p); if (!hit) { st.streak = 0; hud(); f.n.dispose(); if (!sc.behind) H.pop(sc.x, sc.y, 'miss', true); return; }
        const q = hit.d / hit.m.r, ring = q < .28 ? 10 : q < .55 ? 7 : q < .82 ? 5 : 3; st.streak++; st.best = Math.max(st.best, st.streak); st.hits++; const pts = Math.round((ring + Math.min(5, st.streak - 1)) * (hit.m.isGold ? 2 : 1) * (f.g ? 1.5 : 1)); st.score += pts; f.n.setParent(hit.m.n); st.stuck.push(f.n); hit.m.down = .01; hit.m.hit = true; ctx.sound('thock'); ctx.note(420 + Math.min(8, st.streak) * 55, 'bell'); if (!sc.behind) H.pop(sc.x, sc.y, '+' + pts); if (ring === 10) H.msg(hit.m.isGold ? 'Gold bullseye!' : 'Bullseye!', 700); hud();
      }
      function end() { st.phase = 'done'; press(false); H.hint(''); H.meter(null); btn.style.display = 'none'; setTimeout(() => ctx.finish({ score: st.score, label: 'points', extra: `${st.hits} of ${st.shots} arrows on target. Best run: ${st.best} in a row.` }), 900); }
      const cam = { p: null, t: null }; function camera(dt) { // behind the rider and a little to the right, turning a little to where the aim goes
        const d = dir(st.s + 3), up = canvas.clientHeight > canvas.clientWidth, x01 = (st.ax ?? canvas.clientWidth / 2) / canvas.clientWidth - .5; st.look += ((st.held || !touch ? x01 : 0) * (up ? .55 : .8) - st.look) * Math.min(1, dt * 2.4); const a = Math.atan2(d[0], d[1]) + st.look, s = Math.sin(a), c = Math.cos(a), gx = h.x - s * 7.4 + c * 1.5, gz = h.z - c * 7.4 - s * 1.5, y = horse.position.y;
        const p = new V3(gx, Math.max(y, gy(gx, gz)) + 5.6, gz), t = new V3(h.x + s * 12, y + 2.3, h.z + c * 12), k = cam.p ? 1 - Math.exp(-7 * dt) : 1; if (cam.p) { cam.p.addInPlace(new V3(h.x - cam.hx, y - cam.hy, h.z - cam.hz)); cam.t.addInPlace(new V3(h.x - cam.hx, y - cam.hy, h.z - cam.hz)); cam.p = V3.Lerp(cam.p, p, k); cam.t = V3.Lerp(cam.t, t, k); } else { cam.p = p; cam.t = t; } cam.hx = h.x; cam.hy = y; cam.hz = h.z; const A = ctx.toLocal(cam.p), T = ctx.toLocal(cam.t); ctx.look([A.x, A.y, A.z], [T.x, T.y, T.z], up ? .62 : .95);
      }
      const place = () => { const p = at(st.s), d = dir(st.s); h.x = p[0]; h.z = p[1]; h.h = Math.atan2(d[0], d[1]); h.v = st.v; ctx.player.ride(); };
      ctx.player.mount(h, bow); place(); setLap(); H.title(def.title || G.title); hud(); H.msg('Ready', 1100, 'the horse knows the way'); H.hint(touch ? 'Touch a target and hold to draw, let go to shoot' : 'Aim with the mouse · hold <kbd>Click</kbd> to draw, let go to shoot · <kbd>R</kbd> gallop or trot'); if (!touch) canvas.style.cursor = 'crosshair'; camera(1);
      return {
        update(dt) {
          st.t += dt; if (st.phase === 'ready' && st.t > 1.6) { st.phase = 'ride'; H.msg('Ride!', 800); }
          const riding = st.phase === 'ride', want = riding ? (st.gallop ? 11.5 : 6.4) : 0; st.v += (want - st.v) * Math.min(1, dt * (want > st.v ? 1.1 : 1.8)); const was = st.s; st.s += st.v * dt; if (riding && Math.floor(st.s / LEN) > Math.floor(was / LEN)) { st.lap++; if (st.lap >= LAPS) end(); else { setLap(); H.msg(`Lap ${st.lap + 1}`, 1100, st.lap === LAPS - 1 ? 'gold counts double' : 'some of them move'); ctx.sound('gamewin'); } hud(); }
          st.reload = Math.max(0, st.reload - dt); if (st.held && st.reload <= 0) st.pull = Math.min(1, st.pull + dt / .55);
          for (const m of marks) { const q = slide(m, st.t); m.n.position.x = m.x + m.ax * q; m.n.position.z = m.z + m.az * q; if (m.down) { m.down = Math.min(1, m.down + dt * 2.2); m.n.rotation.x = -1.35 * Math.min(1, m.down * m.down * 1.2); } }
          for (let i = st.flying.length - 1; i >= 0; i--) { const f = st.flying[i], k = Math.min(dt, f.T - f.t); f.t += dt; f.v.y -= 9.8 * k; f.n.position.addInPlace(f.v.scale(k)); point(f.n, f.v.normalizeToNew()); if (f.t >= f.T) { st.flying.splice(i, 1); land(f); } }
          place(); const a = aimAt(); if (bow.aim.lengthSquared() === 0) bow.aim.copyFrom(a.p); V3.LerpToRef(bow.aim, a.p, Math.min(1, dt * 12), bow.aim); bow.pull = st.reload > 0 ? 0 : st.pull; bow.open = st.reload > 0; const ready = riding && (st.held || st.reload > 0 || st.up > 0); st.up = st.held || st.reload > 0 ? .7 : Math.max(0, st.up - dt); bow.w += ((ready ? 1 : riding && !touch ? .75 : .12) - bow.w) * Math.min(1, dt * 9);
          if (riding) H.meter(st.held ? { label: st.pull >= 1 ? 'Let go' : 'Draw', fill: st.pull } : null); camera(dt);
        },
        key(e, down) { const k = e.key.toLowerCase(); if (k === ' ' || k === 'enter') { if (!e.repeat) press(down); return true; } if ((k === 'r' || k === 'shift') && down && !e.repeat) { toggle(); return true; } },
        pointer(evt) { const T = B.PointerEventTypes; if (scene.pointerX != null) { st.ax = scene.pointerX; st.ay = scene.pointerY; } if (evt.type === T.POINTERDOWN) press(true); else if (evt.type === T.POINTERUP) press(false); },
        _test: { st, marks, press, aimAt, centre, screen: m => ctx.screenOf(centre(m)), LEN, at, dir, h, bow, toggle },
        dispose() { btn.remove(); canvas.style.cursor = ''; H.meter(null); st.flying.forEach(f => f.n.dispose()); st.stuck.forEach(a => a.dispose()); nocked.dispose(); ctx.player.dismount(); }
      };
    }
  };
  window.RebelGames.register('horsebow', G);
})();
