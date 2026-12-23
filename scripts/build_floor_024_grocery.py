"""Build grocery.glb and grocery_low.glb: the moored-boat grocery (繫舟雜貨店) after the accepted sheet
$F024_WORK_DIR/concept-grocery/grocery.png and its README. The crystal tray at the right end of the counter is left
out on review: only the travelling merchant sells crystals.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_grocery.py

House 6 m wide, 5 m deep, ridge 5 m, gable to the street. The origin is the middle of the footprint at street level.
The street front with the stall counter faces -Y in Blender (+Z in glTF), as the town houses do, so at rot 0 it faces
map south; the stall is on the left (-X) and the door on the right. The back door opens onto a wooden deck 1.5 m out
over the water (+Y), flush with the sill; the deck is its own node (Grocery_Deck) so it can be left out where the
back is not on the water. The water is taken 0.8 m below the street, as in the town (level 0.8).

Pictures are painted with numpy in the manner of floor_024_lakeworks.py. Small parts share one atlas (Detail): the
lakeworks trim atlas in its lower left quarter, the sign, awning, shutters, glass and the goods in the rest."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import floor_024_lakeworks as lw  # noqa: E402
from floor_024_lakeworks import Geo, box, cylinder, lathe, rope_path, rgb, wrapped, ease, unit  # noqa: E402

W, D = 3.0, 2.5          # half width, half depth of the house
EAVE = 2.82              # wall top under the roof
RIDGE = 5.0              # top of the ridge
K = .68                  # roof rise per metre
THICK = .14              # roof thickness, measured upright
APEX = RIDGE - THICK     # gable top, under the roof
PLINTH = .65             # stone base
DECK_OUT = 1.5
WATER = -.8
UP = np.array([0, 0, 1.0])
out_dir = lw.root / "docs/demos/floor-024"

# Detail atlas regions (u0, v0, u1, v1), v from the bottom. The lakeworks trim atlas fills the lower left quarter.
DETAIL = {"sign": (.5, 0, 1, .27), "glass": (.5, .27, .625, .5), "shutter": (.625, .27, .75, .5), "glow": (.75, .27, .8125, .5),
          "pot": (.8125, .27, .875, .5), "cork": (.875, .27, .9375, .5), "dark": (.9375, .27, 1, .5),
          "shelf": (0, .5, .5, .75), "awning": (.5, .5, 1, .625), "potion": (.5, .625, .625, .75), "bread": (.625, .625, .75, .75),
          "basket": (.75, .625, .875, .75), "jar": (.875, .625, 1, .75), "cloth": (0, .75, .125, .875),
          "float_glass": (.125, .75, .25, .875), "door_iron": (.25, .75, .375, .875)}
# The lakeworks helpers map regions through lw.TRIM and the Trim faces are later halved into the lower left quarter,
# so detail regions go in at twice their atlas place.
for _k, _r in DETAIL.items():
    lw.TRIM[_k] = tuple(2 * c for c in _r)


# ---------- pictures ----------

def paint_plaster(size=512, seed=21):
    """Warm cream plaster in washes, darker ochre patches with a drawn edge, a few chips."""
    h = w = size
    a, b, c2 = wrapped(h, w, 3, 3, seed), wrapped(h, w, 9, 9, seed + 1), wrapped(h, w, 40, 40, seed + 2, 1.2)
    base = rgb("EAD7A6")
    col = np.broadcast_to(base, (h, w, 3)) * (1 + .06 * a[..., None] + .03 * c2[..., None])
    patch = a + .45 * b
    stain = patch > .42
    col = np.where(stain[..., None], col * .86 + rgb("C9A46A") * .1, col)
    edge = (patch > .40) & (patch < .44)
    col = np.where(edge[..., None], col * .78, col)
    light = patch < -.45
    col = np.where(light[..., None], col * 1.06, col)
    chip = (wrapped(h, w, 14, 14, seed + 5) > .62)
    col = np.where(chip[..., None], rgb("B9925F") * 1.0, col)
    chip_edge = (wrapped(h, w, 14, 14, seed + 5) > .58) & ~chip
    col = np.where(chip_edge[..., None], col * .8, col)
    return np.clip(col, 0, 1) ** (1 / 2.2)


def paint_blocks(size=512, seed=23, rows=6, per_row=3):
    """Cut stone blocks in courses, joints offset by half a block, light warm greys. Colour and normal pictures."""
    h = w = size
    yy, xx = np.mgrid[:h, :w]
    v, u = (yy + .5) / h, (xx + .5) / w
    row = (v * rows).astype(int)
    shift = (row % 2) * .5 / per_row
    col_i = (((u + shift) % 1) * per_row).astype(int)
    iu, iv = ((u + shift) % 1) * per_row % 1, (v * rows) % 1
    rng = np.random.default_rng(seed)
    tones = np.array([rgb(c) for c in ("D8D1C0", "CCC4B2", "E0D9C8", "C3BBAA", "D2C9B4")])
    pick = rng.integers(0, len(tones), (rows, per_row))
    col = tones[pick[row % rows, col_i % per_row]] * rng.uniform(.95, 1.04, (rows, per_row))[row % rows, col_i % per_row][..., None]
    col = col * (1 + .07 * wrapped(h, w, 18, 18, seed + 1)[..., None])
    gx, gy = np.minimum(iu, 1 - iu) * w / per_row, np.minimum(iv, 1 - iv) * h / rows
    gap = np.minimum(gx, gy)
    edge = ease(1.2, 7, gap)
    height = edge ** .5
    col = col * (1 + .25 * ease(.85, 1, 1 - iv)[..., None] * (gap > 2)[..., None]) * (1 - .25 * ease(.8, 1, iv)[..., None])
    col = col * (.62 + .38 * edge[..., None])
    col[gap < 1.6] = rgb("7E7668") * .7
    moss = (wrapped(h, w, 5, 5, seed + 4) > .5) & (gap < 4) & (v > .6)
    col[moss] = col[moss] * .45 + rgb("7C8E46") * .55
    return np.clip(col, 0, 1) ** (1 / 2.2), lw.normal_map(height, 2.0)


def paint_slate(size=512, seed=25, rows=8, per_row=5):
    """Blue-grey slates in staggered rows: v runs down the slope, a lit lower lip and a shadow under each row."""
    h = w = size
    yy, xx = np.mgrid[:h, :w]
    v, u = (yy + .5) / h, (xx + .5) / w
    row = (v * rows).astype(int)
    shift = (row % 2) * .5 / per_row
    cu = (((u + shift) % 1) * per_row).astype(int)
    iu, iv = ((u + shift) % 1) * per_row % 1, (v * rows) % 1
    rng = np.random.default_rng(seed)
    tones = np.array([rgb(c) for c in ("5E7397", "6B82A8", "52668A", "7890B4", "4E6185", "64799C")])
    pick = rng.integers(0, len(tones), (rows, per_row))
    col = tones[pick[row % rows, cu % per_row]]
    col = col * (1 + .10 * wrapped(h, w, 12, 12, seed + 1)[..., None] + .05 * wrapped(h, w, 50, 50, seed + 2, 1.2)[..., None])
    # Each slate overlaps the next row down (v grows down the image); its lower lip is lit, the top in shade.
    col = col * (.78 + .32 * iv[..., None])
    lip = iv > .9
    col[lip] = col[lip] * 1.18
    seam = np.minimum(iu, 1 - iu) * w / per_row < 1.3
    col[seam] = col[seam] * .55
    under = iv < .06
    col[under] = rgb("3B4558")
    lichen = (wrapped(h, w, 7, 7, seed + 3) > .55)
    col[lichen] = col[lichen] * .7 + rgb("B4A25A") * .3
    height = np.clip(iv, 0, 1) * (1 - under)
    return np.clip(col, 0, 1) ** (1 / 2.2), lw.normal_map(height, 1.5)


def paint_detail(size=1024, seed=31):
    """The atlas for small parts. v from the bottom, as the trim atlas."""
    h = w = size
    c = np.zeros((h, w, 3))
    yy, xx = np.mgrid[:h, :w]
    U, V = (xx + .5) / w, 1 - (yy + .5) / h
    half = size // 2
    trim = lw.paint_trim(half, 5) ** 2.2
    c[half:, :half] = trim  # lower left quarter (rows count from the top)
    n1 = wrapped(h, w, 30, 30, seed)

    def region(name):
        u0, v0, u1, v1 = DETAIL[name]
        m = (U >= u0) & (U < u1) & (V >= v0) & (V < v1)
        return m, (U - u0) / (u1 - u0), (V - v0) / (v1 - v0)

    def put(name, col):
        m, _, _ = region(name)
        c[m] = np.broadcast_to(col, c.shape)[m]

    # Sign: an oval of dark wood with a carved light border, waves and a golden boat.
    m, s, t = region("sign")
    ex, ey = (s - .5) / .5, (t - .5) / .5
    r = np.hypot(ex, ey)
    wood = rgb("5B3A22") * (1 + .15 * np.sin((t * 40 + 3 * n1) * math.pi)[..., None]) * (1 + .06 * n1[..., None])
    col = wood.copy()
    border = (r > .80) & (r < .96)
    scroll = np.sin(np.arctan2(ey, ex) * 26) * np.sin((r - .80) / .16 * math.pi)
    col = np.where(border[..., None], rgb("A7713F") * (1 + .35 * scroll[..., None]), col)
    col = np.where(((r > .78) & (r < .81) | (r > .955) & (r < .98))[..., None], rgb("3A2414"), col)
    # Waves: three bands of blue below the middle, white crest lines.
    wy = ey + .06 * np.sin(ex * 9)
    for k, (lo, tone) in enumerate(((-.05, "4D86C4"), (-.32, "2F67AE"), (-.58, "214E8C"))):
        band = (wy < lo) & (wy > lo - .3) & (r < .78)
        col = np.where(band[..., None], rgb(tone) * (1 + .12 * np.sin(ex * 14 + k)[..., None]), col)
        crest = (np.abs(wy - lo) < .03) & (r < .78)
        col = np.where(crest[..., None], rgb("D7E6F2"), col)
    curl = (np.hypot((ex - .45) * 1.4, wy + .2) < .16) & (np.hypot((ex - .45) * 1.4, wy + .2) > .11)
    col = np.where(curl[..., None], rgb("D7E6F2"), col)
    curl = (np.hypot((ex + .5) * 1.4, wy + .45) < .16) & (np.hypot((ex + .5) * 1.4, wy + .45) > .11)
    col = np.where(curl[..., None], rgb("D7E6F2"), col)
    # Boat painted under the raised one so the edges agree.
    hull = (ey < .05) & (ey > -.22) & (np.abs(ex) < .55 - (.05 - ey) * .9)
    col = np.where(hull[..., None], rgb("C99A3A"), col)
    c[m] = col[m]

    # Glass: two by three panes, dark teal with a sky streak and leafy reflection.
    m, s, t = region("glass")
    col = rgb("2E4A55") * (1 + .2 * wrapped(h, w, 6, 6, seed + 3)[..., None])
    streak = np.abs((s - t * .6) - .25) < .08
    col = np.where(streak[..., None], col * 1.7, col)
    leafy = wrapped(h, w, 25, 25, seed + 4) > .35
    col = np.where((leafy & (t < .45))[..., None], rgb("4F6B3A"), col)
    bars = (np.abs(s - .5) < .03) | (np.abs(t - 1 / 3) < .02) | (np.abs(t - 2 / 3) < .02) | (s < .05) | (s > .95) | (t < .04) | (t > .96)
    col = np.where(bars[..., None], rgb("5A3E28"), col)
    c[m] = col[m]

    # Shutter: blue boards with louvres, a frame.
    m, s, t = region("shutter")
    slat = (t * 14) % 1
    col = rgb("4F79A8") * (.78 + .34 * slat[..., None]) * (1 + .07 * n1[..., None])
    frame = (s < .1) | (s > .9) | (t < .06) | (t > .94) | (np.abs(t - .5) < .03)
    col = np.where(frame[..., None], rgb("3F6796"), col)
    col = np.where((slat < .1)[..., None] & ~frame[..., None], rgb("2B4A70"), col)
    c[m] = col[m]

    m, s, t = region("glow")
    col = rgb("FFE29A") * (1 - .35 * np.abs(s - .5)[..., None] * 2)
    col = np.where(((np.abs(s - .5) < .04) | (t < .06) | (t > .94))[..., None], rgb("3A3530"), col)
    c[m] = col[m]

    m, s, t = region("pot")
    col = rgb("A0623A") * (.75 + .35 * np.sin(s * math.pi * 2)[..., None] ** 2) * (1 + .08 * n1[..., None])
    col = np.where((np.abs(t - .62) < .04)[..., None], rgb("D8B07A"), col)
    c[m] = col[m]
    m, s, t = region("cork")
    col = rgb("CFA46A") * (1 + .18 * wrapped(h, w, 60, 60, seed + 6, 1.0)[..., None])
    c[m] = col[m]
    put("dark", rgb("2A1D13"))

    # Shelves inside the stall: dark wall, two boards, jars, bottles, baskets and a hanging net.
    m, s, t = region("shelf")
    col = rgb("3E2A1A") * (1 + .1 * np.sin(s * 70 + n1 * 2)[..., None])
    rng = np.random.default_rng(seed + 7)
    for board in (.1, .4, .73):
        col = np.where((np.abs(t - board) < .025)[..., None], rgb("8A5E36"), col)
        col = np.where(((t < board - .025) & (t > board - .05))[..., None], rgb("1F150D"), col)
        x = .04
        while x < .96:
            kind = rng.integers(3)
            wide = rng.uniform(.035, .07) if kind != 2 else rng.uniform(.08, .12)
            tall = rng.uniform(.1, .2) if kind != 2 else rng.uniform(.07, .1)
            cx = x + wide / 2
            if kind == 0:  # clay jar
                shape = (((s - cx) / (wide / 2)) ** 2 + ((t - board - .025 - tall * .45) / (tall * .5)) ** 2) < 1
                tone = rgb(["9C6238", "B07A48", "7E5534"][rng.integers(3)])
            elif kind == 1:  # bottle
                body = (np.abs(s - cx) < wide * .35) & (t > board + .025) & (t < board + .025 + tall * .7)
                neck = (np.abs(s - cx) < wide * .12) & (t >= board + .025 + tall * .7) & (t < board + .025 + tall)
                shape = body | neck
                tone = rgb(["6E8C6A", "8C6A52", "B9A27C"][rng.integers(3)])
            else:  # basket
                shape = (np.abs(s - cx) < wide / 2) & (t > board + .025) & (t < board + .025 + tall)
                tone = rgb("B48A55") * (1 + .2 * (np.sin(s * 300) > 0)[..., None])
            lit = np.clip(1.25 - 2.5 * np.abs(s - cx + wide * .15) / wide, .7, 1.25)
            col = np.where(shape[..., None], tone * lit[..., None], col)
            x += wide + rng.uniform(.01, .03)
    net = (s < .4) & (t > .78) & (((np.sin((s + t) * 90) > .85) | (np.sin((s - t) * 90) > .85)))
    col = np.where(net[..., None], rgb("B79E6E"), col)
    c[m] = col[m]

    # Awning: twelve stripes, blue and cream, with folds.
    m, s, t = region("awning")
    stripe = ((s * 12).astype(int) % 2 == 0)
    fold = 1 + .10 * np.sin(s * 12 * math.pi * 2)[..., None] + .05 * n1[..., None]
    col = np.where(stripe[..., None], rgb("3E70B4"), rgb("EFE6CF")) * fold
    col = np.where(((t < .05) | (t > .97))[..., None], col * .82, col)
    c[m] = col[m]

    m, s, t = region("potion")
    lit = 1 + .55 * np.exp(-((s - .3) / .06) ** 2) + .25 * np.exp(-((s - .75) / .1) ** 2)
    liquid = rgb("C8203A") * lit[..., None] * (.75 + .25 * t[..., None])
    glass = rgb("E8D6D6") * (.85 + .2 * lit[..., None])
    col = np.where((t < .62)[..., None], liquid, glass)
    col = np.where((np.abs(t - .62) < .02)[..., None], rgb("F0A0A8"), col)
    c[m] = col[m]
    m, s, t = region("bread")
    crust = rgb("C9893A") * (.8 + .4 * t[..., None]) * (1 + .1 * n1[..., None])
    salt = wrapped(h, w, 120, 120, seed + 8, .8) > .55
    col = np.where((salt & (t > .45))[..., None], rgb("FFF8EA"), crust)
    score = np.abs(np.sin(s * 5 * math.pi)) < .08
    col = np.where((score & (t > .5))[..., None], rgb("8E5A22"), col)
    c[m] = col[m]
    m, s, t = region("basket")
    weave = (np.sin(s * 60) > 0) ^ (np.sin(t * 40) > 0)
    col = np.where(weave[..., None], rgb("C99E66"), rgb("A87E4C")) * (1 + .1 * n1[..., None])
    col = np.where((t > .9)[..., None], rgb("8A6238"), col)
    c[m] = col[m]
    # Jar of crab bait: cream glaze, a red crab drawn on the front, a blue band at the top.
    m, s, t = region("jar")
    col = rgb("ECE2C8") * (1 + .06 * n1[..., None])
    s = (s + .5) % 1  # the lathe's first side faces the street: draw the crab there
    X, Y = (s - .5) / .07, (t - .47) / .16   # the jar is .82 m round and .25 m high: draw in near-square units
    body = (X / .6) ** 2 + (Y / .42) ** 2 < 1
    claws = ((np.abs(X) - .95) / .28) ** 2 + ((Y - .75) / .26) ** 2 < 1
    notch = ((np.abs(X) - 1.05) / .12) ** 2 + ((Y - .9) / .14) ** 2 < 1
    arms = (np.abs(Y - .2 - .55 * (np.abs(X) - .5)) < .09) & (np.abs(X) > .45) & (np.abs(X) < .9)
    legs = np.zeros_like(body)
    for k in range(3):
        legs |= (np.abs(Y + .05 + .2 * k + .45 * (np.abs(X) - .55)) < .07) & (np.abs(X) > .5) & (np.abs(X) < 1.2)
    crab = (body | claws | arms | legs) & ~notch
    col = np.where(crab[..., None], rgb("D2553A"), col)
    col = np.where((body & (Y > .05))[..., None], rgb("E57A5A"), col)
    eyes = ((np.abs(X) - .2) / .07) ** 2 + ((Y - .5) / .08) ** 2 < 1
    col = np.where(eyes[..., None], rgb("3A2414"), col)
    col = np.where((t > .9)[..., None], rgb("4F79A8"), col)
    col = np.where(((t < .05))[..., None], col * .8, col)
    c[m] = col[m]
    m, s, t = region("cloth")
    check = ((s * 4) % 1 < .3).astype(float) + ((t * 4) % 1 < .3).astype(float)
    col = (rgb("E9DEC4") * (1 - check[..., None] * .22) + rgb("6F8DB8") * check[..., None] * .18) * (1 + .05 * n1[..., None])
    c[m] = col[m]
    m, s, t = region("float_glass")
    col = rgb("2F8079") * (1 + .6 * np.exp(-((s - .3) / .07) ** 2)[..., None] * np.exp(-((t - .65) / .15) ** 2)[..., None])
    net = (np.abs(np.sin(s * 8 * math.pi)) < .1) | (np.abs(np.sin(t * 5 * math.pi)) < .1)
    col = np.where(net[..., None], rgb("B79E6E"), col)
    c[m] = col[m]
    m, s, t = region("door_iron")
    col = rgb("3E3833") * (1 + .2 * np.sin(t * math.pi)[..., None])
    c[m] = col[m]
    return np.clip(c, 0, 1) ** (1 / 2.2)


# ---------- building blocks ----------

def poly(g, pts, mat, uv, shade=1.0, hint=None, smooth=False):
    """A face; turned round if its normal does not agree with hint."""
    pts = [np.asarray(p, float) for p in pts]
    if hint is not None:
        n = np.zeros(3)
        for a, b in zip(pts, pts[1:] + pts[:1]):
            n += np.cross(a, b)
        if np.dot(n, hint) < 0:
            pts, uv = pts[::-1], uv[::-1]
            shade = shade[::-1] if isinstance(shade, (list, tuple)) else shade
    shade = list(shade) if isinstance(shade, (list, tuple)) else [shade] * len(pts)
    g.face(pts, uv, mat, shade, smooth)


def ruv(name, s, t):
    return lw.trim_uv(name, s, t)


def region_face(g, pts, name, shade=1.0, hint=None, st=None):
    """A face showing one atlas region; st gives each corner's place in the region (default: a quad's corners)."""
    st = st or [(0, 0), (1, 0), (1, 1), (0, 1)]
    poly(g, pts, "Trim", [ruv(name, s, t) for s, t in st], shade, hint)


class Side:
    """One wall: u along it from its left end as seen from outside, z up, out away from the house."""

    def __init__(self, o, r, width):
        self.o, self.r, self.width = np.array(o, float), np.array(r, float), width
        self.n = np.cross(self.r, UP)

    def at(self, u, z, out=0.0):
        return self.o + self.r * u + UP * z + self.n * out

    def quad(self, g, u0, u1, z0, z1, out, mat, tile=2.0, shade=(1, 1), region=None, u_off=0.0):
        pts = [self.at(u0, z0, out), self.at(u1, z0, out), self.at(u1, z1, out), self.at(u0, z1, out)]
        sh = [shade[0], shade[0], shade[1], shade[1]]
        if region:
            region_face(g, pts, region, sh)
        else:
            poly(g, pts, mat, [((u + u_off) / tile, z / tile) for u, z in ((u0, z0), (u1, z0), (u1, z1), (u0, z1))], sh)

    def wall(self, g, z0, z1, holes, mat, tile, shade=(.9, 1), out=0.0, u0=0.0, u1=None):
        """Wall from z0 to z1 with rectangular holes (u0, u1, z0, z1), cut into cells."""
        u1 = self.width if u1 is None else u1
        us = sorted({u0, u1, *[min(max(h[i], u0), u1) for h in holes for i in (0, 1)]})
        zs = sorted({z0, z1, *[min(max(h[i], z0), z1) for h in holes for i in (2, 3)]})

        def tone(z):
            return shade[0] + (shade[1] - shade[0]) * (z - z0) / (z1 - z0)
        for a, b in zip(us, us[1:]):
            for c, d in zip(zs, zs[1:]):
                mu, mz = (a + b) / 2, (c + d) / 2
                if any(h[0] < mu < h[1] and h[2] < mz < h[3] for h in holes):
                    continue
                self.quad(g, a, b, c, d, out, mat, tile, (tone(c), tone(d)), u_off=self.o @ self.r)

    def beam(self, g, a, b, wide=.2, proud=.06, shade=.34, band=None):
        """A dark timber on the wall face from (u, z) a to (u, z) b."""
        pa, pb = self.at(a[0], a[1], proud / 2), self.at(b[0], b[1], proud / 2)
        d = pb - pa
        horizontal = abs(d[2]) < 1e-6
        # Lay the box so that its width lies in the wall and its depth is the proud part.
        x = unit(d)
        roll = 0.0
        if not horizontal:
            # lw.frame picks its y across; make y follow the wall (r) as near as can be.
            _, y, _ = lw.frame(d)
            roll = -math.atan2(np.dot(np.cross(y, self.r), x), np.dot(y, self.r))
        box(g, pa, pb, wide if not horizontal else proud + .04, proud + .04 if not horizontal else wide, band=band, shade=(shade, shade), roll=roll if not horizontal else 0.0)

    def reveal(self, g, hole, depth, mat="Wood", shade=.5, tile=1.0, sill=True, top=True, sides=True):
        """The inner faces of a hole, from the wall face back to depth."""
        u0, u1, z0, z1 = hole
        faces = []
        if sides:
            faces += [([self.at(u0, z0, 0), self.at(u0, z0, -depth), self.at(u0, z1, -depth), self.at(u0, z1, 0)], self.r),
                      ([self.at(u1, z0, -depth), self.at(u1, z0, 0), self.at(u1, z1, 0), self.at(u1, z1, -depth)], -self.r)]
        if top:
            faces.append(([self.at(u0, z1, 0), self.at(u0, z1, -depth), self.at(u1, z1, -depth), self.at(u1, z1, 0)], -UP))
        if sill:
            faces.append(([self.at(u0, z0, -depth), self.at(u0, z0, 0), self.at(u1, z0, 0), self.at(u1, z0, -depth)], UP))
        for pts, hint in faces:
            if mat in ("Wood", "Plaster", "Stone"):
                L = max(np.linalg.norm(pts[2] - pts[1]), np.linalg.norm(pts[1] - pts[0]))
                uv = [(0, .03), (depth / tile, .03), (depth / tile, .22), (0, .22)] if mat == "Wood" else [(0, 0), (depth, 0), (depth, L), (0, L)]
                if mat == "Wood":
                    uv = [(0, .28), (0, .47), (L / 2, .47), (L / 2, .28)]
                poly(g, pts, mat, uv, shade, hint)
            else:
                region_face(g, pts, mat, shade, hint)


def walls():
    front = Side((-W, -D, 0), (1, 0, 0), 2 * W)
    right = Side((W, -D, 0), (0, 1, 0), 2 * D)
    back = Side((W, D, 0), (-1, 0, 0), 2 * W)
    left = Side((-W, D, 0), (0, -1, 0), 2 * D)
    return front, right, back, left


STALL = (.25, 3.05, .95, 2.45)        # on the front: u0, u1, z0, z1
FRONT_DOOR = (3.6, 4.7, 0, 2.25)
BACK_DOOR = (2.0, 3.1, 0, 2.25)       # u on the back wall runs from x = +3 to -3
BACK_WINDOW = (4.2, 5.2, 1.2, 2.2)
SIDE_WINDOW = (1.95, 2.95, 1.2, 2.25)


def gable(g, side, low):
    tri = [side.at(0, EAVE), side.at(2 * W, EAVE), side.at(W, APEX)]
    poly(g, tri, "Plaster", [(p @ side.r / 2.4, p[2] / 2.4) for p in tri], [1, 1, .9], side.n)
    if low:
        return
    # King post and two struts as on the sheet, an A under the ridge.
    side.beam(g, (W, EAVE + .1), (W, APEX - .05), .18)
    for s in (-1, 1):
        side.beam(g, (W + s * 2.15, EAVE + .1), (W + s * .35, APEX - .55), .16)


def door(g, side, hole, low):
    u0, u1, z0, z1 = hole
    leaf = [side.at(u0, z0, -.12), side.at(u1, z0, -.12), side.at(u1, z1, -.12), side.at(u0, z1, -.12)]
    if low:
        leaf = [side.at(u0, z0, .01), side.at(u1, z0, .01), side.at(u1, z1, .01), side.at(u0, z1, .01)]
    # Grain upright: the picture's u runs up the door, its four planks across.
    w = (u1 - u0) / 1.1
    poly(g, leaf, "Wood", [(0, 0), (0, w), (z1 / 2, w), (z1 / 2, 0)], [.62, .62, .72, .72], side.n)
    if low:
        for u in (u0 - .1, u1):
            side.quad(g, u, u + .1, z0, z1 + .1, .02, "Wood", shade=(.4, .4))
        return
    side.reveal(g, hole, .12, "Wood", .45, sill=False)
    for z in (.45, 1.8):  # iron straps from the hinge side
        a, b = side.at(u1 - .02, z, -.1), side.at(u0 + .25, z, -.1)
        box(g, a, b, .012, .07, mat="door_iron", ends=False)
    ring = side.at(u0 + .17, 1.05, -.08)
    pts = [ring + side.r * .055 * math.sin(tau) + UP * (-.055 * math.cos(tau)) + side.n * 0 for tau in np.linspace(0, math.tau, 11)]
    rope_path(g, pts, .011, 4, "iron")
    box(g, side.at(u0 + .17, .99, -.115), side.at(u0 + .17, 1.11, -.115), .06, .015, mat="iron", ends=False)
    # Frame round the door.
    for u in (u0 - .07, u1 + .07):
        side.beam(g, (u, 0), (u, z1 + .14), .14)
    side.beam(g, (u0 - .14, z1 + .07), (u1 + .14, z1 + .07), .14)


def window(g, side, hole, low):
    u0, u1, z0, z1 = hole
    d = .01 if low else -.1
    pane = [side.at(u0, z0, d), side.at(u1, z0, d), side.at(u1, z1, d), side.at(u0, z1, d)]
    region_face(g, pane, "glass", 1.0, side.n)
    for s, (a, b) in ((-1, (u0 - .62, u0 - .04)), (1, (u1 + .04, u1 + .62))):
        pts = [side.at(a, z0 + .02, .05), side.at(b, z0 + .02, .05), side.at(b, z1 - .02, .05), side.at(a, z1 - .02, .05)]
        st = [(0, 0), (1, 0), (1, 1), (0, 1)] if s < 0 else [(1, 0), (0, 0), (0, 1), (1, 1)]
        region_face(g, pts, "shutter", 1.0, side.n, st)
        if not low:  # edges of the shutter boards
            for u in (a, b):
                pts = [side.at(u, z0 + .02, 0), side.at(u, z0 + .02, .05), side.at(u, z1 - .02, .05), side.at(u, z1 - .02, 0)]
                region_face(g, pts, "shutter", .6, side.r if u == b else -side.r, [(0, 0), (.1, 0), (.1, 1), (0, 1)])
    if low:
        side.quad(g, u0 - .1, u1 + .1, z0 - .12, z0, .03, "Wood", shade=(.45, .45))
        return
    side.reveal(g, hole, .1, "Plaster", .8, sill=False)
    # Frame and sill.
    for u in (u0 - .05, u1 + .05):
        side.beam(g, (u, z0 - .05), (u, z1 + .05), .1, .05)
    side.beam(g, (u0 - .1, z1 + .05), (u1 + .1, z1 + .05), .1, .05)
    a, b = side.at(u0 - .14, z0 - .06, .05), side.at(u1 + .14, z0 - .06, .05)
    box(g, a, b, .14, .08, band=1, shade=(.55, .55))


def plinth(g, side, holes, z0=0.0, z1=PLINTH, low=False):
    side.wall(g, z0, z1, holes, "Stone", 1.6, (.8, 1), out=.05)
    if low:
        return
    # Cap: the top of the stone ledge, and its ends at the corners.
    us = sorted({0, side.width, *[h[i] for h in holes if h[2] < z1 for i in (0, 1)]})
    for a, b in zip(us, us[1:]):
        if any(h[0] <= (a + b) / 2 <= h[1] and h[2] < z1 for h in holes):
            continue
        pts = [side.at(a, z1, 0), side.at(b, z1, 0), side.at(b, z1, .05), side.at(a, z1, .05)]
        poly(g, pts, "Stone", [(a / 1.6, .0), (b / 1.6, 0), (b / 1.6, .03), (a / 1.6, .03)], 1.08, UP)
    for h in holes:
        if h[2] < z1:
            for u in (h[0], h[1]):
                pts = [side.at(u, z0, 0), side.at(u, z0, .05), side.at(u, min(z1, h[3]), .05), side.at(u, min(z1, h[3]), 0)]
                poly(g, pts, "Stone", [(0, 0), (.03, 0), (.03, z1 / 1.6), (0, z1 / 1.6)], .8, side.r if u == h[0] else -side.r)
    for u, hint in ((0, -side.r), (side.width, side.r)):
        pts = [side.at(u, z0, 0), side.at(u, z0, .05), side.at(u, z1, .05), side.at(u, z1, 0)]
        poly(g, pts, "Stone", [(0, 0), (.03, 0), (.03, z1 / 1.6), (0, z1 / 1.6)], .9, hint)


def frame(g, side, posts, low, sill=True, eave=True):
    """Corner posts, posts, the sill beam on the stone and the beam under the eaves."""
    if eave:
        side.beam(g, (-.12, EAVE - .1), (side.width + .12, EAVE - .1), .2)
    if low:
        return
    for u in posts:
        side.beam(g, (u, PLINTH), (u, EAVE - .2), .2)
    if sill:
        side.beam(g, (0, PLINTH + .06), (side.width, PLINTH + .06), .12, .05)


def roof(g, low):
    """Two slopes of slate from the ridge to the eaves, the soffit, bargeboards and the ridge cap."""
    xo, yo = W + .4, D + .45
    z_eave = RIDGE - K * xo
    for s in (-1, 1):
        top = [(0, -yo, RIDGE), (s * xo, -yo, z_eave), (s * xo, yo, z_eave), (0, yo, RIDGE)]
        slope = math.hypot(xo, RIDGE - z_eave)
        poly(g, top, "Roof", [(-yo / 2.2, 0), (-yo / 2.2, slope / 2.2), (yo / 2.2, slope / 2.2), (yo / 2.2, 0)], [1.0, .9, .9, 1.0], (s * .6, 0, 1))
        under = [(p[0], p[1], p[2] - THICK) for p in top]
        poly(g, under, "Wood", [(-yo / 2, 0), (-yo / 2, 1), (yo / 2, 1), (yo / 2, 0)], .3, (0, 0, -1))
        # Eaves edge.
        e = [(s * xo, -yo, z_eave), (s * xo, yo, z_eave), (s * xo, yo, z_eave - THICK), (s * xo, -yo, z_eave - THICK)]
        poly(g, e, "Wood", [(0, .78), (2 * yo / 2, .78), (2 * yo / 2, .97), (0, .97)], .45, (s, 0, 0))
        for y in (-yo, yo):
            # Bargeboard under the roof edge at each gable.
            a, b = np.array([0, y, RIDGE - THICK / 2]), np.array([s * xo, y, z_eave - THICK / 2])
            if low:
                pts = [a + [0, 0, .12], b + [0, 0, .12], b - [0, 0, .24], a - [0, 0, .24]]
                poly(g, pts, "Wood", [(0, .03), (2.3, .03), (2.3, .22), (0, .22)], .4, (0, np.sign(y), 0))
            else:
                box(g, a + [0, np.sign(y) * .03, -.06], b + [s * .05, np.sign(y) * .03, -.06], .08, .26, band=3, shade=(.4, .4))
    # Ridge cap.
    box(g, (0, -yo - .05, RIDGE - .02), (0, yo + .05, RIDGE - .02), .2, .14, band=2, shade=(.38, .38), ends=not low)


def awning(g, front, low):
    """The striped awning over the stall: slope, underside, the scalloped valance and the side flaps."""
    u0, u1 = STALL[0] - .2, STALL[1] + .2
    z_wall, z_edge, out = 2.62, 2.22, 1.0
    a, b, c, d = front.at(u0, z_wall, 0), front.at(u1, z_wall, 0), front.at(u1, z_edge, out), front.at(u0, z_edge, out)
    region_face(g, [d, c, b, a], "awning", 1.0, (0, -.4, 1), [(0, 1), (1, 1), (1, 0), (0, 0)])
    region_face(g, [a, b, c, d], "awning", .55, (0, .4, -1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    drop = .3
    n = 12
    for i in range(n):
        s0, s1 = i / n, (i + 1) / n
        ua, ub = u0 + (u1 - u0) * s0, u0 + (u1 - u0) * s1
        arc = [] if low else [(ua + (ub - ua) * k / 4, z_edge - drop - .09 * math.sin(math.pi * k / 4)) for k in range(4, -1, -1)]
        if low:
            arc = [(ub, z_edge - drop), (ua, z_edge - drop)]
        pts = [front.at(ua, z_edge, out), front.at(ub, z_edge, out)] + [front.at(u, z, out) for u, z in arc]
        st = [(s0, 1), (s1, 1)] + [((u - u0) / (u1 - u0), .1 if low else (z - (z_edge - drop - .09)) / (drop + .09) * .9) for u, z in arc]
        region_face(g, pts, "awning", 1.0, front.n, st)
        region_face(g, pts, "awning", .55, -front.n, st)
        if low:
            break
    if low:
        # One face for the whole valance.
        g.faces.pop(); g.faces.pop()
        pts = [front.at(u0, z_edge, out), front.at(u1, z_edge, out), front.at(u1, z_edge - drop, out), front.at(u0, z_edge - drop, out)]
        region_face(g, pts, "awning", 1.0, front.n, [(0, 1), (1, 1), (1, .1), (0, .1)])
    for u, hint in ((u0, -front.r), (u1, front.r)):
        pts = [front.at(u, z_wall, 0), front.at(u, z_edge, out), front.at(u, z_edge - drop, out), front.at(u, z_wall - .35, 0)]
        st = [(0, 1), (.5, 1), (.5, .1), (0, .4)]
        region_face(g, pts, "awning", .9, hint, st)
        region_face(g, pts, "awning", .5, -hint, st)
    if not low:
        for u in (u0 + .04, u1 - .04):  # wooden arms under the awning
            box(g, front.at(u, 1.75, .02), front.at(u, z_edge - .04, out - .06), .05, .05, band=1, shade=(.45, .45))


def stall(g, front, low):
    u0, u1, z0, z1 = STALL
    depth = .7
    if low:
        region_face(g, [front.at(u0, z0, .01), front.at(u1, z0, .01), front.at(u1, z1, .01), front.at(u0, z1, .01)], "shelf", .9, front.n)
    else:
        back = [front.at(u0, z0, -depth), front.at(u1, z0, -depth), front.at(u1, z1, -depth), front.at(u0, z1, -depth)]
        region_face(g, back, "shelf", .85, front.n)
        front.reveal(g, (u0, u1, z0, z1), depth, "Wood", .42, sill=False)
        # Inner counter top and two real shelves with jars, in front of the painted ones.
        pts = [front.at(u0, z0, -depth), front.at(u1, z0, -depth), front.at(u1, z0, 0), front.at(u0, z0, 0)]
        poly(g, pts, "Wood", [(0, 0), (2.8 / 2, 0), (2.8 / 2, .7), (0, .7)], [.45, .45, .8, .8], UP)
        for zb in (1.55,):
            box(g, front.at(u0, zb, -depth + .12), front.at(u1, zb, -depth + .12), .24, .04, band=2, shade=(.55, .55), ends=False)
        rng = np.random.default_rng(4)
        for k, (u, zb) in enumerate(((.55, 1.57), (.95, 1.57), (1.75, 1.57), (2.3, 1.57), (2.7, 1.57))):
            r = rng.uniform(.06, .09)
            hgt = rng.uniform(.16, .26)
            lathe(g, front.at(u, zb, -depth + .14), [(0, 0), (r * .8, 0), (r, hgt * .45), (r * .6, hgt * .85), (r * .45, hgt), (0, hgt)], 7, "Trim", "pot")
        # A glass float in a net and a coil of rope hanging at the right of the opening.
        f = front.at(u1 - .28, 1.92, -.2)
        lathe(g, f + [0, 0, -.13], [(0, 0), (.09, .025), (.13, .13), (.09, .235), (0, .26)], 8, "Trim", "float_glass")
        rope_path(g, [f + [0, 0, .13], front.at(u1 - .28, z1, -.2)], .008, 3, "rope_tan")
    # Counter board on brackets, as on the sheet.
    a, b = front.at(u0 - .1, z0 - .03, .2), front.at(u1 + .1, z0 - .03, .2)
    box(g, a, b, .5 if not low else .45, .07, band=0, shade=(.75, .75), ends=True)
    if low:
        return
    for u in (u0 + .08, (u0 + u1) / 2, u1 - .08):
        box(g, front.at(u, z0 - .52, .03), front.at(u, z0 - .07, .03), .07, .07, band=1, shade=(.42, .42))
        box(g, front.at(u, z0 - .45, .05), front.at(u, z0 - .08, .38), .06, .06, band=1, shade=(.42, .42))
    goods(g, front, z0 + .005)


def goods(g, front, top):
    """On the counter, left to right: two potions, salted rolls in a basket, the crab-bait jar."""
    def at(u, out):
        return front.at(u, top, out)
    # Large round potion and a small one.
    for u, s in ((.55, 1.0), (.85, .72)):
        p = at(u, .22)
        prof = [(0, 0), (.07, 0), (.105, .04), (.115, .09), (.1, .14), (.06, .175), (.03, .19), (.028, .24), (.034, .25)]
        lathe(g, p, [(r * s, z * s) for r, z in prof], 12, "Trim", "potion")
        cylinder(g, p + UP * .245 * s, p + UP * .3 * s, .03 * s, .027 * s, 6, "Trim", "cork", caps=(False, True), cap_region="cork")
    # Basket of rolls on a checked cloth.
    p = at(1.45, .2)
    rx, ry = .27, .17
    prof = [(0, 0), (.85, 0), (1.0, .07), (1.04, .13)]
    lathe_oval(g, p, prof, rx, ry, 14, "basket")
    cloth = [p + [-.2, -.17, .135], p + [.18, -.19, .135], p + [.1, -.27, .06], p + [-.12, -.26, .055]]
    region_face(g, cloth, "cloth", .95, (0, -.5, 1))
    rng = np.random.default_rng(9)
    for k, (dx, dy, turn) in enumerate(((-.13, .03, .3), (.0, .05, -.2), (.13, .02, .5), (-.06, -.06, -.6), (.08, -.06, .1))):
        bun(g, p + [dx, dy, .12 + .02 * (k > 2)], turn, rng)
    # Crab-bait jar with its cloth cover and twine.
    p = at(2.35, .22)
    prof = [(0, 0), (.1, 0), (.125, .04), (.13, .16), (.11, .22), (.105, .245)]
    lathe(g, p, prof, 12, "Trim", "jar")
    lathe(g, p, [(.15, .195), (.125, .245), (.115, .275), (.06, .295), (0, .3)], 12, "Trim", "cloth")
    pts = [p + [.118 * math.cos(a), .118 * math.sin(a), .25] for a in np.linspace(0, math.tau, 13)]
    rope_path(g, pts, .007, 3, "rope_tan")


def lathe_oval(g, base, profile, rx, ry, sides, region):
    """lathe() squeezed into an oval."""
    h = Geo()
    lathe(h, (0, 0, 0), profile, sides, "Trim", region)
    for pts, uvs, mat, shade, smooth in h.faces:
        g.faces.append(([np.asarray(base) + [p[0] * rx, p[1] * ry, p[2]] for p in pts], uvs, mat, shade, smooth))


def bun(g, at, turn, rng):
    """A salted roll: a squashed bulb, a little bent."""
    h = Geo()
    prof = [(0, -.045), (.03, -.042), (.045, -.02), (.048, .0), (.04, .025), (.022, .04), (0, .045)]
    lathe(h, (0, 0, 0), prof, 7, "Trim", "bread", axis=(1, 0, 0))
    c, s = math.cos(turn), math.sin(turn)
    for pts, uvs, mat, shade, smooth in h.faces:
        moved = []
        for p in pts:
            x, y, z = p[0] * 1.7, p[1], p[2] * .8
            z += -.25 * x * x * 4  # bend the ends down
            moved.append(np.asarray(at) + [x * c - y * s, x * s + y * c, z])
        g.faces.append((moved, uvs, mat, shade, smooth))


def sign(g, front, low):
    """The gold-boat sign hung from a blue rope knot under the ridge."""
    cx, cz, rx, rz, out = W, 3.48, .98, .43, .16
    n = 12 if low else 28
    ring = [(math.cos(math.tau * i / n), math.sin(math.tau * i / n)) for i in range(n)]
    face = [front.at(cx + rx * c, cz + rz * s, out + .035) for c, s in ring]
    st = [(.5 + .5 * c, .5 + .5 * s) for c, s in ring]
    region_face(g, face, "sign", 1.0, front.n, st)
    backf = [front.at(cx + rx * c, cz + rz * s, out - .035) for c, s in ring]
    region_face(g, backf, "dark", .7, -front.n, st)
    if not low:
        for i in range(n):
            j = (i + 1) % n
            pts = [backf[i], backf[j], face[j], face[i]]
            c, s = ring[i]
            region_face(g, pts, "sign", .8, (front.r * c + UP * s), [(.5 + .5 * c, .5 + .5 * s)] * 4)
        boat(g, front, cx, cz, out + .035)
    knot = front.at(cx, 4.28, .1)
    hooks = [front.at(cx + s * .66, cz + rz * .74, out) for s in (-1, 1)]
    for hk in hooks:
        if low:
            box(g, knot, hk, .04, .04, mat="rope_blue", ends=False)
        else:
            rope_path(g, [knot, (knot * 2 + hk) / 3 + UP * .01, (knot + hk * 2) / 3, hk + UP * .05], .026, 6, "rope_blue")
            pts = [hk + front.r * .045 * math.sin(t) + UP * .045 * math.cos(t) for t in np.linspace(0, math.tau, 9)]
            rope_path(g, pts, .011, 4, "brass")
    if not low:
        for dx, dz, r in ((0, .03, .075), (-.07, -.03, .06), (.07, -.03, .06), (0, .1, .05)):
            p = knot + front.r * dx + UP * dz
            lathe(g, p + UP * -r, [(0, 0), (r * .8, r * .4), (r, r), (r * .8, r * 1.6), (0, r * 2)], 7, "Trim", "rope_blue")
        rope_path(g, [knot + UP * .1, front.at(cx, APEX - .25, .0)], .02, 5, "rope_blue")


def boat(g, front, cx, cz, out):
    """The raised golden boat: hull, mast and sail, a little proud of the board."""
    def extrude(outline, depth, region):
        pts0 = [front.at(cx + u, cz + z, out) for u, z in outline]
        pts1 = [front.at(cx + u, cz + z, out + depth) for u, z in outline]
        us = [u for u, _ in outline]
        zs = [z for _, z in outline]
        st = [((u - min(us)) / (max(us) - min(us) + 1e-9), (z - min(zs)) / (max(zs) - min(zs) + 1e-9)) for u, z in outline]
        region_face(g, pts1, region, 1.0, front.n, st)
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            region_face(g, [pts0[i], pts0[j], pts1[j], pts1[i]], region, .75, None, [(0, 0), (1, 0), (1, 1), (0, 1)])
            # make the side face point away from the middle
            pts = g.faces[-1][0]
            mid = (pts[0] + pts[1]) / 2 - front.at(cx + np.mean(us), cz + np.mean(zs), out)
            n = np.cross(pts[1] - pts[0], pts[2] - pts[1])
            if np.dot(n, mid) < 0:
                f = g.faces.pop()
                g.faces.append((f[0][::-1], f[1][::-1], f[2], f[3][::-1], f[4]))
    extrude([(-.42, .02), (.42, .02), (.32, -.16), (-.3, -.16)], .03, "brass")
    extrude([(-.012, .02), (.012, .02), (.012, .36), (-.012, .36)], .025, "bronze")
    extrude([(.03, .06), (.27, .06), (.03, .34)], .02, "brass")
    extrude([(-.03, .08), (-.03, .3), (-.2, .08)], .02, "brass")


def lantern(g, side, u, low):
    p = side.at(u, 2.42, 0)
    arm_end = side.at(u, 2.42, .38)
    box(g, p, arm_end, .04, .04, mat="iron", ends=False)
    if low:
        box(g, arm_end + UP * -.08, arm_end + UP * -.42, .18, .18, mat="glow", ends=True)
        return
    box(g, side.at(u, 2.1, 0), side.at(u, 2.38, .3), .03, .03, mat="iron", ends=False)
    body = arm_end - UP * .1
    cylinder(g, body - UP * .32, body - UP * .06, .09, .1, 6, "Trim", "glow", caps=(True, False), cap_region="iron")
    cylinder(g, body - UP * .06, body + UP * .06, .13, .02, 6, "Trim", "brass", caps=(True, False), cap_region="brass")
    cylinder(g, body - UP * .36, body - UP * .32, .07, .1, 6, "Trim", "brass", caps=(True, False), cap_region="brass")


def bollard(g, at, low):
    """The little stone post at the front corner on the sheet."""
    sides = 6 if low else 8
    prof = [(.16, 0), (.15, .5), (.12, .6), (.0, .66)]
    at = np.asarray(at, float)
    for j in range(len(prof) - 1):
        (r0, z0), (r1, z1) = prof[j], prof[j + 1]
        for i in range(sides):
            a0, a1 = math.tau * i / sides, math.tau * (i + 1) / sides
            q = [at + [r0 * math.cos(a0), r0 * math.sin(a0), z0], at + [r0 * math.cos(a1), r0 * math.sin(a1), z0],
                 at + [r1 * math.cos(a1), r1 * math.sin(a1), z1], at + [r1 * math.cos(a0), r1 * math.sin(a0), z1]]
            uv = [(i / sides, z0), ((i + 1) / sides, z0), ((i + 1) / sides, z1), (i / sides, z1)]
            if r1 < 1e-6:
                poly(g, [q[0], q[1], q[2]], "Stone", uv[:3], [.9, .9, 1.05])
            else:
                poly(g, q, "Stone", uv, [.75, .75, .95, .95])


def house(low=False):
    g = Geo()
    front, right, back, left = walls()
    side_holes = [SIDE_WINDOW]
    # Stone base all round; at the back it also goes down into the water under the deck.
    plinth(g, front, [FRONT_DOOR], low=low)
    plinth(g, right, [], low=low)
    plinth(g, left, [], low=low)
    plinth(g, back, [BACK_DOOR], low=low, z1=.55)
    back.wall(g, -1.4, 0, [], "Stone", 1.6, (.45, .75), out=.05)
    for s in (-1, 1):  # short returns of the foundation where the side walls meet the water
        x = s * (W + .05)
        pts = [(x, D - .6, -1.4), (x, D + .05, -1.4), (x, D + .05, 0), (x, D - .6, 0)]
        poly(g, pts, "Stone", [(0, 0), (.4, 0), (.4, .9), (0, .9)], .55, (s, 0, 0))
    # Plaster above the stone.
    front.wall(g, PLINTH, EAVE, [STALL, FRONT_DOOR], "Plaster", 2.4, (.92, 1))
    for sd in (right, left):
        sd.wall(g, PLINTH, EAVE, side_holes, "Plaster", 2.4, (.9, 1))
    back.wall(g, .55, EAVE, [BACK_DOOR, BACK_WINDOW], "Plaster", 2.4, (.88, 1))
    for sd in (front, back):
        gable(g, sd, low)
    # Timber frame.
    frame(g, front, [.1, 3.32, 5.9], low, sill=False)
    front.beam(g, (STALL[0] - .1, STALL[3] + .08), (STALL[1] + .1, STALL[3] + .08), .16) if not low else None
    frame(g, right, [.1, 1.05, 3.85, 4.9], low)
    frame(g, left, [.1, 1.05, 3.85, 4.9], low)
    frame(g, back, [.1, 1.55, 3.75, 5.9], low, sill=False)
    if not low:
        for sd in (right, left):  # knee braces up to the eaves beam
            sd.beam(g, (1.12, 2.0), (1.75, EAVE - .2), .14)
            sd.beam(g, (3.78, 2.0), (3.15, EAVE - .2), .14)
        back.beam(g, (.12, PLINTH - .1 + .2), (BACK_DOOR[0] - .1, PLINTH - .1 + .2), .12, .05)
    else:
        for sd in (front, right, back, left):
            for u in (.1, sd.width - .1):
                sd.quad(g, u - .1, u + .1, PLINTH, EAVE - .2, .02, "Wood", shade=(.4, .4))
    stall(g, front, low)
    awning(g, front, low)
    door(g, front, FRONT_DOOR, low)
    door(g, back, BACK_DOOR, low)
    for sd in (right, left):
        window(g, sd, SIDE_WINDOW, low)
    window(g, back, BACK_WINDOW, low)
    sign(g, front, low)
    lantern(g, front, 5.45, low)
    roof(g, low)
    bollard(g, (-W - .45, -D - .45, 0), low)
    if not low:
        # Down pipe at the front right corner, as on the side view.
        cylinder(g, (W + .07, -D + .12, .05), (W + .07, -D + .12, EAVE - .05), .05, .05, 6, "Trim", "bronze", caps=(False, False))
        box(g, (W + .07, -D + .12, EAVE - .05), (W + .07, -D + .12, EAVE + .02), .12, .12, mat="bronze")
    return g


def deck(low=False):
    """The back deck, flush with the back door sill, 1.5 m out over the water, roped round with blue rope."""
    g = Geo()
    x0, x1, y0, y1 = -W - .2, W + .2, D + .05, D + .05 + DECK_OUT
    top = 0.0
    if low:
        poly(g, [(x0, y0, top), (x1, y0, top), (x1, y1, top), (x0, y1, top)], "Wood", [(0, 0), (3.2, 0), (3.2, 1.5 / .8), (0, 1.5 / .8)], .9, UP)
        for pts, hint in (([(x0, y1, top), (x1, y1, top), (x1, y1, top - .3), (x0, y1, top - .3)], (0, 1, 0)),
                          ([(x0, y0, top), (x0, y1, top), (x0, y1, top - .3), (x0, y0, top - .3)], (-1, 0, 0)),
                          ([(x1, y0, top), (x1, y1, top), (x1, y1, top - .3), (x1, y0, top - .3)], (1, 0, 0))):
            poly(g, pts, "Wood", [(0, .03), (3, .03), (3, .22), (0, .22)], .6, hint)
    else:
        n = 6
        rng = np.random.default_rng(3)
        for i in range(n):
            a, b = y0 + DECK_OUT * i / n + .006, y0 + DECK_OUT * (i + 1) / n - .006
            m = (a + b) / 2
            box(g, (x0 - rng.uniform(0, .04), m, top - .035), (x1 + rng.uniform(0, .04), m, top - .035), b - a, .07, band=int(rng.integers(4)), shade=(.85, .85), bottom=False)
        for x in (-W, -1.0, 1.0, W):  # joists
            box(g, (x, y0 - .05, top - .17), (x, y1, top - .17), .1, .2, band=2, shade=(.5, .5))
        box(g, (x0, y1 - .12, top - .3), (x1, y1 - .12, top - .3), .14, .2, band=3, shade=(.5, .5))
    posts = [(-W - .1, y1 - .1), (-1.05, y1 - .1), (1.05, y1 - .1), (W + .1, y1 - .1), (-W - .1, y0 + .12), (W + .1, y0 + .12)]
    for x, y in posts:
        if low:
            box(g, (x, y, WATER - .6), (x, y, .95), .2, .2, band=1, shade=(.45, .8), ends=False)
            continue
        cylinder(g, (x, y, WATER - 1.0), (x, y, .92), .11, .1, 8, "Wood", shade=(.4, .85), caps=(False, False))
        lathe(g, (x, y, .92), [(.1, 0), (.11, .03), (.08, .09), (0, .12)], 8, "Trim", "end_grain")
        a = np.array([x, y, .8])
        pts = [a + [.112 * math.cos(t), .112 * math.sin(t), 0] for t in np.linspace(0, math.tau, 9)]
        rope_path(g, pts, .018, 4, "rope_blue")
    # Rope swags between the posts: along the outer edge and the two ends.
    spans = [(posts[0], posts[1]), (posts[1], posts[2]), (posts[2], posts[3]), (posts[4], posts[0]), (posts[5], posts[3])]
    for (ax, ay), (bx, by) in spans:
        a, b = np.array([ax, ay, .8]), np.array([bx, by, .8])
        if low:
            box(g, a, b, .04, .04, mat="rope_blue", ends=False)
            continue
        L = np.linalg.norm(b - a)
        pts = [a + (b - a) * t - UP * (.28 * L / 2.1) * 4 * t * (1 - t) for t in np.linspace(0, 1, 9)]
        rope_path(g, pts, .022, 6, "rope_blue")
    if not low:
        for (x, y) in posts[:4]:  # knee braces under the deck between piles
            for s in (-1, 1):
                if abs(x + s * .7) > W + .3:
                    continue
                box(g, (x, y + .02, -.65), (x + s * .7, y + .02, -.28), .07, .1, band=1, shade=(.4, .5))
    return g


def finish(g):
    """Trim faces go into the lower left quarter of the Detail atlas."""
    faces = []
    for pts, uvs, mat, shade, smooth in g.faces:
        if mat == "Trim":
            uvs, mat = [(u * .5, v * .5) for u, v in uvs], "Detail"
        faces.append((pts, uvs, mat, shade, smooth))
    g.faces = faces
    return g


NOTE = ("Origin: middle of the 6 x 5 m footprint at street level. Front (street, stall counter) faces -Y Blender = +Z glTF: "
        "at rot 0 it faces map south. Stall left (-X), door right. Back door and deck face +Y Blender (map north at rot 0). "
        "Grocery_Deck is the back deck over the water, flush with the sill; leave it out where the back is not on water. "
        "Water 0.8 m under the street, piles reach 1.8 m under the deck.")


def build(low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Texture memory on this floor is near its limit (development-notes.md): small repeating pictures, no normal maps.
    big = 128 if low else 256
    lw.material("Plaster", lw.image("plaster", paint_plaster(big)), rough=.95)
    lw.material("Stone", lw.image("stone", paint_blocks(big)[0]), rough=.92)
    lw.material("Roof", lw.image("slate", paint_slate(big)[0]), rough=.7)
    lw.material("Wood", lw.image("wood", lw.paint_wood(big)), rough=.8)
    lw.material("Detail", lw.image("detail", paint_detail(512 if low else 1024)), rough=.55)
    tag = "_Low" if low else ""
    root = bpy.data.objects.new("Grocery" + tag, None)
    bpy.context.scene.collection.objects.link(root)
    made = {}
    for name, g in (("Grocery_House" + tag, finish(house(low))), ("Grocery_Deck" + tag, finish(deck(low)))):
        mats = [m for m in ("Plaster", "Stone", "Roof", "Wood", "Detail") if any(f[2] == m for f in g.faces)]
        obj = g.mesh(name, mats)
        obj.parent = root
        made[name] = g.triangles()
    root["grocery"] = {"note": NOTE, "width": 6, "depth": 5, "ridge": RIDGE, "deck_out": DECK_OUT, "water": WATER,
                       "counter": [-1.35, -2.9], "stand": [-1.35, -3.6], "lod": "far" if low else "near"}
    path = out_dir / ("grocery_low.glb" if low else "grocery.glb")
    lw.export(path)
    lw.report(path)
    for k, t in made.items():
        print(f"PART {k:24} {t:6}")
    return made


if __name__ == "__main__":
    which = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["high", "low"]
    for w in which:
        build(w == "low")
