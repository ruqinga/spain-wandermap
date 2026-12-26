"""Builds palace.glb and colliders.json. Run: pip install bpy && python madrid-palace/build.py
Metres; x = east, y = north, z = up. A simplified model, proportions approximate."""
import bpy, math, json, os, random, sys, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from multiprocessing import get_context
HERE = os.path.dirname(os.path.abspath(__file__))
random.seed(7)
V, F, M, S = [], [], [], []          # vertices, faces, material per face, smooth per face
MATS = {  # colour (linear), roughness, metalness
 'stone': ((.76,.70,.59),.85,0), 'granite': ((.50,.48,.45),.9,0), 'glass': ((.035,.05,.07),.15,0),
 'slate': ((.27,.30,.35),.7,0), 'iron': ((.03,.035,.04),.5,.3), 'gold': ((.85,.58,.18),.35,.6),
 'bronze': ((.12,.17,.13),.5,.4), 'paving': ((.62,.55,.45),.95,0), 'grass': ((.20,.33,.09),1,0),
 'hedge': ((.07,.17,.05),1,0), 'leaf': ((.15,.27,.07),1,0), 'bark': ((.16,.10,.06),1,0),
 'water': ((.10,.30,.36),.08,0), 'tile': ((.50,.20,.10),.9,0), 'plaster': ((.78,.60,.42),.95,0),
 'lamp': ((1,.85,.55),.5,0)}
MI = list(MATS)
frame = [0, 0, 0, 1, 0]
solids, posts = [], []

def at(x, y, rot=0, z=0):
    a = math.radians(rot); frame[:] = [x, y, z, round(math.cos(a), 9), round(math.sin(a), 9)]
def P(u, m, z):
    x, y, h, c, s = frame; return (x + u*c - m*s, y + u*s + m*c, z + h)
def add(vs, fs, mat, smooth=False):
    o = len(V); V.extend(P(*v) for v in vs)
    for f in fs: F.append([o+i for i in f]); M.append(MI.index(mat)); S.append(smooth)
def box(u0, u1, m0, m1, z0, z1, mat='stone', skip=''):
    vs = [(u0,m0,z0),(u1,m0,z0),(u1,m1,z0),(u0,m1,z0),(u0,m0,z1),(u1,m0,z1),(u1,m1,z1),(u0,m1,z1)]
    fs = {'f':(0,1,5,4),'r':(1,2,6,5),'b':(2,3,7,6),'l':(3,0,4,7),'t':(4,5,6,7),'d':(3,2,1,0)}
    add(vs, [f for k, f in fs.items() if k not in skip], mat)
def solid(u0, u1, m0, m1, h=30):
    a, b = P(u0,m0,0), P(u1,m1,0)
    solids.append([round(v,2) for v in (min(a[0],b[0]),min(a[1],b[1]),max(a[0],b[0]),max(a[1],b[1]),h)])
def post(u, m, r):
    p = P(u,m,0); posts.append([round(p[0],2), round(p[1],2), r])
def quad(a, b, c, d, mat): add([a,b,c,d], [(0,1,2,3)], mat)
def prism(pts, m0, m1, mat='stone'):
    n = len(pts); vs = [(u,m0,z) for u,z in pts] + [(u,m1,z) for u,z in pts]
    add(vs, [tuple(range(n))] + [(i, n+i, n+(i+1)%n, (i+1)%n) for i in range(n)], mat)
def lathe(u, m, z, prof, n=10, mat='stone', smooth=True):
    vs = [(u+r*math.cos(2*math.pi*i/n), m+r*math.sin(2*math.pi*i/n), z+h) for r,h in prof for i in range(n)]
    fs = [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)]
    add(vs, fs, mat, smooth)
    if prof[-1][0] > .02: add(vs[-n:], [tuple(range(n))], mat)
def limb(a, b, r0, r1, mat='bronze', n=8):
    """Tapered capsule between two local points."""
    a, b = Vector(a), Vector(b); d = (b-a); L = d.length; q = Vector((0,0,1)).rotation_difference(d)
    prof = [(r0*math.sin(t), -r0*math.cos(t)) for t in (.05,.6,1.15)] + [(r0,0),(r1,L)] + [(r1*math.cos(t), L+r1*math.sin(t)) for t in (.5,1,1.52)]
    vs = [tuple(a + q @ Vector((r*math.cos(2*math.pi*i/n), r*math.sin(2*math.pi*i/n), h))) for r,h in prof for i in range(n)]
    add(vs, [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)], mat, True)
def archwall(u0, u1, z0, z1, w, spring, m0, m1, mat='stone', n=10, back=True):
    c, r = (u0+u1)/2, w/2
    arc = [(c-r*math.cos(math.pi*i/n), spring+r*math.sin(math.pi*i/n)) for i in range(n+1)]
    top = [(u0,z1)] + [(a[0],z1) for a in arc[1:-1]] + [(u1,z1)]
    for m, s in ((m0,1),(m1,-1)) if back else ((m0,1),):
        def q(*p): add([(a,m,b) for a,b in p[::s]], [tuple(range(len(p)))], mat)
        q((u0,z0),(c-r,z0),(c-r,spring),(u0,spring)); q((c+r,z0),(u1,z0),(u1,spring),(c+r,spring))
        q((u0,spring),arc[0],arc[1],top[1],top[0]); q(arc[-1],(u1,spring),top[-1],top[-2],arc[-2])
        for i in range(1,n-1): q(arc[i],arc[i+1],top[i+1],top[i])
    path = [(c-r,z0)] + arc + [(c+r,z0)]
    for a, b in zip(path, path[1:]): quad((a[0],m0,a[1]),(a[0],m1,a[1]),(b[0],m1,b[1]),(b[0],m0,b[1]), mat)
    # archivolt and keystone
    R = r+.45
    for i in range(n):
        a, b = math.pi*i/n, math.pi*(i+1)/n; e = lambda t, k: (c-k*math.cos(t), spring+k*math.sin(t))
        if R < (u1-u0)/2: prism([e(b,r),e(b,R),e(a,R),e(a,r)][::-1], m0-.15, m0, mat)
    prism([(c-.25,spring+r-.1),(c+.25,spring+r-.1),(c+.4,spring+r+.75),(c-.4,spring+r+.75)], m0-.32, m0, mat)

def balustrade(u0, u1, m, z, step=.55, h=1.35):
    box(u0,u1,m-.25,m+.25,z,z+.25,skip='d'); box(u0,u1,m-.28,m+.28,z+h-.2,z+h)
    n = max(1, int((u1-u0)/step))
    for i in range(n): 
        u = u0+(i+.5)*(u1-u0)/n; lathe(u,m,z+.25,[(.09,0),(.17,.3),(.08,h-.45)],4)
def figure(u, m, z, h=2.6, mat='stone', seed=0):
    k = h/2.6; rnd = random.Random(seed)
    lathe(u,m,z,[(a*k,b*k) for a,b in ((.52,0),(.44,.35),(.36,1.1),(.33,1.3),(.44,1.75),(.42,2.0),(.14,2.14),(.13,2.2))],9,mat)
    lathe(u,m,z+2.16*k,[(.05*k,0),(.18*k,.1*k),(.19*k,.24*k),(.12*k,.38*k),(.02,.43*k)],8,mat)
    lathe(u,m,z+2.46*k,[(.15*k,0),(.21*k,.16*k)],7,mat,False)
    s = rnd.choice((-1,1))
    limb((u+s*.4*k,m,z+1.85*k),(u+s*.62*k,m-.3*k,z+1.35*k),.13*k,.1*k,mat,6); limb((u+s*.62*k,m-.3*k,z+1.35*k),(u+s*.6*k,m-.6*k,z+1.75*k),.1*k,.08*k,mat,6)
    limb((u-s*.4*k,m,z+1.85*k),(u-s*.52*k,m-.1*k,z+1.1*k),.13*k,.1*k,mat,6)
    box(u+s*.57*k,u+s*.63*k,m-.66*k,m-.6*k,z+.1*k,z+2.7*k,mat)
def urn(u, m, z): lathe(u,m,z,[(.3,0),(.12,.25),(.45,.8),(.5,1.05),(.25,1.25),(.3,1.35),(.03,1.7)],8)
def window(c, z, w, h, m, surround=.3):
    box(c-w/2,c+w/2,m-.04,m,z,z+h,'glass','b')
    for a in (c-w/2-surround, c+w/2): box(a,a+surround,m-.24,m,z-.1,z+h,skip='bd')
    box(c-w/2-surround,c+w/2+surround,m-.28,m,z+h,z+h+surround,skip='b'); box(c-w/2-surround-.1,c+w/2+surround+.1,m-.34,m,z-.3,z-.1,skip='b')
    box(c-.05,c+.05,m-.1,m,z,z+h,skip='btd'); box(c-w/2,c+w/2,m-.1,m,z+h*.62,z+h*.62+.09,skip='blr')
def balcony(c, z, w, m, d=1.0):
    box(c-w/2,c+w/2,m-d,m,z-.28,z,skip='b')
    for a in (c-w/2+.25,c+w/2-.55): prism([(a,z-1),(a+.3,z-1),(a+.3,z-.28),(a,z-.28)],m-d*.6,m)
    box(c-w/2,c+w/2,m-d,m-d+.07,z+1.0,z+1.08,'iron')
    for s in (c-w/2, c+w/2-.07): box(s,s+.07,m-d,m,z+1.0,z+1.08,'iron')
    n = int(w/.24)
    for i in range(n+1): a = c-w/2+i*(w-.04)/n; box(a,a+.04,m-d,m-d+.04,z,z+1,'iron','tdb')
def pediment(c, z, w, m, kind):
    box(c-w/2,c+w/2,m-.55,m,z,z+.2,skip='b')
    if kind: pts = [(c-w/2,z+.2),(c+w/2,z+.2),(c,z+1.05)]
    else: pts = [(c-w/2,z+.2),(c+w/2,z+.2)] + [(c+w/2*math.cos(t),z+.2+.85*math.sin(t)) for t in (.5,1,1.57,2.14,2.64)]
    prism(pts, m-.5, m)
def order(c, m, z0, z1, column):
    if column:
        r = .62; cm = m-.75
        box(c-.85,c+.85,cm-.85,m,z0,z0+.5,skip='b')
        lathe(c,cm,z0+.5,[(.82,0),(.84,.2),(.66,.4),(r,.5),(r,(z1-z0)*.4),(r*.86,z1-z0-1.6),(.7,z1-z0-1.45)],14)
        for s in (-1,1): limb((c+s*.62,cm-.62,z1-1.0),(c+s*.62,cm+.5,z1-1.0),.25,.25,'stone',8)
        box(c-.85,c+.85,cm-.8,m,z1-.75,z1,skip='b')
    else:
        box(c-.6,c+.6,m-.35,m,z0,z0+.6,skip='b'); box(c-.5,c+.5,m-.25,m,z0+.6,z1-1.0,skip='btd')
        box(c-.6,c+.6,m-.35,m,z1-1.0,z1-.8,skip='b'); box(c-.55,c+.55,m-.3,m,z1-.8,z1-.35,skip='bt'); box(c-.75,c+.75,m-.45,m,z1-.35,z1,skip='b')
def cornice(u0, u1, m, z, extra=0):
    a, b = u0-extra, u1+extra
    box(a,b,m-.3,m+1,z,z+.9,skip='bd'); box(a,b,m-.2,m+1,z+.9,z+1.9,skip='bd')
    n = int((b-a)/.95)
    for i in range(n): u = a+(i+.5)*(b-a)/n; box(u-.2,u+.2,m-1.0,m-.2,z+1.9,z+2.25,skip='bt')
    box(a-.8 if extra else a,b+.8 if extra else b,m-1.3,m+1,z+2.25,z+2.6); box(a-1 if extra else a,b+1 if extra else b,m-1.5,m+1,z+2.6,z+2.95)

BAY = 130/23; B0, MAIN, TOP = 11.0, 12.0, 27.0
def palace_front(portal=0, attic=False):
    segs = [(0,3,1.5),(3,6,0),(9,5,1.5),(14,6,0),(20,3,1.5)]; k = 0
    for start, n, p in segs:
        m = -p; u0, u1 = start*BAY, (start+n)*BAY
        e0 = u0-1.5 if start == 0 else u0; e1 = u1+1.5 if start == 20 else u1
        if p:                                     # returns of the projecting pavilions
            for a in (u0,u1):
                if 1 < a < 129: box(a-.05,a+.05,m,0,0,TOP,skip='bd')
        for i in range(n):
            a, b = u0+i*BAY, u0+(i+1)*BAY; c = (a+b)/2; idx = start+i
            wa, wb = (e0 if i == 0 else a), (e1 if i == n-1 else b)
            isportal = portal and abs(idx-11) < portal/2
            if isportal:
                archwall(wa,wb,0,B0,3.9,6.2,m,1.2,'granite'); lathe(c-BAY/2,m-.12,0,[(.5,0),(.5,9)],8,'granite')
            else:
                for zz in range(10):              # rusticated base
                    quad((wa,m,zz*1.1),(wb,m,zz*1.1),(wb,m,zz*1.1+1.1),(wa,m,zz*1.1+1.1),'granite')
                    box(wa,wb,m-.14,m,zz*1.1+.07,zz*1.1+1.03,'granite','b')
                window(c,2.0,1.7,2.9,m-.14); window(c,7.3,1.6,1.7,m-.14)
            for z0, z1 in ((B0,14.5),(14.5,18.5),(18.5,23),(23,TOP)): quad((wa,m,z0),(wb,m,z0),(wb,m,z1),(wa,m,z1),'stone')
            window(c,12.4,1.9,4.7,m); pediment(c,17.55,3.2,m,k%2); k += 1
            balcony(c,MAIN+.25,3.4 if p else 3.0,m,1.1)
            window(c,19.7,1.5,1.5,m,.25); window(c,22.7,1.6,2.0,m)
            order(a,m,MAIN,TOP,p) if (i or p) else None
        if p: order(u1,m,MAIN,TOP,True)
        box(e0,e1,m-.55,m+1,B0,B0+.35,skip='b'); box(e0,e1,m-(1.7 if p else .4),m+1,B0+.35,MAIN,skip='b')
        ex = 1.6 if p else 0; mm = m-(1.5 if p else 0)
        cornice(u0,u1,mm,TOP,1.0 if p else 0)
        balustrade(u0,u1,mm+.2,TOP+2.95)
        for i in range(n+1):
            u = u0+i*BAY; box(u-.5,u+.5,mm-.2,mm+.7,TOP+2.95,TOP+4.5)
            figure(u,mm+.2,TOP+4.5,2.7,seed=start+i) if p and i in (0,n) else urn(u,mm+.2,TOP+4.5)
    if attic:
        c = 65; m = -2.2
        box(c-7,c+7,m,m+3,TOP+2.95,TOP+9.2); box(c-7.5,c+7.5,m-.5,m+3.4,TOP+9.2,TOP+9.8)
        for s in (-6.4,-3.4,3.4,6.4): box(c+s-.45,c+s+.45,m-.3,m,TOP+3,TOP+9.2)
        for s in (-4.9,4.9): figure(c+s,m-.7,TOP+4.2,3.4,seed=int(s))
        # clock: gold ring + white face; the hands are drawn live in the page
        n = 28; f = lambda r,mm: [(c+r*math.cos(2*math.pi*i/n),mm,TOP+6.2+r*math.sin(2*math.pi*i/n)) for i in range(n)]
        prism([(a,z) for a,_,z in f(1.85,0)],m-.3,m,'gold'); prism([(a,z) for a,_,z in f(1.55,0)],m-.36,m-.3,'stone')
        for i in range(12): t = math.pi*i/6; a, z = c+1.3*math.sin(t), TOP+6.2+1.3*math.cos(t); box(a-.07,a+.07,m-.42,m-.36,z-.14,z+.14,'iron')
        # royal arms with crown, flanked by scrolls
        prism([(c-1.5,TOP+13),(c-1.5,TOP+11),(c-.9,TOP+10.1),(c,TOP+9.7),(c+.9,TOP+10.1),(c+1.5,TOP+11),(c+1.5,TOP+13)],m-.2,m+1)
        prism([(c-.95,TOP+12.6),(c-.95,TOP+11),(c,TOP+10.3),(c+.95,TOP+11),(c+.95,TOP+12.6)],m-.35,m-.2,'gold')
        for s in (-1,1): prism([(c+s*1.4,TOP+9.8),(c+s*4.8,TOP+9.8),(c+s*3.2,TOP+10.6),(c+s*1.4,TOP+12.2)][::s],m,m+.8)
        lathe(c,m+.4,TOP+13,[(1.0,0),(1.25,.5),(.9,1.0),(.2,1.25),(.18,1.6),(.02,1.7)],10,'gold')

for x, y, r, portal, at_ in ((-65,-65,0,3,True),(65,-65,90,0,False),(65,65,180,0,False),(-65,65,270,0,False)):
    at(x,y,r); palace_front(portal, at_)
    if r:                                         # closed doors: Prince's Gate and friends
        box(65-1.9,65+1.9,-1.75,-1.5,0,6.0,'bronze','b'); box(65-2.4,65+2.4,-1.9,-1.5,6,6.6,skip='b')
at(0,0)
# palace mass as colliders; vestibule in the south range is open
solid(-66.6,-8.6,-66.6,-29,31); solid(8.6,66.6,-66.6,-29,31); solid(-66.6,-29,-29,66.6,31); solid(29,66.6,-29,66.6,31); solid(-29,29,29,66.6,31)
# vestibule walls, ceiling and columns
quad((-8.6,-64,0),(-8.6,-29,0),(-8.6,-29,11),(-8.6,-64,11),'stone'); quad((8.6,-29,0),(8.6,-64,0),(8.6,-64,11),(8.6,-29,11),'stone')
for y0 in range(-65,-29,6): quad((-8.6,y0+6,10.9),(8.6,y0+6,10.9),(8.6,y0,10.9),(-8.6,y0,10.9),'stone')
for x in (-2.83,2.83):
    solid(x-.95,x+.95,-66.6,-63.7,31)
    for y in (-57,-50,-43,-36):
        lathe(x,y,0,[(.85,0),(.85,.5),(.6,.6),(.55,8.8),(.9,9.2),(.9,9.6)],12); box(x-1,x+1,y-1,y+1,9.6,10.9,skip='td'); post(x,y,.8)
for x in (-8.4,8.4):
    for y in (-53,-46,-39): box(x-.25,x+.25,y-.12,y+.12,4,4.8,'lamp')
# courtyard
C = 48/9
for x, y, r in ((24,-24,180),(24,24,270),(-24,24,0),(-24,-24,90)):   # each wall faces the centre
    at(x,y,r)
    for i in range(9):
        a, b = i*C, (i+1)*C; c = (a+b)/2
        archwall(a,b,0,9.6,3.5,6.0,0,1.0); solid(a-.92,a+.92,0,1.0,24); 
        box(a-.45,a+.45,-.3,0,0,9.6,skip='bd')
        for z0, z1 in ((9.6,14),(14,18),(18,22)): quad((a,0,z0),(b,0,z0),(b,0,z1),(a,0,z1),'stone')
        window(c,11.2,2.2,5.6,0); pediment(c,17.3,3.2,0,i%2); balcony(c,11,3.2,0,.7); window(c,19.4,1.5,1.4,0,.22)
        order(a,0,10.4,22,False)
        quad((a,5,0),(b,5,0),(b,5,9.5),(a,5,9.5),'stone') if not (r == 180 and 3 <= i <= 5) else None
        if not (r == 180 and 3 <= i <= 5): box(c-1,c+1,4.85,5,0,4.6,'bronze','b')
        quad((a,5,9.5),(b,5,9.5),(b,1,9.5),(a,1,9.5),'stone')
    solid(48-.92,48.92,0,1,24)
    box(0,48,-.5,1,9.6,10.4,skip='b'); cornice(0,48,0,22); balustrade(0,48,-.1,24.95)
    for i in range(10): box(i*C-.4,i*C+.4,-.5,.3,24.95,26.4)
at(0,0)
for i,(x,y) in enumerate(((-14,-17),(14,-17),(14,17),(-14,17))):   # four emperors
    box(x-1.1,x+1.1,y-1.1,y+1.1,0,.5); box(x-.8,x+.8,y-.8,y+.8,.5,2.8); box(x-1,x+1,y-1,y+1,2.8,3.1); figure(x,y,3.1,3.4,seed=40+i); solid(x-1.1,x+1.1,y-1.1,y+1.1,6)
# ring roof
def ring(a, za, b, zb, mat):
    n = 14
    for r in range(4):
        at(0,0,90*r)
        for i in range(n):
            t0, t1 = -1+2*i/n, -1+2*(i+1)/n
            quad((a*t0,-a,za),(a*t1,-a,za),(b*t1,-b,zb),(b*t0,-b,zb),mat)
ring(64.6,30,62,30,'slate'); ring(62,30,46,35.5,'slate'); ring(46,35.5,24,25.2,'slate')
for r in range(4):
    at(0,0,90*r)
    for u in range(-50,51,14):
        if r != 0 or abs(u) > 9: box(u-1,u+1,-54.5,-53,31,36.2); box(u-1.2,u+1.2,-54.7,-52.8,36.2,36.6)
# chapel dome on the north range
at(0,47)
lathe(0,0,30,[(12.5,0),(12.5,3.5),(11.4,3.6),(10.2,3.8),(10.2,11),(11.2,11.4),(11.2,12.1)],24,'stone',False)
for i in range(12):
    t = 2*math.pi*i/12; at(10.2*math.cos(t),47+10.2*math.sin(t),math.degrees(t)+90); window(0,34.8,1.5,4.2,0); at(10.2*math.cos(t+.2618),47+10.2*math.sin(t+.2618),math.degrees(t)+105); box(-.5,.5,-.5,.1,33.8,41)
at(0,47); lathe(0,0,42.1,[(10.3*math.cos(t),10*math.sin(t)) for t in (0,.2,.4,.6,.8,1,1.2,1.38)],24,'slate')
for i in range(12):
    t = 2*math.pi*i/12; pts = [Vector((10.4*math.cos(a)*math.cos(t),10.4*math.cos(a)*math.sin(t),42.1+10.1*math.sin(a))) for a in (0,.35,.7,1.05,1.38)]
    for a, b in zip(pts, pts[1:]): limb(a,b,.2,.2,'slate',5)
lathe(0,0,51.8,[(2.3,0),(2.3,.5),(1.6,.6),(1.6,3.6),(2.1,3.8),(1.8,4.4),(.9,5.6),(.15,6.2)],12)
lathe(0,0,58,[(.15,0),(.5,.4),(.15,.8),(.08,1)],8,'gold'); box(-.08,.08,-.08,.08,59,61.4,'gold'); box(-.7,.7,-.08,.08,60.3,60.5,'gold')

# arcaded wings of the Plaza de la Armeria
W = 94/15
def wing(x, y, r, openback):
    at(x,y,r)
    for i in range(15):
        a, b = i*W, (i+1)*W
        archwall(a,b,0,8.6,4.2,5.0,0,1.1); box(a-.5,a+.5,-.35,0,0,8.6,skip='bd'); solid(a-1.03,a+1.03,0,1.1,9)
        if openback is not None: quad((a,12,8.5),(b,12,8.5),(b,1,8.5),(a,1,8.5),'stone')
        if openback is False: quad((a,10.9,0),(b,10.9,0),(b,10.9,8.5),(a,10.9,8.5),'stone')
        urn(a+W/2,.2,11.1) if i%2 else None
    solid(94-1.03,94+1,0,1.1,9)
    box(0,94,-.6,1.2,8.6,9.2,skip='d'); box(0,94,-1,1.4,9.2,9.7); balustrade(0,94,0,9.7)
    for i in range(16): box(i*W-.4,i*W+.4,-.4,.4,9.7,11.1)
wing(-50,-160,90,True); wing(-62,-66,270,None)
at(50,-66,270); wing(50,-66,270,False)
at(62,-160,90)
for i in range(15):
    a, b = i*W, (i+1)*W; quad((a,0,0),(b,0,0),(b,0,9),(a,0,9),'stone'); window((a+b)/2,2,1.7,3.4,0); box(a-.5,a+.5,-.3,0,0,9,skip='bd')
box(0,94,-.7,.6,9,9.7); balustrade(0,94,0,9.7); at(0,0); solid(60.9,62.2,-160,-66,10)
for x0 in (-62,50):
    for y in range(-160,-66,10): quad((x0,y,9.6),(x0+12,y,9.6),(x0+12,min(y+10,-66),9.6),(x0,min(y+10,-66),9.6),'slate')
    box(x0,x0+12,-161,-160,0,9.7); solid(x0,x0+12,-161,-160,10); box(x0-.4,x0+12.4,-161.4,-159.8,9.7,11.2)
# railing and gates facing the cathedral
def fence(x0, x1, y):
    n = int((x1-x0)/.42)
    for i in range(n+1):
        x = x0+i*(x1-x0)/n; box(x-.035,x+.035,y-.035,y+.035,.8,4.2,'iron','td'); lathe(x,y,4.2,[(.09,0),(.01,.35)],4,'gold',False)
    for z in (1.1,3.7): box(x0,x1,y-.05,y+.05,z,z+.1,'iron')
    box(x0,x1,y-.3,y+.3,0,.8)
piers = [-50,-37,-24,-6,6,24,37,50]
for a, b in zip(piers, piers[1:]):
    if a != -6: fence(a,b,-160); solid(a,b,-160.3,-159.7,1.0)
for x in piers:
    box(x-.8,x+.8,-160.8,-159.2,0,5); box(x-1,x+1,-161,-159,5,5.5); solid(x-.8,x+.8,-160.8,-159.2,5)
    figure(x,-160,5.5,2.4,seed=int(x)+80) if abs(x) == 6 else lathe(x,-160,5.5,[(.1,0),(.1,.8),(.35,1.0),(.45,1.8),(.1,2.2)],6,'lamp',False)
for s in (-1,1):                                  # opened gate leaves
    for i in range(12): y = -160+s*0-.3-i*.42; x = s*5; box(x-.035,x+.035,y-.035,y+.035,.1,4.6,'iron','td')
    for z in (.4,2,4.1): box(s*5-.05,s*5+.05,-165.3,-160,z,z+.12,'iron')
def lamppost(x, y):
    lathe(x,y,0,[(.4,0),(.4,.5),(.16,.8),(.09,1.4),(.08,4.2),(.2,4.3)],7,'iron'); lathe(x,y,4.4,[(.16,0),(.34,.7),(.05,.75)],6,'lamp',False); lathe(x,y,5.15,[(.38,0),(.05,.4)],6,'iron',False); post(x,y,.4)
for x in (-32,32):
    for y in (-145,-120,-95): lamppost(x,y)
# terrace balustrade above the Campo del Moro
at(-85,155,270)
for i in range(32):
    a, b = i*9.9, (i+1)*9.9; balustrade(a+.5,b-.5,0,0,.6,1.25); box(a-.5,a+.5,-.45,.45,0,1.4); 
    if i%2: urn(a,0,1.4)
    for z in range(0,24,8): quad((a,-.3,-z-8),(b,-.3,-z-8),(b,-.3,-z),(a,-.3,-z),'granite')
solid(0,317,-.4,.4,1.3); at(0,0)

# Almudena cathedral, massing only
at(24,-205,180)
box(0,48,0,60,0,20); solid(0,48,0,60,20)
for u in (0,38):
    box(u-1,u+11,-2,10,0,27); box(u-1.6,u+11.6,-2.6,10.6,27,28); box(u,u+10,-1,9,28,38); box(u-.6,u+10.6,-1.6,9.6,38,39)
    lathe(u+5,4,39,[(5,0),(4.9,1.6),(3.6,4),(2,5),(1.3,5.2),(1.3,8),(.2,12)],8,'slate',False)
    window(u+5,30,2.6,5.5,-1); window(u+5,17,2.2,5,-2); window(u+5,4,2,5,-2); solid(u-1,u+11,-2,10,30)
for i in range(5):
    c = 14+i*5; lathe(c,-1.6,0,[(.9,0),(.75,.8),(.65,11),(.95,11.8)],10); lathe(c,-1.2,13.6,[(.7,0),(.6,.6),(.5,8),(.8,8.6)],10); post(c,-1.6,.9)
    if i < 4: window(c+2.5,15,2,5,0); box(c+1,c+4,-.1,0,0,8,'bronze','b')
box(11,37,-2.6,1,11.8,13.6); box(11,37,-2.3,1,22.2,23.6); prism([(11,23.6),(37,23.6),(24,28.5)],-2,1.5)
prism([(0,20),(48,20),(24,27)],1,60,'slate')
lathe(24,40,20,[(11,0),(11,14),(12,14.5),(11,15),(10.5,18),(8,23),(4,26),(2,26.6),(2,31),(.2,35)],16,'slate',False)
# Plaza de Oriente
at(0,0)
def disk(x, y, r, z, mat, n=32): lathe(x,y,z,[(r,0),(r,.02)],n,mat,False)
def tree(x, y, h=8, z=0, kind=0):
    g = random.Random(int(x*7+y*13))
    if kind: lathe(x,y,z,[(.3,0),(.2,.8)],5,'bark'); lathe(x,y,z+.7,[(.3,0),(1.15,h*.18),(1.0,h*.5),(.5,h*.8),(.03,h)],8,'hedge')
    else:
        lathe(x,y,z,[(.35,0),(.2,h*.5)],6,'bark')
        for dx,dy,dz,r in ((0,0,.68,.3),(.16,.1,.55,.22),(-.17,.05,.57,.21),(.0,-.17,.52,.21)):
            R = r*h*g.uniform(.9,1.15); lathe(x+dx*h,y+dy*h,z+dz*h-R*.8,[(R*.45,0),(R*.95,R*.5),(R,R),(R*.7,R*1.55),(R*.05,R*1.85)],8,'leaf')
    if z == 0: post(x,y,.45)
X = 145
disk(X,0,19,.03,'grass',40); disk(X,0,12,.06,'paving',40)
lathe(X,0,0,[(8.6,0),(8.6,.9),(8.0,.9),(8.0,.55)],32,'stone',False); disk(X,0,8.0,.55,'water')
box(X-4,X+4,-2.4,2.4,0,1.6); box(X-3.3,X+3.3,-1.8,1.8,1.6,5.8); box(X-3.7,X+3.7,-2.1,2.1,5.8,6.4); posts.append([X,0,8.9])
for sx in (-1,1):
    for sy in (-1,1): figure(X+sx*4.6,sy*3,.6,1.9,'bronze',seed=sx+sy*3)
def horse(x, z):                                  # facing west, towards the palace; rearing
    p = lambda a, b, c: (x-a, b, z+c)
    limb(p(-1.1,0,1.9),p(.7,0,3.0),.72,.66); limb(p(.8,0,3.1),p(1.7,0,4.4),.5,.27); limb(p(1.65,0,4.5),p(2.45,0,4.0),.27,.15)
    for s in (-1,1):
        limb(p(1.6,s*.12,4.7),p(1.6,s*.14,4.95),.07,.02)
        limb(p(-1.2,s*.42,1.7),p(-.7,s*.45,.95),.36,.2); limb(p(-.7,s*.45,.95),p(-1.2,s*.45,.45),.18,.1); limb(p(-1.2,s*.45,.45),p(-1.0,s*.45,.05),.1,.13)
        limb(p(.95,s*.36,2.7),p(1.75,s*.4,2.6+.2*s),.25,.15); limb(p(1.75,s*.4,2.6+.2*s),p(1.6,s*.4,1.9+.2*s),.13,.09)
        limb(p(.0,s*.55,3.3),p(.5,s*.75,2.5),.24,.17); limb(p(.5,s*.75,2.5),p(.25,s*.78,1.7),.16,.11)
    limb(p(-1.75,0,2.1),p(-2.1,0,1.2),.17,.26); limb(p(-2.1,0,1.2),p(-1.9,0,.1),.26,.1)
    limb(p(-.05,0,3.4),p(-.05,0,4.5),.36,.44); limb(p(-.05,0,4.9),p(-.05,0,5.2),.2,.24); lathe(x+.05,0,z+5.3,[(.55,0),(.5,.05),(.25,.1),(.22,.3)],10,'bronze')
    limb(p(0,.45,4.5),p(.65,.55,4.1),.15,.11); limb(p(0,-.45,4.5),p(.7,-.75,4.5),.15,.1); limb(p(.7,-.75,4.5),p(1.6,-.8,4.9),.05,.05)
horse(X,6.4)
for i in range(10):
    for y in (-34,34):
        x = 96+i*10.9; box(x-1.1,x+1.1,y-1.1,y+1.1,0,.6); box(x-.85,x+.85,y-.85,y+.85,.6,2.6); figure(x,y,2.6,3.0,seed=100+i+y); solid(x-1.1,x+1.1,y-1.1,y+1.1,6)
def parterre(x0,x1,y0,y1,h=.9):
    box(x0,x1,y0,y1,0,.06,'grass','d')
    for a,b,c,d in ((x0,x1,y0,y0+.8),(x0,x1,y1-.8,y1),(x0,x0+.8,y0+.8,y1-.8),(x1-.8,x1,y0+.8,y1-.8)): box(a,b,c,d,0,h,'hedge','d')
    solid(x0,x1,y0,y1,h)
for x0,x1 in ((98,121),(169,192)):
    for y0,y1 in ((-26,-5),(5,26)):
        parterre(x0,x1,y0,y1); cx,cy = (x0+x1)/2,(y0+y1)/2; tree(cx,cy,9,0,1)
        for sx in (-7,7): 
            for sy in (-6,6): lathe(cx+sx,cy+sy,0,[(1.2,0),(1.5,.6),(1.1,1.4),(.1,1.8)],8,'hedge')
for i in range(12):
    for y in (-46,46): tree(94+i*10,y,9+(i*7%3))
for x in (90,205):
    for y in (-22,22): lamppost(x,y)
for y in (-10,10): lamppost(76,y)
# Sabatini gardens
for x0,x1 in ((-60,-34),(34,60)):
    for y0,y1 in ((84,104),(126,146)): parterre(x0,x1,y0,y1,1.1); tree((x0+x1)/2,(y0+y1)/2,10,0,1); [tree(a,b,6,0,1) for a in (x0+4,x1-4) for b in (y0+4,y1-4)]
for x0 in (-28,-12,4,20):
    for y0 in (84,138): parterre(x0,x0+8,y0,y0+8,1.0); lathe(x0+4,y0+4,0,[(1.5,0),(1.9,1),(1.3,2),(.1,2.5)],10,'hedge')
box(-19,19,107,123,0,.7); solid(-19,19,107,123,.9); box(-18,18,108,122,.7,.74,'water','d')
for x in (-18.5,18.5):
    for y in (107.5,122.5): urn(x,y,.7)
lathe(0,115,.7,[(1.6,0),(1.6,.3),(.5,.6),(.4,1.5),(1.8,2.0),(1.9,2.1),(.3,2.0),(.2,2.9),(.7,3.2),(.05,3.3)],14)
for x in (-26,26):
    for y in (107,123): box(x-.8,x+.8,y-.8,y+.8,0,1.6); figure(x,y,1.6,2.4,seed=int(x+y)); solid(x-.8,x+.8,y-.8,y+.8,4)
balustrade(-85,66,155,0,.6,1.25); solid(-85,66,154.6,155.4,1.3)
for x in range(-80,66,12): box(x-.4,x+.4,154.5,155.5,0,1.4); tree(x+5,151,8)
# Campo del Moro below, to the west
rnd = random.Random(3)
def park(x, y): return -24+18*max(0,min(1,(x+150)/64))**1.6 + .6*math.sin(x*.07)*math.cos(y*.05)
for i in range(23):
    for j in range(34):
        x0, y0 = -316+i*10, -180+j*10; q = [(x0,y0),(x0+10,y0),(x0+10,y0+10),(x0,y0+10)]
        add([(a,b,park(a,b)) for a,b in q],[(0,1,2,3)],'paving' if j in (17,) else 'grass',True)
for k in range(170):
    x, y = rnd.uniform(-310,-105), rnd.uniform(-175,155)
    if abs(y+5) > 16: tree(x,y,rnd.uniform(9,15),park(x,y)-.3,0 if k%5 else 1)
lathe(-210,-5,-24.5,[(8,0),(8,1.6),(7.3,1.6),(7.3,1.1)],24,'stone',False); disk(-210,-5,7.3,-23.5,'water'); lathe(-210,-5,-23.6,[(1.4,0),(.6,1.5),(3,3),(3.1,3.2),(.5,3),(.4,5),(1.5,5.8),(.1,6)],14)
# city backdrop
def block(x, y, w, d, h):
    at(x,y)
    solid(0,w,0,d,h); box(0,w,0,d,0,h,'plaster','td')
    box(-.5,w+.5,-.5,d+.5,h,h+.5)
    r = min(w,d)*.3; vs = [(-.6,-.6,h+.5),(w+.6,-.6,h+.5),(w+.6,d+.6,h+.5),(-.6,d+.6,h+.5),(r,r,h+3.5),(w-r,r,h+3.5),(w-r,d-r,h+3.5),(r,d-r,h+3.5)]
    add(vs,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],'tile')
    for ox,oy,rot,L in ((x,y,0,w),(x+w,y,90,d),(x+w,y+d,180,w),(x,y+d,270,d)):
        at(ox,oy,rot); n = int(L/4)
        for i in range(n):
            for z in range(2,int(h)-2,4): c=(i+.5)*L/n; box(c-.6,c+.6,-.05,0,z,z+2.3,'glass','bd'); box(c-.9,c+.9,-.35,0,z-.25,z,'stone','bd')
    at(0,0)
for b in ((228,58,40,34,19),(228,-92,40,34,20),(180,60,38,34,18),(130,60,40,34,17),(84,60,36,34,19),(180,-94,38,34,18),(130,-94,40,34,20),(84,-94,36,34,17),(84,-140,40,34,18),(134,-140,50,34,19),(84,-190,40,38,18),(84,104,40,40,18),(134,104,46,40,20),(-82,-250,40,50,16),(196,-140,50,34,20),(196,104,60,40,17),(134,-190,60,40,17)): block(*b)
at(228,-24,0); box(0,46,0,48,0,22,'plaster','d'); box(-1,47,-1,49,22,23.5); box(8,38,8,40,23.5,30); solid(-6,46,0,48,22)   # Teatro Real
at(228,24,270); box(6,42,-6,0,9,10.5)
for i in range(7): u = 9+i*5; lathe(u,-5,0,[(.9,0),(.7,.6),(.65,8.4),(.9,9)],10); window(u,11.5,1.9,5,0)
at(0,0)
# ground: fine grid near the palace so contact shading reads
def ground(x0,x1,y0,y1,s):
    for i in range(round((x1-x0)/s)):
        for j in range(round((y1-y0)/s)): a,b=x0+i*s,y0+j*s; quad((a,b,0),(a+s,b,0),(a+s,b+s,0),(a,b+s,0),'paving')
ground(-85,95,-181,155,3); ground(95,275,-181,155,6); ground(-85,275,-271,-181,10); ground(-85,275,155,185,10)

print(len(V),'verts',len(F),'faces'); t0 = time.time()
# ambient occlusion per face corner, sampled slightly inside each face
VA = np.array(V,dtype=np.float32)
tree_ = BVHTree.FromPolygons(V, F)
rs = np.random.RandomState(1); N = 22
a = 2*np.pi*(np.arange(N)*.618034%1); r2 = (np.arange(N)+.5)/N; HEMI = [Vector((math.sqrt(k)*math.cos(t),math.sqrt(k)*math.sin(t),math.sqrt(1-k))) for k,t in zip(r2,a)]
def ao(rng):
    out = []; memo = {}
    for fi in range(*rng):
        f = F[fi]; p = [Vector(V[i]) for i in f]; n = (p[1]-p[0]).cross(p[2]-p[0])
        if n.length < 1e-9 and len(p) > 3: n = (p[2]-p[0]).cross(p[3]-p[0])
        if n.length < 1e-9: out += [1.0]*len(f); continue
        n.normalize(); c = sum(p,Vector())/len(p); q = Vector((0,0,1)).rotation_difference(n); dirs = [q@h for h in HEMI]
        for v in p:
            d = c-v; o = v+d*min(.34,1.5/max(d.length,.01))+n*.03
            key = (round(o.x,1),round(o.y,1),round(o.z,1),round(n.x,1),round(n.y,1),round(n.z,1))
            if key not in memo:
                s = 0
                for h in dirs:
                    dist = tree_.ray_cast(o,h,9.0)[3]
                    s += 1 if dist is None else min(1,dist/9)**.6*.8
                memo[key] = s/N
            out.append(memo[key])
    return out
step = 4000; jobs = [(i,min(i+step,len(F))) for i in range(0,len(F),step)]
with get_context('fork').Pool(4) as pool: AO = np.concatenate([np.array(x) for x in pool.map(ao, jobs, chunksize=1)])
print('AO', round(time.time()-t0,1),'s mean', AO.mean())
bpy.ops.wm.read_factory_settings(use_empty=True)
starts = np.cumsum([0]+[len(f) for f in F]); tot = 0
for mi, name in enumerate(MI):
    ids = [i for i,m in enumerate(M) if m == mi]
    if not ids: continue
    used = sorted({v for i in ids for v in F[i]}); mp = {v:k for k,v in enumerate(used)}
    me = bpy.data.meshes.new(name); me.from_pydata([V[i] for i in used],[],[[mp[v] for v in F[i]] for i in ids])
    me.polygons.foreach_set('use_smooth',[S[i] for i in ids])
    col = me.color_attributes.new('ao','BYTE_COLOR','CORNER'); vals = np.concatenate([AO[starts[i]:starts[i+1]] for i in ids])
    rgba = np.ones((len(vals),4),np.float32); rgba[:,:3] = np.clip(np.round((.22+.78*vals)*24)/24,.05,1)[:,None]; col.data.foreach_set('color',rgba.ravel()); me.color_attributes.active_color = col
    mat = bpy.data.materials.new(name); mat.use_nodes = True; bs = mat.node_tree.nodes.get('Principled BSDF'); c,ro,mt = MATS[name]
    bs.inputs['Base Color'].default_value = (*c,1); bs.inputs['Roughness'].default_value = ro; bs.inputs['Metallic'].default_value = mt
    me.materials.append(mat); ob = bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); tot += sum(len(F[i])-2 for i in ids)
print('tris',tot)
bpy.ops.export_scene.gltf(filepath=sys.argv[1] if len(sys.argv) > 1 else HERE+'/palace.glb',export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_texcoords=False,export_animations=False)
json.dump({'boxes':solids,'posts':posts},open(HERE+'/colliders.json','w'),separators=(',',':'))
