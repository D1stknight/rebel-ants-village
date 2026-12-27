// Village HUD: the Rebel panel folds into a round Rebel button (top left) with a one-line quest tracker beside it, and a
// round minimap sits bottom right. The map turns with the camera (up = where the camera looks), the player's arrow sits
// in the middle, the quest target shows as a gold diamond (held on the rim when it is off the map), village gates and
// room doors as small marks, the player's group members as green dots (the one being gone to ringed and held on the
// rim), every game of the village as a violet circle with a white play sign (a tick once cleared; a game in a room: a
// small one on its door's corner), N on the rim. The first time games show on the map (once a device), a card beside it
// says what they are, and the map's ring glows violet meanwhile; the Controls guide lists every mark (HUD.markSVG). The map picture is one top-down render of the village, made once it is
// loaded; each frame only draws that picture and the marks (2D canvas). village.html calls init / buildMap / update.
(function () {
  const HUD = window.VillageHud = {};
  const GOLD = '#e8c56a', TEAL = '#5ecfca', GREEN = '#7be38a';
  // the game marks' violet: no other mark on the map is violet (gates red-orange, doors teal, the mission gold, the group
  // green, you white), and its play sign / tick tells it from a plain dot even without the colour
  const GAME = '#9d7bff', GAME_DONE = '#6a58a8', GAME_EDGE = '#1d0c4d', HINT_KEY = 'rebelAntsMapGamesHint:v1';
  let scene = null, opts = {}, cv = null, ctx = null, map = null, zoomR = 60, frame = 0, dpr = 1, built = false, dot = false, lastQuest = '';
  // phones (Oct 28, Miguel: "make the mission pop up something that you can click open ... another small circle under
  // your icon on the top", then "make it pop open when the mission changes"), computers too since Nov 2 (a bigger card:
  // "needs to be a little bigger so people can read it"): the quest line folds into a gold circle
  // under the Rebel button. A tap opens or folds it. A new mission (or progress on one, and the mission shown first in a
  // visit: sessionStorage) pops it open for a few seconds, waiting while a talk box, a card or a game is up; a red dot
  // on the circle until it has been seen.
  const MIS = { on: false, open: false, popUntil: 0, pending: false, news: false, shown: false, timer: 0 }, POP_MS = 5000, POP_KEY = 'rebelAntsQuestPopped:v1';

  const css = `
#rebelHudBtn{position:fixed;top:82px;left:28px;width:60px;height:60px;border-radius:50%;padding:0;border:none;cursor:pointer;z-index:13;
  background:rgba(5,10,28,.88);box-shadow:0 0 14px rgba(0,0,0,.45)}
#rebelHudBtn img{position:absolute;left:7px;top:7px;width:46px;height:46px;border-radius:50%;object-fit:cover;background:var(--selected-rebel-image-bg,rgba(255,255,255,.92));
  border:2px solid ${GOLD};box-sizing:border-box}
#rebelHudBtn svg{position:absolute;left:0;top:0;width:60px;height:60px;transform:rotate(-90deg)}
#rebelHudBtn .dot{position:absolute;right:1px;top:1px;width:13px;height:13px;border-radius:50%;background:#f0503c;border:2px solid #0a0d16;display:none}
#rebelHudBtn.has-news .dot{display:block}
#rebelHudBtn:hover img{filter:brightness(1.12)}
#rebelHudBtn .econ{position:absolute;right:-3px;bottom:-3px;width:23px;height:23px;border-radius:50%;background:#5865f2;border:2px solid #5865f2;
  box-shadow:0 0 0 2px rgba(5,10,28,.92);overflow:hidden;display:none}
#rebelHudBtn .econ img{position:static;width:100%;height:100%;border:none;border-radius:50%;object-fit:cover;background:#5865f2}
#questLine{position:fixed;top:144px;left:90px;width:max-content;max-width:min(330px,calc(100vw - 106px));box-sizing:border-box;padding:9px 14px 10px;
  background:rgba(5,10,28,.86);border:1px solid rgba(232,197,106,.42);border-radius:10px;z-index:12;pointer-events:none;display:none;
  box-shadow:0 4px 18px rgba(0,0,0,.42);transform-origin:0 50%;transform:translateX(-46px) scale(.3);opacity:0;
  transition:transform .22s cubic-bezier(.2,.9,.3,1.2),opacity .16s ease}
#questLine.open{transform:none;opacity:1;pointer-events:auto;cursor:pointer}
#questLine b{display:block;color:${GOLD};font:700 12.5px/1.25 'Cinzel Decorative',Georgia,serif;letter-spacing:.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#questLine span{display:block;color:#e8eeee;font:400 14px/1.45 'Noto Serif JP',Georgia,serif;margin-top:4px;max-height:4.35em;overflow:hidden}
html.vt-touch #questLine{max-width:min(300px,calc(100vw - 104px));padding:8px 12px 9px}
html.vt-touch #questLine b{font-size:11.5px}
html.vt-touch #questLine span{font-size:13px}
body:not(.rebel-panel-open) #selectedRebelPanel{display:none}
body.rebel-panel-open #selectedRebelPanel{top:152px}
body.rebel-panel-open #questLine{display:none!important}
#miniMap{position:fixed;right:22px;bottom:22px;width:170px;height:170px;border-radius:50%;z-index:12;cursor:pointer;display:none;
  box-shadow:0 0 0 3px rgba(232,197,106,.85),0 0 18px rgba(0,0,0,.55);background:rgba(5,10,28,.6)}
@media (max-width:480px){#miniMap{width:124px;height:124px;right:14px;bottom:62px}}
#miniMap.games-hint{animation:mapGamesGlow 1.1s ease-in-out infinite alternate}
@keyframes mapGamesGlow{from{box-shadow:0 0 0 3px rgba(232,197,106,.85),0 0 18px rgba(0,0,0,.55)}to{box-shadow:0 0 0 4px ${GAME},0 0 22px 6px rgba(157,123,255,.7)}}
#mapGamesHint{position:fixed;z-index:14;width:min(250px,calc(100vw - 32px));box-sizing:border-box;padding:10px 30px 11px 12px;cursor:pointer;
  background:rgba(5,10,28,.95);border:1px solid rgba(157,123,255,.8);border-radius:10px;box-shadow:0 6px 22px rgba(0,0,0,.5);
  color:#e8eeee;font:400 13px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;opacity:0;transform:translateY(6px);transition:opacity .2s ease,transform .2s ease}
#mapGamesHint.on{opacity:1;transform:none}
body.in-game #mapGamesHint,body.game-roam #mapGamesHint{display:none!important}
#mapGamesHint b{display:flex;align-items:center;gap:7px;color:#cdbdff;font:700 12.5px/1.2 'Cinzel Decorative',Georgia,serif;letter-spacing:.6px;margin-bottom:5px}
#mapGamesHint p{margin:0}
#mapGamesHint p+p{margin-top:4px;color:#aab4c8;font-size:12px}
#mapGamesHint .mk{display:inline-block;vertical-align:-4px}
#mapGamesHint kbd{display:inline-block;min-width:16px;text-align:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.28);border-bottom-width:2px;border-radius:4px;padding:0 5px;font:700 13px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;color:${GOLD}}
#mapGamesHint .x{position:absolute;top:3px;right:4px;border:0;background:none;color:#aab4c8;font-size:15px;line-height:1;cursor:pointer;padding:6px}
#mapGamesHint::after{content:'';position:absolute;width:12px;height:12px;background:rgba(5,10,28,.95);border:1px solid rgba(157,123,255,.8);transform:rotate(45deg);display:none}
#mapGamesHint.left::after{display:block;right:-7px;top:calc(var(--ay,50%) - 6px);border-left:0;border-bottom:0}
#mapGamesHint.up::after{display:block;bottom:-7px;left:calc(var(--ax,50%) - 6px);border-left:0;border-top:0}
#questBtn{position:fixed;top:152px;left:36px;width:44px;height:44px;box-sizing:border-box;border-radius:50%;padding:0;z-index:13;cursor:pointer;display:none;
  border:2px solid rgba(232,197,106,.65);background:rgba(10,16,32,.62);color:${GOLD};box-shadow:0 2px 10px rgba(0,0,0,.35);-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#questBtn svg{position:absolute;left:11px;top:11px;width:18px;height:18px;fill:currentColor}
#questBtn.open{background:rgba(232,197,106,.3);border-color:#ffe08a}
#questBtn .dot{position:absolute;right:-1px;top:-1px;width:13px;height:13px;box-sizing:border-box;border-radius:50%;background:#f0503c;border:2px solid #0a0d16;display:none}
#questBtn.has-news .dot{display:block}
body.rebel-panel-open #questBtn,body.in-game #questBtn,html.vt-touch body.vc-open #questBtn,html.vt-touch body.vc-open #questLine{display:none!important}
`;

  HUD.init = function (s, o = {}) {
    scene = s; opts = o;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    // the Rebel button: portrait in a gold ring, a thin ring for the next badge, a red dot for news (a new objective)
    const b = document.createElement('button'); b.id = 'rebelHudBtn'; b.type = 'button'; b.title = 'Your Rebel (Tab)';
    b.innerHTML = '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="27.5" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="4"/>' +
      '<circle id="rebelHudRing" cx="30" cy="30" r="27.5" fill="none" stroke="' + TEAL + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 999"/></svg><img alt=""><span class="dot"></span>' +
      '<span class="econ"><img alt=""></span>';
    document.body.appendChild(b);
    b.addEventListener('click', e => { e.stopPropagation(); HUD.togglePanel(); b.blur(); });
    const q = document.createElement('div'); q.id = 'questLine'; q.innerHTML = '<b></b><span></span>'; document.body.appendChild(q);
    // every screen starts with it folded, as on phones (Miguel, Oct 31: "the same as on the phone, and then you click it
    // to open it"); the button or Tab opens it, the button, Tab or Esc folds it. Computers used to remember it open
    // (rebelAntsHudPanelOpen): that old setting goes. On touch screens the stick and buttons step aside while it is open.
    try { localStorage.removeItem('rebelAntsHudPanelOpen'); } catch (e) {}
    document.body.classList.remove('rebel-panel-open');
    window.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault(); HUD.togglePanel();
    });
    { // every screen (computers since Nov 2: "like the phone, where there is a little diamond under the players circle")
      MIS.on = true;
      const m = document.createElement('button'); m.id = 'questBtn'; m.type = 'button'; m.title = 'Your mission'; m.setAttribute('aria-label', 'Mission'); m.setAttribute('aria-expanded', 'false');
      m.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/></svg><span class="dot"></span>';
      document.body.appendChild(m);
      m.addEventListener('click', e => { e.stopPropagation(); HUD.mission(!missionOpen()); m.blur(); });
      q.addEventListener('click', e => { e.stopPropagation(); HUD.mission(false); });
    }
    cv = document.createElement('canvas'); cv.id = 'miniMap'; cv.title = 'Map (click to zoom). Violet ▶ = a game, gold ◆ = your mission; Controls lists every mark'; document.body.appendChild(cv);
    cv.addEventListener('click', e => { e.stopPropagation(); zoomR = zoomR === 60 ? 140 : 60; });
    ctx = cv.getContext('2d');
    syncButton(); setInterval(syncButton, 700);
  };

  HUD.togglePanel = function (force) {
    const open = typeof force === 'boolean' ? force : !document.body.classList.contains('rebel-panel-open');
    document.body.classList.toggle('rebel-panel-open', open);
    if (open) { dot = false; document.getElementById('rebelHudBtn')?.classList.remove('has-news'); }
    else { window.togglePlayerGlovePanel?.(false); window.toggleSoundPanel?.(false); } // (the glove colours and the Sound panel open from the panel: they fold with it)
  };

  // the mission card on phones: open (a tap) or popped (a few seconds); HUD.mission(true | false) is a tap
  const missionOpen = () => MIS.open || performance.now() < MIS.popUntil;
  HUD.mission = function (on) {
    MIS.open = !!on; MIS.popUntil = 0; if (on) { MIS.pending = MIS.news = false; seen(); }
    paintMission();
  };
  function seen() { try { sessionStorage.setItem(POP_KEY, lastQuest); } catch (e) {} }
  function paintMission() {
    const m = document.getElementById('questBtn'), q = document.getElementById('questLine'); if (!m || !q) return;
    const open = MIS.shown && missionOpen();
    m.style.display = MIS.shown ? 'block' : 'none';
    m.classList.toggle('open', open); m.setAttribute('aria-expanded', String(open)); m.classList.toggle('has-news', MIS.news && !open);
    q.classList.toggle('open', open);
  }
  // nothing in front of the card's corner and the player is walking: the stick and buttons show (village.html hides them
  // for talk boxes, reading cards, the Rebel panel, the chat, board games, dance-offs), and no quest or badge card is up
  // (computers: walking, and village.html's covered(): a talk box, a card, a panel, the chat, a board game or a dance-off)
  const clearView = () => (window.VillageTouch?.on ? !!document.getElementById('vtouch')?.classList.contains('on') : !!opts.isWalking?.() && !opts.covered?.())
    && !['questCelebration', 'badgeUnlockPopup'].some(id => document.getElementById(id)?.classList.contains('on'));
  function missionTick(shown, text, changed, first) {
    if (changed) {
      if (missionOpen()) seen(); // (open: the new words show there)
      else { let was = ''; try { was = sessionStorage.getItem(POP_KEY) || ''; } catch (e) {} if (!first || was !== text) MIS.pending = MIS.news = true; }
    }
    MIS.shown = !!shown;
    if (MIS.pending && MIS.shown && !missionOpen() && clearView()) {
      MIS.pending = MIS.news = false; MIS.popUntil = performance.now() + POP_MS; seen();
      clearTimeout(MIS.timer); MIS.timer = setTimeout(paintMission, POP_MS + 30);
    }
    paintMission();
  }

  // keep the button and the quest line in step with the panel (portrait, badge progress, active quest)
  function syncButton() {
    const b = document.getElementById('rebelHudBtn'); if (!b) return;
    const src = document.getElementById('selectedRebelImage')?.getAttribute('src'), img = b.querySelector(':scope > img');
    if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
    // signed in with Discord (the panel's Discord circle): the Discord picture on the button's lower right
    const eb = document.getElementById('econBadge'), signed = !!eb?.classList.contains('on'), ei = signed ? eb.querySelector('img') : null, m = b.querySelector('.econ');
    if (m) {
      const es = ei?.getAttribute('src') || '';
      m.style.display = es ? 'block' : 'none';
      if (es && m.firstChild.getAttribute('src') !== es) m.firstChild.setAttribute('src', es);
      b.title = signed ? 'Your Rebel (Tab) · ' + eb.title : 'Your Rebel (Tab)';
    }
    const fill = parseFloat(document.getElementById('hudProgressFill')?.style.width) || 0, C = 2 * Math.PI * 27.5;
    document.getElementById('rebelHudRing')?.setAttribute('stroke-dasharray', `${(C * Math.max(0, Math.min(100, fill)) / 100).toFixed(1)} ${C.toFixed(1)}`);
    const tr = document.getElementById('questTrackerObjective'), on = document.getElementById('questTracker');
    const text = (tr?.textContent || '').trim(), q = document.getElementById('questLine');
    const shown = text && (!on || getComputedStyle(on).display !== 'none') && opts.isWalking?.();
    if (q) {
      q.style.display = shown ? 'block' : 'none';
      if (shown) { const i = text.indexOf(':'); q.querySelector('b').textContent = '◆ ' + (i > 0 ? text.slice(0, i) : 'Quest'); q.querySelector('span').textContent = i > 0 ? text.slice(i + 1).trim() : text; }
    }
    const changed = !!text && text !== lastQuest, first = changed && !lastQuest;
    if (changed) { if (!MIS.on && lastQuest && !document.body.classList.contains('rebel-panel-open')) { dot = true; b.classList.add('has-news'); } lastQuest = text; }
    if (MIS.on) missionTick(shown, text, changed, first); // (phones: the red dot goes on the mission circle)
  }

  // one top-down picture of the village (looking straight down from far above, fog off), read back into a canvas.
  // The camera is a perspective one with a narrow view from 8 km up, not an orthographic one: every material keeps the
  // shader versions it draws the game with (an orthographic camera needs its own version of each, CAMERA_ORTHOGRAPHIC:
  // about 60 programs compiled at once as walking starts, the iPhone's crash on Enter Village). From that height
  // something 10 m up lands half a metre off at the map's rim. Its projection is set here (square, the render target's
  // shape: a camera works its aspect out from the canvas). The picture is taken once the render target reports every
  // mesh ready (else it comes out as the bare sky colour). Fog is zeroed by its strength, not its mode, so no fog shader
  // versions are needed on top.
  HUD.buildMap = function (R = 320, size = 1024, tries = 3) {
    if (!scene) return Promise.resolve(false);
    const H = 8000, e = scene.getEngine(), rev = !!e.useReverseDepthBuffer;
    const cam = new BABYLON.FreeCamera('miniMapCam', new BABYLON.Vector3(0, H, 0), scene);
    cam.rotation = new BABYLON.Vector3(Math.PI / 2, 0, 0); // looking straight down, +z (north) up, +x right
    cam.fov = 2 * Math.atan(R / H); cam.minZ = H - 800; cam.maxZ = H + 300; // the ground from 300 m down to 800 m up
    const P = scene.useRightHandedSystem ? BABYLON.Matrix.PerspectiveFovRH : BABYLON.Matrix.PerspectiveFovLH;
    cam.freezeProjectionMatrix(P(cam.fov, 1, rev ? cam.maxZ : cam.minZ, rev ? cam.minZ : cam.maxZ, e.isNDCHalfZRange, 0, rev));
    const rtt = new BABYLON.RenderTargetTexture('miniMapRTT', size, scene, false, true);
    rtt.activeCamera = cam;
    const pr = scene.getTransformNodeByName('playerRoot');
    rtt.renderList = null; // a predicate, as the main render picks meshes (instanced copies draw through their source)
    rtt.renderListPredicate = m => HUD.mapDraws(m, pr);
    const noFog = fn => { const f = [scene.fogDensity, scene.fogStart, scene.fogEnd]; scene.fogDensity = 0; scene.fogStart = 1e7; scene.fogEnd = 2e7; try { return fn(); } finally { [scene.fogDensity, scene.fogStart, scene.fogEnd] = f; } };
    const t0 = performance.now();
    const ready = () => new Promise(res => {
      const tick = () => {
        let ok = false; try { ok = noFog(() => rtt.isReadyForRendering()); } catch (e) { ok = true; }
        if (ok || performance.now() - t0 > 20000) res(ok); else setTimeout(tick, 150);
      };
      tick();
    });
    let shot = null;
    return ready().then(ok => {
      // in the light the page gives the picture (noon, whatever the hour: a night picture is too dark to read and
      // an almost black one counts as not drawn yet)
      const draw = () => noFog(() => rtt.render(false));
      try { if (opts.mapLight) opts.mapLight(draw); else draw(); } catch (e) { console.warn('minimap render failed', e); }
      return rtt.readPixels();
    }).then(px => {
      if (!px) return false;
      const src = new Uint8Array(px.buffer || px), n = size * size;
      // an empty picture (nothing drawn yet) is one colour: keep the old one and try again a little later
      let differ = 0; for (let i = 0; i < n; i += 37) { const j = i * 4; if (Math.abs(src[j] - src[0]) + Math.abs(src[j + 1] - src[1]) + Math.abs(src[j + 2] - src[2]) > 24) differ++; }
      if (differ < n / 37 * .03) { shot = 'empty'; return false; }
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'), im = g.createImageData(size, size);
      for (let y = 0; y < size; y++) im.data.set(src.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); // GL rows run bottom up
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
      g.putImageData(im, 0, 0);
      map = { img: c, x0: -R, z1: R, mpp: 2 * R / size };
      built = true;
      try { opts.onMapBuilt?.(c, R); } catch (e) {}
      return true;
    }).catch(e => { console.warn('minimap read failed', e); return false; }).finally(() => {
      rtt.dispose(); cam.dispose();
      if (shot === 'empty' && tries > 1) setTimeout(() => HUD.buildMap(R, size, tries - 1), 5000);
    });
  };
  // a picture kept from an earlier visit shows at once; the live render replaces it when ready
  HUD.setMapImage = function (img, R = 320) { const size = img?.width || img?.naturalWidth; if (!size || built) return false; map = { img, x0: -R, z1: R, mpp: 2 * R / size }; return true; };
  HUD.isBuilt = () => built;
  HUD._mapImage = () => map?.img || null; // the picture itself (tests)

  // what the top-down picture draws: not the sky, weather, birds, players, villagers, markers or moving cars (they would
  // stay painted where they were), nor what the page leaves out (items to pick up, its films' pieces). The page counts
  // the same, so a second picture is taken only when it would show more of the village.
  const MAP_SKIP = /sky|cloud|mist|fog|rain|snow|bird|player|npc|ghost|questTarget|glint|shadow|halo|beam|ray|saintsTraffic/i;
  HUD.mapDraws = (m, pr = scene && scene.getTransformNodeByName('playerRoot')) => m.isEnabled() && !MAP_SKIP.test(m.name || '') && !inside(m, pr) && !opts.mapSkip?.(m);
  function inside(m, root) { if (!root) return false; for (let n = m; n; n = n.parent) if (n === root) return true; return false; }

  HUD.update = function () {
    if (!cv) return;
    const walking = !!opts.isWalking?.(), show = walking && !opts.inInterior?.();
    if (cv.style.display !== (show ? 'block' : 'none')) cv.style.display = show ? 'block' : 'none';
    if (!show) { HINT.mapAt = 0; if (HINT.on) hideHint(); } // (the hint goes with the map; it waits two seconds of map again)
    if (!show || (++frame % 2)) return;
    const pr = scene.getTransformNodeByName('playerRoot'); if (!pr) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cv.clientWidth * dpr); if (!W) return;
    if (cv.width !== W) { cv.width = cv.height = W; }
    const yaw = window._walkCamera ? window._walkCamera.yaw : pr.rotation.y + Math.PI;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = fz, rz = -fx; // the camera's forward and right on the ground
    const c = W / 2, s = c / zoomR, px = pr.position.x, pz = pr.position.z;
    const P = (x, z) => { const vx = x - px, vz = z - pz; return [c + (vx * rx + vz * rz) * s, c - (vx * fx + vz * fz) * s]; };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W);
    ctx.save(); ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#1c2a20'; ctx.fillRect(0, 0, W, W);
    if (map) {
      const m = map.mpp;
      ctx.setTransform(m * rx * s, -m * fx * s, -m * rz * s, m * fz * s, ((map.x0 - px) * rx + (map.z1 - pz) * rz) * s + c, -((map.x0 - px) * fx + (map.z1 - pz) * fz) * s + c);
      const night = (window._walkLightK ?? 0) > .5;
      ctx.filter = night ? 'brightness(1.9) saturate(1.15)' : 'saturate(1.1)';
      ctx.drawImage(map.img, 0, 0);
      ctx.filter = 'none'; ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // view cone, then the marks, then the player's arrow on top
    ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, c * .62, -Math.PI / 2 - .55, -Math.PI / 2 + .55); ctx.closePath(); ctx.fill();
    for (const n of scene.transformNodes) {
      const t = n.metadata?.type;
      if (t !== 'village_gate' && t !== 'interior_entrance') continue;
      if (!n.isEnabled?.() || n.metadata?.isClone === false) continue;
      const [x, y] = P(n.position.x, n.position.z); if ((x - c) ** 2 + (y - c) ** 2 > c * c) continue;
      if (t === 'village_gate') { ctx.fillStyle = '#ff7a5a'; ctx.strokeStyle = '#3a0d05'; ctx.lineWidth = dpr; ctx.beginPath(); ctx.arc(x, y, 4.5 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      else { ctx.fillStyle = TEAL; ctx.strokeStyle = '#06302e'; ctx.lineWidth = dpr; ctx.fillRect(x - 3 * dpr, y - 4 * dpr, 6 * dpr, 8 * dpr); ctx.strokeRect(x - 3 * dpr, y - 4 * dpr, 6 * dpr, 8 * dpr); }
    }
    // the Hub's Hall of Villages: a dot in each gate's own colour
    for (const g of opts.hall?.() || []) { const [x, y] = P(g.x, g.z); if ((x - c) ** 2 + (y - c) ** 2 > c * c) continue; ctx.fillStyle = `rgb(${g.col.map(v => Math.round(70 + v * 185)).join(',')})`; ctx.strokeStyle = '#14100c'; ctx.lineWidth = dpr; ctx.beginPath(); ctx.arc(x, y, 3 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    // the village's games (the page's list: where each is played; a game in a room on its door's corner). Inside the map
    // only. While the hint card shows, each one pulses a ring.
    const gm = opts.games?.(); let shownGames = 0;
    if (gm && gm.length) {
      const pulse = HINT.on ? .5 + .5 * Math.sin(performance.now() / 160) : 0;
      for (const g of gm) {
        let [x, y] = P(g.x, g.z); if (g.door) { x += 5 * dpr; y -= 6 * dpr; }
        const r = (g.door ? 4.2 : 5.6) * dpr; if ((x - c) ** 2 + (y - c) ** 2 > (c - r) ** 2) continue;
        if (pulse) { ctx.strokeStyle = `rgba(205,189,255,${(.35 + .5 * pulse).toFixed(3)})`; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(x, y, r + (2.5 + 2.5 * pulse) * dpr, 0, Math.PI * 2); ctx.stroke(); }
        gameMark(x, y, r, g.done); shownGames++;
      }
    }
    HUD.gamesShown = shownGames;
    const q = opts.questTarget?.();
    if (q) {
      let [x, y] = P(q.x, q.z); const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), rim = c - 9 * dpr;
      if (d > rim) { x = c + dx / d * rim; y = c + dy / d * rim; }
      ctx.fillStyle = GOLD; ctx.strokeStyle = '#3c2800'; ctx.lineWidth = 1.5 * dpr; const k = 6 * dpr;
      ctx.beginPath(); ctx.moveTo(x, y - k * 1.3); ctx.lineTo(x + k, y); ctx.lineTo(x, y + k * 1.3); ctx.lineTo(x - k, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // the group (village-groups.js): its members here as green dots; past the rim only the one being gone to (and a small
    // dot for the others, so their way shows); a member in a room: a square on its door. An event being gone to
    // (village-stage.js): a gold square on its room's door (f.color)
    const fr = opts.friends?.();
    if (fr && fr.length) for (const f of fr) {
      let [x, y] = P(f.x, f.z); const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), rim = c - 8 * dpr, out = d > rim;
      if (out) { x = c + dx / d * rim; y = c + dy / d * rim; }
      const r = (f.goal ? 5.5 : out ? 2.6 : 4) * dpr;
      if (f.goal) { ctx.strokeStyle = f.color ? 'rgba(232,197,106,.7)' : 'rgba(123,227,138,.6)'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(x, y, r + (4 + Math.sin(performance.now() / 180) * 1.5) * dpr, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = out && !f.goal ? .75 : 1;
      ctx.fillStyle = f.color || GREEN; ctx.strokeStyle = f.color ? '#3c2800' : '#0b2e12'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath();
      if (f.door) ctx.rect(x - r, y - r, 2 * r, 2 * r); else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const a = pr.rotation.y, ax = Math.sin(a) * rx + Math.cos(a) * rz, ay = -(Math.sin(a) * fx + Math.cos(a) * fz), L = 9 * dpr;
    const nx = -ay, ny = ax; // across the arrow
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath();
    ctx.moveTo(c + ax * L, c + ay * L); ctx.lineTo(c - ax * L * .7 + nx * L * .7, c - ay * L * .7 + ny * L * .7); ctx.lineTo(c - ax * L * .3, c - ay * L * .3); ctx.lineTo(c - ax * L * .7 - nx * L * .7, c - ay * L * .7 - ny * L * .7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // N on the rim, where world north (+z) lies on the turned map
    const nA = Math.atan2(-fz, rz), nR = c - 10 * dpr, Nx = c + Math.cos(nA) * nR, Ny = c + Math.sin(nA) * nR;
    ctx.fillStyle = 'rgba(10,13,22,.92)'; ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(Nx, Ny, 8 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = GOLD; ctx.font = `bold ${10 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', Nx, Ny + .5 * dpr);
    hintTick(shownGames);
  };

  // a game mark on the map: a violet circle with a white play sign, cleared: a darker one with a tick (as HUD.markSVG)
  function gameMark(x, y, r, done) {
    ctx.fillStyle = done ? GAME_DONE : GAME; ctx.strokeStyle = GAME_EDGE; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle = '#ffffff';
    if (done) { ctx.lineWidth = Math.max(1.3 * dpr, r * .3); ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x - r * .46, y + r * .02); ctx.lineTo(x - r * .12, y + r * .36); ctx.lineTo(x + r * .46, y - r * .32); ctx.stroke(); ctx.lineCap = ctx.lineJoin = 'miter'; }
    else { ctx.beginPath(); ctx.moveTo(x - r * .3, y - r * .5); ctx.lineTo(x + r * .55, y); ctx.lineTo(x - r * .3, y + r * .5); ctx.closePath(); ctx.fill(); }
  }

  // the map's marks as small pictures for the page's own key (the Controls guide, the Journal, the hint card)
  HUD.markSVG = function (kind, size = 18) {
    const a = `class="mk" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" focusable="false"`;
    const play = '<path d="M7.6 5.6 14.6 10 7.6 14.4z" fill="#fff"/>', tick = '<path d="M5.9 10.2 8.8 13 14.2 7.3" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>';
    switch (kind) {
      case 'game': return `<svg ${a}><circle cx="10" cy="10" r="8.3" fill="${GAME}" stroke="${GAME_EDGE}" stroke-width="1.6"/>${play}</svg>`;
      case 'done': return `<svg ${a}><circle cx="10" cy="10" r="8.3" fill="${GAME_DONE}" stroke="${GAME_EDGE}" stroke-width="1.6"/>${tick}</svg>`;
      case 'doorgame': return `<svg ${a}><rect x="3.5" y="5" width="7.5" height="11" fill="${TEAL}" stroke="#06302e" stroke-width="1.2"/><circle cx="13.6" cy="6.6" r="5.4" fill="${GAME}" stroke="${GAME_EDGE}" stroke-width="1.3"/><path d="M12.1 4.1 16.6 6.6 12.1 9.1z" fill="#fff"/></svg>`;
      case 'quest': return `<svg ${a}><path d="M10 1.8 16.2 10 10 18.2 3.8 10z" fill="${GOLD}" stroke="#3c2800" stroke-width="1.5"/></svg>`;
      case 'gate': return `<svg ${a}><circle cx="10" cy="10" r="5.6" fill="#ff7a5a" stroke="#3a0d05" stroke-width="1.3"/></svg>`;
      case 'door': return `<svg ${a}><rect x="6" y="4.6" width="8" height="10.8" fill="${TEAL}" stroke="#06302e" stroke-width="1.3"/></svg>`;
      case 'group': return `<svg ${a}><circle cx="10" cy="10" r="5.4" fill="${GREEN}" stroke="#0b2e12" stroke-width="1.6"/></svg>`;
      case 'anthony': return `<svg ${a}><circle cx="10" cy="10" r="5.4" fill="${GOLD}" stroke="#3c2800" stroke-width="1.6"/></svg>`;
      case 'event': return `<svg ${a}><circle cx="10" cy="10" r="8.6" fill="none" stroke="rgba(232,197,106,.75)" stroke-width="1.6"/><rect x="5.6" y="5.6" width="8.8" height="8.8" fill="${GOLD}" stroke="#3c2800" stroke-width="1.5"/></svg>`;
      case 'you': return `<svg ${a}><path d="M10 2.4 15.6 16.2 10 12.6 4.4 16.2z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
      default: return '';
    }
  };

  // the first time game marks show on the map (once a device): a card beside the map saying what they are, the map's ring
  // glowing violet and the marks pulsing meanwhile. It waits until the map has shown for two seconds and nothing covers
  // the view (a card, a talk box, a game, a film: opts.canHint), sits where no button is (left of the map, else above it
  // and what sits above it), and goes on a tap or the ✕ (never by itself: Miguel, Dec 27). Seen = on screen 4 s, or closed.
  const HINT = { on: false, el: null, at: 0, mapAt: 0, placedAt: 0 };
  function hintSeen() { try { return localStorage.getItem(HINT_KEY) === '1'; } catch (e) { return false; } }
  function markHintSeen() { try { localStorage.setItem(HINT_KEY, '1'); } catch (e) {} }
  function hintTick(shown) {
    const now = performance.now();
    if (!HINT.mapAt) HINT.mapAt = now;
    if (HINT.on) {
      if (now - HINT.at > 4000) markHintSeen();
      if (!clearView() || opts.canHint?.() === false) return hideHint();
      if (now - HINT.placedAt > 500) placeHint();
      return;
    }
    if (!shown || now - HINT.mapAt < 2000 || hintSeen() || !clearView() || opts.canHint?.() === false) return;
    showHint();
  }
  function showHint() {
    let el = HINT.el;
    if (!el) {
      el = HINT.el = document.createElement('div'); el.id = 'mapGamesHint'; el.setAttribute('role', 'status');
      el.addEventListener('click', e => { e.stopPropagation(); markHintSeen(); hideHint(); });
      document.body.appendChild(el);
    }
    const touch = !!window.VillageTouch?.on;
    el.innerHTML = `<button class="x" type="button" aria-label="Close">✕</button><b>${HUD.markSVG('game', 20)}Games on your map</b>`
      + `<p>Each ${HUD.markSVG('game')} is a game. Walk to it and ${window.VillagePad?.on ? `press <kbd>${window.VillagePad.name('x')}</kbd>` : touch ? 'tap <kbd>Use</kbd>' : 'press <kbd>O</kbd>'} to play. ${HUD.markSVG('done')} means you've cleared it.</p>`
      + `<p>Every mark on the map is listed in Controls${touch ? ' (in your Rebel panel)' : ' (the round button, top right)'}.</p>`;
    el.style.display = 'block'; HINT.on = true; HINT.at = performance.now();
    placeHint();
    requestAnimationFrame(() => el.classList.add('on'));
    cv.classList.add('games-hint');
  }
  function hideHint() {
    HINT.on = false; cv?.classList.remove('games-hint');
    const el = HINT.el; if (!el) return;
    el.classList.remove('on'); setTimeout(() => { if (!HINT.on) el.style.display = 'none'; }, 220);
  }
  // left of the map (beside it, then level with its top), else above it, stepping up past what sits there; a spot where
  // the card covers no button, link, field, stick or the map, inside the screen. The arrow only when it is right beside
  // the map (a card further up has none: the map's glow shows which map it means).
  function placeHint() {
    const el = HINT.el; if (!el || !cv) return;
    HINT.placedAt = performance.now();
    const m = cv.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, G = 12, E = 8;
    const w = el.offsetWidth, h = el.offsetHeight;
    const blocks = [...document.querySelectorAll('button,a[href],input,select,textarea,[role="button"],canvas#miniMap,#vtStick,.vtBtn,#vtouch .stick')]
      .filter(b => !el.contains(b) && b.getClientRects().length).map(b => [b, b.getBoundingClientRect()])
      .filter(([b, r]) => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw && shownOnScreen(b))
      .map(([, r]) => r);
    const free = (x, y) => x >= E && y >= E && x + w <= vw - E && y + h <= vh - E && !blocks.some(r => x < r.right && x + w > r.left && y < r.bottom && y + h > r.top);
    const cands = [['left', m.left - G - w, m.top + m.height / 2 - h / 2], ['left', m.left - G - w, m.top - 4], ['left', m.left - G - w, m.bottom - h + 4]];
    const ux = Math.max(E, Math.min(vw - E - w, m.right - w));
    cands.push(['up', ux, m.top - G - h]);
    for (let y = m.top - G - h - 8; y >= E; y -= 8) cands.push(['far', ux, y]);
    let pick = cands.find(([, x, y]) => free(x, y));
    if (!pick) pick = ['far', Math.max(E, (vw - w) / 2), Math.max(E, Math.min(vh - h - E, 76))];
    const [side, x, y] = pick;
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
    el.classList.toggle('left', side === 'left'); el.classList.toggle('up', side === 'up');
    if (side === 'left') el.style.setProperty('--ay', Math.round(Math.max(14, Math.min(h - 14, m.top + m.height / 2 - y))) + 'px');
    if (side === 'up') el.style.setProperty('--ax', Math.round(Math.max(14, Math.min(w - 14, m.left + m.width / 2 - x))) + 'px');
    HUD.hintPlace = { side, x: Math.round(x), y: Math.round(y), w, h }; // (tests)
  }
  // drawn and seen: not in a hidden panel (a talk box or card kept in the page at opacity 0 keeps its buttons' boxes)
  function shownOnScreen(b) {
    if (b.checkVisibility) return b.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    for (let n = b; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05) return false; }
    return true;
  }
  HUD.hint = HINT; HUD.showHint = showHint; // (tests)
})();
