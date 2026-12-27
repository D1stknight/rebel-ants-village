// Game controllers (Dec 27, Miguel: "getting real game controllers like xbox or PS5 to work with the game"): the browser's
// Gamepad API, Xbox / PlayStation / Switch Pro, by cable or Bluetooth. Step 1: walking, the camera, the moves, riding,
// cards, menus and talk boxes. Most buttons press the key the game already knows (the same way assets/village-touch.js does);
// the left stick gives the walk its own angle (VillagePad.axis, like the phone's stick); with a window open the left stick or
// the d-pad moves a gold frame from button to button, A presses, B goes back, the right stick scrolls.
// View: the mission; held, the gold frame goes round the buttons of the screen itself (HUD). The d-pad has their short ways: a tap or a hold.
// In a board game the stick and d-pad are the arrow keys, A Space, X O, Y Enter, B Esc (games of their own come in step 2).
(() => {
  const P = window.VillagePad = { on: false, kind: 'xbox', axis: null, connected: false };
  const NAMES = {
    xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: 'Menu', view: 'View' },
    ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', menu: 'Options', view: 'Create' },
    switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', menu: '+', view: '−' }
  };
  const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 }; // (the button with the logo, 16, is the computer's own: a Mac opens its games screen on it)
  P.name = k => NAMES[P.kind][k] || k;
  // the game's words name the keyboard's keys: with the controller in hand they name its buttons
  P.text = t => P.on ? String(t).replace(/\b([Pp]ress|[Tt]ap) (O|Use)\b/g, (m, w) => (w[0] === 'P' || w[0] === 'T' ? 'Press ' : 'press ') + P.name('x')) : t;
  let H = null, raf = 0, last = 0, prev = [], stickOn = false;

  const st = document.createElement('style');
  st.textContent = `.pad-focus{outline:3px solid #ffd877!important;outline-offset:3px;box-shadow:0 0 18px rgba(255,216,119,.55)!important}
body.pad-on #vtouch{display:none!important}
body.pad-on:not(:has(.pad-focus:not(#wb))) #wb:not(.on)::after{content:" · " var(--pad-a,"A");opacity:.7}
#padAir{position:fixed;z-index:12;left:50%;transform:translateX(-50%);display:none;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;text-align:center;padding:7px 14px;border-radius:9px;background:rgba(5,10,28,.86);border:1px solid rgba(255,216,119,.45);color:#f3ead0;font:600 13px/1.4 -apple-system,'Segoe UI',Arial,sans-serif;pointer-events:none}
#padAir b{color:#ffd877}
#padTip{position:fixed;z-index:75;display:none;transform:translate(-50%,0);padding:5px 10px;border-radius:7px;background:rgba(5,10,28,.95);border:1px solid rgba(255,216,119,.7);color:#ffe9b0;font:600 13px/1.25 -apple-system,'Segoe UI',Arial,sans-serif;white-space:nowrap;pointer-events:none}
body.pad-on #badgeUnlockPopup .badge-popup-close::after,body.pad-on #questCelebrationContinue::after,body.pad-on #playerStartupEnter::after{content:" · " var(--pad-a,"A")!important;opacity:.7}`;
  document.head.appendChild(st);
  const tip = document.createElement('div'); tip.id = 'padTip';
  const air = document.createElement('div'); air.id = 'padAir'; // the aerial view's own controls, over Enter Village
  function airHint(on) {
    if (!on) { if (air.style.display !== 'none') air.style.display = 'none'; return; }
    if (!air.isConnected) document.body.appendChild(air); const n = P.name;
    const h = `<b>Sticks</b> look around &nbsp; <b>${n('rt')}</b> zoom in &nbsp; <b>${n('lt')}</b> zoom out &nbsp; <b>${n('view')}</b> other buttons &nbsp; <b>${n('a')}</b> enter`; if (air._h !== h) { air._h = h; air.innerHTML = h; }
    air.style.display = 'block'; const w = $('wb')?.getBoundingClientRect(); air.style.bottom = (w ? innerHeight - w.top + 12 : 90) + 'px';
  }

  const kindOf = id => /054c|sony|dualsense|dualshock|playstation|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|switch|pro controller/i.test(id) ? 'switch' : 'xbox';
  const $ = id => document.getElementById(id);
  const key = (k, down) => document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, code: k.length === 1 && k !== ' ' ? 'Key' + k.toUpperCase() : k === ' ' ? 'Space' : k, bubbles: true, cancelable: true }));
  const tap = k => { key(k, true); setTimeout(() => key(k, false), 60); };
  const held = new Set();
  function hold(next) { // (R after the way it runs, let go before it: R alone runs straight ahead)
    const o = [...held].filter(k => !next.has(k)).sort((a, b) => (b === 'r') - (a === 'r')), n = [...next].filter(k => !held.has(k)).sort((a, b) => (a === 'r') - (b === 'r'));
    for (const k of o) { held.delete(k); key(k, false); } for (const k of n) { held.add(k); key(k, true); }
  }
  function release() { P.axis = null; stickOn = false; hold(new Set()); }

  function setOn(on) {
    if (P.on === on) return; P.on = on;
    document.body.classList.toggle('pad-on', on); document.body.style.setProperty('--pad-a', JSON.stringify(P.name('a')));
    if (!on) { release(); unfocus(); hud = false; airHint(false); }
  }
  // the keyboard, the mouse or a finger takes over again (the keys sent from here are not trusted events)
  addEventListener('keydown', e => { if (e.isTrusted) setOn(false); }, true);
  addEventListener('pointerdown', e => { if (e.isTrusted) setOn(false); }, true);

  // ── windows: the one on top, its buttons, the gold frame ──
  const LAYERS = ['photoOverlay', 'vcMenu', 'vcPanel', 'gameHowTo', 'gameResult', 'gtWrap', 'interiorInfoOverlay', 'villageGateOverlay', 'progressionOverlay', 'npcDialogueOverlay', 'antTalk', 'panel', 'ctrlWrap', 'glovePanel', 'soundPanel', 'emoteBar', 'vgInvite', 'vsHost', 'playerStartupOverlay', 'ldProblem'];
  const seen = el => { if (!el) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(el).visibility !== 'hidden'; };
  // the buttons of the screen itself, with their names under the frame (most are only a picture)
  const HUD = document.createElement('div'); HUD.id = 'padHud'; let hud = false;
  const HUD_NAMES = { questBtn: 'Your mission', rebelHudBtn: 'Your Rebel', returnHubBtn: 'Return to Hub', ctrlBtn: 'Controls', vcBtn: 'Chat', clipBtn: 'Record a video', photoBtn: 'Take a photo', backToLobbyBtn: 'Back to Lobby', miniMap: 'Map: zoom in or out', wb: 'Aerial view', econBadge: 'Your account' };
  const hudItems = () => [...Object.keys(HUD_NAMES).map($), ...document.querySelectorAll('#vsLive button, #vsBar button, #vcSay button, #mapGamesHint .x')].filter(e => e && !e.disabled && seen(e));
  function layer() {
    for (const id of LAYERS) { const e = $(id); if (e && (e.classList.contains('on') || id === 'gtWrap' || id === 'ldProblem') && seen(e)) return e; }
    if ($('vcChat')?.classList.contains('open') && seen($('vcChat'))) return $('vcChat');
    if (window._danceOff?.choosing && seen($('danceOff'))) return $('danceOff');
    if (document.body.classList.contains('rebel-panel-open') && seen($('selectedRebelPanel'))) return $('selectedRebelPanel');
    return hud ? HUD : null;
  }
  const PICK = 'button,a[href],input:not([type=hidden]),select,summary,[role=button],[role=menuitem],[role=tab],[onclick]';
  const items = L => L === HUD ? hudItems() : [...L.querySelectorAll(PICK)].filter(e => !e.disabled && e !== L && seen(e) && !e.querySelector(PICK));
  let cur = null, curI = 0, inLayer = null;
  const unfocus = () => { cur?.classList.remove('pad-focus'); cur = null; inLayer = null; tip.style.display = 'none'; };
  function name(e) {
    if (inLayer !== HUD) { tip.style.display = 'none'; return; }
    if (!tip.isConnected) document.body.appendChild(tip);
    tip.textContent = e.id === 'wb' && !e.classList.contains('on') ? 'Enter the village' : e.id === 'clipBtn' && e.classList.contains('rec') ? 'Stop the video' : HUD_NAMES[e.id] || e.title || e.textContent.trim(); tip.style.display = 'block';
    const r = e.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, r.left + r.width / 2)) + 'px';
    tip.style.top = (r.bottom + h + 14 < innerHeight ? r.bottom + 9 : r.top - h - 9) + 'px';
  }
  function focus(e) { if (!e) return; cur?.classList.remove('pad-focus'); cur = e; name(e); curI = Math.max(0, items(inLayer || HUD).indexOf(e)); e.classList.add('pad-focus'); e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  const isClose = e => /^\s*(✕|×|close|close ✕)\s*$/i.test(e.textContent || '') || /close/i.test(e.getAttribute('aria-label') || '');
  function first(L) { const l = items(L); if (L.id === 'vcChat') return l.find(e => e.id === 'vcIn') || l[0]; return l.find(e => /next|primary|enter/i.test(e.id + ' ' + e.className) && !isClose(e)) || l.find(e => !isClose(e)) || l[0]; }
  function nav(L, dx, dy) {
    const l = items(L); if (!l.length) return; if (!cur || !l.includes(cur)) { focus(first(L)); return; }
    if (dx && cur.matches('input[type=range]')) { const s = +cur.step || 1; cur.value = +cur.value + dx * Math.max(s, ((+cur.max || 100) - (+cur.min || 0)) / 20); cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (dx && cur.matches('select')) { cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx)); cur.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const c = cur.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2; let b = null, bd = 1e9;
    for (const e of l) { if (e === cur) continue; const r = e.getBoundingClientRect();
      const ex = Math.max(r.left, Math.min(x, r.right)), ey = Math.max(r.top, Math.min(y, r.bottom)), mx = r.left + r.width / 2 - x, my = r.top + r.height / 2 - y;
      const go = dx ? mx * dx : my * dy; if (go < 4) continue; const off = dx ? Math.abs(ey - y) : Math.abs(ex - x), d = go + off * 3; if (d < bd) { bd = d; b = e; } }
    if (b) focus(b); else scroll(L, dy * 60);
  }
  function scroll(L, d) { const s = [L, ...L.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (s) s.scrollTop += d; }
  function back(L) {
    if (L === HUD) { hud = false; return; }
    if (L.id === 'playerStartupOverlay' || L.id === 'ldProblem') return;
    if (L.id === 'vcChat') { window.VillageChat?.close(); return; } if (L.id === 'vcPanel' || L.id === 'vcMenu') { L.classList.remove('on'); return; }
    if (L.id === 'selectedRebelPanel') { window.VillageHud?.togglePanel?.(false); return; }
    if (L.id === 'vgInvite' || L.id === 'gtWrap' || L.id === 'vsHost') { const l = items(L); (l.find(isClose) || l[l.length - 1])?.click(); return; }
    const c = items(L).find(isClose); if (c) { c.click(); return; } // (its own Close; else Esc, which every other window knows)
    key('Escape', true); key('Escape', false);
  }

  // ── every frame while a controller is connected ──
  const eaten = new Set(), downAt = {}, rep = {}; // held directions repeat in menus
  function repeat(id, down, now) { const r = rep[id]; if (!down) { rep[id] = 0; return false; } if (!r) { rep[id] = now + 380; return true; } if (now > r) { rep[id] = now + 120; return true; } return false; }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    let g = null; for (const p of navigator.getGamepads?.() || []) if (p?.connected && (!g || p.timestamp > g.timestamp)) g = p; if (!g) { release(); return; }
    if (document.hidden) { release(); return; }
    const raw = i => { const b = g.buttons[i]; return !!b && (b.pressed || b.value > .5); }, bt = i => raw(i) && !eaten.has(i), was = i => !!prev[i], hit = i => bt(i) && !was(i), up = i => !bt(i) && was(i);
    for (const i of [...eaten]) if (!raw(i)) eaten.delete(i); const eat = () => g.buttons.forEach((b, i) => { if (raw(i)) eaten.add(i); });
    const dz = (x, y, z = .18) => { const m = Math.hypot(x, y); if (m < z) return [0, 0, 0]; const k = Math.min(1, (m - z) / (.97 - z)) / m; return [x * k, y * k, m * k]; };
    const [lx, ly, lm] = dz(g.axes[0] || 0, g.axes[1] || 0), [rx, ry, rm] = dz(g.axes[2] || 0, g.axes[3] || 0), any = lm > .12 || rm > .12 || g.buttons.some((b, i) => bt(i));
    if (any && !P.on) { P.kind = kindOf(g.id); setOn(true); }
    if (P.on && H) act(); prev = g.buttons.map((b, i) => raw(i));

    // a tap does one thing (as the button comes up), a hold of .45 s another
    function press2(i, short, long) { if (hit(i)) downAt[i] = now; if (bt(i) && downAt[i] && now - downAt[i] > 450) { downAt[i] = 0; eaten.add(i); long(); } else if (!raw(i) && was(i) && downAt[i]) { const d = now - downAt[i]; downAt[i] = 0; if (d > 450) long(); else short(); } }
    function act() {
      const s = H.state(), L = s.admin ? null : layer();
      const dirs = () => ({ l: bt(B.left) || lx < -.55 && Math.abs(lx) > Math.abs(ly), r: bt(B.right) || lx > .55 && Math.abs(lx) > Math.abs(ly), u: bt(B.up) || ly < -.55 && Math.abs(ly) >= Math.abs(lx), d: bt(B.down) || ly > .55 && Math.abs(ly) >= Math.abs(lx) });
      if (s.admin) { release(); return; }
      if (up(B.lb)) key('x', false);
      if (L) { // a window is open: the frame
        release(); airHint(false); const D = dirs(); if (inLayer !== L) { unfocus(); inLayer = L; if (L.id !== 'antTalk') focus(first(L)); }
        if (cur && !cur.isConnected) { cur = null; const l = items(L); focus(l[Math.min(curI, l.length - 1)]); } // (a list drawn again: the same place in it)
        if (L === HUD && (hit(B.view) || s.film)) { hud = false; unfocus(); eat(); return; }
        if (L.id === 'progressionOverlay' && (hit(B.lb) || hit(B.rb))) { const l = [...L.querySelectorAll('.journal-tab')], i = l.findIndex(e => e.classList.contains('active')); l[(i + (hit(B.rb) ? 1 : l.length - 1)) % l.length]?.click(); focus(L.querySelector('.journal-tab.active')); return; }
        if (repeat('l', D.l, now)) nav(L, -1, 0); if (repeat('r', D.r, now)) nav(L, 1, 0); if (repeat('u', D.u, now)) nav(L, 0, -1); if (repeat('d', D.d, now)) nav(L, 0, 1);
        if (Math.abs(ry) > .1) scroll(L, ry * 900 * dt);
        if (hit(B.a)) { const c = cur && seen(cur) ? cur : first(L); if (c && L === HUD) { eat(); c.click(); if (c.id !== 'miniMap' || !s.walking) { hud = false; unfocus(); } } else if (c?.id === 'vcIn' && c.value.trim()) c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); else if (c) { if (c.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]),textarea')) c.focus(); else { eat(); c.click(); } setTimeout(() => { if (inLayer && layer() === inLayer && (!cur || !cur.isConnected || !seen(cur))) focus(first(inLayer)); }, 120); } }
        if (hit(B.b) || hit(B.menu)) { const v = L; unfocus(); eat(); back(v); }
        if (L.id === 'npcDialogueOverlay' && hit(B.x)) items(L).find(e => e.id === 'npcDialogueNextBtn')?.click();
        return;
      }
      if (inLayer) unfocus();
      airHint(!s.walking && !s.game && !s.film && !s.card);
      if (s.film) { release(); if (hit(B.a) || hit(B.b)) { eat(); tap(' '); } return; }
      if (s.card && (hit(B.a) || hit(B.b))) { eat(); key('Enter', true); key('Enter', false); return; } // a badge or quest card: the walk goes on under it
      if (!s.walking && !s.game) { release(); if (hit(B.view)) { hud = true; inLayer = HUD; focus([$('backToLobbyBtn'), $('returnHubBtn')].find(seen) || hudItems()[0]); eat(); return; } if (hit(B.a) || hit(B.x) || hit(B.menu)) { eat(); $('wb')?.click(); } else H.orbit?.((lx + rx) * 1.5 * dt, (ly + ry) * .9 * dt, ((bt(B.lt) ? 1 : 0) - (bt(B.rt) ? 1 : 0)) * dt); return; } // the aerial view: the sticks fly round it, the triggers zoom
      if (s.keys) { // a board game or a dance-off: the keys most of them know
        P.axis = null; const D = dirs(), n = new Set(); if (D.l) n.add('ArrowLeft'); if (D.r) n.add('ArrowRight'); if (D.u) n.add('ArrowUp'); if (D.d) n.add('ArrowDown'); if (bt(B.a)) n.add(' '); hold(n);
        if (hit(B.x)) tap('o'); if (hit(B.y)) tap('Enter'); if (hit(B.b)) tap('Escape'); return;
      }
      // walking, riding, swimming: the stick's own angle; the keys go down for everything that asks whether the Rebel walks
      const n = new Set(); if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur();
      if (lm > 0) { const a = Math.atan2(lx, -ly), q = { 0: 'w', 1: 'wd', 2: 'd', 3: 'sd', 4: 's', '-4': 's', '-3': 'sa', '-2': 'a', '-1': 'wa' }[Math.round(a / (Math.PI / 4))] || ''; for (const k of q) n.add(k); if (lm > (held.has('r') ? .8 : .9)) n.add('r'); P.axis = { a, m: Math.min(1, lm) }; } else P.axis = null;
      if (bt(B.a)) n.add(' '); hold(n);
      if (rm > 0) H.look(rx * Math.abs(rx) * 2.7 * dt, ry * Math.abs(ry) * 1.7 * dt);
      if (hit(B.x)) tap('o');
      if (hit(B.y)) tap('f'); if (hit(B.rt)) tap('g'); if (hit(B.lt)) tap('t'); if (hit(B.rb)) tap('e');
      if (hit(B.lb)) key('x', true);
      if (hit(B.b)) { const h = $('mapGamesHint'); if (h?.classList.contains('on')) h.click(); else if (s.game) tap('Escape'); else if (s.sitting) tap('o'); }
      if (hit(B.menu)) tap('Tab'); press2(B.view, () => $('questBtn')?.click(), () => { hud = true; inLayer = HUD; focus($('questBtn') && seen($('questBtn')) ? $('questBtn') : hudItems()[0]); eat(); }); if (hud) return;
      press2(B.up, () => $('clipBtn')?.classList.contains('rec') ? window.toggleVillageClip?.() : tap('p'), () => window.toggleVillageClip?.());
      press2(B.down, () => $('miniMap')?.click(), () => $('wb')?.click());
      press2(B.left, () => H.journal?.(), () => H.chat?.());
      press2(B.right, () => H.weapon?.(), () => window.toggleControlsCard?.(true));
      if (hit(B.r3)) H.behind?.(); if (hit(B.l3) && !lm) { release(); window.toggleControlsCard?.(true); return; }
    }
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('gamepadconnected', e => { P.connected = true; P.kind = kindOf(e.gamepad.id); start(); H?.connected?.(); });
  addEventListener('gamepaddisconnected', () => { if (![...(navigator.getGamepads?.() || [])].some(p => p?.connected)) { P.connected = false; setOn(false); cancelAnimationFrame(raf); raf = 0; H?.gone?.(); } });
  P.init = host => { H = host; try { if ([...(navigator.getGamepads?.() || [])].some(p => p?.connected)) { P.connected = true; start(); } } catch (e) {} };
  P.layer = layer; // tests
  // the controls guide's rows (village.html paintControlsCard)
  P.rows = K => { const n = P.name; return ['Controller', [
    [K('~Left stick'), 'Walk <small>(all the way: run)</small>'], [K('~Right stick'), 'Look around <small>(press it: look ahead)</small>'],
    [K(n('a')), 'Jump <small>(in a window: choose)</small>'], [K(n('x')), 'Use: talk, open, ride, play'], [K(n('b')), 'Close, go back, get off'], [K(n('y'), n('rt')), 'Kicks · punches'], [K(n('lt')), 'Fight stance on / off'],
    [K(n('rb')), 'Emotes'], [K(n('lb')), 'Talk with your voice <small>(hold)</small>'], [K(n('menu')), 'Your Rebel panel'], [K(n('view')), 'Your mission · hold: pick any button on the screen'],
    [K('~↑'), 'Photo · hold: record a video, again to stop'], [K('~↓'), 'Map zoom · hold: aerial view'], [K('~←'), `Journal <small>(${n('lb')} / ${n('rb')} change the page)</small> · hold: chat`], [K('~→'), `Draw or put away your sword <small>(${n('y')} and ${n('rt')} strike)</small> · hold: this list`],
    [K('~Left stick'), 'Pressed in while you stand still: this list'], [K('~Aerial view'), `Sticks: fly · ${n('rt')} / ${n('lt')}: zoom in / out · ${n('view')}: the buttons on the screen, Back to Lobby too`]]]; };
})();
