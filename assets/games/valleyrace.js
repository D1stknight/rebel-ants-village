// The Valley Race (Dec 24, Sherwood; the plan's last step: "a course round the valley with a top 10"): one lap round the whole
// valley on horseback against the Sheriff and two of his guards. The horse gallops by itself: you steer, jump the logs, spur it
// on and swim the river. Beat the Sheriff to clear it; the time goes on the top 10.
// def: { trail: [[x, z], ...] a closed line of world points (the first one is the start), logs, carrots (how many) }
(function () {
  const TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const V = { gallop: 12.3, spur: 15.6, swim: 5.6, rough: 7.4, halfW: 4.4, edge: 7 };
  const G = {
    title: 'The Valley Race',
    howTo: { lines: ['One lap round the valley. Your horse gallops, you do the rest.', '<b>Steer</b> with <kbd>A</kbd> and <kbd>D</kbd> or the arrows. On a phone, slide your thumb left and right.', '<b>Jump</b> the logs with <kbd>Space</kbd>. Hit one and you lose your speed.', '<b>Spur</b> with <kbd>Shift</kbd> for a burst. It runs out, and carrots fill it up again.', 'Stay on the trail, swim the river, and beat the Sheriff.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, scene = ctx.scene, def = ctx.def, V3 = B.Vector3, touch = !!window.VillageTouch?.on, NT = window._newTerrain, K = window.SamuraiKit;
      // the trail: a closed smooth line, a point every half metre
      const R = def.trail, P = []; for (let i = 0; i < R.length; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => R[(i + k + R.length) % R.length]), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / .5)); for (let k = 0; k < n; k++) { const t = k / n; P.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } }
      const cum = [0]; for (let i = 1; i <= P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1])); const LEN = cum[P.length];
      const at = s => { s = ((s % LEN) + LEN) % LEN; let lo = 0, hi = P.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const u = (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1), a = P[lo], b = P[(lo + 1) % P.length]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
      const dir = s => { const a = at(s - 1.5), b = at(s + 1.5), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }, yawAt = s => { const d = dir(s); return Math.atan2(d[0], d[1]); };
      const spot = (s, off) => { const p = at(s), d = dir(s); return [p[0] + d[1] * off, p[1] - d[0] * off]; }; // (off > 0: to the right of the way)
      const bridge = (x, z) => K.sherwood?.bridgeTop?.(x, z) ?? null, gy = (x, z) => { const b = bridge(x, z), g = NT ? NT.heightAt(x, z) : ctx.ground(x, z); return b === null ? g : Math.max(b, g); };
      const depth = (x, z) => { if (bridge(x, z) !== null) return 0; const w = NT?.riverLevelAt?.(x, z); return w == null ? 0 : Math.max(0, w - NT.heightAt(x, z)); };
      const flat = (k, c, e = 0, a = 1) => ctx.mat(k, n => { const m = new B.StandardMaterial(n, scene); m.diffuseColor = new B.Color3(...c); m.emissiveColor = new B.Color3(...c).scale(e); m.specularColor = new B.Color3(.04, .04, .04); m.backFaceCulling = false; if (a < 1) m.alpha = a; return m; });
      const own = m => { ctx.add(m); m.parent = null; m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip: true, fitSkip: true }; return m; };
      const thin = (m, list) => { const f = new Float32Array(list.length * 16); list.forEach((q, i) => q.copyToArray(f, i * 16)); m.thinInstanceSetBuffer('matrix', f, 16, true); m.alwaysSelectAsActiveMesh = true; };
      // ── the track ──
      { const ACROSS = [-2.4, -1.2, 0, 1.2, 2.4]; let L = ACROSS.map(() => []), k = 0; const strip = () => { if (L[0].length > 1) { const t = own(B.MeshBuilder.CreateRibbon('vrTrail' + k++, { pathArray: L }, scene)); t.material = flat('vrDirt', [.17, .135, .095], .02, .58); } L = ACROSS.map(() => []); };
        for (let s = 0; s <= LEN + .01; s += 1.5) { const p = at(s); if (depth(p[0], p[1]) > .2 || bridge(p[0], p[1]) !== null) { strip(); continue; } ACROSS.forEach((o, i) => { const [x, z] = spot(s, o * (1 + .07 * Math.sin(s * .7 + o))); L[i].push(new V3(x, gy(x, z) + .08, z)); }); } strip();
        const post = own(B.MeshBuilder.CreateCylinder('vrPost', { height: 1.9, diameter: .15, tessellation: 6 }, scene)), rib = own(B.MeshBuilder.CreatePlane('vrRib', { width: .95, height: .5 }, scene)); post.material = flat('vrWood', [.4, .27, .14]); rib.material = flat('vrRib', [.1, .36, .16], .14); const mp = [], mr = [];
        for (let s = 9; s < LEN - 6; s += 15) for (const sd of [-1, 1]) { const [x, z] = spot(s, (V.halfW + 1) * sd); if (depth(x, z) > .5 || bridge(...at(s)) !== null) continue; const y = gy(x, z), d = dir(s); mp.push(B.Matrix.Translation(x, y + .95, z)); mr.push(B.Matrix.RotationY(Math.atan2(d[0], d[1])).multiply(B.Matrix.Translation(x + d[1] * .5 * sd, y + 1.62, z - d[0] * .5 * sd))); }
        thin(post, mp); thin(rib, mr); }
      { const [x, z] = at(0), y = gy(x, z), n = own(new B.TransformNode('vrLine', scene)); n.position.set(x, y, z); n.rotation.y = yawAt(0); // the arch over the start and the finish
        const check = ctx.mat('vrCheck', q => { const m = new B.StandardMaterial(q, scene), t = new B.DynamicTexture(q, { width: 256, height: 32 }, scene, false), g = t.getContext(); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#14130f' : '#f3ecd8'; g.fillRect(i * 8, j * 8, 8, 8); } t.update(); m.diffuseTexture = t; m.emissiveColor = new B.Color3(.28, .28, .28); m.specularColor = B.Color3.Black(); m.backFaceCulling = false; return m; });
        const put = (m, mt, px, py, pz) => { own(m).parent = n; m.position.set(px, py, pz); m.material = mt; return m; }, wood = flat('vrWood', [.4, .27, .14]); for (const s of [-1, 1]) { put(B.MeshBuilder.CreateCylinder('vrArch', { height: 7, diameterTop: .3, diameterBottom: .42, tessellation: 9 }, scene), wood, s * 5.6, 3.5, 0); const f = put(B.MeshBuilder.CreatePlane('vrFlag', { width: 1.1, height: 2.6 }, scene), flat('vrRib', [.1, .36, .16], .14), s * 6.3, 4.4, 0); f.scaling.x = 1; }
        put(B.MeshBuilder.CreateBox('vrBeam', { width: 12, height: .3, depth: .3 }, scene), wood, 0, 6.9, 0); put(B.MeshBuilder.CreatePlane('vrCloth', { width: 11, height: 1.15 }, scene), check, 0, 6.1, 0); const g = put(B.MeshBuilder.CreateGround('vrMark', { width: 10, height: 1.3 }, scene), check, 0, .12, 0); g.rotation.x = 0; }
      // logs to jump and carrots to pick up: evenly round the lap, never on the bridge, in the river or in a bend
      const good = (s, w) => { for (let k = -14; k <= 10; k += 2) { const p = at(s + k); if (bridge(p[0], p[1]) !== null || depth(p[0], p[1]) > .05) return false; } return Math.abs(wrap(yawAt(s + 7) - yawAt(s - 11))) < w; };
      const settle = (s, w) => { for (let k = 0; k < 22; k++) for (const q of [1, -1]) if (good(s + k * q, w)) return s + k * q; return null; };
      const NL = def.logs || 7, logs = [], NC = def.carrots || 8, carrots = [];
      for (let i = 0; i < NL; i++) { const s = settle((i + .75) * LEN / (NL + .4), .42); if (s == null || s < 45 || s > LEN - 28 || logs.some(q => Math.abs(q.s - s) < 26)) continue; const [x, z] = at(s), n = own(new B.TransformNode('vrLog', scene)); n.position.set(x, gy(x, z) + .5, z); n.rotation.y = yawAt(s);
        const l = own(B.MeshBuilder.CreateCylinder('vrLogA', { height: V.halfW * 2 + 2.6, diameter: .82, tessellation: 11 }, scene)); l.parent = n; l.rotation.z = Math.PI / 2; l.material = flat('vrBark', [.33, .22, .13], .04); for (const q of [-1, 1]) { const e = own(B.MeshBuilder.CreateDisc('vrLogB', { radius: .41, tessellation: 14 }, scene)); e.parent = n; e.position.x = q * (V.halfW + 1.31); e.rotation.y = q * -Math.PI / 2; e.material = flat('vrCut', [.76, .58, .36], .1); } for (const q of [-1, 1]) { const [sx, sz] = spot(s, q * (V.halfW + .5)), e = own(B.MeshBuilder.CreateCylinder('vrStump', { height: 1.5, diameterTop: .7, diameterBottom: .95, tessellation: 9 }, scene)); e.position.set(sx, gy(sx, sz) - .15, sz); e.material = flat('vrBark', [.33, .22, .13], .04); } logs.push({ s, n, hit: false }); }
      for (let i = 0; i < NC; i++) { let s = settle((i + .35) * LEN / NC, 1); if (s == null) continue; if (logs.some(l => Math.abs(l.s - s) < 9)) s += 14; const off = [2.2, -2.4, 0, 2.6, -1.6][i % 5], [x, z] = spot(s, off), n = own(new B.TransformNode('vrCarrot', scene)); n.position.set(x, gy(x, z) + 1.5, z); const c = own(B.MeshBuilder.CreateCylinder('vrCarrotA', { height: 1.05, diameterTop: .36, diameterBottom: .03, tessellation: 9 }, scene)); c.parent = n; c.material = flat('vrOrange', [.95, .42, .08], .4); for (const q of [-.4, 0, .4]) { const f = own(B.MeshBuilder.CreateCylinder('vrLeaf', { height: .55, diameterTop: 0, diameterBottom: .12, tessellation: 5 }, scene)); f.parent = n; f.position.set(q * .28, .72, 0); f.rotation.z = -q; f.material = flat('vrGreen', [.25, .6, .15], .3); } n.rotation.z = .35; carrots.push({ s, off, x, z, n, gone: false }); }
      // ── the riders ──
      const mk = (coat, x) => { const n = ctx.kit('sher_horse_' + coat); n.parent = null; K.horseSaddle?.(n, scene, x || 'sherwood'); ctx.player.hooves?.(n); return n; };
      const me = { n: mk(def.horse || 'bay'), x: 0, z: 0, h: 0, v: 0, up: 0, tilt: 0 }, riders = [];
      for (const [name, coat, type, base, off, nerve] of [['The Sheriff', 'black', 'sher_run_sheriff', 13.05, -1.2, 1], ['Guard', 'grey', 'sher_run_guard', 12.3, -3.4, .8], ['Guard', 'brown', 'sher_run_guard', 11.8, 3.4, .6]]) {
        const n = mk(K.types?.includes('sher_horse_' + coat) === false ? 'brown' : coat, 'samurai'), r = ctx.kit(type); r.metadata = { ...(r.metadata || {}), ride: 1 }; const body = n.getChildTransformNodes(true).find(c => c.name.endsWith('_body')); r.parent = body; r.position.set(0, 1.42, .1); r.rotation.set(0, 0, 0);
        riders.push({ name, h: { n, x: 0, z: 0, h: 0, v: 0, up: 0, tilt: 0 }, base, off, want: off, nerve, s: 0, v: 0, vy: 0, up: 0, next: 0, ph: Math.random() * 6, done: 0 }); const h = riders[riders.length - 1].h; ctx.player.rider?.(h, type === 'sher_run_sheriff' ? 'sher_sheriff' : 'sher_guard').then(ok => { if (ok) r.setEnabled(false); }); } // (Miguel's own Sheriff and guards; the kit's figures until they are there)
      const st = { phase: 'ready', t: 0, el: 0, s: 0, off: 1.2, v: 0, vy: 0, up: 0, spur: 1, spurring: false, stumble: 0, place: 4, wet: false, hits: 0, jumps: 0, got: 0, last: 3, wrong: 0, end: 0 };
      { const [x, z] = spot(0, st.off); me.x = x; me.z = z; me.h = yawAt(0); }
      // dust under the hooves, spray in the river: one soft puff, tinted
      const puff = new B.ParticleSystem('vrPuff', window.VillageTouch?.on ? 90 : 160, scene); { const t = new B.DynamicTexture('vrPuffTex', 32, scene, false), g = t.getContext(), r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); t.hasAlpha = true; t.update(); puff.particleTexture = t; }
      puff.emitter = new V3(); puff.minSize = .35; puff.maxSize = 1.15; puff.minLifeTime = .3; puff.maxLifeTime = .75; puff.emitRate = 0; puff.minEmitBox = new V3(-.5, 0, -.5); puff.maxEmitBox = new V3(.5, .2, .5); puff.direction1 = new V3(-1.4, 1, -1.4); puff.direction2 = new V3(1.4, 2.6, 1.4); puff.gravity = new V3(0, -4, 0); puff.minEmitPower = .7; puff.maxEmitPower = 1.5; puff.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; puff.start();
      // ── the controls ──
      const keys = {}, canvas = ctx.engine.getRenderingCanvas(), drag = { on: false, x: 0, v: 0 }, ui = [];
      const button = (txt, css, down, up) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.style.cssText = 'position:absolute;border-radius:50%;border:2px solid #c9a24a;color:#ffe9b0;background:rgba(20,26,14,.72);font:700 15px Georgia,serif;touch-action:none;pointer-events:auto;user-select:none;-webkit-user-select:none;' + css; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (_) {} b.style.background = 'rgba(120,90,20,.85)'; down(); }); const off = e => { e.stopPropagation(); b.style.background = 'rgba(20,26,14,.72)'; up?.(); }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); document.getElementById('gameHud').appendChild(b); ui.push(b); return b; };
      if (touch) { button('Jump', 'right:18px;bottom:122px;width:92px;height:92px;', () => jump()); button('Spur', 'right:120px;bottom:122px;width:76px;height:76px;', () => { keys.shift = true; }, () => { keys.shift = false; }); }
      function jump() { if (st.phase !== 'race' || st.up > 0 || st.wet || st.stumble > .25) return; st.vy = 6.4; st.up = .01; st.jumps++; ctx.note(620, 'lantern'); }
      const nth = n => ['1st', '2nd', '3rd', '4th'][n - 1], clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
      // where the player is along the trail: the nearest point near the last one
      function project() { let bs = st.s, bd = 1e9; for (let k = -5; k <= 7; k += .5) { const p = at(st.s + k), d = Math.hypot(p[0] - me.x, p[1] - me.z); if (d < bd) { bd = d; bs = st.s + k; } } const p = at(bs), d = dir(bs); return [bs, (me.x - p[0]) * d[1] - (me.z - p[1]) * d[0]]; }
      function sink(h, x, z) { const d = depth(x, z); return d > 1.35 ? d - 1.35 : 0; } // (deep water: it swims, its back above it)
      function player(dt) {
        const racing = st.phase === 'race', p0 = at(st.s), d = depth(me.x, me.z), wet = d > .5; if (wet !== st.wet) { st.wet = wet; ctx.sound('splash'); if (wet && racing) H.msg('Swim!', 700); }
        let steer = (keys.a || keys.arrowleft ? -1 : 0) + (keys.d || keys.arrowright ? 1 : 0); if (!steer && drag.on) steer = clamp(drag.v, -1, 1);
        st.spurring = racing && !!keys.shift && st.spur > 0 && !wet && st.stumble <= 0; if (st.spurring) { st.spur = Math.max(0, st.spur - dt * .36); if (!st.spur) keys.shift = false; } else st.spur = Math.min(1, st.spur + dt * .045);
        const over = Math.abs(st.off) > V.halfW + .4, slow = keys.s || keys.arrowdown, want = !racing ? (st.phase === 'done' ? 5 : 0) : wet ? V.swim : over ? V.rough : slow ? 6 : st.spurring ? V.spur : V.gallop;
        st.stumble = Math.max(0, st.stumble - dt); st.v += clamp(want - st.v, -(wet ? 16 : 9) * dt, (st.spurring ? 9 : st.stumble > 0 ? 3 : 5.4) * dt);
        const way = yawAt(st.s + 5), miss = wrap(way - me.h), turn = steer * (2.15 - .05 * st.v) + (steer ? clamp(miss, -.5, .5) * .5 : clamp(miss, -1, 1) * (st.phase === 'done' ? 1.7 : .8)) + (Math.abs(st.off) > V.halfW ? -Math.sign(st.off) * .55 : 0); me.h = wrap(me.h + turn * dt * (st.up > 0 ? .45 : 1)); { const lim = 1.05, m = wrap(me.h - way); if (Math.abs(m) > lim) me.h = way + Math.sign(m) * lim; }
        let nx = me.x + Math.sin(me.h) * st.v * dt, nz = me.z + Math.cos(me.h) * st.v * dt; me.x = nx; me.z = nz; let [s, off] = project();
        const onB = bridge(...at(s)) !== null, edge = onB ? 2.1 : V.edge; if (Math.abs(off) > edge) { const q = off - Math.sign(off) * edge, dd = dir(s); me.x -= dd[1] * q; me.z += dd[0] * q; off -= q; if (onB || true) st.v = Math.min(st.v, onB ? 10 : 6); }
        if (!onB && st.v > 1 && ctx.player.clear && !ctx.player.clear(me.x, me.z, gy(me.x, me.z))) { const dd = dir(s), q = (Math.sign(off) || 1) * Math.min(4.5 * dt, Math.abs(off)); me.x -= dd[1] * q; me.z += dd[0] * q; st.v = Math.max(3.5, st.v - 26 * dt); } // (a tree or a rock beside the trail)
        const was = st.s; st.s = s; st.off = off;
        if (st.up > 0) { st.vy -= 15.5 * dt; st.up += st.vy * dt; if (st.up <= 0) { st.up = 0; st.vy = 0; } }
        if (racing) {
          for (const l of logs) if (!l.hit && was < l.s && s >= l.s) { if (st.up < .55) { l.hit = true; st.stumble = .8; st.v *= .32; st.hits++; ctx.sound('knock'); H.msg('Too low!', 700); } else { const q = ctx.screenOf(new V3(me.x, me.n.position.y + 4.4, me.z)); st.spur = Math.min(1, st.spur + .07); if (!q.behind) H.pop(q.x, q.y, 'Clean!'); } }
          for (const c of carrots) if (!c.gone && Math.hypot(c.x - me.x, c.z - me.z) < 1.9) { c.gone = true; c.n.setEnabled(false); st.got++; st.spur = Math.min(1, st.spur + .5); ctx.note(880, 'bell'); const q = ctx.screenOf(new V3(c.x, c.n.position.y + 1, c.z)); if (!q.behind) H.pop(q.x, q.y, '+ Spur'); }
          if (s >= LEN) finish();
        }
        me.v = st.v; const low = sink(me, me.x, me.z); me.up = (me.up || 0) + (low - (me.sw || 0)) * 0; me.sw = (me.sw || 0) + (low - (me.sw || 0)) * Math.min(1, dt * 7); me.up = me.sw + st.up + (wet ? .07 * Math.sin(st.t * 5) : 0); me.tilt = st.up > 0 ? clamp(st.vy * .05, -.28, .3) : st.stumble > .4 ? -.16 : 0; ctx.player.ride();
        puff.emitter.set(me.x, gy(me.x, me.z) + (wet ? d - .1 : .1), me.z); puff.emitRate = st.up > 0 || st.v < 3 ? 0 : wet ? 130 : over ? 70 : 30 + (st.spurring ? 50 : 0); const c = wet ? [.86, .94, 1, .7] : [.5, .4, .28, .34]; puff.color1.set(...c); puff.color2.set(c[0] * .9, c[1] * .9, c[2] * .9, c[3] * .7); puff.colorDead.set(c[0], c[1], c[2], 0);
      }
      function rivals(dt) {
        for (const r of riders) {
          const [x, z] = spot(r.s, r.off), wet = depth(x, z) > .5, racing = st.phase !== 'ready', gap = r.s - st.s; // they wait a little when far ahead and push when behind, the Sheriff most
          const pace = r.base * (1 + .012 * Math.sin(st.t * .5 + r.ph)) * clamp(1 - gap * .0034 * r.nerve, .88, 1 + .085 * r.nerve), want = !racing ? 0 : r.done ? 5 : wet ? V.swim * .98 : pace; r.v += clamp(want - r.v, -14 * dt, 4.6 * dt); const was = r.s; r.s += r.v * dt;
          if (Math.random() < dt * .5) r.want = clamp(r.want + (Math.random() - .5) * 4, -3.4, 3.4); let goal = bridge(x, z) !== null || bridge(...spot(r.s + 9, 0)) !== null ? clamp(r.want, -1.3, 1.3) : r.want; for (const q of riders) if (q !== r && Math.abs(q.s - r.s) < 4.5 && Math.abs(q.off - r.off) < 2.1) goal += (r.off >= q.off ? 1 : -1) * 1.6; r.off += clamp(goal - r.off, -1.5 * dt, 1.5 * dt); // (they keep out of each other's way)
          if (r.up <= 0 && logs.some(l => r.s < l.s && l.s - r.s < r.v * .37)) { r.vy = 6.2; r.up = .01; } if (r.up > 0) { r.vy -= 15.5 * dt; r.up += r.vy * dt; if (r.up < 0) r.up = r.vy = 0; }
          if (st.phase === 'race' && Math.abs(r.s - st.s) < 3.1 && Math.abs(r.off - st.off) < 1.75) { const k = (st.off >= r.off ? 1 : -1), d = dir(st.s), m = (1.75 - Math.abs(r.off - st.off)) * Math.min(1, dt * 9); me.x += d[1] * k * m * .6; me.z -= d[0] * k * m * .6; r.off -= k * m * .5; if (!r.bump) { r.bump = 1; ctx.sound('knock'); } } else r.bump = 0; // shoulder to shoulder
          if (!r.done && r.s >= LEN) r.done = st.el; const q = spot(r.s, r.off); r.h.x = q[0]; r.h.z = q[1]; r.h.h = yawAt(r.s + 1); r.h.v = r.v; const low = sink(r.h, q[0], q[1]); r.sw = (r.sw || 0) + (low - (r.sw || 0)) * Math.min(1, dt * 7); r.h.up = r.sw + r.up; r.h.tilt = r.up > 0 ? clamp(r.vy * .05, -.28, .3) : 0; ctx.player.seat(r.h);
        }
      }
      function finish() {
        if (st.phase !== 'race') return; st.phase = 'done'; keys.shift = false; const boss = riders[0], won = !boss.done, place = 1 + riders.filter(r => r.done || r.s >= LEN).length; st.place = place; H.meter(null); H.hint(''); ctx.sound(won ? 'gamewin' : 'flag'); H.msg(place === 1 ? 'You win!' : nth(place), 1500, clock(st.el)); ui.forEach(b => { b.style.display = 'none'; });
        const time = +st.el.toFixed(2); st.end = setTimeout(() => ctx.finish({ time, finished: true, passed: won, kicker: `${nth(place)} place`, extra: won ? (place === 1 ? 'First home. The Sheriff would like a word with his horse. ' : 'You beat the Sheriff. ') + (st.hits ? `Logs hit: ${st.hits}.` : 'Not one log touched.') : `The Sheriff was ${(time - boss.done).toFixed(1)} s ahead. Jump clean, pick up carrots and spur on the straights.` }), 1900);
      }
      const cam = { p: null, t: null, fov: .92 };
      function camera(dt) {
        const up = canvas.clientHeight > canvas.clientWidth, a = me.h + clamp(wrap(yawAt(st.s + 9) - me.h), -.7, .7) * .55, s = Math.sin(a), c = Math.cos(a), y = me.n.position.y - st.up * .55, gx = me.x - s * 8.6, gz = me.z - c * 8.6, W = Math.max(gy(gx, gz) + depth(gx, gz), y);
        const p = new V3(gx, W + 4.9, gz), t = new V3(me.x + s * 9, y + 2.4, me.z + c * 9), k = cam.p ? 1 - Math.exp(-6 * dt) : 1; if (cam.p) { const m = new V3(me.x - cam.hx, y - cam.hy, me.z - cam.hz); cam.p.addInPlace(m); cam.t.addInPlace(m); cam.p = V3.Lerp(cam.p, p, k); cam.t = V3.Lerp(cam.t, t, k); } else { cam.p = p; cam.t = t; } cam.hx = me.x; cam.hy = y; cam.hz = me.z;
        cam.fov += ((st.spurring ? 1.08 : .92) - cam.fov) * Math.min(1, dt * 4); const A = ctx.toLocal(cam.p), Q = ctx.toLocal(cam.t); ctx.look([A.x, A.y, A.z], [Q.x, Q.y, Q.z], cam.fov * (up ? .68 : 1));
      }
      ctx.player.mount(me); player(0); rivals(0); H.title(def.title || G.title); H.info('One lap · beat the Sheriff'); H.hint(touch ? 'Slide your thumb to steer' : '<kbd>A</kbd> <kbd>D</kbd> steer · <kbd>Space</kbd> jump · <kbd>Shift</kbd> spur'); camera(1);
      return {
        update(dt) {
          dt = Math.min(dt, .05); st.t += dt;
          if (st.phase === 'ready') { const n = 3 - Math.floor(st.t - .6); if (st.t > .6 && n !== st.last && n > 0) { st.last = n; H.msg(String(n), 700); ctx.note(440, 'bell'); } if (n === 3 && st.last === 3 && st.t > .6 && !st.said) { st.said = true; H.msg('3', 700); ctx.note(440, 'bell'); } if (st.t > 3.6) { st.phase = 'race'; H.msg('Ride!', 800); ctx.note(880, 'bell'); } }
          if (st.phase === 'race') st.el += dt;
          const h = dt > .026 ? 2 : 1; for (let i = 0; i < h; i++) { player(dt / h); rivals(dt / h); }
          for (const c of carrots) if (!c.gone) c.n.rotation.y += dt * 2.2; for (const l of logs) if (l.hit && l.n.rotation.x < .5) { l.n.rotation.x += dt * 2; l.n.position.y -= dt * .3; }
          if (st.phase === 'race') { const pl = 1 + riders.filter(r => r.s > st.s).length; if (pl !== st.place) { if (st.el > 3) { ctx.note(pl < st.place ? 700 : 300, 'lantern'); H.msg(nth(pl), 600); } st.place = pl; } H.info(`${nth(st.place)} · ${clock(st.el)} · ${Math.max(0, Math.round(LEN - st.s))} m to go`); H.meter({ label: st.spurring ? 'Spur!' : st.spur >= .99 ? 'Spur ready' : 'Spur', fill: st.spur }); }
          camera(dt);
        },
        key(e, down) { const k = e.key.toLowerCase(); if (k === ' ' || k === 'arrowup' || k === 'w') { if (down && !e.repeat) jump(); return true; } if (['a', 'd', 's', 'arrowleft', 'arrowright', 'arrowdown', 'shift'].includes(k)) { keys[k] = down; return true; } },
        pointer(evt) { const T = B.PointerEventTypes, x = evt.event?.clientX ?? scene.pointerX; if (evt.type === T.POINTERDOWN) { drag.on = true; drag.x = x; drag.v = 0; } else if (evt.type === T.POINTERMOVE && drag.on) { drag.v = clamp((x - drag.x) / 62, -1, 1); if (Math.abs(x - drag.x) > 80) drag.x = x - Math.sign(x - drag.x) * 80; } else if (evt.type === T.POINTERUP) { drag.on = false; drag.v = 0; } },
        _test: { st, me, riders, logs, carrots, LEN, at, dir, yawAt, keys, jump, project, depth, drag },
        dispose() { clearTimeout(st.end); ui.forEach(b => b.remove()); H.meter(null); puff.particleTexture?.dispose(); puff.dispose(); ctx.player.dismount(); }
      };
    }
  };
  window.RebelGames.register('valleyrace', G);
})();
