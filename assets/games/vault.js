// Crack the Vault (Dec 24, Sherwood, The Heist 19): a lock with three wheels, one behind the other. Turn them in the
// right order (acorn, antler, feather), each until it sits: the clicks climb as you come near and end in a deep clunk,
// and the wheel glows gold with them, so it can be done with the sound off. Later bolts have a false notch: it climbs
// the same way, but shines silver and never clunks. Five bolts, each with less time.
// def: { cam, at (frame coords), pass }
(function () {
  const BOLTS = [{ n: 12, t: 60, f: 0 }, { n: 14, t: 56, f: 0 }, { n: 16, t: 54, f: 1 }, { n: 18, t: 52, f: 1 }, { n: 20, t: 52, f: 2 }], ORDER = ['acorn', 'antler', 'feather'], NAME = { acorn: 'the acorn', antler: 'the antler', feather: 'the feather' };
  const G = {
    title: 'Crack the Vault',
    howTo: { lines: ['Three wheels, and an order: <b>acorn</b>, <b>antler</b>, <b>feather</b>. A wheel out of turn jams and costs time.', 'Tap a wheel (or press 1, 2, 3), then turn it: drag round, or ← and →.', 'Listen: the clicks climb as you get close, then a deep <b>clunk</b>. It glows with them, too. Then <b>Set</b> it (Space).', 'From the third bolt on there are false notches. They shine silver, and there is no clunk.'] },
    start(ctx) {
      const B = ctx.B, H = ctx.HUD, def = ctx.def, st = { phase: 'play', bolt: 0, score: 0, left: 60, cur: -1, set: 0, wheels: [], flash: 0, bad: 0, wait: 0, hold: 0, rep: 0, open: 0 };
      ctx.player.place(-1.9, 1.2, .3); ctx.player.clip('idle', { loop: true }); ctx.look(def.cam || [0, 3, -2.6], def.at || [0, 2.5, 5], .85);
      const hud = document.getElementById('gameHud'), box = document.createElement('div'); box.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:auto;text-align:center;touch-action:none;user-select:none;-webkit-user-select:none';
      const S = 720, cv = document.createElement('canvas'); cv.width = cv.height = S; cv.style.cssText = 'width:min(56vh,86vw,440px);height:min(56vh,86vw,440px);display:block;margin:0 auto;touch-action:none;cursor:grab'; const x = cv.getContext('2d');
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;justify-content:center;margin-top:10px';
      const btn = (t, w) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = `width:${w}px;height:50px;border-radius:11px;border:1px solid #c9a24a;background:rgba(14,18,12,.88);color:#ffe9b0;font:700 17px Georgia,serif;touch-action:none;cursor:pointer`; row.appendChild(b); return b; };
      const L = btn('⟲', 70), SET = btn('SET', 120), R = btn('⟳', 70); for (const [b, d] of [[L, -1], [R, 1]]) { b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); step(d); st.hold = d; st.rep = .32; }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { st.hold = 0; }; } SET.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); setIt(); };
      box.append(cv, row); hud.appendChild(box);
      const RAD = [[330, 244], [236, 150], [142, 56]], cfg = () => BOLTS[st.bolt], dist = (a, b, n) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };
      function newBolt() { const c = cfg(), sy = ORDER.slice().sort(() => Math.random() - .5); st.wheels = sy.map(s => { const p = Math.floor(Math.random() * c.n), t = (p + 4 + Math.floor(Math.random() * (c.n - 7))) % c.n, no = []; while (no.length < c.f) { const k = Math.floor(Math.random() * c.n); if (dist(k, t, c.n) > 4 && no.every(q => dist(q, k, c.n) > 3) && dist(k, p, c.n) > 1) no.push(k); else if (Math.random() < .02) break; } return { s, p, a: p, t, no, ok: false }; }); st.cur = -1; st.set = 0; st.left = c.t; st.phase = 'play'; info(); }
      const info = () => { H.score(st.score); H.info(`Bolt ${st.bolt + 1} / ${BOLTS.length} · ${Math.ceil(st.left)} s`); };
      const near = w => { const n = cfg().n, d = dist(w.p, w.t, n), f = Math.min(9, ...w.no.map(k => dist(w.p, k, n))); return d <= f ? { c: Math.max(0, 1 - d / 3.4), real: true, on: d === 0 } : { c: Math.max(0, 1 - f / 3.4), real: false, on: f === 0 }; };
      function pick(i) { if (st.phase !== 'play') return; const w = st.wheels[i]; if (!w || w.ok) return; if (w.s !== ORDER[st.set]) { st.left -= 5; st.bad = .5; ctx.sound('thock'); H.msg('It jams', 800, 'not ' + NAME[w.s] + ' yet'); info(); return; } st.cur = i; ctx.note(330, 'lantern'); }
      function step(d) { if (st.phase !== 'play') return; if (st.cur < 0) { H.msg('Pick a wheel first', 700); return; } const w = st.wheels[st.cur], n = cfg().n; w.p = ((w.p + d) % n + n) % n; w.a += d; const q = near(w); if (q.on && q.real) { ctx.note(82, 'bell'); ctx.sound('thock'); } else ctx.note(230 + 420 * q.c, 'lantern'); }
      function setIt() {
        if (st.phase !== 'play') return; if (st.cur < 0) { H.msg('Pick a wheel first', 700); return; } const w = st.wheels[st.cur];
        if (w.p !== w.t) { st.left -= 6; st.bad = .5; ctx.sound('clang'); H.msg(near(w).on ? 'A false notch' : 'It slips', 800, '6 seconds gone'); info(); return; }
        w.ok = true; st.set++; st.cur = -1; ctx.sound('strike'); H.msg(['One…', 'Two…', 'Click!'][st.set - 1], 700);
        if (st.set >= 3) { st.score += 100 + Math.max(0, Math.round(st.left)); st.phase = 'open'; st.wait = 1.7; st.open = 0; ctx.sound('stonewake'); H.msg(st.bolt + 1 < BOLTS.length ? 'A bolt slides back' : 'The last bolt!', 1400); info(); }
      }
      function end() { st.phase = 'done'; box.remove(); const got = st.bolt + (st.set >= 3 ? 1 : 0); ctx.finish({ score: st.score, passed: st.score >= (def.pass || 300), extra: `${got} of ${BOLTS.length} bolts drawn. ${got >= BOLTS.length ? 'It never wanted a key.' : got ? 'The false notches never clunk.' : 'Acorn first, then antler, then feather.'}` }); }
      // the three marks, drawn small on their wheels
      const ICON = { acorn() { x.beginPath(); x.ellipse(0, 5, 11, 14, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, -6, 14, 8, 0, Math.PI, 0); x.fill(); x.fillRect(-2, -19, 4, 7); }, antler() { x.lineWidth = 5; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(0, 18); x.quadraticCurveTo(s * 15, 6, s * 15, -16); x.moveTo(s * 12, 4); x.lineTo(s * 23, -5); x.moveTo(s * 15, -5); x.lineTo(s * 6, -13); } x.stroke(); }, feather() { x.beginPath(); x.moveTo(-10, 19); x.quadraticCurveTo(-17, -8, 11, -20); x.quadraticCurveTo(17, 5, -6, 11); x.fill(); x.lineWidth = 3; x.beginPath(); x.moveTo(-14, 23); x.lineTo(4, -8); x.stroke(); } };
      function draw() {
        const c = cfg(), M = S / 2, sh = st.bad > 0 ? Math.sin(st.bad * 60) * 7 : 0; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.translate(M + sh, M);
        x.fillStyle = '#12161a'; x.beginPath(); x.arc(0, 0, 354, 0, 7); x.fill(); x.lineWidth = 8; x.strokeStyle = '#59636b'; x.stroke(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + .2; x.fillStyle = '#8b979f'; x.beginPath(); x.arc(Math.cos(a) * 344, Math.sin(a) * 344, 5, 0, 7); x.fill(); }
        st.wheels.forEach((w, i) => {
          const [ro, ri] = RAD[i], on = st.cur === i, q = near(w), g = x.createRadialGradient(0, 0, ri, 0, 0, ro), base = w.ok ? ['#8a641c', '#d9a83a'] : on ? ['#333d44', '#5d6a73'] : ['#262d33', '#3b444b']; g.addColorStop(0, base[0]); g.addColorStop(1, base[1]);
          x.beginPath(); x.arc(0, 0, ro, 0, Math.PI * 2); x.moveTo(ri, 0); x.arc(0, 0, ri, Math.PI * 2, 0, true); x.fillStyle = g; x.fill();
          if (on && q.c > 0) { x.save(); x.globalAlpha = q.on ? .95 : q.c * .6; x.strokeStyle = q.on && !q.real ? '#e8f1f7' : '#ffc94d'; x.shadowColor = x.strokeStyle; x.shadowBlur = 40; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, ro - 4, 0, 7); x.stroke(); x.restore(); }
          x.lineWidth = on ? 5 : 3; x.strokeStyle = on ? '#ffe2a0' : '#0b0e10'; x.beginPath(); x.arc(0, 0, ro, 0, 7); x.stroke();
          x.save(); x.rotate(w.a / c.n * 6.2832); for (let k = 0; k < c.n; k++) { x.save(); x.rotate(k / c.n * 6.2832); x.fillStyle = w.ok ? '#fff0bd' : '#a3b0b8'; x.fillRect(-2, -ro + 8, 4, 13); x.restore(); }
          x.translate(0, -(ro + ri) / 2 + 4); x.rotate(-w.a / c.n * 6.2832); x.fillStyle = x.strokeStyle = w.ok ? '#fff6d6' : '#ffd778'; x.lineCap = 'round'; x.scale(1.55, 1.55); ICON[w.s](); x.restore();
        });
        x.fillStyle = '#0c0f12'; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.fill(); x.fillStyle = st.phase === 'open' ? '#ffcf5a' : '#2c343a'; x.beginPath(); x.arc(0, 0, 20 + 26 * (st.phase === 'open' ? Math.min(1, st.open * 1.5) : 0), 0, 7); x.fill();
        x.fillStyle = '#ffcf5a'; x.beginPath(); x.moveTo(-15, -357); x.lineTo(15, -357); x.lineTo(0, -328); x.fill();
      }
      const polar = e => { const r = cv.getBoundingClientRect(), a = e.clientX - r.left - r.width / 2, b = e.clientY - r.top - r.height / 2; return { r: Math.hypot(a, b) / r.width * S, a: Math.atan2(b, a) }; }; let drag = null;
      cv.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); cv.setPointerCapture?.(e.pointerId); const p = polar(e), i = RAD.findIndex(([o, n]) => p.r <= o && p.r > n); if (i >= 0 && i !== st.cur) pick(i); drag = { a: p.a, acc: 0 }; };
      cv.onpointermove = e => { if (!drag || st.cur < 0) return; const p = polar(e); let d = p.a - drag.a; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; drag.a = p.a; drag.acc += d; const u = 6.2832 / cfg().n; while (Math.abs(drag.acc) >= u) { const s = Math.sign(drag.acc); drag.acc -= s * u; step(s); } }; cv.onpointerup = cv.onpointercancel = () => { drag = null; };
      H.title(def.title || 'Crack the Vault'); H.hint(window.VillageTouch?.on ? 'Acorn, antler, feather. Tap a wheel, turn it, listen, set it' : 'Acorn, antler, feather · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> or click a wheel · <kbd>←</kbd> <kbd>→</kbd> turn · <kbd>Space</kbd> set'); newBolt();
      return {
        update(dt) {
          if (st.phase === 'done') return; if (st.bad > 0) st.bad -= dt;
          if (st.hold && (st.rep -= dt) <= 0) { st.rep = .13; step(st.hold); }
          if (st.phase === 'play') { const s = Math.ceil(st.left); st.left -= dt; if (Math.ceil(st.left) !== s) { info(); if (st.left < 8) ctx.note(880, 'lantern'); } if (st.left <= 0) { H.msg('The guard is back', 1500, 'the wheels spin away'); ctx.sound('thock'); st.phase = 'lost'; st.wait = 1.6; } }
          else { st.open += dt; if ((st.wait -= dt) <= 0) { if (st.phase === 'lost' || st.bolt + 1 >= BOLTS.length) return end(); st.bolt++; newBolt(); } }
          draw();
        },
        key(e, down) { const k = e.key.toLowerCase(), d = k === 'arrowleft' || k === 'a' ? -1 : k === 'arrowright' || k === 'd' ? 1 : 0; if (d) { if (down && !e.repeat) { step(d); st.hold = d; st.rep = .32; } else if (!down && st.hold === d) st.hold = 0; return; } if (!down || e.repeat) return; if (k === ' ' || k === 'enter') setIt(); else if ('123'.includes(k)) pick(+k - 1); },
        pointer() {},
        _test: { st, pick, step, setIt, near, ORDER, BOLTS },
        dispose() { box.remove(); }
      };
    }
  };
  window.RebelGames.register('vault', G);
})();
