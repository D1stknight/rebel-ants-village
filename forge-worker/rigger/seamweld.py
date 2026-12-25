# v2.60 seamweld: a sculpt has two copies of every point along a seam of its picture. When a step gives the two copies
# different bone weights, the cloth opens there as soon as it moves (Pip, Dec 25: a slit down the back of the scarf; one copy
# rode the head 25 % more than the other, and the neck lift then moved them apart by a hair, too far for seamfix to join).
# Points that share a place get the mean of their weights and become one point (the picture's own seam is kept).
# usage: seamweld.py -- in.blend out.blend [distance in metres, default 0.00005]
import bpy, bmesh, sys, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; src, dst = a[:2]; TOL = float(a[2]) if len(a) > 2 else 5e-5


def weld(me):
    md = me.data; n = len(md.vertices); G = len(me.vertex_groups); C = np.empty(n * 3); md.vertices.foreach_get('co', C); C = C.reshape(-1, 3)
    sc = float(np.mean(me.matrix_world.to_scale())) or 1.0; tol = TOL / sc
    # neighbours within tol: a grid of cells, each point looked up in its own and the cells beside it
    par = np.arange(n)

    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for shift in np.ndindex(2, 2, 2):
        key = np.floor(C / (4 * tol) + np.array(shift) * .5).astype(np.int64); o = np.lexsort(key.T); same = (key[o][1:] == key[o][:-1]).all(1)
        run = np.r_[0, np.cumsum(~same)]; first = np.r_[0, np.where(~same)[0] + 1]; size = np.bincount(run)
        for g in np.where(size > 1)[0]:
            ids = o[first[g]:first[g] + size[g]]
            for x in range(len(ids)):
                for y in range(x + 1, len(ids)):
                    if np.linalg.norm(C[ids[x]] - C[ids[y]]) <= tol: par[root(ids[y])] = root(ids[x])
    r = np.array([root(i) for i in range(n)]); size = np.bincount(r, minlength=n); twin = np.where(size[r] > 1)[0]
    if not len(twin): return 0, 0
    W = np.zeros((n, G))
    for i in twin:
        for g in md.vertices[int(i)].groups: W[i, g.group] = g.weight
    S = np.zeros((n, G)); np.add.at(S, r[twin], W[twin]); P = np.zeros((n, 3)); np.add.at(P, r[twin], C[twin]); apart = 0
    bm = bmesh.new(); bm.from_mesh(md); bm.verts.ensure_lookup_table(); dl = bm.verts.layers.deform.active
    for i in twin:
        m = S[r[i]] / size[r[i]]; v = bm.verts[int(i)]; v.co = P[r[i]] / size[r[i]]
        if np.abs(W[i] - m).sum() > .02: apart += 1
        if dl is not None:
            v[dl].clear()
            for k in np.nonzero(m > 1e-4)[0]: v[dl][int(k)] = float(m[k])
    bmesh.ops.remove_doubles(bm, verts=[bm.verts[int(i)] for i in twin], dist=1e-6 / sc)
    left = len(bm.verts); bm.to_mesh(md); bm.free(); md.update(); return n - left, apart


if __name__ == '__main__':
    bpy.ops.wm.open_mainfile(filepath=src)
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: print('seamweld', o.name, 'joined %d, of them with different weights %d' % weld(o))
    bpy.ops.wm.save_as_mainfile(filepath=dst)
