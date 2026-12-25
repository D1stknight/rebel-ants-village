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
for _ in range(max(3, int(round(.016 / L)))): M = grow(M, near)
O = ~M; lab = np.zeros(N, bool); lab[int(np.where(O, z, -9).argmax())] = True; M = ~flood(lab, O)   # islands inside the patch belong to it
if M.mean() > .25: done('too much of the body', share=round(float(M.mean()), 3))

# the skin pulled flat: every point of the patch in the middle of its neighbours, the edge held (conjugate gradient)
ids = np.where(M)[0]; k = -np.ones(N, int); k[ids] = np.arange(len(ids)); e = E[M[E].any(1)]
deg = np.bincount(np.r_[e[:, 0], e[:, 1]], minlength=N)[ids].astype(float); ii = e[M[e].all(1)]; p0, p1 = k[ii[:, 0]], k[ii[:, 1]]
rhs = np.zeros((len(ids), 3)); new = u.astype(float).copy()
for s0, s1 in ((0, 1), (1, 0)):
    q = e[M[e[:, s0]] & ~M[e[:, s1]]]
    for c in range(3): rhs[:, c] += np.bincount(k[q[:, s0]], u[q[:, s1], c], len(ids))
mul = lambda v: deg * v - np.bincount(p0, v[p1], len(ids)) - np.bincount(p1, v[p0], len(ids))
for c in range(3):
    v = u[ids, c].astype(float); r = rhs[:, c] - mul(v); y = r / deg; q = y.copy(); rz = r @ y
    for _ in range(4000):
        if np.abs(r).max() < 1e-7: break
        h = mul(q); al = rz / (q @ h); v += al * q; r -= al * h; y = r / deg; t = r @ y; q = y + t / rz * q; rz = t
    new[ids, c] = v
P2 = new[inv].astype(np.float32); keep = ~M[inv]; P2[keep] = P[keep]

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
    if g.any(): l = np.clip(l[g], 0, 1); l /= l.sum(1, keepdims=True); pix.append(np.c_[q[g] - .5, l @ P2[t]])
pix = np.vstack(pix); px = np.clip(pix[:, :2].astype(int), 0, [W - 1, Ht - 1]); qx = (pix[:, 2] - mx) / H; qz = (pix[:, 3] - lo) / H
ci = np.clip(((qz - gz[0]) / S).astype(int), 0, len(gz) - 1); cj = np.clip(((qx - gx[0]) / S).astype(int), 0, len(gx) - 1)
inside = np.zeros(seen.shape[:2], bool); inside[ci, cj] = True


def paint(ix, flat=None):
    im = img(ix); J = np.asarray(im.convert('RGBA' if 'A' in im.mode else 'RGB')).astype(float).copy(); h, wd = J.shape[:2]
    tx = (px * [wd / W, h / Ht]).astype(int)
    if flat is not None: J[tx[:, 1], tx[:, 0], :3] = flat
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
            t = np.clip((np.arange(len(gx)) - c[0]) / max(1, c[-1] - c[0]), 0, 1)[:, None]; full[i] = m0 * (1 - t) + m1 * t; blank[i] = False
        good = np.where(~blank)[0]
        if not len(good): done('no skin beside it to copy')
        for i in np.where(blank)[0]: full[i] = full[good[abs(good - i).argmin()]]
        full = np.median(np.stack([full[np.clip(np.arange(len(gz)) + q, 0, len(gz) - 1)] for q in (-2, -1, 0, 1, 2)]), 0)   # no streaks
        fz = np.clip((qz - gz[0]) / S - .5, 0, len(gz) - 1.001); i0 = fz.astype(int); t = (fz - i0)[:, None]
        J[tx[:, 1], tx[:, 0]] = full[i0, cj] * (1 - t) + full[i0 + 1, cj] * t + rng.normal(0, 2.2, (len(tx), 1))
    o = io.BytesIO(); I = Image.fromarray(np.clip(J, 0, 255).astype(np.uint8)); jpg = 'jpeg' in j['images'][ix].get('mimeType', '').lower()
    I.convert('RGB' if jpg else I.mode).save(o, 'JPEG' if jpg else 'PNG', **({'quality': 95} if jpg else {})); return o.getvalue(), 'image/jpeg' if jpg else 'image/png'


put = {}
for name, ix in texs.items():
    if ix not in put: put[ix] = paint(ix, (128, 128, 255) if name == 'normal' else None)

if 'NORMAL' in A:   # the way the patch and its edge face
    no, Nn = acc(A['NORMAL'], np.float32, 3); fn = np.cross(P2[T[:, 1]] - P2[T[:, 0]], P2[T[:, 2]] - P2[T[:, 0]]); vn = np.zeros((N, 3))
    for c in range(3): np.add.at(vn[:, c], G.ravel(), np.repeat(fn[:, c], 3))
    vn /= np.maximum(1e-12, np.linalg.norm(vn, axis=1, keepdims=True)); ch = grow(M)[inv]; Nn[ch] = vn[inv][ch]; b[no:no + Nn.nbytes] = Nn.astype(np.float32).tobytes()
b[po:po + P2.nbytes] = P2.tobytes(); pa = j['accessors'][A['POSITION']]; pa['min'], pa['max'] = P2.min(0).tolist(), P2.max(0).tolist()
for ix, (data, mt) in put.items():
    b += b'\0' * (-len(b) % 4); j['bufferViews'].append({'buffer': 0, 'byteOffset': len(b), 'byteLength': len(data)})
    j['images'][ix].update(bufferView=len(j['bufferViews']) - 1, mimeType=mt); b += data
b += b'\0' * (-len(b) % 4); j['buffers'][0]['byteLength'] = len(b); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + bytes(b))
print('taildrop', json.dumps({'applied': True, 'bump': round(bump, 3), 'width': round(w, 3), 'from': round(float(R[lo_]), 2), 'to': round(float(R[hi_]), 2), 'points': int(M.sum())}))
