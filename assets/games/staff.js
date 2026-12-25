// Staff Fight (Dec 24, Sherwood): two of you on a log over the river. The guard's staff goes up (block high) or down
// (hop); block in time and he is open: strike. Knock his balance out and he is in the water. Five guards, each quicker,
// the later ones feint. The Rebel's staff runs through both fists in every move, so any Rebel can hold it.
// def: { y (the log's top, world), origin [x, z] (the log's middle, world; it runs along the frame's x), pass, half (how far each stands from the middle) }
(function () {
  const FOES = [['The New Boy', 3, 1, 1.35, 0], ['The Cook’s Brother', 3, .84, 1.15, 0], ['Corporal Thistle', 4, .72, 1, .16], ['Sergeant Bracken', 4, .62, .85, .24], ['The Champion of the Yard', 5, .54, .7, .3]];
  const G = {
    title: 'Staff Fight on the Log', moves: true,
    howTo: { lines: ['His staff goes up: block <b>high</b> (↑ or W). It goes down: <b>hop</b> (↓ or S). Wait for the swing, too early does not count.', 'A good block leaves him open for a moment: <b>strike</b> (Space).', 'Each hit costs balance. Out of balance is into the river.', 'From the third guard on, some swings are feints. A feint stops half way: leave it alone.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, scene = ctx.scene, def = ctx.def, V3 = B.Vector3, O = ctx.toLocal(new V3(def.origin?.[0] ?? 0, 0, def.origin?.[1] ?? 0)), OX = def.origin ? O.x : 0, OZ = def.origin ? O.z : 0, Y = ctx.toLocal(new V3(0, def.y ?? .72, 0)).y, D = def.half || 1.75, MAX = 4;
      const st = { phase: 'intro', t: 0, foe: 0, hp: MAX, ehp: 3, score: 0, beat: 0, att: null, next: 1.6, open: 0, lean: 0, elean: 0, move: 0, shake: 0, fall: null };
      const mat = (k, c, em) => ctx.mat('st_' + k, n => { const m = new B.StandardMaterial(n, scene); m.diffuseColor = new B.Color3(...c); m.emissiveColor = new B.Color3(...(em || [0, 0, 0])); m.specularColor = new B.Color3(.1, .1, .1); return m; });
      const wood = mat('wood', [.5, .33, .17], [.05, .03, .01]), hot = mat('hot', [1, .5, .15], [.95, .4, .08]), gold = mat('gold', [1, .8, .3], [.9, .65, .15]);
      const rod = m => { const s = B.MeshBuilder.CreateCylinder('stStaff', { height: 3.7, diameter: .13, tessellation: 8 }, scene); ctx.add(s); s.isPickable = false; s.material = m; s.rotationQuaternion = new B.Quaternion(); return s; };
      const mine = rod(wood), his = rod(wood); let keepDir = new V3(.4, .8, .2).normalize();
      const foe = ctx.kit('sher_guard_staff'); foe.scaling.setAll(1.02); const him = ctx.guard?.(foe, { staff: his }) || {}; // (both his fists on the staff, whatever it does)
      const UP = V3.Up(), aim = (s, c, d) => { const n = d.clone().normalize(); s.position.copyFrom(c); const ax = V3.Cross(UP, n), dot = Math.max(-1, Math.min(1, V3.Dot(UP, n))); if (ax.length() < 1e-4) s.rotationQuaternion.copyFrom(B.Quaternion.Identity()); else B.Quaternion.RotationAxisToRef(ax.normalize(), Math.acos(dot), s.rotationQuaternion); };
      const pads = document.createElement('div'); pads.style.cssText = 'position:absolute;left:50%;bottom:66px;transform:translateX(-50%);display:flex;gap:10px;pointer-events:auto';
      const pad = (t, w, fn) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = t; b.style.cssText = `width:${w}px;height:56px;border-radius:12px;border:1px solid #c9a24a;background:rgba(14,18,12,.86);color:#ffe9b0;font:700 14px Georgia,serif;touch-action:none;cursor:pointer`; b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); fn(); }; pads.appendChild(b); };
      pad('↑ High', 84, () => block('high')); pad('STRIKE', 100, () => strike()); pad('↓ Hop', 84, () => block('low')); document.getElementById('gameHud').appendChild(pads);
      const tell = document.createElement('div'); tell.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font:700 34px Georgia,serif;color:#ffcf6a;text-shadow:0 2px 8px #000;pointer-events:none;opacity:0'; document.getElementById('gameHud').appendChild(tell);
      const hud = () => { H.score(st.score); H.info(`${FOES[st.foe]?.[0] || ''} ${'●'.repeat(Math.max(0, st.ehp))} · you ${'●'.repeat(Math.max(0, st.hp))}${'○'.repeat(MAX - Math.max(0, st.hp))}`); };
      const stance = () => ctx.player.clip('fight_idle', { loop: true });
      const act = (n, o, back) => { ctx.player.clip(n, o); st.move = back; };
      function bout() { const f = FOES[st.foe]; st.ehp = f[1]; st.att = null; st.open = 0; st.next = 1.5; st.fall = null; st.elean = st.lean = 0; st.phase = 'fight'; foe.setEnabled(true); his.setEnabled(true); mine.setEnabled(true); foe.position.y = Y; foe.rotation.z = 0; ctx.player.float(def.y ?? .72); ctx.player.place(OX + D, OZ, -Math.PI / 2); stance(); hud(); H.msg(f[0], 1300, st.foe === 0 ? 'on the log' : st.foe === 2 ? 'watch for feints' : ''); }
      function block(side) {
        if (st.phase !== 'fight') return; const a = st.att;
        if (side === 'high') act(ctx.player.has('game_block') ? 'game_block' : 'elbow_punch', { speed: 1.7, from: .22 }, .55); else act('jump', { speed: 1.7, from: .5 }, .62);
        if (!a || a.done || a.met) return; if (a.feint) { a.met = true; st.open = 0; H.msg('A feint!', 500); st.next = .35; return; }
        if (side !== a.side) { H.msg(a.side === 'high' ? 'It was high' : 'It was low', 500); return; } if (a.t < a.wind * .5) { H.msg('Too early', 450); return; }
        a.met = a.done = true; a.back = 0; st.open = Math.max(.7, 1.05 - st.foe * .07); st.score += a.t >= a.wind ? 5 : 2; ctx.sound(side === 'high' ? 'clang' : 'whoosh'); H.msg(a.t >= a.wind ? 'Perfect!' : side === 'high' ? 'Blocked' : 'Over it', 450); st.elean = -.16; hud();
      }
      function strike() {
        if (st.phase !== 'fight') return; const n = ['cross_punch', 'hook_punch', 'jab'][Math.floor(st.t * 7) % 3]; act(n, { speed: 1.7 }, .5);
        if (st.open <= 0) { if (st.att && !st.att.done) return; H.msg('He is ready for it', 450); return; }
        st.open = 0; st.ehp--; st.score += 5; ctx.sound('thock'); st.elean = -.42; hud(); const p = foe.getAbsolutePosition().add(new V3(0, 3.4, 0)), sp = ctx.screenOf(p); if (!sp.behind) H.pop(sp.x, sp.y, 'Whack!');
        if (st.ehp <= 0) { st.beat++; st.score += 100 + 10 * st.hp; st.phase = 'win'; st.t0 = st.t; st.fall = 'foe'; ctx.sound('splash'); H.msg('Splash!', 1300, FOES[st.foe][0] + ' is in the river'); hud(); }
      }
      function hurt() { st.hp--; st.lean = .3; st.shake = .3; ctx.sound('thock'); act('hit_reaction', { speed: 1.4 }, .6); H.msg(st.hp > 0 ? 'Hit!' : 'Splash!', 700); hud(); if (st.hp <= 0) { st.phase = 'lose'; st.t0 = st.t; st.fall = 'me'; ctx.sound('splash'); } }
      function end() { st.phase = 'done'; pads.remove(); tell.remove(); ctx.player.float(null); ctx.finish({ score: st.score, passed: st.score >= (def.pass || 200), extra: `${st.beat} of ${FOES.length} guards in the river. ${st.beat >= FOES.length ? 'The fish have asked for helmets.' : 'Wait for the swing, then answer it.'}` }); }
      const camera = () => { const k = st.shake > 0 ? st.shake * .25 : 0, up = innerHeight > innerWidth; ctx.look([OX + Math.sin(st.t * 60) * k, Y + 2.9 + Math.cos(st.t * 53) * k, OZ + (up ? 11.5 : 9)], [OX, Y + (up ? 1.1 : 1.75), OZ], .8); };
      H.title(def.title || 'Staff Fight'); H.hint(window.VillageTouch?.on ? 'Block high, hop low, then strike while he is open' : '<kbd>↑</kbd> block high · <kbd>↓</kbd> hop · <kbd>Space</kbd> strike while he is open'); ctx.player.float(def.y ?? .72); ctx.player.place(OX + D, OZ, -Math.PI / 2); stance(); hud();
      const obs = scene.onBeforeRenderObservable.add(() => { // after the moves: the staff through both fists
        if (st.phase === 'done') return; const R = ctx.player.grip('Right'), L = ctx.player.grip('Left'); let c, d;
        if (R && L) { d = R.p.subtract(L.p); c = V3.Center(R.p, L.p); if (d.length() < .22) d = keepDir.clone(); else { d.normalize(); if (V3.Dot(d, keepDir) < 0) d.scaleInPlace(-1); keepDir = V3.Lerp(keepDir, d, .5).normalize(); d = keepDir; } } else { const p = ctx.player.pos(); c = p.add(new V3(-.7, 1.9, 0)); d = new V3(.2, 1, .3); } aim(mine, c, d);
      });
      return {
        update(dt) {
          st.t += dt; if (st.phase === 'done') return; camera(); if (st.shake > 0) st.shake -= dt;
          st.lean += (0 - st.lean) * Math.min(1, dt * 4); st.elean += (0 - st.elean) * Math.min(1, dt * 3.5);
          if (st.phase === 'intro' && st.t > .9) bout();
          if (st.move > 0 && (st.move -= dt) <= 0 && st.phase === 'fight') stance();
          const bob = Math.sin(st.t * 2.6), a = st.att; let ang = .5, cy = 1.75, lift = 0; // his staff: its angle in the picture, its height
          if (st.phase === 'fight') {
            const f = FOES[st.foe]; if (st.open > 0) st.open -= dt;
            if ((!a || a.done) && st.open <= 0 && (st.next -= dt) <= 0) { st.att = { side: Math.random() < .5 ? 'high' : 'low', t: 0, wind: f[2] * (.9 + Math.random() * .3), feint: Math.random() < f[4], done: false }; }
            else if (a && !a.done) { a.t += dt; if (a.feint && a.t > a.wind + .12) { a.done = true; st.next = .4; } else if (a.t > a.wind + .2) { a.done = true; hurt(); st.next = f[3]; } }
            else if (a?.done && a.back === 0) { a.back = 1; st.next = f[3] * (.7 + Math.random() * .6); }
          }
          const w = a && !a.done ? Math.min(1, a.t / a.wind) : 0, sw = a && !a.done && a.t > a.wind && !a.feint ? Math.min(1, (a.t - a.wind) / .2) : 0;
          if (w) { if (a.side === 'high') { ang = .5 + 1.0 * w - 2.3 * sw; cy = 1.75 + 1.5 * w - .7 * sw; lift = w; } else { ang = .5 + 1.0 * w + .1 * sw; cy = 1.75 - 1.05 * w; lift = -w; } }
          his.material = w > .15 && !(a.feint && w > .85) ? hot : st.open > 0 ? gold : wood;
          if (st.fall !== 'foe') { const go = him.real ? .95 * sw : .55 * sw * (a?.side === 'low' ? 1 : .6); foe.position.set(OX - D + go + st.elean, Y + (lift < 0 ? -.12 * w : 0), OZ); foe.rotation.set(0, -Math.PI / 2, 0); foe.rotation.z = 0; foe.rotation.x = -st.elean * .9 - .1 * lift + .02 * bob; aim(his, new V3(OX - D + (him.real ? .62 - (lift < 0 ? .1 * w : 0) + 1.08 * sw : .55 + 1.15 * sw) + st.elean, Y + cy, OZ + .08), new V3(Math.cos(ang), Math.sin(ang), .25)); }
          tell.style.opacity = w > .12 && !a.done ? 1 : 0; if (w) { const sp = ctx.screenOf(ctx.toWorld(OX - D, Y + 4.6, OZ)); tell.style.left = sp.x + 'px'; tell.style.top = sp.y + 'px'; tell.textContent = a.side === 'high' ? '↑' : '↓'; }
          if (st.phase === 'win' || st.phase === 'lose') {
            const u = Math.min(1, (st.t - st.t0) / .9), y = Y - 4.2 * u * u + .6 * Math.sin(u * Math.PI);
            if (st.fall === 'foe') { foe.position.set(OX - D - .4 * u, y, OZ + 2.1 * u); foe.rotation.x = 1.4 * u; his.position.y = y + 1; if (u >= 1) { foe.setEnabled(false); his.setEnabled(false); } if (st.t - st.t0 > .5 && !st.cheer) { st.cheer = true; act('game_cheer', {}, 9); } }
            else { ctx.player.place(OX + D + .3 * u, OZ + 2.3 * u, -Math.PI / 2); ctx.player.float((def.y ?? .72) - 3 * u * u); if (u >= 1) mine.setEnabled(false); }
            if (st.t - st.t0 > 2.2) { st.cheer = false; if (st.phase === 'lose') return end(); st.foe++; if (st.foe >= FOES.length) { st.foe = FOES.length - 1; return end(); } st.hp = Math.min(MAX, st.hp + 2); bout(); }
          } else if (st.lean > .02) ctx.player.place(OX + D + st.lean, OZ, -Math.PI / 2);
        },
        key(e, down) { if (!down || e.repeat) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'enter') strike(); else if (k === 'arrowup' || k === 'w') block('high'); else if (k === 'arrowdown' || k === 's') block('low'); },
        pointer() {},
        _test: { st, block, strike, FOES, foe, mine, his },
        dispose() { scene.onBeforeRenderObservable.remove(obs); pads.remove(); tell.remove(); ctx.player.float(null); }
      };
    }
  };
  window.RebelGames.register('staff', G);
})();
