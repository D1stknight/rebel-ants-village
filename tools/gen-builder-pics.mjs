#!/usr/bin/env node
// Pictures for the Village Builder (assets/builder/<type>.webp, 176 px): one per building-kit piece and per model that can be placed.
//   node tools/gen-builder-pics.mjs [type ...]        (none = every piece that has no picture yet; --all = every piece again)
//   PLAYWRIGHT_DIR = a folder whose node_modules holds playwright; CHROME=1 uses the installed Chrome
// Run it for new pieces, then add their line to assets/builder-pieces.js.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'assets/builder');
const pw = process.env.PLAYWRIGHT_DIR ? createRequire(path.join(path.resolve(process.env.PLAYWRIGHT_DIR), 'x.js'))('playwright') : await import('playwright');
const page = fs.readFileSync(path.join(ROOT, 'village.html'), 'utf8'), ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/vendor/babylon/current.json'))).version;
const kit = [...page.matchAll(/(?:^|\s)([a-z0-9_]+): \{ procedural: true, kit: 'samurai'/gm)].map((m) => m[1]);
const town = /Object\.fromEntries\('([a-z_ ]+)'\.split\(' '\)\.map\(k => \['town_'/.exec(page)?.[1].split(' ').map((k) => 'town_' + k) || [];
const GLB = {}; for (const t of ['dojo_5', 'dojo_6', 'dojo_7', 'dojo_9', 'shrine_2', 'fence_1', 'hub_knight', 'sam_giant', 'buke_giant', 'lantern_1', 'cherry_blossom', 'bamboo', 'pine_1', 'tree_1', 'rock_1', 'wooden_sign', 'small_bridge']) {
  const i = page.search(new RegExp(`^\\s*${t}: \\{`, 'm')), m = /['"]([^'"]+\.glb)['"]/.exec(page.slice(i, i + 400)); if (i > 0 && m) GLB[t] = m[1].startsWith('http') || m[1].startsWith('/') ? m[1] : '/' + m[1].replace(/^\.\//, '');
}
const args = process.argv.slice(2), all = args.includes('--all'), only = args.filter((a) => !a.startsWith('--'));
fs.mkdirSync(OUT, { recursive: true });
const SH = args.find((a) => a.startsWith('--part='))?.slice(7).split('/').map(Number);
const list = [...new Set([...kit, ...town, ...Object.keys(GLB)])].filter((t) => (only.length ? only.includes(t) : all || !fs.existsSync(path.join(OUT, t + '.webp')))).filter((t, i) => !SH || i % SH[1] === SH[0] - 1);
const HTML = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#1b2233}canvas{width:352px;height:352px}</style><canvas id=c width=352 height=352></canvas>
<script src="/assets/vendor/babylon/${ver}/babylon.js"></script><script src="/assets/vendor/babylon/${ver}/babylonjs.loaders.min.js"></script><script src="/assets/vendor/babylon/${ver}/babylonjs.materials.min.js"></script>
<script>BABYLON.Tools.ScriptBaseUrl='/assets/vendor/babylon/${ver}/';</script><script src="/assets/samurai-kit.js"></script>`;
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(HTML); }
  const p = path.join(ROOT, u); if (!p.startsWith(ROOT + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise((k) => srv.listen(0, '127.0.0.1', k));
const b = await pw.chromium.launch({ ...(process.env.CHROME ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } : {}) }), pg = await b.newPage();
await pg.goto(`http://127.0.0.1:${srv.address().port}/`);
let ok = 0; const bad = [];
for (const t of list) {
  const r = await pg.evaluate(async ([type, glb]) => {
    const B = BABYLON, eng = window.eng ||= new B.Engine(document.getElementById('c'), true, { preserveDrawingBuffer: true, stencil: true }), s = window.scn ||= new B.Scene(eng); if (!window.lit) { window.lit = 1;
    s.clearColor = new B.Color4(.105, .135, .2, 1); const h = new B.HemisphericLight('h', new B.Vector3(0, 1, 0), s); h.intensity = .95; h.groundColor = new B.Color3(.42, .42, .5);
    const d = new B.DirectionalLight('d', new B.Vector3(-.5, -1, .75), s); d.intensity = 1.5; const cam = new B.FreeCamera('cam', B.Vector3.Zero(), s); cam.fov = .5; window.cam = cam; }
    const cam = window.cam;
    const root = new B.TransformNode('r', s); root.metadata = { type };
    try {
      if (glb) { const m = await B.SceneLoader.ImportMeshAsync('', glb.replace(/[^/]+$/, ''), glb.split('/').pop(), s); m.meshes[0].parent = root; }
      else { SamuraiKit.setLightFactor?.(.35); if (!SamuraiKit.build(root, type, s, null, true)) return 'not built'; }
      const t0 = performance.now(); let done = 0;
      while (performance.now() - t0 < 4000) { s.render(); if (root.getChildMeshes().every((m) => { try { return m.isReady(true); } catch (e) { return true; } }) && ++done > 4) break; await new Promise((k) => setTimeout(k, 30)); }
      let lo = null, hi = null; for (const m of root.getChildMeshes()) { if (!m.isEnabled() || !m.isVisible || !(m.getTotalVertices?.() || m.sourceMesh)) continue; if (/shadow|glow|halo/i.test(m.name)) continue; m.computeWorldMatrix(true); m.refreshBoundingInfo?.({}); const q = m.getBoundingInfo().boundingBox; lo = lo ? B.Vector3.Minimize(lo, q.minimumWorld) : q.minimumWorld.clone(); hi = hi ? B.Vector3.Maximize(hi, q.maximumWorld) : q.maximumWorld.clone(); }
      if (!lo) return 'nothing to see';
      const c = lo.add(hi).scale(.5), v = new B.Vector3(.62, .46, -1).normalize(), f = v.scale(-1), rt = B.Vector3.Cross(B.Vector3.Up(), f).normalize(), up = B.Vector3.Cross(f, rt); let need = 0;
      const T = Math.tan(.25); for (const x of [lo.x, hi.x]) for (const y of [lo.y, hi.y]) for (const z of [lo.z, hi.z]) { const p = new B.Vector3(x, y, z).subtract(c); need = Math.max(need, Math.abs(B.Vector3.Dot(p, rt)) / T - B.Vector3.Dot(p, f), Math.abs(B.Vector3.Dot(p, up)) / T - B.Vector3.Dot(p, f)); }
      need *= .94; cam.minZ = Math.max(.01, need / 300); cam.maxZ = need * 6; cam.position = c.add(v.scale(need)); cam.setTarget(c);
      for (let i = 0; i < 4; i++) { s.render(); await new Promise((k) => setTimeout(k, 20)); }
      const o = document.createElement('canvas'); o.width = o.height = 176; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; s.render(); g.drawImage(eng.getRenderingCanvas(), 0, 0, 176, 176); return o.toDataURL('image/webp', .82);
    } catch (e) { return 'error ' + e.message; } finally { for (const m of [...root.getChildMeshes()]) m.dispose(); root.dispose(); }
  }, [t, GLB[t] || null]).catch((e) => 'error ' + e.message);
  if (r.startsWith('data:')) { fs.writeFileSync(path.join(OUT, t + '.webp'), Buffer.from(r.split(',')[1], 'base64')); ok++; } else bad.push(t + ': ' + r.slice(0, 120));
}
console.log(`${ok} of ${list.length} pictures`); if (bad.length) console.log(bad.join('\n')); await b.close(); srv.close();
