"""第 16 層怪物雕塑。用法：python3 bake-creatures.py <輸出資料夾>（需要 numpy、scipy、scikit-image、fast-simplification）"""
import sys, numpy as np
from sculpt import Clay, bake, rgb, noise
BONE, FLESH, CLAW = 0xe2d6b4, 0x94564e, 0x231d14
SK = dict(croc=(0x737552, 0xc9bf95, 0x535a40), king=(0x4c5b49, 0xb9aa78, 0x2f3a30))
def mottled(seed, amt=.16, scale=1.):
    n = noise((96, 96, 96), 1.5, seed)
    def f(P, N, C, occ):
        q = (P * 26 * scale).astype(int) % 96; m = n[q[:, 0], q[:, 1], q[:, 2]]; C[:, :3] *= (1 + amt * m)[:, None]; return C
    return f
def moss(seed):
    n = noise((96, 96, 96), 1.6, seed)
    def f(P, N, C, occ):
        q = (P * 30).astype(int) % 96; m = np.clip((n[q[:, 0], q[:, 1], q[:, 2]] + N[:, 1] * 1.3 - 1.15) * 2.2 + (1 - occ) * .8, 0, 1) * (N[:, 1] > .1); C[:, :3] += (rgb(0x66743a) - C[:, :3]) * (m * .85)[:, None]; C[:, 3] += (.95 - C[:, 3]) * m; return C
    return f
def body(kind, tris):
    top, belly, plate = SK[kind]; king = kind == 'king'; c = Clay([-1.02, -.12, -4.1], [1.02, 1.32, 1.95], .0165); r = np.random.default_rng(5)
    P = [[1.66, .2, .15, .13, .53], [1.54, .3, .22, .2, .52], [1.38, .37, .27, .26, .51], [1.1, .42, .31, .31, .49], [.7, .52, .36, .36, .48], [.2, .66, .42, .4, .48], [-.2, .68, .43, .41, .48], [-.6, .6, .4, .37, .49], [-1., .46, .35, .3, .5], [-1.5, .34, .31, .26, .5], [-2.2, .22, .27, .22, .5], [-3., .11, .2, .16, .5], [-3.7, .045, .1, .08, .5], [-4., .02, .04, .04, .5]]
    c.loft(P, top, belly, power=2.25, split=.02, rough=.64); Q = np.array(sorted(P)); at = lambda z, i: np.interp(z, Q[:, 0], Q[:, i])
    for k in (-1, 1):
        c.ell([k * .4, .47, .82], [.2, .24, .3], top, .12); c.ell([k * .43, .47, -.88], [.22, .25, .34], top, .12)
        for i in range(4): c.cap([k * at(1.35 - i * .1, 1) * .98, .3, 1.35 - i * .1], [k * at(1.3 - i * .1, 1) * .93, .68, 1.29 - i * .1], .022, .012, top, .05) # 頸部皺褶
        for i in range(9): z = .55 - i * .13; w = at(z, 1); c.cap([k * w * .97, .56, z], [k * w * .8, .25, z - .05], .02, .02, top, .06) # 肋
    for i in range(30): z = 1.3 - i * .092; w = at(z, 1); c.cap([-w * .55, .5 - at(z, 3) * .87, z], [w * .55, .5 - at(z, 3) * .87, z], .018, .018, belly, .02) # 腹鱗
    B = 1.5 if king else 1.
    for i in range(23): # 背甲：帶稜骨板
        z = 1.5 - i * .125
        if z < -1.3: break
        for q in ((-.86, -.6, -.36, -.12, .12, .36, .6, .86) if i % 2 else (-.74, -.48, -.24, 0, .24, .48, .74)):
            if z > 1.05 and abs(q) > .55: continue
            w, u = at(z, 1), at(z, 2); x, y = q * w, .5 + u * (1 - abs(q) ** 2.25) ** (1 / 2.25); a = -q * 1.05; s = (1 - abs(q) * .3) * r.uniform(.85, 1.12); h = .05 * B * s
            c.ell([x, y - .004, z], [.066 * s, .026 * B, .06], plate, .02, rot=(0, 0, a), rough=.62); c.cap([x, y + .008, z + .05], [x - np.sin(a) * h * 1.2, y + np.cos(a) * h * 1.25, z - .035], .02, .009, plate, .015, rough=.6)
            if king and r.random() < .3 and abs(q) < .6: c.horn([[x, y, z], [x - np.sin(a) * .1, y + .12, z - .02], [x - np.sin(a) * .16, y + .19 * s, z - .13]], .034, .005, BONE if r.random() < .3 else plate, .02, n=4, rough=.5)
    for i in range(27): # 尾鬣：雙排合成單排
        z = -1.28 - i * .098; sp = at(z, 1) * max(0, .62 - i * .05); hh = (.17 if i < 14 else .19) * (1 - i / 34) * (1.35 if king else 1)
        for k in (-1, 1) if sp > .02 else (0,): y = .5 + at(z, 2) * .9; c.horn([[k * sp, y - .02, z + .04], [k * sp * 1.12, y + hh * .7, z + .01], [k * sp * 1.18, y + hh, z - .075]], .045, .008, plate, .025, n=4, flat=(0, 2.1), rough=.55)
        for k in (-1, 1): c.cap([k * at(z, 1) * .95, .62, z], [k * at(z, 1) * .92, .34, z - .02], .013, .013, top, .03)
    if king:
        for a, b in (([.5, .82, .4], [.66, .5, .02]), ([.42, .87, .3], [.63, .55, -.12]), ([-.6, .72, -.3], [-.62, .4, -.62])): c.cap(a, b, .012, .012, 0x8f6a5a, .02, cut=True) # 舊疤
        c.paint(moss(8))
    return c.warp(.0032, 1.2, 3).paint(mottled(4, .15)).mesh(tris)
def teeth(c, xs, zs, y, sgn, big, size=1.):
    for i, (x, z) in enumerate(zip(xs, zs)):
        l = (.075 + .035 * (i % 3 == 1) + (.045 if i in big else 0)) * size
        for k in (-1, 1): c.horn([[k * x, y - sgn * .02, z], [k * (x + .012), y + sgn * l * .5, z + .004], [k * (x + .004), y + sgn * l, z - .012]], .021 + (.006 if i in big else 0), .004, BONE, .008, n=4, rough=.3)
def upper(kind, tris):
    top, belly, plate = SK[kind]; king = kind == 'king'; c = Clay([-.62, -.24, -.42], [.62, .98 if king else .52, 1.68], .0098); r = np.random.default_rng(2)
    P = [[-.36, .25, .16, .16, .05], [-.12, .33, .2, .15, .05], [.1, .385, .22, .1, .05], [.3, .36, .215, .075, .05], [.46, .275, .165, .06, .045], [.64, .235, .13, .055, .04], [.82, .2, .115, .05, .035], [1., .178, .105, .05, .03], [1.16, .172, .1, .05, .03], [1.3, .205, .115, .055, .03], [1.44, .195, .115, .055, .03], [1.55, .12, .08, .05, .025], [1.6, .05, .04, .03, .02]]
    c.loft(P, top, belly, power=2.6, split=-.2, rough=.6); Q = np.array(P); at = lambda z, i: np.interp(z, Q[:, 0], Q[:, i])
    for k in (-1, 1):
        c.ell([k * .205, .245, .2], [.13, .118, .2], top, .05); c.cap([k * .13, .3, .4], [k * .19, .335, .1], .03, .04, plate, .035) # 眉脊
        c.ell([k * .325, .268, .245], [.07, .056, .082], 0x17140d, .012, cut=True, rough=.2) # 眼窩
        c.horn([[k * .27, .27, .355], [k * .345, .375, .25], [k * .27, .285, .12]], .02, .022, plate, .018, n=8); c.horn([[k * .28, .26, .35], [k * .35, .185, .25], [k * .28, .26, .13]], .017, .017, top, .018, n=8) # 上下眼瞼
        c.ell([k * .33, .05, .04], [.1, .15, .2], top, .08); c.ell([k * .085, .14, 1.43], [.062, .045, .085], top, .035); c.ell([k * .062, .178, 1.45], [.026, .02, .04], 0x0c0a07, .012, cut=True) # 顎肌、鼻孔
        for i in range(12): z = .36 + i * .104; c.ell([k * at(z, 1) * .97, -.004, z], [.03, .034, .05], top if i % 2 else belly, .026) # 唇緣起伏
        for i in range(7): z = .48 + i * .13; c.cap([k * .09 * (1 - i * .06), .035 + at(z, 2) * .97, z + .05], [k * .1 * (1 - i * .06), .045 + at(z, 2) * 1.04, z - .035], .017, .01, plate, .022)
        for i in range(5): c.cap([k * (.1 + i * .05), .245 - i * .012, -.1], [k * (.11 + i * .052), .285 - i * .015, -.2], .034, .014, plate, .025)
    for i in range(46): z = r.uniform(.4, 1.3); x = r.uniform(-.8, .8) * at(z, 1); c.ell([x, .035 + at(z, 2) * (1 - abs(x / at(z, 1)) ** 2.6) ** .385, z], [.024, .012, .028], top, .014)
    c.cap([0, .25, .42], [0, .16, .95], .035, .02, top, .06); c.ell([0, -.1, .72], [.15, .085, .8], FLESH, .02, cut=True, rough=.3)
    for i in range(9): z = .2 + i * .13; c.cap([-.1, -.022, z], [.1, -.022, z], .008, .008, FLESH, .012, rough=.3)
    zs = [.4, .5, .6, .7, .8, .9, 1., 1.1, 1.2, 1.3, 1.39, 1.47]; teeth(c, [at(z, 1) * .9 for z in zs], zs, -.02, -1, (3, 4, 9));
    for k in (-1, 1): c.horn([[k * .06, -.02, 1.555], [k * .06, -.07, 1.57], [k * .056, -.115, 1.56]], .02, .004, BONE, .008, n=3, rough=.3)
    if king:
        for i in range(9): # 骨冠
            a = np.pi + i / 8 * np.pi; m = abs(i - 4); H = (.66 - m * .075) * (.55 if i == 6 else 1); x, z = np.cos(a) * .33, np.sin(a) * .3 + .02; o = 1.32 if m > 1 else 1.18
            c.horn([[x, .16, z], [x * o * 1.1, .2 + H * .55, z * 1.35 - .03], [x * o * .98, .22 + H, z * 1.5 - .02 + .06 * (m < 2)]], .064, .02 if i == 6 else .006, BONE, .03, n=7, rough=.45)
            for q in range(3): c.ring([x * (1 + .06 * q), .25 + q * .035, z * (1.04 + .05 * q)], .058 - q * .004, .007, 0xa8976c, .01)
        for k in (-1, 1): c.horn([[k * .22, .32, .12], [k * .3, .42, .06], [k * .33, .5, -.06]], .036, .006, BONE, .02, n=5); c.horn([[k * .37, .06, .05], [k * .47, .07, -.03], [k * .52, .12, -.17]], .042, .006, BONE, .025, n=5)
        for i, z in enumerate((.56, .72, .88)): c.horn([[0, .16 - i * .02, z], [0, .22 - i * .02, z - .02], [0, .27 - i * .035, z - .08]], .032, .006, BONE if i == 0 else plate, .022, n=4)
        c.cap([.33, .4, .4], [.2, .12, .62], .013, .01, 0xa06a58, .012, cut=True); c.cap([.27, .33, .43], [.15, .13, .68], .011, .009, 0xa06a58, .012, cut=True); c.paint(moss(12))
    def mouth(P_, N, C, occ): m = ((N[:, 1] < -.35) & (np.abs(P_[:, 0]) < np.interp(P_[:, 2], Q[:, 0], Q[:, 1]) * .78) & (P_[:, 2] > .2) & (np.abs(P_[:, 1]) < .04) & (C[:, 0] < .8)); C[m, :3] = rgb(FLESH); C[m, 3] = .3; return C
    return c.warp(.0016, 1.1, 6).paint(mouth).paint(mottled(9, .13)).mesh(tris)
def jaw(kind, tris):
    top, belly, plate = SK[kind]; c = Clay([-.5, -.36, -.36], [.5, .18, 1.6], .0098)
    P = [[-.3, .22, .05, .16, -.06], [-.1, .31, .06, .19, -.06], [.12, .35, .055, .18, -.06], [.32, .3, .045, .15, -.055], [.55, .225, .045, .12, -.05], [.8, .185, .045, .1, -.045], [1.05, .155, .045, .09, -.04], [1.25, .165, .05, .095, -.035], [1.4, .14, .045, .075, -.035], [1.49, .06, .03, .04, -.035]]
    c.loft(P, belly, None, power=2.5, rough=.5); Q = np.array(P); at = lambda z, i: np.interp(z, Q[:, 0], Q[:, i])
    for k in (-1, 1):
        for i in range(11): z = .3 + i * .108; c.ell([k * at(z, 1) * .97, -.03, z], [.03, .035, .05], top if i % 2 else belly, .025)
        c.ell([k * .29, -.09, .06], [.1, .13, .2], top, .07)
        for i in range(8): z = .15 + i * .14; c.cap([k * at(z, 1) * .9, -.1, z], [0, -.05 - at(z, 3) * .93, z - .03], .012, .012, belly, .02)
    c.ell([0, .03, .62], [.15, .05, .72], FLESH, .02, cut=True, rough=.3); c.ell([0, -.035, .5], [.105, .038, .5], 0xa8625a, .02, rough=.28); c.cap([0, .008, .05], [0, .0, .9], .007, .005, 0x7a302c, .015, cut=True)
    zs = [.45, .55, .65, .75, .85, .95, 1.05, 1.15, 1.25, 1.35]; teeth(c, [at(z, 1) * .95 for z in zs], zs, .005, 1, (4, 8), .72)
    def mouth(P_, N, C, occ): m = (N[:, 1] > .3) & (np.abs(P_[:, 0]) < np.interp(P_[:, 2], Q[:, 0], Q[:, 1]) * .74) & (P_[:, 1] < .02) & (P_[:, 2] > .1) & (C[:, 0] < .8); C[m, :3] = rgb(0x9c5a52); C[m, 3] = .3; return C
    return c.warp(.0016, 1.1, 7).paint(mouth).paint(mottled(10, .12)).mesh(tris)
def limb(tris, L, prof, top=0x6a6e4c, belly=0xa9a27a, plate=0x39452a, scutes=0, h=.009, seed=1, extra=None):
    """肢段：+Y 為遠端，長度 L，中心在原點"""
    m = max(max(p[1:]) for p in prof) + .06; c = Clay([-m, -L / 2 - m, -m], [m, L / 2 + m, m], h); n = len(prof); y = [(-.5 + p[0]) * L for p in prof]
    for i in range(n - 1): c.cap([0, y[i], 0], [0, y[i + 1], 0], prof[i][1], prof[i + 1][1], top, .05, rough=.62)
    r = np.random.default_rng(seed)
    for i in range(scutes): t = r.random(); a = r.uniform(0, 6.283); R = np.interp(t, [p[0] for p in prof], [p[1] for p in prof]); d = np.array([np.cos(a), 0, np.sin(a)]); q = d * R * .97 + [0, (t - .5) * L, 0]; c.cap(q, q + d * R * .16 + [0, L * .06, 0], R * .13, R * .05, plate, R * .1, rough=.6)
    if extra: extra(c)
    return c.warp(.0012, 1.1, seed).paint(mottled(seed, .14)).mesh(tris)
def foot(tris, toes=5, web=False, top=0x6a6e4c, claw=CLAW, L=.24, w=.12, wide=.95):
    c = Clay([-.36, -.05, -.24], [.36, .26, .52], .0078); c.ell([0, .075, .0], [w, .07, .14], top, .03); c.cap([0, .2, -.05], [0, .08, -.02], w * .72, w * .8, top, .06)
    for i in range(toes):
        a = (i - (toes - 1) / 2) / max(1, (toes - 1) / 2) * wide; l = L * (1 - abs(a) * .22); d = np.array([np.sin(a), 0, np.cos(a)]); p = [d * .07 + [0, .07, 0], d * (l * .6) + [0, .075, 0], d * l + [0, .032, 0]]; c.horn(p, .036, .024, top, .025, n=5); c.ell(d * l * .62 + [0, .058, 0], [.03, .032, .035], top, .02)
        if claw: c.horn([d * l + [0, .042, 0], d * (l + .06) + [0, .052, 0], d * (l + .1) + [0, .008, 0]], .021, .004, claw, .006, n=4, rough=.3)
        else: c.ell(d * (l + .01) + [0, .03, 0], [.04, .026, .04], top, .02)
        if web and i: b = (i - 1 - (toes - 1) / 2) / ((toes - 1) / 2) * wide; c.cap([np.sin((a + b) / 2) * .08, .04, np.cos((a + b) / 2) * .08], [np.sin((a + b) / 2) * l * .84, .024, np.cos((a + b) / 2) * l * .84], .045, .06, top, .02, flat=(1, 4.5))
    return c.warp(.001, 1.1, 3).paint(mottled(3, .14)).mesh(tris)
def gold(tris):
    c = Clay([-.55, -.12, -.6], [.55, .16, .6], .008); c.ring([0, 0, 0], .37, .036, 0xd8a640, .01, sq=(1, 1.22), rough=.3)
    for s in (-1, 1): c.ring([0, s * .034, 0], .375, .012, 0xf0c866, .006, sq=(1, 1.22), rough=.22)
    for i in range(18): a = i / 18 * 6.283; c.ell([np.cos(a) * .41, 0, np.sin(a) * .5], [.018, .018, .018], 0xf0c866, .006, rough=.22)
    c.ell([0, .01, .485], [.066, .062, .038], 0xa3241e, .008, rough=.12); c.ring([0, .01, .475], .074, .014, 0xf0c866, .006, rot=(1.57, 0, 0), rough=.25)
    c.slab([.33, 0, -.33], [.09, .2, .05], 0x4a3416, .012, rot=(0, .75, .3), cut=True); c.cap([-.3, .06, .4], [-.34, -.07, .36], .014, .014, 0x4a3416, .008, cut=True)
    def grime(P, N, C, occ): C[:, :3] *= (.55 + .45 * occ)[:, None]; return C
    return c.warp(.0022, 1.3, 5).paint(grime).mesh(tris, ao=.7)
def g_torso(tris):
    top, belly, plate = SK['croc']; c = Clay([-.75, .62, -.55], [.75, 2.5, .62], .0135)
    c.loft([[.72, .24, .2, .22, 0], [.95, .33, .26, .26, 0], [1.25, .4, .34, .29, .02], [1.55, .44, .34, .3, .02], [1.85, .46, .31, .3, 0], [2.08, .34, .26, .26, .02], [2.3, .24, .24, .22, .07], [2.42, .2, .2, .2, .12]], top, None, axis=1, power=2.2, k=.03)
    for k in (-1, 1): c.ell([k * .44, 1.96, -.02], [.2, .19, .2], top, .08); c.ell([k * .2, 1.78, .22], [.2, .15, .12], belly, .06); c.ell([k * .24, .92, .02], [.18, .2, .2], top, .08); c.cap([k * .12, 2.3, -.12], [k * .4, 2.02, -.18], .09, .1, top, .07)
    for i in range(12): y = .85 + i * .115; w = np.interp(y, [.85, 1.5, 2.2], [.2, .3, .16]); z = np.interp(y, [.72, .95, 1.25, 1.55, 1.85, 2.08, 2.3], [.2, .26, .36, .36, .31, .28, .31]); c.cap([-w, y, z * .9], [w, y, z * .9], .042, .042, belly, .025)
    for i in range(13): # 背脊
        y = 2.3 - i * .125; z = -np.interp(y, [.72, .95, 1.25, 1.55, 1.85, 2.08, 2.3], [.22, .26, .27, .28, .3, .24, .15])
        for q in (-.2, 0, .2): c.horn([[q, y, z + .02 + abs(q) * .25], [q * 1.1, y + .02, z - .08 + abs(q) * .25], [q * 1.1, y - .05, z - .15 + abs(q) * .3]], .045, .008, plate, .025, n=4)
    def bel(P, N, C, occ): m = np.clip((N[:, 2] - .35) * 3, 0, 1) * (np.abs(P[:, 0]) < .34); C[:, :3] += (rgb(belly) - C[:, :3]) * m[:, None]; return C
    return c.warp(.002, 1.2, 2).paint(bel).paint(mottled(2, .13)).mesh(tris)
def g_tail(tris):
    top, belly, plate = SK['croc']; c = Clay([-.36, -.75, -1.85], [.36, .4, .22], .0125); P = [[.12, .24, .22, .22, 0], [-.35, .2, .2, .18, -.1], [-.8, .135, .15, .13, -.3], [-1.3, .07, .09, .08, -.46], [-1.75, .02, .03, .03, -.5]]; c.loft(P, top, belly, k=.02); Q = np.array(P[::-1])
    for i in range(15): z = -.02 - i * .11; y = np.interp(z, Q[:, 0], Q[:, 4] + Q[:, 2] * .9); H = .15 * (1 - i / 19); [c.horn([[k, y - .02, z + .03], [k * 1.1, y + H * .7, z], [k * 1.15, y + H, z - .08]], .04, .007, plate, .02, n=4, flat=(0, 1.7)) for k in ((-.07, .07) if i < 6 else (0,))]
    return c.warp(.0015, 1.2, 3).paint(mottled(3, .13)).mesh(tris)
IRON, RUST, WOOD, LEATHER = 0x9a9f9e, 0x7c4a2c, 0x77583a, 0x54392a
def worn(seed, rust=.7, edge=.35):
    n = noise((96, 96, 96), 1.35, seed)
    def f(P, N, C, occ):
        q = (P * 34).astype(int) % 96; m = n[q[:, 0], q[:, 1], q[:, 2]]; metal = np.clip(1 - np.abs(C[:, :3] - rgb(IRON)).sum(1) * 3, 0, 1); a = np.clip((m - .5) * 1.6 + (1 - occ) * 1.1, 0, 1) * rust * metal; C[:, :3] += (rgb(RUST) * (1 + .25 * m)[:, None] - C[:, :3]) * a[:, None]; C[:, 3] += a * .35; C[:, :3] *= (1 + .06 * m)[:, None]; return C
    return f
def g_armor(tris):
    c = Clay([-.95, .52, -.62], [.95, 2.45, .72], .0125)
    prof = [[1.18, .45, .42, .36, .02], [1.4, .485, .43, .36, .02], [1.7, .53, .41, .37, .01], [1.92, .53, .36, .36, 0], [2.06, .43, .32, .31, .02]]
    c.loft(prof, IRON, None, axis=1, power=2.2, rough=.42, k=.01); c.loft([[y - .001, w - .032, u - .032, d - .032, q] for y, w, u, d, q in [[1.05, *prof[0][1:]], *prof[1:4], [2.2, *prof[4][1:]]]], RUST, None, axis=1, power=2.2, k=.01, cut=True, rough=.8)
    for k in (-1, 1): c.ell([k * .58, 1.93, 0], [.19, .23, .26], RUST, .02, cut=True, rough=.8) # 袖孔
    c.cap([0, 2.02, .33], [0, 1.2, .45], .03, .03, IRON, .03, rough=.38)
    for y, w, z in ((1.24, .3, .4), (1.98, .26, .33)): c.cap([-w, y, z * .93], [0, y - .03, z + .02], .02, .02, IRON, .015); c.cap([w, y, z * .93], [0, y - .03, z + .02], .02, .02, IRON, .015)
    for k in (-1, 1):
        for i in range(5): c.ell([k * (.16 + .055 * i), 1.28 + .0 * i, .415 - i * .028], [.017, .017, .017], 0xb8bdbb, .006, rough=.3)
        for i in range(3): c.ell([k * (.55 + i * .045), 2.06 - i * .095, 0], [.23 - i * .012, .15, .25 - i * .01], IRON, .006, rot=(0, 0, -k * (.35 + i * .18)), rough=.4); c.ring([k * (.6 + i * .05), 2.0 - i * .095, 0], .2 - i * .008, .013, IRON, .008, rot=(0, 0, -k * (.5 + i * .15)), rough=.35) # 三層肩甲
        c.horn([[k * .6, 2.16, 0], [k * .68, 2.34, 0], [k * .64, 2.44, 0]], .06, .006, IRON, .02, n=6, rough=.35); c.horn([[k * .7, 2.06, .1], [k * .82, 2.18, .13], [k * .82, 2.26, .13]], .04, .005, IRON, .015, n=5, rough=.35)
        c.ell([k * .52, 1.98, 0], [.17, .2, .19], RUST, .01, cut=True, rough=.8)
        for i in range(3): c.slab([k * (.2 + i * .13), .93 - i * .015, .3 - i * .1], [.075, .17, .02], LEATHER, .008, .02, rot=(-.16, k * (.25 + i * .42), 0), rough=.85); c.ell([k * (.2 + i * .13), .84 - i * .015, .335 - i * .1], [.02, .02, .02], IRON, .006, rough=.35)
    c.ring([0, 1.12, .0], .43, .058, LEATHER, .012, sq=(1, .87), rough=.8); c.ring([0, 1.155, .0], .455, .012, 0x3a261a, .006, sq=(1, .87)); c.ring([0, 1.085, .0], .455, .012, 0x3a261a, .006, sq=(1, .87))
    c.ell([0, 1.12, .41], [.12, .095, .045], 0xb48a3c, .01, rough=.35); c.ell([0, 1.12, .455], [.05, .06, .03], 0x6f4a1a, .01, cut=True); c.cap([.2, 1.92, .37], [-.05, 1.5, .47], .014, .012, 0x5a4030, .012, cut=True); c.cap([.27, 1.86, .36], [.05, 1.52, .46], .011, .01, 0x5a4030, .012, cut=True)
    c.slab([.34, 1.0, .12], [.11, .12, .09], LEATHER, .015, .04, rot=(0, .7, 0), rough=.9)
    return c.warp(.0016, 1.3, 4).paint(worn(3)).mesh(tris, ao=1.1)
def g_cloth(tris):
    c = Clay([-.32, .3, .1], [.32, 1.15, .52], .009)
    def f(x, y, z): w = .225 + (1.1 - y) * .03 + .012 * np.sin(y * 21); e = .33 + np.sin(x * 26 + y * 2) * .017 * (1.25 - y) * 1.4 + (1.1 - y) * -.03; b = .42 + .045 * np.sin(x * 23) + .03 * np.sin(x * 61 + 1); return np.maximum(np.maximum(np.abs(z - e) - .013, np.abs(x) - w), np.maximum(b - y, y - 1.1)) * .8
    c.add(f, [-.3, .34, .12], [.3, 1.1, .5], 0x702c28, .01, rough=.95)
    def trim(P, N, C, occ): b = np.clip(1 - (P[:, 1] - .42) / .5, 0, 1); C[:, :3] *= (1 - b * .45)[:, None]; m = np.abs(np.abs(P[:, 0]) - .19) < .013; C[m, :3] = rgb(0xb48f4a) * .9; return C
    return c.paint(trim).mesh(tris, ao=1.2)
def halberd(tris):
    c = Clay([-.4, -.62, -1.0], [.4, .62, 2.45], .0128); c.cap([0, 0, -.88], [0, 0, 1.95], .032, .03, WOOD, .01, rough=.8)
    for i in range(16): z = -.3 + i * .045; c.ring([0, 0, z], .034, .014, LEATHER, .01, rot=(1.57 + .3, 0, 0), rough=.9)
    c.cap([0, 0, 1.32], [0, 0, 1.92], .052, .046, IRON, .01, rough=.4); c.horn([[0, 0, 1.9], [0, 0, 2.15], [0, 0, 2.42]], .06, .004, IRON, .02, n=6, flat=(0, 2.4), rough=.3); c.cap([0, 0, -.98], [0, 0, -.84], .02, .045, IRON, .01, rough=.4)
    def blade(x, y, z): u, v = -y, z - 1.62; d = np.sqrt((u - .02) ** 2 + v ** 2) - .42; b = np.sqrt((u + .3) ** 2 + (v - .33) ** 2) - .27; e = np.sqrt((u + .3) ** 2 + (v + .33) ** 2) - .27; n1 = np.sqrt((u - .43) ** 2 + (v - .16) ** 2) - .03; s = np.maximum(np.maximum(d, .03 - u), -np.minimum(np.minimum(b, e), n1)); up = np.sqrt((u - .12) ** 2 + (v - .5) ** 2) - .29; lo = np.sqrt((u - .12) ** 2 + (v + .5) ** 2) - .29; s = np.maximum(s, -np.minimum(up, lo)); return np.maximum(s, np.abs(x) - .028 * np.clip((.44 - np.sqrt((u - .02) ** 2 + v ** 2)) * 5 + .1, .12, 1)) * .8
    c.add(blade, [-.06, -.46, 1.15], [.06, 0, 2.1], IRON, .012, rough=.32); c.horn([[0, .03, 1.62], [0, .22, 1.64], [0, .36, 1.5]], .055, .005, IRON, .015, n=6, flat=(0, 1.8), rough=.35)
    for z in (1.38, 1.86): c.ring([0, 0, z], .05, .015, IRON, .008, rot=(1.57, 0, 0), rough=.35)
    for i in range(5): a = i * 1.26; c.horn([[0, 0, 1.3], [np.cos(a) * .07, np.sin(a) * .07, 1.2], [np.cos(a) * .09, np.sin(a) * .09, 1.03]], .025, .01, 0x702c28, .01, n=4, rough=.95)
    return c.warp(.0008, 1.2, 4).paint(worn(6, .55)).mesh(tris)
def shield(tris):
    c = Clay([-.72, -.86, -.2], [.72, .86, .24], .0118)
    def disc(x, y, z): r = np.sqrt((x / 1) ** 2 + (y / 1.25) ** 2); return np.maximum(r - .56, np.abs(z - (.07 - r * r * .28)) - .032)
    c.add(disc, [-.58, -.72, -.16], [.58, .72, .14], WOOD, .01, rough=.85)
    for i in range(6): x = -.4 + i * .16; c.slab([x, 0, .1], [.007, .75, .12], 0x2c1f14, .008, .003, cut=True)
    c.ring([0, 0, -.018], .56, .042, IRON, .01, rot=(1.57, 0, 0), sq=(1, 1.25), rough=.4)
    for i in range(14): a = i / 14 * 6.283; c.ell([np.cos(a) * .56, np.sin(a) * .7, .02], [.022, .022, .022], 0xb8bdbb, .006, rough=.3)
    c.ell([0, 0, .07], [.17, .17, .11], IRON, .015, rough=.36); c.ring([0, 0, .06], .17, .02, IRON, .008, rot=(1.57, 0, 0)); c.horn([[0, 0, .15], [0, 0, .2], [0, 0, .235]], .04, .006, IRON, .015, n=3)
    for k in (-1, 1): c.cap([k * .2, 0, .06], [k * .53, 0, -.01], .035, .03, IRON, .01, flat=(2, 1.7)); c.cap([0, k * .2, .06], [0, k * .66, -.01], .035, .03, IRON, .01, flat=(2, 1.7))
    for a, b in (([-.36, .4, .08], [-.12, .16, .1]), ([.2, -.5, .06], [.34, -.2, .07]), ([-.3, -.42, .06], [-.2, -.2, .08])): c.cap(a, b, .014, .011, 0xb08a5a, .008, cut=True)
    return c.warp(.0014, 1.3, 4).paint(worn(9, .6)).mesh(tris)
def fist(tris, col=0x6a6e4c, claw=True):
    c = Clay([-.17, -.17, -.17], [.17, .17, .19], .0068); c.ell([0, 0, 0], [.075, .08, .085], col, .02)
    for i in range(4): y = .055 - i * .037; c.horn([[.03, y, -.05], [.1, y, .03], [.055, y, .09], [-.02, y, .08]], .024, .018, col, .012, n=6); (c.horn([[-.01, y, .085], [-.04, y, .08], [-.055, y, .055]], .012, .003, CLAW, .005, n=3, rough=.3) if claw else None)
    c.horn([[-.05, .02, -.04], [-.09, .04, .04], [-.03, .05, .095]], .028, .02, col, .015, n=5)
    return c.paint(mottled(5, .12)).mesh(tris)
F_T, F_B, F_D = 0x788a4a, 0xd0c79a, 0x4b5c34
def f_body(tris):
    c = Clay([-.66, .22, -.62], [.66, 1.62, .76], .0112); r = np.random.default_rng(4)
    c.ell([0, .72, -.05], [.41, .45, .42], F_T, .05, rot=(.35, 0, 0), rough=.3); c.ell([0, .64, .1], [.37, .38, .36], F_B, .05, rough=.34); c.ell([0, 1.08, .16], [.45, .22, .4], F_T, .09, rough=.3); c.ell([0, 1.08, .4], [.3, .13, .2], F_T, .07, rough=.3); c.ell([0, .96, .24], [.4, .12, .33], F_B, .06, rough=.34)
    for k in (-1, 1):
        c.ell([k * .25, 1.29, .2], [.155, .15, .165], F_T, .05, rough=.3); c.ell([k * .285, 1.315, .25], [.1, .108, .1], 0x14120c, .012, cut=True, rough=.2); c.cap([k * .15, 1.41, .3], [k * .36, 1.41, .24], .022, .022, F_D, .02); c.cap([k * .2, 1.2, .37], [k * .37, 1.22, .28], .018, .018, F_T, .02)
        c.horn([[k * .35, 1.22, .1], [k * .4, 1.02, -.12], [k * .3, .78, -.34]], .045, .02, F_D, .03, n=7); c.ell([k * .38, 1.05, -.03], [.03, .07, .06], 0x5a6a34, .02) # 背側褶、鼓膜
        c.ell([k * .36, .86, .06], [.14, .14, .15], F_T, .07); c.ell([k * .3, .5, -.08], [.19, .2, .23], F_T, .08); c.ell([k * .07, 1.17, .56], [.016, .012, .016], 0x14120c, .008, cut=True)
        for i in range(9): u = (i + .5) / 9; c.ell([k * (.03 + u * .4), 1.065, .24 + .355 * np.sqrt(max(0, 1 - (.05 + u * .93) ** 2))], [.035, .02, .035], 0x8fa050, .015)
    def lip(x, y, z): return np.maximum(np.abs(y - (1.035 + x * x * .12)) - .008, np.sqrt((x / .45) ** 2 + ((z - .2) / .43) ** 2) - 1.05)
    c.add(lip, [-.48, .98, -.05], [.48, 1.1, .68], 0x2a1f16, .012, cut=True)
    for i in range(95): # 疣粒
        a, y = r.uniform(-2.2, 2.2), r.uniform(.5, 1.28); p = np.array([np.sin(a + np.pi) * .43, y, np.cos(a + np.pi) * .43 - .02]); g = c.D[tuple(np.clip(((p - c.lo) / c.h).astype(int), 0, c.n - 1))]; p[[0, 2]] *= 1 - g / .43; s = r.uniform(.014, .036); c.ell(p, [s, s, s], F_D if r.random() < .5 else F_T, .014, rough=.4)
    for i in range(4): c.cap([-.24, .46 + i * .09, .4 - i * .005], [.24, .46 + i * .09, .4 - i * .005], .012, .012, F_B, .03)
    c.horn([[-.36, .98, .2], [-.05, .84, .52], [.38, .5, .22]], .034, .034, LEATHER, .008, n=12, flat=(1, 1), rough=.85); c.horn([[-.36, .98, .1], [-.02, .86, -.6], [.38, .5, .1]], .034, .034, LEATHER, .008, n=12, rough=.85); c.ring([0, .47, .0], .43, .036, 0xa88a54, .01, rot=(-.12, 0, 0), sq=(1, .98), rough=.9)
    for i in range(26): a = i / 26 * 6.283; c.ell([np.cos(a) * .455, .47 + np.sin(a) * .05, np.sin(a) * .445], [.026, .034, .026], 0xb99c64, .008, rough=.9)
    c.slab([-.33, .4, .26], [.09, .1, .06], LEATHER, .012, .03, rot=(0, -.8, 0), rough=.85); c.horn([[.3, .46, .33], [.33, .34, .4], [.3, .24, .42]], .03, .006, BONE, .01, n=4)
    def spots(P, N, C, occ):
        n = noise((96, 96, 96), 1.7, 14); q = (P * 38).astype(int) % 96; m = np.clip((n[q[:, 0], q[:, 1], q[:, 2]] - .75) * 6, 0, 1) * np.clip(N[:, 1] * .6 + .6 - (N[:, 2] > .5) * .5, 0, 1); green = np.clip(1 - np.abs(C[:, :3] - rgb(F_T)).sum(1) * 2.5, 0, 1); C[:, :3] += (rgb(0x35501f) - C[:, :3]) * (m * green * .85)[:, None]; return C
    return c.warp(.0014, 1.2, 2).paint(spots).mesh(tris)
def trident(tris):
    c = Clay([-.24, -.09, -.86], [.24, .09, 1.82], .0088); c.cap([0, 0, -.75], [0, 0, 1.3], .025, .023, WOOD, .008, rough=.8); c.cap([0, 0, 1.12], [0, 0, 1.34], .036, .03, 0x8a8f8c, .008, rough=.4)
    for i in range(9): c.ring([0, 0, .1 + i * .032], .027, .011, 0xa88a54, .006, rot=(1.7, 0, 0), rough=.9)
    for k in (-1, 1): c.horn([[0, 0, 1.28], [k * .17, 0, 1.27], [k * .15, 0, 1.42], [k * .14, 0, 1.7]], .024, .008, 0x9a9f9e, .012, n=9, rough=.36); c.horn([[k * .14, 0, 1.7], [k * .11, 0, 1.63], [k * .09, 0, 1.58]], .014, .003, 0x9a9f9e, .008, n=3)
    c.horn([[0, 0, 1.3], [0, 0, 1.55], [0, 0, 1.8]], .026, .004, 0x9a9f9e, .01, n=6, rough=.36)
    return c.paint(worn(2, .7)).mesh(tris)
def pad(tris):
    c = Clay([-.52, -.52, -.14], [.52, .52, .16], .0088)
    def f(x, y, z): r = np.sqrt(x * x + y * y); a = np.arctan2(y, x); q = z - (.09 * r * r / .2 + np.sin(a * 9) * .012 * (r / .45) ** 2 - .02) - .013 * np.clip(1 - np.abs(np.sin(a * 6.5)) * 7, 0, 1) * (r < .42); e = np.maximum(r - .46 - .012 * np.sin(a * 7), .05 - np.abs(np.arctan2(np.sin(a - 1.57), np.cos(a - 1.57))) * r); return np.maximum(np.abs(q) - .011, e) * .75
    c.add(f, [-.48, -.48, -.06], [.48, .48, .14], 0x5e7a48, .01, rough=.5); c.ell([.18, -.2, .02], [.06, .05, .05], 0x1c2a12, .01, cut=True)
    def v(P, N, C, occ): r = np.hypot(P[:, 0], P[:, 1]); a = np.arctan2(P[:, 1], P[:, 0]); m = np.abs(np.sin(a * 6.5)) * r < .02; C[m, :3] = rgb(0x9db35e); e = r > .435; C[e, :3] = rgb(0x8a5a34); return C
    return c.paint(v).mesh(tris)
def heel(c): c.ell([0, -.13, .03], [.125, .16, .13], 0x6a6e4c, .06)
if __name__ == '__main__':
    bake(sys.argv[1] + '/creatures.glb', dict(
        croc_body=(body, 'croc', 10000), croc_upper=(upper, 'croc', 7000), croc_jaw=(jaw, 'croc', 3000), king_body=(body, 'king', 30000), king_upper=(upper, 'king', 19000), king_jaw=(jaw, 'king', 8000), king_gold=(gold, 3200),
        leg_a=(limb, 1000, .52, [[0, .15], [.35, .165], [.75, .115], [1, .1]], 0x6a6e4c, 0xa9a27a, 0x535a40, 26), leg_b=(limb, 900, .42, [[0, .105], [.3, .108], [.75, .075], [1, .07]], 0x6a6e4c, 0xa9a27a, 0x535a40, 22), claw_foot=(foot, 1500),
        g_torso=(g_torso, 6500), g_tail=(g_tail, 2600), g_armor=(g_armor, 11000), g_cloth=(g_cloth, 1500), g_halberd=(halberd, 4200), g_shield=(shield, 4200), g_thigh=(limb, 1500, .6, [[0, .2], [.3, .215], [.7, .155], [1, .125]], 0x6a6e4c, 0, 0x535a40, 24), g_shin=(limb, 1300, .55, [[0, .13], [.25, .135], [.7, .085], [1, .08]], 0x6a6e4c, 0, 0x535a40, 20), g_arm=(limb, 1100, .42, [[0, .135], [.4, .14], [1, .095]], 0x6a6e4c, 0, 0x535a40, 16), g_fore=(limb, 1100, .42, [[0, .1], [.3, .115], [.8, .075], [1, .07]], 0x6a6e4c, 0, 0x535a40, 16), fist=(fist, 1300),
        f_body=(f_body, 10500), f_thigh=(limb, 900, .5, [[0, .15], [.35, .16], [.8, .095], [1, .085]], F_T, 0, F_D, 14), f_shin=(limb, 800, .55, [[0, .085], [.3, .095], [.8, .05], [1, .048]], F_T, 0, F_D, 12), f_foot=(foot, 1700, 4, True, F_T, None, .3, .085, .75), f_arm=(limb, 600, .3, [[0, .08], [.4, .085], [1, .062]], F_T, 0, F_D, 8), f_fore=(limb, 600, .3, [[0, .063], [.35, .072], [1, .05]], F_T, 0, F_D, 8), f_fist=(fist, 900, F_T, False), f_trident=(trident, 1900), f_pad=(pad, 1700)), 'croc_body croc_upper croc_jaw leg_a leg_b claw_foot g_torso g_armor g_tail g_halberd g_shield f_body f_foot'.split())
