# capecloth: a cape that hangs free of the back gets its own spring chains (cloth_flap_<k>_<s> under Spine2), so the
# cloth solver that already swings bandana tails swings the cape too. Runs on a finished rig GLB, after headcloth.
# The cape is found by walking the mesh up from its hem: it only counts when that walk stays on the sheet (never leaks
# into the body). Geometry, texture and every other weight stay as they are.
# usage: python3 capecloth.py in.glb out.glb [--report report.json]
import json, sys
import numpy as np
from headcloth import Glb, local
COLS, SEGS = 5, 4

def main(src, dst, report=None):
    g = Glb(src); j = g.j; nodes = j['nodes']
    def out(rep):
        print('capecloth:', json.dumps(rep)); g.save(dst)
        if report: json.dump(rep, open(report, 'w'))
        return rep
    par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; G = {}
    def glob(i):
        if i not in G: G[i] = (glob(par[i]) if i in par else np.eye(4)) @ local(nodes[i])
        return G[i]
    name = {n.get('name'): i for i, n in enumerate(nodes)}; skin = j['skins'][0]; joints = skin['joints']; jidx = {n: k for k, n in enumerate(joints)}
    spine = name['mixamorig_Spine2']; P = lambda n: glob(name['mixamorig_' + n])[:3, 3]
    IBM = g.view(skin['inverseBindMatrices'])[0].reshape(-1, 4, 4).transpose(0, 2, 1)
    hip, neck = P('Hips'), P('Neck'); k = np.linalg.norm(P('HeadTop_End') - hip) / 0.52 / 1.8
    prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]
    Vs = [g.view(p['attributes']['POSITION'])[0].astype(float) for p in prims]; off = np.cumsum([0] + [len(v) for v in Vs]); V = np.concatenate(Vs)
    J = np.concatenate([g.view(p['attributes']['JOINTS_0'])[0].astype(int) for p in prims]); W = np.concatenate([g.view(p['attributes']['WEIGHTS_0'])[0].astype(float) for p in prims])
    T = np.concatenate([g.view(p['indices'])[0].reshape(-1, 3).astype(np.int64) + off[i] for i, p in enumerate(prims)])
    _, wid = np.unique(np.round(V / 1e-5).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel(); nW = wid.max() + 1
    Q = np.zeros((nW, 3)); Q[wid] = V; TW = wid[T]
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    E0 = np.concatenate([TW[:, [0, 1]], TW[:, [1, 2]], TW[:, [2, 0]]])
    def sheet(top):
        ok = Q[:, 1] < top; E = E0[ok[E0].all(1)]; best = None
        _, lab = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (nW, nW)), directed=False)
        for c in np.unique(lab[ok]):
            m = ok & (lab == c); q = Q[m]
            if len(q) < 400 or (q[:, 2] > hip[2]).mean() > 0.05 or np.ptp(q[:, 1]) < 0.25 * k or np.ptp(q[:, 0]) < 0.2 * k: continue
            if best is None or m.sum() > best.sum(): best = m
        return best
    # the cape is sewn on somewhere between the shoulders and the armpits: the highest cut that leaves a sheet of its own
    for d in range(4, 26):
        top = P('LeftArm')[1] - 0.01 * d * k; best = sheet(top)
        if best is not None: break
    if best is None: return out({'cape': 0, 'why': 'no free sheet behind the back'})
    q = Q[best]; hem = np.percentile(q[:, 1], 2); n0 = len({n['name'].split('_')[2] for n in nodes if n.get('name', '').startswith('cloth_flap_')})
    xs = np.linspace(*np.percentile(q[:, 0], [8, 92]), COLS); ys = np.linspace(top + 0.0, hem, SEGS + 1); dx = xs[1] - xs[0]
    ibm, ids = [], []
    for c in range(COLS):
        prev, row = spine, []
        for s in range(SEGS + 1):
            near = (np.abs(q[:, 0] - xs[c]) < dx * .7) & (np.abs(q[:, 1] - ys[s]) < .06 * k)
            z = np.median(q[near, 2]) if near.sum() > 4 else np.median(q[np.argsort(np.hypot(q[:, 0] - xs[c], q[:, 1] - ys[s]))[:12], 2])
            L = np.linalg.inv(glob(prev)) @ np.array([xs[c], ys[s], z, 1.0])
            nodes.append({'name': f'cloth_flap_{n0 + c}_' + (str(s) if s < SEGS else 'end'), 'translation': [float(x) for x in L[:3]]}); ni = len(nodes) - 1
            nodes[prev].setdefault('children', []).append(ni); par[ni] = prev; joints.append(ni); ibm.append(np.linalg.inv(glob(ni))); row.append(len(joints) - 1); prev = ni
        ids.append(row)
    if len(joints) > 255: raise SystemExit('capecloth: too many joints')
    skin['inverseBindMatrices'] = g.append(np.concatenate([IBM, np.array(ibm)]).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), 5126, 'MAT4')
    sp = jidx[spine]; armj = {i for n, i in ((nodes[x].get('name', ''), y) for x, y in jidx.items()) if 'Arm' in n}
    for v in np.where(best[wid])[0]:
        x, y, _ = V[v]; u = np.clip((top - y) / (top - hem), 0, 1) * SEGS; f = np.clip((x - xs[0]) / dx, 0, COLS - 1); c0 = min(int(f), COLS - 2); fx = f - c0
        s0 = int(np.clip(np.floor(u - .5), 0, SEGS - 1)); s1 = min(s0 + 1, SEGS - 1); fy = np.clip(u - .5 - s0, 0, 1) if u > .5 else 0
        a = np.clip(u / .5, 0, 1); w = {}                                      # the sewn edge keeps the weights it had
        for c, wc in ((c0, 1 - fx), (c0 + 1, fx)):
            for s, ws in ((s0, 1 - fy), (s1, fy)): w[ids[c][s]] = w.get(ids[c][s], 0) + wc * ws * a
        for jj, ww in zip(J[v], W[v]): jj = sp if jj in armj else jj; w[jj] = w.get(jj, 0) + ww * (1 - a)   # an arm never holds the cape
        t = sorted(w.items(), key=lambda t: -t[1])[:4]; S = sum(b for _, b in t); J[v] = [t[i][0] if i < len(t) else 0 for i in range(4)]; W[v] = [t[i][1] / S if i < len(t) else 0 for i in range(4)]
    for i, p in enumerate(prims):
        g.write(p['attributes']['JOINTS_0'], J[off[i]:off[i + 1]].astype(np.uint8)); g.write(p['attributes']['WEIGHTS_0'], W[off[i]:off[i + 1]].astype(np.float32))
    try:                                                                       # v2.55 the sewn edge: no step under a raised arm, no slits by the hood
        import copy, capeseam
        keep = (copy.deepcopy(g.j), bytearray(g.bin)); capeseam.seam(g); capeseam.close(g); capeseam.calm(g)
    except Exception as e: g.j, g.bin = keep; print('capeseam failed (non-fatal)', e)
    return out({'cape': int(best.sum()), 'chains': COLS, 'top': round(float(top), 3), 'hem': round(float(hem), 3), 'width': round(float(np.ptp(q[:, 0])), 3)})

if __name__ == '__main__':
    a = sys.argv[1:]; main(a[0], a[1], a[a.index('--report') + 1] if '--report' in a else None)
