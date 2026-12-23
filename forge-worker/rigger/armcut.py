"""v2.52 armcut: arms that came out of the sculpt melted into the ribs get an armpit (FORGE_NECK_CUT=1: the book's cast only).
On the finished GLB, per side: finds how low the arm joins the body (the height where hand and hips become one piece), the
crease between them above that (random walk over the surface: folds and colour edges are expensive to cross), cuts along it
up to just under the shoulder joint, gives the ribs back to the spine and the sleeve to the arm, and closes both openings.
Bushi 109: joined from the elbow up, so every raised arm pulled his chest plate along.
A side that does not look right is left as it was (report: why).
usage: armcut.py in.glb out.glb [--report r.json]"""
import sys,json,struct,io,shutil,numpy as np
from PIL import Image
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import connected_components
src,out=sys.argv[1:3]; REP=sys.argv[sys.argv.index('--report')+1] if '--report' in sys.argv else None
raw=open(src,'rb').read(); n=struct.unpack('<I',raw[12:16])[0]; j=json.loads(raw[20:20+n]); b=bytearray(raw[28+n:])
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def get(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c=NC[a['type']]; t=np.dtype(CT[a['componentType']]); assert v.get('byteStride',0) in (0,c*t.itemsize)
    return np.frombuffer(bytes(b),t,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c).copy()
def append(i,arr,tg=34962):
    a=j['accessors'][i]; t=CT[a['componentType']]
    if tg==34963: t=np.uint32; a={**a,'componentType':5125}
    d=np.asarray(arr).astype(t).tobytes(); b.extend(b'\0'*(-len(b)%4)); j['bufferViews'].append({'buffer':0,'byteOffset':len(b),'byteLength':len(d),'target':tg}); b.extend(d)
    q={k:v for k,v in a.items() if k not in('byteOffset','bufferView','count','min','max')}; q.update(bufferView=len(j['bufferViews'])-1,count=int(np.asarray(arr).size)//NC[a['type']]); j['accessors'].append(q); return len(j['accessors'])-1
ss=lambda x:(lambda x:x*x*(3-2*x))(np.clip(x,0,1))
names=[j['nodes'][k]['name'].replace('mixamorig:','').replace('mixamorig_','') for k in j['skins'][0]['joints']]; IX={k:i for i,k in enumerate(names)}
ibm=get(j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4); joint=lambda k: np.linalg.inv(ibm[IX[k]].T)[:3,3]
me,pr=max(((m,p) for m in j['meshes'] for p in m['primitives'] if 'baseColorTexture' in j['materials'][p['material']].get('pbrMetallicRoughness',{}) and 'Glove' not in j['materials'][p['material']]['name']),key=lambda q:j['accessors'][q[1]['indices']]['count']); at=pr['attributes']
P=get(at['POSITION']).astype(float); UV=get(at['TEXCOORD_0']); J=get(at['JOINTS_0']).astype(int); W=get(at['WEIGHTS_0']).astype(float); W/=W.sum(1,keepdims=True); F=get(pr['indices']).reshape(-1,3).astype(int)
im=j['images'][j['textures'][j['materials'][pr['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v=j['bufferViews'][im['bufferView']]; T=np.asarray(Image.open(io.BytesIO(bytes(b[v['byteOffset']:v['byteOffset']+v['byteLength']]))).convert('RGB'),float)/255
C=T[np.clip((UV[:,1]%1*T.shape[0]).astype(int),0,T.shape[0]-1),np.clip((UV[:,0]%1*T.shape[1]).astype(int),0,T.shape[1]-1)]
D=np.zeros((len(P),len(names))); [np.add.at(D,(np.arange(len(P)),J[:,k]),W[:,k]) for k in range(J.shape[1])]
used=np.zeros(len(P),bool); used[F]=True
_,wi,inv=np.unique(np.round(P,5),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); X=P[wi].copy(); N=len(X); G=inv[F]; usedw=np.zeros(N,bool); usedw[G]=True
col=np.zeros((N,3)); np.add.at(col,inv,C); col/=np.bincount(inv,minlength=N)[:,None]; DW=D[wi].copy()
fn=np.cross(X[G[:,1]]-X[G[:,0]],X[G[:,2]]-X[G[:,0]]); vn=np.zeros((N,3)); [np.add.at(vn,G[:,k],fn) for k in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True).clip(1e-12)
E=np.unique(np.sort(np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]),1),axis=0); E=E[E[:,0]!=E[:,1]]; d=X[E[:,1]]-X[E[:,0]]; L=np.linalg.norm(d,axis=1).clip(1e-6)
conc=np.clip(((vn[E[:,1]]-vn[E[:,0]])*d).sum(1)/-L,0,2); cd=np.linalg.norm(col[E[:,1]]-col[E[:,0]],axis=1); ew=np.exp(-(conc*6)-(cd*4))/L*0.005+1e-5
adj=lambda e,w: coo_matrix((np.r_[w,w],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(N,N)).tocsr()
armb=lambda s:[i for i,k in enumerate(names) if k.startswith(s) and any(q in k for q in('Arm','Hand'))]
keepG=np.ones(len(G),bool); report={}; walls=[]
def tidy(M):   # the file's four strongest bones a vertex, weights that add up to exactly 1 in its own format
    o=np.argsort(-M,1)[:,:4]; w=np.take_along_axis(M,o,1); w[w<2e-3]=0; w/=w.sum(1,keepdims=True); ct=CT[j['accessors'][at['WEIGHTS_0']]['componentType']]
    if ct is not np.float32: m_=np.iinfo(ct).max; w=np.round(w*m_); w[:,0]+=m_-w.sum(1)
    o=np.where(w==0,0,o); return o,w
for side in ('Left','Right'):
    A,FA=joint(side+'Arm'),joint(side+'ForeArm'); sg=np.sign(A[0]); sx=X[:,0]*sg; ax=abs(A[0]); ab=armb(side); fa=DW[:,ab].sum(1); Lu=np.linalg.norm(FA-A)
    H=np.where(usedw&(DW[:,[i for i in ab if 'ForeArm' in names[i]]].sum(1)>.9))[0]; B=np.where(usedw&(DW[:,[IX['Hips'],IX['Spine']]].sum(1)>.9))[0]
    if len(H)<30 or len(B)<30: report[side]={'applied':False,'why':'no forearm or body found'}; continue
    def split(h):
        m=X[:,1]<h; e=E[m[E].all(1)]; lab=connected_components(adj(e,np.ones(len(e))),directed=False)[1]; lh=np.bincount(lab[H[m[H]]]).argmax(); lb=np.bincount(lab[B[m[B]]]).argmax(); return lab,lh,lb,m
    top=A[1]-.045; hs=np.arange(FA[1]-.02,top,.005); hj=None
    for h in hs:
        lab,lh,lb,m=split(h)
        if lh==lb: hj=h; break
    if hj is None: report[side]={'applied':False,'why':'arm already free'}; continue
    if hj==hs[0]: report[side]={'applied':False,'why':'arm joined below the elbow'}; continue
    if top-hj<.04: report[side]={'applied':False,'why':'a normal armpit','joins':round(float(hj),3)}; continue
    lab,lh,lb,m=split(hj-.006); sB=(m&(lab==lb))|((sx<.62*ax)&(X[:,1]<A[1]+.1)); sA=(m&(lab==lh))|((sx>ax+.05)&(X[:,1]>=hj-.006)); reg=usedw&(sx>0)&(X[:,1]<A[1]+.1)
    sB&=reg; sA&=reg&~sB; e=reg[E].all(1); K=adj(E[e],ew[e]); Lp=diags(np.asarray(K.sum(1)).ravel()+1e-9)-K; fx=sA|sB; fr=reg&~fx; x=np.where(sA,1.,0.); x[fr]=spsolve(Lp[fr][:,fr].tocsc(),-(Lp[fr][:,fx]@x[fx])); isA=reg&(x>.5)
    gA=isA[G]; mixed=reg[G].all(1)&gA.any(1)&~gA.all(1)&(X[G][:,:,1].max(1)<top)
    if not 20<=mixed.sum()<=1500: report[side]={'applied':False,'why':'no clean crease','faces':int(mixed.sum())}; continue
    kg=keepG&~mixed; cutv=np.zeros(N,bool); cutv[G[mixed]]=True
    ge=np.vstack([G[kg][:,[0,1]],G[kg][:,[1,2]],G[kg][:,[2,0]]]); _,ii,ct=np.unique(np.sort(ge,1),axis=0,return_inverse=True,return_counts=True); be=ge[(ct[ii.ravel()]==1)&cutv[ge].all(1)]
    # an even cut line
    nb=adj(np.unique(np.sort(be,1),axis=0),np.ones(len(np.unique(np.sort(be,1),axis=0)))); nb.data[:]=1; dg=np.asarray(nb.sum(1)).ravel(); on=dg>0; Xs=X.copy()
    for _ in range(12): Xs[on]=.5*Xs[on]+.5*(nb@Xs)[on]/dg[on][:,None]
    mv=np.linalg.norm(Xs-X,axis=1); X=X+(Xs-X)*np.minimum(1,.015/np.maximum(mv,1e-9))[:,None]
    # weights: below the armpit the ribs are the spine's and the sleeve the arm's; both fade into the shoulder's own blend
    y=X[:,1]; tor=reg&~isA&(y<top+.02); fade=ss((y-(top-.07))/.09); S1,S2=joint('Spine1')[1],joint('Spine2')[1]; t=ss((y-S1)/(S2-S1)); cl=(names.index(side+'Shoulder'),)
    give=fa*(1-fade)*tor; DW[:,ab]*=np.where(tor,fade,1)[:,None]; DW[:,IX['Spine2']]+=give*t; DW[:,IX['Spine1']]+=give*(1-t)
    slv=isA&(y<top+.02)&(y>FA[1]-.05); oth=[i for i in range(len(names)) if i not in ab and not names[i].startswith('cloth_')]; ow=DW[:,oth].sum(1)*slv*(1-fade); DW[:,oth]*=np.where(slv,fade,1)[:,None]; DW[:,IX[side+'Arm']]+=ow
    e2=np.unique(np.sort(np.vstack([G[kg][:,[0,1]],G[kg][:,[1,2]],G[kg][:,[2,0]]]),1),axis=0); K=adj(e2,np.ones(len(e2))); K.data[:]=1; dg=np.asarray(K.sum(1)).ravel().clip(1); zone=reg&(np.linalg.norm(X-A,axis=1)<.24)&(y>hj-.03)
    for _ in range(10): DW[zone]=(.5*DW+.5*(K@DW)/dg[:,None])[zone]
    # the two openings: a wall from the front cut line to the back one
    roof={}; zm=float(np.median(X[np.unique(be)][:,2])); rows=np.linspace(0,1,15); S=13
    for who,mask in (('ribs',~isA),('sleeve',isA)):
        vb=np.unique(be); vb=vb[mask[vb]]; fr_,bk=vb[X[vb,2]>zm],vb[X[vb,2]<=zm]
        if len(fr_)<6 or len(bk)<6: continue
        lo=max(X[fr_,1].min(),X[bk,1].min()); lo=min(lo,X[vb,1].min()+.02); hi=X[vb,1].max(); ys=lo+(hi-lo)*rows
        def line(q): o=q[np.argsort(X[q,1])]; return np.stack([np.interp(ys,X[o,1],np.convolve(np.pad(X[o,k],3,'edge'),np.ones(7)/7,'valid')) for k in range(3)],1)
        f,k=line(fr_),line(bk); u=np.linspace(0,1,S); arc=np.sin(np.pi*u); pos=f[:,None]*(1-u)[None,:,None]+k[:,None]*u[None,:,None]
        bul=(.022 if who=='ribs' else -.02)*np.sin(np.pi*np.clip(1-rows,.0,.5))[:,None]; pos[:,:,0]+=sg*bul*arc[None]; pos[:,0,2]+=0; pos[:,[0,-1],0]-=sg*(.004 if who=='ribs' else -.004)
        idx=np.arange(len(rows)*S).reshape(len(rows),S); q=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4); fc=np.vstack([q[:,[0,1,2]],q[:,[0,2,3]]]); pp=pos.reshape(-1,3)
        nr=np.zeros_like(pp); nf=np.cross(pp[fc[:,1]]-pp[fc[:,0]],pp[fc[:,2]]-pp[fc[:,0]]); [np.add.at(nr,fc[:,q_],nf) for q_ in range(3)]; nr/=np.linalg.norm(nr,axis=1,keepdims=True).clip(1e-12); want=sg if who=='ribs' else -sg
        if (nr[:,0]*want).mean()<0: nr=-nr; fc=fc[:,::-1]
        near=vb[np.argmin(((pp[:,None]-X[vb][None])**2).sum(2),1)]; cl_=usedw&mask&reg&((y<hj)&(y>hj-.10)&(sx>.6*ax) if who=='ribs' else (y>FA[1]+.02)&(y<hj+.05)&(vn[:,0]*sg<-.2)); c=np.median(col[cl_],0) if cl_.sum()>10 else np.median(col[vb],0)
        walls.append((side+who,pp,nr,DW[near],fc,c)); roof[who]=(pp[-S:],DW[near][-S:],c)
    if len(roof)==2:   # the armpit's roof: from the ribs' top edge to the sleeve's, a little up into the shoulder
        (p1,w1,_),(p2,w2,c2)=roof['ribs'],roof['sleeve']; R=5; pp=[];dw=[]
        for q in range(R): u_=q/(R-1); pp.append(p1*(1-u_)+p2*u_+np.array([0,.012*np.sin(np.pi*u_),0])); dw.append(w1*(1-u_)+w2*u_)
        pp=np.vstack(pp); dw=np.vstack(dw); idx=np.arange(R*S).reshape(R,S); q=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4); fc=np.vstack([q[:,[0,1,2]],q[:,[0,2,3]]])
        if np.cross(pp[fc[:,1]]-pp[fc[:,0]],pp[fc[:,2]]-pp[fc[:,0]])[:,1].sum()>0: fc=fc[:,::-1]
        walls.append((side+'roof',pp,np.tile([0.,-1.,0.],(len(pp),1)),dw,fc,c2))
    keepG=kg; report[side]={'applied':True,'joins':round(float(hj),3),'armpit':round(float(top),3),'faces':int(mixed.sum())}
ok=any(r['applied'] for r in report.values()); print('armcut',json.dumps(report))
if REP: json.dump({'applied':ok,**report},open(REP,'w'))
if not ok:
    if src!=out: shutil.copyfile(src,out)
    sys.exit(0)
P2=X[inv]; j2,w2=tidy(DW[inv]); nr0=at.get('NORMAL')
for k,a_ in (('POSITION',P2),('JOINTS_0',j2),('WEIGHTS_0',w2)): at[k]=append(at[k],a_)
j['accessors'][at['POSITION']].update(min=P2.astype(np.float32).min(0).tolist(),max=P2.astype(np.float32).max(0).tolist()); pr['indices']=append(pr['indices'],F[keepG].reshape(-1,1),34963); j['materials'][pr['material']]['doubleSided']=True
for nm,pp,nr,dw,fc,c in walls:
    jj,ww=tidy(dw); j['materials'].append({'name':'Armpit','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[float(q)**2.2 for q in c]+[1],'metallicFactor':0,'roughnessFactor':.75}})
    q={'attributes':{'POSITION':append(at['POSITION'],pp),'NORMAL':append(nr0,nr),'JOINTS_0':append(at['JOINTS_0'],jj),'WEIGHTS_0':append(at['WEIGHTS_0'],ww)},'indices':append(pr['indices'],fc.reshape(-1,1),34963),'material':len(j['materials'])-1}
    p32=pp.astype(np.float32); j['accessors'][q['attributes']['POSITION']].update(min=p32.min(0).tolist(),max=p32.max(0).tolist()); me['primitives'].append(q)
b+=b'\0'*(-len(b)%4); j['buffers'][0]['byteLength']=len(b); js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x004E4942)+bytes(b))
