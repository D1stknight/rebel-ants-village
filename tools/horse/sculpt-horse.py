# The realistic horse: from the Higgsfield sculpt (Tripo H3.1, Dec 24; the 21 MB file is not in the repo) to
# assets/animals/horse.bin + horse-lite.bin (mesh + skin weights) and one picture per coat.
#   Blender -b -P tools/horse/sculpt-horse.py -- <horse.glb> <assets/animals> [probe]
# Space: the kit's (x right, y back, z up; it faces -y), metres, as SamuraiKit's HORSE_J. JOINTS below = HORSE_J's order.
import bpy, sys, json, struct, numpy as np
src, out, *ex = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# (the sculpt's skin lies in patches that only touch: sewn together, or thinning it opens hairline gaps)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-5); bpy.ops.object.mode_set(mode='OBJECT')
me = ob.data; n = len(me.vertices); print('SEWN', n); [me.attributes.remove(me.attributes[a]) for a in ('custom_normal',) if a in me.attributes]; P = np.empty(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
S, OFF, WID = 4.06, .10, .86
# straighten: the hooves' middle line onto the axis, then feet on the ground, the width drawn in a little (a slimmer barrel for the rider)
h = P[P[:, 2] < -.385]; f, b = h[h[:, 0] > 0].mean(0), h[h[:, 0] < 0].mean(0); a = np.arctan2(f[1] - b[1], f[0] - b[0]); c, s = np.cos(-a), np.sin(-a)
X, Y = P[:, 0] * c - P[:, 1] * s, P[:, 0] * s + P[:, 1] * c; mid = (np.median(Y[(P[:, 2] > 0) & (X < .1) & (X > -.3)]) + (f[0] * s + f[1] * c)) / 2; Y -= mid; Z = P[:, 2] - P[:, 2].min()
K = np.stack([Y * S * WID, -(X + OFF) * S, Z * S], 1)
ss = lambda v, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1)); K[:, 0] -= .125 * ss(-K[:, 1], .9, 1.95) # (the sculpt looks a little to its left)
# the joints: name, parent, rest place
J = [('body', -1, (0, 0, 0)), ('neck', 0, (0, -1.02, 2.14)), ('neck2', 1, (0, -1.42, 2.52)), ('head', 2, (0, -1.82, 2.86)), ('tail', 0, (0, 1.2, 2.36)), ('tail2', 4, (0, 1.42, 1.55))]
def leg(q, side):  # the leg's middle at a height
    m = (K[:, 0] * side > 0) & (np.abs(K[:, 2] - q[2]) < .05) & (np.abs(K[:, 1] - q[1]) < .3); v = K[m]; return (float((v[:, 0].min() + v[:, 0].max()) / 2), q[1], q[2]) if len(v) else q
LEGS = {}
for nm, sd in (('fl', -1), ('fr', 1), ('hl', -1), ('hr', 1)):
    F = nm[0] == 'f'; ys = lambda z, y0: (lambda v: float((v.min() + v.max()) / 2))(K[(K[:, 0] * sd > 0) & (np.abs(K[:, 2] - z) < .03) & (np.abs(K[:, 1] - y0) < (.32 if z > .5 else .4)) & (K[:, 1] < 1.33)][:, 1])
    hz, kz, fz = (1.6, .68, .24) if F else (1.86, .92, .25); y0 = -.9 if F else 1.1
    kn = leg((0, ys(kz, y0), kz), sd); ft = leg((0, ys(fz, y0), fz), sd); so = K[(K[:, 0] * sd > 0) & (K[:, 2] < .04) & ((K[:, 1] < 0) == F)].mean(0); hp = (kn[0], kn[1] if F else kn[1] - .3, hz)
    LEGS[nm] = [hp, kn, ft, tuple(float(v) for v in so)]
for nm in LEGS:  # the same on both sides, so one table does
    o = nm[0] + ('r' if nm[1] == 'l' else 'l')
SYM = {}
for t in 'fh':
    L, R = LEGS[t + 'l'], LEGS[t + 'r']; SYM[t] = [((abs(L[i][0]) + abs(R[i][0])) / 2, (L[i][1] + R[i][1]) / 2, (L[i][2] + R[i][2]) / 2) for i in range(4)]
for nm, sd in (('fl', -1), ('fr', 1), ('hl', -1), ('hr', 1)):
    i = len(J); H = LEGS[nm]; J += [(nm, 0, H[0]), (nm + 'k', i, H[1]), (nm + 'h', i + 1, H[2])]
print('JOINTS', json.dumps([[a, b, [round(v, 3) for v in c]] for a, b, c in J])); print('SOLES', {k: [round(v, 3) for v in LEGS[k][3]] for k in LEGS})
def prof(y, z0, z1): v = K[(np.abs(K[:, 1] - y) < .03) & (K[:, 2] > z0) & (K[:, 2] < z1)]; return [round(float(x), 3) for x in (np.abs(v[:, 0]).max(), v[:, 2].min(), v[:, 2].max())]
print('BARREL', {y: prof(y, 1.2, 2.8) for y in (-.6, -.3, 0, .3, .6, .9)}); print('HEAD', {y: prof(y, 1.6, 3.4) for y in (-1.9, -2.0, -2.1, -2.2, -2.3, -2.4)})
if ex: sys.exit()
ss = lambda v, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
# the tail: under the rump it is a piece of its own, found by following the mesh
_, weld = np.unique(np.round(K * 2000).astype(int), axis=0, return_inverse=True); weld = weld.ravel(); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = weld[E.reshape(-1, 2)]; Q = np.zeros((weld.max() + 1, 3)); Q[weld] = K
ok = (Q[:, 2] < 2.12) & (Q[:, 1] > .9); E = E[ok[E].all(1)]; lab = np.arange(len(Q))
while True:
    o = lab.copy(); a = np.minimum(lab[E[:, 0]], lab[E[:, 1]]); np.minimum.at(lab, E[:, 0], a); np.minimum.at(lab, E[:, 1], a); lab = lab[lab]
    if (o == lab).all(): break
tip = np.where(ok & (Q[:, 1] > 1.5) & (Q[:, 2] > 1.4) & (Q[:, 2] < 1.9))[0]; big = np.bincount(lab[tip]).argmax(); TAIL = ((lab == big) & ok)[weld].astype(float); print('TAIL', int(TAIL.sum()))
def weights(K, tl):
    x, y, z = K.T; W = np.zeros((len(K), len(J))); ix = {j[0]: i for i, j in enumerate(J)}
    tail = np.where(z < 2.12, tl, ss(y + .25 * (2.3 - z), 1.2, 1.4) * ss(np.abs(x), .2, .12))
    ax = np.array([-.72, .69]); s = (y + 1.02) * ax[0] + (z - 2.14) * ax[1]                 # along the neck, 0 at its foot
    nk = ss(s + .18 * (z - 2.2), -.16, .30) * ss(-y, .62, .95); n2 = ss(s, .30, .72) * nk; hd = ss(-y + .12 * (z - 2.6), 1.68, 1.98) * ss(s, .5, .7)
    front = ss(-y, .5, .68) * ss(z, 1.78, 1.38) * 1.0; low = ss(z, 1.32, 1.2) * (y < 0)
    hind = ss(y + .55 * (1.75 - z), .5, .78) * ss(z, 2.02, 1.55) * (y > 0); lowh = ss(z, 1.25, 1.1) * (y > 0)
    r = {}
    for t, up in (('f', np.maximum(front, low)), ('h', np.maximum(hind, lowh))):
        for sd, q in (('l', -1), ('r', 1)):
            sm = np.where(z < 1.25, (x * q > 0) * 1.0, ss(x * q, -.05, .05)); w = up * sm * (1 - tail); H = LEGS[t + sd]; k = ss(z, H[1][2] + .13, H[1][2] - .13); hf = ss(z, H[2][2] + .07, H[2][2] - .05); r[t + sd] = w
            W[:, ix[t + sd]] = w * (1 - k); W[:, ix[t + sd + 'k']] = w * k * (1 - hf); W[:, ix[t + sd + 'h']] = w * k * hf
    leg = sum(r.values()); rest = np.clip(1 - leg - tail, 0, 1); t2 = ss(z, 1.85, 1.25)
    W[:, ix['tail']] = tail * (1 - t2); W[:, ix['tail2']] = tail * t2; W[:, ix['head']] = rest * hd; W[:, ix['neck2']] = rest * (1 - hd) * n2; W[:, ix['neck']] = rest * (1 - hd) * (nk - n2); W[:, 0] = rest * (1 - hd) * (1 - nk)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6), tail
me.vertices.foreach_set('co', K.ravel()); me.update()
# pictures: where on the horse every texel lies, then the coats
T = 1024; img = {i.name.split('_')[0]: i for i in bpy.data.images}; pic = lambda i: np.array(i.pixels[:], np.float32).reshape(i.size[1], i.size[0], 4)[..., :3].reshape(T, 4, T, 4, 3).mean((1, 3))
C, NM, ORM = pic(img['Color']), pic(img['NormalGL']), pic(img['ORM']); me.calc_loop_triangles(); nt = len(me.loop_triangles); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
KT = np.column_stack([K, TAIL]); PM = np.full((T, T, 4), np.nan, np.float32); tu = uv[tl].reshape(-1, 3, 2); tp = KT[lv[tl]].reshape(-1, 3, 4); G = np.linspace(0, 1, 11); bc = np.array([(i, j, 1 - i - j) for i in G for j in G if i + j <= 1.001]); 
for b3 in bc: q = np.tensordot(b3, tu, (0, 1)); p = np.tensordot(b3, tp, (0, 1)); PM[np.clip((q[:, 1] * T).astype(int), 0, T - 1), np.clip((q[:, 0] * T).astype(int), 0, T - 1)] = p
for _ in range(24):
    m = np.isnan(PM[..., 0]); 
    for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(PM, d, ax); g = m & ~np.isnan(r[..., 0]); PM[g] = r[g]; C[g] = np.roll(C, d, ax)[g]; NM[g] = np.roll(NM, d, ax)[g]; m = np.isnan(PM[..., 0])
PM = np.nan_to_num(PM, nan=0.0); _, tailm = weights(PM[..., :3].reshape(-1, 3).astype(float), PM[..., 3].ravel()); tailm = tailm.reshape(T, T); y, z = PM[..., 1], PM[..., 2]; x = PM[..., 0]
L = C @ np.array([.3, .59, .11], np.float32); dark = 1 - ss(L, .16, .34); body = L[(dark < .02) & (z > 1.4) & (y > -1)]; mean = float(np.median(body)); print('MEAN', mean)
crest = np.interp(-y, [.6, 1.1, 1.5, 1.8, 2.1], [2.35, 2.35, 2.6, 2.75, 2.75]); mane = np.maximum(tailm * np.where(z < 2.1, 1, ss(L / mean, .72, .5)), dark * (z > crest) * (y > -2.13)); mane = np.clip(mane, 0, 1); legs = ss(z, .95, .55); hoof = ss(z, .17, .11); face = ss(-y, 1.9, 2.05) * ss(np.abs(x), .16, .07) * ss(L / mean, 1.12, 1.4); nose = ss(-y, 2.28, 2.4)
RE = np.clip(L / mean, 0, 1.7); shade = np.clip(RE, .0, 1.35)[..., None] ** .9
def coat(name, col, hair, leg=None, blaze=.0, k=1.0, sock=0):
    col, hair = np.array(col, np.float32), np.array(hair, np.float32); o = col * shade ** k
    d = (dark * (1 - mane))[..., None]; o = o * (1 - d) + C * d                                   # eyes, nostrils, the dark lower legs as sculpted
    ht = np.clip(L / .2, .25, 2.2)[..., None]; m = mane[..., None]; o = o * (1 - m) + hair * ht * m
    if leg is not None: q = ((legs if leg[0] < .1 else ss(z, 1.35, 1.0) * ss(z, .2, .3)) * (1 - hoof) * (1 - mane))[..., None]; o = o * (1 - q) + np.array(leg, np.float32) * np.clip(L / .22, .35, 1.5)[..., None] * q
    if blaze: q = (face * blaze)[..., None]; o = o * (1 - q) + np.array([.86, .83, .78], np.float32) * q
    if sock: q = (ss(z, sock + .06, sock - .04) * (1 - hoof) * (y > 0) * (1 - mane))[..., None]; o = o * (1 - q) + np.array([.82, .79, .74], np.float32) * np.clip(L / .2, .6, 1.15)[..., None] * q
    save('horse-' + name + '.jpg', np.clip(o, 0, 1), 85)
def save(fn, A, q):
    i = bpy.data.images.new(fn, T, T); i.pixels.foreach_set(np.dstack([A, np.ones((T, T))]).astype(np.float32).ravel()); r = bpy.context.scene.render.image_settings; r.file_format = 'JPEG'; r.quality = q; i.file_format = 'JPEG'; i.filepath_raw = out + '/' + fn; i.save(quality=q)
coat('grey', (.70, .69, .68), (.16, .16, .17), k=1.15); coat('bay', (.30, .15, .08), (.045, .038, .035), leg=(.05, .042, .04), blaze=.9); coat('brown', (.17, .105, .07), (.05, .035, .028), blaze=.0)
coat('black', (.075, .072, .078), (.028, .027, .03), blaze=1.0, k=.8, sock=.36); coat('chestnut', (.41, .185, .085), (.42, .22, .11), leg=(.33, .155, .075), blaze=1.0, sock=.42); coat('palomino', (.68, .48, .26), (.78, .70, .56), leg=(.62, .44, .25), blaze=1.0, sock=.3)
save('horse-normal.jpg', NM, 88)
from mathutils.kdtree import KDTree
kd = KDTree(len(K)); [kd.insert(q, i) for i, q in enumerate(K)]; kd.balance() # (nearest sculpt vertex: is it tail?)
tpos, tuv = K[lv[tl]].reshape(-1, 3, 3), uv[tl].reshape(-1, 3, 2); kt = KDTree(nt); [kt.insert(q, i) for i, q in enumerate(tpos.mean(1))]; kt.balance()
# two weights of mesh: the computer's and the phone's
for fn, tris in (('horse.bin', 15000), ('horse-lite.bin', 7000)):
    o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / nt; dg = bpy.context.evaluated_depsgraph_get(); e = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    e.calc_loop_triangles(); nv = len(e.vertices); V = np.empty(nv * 3); e.vertices.foreach_get('co', V); V = V.reshape(-1, 3); N = np.empty(nv * 3); e.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); W, _ = weights(V, np.array([TAIL[kd.find(q)[1]] for q in V])); ed = np.empty(len(e.edges) * 2, np.int32); e.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
    for _ in range(3): # softened over the skin
        A = W.copy(); c = np.ones(nv); np.add.at(A, ed[:, 0], W[ed[:, 1]]); np.add.at(A, ed[:, 1], W[ed[:, 0]]); np.add.at(c, ed.ravel(), 1); W = .5 * W + .5 * A / c[:, None]
    tl = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('loops', tl); lv = np.empty(len(e.loops), np.int32); e.loops.foreach_get('vertex_index', lv); u = np.empty(len(e.loops) * 2); e.uv_layers.active.data.foreach_get('uv', u); u = u.reshape(-1, 2)
    # thinning lets some triangles run across the edge of a patch of the picture (light hairlines): where a triangle's place in the
    # picture is not its place on the horse, it takes the picture straight from the sculpt's nearest triangle
    TV, TU = V[lv[tl]].reshape(-1, 3, 3), u[tl].reshape(-1, 3, 2); B3 = np.array([(i / 6, j / 6, 1 - (i + j) / 6) for i in range(7) for j in range(7 - i)]); pp, pu = np.einsum('kc,tcd->tkd', B3, TV), np.einsum('kc,tcd->tkd', B3, TU); at = PM[np.clip((pu[..., 1] * T).astype(int), 0, T - 1), np.clip((pu[..., 0] * T).astype(int), 0, T - 1), :3]
    bad = np.where(np.linalg.norm(at - pp, axis=2).max(1) > .07)[0]; fixed = 0
    for t in bad:
        best = None
        for c, i, d in kt.find_n(pp[t].mean(0), 6):
            A, U = tpos[i], tuv[i]; M = np.stack([A[1] - A[0], A[2] - A[0]], 1); q = np.linalg.lstsq(M, (TV[t] - A[0]).T, rcond=None)[0]; nu = U[0] + (np.stack([U[1] - U[0], U[2] - U[0]], 1) @ q).T; su = B3 @ nu; a3 = PM[np.clip((su[:, 1] * T).astype(int), 0, T - 1), np.clip((su[:, 0] * T).astype(int), 0, T - 1), :3]; er = np.linalg.norm(a3 - pp[t], axis=1).max()
            if best is None or er < best[0]: best = (er, nu)
        if best[0] < np.linalg.norm(at[t] - pp[t], axis=1).max(): TU[t] = best[1]; fixed += 1
    print('SEAMS', len(bad), 'mended', fixed); cu = TU.reshape(-1, 2)
    key = np.column_stack([lv[tl], np.round(cu * 8192)]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); vi = lv[tl][first]; o4 = np.argsort(-W[vi], 1)[:, :4]; w4 = np.take_along_axis(W[vi], o4, 1); w4 = np.round(w4 / w4.sum(1, keepdims=True) * 255); w4[:, 0] += 255 - w4.sum(1)
    pos = np.round(V[vi] / 4 * 32767).astype('<i2'); nor = np.round(N[vi] * 127).astype('i1'); uvs = np.round(np.clip(cu[first], 0, 1) * 65535).astype('<u2'); cnt = len(vi); assert cnt < 65536
    pad = lambda b: b + b'\0' * (-len(b) % 4); parts = [pos.tobytes(), uvs.tobytes(), o4.astype('u1').tobytes(), w4.astype('u1').tobytes(), nor.tobytes(), inv.astype('<u2').tobytes()]
    open(out + '/' + fn, 'wb').write(struct.pack('<4sII', b'HRS1', cnt, len(inv)) + b''.join(pad(q) for q in parts)); print(fn, cnt, len(inv) // 3)
