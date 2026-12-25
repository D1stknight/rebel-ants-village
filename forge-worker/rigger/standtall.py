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


class Clips:                                     # a rig's moves: joints in the world at every key, and keys written back
    def __init__(s, path):
        s.path = path; s.g = Glb(path); s.j = s.g.j; s.nodes = s.j['nodes']; s.par = {c: i for i, n in enumerate(s.nodes) for c in n.get('children', [])}; s.idx = {n.get('name'): i for i, n in enumerate(s.nodes)}
        s.uses = {}
        for an in s.j['animations']:
            for x in an['samplers']: s.uses[x['output']] = s.uses.get(x['output'], 0) + 1
        s.hips = s.idx[P + 'Hips']

    def chain(s, i):
        c = [i]
        while c[-1] in s.par: c.append(s.par[c[-1]])
        return c[::-1]

    def rest(s, i):
        M = np.eye(4)
        for k in s.chain(i): M = M @ local(s.nodes[k])
        return M[:3, 3]

    def tracks(s, an): return {(c['target']['node'], c['target']['path']): c for c in an['channels']}
    def times(s, an, tr): return s.g.view(an['samplers'][tr[(s.hips, 'rotation')]['sampler']]['input'])[0].astype(float).ravel()

    def sample(s, an, tr, i, path_, tm):
        nd = s.nodes[i]; d = {'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1]}[path_]
        if (i, path_) not in tr: return np.repeat(np.array(nd.get(path_, d), float)[None], len(tm), 0)
        x = an['samplers'][tr[(i, path_)]['sampler']]; v = s.g.view(x['output'])[0].astype(float); t = s.g.view(x['input'])[0].astype(float).ravel()
        if path_ == 'rotation':
            for k in range(1, len(v)):
                if v[k] @ v[k - 1] < 0: v[k] = -v[k]
        v = np.stack([np.interp(tm, t, v[:, c]) for c in range(v.shape[1])], 1)
        return v / np.linalg.norm(v, axis=1, keepdims=True) if path_ == 'rotation' else v

    def world(s, an, tr, i, tm):                 # (n,4) turn and (n,3) place of a node in every frame (uniform scale on the way)
        q = np.repeat(np.array([[0, 0, 0, 1.0]]), len(tm), 0); p = np.zeros((len(tm), 3)); sc = 1.0
        for k in s.chain(i):
            p = p + qrot(q, s.sample(an, tr, k, 'translation', tm) * sc); q = qmul(q, s.sample(an, tr, k, 'rotation', tm)); sc *= s.size(an, tr, k)
        return q, p, sc

    def size(s, an, tr, i):                      # (the moves shrink the boots to .85: footfix.py)
        c = tr.get((i, 'scale')); return float(s.g.view(an['samplers'][c['sampler']]['output'])[0].astype(float).mean()) if c else float(np.mean(s.nodes[i].get('scale') or [1]))

    def put(s, an, tr, i, path_, val):
        val = np.array(val)
        if path_ == 'rotation':
            for k in range(1, len(val)):
                if val[k] @ val[k - 1] < 0: val[k] = -val[k]
        val = val.astype(np.float32); c = tr.get((i, path_)); x = an['samplers'][c['sampler']] if c else None; acc = s.j['accessors']
        if x and s.uses[x['output']] == 1 and acc[x['output']]['count'] == len(val) and acc[x['output']]['componentType'] == 5126: s.g.write(x['output'], val); return
        an['samplers'].append({'input': an['samplers'][tr[(s.hips, 'rotation')]['sampler']]['input'], 'interpolation': 'LINEAR', 'output': s.g.append(val, 5126, 'VEC4' if path_ == 'rotation' else 'VEC3')})
        if c: c['sampler'] = len(an['samplers']) - 1
        else: an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': i, 'path': path_}})


def knee(H, K, A, H1, A1):                       # hip, knee, ankle -> the turns of thigh and shin that take the leg from H..A to H1..A1, the knee bending its own way
    a, b = np.linalg.norm(K - H, axis=1), np.linalg.norm(A - K, axis=1); v1 = A1 - H1; R = arc(A - H, v1); d = np.clip(np.linalg.norm(v1, axis=1), abs(a - b) + 1e-5, .9999 * (a + b))[:, None]
    e = v1 / np.linalg.norm(v1, axis=1, keepdims=True); k = qrot(R, K - H); side = k - (k * e).sum(1, keepdims=True) * e
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6); x = (a[:, None] ** 2 - b[:, None] ** 2 + d ** 2) / (2 * d); K1 = H1 + e * x + side * np.sqrt(np.maximum(a[:, None] ** 2 - x ** 2, 0))
    return qmul(arc(k, K1 - H1), R), qmul(arc(qrot(R, A - K), A1 - K1), R)


def main(path):
    r = Clips(path); par = r.par; rest = lambda b: r.rest(I[b]); tracks, times, world = r.tracks, r.times, r.world
    I = {b: r.idx[P + b] for b in ('Hips', 'Neck', 'Head') + tuple(s + b for s in ('Left', 'Right') for b in ('UpLeg', 'Leg', 'Foot'))}
    lean = lambda a, b: np.degrees(np.arctan2(b[..., 2] - a[..., 2], b[..., 1] - a[..., 1]))     # + = b in front of a
    mid = lambda f, b: (f('Left' + b) + f('Right' + b)) / 2
    parts = lambda f: (lean(mid(f, 'Foot'), mid(f, 'UpLeg')), lean(f('Hips'), f('Neck')))
    want = [float(x) for x in parts(rest)]
    anims = {a['name']: a for a in r.j['animations']}; idle = anims.get('idle')
    if idle is None: print('standtall: no idle'); return
    tr = tracks(idle); tm = times(idle, tr); has = [float(x.mean()) for x in parts(lambda b: world(idle, tr, I[b], tm)[1])]
    dL, dT = (0.0 if abs(w - h) < LEAST else float(np.clip(w - h, -m, m)) for w, h, m in zip(want, has, (LEGS, BACK)))
    note = {'rest': [round(x, 1) for x in want], 'idle': [round(x, 1) for x in has], 'legs': round(dL, 1), 'back': round(dT, 1)}
    if not dL and not dT: print('standtall', json.dumps(note)); return
    done = []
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
        for s_, H_, K, A in sides:
            th, sh = knee(H_, K, A, top(H_), A); uq, lq = qmul(th, W[s_ + 'UpLeg'][0]), qmul(sh, W[s_ + 'Leg'][0])
            new[(s_ + 'UpLeg', 'rotation')] = qmul(qinv(hq), uq); new[(s_ + 'Leg', 'rotation')] = qmul(qinv(uq), lq); new[(s_ + 'Foot', 'rotation')] = qmul(qinv(lq), W[s_ + 'Foot'][0])
        hp = U1 + qrot(T_, W['Hips'][1] - U) - np.array([0, drop, 0]); pq, pp, ps = PQ['Hips']
        new[('Hips', 'rotation')] = qmul(qinv(pq), hq); new[('Hips', 'translation')] = qrot(qinv(pq), hp - pp) / ps
        if dT:                                                                                                       # the head looks where it did: half at the neck, half at the head
            nq = qmul(h_, W['Neck'][0]); new[('Neck', 'rotation')] = qmul(qinv(qmul(T_, PQ['Neck'][0])), nq)
            new[('Head', 'rotation')] = qmul(qinv(qmul(nq, qmul(qinv(W['Neck'][0]), PQ['Head'][0]))), W['Head'][0])
        for (b, path_), v in new.items(): r.put(an, tr, I[b], path_, v)
        done.append(name)
    r.g.save(path); note['moves'] = len(done); print('standtall', json.dumps(note))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
