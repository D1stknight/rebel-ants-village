// Game controllers on the lobby and the Rebel Forge (Dec 27, Miguel: "Yes, do both"). The 3D world has its own, larger
// module (assets/village-pad.js); here the pages are buttons, so a gold frame goes from one to the next: the left stick or
// the d-pad moves it, A presses (held down as long as A is, for the Forge's hold buttons), B goes back. Typing, wallet
// windows and pages in a new tab stay with the keyboard and mouse: the browser gives those only to a real click.
// PagePad.init({ layers: [selectors, the one on top first], base: selector, pick, first(root), back(root, items), buttons: { x, y,
// lb, rb, menu, view }, look(dx, dy, zoom, dt), hint(n) }).
(() => {
  const P = window.PagePad = { on: false, kind: 'xbox' };
  const NAMES = {
    xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: 'Menu', view: 'View' },
    ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', menu: 'Options', view: 'Create' },
    switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', menu: '+', view: '−' }
  };
  const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, up: 12, down: 13, left: 14, right: 15 };
  const kindOf = id => /054c|sony|dualsense|dualshock|playstation|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|switch|pro controller/i.test(id) ? 'switch' : 'xbox';
  const name = P.name = k => NAMES[P.kind][k] || k;
  let H = null, raf = 0, last = 0, prev = [], cur = null, curKey = null, root = null, down = null, sayT = 0, sayOn = false, auto = true;
  const PICK = 'button,a[href],input:not([type=hidden]),select,summary,[role=button],[onclick]';
  const st = document.createElement('style');
  st.textContent = `.pad-focus{outline:3px solid #ffd877!important;outline-offset:3px;box-shadow:0 0 20px rgba(255,216,119,.65)!important}
#pagePad{position:fixed;z-index:2147483000;left:50%;bottom:5px;transform:translateX(-50%);display:none;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:5px 13px;border-radius:9px;background:rgba(5,10,28,.94);border:1px solid rgba(255,216,119,.5);color:#f3ead0;font:600 13px/1.4 -apple-system,'Segoe UI',Arial,sans-serif;text-align:center;letter-spacing:0;pointer-events:none}
#pagePad b{color:#ffd877}`;
  document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'pagePad'; bar.setAttribute('role', 'status');
  function paint(html) { if (!bar.isConnected) document.body.appendChild(bar); if (bar._h !== html) { bar._h = html; bar.innerHTML = html; } bar.style.display = P.on && html ? 'block' : 'none'; }
  const hint = () => paint(H?.hint ? H.hint(k => `<b>${name(k)}</b>`, root, cur) : '');
  function say(t) { clearTimeout(sayT); sayOn = true; paint(t); sayT = setTimeout(() => { sayOn = false; hint(); }, 3200); }

  const seen = el => { if (!el?.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || getComputedStyle(el).pointerEvents === 'none') return false; return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true; };
  const items = R => R ? [...R.querySelectorAll(H.pick ? PICK + ',' + H.pick : PICK), ...(R === document.body && H.extra ? H.extra().filter(Boolean) : [])].filter(e => !e.disabled && seen(e) && !e.matches(H.skip || '#none') && !e.querySelector(PICK)) : [];
  const layer = () => { for (const q of H.layers || []) { const e = document.querySelector(q); if (e && seen(e)) return e; } return document.querySelector(H.base || 'body'); };
  const keyOf = e => e.id || [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name + a.value).join() || null;
  const inShadow = e => e?.getRootNode?.() !== document; // (the help bubble: the page's own styles don't reach in there)
  function unfocus() { if (cur) { cur.classList.remove('pad-focus'); if (inShadow(cur)) cur.style.outline = cur.style.outlineOffset = ''; } cur = null; }
  function focus(e, own) { if (!e) return; auto = !own; if (e !== cur) { unfocus(); cur = e; e.classList.add('pad-focus'); if (inShadow(e)) { e.style.outline = '3px solid #ffd877'; e.style.outlineOffset = '3px'; } if (!sayOn) hint(); } curKey = keyOf(e); e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  const isClose = e => /^\s*(✕|×|close|done)\s*$/i.test(e.textContent || '') || /close/i.test(e.getAttribute('aria-label') || '');
  // the main button of what is shown; the page itself without one yet (a step still playing): no frame, so a quick press never leaves it
  const first = R => { const l = items(R), h = H.first?.(R); return h && l.includes(h) ? h : R === document.querySelector(H.base || 'body') ? null : l.find(e => !isClose(e)) || l[0]; };
  // the frame's button: the same one, the same one drawn again (a card the page rewrote), else the main button of what is shown
  function keep() {
    const R = layer(); if (R !== root) { root = R; letGo(false); unfocus(); curKey = null; if (!sayOn) hint(); }
    if (down) return; if (cur && seen(cur) && !cur.disabled) { if (auto) { const f = first(R); if (f && f !== cur) focus(f); } return; } const l = items(R), k = curKey; unfocus(); focus(k && l.find(e => keyOf(e) === k) || first(R));
  }
  function nav(dx, dy) {
    const l = items(root); if (!cur) { focus(l[0], true); return; }
    if (dx && cur.matches('input[type=range]')) { const s = +cur.step || 1; cur.value = +cur.value + dx * Math.max(s, ((+cur.max || 100) - (+cur.min || 0)) / 40); for (const t of ['input', 'change']) cur.dispatchEvent(new Event(t, { bubbles: true })); return; }
    if (dx && cur.matches('select')) { cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx)); cur.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const c = cur.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2; let b = null, bd = 1e9;
    for (const e of l) { if (e === cur) continue; const r = e.getBoundingClientRect(), ex = Math.max(r.left, Math.min(x, r.right)), ey = Math.max(r.top, Math.min(y, r.bottom)), mx = r.left + r.width / 2 - x, my = r.top + r.height / 2 - y, go = dx ? mx * dx : my * dy;
      if (go < 6 || (dx ? go < Math.abs(ey - y) * .4 : go < Math.abs(ex - x) * .25)) continue; const d = go + (dx ? Math.abs(ey - y) : Math.abs(ex - x)) * 3; if (d < bd) { bd = d; b = e; } }
    if (b) focus(b, true); else scroll(dy * 70);
  }
  // LB / RB: from one thing of the page to the next, past the long list in the middle (Miguel: "toggle between all the things you can select")
  function jump(d) { const l = (H.stops?.() || []).filter(e => e && !e.disabled && seen(e)); if (!l.length) return; const inn = l.findIndex(e => e === cur), list = H.pick && cur?.matches(H.pick) ? l.findIndex(e => e.matches(H.pick)) : -1, i = inn >= 0 ? inn : list; focus(l[i < 0 ? 0 : (i + d + l.length) % l.length], true); }
  P.jump = jump;
  function scroll(d) { if (!d || !cur) return; let e = cur.parentElement; while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; (e || document.scrollingElement).scrollTop += d; }
  const send = (e, t, d) => { const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: d ? 1 : 0, view: window })); };
  function press() {
    const e = cur; if (!e) return;
    if (e.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=color])')) { e.focus(); say('Type it on your keyboard'); return; }
    if (e.matches('a[target=_blank],input[type=color]') && !navigator.userActivation?.isActive) { say('This one needs your mouse'); return; }
    if (H.needClick && e.matches(H.needClick) && navigator.userActivation && !navigator.userActivation.hasBeenActive) { say('Click the page once with your mouse first: the browser wants that before it plays sound'); return; }
    down = e; send(e, 'pointerdown', true);
  }
  function letGo(click) { const e = down; if (!e) return; down = null; send(e, 'pointerup', false); if (click && e.isConnected && !e.disabled) e.click(); }
  function back() { const l = items(root); if (H.back?.(root, l) === true) return; const c = l.find(isClose); if (c) c.click(); }

  function setOn(on) { if (P.on === on) return; P.on = on; document.body.classList.toggle('pad-on', on); if (!on) { letGo(false); unfocus(); curKey = null; root = null; clearTimeout(sayT); sayOn = false; paint(''); } else { document.activeElement?.blur?.(); } }
  for (const t of ['keydown', 'pointerdown']) addEventListener(t, e => { if (e.isTrusted) setOn(false); }, true);
  addEventListener('blur', () => letGo(false));

  const rep = {}, repeat = (id, d, now) => { const r = rep[id]; if (!d) { rep[id] = 0; return false; } if (!r) { rep[id] = now + 380; return true; } if (now > r) { rep[id] = now + 130; return true; } return false; };
  function frame(now) {
    raf = requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    let g = null; for (const p of navigator.getGamepads?.() || []) if (p?.connected && (!g || p.timestamp > g.timestamp)) g = p;
    if (!g || document.hidden) { letGo(false); prev = []; return; }
    const bt = i => { const b = g.buttons[i]; return !!b && (b.pressed || b.value > .5); }, fresh = !prev.length, hit = i => bt(i) && !prev[i] && !fresh, dz = v => Math.abs(v || 0) < .18 ? 0 : v, lx = dz(g.axes[0]), ly = dz(g.axes[1]), rx = dz(g.axes[2]), ry = dz(g.axes[3]);
    const any = lx || ly || rx || ry || g.buttons.some((b, i) => i < 16 && bt(i));
    try {
      if (any && !P.on && !fresh) { P.kind = kindOf(g.id); setOn(true); keep(); hint(); } // (the press that wakes it only shows the frame)
      else if (P.on && H && !H.wait?.()) {
        keep(); const L = bt(B.left) || lx < -.55 && Math.abs(lx) > Math.abs(ly), R = bt(B.right) || lx > .55 && Math.abs(lx) > Math.abs(ly), U = bt(B.up) || ly < -.55 && Math.abs(ly) >= Math.abs(lx), D = bt(B.down) || ly > .55 && Math.abs(ly) >= Math.abs(lx);
        if (!down) { if (repeat('l', L, now)) nav(-1, 0); if (repeat('r', R, now)) nav(1, 0); if (repeat('u', U, now)) nav(0, -1); if (repeat('d', D, now)) nav(0, 1); }
        const own = root === document.querySelector(H.base || 'body');
        if (H.look && own) H.look(rx, ry, (bt(B.rt) ? 1 : 0) - (bt(B.lt) ? 1 : 0), dt); else if (ry) scroll(ry * 900 * dt);
        if (hit(B.a)) press(); if (down && !bt(B.a)) letGo(true);
        if (hit(B.b)) back(); if (own) for (const k in H.buttons || {}) if (hit(B[k])) H.buttons[k]();
      }
    } catch (e) { console.warn('controller', e); }
    prev = g.buttons.map((b, i) => bt(i));
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('gamepadconnected', e => { P.kind = kindOf(e.gamepad.id); start(); });
  addEventListener('gamepaddisconnected', () => { if (![...(navigator.getGamepads?.() || [])].some(p => p?.connected)) { setOn(false); cancelAnimationFrame(raf); raf = 0; prev = []; } });
  P.init = host => { H = host; try { if ([...(navigator.getGamepads?.() || [])].some(p => p?.connected)) start(); } catch (e) {} };
  P.say = say;
  P.focus = e => focus(e, true);
  P._ = { nav: (x, y) => { keep(); nav(x, y); return cur; }, focus: e => focus(e, true), items: () => items(layer()), cur: () => cur, root: () => root }; // tests
})();
