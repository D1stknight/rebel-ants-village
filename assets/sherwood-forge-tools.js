'use strict';
/* The Sherwood Forge's three helpers (Miguel, Dec 30, 2026: "yes build all 3"), used by sherwood-forge.html only:
   1. the sinking hand warning: where a hand is really inside the body or the legs (rays through the skin in three directions, as our own
      check gloveset/sunk.py), live while a move is paused, and through one move or all of them;
   2. the paint brush: a discoloured spot takes the colour round it, in the character's own picture;
   3. Download all: every rig here, one file each (the chat takes them as they are; a file over its limit is packed). */

/* ---------- 1. sinking hands ---------- */
const SINK = { cm: 2, pts: 12, on: true, run: null, list: [], last: 0, key: '' };   // less than this is a hand resting on the cloth
const SINK_PART = [[/UpLeg|Leg|Foot|Toe/, 'legs'], [/Head|Neck/, 'head']];
function sinkBody() {   // the skin a hand can sink into: everything but the arms and the gloves
  if (SINK.of === view.root && SINK.B) return SINK.B; SINK.of = view.root; SINK.B = null; if (!view.root || !view.hands) return null;
  const VB = BABYLON.VertexBuffer, out = [];
  for (const m of view.root.getChildMeshes(false)) {
    if (!m.skeleton || /^(Glove|GloveCuff)$|^mouth/i.test(m.material?.name || '') || !m.getTotalVertices()) continue;
    const J = m.getVerticesData(VB.MatricesIndicesKind), W = m.getVerticesData(VB.MatricesWeightsKind), X = m.getIndices(), n = m.getTotalVertices(); if (!J || !W || !X) continue;
    const bones = [], arm = new Set(); m.skeleton.bones.forEach((b, i) => { const k = b.getIndex ? b.getIndex() : i; bones[k] = b.name; if (/Arm|Hand|Shoulder/.test(b.name)) arm.add(k); });
    const no = new Uint8Array(n), part = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let a = 0, best = -1, at = 0; for (let k = 0; k < 4; k++) { const w = W[4 * i + k], j = J[4 * i + k]; if (arm.has(j)) a += w; if (w > best) { best = w; at = j; } } no[i] = a >= 0.5 ? 1 : 0; const q = SINK_PART.findIndex(([r]) => r.test(bones[at] || '')); part[i] = q + 1; }
    const F = []; for (let i = 0; i < X.length; i += 3) if (!no[X[i]] && !no[X[i + 1]] && !no[X[i + 2]]) F.push(X[i], X[i + 1], X[i + 2]);
    out.push({ m, J, W, F: Uint32Array.from(F), part, n });
  }
  return (SINK.B = out.length ? out : null);
}
function skinned(m, J, W, n) {   // where each point is on screen now
  const P = m.getVerticesData(BABYLON.VertexBuffer.PositionKind), S = m.skeleton.getTransformMatrices(m), w = m.computeWorldMatrix(true).m, o = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; let a = 0, b = 0, c = 0;
    for (let k = 0; k < 4; k++) { const e = W[4 * i + k]; if (!e) continue; const q = 16 * J[4 * i + k]; a += e * (x * S[q] + y * S[q + 4] + z * S[q + 8] + S[q + 12]); b += e * (x * S[q + 1] + y * S[q + 5] + z * S[q + 9] + S[q + 13]); c += e * (x * S[q + 2] + y * S[q + 6] + z * S[q + 10] + S[q + 14]); }
    o[3 * i] = a * w[0] + b * w[4] + c * w[8] + w[12]; o[3 * i + 1] = a * w[1] + b * w[5] + c * w[9] + w[13]; o[3 * i + 2] = a * w[2] + b * w[6] + c * w[10] + w[14];
  }
  return o;
}
function sinkNow() {   // the pose on screen: [{ side, cm, part, at }] for each hand that is inside
  const B = sinkBody(); if (!B) return []; const VB = BABYLON.VertexBuffer, H = view.H || 1.8, cm = 180 / H, G = [];
  for (const p of view.hands.parts) { p.J ||= p.m.getVerticesData(VB.MatricesIndicesKind); p.W ||= p.m.getVerticesData(VB.MatricesWeightsKind); const X = skinned(p.m, p.J, p.W, p.side.length); for (let i = 0; i < p.side.length; i++) if (!p.still[i]) G.push([X[3 * i], X[3 * i + 1], X[3 * i + 2], p.side[i], 0]); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of G) for (let c = 0; c < 3; c++) { if (g[c] < lo[c]) lo[c] = g[c]; if (g[c] > hi[c]) hi[c] = g[c]; }
  const cell = H * 0.012, T = B.map((b) => ({ X: skinned(b.m, b.J, b.W, b.n), F: b.F, part: b.part }));
  for (let ax = 0; ax < 3; ax++) {   // rays along one direction: the skin's triangles sorted into columns, each point looks only at its own column
    const u = (ax + 1) % 3, v = (ax + 2) % 3, nu = Math.max(1, Math.ceil((hi[u] - lo[u]) / cell) + 1), cols = new Map(), need = new Set(G.map((g) => Math.floor((g[u] - lo[u]) / cell) + nu * Math.floor((g[v] - lo[v]) / cell)));
    T.forEach((t, ti) => { const { X, F } = t; for (let i = 0; i < F.length; i += 3) {
      const a = 3 * F[i], b = 3 * F[i + 1], c = 3 * F[i + 2], u0 = Math.min(X[a + u], X[b + u], X[c + u]), u1 = Math.max(X[a + u], X[b + u], X[c + u]); if (u1 < lo[u] || u0 > hi[u]) continue; const v0 = Math.min(X[a + v], X[b + v], X[c + v]), v1 = Math.max(X[a + v], X[b + v], X[c + v]); if (v1 < lo[v] || v0 > hi[v]) continue; if (Math.max(X[a + ax], X[b + ax], X[c + ax]) < lo[ax]) continue;
      for (let q = Math.max(0, Math.floor((v0 - lo[v]) / cell)); q <= Math.floor((Math.min(v1, hi[v]) - lo[v]) / cell); q++) for (let p = Math.max(0, Math.floor((u0 - lo[u]) / cell)); p <= Math.floor((Math.min(u1, hi[u]) - lo[u]) / cell); p++) { const k = p + nu * q; if (!need.has(k)) continue; let l = cols.get(k); if (!l) cols.set(k, l = []); l.push(ti, i); }
    } });
    for (const g of G) {
      const l = cols.get(Math.floor((g[u] - lo[u]) / cell) + nu * Math.floor((g[v] - lo[v]) / cell)); if (!l) continue; let n = 0; const pu = g[u], pv = g[v];
      for (let e = 0; e < l.length; e += 2) { const { X, F } = T[l[e]], i = l[e + 1], a = 3 * F[i], b = 3 * F[i + 1], c = 3 * F[i + 2], e1 = X[b + u] - X[a + u], e2 = X[b + v] - X[a + v], f1 = X[c + u] - X[a + u], f2 = X[c + v] - X[a + v], d = e1 * f2 - f1 * e2; if (Math.abs(d) < 1e-14) continue; const s = ((pu - X[a + u]) * f2 - f1 * (pv - X[a + v])) / d, t = (e1 * (pv - X[a + v]) - (pu - X[a + u]) * e2) / d; if (s < 0 || t < 0 || s + t > 1) continue; if (X[a + ax] + s * (X[b + ax] - X[a + ax]) + t * (X[c + ax] - X[a + ax]) > g[ax]) n++; }
      g[4] += n & 1;
    }
  }
  const out = [];
  for (const s of [0, 1]) {
    const In = G.filter((g) => g[3] === s && g[4] >= 2); if (In.length < SINK.pts) continue; const st = Math.max(1, Math.floor(In.length / 90)); let best = null; const vote = [0, 0, 0];
    for (let q = 0; q < In.length; q += st) { const g = In[q]; let d = 1e9, w = 0; for (const { X, F, part } of T) for (let i = 0; i < F.length; i += 3) { const a = 3 * F[i], x = X[a] - g[0], y = X[a + 1] - g[1], z = X[a + 2] - g[2], r = x * x + y * y + z * z; if (r < d) { d = r; w = part[F[i]]; } } vote[w]++; d = Math.sqrt(d) * cm; if (!best || d > best.cm) best = { cm: d, at: g }; }
    if (best.cm >= SINK.cm) out.push({ side: s ? 'Right' : 'Left', cm: best.cm, part: ['body', 'legs', 'head'][vote.indexOf(Math.max(...vote))], at: best.at, n: In.length });
  }
  return out;
}
const sinkSay = (x) => `${x.side} hand in the ${x.part}, ${x.cm.toFixed(1)} cm`;
const sinkDots = ['Left', 'Right'].map(() => { const s = BABYLON.MeshBuilder.CreateSphere('sinkDot', { diameter: 1, segments: 12 }, scene), m = new BABYLON.StandardMaterial('sinkDot', scene); m.emissiveColor = new BABYLON.Color3(1, 0.12, 0.1); m.disableLighting = true; m.alpha = 0.85; s.material = m; s.isPickable = false; s.renderingGroupId = 1; s.setEnabled(false); return s; });
function sinkShow(l) {
  const t = $('#sinkTag'); t.style.display = l.length ? '' : 'none'; t.textContent = l.length ? '⚠ ' + l.map(sinkSay).join(' · ') : '';
  sinkDots.forEach((d, i) => { const x = l[i]; d.setEnabled(!!x); if (x) { d.position.copyFromFloats(x.at[0], x.at[1], x.at[2]); d.scaling.setAll((view.H || 1.8) * 0.013); } });
}
setInterval(() => {   // the pose on screen, while it is held still
  if (SINK.run || !SINK.on || !view.root || !view.hands || !paused) { if (!SINK.run && SINK.key) { SINK.key = ''; sinkShow([]); } return; }
  const n = npc(selId), k = view.url + view.cur + (clipAt()?.f ?? 0).toFixed(2) + JSON.stringify(n?.hands || 0); if (k === SINK.key) return; SINK.key = k; try { sinkShow(sinkNow()); } catch (e) { console.warn('sinking check', e); }
}, 300);
async function sinkCheck(all) {   // one move or every move, looked at ten times a second
  if (SINK.run) { SINK.run.stop = true; return; } if (!view.root || !view.hands) { toast('Pick a character first'); return; }
  const run = SINK.run = { root: view.root }, was = view.cur, wasF = clipAt()?.f, names = all ? Object.keys(view.groups).filter((c) => !/^(pack_|mouth|sit_idle_(clap|laugh)$)/.test(c)) : [view.cur in view.groups ? view.cur : 'idle'], B = [$('#sinkOne'), $('#sinkAll')], found = [], box = $('#sinkBox'); let last = performance.now();
  B[0].textContent = 'Stop'; B[1].disabled = true;
  try {
    for (const [ci, c] of names.entries()) {
      const g0 = view.groups[c]; if (!g0) continue; if (view.cur !== c) playClip(c); setPaused(true); const g = view.groups[view.cur]; if (!g?.targetedAnimations?.length) continue; const fps = clipFps(g), step = fps * (all ? 0.15 : 0.1), open = {}; let f = g.from;
      for (;;) {
        if (run.stop || view.root !== run.root) throw 0; g.goToFrame(f); scene.render(); const t = (f - g.from) / fps;
        for (const x of sinkNow()) { const o = open[x.side]; if (o && t - o.to < 0.35 && o.part === x.part) { o.to = t; if (x.cm > o.cm) Object.assign(o, { cm: x.cm, f, t }); } else { const y = { c: view.cur, side: x.side, part: x.part, cm: x.cm, from: t, to: t, f, t }; found.push(open[x.side] = y); } }
        if (performance.now() - last > 60) { box.textContent = `Looking at ${clipName(c)}${all ? ` (${ci + 1} of ${names.length})` : ''}...`; await new Promise((r) => setTimeout(r)); last = performance.now(); }
        if (f >= g.to) break; f = Math.min(g.to, f + step);
      }
    }
    SINK.list = found.sort((a, b) => b.cm - a.cm); sinkList(names.length);
  } catch (e) { if (e) { console.warn(e); box.textContent = 'Not checked: ' + (e.message || e); } else box.textContent = 'Stopped.'; }
  B[0].textContent = 'Check this move'; B[1].disabled = false; SINK.run = null; SINK.key = '';
  if (view.root === run.root && was && view.groups[was]) { playClip(was); setPaused(true); if (wasF !== undefined) goTo(wasF); }
}
function sinkList(n) {
  $('#sinkBox').innerHTML = SINK.list.length ? SINK.list.slice(0, 40).map((x, i) => `<button class="sinkRow" onclick="sinkGo(${i})">${esc(clipName(x.c))} · ${x.from.toFixed(1)}${x.to - x.from > 0.05 ? ' to ' + x.to.toFixed(1) : ''} s · ${esc(sinkSay(x))}</button>`).join('') : `✓ No hand goes inside the body in ${n === 1 ? 'this move' : `these ${n} moves`}.`;
}
function sinkGo(i) { const x = SINK.list[i]; if (!x || !view.groups[x.c]) return; playClip(x.c); setPaused(true); goTo(x.f); camPart(x.side === 'Left' ? 'lhand' : 'rhand'); cam.radius = (view.H || 1.8) * 0.55; mViewer('#' + selId, true); }

/* ---------- 2. the paint brush ---------- */
const PAINT = { on: false, r: 0.012, col: null, picking: false, strokes: [], S: null, held: null };
async function paintLoad() {   // the character's own picture and where each bit of it lies on the body
  if (PAINT.S?.url === view.url) return PAINT.S; const f = npc(selId)?.files?.rig; if (!f || view.url !== f.file) throw new Error('the character is still loading');
  const u = await getFile(f), g = glbOpen(u), mats = g.j.materials || [], src = (m) => { const t = m?.pbrMetallicRoughness?.baseColorTexture; return t ? g.j.textures[t.index].source : -1; }, img = src(mats.find((m) => m.name === 'Material_0') || mats[0]); if (img < 0) throw new Error('this rig has no picture to paint on');
  const im = g.j.images[img], { b } = await glbView(g, im.bufferView), bmp = await createImageBitmap(new Blob([b.slice()], { type: im.mimeType }), { colorSpaceConversion: 'none' }), W = bmp.width, H = bmp.height;
  const names = new Set(mats.filter((m) => src(m) === img).map((m) => m.name)), VB = BABYLON.VertexBuffer, ms = view.root.getChildMeshes(false).filter((m) => m.skeleton && names.has(m.material?.name) && m.getTotalVertices()); if (!ms.length) throw new Error('the picture could not be matched to the body');
  const old = ms[0].material.albedoTexture, tex = new BABYLON.DynamicTexture('paint', { width: W, height: H }, scene, true); tex.wrapU = old.wrapU; tex.wrapV = old.wrapV; tex.coordinatesIndex = old.coordinatesIndex; tex.anisotropicFilteringLevel = old.anisotropicFilteringLevel; tex.hasAlpha = false;
  const cx = tex.getContext(); cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, W, H); tex.update(false); for (const m of new Set(ms.map((x) => x.material))) m.albedoTexture = tex;
  // every triangle: its place at rest, which way it faces, its bit of the picture
  const own = new Uint8Array(W * H), grid = new Map(), cell = 0.03, parts = ms.map((m) => ({ m, P: m.getVerticesData(VB.PositionKind).slice(), U: m.getVerticesData(VB.UVKind), X: m.getIndices() }));
  parts.forEach((p, k) => { const { P, U, X } = p; for (let i = 0; i < X.length; i += 3) { const a = 3 * X[i], b = 3 * X[i + 1], c = 3 * X[i + 2], key = [0, 1, 2].map((q) => Math.floor((P[a + q] + P[b + q] + P[c + q]) / 3 / cell)).join(); let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(k, i); texels(U, X, i, W, H, 0, (o) => { own[o] = 1; }); } });
  PAINT.strokes = []; return (PAINT.S = { url: view.url, img, mime: im.mimeType, W, H, cx, px, tex, parts, own, grid, cell, touched: new Uint8Array(W * H) });
}
function texels(U, X, i, W, H, pad, fn) {   // the picture's dots under one triangle
  const a = X[i], b = X[i + 1], c = X[i + 2], ax = U[2 * a] * W - 0.5, ay = U[2 * a + 1] * H - 0.5, bx = U[2 * b] * W - 0.5, by = U[2 * b + 1] * H - 0.5, qx = U[2 * c] * W - 0.5, qy = U[2 * c + 1] * H - 0.5, d = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy); if (Math.abs(d) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, qx) - pad)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, qx) + pad)), y0 = Math.max(0, Math.floor(Math.min(ay, by, qy) - pad)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, qy) + pad)); if ((x1 - x0) * (y1 - y0) > 4e5) return;
  const ea = pad / Math.max(1e-6, Math.abs(d) / Math.hypot(bx - qx, by - qy)), eb = pad / Math.max(1e-6, Math.abs(d) / Math.hypot(ax - qx, ay - qy)), ec = pad / Math.max(1e-6, Math.abs(d) / Math.hypot(ax - bx, ay - by));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = ((by - qy) * (x - qx) + (qx - bx) * (y - qy)) / d, t = ((qy - ay) * (x - qx) + (ax - qx) * (y - qy)) / d, w = 1 - s - t; if (s >= -ea - 1e-6 && t >= -eb - 1e-6 && w >= -ec - 1e-6) fn(y * W + x, s, t, w); }
}
function paintHit(e) {   // the spot under the pointer, on the character at rest
  const S = PAINT.S, b = canvas.getBoundingClientRect(), ms = S.parts.map((p) => p.m), all = view.root.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0 && m.isEnabled() && !/^mouth/i.test(m.material?.name || ''));
  const key = view.cur + (clipAt()?.f ?? 0) + JSON.stringify(npc(selId)?.hands || 0); if (PAINT.pose !== key) { PAINT.pose = key; all.forEach((m) => m.refreshBoundingInfo({ applySkeleton: true, updatePositionsArray: true })); }
  const h = scene.pick(e.clientX - b.left, e.clientY - b.top, (m) => all.includes(m)); if (!h?.hit) return null; const k = ms.indexOf(h.pickedMesh); if (k < 0) return { glove: true };
  const { P, U, X } = S.parts[k], i = 3 * h.faceId, v = [X[i], X[i + 1], X[i + 2]], w = [1 - h.bu - h.bv, h.bu, h.bv], mix = (A, n) => Array.from({ length: n }, (_, c) => v.reduce((q, y, z) => q + w[z] * A[n * y + c], 0)); return { p: mix(P, 3), uv: mix(U, 2), n: faceN(P, X, i), dist: h.distance };
}
function faceN(P, X, i) { const a = 3 * X[i], b = 3 * X[i + 1], c = 3 * X[i + 2], e = [0, 1, 2].map((q) => P[b + q] - P[a + q]), f = [0, 1, 2].map((q) => P[c + q] - P[a + q]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); }
function paintNear(h, R, fn) {   // the triangles within R of a spot that face the same way
  const S = PAINT.S, c = S.cell, lo = h.p.map((x) => Math.floor((x - R - 0.012) / c)), hi = h.p.map((x) => Math.floor((x + R + 0.012) / c));
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const l = S.grid.get([x, y, z].join()); if (!l) continue; for (let q = 0; q < l.length; q += 2) { const p = S.parts[l[q]], n = faceN(p.P, p.X, l[q + 1]); if (n[0] * h.n[0] + n[1] * h.n[1] + n[2] * h.n[2] > 0.15) fn(p, l[q + 1]); } }
}
const texP = (p, i, s, t, w) => { const { P, X } = p, a = 3 * X[i], b = 3 * X[i + 1], c = 3 * X[i + 2]; return [0, 1, 2].map((q) => s * P[a + q] + t * P[b + q] + w * P[c + q]); };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mid3 = (l) => [0, 1, 2].map((c) => { const s = l.map((x) => x[c]).sort((a, b) => a - b); return s[s.length >> 1]; });
function paintColour(h, R, last) {   // the colour round the spot: the ring's own, not a seam's or a hem's that crosses it
  const D = PAINT.S.px.data, l = []; paintNear(h, 2.3 * R, (p, i) => texels(p.U, p.X, i, PAINT.S.W, PAINT.S.H, 0, (o, s, t, w) => { if ((o * 7) % 3) return; const d = far(texP(p, i, s, t, w), h.p); if (d > 1.25 * R && d < 2.3 * R) l.push([D[4 * o], D[4 * o + 1], D[4 * o + 2]]); }));
  if (l.length < 6) return last || null; let c = last || mid3(l); for (let k = 0; k < 4; k++) { const near = l.filter((x) => far(x, c) < 34); if (near.length < Math.max(5, l.length * 0.08)) { if (last && !k) { c = mid3(l); continue; } break; } c = mid3(near); } return c;
}
function paintDab(h) {
  const S = PAINT.S, R = PAINT.r, st = PAINT.held, col = PAINT.col || (st.col = paintColour(h, R, st.col)); if (!col) return; const D = S.px.data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  paintNear(h, R, (p, i) => texels(p.U, p.X, i, S.W, S.H, 2.5, (o, s, t, w) => {
    if (S.own[o] && (s < -1e-6 || t < -1e-6 || w < -1e-6)) return;   // the rim beyond a piece is painted too (no seam), never the piece next to it
    const d = far(texP(p, i, s, t, w), h.p) / R; if (d >= 1) return; const a = 1 - ease(0.55, 1, d); if (a <= 0) return;
    if (!S.touched[o]) { S.touched[o] = 1; st.at.push(o); st.was.push(D[4 * o], D[4 * o + 1], D[4 * o + 2]); st.a.push(0); st.no.set(o, st.at.length - 1); }
    const k = st.no.get(o); if (a <= st.a[k]) return; st.a[k] = a; for (let c = 0; c < 3; c++) D[4 * o + c] = Math.round(st.was[3 * k + c] * (1 - a) + col[c] * a);
    const x = o % S.W, y = (o / S.W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }));
  if (x1 >= 0) paintPut(x0, y0, x1, y1);
}
function paintPut(x0, y0, x1, y1) { const S = PAINT.S; S.cx.putImageData(S.px, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1); if (!S.due) { S.due = true; requestAnimationFrame(() => { S.due = false; S.tex.update(false); }); } }
function paintStroke(h) { PAINT.held = { at: [], was: [], a: [], no: new Map(), col: null, p: null }; paintMove(h); }
function paintMove(h) {   // dabs close enough together to be one line
  const st = PAINT.held; if (!h || h.glove || !st) return; if (st.p && far(st.p.p, h.p) < PAINT.r * 6) { const n = Math.floor(far(st.p.p, h.p) / (PAINT.r * 0.35)); if (!n) return; for (let k = 1; k <= n; k++) paintDab({ ...h, p: h.p.map((x, c) => st.p.p[c] + (x - st.p.p[c]) * k / n) }); } else paintDab(h); st.p = h;
}
function paintEnd() { const st = PAINT.held; PAINT.held = null; if (!st) return; st.at.forEach((o) => { PAINT.S.touched[o] = 0; }); if (st.at.length) PAINT.strokes.push({ at: Uint32Array.from(st.at), was: Uint8Array.from(st.was) }); paintUI(); }
function paintUndo() { const st = PAINT.strokes.pop(), S = PAINT.S; if (!st || !S) return; st.at.forEach((o, k) => { for (let c = 0; c < 3; c++) S.px.data[4 * o + c] = st.was[3 * k + c]; }); paintPut(0, 0, S.W - 1, S.H - 1); paintUI(); }
const paintDirty = () => !!PAINT.S && PAINT.S.url === view.url && PAINT.strokes.length > 0;
function paintUI(msg) {
  const d = paintDirty(), $$ = (x) => $(x); $$('#paintOn').textContent = PAINT.on ? 'Brush is on' : 'Turn the brush on'; $$('#paintOn').classList.toggle('on', PAINT.on); $$('#paintUndo').disabled = !d; $$('#paintSave').disabled = !d || up.on; $$('#paintPick').classList.toggle('on', PAINT.picking); $$('#paintAuto').classList.toggle('on', !PAINT.col && !PAINT.picking);
  $$('#paintSw').style.background = PAINT.col ? `rgb(${PAINT.col.join()})` : 'transparent'; $$('#paintSw').style.display = PAINT.col ? '' : 'none'; $$('#paintR').value = PAINT.r * 1000; $$('#paintRV').textContent = (PAINT.r * 200).toFixed(1) + ' cm';
  $$('#paintInfo').textContent = msg || (d ? `${PAINT.strokes.length} stroke${PAINT.strokes.length > 1 ? 's' : ''} not saved yet` : PAINT.on ? 'Brush over a spot: it takes the color around it. Drag beside the character to turn the view.' : ''); if (!PAINT.on) $$('#brushRing').style.display = 'none'; canvas.style.cursor = PAINT.on ? 'crosshair' : '';
}
async function paintToggle(on) { PAINT.on = on ?? !PAINT.on; PAINT.picking = false; if (PAINT.on) { if (!view.root) { PAINT.on = false; toast('Pick a character first'); return; } grab(''); paintUI('Getting the picture ready...'); try { await paintLoad(); if (view.cur) setPaused(true); } catch (e) { PAINT.on = false; toast('The brush is not ready: ' + e.message, 6000); } } paintUI(); }
function paintSize(v) { PAINT.r = v / 1000; paintUI(); }
function paintAuto() { PAINT.col = null; PAINT.picking = false; paintUI(); }
async function paintPick() { if (!PAINT.on) await paintToggle(true); if (PAINT.on) { PAINT.picking = true; paintUI('Click the color you want, on the character.'); } }
const paintStop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
canvas.addEventListener('pointerdown', (e) => {
  if (!PAINT.on || !PAINT.S || PAINT.S.url !== view.url || e.button || e.ctrlKey || PAINT.held || e.isPrimary === false) return; const h = paintHit(e); if (!h) return; paintStop(e);
  if (h.glove) { toast('The gloves have one color: change it under Hands, Glove'); return; }
  if (PAINT.picking) { const S = PAINT.S, o = 4 * (Math.min(S.H - 1, Math.floor(h.uv[1] * S.H)) * S.W + Math.min(S.W - 1, Math.floor(h.uv[0] * S.W))); PAINT.col = Array.from(S.px.data.slice(o, o + 3)); PAINT.picking = false; paintUI(); return; }
  if (!paused && view.cur) setPaused(true); try { canvas.setPointerCapture(e.pointerId); } catch (x) {} paintStroke(h);
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (!PAINT.on) return; const g = $('#brushRing'), b = canvas.getBoundingClientRect(), q = PAINT.r * b.height / (2 * Math.tan(cam.fov / 2) * Math.max(0.05, cam.radius)) * ((view.H || 1.8) / 1.8); Object.assign(g.style, { display: '', left: e.clientX - b.left - q + 'px', top: e.clientY - b.top - q + 'px', width: 2 * q + 'px', height: 2 * q + 'px' });
  if (PAINT.held) { paintStop(e); paintMove(paintHit(e)); }
}, true);
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { if (PAINT.held) { paintStop(e); paintEnd(); } }, true);
canvas.addEventListener('pointerleave', () => { if (!PAINT.held) $('#brushRing').style.display = 'none'; });
async function paintBake(u) {   // the painted picture in place of the old one; nothing else in the file changes
  if (!paintDirty()) return u; const S = PAINT.S, k = document.createElement('canvas'); k.width = S.W; k.height = S.H; k.getContext('2d').putImageData(S.px, 0, 0);
  const png = S.mime === 'image/png', b = new Uint8Array(await (await new Promise((ok, no) => k.toBlob((x) => (x ? ok(x) : no(new Error('the picture could not be written'))), png ? 'image/png' : 'image/jpeg', 1))).arrayBuffer());
  const g = glbOpen(u), im = g.j.images[S.img], ov = im.bufferView; let at = 0; const add = [], put = (x) => { at = (at + 3) & ~3; add.push([at, x]); const p = at; at += x.length; return p; };
  g.j.bufferViews.forEach((v, i) => { const x = i === ov ? b : g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); if (v.extensions?.EXT_meshopt_compression) throw new Error('this file is packed'); v.byteOffset = put(x); v.byteLength = x.length; });
  return glbSave({ j: g.j, bin: new Uint8Array(0), add, len: at });
}
async function paintSave() {
  const n = npc(selId), f = n?.files; if (!paintDirty() || !f?.rig || up.on) return; const id = n.id; up.on = true; paintUI('Saving the paint...');
  try { await push(n); const u = await paintBake(await getFile(f.rig)); await sendFile(id, 'rig', f.rig.name, u, `#${id}: the painted rig`); PAINT.strokes = []; PAINT.S = null; toast(`#${id}: the paint is in the rig`); } catch (e) { toast('Not saved: ' + e.message + '. Your strokes are still here, try again.', 8000); }
  up.on = false; upMsg(''); renderList(); if (selId === id && !paintDirty()) { const on = PAINT.on; PAINT.on = false; await showChar(id, true); if (on && selId === id) await paintToggle(true); } paintUI(); paintStatus();
}
async function paintLeave() { if (!paintDirty()) return true; const ok = await askFor(`#${selId} has paint that is not saved`, 'Save the paint first, or leave and lose those strokes.', null, 'Leave without saving'); if (ok) { PAINT.strokes = []; } return !!ok; }
addEventListener('beforeunload', (e) => { if (paintDirty()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- 3. Download all ---------- */
const CHAT_MAX = 29e6;   // the chat refuses a file over about 30 MB
async function packed(name, u) {   // one file in a zip
  const T = packed.T ||= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; }); let c = -1; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); c = ~c >>> 0;
  const z = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()), nm = new TextEncoder().encode(name), h = (sig, n, fill) => { const d = new DataView(new ArrayBuffer(n)); d.setUint32(0, sig, true); fill(d); return new Uint8Array(d.buffer); };
  const L = h(0x04034b50, 30, (d) => { d.setUint16(4, 20, true); d.setUint16(8, 8, true); d.setUint16(12, 33, true); d.setUint32(14, c, true); d.setUint32(18, z.length, true); d.setUint32(22, u.length, true); d.setUint16(26, nm.length, true); }), C = h(0x02014b50, 46, (d) => { d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(10, 8, true); d.setUint16(14, 33, true); d.setUint32(16, c, true); d.setUint32(20, z.length, true); d.setUint32(24, u.length, true); d.setUint16(28, nm.length, true); }), at = L.length + nm.length + z.length;
  return new Blob([L, nm, z, C, nm, h(0x06054b50, 22, (d) => { d.setUint16(8, 1, true); d.setUint16(10, 1, true); d.setUint32(12, C.length + nm.length, true); d.setUint32(16, at, true); })], { type: 'application/zip' });
}
async function downloadAll() {
  const l = chars.filter((c) => c.files?.rig), B = $('#downAllBtn'); if (!l.length || up.on || B.disabled) return; const open = l.filter((c) => (c.hands && !handsSame(c.hands, null)) || (c.id === selId && paintDirty())), bad = []; let done = 0;
  if (open.length && !(await askFor(`Changes not in the rig yet: ${open.map((c) => '#' + c.id).join(', ')}`, 'Press Apply hands (or Save the paint) on those first, or they come down without your last changes.', null, 'Download anyway'))) return; B.disabled = true;
  for (const c of l) { B.textContent = `Downloading ${done + bad.length + 1} of ${l.length}...`; try { const u = await getFile(c.files.rig), n = `sherwood-${c.id}-from-forge.glb`, zip = u.length > CHAT_MAX, b = zip ? await packed(n, u) : new Blob([u], { type: 'model/gltf-binary' }), a = document.createElement('a'); a.download = zip ? n + '.zip' : n; a.href = URL.createObjectURL(b); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 120000); done++; await new Promise((r) => setTimeout(r, 900)); } catch (e) { bad.push('#' + c.id); } }
  B.disabled = false; renderList(); toast(bad.length ? `${done} downloaded. Not downloaded: ${bad.join(', ')}` : `${done} rig${done > 1 ? 's are' : ' is'} in your Downloads`, bad.length ? 9000 : 5000);
}
paintUI();
