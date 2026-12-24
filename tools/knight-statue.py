# Blender: the Knight statue (Hub, the grand entrance) from Miguel's sculpt: the head turned to his right, the scarf's tails
# still flowing behind him, the small antennae replaced by great ones, thinned, feet on z 0 and centred.
#   Blender -b -P tools/knight-statue.py -- <sculpt.glb> <out.glb> <triangles> <colour px>
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix
src, dst, want, px = sys.argv[sys.argv.index('--') + 1:]; want = int(want); px = int(px)
TURN = math.radians(-62)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
uv = bm.loops.layers.uv.active
if bm.loops.layers.float_vector.get('custom_normal'): bm.loops.layers.float_vector.remove(bm.loops.layers.float_vector['custom_normal'])
C = Vector((-.02, -.061, .4)); sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
plane = lambda v: .3165 - .34 * v.x
def fill(edges, pick):  # close a hole, one colour (its faces would run across the picture)
    r = bmesh.ops.holes_fill(bm, edges=[e for e in edges if e.is_valid and e.is_boundary], sides=0)
    for f in r['faces']:
        q = pick or next((l.link_loop_radial_next[uv].uv.copy() for l in f.loops if l.link_loop_radial_next.face not in r['faces']), dark)
        for l in f.loops: l[uv].uv = q
    return len(r['faces'])
def uv_near(p):  # the picture's spot on the surface nearest a point
    v = min(bm.verts, key=lambda q: (q.co - p).length_squared); return v.link_loops[0][uv].uv.copy()
dark, gold = uv_near(C + Vector((.075, 0, .012))), uv_near(C + Vector((-.082, 0, .025)))
# the darkest spot of the head's own black, for the neck and the antennae
import numpy as np
im = next(i for i in bpy.data.images if i.name.startswith('Color')); W = im.size[0]; A = np.empty(W * W * 4, np.float32); im.pixels.foreach_get(A); A = A.reshape(W, W, 4)
lum = lambda u: float(A[max(0, int(u.y * W) - 3):int(u.y * W) + 4, max(0, int(u.x * W) - 3):int(u.x * W) + 4, :3].max())
dark = min((v.link_loops[0][uv].uv.copy() for v in bm.verts if (v.co - C).length < .095 and v.co.x > C.x), key=lum); print('black', round(lum(dark), 3))
# the robe and the cape: the sculpt's orange-brown back to the picture's maroon (the gold, a yellower hue, stays)
r, g, b = A[..., 0], A[..., 1], A[..., 2]; hi, lw = A[..., :3].max(-1), A[..., :3].min(-1); d = hi - lw + 1e-6; hue = np.where(hi == r, (g - b) / d, 9) * 60; sat = d / (hi + 1e-6)
m = np.clip((27 - hue) / 8, 0, 1) * np.clip((hue + 25) / 10, 0, 1) * np.clip((sat - .45) / .15, 0, 1); print('maroon', round(float(m.mean()), 3))
A[..., 0] = r * (1 - .2 * m); A[..., 1] = g * (1 - .5 * m); A[..., 2] = b * (1 - .46 * m); im.pixels.foreach_set(A.ravel()); im.update(); im.pack(); del A
# the old antennae off
old = [v for v in bm.verts if v.co.z > .455 and (v.co - C).length > .087 and v.co.y < .04]
ring = {e for v in old for f in v.link_faces for e in f.edges}; n0 = len(old); bmesh.ops.delete(bm, geom=old, context='VERTS'); print('antennae', n0, 'holes', fill([e for e in ring if e.is_valid], None))
# the scarf's tails: cut free at the knot, so they keep flowing behind while the head turns
cut = C.y + .088; head = lambda v: v.co.z > plane(v.co) and (v.co - C).length < .3
g = [f for f in bm.faces if all(head(v) and v.co.y > cut - .02 for v in f.verts)]; g = list({x for f in g for x in (*f.verts, *f.edges, f)})
bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, cut, 0), plane_no=(0, 1, 0))
tf = [f for f in bm.faces if f.calc_center_median().y > cut and all((v.co.z > plane(v.co) + .01 or (v.co.y > .08 and v.co.z > .292)) and v.co.y > cut - 1e-5 for v in f.verts) and f.calc_center_median().x > -.16]
S = set(tf); be = [e for e in {e for f in tf for e in f.edges} if any(q not in S for q in e.link_faces)]
r = bmesh.ops.split(bm, geom=tf); tail = {v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)}
print('tails', len(tail), 'cut edges', len(be))
print('caps', fill([e for e in bm.edges if e.is_boundary and abs(e.verts[0].co.y - cut) < 2e-3 and e.verts[0].co.z > .33], gold))
for v in tail: v.co += Vector((-.006, -.012, 0))
L0 = {e: e.calc_length() for e in bm.edges if .24 < e.verts[0].co.z < .4}
# the head turns about the neck; the neck's own twist eases in
for v in bm.verts:
    if v in tail: continue
    q = v.co - C; r2 = math.hypot(q.x, q.y)
    z = v.co.z - plane(v.co); w = sm(-.026, .03, z) if r2 < .052 and z < .03 else (1 if v.co.z > plane(v.co) and q.length < .3 else 0)
    if w: v.co = C + Matrix.Rotation(TURN * w, 3, 'Z') @ q
# where the turn pulled skin across the collar: out (dark neck behind it)
bad = {f for e, l in L0.items() if e.calc_length() > max(.011, l * 3.5) for f in e.link_faces}; print('torn', len(bad)); bmesh.ops.delete(bm, geom=list(bad), context='FACES')
# loose crumbs left by the cuts
bm.verts.ensure_lookup_table(); seen = set(); crumbs = []
for v0 in bm.verts:
    if v0 in seen: continue
    isl = [v0]; seen.add(v0)
    for v in isl:
        for e in v.link_edges:
            q = e.other_vert(v)
            if q not in seen: seen.add(q); isl.append(q)
    print('island', len(isl))
    if len(isl) < 400: crumbs += isl
bmesh.ops.delete(bm, geom=crumbs, context='VERTS')
# the sculpt leans 11 degrees back (the picture looks up at him): stood up straight, soles flat, the head moved as it is
z0 = min(v.co.z for v in bm.verts); up_ = lambda z: .17 * (min(z, .3) - z0)
for v in bm.verts: v.co.x += up_(v.co.z)
C.x += up_(C.z)
# feet on the ground, between them the middle; the sword's point stays on the stone
foot = [v.co for v in bm.verts if v.co.z < -.44]; lo = min(v.co.z for v in bm.verts); mx = (min(c.x for c in foot) + max(c.x for c in foot)) / 2; my = (min(c.y for c in foot) + max(c.y for c in foot)) / 2
print('feet x', min(c.x for c in foot), max(c.x for c in foot), 'y', min(c.y for c in foot), max(c.y for c in foot))
bmesh.ops.translate(bm, verts=bm.verts, vec=(-mx, -my, -lo)); bm.to_mesh(o.data); bm.free()
bpy.ops.object.shade_smooth(); bpy.ops.object.modifier_add(type='TRIANGULATE'); bpy.ops.object.modifier_apply(modifier=o.modifiers[0].name); k = len(o.data.polygons)
if k > want: m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = want / k; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
# the great antennae: a thick first joint up from the brow, an elbow, then a long jointed whip sweeping ahead
R = Matrix.Rotation(TURN, 3, 'Z')
def cr(P, t):
    n = len(P) - 1; i = min(int(t * n), n - 1); u = t * n - i; a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(n, i + 2)]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
def tube(P, rad, n):
    prev = None; up = Vector((0, 0, 1)); first = None
    for k in range(n + 1):
        t = k / n; p = cr(P, t); d = (cr(P, min(1, t + .01)) - cr(P, max(0, t - .01))).normalized(); a = d.cross(up).normalized(); b = d.cross(a)
        loop = [bm.verts.new(C + R @ (p + (a * math.cos(j * math.pi / 5) + b * math.sin(j * math.pi / 5)) * rad(t))) for j in range(10)]
        if prev:
            for j in range(10): f = bm.faces.new((prev[j], prev[(j + 1) % 10], loop[(j + 1) % 10], loop[j])); f.smooth = True; [setattr(l[uv], 'uv', dark) for l in f.loops]
        else: first = loop
        prev = loop
    for L in (first, prev[::-1]): f = bm.faces.new(L); [setattr(l[uv], 'uv', dark) for l in f.loops]
bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; C += Vector((-mx, -my, -lo)); n1 = len(bm.faces)
tube([Vector((-.03, .01, -.125)), Vector((-.016, .006, -.085)), Vector((-.004, 0, -.055)), Vector((.012, 0, -.02))], lambda t: .035 + .022 * sm(.4, 1, t), 8) # (the neck under the collar, whole)
for s in (-1, 1):
    A = [Vector(q) for q in ((.046, s * .024, .060), (.064, s * .035, .096), (.080, s * .045, .124), (.094, s * .052, .138))]
    B = [Vector(q) for q in ((.090, s * .050, .135), (.126, s * .064, .152), (.182, s * .082, .158), (.236, s * .096, .148), (.276, s * .104, .130))]
    tube(A, lambda t: .0098 - .0014 * t + .0014 * sm(.8, .95, t), 10); J = 9
    tube(B, lambda t: (.0112 - .0024 * t) * (.78 + .26 * abs(math.sin(math.pi * t * J)) ** .55) * (1 if t < .97 else .75), J * 6)
bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.index < 0 or f.index >= n1]); bm.to_mesh(o.data); bm.free()
o.name = o.data.name = 'hub_knight'; print('KNIGHT', k, '->', len(o.data.polygons), [round(v, 3) for v in o.dimensions])
for i in bpy.data.images:
    n = px if i.name.startswith('Color') else px // 2
    if i.size[0] > n: i.scale(n, n)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=90, export_animations=False, export_yup=True, export_draco_mesh_compression_enable=False)
