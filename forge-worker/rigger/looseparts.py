"""v2.52 looseparts: takes away small bits the sculpt left hanging in the air (the loose end of a bandana, Warrior 110).
Runs on the source GLB before anything else, only when the API sets FORGE_DROP_LOOSE. A part goes when it is under 3 % of
the mesh and nothing of it comes within 1 cm of the body. Anything unusual: the file is left as it was.
usage: looseparts.py src.glb out.glb"""
import sys,json,struct,shutil,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
src,out=sys.argv[1:3]
def done(why,**k):
    print('looseparts',json.dumps({'applied':False,'why':why,**k})); src!=out and shutil.copyfile(src,out); sys.exit(0)
raw=open(src,'rb').read(); n=struct.unpack('<I',raw[12:16])[0]; j=json.loads(raw[20:20+n]); b=bytearray(raw[28+n:])
ms=[p for m in j['meshes'] for p in m['primitives']]
if len(ms)!=1 or 'extensions' in ms[0] or 'indices' not in ms[0] or ms[0].get('mode',4)!=4: done('not one plain mesh')
def acc(i,t,c):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; w=c*np.dtype(t).itemsize
    if v.get('byteStride',w)!=w: done('interleaved')
    o=v.get('byteOffset',0)+a.get('byteOffset',0); return o,np.frombuffer(bytes(b),t,a['count']*c,o).reshape(-1,c).copy()
_,P=acc(ms[0]['attributes']['POSITION'],np.float32,3); it={5123:np.uint16,5125:np.uint32}[j['accessors'][ms[0]['indices']]['componentType']]; io,F=acc(ms[0]['indices'],it,1); T=F.reshape(-1,3).astype(int)
u,inv=np.unique(np.round(P,5),axis=0,return_inverse=True); inv=inv.ravel(); G=inv[T]; e=np.vstack([G[:,:2],G[:,1:]]); k,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(u),)*2),directed=False)
c=np.bincount(l); main=int(c.argmax())
if k==1: done('nothing loose')
if c[main]<.9*len(u): done('no single body',parts=int(k))
B=u[l==main]; H=B[:,1].max()-B[:,1].min(); tree=cKDTree(B); drop=[q for q in range(k) if q!=main and c[q]<.03*len(u) and tree.query(u[l==q])[0].min()>.01/1.8*H]
if not drop: done('nothing in the air',parts=int(k))
gone=np.isin(l[G[:,0]],drop); keep=T[~gone].astype(it).ravel(); a=j['accessors'][ms[0]['indices']]; b[io:io+keep.nbytes]=keep.tobytes(); a['count']=len(keep); a.pop('min',None); a.pop('max',None)
# points nothing uses any more move onto the body, so no step measures them
dead=np.isin(l[inv],drop); po,_=acc(ms[0]['attributes']['POSITION'],np.float32,3); P[dead]=P[~dead][0]; b[po:po+P.nbytes]=P.astype(np.float32).tobytes(); pa=j['accessors'][ms[0]['attributes']['POSITION']]; pa['min']=[float(x) for x in P.min(0)]; pa['max']=[float(x) for x in P.max(0)]
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); b+=b'\0'*(-len(b)%4)
open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(b))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(b),b'BIN\0')+bytes(b)); print('looseparts',json.dumps({'applied':True,'parts':[int(c[q]) for q in drop],'faces':int(gone.sum())}))
