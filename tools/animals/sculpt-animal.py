# The sleeping cat and the koi: from their Higgsfield sculpts (Tripo H3.1, Dec 24; the big files are not in the repo) to
# assets/animals/<kind>.bin + <kind>-lite.bin (mesh) and <kind>.jpg (four coats, two by two; the mesh's uv is one tile).
#   Blender -b -P tools/animals/sculpt-animal.py -- <cat|koi> <sculpt.glb> <assets/animals>
# Space: Babylon's (x right, y up, z ahead: the koi swims along +z), longest side 1, the cat's belly on y 0, the koi's middle at 0.
# File: 'ANM1', vertices, indices; positions i16 (/32767), uv u16 (/65535), normals i8 x 3, indices u16; each part padded to 4.
import bpy, sys, struct, numpy as np
from mathutils.kdtree import KDTree
kind, src, out = sys.argv[sys.argv.index('--') + 1:]; T = 512
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def arr(c, name, n, k, dt=np.float32): a = np.empty(n * k, dt); c.foreach_get(name, a); return a.reshape(-1, k) if k > 1 else a
def tris(me):
    me.calc_loop_triangles(); tl = arr(me.loop_triangles, 'loops', len(me.loop_triangles), 3, np.int32).ravel(); lv = arr(me.loops, 'vertex_index', len(me.loops), 1, np.int32)
    return tl, lv, arr(me.uv_layers.active.data, 'uv', len(me.loops), 2)
img = {i.name.split('_')[0]: i for i in bpy.data.images}
def pic(i): w = i.size[0]; return np.array(i.pixels[:], np.float32).reshape(w, w, 4)[..., :3]
C0, OR = pic(img['Color']), pic(img['ORM']); S = C0.shape[0]; me = ob.data; P = arr(me.vertices, 'co', len(me.vertices), 3)
# the sculpt as a cloud of coloured points: a few on every triangle
tl, lv, uv = tris(me); A = P[lv[tl]].reshape(-1, 3, 3); U = uv[tl].reshape(-1, 3, 2); pts, col = [], []
for b in np.array([(1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4)], float):
    b /= b.sum(); q = np.tensordot(b, U, (0, 1)); x, y = np.clip((q[:, 0] * S).astype(int), 0, S - 1), np.clip((q[:, 1] * S).astype(int), 0, S - 1); pts.append(np.tensordot(b, A, (0, 1))); col.append(C0[y, x] * (.55 + .45 * OR[y, x, :1]))
pts, col = np.concatenate(pts), np.concatenate(col); kd = KDTree(len(pts)); [kd.insert(p, i) for i, p in enumerate(pts)]; kd.balance(); print('CLOUD', len(pts))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-5); bpy.ops.object.mode_set(mode='OBJECT')
if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
def thin(o, n): # a thinner copy
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); m = c.modifiers.new('d', 'DECIMATE'); o.data.calc_loop_triangles(); m.ratio = n / len(o.data.loop_triangles)
    e = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); c.modifiers.clear(); c.data = e; return c
full, lite = dict(cat=(5200, 2200), koi=(2600, 1000))[kind]
big = thin(ob, full); bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = big; big.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.012); bpy.ops.object.mode_set(mode='OBJECT')
small = thin(big, lite); lo, hi = P.min(0), P.max(0); L = (hi - lo).max(); mid = (lo + hi) / 2
def place(v): v = (v - mid) / L; v = np.stack([-v[:, 0], v[:, 2], -v[:, 1]], 1); return v + (0, (hi[2] - lo[2]) / L / 2 * (kind == 'cat'), 0)
# the new picture: every texel's place on the animal, then the sculpt's colour there
tl, lv, uv = tris(big.data); V = arr(big.data.vertices, 'co', len(big.data.vertices), 3); A, U = V[lv[tl]].reshape(-1, 3, 3), uv[tl].reshape(-1, 3, 2); PM = np.full((T, T, 3), np.nan)
for a, u in zip(A, U * T - .5):
    x0, y0 = np.maximum(np.floor(u.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(u.max(0)).astype(int), T - 1); gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); M = np.stack([u[1] - u[0], u[2] - u[0]], 1); d = np.linalg.det(M)
    if abs(d) < 1e-9: continue
    w = np.linalg.solve(M, np.stack([gx - u[0, 0], gy - u[0, 1]]).reshape(2, -1)); ok = (w[0] >= -.02) & (w[1] >= -.02) & (w.sum(0) <= 1.02); PM[gy.ravel()[ok], gx.ravel()[ok]] = (a[0][:, None] + np.stack([a[1] - a[0], a[2] - a[0]], 1) @ w).T[ok]
have = ~np.isnan(PM[..., 0]); C = np.zeros((T, T, 3)); Y, X = np.where(have)
for y, x in zip(Y, X): h = kd.find_n(PM[y, x], 3); w = [1 / (q[2] + 1e-5) for q in h]; C[y, x] = sum(col[q[1]] * k for q, k in zip(h, w)) / sum(w)
q = np.full((T, T, 3), 0.); q[have] = place(PM[have]); PM = q
for _ in range(40): # the empty places take their neighbours' colour
    for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)): r, g = np.roll(C, s, ax), np.roll(have, s, ax) & ~have; C[g] = r[g]; PM[g] = np.roll(PM, s, ax)[g]; have |= g
ss = lambda v, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1)); lum = C @ np.array([.3, .59, .11]); x, y, z = PM[..., 0], PM[..., 1], PM[..., 2]
def blots(f, seed, cut): # patches on the animal itself
    r = np.random.RandomState(seed); s = 0
    for k in range(9): d = r.normal(size=3); d /= np.linalg.norm(d); s = s + np.sin((PM @ d) * f * r.uniform(.7, 1.6) + r.uniform(0, 6.3))
    return ss(s / 3, cut - .09, cut + .09)[..., None]
mixc = lambda a, b, t: a * (1 - t) + np.array(b) * t; S3 = lum[..., None]
if kind == 'koi':
    red = ss(C[..., 0] - C[..., 2], .22, .38)[..., None]; eye = 1 - ss(lum, .10, .22)[..., None]; fine = np.clip(S3 / max(.05, float(np.median(lum))), .35, 1.5); keep = lambda o: o * (1 - eye) + C * eye
    white = np.clip(C * (1.12, 1.1, 1.06), 0, 1); ink = np.array([.055, .055, .07]) * fine
    COATS = [white, keep(mixc(white, 0, 0) * (1 - blots(21, 5, .42) * ss(y, -.05, .03)[..., None]) + ink * blots(21, 5, .42) * ss(y, -.05, .03)[..., None]), keep(np.clip(np.array([.98, .62, .13]) * fine ** .8, 0, 1)), keep(ink * (1 - np.maximum(red * .95, blots(13, 8, .35))) + white * np.maximum(red * .95, blots(13, 8, .35)))]
else:
    hi_, lo_ = np.percentile(lum, 88), np.percentile(lum, 8); t = np.clip((lum - lo_) / (hi_ - lo_), 0, 1.15)[..., None]; pink = ss(C[..., 0] - C[..., 1], .10, .17)[..., None]; pale = np.clip(np.array([.93, .89, .83]) * (.62 + .42 * t), 0, 1)
    ginger = np.clip(np.array([.55, .29, .13]) * (1 - t) + np.array([.95, .74, .50]) * t, 0, 1); black = np.array([.075, .072, .070]) * (1 - t) + np.array([.20, .19, .18]) * t; p1, p2 = blots(9, 3, .38), blots(9, 12, .45); cal = pale * (1 - p1) + ginger * p1; cal = cal * (1 - p2) + black * p2
    f = lambda o: np.clip(o * (1 - pink * .6) + C * pink * .6, 0, 1); COATS = [f(ginger), black, np.clip(C * 1.06, 0, 1), f(cal)]
sheet = np.concatenate([np.concatenate([COATS[0], COATS[1]], 1), np.concatenate([COATS[2], COATS[3]], 1)], 0)
i = bpy.data.images.new('s', T * 2, T * 2); i.pixels.foreach_set(np.dstack([np.clip(sheet, 0, 1), np.ones((T * 2, T * 2))]).astype(np.float32).ravel()); i.file_format = 'JPEG'; i.filepath_raw = out + '/' + kind + '.jpg'; i.save(quality=88)
for fn, o in ((kind + '.bin', big), (kind + '-lite.bin', small)):
    e = o.data; tl, lv, uv = tris(e); V = place(arr(e.vertices, 'co', len(e.vertices), 3)); N = arr(e.vertices, 'normal', len(e.vertices), 3); N = np.stack([-N[:, 0], N[:, 2], -N[:, 1]], 1)
    key = np.column_stack([lv[tl], np.round(uv[tl] * 8192)]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); vi = lv[tl][first]
    pad = lambda b: b + b'\0' * (-len(b) % 4); parts = [np.round(V[vi] * 32767).clip(-32767, 32767).astype('<i2').tobytes(), np.round(np.clip(uv[tl][first], 0, 1) * 65535).astype('<u2').tobytes(), np.round(N[vi] * 127).astype('i1').tobytes(), inv.astype('<u2').tobytes()]
    open(out + '/' + fn, 'wb').write(struct.pack('<4sII', b'ANM1', len(vi), len(inv)) + b''.join(pad(q) for q in parts)); print('OUT', fn, len(vi), len(inv) // 3, V.min(0).round(3), V.max(0).round(3))
