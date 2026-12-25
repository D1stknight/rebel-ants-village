"""v2.57 taildrop: takes off the round behind the sculptor gives an ant that has none in its drawings (Miguel's Pip, Dec 25: a
brown ball on the seat of the trousers). Runs on the source GLB before anything else, only when the API sets FORGE_TAIL_OFF
(the NPC Forge's Take off the tail). The bump in the middle of the back at hip height is found, its skin pulled flat between
its edges, and painted with the colours beside it. Nothing like it, or anything unusual: the file is left as it was.
usage: taildrop.py src.glb out.glb"""
import sys, json, struct, shutil, io, numpy as np
from PIL import Image
src, out = sys.argv[-2:]


def done(why, **k):
    print('taildrop', json.dumps({'applied': False, 'why': why, **k}))
    if src != out: shutil.copyfile(src, out)
    sys.exit(0)


raw = open(src, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); b = bytearray(raw[28 + n:])
ms = [p for m in j['meshes'] for p in m['primitives']]
if len(ms) != 1 or 'extensions' in ms[0] or 'indices' not in ms[0] or ms[0].get('mode', 4) != 4: done('not one plain mesh')
if any(k in q for q in j.get('nodes', []) for k in ('rotation', 'scale', 'matrix', 'translation')): done('the mesh is turned or scaled')


def acc(i, t, c):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = c * np.dtype(t).itemsize
    if v.get('byteStride', w) != w: done('interleaved')
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return o, np.frombuffer(bytes(b), t, a['count'] * c, o).reshape(-1, c).copy()


A = ms[0]['attributes']; po, P = acc(A['POSITION'], np.float32, 3); _, UV = acc(A['TEXCOORD_0'], np.float32, 2)
_, F = acc(ms[0]['indices'], {5123: np.uint16, 5125: np.uint32}[j['accessors'][ms[0]['indices']]['componentType']], 1); T = F.reshape(-1, 3).astype(int)
lo = P[:, 1].min(); H = P[:, 1].max() - lo; mx = (P[:, 0].min() + P[:, 0].max()) / 2
X = (P[:, 0] - mx) / H; Z = (P[:, 1] - lo) / H; D = -P[:, 2] / H   # D = how far back
u, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); G = inv[T]; N = len(u)
x, z, d = X[first], Z[first], D[first]
E = np.vstack([G[:, :2], G[:, 1:], G[:, [2, 0]]]); E = np.unique(np.sort(E[E[:, 0] != E[:, 1]], 1), axis=0)

# the middle of the back, row by row: a bump = it stands well out behind the rows above and below it
R = np.arange(.18, .60, .01)
mid = np.array([d[(abs(z - k) < .008) & (abs(x) < .03)].max(initial=-9) for k in R])
top = int(np.where((R > .24) & (R < .50), mid, -9).argmax())


def foot(step):   # from the top of the bump outward to the first row where the back runs on
    k = top
    while 0 < k + 2 * step < len(R) - 1 and (abs(k - top) < 3 or mid[k] - min(mid[k + step], mid[k + 2 * step]) > .005): k += step
    return k


hi_, lo_ = foot(1), foot(-1); C = np.linspace(-.17, .17, 35)


def row(k):   # how far back the skin lies along one row, left and right evened out
    v = np.full(len(C), np.nan)
    for i, c in enumerate(C):
        m = (abs(z - R[k]) < .012) & (abs(x - c) < .018)
        if m.any(): v[i] = d[m].max()
    ok = ~np.isnan(v)
    if ok.sum() < 5: done('no back to measure')
    v = np.interp(C, C[ok], v[ok]); return (v + v[::-1]) / 2


up, dn = row(hi_), row(lo_); s = np.clip((z - R[lo_]) / max(1e-6, R[hi_] - R[lo_]), 0, 1)
base = np.interp(x, C, dn) * (1 - s) + np.interp(x, C, up) * s; high = d - base
bump = float(high[(abs(x) < .05) & (abs(z - R[top]) < .02)].max(initial=0))
if bump < .035: done('nothing stands out behind', bump=round(bump, 3))
# v2.61 a tail is one plain ball: a single colour all over. A flared vest with pouches and a trim (Corwin) is his clothes
core = np.where((abs(X) < .045) & (abs(Z - R[top]) < .035) & (D > mid[top] - .05))[0]; m_ = j['materials'][ms[0].get('material', 0)].get('pbrMetallicRoughness', {}).get('baseColorTexture')
if m_ is None or not len(core): done('no picture to judge it by')
v_ = j['bufferViews'][j['images'][j['textures'][m_['index']]['source']]['bufferView']]; o_ = v_.get('byteOffset', 0); I_ = np.asarray(Image.open(io.BytesIO(bytes(b[o_:o_ + v_['byteLength']]))).convert('RGB')).astype(float)
q_ = UV[core] % 1.0001; c_ = I_[np.clip((q_[:, 1] * I_.shape[0]).astype(int), 0, I_.shape[0] - 1), np.clip((q_[:, 0] * I_.shape[1]).astype(int), 0, I_.shape[1] - 1)]
plain = float((np.abs(c_ - np.median(c_, 0)).max(1) < 34).mean())
if plain < .8: done('it is clothing, not a tail', bump=round(bump, 3), plain=round(plain, 2))


def grow(M, within=None):
    q = M.copy(); q[E[M[E[:, 0]], 1]] = True; q[E[M[E[:, 1]], 0]] = True
    return q if within is None else q & (within | M)


def flood(M, within):
    while True:
        q = grow(M, within)
        if q.sum() == M.sum(): return M
        M = q


hot = (high > .010) & (abs(x) < .17) & (z > R[lo_] - .03) & (z < R[hi_] + .02)
M = np.zeros(N, bool); M[int(np.where(hot & (abs(x) < .05), d, -9).argmax())] = True; M = flood(M, hot); w = float(np.ptp(x[M]))
if w > .30: done('too wide for a tail (a cape or a skirt?)', width=round(w, 3))
L = np.linalg.norm(u[E[:, 0]] - u[E[:, 1]], axis=1).mean() / H; near = (d > base - .05) & (abs(x) < .19)
GR = max(4, int(round(.022 / L)) + 1)
for _ in range(GR): M = grow(M, near)
O = ~M; lab = np.zeros(N, bool); lab[int(np.where(O, z, -9).argmax())] = True; M = ~flood(lab, O)   # islands inside the patch belong to it
if M.mean() > .25: done('too much of the body', share=round(float(M.mean()), 3))

# the back given back the body's own shape. The ball had pushed the cloth round it outward too (left in, that rim looked like a
# plate under the vest, v2.58), so a wider patch B is bent smoothly from the body round it, and the small relief goes back on
# top: the strap where it lies, the vest's hem carried on across the patch from both its sides.
deg = np.maximum(1, np.bincount(E.ravel(), minlength=N)).astype(float)


def avg(v): return np.stack([np.bincount(E[:, 0], v[E[:, 1], c], N) + np.bincount(E[:, 1], v[E[:, 0], c], N) for c in range(v.shape[1])], 1) / deg[:, None]


soft = u.astype(float)
for _ in range(int(np.clip(2 * (.018 / L) ** 2, 10, 400))): soft = .5 * soft + .5 * avg(soft)
relief = u - soft; B = M.copy()
for _ in range(max(4, int(round(.045 / L)))): B = grow(B, near)
hold = (abs(x) > .175) | (z > R[hi_] + .14); B &= ~hold | M; ids = np.where(B)[0]
if len(ids) > 12000: done('the patch is too big', points=len(ids))
ring = grow(B); rows_ = np.where(ring)[0]; wide_ = np.where(grow(ring))[0]; loc = -np.ones(N, int); loc[wide_] = np.arange(len(wide_)); r_of = -np.ones(N, int); r_of[rows_] = np.arange(len(rows_))
A_ = np.zeros((len(rows_), len(wide_))); A_[np.arange(len(rows_)), loc[rows_]] = 1
for s0, s1 in ((0, 1), (1, 0)):
    q = E[ring[E[:, s0]]]; A_[r_of[q[:, s0]], loc[q[:, s1]]] -= 1 / deg[q[:, s0]]
mine = loc[ids]; rest_ = np.setdiff1d(np.arange(len(wide_)), mine); Ai = A_[:, mine]; bent = soft.copy()
bent[ids] = np.linalg.solve(Ai.T @ Ai + 1e-9 * np.eye(len(ids)), -Ai.T @ (A_[:, rest_] @ soft[wide_[rest_]]))
# from the side the back is a straight, soft line in every drawing: whatever stands out past it comes in again
far = lambda v, c, w_: (lambda m: float(np.percentile(v[m], 90)) if m.any() else np.nan)((abs(z - c) < .012) & (abs(x) < w_) & (d > base - .05)); dep = -bent[:, 2] / H
z0, z1 = R[lo_] - .02, R[hi_] + .05; d0, d1 = far(dep, z0, .10), far(dep, z1, .03); zm = np.arange(z0 + .03, z1 - .02, .01)
over = np.array([far(dep, c, .03) - (d0 + (d1 - d0) * (c - z0) / (z1 - z0) + .005) for c in zm]); over = np.nan_to_num(np.clip(over, 0, .06))
if len(zm) > 5: over = np.convolve(np.pad(over, 3, 'edge'), np.ones(7) / 7, 'valid')
come = np.interp(z, np.r_[z0, zm, z1], np.r_[0, over, 0]) * np.where(abs(x) < .16, np.cos(np.pi * x / .32) ** 2, 0) * np.clip((d - base + .05) / .03, 0, 1); bent[B, 2] += come[B] * H
# how deep each point lies in the painted patch, in steps from its edge
depth = np.zeros(N); e_ = M.copy()
for k in range(1, 9): e_ = ~grow(~e_); depth[M & ~e_ & (depth == 0)] = k
depth[M & (depth == 0)] = 9; fade = np.clip(depth / max(1, GR - 2), 0, 1); fade = fade * fade * (3 - 2 * fade)
side = (~M) & (abs(x) < .15) & (d > base - .03) & grow(grow(grow(grow(grow(grow(M)))))); zs = np.arange(z[M].min() - .01, z[M].max() + .01, .0025); hem = np.zeros(len(zs))
for i, c in enumerate(zs):
    m = side & (abs(z - c) < .004)
    if m.sum() > 3: hem[i] = np.median(relief[m, 2])
hem = np.clip(hem, -.012 * H, .012 * H); new = bent + relief * (1 - fade)[:, None]; new[:, 2] += np.interp(z, zs, hem) * fade; new[~B] = u[~B]
P2 = new[inv].astype(np.float32); still = ~B[inv]; P2[still] = P[still]; keep = ~M[inv]; FD = fade[inv]

# colours: the back as seen from behind without the bump, each row blended from the skin at its left to the skin at its right
hit = M[G].any(1); mat = j['materials'][ms[0].get('material', 0)]; pbr = mat.get('pbrMetallicRoughness', {}); texs = {}
for name, t in (('base', pbr.get('baseColorTexture')), ('mr', pbr.get('metallicRoughnessTexture')), ('normal', mat.get('normalTexture')), ('emissive', mat.get('emissiveTexture'))):
    if t: texs[name] = j['textures'][t['index']].get('source')
if texs.get('base') is None or None in texs.values(): done('no plain picture on the skin')


def img(ix):
    v = j['bufferViews'][j['images'][ix]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(bytes(b[o:o + v['byteLength']])))


S = .0035; gx = np.arange(-.21, .21, S); gz = np.arange(max(0, Z[~keep].min() - .02), Z[~keep].max() + .02, S); rng = np.random.default_rng(1)
Q = T[(~hit) & (D[T].min(1) > -.02)]; bw = rng.dirichlet((1, 1, 1), len(Q) * 6); Q = np.repeat(Q, 6, 0)
sx, sz, sd = [(v[Q] * bw).sum(1) for v in (X, Z, D)]; suv = (UV[Q] * bw[..., None]).sum(1)
ok = (abs(sx) < .2) & (sz > gz[0]) & (sz < gz[-1]); sx, sz, sd, suv = sx[ok], sz[ok], sd[ok], suv[ok]; order = np.argsort(sd)
seen = np.full((len(gz), len(gx), 2), np.nan); seen[((sz - gz[0]) / S).astype(int)[order], ((sx - gx[0]) / S).astype(int)[order]] = suv[order]
W, Ht = img(texs['base']).size; pix = []
for t in T[hit]:   # every texel of the patch, with where it now lies on the back
    a = UV[t] % 1.0001 * [W, Ht]
    if np.ptp(a, 0).max() > W / 2: continue
    m = np.array([a[1] - a[0], a[2] - a[0]]).T; dt = np.linalg.det(m)
    if abs(dt) < 1e-9: continue
    x0, y0 = np.floor(a.min(0) - 2).astype(int); x1, y1 = np.ceil(a.max(0) + 2).astype(int); qy, qx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    q = np.stack([qx + .5, qy + .5], -1).reshape(-1, 2); st = (q - a[0]) @ np.linalg.inv(m).T; l = np.c_[1 - st.sum(1), st]
    g = (l > -min(1.5, 1.6 / np.sqrt(abs(dt)))).all(1)
    if g.any(): l = np.clip(l[g], 0, 1); l /= l.sum(1, keepdims=True); pix.append(np.c_[q[g] - .5, l @ P2[t], l @ FD[t]])
pix = np.vstack(pix); px = np.clip(pix[:, :2].astype(int), 0, [W - 1, Ht - 1]); qx = (pix[:, 2] - mx) / H; qz = (pix[:, 3] - lo) / H
ci = np.clip(((qz - gz[0]) / S).astype(int), 0, len(gz) - 1); cj = np.clip(((qx - gx[0]) / S).astype(int), 0, len(gx) - 1)
inside = np.zeros(seen.shape[:2], bool); inside[ci, cj] = True

# the weave: the clearest clean square of each cloth on the back (vest, trousers) lends its fine grain, mirrored on and on
S2 = .0008; TL = 40; fx = np.arange(-.16, .16, S2); fz = np.arange(gz[0] - .14, gz[-1] + .16, S2); fn0 = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
face = -fn0[:, 2] / np.maximum(1e-12, np.linalg.norm(fn0, axis=1)); Q = T[(~hit) & (face > .6) & (abs(X[T]).max(1) < .16) & (Z[T].max(1) > fz[0]) & (Z[T].min(1) < fz[-1])]
near_uv = np.full((len(fz), len(fx), 2), np.nan)
for _ in range(12 if len(Q) else 0):
    bw = rng.dirichlet((1, 1, 1), len(Q) * 20); q = np.repeat(Q, 20, 0); a = (X[q] * bw).sum(1); c = (Z[q] * bw).sum(1); ok = (abs(a) < .1595) & (c > fz[0]) & (c < fz[-1])
    near_uv[((c[ok] - fz[0]) / S2).astype(int).clip(0, len(fz) - 1), ((a[ok] - fx[0]) / S2).astype(int).clip(0, len(fx) - 1)] = (UV[q] * bw[..., None]).sum(1)[ok]
for _ in range(3):   # single cells the sampling missed
    for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
        g = np.isnan(near_uv[..., 0]); near_uv[g] = np.roll(near_uv, st, ax)[g]


def look(J, t):   # the picture as it lies on one square
    h, wd = J.shape[:2]; q = near_uv[t[0]:t[0] + TL, t[1]:t[1] + TL] % 1.0001; return J[np.clip((q[..., 1] * h).astype(int), 0, h - 1), np.clip((q[..., 0] * wd).astype(int), 0, wd - 1), :3]


def grain(v):   # without the cloth's own colour and shading
    pad = np.pad(v, ((7, 7), (7, 7), (0, 0)), 'reflect'); c = np.cumsum(np.cumsum(np.pad(pad, ((1, 0), (1, 0), (0, 0))), 0), 1); k = 15
    return np.clip(v - (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / k ** 2, -40, 40)


tiles = []; J0 = np.asarray(img(texs['base']).convert('RGB')).astype(float)
for r0 in range(0, len(fz) - TL, 8):
    for c0 in range(0, len(fx) - TL, 8):
        sq = near_uv[r0:r0 + TL, c0:c0 + TL]
        if np.isnan(sq).any(): continue
        if max(np.abs(np.diff(sq, axis=0)).max(), np.abs(np.diff(sq, axis=1)).max()) > .006: continue   # a join of the picture runs through it
        v = look(J0, (r0, c0)); f = v.reshape(4, TL // 4, 4, TL // 4, 3).mean((1, 3)).reshape(-1, 3); g = grain(v)
        line = max(g.mean(0).std(), g.mean(1).std()) / max(.5, g.std())   # a stitch or a seam runs through it
        tiles.append((r0, c0, np.median(v.reshape(-1, 3), 0), float(np.ptp(f, 0).max()), float(g.std()), float(line)))
oz = np.abs(((qz - gz[0]) / S2).astype(int)) % (2 * TL - 2); oz = np.where(oz >= TL, 2 * TL - 2 - oz, oz); ox = np.abs(((qx + .3) / S2).astype(int)) % (2 * TL - 2); ox = np.where(ox >= TL, 2 * TL - 2 - ox, ox)
cloth = np.full(len(pix), -1); squares = []   # which square each texel copies: found by paint('base'), the same one for every picture


def choose(rows_):   # rows_ = the colour of each row of the patch; rows alike share a square
    own = np.full(len(rows_), -1)
    for i in range(len(rows_)):
        for n_, t in enumerate(squares):
            if np.abs(rows_[i] - t[2]).max() < 34: own[i] = n_; break
        else:
            good = [t for t in tiles if np.abs(rows_[i] - t[2]).max() < 22 and t[3] < 26]
            if not good: continue
            top_ = np.percentile([t[4] for t in good], 80); squares.append(min(good, key=lambda t: abs(t[4] - top_) / max(1, top_) + 6 * t[5] + t[3] / 40)); own[i] = len(squares) - 1
    return own


def weave(J):
    out_ = np.zeros((len(pix), 3))
    for n_, t in enumerate(squares): m = cloth == n_; out_[m] = grain(look(J, t))[oz[m], ox[m]]
    return out_


# texels just outside the patch that no other skin uses get its colour too, or a smaller picture shows them as dots
used = np.zeros((Ht, W), bool); Q = T[~hit]
for _ in range(20):
    bw = rng.dirichlet((1, 1, 1), len(Q)); q = (UV[Q] * bw[..., None]).sum(1) % 1.0001 * [W, Ht]; used[np.clip(q[:, 1].astype(int), 0, Ht - 1), np.clip(q[:, 0].astype(int), 0, W - 1)] = True


def spread(J, tx, h, wd):
    done_ = np.zeros((h, wd), bool); done_[tx[:, 1], tx[:, 0]] = True; no = used if (h, wd) == (Ht, W) else np.asarray(Image.fromarray(used).resize((wd, h)))
    for _ in range(6):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            n_ = np.roll(done_, st, ax) & ~done_ & ~no; J[n_] = np.roll(J, st, ax)[n_]; done_ |= n_


def paint(ix, flat=None):
    im = img(ix); J = np.asarray(im.convert('RGBA' if 'A' in im.mode else 'RGB')).astype(float).copy(); h, wd = J.shape[:2]
    tx = (px * [wd / W, h / Ht]).astype(int); al = pix[:, 5:6]   # fades into the cloth at the patch's edge
    if flat is not None: J[tx[:, 1], tx[:, 0], :3] = J[tx[:, 1], tx[:, 0], :3] * (1 - al) + (np.array(flat) + weave(J)) * al
    else:
        val = np.full(seen.shape[:2] + (J.shape[2],), np.nan); g = ~np.isnan(seen[..., 0])
        q = np.clip((seen[g] % 1.0001 * [wd, h]).astype(int), 0, [wd - 1, h - 1]); val[g] = J[q[:, 1], q[:, 0]]
        full = np.zeros_like(val); blank = np.ones(len(gz), bool)
        for i in range(len(gz)):
            v = val[i].copy(); c = np.where(inside[i])[0]
            if not len(c): continue
            v[max(0, c[0] - 1):c[-1] + 2] = np.nan; g = np.where(~np.isnan(v[:, 0]))[0]
            if len(g) < 4: continue
            le, ri = g[g < c[0]][-7:], g[g > c[-1]][:7]
            m0 = np.median(v[le if len(le) else ri], 0); m1 = np.median(v[ri if len(ri) else le], 0)
            if np.abs(m0[:3] - m1[:3]).max() > 34 and tiles:   # a strap or a bag on one side: the cloth is the other one
                near_ = [min(float(np.abs(v_[:3] - t_[2]).max()) for t_ in tiles if t_[3] < 26 or len(tiles) < 5) for v_ in (m0, m1)]
                m0 = m1 = m0 if near_[0] <= near_[1] else m1
            t = np.clip((np.arange(len(gx)) - c[0]) / max(1, c[-1] - c[0]), 0, 1)[:, None]; full[i] = m0 * (1 - t) + m1 * t; blank[i] = False
        good = np.where(~blank)[0]
        if not len(good): done('no skin beside it to copy')
        for i in np.where(blank)[0]: full[i] = full[good[abs(good - i).argmin()]]
        full = np.median(np.stack([full[np.clip(np.arange(len(gz)) + q, 0, len(gz) - 1)] for q in (-2, -1, 0, 1, 2)]), 0)   # no streaks
        fz = np.clip((qz - gz[0]) / S - .5, 0, len(gz) - 1.001); i0 = fz.astype(int); t = (fz - i0)[:, None]
        if ix == texs['base']: cloth[:] = choose(np.median(full[:, 40:80, :3], 1))[ci]
        fine = weave(J)
        old = J[tx[:, 1], tx[:, 0]].copy(); J[tx[:, 1], tx[:, 0]] = full[i0, cj] * (1 - t) + full[i0 + 1, cj] * t 
        J[tx[:, 1], tx[:, 0], :3] += fine
        J[tx[:, 1], tx[:, 0]] = old * (1 - al) + J[tx[:, 1], tx[:, 0]] * al
    spread(J, tx, h, wd)
    o = io.BytesIO(); I = Image.fromarray(np.clip(J, 0, 255).astype(np.uint8)); jpg = 'jpeg' in j['images'][ix].get('mimeType', '').lower()
    I.convert('RGB' if jpg else I.mode).save(o, 'JPEG' if jpg else 'PNG', **({'quality': 95} if jpg else {})); return o.getvalue(), 'image/jpeg' if jpg else 'image/png'


put = {}
for name, ix in texs.items():
    if ix not in put: put[ix] = paint(ix, (128, 128, 255) if name == 'normal' else None)

if 'NORMAL' in A:   # the way the patch and its edge face
    no, Nn = acc(A['NORMAL'], np.float32, 3); fn = np.cross(P2[T[:, 1]] - P2[T[:, 0]], P2[T[:, 2]] - P2[T[:, 0]]); vn = np.zeros((N, 3))
    for c in range(3): np.add.at(vn[:, c], G.ravel(), np.repeat(fn[:, c], 3))
    vn /= np.maximum(1e-12, np.linalg.norm(vn, axis=1, keepdims=True)); ch = grow(B)[inv]; Nn[ch] = vn[inv][ch]; b[no:no + Nn.nbytes] = Nn.astype(np.float32).tobytes()
b[po:po + P2.nbytes] = P2.tobytes(); pa = j['accessors'][A['POSITION']]; pa['min'], pa['max'] = P2.min(0).tolist(), P2.max(0).tolist()
for ix, (data, mt) in put.items():
    b += b'\0' * (-len(b) % 4); j['bufferViews'].append({'buffer': 0, 'byteOffset': len(b), 'byteLength': len(data)})
    j['images'][ix].update(bufferView=len(j['bufferViews']) - 1, mimeType=mt); b += data
b += b'\0' * (-len(b) % 4); j['buffers'][0]['byteLength'] = len(b); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + bytes(b))
print('taildrop', json.dumps({'applied': True, 'bump': round(bump, 3), 'plain': round(plain, 2), 'width': round(w, 3), 'from': round(float(R[lo_]), 2), 'to': round(float(R[hi_]), 2), 'points': int(M.sum())}))
