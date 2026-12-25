# Fennick (vil_fennick, build_1798212437279), painted by hand instead of a new sculpt: the smile from his front drawing, a goatee in
# his eyebrows' brown (one texture point: rigger/rideon.py), the swirls on his left cheek smoothed, and his back, where taildrop took
# the ball off and left smears: filled from the cloth, belt and hem beside it, the split from the back drawing. Makes assets/forge/sources/npc_fennick_mended_v3.glb;
# api/forge-rig-start.mjs MENDED rigs that build from it.
# usage: Blender's python (numpy, PIL): npc-fennick-face.py <sculpt after rigger/taildrop.py .glb> <front drawing .png> <out .glb> <back drawing .png>
import json,struct,io,sys,numpy as np
from PIL import Image,ImageFilter
r=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',r[12:16])[0]; j=json.loads(r[20:20+n]); bn=bytearray(r[28+n:])
C={'SCALAR':1,'VEC2':2,'VEC3':3}; T={5126:'<f4',5125:'<u4',5123:'<u2'}
def acc(i): a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; return np.frombuffer(bytes(bn),T[a['componentType']],a['count']*C[a['type']],v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,C[a['type']]).copy()
pr=j['meshes'][0]['primitives'][0]; at=pr['attributes']; P,N,U,F=acc(at['POSITION']),acc(at['NORMAL']),acc(at['TEXCOORD_0']),acc(pr['indices']).reshape(-1,3).astype(int)
ar=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1); F=F[ar>1e-14]; used=np.unique(F); mp=np.full(len(P),-1); mp[used]=np.arange(len(used)); print('dropped points',len(P)-len(used)); P,N,U,F=P[used],N[used],U[used],mp[F]   # what the clean-up folded away
U_=.456/800; sx=lambda x:x/U_+400; sy=lambda y:(.4738-y)/U_+400; gx=lambda s:(s-400)*U_; gy=lambda s:.4738-(s-400)*U_
K=2.41; dx=lambda s:(s-420)/K+511.8; dy=lambda s:(s-310)/K+402
D=Image.open(sys.argv[2]).convert('RGB'); A=np.asarray(D,float)
# the smile: how much darker (or lighter) the drawing is than the skin round it, 440-485 px down
X0,X1,Y0,Y1=430,592,438,488; reg=A[Y0:Y1,X0:X1]; bg=np.stack([np.linspace(np.median(reg[:7,:,c],0),np.median(reg[-6:,:,c],0),Y1-Y0) for c in range(3)],-1)
ks=9; bg=np.stack([np.apply_along_axis(lambda v:np.convolve(np.pad(v,ks,'edge'),np.ones(2*ks+1)/(2*ks+1),'valid'),1,bg[...,c]) for c in range(3)],-1)
ratio=np.clip(reg/np.maximum(bg,1),.18,1.04)
yy,xx=np.mgrid[Y0:Y1,X0:X1]; e=((xx-511)/74.)**2+((yy-463)/19.)**2; m=np.clip((1-e)/.35,0,1)[...,None]; ratio=1+(ratio-1)*m
IB=j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; im=j['images'][IB]; v=j['bufferViews'][im['bufferView']]; tex=np.asarray(Image.open(io.BytesIO(bytes(bn[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]))).convert('RGB'),float).copy(); H,W=tex.shape[:2]; print('texture',W,H)
c=P[F].mean(1); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
s=np.where((sx(c[:,0])>210)&(sx(c[:,0])<640)&(sy(c[:,1])>390)&(sy(c[:,1])<530)&(c[:,2]>0)&(fn[:,2]>.15))[0]
zt=c[s,2]; print('mouth faces',len(s),'depth',zt.min().round(3),zt.max().round(3)); s=s[zt>np.percentile(zt,2)-.02]
out=tex.copy(); hit=0
for f in F[s]:
    uv=U[f]*[W,H]-.5; a,b=np.floor(uv.min(0)-1).astype(int),np.ceil(uv.max(0)+1).astype(int); qx,qy=np.meshgrid(np.arange(a[0],b[0]+1),np.arange(a[1],b[1]+1)); d=(uv[1,1]-uv[2,1])*(uv[0,0]-uv[2,0])+(uv[2,0]-uv[1,0])*(uv[0,1]-uv[2,1])
    if abs(d)<1e-9: continue
    l0=((uv[1,1]-uv[2,1])*(qx-uv[2,0])+(uv[2,0]-uv[1,0])*(qy-uv[2,1]))/d; l1=((uv[2,1]-uv[0,1])*(qx-uv[2,0])+(uv[0,0]-uv[2,0])*(qy-uv[2,1]))/d; l2=1-l0-l1; ok=(l0>-.25)&(l1>-.25)&(l2>-.25)
    if not ok.any(): continue
    q=l0[ok,None]*P[f[0]]+l1[ok,None]*P[f[1]]+l2[ok,None]*P[f[2]]; ix,iy=dx(sx(q[:,0]))-X0,dy(sy(q[:,1]))-Y0
    g=(ix>=0)&(iy>=0)&(ix<X1-X0-1)&(iy<Y1-Y0-1); 
    if not g.any(): continue
    ix,iy=ix[g],iy[g]; u0,v0=ix.astype(int),iy.astype(int); fx,fy=(ix-u0)[:,None],(iy-v0)[:,None]; k=(ratio[v0,u0]*(1-fx)+ratio[v0,u0+1]*fx)*(1-fy)+(ratio[v0+1,u0]*(1-fx)+ratio[v0+1,u0+1]*fx)*fy
    ty,tx=np.clip(qy[ok][g],0,H-1),np.clip(qx[ok][g],0,W-1); out[ty,tx]=np.clip(tex[ty,tx]*k,0,255); hit+=len(tx)
print('texels',hit)
# his left cheek: the sculpt's shallow swirls. Skin points only; their shape solved again from the skin round them (biharmonic), the bump picture flat there
_,wi=np.unique(np.round(P,5),axis=0,return_inverse=True); wi=wi.ravel(); nw=wi.max()+1; WP=np.zeros((nw,3)); WP[wi]=P; WF=wi[F]
tc=tex[np.clip((U[:,1]*H).astype(int),0,H-1),np.clip((U[:,0]*W).astype(int),0,W-1)]; skin=(tc[:,0]>150)&(tc[:,1]<125)&(tc[:,2]<95)
bad=np.zeros(nw,bool); np.logical_or.at(bad,wi,~skin)
X,Y,Z=sx(WP[:,0]),sy(WP[:,1]),WP[:,2]; box=(X>575)&(X<830)&(Y>268)&(Y<560)&(Z>-.12)
ed=np.vstack([WF[:,[0,1]],WF[:,[1,2]],WF[:,[2,0]]]); ed=np.unique(np.sort(ed,1),axis=0); ed=ed[ed[:,0]!=ed[:,1]]
near=bad.copy()
for _ in range(2): q=near.copy(); np.logical_or.at(q,ed[:,0],near[ed[:,1]]); np.logical_or.at(q,ed[:,1],near[ed[:,0]]); near=q
R=box&~near; ids=np.where(R)[0]; print('cheek points',len(ids))
ring=R.copy()
for _ in range(2): q=ring.copy(); np.logical_or.at(q,ed[:,0],ring[ed[:,1]]); np.logical_or.at(q,ed[:,1],ring[ed[:,0]]); ring=q
al=np.where(ring)[0]; lo=np.full(nw,-1); lo[al]=np.arange(len(al)); e2=ed[(lo[ed]>=0).all(1)]; m_=len(al); L=np.zeros((m_,m_)); w_=1/np.maximum(np.linalg.norm(WP[e2[:,0]]-WP[e2[:,1]],axis=1),1e-5)
L[lo[e2[:,0]],lo[e2[:,1]]]=-w_; L[lo[e2[:,1]],lo[e2[:,0]]]=-w_; L[np.arange(m_),np.arange(m_)]=-L.sum(1); L/=np.maximum(np.diag(L),1e-9)[:,None]
B=L.T@L; fr=R[al]; new=WP.copy(); new[al[fr]]=np.linalg.solve(B[np.ix_(fr,fr)]+1e-9*np.eye(fr.sum()),-B[np.ix_(fr,~fr)]@WP[al[~fr]]); mv=np.linalg.norm(new-WP,axis=1); print('moved',mv.max().round(4),mv[R].mean().round(4))
P=new[wi]; tn=np.cross(new[WF[:,1]]-new[WF[:,0]],new[WF[:,2]]-new[WF[:,0]]); wn=np.zeros((nw,3)); [np.add.at(wn,WF[:,k],tn) for k in range(3)]; wn/=np.linalg.norm(wn,axis=1,keepdims=True)+1e-12; sel=ring[wi]; N[sel]=wn[wi][sel]
IN=j['textures'][j['materials'][0]['normalTexture']['index']]['source']; vv=j['bufferViews'][j['images'][IN]['bufferView']]; nt=np.asarray(Image.open(io.BytesIO(bytes(bn[vv.get('byteOffset',0):vv.get('byteOffset',0)+vv['byteLength']]))).convert('RGB')).copy(); hN,wN=nt.shape[:2]; msk=np.zeros((hN,wN),bool)
for f in F[R[WF].all(1)]:
    uv=U[f]*[wN,hN]-.5; a_,b_=np.floor(uv.min(0)-1).astype(int),np.ceil(uv.max(0)+1).astype(int); qx,qy=np.meshgrid(np.arange(a_[0],b_[0]+1),np.arange(a_[1],b_[1]+1)); d=(uv[1,1]-uv[2,1])*(uv[0,0]-uv[2,0])+(uv[2,0]-uv[1,0])*(uv[0,1]-uv[2,1])
    if abs(d)<1e-9: continue
    l0=((uv[1,1]-uv[2,1])*(qx-uv[2,0])+(uv[2,0]-uv[1,0])*(qy-uv[2,1]))/d; l1=((uv[2,1]-uv[0,1])*(qx-uv[2,0])+(uv[0,0]-uv[2,0])*(qy-uv[2,1]))/d; ok=(l0>-.2)&(l1>-.2)&(1-l0-l1>-.2); msk[np.clip(qy[ok],0,hN-1),np.clip(qx[ok],0,wN-1)]=True
print('bump texels',msk.sum(),nt[msk].std(0).round(1)); nt[msk]=[128,128,255]
# his back, where the ball was taken off: belt, vest and the split hem from the back drawing (sheet = the places read off both pictures side by side)
BD=np.asarray(Image.open(sys.argv[4]).convert('RGB'),float); Q=1.2655; dbx=lambda X:(X*Q+143)*1536/1630; dby=lambda Y:Y*Q*1536/1630
UU=.9497/800; mx=lambda X:-((X*Q-1640)-400)*UU; my=lambda Y:-.153-((Y*Q-815)-400)*UU; ix_=lambda x:(-x/UU+400+1640)/Q; iy_=lambda y:((-.153-y)/UU+400+815)/Q
KX,KY=1.187,1.17; toD=lambda X,Y:((X-1611)/KX+315,(Y-891)/KY+666)
med=lambda A_,x0,x1,y0,y1:np.median(A_[int(y0):int(y1),int(x0):int(x1)].reshape(-1,3),0)
dcol=np.array([med(BD,dbx(300),dbx(345),dby(600),dby(640)),med(BD,dbx(260),dbx(380),dby(656),dby(676)),med(BD,dbx(355),dbx(395),dby(778),dby(790)),med(BD,dbx(311),dbx(322),dby(720),dby(760)),med(BD,dbx(240),dbx(290),dby(850),dby(880))])
tc=out[np.clip((U[:,1]*H).astype(int),0,H-1),np.clip((U[:,0]*W).astype(int),0,W-1)]; bx,by=ix_(P[:,0]),iy_(P[:,1]); bk=(P[:,2]<0)&(N[:,2]<-.3)
mm=lambda x0,x1,y0,y1:np.median(tc[bk&(bx>x0)&(bx<x1)&(by>y0)&(by<y1)],0)
mcol=np.array([mm(1620,1700,760,850),mm(1560,1600,800,850),mm(1445,1490,1045,1068),[214,186,138],mm(1450,1540,1110,1180)]); print('drawing',dcol.astype(int).tolist(),'model',mcol.astype(int).tolist())
# the two broken clasps under the belt: loose bits go, the cloth is solved again smooth from what is round it
_,wi=np.unique(np.round(P,5),axis=0,return_inverse=True); wi=wi.ravel(); nw=wi.max()+1; WP=np.zeros((nw,3)); WP[wi]=P; WF=wi[F]
ed=np.vstack([WF[:,[0,1]],WF[:,[1,2]],WF[:,[2,0]]]); ed=np.unique(np.sort(ed,1),axis=0); ed=ed[ed[:,0]!=ed[:,1]]
X,Y=ix_(WP[:,0]),iy_(WP[:,1]); inb=(X>1496)&(X<1726)&(Y>906)&(Y<1002)&(WP[:,2]<0); cz={}
for i in np.where(inb)[0]: k=(int(X[i]//9),int(Y[i]//9)); cz[k]=min(cz.get(k,9),WP[i,2])
R=inb.copy(); R[inb]=[WP[i,2]<cz[(int(X[i]//9),int(Y[i]//9))]+.05 for i in np.where(inb)[0]]
lab=np.arange(nw); e3=ed[R[ed].all(1)]
while True:
    m_=np.minimum(lab[e3[:,0]],lab[e3[:,1]]); q=lab.copy(); np.minimum.at(q,e3[:,0],m_); np.minimum.at(q,e3[:,1],m_); q=q[q]
    if (q==lab).all(): break
    lab=q
held=set(lab[ed[R[ed[:,0]]&~R[ed[:,1]],0]])|set(lab[ed[R[ed[:,1]]&~R[ed[:,0]],1]]); loose=R&~np.isin(lab,list(held)); print('back points',R.sum(),'loose',loose.sum())
F=F[~loose[WF].any(1)]; WF=wi[F]; R&=~loose; ed=ed[~loose[ed].any(1)]; ring=R.copy()
for _ in range(2): q=ring.copy(); np.logical_or.at(q,ed[:,0],ring[ed[:,1]]); np.logical_or.at(q,ed[:,1],ring[ed[:,0]]); ring=q
al=np.where(ring)[0]; lo=np.full(nw,-1); lo[al]=np.arange(len(al)); e2=ed[(lo[ed]>=0).all(1)]; m_=len(al); L=np.zeros((m_,m_)); w_=1/np.maximum(np.linalg.norm(WP[e2[:,0]]-WP[e2[:,1]],axis=1),1e-3)
L[lo[e2[:,0]],lo[e2[:,1]]]=-w_; L[lo[e2[:,1]],lo[e2[:,0]]]=-w_; L[np.arange(m_),np.arange(m_)]=-L.sum(1); L/=np.maximum(np.diag(L),1e-9)[:,None]
B=L.T@L; fr=R[al]; new=WP.copy(); new[al[fr]]=np.linalg.solve(B[np.ix_(fr,fr)]+1e-9*np.eye(fr.sum()),-B[np.ix_(fr,~fr)]@WP[al[~fr]]); print('moved',np.linalg.norm(new-WP,axis=1).max().round(3))
P=new[wi]; tn=np.cross(new[WF[:,1]]-new[WF[:,0]],new[WF[:,2]]-new[WF[:,0]]); wn=np.zeros((nw,3)); [np.add.at(wn,WF[:,k],tn) for k in range(3)]; wn/=np.linalg.norm(wn,axis=1,keepdims=True)+1e-12; N[ring[wi]]=wn[wi][ring[wi]]
# the back as a flat picture (seen straight from behind), the damage filled from the cloth, belt and hem right beside it, the split
# in the middle from the drawing; then only what changed goes back on the texture
S=4; X0,Y0,WW,HH=1420,735,380,385
def flat(P,U,F,tex):
    H,W=tex.shape[:2]; im=np.full((HH*S,WW*S,3),255.); zb=np.full((HH*S,WW*S),9.); X,Y=(ix_(P[:,0])-X0)*S,(iy_(P[:,1])-Y0)*S
    T=F[(X[F].max(1)>0)&(X[F].min(1)<WW*S)&(Y[F].max(1)>0)&(Y[F].min(1)<HH*S)&(P[F,2].min(1)<.02)]
    for f in T:
        x,y=X[f],Y[f]; a0,a1=int(max(0,x.min())),int(min(WW*S-1,np.ceil(x.max()))); b0,b1=int(max(0,y.min())),int(min(HH*S-1,np.ceil(y.max())))
        if a1<a0 or b1<b0: continue
        qx,qy=np.meshgrid(np.arange(a0,a1+1),np.arange(b0,b1+1)); d=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(d)<1e-9: continue
        l0=((y[1]-y[2])*(qx-x[2])+(x[2]-x[1])*(qy-y[2]))/d; l1=((y[2]-y[0])*(qx-x[2])+(x[0]-x[2])*(qy-y[2]))/d; l2=1-l0-l1; ok=(l0>=-1e-3)&(l1>=-1e-3)&(l2>=-1e-3); z=l0*P[f[0],2]+l1*P[f[1],2]+l2*P[f[2],2]; ok&=z<zb[qy,qx]
        if not ok.any(): continue
        uv=l0[ok,None]*U[f[0]]+l1[ok,None]*U[f[1]]+l2[ok,None]*U[f[2]]; im[qy[ok],qx[ok]]=tex[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)]; zb[qy[ok],qx[ok]]=z[ok]
    return im,zb

FL,_z=flat(P,U,F,out); FN=FL.copy(); gX,gY=np.meshgrid(np.arange(WW*S)/S+X0,np.arange(HH*S)/S+Y0); dd=np.abs(gX-1611); sm=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
def pick(I_,x,y): u,v=np.clip((x-X0)*S,0,WW*S-2),np.clip((y-Y0)*S,0,HH*S-2); a_,b_=u.astype(int),v.astype(int); p_,q_=(u-a_)[...,None],(v-b_)[...,None]; return (I_[b_,a_]*(1-p_)+I_[b_,a_+1]*p_)*(1-q_)+(I_[b_+1,a_]*(1-p_)+I_[b_+1,a_+1]*p_)*q_
tri=lambda t,n:n-np.abs(np.mod(t,2*n)-n)
D_=[0,30,51,71,91,111,131,171]; Tq=np.interp(dd,D_,[1041,1037,1031,1023.5,1018,1013,1010,1005]); Bq=np.interp(dd,[0,31,71,111,171],[1054,1050,1042,1035,1027])
def box(I_,n):
    for ax in (0,1): c=np.cumsum(np.concatenate([np.repeat(np.take(I_,[0],ax),n+1,ax),I_,np.repeat(np.take(I_,[-1],ax),n,ax)],ax),ax); z_=I_.shape[ax]; I_=(np.take(c,np.arange(z_)+2*n+1,ax)-np.take(c,np.arange(z_),ax))/(2*n+1)
    return I_
mix=lambda A_,B_,m_:A_*(1-m_[...,None])+B_*m_[...,None]
# cloth: the vest's own weave from above the belt, in the shade of the skirt left and right of it
cl=FL[int((748-Y0)*S):int((842-Y0)*S),int((1494-X0)*S):int((1560-X0)*S)]; dt=cl-box(cl,14); rw=lambda a_,b_:box(np.median(FL[:,int((a_-X0)*S):int((b_-X0)*S)],1)[:,None],3)[:,0]
row=np.clip(gY,914,1004); L_,R_=rw(1488,1503),rw(1722,1736); li=np.clip(((row-Y0)*S).astype(int),0,HH*S-1); t_=np.clip((gX-1496)/(1729-1496),0,1)[...,None]; shade=box(L_[li]*(1-t_)+R_[li]*t_,10)
cloth=np.clip(shade+dt[tri(((gY-Y0)*S).astype(int),dt.shape[0]-1),tri(((gX-X0)*S).astype(int),dt.shape[1]-1)],0,255)
FN=mix(FN,cloth,sm((118-dd)/6)*sm((gY-908.5)/2.5)*sm((Tq+3-gY)/2))
# the upper hem: its own stitched band from further out, on the hem's curve
ds=np.where(dd<104,104+tri(104-dd,46),dd); Td=np.interp(ds,D_,[1041,1037,1031,1023.5,1018,1013,1010,1005]); Bd=np.interp(ds,[0,31,71,111,171],[1054,1050,1042,1035,1027]); v_=(gY-Tq)/(Bq-Tq)
FN=mix(FN,pick(FL,1611+np.sign(gX-1611+1e-6)*ds,Td+v_*(Bd-Td)),sm((107-dd)/6)*sm((gY-Tq+2.5)/1.5)*sm((Bq+1-gY)/1.5))
# the belt between the buckles
FN=mix(FN,pick(FL,1485+tri(gX-1550,22),gY),sm((gX-1551)/5)*sm((1663-gX)/5)*sm((gY-878)/2)*sm((910-gY)/2))
# the split from the back drawing: two trims and the shirt between them
DX,DY=(gX-1611)/KX+315,np.minimum(680+(gY-907)/1.44,782); u,v=np.clip(dbx(DX),0,BD.shape[1]-2),np.clip(dby(DY),0,BD.shape[0]-2); u0,v0=u.astype(int),v.astype(int); fx,fy=(u-u0)[...,None],(v-v0)[...,None]
c_=(BD[v0,u0]*(1-fx)+BD[v0,u0+1]*fx)*(1-fy)+(BD[v0+1,u0]*(1-fx)+BD[v0+1,u0+1]*fx)*fy; lum=np.array([.3,.6,.1])
inn=1+(gY-907)*.155; oth=16.5+(gY-907)*.155; isC=sm((inn+1-dd)/2)
gold=np.median(pick(FL,np.linspace(1450,1500,60),np.linspace(1024,1030,60)),0); go=np.clip(.3*c_*(gold/dcol[2])+.7*gold*np.clip((c_@lum)/(dcol[2]@lum),.6,1.4)[...,None],0,255); cr=np.clip(.4*c_*(mcol[3]/dcol[3])+.6*mcol[3]*np.clip((c_@lum)/(dcol[3]@lum),.6,1.15)[...,None],0,255)
FN=mix(FN,go*(1-isC[...,None])+cr*isC[...,None],sm((oth-dd)/1.5)*sm((gY-909)/1.5)*sm((Bq-gY)/1.2))
CH=np.clip(box((np.abs(FN-FL).max(-1,keepdims=True)>1.5).astype(float),2)[...,0]*1.6,0,1)
cb=P[F].mean(1); nb=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); nb/=np.linalg.norm(nb,axis=1,keepdims=True)+1e-12; X,Y=ix_(cb[:,0]),iy_(cb[:,1])
near=(X>1470)&(X<1755)&(Y>870)&(Y<1070)&(cb[:,2]<0); cell={}
for i in np.where(near)[0]: k=(int(X[i]//7),int(Y[i]//7)); cell[k]=min(cell.get(k,9),cb[i,2])
hk=(Y>906)&(Y<950)&(np.abs(np.abs(X-1611)-88)<20)
fs=[i for i in np.where(near&((nb[:,2]<-.05)|hk))[0] if cb[i,2]<cell[(int(X[i]//7),int(Y[i]//7))]+(.06 if hk[i] else .03)]; print('back faces',len(fs)); before=out.copy(); nm_=[]
for f in F[fs]:
    uv=U[f]*[W,H]-.5; a_,b_=np.floor(uv.min(0)-2).astype(int),np.ceil(uv.max(0)+2).astype(int); qx,qy=np.meshgrid(np.arange(a_[0],b_[0]+1),np.arange(a_[1],b_[1]+1)); d=(uv[1,1]-uv[2,1])*(uv[0,0]-uv[2,0])+(uv[2,0]-uv[1,0])*(uv[0,1]-uv[2,1])
    if abs(d)<1e-9: continue
    l0=((uv[1,1]-uv[2,1])*(qx-uv[2,0])+(uv[2,0]-uv[1,0])*(qy-uv[2,1]))/d; l1=((uv[2,1]-uv[0,1])*(qx-uv[2,0])+(uv[0,0]-uv[2,0])*(qy-uv[2,1]))/d; l2=1-l0-l1; ok=(l0>-.3)&(l1>-.3)&(l2>-.3)
    if not ok.any(): continue
    q=l0[ok,None]*P[f[0]]+l1[ok,None]*P[f[1]]+l2[ok,None]*P[f[2]]; X_,Y_=ix_(q[:,0]),iy_(q[:,1]); w=pick(CH[...,None],X_,Y_)[:,0]
    if w.max()<=.02: continue
    ty,tx=np.clip(qy[ok],0,H-1),np.clip(qx[ok],0,W-1); out[ty,tx]=before[ty,tx]*(1-w[:,None])+pick(FN,X_,Y_)*w[:,None]; nm_.append((ty,tx,w>.5))
for ty,tx,g in nm_: nt[(ty[g]*hN)//H,(tx[g]*wN)//W]=[128,128,255]
# the goatee: a small tuft on the chin, its outline from the drawing (widths by height), brown as the eyebrows
front=lambda px,py:(lambda q:P[q,2].max() if len(q) else None)(np.where((abs(sx(P[:,0])-px)<9)&(abs(sy(P[:,1])-py)<7)&(N[:,2]>.05))[0])
brow=np.where((abs(sx(P[:,0])-590)<50)&(abs(sy(P[:,1])-75)<14)&(N[:,2]>.3)&(P[:,2]>0))[0]; col=[(tex[int(U[i,1]*H)%H,int(U[i,0]*W)%W].sum(),i) for i in brow]; col.sort(); bi=col[len(col)//4][1]; print('brow colour',tex[int(U[bi,1]*H)%H,int(U[bi,0]*W)%W])
top,tip=497,600; rows=22; seg=28; cx=420; zz=[front(cx,y) for y in range(490,600,6)]; print('chin line',[None if q is None else round(float(q),3) for q in zz])
z0=front(cx,top+4); V=[];ring=[]
for i in range(rows+1):
    t=i/rows; y=top+(tip-top)*t; w=36*np.interp(t,[0,.06,.14,.26,.4,.55,.7,.84,.94,1],[.42,.72,.9,1,.96,.82,.6,.34,.14,.02]); surf=front(cx,min(y,590)); back=min(z0,(surf if surf is not None else z0)); lean=z0-.030*t**.8-.006; dep=.014*np.sin(np.pi*np.clip(t*.9+.08,0,1))+.002
    for k in range(seg):
        a=2*np.pi*k/seg; rid=1+.05*np.cos(a*9+t*2.5); V.append([gx(cx+w*np.cos(a)*rid),gy(y),lean+(dep*np.sin(a)*rid if np.sin(a)>0 else max(-(lean-back)-.012,-.05)*-np.sin(a)*(1-t)**.6)])
V=np.array(V); G=[]
for i in range(rows):
    for k in range(seg): a,b=i*seg+k,i*seg+(k+1)%seg; G+=[[a,a+seg,b],[b,a+seg,b+seg]]
V=np.vstack([V,V[:seg].mean(0),V[-seg:].mean(0)]); q=len(V)
for k in range(seg): G+=[[q-2,k,(k+1)%seg],[q-1,rows*seg+(k+1)%seg,rows*seg+k]]
G=np.array(G); vol=np.einsum('ij,ij->i',V[G[:,0]],np.cross(V[G[:,1]],V[G[:,2]])).sum(); G=G if vol>0 else G[:,::-1]
nv=np.zeros_like(V); t_=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); [np.add.at(nv,G[:,k],t_) for k in range(3)]; nv/=np.linalg.norm(nv,axis=1,keepdims=True)+1e-12
P2,N2,U2,F2=np.vstack([P,V]),np.vstack([N,nv]),np.vstack([U,np.repeat(U[bi][None],len(V),0)]),np.vstack([F,G+len(P)])
buf=io.BytesIO(); Image.fromarray(out.astype('u1')).save(buf,'JPEG',quality=95,subsampling=0)
imgs=[bytes(bn[j['bufferViews'][i['bufferView']].get('byteOffset',0):][:j['bufferViews'][i['bufferView']]['byteLength']]) for i in j['images']]; imgs[IB]=buf.getvalue(); b9=io.BytesIO(); Image.fromarray(nt).save(b9,'PNG'); imgs[IN]=b9.getvalue(); j['images'][IN]['mimeType']='image/png'; j['images'][IB]['mimeType']='image/jpeg'
parts=[P2.astype('<f4').tobytes(),N2.astype('<f4').tobytes(),U2.astype('<f4').tobytes(),F2.astype('<u4').tobytes()]+imgs; b=b''; bv=[]
for p in parts: b+=b'\0'*(-len(b)%4); bv.append({'buffer':0,'byteOffset':len(b),'byteLength':len(p)}); b+=p
b+=b'\0'*(-len(b)%4); j['bufferViews']=bv; j['buffers']=[{'byteLength':len(b)}]
j['accessors']=[{'bufferView':0,'componentType':5126,'count':len(P2),'type':'VEC3','min':P2.min(0).tolist(),'max':P2.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(P2),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(P2),'type':'VEC2'},{'bufferView':3,'componentType':5125,'count':F2.size,'type':'SCALAR'}]
for k,i in enumerate(j['images']): i['bufferView']=4+k
at.clear(); at.update(POSITION=0,NORMAL=1,TEXCOORD_0=2); pr['indices']=3
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(sys.argv[3],'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(b),0x4E4942)+b); print('out',len(b))
