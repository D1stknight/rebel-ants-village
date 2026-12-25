# Blender: a light copy of a forged villager for the Hub's shop owners: fewer triangles, one material (the plain glove
# colours painted into a strip of the picture), a 512 px colour picture only, and the few moves an owner uses.
#   Blender -b -P tools/light-villager.py -- <villager.glb> <out.glb> <triangles> [clip,clip,...]
import bpy, sys, numpy as np
src, dst, want, *ex = sys.argv[sys.argv.index('--') + 1:]; want = int(want); KEEP = set(ex[0].split(',')) if ex else {'idle', 'talking', 'wave_short', 'bow', 'nod_yes'}; PX, ROW = 512, 16
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for t in list(arm.animation_data.nla_tracks):
    if not t.strips or t.strips[0].action.name.split('_Armature')[0].split('.')[0] not in KEEP: arm.animation_data.nla_tracks.remove(t)
for a in list(bpy.data.actions):
    if a.name.split('_Armature')[0].split('.')[0] not in KEEP: bpy.data.actions.remove(a)
print('ACTIONS', [a.name for a in bpy.data.actions])
O = [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature()]
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in O]: bpy.data.objects.remove(o)
def base(m):
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']
    if p.is_linked:
        n = p.links[0].from_node
        while n.type != 'TEX_IMAGE': n = next(l.from_node for i in n.inputs for l in i.links)
        return n.image
    return tuple(p.default_value)[:3]
mats = [m for o in O for m in o.data.materials]; tex = next(base(m) for m in mats if not isinstance(base(m), tuple))
# a cape added after the rig (rigger/addcape.py) has a picture of its own: it goes in a band above the body's, and the cape is thinned less
cape = next((base(m) for m in mats if m.name.split('.')[0] == 'Cape' and not isinstance(base(m), tuple)), None); CH = 128 if cape else 0; PY = PX + CH
if cape: cape.scale(256, CH); K_ = np.empty(256 * CH * 4, np.float32); cape.pixels.foreach_get(K_)
tex.scale(PX, PX - ROW)
A = np.empty(PX * (PX - ROW) * 4, np.float32); tex.pixels.foreach_get(A); A = A.reshape(PX - ROW, PX, 4); B = np.ones((PY, PX, 4), np.float32); B[ROW:PX] = A
if cape: B[PX:, :256] = B[PX:, 256:] = K_.reshape(CH, 256, 4)
sw = {}; srgb = lambda c: c * 12.92 if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055
for m in mats:
    c = base(m)
    if isinstance(c, tuple) and m.name not in sw: k = len(sw); sw[m.name] = ((k + .5) * 32 / PX, ROW / 2 / PY); B[:ROW, k * 32:(k + 1) * 32, :3] = [srgb(v) for v in c]
im = bpy.data.images.new('villager', PX, PY); im.pixels.foreach_set(B.ravel()); im.pack()
one = bpy.data.materials.new('Villager'); one.use_nodes = True; one.use_backface_culling = False; n = one.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; p = next(q for q in one.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
one.node_tree.links.new(n.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .8; p.inputs['Metallic'].default_value = 0
if cape:                                          # the cape as an object of its own
    for o in list(O):
        k = next((i for i, m in enumerate(o.data.materials) if m.name.split('.')[0] == 'Cape'), None)
        if k is None or len(o.data.materials) == 1: continue
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        for f in o.data.polygons: f.select = f.material_index == k
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    O = [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature()]
CAPES = {o.name for o in O if cape and o.data.polygons and o.data.materials[o.data.polygons[0].material_index].name.split('.')[0] == 'Cape'}
for o in O:
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    u = o.data.uv_layers[0].data; M = list(o.data.materials)
    for f in o.data.polygons:
        s = sw.get(M[f.material_index].name) if M else None; cp = bool(cape and M and M[f.material_index].name.split('.')[0] == 'Cape')
        for l in f.loop_indices: u[l].uv = s if s else (.004 + min(max(u[l].uv[0], 0), 1) * .492, (PX + 1.5 + min(max(u[l].uv[1], 0), 1) * (CH - 3)) / PY) if cp else (u[l].uv[0], (u[l].uv[1] % 1.0001) * (PX - ROW) / PY + ROW / PY)
    o.data.uv_layers[0].name = 'UVMap'; o.data.materials.clear(); o.data.materials.append(one)
    for f in o.data.polygons: f.material_index = 0
total = sum(len(f.vertices) - 2 for o in O for f in o.data.polygons)
for o in O:
    bpy.context.view_layer.objects.active = o; d = o.modifiers.new('thin', 'DECIMATE'); d.ratio = .32 if o.name in CAPES else min(1, want / total); d.use_collapse_triangulate = True; o.modifiers.move(len(o.modifiers) - 1, 0); bpy.ops.object.modifier_apply(modifier='thin')
bpy.ops.object.select_all(action='DESELECT')
for o in O: o.select_set(True)
bpy.context.view_layer.objects.active = O[0]
if len(O) > 1: bpy.ops.object.join()
print('LIGHT', src.split('/')[-1], total, '->', len(O[0].data.polygons), 'swatches', len(sw))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=88, export_animation_mode='ACTIONS', export_force_sampling=False, export_optimize_animation_size=True, export_yup=True, export_tangents=False)
