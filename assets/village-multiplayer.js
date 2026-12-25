// Universe multiplayer, step 2 (see each other): the other players in this village, from the room server (realtime/).
// window.VillageMP.start(host) once the village is up, then VillageMP.tick(dt) every frame. host (village.html):
//   { scene, village, lite, shadows(), player() -> { x, y, z, yaw, anim, interior } | null, canSend(), character() -> { col, tok },
//     viaSite(url), toast(msg) }
// The page asks Universe for a ticket (api/mp-ticket.mjs: who the player is and what they look like, signed), opens the
// village's room with it and sends its own state (when it changes, at most every 150 ms; a last one when it stops; one every
// 12 s otherwise); the room relays everyone else's. Others are drawn as their own Rebel (Forge rig, the starter ant or a
// kit ape) for the nearest few in the same place, a plain stand-in for the rest and while a model downloads, a name tag
// over each. Players in a room are seen only by players in that room. ?mp=0 turns it off; ?mp=ws://127.0.0.1:<port>
// (tests) uses a local room server.
// Step 3 (text chat): the chat window is assets/village-chat.js (window.VillageChat): this file hands it the room's news
// (VillageChat.room(kind, data)) and gives it VillageMP.chat (send, report, the players here); it says who is hidden
// (Block, 'Show other players') and whether name tags show. A kick or a ban ends the connection for this page.
// Emotes (the cheer and four dances, village.html Emote): the player's move in its state is the emote's name; a Forge rig
// here plays it from that Rebel's own games pack (games.glb beside its rig), fetched the first time it emotes and kept
// while their copy is (only those five moves of it). A kit ape hops, the starter ant jumps for a cheer.
// Crowds: beyond the nearest few, the next ones (up to maxLite within LITE_R) are drawn as their light copy (a fifteenth
// of the triangles, a 256 px picture, 22 joints, the moves seen from afar and the emotes: api/forge-light.mjs makes one
// per rig the first time anyone asks; the starter ant's is assets/character/lite/ant_light.glb), so a busy village shows
// everyone as their own character instead of grey stand-ins. Kit apes beyond the nearest few stay stand-ins.
// Crowds (Nov 3, 44 bots round Miguel's iPhone: the page started again once as they all came, then ran in its light mode
// with grey stand-ins and a wall of names):
//   - one file downloads at a time on a phone (4 on a computer) and one copy is made a frame (3); the light copy comes
//     first, and on a phone the full model once a player has stood among the nearest few for 5 s, only within 10 m,
//     kept to 18 m and for at least 15 s (a walking crowd swapped full models all the time, each a new download);
//   - up to 40 light copies on a phone (computers 45: a full room copy of 50 shows hardly a stand-in; fewer after a
//     crash), their files kept a while after use, and a player's light copy stays (hidden, no slot) under their full
//     model, so it shows at once when the full one goes;
//   - name tags only for the nearest 8 (computers 12), anyone talking and your group.
(function () {
  'use strict';
  const PROTOCOL = 'rebel-universe.v1', FULL_R = 80, TAG_R = 45, SEND_MS = 150, BEAT_MS = 12000, PING_MS = 25000;
  const RIG_SCALE = 1.9, STARTER_SCALE = .018, TAG_Y = 3.95, LITE_R = 120, STARTER_LITE = '/assets/character/lite/ant_light.glb';
  const STARTER = { base: '/assets/character/', idle: 'ant_idle_c.glb', clips: { walk: 'ant_walk_c.glb', run: 'ant_run_c.glb', kick: 'ant_flip_kick_c.glb', jump: 'ant_jumping_c.glb' } };
  const STORE = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;
  // a Sherwood Rebel's rig (the portal): the Colony's own file, as the room ticket gave it (checked on the server for that
  // ticket); never copied, no light copy, no games pack
  const COLONY_RIG = /^https:\/\/colony\.rebelants\.io\/m\/[A-Za-z0-9_-]{8,80}\.glb$/;
  const rigOf = look => look && look.t === 'rig' && typeof look.url === 'string' && (STORE.test(look.url) || (look.col === 'sherwood' && COLONY_RIG.test(look.url))) ? look.url : null;
  // moves that play once (the rest loop); a move the other's model lacks: a kick for these, else idle
  const ONCE = new Set(['jump', 'kick', 'flip_kick', 'front_kick', 'roundhouse_kick', 'side_kick', 'punch_combo', 'cartwheel', 'jump_run', 'backflip', 'front_flip', 'hurricane_kick', 'spin_flip_kick', 'crescent_kick', 'jab', 'cross_punch', 'hook_punch', 'elbow_punch', 'hit_reaction', 'knockdown', 'get_up', 'game_cheer']);
  // the emotes' moves in a Rebel's games pack (the dances loop)
  const PACK_MOVES = new Set(['game_cheer', 'dance_wave', 'dance_tut', 'dance_house', 'dance_gangnam', 'sit_idle', 'sit_clap', 'sit_laugh', 'stand_to_sit']);
  // sitting (Nov 2, the Comedy Club's chairs): 'stand_to_sit' sits down, 'sit_up' is the same move backwards (standing up)
  const SIT_ONCE = new Set(['stand_to_sit', 'sit_up']);
  let H = null, B = null, root = null, ws = null, connecting = false, you = 0, room = null, closedFor = null, retry = 0, retryAt = 0, maxFull = 8, maxLite = 45, wantCopy = 0;
  let can = null; // (what the room server can do beyond step 2: { find, far, say } from its hello)
  // loads (Nov 3): files downloading at once, new copies a frame, how long a player stands among the nearest few before
  // their full model loads (phones: 1, 1, 5 s; computers: 4, 3, none). A crowd that came at once had a phone download
  // and unpack a dozen characters together, and the page ran out of memory and started again
  let busy = 0, peakBusy = 0, maxLoads = 4, perFrame = 3, fullWait = 0, maxTags = 12; // (name tags: phones 8)
  let held = false; // (a clip records on a phone: no new full models meanwhile, light copies still come: village.html)
  let voiceOn = false, spkTex = null; // (the rooms say whether voice is on: village-voice.js)
  const VC = () => window.VillageChat;
  const tell = (kind, d) => { try { VC()?.room?.(kind, d); } catch (e) { log('chat', e); } };
  const peers = new Map(), files = new Map(), clips = new Map();
  let keepIdle = 4, keepMs = 60000, keepIdleLite = 24, lastSweep = 0; // (phones: 1 file, 20 s; 12 light copy files)
  let last = null, lastSent = 0, lastBeat = 0, moving = false, stillSince = 0, enabled = true, capsuleSrc = null;
  const log = (...a) => { if (window._mpDebug) console.log('[mp]', ...a); };
  const q = new URLSearchParams(location.search), override = q.get('mp');
  if (override === '0') enabled = false;
  const localServer = override && /^ws:\/\/(127\.0\.0\.1|localhost):\d+$/.test(override) ? override : null;

  // ---- the connection ----
  // this tab's guest key: a guest's room id is worked out from it (api/mp-ticket.mjs), so the next ticket (a reconnect, a
  // reload) is the same player and the room lets go of the old socket; without it a phone whose connection went half-open
  // came back as a new guest and saw its old self standing where it lost the connection
  const GUEST_KEY = 'rebelAntsMpGuest:v1';
  let guestKey = '';
  function guestKeyOf() {
    if (guestKey) return guestKey;
    try { guestKey = sessionStorage.getItem(GUEST_KEY) || ''; } catch (e) {}
    if (!/^[A-Za-z0-9_-]{22,43}$/.test(guestKey)) {
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      guestKey = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      try { sessionStorage.setItem(GUEST_KEY, guestKey); } catch (e) {}
    }
    return guestKey;
  }
  // a ticket for this page's player (api/mp-ticket.mjs), also for its group's socket (village-groups.js): { ticket, url }
  // or null (the rooms off here: 503 / 404 switch this page's multiplayer off)
  async function ticket(o) {
    const ch = H.character() || {}, ev = o?.event ? `&event=${encodeURIComponent(o.event)}` : ''; // (a ticket into an event's hall)
    for (let tries = 0; ; tries++) {
      const asked = performance.now();
      let t;
      try {
        const r = await fetch(`/api/mp-ticket?village=${encodeURIComponent(H.village)}&col=${encodeURIComponent(ch.col || '')}&tok=${encodeURIComponent(ch.tok || '')}&gk=${guestKeyOf()}${ev}`, { credentials: 'same-origin', cache: 'no-store' });
        t = await r.json().catch(() => ({}));
        if (!r.ok || !t.ok) { log('no ticket', r.status, t.error); if (r.status === 503 || r.status === 404) enabled = false; return null; } // 503: the rooms are off
      } catch (e) { return null; }
      // a ticket lasts 120 s from when the server made it (after `asked`): one this page took over 90 s to read (a long
      // frozen frame) would be turned away at the door (401), so it asks again
      if (performance.now() - asked < 90000 || tries >= 2) return { ticket: t.ticket, url: localServer || t.url };
      log('ticket too old, again');
    }
  }
  async function connect() {
    if (!enabled || ws || connecting) return;
    connecting = true;
    try {
      const t = await ticket();
      if (!t) { if (enabled) backoff(); return; }
      if (!enabled) return;
      let s, opened = false;
      const copy = wantCopy; // (a copy asked for: to be with a group member; once)
      try { s = new WebSocket(t.url + '/v1/room?village=' + encodeURIComponent(H.village) + (copy ? '&copy=' + copy : ''), [PROTOCOL, 't.' + t.ticket]); } catch (e) { backoff(); return; }
      ws = s; you = 0;
      s.onopen = () => { opened = true; };
      s.onmessage = e => { if (ws === s) { try { onMessage(JSON.parse(e.data)); } catch (err) { log('bad message', err); } } };
      s.onclose = e => {
        if (ws !== s) return; // an older socket (a reconnect) going
        ws = null; dropAll(); log('closed', e.code); tell('closed');
        if (copy && !opened) wantCopy = 0; // (that copy is full: any copy next time)
        if (e.code === 4001) { closedFor = 'dup'; H.toast?.('Universe is open in another tab: other players show there.'); stopGroup('dup'); return; }
        if (e.code === 4003) { closedFor = closedFor || 'kick'; stopGroup(closedFor); return; }
        pf.rc++; backoff();
      };
      s.onerror = () => {};
    } finally { connecting = false; }
  }
  const stopGroup = why => { try { window.VillageGroup?.stop?.(why); } catch (e) {} };
  // into another copy of this village (a group member's): a new socket there; false when already in it
  function joinCopy(c) {
    c = Math.floor(+c || 0);
    if (!c || !enabled || closedFor || (room && room.copy === c)) return false;
    wantCopy = c; reconnect(); return true;
  }
  function backoff() { retry = Math.min(retry + 1, 6); retryAt = performance.now() + Math.min(30000, 1000 * 2 ** retry) * (.75 + Math.random() * .5); }
  const send = o => { if (ws && ws.readyState === 1) { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; } return false; };
  // the room sent this page away (another tab of the same account, an admin's kick or ban): it says so and closes the
  // socket itself (the room's own close can take a while to come through), and knocks no more
  function sentAway(why, m) {
    closedFor = why; stopGroup(why);
    const s = ws; ws = null; dropAll();
    try { s?.close(1000, why); } catch (e) {}
    if (why === 'dup') H.toast?.('Universe is open in another tab: other players show there.');
    else H.toast?.(why === 'banned' ? 'An admin has banned you from the rooms.' : 'An admin removed you from the room. Reload to come back.');
    if (m) tell('msg', m);
    tell('closed');
  }
  function onMessage(m) {
    if (m.t === 'pong') return pfPong();
    if (m.t === 'hi') { you = m.you; room = m.room; can = m.can || null; retry = 0; voiceOn = !!m.cfg?.voice; for (const p of m.peers || []) addPeer(p); last = null; tell('hello', m); voice({ t: 'vcfg', on: voiceOn }); return; }
    if (m.t === 'j') { addPeer(m); tell('join', m); return; }
    if (m.t === 'l') { tell('leave', m.id); return removePeer(m.id); }
    if (m.t === 'kick') return sentAway(m.why === 'banned' ? 'banned' : 'kick', m);
    if (m.t === 'dup') return sentAway('dup');
    if (m.t === 'cfg') { voiceOn = !!m.voice; voice({ t: 'vcfg', on: voiceOn }); }
    if (m.t === 'cm') voice({ t: 'vmute', until: m.until });
    if (m.t === 'c' || m.t === 'cx' || m.t === 'cd' || m.t === 'cc' || m.t === 'cfg' || m.t === 'cm' || m.t === 'rpok') return tell('msg', m);
    if (m.t === 'found' || m.t === 'say') return tell('msg', m); // (a search's answer; the admins' message to everyone)
    if (m.t === 'gxr') { try { window.VillageGroup?.onFarResult?.(m); } catch (e) { log('far invite', e); } return; } // (an invite to someone in another copy: handed over or not)
    if (m.t === 'vo') { const p = peers.get(+m.key); if (p) p.vo = !!m.on; return voice(m); } // (a voice on / off)
    if (m.t === 'vp' || m.t === 'vs') return voice(m);
    if (m.t === 'u') { const p = peers.get(m.id); if (p) setState(p, m.s); return; }
    if (m.t === 'e') { const p = peers.get(m.id); if (p) playOnce(p, m.e === 'cheer' ? 'jump' : m.e); return; }
    if (m.t === 'gi') { try { window.VillageGroup?.onRoomInvite?.(m); } catch (e) { log('group invite', e); } return; } // (a group invite)
  }
  function reconnect() {
    closedFor = null; retry = 0; retryAt = 0;
    const s = ws; ws = null; dropAll();
    if (s) { try { s.close(1000, 'new ticket'); } catch (e) {} }
  }

  // ---- the others ----
  function addPeer(d) {
    if (!d || d.id === you) return;
    removePeer(d.id);
    const holder = new B.TransformNode('mpPlayer_' + d.id, H.scene); holder.parent = root;
    const p = { id: d.id, n: String(d.n || 'Rebel'), k: d.k, u: typeof d.u === 'string' ? d.u : '', look: d.look || { t: 'starter' }, holder, pos: null, yaw: 0, s: null, model: null, loading: false, capsule: null, tag: null, anim: '', cur: null, hold: null, d: null, vo: !!d.vo, spk: null };
    p.label = label(p.look);
    peers.set(p.id, p);
    makeTag(p);
    if (d.s) setState(p, d.s);
    log('peer', p.id, p.n, p.look.t);
  }
  function removePeer(id) {
    const p = peers.get(id); if (!p) return;
    peers.delete(id); disposeModel(p); disposeLite(p);
    try { p.tag?.material?.diffuseTexture?.dispose(); p.tag?.material?.dispose(); p.spk?.material?.dispose(); } catch (e) {}
    try { p.holder.dispose(false, false); } catch (e) {}
  }
  function dropAll() { for (const id of [...peers.keys()]) removePeer(id); try { window.VillageVoice?.reset?.('room'); } catch (e) {} } // (the socket went: its voice sessions too)
  function voice(m) { try { window.VillageVoice?.room?.(m); } catch (e) { log('voice', e); } }
  function setState(p, s) {
    if (!Array.isArray(s) || s.length < 6) return;
    if (ONCE.has(s[4]) && s[4] !== p.s?.[4]) p.once = s[4]; // a jump / kick plays even when it is over before our next frame
    p.s = s;
    if (!p.pos) { p.pos = new B.Vector3(s[0], s[1], s[2]); p.yaw = s[3]; }
  }
  const UNIVERSE_NAMES = { 1: 'Sanguira', 2: 'Elaria' }, BOOK_NAMES = { 101: 'Ronin', 102: 'Samurai', 103: 'Kenshi', 104: 'Shogun', 105: 'Ashigaru', 106: 'Sohei', 107: 'Wokou', 108: 'Buke', 109: 'Bushi', 110: 'Warrior', 111: 'Yamabushi' };   // Universe's own characters (index.html UNIVERSE_PLAYABLES)
  const label = look => {
    const c = look?.col, t = look?.tok;
    if (!c || !t) return '';
    return c === 'battle_for_colony' ? 'Rebel #' + t : c === 'chumpz' ? 'Chumpz #' + t : c === 'saints' ? 'Saint #' + t : c === 'universe' ? UNIVERSE_NAMES[t] || 'Character #' + t : c === 'book_cast' ? BOOK_NAMES[t] || 'Character #' + t : c === 'sherwood' ? 'Sherwood #' + String(t).padStart(4, '0') : '#' + t;
  };
  function makeTag(p) {
    const W = 512, Ht = 128, dt = new B.DynamicTexture('mpTagTex_' + p.id, { width: W, height: Ht }, H.scene, true), c = dt.getContext();
    const name = p.n.slice(0, 22), sub = label(p.look) || (p.k === 'guest' ? 'Visitor' : '');
    c.clearRect(0, 0, W, Ht);
    c.font = '800 46px Arial, sans-serif'; const w1 = c.measureText(name).width;
    c.font = '600 27px Arial, sans-serif'; const w2 = c.measureText(sub).width;
    const w = Math.min(W - 8, 64 + Math.max(w1, w2));
    c.fillStyle = 'rgba(8,6,16,.62)'; roundRect(c, (W - w) / 2, 8, w, Ht - 16, 24); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 46px Arial, sans-serif'; c.fillStyle = p.k === 'guest' ? '#d6d1e2' : p.k === 'name' ? '#ffd36a' : '#a9bbff'; c.fillText(name, W / 2, sub ? 48 : 64, W - 30);
    if (sub) { c.font = '600 27px Arial, sans-serif'; c.fillStyle = 'rgba(255,255,255,.8)'; c.fillText(sub, W / 2, 94, W - 40); }
    dt.hasAlpha = true; dt.update();
    const m = new B.StandardMaterial('mpTagMat_' + p.id, H.scene);
    m.diffuseTexture = dt; m.emissiveTexture = dt; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true; m.backFaceCulling = false; m.specularColor = B.Color3.Black();
    const tag = B.MeshBuilder.CreatePlane('mpPlayerTag_' + p.id, { width: 2.8, height: .7 }, H.scene);
    tag.material = m; tag.parent = p.holder; tag.position.y = TAG_Y; tag.billboardMode = B.Mesh.BILLBOARDMODE_ALL; tag.isPickable = false;
    tag.metadata = { camSkip: true, mpPeer: true }; tag.applyFog = false;
    p.tag = tag;
  }
  // the speaking mark: a green speaker with sound waves beside the name tag while their voice comes through (village-voice.js)
  function speaking(id, on) {
    const p = peers.get(+id); if (!p) return;
    p.talk = !!on;
    if (on && !p.spk && p.tag) {
      if (!spkTex) {
        spkTex = new B.DynamicTexture('mpSpeakTex', { width: 128, height: 128 }, H.scene, true); const c = spkTex.getContext();
        c.clearRect(0, 0, 128, 128); c.fillStyle = 'rgba(8,6,16,.62)'; c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#7be38a'; c.beginPath(); c.moveTo(26, 50); c.lineTo(44, 50); c.lineTo(64, 32); c.lineTo(64, 96); c.lineTo(44, 78); c.lineTo(26, 78); c.closePath(); c.fill();
        c.strokeStyle = '#7be38a'; c.lineWidth = 8; c.lineCap = 'round';
        for (const r of [16, 30]) { c.beginPath(); c.arc(66, 64, r, -Math.PI / 4, Math.PI / 4); c.stroke(); }
        spkTex.hasAlpha = true; spkTex.update();
      }
      const m = new B.StandardMaterial('mpSpeakMat_' + p.id, H.scene);
      m.diffuseTexture = spkTex; m.emissiveTexture = spkTex; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true; m.backFaceCulling = false; m.specularColor = B.Color3.Black();
      const s = B.MeshBuilder.CreatePlane('mpPlayerSpeak_' + p.id, { size: .62 }, H.scene);
      s.material = m; s.parent = p.tag; s.position.x = -1.72; s.isPickable = false; s.metadata = { camSkip: true, mpPeer: true }; s.applyFog = false;
      p.spk = s;
    }
    if (p.spk) p.spk.setEnabled(!!on);
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  // the stand-in while a model downloads and for players further off than the nearest few
  function capsuleOf(p) {
    if (p.capsule) return p.capsule;
    if (!capsuleSrc) {
      capsuleSrc = B.MeshBuilder.CreateCapsule('mpPlayerCapsuleSrc', { height: 3.2, radius: .55, tessellation: 12, subdivisions: 2 }, H.scene);
      const m = new B.StandardMaterial('mpPlayerCapsuleMat', H.scene); m.diffuseColor = new B.Color3(.32, .3, .42); m.emissiveColor = new B.Color3(.08, .07, .12); m.alpha = .55; m.specularColor = B.Color3.Black();
      capsuleSrc.material = m; capsuleSrc.isPickable = false; capsuleSrc.parent = root; capsuleSrc.setEnabled(false); capsuleSrc.metadata = { camSkip: true, mpPeer: true };
    }
    const c = capsuleSrc.clone('mpPlayerCapsule_' + p.id, p.holder); // shares the shape
    c.position.set(0, 1.6 / p.holder.scaling.y, 0); c.scaling.setAll(1 / p.holder.scaling.x); c.isPickable = false; c.metadata = { camSkip: true, mpPeer: true }; c.setEnabled(true);
    return (p.capsule = c);
  }

  // ---- their models: a downloaded file is kept while a player here wears it (each gets its own copy of it) and a little
  // after (someone stepping in and out of the nearest few); then its meshes, materials and pictures go. Kept for the whole
  // visit, a phone in a busy village held every Rebel that ever came near (about 35 MB each) until it ran out of memory ----
  function container(url) {
    let f = files.get(url);
    if (!f) {
      f = { url, users: 0, idle: 0, c: null }; loading(1);
      f.p = B.SceneLoader.LoadAssetContainerAsync('', H.viaSite(url), H.scene).then(c => { loading(-1); f.c = c; f.idle = performance.now(); return c; }, e => { loading(-1); if (files.get(url) === f) files.delete(url); throw e; });
      files.set(url, f);
    }
    return f.p;
  }
  function loading(n) { busy = Math.max(0, busy + n); peakBusy = Math.max(peakBusy, busy); }
  // a copy of a file's model made: the file stays until the copy goes (list: the copy's files)
  function useFile(url, list) { const f = files.get(url); if (f) { f.users++; list.push(f); } }
  function dropFiles(list) { const now = performance.now(); for (const f of list) if (--f.users <= 0) { f.users = 0; f.idle = now; } list.length = 0; }
  // the files no one here wears: the newest keepIdle stay keepMs, the others go (light copies' files, small: the newest
  // keepIdleLite stay 90 s, as players walk in and out of their range)
  function sweepFiles(now) {
    const idle = [...files.values()].filter(f => f.c && f.users <= 0).sort((a, b) => b.idle - a.idle);
    let nf = 0, nl = 0;
    for (const f of idle) {
      if (f.lite ? nl++ < keepIdleLite && now - f.idle < 90000 : nf++ < keepIdle && now - f.idle < keepMs) continue;
      files.delete(f.url); try { f.c.dispose(); } catch (e) {} log('file released', f.url.split('/').pop());
    }
  }
  // the starter ant's other moves: each of their files holds the whole ant again, so only the move is kept (its keys)
  function starterClip(file) {
    if (!clips.has(file)) { loading(1); clips.set(file, B.SceneLoader.LoadAssetContainerAsync('', H.viaSite(STARTER.base + file), H.scene).then(c => {
      loading(-1);
      const g = c.animationGroups[0] || null;
      if (g) c.animationGroups = c.animationGroups.filter(x => x !== g);
      try { c.dispose(); } catch (e) {}
      return g;
    }, e => { loading(-1); clips.delete(file); throw e; })); }
    return clips.get(file);
  }
  // a Rebel's games pack (its rig's games.glb) for the emotes: the file's other moves (the games') go as it loads; kept
  // like a model file while a copy here plays from it
  const packs = new Map(); // rig url -> games pack url (null: none)
  // a Sherwood Rebel's moves pack comes with its rig's link in the room ticket (look.mv, checked on the server for that ticket)
  const swMoves = look => look?.col === 'sherwood' && typeof look.mv === 'string' && COLONY_RIG.test(look.mv) ? look.mv : null;
  // its pack also has the fight moves (a Rebel's are in the rig)
  const FIGHT = a => (ONCE.has(a) && a !== 'kick') || a === 'fight_idle';
  const packFor = (p, a) => PACK_MOVES.has(a) || (FIGHT(a) && !!swMoves(p.look) && !p.model?.groups?.[a]);
  function packUrl(rig) {
    if (!packs.has(rig)) packs.set(rig, Promise.resolve(window.RebelWeapon?.gamesFor?.(rig)).then(u => (typeof u === 'string' && STORE.test(u) ? u : null), () => null));
    return packs.get(rig);
  }
  function packFile(url) {
    let f = files.get(url);
    if (!f) {
      f = { url, users: 0, idle: 0, c: null }; loading(1);
      f.p = B.SceneLoader.LoadAssetContainerAsync('', H.viaSite(url), H.scene).then(c => {
        loading(-1);
        // (a copy of the list first: a group's dispose takes itself out of its container's list, under a filter's feet)
        const want = g => PACK_MOVES.has(g.name) || (COLONY_RIG.test(url) && FIGHT(g.name));
        const all = [...c.animationGroups]; c.animationGroups = all.filter(want);
        for (const g of all) if (!want(g)) { try { g.dispose(); } catch (e) {} }
        f.c = c; f.idle = performance.now(); return c;
      }, e => { loading(-1); if (files.get(url) === f) files.delete(url); throw e; });
      files.set(url, f);
    }
    return f.p;
  }
  async function loadPack(p) {
    const m = p.model; if (!m || m.kind !== 'rig' || m.pack) return;
    const sw = p.look?.col === 'sherwood';
    if (sw && !swMoves(p.look)) { m.pack = 'none'; return; }   // (no moves pack: its own moves are in the rig itself)
    m.pack = 'loading';
    try {
      const url = sw ? swMoves(p.look) : await packUrl(p.look.url);
      if (!url) { m.pack = 'none'; return; }
      const c = await packFile(url);
      if (p.model !== m) return; // (their model went meanwhile)
      useFile(url, m.files);
      const prefix = 'mpPlayer_' + p.id + '_';
      for (const src of c.animationGroups) {
        if (m.groups[src.name]) continue;
        const g = src.clone(prefix + src.name, t => m.joints.get(t?.name) || null);
        for (let j = g.targetedAnimations.length - 1; j >= 0; j--) if (!g.targetedAnimations[j].target) g.targetedAnimations.splice(j, 1);
        g.stop(); g.enableBlending = true; g.blendingSpeed = .12;
        m.groups[src.name] = g; m.extra.push(g);
      }
      if (m.ride) window.SherwoodRig.unblend(m.extra, m.ride);   // (its mouths: never cross-faded)
      m.pack = 'ready'; log('pack', p.id, Object.keys(m.groups).filter(k => PACK_MOVES.has(k)).join(','));
      if (p.anim && (PACK_MOVES.has(p.anim) || (sw && p.anim === 'fight_idle'))) p.anim = ''; // (what plays now comes from the pack)
    } catch (e) { m.pack = 'none'; log('pack failed', p.id, e?.message); }
  }
  // as the village does for its own player: the rig's PBR materials take at most 4 lights (the village's 16 overflow the
  // skinned shader: the model went invisible), no emissive, both faces
  function fixMaterial(mat) {
    if (!mat || mat._mpFixed) return;
    mat._mpFixed = true;
    if (mat.maxSimultaneousLights !== undefined) {
      let pr = Object.getPrototypeOf(mat), d = null; while (pr && !(d = Object.getOwnPropertyDescriptor(pr, 'maxSimultaneousLights'))) pr = Object.getPrototypeOf(pr);
      if (d && d.set) Object.defineProperty(mat, 'maxSimultaneousLights', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, Math.min(v, 4)); } });
      mat.maxSimultaneousLights = 4; mat.backFaceCulling = false;
    }
    if (mat.getClassName?.() === 'PBRMaterial') { mat.emissiveColor = new B.Color3(0, 0, 0); mat.emissiveIntensity = 0; }
  }
  const markPeer = m => { m.isPickable = false; m.metadata = { ...(m.metadata || {}), camSkip: true, mpPeer: true }; };
  // a copy of a downloaded model under this player's holder, set up as the village's own player: the meshes straight under
  // the holder, their rotation dropped. rig: a Forge rig (its moves blend); else the starter ant (its joints lose their rest
  // turn as the village's own do, no blending: its joints have no rotationQuaternion to blend from, and Babylon's animate()
  // throws on it every frame, which stops the whole page). joints: its nodes by their own names
  function copyOf(p, c, prefix, rig) {
    const inst = c.instantiateModelsToScene(n => prefix + n, false, { doNotInstantiate: true });
    const meshes = [], groups = {}, joints = new Map();
    for (const r of inst.rootNodes) { if (r instanceof B.AbstractMesh) meshes.push(r); meshes.push(...r.getChildMeshes(false)); }
    // a Sherwood Rebel's talking mouths hang on its Head joint: they stay on the face (assets/sherwood-rig.js), not under the holder
    const found = rig && p.look?.col === 'sherwood' && window.SherwoodRig ? window.SherwoodRig.find(meshes) : null;
    const cards = new Set(found ? found.cards.map(x => x.mesh) : []);
    meshes.forEach(m => { if (!cards.has(m)) { m.parent = p.holder; if (m.rotationQuaternion) m.rotationQuaternion = null; if (!rig) m.position.y -= 8; } markPeer(m); fixMaterial(m.material); });
    for (const r of inst.rootNodes) if (!(r instanceof B.AbstractMesh) && !r.parent) r.parent = p.holder;
    const ride = found ? window.SherwoodRig.ride(found, H.scene) : null;
    if (ride) window.SherwoodRig.seat(ride, inst.animationGroups, prefix);   // (its seat's height from its own sit_idle: it sits up to Universe's chairs)
    inst.animationGroups.forEach(g => { g.stop(); if (rig) { g.enableBlending = true; g.blendingSpeed = .12; } groups[g.name.startsWith(prefix) ? g.name.slice(prefix.length) : g.name] = g; });
    if (ride) window.SherwoodRig.unblend(inst.animationGroups, ride);
    for (const r of inst.rootNodes) for (const n of [r, ...r.getDescendants(false)]) {
      if (n instanceof B.AbstractMesh) continue;
      if (!rig && n !== r && n.rotationQuaternion) n.rotationQuaternion = null;
      const k = n.name.startsWith(prefix) ? n.name.slice(prefix.length) : n.name; if (!joints.has(k)) joints.set(k, n);
    }
    if (found) for (const { mesh, top } of found.cards) for (const n of [top, mesh]) { const k = n.name.startsWith(prefix) ? n.name.slice(prefix.length) : n.name; if (!joints.has(k)) joints.set(k, n); }   // (its mouths, for its moves pack)
    return { inst, meshes, groups, joints, ride };
  }
  // the file a player's full model comes from (null: a kit ape, built here)
  const fullUrl = p => {
    const look = p.look || {};
    if (look.t === 'kit' && window.SamuraiKit?.types?.includes(look.type)) return null;
    return rigOf(look) || STARTER.base + STARTER.idle;
  };
  async function loadModel(p) {
    if (p.loading || p.model) return;
    p.loading = true;
    const look = p.look || {}, prefix = 'mpPlayer_' + p.id + '_', used = [];
    try {
      if (look.t === 'kit' && window.SamuraiKit?.types?.includes(look.type)) {
        const kit = new B.TransformNode(prefix + 'kit', H.scene); kit.parent = p.holder; kit.rotation.y = Math.PI; // kit fronts face -z, players +z
        window.SamuraiKit.build(kit, look.type, H.scene, H.shadows?.() || null, false);
        const meshes = kit.getChildMeshes(false);
        meshes.forEach(m => { markPeer(m); delete m._editRoot; if (!/player/i.test(m.name)) m.name = prefix + m.name; }); // (the minimap leaves players out by name)
        p.model = { kind: 'kit', node: kit, groups: {}, meshes, extra: [], at: performance.now() };
      } else {
        const rig = !!rigOf(look), url = rig ? look.url : STARTER.base + STARTER.idle;
        const c = await container(url);
        if (!peers.has(p.id)) return;
        useFile(url, used);
        const { inst, meshes, groups, joints, ride } = copyOf(p, c, prefix, rig), extra = [];
        if (!rig) {
          // the starter ant: idle in its file without the hips' travel, the other moves from their own files. The hips keep the
          // idle's height: the village's own ant does (its loader starts the idle before the track goes), and a copy whose hips
          // sat at their rest place stood 1.7 m lower than the player sees themselves
          const nodes = joints;
          const noHipTravel = (g, keep) => { for (let j = g.targetedAnimations.length - 1; j >= 0; j--) { const ta = g.targetedAnimations[j]; if (!ta.target || (ta.animation.targetProperty === 'position' && /mixamorig_Hips$/.test(ta.target.name || ''))) {
            const k = keep && ta.target ? ta.animation.getKeys()[0]?.value : null; if (k && ta.target.position) ta.target.position.copyFrom(k);
            g.targetedAnimations.splice(j, 1); } } };
          if (inst.animationGroups[0]) { groups.idle = inst.animationGroups[0]; noHipTravel(groups.idle, true); }
          const clip = async ([name, file]) => {
            try {
              const src = await starterClip(file); if (!src || !peers.has(p.id)) return;
              const g = src.clone(prefix + name, t => nodes.get(t.name) || null);
              noHipTravel(g); g.stop(); groups[name] = g; extra.push(g);
            } catch (e) {}
          };
          // (each of these files holds the whole ant again: a phone takes them one after another)
          if (H.lite) { for (const e of Object.entries(STARTER.clips)) await clip(e); } else await Promise.all(Object.entries(STARTER.clips).map(clip));
        }
        if (!peers.has(p.id)) { ride?.dispose(); inst.dispose(); extra.forEach(g => g.dispose()); dropFiles(used); return; }
        p.holder.scaling.setAll(rig ? RIG_SCALE * (look.col === 'sherwood' ? window.SherwoodRig?.SCALE || 1 : 1) : STARTER_SCALE);   // (a Sherwood Rebel a little smaller)
        const sh = H.shadows?.(); if (sh) meshes.forEach(m => { if (ride?.meshes.has(m)) return; try { sh.addShadowCaster(m); } catch (e) {} });
        p.model = { kind: rig ? 'rig' : 'starter', inst, groups, meshes, extra, files: used, joints: rig ? joints : null, pack: null, ride, at: performance.now() };
      }
      liteShown(p, false); // (the light copy that stood in meanwhile stays, hidden: it comes back at once if the full one goes)
      placeTag(p);
      p.anim = ''; p.cur = null; log('model', p.id, p.model.kind);
    } catch (e) { log('model failed', p.id, e?.message); p.look = { t: 'capsule' }; if (!p.model) dropFiles(used); }
    finally { p.loading = false; }
  }
  // the name over the model's head: a rig's bind pose stands as it is drawn, so over its top. The starter ant's skin is drawn
  // through an armature far from its bind pose (that box sits under its feet), so over its antenna tips in the idle: 3.25 m
  // over the player's root (its head joint 2.36, the top of its head 3.07; the same on the copy and the light copy)
  const STARTER_TOP = 3.25;
  const view = p => p.model || p.lite; // (what is drawn: the full model, else the light copy)
  function placeTag(p) {
    const k = p.holder.scaling.x, v = view(p);
    let top = TAG_Y - .45;
    if (v && (v.kind === 'starter' || v.starter)) top = STARTER_TOP;
    else if (v) {
      p.holder.computeWorldMatrix(true);
      let max = -Infinity;
      // (a skinned body keeps the box it came with: from raw positions a Sherwood rig's box is wrong (stored quantized),
      // and a Forge rig's is the same box anyway)
      for (const m of v.meshes) { if (!m.getTotalVertices?.()) continue; m.computeWorldMatrix(true); if (!m.skeleton) m.refreshBoundingInfo(); max = Math.max(max, m.getBoundingInfo().boundingBox.maximumWorld.y); }
      if (Number.isFinite(max)) top = max - p.holder.position.y;
    }
    if (p.tag) { p.tag.scaling.setAll(1 / k); p.tag.position.y = Math.min(6, Math.max(1.6, top + .45)) / k; }
    if (p.capsule) { p.capsule.scaling.setAll(1 / k); p.capsule.position.y = 1.6 / k; }
  }
  function disposeModel(p) {
    const m = p.model; if (!m) return; p.model = null; p.cur = null; p.anim = '';
    if (m.ride) { try { H.seat?.(p.id, null, null, false); } catch (e) {} }   // (the stool it sat on goes back to the usual one)
    disposeCopy(m);
    if (!p.lite) p.holder.scaling.setAll(1); else liteShown(p, true);
    placeTag(p);
  }
  // a light copy kept under a full model is hidden (its moves stopped); when the full model goes it shows again at once:
  // no grey stand-in, no new download
  function liteShown(p, on) {
    const l = p.lite; if (!l || l.shown === on) return; l.shown = on;
    for (const m of l.meshes) { try { m.setEnabled(on); } catch (e) {} }
    if (!on) for (const g of Object.values(l.groups)) { try { g.stop(); } catch (e) {} }
  }
  function disposeLite(p) {
    const m = p.lite; if (!m) return; p.lite = null;
    if (!p.model) { p.cur = null; p.anim = ''; p.holder.scaling.setAll(1); }
    disposeCopy(m); placeTag(p);
  }
  function disposeCopy(m) {
    try { m.ride?.dispose(); } catch (e) {}   // (a Sherwood Rebel's mouths: the anchors go with its body below)
    const sh = H.shadows?.();
    try { if (sh) m.meshes.forEach(x => sh.removeShadowCaster(x)); } catch (e) {}
    try { m.extra.forEach(g => g.dispose()); } catch (e) {}
    // the copy's meshes hang straight under the holder (loadModel), not under its root, so the copy's own dispose (root,
    // skeleton, moves) left them behind with a dead skeleton: stretched triangles wherever that player was. They go first;
    // their materials and geometry stay (the downloaded file's, shared with the other copies)
    if (m.inst) for (const x of m.meshes) { if (m.inst.rootNodes.includes(x)) continue; try { if (!x.isDisposed()) x.dispose(false, false); } catch (e) {} }
    try { if (m.inst) m.inst.dispose(); else m.node?.dispose(false, false); } catch (e) {}
    if (m.files) dropFiles(m.files);
  }
  // ---- light copies (crowds) ----
  const lites = new Map(); // rig url -> its light copy's url (null: none)
  function liteUrl(rig) {
    if (!lites.has(rig)) lites.set(rig, (async () => {
      for (let i = 0; i < 6; i++) { // (202: another page asked first and it is being made)
        let r; try { r = await fetch('/api/forge-light?rig=' + encodeURIComponent(rig), { credentials: 'same-origin' }); } catch (e) { return null; }
        if (r.status === 202) { await new Promise(res => setTimeout(res, 3000 + i * 2000)); continue; }
        const j = await r.json().catch(() => null);
        return r.ok && j?.ok && typeof j.url === 'string' && STORE.test(j.url) ? j.url : null;
      }
      return null;
    })());
    return lites.get(rig);
  }
  const liteAble = p => !p.liteFailed && (p.look?.t === 'starter' || (p.look?.t === 'rig' && typeof p.look.url === 'string' && STORE.test(p.look.url)));
  // a player's light copy file: undefined while it is looked up (no download lane needed for that), null when there is none
  const liteSrc = new Map();
  function liteSrcOf(p) {
    if (p.look?.t !== 'rig') return STARTER_LITE;
    const rig = p.look.url;
    if (!liteSrc.has(rig)) { liteSrc.set(rig, undefined); liteUrl(rig).then(u => liteSrc.set(rig, u || null), () => liteSrc.set(rig, null)); }
    return liteSrc.get(rig);
  }
  async function loadLite(p, url) {
    if (p.liteLoading || p.lite || p.model) return;
    p.liteLoading = true;
    const rig = p.look?.t === 'rig', used = [];
    try {
      const c = await container(url);
      const f = files.get(url); if (f) f.lite = true;
      if (!peers.has(p.id) || p.model || !p.wantLite) return; // (not wanted any more: their full model came, or they went)
      useFile(url, used);
      const { inst, meshes, groups } = copyOf(p, c, 'mpPlayer_' + p.id + '_l_', rig);
      p.holder.scaling.setAll(rig ? RIG_SCALE : STARTER_SCALE);
      p.lite = { kind: 'lite', starter: !rig, inst, groups, meshes, extra: [], files: used, shown: true };
      p.anim = ''; p.cur = null; placeTag(p); log('lite', p.id);
    } catch (e) { p.liteFailed = true; dropFiles(used); log('lite failed', p.id, e?.message); }
    finally { p.liteLoading = false; }
  }
  function groupFor(p, a) {
    const g = view(p)?.groups || {};
    if (a === 'swim') a = 'walk';
    if (a === 'sit_up') a = 'stand_to_sit';
    if (/^sit_|^stand_to_sit$/.test(a)) return g[a] || g.idle || null; // (until their pack is here: standing on the chair's spot)
    if (PACK_MOVES.has(a)) return g[a] || (a === 'game_cheer' ? g.jump || g.idle : g.idle) || null; // (until their pack is here)
    return g[a] || (a === 'kick' ? g.flip_kick : a === 'flip_kick' ? g.kick : null)
      || (ONCE.has(a) ? g.flip_kick || g.kick : a === 'run' ? g.walk : a === 'fight_idle' ? g.idle : null) || g.idle || null;
  }
  function playAnim(p, a) {
    if (!view(p)) return;
    if (p.model?.kind === 'kit') { // a kit ape walks / runs by itself from how fast it moves: only its jump and kick are played
      const K = window.SamuraiKit;
      if (/^dance_/.test(a)) { if (!K?.actorBusy?.(p.model.node)) K?.actorAction?.(p.model.node, 'dance'); } // (its own hop, again and again)
      else if (a !== p.anim && ONCE.has(a)) K?.actorAction?.(p.model.node, a === 'jump' || a === 'game_cheer' ? 'jump' : 'kick', 1);
      p.anim = a; return;
    }
    const g = groupFor(p, a), again = a !== p.anim;
    p.anim = a;
    if (!g || (g === p.cur && !(again && (ONCE.has(a) || SIT_ONCE.has(a))))) return;
    try { if (p.cur && p.cur !== g) p.cur.stop(); } catch (e) {}
    p.cur = g;
    if (SIT_ONCE.has(a)) { if (g.isPlaying) g.stop(); if (a === 'sit_up') g.start(false, 1, g.to, g.from); else g.start(false, 1, g.from, g.to); return; } // (held on its last pose)
    g.start(!ONCE.has(a), 1, g.from, g.to);
  }
  function playOnce(p, a, over) { // over: it plays to its end even if they walk on meanwhile (an emote stops when they move)
    if (!view(p)) return;
    const g = groupFor(p, a);
    p.hold = { a, over: !!over, until: performance.now() + (g ? Math.max(.4, (g.to - g.from) / 60) * 1000 : 900) }; p.anim = '';
    playAnim(p, a);
  }

  // ---- every frame (a fault here must never stop the village's frame) ----
  let warned = false;
  function tick(dt) {
    if (!H || !enabled) return;
    try { step(dt); } catch (e) { if (!warned) { warned = true; console.warn('Multiplayer:', e); } }
    try { pfFrame(performance.now()); } catch (e) {}
  }

  // ---- how this page runs (the Admin Hub's dashboard): frames, slow frames (over 50 ms) and freezes (over 1 s) while it
  // is on screen and played (walking, not admin), the ping to the room, dropped connections; a report to the room once a
  // minute. Numbers only (no names, nothing typed); the room adds the village and whether the player is signed in
  const PF_MS = 60000, PF_CAP = 20000;
  const pf = { frames: 0, vis: 0, slow: 0, freeze: 0, last: 0, gaps: [], rtt: [], pingAt: 0, frozeAt: 0, rc: 0, sent: performance.now() };
  const UA = navigator.userAgent || '';
  const DEV = {
    o: /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(UA) ? 'android' : /CrOS/.test(UA) ? 'cros'
      : /Mac OS X|Macintosh/.test(UA) ? 'mac' : /Windows/.test(UA) ? 'win' : /Linux/.test(UA) ? 'linux' : 'other',
    b: /Edg(A|iOS)?\//.test(UA) ? 'edge' : /OPR\/|Opera/.test(UA) ? 'opera' : /Firefox|FxiOS/.test(UA) ? 'firefox' : /CriOS|Chrome\//.test(UA) ? 'chrome' : /Safari/.test(UA) ? 'safari' : 'other'
  };
  function pfFrame(now) {
    if (document.hidden || !H.canSend()) { pf.last = 0; return; } // (a gap that spans hidden or unplayed time is not a frame)
    if (pf.last) {
      const g = now - pf.last;
      pf.frames++; pf.vis += g; if (g > 50) pf.slow++; if (g > 1000) { pf.freeze++; pf.frozeAt = now; }
      if (pf.gaps.length < PF_CAP) pf.gaps.push(g);
    }
    pf.last = now;
    if (now - pf.sent >= PF_MS && pf.vis >= 20000) pfSend(now);
  }
  function pfPong() {
    // (a ping that waited on a frozen page measures the freeze, counted already, not the connection: dropped)
    if (pf.pingAt && !document.hidden && !(pf.frozeAt > pf.pingAt)) { const r = performance.now() - pf.pingAt; if (r < 60000) pf.rtt.push(r); }
    pf.pingAt = 0;
  }
  // (Dec 16) a page leaving or hidden sends what it has: a short visit (closed within the minute, often the laggiest)
  // used to send nothing. The room keeps one report a player every 30 s, so a leave right after a report adds nothing
  function pfLeave() { if (pf.vis >= 5000 && pf.frames) pfSend(performance.now()); }
  function pfSend(now) {
    pf.sent = now;
    if (pf.vis < 5000 || !pf.frames) return; // (hardly on screen since the last one: nothing to say)
    const g = pf.gaps.slice().sort((a, b) => a - b), p95 = g.length ? g[Math.min(g.length - 1, Math.floor(g.length * .95))] : 0;
    const rtt = pf.rtt.length ? pf.rtt.reduce((a, b) => a + b, 0) / pf.rtt.length : null, mem = performance.memory?.usedJSHeapSize;
    const ok = send({ t: 'pf', f: Math.round(pf.frames / (pf.vis / 1000) * 10) / 10, ft: Math.round(p95), sl: pf.slow, fr: pf.freeze, s: Math.round(pf.vis / 1000),
      rtt: rtt == null ? null : Math.round(rtt), rc: pf.rc, d: H.phone?.() ? 'p' : 'd', o: DEV.o, b: DEV.b, l: +H.light || 0, m: mem ? Math.round(mem / 1048576) : null,
      n: peers.size, g: H.inGame?.() ? 1 : 0 });
    if (ok) { pf.frames = 0; pf.vis = 0; pf.slow = 0; pf.freeze = 0; pf.gaps = []; pf.rtt = []; pf.rc = 0; } // (else it goes with the next one)
  }
  function step(dt) {
    const now = performance.now(), me = H.player(), cam = H.scene.activeCamera?.globalPosition;
    if (!ws && !connecting && !closedFor && now >= retryAt && me) { retryAt = now + 2000; connect(); }
    if (ws && ws.readyState === 1 && me && H.canSend()) {
      const ch = !last || Math.hypot(me.x - last.x, me.z - last.z) > .05 || Math.abs(me.y - last.y) > .05 || Math.abs(angle(me.yaw - last.yaw)) > .05 || me.anim !== last.anim || me.interior !== last.interior;
      if (ch) { moving = true; stillSince = now; }
      if (ch && now - lastSent >= SEND_MS) sendState(me, 0, now);
      else if (!ch && moving && now - stillSince > 300) { moving = false; sendState(me, 1, now); }
      else if (now - lastBeat > BEAT_MS) sendState(me, 0, now);
    }
    // the others: eased toward their last state; the nearest few in the same place as their own model
    const k = 1 - Math.exp(-dt * 10), here = me ? me.interior || null : null, list = [], chat = VC(), names = chat?.namesOn?.() !== false;
    for (const p of peers.values()) {
      if (!p.s || !p.pos) { p.holder.setEnabled(false); p.once = null; p.d = null; continue; }
      const same = (p.s[5] || null) === here, hidden = !!chat?.hidePeer?.(p); // (Block, or 'Show other players' off)
      // a player the camera stands inside is not drawn (no view from inside their Rebel)
      const inCam = !!(cam && p.pos && Math.hypot(cam.x - p.pos.x, cam.z - p.pos.z) < 1.3 && cam.y > p.pos.y - .5 && cam.y < p.pos.y + 4.2);
      p.holder.setEnabled(same && !hidden && !inCam);
      // in another place (a room) its model goes too: it is not drawn there, and kept it would add to the nearest few
      if (!same || hidden) { p.once = null; p.nearAt = 0; p.d = same ? p.d : null; if (!same) { disposeModel(p); disposeLite(p); continue; } }
      const tx = p.s[0], ty = p.s[1], tz = p.s[2];
      if (Math.hypot(tx - p.pos.x, tz - p.pos.z) > 10 || Math.abs(ty - p.pos.y) > 6) p.pos.set(tx, ty, tz); // a teleport (a door, a gate jump)
      else { p.pos.x += (tx - p.pos.x) * k; p.pos.y += (ty - p.pos.y) * k; p.pos.z += (tz - p.pos.z) * k; }
      p.yaw += angle(p.s[3] - p.yaw) * k;
      p.holder.position.copyFrom(p.pos); p.holder.rotation.y = p.yaw;
      p.d = me ? Math.hypot(p.pos.x - me.x, p.pos.z - me.z) : 0;
      if (hidden) { disposeModel(p); disposeLite(p); continue; }
      list.push(p);
      if (p.tag) {
        p.tag.visibility = p.d < TAG_R - 10 ? 1 : Math.max(0, (TAG_R - p.d) / 10);
        // the same size on screen past 14 m (far names stay readable), and nearer than the walk camera's 9 m (a player
        // right by the camera gets no tag across the screen); the chat bubble keeps to the tag's size
        const ty = p.pos.y + p.tag.position.y * p.holder.scaling.y, dc = cam ? Math.hypot(cam.x - p.pos.x, cam.y - ty, cam.z - p.pos.z) : p.d; // (to the tag itself)
        p.tag.scaling.setAll((dc < 9 ? Math.max(.12, dc / 9) : Math.min(3, Math.max(1, dc / 14))) / p.holder.scaling.x);
      }
    }
    list.sort((a, b) => a.d - b.d);
    // name tags for the nearest few within TAG_R (a crowd showed a wall of names; a tag shown stays until two more come
    // nearer), and for anyone talking or in your group
    const grp = window.VillageGroup;
    let rank = 0;
    for (const p of list) {
      const near = names && p.d < TAG_R, on = near && (rank < (p.tagOn ? maxTags + 2 : maxTags) || !!p.talk || !!grp?.isMember?.(p.u));
      if (near) rank++;
      p.tagOn = on; if (p.tag) p.tag.setEnabled(on);
    }
    // the nearest few as their own model, at most maxFull: one drawn stays while it is within two places or 4 m of the
    // nearest few (and 8 m past the range), until someone clearly nearer (3 m) needs its place, so players at about the same
    // distance don't swap back and forth (each swap made a new copy, and loaded the file again once it had gone)
    const able = p => p.look?.t !== 'capsule', edge = list.length ? list[Math.min(list.length, maxFull) - 1].d : 0;
    let free = maxFull;
    // (phones: only within 10 m, kept to 18 m whatever their place in the order and for at least 15 s, until someone 4 m
    // nearer needs it: in a walking crowd the order changes all the time, and each change downloaded a full model again)
    const fullIn = H.lite ? 10 : FULL_R, keep = (p, i) => H.lite ? p.d < 18 : p.d < FULL_R + 8 && (i < maxFull + 2 || p.d < edge + 4);
    list.forEach((p, i) => { if (!p.model && !p.loading) return; if (able(p) && keep(p, i)) free--; else if (p.model) disposeModel(p); });
    // the next ones (up to maxLite within LITE_R) as their light copy; one drawn keeps its place until someone 10 m nearer
    // needs it. A player whose full model is on its way shows its light copy meanwhile
    let liteFree = maxLite;
    for (const p of list) {
      p.wantLite = false; if (!p.lite && !p.liteLoading) continue;
      if (liteAble(p) && p.d < LITE_R + 8 && (p.model || liteFree > 0)) { if (!p.model) liteFree--; p.wantLite = true; } else disposeLite(p); // (under a full model: its fallback, no slot)
    }
    // what loads next, a few at a time (phones: one file downloading at once and one new copy a frame). The nearest few
    // first: their light copy (small and quick: no grey stand-in), then their full model (on a phone once they have stood
    // among the nearest few for a moment, so a crowd walking past doesn't start a download for each); then the light
    // copies of the rest, nearest first. A copy of a file already here needs no download
    let starts = perFrame;
    const lane = url => starts > 0 && (!url || files.has(url) || busy < maxLoads);
    const startLite = p => {
      if (p.model || p.lite || p.liteLoading || !liteAble(p) || p.d >= LITE_R) return;
      if (p.loading) { const u = fullUrl(p); if (!u || files.get(u)?.c) return; } // (their full model is a moment away)
      const url = liteSrcOf(p);
      if (url === undefined) return; // (being looked up)
      if (!url) { p.liteFailed = true; return; }
      if (!lane(url)) return;
      if (liteFree <= 0) {
        let far = null; for (const q of list) if (q.wantLite && !q.model) far = q; // (the farthest one with a light copy shown)
        if (!far || far.d < p.d + 10) return;
        far.wantLite = false; disposeLite(far); liteFree++;
      }
      liteFree--; starts--; p.wantLite = true; loadLite(p, url);
    };
    list.forEach((p, i) => {
      if (i >= maxFull || p.d >= fullIn || !able(p)) { p.nearAt = 0; return; }
      if (!p.nearAt) p.nearAt = now;
      if (p.model || p.loading || (held && H.lite) || H.film?.()) return;
      // its light copy first (quick; one still being made holds the full model up only a moment); a kit ape is built here
      const url = fullUrl(p), here = !url || !!files.get(url)?.c, waited = now - p.nearAt;
      if (!here && (waited < fullWait || (liteAble(p) && !p.lite && waited < (H.lite ? 8000 : 3000)) || !lane(url))) { startLite(p); return; }
      if (!lane(url)) return;
      if (free <= 0) {
        let far = null; for (const q of list) if (q.model && q !== p && !(H.lite && now - q.model.at < 15000)) far = q; // (the farthest drawn)
        if (!far || far.d < p.d + (H.lite ? 4 : 3)) return;
        disposeModel(far); free++;
      }
      free--; starts--; loadModel(p);
    });
    for (const p of list) startLite(p);
    if (H.ride) for (const p of list) if (/^ride/.test(p.s?.[4] || '') || H.riding?.(p.id)) { const v = view(p); H.ride(p, v ? v.meshes || (v.node || p.holder).getChildMeshes(false).filter(m => m.isEnabled()) : null); }
    list.forEach(p => {
      const v = view(p);
      if (!v) capsuleOf(p).setEnabled(true); else if (p.capsule) p.capsule.setEnabled(false);
      if (v) {
        if (p.model?.kind === 'rig' && !p.model.pack && (packFor(p, p.s[4]) || (p.once && packFor(p, p.once))) && starts > 0 && busy < maxLoads) { starts--; loadPack(p); } // they emote: their moves
        if (p.once) playOnce(p, p.once, true);
        const a = p.s[4] || 'idle', held = p.hold && now < p.hold.until && (a === 'idle' || (p.hold.over && !ONCE.has(a)));
        playAnim(p, held ? p.hold.a : a);
        if (p.model?.ride) p.model.ride.seatH = H.seat ? H.seat(p.id, p.model.ride, p.holder, /^sit_|^stand_to_sit$/.test(p.anim)) : null; // (a Sherwood Rebel sitting: on a stool that takes its size, or up to a chair)
        if (p.hold && now >= p.hold.until) p.hold = null;
      }
      p.once = null;
    });
    if (now - lastSweep > 2000) { lastSweep = now; sweepFiles(now); }
  }
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const round = v => Math.round(v * 100) / 100;
  function sendState(me, final, now) {
    if (send({ t: 's', p: [round(me.x), round(me.y), round(me.z)], r: Math.round(me.yaw * 1000) / 1000, a: me.anim || 'idle', i: me.interior || null, ...(final ? { f: 1 } : {}) })) { last = { ...me }; lastSent = now; lastBeat = now; }
  }

  function start(host) {
    if (H || !host || !window.BABYLON) return;
    H = host; B = window.BABYLON; maxFull = H.maxFull > 0 ? H.maxFull : H.lite ? 4 : 8; maxLite = H.maxLite >= 0 ? H.maxLite : H.lite ? 40 : 45;
    keepIdle = H.lite ? 1 : 4; keepMs = H.lite ? 20000 : 60000; keepIdleLite = H.lite ? 12 : 24;
    maxLoads = H.lite ? 1 : 4; perFrame = H.lite ? 1 : 3; fullWait = H.lite ? 5000 : 0; maxTags = H.lite ? 8 : 12;
    root = new B.TransformNode('mpPlayersRoot', H.scene); root.metadata = { keepInInteriors: true }; // rooms hide the village, not the players (each is shown in its own place)
    setInterval(() => { if (send('{"t":"ping"}')) pf.pingAt = document.hidden ? 0 : performance.now(); }, PING_MS); // (timers, not frames: a hidden tab draws nothing)
    document.addEventListener('visibilitychange', () => { const me = H.player(); if (document.hidden && me && H.canSend()) sendState(me, 1, performance.now()); if (document.hidden) pfLeave(); });
    addEventListener('pagehide', pfLeave);
    log('start', H.village, localServer || '');
  }
  function emote(name) { return send({ t: 'e', e: String(name || '') }); }
  // for the chat window (village-chat.js): the players here are the live records (n, k, u, label, d (null: another place),
  // holder, tag)
  const chat = {
    send: (ch, x, to) => send({ t: 'c', ch, x: String(x || ''), ...(ch === 'w' ? { to: +to || 0 } : {}) }),
    report: o => send({ t: 'rp', ...(o.i ? { i: +o.i } : { id: +o.id || 0 }), why: o.why || 'other', ...(o.note ? { note: String(o.note).slice(0, 200) } : {}) }),
    groupInvite: (to, g) => send({ t: 'gi', to: +to || 0, g: String(g || '') }), // (the group noted it first: village-groups.js)
    farInvite: (u, g) => !!can?.far && send({ t: 'gx', u: String(u || ''), g: String(g || '') }), // (a player found by name, in another copy or village)
    find: q => !!can?.find && send({ t: 'find', q: String(q || '').slice(0, 60) }), // (signed-in players by name, every village)
    privacy: findable => !!can?.find && send({ t: 'pv', f: findable ? 1 : 0 }), // (let others find me by name, or not)
    can: () => can,
    lookLabel: look => label(look),
    peers: () => [...peers.values()],
    peer: id => peers.get(+id) || null
  };
  // for the voices (village-voice.js): the room socket carries their offers and answers
  const voiceLink = { send: o => send(o), open: () => !!ws && ws.readyState === 1 && voiceOn, get on() { return voiceOn; }, you: () => you };
  // the players in the same place within r metres (the badges' players met: village.html badgeStat)
  const near = r => [...peers.values()].filter(p => p.d != null && p.d <= r && p.holder?.isEnabled?.());
  window.VillageMP = { start, tick, reconnect, emote, peers, chat, voice: voiceLink, speaking, near, ticket: (o) => (H && enabled ? ticket(o) : Promise.resolve(null)), joinCopy, hold: (on) => { held = !!on; },
    get perf() { return { ...pf, gaps: pf.gaps.length, rtt: pf.rtt.slice(), dev: { ...DEV, d: H?.phone?.() ? 'p' : 'd' } }; }, pfSend: () => pfSend(performance.now()),
    get state() { const v = [...peers.values()]; return { enabled, open: !!ws && ws.readyState === 1, you, room, peers: peers.size, closedFor, files: files.size, full: v.filter(p => p.model).length, lite: v.filter(p => p.lite).length, tags: v.filter(p => p.tagOn).length, busy, peakBusy }; }, stop() { enabled = false; const s = ws; ws = null; try { s?.close(1000); } catch (e) {} dropAll(); sweepFiles(Infinity); tell('closed'); } };
})();
