// Ant-Thony roams Universe (Nov 1). Rebel #001 (his public Forge character: the rig with the jaw) walks the villages on
// a timetable every page works out the same from the clock (10 minutes a village, the Hub every third stop), so every
// player in a village sees him in the same place without a server. He appears in a flash near the village's spawn, walks
// a loop round it, stops now and then (idle, a stand-up bit, a wave), and leaves in a flash when his time is up.
// Walk up and he waves and says hello (once a day per player: /api/anthony-talk greet); press O (Use on a phone) to open
// his talk box and ask anything about Universe (/api/anthony-talk ask: the Rebel Economy's brain, which knows Universe from
// the guide this site sends it; the page sends only the new question, the server keeps the talk so far). His answers show
// in a bubble and the box, and he says them (/api/anthony-voice: only lines his brain gave, each once), his jaw moving
// with the voice. A signed-in player may get a tip: the economy pays it, the page shows it.
// window.VillageAnthony.start(host) from village.html, host = { scene, village, player() -> { x, z, yaw } | null,
//   ground(x, z), free(x, z), clear(ax, az, bx, bz), canAct(), signedIn(), signIn(), points(), volume(), sound(name),
//   viaSite(url), shadows(), toast(msg), light (the after-crash level: 2 = no model), room() -> { kit, holder, me } | null (in a
//   kit room), canActRoom(), read({ icon, title, sub, text }) (the reading card), doorOf(roomId) -> { x, z } | null }
// His house (Nov 2): a cottage by the Hub's pond (kit hub_anthony_house, room room_hub_anthony_home). From 2 to 7 in the
// morning, New York time, he sleeps there: off his rounds everywhere, in bed in his room (the games pack's sleep move). Press
// O there to wake him: he sits up (the wake move), says a sleepy line (his brain's, kind wake) and his box opens; after the
// talk he lies back down. Every page works the hours out from the clock (every player sees the same); waking him is each
// player's own. Out of those hours the note over his bed says where he is. ?ant=home: asleep now (tests); ?ant=awake: never
// By Sherwood's campfire (Dec 25, Miguel): when a player is at the fire during his stop there, he comes over, sits on a free
// log and starts a short conversation with whoever is there (api/_anthony-fire.mjs: a visitor, the Captain, the Keeper, the
// player's own Sherwood Rebel), his own lines in his voice. He stays while people do, also past the end of his 10 minutes
// (FIRE_STAY at most). Host: fire() -> { x, z, seats: [[x, z, yaw]] free logs } | null, who() -> letters of who is there,
// fireSay(who, text, seconds, move)
(function () {
  'use strict';
  const ROT = ['hub', 'samurai', 'chumpz', 'hub', 'ronin', 'saints-la', 'hub', 'kenshi', 'cute-creepy', 'hub', 'wokou', 'shogun', 'hub', 'bushi', 'yamabushi', 'hub', 'sohei', 'buke', 'hub', 'ashigaru', 'warrior', 'sherwood'];   // (Sherwood: Miguel, Dec 25; he is the one visitor who needs no Sherwood Rebel)
  const NAMES = { hub: 'the Hub', ronin: 'Ronin', samurai: 'Samurai', shogun: 'Shogun', bushi: 'Bushi', buke: 'Buke', ashigaru: 'Ashigaru', kenshi: 'Kenshi', yamabushi: 'Yamabushi', sohei: 'Sohei', wokou: 'Wokou', warrior: 'Warrior', 'cute-creepy': 'Cute & Creepy', chumpz: 'Chumpz Cove', 'saints-la': 'Saints of LA', sherwood: 'Sherwood' };
  const SLOT = 10 * 60e3, SPEED = 2.2, WALK_NATIVE = 4.2, SCALE = 1.9, TAG_Y = 3.95;
  const NEAR = 3.6, GREET_R = 7, SHOW_R = 150, AWAY = 9, ARRIVE = 2.2, LEAVE = 5;
  const ME = { col: 'battle_for_colony', tok: '1' };
  const GK_KEY = 'rebelAntsAnthonyGuest:v1', GREET_KEY = 'rebelAntsAnthonyGreet:v1';
  const log = (...a) => { if (window._antDebug) console.log('[ant-thony]', ...a); };
  const day = () => new Date().toISOString().slice(0, 10);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let H = null, B = null, started = false;

  // ---- the timetable: where he is at a time (every page the same) ----
  // (?ant=here: he is in the village you are in, his loop and moves as usual: for testing and showing him off)
  let FORCE = (() => { try { return new URLSearchParams(location.search).get('ant') || ''; } catch (e) { return ''; } })(); const HERE = FORCE === 'here';
  function where(t = Date.now()) {
    const n = Math.floor(t / SLOT);
    if (asleep(t)) return { village: 'hub', name: NAMES.hub, n, start: n * SLOT, end: (n + 1) * SLOT, home: true }; // (in bed in his house)
    const village = HERE && H ? H.village : ROT[((n % ROT.length) + ROT.length) % ROT.length];
    return { village, name: NAMES[village] || village, n, start: n * SLOT, end: (n + 1) * SLOT };
  }
  // the next time he is in a village (for "He's in Kenshi now - next here in 25 min"), past his sleep
  function nextIn(village, t = Date.now()) {
    for (let k = 0; k < ROT.length * 4; k++) { const w = where(t + k * SLOT); if (w.village === village && !w.home) return k ? w.start : t; }
    return null;
  }
  // his sleep: 2 to 7 in the morning, New York time (Intl works the summer time out)
  const SLEEP_TZ = 'America/New_York', SLEEP_FROM = 2, SLEEP_TO = 7;
  let tzFmt = null;
  function nyHour(t) {
    try {
      tzFmt ||= new Intl.DateTimeFormat('en-US', { timeZone: SLEEP_TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
      const p = tzFmt.formatToParts(new Date(t)), v = (k) => +(p.find((x) => x.type === k)?.value || 0);
      return (v('hour') % 24) + v('minute') / 60;
    } catch (e) { const d = new Date(t); return (d.getUTCHours() + 19) % 24 + d.getUTCMinutes() / 60; } // (UTC-5 without Intl)
  }
  function asleep(t = Date.now()) {
    if (FORCE === 'home') return true; if (FORCE === 'here' || FORCE === 'awake') return false;
    const h = nyHour(t); return h >= SLEEP_FROM && h < SLEEP_TO;
  }
  function wakesAt(t = Date.now()) { let s = t; for (let k = 0; k < 80 && asleep(s); k++) s += 5 * 60e3; return s; }      // (within 5 min)
  function bedTime(t = Date.now()) { let s = t; for (let k = 0; k < 400 && !asleep(s); k++) s += 5 * 60e3; return asleep(s) ? s : null; }
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // a small seeded random (the same for every page): mulberry32
  const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

  // ---- his loop round the spawn: points the village's own walk rules leave free, with clear legs between them ----
  let ROUTE = null, routeTries = 0;
  // his loop: round a centre near the spawn, points the walk rules leave free, legs clear with no step over .5 m (no
  // jumping off a deck). The centre is the spawn's (0, 18), or the open ground nearby that gives the best loop (Chumpz
  // spawns on the bar porch: from there only two points joined): every page tries the same centres in the same order
  function loopAround(c) {
    const h0 = H.ground(c.x, c.z); if (!Number.isFinite(h0) || !H.free(c.x, c.z)) return null;
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + .35;
      for (const r of [11, 8, 14, 6, 17]) {
        const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = H.ground(x, z);
        if (!Number.isFinite(h) || Math.abs(h - h0) > 2.5 || !H.free(x, z)) continue;
        pts.push({ x, z }); break;
      }
    }
    // the longest run of points joined by clear legs (round the loop: start anywhere)
    let best = [];
    for (let s = 0; s < pts.length; s++) {
      const run = [pts[s]];
      for (let k = 1; k < pts.length; k++) { const p = pts[(s + k) % pts.length]; if (!legOk(run[run.length - 1], p)) break; run.push(p); }
      if (run.length > best.length) best = run;
    }
    const loop = best.length > 2 && legOk(best[best.length - 1], best[0]);
    return { c, best, loop, score: best.length + (loop ? 1.5 : 0) };
  }
  function legOk(a, b) {
    if (!H.clear(a.x, a.z, b.x, b.z)) return false;
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .5)); let prev = H.ground(a.x, a.z);
    for (let k = 1; k <= n; k++) { const h = H.ground(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (!Number.isFinite(h) || Math.abs(h - prev) > .5) return false; prev = h; }
    return true;
  }
  function buildRoute() {
    const home = { x: 0, z: 18 }, tries = [home];
    for (const r of [14, 26]) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; tries.push({ x: home.x + Math.sin(a) * r, z: home.z + Math.cos(a) * r }); }
    let pick = null;
    for (const c of tries) {
      const L = loopAround(c); if (!L) continue;
      if (!pick || L.score > pick.score + .01) pick = L;   // (ties keep the earlier: the spawn's own first)
      if (c === home && L.loop && L.best.length >= 6) break; // (a good loop at the spawn: no need to look further)
    }
    if (!pick) { log('route: nowhere free near the spawn'); return null; }
    const { best, loop, c } = pick;
    const path = best.length < 2 ? (best.length ? [best[0]] : [c]) : loop ? best.concat([best[0]]) : best.concat(best.slice(0, -1).reverse());
    log('route', 'centre', c.x.toFixed(0), c.z.toFixed(0), best.length, 'points', loop ? 'loop' : 'there and back');
    return path;
  }
  // what he does at a time in his slot: a list of steps (walk a leg, then stop: idle / a stand-up bit / a wave)
  function planOf(slot) {
    if (!ROUTE) return null;
    const r = rnd(slot.n * 7919 + 17), steps = []; let t = ARRIVE, i = 0;
    const end = (slot.end - slot.start) / 1000 - LEAVE;
    if (ROUTE.length === 1) { steps.push({ t0: 0, t1: end, at: ROUTE[0], pose: 'idle' }); return { steps, end }; }
    while (t < end) {
      const a = ROUTE[i % ROUTE.length], b = ROUTE[(i + 1) % ROUTE.length], d = Math.hypot(b.x - a.x, b.z - a.z), wt = d / SPEED;
      if (d > .2) { steps.push({ t0: t, t1: Math.min(end, t + wt), a, b }); t += wt; }
      const kind = r() < .28 ? 'game_standup' : r() < .2 ? 'wave' : 'idle', stay = kind === 'game_standup' ? 14 + r() * 8 : kind === 'wave' ? 4 : 6 + r() * 7;
      if (t < end) { steps.push({ t0: t, t1: Math.min(end, t + stay), at: b, pose: kind }); t += stay; }
      i++;
    }
    return { steps, end };
  }
  // where he is and what he does now
  function scheduled(now = Date.now()) {
    const w = where(now); if (w.home || w.village !== H.village) return null;
    if (!ROUTE) { if (routeTries < 6) { routeTries++; ROUTE = buildRoute(); } if (!ROUTE) return null; }
    if (!S.plan || S.plan.n !== w.n) S.plan = { n: w.n, ...planOf(w) };
    const s = (now - w.start) / 1000, P = S.plan;
    if (s >= P.end + LEAVE - .2) return null;
    const first = P.steps[0], at0 = first.at || first.a;
    if (s < ARRIVE) return { x: at0.x, z: at0.z, yaw: S.yaw, pose: 'arrive', slot: w };
    if (s >= P.end) { const last = P.steps[P.steps.length - 1], p = last.at || last.b; return { x: p.x, z: p.z, yaw: S.yaw, pose: 'leave', slot: w }; }
    for (const st of P.steps) {
      if (s < st.t0 || s >= st.t1) continue;
      if (st.a) { const k = (s - st.t0) / Math.max(.001, (Math.hypot(st.b.x - st.a.x, st.b.z - st.a.z) / SPEED)); return { x: st.a.x + (st.b.x - st.a.x) * k, z: st.a.z + (st.b.z - st.a.z) * k, yaw: Math.atan2(st.b.x - st.a.x, st.b.z - st.a.z), pose: 'walk', slot: w }; }
      return { x: st.at.x, z: st.at.z, yaw: S.yaw, pose: st.pose, slot: w };
    }
    const last = P.steps[P.steps.length - 1], p = last.at || last.b; return { x: p.x, z: p.z, yaw: S.yaw, pose: 'idle', slot: w };
  }

  // ---- his 3D model: #001's public rig (the jaw), his moves from its games pack (stand-up, wave) ----
  const S = { node: null, model: null, loading: false, x: 0, z: 0, y: 0, yaw: 0, shown: false, pose: '', talking: false, greeted: false, plan: null, flash: null, jawK: 0, speak: null, bubble: null, tag: null, here: false, said: 0 };
  async function rigUrl() {
    const r = await fetch(`/api/forge-active-character-get?collectionKey=${ME.col}&tokenId=${ME.tok}`); const d = await r.json();
    const c = d?.activeCharacter; return c?.forgeRigGlbUrl || c?.characterBundle?.forgeRigGlbUrl || null;
  }
  async function loadModel() {
    if (S.model || S.loading) return; S.loading = true;
    try {
      const url = await rigUrl(); if (!url) { log('no rig'); return; }
      const c = await B.SceneLoader.LoadAssetContainerAsync('', H.viaSite ? H.viaSite(url) : url, H.scene);
      const node = new B.TransformNode('antThony', H.scene); node.scaling.setAll(SCALE); node.metadata = { antThony: true, keepInInteriors: true }; // (his house shows him: the page's own code hides him elsewhere in rooms)
      const pre = 'antThony_', inst = c.instantiateModelsToScene((n) => pre + n, false, { doNotInstantiate: true }), meshes = [], groups = {}, joints = new Map();
      for (const r of inst.rootNodes) { if (r instanceof B.AbstractMesh) meshes.push(r); meshes.push(...r.getChildMeshes(false)); }
      meshes.forEach((m) => { m.parent = node; if (m.rotationQuaternion) m.rotationQuaternion = null; m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip: true, antThony: true }; fixMaterial(m.material); });
      for (const r of inst.rootNodes) if (!(r instanceof B.AbstractMesh) && !r.parent) r.parent = node;
      for (const r of inst.rootNodes) for (const n of [r, ...r.getDescendants(false)]) if (!(n instanceof B.AbstractMesh)) { const k = n.name.replace(pre, ''); if (!joints.has(k)) joints.set(k, n); }
      inst.animationGroups.forEach((g) => { g.stop(); g.enableBlending = true; g.blendingSpeed = .1; groups[g.name.replace(pre, '')] = g; });
      const sh = H.shadows?.(); if (sh) meshes.forEach((m) => { try { sh.addShadowCaster(m); } catch (e) {} });
      const jw = joints.get('mixamorig_Jaw');
      S.model = { c, inst, meshes, groups, joints, jaw: jw || null, rest: jw ? (jw.rotationQuaternion || B.Quaternion.FromEulerVector(jw.rotation)).clone() : null, cur: null, extra: [] };
      if (jw && !jw.rotationQuaternion) jw.rotationQuaternion = S.model.rest.clone();
      S.node = node; node.setEnabled(false);
      S.tag = tagPlane(); S.tag.parent = node; S.tag.position.y = TAG_Y / SCALE;
      play('idle', true);
      log('model', url.split('/').pop(), 'jaw', !!jw);
      S.pack = 'loading'; loadPack(url).then(() => { S.pack = 'done'; }, () => { S.pack = 'none'; });
    } catch (e) { log('model failed', e?.message); }
    finally { S.loading = false; }
  }
  async function loadPack(url) {
    const pack = await window.RebelWeapon?.gamesFor?.(url); if (!pack || !S.model) return;
    const c = await B.SceneLoader.LoadAssetContainerAsync('', H.viaSite ? H.viaSite(pack) : pack, H.scene, null, '.glb');
    const m = S.model; if (!m) { c.dispose(); return; }
    for (const src of c.animationGroups) {
      if (!['wave', 'game_standup', 'game_cheer', 'dance_wave', 'sleep', 'wake', ...(H.village === 'sherwood' ? ['stand_to_sit', 'sit_idle', 'sit_talk', 'sit_talk_2', 'sit_laugh', 'sit_clap'] : [])].includes(src.name) || m.groups[src.name]) continue;
      const g = src.clone('antThony_' + src.name, (t) => (/^cloth_/.test(t?.name || '') ? null : m.joints.get(t?.name) || null));
      for (let j = g.targetedAnimations.length - 1; j >= 0; j--) if (!g.targetedAnimations[j].target) g.targetedAnimations.splice(j, 1);
      g.stop(); g.enableBlending = true; g.blendingSpeed = .1; m.groups[src.name] = g; m.extra.push(g);
    }
    c.animationGroups.forEach((g) => g.dispose()); c.dispose();
    log('pack', Object.keys(m.groups).filter((k) => /sleep|wake|wave|standup/.test(k)).join(','));
    if (HM.on && HM.plank && !HM.awake && m.groups.sleep) lieDown(true); // (in bed before the pack came: now the real sleep move)
  }
  function fixMaterial(mat) { // (as the village does for its own player: at most 4 lights, no emissive, both faces)
    if (!mat || mat._antFixed) return; mat._antFixed = true;
    if (mat.maxSimultaneousLights !== undefined) { mat.maxSimultaneousLights = 4; mat.backFaceCulling = false; }
    if (mat.getClassName?.() === 'PBRMaterial') { mat.emissiveColor = new B.Color3(0, 0, 0); mat.emissiveIntensity = 0; }
  }
  // a move by name: the rig's own (idle, walk), else the pack's; one-shots go back to idle (hold: keep their last pose);
  // blend = how fast the move takes over from the last one (a share a frame: .1 quick, .02 about a second)
  function play(name, loop, speed = 1, blend = .1, hold = false) {
    const m = S.model; if (!m) return false;
    const g = m.groups[name] || (name === 'wave' ? m.groups.dance_wave : null) || (name === 'game_standup' ? m.groups.fight_idle : null) || m.groups.idle; if (!g) return false;
    if (m.cur === g) { g.speedRatio = speed; return true; }
    if (m.cur) m.cur.stop();
    m.cur = g; g.blendingSpeed = blend; g.start(loop, speed, g.from, g.to, false);
    if (!loop && !hold) g.onAnimationGroupEndObservable.addOnce(() => { if (S.model?.cur === g) { S.model.cur = null; play('idle', true); } });
    return true;
  }
  function jaw(level) {
    const m = S.model; if (!m?.jaw || !m.rest) return;
    m.jaw.rotationQuaternion.copyFrom(m.rest.multiply(B.Quaternion.RotationAxis(B.Axis.X, Math.max(0, Math.min(1, level || 0)) * 15 * Math.PI / 180)));
  }

  // ---- his name over his head, his words in a bubble ----
  function tagPlane() {
    const tex = new B.DynamicTexture('antThonyTagTex', { width: 512, height: 128 }, H.scene, true); tex.hasAlpha = true;
    const g = tex.getContext(); g.clearRect(0, 0, 512, 128);
    g.font = "700 54px 'Cinzel Decorative', Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(10,8,2,.85)'; g.strokeText('ANT-THONY', 256, 52); g.fillStyle = '#e8c56a'; g.fillText('ANT-THONY', 256, 52);
    g.font = "700 26px system-ui, sans-serif"; g.lineWidth = 6; g.strokeText('REBEL #001 \u00b7 ASK ME', 256, 104); g.fillStyle = '#f6efd9'; g.fillText('REBEL #001 \u00b7 ASK ME', 256, 104);
    tex.update();
    const mat = new B.StandardMaterial('antThonyTagMat', H.scene); mat.diffuseTexture = tex; mat.opacityTexture = tex; mat.emissiveColor = new B.Color3(1, 1, 1); mat.disableLighting = true; mat.backFaceCulling = false; mat.fogEnabled = false;
    const p = B.MeshBuilder.CreatePlane('antThonyTag', { width: 2.2 / SCALE, height: .55 / SCALE }, H.scene); p.material = mat; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.metadata = { camSkip: true, antThony: true };
    return p;
  }
  function showBubble(text, ms) {
    if (!S.node) return;
    if (!S.bubble) {
      const tex = new B.DynamicTexture('antThonyBubbleTex', { width: 768, height: 384 }, H.scene, true); tex.hasAlpha = true;
      const mat = new B.StandardMaterial('antThonyBubbleMat', H.scene); mat.diffuseTexture = tex; mat.opacityTexture = tex; mat.emissiveColor = new B.Color3(1, 1, 1); mat.disableLighting = true; mat.backFaceCulling = false; mat.fogEnabled = false;
      const p = B.MeshBuilder.CreatePlane('antThonyBubble', { width: 3.6 / SCALE, height: 1.8 / SCALE }, H.scene); p.material = mat; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.parent = S.node; p.position.y = (TAG_Y + 1.25) / SCALE; p.metadata = { camSkip: true, antThony: true };
      S.bubble = { p, tex, until: 0 };
    }
    const b = S.bubble, g = b.tex.getContext(); g.clearRect(0, 0, 768, 384);
    g.font = "600 34px system-ui, sans-serif"; const words = String(text).split(/\s+/), lines = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > 680 && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    const shown = lines.slice(0, 6); if (lines.length > 6) shown[5] = shown[5].replace(/\s*\S*$/, '') + '\u2026';
    const hgt = 40 + shown.length * 42, top = 384 - hgt - 34;
    g.fillStyle = 'rgba(8,12,26,.9)'; g.strokeStyle = 'rgba(232,197,106,.95)'; g.lineWidth = 5;
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    rr(20, top, 728, hgt, 26); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(364, top + hgt); g.lineTo(384, top + hgt + 28); g.lineTo(404, top + hgt); g.closePath(); g.fill();
    g.fillStyle = '#f6efd9'; g.textAlign = 'center'; g.textBaseline = 'top';
    shown.forEach((l, i) => g.fillText(l, 384, top + 22 + i * 42));
    b.p.position.y = (HM.on ? (HM.awake ? 2.6 : 1.6) : TAG_Y + (FT.sat ? .25 : 1.25)) / SCALE; // (in his house: over the bed, under the ceiling)
    b.tex.update(); b.p.setEnabled(true); b.until = performance.now() + (ms || Math.min(14000, 4500 + text.length * 55));
  }

  // ---- his voice: the economy's WAV through Web Audio, the jaw from its loudness ----
  let actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (actx.state !== 'running') actx.resume?.().catch(() => {});
    return actx;
  }
  async function say(text, token) {
    if (!token || !text) return;
    try { const buf = await voiceOf(text, token); if (buf) speakBuf(buf); } catch (e) { log('voice failed', e?.message); }
  }
  async function voiceOf(text, token) {
      const ctx = audio(); if (!ctx) return null;
      const r = await fetch('/api/anthony-voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, token }) }); // (the token is this player's, good once)
      if (!r.ok) { log('voice', r.status); return null; }
      return ctx.decodeAudioData(await r.arrayBuffer());
  }
  function speakBuf(buf) {
      const ctx = audio(); if (!ctx) return; stopVoice();
      const src = ctx.createBufferSource(); src.buffer = buf;
      const an = ctx.createAnalyser(); an.fftSize = 1024; const gain = ctx.createGain(); gain.gain.value = Math.max(0, H.volume?.() ?? 1);
      src.connect(an); an.connect(gain); gain.connect(ctx.destination);
      S.speak = { src, an, gain, data: new Float32Array(an.fftSize) };
      src.onended = () => { if (S.speak?.src === src) { S.speak = null; } };
      src.start();
  }
  function stopVoice() { const s = S.speak; S.speak = null; if (s) { try { s.src.onended = null; s.src.stop(); } catch (e) {} } }
  function speakLevel() {
    const s = S.speak; if (!s) return 0;
    s.gain.gain.value = Math.max(0, H.volume?.() ?? 1);
    s.an.getFloatTimeDomainData(s.data); let e = 0; for (let i = 0; i < s.data.length; i++) e += s.data[i] * s.data[i];
    const rms = Math.sqrt(e / s.data.length); return Math.max(0, Math.min(1, (rms - .012) / .11));
  }

  // ---- talking to him ----
  function guestKey() {
    try { let k = localStorage.getItem(GK_KEY); if (!/^[A-Za-z0-9_-]{22,64}$/.test(k || '')) { const a = new Uint8Array(16); crypto.getRandomValues(a); k = btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); localStorage.setItem(GK_KEY, k); } return k; }
    catch (e) { return (guestKey.mem ||= 'g' + Math.random().toString(36).slice(2).padEnd(23, 'x')); }
  }
  const greetedToday = () => { try { return localStorage.getItem(GREET_KEY) === day(); } catch (e) { return !!S.greeted; } };
  const markGreeted = () => { S.greeted = true; try { localStorage.setItem(GREET_KEY, day()); } catch (e) {} };
  async function talkApi(body) {
    const r = await fetch('/api/anthony-talk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, village: H.village, guestKey: guestKey() }) });
    const d = await r.json().catch(() => ({})); return { ok: r.ok && d.ok, status: r.status, d };
  }
  async function greet() {
    if (S.greeting || greetedToday()) return; S.greeting = true;
    try {
      const { ok, d } = await talkApi({ kind: 'greet' });
      if (!ok || d.skip || !d.reply) { if (ok) markGreeted(); return; }
      markGreeted(); S.faceUntil = performance.now() + 8000;
      play('wave', false); showBubble(d.reply); addLine('him', d.reply); say(d.reply, d.voiceToken);
    } catch (e) { log('greet', e?.message); } finally { S.greeting = false; }
  }
  // the box
  const T = { el: null, open: false, lines: [], busy: false };
  function build() {
    if (T.el) return T.el;
    const css = document.createElement('style');
    css.textContent = `#antTalk{position:fixed;left:50%;bottom:24px;transform:translate(-50%,12px);width:min(560px,calc(100vw - 32px));z-index:64;display:flex;flex-direction:column;border-radius:18px;background:rgba(6,10,24,.92);border:1px solid rgba(232,197,106,.55);box-shadow:0 14px 40px rgba(0,0,0,.55);backdrop-filter:blur(8px);color:#f3e9cf;font:14px/1.45 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .16s,transform .16s}
#antTalk.on{opacity:1;pointer-events:auto;transform:translate(-50%,0)}
#antTalk .ah{display:flex;align-items:center;gap:10px;padding:12px 14px 8px}
#antTalk .ah img{width:42px;height:42px;border-radius:50%;border:2px solid rgba(232,197,106,.75);background:#1a1240;object-fit:cover;box-shadow:0 0 12px rgba(120,90,255,.35)}
#antTalk .ah b{font:700 15px 'Cinzel Decorative',Georgia,serif;letter-spacing:1px;color:#e8c56a}
#antTalk .ah small{display:block;font-size:11px;color:#b9ad8b;letter-spacing:.06em;text-transform:uppercase}
#antTalk .ah button{margin-left:auto;width:32px;height:32px;border-radius:50%;border:1px solid rgba(232,197,106,.35);background:transparent;color:#e8c56a;font-size:16px;cursor:pointer}
#antTalk .al{max-height:min(38vh,300px);overflow-y:auto;padding:4px 14px 8px;display:flex;flex-direction:column;gap:8px}
#antTalk .ln{max-width:88%;padding:8px 11px;border-radius:12px;white-space:pre-wrap;word-wrap:break-word}
#antTalk .ln.him{align-self:flex-start;background:rgba(232,197,106,.1);border:1px solid rgba(232,197,106,.25)}
#antTalk .ln.me{align-self:flex-end;background:rgba(120,170,255,.12);border:1px solid rgba(120,170,255,.25)}
#antTalk .ln.sys{align-self:center;font-size:12px;color:#b9ad8b;background:none;padding:2px}
#antTalk .ln.tip{align-self:center;font-weight:700;color:#7be38a;background:rgba(123,227,138,.08);border:1px solid rgba(123,227,138,.35)}
#antTalk form{display:flex;gap:8px;padding:8px 12px 12px;border-top:1px solid rgba(232,197,106,.18)}
#antTalk input{flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid rgba(232,197,106,.35);background:rgba(255,255,255,.05);color:#fff;font:15px system-ui,sans-serif;outline:none}
#antTalk input:focus{border-color:#e8c56a}
#antTalk form button{padding:0 16px;border-radius:10px;border:0;background:#e8c56a;color:#1a1204;font:800 13px system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
#antTalk form button:disabled{opacity:.45;cursor:default}
#antTalk .dots::after{content:'\u2026';animation:antDots 1s steps(3) infinite;display:inline-block;width:1.2em;overflow:hidden;vertical-align:bottom}
@keyframes antDots{0%{width:.2em}100%{width:1.2em}}
html.vt-touch #antTalk{bottom:auto;top:max(12px,env(safe-area-inset-top,0px));transform:translate(-50%,-8px)}
html.vt-touch #antTalk.on{transform:translate(-50%,0)}
html.vt-touch #antTalk input{font-size:16px}`;
    document.head.appendChild(css);
    const el = document.createElement('div'); el.id = 'antTalk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Talk to Ant-Thony');
    el.innerHTML = `<div class="ah"><img src="/assets/npcs/anthony-portrait.webp" alt=""><div><b>Ant-Thony</b><small>Rebel #001 \u00b7 your guide to Universe</small></div><button type="button" aria-label="Close" title="Close (Esc)">\u2715</button></div>
<div class="al" aria-live="polite"></div>
<form><input type="text" maxlength="300" autocomplete="off" enterkeyhint="send" placeholder="Ask about a game, a place, a quest..." aria-label="Your question"><button type="submit">Ask</button></form>`;
    document.body.appendChild(el);
    T.el = el; T.log = el.querySelector('.al'); T.input = el.querySelector('input'); T.send = el.querySelector('form button');
    el.querySelector('.ah button').onclick = () => close();
    el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); ask(); });
    T.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    T.input.addEventListener('keyup', (e) => e.stopPropagation());
    el.addEventListener('pointerdown', () => audio()); // (his voice can start inside the press)
    // Esc with the box open (the line put down) closes it, before the game hears the key
    window.addEventListener('keydown', (e) => { if (T.open && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
    return el;
  }
  function addLine(who, text) {
    T.lines.push({ who, text }); if (T.lines.length > 30) T.lines.shift();
    drawLine(who, text);
  }
  function drawLine(who, text) { // (the box shows what was said; a line said before it was built is drawn when it opens)
    if (!T.el) return;
    const d = document.createElement('div'); d.className = 'ln ' + who; d.textContent = text; T.log.appendChild(d);
    while (T.log.children.length > 30) T.log.firstChild.remove();
    T.log.scrollTop = T.log.scrollHeight;
  }
  function open() {
    build(); audio();
    if (!T.open) {
      T.open = true; T.el.classList.add('on'); S.talking = true; S.faceUntil = Infinity;
      if (!T.log.children.length) {
        for (const l of T.lines) drawLine(l.who, l.text);
        if (!T.lines.length && !HM.on) addLine('him', "Yo! I'm Ant-Thony. Ask me anything about Universe: games, quests, where things are, or what to do when you're stuck.");
        if (!H.signedIn()) addLine('sys', 'Signed-in players can get a little something from Ant-Thony now and then.');
      }
      if (!HM.on && !FT.state) play('idle', true); // (in bed or on his log he stays as he is)
    }
    if (!window.VillageTouch?.on) setTimeout(() => { try { T.input.focus(); } catch (e) {} }, 30);
    return true;
  }
  function close() {
    if (!T.open) return; T.open = false; T.el.classList.remove('on'); S.talking = false; S.faceUntil = performance.now() + 2500;
    try { T.input.blur(); } catch (e) {}
  }
  async function ask() {
    const q = T.input.value.trim(); if (q.length < 2 || T.busy) return;
    T.busy = true; T.send.disabled = true; T.input.value = '';
    addLine('me', q);
    const wait = document.createElement('div'); wait.className = 'ln him dots'; wait.textContent = 'Thinking'; T.log.appendChild(wait); T.log.scrollTop = T.log.scrollHeight;
    try {
      // only the new question: the server keeps its own copy of the talk so far (T.lines is this box's, for the screen)
      const { ok, d } = await talkApi({ kind: 'ask', question: q, ...(HM.on ? { home: true } : {}) });
      wait.remove();
      if (!ok) { addLine('sys', d.error || 'Ant-Thony did not answer: try again.'); return; }
      addLine('him', d.reply); showBubble(d.reply); say(d.reply, d.voiceToken);
      if (d.tipped > 0) { addLine('tip', `+${d.tipped} $REBEL from Ant-Thony`); H.toast?.(`+${d.tipped} $REBEL from Ant-Thony`); H.points?.(); }
    } catch (e) { wait.remove(); addLine('sys', 'Ant-Thony did not answer: try again.'); }
    finally { T.busy = false; T.send.disabled = false; if (!window.VillageTouch?.on && T.open) try { T.input.focus(); } catch (e) {} }
  }

  // ---- each frame ----
  let lastT = 0, flashMesh = null;
  function flash() {
    if (!S.node) return;
    if (!flashMesh) {
      const mat = new B.StandardMaterial('antThonyFlashMat', H.scene); mat.emissiveColor = new B.Color3(1, .82, .4); mat.disableLighting = true; mat.alpha = .8; mat.alphaMode = B.Engine.ALPHA_ADD; mat.backFaceCulling = false;
      flashMesh = B.MeshBuilder.CreateCylinder('antThonyFlash', { height: 4.4, diameterTop: 1.4, diameterBottom: 2.6, tessellation: 24, cap: B.Mesh.NO_CAP }, H.scene); flashMesh.material = mat; flashMesh.isPickable = false; flashMesh.metadata = { camSkip: true, antThony: true };
    }
    flashMesh.position.set(S.x, S.y + 2.2, S.z); flashMesh.setEnabled(true); S.flash = performance.now();
    H.sound?.('wish');
  }
  function tick() {
    const now = performance.now(), dt = Math.min(.1, lastT ? (now - lastT) / 1000 : 0); lastT = now;
    if (S.flash && flashMesh) { const k = (now - S.flash) / 700; if (k >= 1) { flashMesh.setEnabled(false); S.flash = null; } else { flashMesh.scaling.set(1 + k * .6, 1 - k * .3, 1 + k * .6); flashMesh.material.alpha = .8 * (1 - k); } }
    if (homeTick(dt, now)) return; // (the player is in his house)
    // (busy elsewhere: on stage at the Comedy Club: off his rounds, the Rebel panel says where)
    const busy = H.busy?.() || null;
    const me = H.player(), sch = busy ? null : scheduled(), canSee = !!sch && !!me && H.canAct();
    S.here = !!sch || !!FT.state;
    if (fireTick(dt, now, sch, me)) return; // (by Sherwood's fire with people)
    if (!sch) { if (S.shown) hide(true); if (T.open) close(); return; }
    // (a phone in the lightest after-crash mode skips his model: he stays on the timetable and in the Rebel panel)
    if (!S.model) { if ((H.light || 0) < 2 && me && Math.hypot(me.x - sch.x, me.z - sch.z) < SHOW_R * 1.5 && !H.hold?.()) loadModel(); return; } // (hold: the page's turn for heavy work)
    if (!canSee) { if (S.shown) hide(false); return; }
    const dPlayer = Math.hypot(me.x - S.x, me.z - S.z);
    if (!S.shown) { S.x = sch.x; S.z = sch.z; S.y = H.ground(S.x, S.z) || 0; S.yaw = sch.yaw; S.node.setEnabled(true); S.shown = true; if (sch.pose === 'arrive') flash(); }
    // talking (or just greeted): he stands and faces the player; else he follows the timetable, catching up if he stopped
    const facing = S.talking || now < (S.faceUntil || 0);
    let tx = sch.x, tz = sch.z, pose = sch.pose;
    if (facing) { tx = S.x; tz = S.z; }
    const dx = tx - S.x, dz = tz - S.z, dist = Math.hypot(dx, dz);
    if (dist > 25) { S.x = tx; S.z = tz; }
    else if (dist > .05) { const step = Math.min(dist, (SPEED * (dist > 1.5 ? 1.6 : 1)) * dt); S.x += dx / dist * step; S.z += dz / dist * step; }
    const moving = !facing && dist > .15;
    const gy = H.ground(S.x, S.z); if (Number.isFinite(gy)) S.y += (gy - S.y) * Math.min(1, dt * 10);
    let wantYaw = moving ? Math.atan2(dx, dz) : facing ? Math.atan2(me.x - S.x, me.z - S.z) : (pose === 'walk' ? sch.yaw : S.yaw);
    let dy = wantYaw - S.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    S.yaw += dy * Math.min(1, dt * 6);
    S.node.position.set(S.x, S.y, S.z); S.node.rotation.y = S.yaw;
    // the move
    const m = S.model;
    if (moving || pose === 'walk') { if (!facing) play('walk', true, Math.max(.45, Math.min(1.2, (dist > 1.5 ? SPEED * 1.6 : SPEED) / WALK_NATIVE))); else play('idle', true); }
    else if (pose === 'arrive' || pose === 'leave') { if (m.cur !== m.groups.wave) play('wave', false); }
    else if (pose === 'game_standup' && !facing) { if (m.groups.game_standup) play('game_standup', true); else play('idle', true); }
    else if (pose === 'wave' && !facing && m.cur !== m.groups.wave && S.lastWave !== sch.slot.n + ':' + Math.floor((Date.now() - sch.slot.start) / 4000)) { S.lastWave = sch.slot.n + ':' + Math.floor((Date.now() - sch.slot.start) / 4000); play('wave', false); }
    else if (!m.cur || (m.cur === m.groups.walk) || (m.cur === m.groups.game_standup && pose !== 'game_standup')) play('idle', true);
    if (pose === 'leave' && !S.left && (Date.now() - sch.slot.start) / 1000 > (S.plan.end + LEAVE - 1.2)) { S.left = sch.slot.n; flash(); }
    // the jaw follows his voice
    const lvl = speakLevel(); S.jawK += (lvl - S.jawK) * Math.min(1, dt * (lvl > S.jawK ? 22 : 12)); jaw(S.jawK);
    if (S.bubble && S.bubble.p.isEnabled() && now > S.bubble.until && !S.speak) S.bubble.p.setEnabled(false);
    // walking up to him: a hello once a day; walking away closes the box
    if (dPlayer < GREET_R && !facing && !greetedToday() && !T.open && H.canAct()) greet();
    if (T.open && dPlayer > AWAY) close();
  }
  // ---- by Sherwood's fire ----
  const FIRE_IN = 11, FIRE_OUT = 17, FIRE_STAY = 20 * 60e3, FT = { state: null, sat: false, seen: [], next: 0, wait: 0, D: null };
  const turnTo = (yaw, k) => { let d = yaw - S.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; S.yaw += d * k; return Math.abs(d); };
  function fireEnd(vanish) { FT.D = null; FT.state = null; FT.sat = false; FT.seat = null; FT.next = performance.now() + 60e3; if (S.tag) S.tag.position.y = TAG_Y / SCALE; if (S.model && !vanish) play('idle', true); if (vanish) hide(true); }
  // the way to a log's front: straight, or round by one point clear of everything; else he appears there in a flash, as he does in every village
  function fireWay(F, to) {
    if (H.clear(S.x, S.z, to[0], to[1])) return [to];
    for (const r of [9, 13, 18]) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, p = [F.x + Math.sin(a) * r, F.z + Math.cos(a) * r]; if (H.clear(S.x, S.z, p[0], p[1]) && H.clear(p[0], p[1], to[0], to[1])) return [p, to]; }
    return null;
  }
  function fireTick(dt, now, sch, me) {
    const m = S.model;
    if (!FT.state) {
      if (!sch || sch.pose === 'arrive' || sch.pose === 'leave' || !S.shown || !me || now < FT.next || T.open || S.talking || S.greeting || !m?.groups.sit_idle || !m.groups.stand_to_sit || !H.canAct()) { FT.wait = 0; return false; }
      const F = H.fire?.(); if (!F || Math.hypot(me.x - F.x, me.z - F.z) > FIRE_IN || !F.seats.length) { FT.wait = 0; return false; }
      if ((FT.wait += dt) < 1.5) return false;
      const s = F.seats[0], fr = [s[0] + Math.sin(s[2]) * 1.35, s[1] + Math.cos(s[2]) * 1.35];
      FT.seat = s; FT.at = F; FT.path = fireWay(F, fr); FT.from = now; FT.sat = false; FT.talks = 0; FT.away = 0; FT.nextTalk = 0; FT.wait = 0;
      if (!FT.path) { flash(); S.x = fr[0]; S.z = fr[1]; S.y = H.ground(S.x, S.z) || S.y; flash(); FT.path = []; }
      FT.state = 'go'; fireAsk(); log('fire: a seat', s, FT.path.length);
    }
    if (!me || !H.canAct()) { fireEnd(true); return true; }
    const s = FT.seat, sec = (now - FT.t) / 1000, lenOf = (g) => (g.to - g.from) / 60;
    if (FT.state === 'go') {
      const p = FT.path[0];
      if (p) { const dx = p[0] - S.x, dz = p[1] - S.z, d = Math.hypot(dx, dz); if (d < .1) FT.path.shift(); else { const st = Math.min(d, SPEED * 1.25 * dt); S.x += dx / d * st; S.z += dz / d * st; turnTo(Math.atan2(dx, dz), Math.min(1, dt * 7)); play('walk', true, SPEED * 1.25 / WALK_NATIVE); } }
      else { play('idle', true); if (turnTo(s[2], Math.min(1, dt * 7)) < .06) { S.yaw = s[2]; FT.to = [S.x, S.z]; FT.t = now; FT.state = 'down'; play('stand_to_sit', false, 1, .1, true); } }
    } else if (FT.state === 'down') {
      const L = lenOf(m.groups.stand_to_sit), u = Math.min(1, sec / Math.min(.7, L)); S.x = FT.to[0] + (s[0] - FT.to[0]) * u; S.z = FT.to[1] + (s[1] - FT.to[1]) * u;
      if (sec > L - .05) { play('sit_idle', true); FT.state = 'on'; FT.sat = true; S.tag.position.y = (TAG_Y - 1) / SCALE; FT.nextTalk = now + 700; }
    } else if (FT.state === 'on') {
      const far = Math.hypot(me.x - FT.at.x, me.z - FT.at.z) > FIRE_OUT; FT.away = far ? FT.away + dt : 0;
      if (T.open) { if (FT.D) { FT.D = null; } FT.nextTalk = now + 12e3; play(S.speak ? 'sit_talk' : 'sit_idle', true); }
      else if (FT.D) fireTalk(now);
      else if (now > FT.nextTalk && FT.talks < 4 && FT.got) { const g = FT.got; FT.got = null; if (g.lines?.length) { FT.seen.push(g.id); if (FT.seen.length > 8) FT.seen.shift(); FT.talks++; FT.D = { l: g.lines, k: 0, at: 0 }; } else FT.nextTalk = now + 30e3; }
      else if (!FT.got && !FT.asking && now > FT.nextTalk - 12e3 && FT.talks < 4) fireAsk();
      const over = !sch && !FT.D && !T.open && now - FT.from > 90e3 && (FT.talks >= 4 || now - FT.from > FIRE_STAY);
      if ((FT.away > 3 && !T.open) || over) { FT.D = null; stopVoice(); if (!far) { showBubble("Alright, I've got a set in the next village. Keep the fire going, folks.", 4500); } const g = m.groups.stand_to_sit; m.cur?.stop(); m.cur = g; g.start(false, 1, g.to, g.from); FT.t = now; FT.state = 'up'; }
    } else if (FT.state === 'up') {
      const L = lenOf(m.groups.stand_to_sit), u = Math.min(1, sec / L); S.x = s[0] + (FT.to[0] - s[0]) * u; S.z = s[1] + (FT.to[1] - s[1]) * u;
      if (sec > L - .05) { m.cur?.stop(); m.cur = null; FT.sat = false; S.tag.position.y = TAG_Y / SCALE;
        if (!sch) { play('wave', false); FT.t = now; FT.state = 'bye'; }
        else { if (!H.clear(S.x, S.z, sch.x, sch.z)) { flash(); S.x = sch.x; S.z = sch.z; } fireEnd(false); } }
    } else if (FT.state === 'bye' && sec > 2.4) { flash(); fireEnd(true); return true; }
    const gy = H.ground(S.x, S.z); if (Number.isFinite(gy)) S.y += (gy - S.y) * Math.min(1, dt * 10);
    S.node.position.set(S.x, S.y, S.z); S.node.rotation.y = S.yaw;
    const D = FT.D, lvl = S.speak ? speakLevel() : D?.mute && now < D.mute ? (Math.sin(now * .021) + Math.sin(now * .013)) * .3 + .25 : 0; // (no voice for a line: the jaw still talks)
    S.jawK += (lvl - S.jawK) * Math.min(1, dt * (lvl > S.jawK ? 22 : 12)); jaw(S.jawK);
    if (S.bubble && S.bubble.p.isEnabled() && now > S.bubble.until && !S.speak) S.bubble.p.setEnabled(false);
    if (T.open && Math.hypot(me.x - S.x, me.z - S.z) > AWAY) close();
    return true;
  }
  // the next conversation, his lines' voice fetched ahead (one after the other: each is made as it is asked for)
  async function fireAsk() {
    if (FT.asking) return; FT.asking = true;
    try { const { ok, d } = await talkApi({ kind: 'fire', with: H.who?.() || [], not: FT.seen }); const g = ok ? d : { lines: [] }; FT.got = g;
      let q = Promise.resolve(); for (const l of g.lines || []) if (l.token) { l.voice = q = q.then(() => voiceOf(l.t, l.token)).catch(() => null); l.voice.then((b) => { l.buf = b; l.done = true; }); } else l.done = true;
    } catch (e) { FT.got = { lines: [] }; } finally { FT.asking = false; }
  }
  function fireTalk(now) {
    const D = FT.D; if (now < D.at) return; const l = D.l[D.k]; play('sit_idle', true);
    if (!l) { FT.D = null; FT.nextTalk = now + 26e3 + Math.random() * 14e3; return; }
    if (!l.done) { D.since ||= now; if (now - D.since < (D.k ? 7e3 : 14e3)) return; } // (his voice is still being made: a pause, then without it)
    D.since = 0; D.k++; const read = 1900 + l.t.length * 52;
    if (l.w === 'a') { const ms = l.buf ? l.buf.duration * 1000 + 350 : read; if (l.buf) speakBuf(l.buf); else D.mute = now + ms - 500; showBubble(l.t, ms); play(l.a === 'laugh' && m2('sit_laugh') && l.t.length < 60 ? 'sit_laugh' : D.k % 4 === 3 && m2('sit_talk_2') ? 'sit_talk_2' : m2('sit_talk') ? 'sit_talk' : 'sit_idle', true); D.at = now + ms + 250; }
    else { H.fireSay?.(l.w, l.t, read / 1000, l.a); D.at = now + read + 250; }
  }
  const m2 = (n) => !!S.model?.groups[n];
  function hide(gone) {
    S.shown = false; S.node?.setEnabled(false); if (S.bubble) S.bubble.p.setEnabled(false);
    if (gone) { stopVoice(); S.plan = null; }
    if (FT.state) { FT.state = null; FT.D = null; FT.sat = false; FT.next = performance.now() + 20e3; if (S.tag) S.tag.position.y = TAG_Y / SCALE; }
  }

  // ---- his house: in bed from 2 to 7 a.m. New York time; woken by a player, he sits up and talks, then lies back down ----
  const HOME_KIT = 'room_hub_anthony_home', HOME_ID = 'hub_anthony_home', WAKE_R = 3.2, LIE_AFTER = 5000;
  const PLANK = [1.6, .27, -Math.PI / 2]; // (#001's games pack without the sleep move yet: flat on his back, feet at the foot end)
  const SLEEPY = ["Mmf... five more minutes, buddy. Okay, okay. I'm up. Mostly.", "Who's there? It's the middle of the night and my alarm clock is a Rebel. Classic.",
    "I was dreaming I bombed at the club. Then I woke up and you were standing over my bed. Rough night."];
  const HM = { on: false, awake: false, busy: false, plank: false, closedAt: 0, x: 0, z: 0, sp: null };
  function homeRoom() { const r = H?.room?.(); return r && r.kit === HOME_KIT ? r : null; }
  function homeSpot() { const sp = window.SamuraiKit?.rooms?.[HOME_KIT]; return { sleep: sp?.sleep || [-3.75, .34, -4.95, Math.PI / 2], mid: sp?.bedMid || [-3.9, -4.92] }; }
  function homeTick(dt, now) {
    const R = homeRoom();
    if (!R) { if (HM.on) leaveHome(); return false; }
    if (!(asleep() || HM.awake)) { if (HM.on) leaveHome(); return true; }   // (out on his rounds: the note over the bed says where)
    if (!S.model) { if ((H.light || 0) < 2) loadModel(); return true; }
    if (!HM.on && S.pack === 'loading' && now - (HM.waitFrom ||= now) < 10000) return true; // (his moves pack first: up to 10 s)
    if (!HM.on) { HM.waitFrom = 0; enterHome(R); }
    const lvl = speakLevel(); S.jawK += (lvl - S.jawK) * Math.min(1, dt * (lvl > S.jawK ? 22 : 12)); jaw(S.jawK);
    if (S.bubble && S.bubble.p.isEnabled() && now > S.bubble.until && !S.speak) S.bubble.p.setEnabled(false);
    const me = R.me; if (T.open && me && Math.hypot(me.x - HM.x, me.z - HM.z) > AWAY + 2) close();
    // the talk over (the box closed, his line said): a few seconds later he lies back down
    if (HM.awake && !T.open && !S.speak && !HM.busy) { HM.closedAt ||= now; if (now - HM.closedAt > LIE_AFTER) { HM.awake = false; HM.closedAt = 0; lieDown(false); } }
    else HM.closedAt = 0;
    return true;
  }
  function enterHome(R) {
    const { sleep: sp, mid } = homeSpot(), base = R.holder.getAbsolutePosition();
    if (S.shown) hide(false);
    HM.on = true; HM.awake = false; HM.x = base.x + mid[0]; HM.z = base.z + mid[1]; HM.sp = [base.x + sp[0], base.y + sp[1], base.z + sp[2], sp[3]];
    S.tag?.setEnabled(false); S.node.setEnabled(true);
    // the room's lights light only their own meshes: him too
    for (const l of R.holder.parent?.metadata?.interiorLights || []) if (l.includedOnlyMeshes?.length) for (const m of S.model.meshes) if (!l.includedOnlyMeshes.includes(m)) l.includedOnlyMeshes.push(m);
    lieDown(true);
    log('home: in bed', HM.plank ? '(no sleep move: flat)' : '');
  }
  function lieDown(now) {
    const m = S.model, sp = HM.sp; if (!m || !sp) return;
    HM.plank = !m.groups.sleep;
    if (HM.plank) { S.node.position.set(sp[0] + PLANK[0], sp[1] + PLANK[1], sp[2]); S.node.rotation.set(PLANK[2], sp[3], 0); play('idle', true, 1, 1); }
    else { S.node.position.set(sp[0], sp[1], sp[2]); S.node.rotation.set(0, sp[3], 0); play('sleep', true, 1, now ? 1 : .02); }
  }
  function leaveHome() {
    HM.on = false; HM.awake = false; HM.busy = false; HM.closedAt = 0;
    if (T.open) close(); stopVoice(); if (S.bubble) S.bubble.p.setEnabled(false);
    if (S.node) { S.node.setEnabled(false); S.node.rotation.set(0, S.yaw, 0); }
    S.tag?.setEnabled(true); S.shown = false;
    if (S.model) play('idle', true, 1, 1);
  }
  async function wakeUp() {
    if (HM.awake) return open();
    HM.awake = true; HM.busy = true; audio();
    if (!HM.plank && S.model?.groups.wake) play('wake', false, .8, .02, true); // (sits up slowly, then holds it)
    open();
    const wait = document.createElement('div'); wait.className = 'ln him dots'; wait.textContent = 'Mmmf'; T.log.appendChild(wait); T.log.scrollTop = T.log.scrollHeight;
    try {
      const { ok, d } = await talkApi({ kind: 'wake' });
      wait.remove();
      const line = ok && d.reply ? d.reply : SLEEPY[Math.floor(Math.random() * SLEEPY.length)];
      addLine('him', line); showBubble(line); if (ok && d.voiceToken) say(line, d.voiceToken);
      if (ok && d.tipped > 0) { addLine('tip', `+${d.tipped} $REBEL from Ant-Thony`); H.toast?.(`+${d.tipped} $REBEL from Ant-Thony`); H.points?.(); }
    } catch (e) { wait.remove(); addLine('him', SLEEPY[0]); showBubble(SLEEPY[0]); }
    finally { HM.busy = false; }
    return true;
  }
  function noteText() {
    const w = where(), from = bedTime(), to = from ? wakesAt(from) : null;
    return `Out on my rounds! Right now I'm in ${w.name}${w.village === H.village ? ' (the gold dot on your map)' : ''}.\n\nI'm home from 2 to 7 in the morning, New York time${from && to ? ` (${clock(from)} to ${clock(to)} where you are)` : ''}: my beauty sleep. Knock. I might even get up.\n\n- Ant-Thony\n\nP.S. Don't read my joke notebook.`;
  }
  // the page asks (its O chain and its prompt line, in a room): near his bed or his note
  function homeNear() { const R = homeRoom(); if (!R || !R.me || !H.canActRoom?.()) return null; const { mid } = homeSpot(), b = R.holder.getAbsolutePosition(); return Math.hypot(R.me.x - b.x - mid[0], R.me.z - b.z - mid[1]) <= WAKE_R ? R : null; }
  function homePrompt() {
    if (!homeNear()) return null;
    if (asleep() || HM.awake) return !S.model || !HM.on ? null : HM.awake ? (T.open ? null : 'Press O to Talk to Ant-Thony') : 'Press O to Wake Ant-Thony';
    return 'Press O to Read the note';
  }
  function homeUse() {
    if (!homeNear()) return false;
    if (asleep() || HM.awake) { if (!S.model || !HM.on) return false; if (HM.awake) return open(); wakeUp(); return true; }
    H.read?.({ icon: '\u270D\uFE0F', title: 'A note over the bed', sub: 'Ant-Thony', text: noteText() }); return true;
  }

  // ---- the page asks ----
  const near = () => !!(S.shown && S.node?.isEnabled() && (() => { const me = H.player(); return me && Math.hypot(me.x - S.x, me.z - S.z) < NEAR; })());
  function talk() { if (!near() || !H.canAct()) return false; if (T.open) { if (!window.VillageTouch?.on) try { T.input.focus(); } catch (e) {} return true; } return open(); }
  function dots() {
    if (S.shown) return [{ x: S.x, z: S.z, color: '#e8c56a' }];
    if (H?.village === 'hub' && asleep()) { const d = H.doorOf?.(HOME_ID); if (d) return [{ x: d.x, z: d.z, color: '#e8c56a' }]; } // (asleep: his door)
    return [];
  }

  // a tap or a click on him (within 10 m) opens his box: where his body is on the screen (feet to head, a body wide),
  // a press that did not drag (the camera turns on a drag)
  function tapToTalk() {
    const cv = H.scene.getEngine().getRenderingCanvas(); if (!cv) return;
    let down = null;
    cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
    cv.addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 600 || !S.shown || T.open || !H.canAct()) return;
      const me = H.player(); if (!me || Math.hypot(me.x - S.x, me.z - S.z) > 10) return;
      const cam = H.scene.activeCamera; if (!cam) return;
      const eng = H.scene.getEngine(), vp = cam.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight()), M = H.scene.getTransformMatrix(), k = cv.clientWidth / eng.getRenderWidth();
      const at = (y) => B.Vector3.Project(new B.Vector3(S.x, S.y + y, S.z), B.Matrix.IdentityReadOnly, M, vp);
      const feet = at(0), head = at(3.3), r = cv.getBoundingClientRect();
      if (feet.z > 1 || head.z > 1) return;
      const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k, w = Math.max(18, Math.abs(feet.y - head.y) * .28);
      if (y < head.y - 10 || y > feet.y + 10 || Math.abs(x - (feet.x + head.x) / 2) > w) return;
      e.stopPropagation(); open();
    }, true);
  }

  // the Rebel panel's line: here now, or where he is and when he is next here
  function paintWhere() {
    const el = document.getElementById('hudAntWhere'); if (!el || !H) return;
    const w = where(), busy = H.busy?.() || null; let t;
    if (busy) t = busy;
    else if (w.home) t = `Asleep at home \u00b7 the Hub \u00b7 up at ${clock(wakesAt())}`;
    else if (w.village === H.village || FT.state) t = FT.state ? 'By the campfire' : 'Here now';
    else { const nx = nextIn(H.village), min = nx ? Math.max(1, Math.round((nx - Date.now()) / 60000)) : null; t = `${w.name}${min ? ` \u00b7 here in ${min} min` : ''}`; }
    if (el.textContent !== t) el.textContent = t;
  }

  function start(host) {
    if (started) return; started = true; H = host; B = window.BABYLON;
    paintWhere(); setInterval(paintWhere, 15000);
    H.scene.onBeforeRenderObservable.add(() => { try { tick(); } catch (e) { log('tick', e?.message); } });
    try { tapToTalk(); } catch (e) {}
    const w = where(); log('now in', w.village, 'here', w.village === H.village);
    if (w.home && H.village === 'hub') setTimeout(() => H.toast?.('Ant-Thony is asleep in his house by the pond: the gold dot on your map. Knock if you dare.'), 6000);
    else if (w.village === H.village) setTimeout(() => H.toast?.('Ant-Thony is in this village right now: look for the gold dot on your map and ask him anything.'), 6000);
  }
  window.VillageAnthony = {
    start, where, nextIn, talk, near, dots, open: () => T.open, close, asleep, wakesAt, homePrompt, homeUse,
    get speaking() { return !!S.speak; },
    sits: (x, z) => !!FT.state && !!FT.seat && Math.hypot(FT.seat[0] - x, FT.seat[1] - z) < .8, // (his log by the fire is taken)
    get fire() { return FT.state && { state: FT.state, sat: FT.sat, seat: FT.seat, talks: FT.talks, line: FT.D ? FT.D.k : null, seen: FT.seen.slice() }; },
    get loading() { return !!S.loading || S.pack === 'loading'; }, // (his model on its way: the Hub's opening film waits on black for it)
    get state() { const me = H?.player?.(); return { here: S.here, shown: S.shown, loaded: !!S.model, x: S.x, z: S.z, y: S.y, yaw: S.yaw, pose: S.model?.cur?.name?.replace('antThony_', '') || null, talking: S.talking, open: T.open, lines: T.lines.slice(), speaking: !!S.speak, jaw: S.jawK, route: ROUTE ? ROUTE.length : 0, greeted: greetedToday(), dist: me ? Math.hypot(me.x - S.x, me.z - S.z) : null, moves: S.model ? Object.keys(S.model.groups) : [] }; },
    get home() { return { on: HM.on, awake: HM.awake, plank: HM.plank, asleep: asleep(), x: S.node?.position.x, y: S.node?.position.y, z: S.node?.position.z, rx: S.node?.rotation.x, ry: S.node?.rotation.y, enabled: !!S.node?.isEnabled(), pose: S.model?.cur?.name?.replace('antThony_', '') || null }; },
    _test: { scheduled, homeTick: () => homeTick(0, performance.now()), wakeUp, noteText, setForce: (v) => { FORCE = v || ''; }, model: () => S.model, lie: () => lieDown(true), pose: (n, t) => { play(n, false, 1, 1, true); const g = S.model?.groups[n]; if (g && t != null) { g.goToFrame(g.from + t * (g.to - g.from)); g.pause(); } }, buildRoute: () => (ROUTE = buildRoute()), planOf, setRoute: (r) => { ROUTE = r; S.plan = null; }, greet, say, flash, tick, level: () => speakLevel(),
      jawDeg: () => { const m = S.model; if (!m?.jaw || !m.rest) return null; const q = B.Quaternion.Inverse(m.rest).multiply(m.jaw.rotationQuaternion); return 2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180 / Math.PI; } }
  };
})();
