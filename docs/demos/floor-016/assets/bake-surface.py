"""烘焙可拼接的灰階表面貼圖（木板、樹皮、茅草、鏽鐵），顏色由頂點色決定；同一張兼作凹凸圖。
用法：python3 bake-surface.py <輸出資料夾> <名稱…>（需要 numpy、scipy、pillow）。自行產生、未使用外部素材。"""
import sys, numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
n = 768; W = 'wrap'; y, x = np.mgrid[0:n, 0:n] / n
def noise(beta, seed, ax=1., ay=1.):
    r = np.random.default_rng(seed); k = np.hypot(np.fft.fftfreq(n)[:, None] * ay, np.fft.fftfreq(n)[None] * ax); k[0, 0] = 1; f = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) / k ** beta).real; return (f - f.mean()) / f.std()
def planks(seed=1):
    r = np.random.default_rng(seed); B = 6; b = (y * B).astype(int); v = y * B % 1; off = r.random(B); out = np.zeros((n, n)); grain, fine, big = noise(1.15, seed + 1, 14, 1), noise(.7, seed + 2, 22, 1), noise(1.6, seed + 3, 3, 1)
    for i in range(B):
        m = b == i; g = np.roll(grain, int(off[i] * n), 1); kn = np.zeros((n, n))
        for _ in range(2): kx, ky = r.random(), r.uniform(.25, .75); dx = ((x - kx + .5) % 1 - .5) * 9; d = np.hypot(dx, (v - ky) * 2.4); kn += np.exp(-(d / .35) ** 2)
        ring = np.sin((v + big * .035 + kn * .5) * 34 + off[i] * 9); c = .74 + r.uniform(-.13, .13) + g * .05 + ring * .045 + fine * .035 - kn * .28 - (fine < -2.1) * .22; seam = np.minimum(v, 1 - v) * n / B; c *= .3 + .7 * np.clip((seam - 1) / 3.5, 0, 1); e = np.abs((x - off[i] + .5) % 1 - .5) * n; c *= .35 + .65 * np.clip(e / 3, 0, 1)
        for q in (10, 24): nd = np.hypot(e - q, (np.abs(v - .5) - .27) * n / B); c = np.where(nd < 3.2, .25, c)
        out[m] = c[m]
    return out
def bark(seed=2):
    from scipy.spatial import cKDTree
    r = np.random.default_rng(seed); K = 330; P = np.stack([r.random(K), r.random(K)], 1); al = .24; Q = np.concatenate([P + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); tr = cKDTree(Q * [al, 1]); wx, wy = noise(1.5, seed + 1) * .03, noise(1.35, seed + 2, 1.6, 1) * .011
    d, k = tr.query(np.stack([(x + wx) * al, y + wy], -1), 2); e = np.clip((d[..., 1] - d[..., 0]) / .017, 0, 1); tone = r.uniform(-.1, .1, K)[k[..., 0] % K]; f = noise(1.05, seed + 3, 9, 1); fine = noise(.6, seed + 4, 3, 1); return .16 + .54 * e ** .6 + tone * e + f * .055 * e + fine * .035 + noise(1.7, seed + 5) * .035
def thatch(seed=3):
    r = np.random.default_rng(seed); H = np.zeros((n, n)); c = np.full((n, n), .2); rows = 5
    for row in range(rows):
        for _ in range(900):
            cx = r.integers(0, n); top = int(row * n / rows) + r.integers(-14, 14); L = int(n / rows * r.uniform(1.05, 1.5)); t = np.arange(L); X = (cx + r.normal(0, .07) * t + r.normal(0, .0006) * t * t).astype(int); Y = top + t; s = r.uniform(.5, 1.02) * (.62 + .38 * np.clip(t / (n / rows), 0, 1));
            for o, k in ((0, 1.), (1, .82), (2, .55)): c[Y % n, (X + o) % n] = s * k
    return c.T
def rust(seed=4):
    a, b, f = noise(1.7, seed), noise(1.1, seed + 1), noise(.4, seed + 2); run = noise(1.2, seed + 3, 1, 9); c = .66 + a * .09 + b * .07 + f * .035 + run * .05; pit = b + a * .4 < -1.25; c = np.where(pit, c * .62, c); s = np.minimum(x * 2 % 1, 1 - x * 2 % 1) * n / 2; c *= .45 + .55 * np.clip(s / 3, 0, 1)
    for i in range(16): d = np.hypot((np.abs(s) - 14), ((y * 8 % 1) - .5) * n / 8); c = np.where(d < 5, .95 - d * .05, np.where(d < 7, .35, c))
    return c
for k in sys.argv[2:]: Image.fromarray((np.clip(globals()[k](), 0, 1) * 255).astype('uint8')).convert('RGB').save(f'{sys.argv[1]}/{k}.webp', quality=78, method=6)
