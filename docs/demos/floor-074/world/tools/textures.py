#!/usr/bin/env python3
"""Procedural PBR tiles and the foliage atlas for Floor 074. Original work, no source images.
Run: python3 textures.py <out dir>.  Needs numpy, opencv-python, cairocffi."""
import sys, math, random
from pathlib import Path
import numpy as np, cv2, cairocffi as cairo

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
N = 1024
rng = np.random.default_rng(74)

def noise(beta=2.0, lo=1, hi=400, seed=None, stretch=(1, 1)):
    """Tileable filtered noise in 0..1 (periodic because it is built in frequency space)."""
    r = np.random.default_rng(seed) if seed is not None else rng
    f = np.fft.fft2(r.standard_normal((N, N)))
    ky, kx = np.meshgrid(np.fft.fftfreq(N) * N * stretch[1], np.fft.fftfreq(N) * N * stretch[0], indexing='ij')
    k = np.hypot(kx, ky); k[0, 0] = 1
    a = np.where((k >= lo) & (k <= hi), k ** (-beta / 2), 0); a[0, 0] = 0
    x = np.fft.ifft2(f * a).real
    lo_, hi_ = np.percentile(x, [1, 99])
    return np.clip((x - lo_) / (hi_ - lo_), 0, 1)

def blur(h, s): return cv2.GaussianBlur(np.tile(h.astype(np.float32), (3, 3)), (0, 0), s)[N:2*N, N:2*N]
def mix(a, b, t): return a + (b - a) * t[..., None]
def col(*c): return np.array(c, np.float32) / 255
def ramp(t, *cs):
    t = np.clip(t, 0, 1) * (len(cs) - 1); i = np.minimum(t.astype(int), len(cs) - 2); f = (t - i)[..., None]
    c = np.stack([col(*x) for x in cs]); return c[i] * (1 - f) + c[i + 1] * f

def save(name, rgb, h, rough, strength=3.0, q=82):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength * 8
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength * 8
    l = np.sqrt(dx*dx + dy*dy + 1)
    nr = np.stack([-dx/l*.5+.5, dy/l*.5+.5, np.clip(rough, 0, 1)], -1)
    for suffix, im, qq in (('a', rgb, q), ('n', nr, 80)):
        im = (np.clip(im, 0.02, .95) * 255).astype(np.uint8)
        for qx in range(qq, 30, -6):
            cv2.imwrite(str(OUT / f'{name}_{suffix}.webp'), im[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, qx])
            if (OUT / f'{name}_{suffix}.webp').stat().st_size < 380e3: break
    print(name, *[(OUT / f'{name}_{s}.webp').stat().st_size // 1024 for s in 'an'], 'KB')

def surface():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, N, N); return s, cairo.Context(s)
def pixels(s):
    a = np.frombuffer(s.get_data(), np.uint8).reshape(s.get_height(), s.get_width(), 4).astype(np.float32) / 255
    return a[..., 2::-1], a[..., 3]
def wrapped(cr, x, y, r, fn):
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            if -r < x + ox < N + r and -r < y + oy < N + r:
                cr.save(); cr.translate(x + ox, y + oy); fn(cr); cr.restore()

# ---------- masonry ----------
def courses(rows, per, jitter, gap, seed, bond=.5, wob=3):
    """Label map, edge distance (px) and per-block random for a coursed wall."""
    r = np.random.default_rng(seed)
    wx = (noise(2.4, 2, 24, seed+1) - .5) * wob * 2; wy = (noise(2.4, 2, 24, seed+2) - .5) * wob * 2
    Y, X = np.mgrid[0:N, 0:N].astype(np.float32); X = (X + wx) % N; Y = (Y + wy) % N
    hs = r.uniform(1 - jitter, 1 + jitter, rows); ys = np.concatenate([[0], np.cumsum(hs) / hs.sum() * N])
    lab = np.zeros((N, N), int); edge = np.zeros((N, N), np.float32); k = 0
    for i in range(rows):
        ws = r.uniform(1 - jitter, 1 + jitter, per); xs = np.concatenate([[0], np.cumsum(ws) / ws.sum() * N])
        off = (i * bond + r.uniform(-.1, .1)) * N / per
        m = (Y >= ys[i]) & (Y < ys[i+1]); xx = (X - off) % N
        j = np.clip(np.searchsorted(xs, xx, 'right') - 1, 0, per - 1)
        e = np.minimum(np.minimum(xx - xs[j], xs[j+1] - xx), np.minimum(Y - ys[i], ys[i+1] - Y))
        lab[m] = (k + j)[m]; edge[m] = e[m]; k += per
    return lab, edge - gap, r.uniform(0, 1, k)

def brick():
    lab, e, rnd = courses(16, 6, .06, 2.6, 5, wob=2)
    v = rnd[lab]; fine = noise(1.1, 12, 400, 11); big = noise(2.6, 1, 12, 12)
    face = np.clip(e / 5, 0, 1); pits = np.clip((fine - .72) * 4, 0, 1)
    c = ramp(v * .75 + fine * .25, (104, 58, 42), (141, 78, 54), (158, 94, 64), (176, 116, 82), (120, 74, 60))
    c = mix(c, col(92, 84, 74), np.clip(big - .55, 0, 1) * .7)
    mortar = ramp(fine, (150, 139, 122), (178, 166, 146)) * .82
    save('brick', mix(mortar, c * (.82 + .3 * fine)[..., None], face), face * (.75 + .25 * v) - pits * .12 + fine * .1, .78 + .15 * fine, 1.3)

def ashlar():
    lab, e, rnd = courses(6, 4, .22, 3, 21, wob=5)
    v = rnd[lab]; fine = noise(1.2, 8, 400, 22); big = noise(2.4, 1, 14, 23); mid = noise(1.8, 5, 60, 24)
    face = np.clip(e / 16, 0, 1) ** .6
    c = ramp(v * .5 + mid * .3 + fine * .2, (118, 111, 100), (143, 135, 121), (163, 154, 137), (178, 170, 152))
    c = mix(c, col(97, 103, 76), np.clip(big * 1.5 - .82, 0, 1))
    c = mix(col(74, 69, 60) * (.8 + .3 * fine[..., None]), c, face)
    save('ashlar', c, face * .8 + mid * .22 * face + fine * .07 + v * .1, .8 + .12 * fine, 1.8)

def obsidian():
    r = np.random.default_rng(31); P = r.uniform(0, N, (64, 2)); T = r.uniform(-1, 1, (64, 2))
    Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
    X2 = X + (noise(2.2, 2, 30, 32) - .5) * 46; Y2 = Y + (noise(2.2, 2, 30, 33) - .5) * 46
    d = np.stack([np.hypot((X2 - p[0] + N/2) % N - N/2, (Y2 - p[1] + N/2) % N - N/2) for p in P])
    i = d.argmin(0); s = np.partition(d, 1, 0); e = s[1] - s[0]
    dx = (X2 - P[i, 0] + N/2) % N - N/2; dy = (Y2 - P[i, 1] + N/2) % N - N/2
    arcs = .5 + .5 * np.sin(np.hypot(dx - T[i, 0]*70, dy - T[i, 1]*70) / 6.5)
    h = (dx * T[i, 0] + dy * T[i, 1]) / 300 + arcs * .035; fine = noise(1.2, 10, 400, 34)
    crack = np.clip(1 - e / 5, 0, 1); v = r.uniform(0, 1, 64)[i]
    c = ramp(v * .6 + fine * .4, (24, 26, 33), (35, 38, 49), (47, 51, 66), (58, 58, 78))
    c = mix(c, col(92, 104, 126), crack * .55)
    save('obsidian', c, h - crack * .12, .22 + .2 * fine + crack * .4, 1.8)

def iron():
    fine = noise(1.0, 10, 400, 41); big = noise(2.2, 1, 24, 42); ham = noise(1.6, 14, 40, 43)
    c = ramp(fine * .5 + ham * .5, (56, 57, 60), (76, 77, 80), (98, 98, 98))
    c = mix(c, col(108, 68, 44), np.clip(big * 1.8 - 1.08, 0, 1) * (.5 + fine * .5))
    save('iron', c, ham * .4 + fine * .08, .42 + .25 * big + .1 * fine, 1.2)

def cloth():
    Y, X = np.mgrid[0:N, 0:N]
    w = .5 + .25 * np.sin(X * 2*np.pi/8) * np.cos(Y * 2*np.pi/8) + .25 * np.sin((X + Y) * 2*np.pi/16)
    big = noise(2.4, 1, 20, 51)
    save('cloth', ramp(w * .4 + big * .6, (186, 180, 168), (222, 217, 204), (238, 234, 222)), w * .16 + big * .8, .9 + 0 * w, .8, 70)

def window():
    """One tile = one casement: lead cames on old glass, warm at the bottom."""
    s, cr = surface(); Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N
    n = noise(2.4, 1, 14, 61)
    c = ramp(np.clip(Y * .8 + n * .45 - .1, 0, 1), (112, 142, 152), (138, 152, 140), (196, 162, 98), (214, 150, 72))
    cr.set_source_rgba(1, 1, 1, 1); cr.set_line_width(15)
    k = 4
    for i in range(-k, 2*k+1):
        cr.move_to(i*N/k, 0); cr.line_to((i + k)*N/k, N); cr.move_to(i*N/k, 0); cr.line_to((i - k)*N/k, N)
    cr.stroke(); _, m = pixels(s)
    cell = noise(1.0, 3, 9, 62); c *= (.72 + .5 * cell)[..., None]
    c = mix(c, col(46, 42, 38), m)
    save('window', c, m * .5 + n * .1, .16 + m * .5, 1.0)

# ---------- ground ----------
def leaf(cr, L, W, rgb, tip=.62, vein=True, shade=.8):
    cr.move_to(0, 0); cr.curve_to(L*.25, -W, L*tip, -W*.9, L, 0); cr.curve_to(L*tip, W*.9, L*.25, W, 0, 0); cr.close_path()
    cr.set_source_rgb(*rgb); cr.fill()
    cr.move_to(0, 0); cr.curve_to(L*.25, W, L*tip, W*.9, L, 0); cr.close_path()
    cr.set_source_rgb(*[v * shade for v in rgb]); cr.fill()
    if vein:
        cr.move_to(0, 0); cr.line_to(L*.93, 0); cr.set_line_width(max(.6, W*.09)); cr.set_source_rgba(*[min(1, v*1.25) for v in rgb], .7); cr.stroke()

def jitter(r, c, a=.12, b=.05):
    k = 1 + r.uniform(-a, a); return [min(1, max(0, v / 255 * k + r.uniform(-b, b) * .5)) for v in c]

def ground_grass():
    r = random.Random(71); s, cr = surface(); big = noise(2.6, 1, 10, 72)
    cr.set_source_rgb(.20, .23, .09); cr.paint(); pal = [(92, 112, 44), (112, 130, 50), (132, 142, 62), (150, 150, 78), (80, 104, 48)]
    for i in range(30000):
        x, y = r.uniform(0, N), r.uniform(0, N); a = r.uniform(0, 6.283); L = r.uniform(12, 34); t = i / 30000
        base = pal[min(4, int(r.random() * 5))]; c = [v * (.5 + .62 * t) for v in jitter(r, base)]
        def f(cr):
            cr.rotate(a); cr.move_to(0, 0); cr.curve_to(L*.4, 2.5, L*.8, 5, L, 9*r.uniform(-1, 1)); cr.set_line_width(r.uniform(1.4, 3)); cr.set_source_rgb(*c); cr.stroke()
        wrapped(cr, x, y, 40, f)
    rgb, _ = pixels(s); g = rgb.mean(-1)
    rgb = rgb * (.82 + .36 * big)[..., None]; rgb = mix(rgb, rgb * col(300, 262, 190), np.clip(big - .6, 0, 1) * .9)
    save('grass', rgb, g * 1.6, .86 + .1 * big, .9, 74)

def ground_forest():
    r = random.Random(81); s, cr = surface(); cr.set_source_rgb(.13, .105, .07); cr.paint(); moss = noise(2.6, 2, 16, 82)
    pal = [(104, 74, 42), (128, 90, 48), (88, 66, 44), (142, 106, 60), (76, 72, 40), (96, 88, 48)]
    for i in range(6200):
        x, y = r.uniform(0, N), r.uniform(0, N); a = r.uniform(0, 6.283); L = r.uniform(16, 40); t = i / 6200
        c = [v * (.42 + .62 * t) for v in jitter(r, r.choice(pal), .16)]
        wrapped(cr, x, y, 44, lambda cr: (cr.rotate(a), leaf(cr, L, L*.27, c, shade=.86)))
    for _ in range(90):
        x, y = r.uniform(0, N), r.uniform(0, N); a = r.uniform(0, 6.283); L = r.uniform(60, 170); w = r.uniform(3, 7)
        def tw(cr):
            cr.rotate(a); cr.move_to(-L/2, 0); cr.curve_to(-L/6, 8, L/6, -8, L/2, 3); cr.set_line_width(w); cr.set_source_rgb(.25, .19, .13); cr.stroke()
        wrapped(cr, x, y, 100, tw)
    rgb, _ = pixels(s); g = rgb.mean(-1); tuft = noise(.9, 24, 300, 83)
    m = np.clip((moss - .5) * 5, 0, 1)
    mc = ramp(tuft, (48, 62, 24), (78, 96, 36), (112, 128, 52))
    save('forest', mix(rgb, mc, m), g * 1.5 * (1 - m) + (tuft * .5 + .45) * m, .88 + .08 * tuft, 1.1, 74)

# ---------- foliage atlas, 2048 x 2048 ----------
A = 2048
def atlas():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, A, A); cr = cairo.Context(s); r = random.Random(91)
    def cell(cx, cy, fn):
        cr.save(); cr.translate(512 + cx*512, cy*512); cr.rectangle(3, 3, 506, 506); cr.clip(); fn(); cr.restore()
    def sprig(pal, n, Lr, aspect, spread=1.0, droop=0, tip=.62):
        """A rounded clump: dark leaves first, sunlit ones last, so the card reads as volume."""
        def f():
            for _ in range(20):
                a = r.uniform(0, 6.283); R = r.uniform(90, 205)
                cr.move_to(256, 270); cr.curve_to(256 + math.cos(a)*R*.4, 270 + math.sin(a)*R*.2, 256 + math.cos(a)*R*.8, 256 + math.sin(a)*R*.6, 256 + math.cos(a)*R, 256 + math.sin(a)*R)
                cr.set_line_width(r.uniform(3, 6)); cr.set_source_rgb(.24, .19, .12); cr.stroke()
            for i in range(n):
                t = i / n; a = r.uniform(0, 6.283); lobe = 1 + .17*math.sin(a*3 + 1) + .11*math.sin(a*7)
                R = 218 * spread * lobe * math.sqrt(r.random()); x, y = 256 + math.cos(a)*R, 256 + math.sin(a)*R*.94
                L = r.uniform(*Lr); c = r.choice(pal); lift = .46 + .5*t + .20*(256 - y)/256
                rgb = [min(1, v*lift) for v in jitter(r, c, .1, .04)]
                cr.save(); cr.translate(x, y); cr.rotate(a + r.uniform(-1, 1) + droop); leaf(cr, L, L*aspect, rgb, tip); cr.restore()
        return f
    cell(0, 0, sprig([(104, 136, 48), (122, 150, 54), (88, 122, 48), (140, 160, 66)], 640, (30, 50), .30))
    cell(1, 0, sprig([(78, 110, 46), (96, 126, 50), (68, 98, 46), (116, 140, 58)], 560, (34, 58), .32))
    cell(2, 0, sprig([(136, 160, 70), (152, 172, 78), (118, 146, 62), (166, 178, 90)], 760, (24, 40), .36))
    def cypress():
        for i in range(1500):
            t = i/1500; x = 256 + r.gauss(0, 88); y = r.uniform(30, 500)
            if abs(x - 256) > 215: continue
            L = r.uniform(26, 56); c = r.choice([(70, 92, 44), (92, 110, 46), (60, 82, 44), (116, 128, 54)])
            cr.save(); cr.translate(x, y); cr.rotate(-1.57 + (x - 256)/260 + r.uniform(-.35, .35)); leaf(cr, L, L*.14, [min(1, v*(.42 + .62*t)) for v in jitter(r, c)], .5, False); cr.restore()
    cell(0, 1, cypress)
    def spruce():
        cr.set_source_rgb(.23, .17, .11); cr.set_line_width(9); cr.move_to(256, 508); cr.line_to(256, 20); cr.stroke()
        for i in range(2600):
            t = i/2600; k = r.random(); y0 = 500 - k*470; side = r.choice([-1, 1]); reach = (1 - k)**.75 * 218 + 14; u = r.random()
            x = 256 + side*reach*u; y = y0 - reach*u*.42; L = r.uniform(20, 34); a = -1.57 + side*(.5 + r.uniform(-.6, .8))
            c = r.choice([(58, 84, 56), (70, 98, 60), (50, 74, 52), (92, 114, 66)])
            cr.save(); cr.translate(x, y); cr.rotate(a); leaf(cr, L, 2.6, [min(1, v*(.45 + .62*t)) for v in jitter(r, c)], .5, False); cr.restore()
    cell(1, 1, spruce)
    cell(2, 1, sprig([(112, 132, 74), (132, 150, 84), (98, 120, 70), (154, 166, 100)], 900, (20, 34), .24))
    def blades(n, pal, hmin, hmax, w, lean, seeds=False):
        def f():
            for i in range(n):
                t = i/n; x = 256 + r.uniform(-205, 205)*(1 - .3*t); h = r.uniform(hmin, hmax)*(1 - .32*abs(x - 256)/256); b = (x - 256)/256*lean*170 + r.uniform(-60, 60)
                c = [min(1, v*(.55 + .52*t)) for v in jitter(r, r.choice(pal))]; ww = r.uniform(*w)
                g = cairo.LinearGradient(0, 510, 0, 510 - h); g.add_color_stop_rgb(0, *[v*.45 for v in c]); g.add_color_stop_rgb(.55, *c); g.add_color_stop_rgb(1, *[min(1, v*1.28) for v in c]); cr.set_source(g)
                cr.move_to(x - ww, 511); cr.curve_to(x - ww*.8, 511 - h*.5, x + b*.4, 511 - h*.85, x + b, 511 - h); cr.curve_to(x + b*.4 + ww*.7, 511 - h*.8, x + ww*1.1, 511 - h*.45, x + ww, 511); cr.close_path(); cr.fill()
                if seeds and i % 4 == 0:
                    for k in range(9):
                        cr.save(); cr.translate(x + b*(1 - k*.028), 511 - h + k*7); cr.rotate(-1.2 + (k % 2)*.8); leaf(cr, 15, 3.6, [min(1, v/255*(.7 + .3*t)) for v in (196, 170, 104)], .5, False); cr.restore()
        return f
    cell(0, 2, blades(95, [(112, 134, 48), (128, 148, 54), (96, 120, 46), (148, 158, 72)], 230, 490, (6, 11), 1))
    cell(1, 2, blades(80, [(168, 152, 84), (150, 144, 74), (188, 168, 98), (134, 136, 66)], 250, 495, (4, 8), 1, True))
    def fern():
        for i in range(13):
            a = -1.57 + (i - 6)*.21 + r.uniform(-.06, .06); L = r.uniform(330, 450)*(1 - .035*abs(i - 6)); lit = .6 + .45*(i % 5)/4
            for k in range(30):
                t = k/30; d = L*t; bend = (i - 6)*.045*t*t*5; x = 256 + math.cos(a + bend*.5)*d; y = 508 + math.sin(a + bend*.5)*d + abs(i - 6)*t*t*16
                for sd in (-1, 1):
                    cr.save(); cr.translate(x, y); cr.rotate(a + bend + sd*1.12); leaf(cr, 62*(1 - t)**.7*min(1, t*5 + .3) + 5, 7.5*(1 - t*.6), [min(1, v/255*lit*(.8 + .35*t)) for v in (92, 128, 52)], .5, False); cr.restore()
    cell(2, 2, fern)
    def blossom(R, rgb, petals=6, eye=(248, 222, 130), squash=.62):
        cr.save(); cr.scale(1, squash); a0 = r.uniform(0, 1)
        for ring, m in ((1, .78), (.92, 1.08)):
            for p in range(petals):
                cr.save(); cr.rotate(a0 + (p + (ring < 1)*.0)*6.283/petals); leaf(cr, R*ring, R*.30*ring, [min(1, v/255*m) for v in rgb], .66, True, .88); cr.restore()
        cr.arc(0, 0, R*.17, 0, 7); cr.set_source_rgb(*[v/255 for v in eye]); cr.fill(); cr.restore()
    def flowers(pal, n, R, hr, petals):
        def f():
            st = sorted([(r.uniform(*hr), 40 + 432*(i + r.uniform(.2, .8))/n) for i in range(n)], reverse=True)
            for h, x in st:
                b = r.uniform(-26, 26); cr.move_to(x, 512); cr.curve_to(x, 512 - h*.4, x + b*.5, 512 - h*.7, x + b, 512 - h); cr.set_line_width(5); cr.set_source_rgb(.36, .46, .19); cr.stroke()
                for k in range(5):
                    cr.save(); cr.translate(x + b*.1, 512 - h*.12*k); cr.rotate(-1.57 + r.uniform(-.75, .75)); leaf(cr, r.uniform(80, 150), 8, [v/255*r.uniform(.75, 1.1) for v in (96, 126, 52)], .5); cr.restore()
            for h, x in st:
                cr.save(); cr.translate(x + r.uniform(-14, 14), 512 - h); c = r.choice(pal); blossom(r.uniform(*R), c, petals); cr.restore()
                for k in range(2):
                    cr.save(); cr.translate(x + r.uniform(-42, 42), 512 - h*r.uniform(.6, .86)); blossom(R[0]*r.uniform(.55, .8), r.choice(pal), petals); cr.restore()
        return f
    cell(0, 3, flowers([(92, 128, 232), (112, 144, 244), (84, 112, 216), (138, 156, 248), (120, 128, 236)], 8, (40, 60), (200, 440), 6))
    cell(1, 3, flowers([(246, 244, 232), (250, 238, 214), (244, 206, 196), (250, 226, 150)], 10, (24, 38), (150, 420), 8))
    def ivy():
        for s_ in range(5):
            x = 60 + s_*98 + r.uniform(-12, 12); y = 0; ph = r.uniform(0, 6); end = r.uniform(330, 505)
            while y < end:
                xx = x + math.sin(y*.02 + ph)*20
                cr.set_source_rgb(.24, .21, .12); cr.arc(xx, y, 2.6, 0, 7); cr.fill()
                if int(y) % 7 < 3:
                    for sd in (-1, 1):
                        cr.save(); cr.translate(xx, y); cr.rotate(1.57 + sd*r.uniform(.5, 1.35)); L = r.uniform(26, 44)*(1 - .45*y/end); leaf(cr, L, L*.42, [min(1, v*r.uniform(.6, 1.08)) for v in jitter(r, r.choice([(84, 116, 48), (104, 136, 54), (70, 100, 46)]))], .4); cr.restore()
                y += 3.5
    cell(2, 3, ivy)
    rgb, al = pixels(s); rgb = rgb / np.maximum(al, 1e-3)[..., None]
    # bark strips: x 0..256 rough oak, 256..512 pale birch-like; both tile vertically (2 x 1024)
    f = noise(1.7, 3, 200, 92, (1, .28)); g = noise(1.2, 8, 400, 93); m = noise(2.4, 1, 12, 94)
    ridge = np.abs(f - .5) * 2; ridge = np.clip(ridge * 2.2, 0, 1)
    oak = ramp(ridge * .8 + g * .2, (42, 34, 26), (82, 67, 50), (112, 95, 74), (134, 116, 92)); oak = mix(oak, col(98, 112, 52), np.clip(m * 1.6 - .85, 0, 1))
    pale = ramp(noise(1.7, 2, 90, 95, (.3, 1)) * .7 + g * .3, (96, 88, 78), (150, 142, 128), (186, 179, 164), (204, 198, 184))
    for x0, b in ((0, oak), (256, pale)):
        t = np.tile(b[:, :256], (2, 1, 1)); w = np.minimum(np.arange(256), np.arange(256)[::-1]) / 24; w = np.clip(w, 0, 1)[None, :, None]
        t = t * w + (t + t[:, ::-1]) / 2 * (1 - w); rgb[:, x0:x0+256] = t; al[:, x0:x0+256] = 1
    # bleed colour outward so mipmaps do not pick up black fringes
    c = rgb * al[..., None]; w = al.copy()
    for k in (3, 9, 27, 61):
        cb = cv2.blur(c, (k, k)); wb = cv2.blur(w, (k, k)); hole = w < .02
        c[hole] = cb[hole]; w[hole] = wb[hole]
    full = c / np.maximum(w, 1e-4)[..., None]; keep = al[..., None] > .5; full = np.where(keep, rgb, full)
    def out(name, arr, a, box, q):
        x0, y0, x1, y1 = box; im = np.dstack([arr[y0:y1, x0:x1, ::-1], a[y0:y1, x0:x1]])
        im = (np.clip(im, 0, 1)*255).astype(np.uint8)
        for qq in range(q, 20, -6):
            cv2.imwrite(str(OUT / name), im, [cv2.IMWRITE_WEBP_QUALITY, qq])
            if (OUT / name).stat().st_size < 490e3: break
        print(name, (OUT / name).stat().st_size // 1024, 'KB q', qq)
    # split in two halves to respect the 500 KB per image rule
    out('foliage_top.webp', full, al, (0, 0, A, A//2), 84); out('foliage_bottom.webp', full, al, (0, A//2, A, A), 84)

for f in (brick, ashlar, obsidian, iron, cloth, window, ground_grass, ground_forest, atlas): f()
