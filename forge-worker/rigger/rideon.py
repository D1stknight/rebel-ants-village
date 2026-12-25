# rideon (v2.68, the new villagers: runs with FORGE_UNDERLAYER): a piece added to a finished sculpt (Fennick's goatee,
# tools/npc-fennick-face.py) is a shell of its own, so the bones were guessed for it alone: the neck's, while the chin it sits
# on is the head's, and it would slide off the chin in a nod. Such a piece has one single texture point for all of its
# surface (Meshy's own shells never do); above the neck it takes the bones of the skin where it sits, all of it the same.
# Only skin weights change. usage: python3 rideon.py rig.glb      (in place)
import json, sys
import numpy as np
from headcloth import Glb, local
MIN = 40


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; jn = [nodes[i].get('name', '') for i in j['skins'][0]['joints']]
    par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    i = next(q for q, n in enumerate(nodes) if n.get('name') == 'mixamorig_Neck'); M = local(nodes[i])
    while i in par: i = par[i]; M = local(nodes[i]) @ M
    neck = M[1, 3]; out = []
    for p in (p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes'] and 'TEXCOORD_0' in p['attributes']):
        a = p['attributes']; V = g.view(a['POSITION'])[0].astype(float); U = g.view(a['TEXCOORD_0'])[0].astype(float); F = g.view(p['indices'])[0].astype(int).reshape(-1, 3)
        one = (np.ptp(U[F], axis=1).max(1) < 1e-6)
        if one.sum() < MIN: continue
        _, inv = np.unique(np.round(V, 5), axis=0, return_inverse=True); inv = inv.ravel(); lab = np.arange(inv.max() + 1); W = inv[F]
        while True:
            m = lab[W].min(1); q = lab.copy()
            for k in range(3): np.minimum.at(q, W[:, k], m)
            q = q[q]
            if (q == lab).all(): break
            lab = q
        L = lab[inv]; fl = L[F[:, 0]]; J, w = g.view(a['JOINTS_0'])[0].copy(), g.view(a['WEIGHTS_0'])[0].copy(); body = np.bincount(L).argmax(); B = np.nonzero(L == body)[0]; ch = 0
        for s in np.unique(fl[one]):
            me = np.nonzero(L == s)[0]
            if s == body or not one[fl == s].all() or len(me) < MIN or np.ptp(U[me], axis=0).max() > 1e-6 or V[me, 1].mean() < neck: continue
            # where it sits: the skin nearest its top fifth
            top = V[me][V[me, 1] > np.quantile(V[me, 1], .8)]; d = np.array([np.linalg.norm(V[B] - t, axis=1).min() for t in top[::max(1, len(top) // 12)]])
            near = B[np.unique([np.linalg.norm(V[B] - t, axis=1).argmin() for t in top[::max(1, len(top) // 12)]])]
            if d.min() > .03: continue
            D = np.zeros(len(jn)); np.add.at(D, J[near].ravel().astype(int), w[near].astype(float).ravel()); o = np.argsort(-D)[:4]; ww = D[o] / D[o].sum()
            J[me] = o; w[me] = ww if w.dtype.kind == 'f' else np.round(ww * np.iinfo(w.dtype).max); ch += len(me); out.append({'points': int(len(me)), 'bones': {jn[q][10:]: round(float(x), 2) for q, x in zip(o, ww) if x > .01}})
        if ch: g.write(a['JOINTS_0'], J); g.write(a['WEIGHTS_0'], w)
    if out: g.save(path)
    print('rideon', json.dumps({'pieces': out}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
