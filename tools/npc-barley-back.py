# Barley (sher_miller, build_1798229992108): python tools/npc-barley-back.py <the sculpt after rigger/taildrop.py> assets/forge/sources/npc_barley_mended_v1.glb
# what: Barley's back, where the tail was: the patch taildrop laid in, painted after Miguel's drawing (straps, buttons, belt, plain shirt)
import json,struct,io,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
src,out=sys.argv[-2:]
raw=open(src,'rb').read(); n=struct.unpack('<I',raw[12:16])[0]; j=json.loads(raw[20:20+n]); b=raw[28+n:]
im=j['images'][j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v=j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0)
I=Image.open(io.BytesIO(b[o:o+v['byteLength']])).convert('RGB'); W=I.size[0]; TW,TH=W//4,I.size[1]-W; T=I.crop((0,W,TW,W+TH)); K=4
tx=lambda x:(x-1632.5)*TW/535*K; ty=lambda y:((y-262)*.957+125.8)*K
A=np.asarray(T).astype(float); at=lambda x,y:A[int(ty(y)/K)-3:int(ty(y)/K)+4,int(tx(x)/K)-4:int(tx(x)/K)+5].reshape(-1,3)
med=lambda x,y:np.median(at(x,y),0)
cream=np.median(np.vstack([at(1900,590),at(1800,600),at(2000,600)]),0); strap=med(1772,146); edge=strap*.35+np.array([150,88,40])*.65; belt=med(1800,300)
print('cream',cream,'strap',strap,'belt',belt)
rng=np.random.default_rng(3); big=T.resize((TW*K,TH*K),Image.LANCZOS); C=lambda c:tuple(int(max(0,min(255,q))) for q in c)
# plain shirt, with the weave of the shirt just under it
r0,r1=int(ty(560)),int(ty(628)); weave=np.asarray(big.crop((0,r0,TW*K,r1))).astype(float); weave=weave-np.asarray(Image.fromarray(weave.astype(np.uint8)).filter(ImageFilter.GaussianBlur(30))).astype(float)
h=TH*K; rows=np.abs((np.arange(h)-r0)%(2*(r1-r0))-(r1-r0))%(r1-r0); shirt=Image.fromarray(np.clip(cream+np.roll(weave[rows],57,1)*.9,0,255).astype(np.uint8))
mask=Image.new('L',big.size,0); d=ImageDraw.Draw(mask); d.rectangle((0,ty(150),TW*K,ty(556)),fill=255); mask=mask.filter(ImageFilter.GaussianBlur(10)); base=big.copy(); base.paste(shirt,(0,0),mask)
g=ImageDraw.Draw(base)
def line(p,w,c): g.line([(tx(a),ty(y)) for a,y in p],fill=C(c),width=int(w*K))
def stitch(p,q,c=(196,128,58),n=9,w=1.6):
    for i in range(n):
        a,e=(i+.2)/n,(i+.75)/n; line([(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t) for t in (a,e)],w,c)
for s in (-1,1):
    X=lambda x:1900+s*(1900-x); L=lambda y:1710+.149*y; R=lambda y:1809+.152*y
    g.polygon([(tx(X(L(150)-0)),ty(150)),(tx(X(R(150))),ty(150)),(tx(X(R(262))),ty(262)),(tx(X(L(262))),ty(262))],fill=C(strap))
    line([(X(L(148)+3),148),(X(L(262)+3),262)],5,edge*.8); line([(X(R(148)-3),148),(X(R(262)-3),262)],5,edge*.8)
    stitch((X(L(150)+11),150),(X(L(258)+11),258),n=8); stitch((X(R(150)-11),150),(X(R(258)-11),258),n=8)
    cx,cy=X(1781),206
    for r,c,dx in ((27,strap*.55,0),(25,(150,98,24),0),(22,(214,160,56),0),(15,(236,190,92),-3),(6,(255,232,168),-7)): g.ellipse((tx(cx+dx-r),ty(cy+dx-r),tx(cx+dx+r),ty(cy+dx+r)),fill=C(c))
# the pouches at the sides run on up to the belt
for s in (-1,1):
    X=lambda x:1900+s*(1900-x); q=[(1600,360),(1722,360),(1712,392),(1697,430),(1680,462),(1660,494),(1640,512),(1600,512)]
    g.polygon([(tx(X(a)),ty(y)) for a,y in q],fill=C(strap)); line([(X(a-3),y) for a,y in q[1:7]],6,edge*.85); stitch((X(1705),372),(X(1662),470),n=7)
# the belt, with its loop
g.rectangle((0,ty(260),TW*K,ty(366)),fill=C(belt)); line([(1600,263),(2200,263)],6,belt*.62+40*.38); line([(1600,363),(2200,363)],6,belt*.55+30*.45)
for y in (276,350): stitch((1632,y),(2168,y),n=34)
g.rounded_rectangle((tx(1868),ty(255),tx(1932),ty(371)),radius=8*K,fill=C(belt*.82),outline=C(edge*.75),width=4*K)
line([(1600,371),(2200,371)],8,cream*.78)
base=base.filter(ImageFilter.GaussianBlur(1.5)); N=np.asarray(base.resize((TW,TH),Image.LANCZOS)).astype(float); lum=N.mean(2,keepdims=True); N+=rng.normal(0,1,N.shape[:2]+(1,))*np.where(lum<130,3.5,2.0)
I.paste(Image.fromarray(np.clip(N,0,255).astype(np.uint8)),(0,W)); q=io.BytesIO(); fm='JPEG' if 'jpeg' in im['mimeType'] else 'PNG'; I.save(q,fm,**({'quality':95} if fm=='JPEG' else {})); data=q.getvalue()
B=bytearray(); views=[]
for k,w in enumerate(j['bufferViews']):
    B.extend(b'\0'*(-len(B)%4)); c=data if k==im['bufferView'] else b[w.get('byteOffset',0):w.get('byteOffset',0)+w['byteLength']]; views.append({**w,'byteOffset':len(B),'byteLength':len(c)}); B.extend(c)
B.extend(b'\0'*(-len(B)%4)); j['bufferViews']=views; j['buffers']=[{'byteLength':len(B)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(B))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B))
