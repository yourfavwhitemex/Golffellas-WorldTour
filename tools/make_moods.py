"""ChatGPT sheets on magenta -> game sheets: cut out, drop the drawn ball (the game has its own), half-size copies for the course."""
from PIL import Image; import numpy as np, json
from scipy import ndimage; import sys; SRC, OUT = sys.argv[1:3]
N={'big-jesse':'Big Jesse','brandon':'Brandon','eric':'Eric','jerald':'Jerald','lil-jesse':'Lil Jesse','load':'Load','matt':'Matt','max':'Max','pablo':'Pablo','weezy':'Weezy'}; meta={}
def cut(f):
    a=np.array(Image.open(f).convert('RGB')).astype(int); r,g,b=a[...,0],a[...,1],a[...,2]; bg=(r-g>110)&(b-g>110)&(abs(r-b)<70)&(r>150)
    return np.dstack([a,np.where(bg,0,255)]).astype(np.uint8)
def half(p):
    q=p.astype(float); al=q[...,3:]/255; s=lambda x:(x[::2,::2]+x[1::2,::2]+x[::2,1::2]+x[1::2,1::2])/4; A=s(al); C=s(q[...,:3]*al)/np.maximum(A,1e-6); return np.dstack([C.round(),np.where(A[...,0]>=.5,255,0)]).astype(np.uint8)
def pink(p): # purple rim left by the background
    v=p[p[...,3]>0].astype(int); return int(((v[:,0]-v[:,1]>90)&(v[:,2]-v[:,1]>90)).sum())
for n,name in N.items():
    p=cut(f'{SRC}/putt/{n}.png'); balls=[]
    for i in range(4):
        c=p[:,i*224:(i+1)*224]; body=c[...,3]>0; best=None
        lab,k=ndimage.label(body,np.ones((3,3))); obj=ndimage.find_objects(lab)
        for j,o in enumerate(obj):
            h,w=o[0].stop-o[0].start,o[1].stop-o[1].start
            if (lab[o]==j+1).sum()<130 and h<14 and w<14 and o[1].start>150: best=(o[1].start+w/2-.5,o[0].start+h/2-.5); c[lab==j+1]=0
        if best is None: # touching the putter: clear a disc at the ball's spot
            ys,xs=np.nonzero(body); x1=xs.max(); yy=ys[xs>x1-3].mean(); best=(x1-4.,yy); Y,X=np.mgrid[:224,:224]; c[(X-best[0])**2+(Y-best[1])**2<5.2**2]=0
        balls.append(best)
    r=cut(f'{SRC}/react/{n}.png'); hp=half(p); print(n,[tuple(round(float(v),1) for v in b) for b in balls],'pink',pink(p),pink(r))
    Image.fromarray(hp).save(f'{OUT}/putt/{n}.png'); Image.fromarray(r).save(f'{OUT}/react/{n}.png'); Image.fromarray(half(r)).save(f'{OUT}/react/{n}-s.png'); meta[name]={'id':n,'contact':[round(float(balls[0][0])/2,1),round(float(balls[0][1])/2,1)]}
json.dump({'cell':112,'pivot':[56,101],'putt':['address','back','impact','watch'],'react':['pump','cheer','shock','sad'],'golfers':meta},open(OUT+'/moods.json','w'),indent=1)
