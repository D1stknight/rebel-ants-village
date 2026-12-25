# underlayer (v2.63, the new villagers: FORGE_UNDERLAYER): clothes in layers round the hips. An apron's pocket hangs from the
# spine, the skirt a centimetre behind it took more of the thigh's bone: with a leg forward the skirt came out through the pocket
# (Tilly, vil_tilly). Every point round the hips and the belly with another layer close in front of it (the insides of thin cloth
# too: they were the dark patch in her pocket) takes the bones of the point that covers it, so the layers move together; fading out down the thighs and into the open
# parts, so trouser legs still walk. Only skin weights change, never the shape, a colour or a move.
# usage: python3 underlayer.py rig.glb      (in place)
import json, sys
import numpy as np
import bpy                                       # noqa: F401 (mathutils comes with it)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from headcloth import Glb, local
GAP, LOW, HIGH = 0.045, 0.10, 0.16               # how far in front a layer counts; the band below the hips / above the waist (m, 1.8 m body)
P = 'mixamorig_'


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; sk = j['skins'][0]; jn = [nodes[i].get('name', '') for i in sk['joints']]
    par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    def at(b):
        i = next(q for q, n in enumerate(nodes) if n.get('name') == P + b); M = local(nodes[i])
        while i in par: i = par[i]; M = local(nodes[i]) @ M
        return M[:3, 3]
    hips, waist = at('Hips'), at('Spine1')
    prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]
    V, W, F, spans, o = [], [], [], [], 0
    for p in prims:
        a = p['attributes']; v = g.view(a['POSITION'])[0].astype(float); J = g.view(a['JOINTS_0'])[0].astype(int); w = g.view(a['WEIGHTS_0'])[0].astype(float)
        D = np.zeros((len(v), len(jn))); np.add.at(D, (np.arange(len(v))[:, None], J), w); D /= np.maximum(D.sum(1, keepdims=True), 1e-9)
        V.append(v); W.append(D); F.append(g.view(p['indices'])[0].astype(int).reshape(-1, 3) + o); spans.append((o, o + len(v))); o += len(v)
    V, W, F = map(np.concatenate, (V, W, F))
    arm = W[:, [i for i, n in enumerate(jn) if 'Arm' in n or 'Hand' in n]].sum(1)
    y0, y1 = hips[1] - LOW, waist[1] + HIGH
    near = (V[:, 1] > y0 - .05) & (V[:, 1] < y1 + .05) & (arm < .2)
    Fb = F[near[F].all(1)]; T = BVHTree.FromPolygons(V.tolist(), Fb.tolist())
    fn = np.cross(V[Fb[:, 1]] - V[Fb[:, 0]], V[Fb[:, 2]] - V[Fb[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    # the same place on a texture seam is one point here
    _, uniq, inv = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); nu = len(uniq)
    cov = np.zeros(nu); src = np.full(nu, -1)
    for q in np.nonzero(near[uniq])[0]:
        i = uniq[q]; v = V[i]; out = np.array([v[0], 0, v[2]]); r = np.linalg.norm(out)
        if r < .02: continue
        out /= r; f = None; y_ = Vector(out.tolist()); d0 = .0015      # the outermost layer facing out within GAP in front of it (thin
        for _ in range(8):                                             # cloth has an inside too: both sides follow the front)
            h = T.ray_cast(Vector((v + out * d0).tolist()), y_, GAP - d0)
            if h[0] is None: break
            d0 += h[3] + .0008
            if fn[h[2]] @ out > .15: f = h[2]; p_ = np.array(h[0])
            if d0 >= GAP: break
        if f is None: continue
        tri = Fb[f]; cov[q] = 1; src[q] = tri[np.argmin(np.linalg.norm(V[tri] - p_, axis=1))]
    if cov.sum() < 30: print('underlayer: no layers round the hips'); return
    # how much of the cover's bones: 1 under it, easing to 0 over some 4 cm toward the open parts and down the thighs
    E = np.unique(np.sort(np.concatenate([inv[F[:, [0, 1]]], inv[F[:, [1, 2]]], inv[F[:, [2, 0]]]]), 1), axis=0); E = E[E[:, 0] != E[:, 1]]
    deg = np.bincount(E.ravel(), minlength=nu).astype(float); ln = np.median(np.linalg.norm(V[uniq[E[:, 0]]] - V[uniq[E[:, 1]]], axis=1))
    Wu = np.zeros((nu, W.shape[1])); Wu[cov > 0] = W[src[cov > 0]]; own = W[uniq]; m = cov.copy()
    spread = lambda X: np.stack([np.bincount(E[:, 0], X[E[:, 1], c], nu) + np.bincount(E[:, 1], X[E[:, 0], c], nu) for c in range(X.shape[1])], 1)
    for _ in range(int(np.clip(round((.02 / ln) ** 2), 4, 40))):       # even out both, so neighbours never part
        s = spread(np.c_[m, Wu]); d = np.maximum(deg, 1)
        m2 = .5 * m + .5 * s[:, 0] / d; Wu = np.where(m2[:, None] > 1e-6, .5 * Wu + .5 * s[:, 1:] / d[:, None], 0); m = m2
    tgt = Wu / np.maximum(Wu.sum(1, keepdims=True), 1e-9)
    y = V[uniq][:, 1]; fade = np.clip((y - y0) / .08, 0, 1) * np.clip((y1 - y) / .05, 0, 1); fade = fade * fade * (3 - 2 * fade)
    k = np.clip(m * 1.6, 0, 1) * fade; k[arm[uniq] > .2] = 0; k[Wu.sum(1) < 1e-6] = 0
    new = own * (1 - k[:, None]) + tgt * k[:, None]
    ch = np.nonzero(k[inv] > .01)[0]
    for p, (a, b) in zip(prims, spans):
        c = ch[(ch >= a) & (ch < b)]
        if not len(c): continue
        J, w = (g.view(p['attributes'][x])[0].copy() for x in ('JOINTS_0', 'WEIGHTS_0'))
        D = new[inv[c]]; top = np.argsort(-D, 1)[:, :4]; ww = np.take_along_axis(D, top, 1); ww /= ww.sum(1, keepdims=True)
        J[c - a] = top; w = w.astype(np.float32) if w.dtype.kind == 'f' else w
        w[c - a] = ww if w.dtype.kind == 'f' else np.round(ww * np.iinfo(w.dtype).max)
        g.write(p['attributes']['JOINTS_0'], J); g.write(p['attributes']['WEIGHTS_0'], w)
    g.save(path); print('underlayer', json.dumps({'covered': int(cov.sum()), 'changed': int(len(ch)), 'band': [round(float(y0), 2), round(float(y1), 2)]}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
