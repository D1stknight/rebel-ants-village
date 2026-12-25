# capeseam: the strip where a cape is sewn to the shoulders. The part of the cape above the cut still rode the arm while
# the sheet under it hangs from the chest: a raised arm tore a step into it. The back layer hands its arm weight to the
# chest, then weights are evened out over the strip (and points that share a place share weights, so nothing cracks).
# usage: python3 capeseam.py in.glb out.glb      (a rig with cloth_flap chains under Spine2)
import json, sys
import numpy as np
from headcloth import Glb, local
from scipy.sparse import coo_matrix, diags

def seam(g, log=True):
    j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; G = {}
    def glob(i):
        if i not in G: G[i] = (glob(par[i]) if i in par else np.eye(4)) @ local(nodes[i])
        return G[i]
    name = {n.get('name'): i for i, n in enumerate(nodes)}; joints = j['skins'][0]['joints']; jidx = {n: k for k, n in enumerate(joints)}; nJ = len(joints)
    P = lambda n: glob(name['mixamorig_' + n])[:3, 3]
    capej = [jidx[i] for i, n in enumerate(nodes) if n.get('name', '').startswith('cloth_flap_') and i in jidx and nodes[par[i]].get('name') != 'mixamorig_Head']
    prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]
    A = [(p['attributes'], g.view(p['attributes']['POSITION'])[0].astype(float)) for p in prims]; off = np.cumsum([0] + [len(v) for _, v in A]); V = np.concatenate([v for _, v in A]); N = np.concatenate([g.view(a['NORMAL'])[0].astype(float) for a, _ in A])
    J = np.concatenate([g.view(a['JOINTS_0'])[0].astype(int) for a, _ in A]); W = np.concatenate([g.view(a['WEIGHTS_0'])[0].astype(float) for a, _ in A])
    body = np.concatenate([np.full(len(v), j['materials'][p['material']]['name'].startswith('Material')) for p, (_, v) in zip(prims, A)])
    T = np.concatenate([g.view(p['indices'])[0].reshape(-1, 3).astype(np.int64) + off[i] for i, p in enumerate(prims)])
    _, wid = np.unique(np.round(V / 2e-4).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel(); n = wid.max() + 1; cnt = np.bincount(wid, minlength=n)
    D = np.zeros((n, nJ)); [np.add.at(D, (wid, J[:, k]), W[:, k]) for k in range(4)]; D /= D.sum(1, keepdims=True)
    Q = np.zeros((n, 3)); Q[wid] = V; NN = np.zeros((n, 3)); np.add.at(NN, wid, N); NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9; bd = np.zeros(n, bool); bd[wid[body]] = True
    TW = wid[T]; E = np.concatenate([TW[:, [0, 1]], TW[:, [1, 2]], TW[:, [2, 0]]]); E = E[E[:, 0] != E[:, 1]]; M = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)).tocsr(); M = ((M + M.T) > 0).astype(float)
    cape = D[:, capej].sum(1); sh = P('LeftArm'); k = 1.0; top = Q[cape > .5][:, 1].max(); arms = [jidx[i] for i, x in enumerate(nodes) if i in jidx and 'Arm' in x.get('name', '')]; sp = jidx[name['mixamorig_Spine2']]
    # the back layer above the cut: walk up from the sheet over faces that look back
    on = cape > .5; ok = bd & (Q[:, 1] > top - .03) & (Q[:, 1] < sh[1] + .02) & (NN[:, 2] < -.25) & (Q[:, 2] < sh[2] - .03)
    for _ in range(80):
        nx = (M @ on.astype(float) > 0) & ok & ~on
        if not nx.any(): break
        on |= nx
    up = on & (cape <= .5); f = np.where(up, np.clip((sh[1] + .02 - Q[:, 1]) / .05, 0, 1), 0); take = D[:, arms] * f[:, None]; D[:, arms] -= take; D[:, sp] += take.sum(1)
    # even out: strongest at the seam, fading over 9 cm; the glove, the hood and the free cape keep theirs
    near = on.copy()
    dist = np.full(n, 99.); src = up | ((cape > .02) & (Q[:, 1] > top - .06)); fr = src; dist[fr] = 0
    from scipy.spatial import cKDTree
    dd = cKDTree(Q[src]).query(Q, distance_upper_bound=.12)[0]; lam = np.where(bd, np.clip(1 - dd / .09, 0, 1), 0); lam[~np.isfinite(dd)] = 0
    headj = jidx[name['mixamorig_Head']]; lam *= 1 - np.clip(D[:, headj] * 2, 0, 1)
    L = diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M; idx = np.where(lam > 0)[0]; Ls = L[idx]
    for _ in range(45): D[idx] = D[idx] * (1 - .7 * lam[idx, None]) + (Ls @ D) * (.7 * lam[idx, None])
    ch = np.zeros(n, bool); ch[idx] = True; ch |= up; ch |= bd & (cnt > 1)
    o = np.argsort(-D, 1)[:, :4]; w4 = np.take_along_axis(D, o, 1); w4 /= w4.sum(1, keepdims=True); m = ch[wid]; J[m] = o[wid[m]]; W[m] = w4[wid[m]]
    for i, (a, _) in enumerate(A): g.write(a['JOINTS_0'], J[off[i]:off[i + 1]].astype(np.uint8)); g.write(a['WEIGHTS_0'], W[off[i]:off[i + 1]].astype(np.float32))
    if log: print('capeseam:', json.dumps({'back': int(up.sum()), 'evened': int(len(idx)), 'top': round(float(top), 3)}))

def close(g, log=True):
    """The rig cut a few joining faces between the hood and the shoulder armour; a raised arm shows them as black slits.
    Each open loop there is closed with faces in its border's own colour."""
    j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    def glob(i): return (glob(par[i]) if i in par else np.eye(4)) @ local(nodes[i])
    name = {n.get('name'): i for i, n in enumerate(nodes)}; C = [glob(name['mixamorig_' + q])[:3, 3] for q in ('LeftArm', 'RightArm')]
    p = [q for m in j['meshes'] for q in m['primitives'] if 'JOINTS_0' in q['attributes'] and j['materials'][q['material']]['name'].startswith('Material')][0]; at = p['attributes']
    V = g.view(at['POSITION'])[0].astype(float); T = g.view(p['indices'])[0].reshape(-1, 3).astype(np.int64); _, wid = np.unique(np.round(V / 1e-5).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel()
    TW = wid[T]; Q = np.zeros((wid.max() + 1, 3)); Q[wid] = V; rep = np.zeros(wid.max() + 1, int); rep[wid] = np.arange(len(V)); ed = {}
    for f in TW:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): ed[(a, b)] = ed.get((a, b), 0) + 1
    nxt = {}
    for (a, b) in ed:
        if (b, a) not in ed: nxt.setdefault(b, []).append(a)          # walk the hole against its border faces: new faces look the same way
    new, loops = [], 0
    while nxt:
        s = next(iter(nxt)); path = [s]; pos = {s: 0}
        while True:
            u = path[-1]; o = nxt.get(u)
            if not o: path = None; nxt.pop(u, None); break
            v = o.pop()
            if not o: nxt.pop(u)
            if v in pos: loop = path[pos[v]:]; rest = path[:pos[v]]; [nxt.setdefault(a, []).append(b) for a, b in zip(rest, rest[1:] + [v])] if rest else None; path = loop; break
            pos[v] = len(path); path.append(v)
        if not path or len(path) < 3 or min(np.linalg.norm(Q[path].mean(0) - c) for c in C) > .16 or len(path) > 200: continue
        loops += 1; L = list(path)
        while len(L) > 3:                                                # always the shortest bridge: a slit zips up along itself
            n = len(L); d = [np.linalg.norm(Q[L[i - 1]] - Q[L[(i + 1) % n]]) for i in range(n)]; i = int(np.argmin(d)); new.append((L[i - 1], L[i], L[(i + 1) % n])); L.pop(i)
        new.append(tuple(L))
    new = [t for t in new if len(set(t)) == 3]
    if new:
        src = np.array([[rep[t[0]], rep[t[1]], rep[t[2]]] for t in new]); n0 = len(V)
        for k, ai in list(at.items()):
            arr, _ = g.view(ai); add = arr[src.ravel()].copy()
            if k.startswith('TEXCOORD'): add = np.repeat(arr[src[:, 0]], 3, 0)      # one colour a face: its corners can sit in different places of the picture
            acc = j['accessors'][ai]; ni = g.append(np.concatenate([arr, add]), acc['componentType'], acc['type'])
            if acc.get('normalized'): j['accessors'][ni]['normalized'] = True
            if k == 'POSITION': q = np.concatenate([arr, add]); j['accessors'][ni]['min'] = [float(x) for x in q.min(0)]; j['accessors'][ni]['max'] = [float(x) for x in q.max(0)]
            at[k] = ni
        p['indices'] = g.append(np.concatenate([T.ravel(), n0 + np.arange(len(new) * 3)]).astype(np.uint32), 5125, 'SCALAR')
    if log: print('capeseam: closed', loops, 'holes with', len(new), 'faces')

SWAY = 0.3
def calm(g, k=SWAY):
    """A cape that follows its springs whole flies about at every step and hangs open while he stands. Part of every point
    stays with the back, so it sways."""
    j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; joints = j['skins'][0]['joints']; sp = next(q for q, i in enumerate(joints) if nodes[i]['name'] == 'mixamorig_Spine2'); cj = set()
    for q, i in enumerate(joints):
        u = i
        while nodes[u].get('name', '').startswith('cloth_flap_'): u = par[u]
        if u != i and nodes[u]['name'] == 'mixamorig_Spine2': cj.add(q)
    if j.get('asset', {}).get('extras', {}).get('capeCalm'): return
    for m in j['meshes']:
        for p in m['primitives']:
            a = p['attributes']; J = g.view(a['JOINTS_0'])[0].astype(int); W = g.view(a['WEIGHTS_0'])[0].astype(float); W /= W.sum(1, keepdims=True); C = np.isin(J, list(cj)) & (W > 0)
            for v in np.where(C.any(1))[0]:
                w = {}
                for q in range(4):
                    if W[v, q] > 0: f = k if C[v, q] else 1; w[J[v, q]] = w.get(J[v, q], 0) + W[v, q] * f; w[sp] = w.get(sp, 0) + W[v, q] * (1 - f)
                t = sorted(w.items(), key=lambda t: -t[1])[:4]; S = sum(b for _, b in t); J[v] = [t[i][0] if i < len(t) else 0 for i in range(4)]; W[v] = [t[i][1] / S if i < len(t) else 0 for i in range(4)]
            g.write(a['JOINTS_0'], J.astype(np.uint8)); g.write(a['WEIGHTS_0'], W.astype(np.float32))
    j.setdefault('asset', {}).setdefault('extras', {})['capeCalm'] = k

if __name__ == '__main__':
    g = Glb(sys.argv[1])
    if '--calm' in sys.argv: calm(g)
    else: seam(g); close(g); calm(g)
    g.save(sys.argv[2])
