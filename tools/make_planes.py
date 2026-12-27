"""Voxel planes -> 32-heading sprite sheets (8 x 4 frames, 72 px), same layout as KORY'S BIG WATER. f = forward, r = right, h = up, in pixels."""
import numpy as np, sys
from PIL import Image
S=2 # voxels per pixel
hx=lambda s:np.array([int(s[i:i+2],16) for i in(1,3,5)],float)
F,R,H=np.meshgrid(np.arange(-31,31,1/S),np.arange(-33,33,1/S),np.arange(-11,19,1/S),indexing='ij')
class V:
    def __init__(s): s.o=np.zeros(F.shape,bool); s.c=np.zeros(F.shape+(3,))
    def add(s,m,c): s.o|=m; s.c[m]=hx(c)
    def tint(s,m,c): m=m&s.o; s.c[m]=hx(c)
def jet():
    v=V(); W,G,Y,D='#f4f1e6','#1f7a46','#f2c23a','#22304a'
    t=(F+25)/52; rad=4.6*np.sqrt(np.clip(np.where(F>13,1-((F-13)/14)**2,np.where(F<-10,1-.75*((-10-F)/16)**1.4,1)),0,1)); up=np.where(F<-10,(-10-F)*.12,0)
    fus=(F>-26)&(F<27)&((R**2+(H-up)**2)<rad**2); v.add(fus,W)
    a=np.abs(R); wing=(a<27)&(a>2)&(F<6-a*.52)&(F>-6-a*.34)&(np.abs(H+2-a*.05)<.9); v.add(wing,W); v.tint(wing&(a>22),G); v.tint(wing&(a>20.6)&(a<22),Y)
    v.add((a>26)&(a<27.6)&(F<-7.6)&(F>-14)&(H>-1)&(H<4+(-F-8)*.25),G) # winglets
    for s in(-1,1):
        e=((R-s*7)**2+(H-1.5)**2<2.9**2)&(F>-19)&(F<-8); v.add(e,W); v.tint(e&(F>-9.6),D); v.tint(e&(F<-17.6),'#5a6478'); v.tint(e&(F<-14)&(F>-16),Y); v.add((np.abs(R-s*4)<2)&(np.abs(H-1.2)<.8)&(F>-17)&(F<-10),W)
    fin=(a<.9)&(H>2)&(H<14)&(F<-13-H*.75)&(F>-24-H*.42); v.add(fin,G); v.tint(fin&(H>9)&(H<10.5),Y)
    v.add((a<10)&(np.abs(H-13.6)<.8)&(F<-22-a*.35)&(F>-28.5-a*.2),G)
    v.tint(fus&(H<-1.6),G); v.tint(fus&(H>=-1.6)&(H<-.7),Y); v.tint(fus&(F>17)&(F<21.5)&(H>1),D); v.tint(fus&(H>.4)&(H<2)&(F<14)&(F>-9)&((F*S).astype(int)%7<4),D); return v
def biplane():
    v=V(); A,C,D='#d8372c','#fbe6b0','#2a2036'; a=np.abs(R)
    rad=np.where(F>10,4.4,4.4-np.clip(-F+10,0,40)*.105); fus=(F>-22)&(F<16)&(R**2+(H)**2<rad**2); v.add(fus,A); v.add((F>=13)&(F<18)&(R**2+H**2<4.8**2),'#c9ced8'); v.tint((F>17),D); v.tint(fus&(np.abs(H-.3)<.8),C)
    for h,w in((8,28),(-3.5,25)): m=(a<w)&(np.abs(H-h)<.9)&(F<12-(a>w-3)*(a-w+3))&(F>2); v.add(m,A if h>0 else C); v.tint(m&(a>w-7)&(a<w-3),C if h>0 else A)
    for x in(13,): v.add((np.abs(a-x)<.7)&(H>-3)&(H<8)&((np.abs(F-4)<.7)|(np.abs(F-10)<.7)),D)
    v.add((np.abs(a-2.5)<.6)&(H>3)&(H<8)&((np.abs(F-4)<.6)|(np.abs(F-10)<.6)),D); v.add((a<2.2)&(H>3)&(H<4.6)&(F>-6)&(F<0),D); v.add((R**2+(F+3)**2+(H-6)**2)<2.4**2,'#8a5a34')
    v.add((a<.8)&(H>1)&(H<9)&(F<-15-H*.3)&(F>-23),A); v.add((a<10)&(np.abs(H-1)<.8)&(F<-16)&(F>-22),A); v.tint((a>6.5)&(a<9)&(F<-15)&(np.abs(H-1)<.8),C)
    v.add((np.abs(a-5)<1.1)&((F-9)**2+(H+7.5)**2<2.8**2),D); return v
def cart():
    v=V(); G,W,D,Y='#2f8f4a','#f6f2e6','#241d30','#f2c23a'; a=np.abs(R)
    v.add((a<7)&(F>-14)&(F<14)&(H>-5)&(H<-1),G); v.add((a<7)&(F>9)&(F<15-(H+1)*.5)&(H>=-1)&(H<4),G); v.add((a<6.4)&(F>-9)&(F<-1)&(H>=-1)&(H<1.6),'#c9a06a'); v.add((a<6.4)&(F>-10.5)&(F<-8)&(H>=-1)&(H<7),'#b88a54')
    v.add((a<6.6)&(F>-15)&(F<-10)&(H>=-1)&(H<2),D)
    for i,x in enumerate((-4,0,4)): v.add((np.abs(R-x)<1.7)&(np.abs(F+13)<1.7)&(H>=0)&(H<8),['#d8372c','#2f6fc0','#f2c23a'][i]); v.add((np.abs(R-x)<1.1)&(np.abs(F+13)<1.1)&(H>=8)&(H<10.5),'#c9ced8')
    for x in(-6.2,6.2):
        for f in(-8.5,8.5): v.add((np.abs(R-x)<.6)&(np.abs(F-f)<.6)&(H>0)&(H<13),D)
        for f in(-9,9): v.add((np.abs(R-x*1.08)<1.3)&((F-f)**2+(H+5.5)**2<3.4**2),D); v.tint((np.abs(R-x*1.08)<1.3)&((F-f)**2+(H+5.5)**2<1.5**2),W)
    v.add((a<8.4)&(F>-11.5)&(F<11.5)&(H>=13)&(H<15),W); v.tint((a>7.2)&(H>=13)&(H<15),Y)
    m=(a>7)&(a<29)&(np.abs(H+1.6)<.9)&(F<5-a*.06)&(F>-5+a*.06); v.add(m,W); v.tint(m&(a>22),G); v.tint(m&(a>20.4)&(a<22),Y); v.add((a<.8)&(H>1)&(H<11)&(F<-16)&(F>-23+H*.2),G); v.add((a<9)&(np.abs(H-1.5)<.8)&(F<-17)&(F>-23),W); v.add((a<1)&(F<-14)&(F>-19)&(np.abs(H)<1.4),D); v.add((np.abs(a-4.5)<1.2)&(F>13)&(F<15)&(np.abs(H-1)<1.2),'#fff0a0'); return v
def sheet(v,name):
    o=v.o; P=np.pad(o,1); up=~P[1:-1,1:-1,2:]; n=np.stack([P[:-2,1:-1,1:-1]*1.-P[2:,1:-1,1:-1],P[1:-1,:-2,1:-1]*1.-P[1:-1,2:,1:-1],P[1:-1,1:-1,:-2]*1.-P[1:-1,1:-1,2:]],-1)
    sh=o&~(P[:-2,1:-1,1:-1]&P[2:,1:-1,1:-1]&P[1:-1,:-2,1:-1]&P[1:-1,2:,1:-1]&P[1:-1,1:-1,:-2]&P[1:-1,1:-1,2:]); f,r,h,c,n=F[sh],R[sh],H[sh],v.c[sh],n[sh]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-6
    out=np.zeros((288,576,4),np.uint8)
    for k in range(32):
        a=k/32*2*np.pi; C,Z=np.cos(a),np.sin(a); x=f*C-r*Z; g=f*Z+r*C; y=g*.64-h*.78; d=g*.78+h*.64; nx=n[:,0]*C-n[:,1]*Z; ny=n[:,0]*Z+n[:,1]*C
        L=.62+.42*n[:,2]-.22*nx-.1*ny; L=np.where(L>.95,1.06,np.where(L>.66,.9,np.where(L>.4,.7,.52))); col=c*L[:,None]; col=np.where((L<.8)[:,None],col*np.array([.94,.94,1.1]),col)
        X=np.round(x+36).astype(int); Y=np.round(y+38).astype(int); ok=(X>1)&(X<70)&(Y>1)&(Y<70); q=np.argsort(d[ok]); im=np.zeros((72,72,4)); im[Y[ok][q],X[ok][q],:3]=np.clip(col[ok][q],0,255); im[Y[ok][q],X[ok][q],3]=255
        A=im[...,3]>0; E=np.zeros_like(A); E[1:]|=A[:-1]; E[:-1]|=A[1:]; E[:,1:]|=A[:,:-1]; E[:,:-1]|=A[:,1:]; E&=~A; im[E]=(23,18,31,255); out[k//8*72:k//8*72+72,k%8*72:k%8*72+72]=im
    Image.fromarray(out).save(name+'.png')
sheet(jet(),'jet'); sheet(biplane(),'biplane'); sheet(cart(),'cart')
w=Image.open('ui/map/world.png').convert('RGBA'); s=Image.new('RGBA',(330,300))
for i,n in enumerate(('jet','biplane','cart')):
    p=Image.open(n+'.png'); b=w.crop(((540,700,1700)[i],(440,300,420)[i],(540,700,1700)[i]+110,(440,300,420)[i]+300))
    for j,k in enumerate((29,6,18,0)): b.alpha_composite(p.crop((k%8*72,k//8*72,k%8*72+72,k//8*72+72)),(19,4+j*74))
    s.paste(b,(i*110,0))
s.resize((1320,1200),0).convert('RGB').save('options.png')
