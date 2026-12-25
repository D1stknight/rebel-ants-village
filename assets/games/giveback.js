// Give It Back (Dec 24, Sherwood): a roam game. The Sheriff's tax man goes round the cottages, door after door. Carry a
// purse from the sack to each doorstep before he knocks: a family with coins in the bowl pays and keeps its table. One
// purse at a time. Lose more than one door and the round is over; else the next day comes, and he walks faster.
// def: { sack: [x, z], doors: [[x, z, name], ...], route: [[x, z, door?], ...] the tax man's way (door = the index of the
//   door he knocks at there), speeds: [m/s per day], pass (score) }
(function () {
  const G = {
    title: 'Give It Back', roam: true,
    howTo: { lines: ['Take a purse from the sack and run it to a doorstep. One at a time.', 'The tax man goes from door to door. A bowl with coins in it before he knocks: that house is safe.', 'You may lose one door a day. Lose two and it is over.', 'Each day he walks faster. Five days.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, scene = ctx.scene, def = ctx.def, V3 = B.Vector3, SP = def.speeds || [2.8, 3.6, 4.5, 5.5, 6.6], KNOCK = 1.6;
      const st = { phase: 'count', t: 3.4, said: '', day: 0, score: 0, saved: 0, days: 0, carry: false, at: 0, leg: 0, d: 0, knock: 0, lost: 0 };
      const keep = n => { ctx.add(n); n.parent = null; if (n.isPickable !== undefined) n.isPickable = false; return n; };
      const std = (k, c, em, a) => ctx.mat('gb_' + k, n => { const m = new B.StandardMaterial(n, scene); m.diffuseColor = new B.Color3(...c); m.emissiveColor = new B.Color3(...(em || [0, 0, 0])); m.specularColor = new B.Color3(.08, .08, .08); if (a) { m.alpha = a; m.alphaMode = B.Engine.ALPHA_ADD; m.disableLighting = true; } return m; });
      const wood = std('wood', [.42, .27, .14]), gold = std('gold', [1, .75, .2], [.45, .3, .04]), cloth = std('cloth', [.72, .55, .3], [.12, .09, .04]), glow = std('glow', [0, 0, 0], [1, .8, .32], .55), red = std('red', [0, 0, 0], [1, .2, .12], .55);
      const mk = (f, o, m, x, y, z, par) => { const n = B.MeshBuilder['Create' + f]('gb' + f, o, scene); n.material = m; ctx.add(n); n.parent = par || null; n.position.set(x, y, z); n.isPickable = false; return n; };
      const doors = def.doors.map(([x, z, name]) => {
        const y = ctx.ground(x, z), root = keep(new B.TransformNode('gbDoor', scene)); root.position.set(x, y, z);
        mk('Cylinder', { height: .45, diameterTop: .7, diameterBottom: .85, tessellation: 12 }, wood, 0, .22, 0, root); mk('Cylinder', { height: .3, diameterTop: 1.3, diameterBottom: .6, tessellation: 16 }, wood, 0, .6, 0, root);
        const coins = keep(new B.TransformNode('gbCoins', scene)); coins.parent = root; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = i ? .12 + (i % 3) * .14 : 0, c = mk('Cylinder', { height: .06, diameter: .3, tessellation: 10 }, gold, Math.cos(a) * r, .8 + (i % 4) * .055, Math.sin(a) * r, coins); c.rotation.set(.3 * Math.sin(i), 0, .3 * Math.cos(i * 2)); }
        coins.setEnabled(false); const ring = mk('Torus', { diameter: 3, thickness: .13, tessellation: 36 }, glow, 0, .1, 0, root); return { x, z, y, name, coins, ring, given: false, done: false };
      });
      const [sx, sz] = def.sack, sy = ctx.ground(sx, sz), pile = keep(new B.TransformNode('gbSack', scene)); pile.position.set(sx, sy, sz);
      for (const [x, z, s] of [[0, 0, 1.5], [1.05, .4, 1.1], [-.9, .6, 1.2], [.2, 1.1, 1]]) { const b = mk('Sphere', { diameter: s, segments: 10 }, cloth, x, s * .42, z, pile); b.scaling.y = .9; mk('Cylinder', { height: .28, diameterTop: .42 * s, diameterBottom: .16 * s, tessellation: 10 }, cloth, x, s * .93, z, pile); }
      const sackRing = mk('Torus', { diameter: 4.2, thickness: .15, tessellation: 40 }, glow, 0, .1, 0, pile), beam = keep(B.MeshBuilder.CreateCylinder('gbBeam', { height: 9, diameterTop: .3, diameterBottom: .9, tessellation: 14, cap: B.Mesh.NO_CAP }, scene)); beam.material = std('beam', [0, 0, 0], [1, .8, .32], .26);
      const purse = keep(B.MeshBuilder.CreateSphere('gbPurse', { diameter: .62, segments: 10 }, scene)); purse.material = std('purse', [.55, .38, .18], [.04, .03, .01]); purse.scaling.set(1, .9, .85); { const k = mk('Cylinder', { height: .22, diameterTop: .34, diameterBottom: .12, tessellation: 9 }, purse.material, 0, .36, 0, purse), g = mk('Torus', { diameter: .2, thickness: .06, tessellation: 12 }, gold, 0, .29, 0, purse); } purse.setEnabled(false);
      const tax = ctx.kit('sher_guard'); tax.parent = null; const him = ctx.guard?.(tax) || {}; // (the real one walks by himself: no bobbing)
      const taxRing = mk('Torus', { diameter: 2.2, thickness: .12, tessellation: 30 }, red, 0, .1, 0, tax);
      const R = def.route.map(p => ({ x: +p[0], z: +p[1], door: p[2] })), left = () => doors.filter(d => !d.given && !d.done);
      const next = () => { if (!st.carry) return left().length ? { x: sx, z: sz, y: sy } : null; const p = ctx.player.world(); let b = null, bd = 1e9; for (const d of left()) { // the door he comes to first
        const i = R.findIndex(r => r.door === doors.indexOf(d)); if (i < bd) { bd = i; b = d; } } return b; };
      const pop = (o, t, bad) => { const sp = ctx.screenOf(new V3(o.x, (o.y || 0) + 2.6, o.z)); if (!sp.behind) H.pop(sp.x, sp.y, t, bad); };
      const hud = () => { H.score(st.score); H.info(`Day ${st.day + 1} / ${SP.length} · ${doors.filter(d => d.given).length} / ${doors.length} doors safe${st.lost ? ' · 1 lost' : ''}`); };
      function newDay() {
        doors.forEach(d => { d.given = d.done = false; d.coins.setEnabled(false); d.ring.setEnabled(true); d.ring.material = glow; }); Object.assign(st, { phase: 'count', t: st.day ? 2.4 : 3.4, said: '', carry: false, leg: 0, d: 0, knock: 0, lost: 0, wait: 4 }); purse.setEnabled(false);
        tax.position.set(R[0].x, ctx.ground(R[0].x, R[0].z), R[0].z); ctx.player.placeWorld(sx + 2.4, sz - 1.6, 0); ctx.player.hold(true); hud();
      }
      function dayOver() {
        const ok = st.lost <= 1; st.phase = 'night'; st.t = 0; st.ok = ok; if (ok) st.days++; H.msg(ok ? (st.lost ? 'Close one' : 'Every table safe') : 'Two tables gone', 1700, ok && st.day + 1 < SP.length ? 'Tomorrow he walks faster' : ''); ctx.sound(ok ? 'gamewin' : 'thock');
      }
      function end() { st.phase = 'done'; ctx.player.hold(false); ctx.finish({ score: st.score, passed: st.score >= (def.pass || 100), extra: `${st.days} ${st.days === 1 ? 'day' : 'days'} held, ${st.saved} doors kept safe. ${st.days >= SP.length ? 'The tax man has asked for a different village.' : 'Start with the door he reaches first.'}` }); }
      H.title(def.title || 'Give It Back'); H.hint((window.VillageTouch?.on ? 'Push the stick all the way to run' : 'Hold <kbd>R</kbd> to run') + ' · take a purse at the sack, leave it on a doorstep before he knocks'); newDay();
      return {
        update(dt) {
          const T = performance.now() / 1000, p = ctx.player.world(); sackRing.setEnabled(!st.carry && st.phase === 'run');
          if (st.carry) { const y = ctx.player.root.rotation.y; purse.position.set(p.x - Math.sin(y) * .75, p.y + 2.15, p.z - Math.cos(y) * .75); }
          const n = st.phase === 'run' ? next() : null; beam.setEnabled(!!n); if (n) beam.position.set(n.x, (n.y || 0) + 4.5, n.z);
          if (st.phase === 'count') {
            st.t -= dt; const w = st.t > 2.4 ? '3' : st.t > 1.4 ? '2' : st.t > .4 ? '1' : 'Go!'; if (w !== st.said) { st.said = w; H.msg(w, w === 'Go!' ? 700 : 900); ctx.note(w === 'Go!' ? 880 : 440, 'bell'); }
            if (st.t <= .4) { st.phase = 'run'; ctx.player.hold(false); } return;
          }
          if (st.phase === 'night') { st.t += dt; if (st.t > 2.2) { if (!st.ok || st.day + 1 >= SP.length) return end(); st.day++; newDay(); } return; }
          if (st.phase !== 'run') return;
          if (!st.carry && Math.hypot(p.x - sx, p.z - sz) < 2.7 && left().length) { st.carry = true; purse.setEnabled(true); ctx.sound('flag'); }
          if (st.carry) for (const d of left()) if (Math.hypot(p.x - d.x, p.z - d.z) < 2.1) { d.given = true; st.carry = false; purse.setEnabled(false); d.coins.setEnabled(true); d.ring.setEnabled(false); st.score += 10; st.saved++; ctx.note(990, 'bell'); pop(d, '+10'); hud(); break; }
          // the tax man on his round
          if (st.wait > 0) st.wait -= dt;
          else if (st.knock > 0) {
            if ((st.knock -= dt) <= 0) { const d = doors[R[st.leg].door]; d.done = true; if (!d.given) { st.lost++; d.ring.material = red; ctx.sound('thock'); pop(d, 'Lost!', true); H.msg('He took the table', 1100, 'at ' + d.name); } hud(); if (st.lost > 1) return dayOver(); }
          } else if (st.leg < R.length - 1) {
            const a = R[st.leg], b = R[st.leg + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; st.d += SP[st.day] * dt; const u = Math.min(1, st.d / L), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
            tax.position.set(x, ctx.ground(x, z) + (him.real ? 0 : Math.abs(Math.sin(T * 6)) * .12), z); tax.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.z - a.z)), him.real ? 0 : .07 * Math.sin(T * 6));
            if (u >= 1) { st.leg++; st.d = 0; if (b.door != null) { st.knock = KNOCK; ctx.sound('knock'); } }
          }
          if (doors.every(d => d.given || d.done)) { if (doors.every(d => d.given)) st.score += 20; hud(); dayOver(); }
        },
        target() { const n = next(); return n ? { x: n.x, z: n.z } : null; },
        _test: { st, doors, R, next },
        dispose() { ctx.player.hold(false); }
      };
    }
  };
  window.RebelGames.register('giveback', G);
})();
