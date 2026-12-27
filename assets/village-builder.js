// The Village Builder's panel (Dec 26, Miguel: building without Claude). Loaded when admin mode is first switched on.
// Six tabs (Build, People, Quests, Rooms, Light and sound, Save) hold the panel's old sections: they are moved, not
// changed, so every tool keeps its ids and handlers. New here: one piece list with pictures that opens on the village
// you are in (assets/builder-pieces.js), one search over pieces, villagers and tools, the villagers' lines in one list,
// the quests' words, and the older saves of this village.
(function () {
  const VB = window.VillageBuilder = {}, $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const k in props) { if (k === 'class') n.className = props[k]; else if (k.startsWith('on')) n[k] = props[k]; else if (k in n) n[k] = props[k]; else n.setAttribute(k, props[k]); } n.append(...kids.filter((x) => x != null)); return n; };
  const TABS = [['build', 'Build'], ['people', 'People'], ['quests', 'Quests'], ['rooms', 'Rooms'], ['light', 'Light & sound'], ['save', 'Save']];
  const HOME = {   // where each old section went (by its title)
    'uploaded assets': 'build', 'walk surface / collision builder': 'build', 'terrain tools': 'build', 'terrain stamps': 'build',
    'npcs': 'people', 'village life': 'people',
    'quest builder v1': 'quests', 'quest targets / markers': 'quests', 'quest spots': 'quests', 'chests': 'quests', 'interaction zones': 'quests', 'collectibles': 'quests', 'badge builder': 'quests',
    'interiors': 'rooms', 'doors': 'rooms', 'interior assets': 'rooms', 'interior hotspots / interior links': 'rooms', 'interior video screens': 'rooms', 'interior nft frames': 'rooms',
    'light director': 'light', 'weather': 'light', 'audio': 'light',
    'backup / restore': 'save', 'layers': 'save', 'performance': 'save', 'admin session': 'save' };
  const RENAME = { 'npcs': 'Villagers to add', 'village life': 'The small ant', 'walk surface / collision builder': 'Walls and floors you can’t see', 'terrain tools': 'Shape the ground', 'terrain stamps': 'Paint on the ground', 'quest builder v1': 'Quest builder', 'quest targets / markers': 'Quest markers', 'interior hotspots / interior links': 'Links and things to read', 'interior video screens': 'Video screens', 'interior nft frames': 'Pictures on walls', 'interior assets': 'Things in a room', 'light director': 'Try a time of day', 'backup / restore': 'Backup files and starting over', 'admin session': 'Leave the builder' };
  const CLOSED = new Set(['walk surface / collision builder', 'terrain tools', 'terrain stamps', 'village life', 'quest builder v1', 'quest targets / markers', 'quest spots', 'interaction zones', 'collectibles', 'badge builder', 'interior assets', 'interior video screens', 'interior nft frames', 'layers', 'performance', 'backup / restore']);
  const CSS = `#assetPanel .vb-tabs{display:grid;grid-template-columns:repeat(6,auto);gap:4px;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0}
#assetPanel .vb-tabs button{font:600 12px Inter,system-ui,sans-serif;padding:8px 4px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#b9c4d6;cursor:pointer;white-space:nowrap}
#assetPanel .vb-tabs button[aria-selected=true]{background:#e8c56a;color:#101522;border-color:#e8c56a}
#assetPanel .vb-pane{display:none}#assetPanel .vb-pane.on{display:block}
#assetPanel .vb-pane>.ap-section,#assetPanel .vb-head{font:600 12px Inter,system-ui,sans-serif;letter-spacing:.3px;text-transform:none;color:#e8c56a;padding:11px 12px 6px}
#assetPanel .vb-pane>.ap-section{border-top:1px solid rgba(255,255,255,.06)}
#assetPanel .vb-row{display:flex;gap:6px;padding:0 10px 8px;align-items:center;flex-wrap:wrap}
#assetPanel .vb-row select,#assetPanel .vb-in,#assetPanel .vb-ta{font:13px Inter,system-ui,sans-serif;background:#141b2e;color:#f1e7cb;border:1px solid rgba(94,207,202,.4);border-radius:6px;padding:8px;box-sizing:border-box}
#assetPanel .vb-row select{flex:1;min-width:0}#assetPanel .vb-in,#assetPanel .vb-ta{width:100%;margin:3px 0 8px}#assetPanel .vb-ta{resize:vertical;line-height:1.4}
#assetPanel .vb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;padding:0 10px 10px}
#assetPanel .vb-card{padding:0 0 7px;border-radius:8px;overflow:hidden;background:#1b2233;border:1px solid rgba(255,255,255,.09);cursor:pointer;text-align:center;color:#dfe6f2;font:12px/1.25 Inter,system-ui,sans-serif}
#assetPanel .vb-card:hover,#assetPanel .vb-card:focus-visible{border-color:#e8c56a;outline:none}#assetPanel .vb-card.on{border-color:#5ecfca;box-shadow:0 0 0 2px rgba(94,207,202,.45)}
#assetPanel .vb-card img,#assetPanel .vb-card i{display:block;width:100%;aspect-ratio:1;object-fit:cover;margin-bottom:5px}#assetPanel .vb-card i{font-size:34px;font-style:normal;display:grid;place-items:center}
#assetPanel .vb-card small{display:block;color:#8f9bb0;font-size:11px}
#assetPanel .vb-btn{font:600 12px Inter,system-ui,sans-serif;padding:8px 11px;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);color:#e6ebf4;cursor:pointer}
#assetPanel .vb-btn:hover{border-color:#e8c56a}#assetPanel .vb-btn.main{background:#e8c56a;color:#101522;border-color:#e8c56a}#assetPanel .vb-btn.bad{color:#ff9b9b;border-color:rgba(255,120,120,.45)}#assetPanel .vb-btn:disabled{opacity:.45;cursor:default}
#assetPanel .vb-note{font:12px/1.45 Inter,system-ui,sans-serif;color:#9fabc0;padding:0 12px 9px;margin:0}
#assetPanel .vb-item{margin:0 10px 8px;padding:10px;border:1px solid rgba(255,255,255,.09);border-radius:8px;background:rgba(255,255,255,.025);font:12px/1.4 Inter,system-ui,sans-serif;color:#dfe6f2}
#assetPanel .vb-item b{color:#e8c56a;font-weight:600}#assetPanel .vb-item .vb-row{padding:0}#assetPanel .vb-item label{display:block;color:#9fabc0;font-size:12px}
#vbSel{border-bottom:1px solid rgba(94,207,202,.35);background:rgba(94,207,202,.07);padding:9px 0 1px;flex-shrink:0;display:none}#vbSel.on{display:block}#vbSel strong{font:600 13px Inter,system-ui,sans-serif;color:#9ff0ea;padding:0 12px 7px;display:block}
#vbMore{max-height:42vh;overflow:auto}#assetPanel .ap-search{font:13px Inter,system-ui,sans-serif!important;letter-spacing:0!important}
#assetPanel .vb-pane .ctrl-btn,#assetPanel .vb-pane .manual-piece-btn,#vbMore .ctrl-btn,#vbMore .manual-piece-btn{font:500 12px/1.3 Inter,system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important;color:#e6ebf4;padding:8px 6px!important;min-height:34px}
#assetPanel .vb-pane .ctrl-btn.danger{color:#ff9b9b}#assetPanel .vb-pane .admin-note,#vbMore .admin-note,#assetPanel .vb-pane .ap-name{font:12px/1.45 Inter,system-ui,sans-serif!important;letter-spacing:0!important;color:#9fabc0!important}
#assetPanel .vb-pane label,#assetPanel .vb-pane .admin-field,#vbMore label,#vbMore .tool-group-label,#assetPanel .vb-pane .tool-group-label{font:12px/1.4 Inter,system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important;color:#b9c4d6!important}
#assetPanel .vb-pane input:not([type=range]):not([type=color]):not([type=checkbox]):not(.vb-in),#assetPanel .vb-pane select,#assetPanel .vb-pane textarea:not(.vb-ta),#vbMore input:not([type=range]):not([type=color]):not([type=checkbox]),#vbMore textarea{font:13px Inter,system-ui,sans-serif!important;letter-spacing:0!important}
#assetPanel .vb-pane .ap-section::after{font-size:15px;color:#e8c56a}
#selectedBadge{display:none!important}
@media(max-width:900px){#assetPanel .vb-tabs{grid-template-columns:repeat(3,1fr)}}`;
  let H = null, tab = 'build', group = null, panes = {}, sections = [], results = null, old = null, busy = false;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('rebelAntsBuilder:' + k); localStorage.setItem('rebelAntsBuilder:' + k, v); } catch (e) { return null; } };
  const PIECES = () => window.BUILDER_PIECES || [];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9& ]+/g, ' ').trim();

  function show(id, quiet) {
    tab = id; if (!quiet) store('tab', id); results.style.display = 'none';
    for (const [k] of TABS) { panes[k].classList.toggle('on', k === id); $('vbTab_' + k).setAttribute('aria-selected', String(k === id)); }
    if (id === 'people') lines(); if (id === 'save' && !old) olderSaves();
  }
  // ---- pieces
  function card([type, name, icon], g) {
    const c = el('button', { type: 'button', class: 'vb-card', title: `Place ${name}` });
    c.append(icon ? el('i', { textContent: icon }) : el('img', { loading: 'lazy', alt: '', src: `/assets/builder/${type}.webp`, width: 176, height: 176 }), name);
    if (g) c.append(el('small', { textContent: g }));
    c.onclick = () => { H.place(type); document.querySelectorAll('.vb-card.on').forEach((x) => x.classList.remove('on')); c.classList.add('on'); $('vbHint').textContent = `Now click in the village where the ${name} should go. Esc cancels.`; };
    return c;
  }
  function pieces(g) {
    group = g; $('vbGroup').value = g; const G = PIECES().find((x) => x[0] === g) || PIECES()[0];
    $('vbGrid').replaceChildren(...G[2].map((p) => card(p))); $('vbHint').textContent = `${G[2].length} pieces. Pick one, then click in the village where it should go.`;
  }
  // ---- search: pieces of every village, villagers to add, and the tools
  function search(q) {
    q = norm(q); if (!q) { show(tab, true); return; }
    const words = q.split(/\s+/), hit = (t) => { t = norm(t); return words.every((w) => t.includes(w)); }; const out = [];
    const P = PIECES().flatMap(([g, gn, list]) => list.filter(([t, n]) => hit(`${n} ${t} ${gn}`)).map((p) => [p, gn, g]));
    P.sort((a, b) => (b[2] === H.village) - (a[2] === H.village));
    if (P.length) out.push(el('div', { class: 'vb-head', textContent: `Pieces (${P.length})` }), el('div', { class: 'vb-grid' }, ...P.slice(0, 60).map(([p, gn]) => card(p, gn))));
    const V = [...document.querySelectorAll('#assetPanel .vb-pane .ap-card')].filter((c) => hit(c.textContent));
    if (V.length) out.push(el('div', { class: 'vb-head', textContent: `To add (${V.length})` }), el('div', { class: 'vb-row' }, ...V.slice(0, 40).map((c) => el('button', { type: 'button', class: 'vb-btn', textContent: (c.querySelector('.ap-name') || c).textContent.trim(), onclick: () => c.click() }))));
    const T = sections.filter((s) => hit(`${s.name} ${s.title}`) || [...(s.body?.querySelectorAll?.('button,label,option') || [])].some((b) => hit(b.textContent)));
    if (T.length) out.push(el('div', { class: 'vb-head', textContent: `Tools (${T.length})` }), el('div', { class: 'vb-row' }, ...T.map((s) => el('button', { type: 'button', class: 'vb-btn', textContent: `${s.name} · ${TABS.find((t) => t[0] === s.tab)[1]}`, onclick: () => open(s) }))));
    const N = H.npcs().filter((n) => hit(n.name));
    if (N.length) out.push(el('div', { class: 'vb-head', textContent: `People here (${N.length})` }), el('div', { class: 'vb-row' }, ...N.map((n) => el('button', { type: 'button', class: 'vb-btn', textContent: `${n.name}: show`, onclick: () => H.focus(n.node) }))));
    if (!out.length) out.push(el('p', { class: 'vb-note', textContent: `Nothing called “${q}”. Try one word, like bridge, lantern or chest.` }));
    for (const k in panes) { panes[k].classList.remove('on'); $('vbTab_' + k).setAttribute('aria-selected', 'false'); } results.replaceChildren(...out); results.style.display = 'block';
  }
  function open(s) { $('adminSearchInput').value = ''; show(s.tab); if (s.head.classList.contains('collapsed')) s.head.click(); s.head.scrollIntoView({ block: 'start' }); }
  // ---- what the villagers say, in one list
  function lines() {
    const box = $('vbLines'), L = H.npcs();
    if (box.contains(document.activeElement)) return;
    box.replaceChildren(...(L.length ? L.map((n) => {
      const ta = el('textarea', { class: 'vb-ta', rows: 3, value: n.words, placeholder: 'What they say (a new line = the next thing they say)', 'aria-label': 'What ' + n.name + ' says' }), nm = el('input', { class: 'vb-in', value: n.name, 'aria-label': 'Name' });
      const b = el('button', { type: 'button', class: 'vb-btn main', textContent: 'Keep', disabled: true, onclick: () => { H.words(n.node, nm.value.trim() || n.name, ta.value.trim()); b.disabled = true; b.textContent = 'Kept'; } });
      ta.oninput = nm.oninput = () => { b.disabled = false; b.textContent = 'Keep'; };
      return el('div', { class: 'vb-item' }, nm, ta, el('div', { class: 'vb-row' }, b, el('button', { type: 'button', class: 'vb-btn', textContent: 'Show me', onclick: () => H.focus(n.node) })));
    }) : [el('p', { class: 'vb-note', textContent: 'Nobody lives here yet.' })]));
  }
  // ---- the quests' words
  function quest(id) {
    const q = H.quest(id), box = $('vbQuest'); if (!q) { box.replaceChildren(); return; }
    const f = []; const field = (label, value, set, rows) => { const i = el(rows ? 'textarea' : 'input', { class: rows ? 'vb-ta' : 'vb-in', value: value || '', ...(rows ? { rows } : {}) }); f.push([i, value || '', set]); return el('label', {}, label, i); };
    const W = { steps: {} };
    const kids = [field('Name', q.title, (v) => { W.title = v; }), field('What it is about', q.description, (v) => { W.description = v; }, 2)];
    if (q.offer) kids.push(field('What the giver says first (a new line = the next thing they say)', q.offer.join('\n'), (v) => { W.offer = v.split('\n').map((x) => x.trim()).filter(Boolean); }, 4));
    q.steps.forEach((s, i) => { const o = (k, v) => { (W.steps[s.id] ||= {})[k] = v; };
      kids.push(el('b', { textContent: `Step ${i + 1}` }), field('What the player reads', s.objective, (v) => o('objective', v), 2));
      if (s.say) kids.push(field('What they say (a new line = the next thing they say)', s.say.join('\n'), (v) => o('say', v.split('\n').map((x) => x.trim()).filter(Boolean)), Math.min(6, s.say.length + 1))); });
    const msg = el('p', { class: 'vb-note' }), b = el('button', { type: 'button', class: 'vb-btn main', textContent: 'Save these words', onclick: async () => {
      W.steps = {}; delete W.title; delete W.description; delete W.offer; let n = 0;
      for (const [i, was, set] of f) if (i.value.trim() !== was.trim()) { if (!i.value.trim()) { msg.textContent = 'A line is empty. Write something there, or put it back.'; i.focus(); return; } set(i.value.trim()); n++; }
      if (!n) { msg.textContent = 'Nothing changed yet.'; return; }
      b.disabled = true; msg.textContent = 'Saving…';
      try { const r = await fetch('/api/quest-words', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, words: W }) }), d = await r.json().catch(() => ({})); if (!r.ok || !d.ok) throw new Error(d.error || 'It did not save (' + r.status + ')');
        H.questWords({ [id]: W }); f.forEach((x) => { x[1] = x[0].value; }); msg.textContent = 'Saved to dev. Players get it after Go live in the Admin Hub.'; } catch (e) { msg.textContent = e.message; }
      b.disabled = false; } });
    box.replaceChildren(el('div', { class: 'vb-item' }, ...kids, el('div', { class: 'vb-row' }, b), msg));
  }
  function questList() { const v = norm($('vbQFind').value), L = H.quests().filter((q) => !v || norm(`${q.title} ${q.id} ${q.kind}`).includes(v)); const s = $('vbQPick'), was = s.value; s.replaceChildren(el('option', { value: '', textContent: `Pick a quest (${L.length})` }), ...L.map((q) => el('option', { value: q.id, textContent: `${q.title} · ${q.kind}` }))); if (L.some((q) => q.id === was)) s.value = was; }
  // ---- older saves of this village
  const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  async function olderSaves() {
    const box = $('vbOld'); box.replaceChildren(el('p', { class: 'vb-note', textContent: 'Looking…' }));
    try {
      const r = await fetch(`/api/world-layout?village=${encodeURIComponent(H.village)}&history=1`, { credentials: 'same-origin', cache: 'no-store' }), d = await r.json().catch(() => ({})); if (!r.ok || !d.ok) throw new Error(d.error || 'The older saves did not load');
      old = d.saves; box.replaceChildren(...(old.length ? old.map((v, i) => { const mine = /^save: world layout/.exec(v.title), n = /\((\d+) objects\)/.exec(v.title);
        const b = el('button', { type: 'button', class: 'vb-btn', textContent: i ? 'Look at it' : 'Newest', disabled: !i, onclick: () => bring(v, b) });
        return el('div', { class: 'vb-item' }, el('b', { textContent: when(v.at) }), el('div', { textContent: mine ? `Saved here in the builder${n ? ` · ${n[1]} pieces` : ''}` : `Update: ${v.title}` }), el('div', { class: 'vb-row' }, b)); }) : [el('p', { class: 'vb-note', textContent: 'No older saves.' })]));
    } catch (e) { old = null; box.replaceChildren(el('p', { class: 'vb-note', textContent: e.message }), el('div', { class: 'vb-row' }, el('button', { type: 'button', class: 'vb-btn', textContent: 'Try again', onclick: olderSaves }))); }
  }
  async function bring(v, b) {
    if (busy) return; if (H.dirty() && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'You have changes not saved. Press again to drop them'; return; }
    busy = true; b.disabled = true; b.textContent = 'Loading…';
    try { const r = await fetch(`/api/world-layout?village=${encodeURIComponent(H.village)}&at=${v.sha}`, { credentials: 'same-origin', cache: 'no-store' }), d = await r.json().catch(() => ({})); if (!r.ok || !d.ok || !d.layout?.length) throw new Error(d.error || 'That save did not load');
      await H.bring(d.layout); $('vbOldNote').textContent = `You are looking at the save from ${when(v.at)}. Nothing is saved yet: press Hard Save to keep it, or reload the page to go back to the newest.`; b.textContent = 'Shown now'; } catch (e) { b.disabled = false; b.textContent = 'Look at it'; $('vbOldNote').textContent = e.message; }
    busy = false;
  }
  // ---- what is selected
  let last = null;
  function selected() {
    const s = H.adminOn() ? H.selected() : null; if (s?.id === last) return; last = s?.id; $('vbSel').classList.toggle('on', !!s); if (!s) { $('vbMore').hidden = true; return; } $('vbSelName').textContent = s.name;
  }
  VB.init = (host) => {
    if (H) return; H = host; document.head.append(el('style', { textContent: CSS }));
    const panel = $('assetPanel'), scroll = panel.querySelector('.ap-scroll'), wrap = panel.querySelector('.ap-search-wrap'), foot = panel.querySelector('.ap-footer');
    panel.querySelector('.ap-header span').textContent = 'Village Builder · ' + H.villageName;
    const tabs = el('div', { class: 'vb-tabs', role: 'tablist', 'aria-label': 'Village Builder' }, ...TABS.map(([k, n]) => el('button', { type: 'button', id: 'vbTab_' + k, role: 'tab', textContent: n, onclick: () => { $('adminSearchInput').value = ''; show(k); } })));
    for (const [k] of TABS) panes[k] = el('div', { class: 'vb-pane', role: 'tabpanel', 'aria-labelledby': 'vbTab_' + k });
    results = el('div'); results.style.display = 'none';
    // the selected thing: its name, the five tools used most, the rest behind More
    const more = el('div', { id: 'vbMore', hidden: true }), act = (t, f, c = '') => el('button', { type: 'button', class: 'vb-btn ' + c, textContent: t, onclick: f });
    const sel = el('div', { id: 'vbSel' }, el('strong', { id: 'vbSelName' }), el('div', { class: 'vb-row' }, act('Move', () => window.setGizmoMode('move')), act('Turn', () => window.setGizmoMode('rotate')), act('Size', () => window.setGizmoMode('scale')), act('Copy', () => window.duplicateSelectedFence()), act('Delete', () => window.deleteSelectedFence(), 'bad'), act('Let go', () => window.deselectAdminSelection()), act('More', () => { more.hidden = !more.hidden; })), more);
    // the old sections, each with what follows it, into their tabs
    let cur = null; const into = new Map();
    for (const n of [...scroll.children]) {
      if (n.classList.contains('ap-section')) { const t = norm(n.textContent) === 'uploaded assets' ? 'uploaded assets' : n.textContent.trim().toLowerCase(); cur = t; if (HOME[t]) { sections.push({ title: t, name: RENAME[t] || n.textContent.trim(), head: n, body: n.nextElementSibling, tab: HOME[t] }); } }
      if (n.classList.contains('ap-divider')) { cur = null; n.remove(); continue; }
      if (cur === 'selected tools' || /^(sign|toro|lantern|ambientGlow)EditorPanel$/.test(n.id)) { more.append(n); continue; }
      if (n.querySelector?.('#worklightBtn')) { into.set(n, 'light'); continue; }
      into.set(n, HOME[cur] || 'save');
    }
    more.querySelector('.ap-section')?.remove(); more.querySelector('.admin-section-body')?.classList.remove('collapsed');
    // Build
    const pick = el('select', { id: 'vbGroup', 'aria-label': 'Whose pieces', onchange: (e) => pieces(e.target.value) }, ...PIECES().map(([g, n, l]) => el('option', { value: g, textContent: `${n} (${l.length})${g === H.village ? ' · you are here' : ''}` })));
    panes.build.append(el('div', { class: 'vb-head', textContent: 'Pieces to place' }), el('div', { class: 'vb-row' }, pick), el('p', { class: 'vb-note', id: 'vbHint', 'aria-live': 'polite' }), el('div', { class: 'vb-grid', id: 'vbGrid' }));
    panes.people.append(el('div', { class: 'vb-head', textContent: 'What the villagers say' }), el('p', { class: 'vb-note', textContent: 'Everyone who lives here. Change a name or the words, press Keep, then Hard Save. While someone has a part in a quest, they say the quest’s words (Quests tab).' }), el('div', { id: 'vbLines' }));
    panes.quests.append(el('div', { class: 'vb-head', textContent: 'Change a quest’s words' }), el('div', { class: 'vb-row' }, el('input', { id: 'vbQFind', class: 'vb-in', placeholder: 'Find a quest', 'aria-label': 'Find a quest', oninput: questList }), el('select', { id: 'vbQPick', 'aria-label': 'Quest', onchange: (e) => quest(e.target.value) })), el('div', { id: 'vbQuest' }));
    panes.save.append(el('div', { class: 'vb-head', textContent: 'Older saves of this village' }), el('p', { class: 'vb-note', id: 'vbOldNote', 'aria-live': 'polite', textContent: 'Look at an older save first. Nothing changes for anyone until you press Hard Save.' }), el('div', { id: 'vbOld' }));
    for (const [n, t] of into) panes[t].append(n);
    { const w = sections.find((s) => s.title === 'weather'); if (w) panes.light.prepend(w.head, w.body); const u = sections.find((s) => s.title === 'admin session'); if (u) panes.save.append(u.head, u.body); }
    { const up = wrap.querySelector('.upload'); if (up) { up.textContent = 'Add your own 3D file (GLB)'; up.className = 'vb-btn'; up.style.cssText = 'width:auto;margin:0'; panes.build.append(el('div', { class: 'vb-row' }, up)); } }
    const local = el('div', { class: 'vb-row' }), keep = [...foot.querySelectorAll('button')].filter((b) => /Cache|Load Layout/.test(b.textContent)); keep.forEach((b) => { b.className = 'vb-btn'; local.append(b); });
    const LN = { 'Cache Layout Locally': 'Keep a copy in this browser', 'Restore Local Cache': 'Bring that copy back', 'Clear Local Cache': 'Throw that copy away', 'Load Layout (L)': 'Load the newest save (L)' }; keep.forEach((b) => { b.textContent = LN[b.textContent.trim()] || b.textContent; });
    panes.save.append(el('div', { class: 'vb-head', textContent: 'This browser’s copy' }), local);
    foot.style.gridTemplateColumns = 'auto auto auto 1fr'; foot.insertBefore(el('button', { type: 'button', textContent: 'Daylight (W)', title: 'Light up the village while you build. Players don’t see it.', onclick: () => window.toggleWorklight() }), foot.querySelector('.primary')); foot.insertBefore(el('button', { type: 'button', textContent: 'Undo', onclick: () => window.undoEditorAction() }), foot.querySelector('.primary')); foot.insertBefore(el('button', { type: 'button', textContent: 'Redo', onclick: () => window.redoEditorAction() }), foot.querySelector('.primary'));
    foot.querySelectorAll('button').forEach((b) => { b.style.cssText = 'font:600 13px Inter,system-ui,sans-serif;letter-spacing:0;padding:10px;color:#e6ebf4'; }); const P = foot.querySelector('.primary'); P.textContent = 'Hard Save (P)'; P.style.background = '#e8c56a'; P.style.color = '#101522';
    for (const s of sections) { for (const c of s.head.childNodes) if (c.nodeType === 3) c.textContent = s.name; if (CLOSED.has(s.title) && !s.head.classList.contains('collapsed')) s.head.click(); }
    scroll.append(results, ...TABS.map(([k]) => panes[k])); wrap.after(tabs, sel);
    const S = $('adminSearchInput'); S.placeholder = 'Find a piece, a villager or a tool'; S.oninput = null; S.removeAttribute('oninput'); S.addEventListener('input', () => search(S.value));
    pieces(PIECES().some((x) => x[0] === H.village) ? H.village : PIECES()[0][0]); questList(); show(TABS.some((t) => t[0] === store('tab')) ? store('tab') : 'build', true);
    setInterval(selected, 250);
  };
  VB.forgetSaves = () => { old = null; if (tab === 'save') olderSaves(); };
  VB._test = { show, search, pieces, state: () => ({ tab, group, sections: sections.map((s) => [s.title, s.tab]) }) };
})();
