import numpy as np
from core2 import *

rng = np.random.default_rng(42)
b = B()
LAYOUT = dict(people=[], houses=[], slum=[], pines=[], halls=[], citadelTowers=[], wallTowers=[])
CUR_RING = [0]
PINE_KIND = ['cliff']
PI = np.pi
PY = 20.0                                   # citadel plateau height
sin, cos = np.sin, np.cos
def pol(r, a): return (r * sin(a), r * cos(a))        # a=0 -> south(+Z), a=pi -> north(-Z)

def oct_edge(a0, a1, ap):                                # octagon (flat sides N/S/E/W) radius at both sector edges
    f = np.floor(((a0 + a1) / 2 + PI / 8) / (PI / 4)); c = f * PI / 4
    return ap / cos(a0 - c), ap / cos(a1 - c)

# ===================================================================== helpers
def fence_poly(pts, y0, h, mat='iron', rails=(0.3, 0.92), post=0.07):
    for p in pts: b.box(mat, (p[0], y0 + h / 2, p[1]), (post, h, post), skip=('-y',))
    for p, q in zip(pts[:-1], pts[1:]):
        dx, dz = q[0] - p[0], q[1] - p[1]; L = np.hypot(dx, dz)
        b.push(((p[0] + q[0]) / 2, y0, (p[1] + q[1]) / 2), np.arctan2(dx, dz))
        for rr in rails: b.box(mat, (0, h * rr, 0), (0.05, 0.05, L), skip=('-z', '+z'))
        b.pop()

def fence_arc(r, a0, a1, y0, h, step=0.9):
    n = max(2, int(abs(a1 - a0) * r / step) + 1)
    fence_poly([pol(r, a) for a in np.linspace(a0, a1, n)], y0, h)

def wall_seg(p0, p1, h, th, mat, base=0.0, merl='both', mh=1.1, origin=(0.0, 0.0)):
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]; L = np.hypot(dx, dz); yaw = np.arctan2(dx, dz)
    mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    xax = np.array([cos(yaw), -sin(yaw)]); out = np.sign(xax @ (np.array(mid) - np.array(origin))) or 1.0
    b.push((mid[0], base, mid[1]), yaw)
    b.box(mat, (0, h / 2, 0), (th, h, L), skip=('-y',))
    k = max(1, int(L / 2.2))
    sides = {'both': (-1, 1), 'out': (out,), 'in': (-out,)}[merl]
    for s_ in sides:
        for i in range(k):
            b.box(mat, (s_ * (th / 2 - .35), h + mh / 2, -L / 2 + (i + .5) * L / k), (0.7, mh, 1.1), skip=('-y',))
    b.pop()

def sq_tower(pos, yaw, w, h, mat='stone_dark', base=0.0, slits=True):
    b.push((pos[0], base, pos[1]), yaw)
    b.box(mat, (0, h / 2, 0), (w, h, w), skip=('-y',))
    b.box(mat, (0, h + .3, 0), (w + 1, .6, w + 1))
    k = max(3, int((w + 1) / 1.8))
    for side in range(4):
        b.push((0, 0, 0), side * PI / 2)
        for i in range(k - 1):                              # right-hand corner merlon belongs to the next side (no overlaps)
            x = -(w + 1) / 2 + .45 + i * ((w + 1) - .9) / (k - 1)
            b.box(mat, (x, h + .6 + .5, (w + 1) / 2 - .45), (0.9, 1.0, 0.9), skip=('-y',))
        if slits and h > 8: b.box('void', (0, h * .55 - base * 0, w / 2), (.28, 1.4, .1), skip=('-z',))
        b.pop()
    b.pop()

def round_tower(pos, r, h, base=0.0, mat='stone_dark', seg=16):
    b.frus(mat, (pos[0], base, pos[1]), r, r, h, seg, cap0=False)
    b.frus(mat, (pos[0], base + h, pos[1]), r + .55, r + .55, .7, seg)
    n = max(8, int(2 * PI * (r + .5) / 1.9))
    for i in range(n):
        a = 2 * PI * i / n
        b.push((pos[0] + (r + .2) * sin(a), base + h + .7, pos[1] + (r + .2) * cos(a)), a)
        b.box(mat, (0, .5, 0), (.9, 1.0, .7), skip=('-y',)); b.pop()
    for k in range(4):
        a = k * PI / 2 + PI / 4
        b.push((pos[0] + r * sin(a), base + h * .55, pos[1] + r * cos(a)), a); b.box('void', (0, 0, 0), (.28, 1.4, .1), skip=('-z',)); b.pop()

def banner(pos, yaw, w, hgt, mat, emblem):
    b.push(pos, yaw)
    b.box(mat, (0, 0, 0), (w, hgt, .06))
    b.box(emblem, (0, hgt * .12, .04), (w * .38, hgt * .42, .03), skip=('-z',))
    b.box(emblem, (0, hgt * .12 - hgt * .27, .04), (w * .2, hgt * .14, .03), skip=('-z',))
    b.box('iron', (0, hgt / 2 + .08, 0), (w + .3, .1, .12))
    b.pop()

def pine(x, y, z, s=1.0, low=False):
    LAYOUT['pines'].append([PINE_KIND[0], round(float(x), 2), round(float(y), 2), round(float(z), 2), round(float(s), 2)])
    m = rng.uniform(.8, 1.0); vc = (m * rng.uniform(.92, 1), m, m * rng.uniform(.9, 1))
    b.frus('bark', (x, y, z), .28 * s, .2 * s, 2.0 * s, 5 if low else 6, cap0=False)
    tiers = [(2.5, 4.2), (1.5, 3.4)] if low else [(2.4, 3.0), (1.9, 2.8), (1.3, 2.6)]
    for i, (r, hh) in enumerate(tiers):
        b.frus('pine', (x, y + (1.6 + i * (2.2 if low else 1.7)) * s, z), r * s, .08 * s, hh * s, 6 if low else 8, vc=vc, cap0=False)

PEOPLE_KIND = ['traveller', 'ranger', 'townswoman', 'merchant', 'townswoman']
def figure(zone, x, y, z, yaw=0):                      # recorded only: villagers.js draws the real character models here
    kind = PEOPLE_KIND[rng.integers(1, 6) - 1]
    LAYOUT['people'].append(dict(zone=zone, kind=kind, x=round(float(x), 3), y=round(float(y), 3), z=round(float(z), 3), yaw=round(float(yaw % (2 * PI)), 4)))

def barrel(x, y, z):
    b.frus('wood', (x, y, z), .27, .35, .42, 8, cap0=False); b.frus('wood', (x, y + .42, z), .35, .27, .42, 8)

def crate(x, y, z, yaw=0):
    b.push((x, y, z), yaw); b.box('wood', (0, .35, 0), (.7, .7, .7), skip=('-y',)); b.box('timber', (0, .35, 0), (.74, .08, .74)); b.pop()

# ===================================================================== GROUND  (octagonal deck, apothem 80 m, per Floor-31 map)
SEGS = 96
for i in range(SEGS):
    a0, a1 = i * 2 * PI / SEGS, (i + 1) * 2 * PI / SEGS; am = (a0 + a1) / 2
    R0, R1 = oct_edge(a0, a1, 80.0)
    V, F = sector(22, R0, a0, a1, -.6, 0, R1); b.add('cobble', V, F)
    if abs(am - PI) > .27:
        V, F = sector(11, 22, a0, a1, -.6, 0); b.add('cobble', V, F)
    V, F = sector(22.3, 23.4, a0, a1, 0, .05); b.add('limestone', V, F)
    V, F = sector(39.2, 39.9, a0, a1, 0, .05); b.add('limestone', V, F)
for i in range(64):                                    # grass apron: starts exactly on the octagon deck edge, r<=230, no cap over the pit
    a0, a1 = i * 2 * PI / 64, (i + 1) * 2 * PI / 64; R0, R1 = oct_edge(a0, a1, 80.0)
    b.prism('grass', [(R0 * sin(a0), R0 * cos(a0)), (230 * sin(a0), 230 * cos(a0)), (230 * sin(a1), 230 * cos(a1)), (R1 * sin(a1), R1 * cos(a1))], -.6, -.1, 'xz')
for k in range(12):
    b.push((0, 0, 0), k * PI / 6 + PI / 12); b.box('limestone', (0, .035, 31.4), (.9, .07, 15.6)); b.pop()

# ===================================================================== SUNKEN ARENA
FL = -1.4
V, F = frustum(11.2, 11.2, .2, 48, y0=FL - .2); b.add('sand', V, F)
GAP = .24
for i in range(72):
    a0, a1 = i * 2 * PI / 72, (i + 1) * 2 * PI / 72
    if abs((a0 + a1) / 2 - PI) < GAP: continue
    V, F = sector(10.9, 11.6, a0, a1, FL - .15, .25); b.add('limestone', V, F)
    for t in range(6):
        r0 = 11.6 + 1.5 * t
        V, F = sector(r0, r0 + 1.5, a0, a1, 0, .36 * (t + 1)); b.add('limestone', V, F)
    V, F = sector(20.6, 21.3, a0, a1, 0, 3.0); b.add('limestone', V, F)
b.prism('limestone', [(-11, FL - .15), (-11, FL), (-22, 0), (-22, FL - .15)], -2.0, 2.0, 'zy')
for sx in (-2.3, 2.3): b.box('limestone', (sx, 1.0, -16.5), (.9, 4.8, 10.6))
b.box('limestone', (0, 3.45, -16.5), (5.5, .9, 10.6))
b.box('stone_dark', (0, 4.2, -21.2), (6.5, .6, 1.2))
for x in np.linspace(-1.9, 1.9, 9): b.box('iron', (x, 1.05, -11.65), (.07, 4.1, .07))
b.box('iron', (0, 3.0, -11.65), (4.2, .09, .09)); b.box('iron', (0, .1, -11.65), (4.2, .09, .09))
b.box('void', (0, 1.2, -21.9), (3.6, 3, .2), skip=('-z',))
fence_arc(11.3, PI + GAP, PI + 2 * PI - GAP, .25, 1.45)
def flame_brazier(x, z):
    b.frus('iron', (x, FL, z), .22, .08, .35, 6, cap0=False)
    b.frus('iron', (x, FL + .35, z), .08, .08, .9, 6, cap0=False)
    b.frus('iron', (x, FL + 1.25, z), .55, .32, .4, 10)
    b.frus('flame', (x, FL + 1.55, z), .38, .0, .75, 8, cap0=False)
flame_brazier(-3.6, 9.4); flame_brazier(3.2, 9.7)
def dummy(x, z, yaw):
    b.push((x, FL, z), yaw)
    b.box('wood', (0, .1, 0), (.7, .2, .7), skip=('-y',)); b.frus('wood', (0, .1, 0), .13, .13, 1.7, 7, cap0=False)
    b.box('wood', (0, 1.35, 0), (1.0, .12, .12)); b.frus('wood', (0, 1.7, 0), .16, .14, .3, 7)
    b.pop()
for x, z in [(-5, -2.5), (-1.5, -5.5), (2, -2), (5.5, -4.5), (-7, 2)]: dummy(x, z, rng.uniform(0, 6.28))
def rack(a, r=10.0):
    x, z = pol(r, a)
    b.push((x, FL, z), a + PI)
    for sx in (-.95, .95): b.box('steel', (sx, .7, 0), (.09, 1.4, .09), skip=('-y',))
    for yy in (.45, .95): b.box('steel', (0, yy, 0), (2.0, .06, .06))
    for i in range(7): b.box('wood', (-.78 + i * .26, .85, .06), (.05, 1.15, .025), R=Rz(rng.uniform(-.1, .1)))
    b.pop()
rack(PI - .55); rack(PI + .55); rack(PI / 2 + .3, 10.2)
for ax, az, mat in [(-8.2, 5.2, 'banner_s'), (6.4, 7.6, 'banner_c')]:
    b.frus('iron', (ax, FL, az), .09, .07, 6.4, 6, cap0=False)
    b.box('iron', (ax, FL + 6.35, az), (.1, .1, 1.5))
    banner((ax, FL + 4.2, az), 0.0, 1.35, 3.8, mat, 'emblem_d')
for _ in range(7):
    a = rng.uniform(0, 2 * PI); r = rng.uniform(2, 8); figure('arena_floor', r * sin(a), FL, r * cos(a), rng.uniform(0, 6.28))
for _ in range(30):
    t = rng.integers(0, 6); a = rng.uniform(0, 2 * PI)
    if abs(a - PI) < GAP + .1: continue
    r = 11.6 + 1.5 * t + .75; figure('stands', r * sin(a), .36 * (t + 1), r * cos(a), a + PI)

# ===================================================================== TRANSFER-GATE PLAZA: fountain + market
FX, FZ_ = 0.0, 41.0
for i in range(24):
    a0, a1 = i * 2 * PI / 24, (i + 1) * 2 * PI / 24
    V, F = sector(3.0, 3.5, a0, a1, 0, .65); b.add('limestone', V + np.array([FX, 0, FZ_]), F)   # rim belongs to the fountain, not the arena
V, F = frustum(3.0, 3.0, .45, 24); b.add('glass', V + np.array([FX, 0, FZ_]), F)
b.frus('limestone', (FX, 0, FZ_), .55, .4, 1.8, 10, cap0=False); b.frus('limestone', (FX, 1.8, FZ_), 1.4, .9, .35, 14)
b.frus('glass', (FX, 2.15, FZ_), .8, .8, .08, 14)
# arrivals market on the way to the south gate: drawn by town-market.js, only its place is set here
MARKET = dict(center=[0.0, 64.0], halfWidth=21.0, halfDepth=6.0, avenueHalfWidth=5.0)
for x, z in [(-9, 58.4), (12, 58)]: figure('market', x, 0, z, rng.uniform(0, 6))

# ===================================================================== HOUSES
def framing(W, H, y0, zf, win=True):
    n = max(2, int(round(W / 2.0))); pw = W / n
    for i in range(n + 1): b.box('timber', (-W / 2 + i * pw, y0 + H / 2, zf), (.2, H - .44, .13), skip=('-z', '-y', '+y'))   # posts sit between the rails
    for yy in (y0 + .12, y0 + H - .12): b.box('timber', (0, yy, zf + .01), (W, .2, .15), skip=('-z',))                      # rails 1 cm proud: no coplanar faces
    for i in range(n):
        cx = -W / 2 + (i + .5) * pw
        if (not win) or rng.random() < .4:
            L = np.hypot(pw, H); ang = np.arctan2(H, pw) * (1 if rng.random() < .5 else -1)
            b.box('timber', (cx, y0 + H / 2, zf), (L * .97, .14, .11), R=Rz(ang), skip=('-z',))
        else:
            b.box('timber', (cx, y0 + H * .5, zf), (1.15, 1.35, .08), skip=('-z',))
            b.box('glass', (cx, y0 + H * .5, zf + .03), (.9, 1.1, .08), skip=('-z',))

def house(pos, yaw, w, d, lvl):
    LAYOUT['houses'].append(dict(ring=CUR_RING[0], x=round(float(pos[0]), 3), z=round(float(pos[2]), 3), yaw=round(float(yaw), 4), w=round(float(w), 3), d=round(float(d), 3), lvl=int(lvl)))
    gh, uh, o, rh, ovh = 3.2, 2.9, .4, 3.4, .7
    W, D = w + o, d + o
    b.push(pos, yaw)
    b.box('limestone', (0, gh / 2, 0), (w, gh, d), skip=('+y', '-y'))
    b.box('limestone', (0, .15, 0), (w + .2, .3, d + .2), skip=('-y',))
    b.box('plaster', (0, gh + uh / 2, 0), (W, uh, D), skip=('+y',))
    b.box('timber', (0, gh - .1, 0), (W + .06, .25, D + .06), skip=('+y',))
    gable_front = rng.random() < .22
    if lvl >= 1:
        framing(W, uh, gh, D / 2 + .06)
        dx = rng.uniform(-w / 4, w / 4)
        b.box('timber', (dx, 1.2, d / 2 + .06), (1.2, 2.4, .14), skip=('-z',)); b.box('limestone', (dx, 2.55, d / 2 + .05), (1.6, .25, .2), skip=('-z',))
        for sx in (-1, 1):
            wx = sx * w * .36
            if abs(wx - dx) > 1.6:
                b.box('timber', (wx, 1.7, d / 2 + .05), (1.15, 1.2, .1), skip=('-z',)); b.box('glass', (wx, 1.7, d / 2 + .09), (.9, .95, .08), skip=('-z',))
        if rng.random() < .45:
            aw = rng.choice(['awn1', 'awn2', 'awn3']); ax = rng.uniform(-w / 6, w / 6)
            b.box(aw, (ax, 2.85, d / 2 + .75), (w * .45, .06, 1.7), R=Rx(.32))
        if rng.random() < .55:
            bx = rng.choice([-1, 1]) * (w / 2 - .5)
            barrel(bx, 0, d / 2 + .7); barrel(bx - .65 * np.sign(bx), 0, d / 2 + .9)
            if rng.random() < .6: crate(bx + .1, 0, d / 2 + 1.7, rng.uniform(-.3, .3))
        lx = (w / 2 - .6) * rng.choice([-1, 1])
        b.box('iron', (lx, 2.75, d / 2 + .3), (.08, .08, .6)); b.box('iron', (lx, 2.6, d / 2 + .55), (.04, .3, .04))
        b.box('lantern', (lx, 2.35, d / 2 + .55), (.24, .34, .24))
    if lvl >= 2:
        for s_, f in ((PI, W), (PI / 2, D), (-PI / 2, D)):
            b.push((0, 0, 0), s_)
            framing(f, uh, gh, (D if s_ == PI else W) / 2 + .06, win=rng.random() < .5)
            b.pop()
    if gable_front:
        b.prism('slate', [(-W / 2 - ovh, 0), (W / 2 + ovh, 0), (0, rh)], -D / 2 - ovh, D / 2 + ovh, 'xy', off=(0, gh + uh, 0))
        b.prism('plaster', [(-W / 2, 0), (W / 2, 0), (0, rh * .94)], D / 2 - .05, D / 2 + .08, 'xy', off=(0, gh + uh + .02, 0))
        b.box('timber', (0, gh + uh + rh * .3, D / 2 + .1), (.2, rh * .55, .1), skip=('-z',))
        b.box('glass', (0, gh + uh + 1.0, D / 2 + .14), (.8, 1.0, .08), skip=('-z',))
    else:
        b.prism('slate', [(-D / 2 - ovh, 0), (D / 2 + ovh, 0), (0, rh)], -W / 2 - ovh, W / 2 + ovh, 'zy', off=(0, gh + uh, 0))
        b.box('stone_dark', (0, gh + uh + rh + .05, 0), (W, .18, .4))
        if w >= 8 and lvl >= 1:
            for dxx in ([-w * .24, w * .24] if w > 9 else [0]):
                zz = D * .3; ys = gh + uh + rh * (1 - zz / (D / 2 + ovh))
                b.box('plaster', (dxx, ys + .5, zz - .1), (1.3, 1.3, 1.1))
                b.prism('slate', [(-.85, 0), (.85, 0), (0, .75)], zz - 1.0, zz + .3, 'xy', off=(dxx, ys + 1.15, 0))
                b.box('glass', (dxx, ys + .5, zz + .46), (.7, .8, .06), skip=('-z',))
    if rng.random() < .35 and not gable_front:
        cx = w * .28 * rng.choice([-1, 1])
        b.box('stone_dark', (cx, gh + uh + (rh + 1.3) / 2, -d * .1), (.9, rh + 1.3, .9), skip=('-y',))
        b.box('stone_dark', (cx, gh + uh + rh + 1.35, -d * .1), (1.15, .2, 1.15))
        if rng.random() < .6:
            for k, (rr, dy) in enumerate([(.45, 1.1), (.65, 2.3), (.9, 3.6)]):
                b.sph('smoke', (cx + .3 * k, gh + uh + rh + 1.5 + dy, -d * .1), rr, 7, 4)
    b.pop()

STREETS = [k * PI / 4 for k in range(8)]
R_cur = [42.0]
def in_street(a, w_ang):
    for s in STREETS:
        for off in (0, 2 * PI):
            if a + w_ang > s + off - 3.2 / R_cur[0] and a < s + off + 3.2 / R_cur[0]:
                return s + off + 3.2 / R_cur[0]
    return None
for ring, (r, lvl, wr, dr) in enumerate([(42, 2, (7, 10), (6, 8)), (53.5, 1, (7, 10.5), (6.5, 8.5)), (65, 0, (8, 11), (6.5, 8))]):
    R_cur[0] = r; CUR_RING[0] = ring; a = 0.02
    while a < 2 * PI - 0.05:
        w = rng.uniform(*wr); d = rng.uniform(*dr); step = (w + 2.0) / r
        s_end = in_street(a, step)
        if s_end is not None: a = s_end; continue
        am = a + step / 2; x, z = pol(r, am)
        if abs(x) < 30 and z > 26: a += step; continue          # open plaza / avenue to the south gate
        house((x, 0, z), am + PI, w, d, lvl); a += step
for k in range(10):
    a = k * 2 * PI / 10 + .15; x, z = pol(38.5, a)
    if abs(x) < 30 and z > 28: continue
    b.frus('iron', (x, 0, z), .1, .07, 3.4, 6, cap0=False); b.box('lantern', (x, 3.6, z), (.32, .45, .32)); b.box('iron', (x, 3.95, z), (.45, .1, .45))
for _ in range(34):
    a = rng.uniform(0, 2 * PI); r = rng.uniform(24, 38); x, z = pol(r, a)
    if abs(x) < 4 and abs(z - FZ_) < 5: continue
    figure('plaza', x, 0, z, rng.uniform(0, 6.28))
for _ in range(10):
    a = rng.uniform(0, 2 * PI); r = rng.uniform(25, 37); x, z = pol(r, a)
    if abs(x) < 30 and z > 28: continue
    barrel(x, 0, z); crate(x + 1, 0, z + .2)

# ===================================================================== TOWN WALL (octagon, apothem 79) + gates
AP, WT, WB, WHT = 79.0, 2.6, -.5, 9.5
RV = AP / cos(PI / 8)
V8 = [pol(RV, k * PI / 4 + PI / 8) for k in range(8)]
for k in range(8):
    p0, p1 = V8[k], V8[(k + 1) % 8]
    if k == 7:   # south face (v7 -> v0): leave the gate
        wall_seg(p0, (-12, 79), WHT, WT, 'stone_dark', WB, 'out'); wall_seg((12, 79), p1, WHT, WT, 'stone_dark', WB, 'out')
    elif k == 3: # north face (v3 -> v4)
        wall_seg(p0, (12, -79), WHT, WT, 'stone_dark', WB, 'out'); wall_seg((-12, -79), p1, WHT, WT, 'stone_dark', WB, 'out')
    else: wall_seg(p0, p1, WHT, WT, 'stone_dark', WB, 'out')
for v in V8: round_tower(v, 5.23, 15.5, base=WB); LAYOUT['wallTowers'].append([round(v[0], 3), round(v[1], 3)])
def gate(zc, sgn):
    for sx in (-8, 8): sq_tower((sx, zc), 0, 8.5, 16.5, base=WB)
    b.push((0, 0, zc), 0)
    for i in range(14):
        t0, t1 = i * PI / 14, (i + 1) * PI / 14
        pts = [(3.0 * cos(t0), 3.0 * sin(t0)), (6.0 * cos(t0), 6.0 * sin(t0)), (6.0 * cos(t1), 6.0 * sin(t1)), (3.0 * cos(t1), 3.0 * sin(t1))]
        b.prism('limestone' if i % 2 else 'stone_dark', pts, -1.5, 1.5, 'xy', off=(0, 3.0, 0))
    for sx in (-3.5, 3.5): b.box('stone_dark', (sx, 1.4, 0), (1.0, 3.2, 3.0), skip=('-y',))
    b.box('stone_dark', (0, 7.9, 0), (8, 1.5, 2.9))
    b.box('void', (0, 2.6, -.2 * sgn), (6, 5.2, .2))
    b.pop()
    for sx in (-8, 8): banner((sx, 8, zc - sgn * 4.9), 0 if sgn < 0 else PI, 1.8, 5.0, 'banner_s' if sx < 0 else 'banner_c', 'emblem_d')
gate(-79.0, -1); gate(79.0, 1)
# south forecourt (semicircular approach on the map) - limestone so the cobble deck bounds stay exact
pts = [(15 * sin(t), 80 + 15 * cos(t)) for t in np.linspace(-PI / 2, PI / 2, 17)]
b.prism('limestone', pts, -.55, 0, 'xz')
for sx in (-9, 9):
    b.frus('iron', (sx, 0, 88), .1, .07, 3.4, 6, cap0=False); b.box('lantern', (sx, 3.6, 88), (.32, .45, .32))

# ===================================================================== SLUM (west, outside the wall)
dirt_c = (-103.5, -.275, -43.0)
b.box('dirt', dirt_c, (47.0, .55, 118.0), skip=('-y',))
def slum_house(x, z, yaw, w, d):
    h = rng.uniform(2.3, 2.9)
    LAYOUT['slum'].append(dict(x=round(float(x), 3), z=round(float(z), 3), yaw=round(float(yaw), 4), w=round(float(w), 3), d=round(float(d), 3), h=round(float(h), 3)))
    b.push((x, 0, z), yaw)
    b.box('wood', (0, h / 2, 0), (w, h, d), skip=('-y', '+y'))
    b.prism('timber', [(-d / 2 - .5, 0), (d / 2 + .5, 0), (0, 1.5)], -w / 2 - .5, w / 2 + .5, 'zy', off=(0, h, 0))
    b.box('timber', (rng.uniform(-w / 4, w / 4), 1.0, d / 2 + .03), (.9, 2.0, .08), skip=('-z',))
    if rng.random() < .4: b.box('timber', (w * .3, h + 1.2, -d * .15), (.6, 1.6, .6), skip=('-y',))
    b.pop()
for xi in np.arange(-125, -90, 6.2):
    for zi in np.arange(-100, 12, 6.0):
        if rng.random() < .22: continue
        slum_house(xi + rng.uniform(-.8, .8), zi + rng.uniform(-.8, .8), rng.choice([0, PI / 2, PI, -PI / 2]) + rng.uniform(-.12, .12), rng.uniform(3.8, 5.2), rng.uniform(3.4, 4.6))
# ===================================================================== CLIFF
GX = np.arange(-90, 90.1, 2.0); GZ = np.arange(-200, -80.9, 2.0)
def ramp_y(z): return np.clip(PY * (-82 - z) / 28.0, 0, PY)
H = np.zeros((len(GX), len(GZ)))
for i, x in enumerate(GX):
    for j, z in enumerate(GZ):
        dist = np.hypot(max(abs(x) - 58, 0), max(z + 110, 0)); s = np.clip(1 - dist / 12.0, 0, 1)
        h = PY * s ** .8
        if 0 < s < 1:
            h = .55 * h + .45 * np.round(h / 4) * 4
            h += (rng.random() - .5) * 3.2 * 4 * s * (1 - s)
        if s >= 1: h = PY
        h = max(h, 0)
        if abs(x) < 6.5 and z > -112: h = min(h, ramp_y(z) - .4)
        H[i, j] = max(h, 0)
SK = (PY + .1) / PY
for i in range(len(GX) - 1):
    for j in range(len(GZ) - 1):
        hs = [H[i, j], H[i + 1, j], H[i + 1, j + 1], H[i, j + 1]]
        if max(hs) < .05: continue
        V = np.array([[GX[i], hs[0], GZ[j]], [GX[i + 1], hs[1], GZ[j]], [GX[i + 1], hs[2], GZ[j + 1]], [GX[i], hs[3], GZ[j + 1]]])
        V[:, 1] = -.1 + V[:, 1] * SK                    # base sits exactly on the grass plane (y=-0.1): no lip, no gap
        plateau = min(hs) > PY - .01
        for tri in ([0, 1, 2], [0, 2, 3]):
            if all(hs[t] < .01 for t in tri): continue    # coplanar with grass -> would z-fight
            b.surface('stone_dark' if plateau else 'rock', V, [tri])
def hat(x, z):
    i = int(np.clip(round((x - GX[0]) / 2), 0, len(GX) - 1)); j = int(np.clip(round((z - GZ[0]) / 2), 0, len(GZ) - 1)); return H[i, j]
b.prism('stone_dark', [(-82, -.6), (-82, 0), (-110, PY), (-110, -.6)], -5.0, 5.0, 'zy')
ang = np.arctan2(PY, 28.0); Lr = np.hypot(PY, 28.0)
for sx in (-4.7, 4.7): b.box('limestone', (sx, PY / 2 + .55, -96), (.9, 1.3, Lr), R=Rx(ang))
for k in range(8):
    t = (k + .5) / 8; z = -82 - 28 * t; y = PY * t
    for sx in (-5.2, 5.2): b.box('stone_dark', (sx, y / 2, z), (.6, y + .3, 1.4), skip=('-y',))
# forests: cliff ridge + plateau edge + eastern Mistwood
PINE_KIND[0] = 'cliff'
for _ in range(220):
    x = rng.uniform(-70, 70); z = rng.uniform(-135, -88); h = hat(x, z)
    if abs(x) < 9 or h < 1.5 or h > PY - 1.0: continue
    pine(x, -.1 + h * SK - .2, z, rng.uniform(.8, 1.5))
PINE_KIND[0] = 'plateau'
for x in np.concatenate([np.arange(-56, -14, 5.5), np.arange(14, 56, 5.5)]):
    pine(x + rng.uniform(-1, 1), PY - .1, -110.8 + rng.uniform(-.5, .5), rng.uniform(1.0, 1.5))
for z in np.arange(-120, -164, -7):
    for sx in (-1, 1): pine(sx * (52 + rng.uniform(-1, 2)), PY - .1, z, rng.uniform(1, 1.4))
PINE_KIND[0] = 'forest'
for _ in range(240):
    x = rng.uniform(96, 215); z = rng.uniform(-140, 80)
    pine(x, -.1, z, rng.uniform(.9, 1.6), low=True)

# ===================================================================== CITADEL (octagonal ward, round corner towers, per map)
FZ, BZ_ = -114.0, -168.0
CH = 9.0
OUT = (0.0, -140.0)
cit = [(-12, FZ), (-30, FZ), (-44, FZ - 14), (-44, -152), (-30, BZ_), (30, BZ_), (44, -152), (44, FZ - 14), (30, FZ), (12, FZ)]
for p0, p1 in zip(cit[:-1], cit[1:]): wall_seg(p0, p1, CH, 3, 'stone_dark', PY, 'out', origin=OUT)
for p in [(-30, FZ), (30, FZ), (-44, FZ - 14), (44, FZ - 14), (-44, -152), (44, -152), (-30, BZ_), (30, BZ_), (0, BZ_)]:
    round_tower(p, 4.2, 17, base=PY); LAYOUT['citadelTowers'].append([p[0], p[1]])
for sx in (-8, 8): sq_tower((sx, FZ), 0, 8, 24, base=PY)
b.push((0, PY, FZ), 0)
for i in range(16):
    t0, t1 = i * PI / 16, (i + 1) * PI / 16
    pts = [(4 * cos(t0), 4 * sin(t0)), (6.6 * cos(t0), 6.6 * sin(t0)), (6.6 * cos(t1), 6.6 * sin(t1)), (4 * cos(t1), 4 * sin(t1))]
    b.prism('limestone' if i % 2 else 'stone_dark', pts, -1.8, 1.8, 'xy', off=(0, 5, 0))
b.box('stone_dark', (-3.5, 2.6, 0), (1.0, 5.4, 3.6), skip=('-y',)); b.box('stone_dark', (3.5, 2.6, 0), (1.0, 5.4, 3.6), skip=('-y',))
b.box('stone_dark', (0, 11.6, 0), (8.6, 2.8, 3.4)); b.box('stone_dark', (0, 13.4, 0), (9.6, .8, 3.6))
b.box('void', (0, 4.2, -2.4), (8, 8.4, .3), skip=('-z',))
for x in np.arange(-3.6, 3.7, .6):
    hh = np.sqrt(max(16 - x * x, 0)) + 5; b.box('iron', (x, hh / 2 + .1, 1.55), (.09, hh, .09))
for yy in (2.2, 4.4, 6.6):
    half = np.sqrt(max(16 - max(yy - 5, 0) ** 2, 0)); b.box('iron', (0, yy, 1.55), (2 * half - .2, .1, .1))
b.pop()
banner((-8, PY + 11, FZ + 4.1), 0, 3.4, 11, 'banner_s', 'emblem_l')
banner((8, PY + 11, FZ + 4.1), 0, 3.4, 11, 'banner_c', 'emblem_d')
def hall(pos, yaw, w, d, h):
    b.push(pos, yaw)
    b.box('limestone', (0, h / 2, 0), (w, h, d), skip=('-y', '+y')); b.box('stone_dark', (0, .4, 0), (w + .4, .8, d + .4), skip=('-y',))
    b.prism('slate', [(-d / 2 - .8, 0), (d / 2 + .8, 0), (0, h * .55)], -w / 2 - .8, w / 2 + .8, 'zy', off=(0, h, 0))
    for sx in np.linspace(-w / 2 + 2, w / 2 - 2, max(2, int(w / 3.5))):
        b.box('glass', (sx, h * .55, d / 2 + .05), (.9, 1.6, .1), skip=('-z',)); b.box('timber', (sx, h * .55, d / 2 + .02), (1.2, 1.9, .08), skip=('-z',))
    b.pop()
for x, z in [(-31, -126), (31, -126), (-33, -146), (33, -146), (-24, -158), (24, -158)]:
    _hy = 0 if rng.random() < .5 else PI; LAYOUT['halls'].append(dict(x=x, z=z, yaw=_hy, w=12, d=9, h=7.5)); hall((x, PY, z), _hy, 12, 9, 7.5)
TY = PY + 4.5
b.box('stone_dark', (0, PY + 2.25, -148), (50, 4.5, 36), skip=('-y',))
wall_seg((-25, -130), (-5.5, -130), 1.2, 1.4, 'stone_dark', TY, 'both', .9)
wall_seg((5.5, -130), (25, -130), 1.2, 1.4, 'stone_dark', TY, 'both', .9)
wall_seg((-25, -130), (-25, -166), 1.2, 1.4, 'stone_dark', TY, 'both', .9)
wall_seg((25, -130), (25, -166), 1.2, 1.4, 'stone_dark', TY, 'both', .9)
wall_seg((-25, -166), (25, -166), 1.2, 1.4, 'stone_dark', TY, 'both', .9)
for k in range(15):
    h_ = (k + 1) * 0.3
    b.box('limestone', (0, PY + h_ / 2, -124.0 - (k + .5) * 0.4), (9, h_, .4), skip=('-y',))
for p in [(-25, -130), (25, -130), (-25, -166), (25, -166)]:
    b.frus('stone_dark', (p[0], TY, p[1]), 3.6, 3.4, 12, 12, cap0=False)
    b.frus('stone_dark', (p[0], TY + 12, p[1]), 4.3, 4.3, .8, 12)
    b.frus('slate', (p[0], TY + 12.8, p[1]), 4.2, .1, 4.5, 12, cap0=False)
SX, SZ, DR = 0.0, -148.0, 15.0
b.frus('limestone', (SX, TY, SZ), DR + 2.6, DR + 2.2, 1.5, 28, cap0=False)
b.frus('stone_dark', (SX, TY + 1.5, SZ), DR, DR, 11, 32, cap0=False, cap1=False)
for k in range(16):
    a = k * 2 * PI / 16
    b.push((SX + DR * sin(a), TY + 1.5, SZ + DR * cos(a)), a)
    b.box('limestone', (0, 5.5, .3), (1.1, 11, 1.2), skip=('-y', '+y'))
    if k % 2 == 0: b.box('glass', (0, 5.6, .72), (1.8, 4.2, .15), skip=('-z',))
    b.pop()
b.frus('limestone', (SX, TY + 12.5, SZ), DR + 1.0, DR + .8, 1.2, 32, cap0=False)
b.sph('slate', (SX, TY + 13.7, SZ), DR + .6, 32, 12, top_only=True, rib=.035)
b.frus('stone_dark', (SX, TY + 13.7 + DR + .5, SZ), 2.2, 2.0, 3.0, 12, cap0=False)
b.frus('slate', (SX, TY + 13.7 + DR + 3.5, SZ), 2.4, .05, 3.4, 12, cap0=False)
b.frus('iron', (SX, TY + 13.7 + DR + 6.9, SZ), .08, .05, 2.4, 5, cap0=False)
for sx in np.linspace(-6, 6, 5): b.frus('limestone', (sx, TY + 1.5, SZ + DR + 1.6), .6, .55, 7.2, 10, cap0=False)
b.box('limestone', (0, TY + 8.9, SZ + DR + 1.6), (14.4, 1.0, 3.2))
b.prism('limestone', [(-7.4, 0), (7.4, 0), (0, 2.6)], SZ + DR, SZ + DR + 3.2, 'xy', off=(0, TY + 9.4, 0))
b.box('void', (0, TY + 5.0, SZ + DR + .1), (4, 6.5, .2), skip=('-z',))

if __name__ == '__main__':
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else 'greystone_raw.glb'
    r = write_glb(b, out)
    print('bytes', r['total'], '| tris', r['tris'], '| culled:', r['fstats'])
    for p in r['prims']: print('  %-11s verts %6d tris %6d %s' % p)
    print('texture KB:', {k: v // 1024 for k, v in r['tex_bytes'].items()})
