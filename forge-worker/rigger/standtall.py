# standtall (v2.65, the new villagers: FORGE_STAND_TALL): they stand as they were sculpted. The standing moves keep the
# sculpt's own back, but set the legs upright like the actor's, while many of these sculpts stand with the hips well in front of
# the ankles (Tilly 15 deg, Flint 12, Pip 10): the whole figure tipped back. v2.64 turned the whole body forward about the ankles,
# and then the back leaned forward ("now she looks like shes leaning forward ... look at the difference between rest pose and
# idle"). Now legs and back are matched to the rest pose apart: the hips go forward over the feet by what the legs of idle lost,
# the back gets its own difference (mostly none), each foot stays exactly where and how it stands (the knees are solved again)
# and the head keeps looking where it did. Walk, run, jumps and dances stay as they are.
# usage: python3 standtall.py rig.glb      (in place)
import json, math, sys
import numpy as np
from headcloth import Glb, local
P = 'mixamorig_'
STAND = {'idle', 'idle_looking', 'look_around', 'talking', 'talking2', 'waving', 'wave_short', 'bow', 'pointing', 'nod_yes', 'shake_no', 'clapping', 'rallying', 'yelling'}
LEAST, LEGS, BACK = 1.0, 18.0, 8.0      # deg: smaller differences are left; the most the legs and the back are turned


def qmat(q):
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q): return q * np.array([-1, -1, -1, 1.0])


def qrot(q, v):
    u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)


def arc(a, b):                                   # the shortest turn from a to b, frame by frame
    a = a / np.linalg.norm(a, axis=-1, keepdims=True); b = b / np.linalg.norm(b, axis=-1, keepdims=True)
    q = np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1); return q / np.linalg.norm(q, axis=-1, keepdims=True)


def about_x(d, n):
    a = math.radians(d) / 2; return np.repeat(np.array([[math.sin(a), 0, 0, math.cos(a)]]), n, 0)


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; idx = {n.get('name'): i for i, n in enumerate(nodes)}
    I = {b: idx[P + b] for b in ('Hips', 'Neck', 'Head') + tuple(s + b for s in ('Left', 'Right') for b in ('UpLeg', 'Leg', 'Foot'))}
    def chain(i):
        c = [i]
        while c[-1] in par: c.append(par[c[-1]])
        return c[::-1]
    def tracks(an):
        t = {}
        for c in an['channels']: t[(c['target']['node'], c['target']['path'])] = c
        return t
    def sample(an, tr, i, path_, tm):
        nd = nodes[i]; d = {'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1]}[path_]
        if (i, path_) not in tr: return np.repeat(np.array(nd.get(path_, d), float)[None], len(tm), 0)
        s = an['samplers'][tr[(i, path_)]['sampler']]; v = g.view(s['output'])[0].astype(float); t = g.view(s['input'])[0].astype(float).ravel()
        if path_ == 'rotation':
            for k in range(1, len(v)):
                if v[k] @ v[k - 1] < 0: v[k] = -v[k]
        v = np.stack([np.interp(tm, t, v[:, c]) for c in range(v.shape[1])], 1)
        return v / np.linalg.norm(v, axis=1, keepdims=True) if path_ == 'rotation' else v
    def world(an, tr, i, tm):                    # (n,4) turn and (n,3) place of a node in every frame (uniform scale on the way)
        q = np.repeat(np.array([[0, 0, 0, 1.0]]), len(tm), 0); p = np.zeros((len(tm), 3)); s = 1.0
        for k in chain(i):
            p = p + qrot(q, sample(an, tr, k, 'translation', tm) * s); q = qmul(q, sample(an, tr, k, 'rotation', tm)); s *= float(np.mean(nodes[k].get('scale', [1])))
        return q, p, s
    def rest(b):
        M = np.eye(4)
        for k in chain(I[b]): M = M @ local(nodes[k])
        return M[:3, 3]
    lean = lambda a, b: np.degrees(np.arctan2(b[..., 2] - a[..., 2], b[..., 1] - a[..., 1]))     # + = b in front of a
    mid = lambda f, b: (f('Left' + b) + f('Right' + b)) / 2
    parts = lambda f: (lean(mid(f, 'Foot'), mid(f, 'UpLeg')), lean(f('Hips'), f('Neck')))
    want = [float(x) for x in parts(rest)]
    anims = {a['name']: a for a in j['animations']}; idle = anims.get('idle')
    if idle is None: print('standtall: no idle'); return
    def times(an, tr): return g.view(an['samplers'][tr[(I['Hips'], 'rotation')]['sampler']]['input'])[0].astype(float).ravel()
    tr = tracks(idle); tm = times(idle, tr); has = [float(x.mean()) for x in parts(lambda b: world(idle, tr, I[b], tm)[1])]
    dL, dT = (0.0 if abs(w - h) < LEAST else float(np.clip(w - h, -m, m)) for w, h, m in zip(want, has, (LEGS, BACK)))
    note = {'rest': [round(x, 1) for x in want], 'idle': [round(x, 1) for x in has], 'legs': round(dL, 1), 'back': round(dT, 1)}
    if not dL and not dT: print('standtall', json.dumps(note)); return
    done = []
    uses = {}
    for an in j['animations']:
        for s in an['samplers']: uses[s['output']] = uses.get(s['output'], 0) + 1
    def put(an, tr, i, path_, tm, val):
        val = val.astype(np.float32); c = tr.get((i, path_)); s = an['samplers'][c['sampler']] if c else None
        if s and uses[s['output']] == 1 and j['accessors'][s['output']]['count'] == len(val) and j['accessors'][s['output']]['componentType'] == 5126: g.write(s['output'], val); return
        an['samplers'].append({'input': an['samplers'][tr[(I['Hips'], 'rotation')]['sampler']]['input'], 'interpolation': 'LINEAR', 'output': g.append(val, 5126, 'VEC4' if path_ == 'rotation' else 'VEC3')})
        if c: c['sampler'] = len(an['samplers']) - 1
        else: an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': i, 'path': path_}})
    for name, an in anims.items():
        if name not in STAND: continue
        tr = tracks(an)
        if (I['Hips'], 'rotation') not in tr: continue
        tm = times(an, tr); W = {b: world(an, tr, i, tm) for b, i in I.items()}; PQ = {b: world(an, tr, par[I[b]], tm) for b in ('Hips', 'Neck', 'Head')}
        n = len(tm); L_, T_, h_ = about_x(dL, n), about_x(dT, n), about_x(dT / 2, n); at = lambda b: W[b][1]
        piv = mid(at, 'Foot').mean(0); U = mid(at, 'UpLeg'); U1 = piv + qrot(L_, U - piv); hq = qmul(T_, W['Hips'][0])
        new = {}; drop = 0.0
        sides = [(s_, at(s_ + 'UpLeg'), at(s_ + 'Leg'), at(s_ + 'Foot')) for s_ in ('Left', 'Right')]
        size = [(np.linalg.norm(K - H_, axis=1), np.linalg.norm(A - K, axis=1)) for _, H_, K, A in sides]
        top = lambda H_: U1 + qrot(T_, H_ - U) - np.array([0, drop, 0])
        while drop < .04 * W['Head'][1][:, 1].mean() and any((np.linalg.norm(A - top(H_), axis=1) > .9995 * (a + b)).any() for (_, H_, K, A), (a, b) in zip(sides, size)): drop += .0005 * W['Head'][1][:, 1].mean()   # both feet within reach
        for (s_, H_, K, A), (a, b) in zip(sides, size):
            H1 = top(H_); v0, v1 = A - H_, A - H1; R = arc(v0, v1); d = np.clip(np.linalg.norm(v1, axis=1), abs(a - b) + 1e-5, .9999 * (a + b))[:, None]
            e = v1 / np.linalg.norm(v1, axis=1, keepdims=True); k = qrot(R, K - H_); side = k - (k * e).sum(1, keepdims=True) * e
            side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6); x = (a[:, None] ** 2 - b[:, None] ** 2 + d ** 2) / (2 * d); K1 = H1 + e * x + side * np.sqrt(np.maximum(a[:, None] ** 2 - x ** 2, 0))
            uq = qmul(qmul(arc(k, K1 - H1), R), W[s_ + 'UpLeg'][0]); sh = qrot(R, A - K); lq = qmul(qmul(arc(sh, A - K1), R), W[s_ + 'Leg'][0])
            new[(s_ + 'UpLeg', 'rotation')] = qmul(qinv(hq), uq); new[(s_ + 'Leg', 'rotation')] = qmul(qinv(uq), lq); new[(s_ + 'Foot', 'rotation')] = qmul(qinv(lq), W[s_ + 'Foot'][0])
        hp = U1 + qrot(T_, W['Hips'][1] - U) - np.array([0, drop, 0]); pq, pp, ps = PQ['Hips']
        new[('Hips', 'rotation')] = qmul(qinv(pq), hq); new[('Hips', 'translation')] = qrot(qinv(pq), hp - pp) / ps
        if dT:                                                                                                       # the head looks where it did: half at the neck, half at the head
            nq = qmul(h_, W['Neck'][0]); new[('Neck', 'rotation')] = qmul(qinv(qmul(T_, PQ['Neck'][0])), nq)
            new[('Head', 'rotation')] = qmul(qinv(qmul(nq, qmul(qinv(W['Neck'][0]), PQ['Head'][0]))), W['Head'][0])
        for (b, path_), v in new.items():
            if path_ == 'rotation':
                for k in range(1, n):
                    if v[k] @ v[k - 1] < 0: v[k] = -v[k]
            put(an, tr, I[b], path_, tm, v)
        done.append(name)
    g.save(path); note['moves'] = len(done); print('standtall', json.dumps(note))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
