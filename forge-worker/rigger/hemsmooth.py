# hemsmooth (v2.71, the new villagers: with underlayer): a point of skin can follow four bones only. At a skirt's hem five and more
# share the cloth (hips, spine, both thighs, two skirt chains), the weakest were cut off, and which one that was changed from point to
# point: one followed the left thigh, its neighbour the right one, and the hem tore into spikes in every step (Berry, kid_berry).
# Below the hips the cloth now follows the hips (no spine), the nearer thigh only (by how much nearer it is, so none in the middle),
# and its skirt chains; evened out along the cloth, and brought down to four without a jump. Legs stay as they are.
# Only skin weights change. usage: python3 hemsmooth.py rig.glb      (in place)
import sys
import numpy as np
import bpy                                       # noqa: F401 (mathutils comes with it)
from headcloth import Glb, local
P = 'mixamorig_'
ss = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; jn = [nodes[i].get('name', '') for i in j['skins'][0]['joints']]; nj = len(jn)
    par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    def at(b):
        i = next(q for q, n in enumerate(nodes) if n.get('name') == P + b); M = local(nodes[i])
        while i in par: i = par[i]; M = local(nodes[i]) @ M
        return M[:3, 3]
    ix = lambda f: np.array([i for i, n in enumerate(jn) if f(n.replace(P, ''))], int)
    hip, spine, L, R, sk = ix(lambda n: n == 'Hips'), ix(lambda n: n.startswith('Spine')), ix(lambda n: n == 'LeftUpLeg'), ix(lambda n: n == 'RightUpLeg'), ix(lambda n: 'skirt' in n)
    if not len(sk): print('hemsmooth: no skirt'); return
    y1 = at('Hips')[1]; n_ = 0
    for p in [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]:
        a = p['attributes']; v = g.view(a['POSITION'])[0].astype(float); J, w = (g.view(a[x])[0].copy() for x in ('JOINTS_0', 'WEIGHTS_0')); f = w.astype(float); f /= np.maximum(f.sum(1, keepdims=True), 1e-9)
        W = np.zeros((len(v), nj)); np.add.at(W, (np.arange(len(v))[:, None], J), f)
        F = g.view(p['indices'])[0].astype(int).reshape(-1, 3)
        _, first, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); nu = len(first); U = W[first]; y = v[first, 1]
        cloth = U[:, np.r_[hip, spine, sk]].sum(1); C = ss((cloth - .25) / .2) * (y < y1 + .14); k = C * ss((y1 + .10 - y) / .10)
        if (k > .5).sum() < 50: continue
        X = U.copy(); X[:, hip[0]] += X[:, spine].sum(1); X[:, spine] = 0
        m = np.minimum(X[:, L[0]], X[:, R[0]]); X[:, L[0]] -= m; X[:, R[0]] -= m; X[:, hip[0]] += 2 * m
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E = np.unique(np.sort(inv[E], 1), axis=0); E = E[(E[:, 0] != E[:, 1]) & (C[E] > .02).all(1)]
        ln = np.median(np.linalg.norm(v[first][E[:, 0]] - v[first][E[:, 1]], axis=1)); use = np.nonzero(X[C > .02].max(0) > 0)[0]; Z = X[:, use]; c = C[E[:, 1]], C[E[:, 0]]
        d = np.bincount(E[:, 0], c[0], nu) + np.bincount(E[:, 1], c[1], nu)
        for _ in range(int(np.clip(round((.07 / ln) ** 2), 8, 260))):
            s = np.stack([np.bincount(E[:, 0], Z[E[:, 1], q] * c[0], nu) + np.bincount(E[:, 1], Z[E[:, 0], q] * c[1], nu) for q in range(Z.shape[1])], 1); Z = np.where(d[:, None] > 1e-6, .5 * Z + .5 * s / np.maximum(d, 1e-9)[:, None], Z)
        X[:, use] = Z
        N = U * (1 - k[:, None]) + X * k[:, None]; q = np.nonzero(k > .005)[0]
        # four bones without a jump: the fifth's share comes off the other four
        o = np.argsort(-N[q], 1); D = np.take_along_axis(N[q], o, 1); kk = k[q][:, None]; T = np.maximum(D[:, :4] - D[:, 4:5] * kk, 0); T /= np.maximum(T.sum(1, keepdims=True), 1e-9)
        oj = np.zeros((nu, 4), int); ow = np.zeros((nu, 4)); oj[q] = o[:, :4]; ow[q] = T; hit = np.zeros(nu, bool); hit[q] = True; c_ = np.nonzero(hit[inv])[0]
        J[c_] = oj[inv[c_]]; f[c_] = ow[inv[c_]]; n_ += len(c_)
        w[c_] = np.round(f[c_] * np.iinfo(w.dtype).max) if w.dtype.kind != 'f' else f[c_]
        g.write(a['JOINTS_0'], J); g.write(a['WEIGHTS_0'], w)
    if n_: g.save(path)
    print('hemsmooth: %d points of cloth evened out' % n_)


main(sys.argv[-1])
