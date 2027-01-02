'use strict';
/* The Sherwood Forge's setup screen: X-ray (a real human skeleton laid over the sculpt, following the dots) and the guide that says where each dot goes.
   Skeleton: BodyParts3D, (c) The Database Center for Life Science, CC BY-SA 2.1 Japan, thinned (assets/anatomy). Nothing here changes the rig: it is only for looking. */
const XR = { on: false, guide: null, data: null };
try { XR.guide = localStorage.getItem('sherwoodForgeDotGuide:v1'); } catch (e) {}
// the real joints of that skeleton, in its own millimetres (x its left, y to the back, z up)
const XJ = { Head: [0, -77, 1491], Neck: [0, -79, 1383], Arm: [161, -72, 1326], ForeArm: [208, -64, 1056], Hand: [254, -111, 812], Hips: [0, -93, 820], UpLeg: [80, -93, 820], Leg: [73, -71, 428], Foot: [75, -63, 70] };
async function xrLoad() {
  if (XR.data) return XR.data; const r = await fetch('assets/anatomy/skeleton.bin'); if (!r.ok) throw new Error('the skeleton did not load'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {}; let o = 4 + n;
  for (const [k, v, t] of H) { const q = new Int16Array(b, o, v * 3); o += Math.ceil(v * 6 / 4) * 4; const ix = new Uint16Array(b, o, t * 3); o += Math.ceil(t * 6 / 4) * 4; out[k] = { p: Float32Array.from(q, (x) => x / 19), i: ix }; }
  return (XR.data = out);
}
// the sculpt's own points in the dots' frame, thinned: for the depth of each joint and the size of head, hands and feet
function xrPoints(P) {
  if (P.pts) return P.pts; const L = [], w = new BABYLON.Vector3();
  for (const m of P.skin) { const q = m.getVerticesData('position'); if (!q) continue; const M = m.computeWorldMatrix(true), st = Math.max(1, Math.floor(q.length / 3 / 40000)) * 3; for (let i = 0; i < q.length; i += st) { BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(q[i], q[i + 1], q[i + 2], M, w); L.push(-(w.x - P.mid.x) * P.k, -(w.z - P.mid.z) * P.k, (w.y - P.mid.y) * P.k); } }
  return (P.pts = Float32Array.from(L));
}
function xrDepth(P, x, z, r = .03) { const q = xrPoints(P); let a = 9, b = -9; for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i] - x) < r && Math.abs(q[i + 2] - z) < .015) { if (q[i + 1] < a) a = q[i + 1]; if (q[i + 1] > b) b = q[i + 1]; } return a > b ? 0 : (a + b) / 2; }
const xsub = (a, b) => a.map((v, i) => v - b[i]), xlen = (a) => Math.hypot(...a), xun = (a) => { const l = xlen(a) || 1; return a.map((v) => v / l); }, xdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], xcr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a map that takes the bone from A to B onto a to b: `c` = how much thicker or thinner it gets
function xrBone(A, B, a, b, c) {
  const u = xun(xsub(B, A)), v = xun(xsub(b, a)), s = xlen(xsub(b, a)) / xlen(xsub(B, A)), fr = (d) => { const f = xun(xsub([0, -1, 0], d.map((x) => x * -d[1]))); return [d, f, xcr(d, f)]; }, F = fr(u), G = fr(v), k = [s, c * s, c * s];
  return (p) => { const q = xsub(p, A); let o = a.slice(); for (let i = 0; i < 3; i++) { const t = xdot(q, F[i]) * k[i]; o = o.map((x, j) => x + G[i][j] * t); } return o; };
}
function xrMaps(P) {
  const D = P.b.dots, J = {}, d = P.xd ||= {}, dep = (k, x, z) => { const key = `${k}:${x.toFixed(2)}:${z.toFixed(2)}`; return (d[key] ??= xrDepth(P, x, z)); };
  for (const k of ['Head', 'Neck', 'Hips']) J[k] = [0, 0, D[k].at(-1)]; J.Neck[1] = Math.max(-.03, Math.min(.03, dep('Neck', 0, J.Neck[2]))); J.Head[1] = J.Neck[1] + .005; J.Hips[1] = Math.max(-.03, Math.min(.03, dep('Hips', 0, J.Hips[2])));
  for (const k of ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']) { const [x, z] = [D[k][0], D[k].at(-1)]; J[k] = [x, k === 'Arm' ? Math.max(-.04, Math.min(.04, dep(k, x, z))) : dep(k, x, z), z]; }
  const q = xrPoints(P); let hw = 0, top = 0, hand = 0, f0 = 0, f1 = 0; const hz = J.Head[2], W = J.Hand, wd = xun(xsub(J.Hand, J.ForeArm)), N = [], hn = [0, 0, 0]; let hc = 0;
  for (let i = 0; i < q.length; i += 3) { const x = q[i], y = q[i + 1], z = q[i + 2]; if (z > hz + .1 && z < hz + .3) hw = Math.max(hw, Math.abs(x)); if (z > hz && Math.abs(x) < .012) N.push(z);
    const v = [x - W[0], y - W[1], z - W[2]], l = xlen(v); if (x > .12 && l < .34 && xdot(v, wd) > .55 * l && l > .01) { hand = Math.max(hand, l); if (l > .1) { hc++; hn[0] += v[0]; hn[1] += v[1]; hn[2] += v[2]; } } if (z < J.Foot[2] * .8 && x > 0) { f0 = Math.min(f0, y); f1 = Math.max(f1, y); } }
  top = Math.max(hz + .2, ...N.slice(0, 1)); for (const z of N) if (z > top) top = z; const hd = hc ? xun(hn) : wd, M = {};
  const Z = xrSizes(P), ts = (J.Neck[2] - J.Hips[2]) / 563, xs = Math.min(1.6 * ts, Math.max(.5 * ts, J.Arm[0] / 161)) * Z.chest, yb = J.Neck[1], yh = J.Hips[1];
  M.torso = (p) => { const z = J.Hips[2] + (p[2] - 820) * ts, f = (p[2] - 820) / 563; return [p[0] * xs, yh + (yb - yh) * f + (p[1] + 90) * Math.min(xs, ts) * 1.05, z]; };
  M.girdle = (p) => [p[0] * J.Arm[0] / 161, J.Arm[1] + (p[1] + 72) * Math.min(xs, ts), J.Arm[2] + (p[2] - 1326) * ts];
  const px = J.UpLeg[0] / 80, pz = Math.min(px, ts * 1.15) * Z.hips; M.pelvis = (p) => [p[0] * px, yh + (p[1] + 93) * Math.min(px, pz * 1.1), J.Hips[2] + (p[2] - 820) * pz];
  M.neck = (p) => { const f = (p[2] - 1383) / 108; return [p[0] * ts * 1.3, J.Neck[1] + (J.Head[1] - J.Neck[1]) * f + (p[1] + 79) * ts * 1.3, J.Neck[2] + (J.Head[2] - J.Neck[2]) * f]; };
  const hs = Math.min((hw || .2) * .86 / 73, (top - hz) * .9 / 203) * Z.head; M.head = (p) => [p[0] * hs, J.Head[1] - .02 + (p[1] + 90) * hs, hz + .004 + (p[2] - 1435) * hs];
  M.uarm = xrBone(XJ.Arm, XJ.ForeArm, J.Arm, J.ForeArm, 1.5); M.farm = xrBone(XJ.ForeArm, XJ.Hand, J.ForeArm, J.Hand, 1.25); M.thigh = xrBone(XJ.UpLeg, XJ.Leg, J.UpLeg, J.Leg, 1.5); M.shank = xrBone(XJ.Leg, XJ.Foot, J.Leg, J.Foot, 1.4);
  const hl = (hand || .2) * .95 * Z.hands, tip = [290, -165, 668]; M.hand = xrBone(XJ.Hand, tip, J.Hand, J.Hand.map((v, i) => v + hd[i] * hl), 1.05);
  const fl = Math.max(.15, f1 - f0) * .9 * Z.feet, fz = J.Foot[2] / 72; M.foot = (p) => [J.Foot[0] + (p[0] - 75) * Math.min(fz, fl / 222), (f0 + f1) / 2 + (p[1] + 120) * fl / 222, .006 + (p[2] + 3) * fz]; return M;
}
// the parts the dots don't measure, sized by hand (kept on this device, per character; only for looking)
const XSIZE = { head: 'Head', chest: 'Chest', hips: 'Hip bones', hands: 'Hands', feet: 'Feet' };
function xrSizes(P) { if (!P.xs) { P.xs = {}; try { P.xs = JSON.parse(localStorage.getItem('sherwoodForgeXray:v1:' + P.id)) || {}; } catch (e) {} for (const k in XSIZE) P.xs[k] = Math.min(1.6, Math.max(.5, +P.xs[k] || 1)); } return P.xs; }
function xrSize(k, v) { const P = RIG.pane, s = xrSizes(P); if (k) s[k] = v / 100; else for (const q in XSIZE) s[q] = 1; try { localStorage.setItem('sherwoodForgeXray:v1:' + P.id, JSON.stringify(s)); } catch (e) {} if (k) P.el.querySelector(`[data-xs="${k}"]`).textContent = v + '%'; else xrPanel(); xrDraw(); }
function xrPanel() { const P = RIG.pane, e = P.el.querySelector('.xrSize'), s = xrSizes(P); e.hidden = !XR.on; e.innerHTML = XR.on ? `<details ${innerWidth > 800 ? 'open' : ''}><summary>Skeleton size</summary><div>${Object.entries(XSIZE).map(([k, l]) => `<label>${l}<input type="range" min="50" max="160" value="${Math.round(s[k] * 100)}" oninput="xrSize('${k}', +this.value)"><i data-xs="${k}">${Math.round(s[k] * 100)}%</i></label>`).join('')}<button onclick="xrSize()">Back to 100%</button></div></details>` : ''; }
function xrDraw() {   // called with every redraw of the dots
  const P = RIG.pane; if (!P?.xr || !XR.on) return; const M = xrMaps(P), put = (m, f, s) => { const q = m.metadata.p, o = m.metadata.o; for (let i = 0; i < q.length; i += 3) { const r = f([q[i], q[i + 1], q[i + 2]]); o[i] = P.mid.x - s * r[0] / P.k; o[i + 1] = P.mid.y + r[2] / P.k; o[i + 2] = P.mid.z - r[1] / P.k; } m.updateVerticesData('position', o, false); const n = m.metadata.n; BABYLON.VertexData.ComputeNormals(o, m.metadata.i, n); m.updateVerticesData('normal', n, false); };
  for (const m of P.xr) put(m, M[m.metadata.k], m.metadata.s);
}
async function xrToggle() {
  const P = RIG.pane; if (!P?.ready) return; XR.on = !XR.on; const b = P.el.querySelector('[data-xr]'); b.classList.toggle('on', XR.on);
  try {
    if (XR.on && !P.xr) { const D = await xrLoad(); if (RIG.pane !== P) return; const mat = new BABYLON.StandardMaterial('bone', P.scene); mat.diffuseColor = new BABYLON.Color3(.72, .68, .58); mat.specularColor = new BABYLON.Color3(.08, .08, .08); mat.backFaceCulling = false; mat.twoSidedLighting = true; P.xr = [];
      for (const k in D) for (const s of ['uarm', 'farm', 'hand', 'girdle', 'thigh', 'shank', 'foot'].includes(k) ? [1, -1] : [1]) { const m = new BABYLON.Mesh('bone_' + k + s, P.scene), o = new Float32Array(D[k].p.length), n = new Float32Array(o.length), v = new BABYLON.VertexData(); v.positions = o; v.normals = n; v.indices = D[k].i; v.applyToMesh(m, true); m.material = mat; m.alwaysSelectAsActiveMesh = true; m.metadata = { k, s, p: D[k].p, o, n, i: D[k].i }; P.xr.push(m); } }
  } catch (e) { XR.on = false; b.classList.remove('on'); toast(e.message, 6000); return; }
  for (const m of P.xr || []) m.setEnabled(XR.on);
  for (const m of P.skin) { const t = m.material; if (!t) continue; t.metadata ||= {}; t.metadata.xr ||= { a: t.alpha, m: t.transparencyMode, d: t.needDepthPrePass }; const o = t.metadata.xr; t.alpha = XR.on ? .45 : o.a; t.transparencyMode = XR.on ? 2 : o.m; t.needDepthPrePass = XR.on || o.d; }
  xrPanel(); paneDraw();
}
const GUIDE = [['Head', 'Where the skull sits on the neck, behind the jaw.', 'The bottom of the head, just under the chin. Never in the face.'], ['Neck', 'The bottom of the neck, level with the shoulders.', 'The middle of the collar, just under the Head dot.'], ['Shoulder', 'The ball at the top of the arm bone, inside the outline.', 'Inside the top of the sleeve. Not on its edge, not in the chest.'], ['Elbow', 'Where the arm folds, in the middle of its thickness.', 'Halfway between shoulder and wrist, in the middle of the arm.'], ['Wrist', 'The crease where the hand starts.', 'Where the arm is thinnest, before the palm widens.'], ['Hips', 'Between the two hip balls. Not the waist.', 'In the middle, level with the two Hip dots.'], ['Hip', 'The ball at the top of the thigh bone: half of your height.', 'The top of each leg, in its middle, just above the crotch.'], ['Knee', 'The middle of the kneecap.', 'About halfway between hip and ankle, just above the first folds of the pants. Ignore where they end.'], ['Ankle', 'The bump just above the foot.', 'Just above the shoe. In a tall boot: about where the laces start to bend.']];
function guideShow(on) {
  const P = RIG.pane; if (!P) return; XR.guide = on ? '1' : '0'; try { localStorage.setItem('sherwoodForgeDotGuide:v1', XR.guide); } catch (e) {} let g = P.el.querySelector('.rpGuide'); P.el.querySelector('[data-guide]').classList.toggle('on', on); P.el.classList.toggle('withGuide', on);
  if (on && !g) { g = document.createElement('aside'); g.className = 'rpGuide'; g.innerHTML = `<div class="rgTop"><b>Where each dot goes</b><button onclick="guideShow(false)" aria-label="Close the guide">✕</button></div><img src="assets/anatomy/where-the-dots-go.webp" alt="The nine dots on a real human skeleton, from the front and from the side, and on one of our villagers" width="1400" height="900"><ol>${GUIDE.map(([a, b, c]) => `<li><b>${a}</b><span>${c}</span><small>On a person: ${b}</small></li>`).join('')}</ol><p>Skeleton: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan</p>`; P.el.querySelector('.rpView').after(g); }
  if (!on) g?.remove();
}
document.head.insertAdjacentHTML('beforeend', `<style>#rigPane.withGuide{grid-template-columns:minmax(0,1fr) min(520px,42vw)}#rigPane.withGuide .rpHead,#rigPane.withGuide .rpFoot{grid-column:1/-1}.xrSize{position:absolute;left:10px;top:10px;pointer-events:auto;background:#0e1120e6;border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:12px}.xrSize[hidden]{display:none}.xrSize summary{cursor:pointer;font-weight:600;min-height:28px;line-height:28px}.xrSize details>div{display:grid;gap:4px}.xrSize label{display:grid;grid-template-columns:62px 84px 36px;gap:6px;align-items:center;color:var(--dim)}.xrSize input{width:80px}.xrSize i{font-style:normal;width:36px;color:#fff}.rpGuide{min-height:0;overflow:auto;border-left:1px solid var(--line);background:#0e1120;padding:12px 14px}.rgTop{display:flex;align-items:center;gap:10px}.rgTop b{color:var(--gold);flex:1}.rgTop button{min-width:40px;min-height:36px}.rpGuide img{width:100%;height:auto;border-radius:8px;margin-top:8px;display:block}.rpGuide ol{margin:12px 0 0;padding:0;list-style:none;counter-reset:g;display:grid;gap:10px}.rpGuide li{counter-increment:g;display:grid;grid-template-columns:26px 74px 1fr;gap:2px 8px;font-size:13px;line-height:1.4;align-items:start}.rpGuide li::before{content:counter(g);background:#ff4f7b;color:#fff;border-radius:50%;width:22px;height:22px;display:grid;place-items:center;font:700 12px Inter,system-ui,sans-serif}.rpGuide small{grid-column:3;color:var(--dim);font-size:12px}.rpGuide p{color:var(--dim);font-size:11px;margin:14px 0 0}@media(max-width:800px){.xrSize{padding:4px 8px}.xrSize label{grid-template-columns:54px 64px 34px;gap:4px}.xrSize input{width:64px}#rigPane.withGuide{grid-template-columns:1fr}.rpGuide{position:absolute;inset:0;z-index:3;border:0}}</style>`);
