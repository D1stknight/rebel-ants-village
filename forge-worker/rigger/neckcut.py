"""v2.51 neckcut: a helmet / mask sculpted in one skin with the collar gets a head of its own (FORGE_NECK_CUT=1, set by the
API for the book's cast only, collection book_cast). On the finished GLB: finds the crease between chin and collar
(random walk over the surface: folds and colour edges are expensive to cross), makes the head side follow the head bone
alone, cuts the skin that joined them and puts a neck between. Bushi 109: his mask stretched down to his chest.
A result that looks wrong is not used: the rig goes on as it was (report: applied false + why).
usage: neckcut.py in.glb out.glb [--report r.json]"""
import sys,json,struct,io,numpy as np
from PIL import Image
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import spsolve
import shutil
src,out=sys.argv[1:3]; REP=sys.argv[sys.argv.index('--report')+1] if '--report' in sys.argv else None
def done(ok,**k):
    r={'applied':ok,**k}; print('neckcut',json.dumps(r))
    if REP: json.dump(r,open(REP,'w'))
    if not ok:
        if src!=out: shutil.copyfile(src,out)
        sys.exit(0)
raw=open(src,'rb').read(); n=struct.unpack('<I',raw[12:16])[0]; j=json.loads(raw[20:20+n]); b=bytearray(raw[28+n:])
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def loc(i): a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; assert not v.get('byteStride') or v['byteStride']==NC[a['type']]*np.dtype(CT[a['componentType']]).itemsize; return a,v.get('byteOffset',0)+a.get('byteOffset',0)
def get(i): a,o=loc(i); c=NC[a['type']]; return np.frombuffer(bytes(b),CT[a['componentType']],a['count']*c,o).reshape(-1,c).copy()
def put(i,x): a,o=loc(i); d=x.astype(CT[a['componentType']]).tobytes(); b[o:o+len(d)]=d
names=[j['nodes'][k]['name'].replace('mixamorig:','').replace('mixamorig_','') for k in j['skins'][0]['joints']]; ibm=get(j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4)
joint=lambda k: np.linalg.inv(ibm[names.index(k)].T)[:3,3]
pr=[p for m in j['meshes'] for p in m['primitives'] if 'Glove' not in j['materials'][p['material']]['name']][0]; at=pr['attributes']
P=get(at['POSITION']); UV=get(at['TEXCOORD_0']); J=get(at['JOINTS_0']).astype(int); W=get(at['WEIGHTS_0']).astype(float); isf=j['accessors'][at['WEIGHTS_0']]['componentType']==5126; W/=W.sum(1,keepdims=True); F=get(pr['indices']).reshape(-1,3).astype(int)
im=j['images'][j['textures'][j['materials'][pr['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v=j['bufferViews'][im['bufferView']]; T=np.asarray(Image.open(io.BytesIO(bytes(b[v['byteOffset']:v['byteOffset']+v['byteLength']]))).convert('RGB'),float)/255
C=T[np.clip((UV[:,1]%1*T.shape[0]).astype(int),0,T.shape[0]-1),np.clip((UV[:,0]%1*T.shape[1]).astype(int),0,T.shape[1]-1)]
_,wi,inv=np.unique(np.round(P,5),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); X=P[wi]; N=len(X); G=inv[F]; col=np.zeros((N,3)); np.add.at(col,inv,C); col/=np.bincount(inv,minlength=N)[:,None]
fn=np.cross(X[G[:,1]]-X[G[:,0]],X[G[:,2]]-X[G[:,0]]); vn=np.zeros((N,3)); [np.add.at(vn,G[:,k],fn) for k in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True).clip(1e-12)
hd,nk,s2=joint('Head'),joint('Neck'),joint('Spine2'); r=np.hypot(X[:,0]-hd[0],X[:,2]-hd[2]) # y up, +z forward
E=np.unique(np.sort(np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]),1),axis=0); E=E[E[:,0]!=E[:,1]]; d=X[E[:,1]]-X[E[:,0]]; L=np.linalg.norm(d,axis=1).clip(1e-6)
conc=np.clip(((vn[E[:,1]]-vn[E[:,0]])*d).sum(1)/-L,0,2) # >0: the surface folds inward here (a crease)
cd=np.linalg.norm(col[E[:,1]]-col[E[:,0]],axis=1); w=np.exp(-(conc*6)-(cd*7))/L*0.005+1e-5
arm=np.array([('Arm' in names[k] or 'Hand' in names[k]) for k in range(len(names))]); dom=J[np.arange(len(J)),W.argmax(1)]; isarm=np.zeros(N,bool); isarm[inv[arm[dom]]]=True; isarm[inv[[names[k] in('LeftShoulder','RightShoulder') for k in dom]]]=True
# the chin: down the front of the face, the surface goes in where the chin ends, before the collar comes out again
front=(np.abs(X[:,0])<.07)&~isarm&(X[:,2]>hd[2]+.02); ys=np.arange(nk[1]-.10,hd[1]+.06,.006); prof=np.array([X[front&(np.abs(X[:,1]-y)<.006),2].max(initial=-9) for y in ys]); prof=np.where(prof<-1,np.nan,prof)
if np.isnan(prof).all(): done(False,why='no front of the neck found')
prof=np.interp(ys,ys[~np.isnan(prof)],prof[~np.isnan(prof)]); prof=np.convolve(np.pad(prof,1,'edge'),[.25,.5,.25],'valid')
crease=float(ys[int(np.argmin(prof))]); near=np.interp(X[:,1],ys,prof)-X[:,2]<.03
lo,hi=s2[1]+.02,hd[1]+.085; seedH=(X[:,1]>hi)&(r<.35); seedB=(X[:,1]<lo)|isarm; chin=front&near&(X[:,1]>crease+.02)&(X[:,1]<hi+.01); seedH|=chin; seedB&=~seedH
A=coo_matrix((np.r_[w,w],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(N,N)).tocsr(); Lp=diags(np.asarray(A.sum(1)).ravel()+1e-9)-A; fx=seedH|seedB; fr=~fx; x=np.where(seedH,1.,0.); x[fr]=spsolve(Lp[fr][:,fr].tocsc(),-(Lp[fr][:,fx]@x[fx])); 
head=x>.5; y0=X[head&~seedH,1].min() if (head&~seedH).any() else hi
hi_i=names.index('Head'); hv=head[inv]; headfam=np.array([k=='Head' or k.startswith('HeadTop') or 'ntenna' in k for k in names]); torso=~hv
# head side: only its own bones (antennae keep theirs)
keep=headfam[J]&(W>0); W2=np.where(keep,W,0); s=W2.sum(1); on=hv&(s<1e-6); W2[hv]/=np.where(s[hv]<1e-6,1,s[hv])[:,None]; J2=J.copy(); J2[on]=0; J2[on,0]=hi_i; W2[on]=0; W2[on,0]=1
# torso side: no head bone; what it had goes to the neck near the throat, else to its other bones
ni=names.index('Neck'); hw=np.where(headfam[J],W,0).sum(1); T2=np.where(headfam[J],0,W); thr=torso&(hw>1e-6); q=np.clip((P[:,1]-(nk[1]-.05))/.07,0,1)*np.clip(1-(np.hypot(P[:,0]-nk[0],P[:,2]-nk[2])-.07)/.05,0,1)
slot=np.argmax(np.where(headfam[J],W,-1),1); idx=np.where(thr)[0]; give=hw[idx]*q[idx]; J2t=J.copy(); J2t[idx,slot[idx]]=ni; T2[idx,slot[idx]]=give; st=T2.sum(1); bad=torso&(st<1e-6); J2t[bad]=0; J2t[bad,0]=names.index('Spine2'); T2[bad]=0; T2[bad,0]=1; T2/=T2.sum(1,keepdims=True).clip(1e-9)
J3=np.where(hv[:,None],J2,J2t); W3=np.where(hv[:,None],W2,T2); W3/=W3.sum(1,keepdims=True); assert np.isfinite(W3).all(); J3[W3==0]=0
def tidy(Jx,Wx):   # one entry per bone, weights that add up to exactly 1 in the file's own format, bone 0 where a weight is 0
    Jx=np.asarray(Jx).astype(int).copy(); Wx=np.asarray(Wx,float).copy()
    for a_ in range(Jx.shape[1]):
        for b_ in range(a_): d_=(Jx[:,a_]==Jx[:,b_])&(Wx[:,a_]>0); Wx[d_,b_]+=Wx[d_,a_]; Wx[d_,a_]=0
    Wx/=Wx.sum(1,keepdims=True); ct=CT[j['accessors'][at['WEIGHTS_0']]['componentType']]
    if ct is not np.float32: m_=np.iinfo(ct).max; Wx=np.round(Wx*m_); q_=np.arange(len(Wx)); Wx[q_,Wx.argmax(1)]+=m_-Wx.sum(1)
    Jx[Wx==0]=0; return Jx,Wx
J3q,W3q=tidy(J3,W3); put(at['JOINTS_0'],J3q); put(at['WEIGHTS_0'],W3q)
# cut the skin that joined chin and collar, close the head underneath and give the body a real neck that goes up into it
side=hv[F]; mixed=side.any(1)&~side.all(1); keepF=F[~mixed]; cutv=np.unique(inv[F[mixed]]); iscut=np.zeros(N,bool); iscut[cutv]=True
g=inv[keepF]; ed=np.vstack([keepF[:,[0,1]],keepF[:,[1,2]],keepF[:,[2,0]]]); ge=inv[ed]; key=np.sort(ge,1); _,ii,ct=np.unique(key,axis=0,return_inverse=True,return_counts=True); ii=ii.ravel(); bd=ed[(ct[ii]==1)&iscut[ge].all(1)&(ge[:,0]!=ge[:,1])]
skin=np.where((C[:,0]>.22)&(C[:,0]<.5)&(C[:,1]<C[:,0]*.8)&(C[:,2]<C[:,0]*.65)&torso&(np.abs(P[:,1]-nk[1])<.05)&(np.hypot(P[:,0]-nk[0],P[:,2]-nk[2])<.12))[0]; low=float(X[head,1].min()); info=dict(crease=round(crease,3),neck=round(float(nk[1]),3),lowest=round(low,3),cutFaces=int(mixed.sum()),edge=len(bd),headVerts=int(hv.sum()),skin=len(skin))
if not 20<=len(bd)<=1200 or low<nk[1]-.10 or not .03<hv.mean()<.6: done(False,why='the cut does not look like a neck',**info)
# even out the ragged cut line (both sides, mostly along the edge)
be=np.unique(np.sort(inv[bd],1),axis=0); nb=coo_matrix((np.ones(len(be)*2),(np.r_[be[:,0],be[:,1]],np.r_[be[:,1],be[:,0]])),(N,N)).tocsr(); dg=np.asarray(nb.sum(1)).ravel(); on_=dg>0; Xs=X.astype(float).copy()
for _ in range(12): Xs[on_]=.5*Xs[on_]+.5*(nb@Xs)[on_]/dg[on_][:,None]
mv=np.linalg.norm(Xs-X,axis=1); Xs=X+(Xs-X)*np.minimum(1,.02/np.maximum(mv,1e-9))[:,None]; P=np.where(on_[inv][:,None],Xs[inv],P).astype(np.float32)
lin=np.median(C[skin],0)**2.2 if len(skin)>=12 else np.array([.03,.03,.035]); dark=[.012,.013,.018]; NJ=J3.shape[1]
def bone(pairs): a=np.zeros(NJ,int); w=np.zeros(NJ); [(a.__setitem__(q,b_),w.__setitem__(q,x_)) for q,(b_,x_) in enumerate(pairs)]; return a,w
def prim(name,color,pos,nor,jj,ww,faces):
    j['materials'].append({'name':name,'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[float(c) for c in color]+[1],'metallicFactor':0,'roughnessFactor':.85}}); pos=np.array(pos,np.float32); jj,ww=tidy(np.array(jj),np.array(ww)); q={'attributes':{'POSITION':append(at['POSITION'],pos),'NORMAL':append(at['NORMAL'],np.array(nor)),'JOINTS_0':append(at['JOINTS_0'],np.array(jj)),'WEIGHTS_0':append(at['WEIGHTS_0'],ww)},'indices':append(pr['indices'],np.array(faces).reshape(-1,1),34963),'material':len(j['materials'])-1}
    j['accessors'][q['attributes']['POSITION']].update(min=pos.min(0).tolist(),max=pos.max(0).tolist()); me['primitives'].append(q)
def append(i,arr,tg=34962):
    a=j['accessors'][i]; d=arr.astype(CT[a['componentType']]).tobytes(); b.extend(b'\0'*(-len(b)%4)); j['bufferViews'].append({'buffer':0,'byteOffset':len(b),'byteLength':len(d),'target':tg}); b.extend(d); q={k:v for k,v in a.items() if k not in('byteOffset','bufferView','count','min','max')}; q.update(bufferView=len(j['bufferViews'])-1,count=arr.size//NC[a['type']]); j['accessors'].append(q); return len(j['accessors'])-1
me=[m for m in j['meshes'] if pr in m['primitives']][0]
j['accessors'][at['POSITION']].update(min=P.min(0).tolist(),max=P.max(0).tolist()); put(at['POSITION'],P)
# neck: a smooth tube from inside the collar up into the helmet
S,R=28,7; y0,y1=nk[1]-.075,hd[1]+.09; pos,nor,jj,ww,fa=[],[],[],[],[]; s2i=names.index('Spine2')
for r_ in range(R+1):
    t=r_/R; y=y0+(y1-y0)*t; z=nk[2]+(hd[2]-nk[2])*t+.004; rad=.088-.016*np.sin(np.pi*min(1,t*1.1)); a,w=bone([(s2i,1-t*3),(ni,t*3)] if t<1/3 else [(ni,1-(t-1/3)*1.5),(hi_i,(t-1/3)*1.5)])
    for q in range(S): th=2*np.pi*q/S; pos.append([nk[0]+np.sin(th)*rad,y,z+np.cos(th)*rad]); nor.append([np.sin(th),0,np.cos(th)]); jj.append(a); ww.append(w)
for r_ in range(R):
    for q in range(S): a_,b_=r_*S+q,r_*S+(q+1)%S; fa+=[[a_,b_,b_+S],[a_,b_+S,a_+S]]
j['materials'][pr['material']]['doubleSided']=True
prim('Neck',lin,pos,nor,jj,ww,fa)
# under the helmet / inside the collar: dark, so an opening never shows the empty inside
pos,nor,jj,ww,fa=[],[],[],[],[]; a,w=bone([(hi_i,1)])
for a_,b_ in bd:
    h=bool(hv[a_]); n0=len(pos)
    for v_ in (b_,a_): pos.append(P[v_]); nor.append([0,-1,0] if h else [0,1,0]); jj.append(J3[v_]); ww.append(W3[v_])
    for v_ in (a_,b_): p=P[v_]; c=nk if not h else hd; f_=.35; pos.append([c[0]+(p[0]-c[0])*f_,p[1]+(.03 if h else -.03),c[2]+(p[2]-c[2])*f_]); nor.append([0,-1,0] if h else [0,1,0]); jj.append(a if h else J3[v_]); ww.append(w if h else W3[v_])
    fa+=[[n0,n0+1,n0+2],[n0,n0+2,n0+3]]
prim('Under',dark,pos,nor,jj,ww,fa)
pr['indices']=append(pr['indices'],keepF.reshape(-1,1),34963); j['buffers'][0]['byteLength']=len(b)
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); b+=b'\0'*(-len(b)%4); j['buffers'][0]['byteLength']=len(b); js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x004E4942)+bytes(b)); done(True,**info)
