# collarfree (v2.70, the new villagers: with underlayer): a big head hangs right over the shoulders, and the collar's edge out there
# took part of the head's bone: with every nod and turn the cloth stood up in points on the shoulders (Rowan, kid_rowan: .43 of the
# head on a shoulder point). Cloth that belongs to the shoulders, the arms or the chest and lies away from the neck lets go of the
# head and the neck. A stray speck of cloth held by the head alone (a small island among cloth) takes the bones of the cloth
# beside it. Only skin weights change, never the shape, a colour or a move.
# usage: python3 collarfree.py rig.glb      (in place)
import sys
import numpy as np
import bpy                                       # noqa: F401 (mathutils comes with it)
from headcloth import Glb, local
P = 'mixamorig_'


def specks(v, F, held):
    # the head-held points that hang together in a small bunch only, not the head itself
    _, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); inv = inv.ravel(); h = np.zeros(inv.max() + 1, bool); h[inv[held]] = True
    E = inv[np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])]; E = E[h[E].all(1)]; lab = np.arange(len(h))
    while True:
        m = np.minimum(lab[E[:, 0]], lab[E[:, 1]]); new = lab.copy(); np.minimum.at(new, E[:, 0], m); np.minimum.at(new, E[:, 1], m); new = new[new]
        if (new == lab).all(): break
        lab = new
    n = np.bincount(lab[h], minlength=len(h)); return held & (n[lab[inv]] < .02 * max(n.max(), 1)) & (n[lab[inv]] < 80)


ss = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; jn = [nodes[i].get('name', '') for i in j['skins'][0]['joints']]
    par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    def at(b):
        i = next(q for q, n in enumerate(nodes) if n.get('name') == P + b); M = local(nodes[i])
        while i in par: i = par[i]; M = local(nodes[i]) @ M
        return M[:3, 3]
    neck, head = at('Neck'), at('Head'); up = np.isin(jn, [P + 'Head', P + 'Neck']); body = np.array([n[len(P):].startswith(('Spine', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm')) for n in jn])
    wide = abs(at('LeftArm')[0] - neck[0]); n_ = 0; most = 0.
    for p in [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]:
        a = p['attributes']; v = g.view(a['POSITION'])[0].astype(float); J, w = (g.view(a[x])[0].copy() for x in ('JOINTS_0', 'WEIGHTS_0')); f = w.astype(float); f /= np.maximum(f.sum(1, keepdims=True), 1e-9)
        hd, bd = (f * up[J]).sum(1), (f * body[J]).sum(1)
        k = ss((abs(v[:, 0] - neck[0]) - .55 * wide) / (.4 * wide)) * ss((bd - .15) / .25) * (v[:, 1] < head[1] + .06); c = np.nonzero((k * hd > .01) & (bd > .1))[0]
        F = g.view(p['indices'])[0].astype(int).reshape(-1, 3); far = (abs(v[:, 0] - neck[0]) > .55 * wide) & (v[:, 1] < head[1] + .06)
        q = np.nonzero(specks(v, F, hd > .3) & far)[0]; ok = np.nonzero((hd < .1) & (bd > .5) & far)[0]
        if not len(c) and not len(q): continue
        f[c] = np.where(up[J[c]], f[c] * (1 - k[c])[:, None], f[c]); f[c] /= f[c].sum(1, keepdims=True); n_ += len(c); most = max([most, *(k * hd)[c].tolist()])
        if len(q) and len(ok) and f.dtype == float:
            near = ok[np.argmin(((v[q][:, None] - v[ok][None]) ** 2).sum(2), 1)]; J[q] = J[near]; f[q] = f[near]; c = np.union1d(c, q); n_ += len(q); g.write(a['JOINTS_0'], J)
        sc = {'uint8': 255, 'uint16': 65535}.get(w.dtype.name, 1); w[c] = np.round(f[c] * sc) if sc > 1 else f[c]; g.write(a['WEIGHTS_0'], w)
    if n_: g.save(path)
    print('collarfree: %d points let go of the head (up to %.2f)' % (n_, most))


main(sys.argv[-1])
