# Blender: a giant statue from a finished character of the book: posed (arms by hand, fists from his fight stance), joined to
# what he holds, thinned, feet on z 0.   Blender -b -P statue.py -- <rig.glb> <samurai|buke> <out.glb> <triangles> <colour px>
import bpy, sys, math, bmesh
from mathutils import Vector, Matrix, Quaternion
src, who, dst, want, px = sys.argv[sys.argv.index('--') + 1:]; want = int(want); px = int(px)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); D = bpy.data
for o in list(D.objects):
    if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers): D.objects.remove(o)
B = {b.name.split(':')[-1].replace('mixamorig_', '').replace('mixamorig', ''): b for b in arm.pose.bones}
sc = bpy.context.scene; up = lambda: bpy.context.view_layer.update()
def act(name, f):
    a = next(x for x in D.actions if x.name.split('_Armature')[0] == name or x.name == name); arm.animation_data_create(); arm.animation_data.action = a
    try: arm.animation_data.action_slot = a.slots[0]
    except Exception: pass
    sc.frame_set(int(a.frame_range[0] + f * (a.frame_range[1] - a.frame_range[0]))); up()
for t in arm.animation_data.nla_tracks: t.mute = True
act('fight_idle', .2); fist = {k: b.matrix_basis.copy() for k, b in B.items() if 'Hand' in k and k not in ('LeftHand', 'RightHand')}
arm.animation_data.action = None
for b in arm.pose.bones: b.matrix_basis = Matrix.Identity(4)
for k, m in fist.items(): B[k].matrix_basis = m
up(); W = arm.matrix_world; H = lambda k: W @ B[k].head
hgt = max((o.matrix_world @ v.co).z for o in D.objects if o.type == 'MESH' for v in o.data.vertices); print('height', round(hgt, 3), 'bones', len(B))
def turn(k, q):  # a turn in the world about the bone's own head
    b = B[k]; h = W @ b.head; b.matrix = W.inverted() @ (Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h)) @ W @ b.matrix; up()
def reach(side, to, pole):  # two bones to a point, the elbow toward pole
    a, f, h = side + 'Arm', side + 'ForeArm', side + 'Hand'; S = H(a); l1 = (H(f) - S).length; l2 = (H(h) - H(f)).length; d = to - S; L = min(d.length, (l1 + l2) * .985); n = d.normalized()
    c = (l1 * l1 + L * L - l2 * l2) / (2 * L); r = math.sqrt(max(0, l1 * l1 - c * c)); p = (pole - n * pole.dot(n)).normalized(); E = S + n * c + p * r
    turn(a, (H(f) - S).rotation_difference(E - S)); turn(f, (H(h) - H(f)).rotation_difference(S + n * L - H(f)))
def hold(side, axis, ahead):  # the fist round an axis (thumb end toward axis), knuckles toward ahead
    h = side + 'Hand'; I, P, M = (H(h + x) for x in ('Index1', 'Pinky1', 'Middle1')); turn(h, (I - P).rotation_difference(axis))
    I, P, M = (H(h + x) for x in ('Index1', 'Pinky1', 'Middle1')); a = axis.normalized(); u = M - H(h); u -= a * u.dot(a); v = ahead - a * ahead.dot(a); t = math.atan2(a.dot(u.cross(v)), u.dot(v)); turn(h, Quaternion(a, t))
def grip(side):  # the middle of the closed fist
    h = side + 'Hand'; return sum((H(h + x) for x in ('Index1', 'Pinky1', 'Index3', 'Pinky3')), Vector()) / 4
def spread(deg):
    for s, q in (('Left', 1), ('Right', -1)): turn(s + 'UpLeg', Quaternion(Vector((0, 1, 0)), -math.radians(deg) * q * (1 if H('LeftUpLeg').x > 0 else -1))); turn(s + 'Foot', Quaternion(Vector((0, 1, 0)), math.radians(deg) * q * (1 if H('LeftUpLeg').x > 0 else -1)))
def mat(n, col, metal=0, rough=.5):
    m = D.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; return m
extra = []
def add(o, m, bev=0):
    o.data.materials.append(m); extra.append(o)
    if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 2; q.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    q = o.modifiers.new('n', 'WEIGHTED_NORMAL') if bev else None; return o
def rod(a, b, r, m, r2=None, n=20):
    d = b - a; bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2); o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d); return add(o, m, r * .18)
def plate(pts, y0, y1, m, bev):  # an outline in x, z drawn out in y
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y0, z)) for x, z in pts]); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, y1 - y0, 0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = D.meshes.new('p'); bm.to_mesh(me); o = D.objects.new('p', me); sc.collection.objects.link(o); return add(o, m, bev)
def move(o, at, rz=0): o.location = at; o.rotation_euler = (0, 0, rz); return o
steel, gold, dark, red, olive = mat('st_steel', (.5, .52, .55), 0, .3), mat('st_gold', (.55, .31, .06), 0, .32), mat('st_dark', (.035, .025, .022), 0, .5), mat('st_red', (.3, .012, .01), 0, .4), mat('st_olive', (.13, .15, .045), 0, .45)
Z = Vector((0, 0, 1)); fw = Vector((0, -1, 0)); sx = 1 if H('LeftArm').x > 0 else -1; h = hgt
spread(7); act2 = None
if who == 'samurai':  # the naginata stands in his right fist, the left rests on the sword at his hip
    reach('Right', H('RightArm') + Vector((-sx * .2 * h, -.13 * h, -.1 * h)), Vector((-sx * .6, .5, -1))); hold('Right', Z, fw); c = grip('Right'); foot = min((o.matrix_world @ v.co).z for o in D.objects if o.type == 'MESH' for v in o.data.vertices)
    rod(Vector((c.x, c.y, 0)), Vector((c.x, c.y, h * 1.02)), .014 * h, dark); [rod(Vector((c.x, c.y, z * h)), Vector((c.x, c.y, z * h + .018 * h)), .019 * h, gold) for z in (.03, .3, .72, .9, .985)]; rod(Vector((c.x, c.y, h * 1.0)), Vector((c.x, c.y, h * 1.012)), .045 * h, gold)
    k = h; move(plate([(x * k, z * k) for x, z in ((-.016, 0), (.018, 0), (.026, .07), (.024, .14), (0, .22), (-.05, .285), (-.018, .2), (-.01, .12))], -.006 * h, .006 * h, steel, .005 * h), (c.x, c.y, h * 1.01), -math.pi / 2)  # (the edge, the outside of its curve, faces forward)
    for i in range(9): a = i / 9 * 6.283; rod(Vector((c.x + math.cos(a) * .012 * h, c.y + math.sin(a) * .012 * h, h * .985)), Vector((c.x + math.cos(a) * .03 * h, c.y + math.sin(a) * .03 * h, h * .9)), .009 * h, red, .004 * h, 8)
    hip = H('LeftUpLeg') + Vector((sx * .075 * h, -.055 * h, .05 * h)); reach('Left', hip + Vector((sx * .02 * h, -.02 * h, .035 * h)), Vector((sx * 1, .9, -.1))); ax = Vector((-sx * .16, -.84, .52)).normalized(); hold('Left', ax, Vector((-sx * 1, -.2, -.35))); g = grip('Left')
    rod(g - ax * .05 * h, g - ax * .5 * h, .017 * h, dark, .013 * h); rod(g + ax * .055 * h, g + ax * .2 * h, .012 * h, red); rod(g + ax * .045 * h, g + ax * .053 * h, .042 * h, gold); rod(g + ax * .2 * h, g + ax * .212 * h, .015 * h, gold); [rod(g - ax * t * h, g - ax * (t + .014) * h, .0195 * h, gold) for t in (.06, .2, .485)]
else:  # the great shield stands at his left, the trident in his right fist
    reach('Right', H('RightArm') + Vector((-sx * .17 * h, -.15 * h, -.07 * h)), Vector((-sx * .7, .4, -1))); hold('Right', Z, fw); c = grip('Right')
    rod(Vector((c.x, c.y, 0)), Vector((c.x, c.y, h * 1.06)), .015 * h, dark); [rod(Vector((c.x, c.y, z * h)), Vector((c.x, c.y, z * h + .018 * h)), .02 * h, gold) for z in (.03, .3, .72, .95, 1.045)]
    bx = lambda pts: move(plate([(x * h, z * h) for x, z in pts], -.009 * h, .009 * h, gold, .006 * h), (c.x, c.y, h * 1.06)); bx([(-.016, 0), (.016, 0), (.014, .2), (0, .27), (-.014, .2)])
    for s in (-1, 1):
        o = [(s * x, z) for x, z in ((0, .03), (.06, .035), (.088, .08), (.088, .16), (.075, .225), (.062, .16), (.06, .095), (.045, .065), (0, .06))]; bx(o if s > 0 else o[::-1])
    S = Vector((sx * .2 * h, -.21 * h, 0)); reach('Left', S + Vector((0, .055 * h, .52 * h)), Vector((sx * 1, .5, -.4))); hold('Left', Vector((-sx, 0, .1)), Vector((0, -1, -.1)))
    sh = lambda q: [(x * q, .33 + (z - .33) * q) for x, z in ((-.15, .13), (0, .02), (.15, .13), (.165, .4), (.15, .6), (.08, .625), (0, .66), (-.08, .625), (-.15, .6), (-.165, .4))]
    pl = lambda q, a, b, m, bev: move(plate([(x * h, z * h) for x, z in sh(q)], a * h, b * h, m, bev * h), S, sx * .16); pl(1, -.012, .02, gold, .008); pl(.9, -.02, -.012, olive, .006); pl(.62, -.026, -.02, gold, .004); pl(.57, -.03, -.026, olive, .004)
    e = lambda pts: move(plate([(x * h, z * h) for x, z in pts], -.043 * h, -.03 * h, gold, .004 * h), S, sx * .16); e([(-.009, .17), (.009, .17), (.011, .44), (0, .49), (-.011, .44)])
    for s in (-1, 1): o = [(s * x, z) for x, z in ((0, .27), (.045, .275), (.07, .31), (.075, .38), (.066, .44), (.054, .38), (.05, .325), (.036, .3), (0, .295))]; e(o if s > 0 else o[::-1])
    for x, z in sh(.95): rod(S + Matrix.Rotation(sx * .16, 3, 'Z') @ Vector((x * h, -.012 * h, z * h)), S + Matrix.Rotation(sx * .16, 3, 'Z') @ Vector((x * h, -.03 * h, z * h)), .011 * h, gold, .007 * h, 10)
if who == 'buke': turn('Head', Quaternion(Vector((1, 0, 0)), .14))
# the pose becomes the shape
dg = bpy.context.evaluated_depsgraph_get(); out = []
for o in [o for o in D.objects if o.type == 'MESH']:
    me = D.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); me.transform(o.matrix_world); n = D.objects.new('s_' + o.name, me); sc.collection.objects.link(n); out.append((n, o in extra))
for o in list(D.objects):
    if o not in [a for a, _ in out]: D.objects.remove(o)
body = [a for a, x in out if not x]; tot = sum(len(p.vertices) - 2 for a in body for p in a.data.polygons); ex = sum(len(p.vertices) - 2 for a, x in out if x for p in a.data.polygons); print('body', tot, 'held', ex)
for a in body:
    for k in list(a.vertex_groups): a.vertex_groups.remove(k)
    if tot > want: q = a.modifiers.new('d', 'DECIMATE'); q.ratio = want / tot; bpy.context.view_layer.objects.active = a; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.select_all(action='DESELECT'); [a.select_set(True) for a, _ in out]; bpy.context.view_layer.objects.active = body[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = 'statue'
z0 = min(v.co.z for v in o.data.vertices); o.data.transform(Matrix.Translation((0, 0, -z0)))
import numpy as np
if who == 'samurai':  # the bright red down to the Knight's deep one
    for n in o.data.materials[0].node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
            im = n.inputs['Base Color'].links[0].from_node.image; A = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(A); A = A.reshape(-1, 4); r, g, b = A[:, 0].copy(), A[:, 1].copy(), A[:, 2].copy(); m = np.clip((r - np.maximum(g, b)) / .35, 0, 1); A[:, 0] = r * (1 - .3 * m); A[:, 1] = g * (1 - .45 * m); A[:, 2] = b * (1 - .4 * m); im.pixels.foreach_set(A.ravel()); im.update(); im.pack()
for im in D.images:
    if im.size[0] > px: im.scale(px, px)
[D.actions.remove(a) for a in list(D.actions)]; print('tris', sum(len(p.vertices) - 2 for p in o.data.polygons), 'mats', [m.name for m in o.data.materials], 'top', round(max(v.co.z for v in o.data.vertices), 3))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=False, export_skins=False, export_image_format='WEBP', export_image_quality=82, export_tangents=False)
