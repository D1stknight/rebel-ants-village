# Blender: a scanned pick-up with far too many triangles, thinned (Hub refresh step 1)
#   Blender -b -P tools/thin-glb.py -- <in.glb> <out.glb> <triangles> <picture px>
import bpy, sys, math
src, dst, want, px = sys.argv[sys.argv.index('--') + 1:]; want = int(want); px = int(px)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()
    # flat facets first (their edges and the picture's seams stay where they are), then the rest down to the number asked for
    d = o.modifiers.new('flat', 'DECIMATE'); d.decimate_type = 'DISSOLVE'; d.angle_limit = math.radians(4); d.delimit = {'UV'}; bpy.ops.object.modifier_apply(modifier='flat')
    t = o.modifiers.new('tri', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tri'); k = len(o.data.polygons)
    if k > want: m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = want / k; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(24))
    print('THIN', o.name, n, '-> flat', k, '->', len(o.data.polygons), [round(v, 4) for v in o.dimensions])
plain = {l.from_node.image for m in bpy.data.materials if m.use_nodes for l in m.node_tree.links if l.from_node.type == 'TEX_IMAGE' and l.to_node.type in ('NORMAL_MAP', 'SEPARATE_COLOR')}
for i in bpy.data.images: # (bumps and shine at half the size of the colours)
    n = px // 2 if i in plain else px
    if i.size[0] > n: i.scale(n, n)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=92, export_animations=False, export_yup=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
