"""Original dolphin sculpted as a signed distance field. x forward, z up."""
import numpy as np
from numba import njit, prange
from skimage import measure

def spline(pts, n):
    P=np.array(pts,float); m=len(P); t=np.linspace(0,m-1,n); i=np.clip(t.astype(int),0,m-2); u=(t-i)[:,None]
    g=lambda k:P[np.clip(k,0,m-1)]
    a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
    return .5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u**2+(3*b-a-3*c+d)*u**3)
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
@njit(parallel=True,fastmath=True,cache=True)
def _sweep(p,S,f,stretch):
    n=p.shape[0]; best=np.empty(n,np.float32); idx=np.empty(n,np.int16)
    for a in prange(n):
        b=1e9; k=0
        for i in range(S.shape[0]):
            x=p[a,0]-S[i,0]; y=p[a,1]-S[i,1]; z=p[a,2]-S[i,2]
            g=(x*f[0]+y*f[1]+z*f[2])*stretch
            x+=g*f[0]; y+=g*f[1]; z+=g*f[2]
            d=np.sqrt(x*x+y*y+z*z)-S[i,3]
            if d<b: b=d; k=i
        best[a]=b; idx[a]=k
    return best,idx
def sweep(p,pts,n=60,flat=None,thin=1.,want=False):
    """Union of spheres along a spline; `flat` squeezes it along one direction."""
    S=spline(pts,n); f=np.array(flat if flat is not None else (0,0,1),float); f/=np.linalg.norm(f)
    best,idx=_sweep(np.ascontiguousarray(p,dtype=np.float32),S,f,1/thin-1)
    if flat is not None: best=best*(.35+.65*thin)
    return (best,idx,S) if want else best

POSE=dict(
 body=[(.60,0,.42,.68),(.27,0,.34,.68),(-.08,0,.19,.63),(-.44,0,-.04,.50),(-.75,0,-.32,.34),(-.99,0,-.61,.205),(-1.13,0,-.84,.135)],
 beak=[(.95,0,.22,.38),(1.18,0,.165,.275),(1.37,0,.165,.205)],
 dorsal=[(.08,0,.84,.36),(-.07,0,1.07,.27),(-.22,0,1.23,.19),(-.36,0,1.31,.115)],
 flip=[(.40,.40,.15,.15),(.38,.63,-.02,.18),(.33,.78,-.20,.19),(.24,.88,-.38,.16),(.11,.94,-.53,.105)],
 flipN=(.42,.52,.62),
 fluke=[(-1.13,.02,-.83,.15),(-1.21,.22,-.96,.20),(-1.32,.44,-1.09,.185),(-1.45,.64,-1.17,.115)],
 flukeN=(-.80,0,.60),
)
# flippers over the eyes, and halfway there, swinging below the cheeks
HIDE=dict(flip=[(.35,.50,.10,.16),(.46,.70,.10,.19),(.65,.84,.23,.225),(.85,.84,.41,.25),(1.02,.77,.57,.205)],flipN=(.35,1,-.05))
SWING=dict(flip=[(.39,.44,.13,.155),(.48,.68,-.03,.185),(.61,.83,-.13,.205),(.76,.92,-.17,.20),(.91,.96,-.15,.15)],flipN=(.0,.80,.60))
def hiding(h):
    """Pose with the flippers on their way to the eyes: 0 at rest, 1 covering them."""
    if not h: return POSE
    w=((1-h)*(1-2*h),4*h*(1-h),h*(2*h-1))
    mix=lambda k:sum(q*np.array(P[k]) for q,P in zip(w,(POSE,SWING,HIDE)))
    return dict(POSE,flip=[tuple(v) for v in mix('flip')],flipN=tuple(mix('flipN')),hide=h)
# saying hello: only the flipper next to the camera goes up, then swings
HELLO=[dict(flip=[(.37,.44,.16,.155),(.33,.70,.24,.18),(.25,.92,.44,.19),(.13,1.08,.68,.175),(.00,1.18,.90,.12)],flipN=(.55,.75,.25)),
       dict(flip=[(.37,.44,.16,.155),(.36,.70,.28,.18),(.33,.90,.52,.19),(.30,1.02,.80,.175),(.28,1.08,1.06,.12)],flipN=(.55,.75,.15))]
OUT=dict(flip=[(.39,.44,.14,.155),(.35,.70,.08,.18),(.25,.93,.03,.19),(.12,1.10,.02,.17),(-.02,1.22,.04,.115)],flipN=(.30,.45,.80))
def hello(up,swing=0.,mirror=False):
    if not up: return POSE
    w=((1-up)*(1-2*up),4*up*(1-up),up*(2*up-1)); top={k:np.array(HELLO[0][k])*(1-swing)+np.array(HELLO[1][k])*swing for k in('flip','flipN')}
    mix=lambda k:w[0]*np.array(POSE[k])+w[1]*np.array(OUT[k])+w[2]*top[k]
    return dict(POSE,wave=dict(flip=mix('flip'),flipN=mix('flipN'),mirror=mirror,h=up))
def mouth(x):  # height of the smile along the beak
    u=np.clip((x-.74)/.72,0,1); return .115+.17*(1-u)**3.2+.045*u**3
def field(p,P=POSE):
    y=p[:,1]; m=p.copy(); m[:,1]=np.abs(y)
    body,idx,S=sweep(p,P['body'],90,want=True)
    q=p.copy(); q[:,1]*=.80
    beak=sweep(q,P['beak'],40,flat=(0,0,1),thin=.80)
    core=smin(body,beak,.17)
    # mouth groove
    x=p[:,0]; h=p[:,2]-mouth(x); w=1/(1+np.exp(-np.clip((x-.80)*60,-40,40)))
    core=core+.034*np.exp(-(h/.017)**2)*w
    dorsal=sweep(p,P['dorsal'],40,flat=(0,1,0),thin=.36)
    W=P.get('wave'); flip=sweep(m,P['flip'],40,flat=P['flipN'],thin=.34)
    if W:
        g=p.copy(); g[:,1]*=-1 if W['mirror'] else 1
        up=sweep(g,W['flip'],40,flat=W['flipN'],thin=.34); flip=np.where(g[:,1]>0,1e3,flip)
    ph=P.get('yaw',.62); f0=np.array(P['body'][-1][:2]); q=p.copy(); cx=p[:,0]-f0[0]
    q[:,0]=f0[0]+cx*np.cos(ph)+y*np.sin(ph); q[:,1]=np.abs(-cx*np.sin(ph)+y*np.cos(ph))
    fluke=sweep(q,P['fluke'],40,flat=P['flukeN'],thin=.34)
    d=smin(core,dorsal,.13); h=P.get('hide',0.)
    # only the root melts into the body, or the raised tips would sink into the head
    root=np.array(P['flip'][0][:3]); far=np.clip((np.sqrt(((m-root)**2).sum(1))-.12)/.30,0,1)
    d=smin(d,flip,.21-(.21-.03)*h*far)
    if W:
        far=np.clip((np.sqrt(((g-np.array(W['flip'][0][:3]))**2).sum(1))-.15)/.35,0,1); d=smin(d,up,.21-.15*W['h']*far); flip=np.minimum(flip,up)
    d=smin(d,fluke,.10)
    # belly mask, >0 is belly
    c=S[idx][:,:3]; r=S[idx][:,3]; T=np.gradient(S[:,:3],axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    t=T[idx]; down=np.stack([t[:,2],0*t[:,0],-t[:,0]],1); down*=-1   # tangent points tailwards
    a=((p-c)*down).sum(1)/r
    s=idx/89.
    belly=a-(.60-.16*s)
    front=np.clip((x-.30)/.56,0,1); front=front*front*(3-2*front)
    hb=p[:,2]-(mouth(np.maximum(x,.74))-np.clip(.80-x,0,1)*.62); belly=belly*(1-front)+(-hb/.45)*front
    fins=np.minimum(np.minimum(dorsal,flip),fluke)-core
    belly=smin(belly,np.clip((fins-.03)*2.5,-1,1),.22)
    return d,belly
def build(res=.016,P=POSE):
    lo=np.array([-2.05,-1.4,-1.75]); hi=np.array([1.85,1.4,1.65]); n=((hi-lo)/res).astype(int)
    ax=[np.linspace(lo[k],lo[k]+res*(n[k]-1),n[k],dtype=np.float32) for k in range(3)]
    # coarse pass first, then only the cells close to the surface
    k=4; ca=[a[::k] for a in ax]; g=np.stack(np.meshgrid(*ca,indexing='ij'),-1).reshape(-1,3)
    C=field(g,P)[0].reshape([len(a) for a in ca]); near=np.abs(C)<res*k*3.6
    D=np.repeat(np.repeat(np.repeat(C,k,0),k,1),k,2)[:n[0],:n[1],:n[2]].astype(np.float32)
    M=np.repeat(np.repeat(np.repeat(near,k,0),k,1),k,2)[:n[0],:n[1],:n[2]]
    I=np.argwhere(M)
    for q in range(0,len(I),2000000):
        J=I[q:q+2000000]; pts=np.stack([ax[c][J[:,c]] for c in range(3)],1)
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
