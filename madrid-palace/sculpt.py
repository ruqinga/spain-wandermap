"""Sculpted figures as signed distance fields, meshed with marching cubes.
Free interpretations in the manner of each work, not scans."""
import numpy as np
from skimage.measure import marching_cubes

def V(*p): return np.array(p, np.float32)
def ln(p): return np.sqrt((p*p).sum(-1))
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def cap(p, a, b, r0, r1=None):
    a, b = V(*a), V(*b); r1 = r0 if r1 is None else r1; ba = b-a
    h = np.clip(((p-a)@ba)/(ba@ba), 0, 1); return ln(p-a-h[..., None]*ba)-(r0+(r1-r0)*h)
def ell(p, c, r, ry=0, rx=0, rz=0):
    q = rot(p-V(*c), rx, ry, rz)/V(*r); k = ln(q); return (k-1)*min(r)*np.where(k > 1, 1, .9)
def rot(p, rx=0, ry=0, rz=0):
    for a, (i, j) in ((rz,(0,1)), (ry,(2,0)), (rx,(1,2))):
        if a: c, s = np.cos(a), np.sin(a); q = p.copy(); q[..., i] = c*p[..., i]+s*p[..., j]; q[..., j] = -s*p[..., i]+c*p[..., j]; p = q
    return p
def rbox(p, c, r, e=.02, rx=0, ry=0, rz=0):
    q = np.abs(rot(p-V(*c), rx, ry, rz))-V(*r)+e; return ln(np.maximum(q, 0))+np.minimum(q.max(-1), 0)-e
def chain(p, pts, k=.03):
    d = None
    for (a, r0), (b, r1) in zip(pts, pts[1:]):
        e = cap(p, a, b, r0, r1); d = e if d is None else smin(d, e, k)
    return d
def noise(p, f, seed=0):
    o = np.random.RandomState(seed).uniform(0, 6.28, (5, 3)); s = 0
    for i, q in enumerate(o): s = s+np.sin(p[..., 0]*f*(1+.31*i)+q[0]+1.7*np.sin(p[..., 2]*f*.6+q[1]))*np.sin(p[..., 1]*f*(1.2-.1*i)+q[2])*np.cos(p[..., 2]*f*(.8+.13*i)+q[1])
    return s/3
def mesh(f, lo, hi, step):
    """Marching cubes on a narrow band: blocks far from the surface are filled with their sign only."""
    step *= DETAIL; B = 8; n = [int((b-a)/step/B)+1 for a, b in zip(lo, hi)]; lo = np.array(lo, np.float32)
    ids = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); mid = lo+(ids+.5)*B*step
    d = f(mid.astype(np.float32)); near = np.abs(d) < B*step*1.25+.03
    vol = np.repeat(np.repeat(np.repeat(np.sign(d).reshape(n).astype(np.float32), B, 0), B, 1), B, 2)
    cell = np.stack(np.meshgrid(*[np.arange(B)]*3, indexing='ij'), -1); live = ids[near]
    for k in range(0, len(live), 256):
        b = live[k:k+256]; g = b[:, None, None, None]*B+cell[None]; q = f((lo+g*step).astype(np.float32)); vol[g[..., 0], g[..., 1], g[..., 2]] = q
    vol[[0,-1]] = vol[:, [0,-1]] = vol[:, :, [0,-1]] = 1
    v, t, _, _ = marching_cubes(vol, 0, spacing=(step,)*3); v = v+lo; a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    return v, t if (a*np.cross(b, c)).sum() > 0 else t[:, ::-1]      # outward winding
DETAIL = 1.0
def locks(u, v, f, amp):
    """Strands of hair: broad curls carrying finer grooves. u runs across the strands, v along them."""
    w = u*f+2.2*np.sin(v*f*.33)+1.1*np.sin(v*f*.71+u*f*.3); return amp*(np.abs(np.sin(w/2))**.8-.6)+amp*.25*np.sin(w*3.1+np.sin(v*f*.9)*2)
def beads(p, a, b, n, r):
    a, b = V(*a), V(*b); ba = b-a; h = np.clip(((p-a)@ba)/(ba@ba), 0, 1); h = np.round(h*n)/n; return ln(p-a-h[..., None]*ba)-r
def ring(q, r, z, tube): return np.hypot(np.hypot(q[..., 0], q[..., 1])-r, q[..., 2]-z)-tube

# All people stand on z=0, face -y, and are about 2 m tall including headgear.
SKIP = False       # heads are carved on their own finer grid and set on the neck
def with_head(body, hd, c, s):
    global SKIP
    SKIP = True; v, f = body(); SKIP = False; c = np.array(c); a, b = mesh(hd, tuple(c-V(.19,.19,.26)*s), tuple(c+V(.19,.19,.26)*s), .0027*s); return np.concatenate([v, a]), np.concatenate([f, b+len(v)]), len(f)
def head(p, c, beard=1, hair=1, crown=None, tilt=0, turn=0):
    if SKIP: return np.full(p.shape[:-1], 9., np.float32)
    q = rot(p-V(*c), tilt, 0, turn); x, y, z = q[..., 0], q[..., 1], q[..., 2]; m = q.copy(); m[..., 0] = np.abs(x)
    d = smin(ell(q, (0,.014,.04), (.081,.101,.105)), ell(q, (0,-.024,-.045), (.06,.066,.085)), .045)
    d = smin(d, ell(m, (.05,-.05,.0), (.026,.034,.022)), .022)                                     # cheekbones
    d = smin(d, ell(q, (0,-.076,-.106), (.026,.022,.02)), .022)                                    # chin
    d = smax(d, -ell(m, (.034,-.103,.03), (.023,.018,.0145)), .012)                                # eye sockets
    d = smin(d, cap(m, (.012,-.092,.056), (.056,-.072,.054), .010, .007), .012)                    # brows
    n = smin(cap(q, (0,-.092,.045), (0,-.117,.0), .0085, .0105), ell(m, (.0115,-.105,-.004), (.0095,.0115,.008)), .007); d = smin(d, n, .009)
    d = smax(d, -ell(m, (.0085,-.113,-.0105), (.0045,.006,.004)), .003)
    ball = ell(m, (.034,-.077,.029), (.0185,.0185,.0165)); d = np.minimum(d, ball); d = smax(d, -ell(m, (.033,-.0965,.0285), (.0068,.0055,.0068)), .002)
    lid = np.maximum(ell(m, (.034,-.0775,.0295), (.0235,.0232,.0215)), -(np.abs(z-.0285)-.0102+.10*(m[..., 0]-.034)**2/.02)); d = smin(d, lid, .004)
    d = smax(d, -cap(m, (0,-.098,-.05), (.029,-.081,-.047), .0024), .005); d = smin(d, cap(m, (.004,-.0925,-.0435), (.027,-.078,-.047), .0048,.002), .009); d = smin(d, cap(m, (0,-.0905,-.0585), (.023,-.080,-.053), .0062,.0025), .010)
    e = ell(m, (.085,.014,.012), (.011,.021,.032)); e = smax(e, -ell(m, (.094,.009,.014), (.007,.012,.02)), .004); d = smin(d, e, .006)
    if beard:
        b = smin(ell(q, (0,-.058,-.112), (.063,.05,.078)), ell(q, (0,-.066,-.175), (.034,.03,.045)), .04); b = smin(b, ell(m, (.058,-.018,-.05), (.022,.04,.06)), .03)
        b = smax(b, -ell(q, (0,-.104,-.047), (.024,.018,.013)), .008); b = b+locks(x, z+y*.4, 170, .0075); d = smin(d, b, .008)
        t = smin(cap(m, (.004,-.108,-.034), (.036,-.093,-.044), .0095, .008), cap(m, (.036,-.093,-.044), (.058,-.076,-.066), .008, .003), .008)+locks(z, m[..., 0], 330, .0022); d = smin(d, t, .004)
    if hair:
        h = smin(ell(q, (0,.036,.052), (.102,.1,.11)), ell(q, (0,.066,-.07), (.112,.068,.125)), .05); h = smin(h, ell(m, (.092,.012,-.05), (.03,.04,.085)), .035)
        face = smax(-(y+.052-.55*np.maximum(np.abs(x)-.05, 0)*0), z-.092, .02); h = smax(h, face*1.0, .014) if False else smax(h, -(y+.05+.45*np.maximum(z-.07, 0)), .014)
        a = np.arctan2(x, -(y-.03)); h = h+locks(a*.1, z, 150, .0085); d = smin(d, h, .006)
    if crown == 'laurel':
        a = np.arctan2(x, -(y-.012)); k = .16; t = a-k*np.round(a/k); r = np.hypot(x, y-.012); leaf = np.sqrt((t*.105/.012)**2+((z-.082-.05*np.cos(a)*-.5-.012*np.cos(np.round(a/k)*np.pi))/.021)**2+((r-.109)/.011)**2)-1; d = np.minimum(d, leaf*.009)
    elif crown == 'mitre': d = np.minimum(d, np.maximum(ell(q, (0,.02,.1), (.11,.085,.26)), .08-z))
    elif crown:
        r = np.hypot(x, y-.016); a = np.arctan2(y-.016, x); flare = .108+.16*np.maximum(z-.09, 0); k = np.pi/4; t = (a-k*np.round(a/k))*r
        d = np.minimum(d, np.maximum(np.abs(r-flare)-.0065, np.maximum(z-(.142+.006*np.cos(a*16)), .082-z)))
        for zz, tb in ((.086,.0085),(.118,.006)): d = np.minimum(d, np.hypot(r-.112-(zz-.086)*.16, z-zz)-tb)
        g = lambda dt, dz, s_: np.sqrt((t-dt)**2+(r-flare)**2*1.6+(z-dz)**2)-s_
        fl = np.minimum(np.minimum(g(0,.172,.0135), g(0,.196,.009)), np.minimum(g(.0165,.163,.0095), g(-.0165,.163,.0095))); fl = smin(fl, g(0,.15,.011), .006); d = np.minimum(d, fl)
        t2 = (a-k/2-k*np.round((a-k/2)/k))*r; d = np.minimum(d, np.sqrt(t2**2+(r-flare)**2+(z-.154)**2)-.0085); d = np.minimum(d, np.sqrt((t/1.4)**2+((r-.117))**2+((z-.102)/.9)**2)-.0085)       # pearls and stones
    return d
def hand(p, c, s=1, turn=0):
    """A fist closed round a vertical rod through c; the wrist comes from outside."""
    q = rot(p-V(*c), 0, 0, turn)*V(s,1,1); d = ell(q, (.022,.026,-.002), (.030,.034,.046)); d = smin(d, ell(q, (.036,.03,-.004), (.02,.026,.036)), .02)
    for j, (z, r) in enumerate(((.033,.0112),(.0115,.0120),(-.0105,.0115),(-.031,.0098))):
        arc = [(.030*np.cos(t), -.030*np.sin(t), z-.002*k) for k, t in enumerate((-.25,.75,1.75,2.7,3.5))]
        f = None
        for a, b in zip(arc, arc[1:]): e = cap(q, a, b, r, r*.93); f = e if f is None else smin(f, e, .003)
        f = np.minimum(f, ln(q-V(*arc[1]))-r*1.1); d = smin(d, f, .005)
    th = smin(cap(q, (.03,.012,.03), (.005,-.03,.046), .0135,.012), cap(q, (.005,-.03,.046), (-.022,-.034,.04), .012,.0095), .004); return smin(d, th, .006)
def ridge(u, k=.035): return (np.sqrt(np.sin(u)**2+k)-.63)*1.05     # rounded folds with narrow valleys
def cloth(p, cx, cy, prof, n, amp, sq=.75, seed=0, lean=0, hem=True):
    """Hanging cloth: an elliptical column with branching folds deepening towards the hem."""
    z = p[..., 2]; x = p[..., 0]-cx-lean*z; y = (p[..., 1]-cy)/sq; a = np.arctan2(y, x); r = np.hypot(x, y)
    zs, rs = zip(*prof); R = np.interp(z, zs, rs); g = np.clip((zs[-1]-z)/(zs[-1]-zs[0]), 0, 1)
    w = a*n+1.3*np.sin(z*3.1+seed)+.9*np.sin(a*3+seed*2); fold = ridge(w/2)*amp*(.25+g)
    fold = fold+amp*.22*np.sin(w*2+z*9+seed)*np.clip(1.3-g, 0, 1)+amp*.10*np.sin(w*4.3+3*np.sin(z*7))*(.3+g)
    d = (r-R-fold)*.6
    if hem: e = z-zs[0]; d = d-.006*(np.abs(e-.032) < .011)-.0045*(np.abs(e-.058) < .004)
    return np.maximum(d, np.maximum(zs[0]-z, z-zs[-1]))

def king(seed=0, robe=False, pose=0, crown=True, beard=1, prop='sceptre', roman=False):
    flip = -1 if seed % 2 else 1
    def f(p):
        full = p*V(flip, 1, 1); p = full*V(1, 1, 1/1.07); x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = p.copy(); m[..., 0] = np.abs(x)
        d = np.maximum(ln(p[..., :2]*V(1, 1.05))-.37, np.abs(z-.03)-.03)+.004*noise(p, 14, 3)                     # rough plinth
        if robe:
            d = smin(d, cloth(p, 0, .01, [(.05,.30),(.5,.25),(.95,.205),(1.12,.18)], 13, .06, .8, seed), .015)
            for s in (-1, 1): d = smin(d, smin(ell(p, (s*.1,-.265,.085), (.045,.075,.03)), ell(p, (s*.1,-.2,.1), (.045,.07,.045)), .02), .012)
        else:
            for s, k, ft in ((-1,(-.115,-.045,.52),(-.115,.0,.11)), (1,(.135,-.10,.54),(.17,-.07,.11))):          # contrapposto
                calf = (k[0]*.5+ft[0]*.5, k[1]*.5+ft[1]*.5+.032, .37); leg = chain(p, [((s*.095,.0,.98),.112),((k[0]*.98,k[1]+.01,.62),.074),(k,.066),(calf,.064),((ft[0],ft[1]+.012,.19),.043),(ft,.044)], .03)
                leg = smin(leg, ell(p, (k[0],k[1]-.052,k[2]), (.036,.024,.042)), .02)
                b = p-V(k[0]*.55+ft[0]*.45,k[1]*.55+ft[1]*.45,.41); cuff = np.abs(ln(b*V(1,1,0))-.079)-.008; cuff = np.maximum(cuff, np.abs(b[..., 2]-.012*np.sin(np.arctan2(b[..., 1], b[..., 0])*7))-.03); leg = np.minimum(leg, cuff)
                foot = chain(p, [((ft[0],ft[1]+.045,.092),.038),((ft[0]*1.06,ft[1]-.06,.098),.041),((ft[0]*1.14,ft[1]-.15,.084),.034)], .02); sole = np.maximum(foot-.007, z-.072); d = smin(d, np.minimum(smin(leg, foot, .02), sole), .008)
                for h in range(5): zz = .15+h*.045; t = h/5; cx, cy = ft[0]*(1-t)+k[0]*t, ft[1]*(1-t)+k[1]*t; d = smin(d, cap(p, (cx-.028,cy-.046,zz), (cx+.028,cy-.046,zz+.022), .0055), .003)          # laces
            # skirt of leather strips over a tunic
            d = np.minimum(d, cloth(p, 0, 0, [(.56,.235),(.85,.2),(1.1,.16)], 17, .042, .8, seed)); a = np.arctan2(y/.8, x); r = np.hypot(x, y/.8); n = 18; k = 2*np.pi/n; t = (a-k*np.round(a/k))*r; R = .262-.115*(z-.68)/.4
            strip = np.maximum(np.maximum(np.abs(r-R)-.0085, np.abs(t)-.036), np.maximum(.69-.016*np.cos(np.clip(t/.036,-1,1)*1.57)-z, z-1.06)); strip = np.minimum(strip, np.maximum(np.sqrt(t**2+(r-R-.007)**2+(z-.725)**2)-.017, -1)); strip = np.minimum(strip, np.maximum(np.abs(np.abs(t)-.029)-.003, np.maximum(np.abs(r-R-.0085)-.004, np.maximum(.7-z, z-1.05)))); d = np.minimum(d, strip*.85)
        t = smin(ell(p, (0,.0,1.31), (.172,.122,.215)), ell(p, (0,.0,1.07), (.146,.108,.14)), .07); t = smin(t, cap(p, (-.165,.01,1.44), (.165,.01,1.44), .072), .06)
        if robe: t = t+ridge(x*24+1.6*np.sin(z*5+seed)+z*3*np.sign(x+.02))*.011+.0025*np.sin(x*70+z*22)
        else:                                                                                                       # modelled cuirass
            t = smin(t, ell(m, (.068,-.075,1.36), (.078,.052,.062)), .025); t = smin(t, cap(m, (.0,-.104,1.27), (0,-.1,1.12), .0,.0)+.0, .001) if False else t
            for zz in (1.255,1.195,1.14): t = smin(t, ell(m, (.036,-.092,zz), (.034,.022,.030)), .028)
            t = smax(t, -cap(p, (0,-.128,1.40), (0,-.122,1.12), .006), .008)
            s1 = np.maximum(np.abs(t)-.007, np.abs(np.hypot(x, z-1.52)-.135)-.012); t = np.minimum(t, s1); q = p-V(0,-.128,1.335); a = np.arctan2(q[..., 2], q[..., 0]); r = np.hypot(q[..., 0], q[..., 2])            # sun face on the breast
            t = np.minimum(t, np.maximum(r-(.031+.012*np.abs(np.cos(a*6))), np.abs(q[..., 1])-.012)); t = smin(t, ell(q, (0,-.008,0), (.02,.012,.022)), .004)
        d = smin(d, t, .012)
        r = ln(p[..., :2]*V(1,1.28)); d = np.minimum(d, np.maximum(np.abs(r-.16)-.0125, np.abs(z-1.08)-.026)); d = np.minimum(d, np.hypot(np.abs(z-1.08)-.026, r-.171)-.0055)                                  # belt with rims
        a = np.arctan2(y*1.28, x); k = 2*np.pi/22; t2 = (a-k*np.round(a/k))*r; d = np.minimum(d, np.sqrt(t2**2+(z-1.08)**2+(r-.17)**2)-.0115); d = np.minimum(d, np.maximum(ell(p, (0,-.14,1.08), (.04,.02,.036)), -ell(p, (0,-.158,1.08), (.02,.012,.018))))
        d = smin(d, chain(p, [((0,.012,1.44),.066),((0,.0,1.55),.054),((0,-.004,1.62),.054)], .02), .02); d = smin(d, cap(m, (.045,-.03,1.60), (.012,-.062,1.475), .011,.009), .012)
        # mantle: thin shell behind the shoulders with deep folds and an embroidered border
        w = np.clip((1.5-z)/1.42, 0, 1); cx = x-.05*w; r = np.hypot(cx, y/.85); a = np.arctan2(y, cx)
        def sheet(a): u = a*6.5+1.3*np.sin(z*2.6+seed)+seed; return .195+.17*w**.8+ridge(u)*(.018+.075*w)+.011*np.sin(u*2.1+z*8)*(.4+w)+.004*np.sin(u*4.7+z*13)
        R = sheet(a); steep = np.sqrt(1+((sheet(a+.01)-R)/(.01*np.maximum(r, .1)))**2); off = np.abs(r-R)*.9/steep; edge = y+.035+.045*np.sin(z*4+seed)+.012*np.sin(z*17)
        c = smax(smax(np.maximum(off-.0145, z-1.5), .065-z, .012), -edge, .012); d = smin(d, c, .012)
        d = np.minimum(d, np.maximum(smax(off-.0195, np.abs(edge-.036)-.017, .006), np.maximum(.075-z, z-1.45)))
        # ermine collar with tails, or a cloak pinned at the shoulder
        if roman: d = smin(d, chain(p, [((-.2,-.02,1.47),.05),((-.05,-.115,1.40),.045),((.12,-.115,1.27),.04),((.2,-.02,1.14),.045)], .05)+.012*np.sin((x+z)*75+4*np.sin(x*9)), .015); d = np.minimum(d, np.maximum(ln((p-V(-.165,-.085,1.475))*V(1,.6,1))-.034, -ln(p-V(-.165,-.125,1.475))+.018))
        else:
            q = p-V(0,.004,1.5); r = np.hypot(q[..., 0], q[..., 1]*1.12); a = np.arctan2(q[..., 1], q[..., 0]); sl = -.62*(r-.075); co = np.maximum(np.abs(q[..., 2]-sl+.005)-.017, np.maximum(.06-r, r-(.196+.006*np.sin(a*26))))+.0022*noise(p, 60, 5)
            co = smax(co, -np.maximum(np.abs(x)-.022*np.clip((1.5-z)/.1,0,1), y+.0), .008); d = smin(d, co, .006); k = np.pi/9
            for rr, o in ((.105,0),(.15,k/2)): aa = a-o; tt = (aa-k*np.round(aa/k))*rr; d = smin(d, np.sqrt((tt/.006)**2+((r-rr)/.016)**2+((q[..., 2]+.62*(r-.075)-.013)/.008)**2)*.006-.006, .002)
            if not robe or crown: d = np.minimum(d, chain(p, [((-.135,-.085,1.44),.010),((-.07,-.135,1.37),.010),((0,-.152,1.335),.010)], .002)+.0035*np.sin((x+z)*230)) ; d = np.minimum(d, chain(p, [((.135,-.085,1.44),.010),((.07,-.135,1.37),.010),((0,-.152,1.335),.010)], .002)+.0035*np.sin((x-z)*230))
        poses = [((.3,-.03,1.2),(.33,-.25,1.24),(-.32,.0,1.2),(-.2,-.15,1.06)), ((.33,.02,1.21),(.22,-.17,1.07),(-.29,-.06,1.2),(-.15,-.25,1.31)), ((.3,-.08,1.22),(.36,-.25,1.40),(-.3,.02,1.18),(-.34,-.1,.95))][pose % 3]
        for s, e, h in ((1,poses[0],poses[1]), (-1,poses[2],poses[3])):
            e, h = V(*e), V(*h); fa = e+(h-e)*.38; wr = e+(h-e)*.84+V(s*.012,.012,0); arm = chain(p, [((s*.212,.01,1.43),.074),(tuple((V(s*.212,.01,1.43)+e)/2+V(0,-.008,0)),.062),(tuple(e),.05),(tuple(fa),.052),(tuple(wr),.032)], .02)
            if robe: ax = (p-e)@((h-e)/np.linalg.norm(h-e)); sl = cap(p, tuple(e), tuple(e+(h-e)*.72), .066,.1)+(np.abs(np.sin(ax*48+x*20))**.7-.5)*.016; arm = smin(arm, smax(sl, -cap(p, tuple(e+(h-e)*.5), tuple(e+(h-e)*.9), .045,.088), .008), .012); arm = arm+.004*np.sin((z*.8+y)*70)
            else:
                g_ = (p-e)@((h-e)/np.linalg.norm(h-e)); br = np.maximum(cap(p, tuple(e), tuple(h), .062,.05), np.maximum(.05-g_, g_-.17)); arm = np.minimum(arm, br-.004*(np.abs(g_-.06) < .009)-.004*(np.abs(g_-.16) < .009))
                for i in range(3): o = V(s*(.215+i*.014),.008,1.468-i*.038); pa = np.maximum(np.abs(ell(p, tuple(o), (.086,.092,.072)))-.0065, o[2]-.012-z); arm = np.minimum(arm, pa)                       # layered pauldrons
            d = smin(d, arm, .01); d = smin(d, hand(p, tuple(h), s, 0), .006)
        g, o = poses[1], poses[3]
        if prop == 'sceptre':
            d = np.minimum(d, cap(p, (g[0],g[1],g[2]-.42), (g[0],g[1],g[2]+.33), .0115)); [d := np.minimum(d, ell(p, (g[0],g[1],g[2]+a), (b,b,b*.7))) for a, b in ((-.42,.02),(-.1,.017),(.12,.019),(.29,.02),(.33,.028))]
            for i in range(3): t = i*2.094; d = smin(d, chain(p, [((g[0],g[1],g[2]+.33),.012),((g[0]+.03*np.cos(t),g[1]+.03*np.sin(t),g[2]+.37),.009),((g[0]+.012*np.cos(t),g[1]+.012*np.sin(t),g[2]+.42),.006)], .004), .004)
            d = np.minimum(d, ell(p, (g[0],g[1],g[2]+.4), (.015,.015,.034)))
        if prop == 'sword':
            q = p-V(g[0],g[1],0); bl = np.maximum(np.abs(q[..., 0])/.026+np.abs(q[..., 1])/.0085-1, np.maximum(.065-z, z-(g[2]-.045)))*.0075; d = np.minimum(d, bl); d = np.minimum(d, cap(p, (g[0],g[1],g[2]-.05), (g[0],g[1],g[2]+.09), .0125)+.0016*np.sin(z*330)); d = np.minimum(d, chain(p, [((g[0]-.1,g[1],g[2]-.07),.013),((g[0]-.03,g[1],g[2]-.052),.010),((g[0]+.03,g[1],g[2]-.052),.010),((g[0]+.1,g[1],g[2]-.07),.013)], .004)); d = np.minimum(d, ell(p, (g[0],g[1],g[2]+.108), (.024,.018,.024)))
        if prop == 'shield':
            q = p-V(o[0]-.05,o[1]-.07,.72); w_ = .2*np.sqrt(np.clip((q[..., 2]+.37)/.37, 0, 1)); fy = q[..., 1]+1.1*q[..., 0]**2; sh = np.maximum(np.maximum(np.abs(fy)-.014, np.abs(q[..., 0])-w_), np.abs(q[..., 2])-.35); d = np.minimum(d, sh*.8)
            rim = np.maximum(np.maximum(np.abs(fy)-.024, np.abs(q[..., 0])-w_), np.abs(q[..., 2])-.35); rim = np.maximum(rim, -np.maximum(np.abs(q[..., 0])-w_+.024, np.abs(q[..., 2]+.0)-.326)); d = np.minimum(d, rim*.8)
            fr = lambda c: np.stack([q[..., 0]-c[0], fy+.016, q[..., 2]-c[1]], -1); d = np.minimum(d, np.maximum(np.minimum(np.abs(q[..., 0]), np.abs(q[..., 2]-.03))-.006, np.maximum(np.abs(fy)-.021, np.maximum(np.abs(q[..., 0])-w_, np.abs(q[..., 2])-.35)))*.8)
            for c_ in ((-.095,.185),(.085,-.115)):                                                                 # castle
                k = fr(c_); xx, zz = np.abs(k[..., 0]), k[..., 2]; e = np.minimum(np.maximum(xx-.056, np.abs(zz+.025)-.045), np.maximum(xx-.018, np.abs(zz-.04)-.045)); e = np.minimum(e, np.maximum(np.abs(xx-.042)-.0155, np.abs(zz-.03)-.036)); e = np.maximum(e, -np.maximum(xx-.012, np.abs(zz+.045)-.026)); e = np.maximum(e, -np.maximum(np.abs(np.abs(xx-.042)-.0)-.004, np.abs(zz-.062)-.008)); e = np.minimum(e, np.maximum(xx-.066, np.abs(zz+.072)-.007)); d = np.minimum(d, np.maximum(e, np.abs(k[..., 1])-.014)*.8)
            for c_ in ((.095,.185),(-.08,-.115)):                                                                  # rampant lion
                k = fr(c_); e = chain(k, [((.012,0,-.045),.017),((.004,0,.0),.016),((-.012,0,.038),.021)], .012)
                for l_ in ([((-.018,0,.06),.018),((-.036,0,.055),.010)], [((-.012,0,.03),.010),((-.04,0,.03),.008),((-.052,0,.044),.007)], [((-.004,0,.012),.010),((-.036,0,.0),.008),((-.05,0,.01),.007)], [((.01,0,-.045),.013),((-.014,0,-.058),.009),((-.022,0,-.082),.008)], [((.02,0,-.048),.012),((.03,0,-.07),.008),((.018,0,-.086),.008)], [((.024,0,-.036),.006),((.05,0,-.02),.0055),((.044,0,.02),.0055),((.058,0,.045),.009)]): e = smin(e, chain(k, l_, .004), .006)
                d = np.minimum(d, e)
        if prop == 'book': q = rot(p-V(o[0]+.03,o[1]-.045,o[2]+.055), .35, .1, 0); d = np.minimum(d, np.maximum(np.maximum(np.abs(q[..., 0])-.08, np.abs(q[..., 2])-.108), np.abs(q[..., 1])-.027+.008*((np.abs(q[..., 1]) < .019)&((q[..., 0] > .073)|(np.abs(q[..., 2]) > .101))))); d = np.minimum(d, np.maximum(np.abs(np.maximum(np.abs(q[..., 0])/.08, np.abs(q[..., 2])/.108)-.8)*.08-.004, np.abs(q[..., 1])-.031)); d = np.minimum(d, chain(p, [((g[0],g[1]-.02,g[2]-.05),.004),((g[0]+.01,g[1],g[2]+.05),.006),((g[0]+.06,g[1]+.02,g[2]+.25),.016),((g[0]+.1,g[1]+.03,g[2]+.33),.004)], .01))
        if prop == 'staff':
            d = np.minimum(d, cap(p, (g[0],g[1],.06), (g[0],g[1],1.72), .0145)); d = np.minimum(d, ell(p, (g[0],g[1],1.72), (.028,.028,.032))); q = p-V(g[0],g[1],1.83); xx, zz = np.abs(q[..., 0]), np.abs(q[..., 2]); d = np.minimum(d, np.maximum(np.minimum(np.maximum(xx-.014-.12*np.maximum(zz-.05,0), zz-.095), np.maximum(zz-.014-.12*np.maximum(xx-.05,0), xx-.075)), np.abs(q[..., 1])-.012))
        d = np.minimum(d, head((full-V(0,-.018,1.825))/.9, (0,0,0), beard, 1, 'laurel' if roman else crown, .04, [.25,-.2,.12,.3][seed % 4])*.9)
        return d+.0011*noise(p, 38, seed)+.0006*noise(p, 120, seed+1)
    return with_head(lambda: mesh(f, (-.56,-.5,-.02), (.56,.5,2.1), .0056), lambda p: head((p*V(flip,1,1)-V(0,-.018,1.825))/.9, (0,0,0), beard, 1, 'laurel' if roman else crown, .04, [.25,-.2,.12,.3][seed % 4])*.9, (0,-.018,1.825), .95)

def horseman():
    """After Tacca: a rearing horse resting on hind legs and tail; the rider bareheaded in armour with a baton and flying sash. Faces -y, z=0 at the hooves."""
    def f(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = p.copy(); m[..., 0] = np.abs(x)
        b = smin(ell(p, (0,.62,1.62), (.42,.50,.47), rx=-.5), ell(p, (0,-.18,2.12), (.42,.66,.46), rx=-.62), .22); b = smin(b, ell(p, (0,-.62,2.48), (.38,.40,.47), rx=-.3), .16)
        b = smin(b, ell(m, (.21,.66,1.46), (.25,.40,.52), rx=-.3), .1); b = smin(b, ell(m, (.21,-.66,2.38), (.19,.27,.36), rx=-.45), .08)
        n = chain(p, [((0,-.72,2.62),.36),((0,-.98,3.08),.255),((0,-1.12,3.48),.185),((0,-1.2,3.62),.165)], .12); n = smin(n, ell(p, (0,-.86,2.75), (.25,.32,.5), rx=-.35), .1); b = smin(b, n, .13)
        h = chain(p, [((0,-1.2,3.62),.165),((0,-1.46,3.40),.125),((0,-1.72,3.12),.088)], .07); h = smin(h, ell(m, (.05,-1.33,3.42), (.09,.17,.16), rx=.8), .06); h = smin(h, ell(p, (0,-1.76,3.08), (.082,.085,.08)), .05)
        h = smax(h, -ell(m, (.05,-1.83,3.1), (.022,.025,.03)), .02); h = smin(h, ell(m, (.11,-1.36,3.55), (.032,.042,.03)), .012); h = smax(h, -cap(m, (.0,-1.8,3.0), (.09,-1.68,3.02), .011), .015)
        h = smin(h, ell(m, (.075,-1.27,3.36), (.075,.13,.14)), .03); h = smin(h, chain(m, [((.075,-1.40,3.47),.022),((.07,-1.58,3.27),.018),((.05,-1.70,3.15),.014)], .02), .03)      # jowl and cheekbone
        h = smax(h, -ell(m, (.125,-1.37,3.555), (.034,.036,.026)), .01); h = np.minimum(h, ell(m, (.112,-1.37,3.55), (.030,.030,.026))); h = smin(h, chain(m, [((.12,-1.33,3.59),.010),((.137,-1.37,3.583),.010),((.12,-1.415,3.56),.009)], .01), .008); h = smax(h, -cap(m, (.05,-1.80,3.115), (.075,-1.79,3.10), .018,.012), .012)
        h = smin(h, cap(m, (.07,-1.12,3.72), (.095,-1.13,3.92), .045,.012), .03); b = smin(b, h, .05)
        a = y*2.2+z*1.1; mane = chain(p, [((.05,-1.13,3.78),.07),((.12,-.86,3.45),.13),((.16,-.6,3.05),.14),((.16,-.44,2.75),.08)], .06)+locks(a*.45, x*2+z*.4, 44, .034); b = smin(b, mane, .03); b = smin(b, cap(p, (0,-1.2,3.77), (0,-1.4,3.58), .05,.03)+.012*np.sin(x*110), .02)
        for s in (-1, 1):
            q = p*V(s,1,1); o = .10*(s > 0)
            b = smin(b, chain(q, [((.22,.60,1.40),.33),((.26,.38+o,1.02),.215),((.26,.72+o,.62),.095),((.26,.66+o,.27),.066),((.26,.58+o,.14),.076),((.26,.51+o,.075),.062)], .05), .07)
            u = .16 if s > 0 else -.06; b = smin(b, chain(q, [((.21,-.78,2.28),.21),((.23,-1.28,2.22+u),.125),((.23,-1.38,2.12+u),.10),((.23,-1.24,1.74+u),.062),((.23,-1.2,1.62+u),.07),((.23,-1.08,1.50+u),.08)], .04), .07)
            for a_, b_ in (((.26,.56+o,.15),(.26,.50+o,.075)),): b = smin(b, smax(ln((q[..., :2]-V(b_[0],b_[1]))*V(1,.88))-(.118-.33*z), np.abs(z-.07)-.07, .01), .008); b = smin(b, ell(q, (.26,.63+o,.2), (.05,.06,.07)), .03)        # hooves
            hf = rot(q-V(.23,-1.06,1.47+u), .5); b = np.minimum(b, np.maximum(ln(hf[..., :2]*V(1,.85))-(.075-.25*hf[..., 2]), np.abs(hf[..., 2])-.06))
            b = smin(b, cap(q, (.27,-.62,2.5), (.3,-.86,2.1), .045,.02), .06); b = smin(b, ell(q, (.33,-.42,2.2), (.11,.22,.30), rx=-.4), .07); b = smin(b, ell(q, (.37,.62,1.62), (.12,.24,.34), rx=-.5), .08); b = smin(b, ell(q, (.25,-1.0,2.24+u*.5), (.10,.2,.10)), .06); b = smin(b, ell(q, (.27,.52+o,.86), (.12,.13,.24), rx=.5), .06)
            b = smin(b, chain(q, [((.17,-.62,2.92),.03),((.15,-.92,3.14),.028),((.12,-1.14,3.38),.02)], .04), .07); b = smax(b, -chain(q, [((.21,-.70,2.76),.02),((.18,-1.0,3.02),.018),((.14,-1.16,3.26),.012)], .02), .05); [b := smin(b, cap(q, (.385,.02+i*.11,2.22-i*.10), (.40,.06+i*.11,1.84-i*.09), .016), .045) for i in range(4)]
            b = smax(b, -cap(q, (.40,.35,1.95), (.36,.62,1.3), .02), .06); b = smax(b, -cap(q, (.36,-.35,2.45), (.37,-.62,2.05), .018), .05); b = b
            b = smin(b, chain(q, [((.085,-1.45,3.36),.009),((.1,-1.55,3.28),.008),((.07,-1.66,3.17),.006)], .01), .012)
        tail = chain(p, [((0,1.06,1.78),.10),((0,1.34,1.62),.16),((0,1.46,1.2),.2),((.03,1.40,.7),.19),((.05,1.30,.25),.15),((.05,1.22,.02),.11)], .1); cy = np.interp(z, [0,.25,.7,1.2,1.62,1.8], [1.22,1.3,1.4,1.46,1.34,1.1]); tail = tail+locks(np.arctan2(x-.03, y-cy)*.2, z*.7, 60, .040); b = smin(b, tail, .03)
        b = np.minimum(b, np.maximum(np.maximum(np.abs(x)-.46, np.abs((y+.02)+(z-2.5)*.0)-.42), ell(p, (0,-.0,2.13), (.47,.8,.52), rx=-.62))); cl = ell(p, (0,-.0,2.13), (.485,.82,.535), rx=-.62); fr = np.minimum(np.abs(np.abs(y+.02)-.385)-.03, np.abs(np.abs(x)-.42)-.028); b = np.minimum(b, np.maximum(np.maximum(cl, fr), np.maximum(np.abs(x)-.46, np.abs(y+.02)-.42))+.006*np.sin(y*70)*np.sin(z*70))                 # saddle cloth
        for (c, d_) in (((0,-1.52,3.33),.14), ((0,-1.62,3.2),.115)): e = rot(p-V(*c), -.75); b = np.minimum(b, np.hypot(ln(e[..., :2])-d_, e[..., 2])-.012)
        b = np.minimum(b, chain(m, [((.12,-1.6,3.14),.012),((.2,-1.0,3.0),.012),((.14,-.42,3.05),.012)], .01))
        # rider
        mm = p.copy(); mm[..., 0] = np.abs(x)
        t = smin(ell(p, (0,-.02,3.22), (.235,.18,.33)), ell(p, (0,.03,2.86), (.23,.22,.2)), .1); t = smin(t, cap(p, (-.24,.0,3.45), (.24,.0,3.45), .1), .07); t = t-.009*(np.abs(((z*9) % 1)-.5) < .4)*(z < 3.08); t = smin(t, ell(mm, (.0,-.17,3.24), (.035,.05,.2)), .06); t = np.minimum(t, np.maximum(np.abs(t)-.012, np.abs(np.abs(x)-.14)-.012)); k_ = np.round(z/.055)*.055; t = np.minimum(t, np.sqrt((mm[..., 0]-.14)**2+(z-k_)**2+np.maximum(np.abs(t)-.012,0)**2)-.011)
        for s in (-1, 1):
            q = p*V(s,1,1); leg = chain(q, [((.17,.02,2.78),.165),((.44,-.42,2.42),.125),((.52,-.22,1.92),.095),((.53,-.18,1.62),.066)], .05); leg = smin(leg, cap(q, (.53,-.2,1.6), (.56,-.44,1.6), .06,.045), .03); leg = smin(leg, ell(q, (.45,-.44,2.42), (.13,.13,.12)), .02); t = smin(t, leg, .04)
            for zz, rr in ((2.28,.125),(2.02,.112),(1.78,.09)): cc = (.485-.0*zz,-.32 if zz > 2.2 else -.235,zz); t = np.minimum(t, np.maximum(np.abs(ln((q-V(*cc))*V(1,1,0))-rr)-.010, np.abs(z-zz)-.018))
            t = np.minimum(t, np.maximum(np.abs(np.hypot(q[..., 1]+.3, z-1.62)-.115)-.014, np.abs(q[..., 0]-.54)-.05)); t = np.minimum(t, chain(q, [((.53,-.08,1.62),.016),((.53,.06,1.6),.012)], .01)); sp = rot(q-V(.53,.09,1.6), 0, 1.57, 0); aa = np.arctan2(q[..., 1]-.09, z-1.6); t = np.minimum(t, np.maximum(np.hypot(q[..., 1]-.09, z-1.6)-(.026+.014*np.cos(aa*8)), np.abs(q[..., 0]-.53)-.007))
            for i_ in range(4): o_ = V(.31+i_*.022,.0,3.50-i_*.06); t = np.minimum(t, np.maximum(np.abs(ell(q, tuple(o_), (.145,.15,.11)))-.009, o_[2]-.02-z))
            t = np.minimum(t, np.maximum(cloth(q, .32, -.18, [(2.3,.24),(2.6,.21),(2.85,.14)], 12, .03, 1.2), -(q[..., 0]-.1)))
        t = smin(t, chain(p, [((.3,.0,3.44),.115),((.52,-.12,3.16),.082),((.58,-.5,3.2),.058)], .04), .03); t = smin(t, hand((p-V(.6,-.6,3.25))/1.5, (0,0,0), 1)*1.5, .03); t = np.minimum(t, cap(p, (.6,-.6,3.02), (.6,-.6,3.62), .026,.024))
        t = smin(t, chain(p, [((-.3,.0,3.44),.115),((-.46,-.06,3.12),.082),((-.2,-.40,3.03),.056)], .04), .03); t = smin(t, hand((p-V(-.17,-.44,3.04))/1.45, (0,0,0), -1)*1.45, .03)
        for s in (-1, 1): t = smin(t, ell(p*V(s,1,1), (.32,.0,3.5), (.13,.13,.1)), .02)
        sash = smin(np.maximum(np.abs(ell(p, (0,-.02,3.22), (.27,.215,.36)))-.018, np.abs((x*.8+z-3.24))-.06), chain(p, [((-.2,.2,3.1),.07),((-.32,.5,3.2),.11),((-.3,.85,3.12),.12),((-.38,1.15,3.24),.05)], .08)+(np.abs(np.sin(y*22+z*26+3*np.sin(x*9)))**.7-.6)*.045+.006*np.sin(y*70+x*40), .03); t = smin(t, sash, .02)
        t = np.minimum(t, cap(p, (-.36,.1,2.85), (-.6,.95,2.35), .022,.014)); t = smin(t, cap(p, (0,0,3.5), (0,-.01,3.68), .072,.066), .03); col = np.maximum(np.abs(ln((p-V(0,0,3.6))*V(1,1,2))-.13)-.03, 3.57-z); t = np.minimum(t, col)
        hd = head((p-V(0,-.02,3.86))/1.32, (0,0,0), 0, 1, None, .05)*1.32; q = (p-V(0,-.02,3.86))*.9; hd = smin(hd, cap(np.stack([np.abs(q[..., 0]),q[..., 1],q[..., 2]],-1), (0,-.13,-.045), (.06,-.12,-.02), .012,.006), .01); t = np.minimum(t, hd)
        return np.minimum(b, t)+.0025*noise(p, 11)+.0012*noise(p, 45)
    return with_head(lambda: mesh(f, (-.86,-2.0,-.05), (.86,1.75,4.2), .0105), lambda p: head((p-V(0,-.02,3.86))/1.32, (0,0,0), 0, 1, None, .05)*1.32, (0,-.02,3.86), 1.32)

def lion():
    """Seated lion with one paw raised. Faces -y, about 1.2 tall."""
    def f(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = p.copy(); m[..., 0] = np.abs(x)
        d = rbox(p, (0,.05,.03), (.27,.52,.04)); b = smin(ell(p, (0,.22,.36), (.2,.27,.28)), ell(p, (0,-.08,.6), (.17,.2,.3), rx=-.35), .12); b = smin(b, ell(m, (.15,.26,.24), (.10,.23,.19)), .05); b = smin(b, cap(m, (.17,.12,.1), (.17,-.12,.09), .055,.05), .04)
        b = smin(b, chain(m, [((.11,-.18,.58),.085),((.12,-.25,.3),.058),((.12,-.27,.12),.05),((.12,-.36,.10),.055)], .03), .04)
        mane = smin(ell(p, (0,-.16,.86), (.215,.21,.235)), ell(p, (0,-.2,.66), (.175,.17,.22)), .06)+locks(np.arctan2(x, z-.86)*.2, y*1.2+np.hypot(x, z-.86), 72, .030); b = smin(b, mane, .04)
        h = smin(ell(p, (0,-.30,.92), (.115,.125,.12)), ell(p, (0,-.41,.86), (.068,.085,.06)), .04); h = smin(h, ell(m, (.035,-.46,.855), (.035,.03,.03)), .015); h = smin(h, ell(p, (0,-.485,.888), (.03,.02,.018)), .008); h = smin(h, ell(p, (0,-.42,.80), (.045,.055,.025)), .01); h = smax(h, -ell(m, (.048,-.405,.94), (.022,.018,.014)), .012); h = smin(h, ell(m, (.115,-.2,1.05), (.04,.025,.045)), .02); h = np.minimum(h, ell(m, (.047,-.392,.94), (.017,.016,.014))); h = smin(h, cap(m, (.02,-.40,.975), (.075,-.36,.985), .014,.01), .012); h = smax(h, -cap(m, (0,-.49,.832), (.05,-.44,.822), .006), .008); h = smax(h, -ell(m, (.016,-.498,.884), (.007,.01,.006)), .004)
        for i in range(3): h = smax(h, -cap(m, (.03,-.488,.862-i*.013), (.055,-.46,.864-i*.015), .0025), .003)
        b = smin(b, h, .015); pw = np.abs(m[..., 0]-.12); [b := smin(b, ell(m, (.12+o,-.40,.085), (.017,.035,.024)), .006) for o in (-.045,-.015,.015,.045)]; [b := smin(b, cap(m, (.13+i*.018,.05+i*.08,.42-i*.03), (.16+i*.01,.08+i*.08,.3-i*.02), .008), .015) for i in range(4)]
        b = smin(b, chain(p, [((.05,.46,.16),.035),((.24,.44,.12),.03),((.27,.2,.1),.028),((.27,.05,.12),.05)], .02), .02); return np.minimum(d, b)+.0015*noise(p, 40)
    return mesh(f, (-.42,-.62,-.04), (.42,.66,1.18), .006)

def river():
    """Reclining bearded river god pouring from an urn, in a shell. Faces -y."""
    def f(p):
        d = np.maximum(ell(p, (0,.1,-.12), (1.15,.62,.36)), p[..., 2]-.2)+.022*(np.abs(np.sin(np.arctan2(p[..., 0], -p[..., 1]+.9)*22))**.7-.5)+.006*noise(p, 26)
        t = chain(p, [((-.05,.1,.36),.17),((-.28,.12,.62),.2),((-.38,.1,.88),.13)], .1); t = smin(t, cap(p, (-.6,.08,.92), (-.18,.05,.94), .085), .06); t = smin(t, cap(p, (-.40,.06,.94), (-.38,.05,1.1), .07,.062), .04); [t := smin(t, ell(p, c, r_), .02) for c, r_ in (((-.48,.0,.87),(.10,.045,.07)),((-.28,-.02,.88),(.10,.045,.07)),((-.36,-.055,.7),(.05,.04,.04)),((-.27,-.06,.72),(.05,.04,.04)),((-.31,-.055,.6),(.05,.04,.04)),((-.21,-.06,.62),(.05,.04,.04)))]; d = smin(d, t, .03); [d := smin(d, cap(p, (.25+.012*i,-.20-.022*i+.03,.62), (.335+.004*i,-.235+.026*i,.585), .0135,.010), .008) for i in range(4)]; [d := smin(d, ell(p, (1.075,-.215+.020*i,.262-.004*i), (.022,.0105,.013)), .006) for i in range(5)]; [d := smin(d, cap(p, (-.60+.02*i,-.30,.485), (-.585+.024*i,-.345,.43), .013,.010), .008) for i in range(4)]
        d = smin(d, chain(p, [((.05,.02,.36),.15),((.5,-.12,.56),.10),((.86,-.1,.24),.065),((1.02,-.18,.24),.05)], .04), .03); d = smin(d, chain(p, [((.05,.2,.34),.15),((.55,.16,.3),.1),((1.0,.12,.24),.06)], .04), .03)
        d = smin(d, chain(p, [((-.62,.08,.9),.085),((-.78,-.1,.62),.062),((-.6,-.28,.5),.045)], .03), .03); d = smin(d, chain(p, [((-.17,.02,.92),.08),((.05,-.18,.72),.06),((.26,-.2,.62),.045)], .03), .03)
        u = np.maximum(np.abs(ell(p, (-.62,-.36,.36), (.17,.24,.17)))-.02, -(p[..., 1]+.55)); d = np.minimum(d, u); c = cloth(p, .1, .1, [(.12,.46),(.5,.26)], 15, .06, .7); d = smin(d, c, .03)
        return np.minimum(d, head((p-V(-.38,.04,1.16))/1.1, (0,0,0), 1, 1, None, .1, -.4)*1.1)+.0015*noise(p, 40)
    return with_head(lambda: mesh(f, (-1.2,-.7,-.3), (1.2,.8,1.55), .0085), lambda p: head((p-V(-.38,.04,1.16))/1.1, (0,0,0), 1, 1, None, .1, -.4)*1.1, (-.38,.04,1.16), 1.1)

def soldier():
    """Infantryman of about 1909 with a rifle and pack."""
    def f(p):
        z = p[..., 2]; d = rbox(p, (0,-.02,.03), (.32,.3,.03))
        for s, k, a in ((-1,(-.12,-.02,.5),(-.12,.06,.1)), (1,(.12,-.16,.55),(.16,-.18,.1))): d = smin(d, chain(p, [((s*.09,.02,.95),.11),(k,.078),(a,.052)]), .03); d = d-.0045*(z > .14)*(z < .46)*(np.sin(z*118+p[..., 0]*26) > -.55); d = smin(d, cap(p, a, (a[0]*1.1,a[1]-.15,.09), .05,.042), .02); [d := smin(d, cap(p, (a[0]-.022,a[1]-.055-.022*i,.148-.008*i), (a[0]+.022,a[1]-.05-.022*i,.15-.008*i), .0045), .003) for i in range(4)]
        d = smin(d, cloth(p, 0, 0, [(.78,.2),(1.02,.16)], 11, .018, .8), .02); t = smin(ell(p, (0,0,1.28), (.18,.125,.23)), ell(p, (0,0,1.04), (.155,.115,.13)), .08); t = smin(t, cap(p, (-.17,.01,1.43), (.17,.01,1.43), .07), .05); d = smin(d, t+(np.abs(np.sin(z*30+p[..., 0]*14+2*np.sin(p[..., 0]*11)))**.7-.6)*.011, .015); [d := np.minimum(d, ell(p, (0,-.135+abs(zz-1.28)*.06,zz), (.011,.009,.011))) for zz in (1.14,1.2,1.26,1.32,1.38)]; [d := np.minimum(d, rbox(p, (s_*.085,-.125,1.32), (.034,.014,.036), .006)) for s_ in (-1,1)]; [d := np.minimum(d, rbox(p, (s_*.09,-.13,1.055), (.035,.024,.034), .006)) for s_ in (-1,1)]
        d = np.minimum(d, rbox(p, (0,.19,1.27), (.14,.07,.17), .03)); d = np.minimum(d, np.maximum(np.abs(ln(p[..., :2]*V(1,1.28))-.165)-.016, np.abs(z-1.06)-.025))
        d = smin(d, chain(p, [((.21,.01,1.42),.076),((.3,-.1,1.2),.055),((.13,-.29,1.16),.038)]), .02); d = smin(d, chain(p, [((-.21,.01,1.42),.076),((-.3,-.16,1.24),.055),((-.13,-.32,1.36),.038)]), .02); d = smin(d, hand(p, (.115,-.31,1.16), 1), .015); d = smin(d, hand(p, (-.105,-.365,1.42), -1), .015)
        d = np.minimum(d, chain(p, [((.28,-.24,.86),.034),((.1,-.31,1.18),.026),((-.22,-.40,1.76),.014)], .01)); d = smin(d, cap(p, (0,0,1.44), (0,-.01,1.6), .06), .03); d = np.minimum(d, head(p, (0,-.015,1.7), 0, 0)); mm = p*V(1,1,1); mm[..., 0] = np.abs(p[..., 0]); d = smin(d, chain(mm, [((0,-.126,1.665),.009),((.03,-.112,1.66),.009),((.056,-.096,1.672),.003)], .004), .004); d = np.minimum(d, ell(p, (0,-.145,1.815), (.022,.010,.026))); q = p-V(0,-.01,1.78)
        return np.minimum(d, np.minimum(np.maximum(ln(q[..., :2]*V(1,.9))-.118, np.abs(q[..., 2]-.03)-.055), rbox(q, (0,-.13,-.02), (.075,.05,.008), .006)))+.001*noise(p, 60)
    return with_head(lambda: mesh(f, (-.5,-.55,-.02), (.5,.45,1.95), .0054), lambda p: head(p, (0,-.015,1.7), 0, 0), (0,-.015,1.7), .9)

def conchas():
    """Shell fountain: tritons under a scalloped basin, a smaller one above. About 4.4 tall."""
    def f(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; r = np.hypot(x, y); a = np.arctan2(y, x)
        def bowl(R, h, t): e = np.clip(r/R, 0, 1.2); s = h+.42*R*e**2.2+.05*R*np.abs(np.cos(a*8))*e**3; return np.maximum(np.abs(z-s)*.75-t, r-R*(1+.045*np.cos(a*16)))
        d = np.maximum(r-.75-.12*np.cos(a*6), np.abs(z-.18)-.18); d = smin(d, cap(p, (0,0,.2), (0,0,3.4), .34, .16)+.02*np.sin(a*8), .12); d = smin(d, bowl(1.65,1.85,.05), .08); d = smin(d, bowl(.85,3.1,.035), .06)
        k = 2*np.pi/3; b = a-k*np.round(a/k); q = np.stack([r*np.sin(b), -r*np.cos(b), z], -1); m = q.copy(); m[..., 0] = np.abs(m[..., 0])
        t = smin(ell(q, (0,-.62,1.12), (.21,.16,.3)), cap(q, (-.2,-.6,1.36), (.2,-.6,1.36), .085), .07); t = smin(t, chain(m, [((.24,-.6,1.36),.085),((.42,-.62,1.58),.062),((.36,-.7,1.92),.05)], .03), .03)
        t = smin(t, chain(m, [((.08,-.6,.9),.16),((.24,-.82,.55),.13),((.42,-.62,.38),.09),((.5,-.36,.5),.05)], .05)+.01*np.sin(z*50+x*20), .05); d = smin(d, t, .04)
        d = np.minimum(d, head((q-V(0,-.68,1.66))/1.1, (0,0,0), 1, 1)*1.1)
        c = p-V(0,0,3.4); u = smin(ell(c, (0,0,.42), (.13,.1,.18)), chain(c, [((0,0,.05),.09),((.03,-.02,.3),.08)], .03), .04); u = smin(u, chain(c, [((.12,0,.54),.05),((.2,-.05,.75),.035),((.08,-.04,.98),.03)], .02), .02); u = smin(u, ell(c, (0,-.01,.72), (.075,.085,.1)), .03)
        return np.minimum(d, u)+.003*noise(p, 30)
    return mesh(f, (-1.85,-1.85,-.03), (1.85,1.85,4.5), .0135)

# name -> (builder, arguments, triangles of the light mesh)
WORKS = {
 'king0': (king, dict(seed=0, pose=0, prop='sceptre'), 9000), 'king1': (king, dict(seed=1, pose=1, prop='sword'), 9000),
 'king2': (king, dict(seed=2, pose=2, prop='shield'), 9000), 'king3': (king, dict(seed=4, pose=2, prop='staff', robe=True), 9000),
 'king4': (king, dict(seed=5, pose=0, prop='sword'), 9000), 'queen': (king, dict(seed=7, pose=1, prop='sceptre', robe=True, beard=0), 9000),
 'saint': (king, dict(seed=3, pose=1, prop='book', robe=True, crown=None), 8000), 'roman': (king, dict(seed=6, pose=2, prop='sceptre', beard=0, roman=True), 9000),
 'horse': (horseman, {}, 24000), 'lion': (lion, {}, 8000), 'river': (river, {}, 9000), 'soldier': (soldier, {}, 9000), 'conchas': (conchas, {}, 20000)}

def load(name):
    """Carving is slow, so the full mesh is kept in the temp folder until this file changes."""
    import hashlib, os, tempfile
    path = os.path.join(tempfile.gettempdir(), 'carving-%s-%s.npz' % (name, hashlib.md5(open(__file__, 'rb').read()).hexdigest()[:10]))
    if not os.path.exists(path): fn, kw, _ = WORKS[name]; m = fn(**kw); np.savez(path, v=m[0].astype(np.float32), f=m[1].astype(np.int32), n=m[2] if len(m) > 2 else len(m[1]))
    z = np.load(path); return z['v'], z['f'], int(z['n'])         # triangles before n belong to the body, the rest to the head
