# weld-proxy auto weights: weld UV-seam duplicates -> near-watertight surface -> bone heat -> copy back by vertex position
import bpy, sys, numpy as np, bmesh
import os as _os, sys as _sys; _sys.path.insert(0,_os.path.dirname(_os.path.abspath(__file__))); OUT=_os.environ.get('FORGE_OUT','.'); CLIPS_DIR=_os.environ.get('FORGE_CLIPS','assets/character')
bpy.ops.wm.open_mainfile(filepath=OUT+'/rigged.blend')
arm=bpy.data.objects['Armature']; mesh=[o for o in bpy.data.objects if o.type=='MESH'][0]
mesh.parent=None
for m in list(mesh.modifiers): mesh.modifiers.remove(m)
mesh.vertex_groups.clear()
proxy=mesh.copy(); proxy.data=mesh.data.copy(); proxy.name='proxy'; bpy.context.scene.collection.objects.link(proxy)
bm=bmesh.new(); bm.from_mesh(proxy.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(proxy.data); bm.free()
# v1.9 part-built characters: solve bone heat on the body only (armour plates float around it and make heat fail);
# the armour takes the weights of the body under it when weights copy back by position
_skip=_os.environ.get('FORGE_PROXY_SKIP_MAT','ARMOR_')
if _skip:
    _mi=[i for i,m in enumerate(proxy.data.materials) if m and any(m.name.startswith(s) for s in _skip.split(','))]
    if _mi:
        bm=bmesh.new(); bm.from_mesh(proxy.data)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in _mi],context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(proxy.data); bm.free()
        print('proxy without',_skip,'verts',len(proxy.data.vertices))
_dec=float(_os.environ.get('FORGE_PROXY_DECIMATE','0') or 0)
if _dec>0:   # dense generator meshes (TRELLIS ~260k verts): bone heat fails; solve on a collapsed proxy, weights copy back by position
    bpy.context.view_layer.objects.active=proxy; md=proxy.modifiers.new('dec','DECIMATE'); md.ratio=_dec
    bpy.ops.object.select_all(action='DESELECT'); proxy.select_set(True); bpy.ops.object.modifier_apply(modifier='dec')
_vox=float(_os.environ.get('FORGE_PROXY_VOXEL','0') or 0)
if _vox>0:   # optional voxel remesh proxy (closes holes / removes internal faces)
    bpy.context.view_layer.objects.active=proxy; md=proxy.modifiers.new('rm','REMESH'); md.mode='VOXEL'; md.voxel_size=_vox
    bpy.ops.object.select_all(action='DESELECT'); proxy.select_set(True); bpy.ops.object.modifier_apply(modifier='rm')
_minc=float(_os.environ.get('FORGE_PROXY_MINCOMP','0') or 0)
if _minc>0:  # drop floating bits (TRELLIS robe tails/tassels as separate shells): bone heat fails for the whole mesh if any shell can't see a bone
    bm=bmesh.new(); bm.from_mesh(proxy.data); bm.verts.ensure_lookup_table(); seen=set(); kill=[]; nv=len(bm.verts)
    for v in bm.verts:
        if v.index in seen: continue
        st=[v]; c=[]; seen.add(v.index)
        while st:
            x=st.pop(); c.append(x)
            for e in x.link_edges:
                o=e.other_vert(x)
                if o.index not in seen: seen.add(o.index); st.append(o)
        if len(c) < _minc*nv: kill+=c
    bmesh.ops.delete(bm,geom=kill,context='VERTS'); bm.to_mesh(proxy.data); bm.free(); print('proxy dropped verts',len(kill))
print('proxy verts',len(proxy.data.vertices))
def heat(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active=arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    return sum(1 for v in ob.data.vertices if sum(g.weight for g in v.groups)<1e-4)/max(1,len(ob.data.vertices))
def solid(size):   # the same surface as one closed skin: nothing inside it, no slivers
    p=mesh.copy(); p.data=mesh.data.copy(); bpy.context.scene.collection.objects.link(p)
    for m in list(p.modifiers): p.modifiers.remove(m)
    p.parent=None; p.vertex_groups.clear(); md=p.modifiers.new('rm','REMESH'); md.mode='VOXEL'; md.voxel_size=size
    bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active=p; bpy.ops.object.modifier_apply(modifier='rm'); return p
# v2.50 bone heat can give up on a whole mesh ("failed to find solution for one or more bones") without an error: every
# vertex came out without a weight and the body stood still while only the new gloves moved (the book's Bushi, Dec 22; the
# rig checks passed him). Then it is solved on a closed skin of the same body, and the weights copy back by position as
# always. A mesh it solves the first time is weighted exactly as before; one nothing solves stops the job here.
_un=heat(proxy)
for _size in (0.008,0.012,0.018):
    if _un<0.5: break
    print('bone heat failed, unweighted share',round(_un,3),'-> closed skin, voxel',_size)
    bpy.data.objects.remove(proxy); proxy=solid(_size); proxy.name='proxy'; _un=heat(proxy); print('closed skin verts',len(proxy.data.vertices),'unweighted share',round(_un,3))
if _un>=0.5: sys.exit('no weights: bone heat found no solution for this sculpt')
PV=np.array([v.co[:] for v in proxy.data.vertices]); nb=len(arm.data.bones)
names=[g.name for g in proxy.vertex_groups]; W=np.zeros((len(PV),len(names)))
for v in proxy.data.vertices:
    for g in v.groups: W[v.index,g.group]=g.weight
print('proxy unweighted',int((W.sum(1)<1e-4).sum()))
PN=np.array([v.normal[:] for v in proxy.data.vertices]); np.savez(OUT+'/proxyW.npz',PV=PV,PN=PN,W=W,names=np.array(names))
