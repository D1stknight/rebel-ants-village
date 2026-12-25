# bootfloor (v2.66, the new villagers: FORGE_BOOT_FLOOR): boots stay on the floor. The moves were recorded on small flat feet; a big
# boot reaches further, so its heel dug in when the foot landed and its tip when it pushed off (walk: Tilly 4 cm, Flint 5, Pip
# 6), and the checks noted it on nearly everyone. Every key is posed with the boot's own skin: where any of it is under the
# floor the ankle is raised by just that much and the knee follows (the boot keeps its tilt). What both boots are under the floor
# in every key lifts the whole body instead, so the knees stay as straight as they were. In the standing moves a boot that
# hovers a little is set down too.
# v2.69 (Miguel: "a small tick on the legs when in idle"): a leg that is nearly straight and could not reach lost its whole
# correction for that one key, and near straight a millimetre is degrees at the knee: Finn's knee jumped 6 degrees in a frame.
# Now the leg goes as far as it reaches, in the standing moves the knee's bend is eased over time, and a standing move that
# loops ends exactly where it starts (the last keys were 1-2 mm off the first).
# usage: python3 bootfloor.py rig.glb      (in place)
import json, sys
import numpy as np
from headcloth import local
from standtall import Clips, P, STAND, knee, qinv, qmat, qmul, qrot
LOOPS = ('idle', 'idle_looking', 'look_around', 'talking', 'talking2')
DEEP, DOWN = .12, .02                            # m on a 1.8 m body: the most a boot is raised, or set down in a standing move


def soft(x, up, loop):                           # no jerk: spread over a few keys, never less than needed where the boot has to go up
    pad = lambda v: np.r_[v[-5:-1], v, v[1:5]] if loop and len(v) > 5 else np.r_[[v[0]] * 4, v, [v[-1]] * 4]
    k = np.array([.12, .23, .3, .23, .12]); w = pad(x)
    if up: w = np.max([np.roll(w, i) for i in (-1, 0, 1)], 0)
    return np.convolve(w, k, 'same')[4:-4]


def ease(b, loop, sd=3.5):                       # the knee's bend over time without its small jumps
    n, h = len(b), 10; k = np.exp(-.5 * (np.arange(-h, h + 1) / sd) ** 2); k /= k.sum()
    if n <= 2 * h: return b
    w = np.r_[b[-h - 1:-1], b, b[1:h + 1]] if loop else np.r_[b[h:0:-1], b, b[-2:-h - 2:-1]]
    return np.convolve(w, k, 'valid')


def close(r, an, n):                              # the last key = the first: a small gap is spread over the whole move
    tr = r.tracks(an); g = r.g
    for (i, path_), c in list(tr.items()):
        if path_ == 'scale': continue
        x = an['samplers'][c['sampler']]; t = g.view(x['input'])[0].astype(float).ravel(); v = r.sample(an, tr, i, path_, t); m = len(t)
        if m < 20: continue
        f = ((t - t[0]) / (t[-1] - t[0]))[:, None]
        if path_ == 'rotation':
            e = v[0] if v[0] @ v[-1] >= 0 else -v[0]; D = qmul(e[None], qinv(v[-1:]))[0]; a = 2 * np.arccos(np.clip(D[3], -1, 1))
            if a < 1e-5 or a > np.radians(6): continue
            ax = D[:3] / np.sin(a / 2); q = np.c_[ax * np.sin(f * a / 2), np.cos(f * a / 2)]; r.put(an, tr, i, path_, qmul(q, v))
        elif np.abs(v[0] - v[-1]).max() < .05: r.put(an, tr, i, path_, v + (v[0] - v[-1]) * f)


def main(path):
    r = Clips(path); j, g = r.j, r.g; sk = j['skins'][0]; ibm = g.view(sk['inverseBindMatrices'])[0].astype(float).reshape(-1, 4, 4).transpose(0, 2, 1); names = [r.nodes[i].get('name', '') for i in sk['joints']]
    V, J, W = [], [], []
    for m in j['meshes']:
        for p in m['primitives']:
            a = p['attributes']
            if 'JOINTS_0' not in a: continue
            w = g.view(a['WEIGHTS_0'])[0].astype(float); V.append(g.view(a['POSITION'])[0].astype(float)); J.append(g.view(a['JOINTS_0'])[0].astype(int)); W.append(w)
    V, J, W = map(np.concatenate, (V, J, W)); W = W / W.sum(1, keepdims=True); floor, tall = V[:, 1].min(), np.ptp(V[:, 1]) / 2.1
    boots = {}
    for sd in ('Left', 'Right'):
        own = np.array([n in (P + sd + 'Foot', P + sd + 'ToeBase') for n in names]); i = np.where((W * own[J]).sum(1) > .5)[0]
        low = i[V[i, 1] < floor + .12 * (V[i, 1].max() - floor) + .015]; boots[sd] = low if len(low) < 900 else low[:: len(low) // 900 + 1]
        if len(low) < 20: print('bootfloor: no boots'); return
    I = {b: r.idx[P + b] for s in ('Left', 'Right') for b in (s + 'UpLeg', s + 'Leg', s + 'Foot')}; rep = {}
    for an in j['animations']:
        tr = r.tracks(an)
        if (r.hips, 'rotation') not in tr: continue
        tm = r.times(an, tr); n = len(tm); stand = an['name'] in STAND; cache = {}
        if n < 2: continue
        if an['name'] in LOOPS: close(r, an, n); tr = r.tracks(an)
        def mat(jn):
            if jn not in cache:
                q, p, s = r.world(an, tr, sk['joints'][jn], tm); M = np.zeros((n, 4, 4)); M[:, :3, :3] = qmat(q) * s; M[:, :3, 3] = p; M[:, 3, 3] = 1; cache[jn] = M @ ibm[jn]
            return cache[jn]
        def lowest(sel):
            X = np.zeros((n, len(sel))); v = np.c_[V[sel], np.ones(len(sel))]
            for c in range(J.shape[1]):
                for jn in np.unique(J[sel, c]):
                    q = np.where((J[sel, c] == jn) & (W[sel, c] > 0))[0]
                    if len(q): X[:, q] += W[sel[q], c] * (mat(jn)[:, 1] @ v[q].T)
            return X.min(1) - floor
        lows = {sd: lowest(sel) for sd, sel in boots.items()}; both = np.minimum(lows['Left'], lows['Right']); body = float(np.clip(-(both.mean() if stand else both.max()), 0, .06 * tall))
        if body > .001:
            pq, pp, ps = r.world(an, tr, r.par[r.hips], tm); hp = r.world(an, tr, r.hips, tm)[1] + [0, body, 0]; r.put(an, tr, r.hips, 'translation', qrot(qinv(pq), hp - pp) / ps); tr = r.tracks(an)
        hq = r.world(an, tr, r.par[I['LeftUpLeg']], tm)[0]; loop = np.abs(hq[0] - hq[-1]).max() < .06; note = []
        for sd, sel in boots.items():
            low = lows[sd] + body; lift = np.clip(-low, -DOWN * tall if stand else 0, DEEP * tall); lift[low > .03 * tall] = 0
            lift = soft(lift, not stand, loop); left = -(low + lift).min()
            if stand: lift = lift + max(0, left)
            else: lift = np.maximum(lift, np.clip(-low, 0, DEEP * tall))
            note += [round(-lows[sd].min() * 100, 1)]
            if np.abs(lift).max() < .002 and not stand: continue
            (uq0, H, _), (lq0, K, _), (fq0, A, _) = (r.world(an, tr, I[sd + b], tm) for b in ('UpLeg', 'Leg', 'Foot'))
            a, b = np.linalg.norm(K - H, axis=1), np.linalg.norm(A - K, axis=1); A1 = A + np.c_[np.zeros(n), lift, np.zeros(n)]; d1 = np.linalg.norm(A1 - H, axis=1)
            d = np.minimum(d1, np.maximum(.9995 * (a + b), np.linalg.norm(A - H, axis=1)))
            if stand:                                                                                             # eased as the knee's bend, not as a length
                bend = np.pi - np.arccos(np.clip((a ** 2 + b ** 2 - d ** 2) / (2 * a * b), -1, 1)); bend = ease(bend, loop); d = np.sqrt(np.maximum(a ** 2 + b ** 2 + 2 * a * b * np.cos(bend), 0))
            A1 = H + (A1 - H) * (d / d1)[:, None]
            th, sh = knee(H, K, A, H, A1); uq, lq = qmul(th, uq0), qmul(sh, lq0)
            for b, q in (('UpLeg', qmul(qinv(hq), uq)), ('Leg', qmul(qinv(uq), lq)), ('Foot', qmul(qinv(lq), fq0))): r.put(an, tr, I[sd + b], 'rotation', q)
        rep[an['name']] = note
    g.save(path); print('bootfloor', json.dumps({k: v for k, v in rep.items() if max(v) >= 1}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
