import numpy as np, struct, json, io
from PIL import Image

PAL_LO = np.array([0x14, 0x16, 0x1A]) / 255.0       # manual palette: #14161A .. #EBE7DF
PAL_HI = np.array([0xEB, 0xE7, 0xDF]) / 255.0
N = 256                                             # current texture size (set per texture)

def srgb_to_lin(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# ===================================================================== procedural PBR textures
def fnoise(seed, cutoff):
    r = np.random.default_rng(seed)
    F = np.fft.rfft2(r.standard_normal((N, N)))
    fy = np.fft.fftfreq(N)[:, None] * N
    fx = np.fft.rfftfreq(N)[None, :] * N
    n = np.fft.irfft2(F * np.exp(-(np.hypot(fx, fy) / cutoff) ** 2), s=(N, N))
    return (n - n.min()) / (n.max() - n.min() + 1e-9)

def fractal(seed, cuts=(3, 8, 20, 50), w=(1, .5, .25, .12)):
    cuts, w = list(cuts), list(w)
    if N > 256: cuts.append(120); w.append(.07)
    return sum(wi * fnoise(seed + i, c) for i, (c, wi) in enumerate(zip(cuts, w))) / sum(w)

def sm(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

def bricks(rows, cols, seed, warp, mw):
    s = N / 256.0
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    x = (xx + (fnoise(seed + 11, 6) - .5) * warp * s) % N
    y = (yy + (fnoise(seed + 12, 6) - .5) * warp * s) % N
    rh, bw = N / rows, N / cols
    row = np.floor(y / rh).astype(int)
    xo = (x + (row % 2) * bw * 0.5) % N
    colf = xo / bw
    col = np.floor(colf).astype(int) % cols
    fx = colf - np.floor(colf); fy = y / rh - row
    d = np.minimum(np.minimum(fx * bw, (1 - fx) * bw), np.minimum(fy * rh, (1 - fy) * rh))
    rid = r.random((rows, cols))[row % rows, col]
    return sm(d / (mw * s)), rid

def C(*c): return np.array(c, float)

def tex_gen(name):
    """-> colour(sRGB 0..1), height, normal strength, roughness, metallic"""
    z = np.zeros((N, N))
    if name == 'cobble':
        h, rid = bricks(14, 7, 1, 12, 5)
        col = C(.46, .47, .48) * (0.65 + 0.7 * rid)[..., None] * (0.8 + 0.4 * fractal(2))[..., None] * (0.3 + 0.7 * h)[..., None]
        return col, h * .8 + fractal(3) * .2, 5, np.clip(.5 + .4 * (1 - h) + .12 * (fractal(30) - .5), .3, 1), z
    if name == 'limestone':
        h, rid = bricks(6, 3, 4, 5, 3)
        col = C(.80, .77, .71) * (0.85 + 0.25 * rid)[..., None] * (0.88 + 0.2 * fractal(5))[..., None] * (0.55 + 0.45 * h)[..., None]
        return col, h * .6 + fractal(6) * .4, 3, np.clip(.76 + .16 * (1 - h) + .1 * (fractal(31) - .5), .4, 1), z
    if name == 'stone_dark':
        h, rid = bricks(8, 4, 7, 6, 3)
        col = C(.38, .40, .43) * (0.8 + 0.4 * rid)[..., None] * (0.85 + 0.3 * fractal(8))[..., None] * (0.5 + 0.5 * h)[..., None]
        return col, h * .6 + fractal(9) * .4, 3, np.clip(.84 + .1 * (1 - h) + .08 * (fractal(32) - .5), .5, 1), z
    if name == 'slate':
        h, rid = bricks(12, 6, 10, 3, 2.5)
        col = C(.26, .28, .31) * (0.7 + 0.6 * rid)[..., None] * (0.85 + 0.3 * fractal(11))[..., None] * (0.4 + 0.6 * h)[..., None]
        return col, h, 4, np.clip(.42 + .28 * fractal(33) + .2 * (1 - h), .3, .95), z
    if name == 'plaster':
        f = fractal(12)
        return C(.88, .85, .78) * (0.9 + 0.2 * f)[..., None], f, 1.5, np.clip(.93 - .08 * f, .6, 1), z
    if name in ('timber', 'wood'):
        yy, xx = np.mgrid[0:N, 0:N].astype(float)
        f = fractal(13 if name == 'timber' else 14)
        s = 0.5 + 0.5 * np.sin(xx * 2 * np.pi * 10 / N + 7 * f)
        base = C(.27, .19, .14) if name == 'timber' else C(.50, .36, .22)
        return base * (0.7 + 0.5 * s)[..., None], s, 2, np.clip(.55 + .3 * (1 - s) + .1 * (f - .5), .3, .95), z
    if name == 'sand':
        f = fractal(15, (6, 20, 60), (1, .6, .4))
        return C(.74, .64, .47) * (0.82 + 0.3 * f)[..., None], f, 1.5, z + .96, z
    if name == 'rock':
        f = fractal(16); ridge = 1 - np.abs(2 * fractal(17) - 1); h = .6 * f + .4 * ridge
        return C(.36, .38, .41) * (0.6 + 0.7 * h)[..., None], h, 6, np.clip(.85 + .12 * (1 - h), .5, 1), z
    if name == 'grass':
        f = fractal(18, (5, 18, 60), (1, .6, .3))
        return C(.24, .31, .19) * (0.75 + 0.5 * f)[..., None], f, 2, z + .93, z
    if name == 'dirt':
        f = fractal(45); p = sm((fractal(46, (30, 60), (1, .5)) - .6) * 6)
        return C(.47, .38, .28) * (0.75 + .5 * f)[..., None] * (0.85 + .25 * p)[..., None], f * .6 + p * .4, 3, z + .96, z
    if name == 'pine':
        f = fractal(40); g = fractal(41, (20, 50, 100), (1, .6, .4))
        col = np.stack([.13 + .10 * f, .25 + .17 * f + .05 * g, .15 + .08 * f], -1) * (0.8 + .4 * g)[..., None] * .95
        return col, f * .7 + g * .3, 3, z + .9, z
    if name == 'fabric':
        yy, xx = np.mgrid[0:N, 0:N].astype(float)
        thread = 0.5 + 0.5 * np.sin(xx * 2 * np.pi * 24 / N) * np.sin(yy * 2 * np.pi * 24 / N)
        stripe = 0.5 + 0.5 * np.sign(np.sin(xx * 2 * np.pi * 8 / N))
        g = .90 * (0.965 + 0.035 * thread) * (0.985 + 0.03 * stripe) * (0.97 + .06 * fractal(42))
        return g[..., None] * C(1.0, .985, .94), thread, 2, .9 - .1 * thread, z
    if name == 'iron':
        f = fractal(50, (4, 12, 40)); rust = sm((f - .62) * 8)
        col = ((1 - rust)[..., None] * C(.17, .18, .20) + rust[..., None] * C(.34, .21, .14)) * (0.9 + .2 * fractal(51))[..., None]
        return col, fractal(52) * .5, 2, np.clip(.32 + .4 * rust + .2 * (fractal(53) - .5), .25, .95), .92 * (1 - rust) + .2 * rust
    if name == 'steel':
        r = np.random.default_rng(60).standard_normal(N)
        k = np.ones(9) / 9; r = np.real(np.fft.ifft(np.fft.fft(r) * np.fft.fft(np.r_[k, np.zeros(N - 9)])))
        st = np.tile(((r - r.min()) / (r.max() - r.min()))[:, None], (1, N))
        col = C(.60, .62, .65) * (0.92 + .12 * st)[..., None] * (0.96 + .08 * fractal(61))[..., None]
        return col, st * .3, 1, .26 + .2 * st, z + .95
    raise KeyError(name)

TEX_SIZE = {'cobble': 512, 'limestone': 512, 'stone_dark': 512, 'slate': 512, 'rock': 512, 'timber': 512}

def tex_make(name):
    """-> (colour u8 HxWx3, normal u8, orm u8) with colour clamped to the manual palette"""
    global N
    N = TEX_SIZE.get(name, 256)
    col, h, k, rough, metal = tex_gen(name)
    col = np.clip(col, PAL_LO + 8 / 255.0, PAL_HI - 5 / 255.0)      # margin so lossy WebP stays inside the palette
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * (N / 256.0)
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * (N / 256.0)
    n = np.dstack([-dx, dy, np.ones_like(dx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    ao = .6 + .4 * sm(h * 1.3)
    orm = np.dstack([ao, np.clip(rough, 0, 1), np.clip(metal, 0, 1)])
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    return u8(col), u8(n * .5 + .5), u8(orm)

def webp(arr, q):
    b = io.BytesIO(); Image.fromarray(arr).save(b, 'WEBP', quality=q, method=6); return b.getvalue()

# ===================================================================== geometry
def Ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def Rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def Rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

CUBE_V = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)])
CUBE_F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1],
                   [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
FACE = {'-x': (0, 1), '+x': (2, 3), '-y': (4, 5), '+y': (6, 7), '-z': (8, 9), '+z': (10, 11)}

def prism(poly, t0, t1, plane='xz'):
    P = np.array(poly, float); n = len(P)
    def mk(t):
        if plane == 'xz': return np.c_[P[:, 0], np.full(n, t), P[:, 1]]
        if plane == 'xy': return np.c_[P[:, 0], P[:, 1], np.full(n, t)]
        return np.c_[np.full(n, t), P[:, 1], P[:, 0]]
    V = np.vstack([mk(t0), mk(t1)]); F = []
    for i in range(1, n - 1): F += [[0, i, i + 1], [n, n + i, n + i + 1]]
    for i in range(n):
        j = (i + 1) % n; F += [[i, j, n + j], [i, n + j, n + i]]
    return V, np.array(F)

def frustum(r0, r1, h, seg=12, y0=0.0, cap0=True, cap1=True):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = np.vstack([np.c_[r0 * np.cos(a), np.full(seg, y0), r0 * np.sin(a)],
                   np.c_[r1 * np.cos(a), np.full(seg, y0 + h), r1 * np.sin(a)], [[0, y0, 0], [0, y0 + h, 0]]])
    F = []
    for i in range(seg):
        j = (i + 1) % seg
        F += [[i, j, seg + j], [i, seg + j, seg + i]]
        if cap0: F.append([2 * seg, j, i])
        if cap1 and r1 > .12: F.append([2 * seg + 1, seg + i, seg + j])
    return V, np.array(F)

def sphere(R, seg=10, rings=6, top_only=False, rib=0.0):
    V = []; F = []
    th_max = np.pi / 2 if top_only else np.pi
    for k in range(rings + 1):
        th = k / rings * th_max
        for i in range(seg):
            ph = 2 * np.pi * i / seg; rr = R * (1 + rib * (i % 2))
            V.append([rr * np.sin(th) * np.cos(ph), rr * np.cos(th), rr * np.sin(th) * np.sin(ph)])
    for k in range(rings):
        for i in range(seg):
            j = (i + 1) % seg
            a, b_, c, d = k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i
            F += [[a, b_, c], [a, c, d]]
    return np.array(V), np.array(F)

def sector(r0, r1, a0, a1, y0, y1, r1b=None):
    r1b = r1 if r1b is None else r1b                      # optional different outer radius at a1 (octagon deck)
    p = [(r0 * np.sin(a0), r0 * np.cos(a0)), (r1 * np.sin(a0), r1 * np.cos(a0)),
         (r1b * np.sin(a1), r1b * np.cos(a1)), (r0 * np.sin(a1), r0 * np.cos(a1))]
    return prism(p, y0, y1, 'xz')

# ===================================================================== materials
FAB_MEAN = np.array([.90, .90 * .985, .90 * .94])     # mean sRGB of the fabric atlas texture (per channel)
def _fab(c255):          # vertex-colour multiplier that turns the fabric texture into the target sRGB colour
    t = np.clip(np.array(c255, float) / 255.0, PAL_LO, PAL_HI)
    return tuple(np.clip(srgb_to_lin(t) / srgb_to_lin(FAB_MEAN), 0, 1))

ALIAS = {   # merged flat-colour materials -> (atlas material, COLOR_0 multiplier)
    'cloth1': ('fabric', _fab((115, 51, 38))), 'cloth2': ('fabric', _fab((51, 77, 64))),
    'cloth3': ('fabric', _fab((140, 128, 102))), 'cloth4': ('fabric', _fab((51, 56, 77))),
    'cloth5': ('fabric', _fab((89, 77, 64))), 'skin': ('fabric', _fab((191, 143, 115))),
    'awn1': ('fabric', _fab((140, 56, 41))), 'awn2': ('fabric', _fab((158, 128, 84))), 'awn3': ('fabric', _fab((77, 97, 77))),
    'banner_s': ('fabric', _fab((204, 207, 214))), 'banner_c': ('fabric', _fab((28, 30, 35))),
    'emblem_d': ('fabric', _fab((115, 120, 128))), 'emblem_l': ('fabric', _fab((52, 55, 61))),
    'bark': ('wood', (.62, .62, .62)), 'flame': ('emissive', None), 'lantern': ('emissive', None),
}
VC_MATS = {'fabric', 'pine', 'wood'}

MATS = {
    'cobble': dict(tex='cobble', scale=6), 'limestone': dict(tex='limestone', scale=4), 'stone_dark': dict(tex='stone_dark', scale=5),
    'slate': dict(tex='slate', scale=2.5), 'plaster': dict(tex='plaster', scale=4), 'timber': dict(tex='timber', scale=3),
    'wood': dict(tex='wood', scale=2), 'sand': dict(tex='sand', scale=5), 'rock': dict(tex='rock', scale=9),
    'grass': dict(tex='grass', scale=6), 'dirt': dict(tex='dirt', scale=5), 'pine': dict(tex='pine', scale=3),
    'fabric': dict(tex='fabric', scale=2), 'iron': dict(tex='iron', scale=2, metal_tex=True), 'steel': dict(tex='steel', scale=2, metal_tex=True),
    'emissive': dict(color=(235, 200, 140), rough=1, emissive=(1.0, .55, .18)),
    'glass': dict(color=(40, 52, 62), rough=.15, metal=.1), 'void': dict(color=(24, 25, 29), rough=1),
    'smoke': dict(color=(230, 230, 223), alpha_val=.32, rough=1, alpha=True),
}

# ===================================================================== builder
SUPPORT = np.array([0.0, -1.4, 3.7, 20.0, 24.5, 26.0] + [.36 * (i + 1) for i in range(6)])

class B:
    def __init__(s):
        s.m = {}; s.stack = [(np.eye(3), np.zeros(3))]

    def push(s, pos=(0, 0, 0), yaw=0.0, R=None):
        R0, t0 = s.stack[-1]
        s.stack.append((R0 @ (Ry(yaw) if R is None else R), R0 @ np.array(pos, float) + t0))

    def pop(s): s.stack.pop()

    def add(s, mat, V, F, center=None, vc=None):
        if mat in ALIAS:
            mat, avc = ALIAS[mat]; vc = vc if vc is not None else avc
        V = np.asarray(V, float); F = np.asarray(F, int)
        c = V.mean(0) if center is None else np.asarray(center, float)
        tri = V[F]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        flip = (n * (tri.mean(1) - c)).sum(1) < 0
        F = F.copy(); F[flip] = F[flip][:, [0, 2, 1]]
        R, t = s.stack[-1]
        W = (V @ R.T + t)[F].reshape(-1, 3)
        s.m.setdefault(mat, []).append((W, None if vc is None else np.tile(np.asarray(vc, float), (len(W), 1))))

    def surface(s, mat, V, F):
        tri = np.asarray(V, float)[np.asarray(F, int)]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        tri[n[:, 1] < 0] = tri[n[:, 1] < 0][:, [0, 2, 1]]
        s.m.setdefault(mat, []).append((tri.reshape(-1, 3), None))

    def box(s, mat, c, size, R=None, skip=(), vc=None):
        V = CUBE_V * np.array(size, float)
        if R is not None: V = V @ R.T
        keep = [i for i in range(12) if not any(i in FACE[k] for k in skip)]
        s.add(mat, V + np.array(c, float), CUBE_F[keep], center=c, vc=vc)

    def prism(s, mat, poly, t0, t1, plane='xz', off=(0, 0, 0), vc=None):
        V, F = prism(poly, t0, t1, plane); s.add(mat, V + np.array(off, float), F, vc=vc)

    def frus(s, mat, pos, r0, r1, h, seg=12, vc=None, cap0=True, cap1=True):
        V, F = frustum(r0, r1, h, seg, cap0=cap0, cap1=cap1); s.add(mat, V + np.array(pos, float), F, vc=vc)

    def sph(s, mat, pos, R, seg=8, rings=5, top_only=False, rib=0.0, vc=None):
        V, F = sphere(R, seg, rings, top_only, rib); s.add(mat, V + np.array(pos, float), F, center=pos, vc=vc)

def _vid(P):
    q = np.round(P * 1000).astype(np.int64) + 400000
    return (q[:, 0] * 800000 + q[:, 1]) * 800000 + q[:, 2]

def finalize(b):
    """merge pieces per material, cull hidden / duplicate / internal triangles"""
    mats = {}
    for name, chunks in b.m.items():
        P = np.vstack([c[0] for c in chunks])
        if name in VC_MATS:
            C = np.vstack([c[1] if c[1] is not None else np.ones_like(c[0]) for c in chunks])
        else: C = None
        mats[name] = [P.reshape(-1, 3, 3), None if C is None else C.reshape(-1, 3, 3)]
    stats = {'before': sum(len(v[0]) for v in mats.values())}
    # 1) degenerate
    for k, (T, C) in mats.items():
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ok = np.linalg.norm(n, axis=1) > 1e-10
        mats[k] = [T[ok], None if C is None else C[ok]]
    # 2) down-facing faces resting on a support plane (hidden foundations)
    rem = 0
    for k, (T, C) in mats.items():
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True)
        y = T[:, :, 1]
        flat = (n[:, 1] < -.99) & (np.ptp(y, axis=1) < 1e-4)
        on = flat & (np.abs(y[:, :1] - SUPPORT[None, :]) < 1e-3).any(1)
        rem += int(on.sum()); mats[k] = [T[~on], None if C is None else C[~on]]
    stats['support_removed'] = rem
    # 3) duplicate / back-to-back coincident triangles (internal faces)
    names = list(mats); allT = np.concatenate([mats[k][0] for k in names]); owner = np.concatenate([np.full(len(mats[k][0]), i) for i, k in enumerate(names)])
    ids = np.stack([_vid(allT[:, i]) for i in range(3)], 1); ids.sort(1)
    _, inv, cnt = np.unique(ids, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    nrm = np.cross(allT[:, 1] - allT[:, 0], allT[:, 2] - allT[:, 0])
    kill = np.zeros(len(allT), bool); dup_same = dup_pair = 0
    order = np.argsort(inv, kind='stable'); inv_s = inv[order]
    starts = np.flatnonzero(np.r_[True, inv_s[1:] != inv_s[:-1]]); ends = np.r_[starts[1:], len(inv_s)]
    for s_, e_ in zip(starts, ends):
        if e_ - s_ < 2: continue
        g = order[s_:e_]; nn = nrm[g]; ref = nn[0]
        opp = (nn @ ref) < 0
        if opp.any():
            kill[g[opp]] = True; kill[g[~opp]] = True; dup_pair += int(len(g)); continue   # internal pair: drop all
        kill[g[1:]] = True; dup_same += len(g) - 1
    stats['duplicates_removed'] = dup_same; stats['internal_pairs_removed'] = dup_pair
    off = 0
    for i, k in enumerate(names):
        n_ = len(mats[k][0]); kk = kill[off:off + n_]; off += n_
        mats[k] = [mats[k][0][~kk], None if mats[k][1] is None else mats[k][1][~kk]]
    stats['after'] = sum(len(v[0]) for v in mats.values())
    return mats, stats

# ===================================================================== GLB export
def triplanar(P, Nn, scale):
    ax = np.abs(Nn).argmax(1); uv = np.empty((len(P), 2))
    m = ax == 1; uv[m] = P[m][:, [0, 2]]
    m = ax == 0; uv[m] = P[m][:, [2, 1]]
    m = ax == 2; uv[m] = P[m][:, [0, 1]]
    uv[:, 1] *= -1
    return uv / scale

def write_glb(b, path, fallback=False):
    mats, fstats = finalize(b)
    binb = bytearray(); bvs = []; accs = []; images = []; textures = []; materials = []; opaque = []; smoke = []
    def buf(data, target=None):
        while len(binb) % 4: binb.append(0)
        off = len(binb); binb.extend(data)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: bv['target'] = target
        bvs.append(bv); return len(bvs) - 1
    cache = {}; tex_bytes = {}
    def tex(name):
        if name in cache: return cache[name]
        col, nrm, orm = tex_make(name)
        ids = []
        for kind, arr, q in (('basecolor', col, 92), ('normal', nrm, 93), ('orm', orm, 88)):
            data = webp(arr, q); tex_bytes[f'{name}_{kind}'] = len(data)
            images.append({'bufferView': buf(data), 'mimeType': 'image/webp', 'name': f'{name}_{kind}'})
            t = {'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}}
            if fallback:                                   # PNG fallback -> extension only "used", not "required"
                pb = io.BytesIO(); Image.fromarray(arr).save(pb, 'PNG', optimize=True)
                images.append({'bufferView': buf(pb.getvalue()), 'mimeType': 'image/png', 'name': f'{name}_{kind}_png'})
                t['source'] = len(images) - 1
            textures.append(t); ids.append(len(textures) - 1)
        cache[name] = tuple(ids); return cache[name]
    prim_stats = []
    for name, (T, C) in mats.items():
        spec = MATS[name]
        P = T.reshape(-1, 3).astype(np.float64)
        fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True)
        Nn = np.repeat(fn, 3, axis=0)
        uv = triplanar(P, Nn, spec.get('scale', 1)) if 'tex' in spec else np.zeros((len(P), 2))
        cols = C.reshape(-1, 3) if C is not None else np.zeros((len(P), 0))
        attr = np.hstack([P, Nn, uv, cols]).astype(np.float32)
        _, first, inv = np.unique(np.round(attr, 4), axis=0, return_index=True, return_inverse=True)
        attr = attr[first]; inv = inv.reshape(-1)
        itype, idt = (5123, np.uint16) if len(attr) < 65535 else (5125, np.uint32)
        a0 = len(accs); atts = {}
        def addacc(arr, typ, key, minmax=False):
            bvid = buf(np.ascontiguousarray(arr, dtype=np.float32).tobytes(), 34962)
            a = {'bufferView': bvid, 'componentType': 5126, 'count': len(arr), 'type': typ}
            if minmax: a['min'] = arr.min(0).astype(float).tolist(); a['max'] = arr.max(0).astype(float).tolist()
            accs.append(a); atts[key] = len(accs) - 1
        addacc(attr[:, 0:3], 'VEC3', 'POSITION', True); addacc(attr[:, 3:6], 'VEC3', 'NORMAL'); addacc(attr[:, 6:8], 'VEC2', 'TEXCOORD_0')
        if C is not None: addacc(attr[:, 8:11], 'VEC3', 'COLOR_0')
        ib = buf(inv.astype(idt).tobytes(), 34963)
        accs.append({'bufferView': ib, 'componentType': itype, 'count': len(inv), 'type': 'SCALAR'})
        mat = {'name': name}; pbr = {}
        if 'tex' in spec:
            c, n_, o = tex(spec['tex'])
            pbr.update(baseColorTexture={'index': c}, baseColorFactor=[1, 1, 1, 1], metallicFactor=1.0 if spec.get('metal_tex') else 0.0, roughnessFactor=1.0,
                       metallicRoughnessTexture={'index': o})
            mat['normalTexture'] = {'index': n_}; mat['occlusionTexture'] = {'index': o}
        else:
            rgb = srgb_to_lin(np.clip(np.array(spec['color'], float) / 255.0, PAL_LO, PAL_HI))
            pbr.update(baseColorFactor=[float(x) for x in rgb] + [float(spec.get('alpha_val', 1.0))],
                       metallicFactor=spec.get('metal', 0.0), roughnessFactor=spec['rough'])
        mat['pbrMetallicRoughness'] = pbr
        if 'emissive' in spec: mat['emissiveFactor'] = list(spec['emissive'])
        if spec.get('alpha'): mat['alphaMode'] = 'BLEND'; mat['doubleSided'] = True
        materials.append(mat)
        prim = {'attributes': atts, 'indices': len(accs) - 1, 'material': len(materials) - 1, 'mode': 4}
        (smoke if spec.get('alpha') else opaque).append(prim)
        prim_stats.append((name, len(attr), len(inv) // 3, 'UNSIGNED_SHORT' if itype == 5123 else 'UNSIGNED_INT'))
    nodes = [{'mesh': 0, 'name': 'Diorama_Opaque'}]; meshes = [{'name': 'Diorama', 'primitives': opaque}]
    if smoke: nodes.append({'mesh': 1, 'name': 'Smoke'}); meshes.append({'name': 'Smoke', 'primitives': smoke})
    gltf = {'asset': {'version': '2.0', 'generator': 'Greystone procedural builder'},
            'extensionsUsed': ['EXT_texture_webp'],
            'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
            'materials': materials, 'accessors': accs, 'bufferViews': bvs, 'images': images, 'textures': textures,
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
            'buffers': [{'byteLength': len(binb)}]}
    if not fallback: gltf['extensionsRequired'] = ['EXT_texture_webp']
    js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    while len(binb) % 4: binb.append(0)
    total = 12 + 8 + len(js) + 8 + len(binb)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total)); f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(binb), b'BIN\x00')); f.write(bytes(binb))
    return dict(total=total, tris=fstats['after'], fstats=fstats, prims=prim_stats, tex_bytes=tex_bytes)
