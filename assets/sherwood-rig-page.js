'use strict';
/* The Sherwood Forge: rigging from the page (Jan 1, 2027). A sculpt goes in, the machine finds its joints, Miguel moves the dots that are off
   and puts the box on the mouth, then the whole rig runs on a cloud machine of its own (api/sherwood-rig.mjs). Loaded after the page's own script. */
const RIG = { s: null, at: 0, t: 0, pane: null, seen: {} };
const rigJob = (id) => RIG.s?.jobs?.find((j) => j.id === id);
const mins = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? 'under a minute' : `${m} min`; };
const rigBusy = () => !!RIG.s && (RIG.s.worker.setup?.status === 'running' || RIG.s.jobs.some((j) => j.status === 'running'));
async function rigLoad() {
  clearTimeout(RIG.t);
  try {
    RIG.s = await api('/api/sherwood-rig'); let got = [];
    for (const j of RIG.s.jobs) { const k = `${j.id}:${j.at}`, was = RIG.seen[k]; if (was === 'running' && j.status !== 'running') got.push(j); RIG.seen[k] = j.status; }
    if (got.some((j) => j.status === 'done')) await rigFresh(got.filter((j) => j.status === 'done').map((j) => j.id));
    for (const j of got) { if (j.status === 'done') toast(`#${j.id} is rigged`, 6000); else if (j.status === 'failed') toast(`#${j.id}: ${j.error}`, 9000); if (RIG.pane?.id === j.id && j.status === 'found') paneFound(j.found); }
  } catch (e) { if (RIG.s) console.warn('rigging', e.message); else $('#rigBox').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  rigPaint(); if (RIG.s) RIG.t = setTimeout(rigLoad, rigBusy() ? 9000 : 90000);
}
async function rigFresh(ids) {   // the new rigs and their checks, without touching what is being worked on
  const l = (await api('/api/sherwood-forge')).records; for (const id of ids) { const r = l.find((x) => x.id === id), n = npc(id); if (!r) continue; if (n) Object.assign(n, r); else chars.push(r); await oldNotesDone(id); } renderList(); if (ids.includes(selId)) showChar(selId, true);
}
function rigPaint() {
  const s = RIG.s; if (!s) return; const w = s.worker, u = w.setup, run = s.jobs.filter((j) => j.status === 'running'), newer = s.kit && w.ready && s.kit.sha !== w.kit;
  const ready = chars.filter((c) => c.files?.sculpt && c.build?.ok && !c.files?.rig && rigJob(c.id)?.status !== 'running');
  const line = (j) => `<div class="row" style="margin-top:6px"><b>#${j.id}</b><span class="state" style="flex:1">${esc(j.mode === 'find' ? 'Looking for the joints' : j.progress || 'starting')} · ${mins(Date.now() - j.at)}</span><button onclick="rigStop('${j.id}')">Stop</button></div>`;
  const bad = s.jobs.filter((j) => j.status === 'failed').map((j) => `<div class="row" style="margin-top:6px"><b>#${j.id}</b><span class="err" style="flex:1">${esc(j.error || 'It stopped')}</span><button onclick="rigClear('${j.id}')">OK</button></div>`).join('');
  $('#rigBox').innerHTML = (u?.status === 'running' ? `<div class="state"><b style="color:var(--amber)">The rigging machine is being built</b> · ${mins(Date.now() - u.at)} of about 5<br>${esc((u.log || '').split('\n').filter((x) => x.startsWith('==')).pop() || '')}</div>`
    : w.ready ? `<div class="state"><span class="ok">✓ Ready</span> · built ${esc(when(w.builtAt))}${newer ? ' · <b class="warn">a newer kit is here</b>' : ''}</div>` : `<div class="state">${s.kit ? 'The kit is here. Build the machine once, then every character can be rigged.' : 'Drop the rigging kit (sherwood-rig-kit.tgz) above first.'}</div>`)
    + (u?.status === 'failed' ? `<div class="err">The machine was not built: ${esc(u.error)}</div>` : '')
    + (s.kit && u?.status !== 'running' && (!w.ready || newer) ? `<div class="row" style="margin-top:6px"><button class="gold grow" onclick="rigSetup()">${w.ready ? 'Build the machine again' : 'Build the rigging machine'}</button></div>` : '')
    + (run.length ? run.map(line).join('') : '') + bad
    + (w.ready && ready.length ? `<div class="row" style="margin-top:6px"><button class="gold grow" onclick="rigMany()">Rig ${ready.length === 1 ? '#' + ready[0].id : `${Math.min(ready.length, s.atOnce)} of the ${ready.length} set up`}</button></div>` : '')
    + (w.ready ? `<div class="state" style="margin-top:6px">${run.length} running, ${s.atOnce} at once · ${s.today} of ${s.perDay} today. You can close this page: they go on.</div>` : '');
  document.querySelectorAll('[data-chip]').forEach((e) => { const c = npc(e.dataset.chip); if (c) e.textContent = chipText(c); });
  paintPaneFoot();
}
async function rigDo(body, say) { try { const r = await api('/api/sherwood-rig', body), bad = (r.started || []).filter((x) => x.error); if (bad.length) toast(bad.map((x) => `#${x.id}: ${x.error}`).join(' · '), 8000); else if (say) toast(say, 5000); await rigLoad(); return !bad.length; } catch (e) { toast(e.message, 8000); return false; } }
const rigSetup = () => rigDo({ op: 'setup' }, 'Building: about five minutes');
const rigStop = async (id) => { if (await askFor(`Stop #${id}?`, 'Its machine is switched off and what it has done so far is lost.', null, 'Stop')) rigDo({ op: 'stop', id }); };
const rigClear = (id) => rigDo({ op: 'clear', id });
async function rigMany() {
  const l = chars.filter((c) => c.files?.sculpt && c.build?.ok && !c.files?.rig && rigJob(c.id)?.status !== 'running').sort((a, b) => (b.paid ? 1 : 0) - (a.paid ? 1 : 0) || a.id.localeCompare(b.id)).slice(0, RIG.s.atOnce - RIG.s.jobs.filter((j) => j.status === 'running').length);
  if (!l.length) return toast('All the places are taken'); if (await askFor(`Rig ${l.map((c) => '#' + c.id).join(' ')}?`, `About an hour, all at the same time. ${RIG_COST}`, null, 'Rig')) rigDo({ op: 'rig', ids: l.map((c) => c.id) }, 'Started');
}
const RIG_COST = 'Each one costs a little cloud time (well under a dollar).';

/* ---------- the dots ---------- */
// in the sculpt's own frame: 1.8 tall, feet at 0, in the middle; x to the right of the picture (the character's left)
const LIMB = { Arm: 'Shoulder', ForeArm: 'Elbow', Hand: 'Wrist', UpLeg: 'Hip', Leg: 'Knee', Foot: 'Ankle' }, MIDD = { Head: 'Head', Neck: 'Neck', Hips: 'Hips' };
const WHERE = { all: [0, .83, 2.16], head: [0, 1.3, .95], arms: [0, .85, .95], armR: [.33, .85, .5], armL: [-.33, .85, .5], legs: [0, .35, .8], mouth: null };
function rigOpen(id) {
  const n = npc(id); if (!n?.files?.sculpt) return toast('Drop its sculpt in first: a GLB without moves, named with its number'); rigClose();
  const d = document.createElement('div'); d.id = 'rigPane'; d.innerHTML = `<div class="rpHead"><b>Set up #${id}</b><span class="state">Drag a dot to where the joint really is. Left and right move together.</span><button onclick="rigClose()" aria-label="Close">✕</button></div>
    <div class="rpView"><canvas></canvas><svg></svg><div class="rpMsg">Loading the sculpt...</div><div class="rpBar"><span class="seg">${[['all', 'Whole'], ['head', 'Head'], ['arms', 'Both arms'], ['armL', 'One arm'], ['armR', 'Other arm'], ['legs', 'Legs'], ['mouth', 'Mouth']].map(([k, l]) => `<button data-w="${k}" onclick="paneGo('${k}')">${l}</button>`).join('')}</span><span class="seg"><button data-side="0" class="on" onclick="paneTurn(0)">Front</button><button data-side="1" onclick="paneTurn(1)">From the side</button></span><span class="seg"><button data-xr onclick="xrToggle()" title="A real skeleton that follows your dots">X-ray</button><button data-guide onclick="guideShow(!RIG.pane.el.querySelector('.rpGuide'))">Where each dot goes</button></span></div><div class="xrSize" hidden></div></div>
    <div class="rpFoot"></div>`;
  document.body.appendChild(d); const b = n.build || {};
  const P = RIG.pane = { id, el: d, c: { x: 0, z: .9, h: 1.95 }, side: 0, b: { fingers: b.fingers || 5, glove: b.glove || 'bare', open: !!b.open, size: b.size ?? null, mouth: b.mouth || null, dots: { ...(b.dots || {}) }, ok: !!b.ok }, had: Object.keys(b.dots || {}).length > 0 };
  paneSee(P).catch((e) => { const m = d.querySelector('.rpMsg'); m.style.display = ''; m.textContent = 'The sculpt did not open: ' + e.message; });
  const j = rigJob(id); if (!P.had) { if (j?.found && j.sculpt === n.files.sculpt.sha) paneFound(j.found); else if (RIG.s?.worker.ready && j?.status !== 'running') rigDo({ op: 'find', ids: [id] }); }
  paintPaneFoot(); if (XR.guide === '1' || (XR.guide === null && innerWidth >= 1100)) guideShow(true); document.addEventListener('keydown', paneKey);
}
const paneKey = (e) => { if (e.key === 'Escape' && RIG.pane && !ask.open) rigClose(); };
function rigClose() { const P = RIG.pane; if (!P) return; RIG.pane = null; document.removeEventListener('keydown', paneKey); try { P.ro?.disconnect(); P.engine?.stopRenderLoop(); P.engine?.dispose(); } catch (e) {} P.el.remove(); }
async function paneSee(P) {
  const cv = P.el.querySelector('canvas'), msg = P.el.querySelector('.rpMsg'), u = await getFile(npc(P.id).files.sculpt, (p) => { msg.textContent = `Loading the sculpt... ${Math.round(p * 100)}%`; }); if (RIG.pane !== P) return;
  const E = P.engine = new BABYLON.Engine(cv, true, { preserveDrawingBuffer: true }), S = P.scene = new BABYLON.Scene(E); S.clearColor = new BABYLON.Color4(.08, .1, .15, 1);
  const h = new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0, 1, .6), S); h.intensity = 1.15; h.groundColor = new BABYLON.Color3(.45, .45, .5); const k = new BABYLON.DirectionalLight('k', new BABYLON.Vector3(-.3, -.6, -1), S); k.intensity = 1.1;
  const cam = P.cam = new BABYLON.TargetCamera('c', new BABYLON.Vector3(0, 0, 20), S); cam.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = .01; cam.maxZ = 60;
  const url = URL.createObjectURL(new Blob([u], { type: 'model/gltf-binary' })); let r; try { r = await BABYLON.SceneLoader.ImportMeshAsync('', '', url, S, null, '.glb'); } finally { URL.revokeObjectURL(url); } if (RIG.pane !== P) return;
  P.skin = r.meshes.filter((m) => m.getTotalVertices()); const root = r.meshes[0]; root.computeWorldMatrix(true); const b = root.getHierarchyBoundingVectors(true); P.k = 1.8 / (b.max.y - b.min.y); P.mid = { x: (b.min.x + b.max.x) / 2, y: b.min.y, z: (b.min.z + b.max.z) / 2 };
  msg.style.display = 'none'; P.ready = true; paneDefaults(P); P.ro = new ResizeObserver(() => { E.resize(); paneDraw(); }); P.ro.observe(cv); E.runRenderLoop(() => S.render()); paneWires(P); paneGo('all'); if (XR.on) { XR.on = false; xrToggle(); }
}
const DOT0 = { Arm: [.12, 1.03], ForeArm: [.256, .89], Hand: [.383, .764], UpLeg: [.082, .659], Leg: [.11, .396], Foot: [.137, .133], Hips: [.666], Neck: [1.072], Head: [1.113] };
function paneDefaults(P) {   // without the machine's answer: an average of the finished characters, to drag from
  const D = P.b.dots; for (const k in DOT0) D[k] ||= DOT0[k].slice(); P.b.mouth ||= [-.08, D.Head.at(-1) + .055, .08, D.Head.at(-1) + .105];
}
function paneFound(f) {
  const P = RIG.pane, J = f?.joints; if (!P || !J) return; const D = P.b.dots, r = (v) => Math.round(v * 1e4) / 1e4, off = [];
  // a guess that can't be right (an arm on the wrong side, an elbow over the head) leaves the dot where the finished characters have it
  const near = (k, v, w) => { const g = DOT0[k]; if (v.every((x, i) => Number.isFinite(x) && Math.abs(x - g[i]) < w)) D[k] = v.map(r); else { D[k] = g.slice(); off.push(LIMB[k] || MIDD[k]); } };
  for (const k in LIMB) if (J['Left' + k]) near(k, [J['Left' + k][0], J['Left' + k][2]], .3); for (const k in MIDD) if (J[k]) near(k, [J[k][2]], .3); P.off = off;
  P.b.mouth = [-.08, r(D.Head[0] + .055), .08, r(D.Head[0] + .105)]; P.b.ok = false; P.found = true; paneDraw(); paintPaneFoot();
}
const paneSize = (P) => { const c = P.el.querySelector('canvas'); return [c.clientWidth || 1, c.clientHeight || 1]; };
const toPx = (P, x, z) => { const [w, h] = paneSize(P), s = h / P.c.h; return [w / 2 + (x - P.c.x) * s, h / 2 - (z - P.c.z) * s]; };
const fromPx = (P, px, py) => { const [w, h] = paneSize(P), s = h / P.c.h; return [P.c.x + (px - w / 2) / s, P.c.z - (py - h / 2) / s]; };
function paneDraw() {
  const P = RIG.pane; if (!P?.ready) return; const [w, h] = paneSize(P), c = P.cam, hh = P.c.h / 2 / P.k, hw = hh * w / h, V = (x, y, z) => new BABYLON.Vector3(x, y, z), cy = P.mid.y + P.c.z / P.k;
  // the loader turns a glTF so that it faces +z with its own left on -x; seen from +z, its left is on the right of the picture
  if (P.side) { c.position = V(P.mid.x - 20, cy, P.mid.z); c.setTarget(V(P.mid.x, cy, P.mid.z)); } else { c.position = V(P.mid.x - P.c.x / P.k, cy, P.mid.z + 20); c.setTarget(V(P.mid.x - P.c.x / P.k, cy, P.mid.z)); }
  c.orthoTop = hh; c.orthoBottom = -hh; c.orthoLeft = -hw; c.orthoRight = hw; xrDraw();
  const g = P.el.querySelector('svg'); g.setAttribute('viewBox', `0 0 ${w} ${h}`); if (P.side) { g.innerHTML = ''; return; }
  const D = P.b.dots, L = [], dot = (k, sd, x, z, t, col) => { const [a, b] = toPx(P, x, z); L.push(`<g class="rd" data-k="${k}" data-s="${sd}" tabindex="0" role="slider" aria-label="${t}"><circle cx="${a}" cy="${b}" r="22" fill="transparent"/><circle cx="${a}" cy="${b}" r="8" fill="${col}" stroke="#0b0d14" stroke-width="2"/><circle cx="${a}" cy="${b}" r="1.6" fill="#0b0d14"/>${sd >= 0 ? `<text x="${sd ? a + 13 : a - 13}"${sd ? '' : ' text-anchor="end"'} y="${b + 4}">${t}</text>` : ''}</g>`); };
  const ln = (a, b, s) => { const p = toPx(P, s * D[a][0], D[a][1]), q = toPx(P, s * D[b][0], D[b][1]); L.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/>`); };
  for (const s of [1, -1]) { ln('Arm', 'ForeArm', s); ln('ForeArm', 'Hand', s); ln('UpLeg', 'Leg', s); ln('Leg', 'Foot', s); }
  for (const k in MIDD) dot(k, 0, 0, D[k][0], MIDD[k], '#e8c56a'); for (const s of [-1, 1]) for (const k in LIMB) dot(k, s, s * D[k][0], D[k][1], LIMB[k], '#5ecfca');
  const m = P.b.mouth, [x0, y0] = toPx(P, m[0], m[3]), [x1, y1] = toPx(P, m[2], m[1]);
  L.push(`<g class="rm"><rect class="rd" data-k="mouth" data-s="0" x="${x0}" y="${y0}" width="${Math.max(2, x1 - x0)}" height="${Math.max(2, y1 - y0)}"/><text x="${x0}" y="${y0 - 7}">Mouth</text>${[[x0, y0, 'tl'], [x1, y0, 'tr'], [x0, y1, 'bl'], [x1, y1, 'br']].map(([a, b, k]) => `<g class="rd" data-k="m-${k}" data-s="0"><circle cx="${a}" cy="${b}" r="14" fill="transparent"/><circle cx="${a}" cy="${b}" r="5" fill="#ff8ad4" stroke="#0b0d14" stroke-width="1.5"/></g>`).join('')}</g>`);
  g.innerHTML = L.join('');
}
function paneMove(P, k, s, dx, dz, o) {   // from where it was as the finger went down
  const r = (v) => Math.round(v * 1e4) / 1e4, D = P.b.dots, M = P.b.mouth; P.b.ok = false;
  if (k === 'mouth') P.b.mouth = [o[0] + dx, o[1] + dz, o[2] + dx, o[3] + dz].map(r);
  else if (k.startsWith('m-')) { const t = k[2] === 't', l = k[3] === 'l'; if (l) M[0] = r(Math.min(o[0] + dx, M[2] - .01)); else M[2] = r(Math.max(o[2] + dx, M[0] + .01)); if (t) M[3] = r(Math.max(o[3] + dz, M[1] + .006)); else M[1] = r(Math.min(o[1] + dz, M[3] - .006)); }
  else if (k in MIDD) D[k] = [r(o[0] + dz)]; else D[k] = [r(Math.max(.005, o[0] + s * dx)), r(o[1] + dz)];
}
function paneWires(P) {
  const g = P.el.querySelector('svg'); let d = null; const at = (e) => { const b = g.getBoundingClientRect(); return fromPx(P, e.clientX - b.left, e.clientY - b.top); }, fingers = new Map();
  g.addEventListener('pointerdown', (e) => { g.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size > 1) { d = { pinch: Math.hypot(...[0, 1].map((i) => [...fingers.values()][0][i] - [...fingers.values()][1][i])), h: P.c.h }; return; } const t = e.target.closest('.rd'), p = at(e); d = t ? { k: t.dataset.k, s: +t.dataset.s, p, o: (t.dataset.k.startsWith('m') ? P.b.mouth : P.b.dots[t.dataset.k]).slice() } : { pan: [e.clientX, e.clientY, P.c.x, P.c.z] }; e.preventDefault(); });
  g.addEventListener('pointermove', (e) => { if (!d) return; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]); if (d.pinch) { if (fingers.size > 1) { const [a, b] = [...fingers.values()]; P.c.h = Math.min(2.6, Math.max(.12, d.h * d.pinch / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])))); paneDraw(); } return; }
    if (d.pan) { const s = P.c.h / paneSize(P)[1]; P.c.x = d.pan[2] - (e.clientX - d.pan[0]) * s; P.c.z = d.pan[3] + (e.clientY - d.pan[1]) * s; } else { const p = at(e); paneMove(P, d.k, d.s, p[0] - d.p[0], p[1] - d.p[1], d.o); d.moved = true; } paneDraw(); });
  const end = (e) => { fingers.delete(e.pointerId); if (d?.moved) { paneSave(); paintPaneFoot(); } if (!fingers.size || !d?.pinch) d = null; }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e), f = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004), h = Math.min(2.6, Math.max(.12, P.c.h * f)), q = h / P.c.h; P.c.x = p[0] + (P.c.x - p[0]) * q; P.c.z = p[1] + (P.c.z - p[1]) * q; P.c.h = h; paneDraw(); }, { passive: false });
  g.addEventListener('keydown', (e) => { const t = e.target.closest('.rd'), v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!t || !v) return; e.preventDefault(); const k = t.dataset.k, s = +t.dataset.s, q = P.c.h / paneSize(P)[1]; paneMove(P, k, s, v[0] * q, v[1] * q, (k.startsWith('m') ? P.b.mouth : P.b.dots[k]).slice()); paneDraw(); g.querySelector(`.rd[data-k="${k}"][data-s="${s}"]`)?.focus(); paneSave(); });
}
function paneGo(k) { const P = RIG.pane; if (!P?.ready) return; if (P.side) paneTurn(0); const m = P.b.mouth, v = k === 'mouth' ? [(m[0] + m[2]) / 2, (m[1] + m[3]) / 2, .34] : WHERE[k].slice(), [w, h] = paneSize(P); if (k === 'all') { v[2] = Math.max(2.16, 1.35 * h / w); if (w < 700) { v[2] = Math.max(v[2], 1.9 / (1 - 130 / h)); v[1] = .93 - v[2] * 50 / h; } } if (k === 'arms') v[2] = Math.max(.7, 1.15 * h / w); Object.assign(P.c, { x: v[0], z: v[1], h: v[2] }); P.el.querySelectorAll('[data-w]').forEach((b) => b.classList.toggle('on', b.dataset.w === k)); paneDraw(); }
function paneTurn(s) { const P = RIG.pane; P.side = s; P.el.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('on', +b.dataset.side === s)); paneDraw(); }
function paneSet(k, v) { const P = RIG.pane; P.b[k] = v; paneSave(); paintPaneFoot(); }
function paneSave() { const P = RIG.pane, n = P && npc(P.id); if (!n || !P.ready) return; n.build = JSON.parse(JSON.stringify(P.b)); save(n); }
function paintPaneFoot() {
  const P = RIG.pane; if (!P) return; const n = npc(P.id), j = rigJob(P.id), b = P.b, seg = (k, l) => `<span class="seg">${l.map(([v, t]) => `<button class="${b[k] === v ? 'on' : ''}" onclick="paneSet('${k}',${esc(JSON.stringify(v))})">${t}</button>`).join('')}</span>`, ready = RIG.s?.worker.ready;
  const busy = j?.status === 'running', note = busy && j.mode === 'find' ? 'The machine is looking for the joints, about a minute. You can already put the box on the mouth.' : busy ? `Being rigged: ${esc(j.progress)} · ${mins(Date.now() - j.at)}` : j?.status === 'failed' ? `<span class="err">${esc(j.error)}</span>` : !ready ? 'The rigging machine is not built yet. You can set the dots already.' : P.off?.length ? `<b class="warn">It was not sure of: ${P.off.join(', ')}. Drag those first.</b>` : P.found || P.had ? '' : 'These are average places.';
  P.el.querySelector('.rpFoot').innerHTML = `<div class="rpSet"><label>Fingers ${seg('fingers', [[5, 'Five'], [4, 'Four']])}</label><label>Wrist ${seg('glove', [['bare', 'Bare arm'], ['ring', 'Out of a sleeve or cuff']])}</label><label>Mouth ${seg('open', [[false, 'Closed'], [true, 'Open']])}</label></div>
    <div class="rpGo"><span class="state" style="flex:1">${note}</span>${ready && !busy ? `<button onclick="rigDo({op:'find',ids:['${P.id}']})">Find the joints again</button>` : ''}<label class="rpOk"><input type="checkbox" ${b.ok ? 'checked' : ''} onchange="paneSet('ok',this.checked)"> Every dot and the mouth are right</label><button class="gold" ${!b.ok || !ready || busy ? 'disabled' : ''} onclick="rigGo('${P.id}')">Rig #${P.id}</button></div>`;
}
async function rigGo(id) {
  const n = npc(id); if (n.files.rig && !(await askFor(`Rig #${id} again from the sculpt?`, 'The new rig takes the place of the one here (that one stays as the last version). Hand changes you applied are in the old one only.', null, 'Rig again'))) return;
  n.build = JSON.parse(JSON.stringify(RIG.pane?.id === id ? RIG.pane.b : n.build)); if (!(await push(n))) return; if (await rigDo({ op: 'rig', ids: [id] }, `#${id} is being rigged, about an hour. ${RIG_COST}`)) rigClose();
}
document.head.insertAdjacentHTML('beforeend', `<style>#rigPane{position:fixed;inset:0;z-index:40;background:var(--bg);display:grid;grid-template-rows:auto 1fr auto}.rpHead{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--line);background:#0e1120}.rpHead b{color:var(--gold);font-size:15px;white-space:nowrap}.rpHead button{margin-left:auto;min-width:40px;min-height:36px}
.rpView{position:relative;min-height:0;overflow:hidden}.rpView canvas,.rpView svg{position:absolute;inset:0;width:100%;height:100%;display:block}.rpView svg{touch-action:none;user-select:none;-webkit-user-select:none}.rpView line{stroke:#5ecfcaaa;stroke-width:2}.rpView text{font:600 11px Inter,system-ui,sans-serif;fill:#fff;paint-order:stroke;stroke:#000c;stroke-width:3px;pointer-events:none}.rpView .rd{cursor:grab;outline:none}.rpView .rd:focus circle:nth-child(2){stroke:#fff}.rpView rect.rd{fill:#ff8ad422;stroke:#ff8ad4;stroke-width:1.5}
.rpMsg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dim);pointer-events:none}.rpBar{position:absolute;left:10px;right:10px;bottom:10px;display:flex;gap:8px;flex-wrap:wrap;pointer-events:none}.rpBar .seg{pointer-events:auto}
.rpFoot{padding:10px 14px;border-top:1px solid var(--line);background:#0e1120}.rpSet,.rpGo{display:flex;gap:10px 18px;align-items:center;flex-wrap:wrap}.rpGo{margin-top:8px}.rpSet label{display:flex;align-items:center;gap:8px;color:var(--dim);font-size:12px}.rpOk{display:flex;align-items:center;gap:6px}.rpFoot button{min-height:34px}@media(max-width:700px){.rpHead .state{display:none}.rpFoot .state{flex-basis:100%!important}.rpGo .gold{flex:1}}</style>`);
rigLoad();
