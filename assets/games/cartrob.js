// Rob the Cart (Dec 24, Sherwood): the Sheriff's toll cart rolls down the wood road under a bough. Drop onto it at the
// right moment, then work at the strongbox while the guard looks ahead, and keep still while he looks back. The box open:
// off with the sack. Five carts, each a little quicker, its guard more restless; three slips end the day. One button.
// def: { road: [[x, z], ...] world points in driving order, bough: [x, z, y] where you sit (y = the bark's top), pass }
(function () {
  const G = {
    title: 'Rob the Cart', moves: true,
    howTo: { lines: ['You wait on the bough. Press as the cart comes under you: the marker in the gold.', 'On the cart, <b>hold</b> to work the lock while the guard looks ahead.', 'When he stirs, let go. Hold while he looks back and you are caught.', 'Open the box before the cart reaches the toll booth. Five carts; three slips and the day is over.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, scene = ctx.scene, def = ctx.def, V3 = B.Vector3, CARTS = 5, BED = 1.52, BACK = 2.75;
      const P = def.road.map(p => [+p[0], +p[1]]), cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const raw = s => { let i = 1; while (i < P.length - 1 && cum[i] < s) i++; const u = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]; };
      const at = s => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const p = raw(s + k * 1.4); x += p[0]; z += p[1]; } return [x / 5, z / 5]; }; // (its corners rounded)
      const dir = s => { const a = at(s - .8), b = at(s + .8), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
      const [bx, bz, by] = def.bough; let sb = 0; for (let s = 0, bd = 1e9; s < cum[cum.length - 1]; s += .25) { const p = at(s), d = Math.hypot(p[0] - bx, p[1] - bz); if (d < bd) { bd = d; sb = s; } }
      const END = cum[cum.length - 1] - 10, gy = (x, z) => ctx.ground(x, z);
      const st = { phase: 'ready', t: 1.2, cart: 0, lives: 3, score: 0, got: 0, s: 0, v: 0, held: false, eat: false, prog: 0, g: 'away', gt: 2, gy: 0, look: 0, perfect: false, from: null, to: null, cam: null, clip: '' };
      // the cart, its two horses, the driver and the guard who rides behind him
      const own = t => { const n = ctx.kit(t); n.parent = null; n.metadata = n.metadata || {}; return n; };
      const cart = own('sher_cart'), wheels = [[-1.5, -1.35, .85], [1.5, -1.35, .85], [-1.55, 1.75, 1.05], [1.55, 1.75, 1.05]].map(([x, z, r]) => { const w = ctx.kit('sher_cart_wheel', cart); w.position.set(x, r, z); w.scaling.setAll(r); return [w, r]; });
      const team = ['sher_horse_grey', 'sher_horse_bay'].map(own); team.forEach(n => window.SamuraiKit.horseTack?.(n, scene));
      const driver = ctx.kit('sher_guard_seat', cart); driver.position.set(0, 1.78, -1.5); ctx.guard?.(driver, { sit: true });
      const guard = ctx.kit('sher_guard', cart); guard.position.set(0, BED, -.75); guard.scaling.setAll(.92); ctx.guard?.(guard, { spear: true, still: true });
      const mat = (k, c, a) => ctx.mat('cr_' + k, n => { const m = new B.StandardMaterial(n, scene); m.disableLighting = true; m.emissiveColor = new B.Color3(...c); m.alpha = a; m.alphaMode = B.Engine.ALPHA_ADD; m.backFaceCulling = false; return m; });
      const ring = B.MeshBuilder.CreateTorus('crRing', { diameter: 2.1, thickness: .13, tessellation: 32 }, scene); ctx.add(ring); ring.parent = cart; ring.position.set(0, BED + .08, BACK); ring.material = mat('gold', [1, .8, .3], .8);
      // his gaze: a red fan over the back of the cart while he looks
      const gaze = B.MeshBuilder.CreateCylinder('crGaze', { height: 4.6, diameterTop: .3, diameterBottom: 3.4, tessellation: 18, cap: B.Mesh.NO_CAP }, scene); ctx.add(gaze); gaze.parent = cart; gaze.position.set(0, BED + 1.9, 1.55); gaze.rotation.x = -1.23; gaze.material = mat('red', [1, .16, .1], .26); gaze.setEnabled(false);
      const sack = B.MeshBuilder.CreateSphere('crSack', { diameter: 1, segments: 10 }, scene); ctx.add(sack); sack.parent = null; sack.scaling.set(.8, .95, .7); sack.material = ctx.mat('crSackM', n => { const m = new B.StandardMaterial(n, scene); m.diffuseColor = new B.Color3(.72, .55, .3); m.emissiveColor = new B.Color3(.16, .11, .05); m.specularColor = B.Color3.Black(); return m; }); sack.setEnabled(false);
      for (const m of [ring, gaze, sack]) m.isPickable = false;
      const cartYaw = () => { const d = dir(st.s); return Math.atan2(-d[0], -d[1]); }; // (its front is local -z)
      const onCart = (lz, ly) => { const p = at(st.s), d = dir(st.s); return new V3(p[0] - d[0] * lz, gy(p[0], p[1]) + ly, p[1] - d[1] * lz); };
      const stand = (w, yaw) => { const l = ctx.toLocal(w); ctx.player.place(l.x, l.z, yaw - (def._yaw || 0)); ctx.player.float(w.y); };
      const clip = (n, o = {}) => { const k = n + (o.loop ? 1 : 0); if (st.clip === k) return true; if (!ctx.player.has(n)) { if (st.clip !== 'idle') { st.clip = 'idle'; ctx.player.idle(); } return false; } st.clip = k; ctx.player.clip(n, o); return true; };
      function layCart() {
        const put = (n, s) => { const p = at(s), d = dir(s); n.position.set(p[0], gy(p[0], p[1]), p[1]); n.rotation.set(0, Math.atan2(-d[0], -d[1]), 0); };
        put(cart, st.s); put(team[0], st.s + 8.3); put(team[1], st.s + 4.4);
      }
      const hud = () => { H.score(st.score); H.info(`Cart ${Math.min(st.cart + 1, CARTS)} / ${CARTS} · ${'♥'.repeat(st.lives)}${'♡'.repeat(3 - st.lives)}`); };
      function newCart(first) {
        st.phase = 'wait'; st.s = Math.max(1, sb - (first ? 19 : 16)); st.v = 2.7 + st.cart * .3; st.prog = 0; st.g = 'away'; st.gt = 99; st.perfect = false; st.clip = ''; sack.setEnabled(false); gaze.setEnabled(false); guard.rotation.y = 0; st.gy = 0; ring.setEnabled(true);
        stand(new V3(bx, by - .48, bz), Math.PI / 2); clip('sit_idle', { loop: true }); H.meter(null); hud(); H.hint(window.VillageTouch?.on ? 'Tap as the cart comes under you' : 'Press <kbd>Space</kbd> or click as the cart comes under you');
      }
      const gap = () => sb - (st.s - BACK), lead = () => st.v * .5, OK = 1.5; // how far the back of the cart is from under the bough
      function drop() {
        if (st.phase !== 'wait') return; const off = gap() - lead(), ok = Math.abs(off) < OK; st.phase = 'fall'; st.t = 0; st.ok = ok; st.perfect = Math.abs(off) < .5; st.from = new V3(bx, by - .48, bz); H.meter(null); ctx.sound('whoosh'); clip('jump', { from: .9, speed: 1.4 });
      }
      function slip(word, sub) {
        st.lives--; hud(); H.msg(word, 1500, sub); ctx.sound('thock'); H.meter(null); gaze.setEnabled(false); ring.setEnabled(false); st.phase = 'slip'; st.t = 0; st.from = ctx.player.world(); const d = dir(st.s), p = at(st.s - 5); st.to = new V3(p[0] + d[1] * 3, 0, p[1] - d[0] * 3); st.to.y = gy(st.to.x, st.to.z); st.clip = '';
      }
      function win() {
        const left = Math.max(0, Math.round(END - st.s)), pts = 100 + (st.perfect ? 20 : 0) + left; st.got++; st.score += pts; ctx.sound('gamewin'); H.msg('Got it!', 1300, st.perfect ? 'A perfect drop' : ''); H.meter(null); gaze.setEnabled(false); hud();
        const w = ctx.player.world(), sp = ctx.screenOf(w.add(new V3(0, 3, 0))); if (!sp.behind) H.pop(sp.x, sp.y, '+' + pts);
        st.phase = 'off'; st.t = 0; st.from = w; const d = dir(st.s), p = at(st.s - 2); st.to = new V3(p[0] + d[1] * 4, 0, p[1] - d[0] * 4); st.to.y = gy(st.to.x, st.to.z); sack.setEnabled(true); st.clip = '';
      }
      function end() { st.phase = 'done'; ctx.player.float(null); H.hint(''); H.meter(null); ctx.finish({ score: st.score, passed: st.score >= (def.pass || 300), extra: `${st.got} of ${CARTS} carts robbed. ${st.got >= CARTS ? 'The Sheriff will be walking to work.' : st.got ? 'The rest of his gold reached the booth.' : 'Listen for the guard: he always stirs first.'}` }); }
      const press = down => {
        if (!down) { st.held = false; st.eat = false; return; }
        if (st.phase === 'wait') { st.eat = true; drop(); } else if (!st.eat) st.held = true;
      };
      function camera(dt) {
        let p, t;
        if (st.phase === 'wait' || st.phase === 'fall' || st.phase === 'ready') { const d = dir(sb); p = new V3(bx + d[0] * 11 + d[1] * 7, by + 1.4, bz + d[1] * 11 - d[0] * 7); t = new V3(bx - d[0] * 2, 5, bz - d[1] * 2); }
        else { const c = onCart(BACK + 5.6, 0), d = dir(st.s), f = onCart(-1.2, 2.6); p = new V3(c.x + d[1] * 2.6, c.y + 5.3, c.z - d[0] * 2.6); t = f; }
        const k = st.cam ? 1 - Math.exp(-dt * (st.phase === 'ride' ? 6 : 4)) : 1; st.cam = st.cam || { p: p.clone(), t: t.clone() }; st.cam.p = V3.Lerp(st.cam.p, p, k); st.cam.t = V3.Lerp(st.cam.t, t, k);
        const a = ctx.toLocal(st.cam.p), b = ctx.toLocal(st.cam.t); ctx.look([a.x, a.y, a.z], [b.x, b.y, b.z], .85);
      }
      H.title(def.title || 'Rob the Cart'); hud(); st.s = Math.max(1, sb - 19); layCart(); newCart(true); st.phase = 'ready';
      return {
        update(dt) {
          if (st.phase === 'done') return; st.t += dt;
          if (st.phase === 'ready') { if (st.t > 1.9) st.phase = 'wait'; }
          else if (st.phase !== 'slip' || st.t < 3) st.s = Math.min(cum[cum.length - 1] - 9, st.s + st.v * dt);
          layCart(); for (const [w, r] of wheels) w.rotation.x -= (st.phase === 'ready' ? 0 : st.v) * dt / r;
          const up = Math.atan2(dir(st.s)[0], dir(st.s)[1]);
          if (st.phase === 'wait') {
            const g = gap(), c = .5 - lead() / 18, z = OK / 18; H.meter({ label: 'Drop', value: .5 - g / 18, zone: [c - z, c + z] }); const k = 1 + .1 * Math.sin(performance.now() / 120); ring.scaling.set(k, 1, k);
            if (g - lead() < -OK - 1.2) { st.from = null; slip('Too late', 'The cart went by'); }
          } else if (st.phase === 'fall') {
            const u = Math.min(1, st.t / .5), e = u * u, to = st.ok ? onCart(BACK, BED) : new V3(bx, gy(bx, bz), bz); stand(new V3(st.from.x + (to.x - st.from.x) * u, st.from.y + (to.y - st.from.y) * e, st.from.z + (to.z - st.from.z) * u), up);
            if (u >= 1) { if (!st.ok) slip('Missed!', 'You landed on the road'); else { st.phase = 'ride'; st.v = 1.9 + st.cart * .15; st.g = 'away'; st.gt = 1.5; ring.setEnabled(false); ctx.sound('thock'); H.msg(st.perfect ? 'Perfect!' : 'You are on', 800); H.hint(window.VillageTouch?.on ? '<b>Hold the screen</b> to work the lock · let go when the guard stirs' : '<b>Hold</b> <kbd>Space</kbd> or the mouse to work the lock · let go when the guard stirs'); } }
          } else if (st.phase === 'ride') {
            stand(onCart(BACK + .3, BED), up); const need = 3.8 + st.cart * .5, held = st.held;
            if (clip('game_plant', { loop: true })) { const g = ctx.player.group('game_plant'); if (g) g.speedRatio = held ? 1.7 : .02; }
            if ((st.gt -= dt) <= 0) {
              if (st.g === 'away') { st.g = 'stir'; st.gt = Math.max(.42, .75 - st.cart * .07); ctx.note(660, 'bell'); const sp = ctx.screenOf(guard.getAbsolutePosition().add(new V3(0, 3.6, 0))); if (!sp.behind) H.pop(sp.x, sp.y, '?', true); }
              else if (st.g === 'stir') { st.g = 'look'; st.look = 0; st.gt = .9 + Math.random() * .7; gaze.setEnabled(true); }
              else { st.g = 'away'; st.gt = 1.1 + Math.random() * (2.1 - st.cart * .2); gaze.setEnabled(false); }
            }
            const want = st.g === 'look' ? Math.PI : st.g === 'stir' ? .7 : 0; st.gy += (want - st.gy) * Math.min(1, dt * 11); guard.rotation.y = st.gy;
            if (st.g === 'look') { st.look += dt; if (held && st.look > .16) { slip('Caught!', 'He looked back'); hud(); camera(dt); return; } }
            if (held && st.g !== 'look') { st.prog += dt / need; if (Math.floor(st.prog * 9) !== st.tick) { st.tick = Math.floor(st.prog * 9); ctx.note(300 + st.prog * 260, 'lantern'); } }
            H.meter({ label: st.g === 'look' ? 'KEEP STILL' : st.g === 'stir' ? 'Let go…' : 'Hold', fill: st.prog });
            if (st.prog >= 1) win(); else if (st.s >= END) slip('Too slow', 'The cart reached the booth');
          } else if (st.phase === 'off' || st.phase === 'slip') {
            if (st.from) { const u = Math.min(1, st.t / .75), a = st.from, b = st.to; stand(new V3(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + Math.sin(u * Math.PI) * 1.5, a.z + (b.z - a.z) * u), up + (st.phase === 'off' ? -.9 * u : 0));
              if (u < 1) clip('jump', { from: .9, speed: 1.3 }); else if (st.phase === 'off') clip('game_cheer'); else clip('hit_react'); }
            if (sack.isEnabled()) { const w = ctx.player.world(); sack.position.set(w.x, w.y + 3.95 + .1 * Math.sin(st.t * 6), w.z); sack.rotation.y = st.t * 1.4; }
            if (st.t > 2.3) { if (st.phase === 'off') st.cart++; if (st.lives <= 0 || st.cart >= CARTS) return end(); st.cam = null; newCart(); }
          }
          camera(dt);
        },
        key(e, down) { if (e.repeat) return; if (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'o') press(down); },
        pointer(evt) { const T = B.PointerEventTypes; if (evt.type === T.POINTERDOWN) press(true); else if (evt.type === T.POINTERUP) press(false); },
        _test: { st, press, gap, lead, cart, END: () => END },
        dispose() { ctx.player.float(null); H.meter(null); }
      };
    }
  };
  window.RebelGames.register('cartrob', G);
})();
