# standtall (v2.64, the new villagers: FORGE_STAND_TALL): the balance they were sculpted with. Many of them are drawn a little
# forward over their feet (Tilly: her head 3 deg in front of her ankles, the legs slanting back). The standing moves set the
# legs upright like the actor's, and as the upper body keeps its own line, the whole figure tipped back (Tilly 6 deg, Flint and
# Pip 4: "her body is now leaning back when idle and not straight"). Here every standing move turns the body forward about the
# ankles by what idle lost; the feet stay flat where they are and the head keeps looking where it did. Walk, run, jumps and
# dances stay as they are; a body that did not tip back is left alone.
# usage: python3 standtall.py rig.glb      (in place)
import json, math, sys
import numpy as np
from headcloth import Glb, local
P = 'mixamorig_'
STAND = {'idle', 'idle_looking', 'look_around', 'talking', 'talking2', 'waving', 'wave_short', 'bow', 'pointing', 'nod_yes', 'shake_no', 'clapping', 'rallying', 'yelling'}
LEAST, MOST = 1.5, 9.0      # deg


def qmat(q):
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q): return q * np.array([-1, -1, -1, 1.0])


def qrot(q, v):
    u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)


def main(path):
    g = Glb(path); j = g.j; nodes = j['nodes']; par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; idx = {n.get('name'): i for i, n in enumerate(nodes)}
    I = {b: idx[P + b] for b in ('Hips', 'Neck', 'Head', 'LeftFoot', 'RightFoot')}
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
    lean = lambda an, hd: np.degrees(np.arctan2(hd[..., 2] - an[..., 2], hd[..., 1] - an[..., 1]))     # + = the head in front of the ankles
    want = float(lean((rest('LeftFoot') + rest('RightFoot')) / 2, rest('Head')))
    anims = {a['name']: a for a in j['animations']}; idle = anims.get('idle')
    if idle is None: print('standtall: no idle'); return
    def times(an, tr): return g.view(an['samplers'][tr[(I['Hips'], 'rotation')]['sampler']]['input'])[0].astype(float).ravel()
    tr = tracks(idle); tm = times(idle, tr); has = float(lean((world(idle, tr, I['LeftFoot'], tm)[1] + world(idle, tr, I['RightFoot'], tm)[1]) / 2, world(idle, tr, I['Head'], tm)[1]).mean())
    d = want - has
    if d < LEAST: print('standtall', json.dumps({'sculpt': round(want, 1), 'idle': round(has, 1), 'turned': 0})); return
    d = min(d, MOST); a = math.radians(d); Q = np.array([math.sin(a / 2), 0, 0, math.cos(a / 2)]); H = np.array([math.sin(a / 4), 0, 0, math.cos(a / 4)]); done = []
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
        tm = times(an, tr); W = {b: world(an, tr, i, tm) for b, i in I.items()}; PQ = {b: world(an, tr, par[I[b]], tm) for b in I}
        n = len(tm); q_ = np.repeat(Q[None], n, 0); h_ = np.repeat(H[None], n, 0); piv = ((W['LeftFoot'][1] + W['RightFoot'][1]) / 2).mean(0)
        hq, hp = qmul(q_, W['Hips'][0]), piv + qrot(q_, W['Hips'][1] - piv)
        pq, pp, ps = PQ['Hips']; new = {('Hips', 'rotation'): qmul(qinv(pq), hq), ('Hips', 'translation'): qrot(qinv(pq), hp - pp) / ps}
        for b in ('LeftFoot', 'RightFoot'): new[(b, 'rotation')] = qmul(qinv(qmul(q_, PQ[b][0])), W[b][0])          # flat as before
        nq = qmul(h_, W['Neck'][0]); new[('Neck', 'rotation')] = qmul(qinv(qmul(q_, PQ['Neck'][0])), nq)                # half the turn back at the neck, half at the head
        new[('Head', 'rotation')] = qmul(qinv(qmul(nq, qmul(qinv(W['Neck'][0]), PQ['Head'][0]))), W['Head'][0])
        for (b, path_), v in new.items():
            if path_ == 'rotation':
                for k in range(1, n):
                    if v[k] @ v[k - 1] < 0: v[k] = -v[k]
            put(an, tr, I[b], path_, tm, v)
        done.append(name)
    g.save(path); print('standtall', json.dumps({'sculpt': round(want, 1), 'idle': round(has, 1), 'turned': round(d, 1), 'moves': len(done)}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
