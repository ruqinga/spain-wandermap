"""Builds palace.glb and scene.json. Run: pip install bpy scikit-image && python madrid-palace/build.py
Metres; x = east, y = north, z = up. A simplified model, proportions approximate."""
import bpy, math, json, os, random, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sculpt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from multiprocessing import get_context
HERE = os.path.dirname(os.path.abspath(__file__))
random.seed(7)
V, F, M, S = [], [], [], []          # vertices, faces, material per face, smooth per face
MATS = {  # colour (linear), roughness, metalness
 'stone': ((.78,.735,.65),.85,0), 'granite': ((.56,.53,.48),.9,0), 'glass': ((.035,.05,.07),.15,0),
 'slate': ((.33,.36,.40),.6,0), 'lead': ((.47,.49,.51),.55,.1), 'band': ((.24,.24,.245),.9,0), 'iron': ((.03,.035,.04),.5,.3), 'gold': ((.85,.58,.18),.35,.6),
 'bronze': ((.12,.17,.13),.5,.4), 'paving': ((.56,.52,.455),.9,0), 'grass': ((.115,.20,.055),1,0),
 'hedge': ((.07,.17,.05),1,0), 'leaf': ((.15,.27,.07),1,0), 'bark': ((.16,.10,.06),1,0),
 'water': ((.10,.30,.36),.08,0), 'tile': ((.50,.20,.10),.9,0), 'plaster': ((.72,.52,.36),.95,0), 'ochre': ((.74,.60,.38),.95,0), 'rose': ((.62,.38,.30),.95,0), 'cream': ((.80,.72,.58),.95,0), 'brick': ((.42,.20,.13),.95,0), 'soil': ((.56,.45,.31),1,0), 'timber': ((.36,.05,.04),.75,0), 'cork': ((.20,.115,.06),1,0), 'petal': ((.62,.05,.12),.9,0), 'tube': ((1,.93,.8),.5,0), 'steel': ((.50,.52,.54),.35,.6), 'panel': ((.80,.78,.73),.6,0), 'crimson': ((.23,.012,.035),.7,0), 'blush': ((.80,.42,.46),.9,0),
 'lamp': ((1,.85,.55),.5,0)}
MI = list(MATS)
frame = [0, 0, 0, 1, 0]
solids, posts, statues, trees = [], [], [], []      # statues and trees are instanced by the page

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
def statue(kind, u, m, z, h=1, turn=0, bronze=0):
    """h scales the work; turn is added to the wall's rotation. Works face -m."""
    p = P(u,m,z); statues.append([kind, *(round(v,2) for v in p), round(math.degrees(math.atan2(frame[4],frame[3]))+turn,1), h, bronze])
ROOF = ['king0','king3','king1','queen','king2','king4']
def figure(u, m, z, h=2.6, mat='stone', seed=0): statue(ROOF[abs(int(seed))%6]+'_far', u, m, z, round(h/2,2))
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
    box(a,b,m-.3,m+1.6,z,z+.9,skip='b'); box(a,b,m-.2,m+1,z+.9,z+1.9,skip='bd')
    n = int((b-a)/.95)
    for i in range(n): u = a+(i+.5)*(b-a)/n; box(u-.2,u+.2,m-1.0,m-.2,z+1.9,z+2.25,skip='bt')
    box(a-.8 if extra else a,b+.8 if extra else b,m-1.3,m+1,z+2.25,z+2.6); box(a-1 if extra else a,b+1 if extra else b,m-1.5,m+1,z+2.6,z+2.95)

def front(L, n, floors, mat, trim='stone', pil=True, H=None):
    """Plain street or theatre front. floors: (z0, z1, kind) with kind arch, tall, balcony, square or none."""
    B = L/n; H = H or floors[-1][1]
    for z0, z1, kind in floors:
        for i in range(n):
            a, b = i*B, (i+1)*B; c = (a+b)/2
            if kind == 'arch':
                w = min(B*.52,3.4); archwall(a,b,z0,z1,w,z1-1.3-w/2,0,.5,trim,8,False); box(c-w/2,c+w/2,.42,.5,z0,z1-1.2,'glass','btdlr')
            else: quad((a,0,z0),(b,0,z0),(b,0,z1),(a,0,z1),mat)
            if kind in ('tall','balcony','square'):
                w = min(1.5,B*.42); h = (z1-z0)*(.45 if kind == 'square' else .66); z = z0+(z1-z0)*(.27 if kind == 'square' else .1)
                box(c-w/2,c+w/2,-.03,0,z,z+h,'glass','bdlrt'); box(c-.04,c+.04,-.07,0,z,z+h,trim,'btd'); box(c-w/2,c+w/2,-.07,0,z+h*.68,z+h*.68+.07,trim,'blr')
                for s in (c-w/2-.2,c+w/2): box(s,s+.2,-.14,0,z,z+h,trim,'bd')
                box(c-w/2-.3,c+w/2+.3,-.24,0,z+h,z+h+.24,trim,'b')
                if kind == 'balcony':
                    box(c-w/2-.45,c+w/2+.45,-.75,0,z-.16,z,trim,'b'); box(c-w/2-.4,c+w/2+.4,-.72,-.68,z+.95,z+1.0,'iron','b')
                    for k in range(8): u = c-w/2-.4+k*(w+.76)/7; quad((u,-.7,z),(u+.045,-.7,z),(u+.045,-.7,z+.95),(u,-.7,z+.95),'iron')
                    for s in (c-w/2-.4,c+w/2+.36): box(s,s+.04,-.72,0,z+.95,z+1.0,'iron','b')
                else: box(c-w/2-.3,c+w/2+.3,-.2,0,z-.2,z,trim,'b')
        box(0,L,-.22,0,z1-.22,z1,trim,'b')
    if pil:
        for i in range(n+1): u = i*B; box(u-.32,u+.32,-.16,0,floors[0][1],H-.2,trim,'btd')
    box(-.3,L+.3,-.45,.3,H,H+.35,trim,'b'); box(-.6,L+.6,-.85,.3,H+.35,H+.75,trim,'b')
BAY = 130/23; B0, MAIN, TOP = 11.0, 12.0, 27.0
def palace_front(portal=0, attic=False, segs=((0,3,1.5),(3,6,0),(9,5,1.5),(14,6,0),(20,3,1.5))):
    last = segs[-1][0]+segs[-1][1]; k = 0
    for start, n, p in segs:
        m = -p; u0, u1 = start*BAY, (start+n)*BAY
        e0 = u0-1.5 if start == 0 and p else u0; e1 = u1+1.5 if start+n == last and p else u1
        if p:                                     # returns of the projecting pavilions
            for a in (u0,u1):
                if 1 < a < last*BAY-1: box(a-.05,a+.05,m,0,0,TOP,skip='bd')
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
        for s in (-4.9,4.9): statue('king1' if s < 0 else 'king2',c+s,m-.7,TOP+4.2,1.7)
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
    box(x-1.1,x+1.1,y-1.1,y+1.1,0,.5); box(x-.8,x+.8,y-.8,y+.8,.5,2.8); box(x-1,x+1,y-1,y+1,2.8,3.1); statue('roman',x,y,3.1,1.7,0 if y > 0 else 180); solid(x-1.1,x+1.1,y-1.1,y+1.1,6)
# ring roof
def ring(a, za, b, zb, mat):
    n = 14
    for r in range(4):
        at(0,0,90*r)
        for i in range(n):
            t0, t1 = -1+2*i/n, -1+2*(i+1)/n
            quad((a*t0,-a,za),(a*t1,-a,za),(b*t1,-b,zb),(b*t0,-b,zb),mat)
ring(64.6,30,62,30,'lead'); ring(62,30,46,35.5,'lead'); ring(46,35.5,24,25.2,'lead')
for r in range(4):
    at(0,0,90*r)
    for u in range(-50,51,14):
        if r != 0 or abs(u) > 9: box(u-1,u+1,-54.5,-53,31,36.2); box(u-1.2,u+1.2,-54.7,-52.8,36.2,36.6)
# chapel dome on the north range
at(0,47)
lathe(0,0,30,[(12.5,0),(12.5,3.5),(11.4,3.6),(10.2,3.8),(10.2,11),(11.2,11.4),(11.2,12.1)],24,'stone',False)
for i in range(12):
    t = 2*math.pi*i/12; at(10.2*math.cos(t),47+10.2*math.sin(t),math.degrees(t)+90); window(0,34.8,1.5,4.2,0); at(10.2*math.cos(t+.2618),47+10.2*math.sin(t+.2618),math.degrees(t)+105); box(-.5,.5,-.5,.1,33.8,41)
at(0,47); lathe(0,0,42.1,[(10.3*math.cos(t),10*math.sin(t)) for t in (0,.2,.4,.6,.8,1,1.2,1.38)],24,'lead')
for i in range(12):
    t = 2*math.pi*i/12; pts = [Vector((10.4*math.cos(a)*math.cos(t),10.4*math.cos(a)*math.sin(t),42.1+10.1*math.sin(a))) for a in (0,.35,.7,1.05,1.38)]
    for a, b in zip(pts, pts[1:]): limb(a,b,.2,.2,'lead',5)
lathe(0,0,51.8,[(2.3,0),(2.3,.5),(1.6,.6),(1.6,3.6),(2.1,3.8),(1.8,4.4),(.9,5.6),(.15,6.2)],12)
lathe(0,0,58,[(.15,0),(.5,.4),(.15,.8),(.08,1)],8,'gold'); box(-.08,.08,-.08,.08,59,61.4,'gold'); box(-.7,.7,-.08,.08,60.3,60.5,'gold')

# San Gil wing: the palace front carried south along the east side of the square
Q = 8*BAY
at(49,-66.5,270); palace_front(segs=((0,5,0),(5,3,1.5)))
at(49,-66.5-Q,0); palace_front(segs=((0,3,1.5),))
at(49+3*BAY,-66.5-Q,90); palace_front(segs=((0,3,1.5),(3,5,0)))
at(0,0); solid(47.4,67.5,-68-Q,-66,31); x0, x1, y0, y1 = 49.5, 65.4, -66-Q, -62
for a,b in ((y0,-90),(-90,y1)): quad((x0,a,30),(57.4,a,34.5),(57.4,b,34.5),(x0,b,30),'lead'); quad((57.4,a,34.5),(x1,a,30),(x1,b,30),(57.4,b,34.5),'lead')
add([(x0,y0,30),(x1,y0,30),(57.4,y0,34.5)],[(0,1,2)],'lead')
# arcaded wings of the Plaza de la Armeria
E0 = -68-Q
def wing(x, y, r, openback, L=94, N=15):
    W = L/N; at(x,y,r)
    for i in range(N):
        a, b = i*W, (i+1)*W
        archwall(a,b,0,8.6,4.2,5.0,0,1.1); box(a-.5,a+.5,-.35,0,0,8.6,skip='bd'); solid(a-1.03,a+1.03,0,1.1,9)
        if openback is not None: quad((a,12,8.5),(b,12,8.5),(b,1,8.5),(a,1,8.5),'stone')
        if openback is False: quad((a,10.9,0),(b,10.9,0),(b,10.9,8.5),(a,10.9,8.5),'stone')
        urn(a+W/2,.2,11.1) if i%2 else None
    solid(L-1.03,L+1,0,1.1,9)
    box(0,L,-.6,1.2,8.6,9.2,skip='d'); box(0,L,-1,1.4,9.2,9.7); balustrade(0,L,0,9.7)
    for i in range(N+1): box(i*W-.4,i*W+.4,-.4,.4,9.7,11.1)
wing(-50,-160,90,True); wing(-62,-66,270,None)
LE = E0+160; wing(50,E0,270,False,LE,8)
at(62,-160,90)
for i in range(8):
    W = LE/8; a, b = i*W, (i+1)*W; quad((a,0,0),(b,0,0),(b,0,9),(a,0,9),'stone'); window((a+b)/2,2,1.7,3.4,0); box(a-.5,a+.5,-.3,0,0,9,skip='bd')
box(0,LE,-.7,.6,9,9.7); balustrade(0,LE,0,9.7); at(0,0); solid(60.9,62.2,-160,E0,10)
for x0 in (-62,50):
    top = -66 if x0 < 0 else E0
    for y in range(-160,int(top),10): quad((x0,y,9.6),(x0+12,y,9.6),(x0+12,min(y+10,top),9.6),(x0,min(y+10,top),9.6),'lead')
    if x0 < 0: box(x0,x0+12,-161,-160,0,9.7); solid(x0,x0+12,-161,-160,10)
    box(x0-.4,x0+12.4,-161.4,-159.8,9.7,11.2)
def stripe(x0, y0, x1, y1, w):
    d = math.hypot(x1-x0,y1-y0); n = max(1,int(d/6)); px, py = -(y1-y0)/d*w/2, (x1-x0)/d*w/2
    for i in range(n):
        a, b = i/n, (i+1)/n; p = lambda t: (x0+(x1-x0)*t, y0+(y1-y0)*t); (ax,ay),(bx,by) = p(a),p(b)
        quad((ax-px,ay-py,.02),(bx-px,by-py,.02),(bx+px,by+py,.02),(ax+px,ay+py,.02),'band')
for y in (-74,-113,-152): stripe(-48,y,46,y,2.6)
for x in (-46.7,0,45): stripe(x,-75.3,x,-111.7,2.6); stripe(x,-114.3,x,-150.7,2.6)
for a,b in ((-75.3,-111.7),(-114.3,-150.7)):
    stripe(-45,a,-1.6,b,1.6); stripe(1.6,b,43.5,a,1.6)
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
    statue('king1' if x > 0 else 'king4',x,-160,5.5,1.25) if abs(x) == 6 else lathe(x,-160,5.5,[(.1,0),(.1,.8),(.35,1.0),(.45,1.8),(.1,2.2)],6,'lamp',False)
for i in range(25): x = -5.04+i*.42; box(x-.035,x+.035,-160.035,-159.965,.1,4.6,'iron','td'); lathe(x,-160,4.6,[(.09,0),(.01,.35)],4,'gold',False)     # closed: visitors go round by the east wing
for z in (.4,2,4.1): box(-5.2,5.2,-160.05,-159.95,z,z+.12,'iron')
solid(-5.2,5.2,-160.2,-159.8,5)
for a, b, y in ((-84.6,-62,-160.5),(-84.6,-66.6,64)): fence(a,b,y); solid(a,b,y-.3,y+.3,5)
# visitor reception in the east wing: tickets, gates, security, lockers, then out to the plaza. The layout is illustrative.
at(50,-161)
for a in (0,6): archwall(a,a+6,0,9.7,4.2,4.4,0,1,'stone',12)
for a, b in ((0,.9),(5.1,6.9),(11.1,12)): solid(a,b,0,1,10)
at(0,0); quad((51.1,-160,.02),(60.9,-160,.02),(60.9,E0,.02),(51.1,E0,.02),'panel'); quad((60.85,E0,0),(60.85,-160,0),(60.85,-160,8.5),(60.85,E0,8.5),'cream')
for x in (53,59): box(x-2.1,x+2.1,-160.55,-160.45,3.1,3.22,'iron'); [box(x+a-.03,x+a+.03,-160.54,-160.46,3.2,4.4+1.9*(abs(a) < 1),'iron') for a in (-1.05,0,1.05)]
for i in range(3,8):
    y = E0-(i+.5)*LE/8; solid(50.3,50.7,y-2.1,y+2.1,10); [box(50.46,50.54,y+a-.03,y+a+.03,0,5+1.6*(abs(a) < 1.5),'iron') for a in (-2.07,-1.05,0,1.05,2.07)]
    for z in (.02,2.6,5): box(50.45,50.55,y-2.1,y+2.1,z,z+.08,'iron')
for y in range(-157,-115,5):
    for x in (53.6,58.4): box(x-.06,x+.06,y-1.6,y+1.6,5.2,5.28,'tube'); [box(x-.01,x+.01,y+a-.01,y+a+.01,5.28,8.5,'iron','td') for a in (-1.4,1.4)]
for k in range(34): y = -158.6+k*.28; box(60.72,60.85,y,y+.14,0,2.6,'bark','r')                   # ticket desks
box(58.8,59.5,-157.6,-150.2,0,1.02,'panel','d'); box(58.65,59.6,-157.7,-150.1,1.02,1.1,'steel'); box(58.78,58.8,-157.6,-150.2,.1,.32,'crimson'); solid(58.7,59.55,-157.7,-150.1,1.1)
for y in (-155.4,-152.2): box(59.2,59.25,y+.35,y+.85,1.2,1.55,'iron'); box(59.2,59.28,y+.57,y+.63,1.1,1.2,'iron')
for y in (-156.4,-155.2,-153.9): box(51.3,51.9,y-.35,y+.35,0,1.75,'panel','d'); box(51.9,51.93,y-.26,y+.26,1.05,1.6,'glass'); box(51.9,51.93,y-.26,y+.26,.75,.9,'crimson'); solid(51.3,51.95,y-.35,y+.35,1.75)
GX = (52.5,54.1,55.7,57.3,59.5)                                                                  # ticket gates
for x in GX: box(x-.12,x+.12,-147.7,-146.1,0,1,'steel','d'); box(x-.13,x+.13,-147.75,-146.05,.98,1.01,'iron'); solid(x-.12,x+.12,-147.7,-146.1,3)
def rail(a, b, y): box(a,b,y-.03,y+.03,1.0,1.07,'steel'); box(a,b,y-.02,y+.02,.1,.16,'steel'); [box(a+(b-a)*k/4-.02,a+(b-a)*k/4+.02,y-.02,y+.02,0,1,'steel') for k in range(5)]; solid(a,b,y-.05,y+.05,3)
rail(51.1,52.4,-146.9); rail(59.6,60.85,-146.9)
for x in (53.15,58.75):                                                                          # X-ray machines and belts
    box(x-.55,x+.55,-140,-137.6,.35,1.55,'panel'); box(x-.56,x+.56,-139.9,-137.7,1.2,1.3,'crimson'); box(x-.3,x+.3,-140.02,-140,.86,1.25,'iron'); box(x-.3,x+.3,-137.6,-137.58,.86,1.25,'iron')
    box(x-.4,x+.4,-142.6,-135,.74,.82,'iron'); [box(x+s*.42-.03,x+s*.42+.03,-142.6,-135,.7,.88,'steel') for s in (-1,1)]; [box(x+a-.04,x+a+.04,y-.04,y+.04,0,.74,'steel') for a in (-.36,.36) for y in (-142.3,-140.4,-137.2,-135.3)]; solid(x-.55,x+.55,-142.6,-135,3)
    for k in range(3): box(x-.24,x+.24,-142.2+k*.7,-141.7+k*.7,.82,.94,('lead','crimson','lead')[k])
for x in (55.05,56.85):
    for s in (-1,1): box(x+s*.62-.07,x+s*.62+.07,-139.1,-138.5,0,2.25,'panel'); solid(x+s*.62-.07,x+s*.62+.07,-139.1,-138.5,3)
    box(x-.69,x+.69,-139.1,-138.5,2.1,2.35,'steel')
for a, b in ((51.1,52.6),(53.7,54.36),(55.74,56.16),(57.54,58.2),(59.3,60.85)): rail(a,b,-138.8)
for k in range(12):                                                                              # lockers
    y = -132.6+k*.8; box(60.2,60.85,y,y+.8,0,2.1,'panel','d')
    for j in range(4): box(60.17,60.2,y+.03,y+.77,.06+j*.51,.53+j*.51,'crimson' if (k*3+j*5)%7 == 0 else 'lead'); box(60.15,60.17,y+.62,y+.68,.26+j*.51,.36+j*.51,'steel')
solid(60.15,60.9,-132.6,-123,2.1)
for y in (-130.4,-125): box(55.6,57.2,y-.25,y+.25,.4,.48,'bark'); [box(a,a+.08,y-.22,y+.22,0,.4,'iron') for a in (55.7,57.0)]; solid(55.6,57.2,y-.25,y+.25,.48)
box(54.4,57.6,-116.6,-115.9,0,1.02,'panel','d'); box(54.3,57.7,-116.7,-115.8,1.02,1.1,'steel'); box(54.4,57.6,-116.62,-116.6,.1,.32,'crimson'); solid(54.3,57.7,-116.7,-115.8,1.1)
def belt(x, a, b):                                                                               # queue lanes on the esplanade
    n = max(1,round((b-a)/2)); [lathe(x,a+(b-a)*k/n,0,[(.17,0),(.17,.03),(.03,.05),(.03,.98),(.045,.99),(.045,1.03)],10,'steel') for k in range(n+1)]; box(x-.006,x+.006,a,b,.88,.94,'crimson'); solid(x-.04,x+.04,a,b,3)
for x, a, b in ((50.9,-171,-162.6),(53,-169,-161.6),(55.1,-171,-162.6),(56.9,-171,-162.6),(61.1,-171,-162.6)): belt(x,a,b)
box(46,46.08,-168.04,-167.96,0,1.4,'iron'); box(46.92,47,-168.04,-167.96,0,1.4,'iron'); post(46.5,-168,.5); at(0,0)
def lantern(x, y, z, k=1):
    lathe(x,y,z,[(.05*k,-.25*k),(.17*k,0)],6,'iron',False); lathe(x,y,z,[(.17*k,0),(.3*k,.62*k)],6,'lamp',False)
    for i in range(6): t = math.pi*i/3; box(x+.24*k*math.cos(t)-.015,x+.24*k*math.cos(t)+.015,y+.24*k*math.sin(t)-.015,y+.24*k*math.sin(t)+.015,z,z+.62*k,'iron','td')
    lathe(x,y,z+.62*k,[(.34*k,0),(.3*k,.08*k),(.12*k,.26*k),(.14*k,.3*k),(.02,.46*k)],8,'iron')
def lamppost(x, y, grand=False):
    if not grand:
        lathe(x,y,0,[(.4,0),(.4,.5),(.16,.8),(.09,1.4),(.08,4.2),(.2,4.3)],8,'iron'); lantern(x,y,4.5,1.15); post(x,y,.4); return
    lathe(x,y,0,[(1.7,0),(1.7,.2),(1.3,.25),(1.2,.4),(.8,.9),(.75,1.4),(1.0,1.6),(.5,1.7)],8,'stone',False)
    lathe(x,y,1.7,[(.42,0),(.45,.3),(.2,.6),(.17,1.0),(.28,1.2),(.13,1.5),(.11,4.2),(.24,4.4),(.12,4.7),(.1,6)],10,'iron'); lathe(x,y,2.85,[(.29,0),(.33,.08),(.29,.16)],10,'gold'); lathe(x,y,6.05,[(.25,0),(.29,.08),(.25,.16)],10,'gold')
    for k in range(4):
        t = math.pi*k/2+.4; c, q = math.cos(t), math.sin(t); pts = [(x+c*a,y+q*a,b) for a,b in ((.1,5.4),(.55,5.0),(1.05,5.15),(1.3,5.6),(1.3,5.95))]
        for a, b in zip(pts, pts[1:]): limb(a,b,.05,.05,'iron',5)
        lantern(x+1.3*c,y+1.3*q,6.2)
    lantern(x,y,7.95,1.35); lathe(x,y,9.35,[(.18,0),(.2,.1),(.1,.2),(.02,.32)],8,'gold'); post(x,y,1.5)
for x in (-26,24):
    for y in (-132,-94): lamppost(x,y,True)
# terrace balustrade above the Campo del Moro
at(-85,155,270)
for i in range(32):
    a, b = i*9.9, (i+1)*9.9; balustrade(a+.5,b-.5,0,0,.6,1.25); box(a-.5,a+.5,-.45,.45,0,1.4); 
    if i%2: urn(a,0,1.4)
    for z in range(0,24,8): quad((a,-.3,-z-8),(b,-.3,-z-8),(b,-.3,-z),(a,-.3,-z),'granite')
solid(0,317,-.4,.4,1.3); at(0,0)

# Almudena cathedral: two-storey colonnaded front between twin towers, dome behind
at(24,-205,180); solid(0,48,0,70,20)
def pair(c, m, z, h, r):                            # twin columns on one base
    for d in (-r*1.25, r*1.25):
        lathe(c+d,m,z,[(r*1.3,0),(r*1.35,.2),(r*1.05,.4),(r,.5),(r,h*.35),(r*.86,h-.7),(r*1.05,h-.6),(r*1.2,h-.3)],12)
    box(c-r*2.8,c+r*2.8,m-r*1.5,m+r*1.5,z-.02,z+.12); box(c-r*2.8,c+r*2.8,m-r*1.5,m+r*1.5,z+h-.3,z+h)
for u in (-2,38):
    front_z = [(0,9,'square'),(9,13,'none'),(13,22,'tall'),(22,27,'square')]
    for ox,om,rot,L in ((u,-2,0,12),(u+12,-2,90,12),(u+12,10,180,12),(u,10,270,12)):
        at(24-ox,-205-om,180+rot); front(L,1,front_z,'granite','stone',False); [box(a,a+1.1,-.35,0,0,27,'stone','bd') for a in (0,1.5,L-2.6,L-1.1)]
        # open belfry
        archwall(1,L-1,28,39,3.6,34,1,2,'stone',10,False); box(L/2-1.8,L/2+1.8,1.5,1.6,28,35.6,'iron','b'); [box(a,a+.9,.6,1,28,39,skip='bd') for a in (1,2.4,L-3.3,L-1.9)]; box(L/2-1.6,L/2+1.6,.2,.4,29.4,29.5); balustrade(.6,L-.6,.3,27.75,.6,1.2)
        box(.4,L-.4,.2,2,39,39.6); box(0,L,-.3,2,39.6,40.2)
    at(24,-205,180); solid(u-.4,u+12.4,-2.4,10,30); box(u,u+12,-2,10,27,27.75); c = u+6
    lathe(c,4,40.2,[(5.9,0),(5.9,.8),(5.2,1.0),(4.7,2.0),(3.4,3.0),(1.9,3.5),(1.7,3.6),(1.7,5.4),(2.0,5.6),(1.5,6.4),(.5,7.4),(.12,8.6)],8,'slate',False); lathe(c,4,48.8,[(.12,0),(.35,.35),(.05,.7)],8,'gold'); box(c-.05,c+.05,3.95,4.05,49.4,51.2,'gold'); box(c-.45,c+.45,3.95,4.05,50.4,50.52,'gold')
    for dx in (-5,5):
        for dy in (-1,9): urn(c+dx,dy,40.2)
at(24,-205,180)
quad((10,0,0),(38,0,0),(38,0,24),(10,0,24),'granite')
cols = (12.2,19.2,28.8,35.8)
for c in cols: pair(c,-2.2,1.2,9.8,.62); pair(c,-2.0,13.6,8.4,.5); solid(c-1.9,c+1.9,-3.3,-1.2,20)
for c,w in ((15.7,2.6),(24,4.0),(32.3,2.6)):
    box(c-w/2,c+w/2,-.12,0,1.2,7.2 if w > 3 else 5.6,'bronze','b'); box(c-w/2-.5,c+w/2+.5,-.5,0,7.2 if w > 3 else 5.6,7.8 if w > 3 else 6.2,skip='b')
    window(c,14.4,2.2 if w < 3 else 3.2,5.2,0)
box(10,38,-3.6,0,11,12.2); box(9.7,38.3,-4.1,0,12.2,12.7); balustrade(10,38,-3.4,12.7,.6,1.1); box(10,38,-3.4,0,22,23.2); box(9.7,38.3,-4,0,23.2,23.8)
for k in range(8): box(6-k*.35+k*.35,42,-3.8-.4*(7-k)-.4,0,k*.15,(k+1)*.15,'granite','bd')
for c in (14.2,21.3,26.7,33.8): statue('saint',c,-1.7,13.6,1.6)     # the four Evangelists in the upper loggia
prism([(17,23.8),(31,23.8),(31,29),(28.6,31.4),(19.4,31.4),(17,29)],-1.6,1.5); archwall(20.5,27.5,24.2,30.4,3.4,27.4,-2.2,-1.6,'stone',10,False); box(22.3,25.7,-1.7,-1.6,24.2,29.1,'granite','b'); statue('queen',24,-2.5,24.3,2.0)
prism([(18.6,31.4),(29.4,31.4),(24,34)],-2.2,1.5); lathe(24,-.4,34,[(.5,0),(.2,.6),(.1,1.2)],8); box(23.9,24.1,-.5,-.3,35.2,37.6,'gold'); box(23.3,24.7,-.5,-.3,36.6,36.8,'gold')
for a,b in ((10,17),(31,38)): balustrade(a,b,-3,23.8,.6,1.2)
for s,x0 in ((90,48),(270,0)):                       # nave flanks with buttresses
    at(24-x0,-205-(10 if s == 90 else 70),180+s); front(60,10,[(0,11,'tall'),(11,20,'tall')],'granite','stone',False)
    for i in range(11): prism([(i*6-.6,0),(i*6+.6,0),(i*6+.6,20.5),(i*6,22.5),(i*6-.6,20.5)],-1.5,0)
at(24,-205,180); prism([(0,20.6),(48,20.6),(24,28)],2,70,'slate'); prism([(2,20),(46,20),(24,27.8)],69,70,'granite')
D = (24,44); lathe(*D,20,[(12.6,0),(12.6,7),(13.2,7.3),(13.2,8),(11.4,8.2),(11.2,16.5),(12.3,17),(12.3,17.8)],16,'stone',False)
for i in range(16):
    t = 2*math.pi*(i+.5)/16; at(24-(D[0]+11.0*math.cos(t)),-205-(D[1]+11.0*math.sin(t)),180+math.degrees(t)+90); window(0,30,1.7,5.2,0,.25)
    t = 2*math.pi*i/16; at(24-(D[0]+12*math.cos(t)),-205-(D[1]+12*math.sin(t)),180+math.degrees(t)+90); lathe(0,.1,28.2,[(.55,0),(.45,.4),(.4,7.6),(.6,8.4)],8); (statue('saint_far',0,.1,37.8,1.3) if i%2 else urn(0,.1,37.8))
at(24,-205,180); lathe(*D,37.8,[(11*math.cos(t),12*math.sin(t)) for t in (0,.2,.4,.6,.8,1,1.2,1.36)],24,'slate')
for i in range(16):
    t = 2*math.pi*i/16; pts = [(D[0]+11.1*math.cos(a)*math.cos(t),D[1]+11.1*math.cos(a)*math.sin(t),37.8+12.1*math.sin(a)) for a in (0,.35,.7,1.05,1.36)]
    for a, b in zip(pts, pts[1:]): limb(a,b,.2,.2,'slate',5)
lathe(*D,49.4,[(2.7,0),(2.7,.6),(1.9,.7),(1.9,4.4),(2.5,4.7),(2.0,5.4),(1,7),(.15,8)],12); lathe(*D,57.4,[(.15,0),(.5,.4),(.1,.9)],8,'gold'); box(D[0]-.08,D[0]+.08,D[1]-.08,D[1]+.08,58,61,'gold'); box(D[0]-.8,D[0]+.8,D[1]-.08,D[1]+.08,59.8,60,'gold')
# Plaza de Oriente
at(0,0)
def disk(x, y, r, z, mat, n=32): lathe(x,y,z,[(r,0),(r,.02)],n,mat,False)
def tree(x, y, h=8, z=0, kind=0):
    trees.append([round(x,1),round(y,1),round(z,1),round(h,1),kind])
    if z == 0: post(x,y,.45)
X = 145
disk(X,0,19,.03,'grass',40); disk(X,0,12,.06,'paving',40)
lathe(X,0,0,[(8.6,0),(8.7,.25),(8.4,.35),(8.4,.95),(8.65,1.05),(8.65,1.2),(8.0,1.2),(8.0,.55)],40,'stone',False); disk(X,0,8.0,.75,'water')
def tier(a, b, z0, z1, mat='stone'): box(X-a,X+a,-b,b,z0,z1,mat)
for a,b,z0,z1 in ((5.2,3.4,0,1.0),(4.3,2.6,1.0,1.5),(3.5,1.95,1.5,1.9),(3.15,1.6,1.9,6.1),(3.4,1.85,6.1,6.35),(3.75,2.2,6.35,6.6),(3.4,1.85,6.6,6.9)): tier(a,b,z0,z1)
for sy in (-1,1):                                   # long reliefs and corner pilasters
    at(X,0,0 if sy < 0 else 180); box(-2.3,2.3,-1.68,-1.6,2.6,5.4,'bronze','b'); [box(u,u+.5,-1.75,-1.6,1.9,6.1,skip='bd') for u in (-3.1,2.6)]
    for k in range(9): u = -2.0+k*.5; limb((u,-1.7,3.0),(u+.1*math.sin(k*2),-1.72,4.3+.25*math.sin(k*1.7)),.14,.12,'bronze',6); limb((u+.1*math.sin(k*2),-1.74,4.55+.25*math.sin(k*1.7)),(u+.1*math.sin(k*2),-1.74,4.62+.25*math.sin(k*1.7)),.1,.1,'bronze',6)
at(0,0)
for sx in (-1,1):
    statue('river',X+sx*4.1,0,1.5,1.25,270 if sx < 0 else 90)
    lathe(X+sx*6.3,0,.5,[(.3,0),(.3,.5),(1.3,1.0),(1.4,1.1),(1.2,1.05),(.2,.8)],14)
    for sy in (-1,1): box(X+sx*7.7-.7,X+sx*7.7+.7,sy*5.6-.7,sy*5.6+.7,0,1.5); statue('lion',X+sx*7.7,sy*5.6,1.5,1.5,270 if sx < 0 else 90,1)
posts.append([X,0,9.3]); statue('horse',X,0,6.9,1.12,270,1)
for i in range(10):
    for y in (-34,34):
        x = 96+i*10.9; box(x-1.1,x+1.1,y-1.1,y+1.1,0,.6); box(x-.95,x+.95,y-.95,y+.95,.6,.8); box(x-.8,x+.8,y-.8,y+.8,.8,2.5); box(x-.98,x+.98,y-.98,y+.98,2.5,2.8); box(x-.55,x+.55,y-.82,y+.82,1.2,2.1); n = i+(10 if y < 0 else 0); statue('queen' if n == 17 else ('king0','king1','king2','king3','king4')[(n*3+n//5)%5],x,y,2.8,1.55,0 if y > 0 else 180); solid(x-1.1,x+1.1,y-1.1,y+1.1,6)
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
    for y in (107,123): box(x-.8,x+.8,y-.8,y+.8,0,1.6); statue(('king3','queen','king0','king4')[(x>0)*2+(y>115)],x,y,1.6,1.3,270 if x > 0 else 90); solid(x-.8,x+.8,y-.8,y+.8,4)
balustrade(-85,66,155,0,.6,1.25); solid(-85,66,154.6,155.4,1.3)
for x in range(-80,66,12): box(x-.4,x+.4,154.5,155.5,0,1.4); tree(x+5,151,8)
# Everything west of the terrace lies lower: Campo del Moro, the river and Casa de Campo. Distances are shortened.
rnd = random.Random(3); clamp = lambda t: max(0, min(1, t))
def land(x, y):          # game.js has the same formula
    return -24+18*clamp((x+150)/64)**1.6+.6*math.sin(x*.07)*math.cos(y*.05)*clamp((x+332)/16)+30*clamp((-x-680)/330)**1.5*(.65+.35*math.sin(y*.009+1))
AX, LAKE = -5, (-545,-30,78,46)
def terrain(xs, ys, mat):
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]): add([(a,b,land(a,b)) for a,b in ((x0,y0),(x1,y0),(x1,y1),(x0,y1))],[(0,1,2,3)],mat((x0+x1)/2,(y0+y1)/2),True)
steps = lambda a, b, d: [a+(b-a)*k/round((b-a)/d) for k in range(round((b-a)/d)+1)]
at(0,0); terrain(steps(-321,-86,5),steps(-180,155,5),lambda x,y:'grass'); wide = [-620,-520,-420,-340,-280,-230,-180]; north = [155,205,260,330,420,520,620]
for ys in (wide,north): terrain(steps(-321,-86,23.5),ys,lambda x,y:'grass')
allY = steps(-620,620,20); terrain([-352,-340,-321],allY,lambda x,y:'paving'); terrain(steps(-700,-380,20),allY,lambda x,y:'grass'); terrain(steps(-1090,-700,39),steps(-900,900,45),lambda x,y:'hedge' if math.sin(x*.021+y*.013)+math.sin(y*.027) > -.5 else 'grass')
def smooth(pts, closed=False, n=8):
    out = []; m = len(pts)
    for i in range(m if closed else m-1):
        p = [pts[(i+k)%m] if closed else pts[max(0,min(m-1,i+k))] for k in (-1,0,1,2)]
        for q in range(n):
            t = q/n; out.append(tuple(.5*(2*p[1][a]+(p[2][a]-p[0][a])*t+(2*p[0][a]-5*p[1][a]+4*p[2][a]-p[3][a])*t*t+(3*p[1][a]-p[0][a]-3*p[2][a]+p[3][a])*t**3) for a in (0,1)))
    return out+[out[0] if closed else pts[-1]]
walks = []
def walk(pts, w=2.2, mat='soil', lift=.07):
    P_ = []
    for i, p in enumerate(pts):
        a, b = pts[max(0,i-1)], pts[min(len(pts)-1,i+1)]; dx, dy = b[0]-a[0], b[1]-a[1]; q = math.hypot(dx,dy) or 1; P_.append([(p[0]-dy/q*w*k,p[1]+dx/q*w*k) for k in (1,0,-1)]); walks.append((*p,w))
    for a, b in zip(P_, P_[1:]):
        for k in (0,1): add([(*q,land(*q)+lift) for q in (a[k],a[k+1],b[k+1],b[k])],[(0,1,2,3)],mat,True)
line = lambda a, b, n=4: [(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n) for k in range(n+1)]
ringway = lambda x, y, r: [(x+r*math.cos(t*math.pi/16),y+r*math.sin(t*math.pi/16)) for t in range(33)]
for side in (-1,1):          # the long lawn on the palace axis, with a gravel walk on either side
    walk(line((-104,AX+side*15),(-312,AX+side*15),40),2.6)
    pts = [(-110,AX+side*15),(-122,AX+side*42),(-150,AX+side*70),(-142,AX+side*108),(-172,AX+side*142),(-222,AX+side*136),(-262,AX+side*146),(-296,AX+side*112),(-280,AX+side*74),(-300,AX+side*38),(-296,AX+side*15)]; walk(smooth(pts),1.9)
    walk(smooth([(-150,AX+side*70),(-182,AX+side*56),(-216,AX+side*78),(-248,AX+side*62),(-280,AX+side*74)]),1.6); walk(smooth([(-210,AX+side*15),(-206,AX+side*40),(-216,AX+side*78),(-222,AX+side*136)]),1.6)
for cx in (-210,-275): walk(ringway(cx,AX,12.3),4.7)
walk(line((-321,AX),(-292,AX),6),4.5); walk(line((-104,AX-15),(-104,AX+15),6),2.2)
clearings = [(-182,79,12),(-178,-91,11),(-210,AX,19),(-275,AX,19)]
free = lambda x, y, r=2.4: all(math.hypot(x-a,y-b) > w+r for a,b,w in walks) and all(math.hypot(x-a,y-b) > r+c for a,b,c in clearings)
def plantlow(x, y, h, kind): trees.append([round(x,1),round(y,1),round(land(x,y)-.25,1),round(h,1),kind]); posts.append([round(x,1),round(y,1),.5])
n = 0
while n < 190:
    x, y = rnd.uniform(-314,-92), rnd.uniform(-176,151)
    if abs(y-AX) > 19 and free(x,y): plantlow(x,y,rnd.uniform(9,17),0 if n%4 else 1); n += 1
for k in range(60): x, y = rnd.uniform(-318,-90), rnd.choice([rnd.uniform(-330,-184),rnd.uniform(160,330)]); plantlow(x,y,rnd.uniform(9,15),0 if k%3 else 1)
bush = lambda x, y, r, mat='hedge': lathe(x,y,land(x,y)-.1,[(r*.8,0),(r,.45*r),(r*.75,.95*r),(r*.1,1.25*r)],8,mat)
for k in range(150):
    x, y = rnd.uniform(-312,-100), rnd.uniform(-172,148)
    if abs(y-AX) > 18.5 and free(x,y,1.2): bush(x,y,rnd.uniform(.6,1.5))
def bed(x, y, r, seed):      # clipped edge with roses
    g = random.Random(seed); z = land(x,y); lathe(x,y,z-.1,[(r,0),(r,.42),(r-.35,.42),(r-.35,.3)],18,'hedge',False)
    for k in range(int(r*r*5)): a, q = k*2.39996, (r-.6)*math.sqrt((k+.5)/int(r*r*5)); lathe(x+q*math.cos(a),y+q*math.sin(a),z+.28,[(.16,0),(.2,.16),(.03,.32)],5,g.choice(['petal','petal','blush','hedge']))
for side in (-1,1):
    for k, x in enumerate((-128,-150,-172,-240)): bed(x,AX+side*8.6,2.6,k+side*9)
    for x in range(-300,-110,24): plantlow(x,AX+side*20.5,7.5,1)
def low(x, y): at(0,0,0,land(x,y))
for x in range(-300,-120,36):
    for side in (-1,1): low(x,AX+side*18.6); lamppost(x,AX+side*18.6); at(0,0,0,land(x+12,AX+side*18)); box(x+11,x+13.2,AX+side*18.4-.25,AX+side*18.4+.25,.42,.5,'bark'); box(x+11,x+13.2,AX+side*18.7-.04,AX+side*18.7+.04,.55,.95,'bark'); [box(x+a,x+a+.1,AX+side*18.4-.25,AX+side*18.4+.25,0,.42,'iron') for a in (11.2,12.9)]
at(0,0)
for cx, big in ((-210,1),(-275,0)):
    lathe(cx,AX,-24.4,[(8,0),(8.1,.3),(7.8,.4),(7.8,1.4),(8.1,1.6),(7.3,1.6),(7.3,1.1)],32,'stone',False); disk(cx,AX,7.3,-23.4,'water'); statue('conchas',cx,AX,-23.6,1.7 if big else 1.25); posts.append([cx,AX,8.3])
# retaining wall under the terrace
at(-85.4,155,270); box(-545,855,-.5,.6,-11,-.2,'granite','bt'); box(-545,855,-.8,.6,-.5,0); [box(u,u+1.6,-1.1,-.4,-11,-.5,'granite','bd') for u in range(-495,844,11)]
# Queen's chalet: red and white timber with steep gables
CX, CY = -182, 79; at(CX,CY,0,land(CX,CY)); box(-5.6,5.6,-4.4,4.4,-.8,.5,'granite','d'); box(-5,5,-3.8,3.8,.5,4.2,'cream','d'); solid(-5.6,5.6,-4.4,4.4,-10)
for k in range(11): box(-5+k-.09,-5+k+.09,-3.9,3.9,.5,4.2,'timber','d')
for z in (.5,2.3,4.0): box(-5.1,5.1,-3.92,3.92,z,z+.2,'timber')
for u in (-3.4,3.4):
    for m, s_ in ((-3.95,1),(3.95,-1)): box(u-.6,u+.6,min(m,m+s_*.1),max(m,m+s_*.1),1.5,3.3,'glass'); [box(u+a-.28,u+a+.28,min(m-s_*.06,m),max(m-s_*.06,m),1.4,3.4,'timber') for a in (-.95,.95)]
box(-.7,.7,-4.0,-3.8,.5,3.1,'timber')
prism([(-6.2,4.0),(0,9.2),(6.2,4.0),(6.2,4.3),(0,9.6),(-6.2,4.3)],-4.9,4.9,'tile'); prism([(-5,4.2),(5,4.2),(0,8.9)],-3.8,3.8,'cream')
for k in range(-4,5): box(k-.08,k+.08,-3.92,3.92,4.2,4.2+4.5*(1-abs(k)/5),'timber')
at(CX,CY,90,land(CX,CY)); prism([(-2.6,4.4),(0,8.2),(2.6,4.4),(2.6,4.7),(0,8.6),(-2.6,4.7)],-6.4,6.4,'tile'); prism([(-2.1,2.6),(2.1,2.6),(2.1,4.5),(0,7.9),(-2.1,4.5)],-5.9,5.9,'cream'); [box(u-.08,u+.08,-6.0,6.0,2.6,4.6+(2.1-abs(u))*1.4,'timber') for u in (-2.0,-1,0,1,2.0)]
at(CX,CY,0,land(CX,CY)); box(-6.6,-4.6,-1.2,1.2,-.3,.5,'granite'); box(2.6,3.5,.6,1.5,6,10.4,'brick'); at(0,0); [bed(CX+a,CY+b,1.7,a) for a,b in ((-9,-6),(9,-6),(-9,6),(9,6))]
# cork kiosk: octagon on branch-like posts
CX, CY = -178, -91; at(CX,CY,22.5,land(CX,CY)); lathe(0,0,-.6,[(4.6,0),(4.6,.9),(4.2,1.0)],8,'granite',False); solid(-3.6,3.6,-3.6,3.6,-10)
for k in range(8):
    a, b = [(3.6*math.cos(t),3.6*math.sin(t)) for t in (k*math.pi/4,(k+1)*math.pi/4)]; limb((*a,.3),(*a,4.0),.2,.16,'cork',7); mid = ((a[0]+b[0])/2,(a[1]+b[1])/2); limb((*a,2.7),(*mid,3.9),.11,.09,'cork',6); limb((*b,2.7),(*mid,3.9),.11,.09,'cork',6); limb((*a,4.0),(*b,4.0),.15,.15,'cork',6)
    if k%2: limb((*a,1.2),(*b,1.2),.09,.09,'cork',6); [limb((a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q,.4),(a[0]+(b[0]-a[0])*(1-q),a[1]+(b[1]-a[1])*(1-q),1.2),.06,.06,'cork',5) for q in (.1,.5,.9)]
lathe(0,0,4.0,[(4.7,0),(4.6,.2),(2.6,1.7),(1.5,2.2),(1.5,3.0),(1.9,3.0),(.9,4.1),(.12,4.6),(.12,5.4)],8,'cork',False); at(0,0)
# west wall with its gate, avenue, river and the bridge
for a, b in ((-620,AX-7),(AX+7,620)):
    box(-318.6,-317.8,a,b,-24.6,-22.6,'granite','d'); box(-318.75,-317.65,a,b,-22.6,-22.4); solid(-318.6,-317.8,a,b,-19)
    if a > -300 or 1:
        for y in steps(max(a,-184),min(b,184),4): box(-318.9,-317.5,y-.35,y+.35,-24.6,-20.6); [box(-318.24,-318.16,y+d-.03,y+d+.03,-22.4,-20.6,'iron','d') for d in (.8,1.4,2,2.6,3.2) if y+d < min(b,184)]
        box(-318.25,-318.15,max(a,-184),min(b,184),-20.75,-20.65,'iron')
for y in (AX-7,AX+7): box(-319.4,-317,y-1.2,y+1.2,-24.6,-17.6); box(-319.7,-316.7,y-1.5,y+1.5,-17.6,-17.1); at(0,0,0,-17.1); urn(-318.2,y,0); at(0,0)
for x in (-325,-348):
    for y in range(-590,600,14 if x == -325 else 17):
        if not -38 < y < 26: plantlow(x,y,11+(y*7%4),0)      # open towards the lake, so it shows from the terrace
for x0, x1 in ((-353,-352),(-380,-379)):
    for a, b in ((-620,AX-6),(AX+6,620)): box(x0,x1,a,b,-31,-23.3,'granite','d'); solid(x0-.3,x1+.3,a,b,-19)
box(-379,-353,-620,620,-28.0,-27.5,'water','fbdlr')
for k in range(46): x, y = rnd.choice([-378,-376.5,-355.5,-354]), rnd.uniform(-560,560); abs(y-AX) > 14 and lathe(x,y,-27.7,[(1.1,0),(1.6,.5),(1.2,1.1),(.1,1.6)],7,'hedge')
at(-380,AX-6,0); 
for k in range(3): archwall(k*9.33,(k+1)*9.33,-31,-24.6,7.6,-29.2,0,12,'granite')
box(0,28,0,12,-24.6,-23.95,'paving','d'); box(-1,29,-.3,12.3,-24.7,-24.3)
for m in (.4,11.6): at(-381,AX-6+m,0,-23.95); [balustrade(u,u+9.4,0,0,.6,1.25) for u in (.3,10.3,20.3)]; [box(u-.5,u+.5,-.5,.5,0,1.7) for u in (0,10,20,30)]
solid(-.5,30.5,-.4,.4,-19); at(-381,AX-5.6,0); solid(-.5,30.5,-.4,.4,-19); at(0,0)
# Casa de Campo: promenade, lake, jetty and rowing boats
lx, ly, la, lb = LAKE; oval = lambda k, t: (lx+(la+k)*math.cos(t), ly+(lb+k)*math.sin(t)); T64 = [2*math.pi*t/64 for t in range(65)]
walk([oval(5,t) for t in T64],3.6); walk(smooth([(-380,AX),(-410,AX),(-440,AX-8),(lx+la+6,ly+4)]),4.2); walk(smooth([(-400,AX),(-420,60),(-500,110),(-620,120),(-690,60)]),2.2)
for t0, t1 in zip(T64,T64[1:]):
    (a,b,c,d) = oval(0,t0),oval(0,t1),oval(1.1,t1),oval(1.1,t0); add([(*a,-23.5),(*b,-23.5),(*c,-23.5),(*d,-23.5),(*a,-24.2),(*b,-24.2),(*c,-24.2),(*d,-24.2)],[(3,2,1,0),(0,1,5,4),(2,3,7,6)],'granite')
add([(*oval(.1,t),-23.85) for t in T64[:-1]],[tuple(range(64))],'water')
for k in range(-8,8): y0, y1 = ly+k*lb/8, ly+(k+1)*lb/8; m = min(abs(y0-ly),abs(y1-ly))/lb; q = (la+1)*math.sqrt(1-m*m); solids.append([round(lx-q,1),round(y0,1),round(lx+q,1),round(y1,1),-19])
box(lx+la-13,lx+la+3,ly-1.4,ly+1.4,-23.45,-23.3,'bark'); [box(lx+la-13+a,lx+la-12.8+a,ly+b-.1,ly+b+.1,-24,-22.6,'bark') for a in range(0,15,3) for b in (-1.4,1.4)]
def boat(x, y, rot, mat):
    at(x,y,rot,-23.85); n = 9; rows = []
    for i in range(n): t = i/(n-1)*2-1; w = .72*(1-abs(t)**2.4)+.02; rows += [(t*2.1,-w,.5+.16*t*t),(t*2.1,-w*.7,.02),(t*2.1,w*.7,.02),(t*2.1,w,.5+.16*t*t),(t*2.0,w*.86,.46+.16*t*t),(t*2.0,w*.6,.12),(t*2.0,-w*.6,.12),(t*2.0,-w*.86,.46+.16*t*t)]
    add(rows,[(i*8+k,(i+1)*8+k,(i+1)*8+(k+1)%8,i*8+(k+1)%8)[::-1] for i in range(n-1) for k in range(8)],mat); [box(u-.14,u+.14,-.6,.6,.34,.4,'bark') for u in (-.9,.3,1.2)]
    for q in (-1,1): limb((.2,q*.55,.55),(-.5,q*2.0,.12),.03,.03,'bark',5)
    at(0,0)
for k in range(6): boat(lx+la-11+k*2.4,ly+(3.0 if k%2 else -3.0),90,('timber','cream','ochre')[k%3])
for k,(a,b,c) in enumerate(((-20,18,30),(12,-20,110),(-44,-8,70),(34,14,200),(-2,28,160))): boat(lx+a,ly+b,c,('cream','timber','ochre')[k%3])
at(lx+la+16,ly-22,90,-24); box(-7,7,-4,4,0,3.6,'cream','d'); box(-7.8,7.8,-7,4.8,3.6,4.0,'timber'); [box(u-.1,u+.1,-6.8,-6.6,0,3.6,'timber') for u in (-7,-3.5,0,3.5,7)]; [box(u-1.2,u+1.2,-4.06,-3.9,.9,3,'glass') for u in (-4.6,0,4.6)]; solid(-7,7,-4,4,-10); at(0,0)
for t in T64[2:-1:5]: x, y = oval(10.5,t); (y < ly-3 or y > ly+12 or x < lx) and (low(x,y), lamppost(x,y))
at(0,0); n = 0
while n < 230:
    x, y = rnd.uniform(-740,-388), rnd.uniform(-330,310)
    if (x < lx or not -88 < y < 34) and math.hypot((x-lx)/(la+13),(y-ly)/(lb+13)) > 1 and free(x,y,2) and math.hypot(x-lx-la-16,y-ly+22) > 13: plantlow(x,y,rnd.uniform(9,16),1 if n%7 == 0 else 0); n += 1
# city backdrop
def block(x, y, w, d, h):
    at(x,y)
    solid(0,w,0,d,h); g = random.Random(int(x*3+y)); mat = g.choice(['plaster','ochre','rose','cream','cream','brick'])
    r = min(w,d)*.3; vs = [(-.6,-.6,h+.7),(w+.6,-.6,h+.7),(w+.6,d+.6,h+.7),(-.6,d+.6,h+.7),(r,r,h+4.2),(w-r,r,h+4.2),(w-r,d-r,h+4.2),(r,d-r,h+4.2)]
    add(vs,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],'tile')
    for k in range(5): a, b = g.uniform(3,w-4), g.uniform(3,d-4); box(a,a+1.1,b,b+.8,h+1,h+5.2,'brick'); box(a-.1,a+1.2,b-.1,b+.9,h+5.2,h+5.4)
    for ox,oy,rot,L in ((x,y,0,w),(x+w,y,90,d),(x+w,y+d,180,w),(x,y+d,270,d)):
        at(ox,oy,rot); n = max(3,int(L/3.7)); f = (h-4.6)/round((h-4.6)/3.7)
        front(L,n,[(0,4.6,'arch')]+[(4.6+k*f,4.6+(k+1)*f,'balcony' if k < 2 else 'tall') for k in range(round((h-4.6)/3.7))],mat,'stone',False)
        for k in range(1,n,3): c = k*L/n; box(c-.8,c+.8,1,3.4,h+1,h+3.1,'plaster','bd'); box(c-.5,c+.5,.95,1,h+1.5,h+2.8,'glass','b'); prism([(c-1,h+3.1),(c+1,h+3.1),(c,h+3.8)],.8,3.6,'tile')
    at(0,0)
for b in ((236,64,34,30,19),(236,-94,34,30,20),(186,60,34,34,18),(84,60,36,34,19),(180,-94,38,34,18),(84,-94,36,34,17),(84,-140,40,34,18),(134,-140,50,34,19),(84,-190,40,38,18),(84,104,40,40,18),(-82,-250,40,50,16),(196,-140,50,34,20),(196,104,60,40,17),(134,-190,60,40,17)): block(*b)
# Teatro Real: irregular hexagon, main front on the square
H = [(222,18),(222,-18),(250,-34),(300,-28),(300,28),(250,34)]
TF = [(0,6.6,'arch'),(6.6,14.6,'tall'),(14.6,18.6,'square')]
for k in range(6):
    (x0,y0),(x1,y1) = H[k], H[(k+1)%6]; L = math.hypot(x1-x0,y1-y0); at(x0,y0,math.degrees(math.atan2(y1-y0,x1-x0))); front(L,7 if k == 0 else max(5,int(L/5)),TF,'rose' if k else 'ochre','stone',True)
at(0,0); add([(x,y,19.35) for x,y in H],[tuple(range(6))],'slate'); solid(222,300,-30,30,20); add([(x+(258-x)*.3,y*.7,22) for x,y in H]+[(x+(258-x)*.12,y*.88,19.35) for x,y in H],[(6+k,6+(k+1)%6,(k+1)%6,k) for k in range(6)]+[tuple(range(6))],'tile')
box(262,292,-20,20,19,31,'ochre','d'); box(261,293,-21,21,31,31.8); add([(261,-21,31.8),(293,-21,31.8),(293,21,31.8),(261,21,31.8),(268,0,36),(286,0,36)],[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4)],'slate')
at(222,18,270)                                       # porte-cochere of five arches with a terrace, pediment windows above
for i in range(5): archwall(5.5+i*5,10.5+i*5,0,6.6,3.2,4.0,-5,-4.2,'stone',10); solid(5.5+i*5-.9,5.5+i*5+.9,-5,-4.2,7)
solid(29.6,31.4,-5,-4.2,7); box(5.5,30.5,-5,0,6.6,7.2); box(5,31,-5.4,0,7.2,7.6); balustrade(5.3,30.7,-5,7.6,.6,1.1)
for u in (5.5,30.1): quad((u,-4.2,0),(u,0,0),(u,0,6.6),(u,-4.2,6.6),'stone')
for i in range(5): c = 8+i*5; pediment(c,13.4,2.6,0,i%2); lathe(c-2.5,-.4,7.6,[(.5,0),(.4,.4),(.34,6),(.5,6.6)],10); statue('saint_far' if i%2 else 'queen_far',c,-.3,19.4,1.3)
lathe(30.5,-.4,7.6,[(.5,0),(.4,.4),(.34,6),(.5,6.6)],10)
# Monastery of the Encarnacion: tall granite front, triple arch, pediment; brick convent behind
at(132,92,0); solid(0,20,0,46,18); solid(-22,0,4,46,10); solid(20,42,4,46,10)
for i in range(3): archwall(1+i*6,7+i*6,0,7.4,3.6,4.4,0,.8,'granite',10,False); box(2+i*6,6+i*6,.7,.8,0,7.4,'bronze' if i == 1 else 'iron','b')
for a,b in ((0,1),(19,20)): box(a,b,0,.8,0,7.4,'granite','bd')
quad((0,0,7.4),(20,0,7.4),(20,0,20),(0,0,20),'granite')
for u in (0,5.9,12.7,18.6): box(u,u+1.4,-.3,0,0,19.2,'granite','bd'); box(u-.15,u+1.55,-.45,0,19.2,20,'granite','b')
box(7.4,12.6,-.12,0,8.6,13.2,'stone','b'); box(7,13,-.35,0,13.2,13.7,'stone','b'); window(10,14.6,2.2,3.4,0)
for s_,u in (('queen',8.7),('saint',11.3)): statue(s_,u,-.35,8.7,1.9,30 if u < 10 else -30)                # Annunciation relief
for c in (3.7,16.3): window(c,9.0,1.6,2.6,0); prism([(c-1.1,17.6),(c-1.1,15.4),(c,14.4),(c+1.1,15.4),(c+1.1,17.6)],-.25,0)
box(-.5,20.5,-.7,.5,20,20.9,'granite'); prism([(-.7,20.9),(20.7,20.9),(10,26.2)],-.6,.5,'granite'); prism([(1.2,21.4),(18.8,21.4),(10,25.6)],-.62,-.5,'stone'); prism([(10+1.1*math.cos(t),23+1.1*math.sin(t)) for t in [2*math.pi*k/16 for k in range(16)]],-.8,-.6,'slate')
for u,z in ((-.2,20.9),(20.2,20.9),(10,26.2)): lathe(u,0,z,[(.45,0),(.45,.6),(.2,.8),(.5,1.4),(.1,1.9)],8,'granite')
box(9.92,10.08,-.08,.08,28,30.4,'iron'); box(9.4,10.6,-.08,.08,29.4,29.55,'iron')
prism([(0,20),(20,20),(10,25.6)],.5,46,'tile'); quad((0,46,0),(0,.8,0),(0,.8,20),(0,46,20),'brick'); quad((20,.8,0),(20,46,0),(20,46,20),(20,.8,20),'brick')
for x0 in (110,152): at(x0,96,0); front(22,5,[(0,4.6,'square'),(4.6,10,'balcony')],'brick','granite',False); at(x0,96); add([(-.4,-.4,10.7),(22.4,-.4,10.7),(22.4,42,10.7),(-.4,42,10.7),(4,20,15),(18,20,15)],[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4)],'tile')
at(110,138,270); quad((0,0,0),(42,0,0),(42,0,10),(0,0,10),'brick'); at(174,96,90); quad((0,0,0),(42,0,0),(42,0,10),(0,0,10),'brick'); at(0,0)
fence(112,138,80); fence(146,172,80); solid(112,138,79.7,80.3,1); solid(146,172,79.7,80.3,1)
for x in (112,138,146,172): box(x-.5,x+.5,79.5,80.5,0,4.6,'granite'); lathe(x,80,4.6,[(.35,0),(.5,.5),(.05,1)],8,'granite'); solid(x-.5,x+.5,79.5,80.5,5)
# Monument to Corporal Noval
Y = 62; disk(142,Y,6,.05,'grass'); box(140,144,Y-2,Y+2,0,.5); box(140.6,143.4,Y-1.4,Y+1.4,.5,1.1); prism([(140.9,1.1),(143.1,1.1),(142.8,4.2),(141.2,4.2)],Y-1.1,Y+1.1); box(141,143,Y-1.0,Y+1.0,4.2,4.5); statue('soldier',142,Y,4.5,1.3,0,1); statue('queen',142,Y-1.5,1.1,1.05); box(141.4,142.6,Y-1.16,Y-1.0,1.6,2.6,'bronze'); solid(140,144,Y-2,Y+2,6)
for a in range(6): t = a*1.047; lathe(142+4.6*math.cos(t),Y+4.6*math.sin(t),0,[(.7,0),(.9,.4),(.5,.9),(.05,1)],8,'hedge')
for x in (112,122,162,172): tree(x,60,9)
at(0,0); Y = -72; X0 = 151
for x0, x1 in ((125,144),(158,177)):
    parterre(x0,x1,Y-14,Y+14,.8); [tree(x0+u,Y+v,9+(u*3%4),0,k) for u,v,k in ((4,-9,0),(14,-3,1),(5,8,0))]; [lathe(x0+u,Y+v,0,[(1.2,0),(1.5,.6),(1.1,1.4),(.1,1.8)],8,'hedge') for u,v in ((10,-9),(10,8),(15,9))]
disk(X0,Y,6,.05,'grass'); box(X0-1.6,X0+1.6,Y-1.6,Y+1.6,0,.5); box(X0-1.1,X0+1.1,Y-1.1,Y+1.1,.5,3.0); box(X0-1.3,X0+1.3,Y-1.3,Y+1.3,3.0,3.3); statue('soldier',X0,Y,3.3,1.15,180,1); solid(X0-1.6,X0+1.6,Y-1.6,Y+1.6,6)
for a in range(6): t = a*1.047+.5; lathe(X0+4.6*math.cos(t),Y+4.6*math.sin(t),0,[(.7,0),(.9,.4),(.5,.9),(.05,1)],8,'hedge')
# ground: fine grid near the palace so contact shading reads
def ground(x0,x1,y0,y1,s):
    for i in range(round((x1-x0)/s)):
        for j in range(round((y1-y0)/s)): a,b=x0+i*s,y0+j*s; quad((a,b,0),(a+s,b,0),(a+s,b+s,0),(a,b+s,0),'paving')
ground(-85,95,-181,155,3); ground(95,275,-181,155,6); ground(-85,275,-271,-181,10); ground(-85,275,155,185,10)
# the rest of the city, plain blocks seen only from afar
for a in ((-85,715,-701,-271,43),(-85,715,185,701,43),(275,715,-271,185,40)): ground(*a)
g = random.Random(11)
for x in range(-60,680,62):
    for y in range(-680,680,62):
        if -300 < y+48 and y < 190 and x < 305: continue
        w, d, h = g.uniform(38,48), g.uniform(38,48), g.choice([14,17,17,20,20,23]); at(x,y); mat = g.choice(['plaster','ochre','rose','cream','cream','brick']); box(0,w,0,d,0,h,mat,'dt'); box(-.5,w+.5,-.5,d+.5,h,h+.6,skip='d')
        add([(-.4,-.4,h+.6),(w+.4,-.4,h+.6),(w+.4,d+.4,h+.6),(-.4,d+.4,h+.6),(12,12,h+4.6),(w-12,12,h+4.6),(w-12,d-12,h+4.6),(12,d-12,h+4.6)],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],'tile')
        for ox,oy,rot,L in ((x,y,0,w),(x+w,y,90,d),(x+w,y+d,180,w),(x,y+d,270,d)):
            at(ox,oy,rot); n = int(L/4.6)
            for k in range(n):
                for z in range(int((h-2)/3.6)): u = (k+.5)*L/n; quad((u-.7,-.05,1.6+z*3.6),(u+.7,-.05,1.6+z*3.6),(u+.7,-.05,3.9+z*3.6),(u-.7,-.05,3.9+z*3.6),'glass')
at(0,0)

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
groups = {}
for i, f in enumerate(F):
    x, y = sum(V[k][0] for k in f)/len(f), sum(V[k][1] for k in f)/len(f); groups.setdefault((M[i], int((x+330)//88), int((y+290)//88)), []).append(i)
for (mi, gx, gy), ids in sorted(groups.items()):
    name = MI[mi]
    used = sorted({v for i in ids for v in F[i]}); mp = {v:k for k,v in enumerate(used)}
    me = bpy.data.meshes.new(name); me.from_pydata([V[i] for i in used],[],[[mp[v] for v in F[i]] for i in ids])
    me.polygons.foreach_set('use_smooth',[S[i] for i in ids])
    col = me.color_attributes.new('ao','BYTE_COLOR','CORNER'); vals = np.concatenate([AO[starts[i]:starts[i+1]] for i in ids])
    rgba = np.ones((len(vals),4),np.float32); rgba[:,:3] = np.clip(np.round((.22+.78*vals)*24)/24,.05,1)[:,None]; col.data.foreach_set('color',rgba.ravel()); me.color_attributes.active_color = col
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name); mat.use_nodes = True; bs = mat.node_tree.nodes.get('Principled BSDF'); c,ro,mt = MATS[name]
    bs.inputs['Base Color'].default_value = (*c,1); bs.inputs['Roughness'].default_value = ro; bs.inputs['Metallic'].default_value = mt
    me.materials.append(mat); ob = bpy.data.objects.new(f'{name}.{gx}.{gy}',me); bpy.context.scene.collection.objects.link(ob); tot += sum(len(F[i])-2 for i in ids)
def light(name):
    """The light copies of a carving with their occlusion, kept in the temp folder like the carving itself."""
    import hashlib, tempfile
    path = os.path.join(tempfile.gettempdir(),'light-%s-%s.npz' % (name,hashlib.md5(open(sculpt.__file__,'rb').read()).hexdigest()[:10]))
    if os.path.exists(path): return name, dict(np.load(path))
    v, f, _ = sculpt.load(name); near = sculpt.WORKS[name][2]; bvh = BVHTree.FromPolygons(v.tolist(), f.tolist()); reach = .09*float(v[:,2].max()); out = {}
    for suffix, count in (('',near),('_far',900)):
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],f.tolist()); ob = bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        d = ob.modifiers.new('d','DECIMATE'); d.ratio = count/len(f); bpy.ops.object.modifier_apply(modifier='d'); me = ob.data; me.validate(); co, tri, k_ = [], [list(p.vertices) for p in me.polygons], []
        for vert in me.vertices:       # occlusion against the full-resolution carving, so folds stay crisp
            n = vert.normal; q = Vector((0,0,1)).rotation_difference(n); o = vert.co+n*.012*reach*4; k = sum(1 if (h := bvh.ray_cast(o,q@d_,reach*3)[3]) is None else min(1,h/reach/3)*.7 for d_ in HEMI)/N; co.append(tuple(vert.co)); k_.append(round((.15+.85*k**1.25)*32)/32)
        out['v'+suffix], out['f'+suffix], out['k'+suffix] = np.array(co,np.float32), np.array(tri,np.int32), np.array(k_,np.float32); bpy.data.objects.remove(ob)
    np.savez(path,**out); return name, out
with get_context('fork').Pool(4) as pool: works = pool.map(light, sculpt.WORKS, chunksize=1)
for name, w in works:
    for suffix in ('','_far'):
        if not any(st[0] == name+suffix for st in statues): continue
        me = bpy.data.meshes.new(name); me.from_pydata(w['v'+suffix].tolist(),[],w['f'+suffix].tolist()); ob = bpy.data.objects.new(name+suffix,me); bpy.context.scene.collection.objects.link(ob); me.shade_smooth()
        col = me.color_attributes.new('ao','BYTE_COLOR','POINT'); k = w['k'+suffix]; col.data.foreach_set('color',np.stack([k,k,k,np.ones_like(k)],1).ravel())
        me.color_attributes.active_color = col; mat = bpy.data.materials.get('carved') or bpy.data.materials.new('carved'); me.materials.append(mat); tot += len(me.polygons)*sum(st[0] == name+suffix for st in statues)
print('tris',tot)
bpy.ops.export_scene.gltf(filepath=sys.argv[1] if len(sys.argv) > 1 else HERE+'/palace.glb',export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_texcoords=False,export_animations=False)
json.dump({'boxes':solids,'posts':posts,'statues':statues,'trees':trees},open(HERE+'/scene.json','w'),separators=(',',':'))
