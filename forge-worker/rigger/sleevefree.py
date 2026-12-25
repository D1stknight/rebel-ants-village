# sleevefree (v2.77, the new villagers: with underlayer): what is inside a sleeve follows the arm. On the Keeper the cut end of the
# wrist, deep in his wide sleeve, came out held a third by the thigh and the hips next to it: the leg pulled it out through the cuff
# as a grey spike. Every point round the lower half of a forearm that the arm mostly holds gives what legs, hips, back or a skirt hold
# of it to that forearm. Only skin weights change.
# usage: python3 sleevefree.py rig.glb      (in place)
import json, sys
import numpy as np
from standtall import Clips, P


def main(path):
    r = Clips(path); g, j, nodes = r.g, r.j, r.nodes; joints = j['skins'][0]['joints']; names = [nodes[i].get('name', '') for i in joints]; done = {}
    own = {s: np.array([n.startswith(P + s) and ('Arm' in n or 'Hand' in n or 'Shoulder' in n) for n in names]) for s in ('Left', 'Right')}
    prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]; H = max(np.ptp(g.view(p['attributes']['POSITION'])[0][:, 1]) for p in prims)
    for p in prims:
        a = p['attributes']; V = g.view(a['POSITION'])[0].astype(float); J = g.view(a['JOINTS_0'])[0].copy(); W0 = g.view(a['WEIGHTS_0'])[0]
        if W0.dtype.kind != 'f': continue
        W = W0.astype(float); hit = 0
        for s in ('Left', 'Right'):
            E, K = r.rest(r.idx[P + s + 'ForeArm']), r.rest(r.idx[P + s + 'Hand']); d = K - E; L = np.linalg.norm(d); d = d / L; o = V - E; t = o @ d / L; off = np.linalg.norm(o - np.outer(o @ d, d), axis=1)
            hold = (W * own[s][J]).sum(1); q = np.where((t > .5) & (t < 1.1) & (off < .055 * H) & (hold > .35) & (hold < .995))[0]
            if not len(q): continue
            f = joints.index(r.idx[P + s + 'ForeArm']); w = W[q] * own[s][J[q]]; k = J[q].copy(); free = 1 - w.sum(1); at = np.where((k == f) & (w > 0), 1, 0); col = np.where(at.any(1), at.argmax(1), w.argmin(1)); i = np.arange(len(q)); k[i, col] = f; w[i, col] += free
            J[q] = k; W[q] = w / w.sum(1, keepdims=True); hit += len(q)
        if hit: g.write(a['JOINTS_0'], J); g.write(a['WEIGHTS_0'], W.astype(W0.dtype)); done[j['materials'][p.get('material', 0)].get('name', '')] = hit
    if done: g.save(path)
    print('sleevefree', json.dumps(done))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
