// Game controllers (Dec 27, Miguel: "getting real game controllers like xbox or PS5 to work with the game"): the browser's
// Gamepad API, Xbox / PlayStation / Switch Pro, by cable or Bluetooth. Step 1: walking, the camera, the moves, riding,
// cards, menus and talk boxes. Most buttons press the key the game already knows (the same way assets/village-touch.js does);
// the left stick gives the walk its own angle (VillagePad.axis, like the phone's stick); with a window open the left stick or
// the d-pad moves a gold frame from button to button, A presses, B goes back, the right stick scrolls.
// View: the mission; held, the gold frame goes round the buttons of the screen itself (HUD). The d-pad has their short ways: a tap or a hold.
// Games (step 2): three ways, by the game's type (KEYED, FOUR; every other game is pointed at): the stick and d-pad are the arrow
// keys and A is Space; the d-pad or the four buttons are the four arrows (dances); a gold pointer on the left stick, A
// presses (a real pointer press where it stands). EXTRA = the other buttons' keys (undo, hint, brush) with their words. B
// twice (or Menu twice) quits. A NEW GAME TYPE that isn't pointed at goes into KEYED or FOUR, with its line in SAY.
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
  st.textContent += `#padDot{position:fixed;left:-15px;top:-15px;width:30px;height:30px;z-index:2147483600;display:none;pointer-events:none;box-sizing:border-box;border-radius:50%;border:3px solid #ffd877;box-shadow:0 0 0 1.5px rgba(20,12,0,.75),0 0 14px rgba(255,216,119,.7),inset 0 0 0 1.5px rgba(20,12,0,.55)}
#padDot::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(20,12,0,.75)}
#padDot.down{border-color:#fff;background:rgba(255,216,119,.35)}
#gameHowTo .pad-how{margin:10px 0 0;padding:9px 12px;border-radius:9px;background:rgba(255,216,119,.12);border:1px solid rgba(255,216,119,.4);color:#ffe9b0;font-size:13px;line-height:1.5}`;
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
    if (!on) { release(); unfocus(); hud = false; airHint(false); dotOff(); }
    P.rehint?.();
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
  const hudItems = () => (document.body.classList.contains('in-game') || window._danceOff?.on ? [...document.querySelectorAll('#gameHud button, #danceOff button')] : [...Object.keys(HUD_NAMES).map($), ...document.querySelectorAll('#vsLive button, #vsBar button, #vcSay button, #mapGamesHint .x')]).filter(e => e && !e.disabled && seen(e));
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

  // ── the games ──
  const set = t => new Set(t.split(' '));
  const KEYED = set('bamboo blocks book bowling cartrob chop claw fishing forge guard highlow hoops iceslide leaves lock lookout merge plant pong push quickdraw rake relay siege silent skip spar stack staff surf toss tug valleyrace vault skill');
  const FOUR = set('crossing dance danceoff drill drums roots stones tameshigiri');
  const AIM = set('archery ghosts horsebow koi shuriken'); // (the pointer moves slower: CSS pixels a second, the stick all the way)
  const STEP = set('blocks highlow iceslide lock merge push rake silent'); // (one step a press, a held direction repeats)
  const ARROWS = set('canals channels dig fleet four grants graves hidato kenken memory mirrors nim nonogram pipes queens reversi shadows sky slide sprouts sudoku tents valet'); // (pointed at, and the d-pad moves their own frame)
  const U = ['u', 'undo'], HI = ['h', 'hint'], TAB = ['Tab', 'other brush'];
  const EXTRA = {
    akari: { x: TAB, y: U, lb: HI }, blocks: { x: ['z', 'turn back'], y: ['x', 'turn'], rb: ['Enter', 'start'] }, canals: { x: TAB, y: U, lb: HI }, channels: { y: U, lb: HI }, ferry: { x: [' ', 'cross'], y: U, lb: HI },
    fleet: { x: TAB, y: U, lb: HI }, grants: { y: U, lb: HI }, graves: { x: TAB, lb: HI }, hashi: { y: U, lb: HI }, hidato: { x: ['Backspace', 'rub out'], y: U, lb: HI }, horsebow: { x: ['r', 'gallop or trot'] }, iceslide: { y: U },
    kenken: { x: ['n', 'pencil'], y: U, lb: HI, rb: ['0', 'rub out'] }, knight: { y: U, lb: HI }, lookout: { x: ['z', 'spyglass'] }, loop: { x: TAB, y: U, lb: HI }, mahjong: { x: ['s', 'shuffle'], y: U, lb: HI },
    mastermind: { x: ['Enter', 'send'], y: ['Backspace', 'take one back'], lb: HI }, mirrors: { x: ['g', 'gong'] }, moons: { y: U, lb: HI }, mural: { x: ['r', 'turn the tile'], lb: HI }, nonogram: { x: TAB, lb: HI }, pearls: { x: TAB, y: U, lb: HI },
    pegs: { y: U, lb: HI }, pipes: { lb: HI }, potion: { y: U, lb: HI }, push: { y: U }, rake: { y: U }, scales: { x: ['w', 'weigh'], y: ['c', 'clear the pans'], lb: ['h', 'heavier'], rb: ['l', 'lighter'], lt: ['n', 'name the false one'] },
    shadows: { x: TAB, y: U, lb: HI }, silent: { y: U }, sky: { x: ['n', 'pencil'], y: U, lb: HI, rb: ['0', 'rub out'] }, sprouts: { lb: HI }, sudoku: { x: ['n', 'pencil'], y: U, lb: HI, rb: ['0', 'rub out'] }, tents: { x: TAB, y: U, lb: HI },
    tiles: { lb: HI }, valet: { x: ['Tab', 'next car'], y: U }, valleyrace: { x: ['Shift', 'spur'] }
  };
  // what the hint line says with a controller ({a} = the button's name); no line here = the game's own words, its keys changed
  const SAY = {
    archery: 'Stick: aim · hold {a} to draw, let go to loose · aim a little high far away', bamboo: '{a}: cut through the gold band · never the lanterns', claw: 'Stick: steer the claw · {a}: drop and grab', crossing: 'Hop with the stick, the d-pad or the four buttons · reach the gold line, then cross back',
    dance: 'D-pad or {x} {y} {b} {a}: press as the arrow reaches the ring', drill: 'D-pad or {x} {y} {b} {a}: strike the lit dummy · five in a row doubles', drums: 'D-pad or {x} {a} {y} {b}: strike as the notes cross the line', ghosts: 'Stick: point · {a}: catch a ghost · leave the lucky cat alone',
    giveback: 'Push the stick all the way to run · take a purse at the sack, leave it on a doorstep', guard: 'Stick or d-pad left / right: guard the side the ring shows', highlow: 'Up: higher · down: lower', hoops: 'Hold {a} to rise, let go in the gold · the last ball of each rack is the money ball', horsebow: 'Stick: aim · hold {a} to draw, let go to shoot',
    koi: 'Stick: point · {a}: toss a pellet near a hungry koi (red ring)', leaves: 'Stick: carry the basket · red 1, gold 3, silver 5 · keep off the burrs', lock: 'Left / right: pick a dial · up / down: turn it · {a}: try the lock', lookout: 'Stick: look round · {a}: call the scout in the ring', merge: 'Stick or d-pad: slide every crate', roots: 'D-pad or {x} {y} {b} {a}: strike a root inside the gold ring · gold roots take two',
    shuriken: 'Stick: aim · {a}: throw · red hands score, blue friends cost', siege: 'Left / right: turn · up / down: angle · hold {a} to wind, let go to throw', silent: 'Stick or d-pad: step · {a}: wait a turn · keep out of the light', spar: 'Block: left, right or down · {a}: strike while it reels · let a feint be', staff: 'Up: block high · down: hop · {a}: strike while he is open', stones: 'Watch the path, then cross with the stick or the d-pad',
    surf: 'Stick up / down: climb and drop on the wave · low is fast', tameshigiri: 'D-pad or {x} {y} {b} {a}: cut the way the arrow shows', treasure: 'Walk the beach with the detector · {a}: dig', trick: 'Run to each lit pumpkin · {a}: knock', valleyrace: 'Stick: steer · {a}: jump', vault: '{lb} / {rb}: pick a wheel · stick: turn it · {a}: set it', bowl: 'Walk to the goal · {lt} / {rt}: keep the bowl level · running makes it slop',
    iceslide: 'Stick or d-pad: slide', push: 'Stick or d-pad: walk and push the stones', rake: 'Stick or d-pad: move the rake', blocks: 'Left / right: move · down: faster · {a}: drop', channels: 'Hold {a} on a gate and drag its channel', grants: 'Hold {a} and drag from corner to corner', nonogram: '{a}: ink, hold it to drag', bowling: '', fishing: '', forge: '', cartrob: '', skip: '', toss: '', chop: '', plant: '', pong: '', quickdraw: '', stack: '', tug: '', relay: '', book: '', course: '', chase: '', tend: '', gather: '', stealth: ''
  };
  const fill = t => t.replace(/\{(\w+)\}/g, (m, k) => `<kbd>${P.name(k)}</kbd>`);
  const PRESS = '(?:<kbd>(?:Space|Enter|O|Click)</kbd>|(?:a )?click(?: / tap)?(?: again)?|the mouse|a tap|press and hold)';
  function swap(h) { // the game's own line with the buttons' names
    return h.replace(new RegExp(PRESS + '(?:\\)?(?:,| or| /)? ?\\(?(?:or )?' + PRESS + ')*', 'gi'), m => /kbd|click/i.test(m) ? `<kbd>${P.name('a')}</kbd>` : m).replace(/ \((?:or )?(?:click \/ tap|the mouse|press and hold)\)/gi, '').replace(/<kbd>W<\/kbd> ?<kbd>A<\/kbd> ?<kbd>S<\/kbd> ?<kbd>D<\/kbd>/, 'stick').replace(/<kbd>A<\/kbd> ?<kbd>D<\/kbd>/, 'Stick').replace(/\(?hold <kbd>R<\/kbd>\)?/i, 'push the stick all the way').replace(/<kbd>Esc<\/kbd>/g, `<kbd>${P.name('b')}</kbd>`);
  }
  function gameHint(type, raw) {
    if (!raw) return ''; const say = SAY[type], ex = Object.entries(EXTRA[type] || {}).map(([b, [, w]]) => fill(`{${b}}: `) + w).join(' · ');
    return (say ? fill(say) : say === '' ? swap(raw) : fill('Stick: point · {a}: press')) + (ex ? ' · ' + ex : '');
  }
  let rawHint = '', gType = null, tapHud = false, saidOn = null, saidFor = null;
  function watchHud() { // the hint line and the messages go through here
    const G = window.RebelGames?.HUD, el = document.querySelector('#gameHud .gh-hint'); if (!G) return;
    const k = document.querySelector('#gameHud .gh-quit kbd'), kt = P.name(FOUR.has(gType) ? 'menu' : 'b'); if (k && P.on && k.textContent !== kt) k.textContent = kt; // (the first game of a visit makes its bar after its first hint)
    if (tapHud) { if (rawHint && (saidOn !== P.on || saidFor !== gType)) P.rehint(); return; } tapHud = true; const hint = G.hint, msg = G.msg;
    G.hint = h => { rawHint = h || ''; gType = H?.state().type || gType; saidOn = P.on; saidFor = gType; hint(P.on ? gameHint(gType, rawHint) : rawHint); };
    G.msg = (t, ...a) => msg(P.on && t === 'Esc again to quit' ? `${P.name(FOUR.has(gType) ? 'menu' : 'b')} again to quit` : t, ...a);
    P.rehint = () => { const k = document.querySelector('#gameHud .gh-quit kbd'); if (k) k.textContent = P.on ? P.name(FOUR.has(gType) ? 'menu' : 'b') : 'Esc'; saidOn = P.on; saidFor = gType; if (rawHint) hint(P.on ? gameHint(gType, rawHint) : rawHint); };
    if (el?.innerHTML) { rawHint = el.innerHTML; P.rehint(); } // (a game that began before this)
  }
  // the pointer
  const dot = document.createElement('div'); dot.id = 'padDot'; let px = null, py = 0, downOn = null, hov = null;
  const send = (el, t, down) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, clientX: px, clientY: py, screenX: px, screenY: py, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: t === 'pointermove' ? -1 : 0, buttons: down ? 1 : 0, view: window }));
  const under = () => document.elementFromPoint(px, py) || document.body;
  const pushable = e => e.closest?.('button,a[href],input,[role=button],[onclick]');
  function dotOff() { if (downOn) { send(downOn, 'pointerup', false); downOn = null; } if (dot.style.display !== 'none') dot.style.display = 'none'; hov?.classList.remove('pad-focus'); hov = null; }
  function dotOn(dx, dy) {
    if (!dot.isConnected) document.body.appendChild(dot); if (px == null) { px = innerWidth / 2; py = innerHeight / 2; }
    dot.style.display = 'block'; const x = Math.max(4, Math.min(innerWidth - 4, px + dx)), y = Math.max(4, Math.min(innerHeight - 4, py + dy)), moved = x !== px || y !== py; px = x; py = y;
    dot.style.transform = `translate(${px}px,${py}px)`; dot.classList.toggle('down', !!downOn);
    if (moved) send(downOn || under(), 'pointermove', !!downOn);
    const h = downOn ? hov : pushable(under()) || null; if (h !== hov) { hov?.classList.remove('pad-focus'); hov = h; hov?.classList.add('pad-focus'); }
  }
  function press1(down) {
    if (down) { downOn = under(); send(downOn, 'pointerdown', true); return; }
    const d = downOn; if (!d) return; downOn = null; send(d, 'pointerup', false); const u = under(), b = pushable(d); let t = b && b === pushable(u) ? b : u === d ? d : null; if (t?.disabled) t = t.parentElement; // (a card that goes on with a click anywhere)
    if (t) t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: px, clientY: py, view: window }));
  }
  // the d-pad takes the pointer from button to button of a card (a riddle's answers)
  function hop(x, y) {
    const l = [...document.querySelectorAll('#gameHud button')].filter(e => !e.closest('.gh-tools') && !e.disabled && seen(e)); if (l.length < 2 || !l.every(e => e.parentElement === l[0].parentElement) || document.querySelector('#gameHud button[data-i]') == null) return false;
    let b = null, bd = 1e9; for (const e of l) { const r = e.getBoundingClientRect(), ex = r.left + r.width / 2 - px, ey = r.top + r.height / 2 - py, go = x ? ex * Math.sign(x) : ey * Math.sign(y); if (go > 6 && go < bd) { bd = go; b = r; } }
    if (!b) return hov != null && l.includes(hov); dotOn(b.left + b.width / 2 - px, b.top + b.height / 2 - py); return true;
  }
  // a level to pick (its numbered buttons), in a game that has no pointer: the gold frame goes round them
  function picker() { const b = [...document.querySelectorAll('#gameHud button[data-k]')].find(e => /^\d+$/.test(e.dataset.k) && !e.disabled && seen(e)); if (!b) return null; let e = b.parentElement; while (e.parentElement && e.parentElement.id !== 'gameHud' && e.querySelectorAll('button').length < 2) e = e.parentElement; return e; }

  // ── every frame while a controller is connected ──
  let frameKeys = false, wheel = 0;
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
      const s = H.state(), type = s.type, pointed = s.keys && !KEYED.has(type) && !FOUR.has(type); if (type) gType = type; watchHud();
      const L = s.admin ? null : layer() || (s.keys && !pointed ? picker() : null);
      if (L || !pointed) dotOff();
      if (L?.id === 'gameHowTo') { const c = L.querySelector('.ht-card'); if (c && !c.querySelector('.pad-how')) { const d = document.createElement('div'); d.className = 'pad-how'; d.innerHTML = '<b>With your controller</b><br>' + (SAY[gType] === '' ? fill('{a}: press at the right moment, hold it where the game says hold') : gameHint(gType, 'x')); c.appendChild(d); } }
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
      if (s.keys) { // a game
        P.axis = null; const D = dirs(), ex = EXTRA[type] || {};
        if (hit(B.menu)) tap('Escape'); press2(B.view, () => {}, () => { release(); hud = true; inLayer = HUD; focus(hudItems()[0]); eat(); }); if (hud) return;
        for (const b of ['x', 'y', 'lb', 'rb', 'lt']) if (ex[b]) { const k = ex[b][0]; if (k === 'Shift') { if (hit(B[b]) || b === 'x' && hit(B.rt)) key(k, true); if (up(B[b]) || b === 'x' && up(B.rt)) key(k, false); } else if (hit(B[b])) tap(k); }
        if (pointed) {
          hold(new Set()); const v = AIM.has(type) ? 620 : 900, w = v * .36; dotOn((lx * lm * v + rx * rm * w) * dt, (ly * lm * v + ry * rm * w) * dt); // (Miguel: "the curser can move a little slower" when aiming)
          if (hit(B.a) || hit(B.rt)) press1(true); if ((up(B.a) || up(B.rt)) && !bt(B.a) && !bt(B.rt)) press1(false);
          const q = [['l', B.left, 'ArrowLeft', -26, 0], ['r', B.right, 'ArrowRight', 26, 0], ['u', B.up, 'ArrowUp', 0, -26], ['d', B.down, 'ArrowDown', 0, 26]]; for (const [id, b, k, x, y] of q) if (repeat(id, bt(b), now)) { if (ARROWS.has(type)) { tap(k); frameKeys = true; } else if (!hop(x, y)) dotOn(x, y); }
          if (lm || rm || hit(B.a)) frameKeys = false; if (frameKeys && hit(B.x) && !ex.x) tap(' ');
          if (hit(B.b)) tap('Escape'); return;
        }
        const n = new Set(), four = FOUR.has(type), f = four && type === 'drums' ? { x: 'l', a: 'd', y: 'u', b: 'r' } : { x: 'l', y: 'u', b: 'r', a: 'd' };
        if (four) { for (const b in f) if (bt(B[b])) D[f[b]] = true; } else { if (bt(B.a)) n.add(' '); if (hit(B.b)) tap('Escape'); }
        const K = { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' }; if (type === 'vault') { if (hit(B.lb) || hit(B.rb)) { wheel = (wheel + (hit(B.rb) ? 1 : 2)) % 3; tap(String(wheel + 1)); } }
        for (const d in K) if (STEP.has(type)) { if (repeat(d, D[d], now)) tap(K[d]); } else if (D[d]) n.add(K[d]);
        hold(n); return;
      }
      // walking, riding, swimming: the stick's own angle; the keys go down for everything that asks whether the Rebel walks
      const n = new Set(); if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur();
      if (lm > 0) { const a = Math.atan2(lx, -ly), q = { 0: 'w', 1: 'wd', 2: 'd', 3: 'sd', 4: 's', '-4': 's', '-3': 'sa', '-2': 'a', '-1': 'wa' }[Math.round(a / (Math.PI / 4))] || ''; for (const k of q) n.add(k); if (lm > (held.has('r') ? .8 : .9)) n.add('r'); P.axis = { a, m: Math.min(1, lm) }; } else P.axis = null;
      if (bt(B.a)) n.add(' '); hold(n);
      if (rm > 0) H.look(rx * Math.abs(rx) * 2.7 * dt, ry * Math.abs(ry) * 1.7 * dt);
      if (hit(B.x) && !s.game) tap('o');
      if (s.type === 'bowl') { for (const [b, k] of [['lt', 'q'], ['rt', 'e']]) { if (hit(B[b])) key(k, true); if (up(B[b])) key(k, false); } if (hit(B.b) || hit(B.menu)) tap('Escape'); return; }
      if (s.game) { if (hit(B.b) || hit(B.menu)) tap('Escape'); return; } // (a game on foot)
      if (hit(B.y)) tap('f'); if (hit(B.rt)) tap('g'); if (hit(B.lt)) tap('t'); if (hit(B.rb)) tap('e');
      if (hit(B.lb)) key('x', true);
      if (hit(B.b)) { const h = $('mapGamesHint'); if (h?.classList.contains('on')) h.click(); else if (s.sitting) tap('o'); }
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
    [K('~Left stick'), 'Pressed in while you stand still: this list'], [K('~Games'), `The line at the bottom says which buttons. Puzzles: a gold pointer on the stick, ${n('a')} presses. ${n('b')} twice quits <small>(dances: ${n('menu')} twice)</small>, ${n('view')} held: Restart and How to play`], [K('~Aerial view'), `Sticks: fly · ${n('rt')} / ${n('lt')}: zoom in / out · ${n('view')}: the buttons on the screen, Back to Lobby too`]]]; };
})();
