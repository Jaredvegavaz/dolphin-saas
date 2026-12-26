"""Original dolphin sculpted as a signed distance field. x forward, z up."""
import numpy as np
from skimage import measure

def spline(pts, n):
    P=np.array(pts,float); m=len(P); t=np.linspace(0,m-1,n); i=np.clip(t.astype(int),0,m-2); u=(t-i)[:,None]
    g=lambda k:P[np.clip(k,0,m-1)]
    a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
    return .5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u**2+(3*b-a-3*c+d)*u**3)
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def sweep(p,pts,n=60,flat=None,thin=1.,want=False):
    """Union of spheres along a spline; `flat` squeezes it along one direction."""
    S=spline(pts,n); best=np.full(p.shape[0],1e9,np.float32); idx=np.zeros(p.shape[0],np.int16)
    for i,(x,y,z,r) in enumerate(S):
        q=p-np.array([x,y,z],np.float32)
        if flat is not None:
            f=np.array(flat,np.float32); f/=np.linalg.norm(f); q=q+np.outer(q@f,f)*(1/thin-1)
        d=np.sqrt((q*q).sum(1))-r
        m=d<best; best[m]=d[m]; idx[m]=i
    if flat is not None: best=best*(.35+.65*thin)
    return (best,idx,S) if want else best

POSE=dict(
 body=[(.62,0,.40,.60),(.30,0,.35,.655),(-.08,0,.22,.64),(-.46,0,-.03,.535),(-.77,0,-.38,.37),(-.96,0,-.74,.20),(-1.02,0,-1.04,.125)],
 beak=[(.95,0,.20,.33),(1.22,0,.135,.235),(1.47,0,.13,.165)],
 dorsal=[(.10,0,.80,.36),(-.06,0,1.06,.27),(-.24,0,1.26,.175),(-.42,0,1.36,.085)],
 flip=[(.36,.50,-.02,.20),(.28,.74,-.20,.215),(.16,.90,-.36,.17),(.05,1.0,-.50,.10)],
 fluke=[(-1.02,.02,-1.02,.15),(-1.08,.22,-1.20,.20),(-1.18,.48,-1.30,.18),(-1.30,.74,-1.32,.085)],
)
def mouth(x):  # height of the smile along the beak
    u=np.clip((x-.70)/.86,0,1); return .085+.26*(1-u)**4.2+.05*u**3
def field(p,P=POSE):
    y=p[:,1]; m=p.copy(); m[:,1]=np.abs(y)
    body,idx,S=sweep(p,P['body'],90,want=True)
    q=p.copy(); q[:,1]*=.80
    beak=sweep(q,P['beak'],40,flat=(0,0,1),thin=.80)
    core=smin(body,beak,.17)
    # mouth groove
    x=p[:,0]; h=p[:,2]-mouth(x); w=1/(1+np.exp(-np.clip((x-.735)*60,-40,40)))
    core=core+.034*np.exp(-(h/.017)**2)*w
    dorsal=sweep(p,P['dorsal'],40,flat=(0,1,0),thin=.36)
    R=P.get('flipR'); 
    if R is None: flip=sweep(m,P['flip'],40,flat=(.62,.30,.42),thin=.34)
    else: flip=np.minimum(sweep(p,P['flip'],40,flat=(.62,.30,.42),thin=.34), sweep(p,R,40,flat=P['flipRn'],thin=.34))
    ph=P.get('yaw',.95); f0=np.array(P['body'][-1][:2]); q=p.copy(); cx=p[:,0]-f0[0]
    q[:,0]=f0[0]+cx*np.cos(ph)+y*np.sin(ph); q[:,1]=np.abs(-cx*np.sin(ph)+y*np.cos(ph))
    fluke=sweep(q,P['fluke'],40,flat=(.72,.0,-.55),thin=.34)
    d=smin(core,dorsal,.13); d=smin(d,flip,.07); d=smin(d,fluke,.10)
    # belly mask, >0 is belly
    c=S[idx][:,:3]; r=S[idx][:,3]; T=np.gradient(S[:,:3],axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    t=T[idx]; down=np.stack([t[:,2],0*t[:,0],-t[:,0]],1); down*=-1   # tangent points tailwards
    a=((p-c)*down).sum(1)/r
    s=idx/89.
    belly=a-(.30+.10*s)
    front=np.clip((x-.62)/.22,0,1); front=front*front*(3-2*front)
    belly=belly*(1-front)+(-(h)/.45)*front
    fins=np.minimum(np.minimum(dorsal,flip),fluke)-core
    belly=np.minimum(belly,np.clip((fins-.035)*4,-1,1))
    return d,belly
def build(res=.016,P=POSE):
    lo=np.array([-2.05,-1.4,-1.75]); hi=np.array([1.85,1.4,1.65]); n=((hi-lo)/res).astype(int)
    ax=[np.linspace(lo[k],lo[k]+res*(n[k]-1),n[k],dtype=np.float32) for k in range(3)]
    # coarse pass first, then only the cells close to the surface
    k=4; ca=[a[::k] for a in ax]; g=np.stack(np.meshgrid(*ca,indexing='ij'),-1).reshape(-1,3)
    C=field(g,P)[0].reshape([len(a) for a in ca]); near=np.abs(C)<res*k*2.6
    D=np.repeat(np.repeat(np.repeat(C,k,0),k,1),k,2)[:n[0],:n[1],:n[2]].astype(np.float32)
    M=np.repeat(np.repeat(np.repeat(near,k,0),k,1),k,2)[:n[0],:n[1],:n[2]]
    I=np.argwhere(M)
    for q in range(0,len(I),400000):
        J=I[q:q+400000]; pts=np.stack([ax[c][J[:,c]] for c in range(3)],1)
        D[J[:,0],J[:,1],J[:,2]]=field(pts,P)[0]
    V,F,_,_=measure.marching_cubes(D,0,spacing=(res,)*3); V=V+lo
    _,b=field(V.astype(np.float32),P)
    return V,F[:, ::-1],b
def surface(o,dirn,P=POSE):
    o=np.array(o,float);dirn=np.array(dirn,float);dirn/=np.linalg.norm(dirn);t=0
    for _ in range(200):
        d=field((o+dirn*t)[None].astype(np.float32),P)[0][0]
        if d<1e-3:break
        t+=d*.6
    return o+dirn*t
