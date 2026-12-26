# The sika deer: from the Higgsfield sculpt (Tripo H3.1, Dec 26; the 12 MB file is not in the repo) to assets/animals/deer.bin +
# deer-lite.bin (mesh + skin weights, the horse's file format), deer.jpg and deer-normal.jpg.
#   Blender -b -P tools/animals/sculpt-deer.py -- <deer.glb> <assets/animals>
# Space: x right, y back, z up; it faces -y; metres. J = the bones, printed at the end: BONES in assets/village-deer.js is the same
# table in the same order (the order of the skin weights).
import bpy, sys, json, struct, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-5); bpy.ops.object.mode_set(mode='OBJECT')
me = ob.data; n = len(me.vertices); [me.attributes.remove(me.attributes[a]) for a in ('custom_normal',) if a in me.attributes]
P = np.empty(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); P[:, 2] -= P[:, 2].min(); P[:, 0] += .018; P[:, 1] -= .12
S = 2.6
ss = lambda v, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
NK, N2, HD = np.array([0, -.30, .62]), np.array([0, -.385, .75]), np.array([0, -.44, .855]) # neck, its middle, the head (sculpt units)
def along(K): # how far up the neck (0 at its foot), the muzzle counted as far
    y, z = K[:, 1] - NK[1], K[:, 2] - NK[2]; ax = np.array([HD[1] - NK[1], HD[2] - NK[2]]); L = np.hypot(*ax); ax /= L; s = y * ax[0] + z * ax[1]; p = -y * ax[1] + z * ax[0]; return s + np.maximum(0, p - .075) * 1.2, L
def neckw(K): s, L = along(K); f = ss(-K[:, 1], .20, .31) * ss(K[:, 2], .5, .62); nk = ss(s, -.10, .07) * f; return nk, ss(s, .07, .18) * nk, ss(s, .19, .275) * nk
# the sculpt looks to its left: turned back to the front, a little in the neck, the rest at the head
def turn(K, piv, ang): c, s = np.cos(ang), np.sin(ang); x, y = K[:, 0] - piv[0], K[:, 1] - piv[1]; K[:, 0], K[:, 1] = piv[0] + x * c + y * s, piv[1] - x * s + y * c
nk, n2, hd = neckw(P); turn(P, (0, NK[1]), np.radians(9) * nk); hx = float(np.median(P[(np.abs(P[:, 2] - .80) < .01) & (P[:, 1] > -.47), 0])); turn(P, (hx, HD[1]), np.radians(31) * hd)
P[:, 0] -= hx * ss(np.where(n2 > 0, n2, 0), 0, 1); nose = P[P[:, 1].argmin()]; print('NOSE', nose.round(3), 'hx', round(hx, 3))
LEG = {'fl': [(-.106, -.235, .50), (-.106, -.248, .265), (-.127, -.268, .07)], 'fr': [(.094, -.235, .50), (.094, -.241, .265), (.105, -.247, .07)],
       'hl': [(-.085, .16, .545), (-.085, .275, .30), (-.119, .217, .07)], 'hr': [(.085, .18, .545), (.087, .309, .30), (.102, .317, .07)]}
J = [('body', -1, (0, 0, 0)), ('neck', 0, tuple(NK)), ('neck2', 1, tuple(N2)), ('head', 2, tuple(HD)), ('tail', 0, (0, .315, .685))]
for k in ('fl', 'fr', 'hl', 'hr'): i = len(J); J += [(k, 0, LEG[k][0]), (k + 'k', i, LEG[k][1]), (k + 'h', i + 1, LEG[k][2])]
ix = {j[0]: i for i, j in enumerate(J)}
def weights(K):
    x, y, z = K.T; W = np.zeros((len(K), len(J))); nk, n2, hd = neckw(K)
    tail = ss(y, .322, .345) * ss(np.abs(x), .06, .04) * ss(z, .44, .48) * ss(z, .715, .69)
    front = ss(-y, .09, .17) * ss(z, .52, .375) * (y < 0) * (1 - nk); front = np.maximum(front, (z < .37) * (y < 0)); hind = np.maximum(ss(y + .35 * (.5 - z), .09, .2) * ss(z, .62, .43) * (y > 0), (z < .37) * (y > 0)); leg = 0
    for t, up in (('f', front), ('h', hind)):
        for sd, q in (('l', -1), ('r', 1)):
            sm = np.where(z < .38, (x * q > 0) * 1., ss(x * q, -.022, .022)); w = up * sm * (1 - tail); H = LEG[t + sd]; k = ss(z, H[1][2] + .05, H[1][2] - .05); hf = ss(z, H[2][2] + .025, H[2][2] - .018); leg = leg + w
            W[:, ix[t + sd]] = w * (1 - k); W[:, ix[t + sd + 'k']] = w * k * (1 - hf); W[:, ix[t + sd + 'h']] = w * k * hf
    r = np.clip(1 - leg - tail, 0, 1); W[:, ix['tail']] = tail; W[:, 3] = r * hd; W[:, 2] = r * (1 - hd) * n2; W[:, 1] = r * (1 - hd) * (nk - n2); W[:, 0] = r * (1 - hd) * (1 - nk); return W / np.maximum(W.sum(1, keepdims=True), 1e-6)
me.vertices.foreach_set('co', P.ravel()); me.update()
T = 1024; img = {i.name.split('_')[0]: i for i in bpy.data.images}; q = img['Color'].size[0] // T; pic = lambda i: np.array(i.pixels[:], np.float32).reshape(i.size[1], i.size[0], 4)[..., :3].reshape(T, q, T, q, 3).mean((1, 3))
C, NM = pic(img['Color']), pic(img['NormalGL']); me.calc_loop_triangles(); nt = len(me.loop_triangles); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
# where on the deer every texel lies (the picture's empty parts filled from beside them)
PM = np.full((T, T, 3), np.nan, np.float32); tu = uv[tl].reshape(-1, 3, 2); tp = P[lv[tl]].reshape(-1, 3, 3); G = np.linspace(0, 1, 11)
for b3 in [np.array((i, j, 1 - i - j)) for i in G for j in G if i + j <= 1.001]: a = np.tensordot(b3, tu, (0, 1)); PM[np.clip((a[:, 1] * T).astype(int), 0, T - 1), np.clip((a[:, 0] * T).astype(int), 0, T - 1)] = np.tensordot(b3, tp, (0, 1))
for _ in range(24):
    m = np.isnan(PM[..., 0])
    for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(PM, d, ax); g = m & ~np.isnan(r[..., 0]); PM[g] = r[g]; C[g] = np.roll(C, d, ax)[g]; NM[g] = np.roll(NM, d, ax)[g]; m = np.isnan(PM[..., 0])
PM = np.nan_to_num(PM, nan=9.)
def save(fn, A, q):
    i = bpy.data.images.new(fn, T, T); i.pixels.foreach_set(np.dstack([A, np.ones((T, T))]).astype(np.float32).ravel()); i.file_format = 'JPEG'; i.filepath_raw = out + '/' + fn; i.save(quality=q)
save('deer.jpg', np.clip(C, 0, 1), 86); save('deer-normal.jpg', NM, 86)
from mathutils.kdtree import KDTree
tpos, tuv = tp, tu; kt = KDTree(nt); [kt.insert(a, i) for i, a in enumerate(tpos.mean(1))]; kt.balance()
for fn, tris in (('deer.bin', 11000), ('deer-lite.bin', 4800)):
    o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / nt; dg = bpy.context.evaluated_depsgraph_get(); e = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    e.calc_loop_triangles(); nv = len(e.vertices); V = np.empty(nv * 3); e.vertices.foreach_get('co', V); V = V.reshape(-1, 3); N = np.empty(nv * 3); e.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); W = weights(V); ed = np.empty(len(e.edges) * 2, np.int32); e.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
    for _ in range(2): A = W.copy(); c = np.ones(nv); np.add.at(A, ed[:, 0], W[ed[:, 1]]); np.add.at(A, ed[:, 1], W[ed[:, 0]]); np.add.at(c, ed.ravel(), 1); W = .5 * W + .5 * A / c[:, None]
    l2 = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('loops', l2); v2 = np.empty(len(e.loops), np.int32); e.loops.foreach_get('vertex_index', v2); u = np.empty(len(e.loops) * 2); e.uv_layers.active.data.foreach_get('uv', u); u = u.reshape(-1, 2)
    # (as the horse's: a triangle whose place in the picture isn't its place on the deer takes the picture from the sculpt's nearest)
    TV, TU = V[v2[l2]].reshape(-1, 3, 3), u[l2].reshape(-1, 3, 2); B3 = np.array([(i / 6, j / 6, 1 - (i + j) / 6) for i in range(7) for j in range(7 - i)]); pp, pu = np.einsum('kc,tcd->tkd', B3, TV), np.einsum('kc,tcd->tkd', B3, TU); look = lambda a: PM[np.clip((a[..., 1] * T).astype(int), 0, T - 1), np.clip((a[..., 0] * T).astype(int), 0, T - 1)]
    at = look(pu); bad = np.where(np.linalg.norm(at - pp, axis=2).max(1) > .022)[0]; fixed = 0
    for t in bad:
        best = None
        for c, i, d in kt.find_n(pp[t].mean(0), 6):
            A, U = tpos[i], tuv[i]; M = np.stack([A[1] - A[0], A[2] - A[0]], 1); a = np.linalg.lstsq(M, (TV[t] - A[0]).T, rcond=None)[0]; nu = U[0] + (np.stack([U[1] - U[0], U[2] - U[0]], 1) @ a).T; er = np.linalg.norm(look(B3 @ nu) - pp[t], axis=1).max()
            if best is None or er < best[0]: best = (er, nu)
        if best[0] < np.linalg.norm(at[t] - pp[t], axis=1).max(): TU[t] = best[1]; fixed += 1
    cu = TU.reshape(-1, 2); key = np.column_stack([v2[l2], np.round(cu * 8192)]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); vi = v2[l2][first]
    o4 = np.argsort(-W[vi], 1)[:, :4]; w4 = np.take_along_axis(W[vi], o4, 1); w4 = np.round(w4 / w4.sum(1, keepdims=True) * 255); w4[:, 0] += 255 - w4.sum(1); cnt = len(vi); assert cnt < 65536
    pad = lambda b: b + b'\0' * (-len(b) % 4); parts = [np.round(V[vi] * S / 4 * 32767).astype('<i2').tobytes(), np.round(np.clip(cu[first], 0, 1) * 65535).astype('<u2').tobytes(), o4.astype('u1').tobytes(), w4.astype('u1').tobytes(), np.round(N[vi] * 127).astype('i1').tobytes(), inv.astype('<u2').tobytes()]
    open(out + '/' + fn, 'wb').write(struct.pack('<4sII', b'HRS1', cnt, len(inv)) + b''.join(pad(a) for a in parts)); print('FILE', fn, cnt, len(inv) // 3, 'seams', len(bad), fixed)
print('BONES', json.dumps([[a, b, [round(float(v) * S, 3) for v in c]] for a, b, c in J]))
