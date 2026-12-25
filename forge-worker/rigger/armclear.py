# armclear: the moves were recorded on a slim body. On a bulky one with a hood and a wide coat the hands sink into the
# pockets, the chest or the mask. Every frame of every clip is posed on the finished body, and where a hand or forearm is
# inside it (or nearer the face than a fist should be) the wrist is moved out along the body's surface; the elbow follows
# (two-bone IK), the hand keeps its own turn, two hands holding one thing move together. Only arm keys change.
# usage: python3 armclear.py rig.glb [moves.glb games.glb ...]      (in place; the first file has the body)
import json, os, sys
import numpy as np
from headcloth import Glb, local
from scipy.spatial import cKDTree
from scipy.ndimage import maximum_filter1d, gaussian_filter1d
HAND, FORE, FACE = 0.018, 0.004, 0.10          # room kept: hand to body, forearm to body, hand to head (m, 1.8 m body)
P = 'mixamorig_'

def qmat(q):
    x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)
def matq(R):
    from scipy.spatial.transform import Rotation as Ro; return Ro.from_matrix(R).as_quat()
def rot(ax, an):                                 # (N,3),(N,) -> (N,3,3)
    from scipy.spatial.transform import Rotation as Ro; return Ro.from_rotvec(ax * an[:, None]).as_matrix()
def unit(R): return R / np.linalg.norm(R, axis=-2, keepdims=True)
def between(a, b):
    a = a / np.linalg.norm(a, axis=1, keepdims=True); b = b / np.linalg.norm(b, axis=1, keepdims=True); c = np.cross(a, b); s = np.linalg.norm(c, axis=1); an = np.arctan2(s, (a * b).sum(1)); return rot(c / np.maximum(s, 1e-9)[:, None], an)

def P_(g, b):
    j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; i = next(q for q, n in enumerate(nodes) if n.get('name') == P + b); M = local(nodes[i])
    while i in par: i = par[i]; M = local(nodes[i]) @ M
    return M[:3, 3]

class Body:
    def __init__(s, g):
        j = g.j; s.names = [n.get('name', '') for n in j['nodes']]; sk = j['skins'][0]; s.jn = [s.names[i] for i in sk['joints']]; s.ibm = g.view(sk['inverseBindMatrices'])[0].astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)
        V, N, J, W, G = [], [], [], [], []
        s.F = []; nv_ = 0
        for m in j['meshes']:
            for p in m['primitives']:
                s.F.append(g.view(p['indices'])[0].astype(int).reshape(-1, 3) + nv_); nv_ += j['accessors'][p['attributes']['POSITION']]['count']; a = p['attributes']; v = g.view(a['POSITION'])[0].astype(float); V.append(v); N.append(g.view(a['NORMAL'])[0].astype(float)); J.append(g.view(a['JOINTS_0'])[0].astype(int)); W.append(g.view(a['WEIGHTS_0'])[0].astype(float)); G.append(np.full(len(v), j['materials'][p['material']]['name'].startswith('Glove')))
        s.F = np.concatenate(s.F)
        V, N, J, W, G = map(np.concatenate, (V, N, J, W, G)); W /= W.sum(1, keepdims=True)
        def share(f): m = np.array([f(n) for n in s.jn]); return (W * m[J]).sum(1)
        arm = share(lambda n: 'Arm' in n or 'Hand' in n); cape = share(lambda n: n.startswith('cloth_flap')); ant = share(lambda n: 'antenna' in n.lower()); rng = np.random.default_rng(3)
        def pick(m, n): i = np.where(m)[0]; return i if len(i) <= n else rng.choice(i, n, False)
        s.V, s.N, s.J, s.W = V, N, J, W; s.k = 1.0
        inner = np.zeros(len(V), bool)
        if os.environ.get('FORGE_UNDERLAYER'):   # v2.63 the new villagers: the outer surface only. Aprons and skirts are thin, with an inside a centimetre behind the outside, and the hand found its way between the two (Tilly)
            import bpy                           # noqa: F401 (mathutils comes with it)
            from mathutils import Vector; from mathutils.bvhtree import BVHTree
            c = np.nonzero((arm < .15) & (V[:, 1] > .4) & (np.hypot(V[:, 0], V[:, 2]) > .02))[0]; keep = np.zeros(len(V), bool); keep[c] = True; Fs = s.F[keep[s.F].all(1)]
            fn = np.cross(V[Fs[:, 1]] - V[Fs[:, 0]], V[Fs[:, 2]] - V[Fs[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); T = BVHTree.FromPolygons(V.tolist(), Fs.tolist())
            for i in c:
                out = np.array([V[i, 0], 0, V[i, 2]]); out /= np.linalg.norm(out); h = T.ray_cast(Vector((V[i] + out * .002).tolist()), Vector(out.tolist()), .06)
                inner[i] = h[0] is not None or N[i] @ out < -.3
        s.body = pick((arm < .15) & (cape < .1) & (ant < .1) & ~G & ~inner & (V[:, 1] > .45), 5000); nk = P_(g, 'Neck'); q = V[s.body]; s.isface = (q[:, 1] > nk[1] + .02) & (np.abs(q[:, 0]) < .17)      # by place, not by joint: a mask often hangs on the neck
        s.probe = {}
        for sd in ('Left', 'Right'):
            h = share(lambda n: n.startswith(P + sd + 'Hand')); f = share(lambda n: n == P + sd + 'ForeArm' or n == P + sd + 'ForeArmCuff'); a, b = pick(h > .9, 110), pick((f > .9), 70); s.probe[sd] = (np.r_[a, b], np.r_[np.full(len(a), True), np.full(len(b), False)])

def clear(path, B, log=True):
    g = Glb(path); j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; idx = {n.get('name'): i for i, n in enumerate(nodes)}; order = []
    def add(i): order.append(i); [add(c) for c in nodes[i].get('children', [])]
    [add(i) for i in range(len(nodes)) if i not in par]
    rest = {i: local(n) for i, n in enumerate(nodes)}; rep = []
    ji = [idx.get(n) for n in B.jn]
    att, off = {}, {}
    for nm, i in zip(B.jn, ji):
        if i is None:                            # a joint this file does not have rides its nearest one that it has
            u = B.idx[nm]; O = np.eye(4)
            while B.names[u] not in idx: O = local(B.nodes[u]) @ O; u = B.par[u]
            att[nm], off[nm] = B.names[u], O
    # cloth and cape joints a clips-only file does not have hang still from their parents: use the body's own file for those
    for an in j['animations']:
        tr = {}
        for c in an['channels']: tr[(c['target']['node'], c['target']['path'])] = an['samplers'][c['sampler']]
        s0 = tr.get((idx[P + 'LeftArm'], 'rotation'))
        if not s0: continue
        n = j['accessors'][s0['input']]['count']; tm = g.view(s0['input'])[0].astype(float).ravel()
        if n < 2 or any(j['accessors'][tr[(idx[P + sd + b], 'rotation')]['input']]['count'] != n for sd in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')): print('armclear: skipped', an['name']); continue
        def keys(s):
            v = g.view(s['output'])[0].astype(float)
            if len(v) == n: return v
            t_ = g.view(s['input'])[0].astype(float).ravel(); return np.stack([np.interp(tm, t_, v[:, q]) for q in range(v.shape[1])], 1)
        L = np.zeros((n, len(nodes), 4, 4)); q0 = {}
        for i in range(len(nodes)):
            nd = nodes[i]; t = np.repeat(np.array(nd.get('translation', [0, 0, 0]), float)[None], n, 0); r = np.repeat(np.array(nd.get('rotation', [0, 0, 0, 1]), float)[None], n, 0); sc = np.repeat(np.array(nd.get('scale', [1, 1, 1]), float)[None], n, 0)
            if (i, 'translation') in tr: t = keys(tr[(i, 'translation')])
            if (i, 'rotation') in tr: r = keys(tr[(i, 'rotation')])
            if (i, 'scale') in tr: sc = keys(tr[(i, 'scale')])
            L[:, i, :3, :3] = qmat(r) * sc[:, None, :]; L[:, i, :3, 3] = t; L[:, i, 3, 3] = 1; q0[i] = r
        M = np.zeros_like(L)
        for i in order: M[:, i] = M[:, par[i]] @ L[:, i] if i in par else L[:, i]
        def skin(sel, Mx):
            A = np.zeros((n, len(B.jn), 4, 4))
            for q, nm in enumerate(B.jn):
                i = ji[q]
                if i is None: i = idx[att[nm]]; A[:, q] = Mx[:, i] @ off[nm] @ B.ibm[q]
                else: A[:, q] = Mx[:, i] @ B.ibm[q]
            T = np.einsum('vk,nvkab->nvab', B.W[sel], A[:, B.J[sel]]); v = np.c_[B.V[sel], np.ones(len(sel))]; return np.einsum('nvab,vb->nva', T, v)[..., :3], np.einsum('nvab,vb->nva', T[..., :3, :3], B.N[sel])
        bv, bn = skin(B.body, M); bn /= np.linalg.norm(bn, axis=-1, keepdims=True) + 1e-9
        sh = {}; push = {}; dep = {}
        pv = {sd: skin(B.probe[sd][0], M)[0] for sd in ('Left', 'Right')}
        for sd in ('Left', 'Right'): push[sd] = np.zeros((n, 3))
        W3 = lambda b: M[:, idx[P + b], :3, 3]
        trees = [cKDTree(bv[t]) for t in range(n)]
        who = {'Left': [], 'Right': []}
        def solve(sd, p0):
            sel, ish = B.probe[sd]; el, wr = W3(sd + 'ForeArm'), W3(sd + 'Hand'); ax = wr - el; al = np.clip(np.einsum('nva,na->nv', pv[sd] - el[:, None], ax) / (ax ** 2).sum(1)[:, None], 0, 1); al[:, ish] = 1; first = np.zeros(n); out = p0.copy()
            def lacks(t, p):
                X = pv[sd][t] + al[t][:, None] * p; d, near = trees[t].query(X, k=4); v = X[:, None] - bv[t][near]; sd_ = (v * bn[t][near]).sum(-1).mean(1); nr = bn[t][near].mean(1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
                lack = np.where(ish, np.where(B.isface[near[:, 0]], FACE, HAND), FORE) - sd_; lack[d[:, 0] > .13] = 0; lack[al[t] < .55] = 0; return lack, nr, near
            for t in range(n):
                p = np.zeros(3)
                for it in range(10):
                    lack, nr, near = lacks(t, p); m = int(np.argmax(lack))
                    if it == 0: first[t] = max(0, lack.max()); who[sd].append(int(near[m, 0]))
                    if lack[m] <= .002: break
                    top = np.argsort(-lack)[:8]; top = top[lack[top] > .4 * lack[m]]; dr = (nr[top] * lack[top, None]).sum(0); dr /= np.linalg.norm(dr) + 1e-9; p = p + dr * min(lack[m], .035)
                    p *= min(1, .17 / max(np.linalg.norm(p), 1e-9))
                if p.any():                       # no farther than it has to
                    goal = max(.004, lacks(t, p)[0].max() + .002); lo, hi = 0., 1.
                    for _ in range(6):
                        mid = (lo + hi) / 2
                        if lacks(t, mid * p)[0].max() <= goal: hi = mid
                        else: lo = mid
                    p = p * hi
                out[t] = p
            return out, first
        for sd in push: push[sd], dep[sd] = solve(sd, push[sd])
        loop = max(np.abs(q0[i][0] - q0[i][-1]).max() for i in (idx[P + 'LeftArm'], idx[P + 'RightArm'], idx[P + 'Hips'])) < .06; mode = 'wrap' if loop else 'nearest'
        both = np.linalg.norm(W3('LeftHand') - W3('RightHand'), axis=1) < .24
        if both.mean() > .5 and an['name'].startswith(('sword_', 'game_chop', 'game_dig', 'game_hammer', 'game_rope')):                      # one thing in two hands
            s_ = np.where((np.linalg.norm(push['Left'], axis=1) > np.linalg.norm(push['Right'], axis=1))[:, None], push['Left'], push['Right']); push = {'Left': s_.copy(), 'Right': s_.copy()}
        raw = {sd: push[sd].copy() for sd in push}; done = None
        # v2.63 the new villagers: a correction that would jerk is tried again, slower and slower (Tilly's talking), before the move is left alone
        for wide in ((0, 1, 2) if os.environ.get('FORGE_UNDERLAYER') else (0,)):
            push = {sd: raw[sd].copy() for sd in raw}
            for sd in push:                           # no pops: the push swells and fades over a few frames
                c = push[sd]; w = min(9, n | 1) if n > 9 else 1
                if w > 1:
                    calm = 'idle' in an['name'] or wide > 0; far = 2.5 if wide == 2 else 1; ln = np.linalg.norm(c, axis=1); big = maximum_filter1d(ln, int(12 * far) * 2 + 1 if calm else 5, mode=mode); dirn = gaussian_filter1d(c, 15 * far if calm else 3, axis=0, mode=mode); dirn /= np.linalg.norm(dirn, axis=1, keepdims=True) + 1e-9; c = dirn * gaussian_filter1d(big, 12 * far if calm else 2, mode=mode)[:, None]
                push[sd] = c
            if max(np.linalg.norm(push[s], axis=1).max() for s in push) < .003: done = 'none'; break
            new = []
            for sd in push:
                iA, iF, iH = (idx[P + sd + b] for b in ('Arm', 'ForeArm', 'Hand')); a, b, c = M[:, iA, :3, 3], M[:, iF, :3, 3], M[:, iH, :3, 3]; t = c + push[sd]; la, lb = np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1); d = np.clip(np.linalg.norm(t - a, axis=1), 1e-3, (la + lb) * .995); d0 = np.linalg.norm(c - a, axis=1)
                ang = lambda z: np.arccos(np.clip((la ** 2 + lb ** 2 - z ** 2) / (2 * la * lb), -1, 1)); ax = np.cross(b - a, c - b); ax /= np.linalg.norm(ax, axis=1, keepdims=True) + 1e-9
                R1 = rot(ax, ang(d0) - ang(d)); c1 = b + np.einsum('nab,nb->na', R1, c - b); R2 = between(c1 - a, t - a)
                RA, RF, RH, RP = (unit(M[:, i, :3, :3]) for i in (iA, iF, iH, par[iA])); nA = R2 @ RA; nF = R2 @ R1 @ RF; T_ = lambda X: X.transpose(0, 2, 1)
                for i, q in ((iA, T_(RP) @ nA), (iF, T_(nA) @ nF), (iH, T_(nF) @ RH)):
                    o = matq(q); old = q0[i]; o *= np.sign((o * old).sum(1, keepdims=True) + 1e-12)
                    for z in range(1, n):
                        if (o[z] * o[z - 1]).sum() < 0: o[z] = -o[z]
                    new.append((tr[(i, 'rotation')]['output'], o, old))
            step = lambda q: np.degrees(2 * np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(1)), 0, 1))).max()
            if max(step(o) for _, o, _ in new) <= max(step(old) for _, _, old in new) + 14: done = 'ok'; break
        if done == 'none': rep.append((an['name'], 0, 0)); continue
        if done is None: print('armclear: would jerk, left as it was:', an['name']); continue
        for ai, o, _ in new: g.write(ai, o.astype(np.float32))
        if '--say' in sys.argv and an['name'] in ('fight_idle', 'idle'): [print(an['name'], sd, 'push', push[sd][0].round(3), 'deep', dep[sd][:3].round(3), 'at', B.V[B.body[who[sd][0]]].round(2), [(B.jn[J_], round(float(w_), 2)) for J_, w_ in zip(B.J[B.body[who[sd][0]]], B.W[B.body[who[sd][0]]]) if w_ > .1]) for sd in push]
        rep.append((an['name'], round(float(max(dep['Left'].max(), dep['Right'].max())), 3), round(float(max(np.linalg.norm(push[s], axis=1).max() for s in push)), 3)))
    g.save(path)
    if log: print('armclear', path.split('/')[-1], json.dumps([r for r in rep if r[2]]))

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x != '--say']; g = Glb(a[0]); B = Body(g); B.nodes = g.j['nodes']; B.par = {c: i for i, n in enumerate(B.nodes) for c in n.get('children', [])}; B.idx = {n.get('name'): i for i, n in enumerate(B.nodes)}
    for f in a: clear(f, B)
