# addcape (v2.73, FORGE_ADD_CAPE: only the Sheriff, npc sher_sheriff): a cape of his own on a finished rig, the way a weapon is
# added (Miguel, Dec 25: "isnt easier to add the cape after the fact like a weapon is added?"). Black with a red and gold edge, from
# under his collar to his knees, after his own back picture. It hangs on bones of its own under Spine2 (cape_<column>_<row>), and its
# movement is written into every move: each piece hangs down, pushed back by whatever of his back, coat and legs is in its way, and
# trails when he walks and runs. (Not cloth_flap_..: the springs in the game would let his legs through a cape this close.)
# usage: python3 addcape.py rig.glb      (in place)
import io, json, math, sys
import numpy as np
from headcloth import Glb, local
from standtall import Clips, qmat, qmul, qinv, qrot, arc, P
COLS, SEGS = 7, 5
TOP, HEM, WT, WH = .674, .288, .082, .166        # of his height: where it starts and ends, half its width up there and down there
OFF = .010                                        # how far it stays off him
TRAIL = {'walk': (.12, .035, 2), 'run': (.34, .06, 2)}   # leaning back, swaying by, how often in one round of the move


def smooth(x, sd, loop):
    r = int(3 * sd) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / sd) ** 2); k /= k.sum(); n = len(x)
    if n < 3: return x
    ix = np.arange(-r, n + r); ix = np.mod(ix, n - 1) if loop else np.clip(ix, 0, n - 1); y = x[ix]
    m = np.stack([y[r + d:r + d + n] for d in (-3, -2, -1, 0, 1, 2, 3)]).max(0) if n > 7 else y[r:r + n]     # a leg swinging back is made room for a little early
    y = m[ix]; return np.stack([(k[:, None] * y[i:i + 2 * r + 1].reshape(2 * r + 1, -1)).sum(0) for i in range(n)]).reshape(x.shape)


def across(x):                                    # neighbouring columns move together
    y = np.pad(x, ((0, 0), (1, 1)), 'edge'); return np.maximum(x, .25 * y[:, :-2] + .5 * y[:, 1:-1] + .25 * y[:, 2:])


def main(path):
    r = Clips(path); g, j, nodes = r.g, r.j, r.nodes; sk = j['skins'][0]; joints = sk['joints']; prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]
    if any(str(n.get('name', '')).startswith('cape_') for n in nodes): print('addcape: has one'); return
    names = [nodes[i].get('name', '') for i in joints]; ibm = g.view(sk['inverseBindMatrices'])[0].reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); spine = r.idx[P + 'Spine2']
    V = np.concatenate([g.view(p['attributes']['POSITION'])[0].astype(float) for p in prims]); J = np.concatenate([g.view(p['attributes']['JOINTS_0'])[0].astype(int) for p in prims]); W = np.concatenate([g.view(p['attributes']['WEIGHTS_0'])[0].astype(float) for p in prims])
    lo = V[:, 1].min(); H = np.ptp(V[:, 1]); armj = np.array(['Arm' in n or 'Hand' in n or 'Shoulder' in n for n in names]); arm = (W * armj[J]).sum(1); mx = float(np.median(V[(abs(V[:, 1] - lo - .5 * H) < .02 * H) & (arm < .2), 0]))
    head = np.array([n[len(P):].startswith('Head') for n in names]); keep = np.where((arm < .35) & ((W * head[J]).sum(1) < .4) & (V[:, 1] < lo + (TOP + .01) * H) & (V[:, 1] > lo + .03 * H))[0]; keep = np.random.default_rng(1).choice(keep, min(9000, len(keep)), False)
    lv = np.linspace(-1, 1, COLS); seg = (TOP - HEM) * H / SEGS; wide = lambda s: (WT + (WH - WT) * (s / SEGS)) * H

    def hang(X, root, n, base, loop):
        """X (n, m, 3) the body, in a frame that looks along +z; root (n, COLS, 3): where every piece hangs, row by row"""
        p = root.copy(); out = [p]; th = []
        for s in range(SEGS):
            dx = np.abs(np.gradient(root[0, :, 0])).mean() * (1 + s * .15) * .8; t = np.zeros((n, COLS))
            for c in range(COLS):
                xc = p[:, c, 0] + lv[c] * (wide(s + .5) - wide(s)); down = p[:, c, 1][:, None] - X[:, :, 1]; back = p[:, c, 2][:, None] - X[:, :, 2]; a = np.arctan2(back + OFF * H, down)
                a[(np.abs(X[:, :, 0] - xc[:, None]) > dx) | (down < .022 * H) | (down > seg * 1.25)] = 0; t[:, c] = np.clip(a, 0, 1.25).max(1)
            t = np.maximum(across(across(smooth(t, 1.6, loop))), base[:, :, s]); th.append(t); q = p.copy(); side = lv * (wide(s + 1) - wide(s)); run = np.sqrt(np.maximum(seg ** 2 - side ** 2, 0))
            q[:, :, 0] += side; q[:, :, 1] -= np.cos(t) * run; q[:, :, 2] -= np.sin(t) * run; p = q; out.append(p)
        return np.stack(out, 2)                   # (n, COLS, SEGS + 1, 3)

    # where it is sewn on: along the back, just under the collar
    xs = mx + lv * wide(0); yt = lo + TOP * H; B = V[keep]; zt = []
    for x in xs:
        m = (abs(B[:, 0] - x) < .03 * H) & (B[:, 1] < yt - .004 * H) & (B[:, 1] > yt - .045 * H); zt.append(B[m, 2].min() if m.sum() else np.nan)
    zt = np.array(zt); ok = ~np.isnan(zt); zt = np.interp(xs, xs[ok], zt[ok]) - OFF * .35 * H
    R0 = np.stack([xs, np.full(COLS, yt), zt], 1); rest = hang(B[None], R0[None], 1, np.full((1, COLS, SEGS), .03), False)[0]      # (COLS, SEGS + 1, 3)

    # its bones
    M0 = np.eye(4)
    for k in r.chain(spine): M0 = M0 @ local(nodes[k])
    s0 = np.linalg.norm(M0[:3, 0]); Rr = M0[:3, :3] / s0; ids = []; new = []; bone = []
    for c in range(COLS):
        prev = spine; row = []
        for s in range(SEGS + 1):
            L = np.linalg.inv(M0) @ np.r_[rest[c, 0], 1] if s == 0 else np.r_[Rr.T @ (rest[c, s] - rest[c, s - 1]) / s0, 1]
            nodes.append({'name': f'cape_{c}_' + (str(s) if s < SEGS else 'end'), 'translation': [float(v) for v in L[:3]], 'rotation': [0., 0., 0., 1.]}); ni = len(nodes) - 1; nodes[prev].setdefault('children', []).append(ni); r.par[ni] = prev
            M = np.eye(4); M[:3, :3] = Rr * s0; M[:3, 3] = rest[c, s]; joints.append(ni); new.append(np.linalg.inv(M)); row.append(len(joints) - 1); prev = ni
        ids.append(row); bone.append([joints[k] for k in row])
    if len(joints) > 255: raise SystemExit('addcape: too many joints')
    sk['inverseBindMatrices'] = g.append(np.concatenate([ibm, np.array(new)]).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), 5126, 'MAT4')

    # the cloth: two sheets and an edge, with soft folds that grow toward the hem
    nu, nv = 30, 36; u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); fs, fc = u * SEGS, v * (COLS - 1); i0 = np.minimum(fs.astype(int), SEGS - 1); c0 = np.minimum(fc.astype(int), COLS - 2); ts, tc = fs - i0, fc - c0
    def cub(a, b, c, d, t): t = t[..., None]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    at = lambda c, s: rest[np.clip(c, 0, COLS - 1), np.clip(s, 0, SEGS)]
    col = lambda c: cub(at(c, i0 - 1), at(c, i0), at(c, i0 + 1), at(c, i0 + 2), ts); S = cub(col(c0 - 1), col(c0), col(c0 + 1), col(c0 + 2), tc)
    fold = (np.cos(v * 2 * np.pi * 4.5 + .4) * .7 + np.cos(v * 2 * np.pi * 8 + 1.7) * .3 - 1.0) * .0125 * H * np.clip(u * 1.15, 0, 1) ** 1.1; S[..., 2] += fold       # (folds only stand away from him)
    S[..., 1] += .0065 * H * np.sin(v * 2 * np.pi * 2.5 + .6) * u ** 4
    def normals(S): n = np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0)); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; return n if n[..., 2].mean() < 0 else -n
    N = normals(S); T = .0035 * H; out_, in_ = S + N * T, S - N * T; uv = np.stack([v, u], -1); q = np.arange((nu + 1) * (nv + 1)).reshape(nu + 1, nv + 1); a, b, c, d = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, 1:].ravel(), q[1:, :-1].ravel(); F = np.concatenate([np.c_[a, b, c], np.c_[a, c, d]])
    if np.cross(out_.reshape(-1, 3)[F[0, 1]] - out_.reshape(-1, 3)[F[0, 0]], out_.reshape(-1, 3)[F[0, 2]] - out_.reshape(-1, 3)[F[0, 0]])[2] > 0: F = F[:, ::-1]
    n0 = q.size; rim = np.r_[q[0, :-1], q[:-1, -1], q[-1, :0:-1], q[:0:-1, 0]]; e, f = rim, np.roll(rim, -1); PV = [out_.reshape(-1, 3), in_.reshape(-1, 3)]; PN = [N.reshape(-1, 3), -N.reshape(-1, 3)]; PU = [uv.reshape(-1, 2)] * 2; w_ = [np.arange(n0)] * 2; FF = [F, F[:, ::-1] + n0]
    mid = S.reshape(-1, 3).mean(0); en = PV[0][rim] - mid; en[:, 2] *= .2; en /= np.linalg.norm(en, axis=1, keepdims=True); k = np.arange(len(rim)); o1, o2 = 2 * n0, 2 * n0 + len(rim); PV += [PV[0][rim], PV[1][rim]]; PN += [en, en]; PU += [PU[0][rim]] * 2; w_ += [rim, rim]; m = np.roll(k, -1)
    E_ = np.concatenate([np.c_[o1 + k, o1 + m, o2 + m], np.c_[o1 + k, o2 + m, o2 + k]]); PV, PN, PU, w_ = (np.concatenate(z) for z in (PV, PN, PU, w_)); fn = np.cross(PV[E_[:, 1]] - PV[E_[:, 0]], PV[E_[:, 2]] - PV[E_[:, 0]]); bad = (fn * PN[E_[:, 0]]).sum(1) < 0; E_[bad] = E_[bad][:, ::-1]; FF = np.concatenate(FF + [E_])
    # held by the four bones round every point (a row's bone turns the piece below it)
    x_ = fs.ravel()[w_]; y_ = fc.ravel()[w_]; ca = np.minimum(y_.astype(int), COLS - 2); fy = y_ - ca; sa = np.clip(np.floor(x_ - .5), 0, SEGS - 1).astype(int); sb = np.minimum(sa + 1, SEGS - 1); fx = np.where(x_ > .5, np.clip(x_ - .5 - sa, 0, 1), 0); I_ = np.array(ids)
    JJ = np.stack([I_[ca, sa], I_[ca + 1, sa], I_[ca, sb], I_[ca + 1, sb]], 1); WW = np.stack([(1 - fy) * (1 - fx), fy * (1 - fx), (1 - fy) * fx, fy * fx], 1)
    # its picture
    from PIL import Image
    K = 512; yy, xx = np.mgrid[0:K, 0:K] / (K - 1); wx = 2 * (WT + (WH - WT) * yy) * H; hy = (TOP - HEM) * H; dd = np.minimum(np.minimum(xx, 1 - xx) * wx, (1 - yy) * hy) / H; rng = np.random.default_rng(2)
    weave = np.sin(np.arange(K) * 2 * np.pi / 4)[None] * np.sin(np.arange(K) * 2 * np.pi / 4 + np.pi / 2)[:, None] * 2.2 + rng.normal(0, 1.6, (K, K)); C = np.zeros((K, K, 3)) + (36, 32, 36); C *= (1 + .20 * np.cos(xx * 2 * np.pi * 4.5 + .4) * np.clip(yy * 1.2, 0, 1))[..., None]; C += weave[..., None]
    band = lambda a, b: (np.clip((dd - a) / .0012 + .5, 0, 1) * np.clip((b - dd) / .0012 + .5, 0, 1))[..., None]
    C = C * (1 - band(-1, .0135)) + (np.array([158, 26, 34]) + weave[..., None]) * band(-1, .0135); C = C * (1 - band(.0085, .0115)) + np.array([222, 158, 52]) * band(.0085, .0115); b_ = io.BytesIO(); Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).save(b_, 'JPEG', quality=92)
    while len(g.bin) % 4: g.bin.append(0)
    j['bufferViews'].append({'buffer': 0, 'byteOffset': len(g.bin), 'byteLength': len(b_.getvalue())}); g.bin += b_.getvalue(); j.setdefault('images', []).append({'bufferView': len(j['bufferViews']) - 1, 'mimeType': 'image/jpeg', 'name': 'cape'}); j.setdefault('samplers', []).append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
    j.setdefault('textures', []).append({'source': len(j['images']) - 1, 'sampler': len(j['samplers']) - 1}); j['materials'].append({'name': 'Cape', 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(j['textures']) - 1}, 'metallicFactor': 0, 'roughnessFactor': .85}})
    A = {'POSITION': g.append(PV.astype(np.float32), 5126, 'VEC3'), 'NORMAL': g.append(PN.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': g.append(PU.astype(np.float32), 5126, 'VEC2'), 'JOINTS_0': g.append(JJ.astype(np.uint8), 5121, 'VEC4'), 'WEIGHTS_0': g.append(WW.astype(np.float32), 5126, 'VEC4')}
    j['accessors'][A['POSITION']].update(min=[float(v) for v in PV.astype(np.float32).min(0)], max=[float(v) for v in PV.astype(np.float32).max(0)]); mesh = next(m for m in j['meshes'] if any('JOINTS_0' in p['attributes'] for p in m['primitives']))
    mesh['primitives'].append({'attributes': A, 'indices': g.append(FF.astype(np.uint16).reshape(-1, 1), 5123, 'SCALAR'), 'material': len(j['materials']) - 1})

    # and its movement in every move
    Vk = np.c_[V[keep], np.ones(len(keep))]; Jk, Wk = J[keep], W[keep]; sr = np.zeros(4); rep = {}
    tr0 = {}; q0 = r.world({'samplers': [], 'channels': []}, tr0, spine, np.zeros(1))[0][0]
    for an in j['animations']:
        tr = r.tracks(an)
        if (r.hips, 'rotation') not in tr: continue
        tm = r.times(an, tr); n = len(tm); X = np.zeros((n, len(keep), 3))
        for jn in np.unique(Jk):
            q, p, s = r.world(an, tr, joints[jn], tm); M = np.zeros((n, 4, 4)); M[:, :3, :3] = qmat(q) * s; M[:, :3, 3] = p; M[:, 3, 3] = 1; M = (M @ ibm[jn])[:, :3]
            for c in range(4):
                m = np.where((Jk[:, c] == jn) & (Wk[:, c] > 0))[0]
                if len(m): X[:, m] += Wk[m, c][None, :, None] * np.einsum('nij,mj->nmi', M, Vk[m])
        sq, sp, ss = r.world(an, tr, spine, tm); rel = qmul(sq, np.repeat(qinv(q0)[None], n, 0)); up = qrot(rel, np.repeat([[0, 1., 0]], n, 0)); fw = qrot(rel, np.repeat([[0, 0, 1.]], n, 0)); yaw = np.unwrap(np.arctan2(fw[:, 0], fw[:, 2])); Yq = np.stack([np.zeros(n), np.sin(yaw / 2), np.zeros(n), np.cos(yaw / 2)], 1); Yi = qinv(Yq)
        loop = np.abs(np.abs((sq[0] * sq[-1]).sum()) - 1) < .002; root = sp[:, None] + qrot(np.repeat(sq[:, None], COLS, 1), np.repeat((((R0 - M0[:3, 3]) @ Rr) / s0 * ss)[None], n, 0))
        turn = lambda Z: qrot(np.repeat(Yi[:, None], Z.shape[1], 1), Z); lean, sway, times = TRAIL.get(an['name'], (.035, .012, 1)); ph = np.linspace(0, 2 * np.pi * times, n)[:, None, None]
        base = lean * np.linspace(.75, 1.15, SEGS)[None, None] + sway * np.sin(ph - np.arange(SEGS)[None, None] * .7 + lv[None, :, None] * .9) + np.zeros((n, COLS, SEGS)); pts = hang(turn(X), turn(root), n, base, loop)
        rigid = np.clip((up[:, 1] - .35) / .35, 0, 1)[:, None]                       # upside down or lying: it stays on his back
        for c in range(COLS):
            pq = sq
            for s in range(SEGS):
                d0 = np.repeat((rest[c, s + 1] - rest[c, s])[None], n, 0); d1 = pts[:, c, s + 1] - pts[:, c, s]; w = qmul(Yq, arc(d0, d1)); w = np.where((w * rel).sum(1, keepdims=True) < 0, -w, w); w = w * rigid + rel * (1 - rigid); w /= np.linalg.norm(w, axis=1, keepdims=True); wq = qmul(w, np.repeat(q0[None], n, 0)); r.put(an, tr, bone[c][s], 'rotation', qmul(qinv(pq), wq)); tr = r.tracks(an); pq = wq
        rep[an['name']] = round(float(np.degrees(np.arctan2(pts[:, :, 0, 2] - pts[:, :, -1, 2], pts[:, :, 0, 1] - pts[:, :, -1, 1])).max()), 0)
    g.save(path); print('addcape', json.dumps({'points': len(PV), 'joints': len(joints), 'most': rep}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
