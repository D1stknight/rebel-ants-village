// Visitors at Sherwood's campfire, as in the NFT window (Miguel, Dec 25): another Sherwood Rebel wanders in, warms up, sits on a
// stool, talks a while with whoever sits by the fire, and goes on its way. Only Rebels whose pack has been opened: the Colony's own
// list says who may visit (api/care: visitors, checked on the chain there); their files come from its site, nothing is kept here.
// One at a time, only while a player is near the fire. Each player sees their own visitors.
(function () {
  const COLONY = 'https://colony.rebelants.io', OK = /^https:\/\/colony\.rebelants\.io\/m\/[A-Za-z0-9_-]{8,80}\.glb$/;
  // the conversations (the NFT's own): 'a' the visitor, 'b' the player's Rebel; a third word = what the speaker does
  const TALKS = [
    [['a','I tried to sneak a sugar cube past the owl last night.'],['b','And?'],['a','He asked for half. Then he asked for the other half.'],['b','So the owl ate your whole sugar cube.','laugh'],['a','The owl ate my whole sugar cube.']],
    [['a','Guess who fell in the river today.'],['b','The Sheriff?'],['a','Me. I fell in the river.'],['b','Ha! Was the water cold?','laugh'],['a','The fish looked at me like I owed them rent.']],
    [['a','I practised my scary face all morning.'],['b','Show me.'],['a','Grrr!'],['b','…Was that it?'],['a','A squirrel laughed at me too.','laugh']],
    [['a','Do you ever talk to the mushrooms?'],['b','Only the red ones. The brown ones are rude.'],['a','What do the red ones say?'],['b','Nothing. That is why I like them.','laugh']],
    [['a','I hid from the Sheriff\'s guards inside a pumpkin.'],['b','Did it work?'],['a','Yes. But then I couldn\'t get out until Tuesday.'],['b','It was Monday!','laugh']],
    [['a','I counted every star last night.'],['b','How many?'],['a','Eleven. Then I fell asleep.'],['b','That\'s a lot of stars for one ant.','clap']],
    [['a','Someone left a flower on my stump this morning.'],['b','Was it a yellow one?'],['a','…It was you, wasn\'t it?'],['b','Maybe.'],['a','Best morning all week.','clap']],
    [['a','The whole colony sang by the fire last spring. Remember?'],['b','You sang louder than anyone.'],['a','I sang worse than anyone.'],['b','That\'s why it was the best song.','laugh']],
    [['a','I think this is my favourite spot in all of Sherwood.'],['b','Right here? By this old log?'],['a','Right here. With the fire, and you.'],['b','…Me too.']],
    [['a','I finally learned to whistle!'],['b','Let\'s hear it.'],['a','…fffff…'],['b','That was air.'],['a','It was happy air.','laugh']],
    [['a','Do you ever miss the old nest by the river?'],['b','Every time it rains.'],['a','The floods took everything that year.'],['b','Not everything. We still have each other.']],
    [['a','My grandmother used to tell stories at this fire.'],['b','What were they about?'],['a','Brave ants. Kind ants. Ants who came home.'],['b','Tell me one of hers sometime.'],['a','I will. I think she\'d like that.']],
    [['a','I lost my lucky acorn today.'],['b','Where did you have it last?'],['a','In my pocket. My pocket has a hole.'],['b','Then we\'ll find you a new one. A luckier one.']],
    [['a','Sometimes I feel too small for this big forest.'],['b','We\'re ants. Everything is big.'],['a','That doesn\'t help.'],['b','But we carry things fifty times our size. Remember that.']],
    [['a','Did you hear that?'],['b','Hear what?'],['a','Something in the bushes… breathing.'],['b','…That\'s me. I ran all the way here.'],['a','Don\'t do that!','laugh']],
    [['a','They say a lantern floats through Sherwood at midnight.'],['b','Whose lantern?'],['a','Nobody\'s. That\'s the scary part.'],['b','I\'m sitting closer to the fire now.']],
    [['a','I saw the Sheriff\'s boots by the old well.'],['b','Just the boots?'],['a','Just the boots. Standing there. Empty.'],['b','I\'m never going near that well again.']],
    [['a','I carried a whole crumb across the river today.'],['b','By yourself?'],['a','Well, a frog helped a little.'],['b','Still counts!','clap']],
    [['a','I stood up to a beetle twice my size.'],['b','What did you say?'],['a','"Please move." And it moved!'],['b','Polite and brave. Good combination.','clap']],
    [['a','Where do you think the fireflies go in winter?'],['b','South, maybe. Somewhere warm.'],['a','Do you think they miss us?'],['b','I think they come back because they do.']],
    [['a','What\'s behind the door in the big oak?'],['b','Some say the whole universe.'],['a','And what do you say?'],['b','I say one day we\'ll find out together.']],
    [['a','If you could be any other animal, what would you be?'],['b','An owl. To see everything at night.'],['a','I\'d stay an ant.'],['b','Why?'],['a','Because then I\'d still be here, with the colony.']],
    [['a','Toasted sugar is better than plain sugar.'],['b','Never. Plain is classic.'],['a','Toasted is warm!'],['b','Plain is honest!'],['a','…Let\'s just eat both.','laugh']],
    [['a','I think that cloud looks like the Sheriff.'],['b','That cloud looks like a potato.'],['a','Exactly.','laugh']],
    [['a','Do you think the colony will always be free?'],['b','As long as someone keeps the fire going.'],['a','Then I\'ll keep it going.'],['b','We both will.']],
    [['a','This fire is so warm.'],['b','Mm. I could sleep right here.'],['a','Don\'t. You snore.'],['b','I do not!'],['a','You snore like a tiny thunderstorm.','laugh']]
  ];
  const now = () => performance.now() / 1000, pick = a => a[Math.floor(Math.random() * a.length)], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let H = null, B = null, V = null, el = null, next = 0, list = null, turn = 0, seen = [];

  async function guests() {   // who may visit today: this Rebel's own list, else a few others' (the Colony turns it every day)
    const own = H.ant || 17, got = new Map();
    for (const a of [own, 1500, 60, (own * 7 + 900) % 3333 + 1, 2400]) {
      try { const d = await (await fetch(`${COLONY}/api/care?ant=${a}`, { cache: 'no-store' })).json(); for (const v of d?.visitors || []) if (Number(v.ant) !== Number(H.ant) && OK.test(v.url || '')) got.set(Number(v.ant), v.url); } catch (e) {}
      if (got.size >= 3) break;
    }
    return [...got].map(([ant, url]) => ({ ant, url }));
  }
  function gone() {
    if (!V) return; const v = V; V = null; el.classList.remove('on'); next = now() + 70 + Math.random() * 60; H.stools()?.leave('visitor');
    try { Object.values(v.g || {}).forEach(g => { g.stop(); g.dispose(); }); v.ride?.dispose(); const mats = new Set(); v.meshes?.forEach(m => { if (m.material) mats.add(m.material); m.dispose(); }); mats.forEach(m => m.dispose(false, true)); v.ride?.skeleton.dispose(); v.root?.dispose(false); v.nodes?.forEach(n => n.isDisposed() || n.dispose()); } catch (e) {}
  }
  function play(k, loop = true, back = null) {
    const g = V.g[k]; if (!g || V.cur === g) return 0; V.cur?.stop(); V.cur = g; g.start(loop, 1, g.from, g.to); const len = (g.to - g.from) / 60; if (back) { const v = V; setTimeout(() => { if (V === v && v.cur === g) play(back); }, len * 1000); } return len;
  }
  function say(text, sec = 4) { if (!V) return; V.text = text; V.until = now() + sec; const n = (String(text).match(/[\p{L}\p{N}]/gu) || []).length; V.talk = n > 1 ? [now(), now() + Math.min(sec, .45 + n * .06)] : [0, 0]; }
  const nameOf = v => '👋 Sherwood Rebel #' + String(v.ant).padStart(4, '0');
  // a clear straight way in from the trees to the stool's front
  function wayIn(x, z) { const F = H.fire, a0 = Math.atan2(x - F.x, z - F.z); for (let k = 0; k < 24; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .14, r = 21, p = [F.x + Math.sin(a) * r, F.z + Math.cos(a) * r]; if (H.clear(p[0], p[1], x, z)) return p; } return null; }

  async function call() {
    const v = V = { state: 'loading', t: now() }; if (!list) list = await guests(); if (V !== v) return; if (!list.length) { V = null; list = null; next = now() + 600; return; }
    Object.assign(v, list[turn++ % list.length]); let r = null;
    try {
      r = await B.SceneLoader.ImportMeshAsync('', '', v.url, H.scene, null, '.glb'); if (V !== v) throw 0; const root0 = r.meshes[0], found = window.SherwoodRig.find(r.meshes); if (!found) throw 0; r.animationGroups.forEach(g => g.stop());
      const root = v.root = new B.TransformNode('sherVisitor', H.scene), cards = new Set(found.cards.map(c => c.mesh)); root.metadata = {}; root.scaling.setAll(1.9 * window.SherwoodRig.SCALE); root0.parent = root; root0.rotationQuaternion = null;
      for (const m of r.meshes) { if (m !== root0 && !cards.has(m)) { m.parent = root; if (m.rotationQuaternion) m.rotationQuaternion = null; } m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip: true, _perfNeverFreeze: true }; const k = m.material; if (k) { k.maxSimultaneousLights = 4; if (k.emissiveColor && !k.emissiveTexture) k.emissiveColor = new B.Color3(0, 0, 0); } }
      v.meshes = r.meshes; v.nodes = r.transformNodes; v.ride = window.SherwoodRig.ride(found, H.scene); window.SherwoodRig.seat(v.ride, r.animationGroups);
      v.g = Object.fromEntries(r.animationGroups.map(g => [g.name, g])); Object.values(v.g).forEach(g => { g.stop(); g.enableBlending = true; g.blendingSpeed = .1; }); window.SherwoodRig.unblend(Object.values(v.g), v.ride);
      const st = H.stools(), i = st ? st.items.findIndex(it => !it.who) : -1; v.i = i; const F = H.fire, s = i >= 0 ? st.items[i].node.getAbsolutePosition() : { x: F.x + 4, z: F.z }, d = Math.hypot(s.x - F.x, s.z - F.z) || 1, out = [s.x + (s.x - F.x) / d * 1.5, s.z + (s.z - F.z) / d * 1.5], side = [out[0] + (s.z - F.z) / d * 1.3, out[1] - (s.x - F.x) / d * 1.3], from = wayIn(side[0], side[1]); if (!from) throw 0;
      v.spot = [s.x, s.z]; v.yaw = Math.atan2(F.x - s.x, F.z - s.z); v.path = [side, [s.x + (s.z - F.z) / d * .9, s.z - (s.x - F.x) / d * .9]]; v.back = [side, from]; v.x = from[0]; v.z = from[1]; v.state = 'in'; play('walk'); say(nameOf(v), 7);
    } catch (e) { if (e) console.warn('[visitors]', e?.message || e); if (r && !v.meshes) r.meshes.forEach(m => m.dispose()); if (V === v) { gone(); next = now() + 90; } }
  }
  function walk(dt) {
    const [x, z] = V.path[0], dx = x - V.x, dz = z - V.z, d = Math.hypot(dx, dz), me = H.me().position; if (d < .12) { V.path.shift(); return !V.path.length; }
    if (Math.hypot(me.x - V.x, me.z - V.z) < 1.1 && (me.x - V.x) * dx + (me.z - V.z) * dz > 0 && (V.wait = (V.wait || 0) + dt) < 2.5) { play('idle'); return false; }   // (someone in the way: a moment's wait)
    play('walk'); const s = Math.min(d, dt * 2.3); V.x += dx / d * s; V.z += dz / d * s; V.ry = (V.ry ?? Math.atan2(dx, dz)) + wrap(Math.atan2(dx, dz) - (V.ry ?? 0)) * Math.min(1, dt * 7); return false;
  }
  function chat(t) {   // a conversation, a line at a time
    const c = V.chat; if (!c) return; if (!H.seated()) { V.chat = null; V.nextTalk = t + 12; return; }
    if (t < c.at) return; const l = c.l[c.k++]; if (!l) { V.chat = null; V.nextTalk = t + 14 + Math.random() * 10; return; }
    const sec = 2.1 + l[1].length * .055; c.at = t + sec + .35; if (l[0] === 'a') { say(l[1], sec); if (l[2]) play('sit_' + l[2], false, 'sit_idle'); } else H.say(l[1], sec, l[2]);
  }
  function tick(dt) {
    const t = now(); if (!V) { if (t > next && H.near() && H.ready()) call(); return; } if (V.state === 'loading') return;
    const on = H.shown(); if (V.root.isEnabled() !== on) V.root.setEnabled(on); if (!on) { el.classList.remove('on'); return; }
    if (!H.near(70)) { gone(); return; } const st = H.stools();
    if (V.state === 'in' && walk(dt)) { V.state = 'turn'; V.t = t; play('idle'); }
    else if (V.state === 'turn') { V.ry += wrap(V.yaw - V.ry) * Math.min(1, dt * 6); if (t - V.t > .7) { V.ry = V.yaw; if (V.i >= 0 && st && !st.items[V.i].who && V.g.sit_idle) { V.root.rotation.y = V.ry; V.root.position.set(V.spot[0], H.ground(V.spot[0], V.spot[1]), V.spot[1]); const p = st.place(V.i, V.ride, V.root) || { x: V.spot[0], z: V.spot[1] }; st.fit(V.i, V.ride, 'visitor'); V.to = [V.x, V.z, p.x, p.z]; V.state = 'sitting'; V.len = play('stand_to_sit', false) || .1; } else { V.state = 'stay'; } V.t = t; V.leave = t + 100 + Math.random() * 60; } }
    else if (V.state === 'sitting') { const u = Math.min(1, (t - V.t) / Math.min(.6, V.len)); V.x = V.to[0] + (V.to[2] - V.to[0]) * u; V.z = V.to[1] + (V.to[3] - V.to[1]) * u; if (t - V.t > V.len - .06) { play('sit_idle'); V.state = 'stay'; V.sat = true; V.nextTalk = t + 5; } }
    else if (V.state === 'stay') {
      const me = H.me().position, d = Math.hypot(me.x - V.x, me.z - V.z); if (V.chat) chat(t);
      else if (H.seated() && !window.VillageAnthony?.fire && t > (V.nextTalk || 0) && t < V.leave - 25) { let k; do k = Math.floor(Math.random() * TALKS.length); while (seen.includes(k)); seen.push(k); if (seen.length > 12) seen.shift(); V.chat = { l: TALKS[k], k: 0, at: 0 }; V.leave = Math.max(V.leave, t + 45); }
      else if (d < 4.5 && !V.hi) { V.hi = true; say('👋 Hi!', 3); if (V.sat) play('sit_clap', false, 'sit_idle'); H.say(pick(['😊 A friend!', `👋 Hello, #${String(V.ant).padStart(4, '0')}!`]), 3); }
      else if (!H.seated() && !window.VillageAnthony?.fire && t > (V.asks || t - 1) && d < 14 && t > V.until + 3) { V.asks = t + 16 + Math.random() * 8; if (V.hi) say(pick(['🔥 Come sit with me!', '🔥 The fire is warm.', '📖 I have a story for you.']), 4); else V.asks = t + 4; }
      if (t > V.leave && !V.chat) { V.state = 'up'; V.t = t; say('👋 Bye!', 4); const g = V.g.stand_to_sit; if (V.sat && g) { V.cur?.stop(); V.cur = g; g.start(false, 1, g.to, g.from); V.len = (g.to - g.from) / 60; } else V.len = .1; }
    }
    else if (V.state === 'up') { if (V.to) { const u = Math.max(0, 1 - (t - V.t) / V.len); V.x = V.to[0] + (V.to[2] - V.to[0]) * u; V.z = V.to[1] + (V.to[3] - V.to[1]) * u; } if (t - V.t > V.len) { st?.leave('visitor'); V.cur = null; V.sat = false; V.path = V.back.slice(); V.state = 'out'; V.wait = 0; } }
    else if (V.state === 'out' && walk(dt)) { gone(); return; }
    V.root.position.set(V.x, H.ground(V.x, V.z), V.z); V.root.rotation.y = V.ry;
    if (t < (V.talk?.[1] || 0) && V.ride.tops.size) { const m = ['small', 'mid', 'wide', 'oh', 'small', 'closed', 'mid'][Math.floor((t - V.talk[0]) * 9) % 7]; for (const n of V.ride.tops) { const k = /mouth_(closed|small|mid|wide|oh)/.exec(n.name); if (k) n.scaling.setAll(k[1] === m ? 1 : 0); } }
    const show = t < (V.until || 0); el.classList.toggle('on', show); if (!show) return; if (el.textContent !== V.text) el.textContent = V.text;
    const e = H.scene.getEngine(), y = V.root.position.y + (V.sat ? 2.5 : 3.3), q = B.Vector3.Project(new B.Vector3(V.x, y, V.z), B.Matrix.Identity(), H.scene.getTransformMatrix(), H.scene.activeCamera.viewport.toGlobal(innerWidth, innerHeight)), w = el.offsetWidth / 2 + 8;
    el.style.visibility = q.z > 0 && q.z < 1 ? '' : 'hidden'; el.style.transform = `translate(${Math.max(w, Math.min(innerWidth - w, q.x)).toFixed(1)}px,${Math.max(96, Math.min(innerHeight - 40, q.y)).toFixed(1)}px) translate(-50%,-100%)`;
  }
  window.SherwoodVisitors = {
    init(host) {
      if (H || !window.SherwoodRig || !host?.fire) return; H = host; B = window.BABYLON; next = now() + 14 + Math.random() * 10;
      const css = document.createElement('style'); css.textContent = '#shGuest{position:fixed;left:0;top:0;z-index:21;padding:7px 12px;border-radius:14px;background:rgba(40,22,8,.88);border:1px solid #ffcf7a55;color:#fff1d8;font:600 14px system-ui,sans-serif;max-width:min(62vw,250px);width:max-content;text-align:center;line-height:1.3;pointer-events:none;opacity:0;transition:opacity .25s}#shGuest.on{opacity:1}'; document.head.appendChild(css);
      el = document.createElement('div'); el.id = 'shGuest'; document.body.appendChild(el); let last = now(), warned = false;
      H.scene.onBeforeAnimationsObservable.add(() => { const t = now(), dt = Math.min(.1, t - last); last = t; try { tick(dt); } catch (e) { if (!warned) { warned = true; console.warn('[visitors]', e); } } });
    },
    taken: (x, z) => !!V && ['turn', 'sitting', 'stay', 'up', 'in'].includes(V.state) && V.i >= 0 && Math.hypot(V.spot[0] - x, V.spot[1] - z) < .8,
    join(text, sec, act) { if (!V?.sat) return; const t = now(); V.chat = null; V.nextTalk = Math.max(V.nextTalk || 0, t + 25); V.leave = Math.max(V.leave, t + 30); say(text, sec); if (act) play('sit_' + act, false, 'sit_idle'); }, // (Ant-Thony's conversation: api/_anthony-fire.mjs)
    get now() { return V && { ant: V.ant, state: V.state, sat: !!V.sat, text: V.text }; }, _test: { soon() { next = 0; }, leave() { if (V) V.leave = 0; }, get V() { return V; } }
  };
})();
