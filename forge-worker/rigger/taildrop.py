"""v2.57 / v2.70 taildrop: takes off the round behind the sculptor gives an ant that has none in its drawings (Miguel's Pip, Dec 25: a
brown ball on the seat of the trousers). Runs on the source GLB before anything else, only when the API sets FORGE_TAIL_OFF
(the NPC Forge's Take off the tail). The bump in the middle of the back at hip height is found, cut out, and new cloth set
in: shaped by the back on both its sides, with the belt, the hems and the weave carried across (v2.70: bending the ball flat
left folds and smears on Taro, Hana and Berry). Nothing like it, or anything unusual: the file is left as it was.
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

import bpy                              # (mathutils comes with it)
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


def flood(M, within):
    while True:
        q = M.copy(); q[E[M[E[:, 0]], 1]] = True; q[E[M[E[:, 1]], 0]] = True; q &= within | M
        if q.sum() == M.sum(): return M
        M = q


# a tail is a ball: from the point that stands out furthest, its cap is as wide as it is high (a hem, a cape or a pouch isn't)
mids = (abs(x) < .06) & (z > .22) & (z < .52) & (d > 0); balls = []
for k in np.arange(.23, .51, .01):
    q = np.where(mids & (abs(z - k) < .012))[0]
    if not len(q): continue
    t = int(q[d[q].argmax()])
    for h in (.018, .008):
        one = np.zeros(N, bool); one[t] = True; cap = flood(one, (d > d[t] - h) & (np.hypot(x - x[t], z - z[t]) < 5 * h))
        if d[cap].max() > d[t] + 1e-6 or cap.sum() < 12: continue          # not the tip
        a, c = float(np.ptp(x[cap])), float(np.ptp(z[cap])); q_ = (a * c / 4 + h * h) / (2 * h)
        if .7 < a / max(c, 1e-6) < 1.45 and .028 < a < 8.5 * h and (h > .01 or q_ < .05): balls.append((q_, t, float(x[cap].mean()), float(z[cap].mean()))); break
if not balls: done('nothing round stands out behind')
rad, tip, xc, zc = max(balls); 
# v2.72 a long pointed one (Barley, the miller): what was found is only its point. Follow it down toward the back, slice by slice, for as
# long as it stays one round thing in the open air: the widest slice is its size and its middle
wide = None; sc = []
for h in np.arange(.02, .30, .006):
    one = np.zeros(N, bool); one[tip] = True; cap = flood(one, d > d[tip] - h); rim = cap & (d < d[tip] - h + .012)
    if rim.sum() < 8: break
    a0, a1, c0, c1 = x[rim].min(), x[rim].max(), z[rim].min(), z[rim].max(); a, c = float(a1 - a0), float(c1 - c0)
    if max(a, c) > .30 or not .55 < a / max(c, 1e-6) < 1.8 or (sc and max(a, c) > sc[-1][0] * 2 + .035): break
    sc.append((max(a, c) / 2, float(a0 + a1) / 2, float(c0 + c1) / 2, float(h)))
if sc and sc[-1][3] > .07 and max(sc)[0] > 1.5 * rad:
    wide = max(sc); rad, xc, zc = wide[:3]; print('taildrop long tail', [round(v, 3) for v in wide], 'followed', round(sc[-1][3], 3))
# how far it stands off the back: the cloth just beside it
beside = d[(abs(np.hypot(x - xc, z - zc) - rad - .03) < .012) & (d > -.05)]; bump = float(d[tip] - (np.median(beside) if len(beside) else 0))
if bump < .03: done('nothing stands out behind', bump=round(bump, 3))
# and one colour, more or less: a flared vest with pouches and a trim (Corwin) is his clothes
core = np.where((np.hypot(X - xc, Z - zc) < rad * .6) & (D > d[tip] - rad))[0]; m_ = j['materials'][ms[0].get('material', 0)].get('pbrMetallicRoughness', {}).get('baseColorTexture')
if m_ is None or not len(core): done('no picture to judge it by')
v_ = j['bufferViews'][j['images'][j['textures'][m_['index']]['source']]['bufferView']]; o_ = v_.get('byteOffset', 0); I_ = np.asarray(Image.open(io.BytesIO(bytes(b[o_:o_ + v_['byteLength']]))).convert('RGB')).astype(float)
q_ = UV[core] % 1.0001; c_ = I_[np.clip((q_[:, 1] * I_.shape[0]).astype(int), 0, I_.shape[0] - 1), np.clip((q_[:, 0] * I_.shape[1]).astype(int), 0, I_.shape[1] - 1)]
plain = float((np.abs(c_ - np.median(c_, 0)).max(1) < 48).mean())
if plain < .75: done('it is clothing, not a tail', bump=round(bump, 3), plain=round(plain, 2))
if rad > .15: done('too wide for a tail', radius=round(rad, 3))
w = 2 * rad
# it hangs on by a neck; the cloth behind it is still there. How high every point stands over the cloth (a soft surface laid through
# the skin round the ball), and slice by slice from the ball's middle down to it: the narrowest is the neck
xb, zb = xc, zc; far_ = np.hypot(x - xb, z - zb); fnv = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fnv = -fnv[:, 2] / np.maximum(1e-12, np.linalg.norm(fnv, axis=1)); outer = np.zeros(N, bool); outer[G[fnv > .15].ravel()] = True
ring_ = np.where(outer & (d > -.02) & (far_ > rad * 1.12 + .008) & (far_ < rad * 1.12 + .055))[0]
if len(ring_) < 60: done('no cloth round the ball')
form = lambda a, c: np.c_[np.ones(len(a)), a - xb, c - zb, (a - xb) ** 2, (c - zb) ** 2]; use_ = np.ones(len(ring_), bool)
for _ in range(5):
    cf = np.linalg.lstsq(form(x[ring_][use_], z[ring_][use_]), d[ring_][use_], rcond=None)[0]; off_ = d[ring_] - form(x[ring_], z[ring_]) @ cf; use_ = abs(off_) < max(.012, 2 * np.median(abs(off_)))
hgt = d - form(x, z) @ cf; reach_ = far_ < rad * 1.45 + .01; mid_h = float(hgt[tip]) - rad; ball = np.zeros(N, bool); ball[tip] = True; ball = flood(ball, reach_ & (hgt > .010)); slices = []
for L_ in np.arange(max(mid_h, .014), .0119, -.003):
    m = ball & (abs(hgt - L_) < .005)
    if m.sum() < 8: continue
    a0, a1, c0, c1 = x[m].min(), x[m].max(), z[m].min(), z[m].max(); slices.append((float(max(a1 - a0, c1 - c0)) / 2, float(L_), float(a0 + a1) / 2, float(c0 + c1) / 2))
if not slices: done('no neck to cut at')
rn, Ln, xc, zc = min(slices, key=lambda q: round(q[0], 3)); rn = max(rn, .3 * rad)
near_c = UV[first][ring_[use_]] % 1.0001; near_c = I_[np.clip((near_c[:, 1] * I_.shape[0]).astype(int), 0, I_.shape[0] - 1), np.clip((near_c[:, 0] * I_.shape[1]).astype(int), 0, I_.shape[1] - 1)]; same = float((np.abs(near_c - np.median(c_, 0)).max(1) < 45).mean())
if rn > 1.2 * rad and same > .25: done('it is clothing, not a tail', neck=round(rn, 3), radius=round(rad, 3), same=round(same, 2))   # Rowan's hood: the cloth itself, wider at its foot
rz = rn + .016; rx = rn + (.016 if rn < .06 else .008)
oval = lambda a, c, g=0: ((a - xc) / (rx + g)) ** 2 + ((c - zc) / (rz + g)) ** 2
cut = np.zeros(N, bool); cut[tip] = True; cut = flood(cut, (reach_ & (hgt > Ln)) | ((oval(x, z) < 1) & (hgt > -.06) & (d > -.02))); gone = cut[G].any(1)
if gone.mean() > .25: done('too much of the body', share=round(float(gone.mean()), 3))
# the edge of the hole: the longest closed line of edges that lost one of their two faces
def edges(q): return np.vstack([q[:, :2], q[:, 1:], q[:, [2, 0]]])
eg = edges(G[gone]); ek = edges(G[~gone]); kept = {(int(a), int(c)) for a, c in ek}; nxt = {}
for a, c in eg:   # the hole's own faces ran a -> c, their neighbour c -> a
    if (int(c), int(a)) in kept: nxt.setdefault(int(a), []).append(int(c))
loops = []
while nxt:
    a = next(iter(nxt)); L = [a]
    while True:
        o = nxt.get(L[-1])
        if not o: break
        c = o.pop(); 
        if not o: del nxt[L[-1]]
        if c == a: loops.append(L); break
        if c in L: L = L[:L.index(c) + 1]; continue
        L.append(c)
if not loops: done('no edge round the hole')
def area(L): q = np.c_[x[L], z[L]]; r = np.roll(q, -1, 0); return abs((q[:, 0] * r[:, 1] - r[:, 0] * q[:, 1]).sum()) / 2
loop = max(loops, key=area)
if len(loop) < 12 or area(loop) < 1.5 * rx * rz: done('the hole has no plain edge', loops=len(loops), points=len(loop))

# the clean back as a flat picture: per cell the place on the texture, and how far back the skin lies
S = .0007; HW = .235; gx = np.arange(xc - HW, xc + HW, S); gz = np.arange(zc - rz - .05, zc + rz + .05, S); rng = np.random.default_rng(1)
fn0 = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); face = -fn0[:, 2] / np.maximum(1e-12, np.linalg.norm(fn0, axis=1))
Q = T[(~gone) & (face > .02) & (X[T].max(1) > gx[0]) & (X[T].min(1) < gx[-1]) & (Z[T].max(1) > gz[0]) & (Z[T].min(1) < gz[-1])]
ar = np.abs((X[Q[:, 1]] - X[Q[:, 0]]) * (Z[Q[:, 2]] - Z[Q[:, 0]]) - (X[Q[:, 2]] - X[Q[:, 0]]) * (Z[Q[:, 1]] - Z[Q[:, 0]])) / 2
Q = np.repeat(Q, np.clip((ar / S ** 2 * 5).astype(int) + 4, 4, 4000), 0); bw = rng.dirichlet((1, 1, 1), len(Q)); sx, sz, sd = [(v[Q] * bw).sum(1) for v in (X, Z, D)]; suv = (UV[Q] * bw[..., None]).sum(1)
ok = (sx > gx[0]) & (sx < gx[-1]) & (sz > gz[0]) & (sz < gz[-1]); sx, sz, sd, suv = sx[ok], sz[ok], sd[ok], suv[ok]; o = np.argsort(sd); r_, c_ = ((sz - gz[0]) / S).astype(int)[o], ((sx - gx[0]) / S).astype(int)[o]
fuv = np.full((len(gz), len(gx), 2), np.nan); fd = np.full((len(gz), len(gx)), np.nan); fuv[r_, c_] = suv[o]; fd[r_, c_] = sd[o]
for _ in range(3):
    for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(fd, st, ax); g = np.isnan(fd) & ~np.isnan(q) | (q - fd > .008); fuv[g] = np.roll(fuv, st, ax)[g]; fd[g] = q[g]   # cells the sampling missed show what lies inside
gX, gZ = np.meshgrid(gx, gz); hole = oval(gX, gZ, .003) < 1; fd[hole] = np.nan
# only the skin that runs on without a break from the hole's edge counts: past the waist there are sleeves, tights, the inside of a skirt
half = np.sqrt(np.clip(1 - ((gz - zc) / (rz + .004)) ** 2, 0, 1)) * (rx + .004); mid_ = len(gx) // 2; run = np.zeros((len(gz), 2)); ok_ = np.zeros(fd.shape, bool)
for k in range(len(gz)):
    for s_ in (0, 1):
        i = int(round((xc + (half[k] if s_ else -half[k]) - gx[0]) / S)) + (1 if s_ else -1); n_ = 0; last = np.nan
        while 0 < i < len(gx) - 1 and n_ * S < .06:
            v = fd[k, i]
            if np.isnan(v) or (last == last and abs(v - last) > .014): break
            ok_[k, i] = True; last = v; i += 1 if s_ else -1; n_ += 1
        run[k, s_] = n_ * S
fd[~ok_] = np.nan
# (a row with next to nothing beside the hole takes after the nearest one that has)
def low(v, n): q = np.pad(v, n, 'edge'); return np.min([q[i:len(q) - 2 * n + i] for i in range(2 * n + 1)], 0)
def smooth(v, n): return np.convolve(np.pad(v, n, 'edge'), np.ones(2 * n + 1) / (2 * n + 1), 'valid')
strip = np.stack([smooth(low(run[:, s_], 3), 3) - 2 * S for s_ in (0, 1)], 1); good_ = strip > .0035; strip = np.clip(strip, .0035, .045)
if (good_.any(1)[abs(gz - zc) < rz]).mean() < .5: done('no cloth beside the ball to go by')
near_row = np.stack([np.abs(np.arange(len(gz))[:, None] - np.where(good_[:, s_])[0][None]).argmin(1) if good_[:, s_].any() else np.arange(len(gz)) for s_ in (0, 1)], 1); near_row = np.stack([np.where(good_[:, s_])[0][near_row[:, s_]] if good_[:, s_].any() else near_row[:, s_] for s_ in (0, 1)], 1)

# the new cloth's shape: on every row it runs from the skin at the left of the hole to the skin at the right in an arch as round
# as the back's own above and below the hole
def at_edge(s_):
    v = np.full(len(gz), np.nan)
    for k in range(len(gz)):
        c = int(round((xc + (half[k] if s_ else -half[k]) - gx[0]) / S)); q = fd[k, c + 1:c + 9] if s_ else fd[k, c - 8:c]
        if good_[k, s_] and (~np.isnan(q)).sum() > 4: v[k] = np.nanmedian(q)
    g = ~np.isnan(v); return smooth(np.interp(gz, gz[g], v[g]), 3) if g.sum() > 20 else None
eL, eR = at_edge(0), at_edge(1)
if eL is None or eR is None: done('no cloth beside the ball to go by')
def arch(rows__):   # how much further back the middle lies than the skin rx beside it
    v = []
    for k in np.where(rows__)[0]:
        m = np.nanmedian(fd[k, mid_ - 8:mid_ + 9]) if (~np.isnan(fd[k, mid_ - 8:mid_ + 9])).any() else np.nan
        for s_ in (-1, 1):
            for f in (1., .8, .6):
                q = fd[k, int(mid_ + s_ * rx * f / S)]
                if m == m and q == q: v.append((m - q) / f ** 2); break
    return float(np.clip(np.median(v), .22 * rx, .09)) if len(v) > 6 else None
up_, dn_ = arch((gz > zc + rz + .010) & (gz < zc + rz + .04)), arch((gz < zc - rz - .010) & (gz > zc - rz - .04)); up_ = up_ if up_ is not None else dn_; dn_ = dn_ if dn_ is not None else up_
if up_ is None: up_ = dn_ = .02
AR = np.interp(gz, [zc - rz, zc + rz], [dn_, up_])
def shape(a, c):
    f = np.clip((c - gz[0]) / S, 0, len(gz) - 1.001); i0 = f.astype(int); t = f - i0; g = lambda v: v[i0] * (1 - t) + v[i0 + 1] * t; hf = np.maximum(g(half), 1e-3); q = np.clip((a - xc) / hf, -1, 1)
    return g(eL) * (1 - q) / 2 + g(eR) * (1 + q) / 2 + g(AR) * (hf / rx) ** 2 * (1 - q * q)

lp = np.c_[x[loop], z[loop]]; step = .0055; ax_, az_ = np.meshgrid(np.arange(lp[:, 0].min(), lp[:, 0].max(), step), np.arange(lp[:, 1].min(), lp[:, 1].max(), step)); q = np.c_[ax_.ravel(), az_.ravel()]
q = q[np.array([np.hypot(*(lp - p).T).min() > step * .6 for p in q])]
v2, _, tri, vo, _, _ = delaunay_2d_cdt([Vector(p) for p in np.vstack([lp, q])], [], [list(range(len(lp)))], 1, 1e-7)
pts = np.array([tuple(p) for p in v2]); tri = np.array([t for t in tri if len(t) == 3]); dd = shape(pts[:, 0], pts[:, 1]); own = [next((i for i in o_ if i < len(lp)), -1) for o_ in vo]
off = d[loop] - shape(lp[:, 0], lp[:, 1])   # what the edge is off by fades inward
r2 = ((pts[:, None] - lp[None]) ** 2).sum(-1); wt = 1 / (r2 + 1e-7); near = np.sqrt(r2.min(1)); dd += (wt * off).sum(1) / wt.sum(1) * np.exp(-(near / .016) ** 2)
NP = np.c_[pts[:, 0] * H + mx, pts[:, 1] * H + lo, -dd * H]
for i, k in enumerate(own):
    if k >= 0: NP[i] = u[loop[k]]
f0 = np.cross(NP[tri[:, 1]] - NP[tri[:, 0]], NP[tri[:, 2]] - NP[tri[:, 0]])
if f0[:, 2].sum() > 0: tri = tri[:, ::-1]

# its picture: a tile of its own under the old picture. Every row runs on from the cloth at its left and at its right, mirrored
mat = j['materials'][ms[0].get('material', 0)]; pbr = mat.get('pbrMetallicRoughness', {}); texs = {}
for name, t in (('base', pbr.get('baseColorTexture')), ('mr', pbr.get('metallicRoughnessTexture')), ('normal', mat.get('normalTexture')), ('emissive', mat.get('emissiveTexture'))):
    if t: texs[name] = j['textures'][t['index']].get('source')
if texs.get('base') is None or None in texs.values(): done('no plain picture on the skin')


def img(ix):
    v = j['bufferViews'][j['images'][ix]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(bytes(b[o:o + v['byteLength']])))


W, Ht = img(texs['base']).size; bx0, bx1, bz0, bz1 = xc - rx - .012, xc + rx + .012, zc - rz - .012, zc + rz + .012; TW = int(W * .25); TH = int(TW * (bz1 - bz0) / (bx1 - bx0)); TH += -TH % 4
tx, tz = np.meshgrid(bx0 + (np.arange(TW) + .5) / TW * (bx1 - bx0), bz1 - (np.arange(TH) + .5) / TH * (bz1 - bz0)); in_ = np.sqrt(np.clip(1 - ((tz - zc) / (rz + .004)) ** 2, 0, 1)) * (rx + .004); xl, xr = xc - in_, xc + in_
row_ = np.clip(((tz - gz[0]) / S).astype(int), 0, len(gz) - 1)


def take(side):   # mirrored on and on in a strip WD wide beside the hole
    WD = strip[row_, int(side > 0)]; e = xl if side < 0 else xr; a = np.abs(tx - e); f = np.mod(a, 2 * WD); f = np.where(f > WD, 2 * WD - f, f); src_ = np.where((tx < e) if side < 0 else (tx > e), tx, e + side * f); return np.clip(((src_ - gx[0]) / S).astype(int), 0, len(gx) - 1)


cl, cr = take(-1), take(1); t_ = np.clip((tx - xc) / .012 + .5, 0, 1); t_ = (t_ * t_ * (3 - 2 * t_))[..., None]; rl, rr = near_row[row_, 0], near_row[row_, 1]; bl, br = ~good_[row_, 0] & good_[row_, 1], ~good_[row_, 1] & good_[row_, 0]; t_ = np.where(bl[..., None], 1., np.where(br[..., None], 0., t_))


def sheet(ix, flat=None):
    im = img(ix).convert('RGB'); J = np.asarray(im).astype(float); h, wd = J.shape[:2]; k = wd / W; th, tw = int(round(TH * k)), int(round(TW * k))
    def pick(c, rw): q = np.nan_to_num(fuv[rw, c]) % 1.0001; return J[np.clip((q[..., 1] * h).astype(int), 0, h - 1), np.clip((q[..., 0] * wd).astype(int), 0, wd - 1)]
    if flat is not None: tile = np.broadcast_to(np.array(flat, float), (TH, TW, 3))
    else:
        a, c = pick(cl, rl), pick(cr, rr); ma = np.median(a[:, TW // 2 - 40:TW // 2 + 40], 1); mc = np.median(c[:, TW // 2 - 40:TW // 2 + 40], 1); gap = np.abs(ma - mc).max(1); tone = ((mc - ma) / 2) * (gap < 40)[:, None]   # the same cloth, a little lighter on one side
        # a strap or a bag's edge in the strip of one side: that row takes after the other side
        da, dc_ = [smooth((np.abs(v - np.median(v, 1, keepdims=True)).max(2) > 45).mean(1), 6) for v in (a, c)]; side_ = np.where((da - dc_ > .08) & (dc_ < .1), 1., np.where((dc_ - da > .08) & (da < .1), 0., np.nan)); lean = ~np.isnan(side_)
        tt = np.where(lean[:, None, None], np.nan_to_num(side_)[:, None, None], t_); tone = np.where(lean[:, None], 0, tone)
        s_ = np.clip((tx - xl) / np.maximum(1e-6, xr - xl), 0, 1)[..., None]; tile = (a + tone[:, None] * 2 * s_ * (s_ <= .5) + tone[:, None] * (s_ > .5)) * (1 - tt) + (c - tone[:, None] * 2 * (1 - s_) * (s_ > .5) - tone[:, None] * (s_ <= .5)) * tt
    tile = np.asarray(Image.fromarray(np.clip(tile, 0, 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS)); out_ = np.zeros((h + th, wd, 3), np.uint8); out_[:h] = J.astype(np.uint8); out_[h:, :tw] = tile; out_[h:, tw:] = tile[:, -1:]
    o = io.BytesIO(); jpg = 'jpeg' in j['images'][ix].get('mimeType', '').lower(); Image.fromarray(out_).save(o, 'JPEG' if jpg else 'PNG', **({'quality': 95} if jpg else {})); return o.getvalue(), 'image/jpeg' if jpg else 'image/png'


put = {}
for name, ix in texs.items():
    if ix not in put: put[ix] = sheet(ix, (128, 128, 255) if name == 'normal' else None)

# the mesh again: the old points, the new ones after them
fV = Ht / (Ht + TH); UV2 = UV.copy(); UV2[:, 1] = (UV[:, 1] % 1.0001) * fV; nuv = np.c_[(NP[:, 0] - mx) / H, (NP[:, 1] - lo) / H]; nuv = np.c_[(nuv[:, 0] - bx0) / (bx1 - bx0) * TW / W, fV + (bz1 - nuv[:, 1]) / (bz1 - bz0) * TH / (Ht + TH)]
n0 = len(P); PP = np.vstack([P, NP]).astype(np.float32); UU = np.vstack([UV2, nuv]).astype(np.float32); TT = np.vstack([T[~gone], tri + n0]); attrs = {'POSITION': (PP, 'VEC3'), 'TEXCOORD_0': (UU, 'VEC2')}
if 'NORMAL' in A:
    _, Nn = acc(A['NORMAL'], np.float32, 3); fn = np.cross(NP[tri[:, 1]] - NP[tri[:, 0]], NP[tri[:, 2]] - NP[tri[:, 0]]); vn = np.zeros((len(NP), 3))
    for c in range(3): np.add.at(vn[:, c], tri.ravel(), np.repeat(fn[:, c], 3))
    vn /= np.maximum(1e-12, np.linalg.norm(vn, axis=1, keepdims=True))
    for i, k in enumerate(own):   # the edge faces the way both sides do
        if k >= 0: m = inv == loop[k]; q = vn[i] + Nn[m].mean(0); q /= max(1e-9, np.linalg.norm(q)); vn[i] = q; Nn[m] = q
    attrs['NORMAL'] = (np.vstack([Nn, vn]).astype(np.float32), 'VEC3')


def add(data): b.extend(b'\0' * (-len(b) % 4)); j['bufferViews'].append({'buffer': 0, 'byteOffset': len(b), 'byteLength': len(data)}); b.extend(data); return len(j['bufferViews']) - 1


pr = ms[0]; pr['attributes'] = {}
for k, (v, ty) in attrs.items(): j['accessors'].append({'bufferView': add(v.tobytes()), 'componentType': 5126, 'count': len(v), 'type': ty, **({'min': v.min(0).tolist(), 'max': v.max(0).tolist()} if k == 'POSITION' else {})}); pr['attributes'][k] = len(j['accessors']) - 1
j['accessors'].append({'bufferView': add(TT.astype(np.uint32).tobytes()), 'componentType': 5125, 'count': TT.size, 'type': 'SCALAR'}); pr['indices'] = len(j['accessors']) - 1
for ix, (data, mt) in put.items(): j['images'][ix].update(bufferView=add(data), mimeType=mt)
# only what is used goes into the file
B2 = bytearray(); views = []; seen_ = {}
def carry(i):
    if i not in seen_: v = dict(j['bufferViews'][i]); o = v.get('byteOffset', 0); B2.extend(b'\0' * (-len(B2) % 4)); v['byteOffset'] = len(B2); B2.extend(b[o:o + v['byteLength']]); views.append(v); seen_[i] = len(views) - 1
    return seen_[i]
use = [*pr['attributes'].values(), pr['indices']]; accs = []
for i in use: a = dict(j['accessors'][i]); a['bufferView'] = carry(a['bufferView']); accs.append(a)
for i, k in enumerate(list(pr['attributes'])): pr['attributes'][k] = i
pr['indices'] = len(accs) - 1; j['accessors'] = accs
for im in j['images']: im['bufferView'] = carry(im['bufferView'])
B2.extend(b'\0' * (-len(B2) % 4)); j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(B2)}]; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(B2)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B2), b'BIN\0') + bytes(B2))
print('taildrop', json.dumps({'applied': True, 'bump': round(bump, 3), 'plain': round(plain, 2), 'width': round(w, 3), 'from': round(float(zc - rz), 2), 'to': round(float(zc + rz), 2), 'neck': round(rn, 3), 'same': round(same, 2), 'at': round(Ln, 3), 'cut': int(gone.sum()), 'new': len(tri), 'loops': len(loops), 'arch': [round(up_, 3), round(dn_, 3)], 'thin': round(float((~good_[abs(gz - zc) < rz]).mean()), 2)}))
