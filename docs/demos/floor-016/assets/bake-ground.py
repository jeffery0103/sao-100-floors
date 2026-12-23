"""烘焙可拼接的地面貼圖（1024px），自行產生、未使用外部素材。
用法：python3 bake-ground.py <litter|sand> <輸出資料夾>（需要 numpy、scipy、pillow）
輸出 ground.webp（顏色，已含接觸陰影）與 ground-nor.webp（法線）"""
import sys, numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image
n = 1024; W = 'wrap'
def noise(beta, seed):
    r = np.random.default_rng(seed); k = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]); k[0, 0] = 1; f = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) / k ** beta).real; f -= f.min(); return f / f.max()
def rank(f): return np.argsort(np.argsort(f.ravel())).reshape(n, n) / n ** 2
rgb = lambda h: np.array([(h >> 16 & 255), (h >> 8 & 255), h & 255]) / 255
def stamp(H, A, x, y, a, L, fn):
    q = int(L) + 2; oy, ox = np.mgrid[-q:q + 1, -q:q + 1]; u = (ox * np.cos(a) + oy * np.sin(a)) / L; v = (-ox * np.sin(a) + oy * np.cos(a)) / L; m, h, c = fn(u, v); I, J = (oy + int(y)) % n, (ox + int(x)) % n; base = np.median(H[I, J][m]) if m.any() else 0
    hh = base * .75 + H[I, J] * .25 + h; m &= hh > H[I, J] - .6; H[I[m], J[m]] = hh[m]; A[I[m], J[m]] = c[m]
def litter():
    r = np.random.default_rng(16); f, g = noise(1.5, 1), noise(1., 2); H = (f - .5) * 26 + (g - .5) * 5; A = rgb(0x3a2c1c) * (.65 + g[..., None] * .75); moss = rank(noise(1.7, 3)); pal = [0x7a5a30, 0x8c6a38, 0x5e4426, 0x6d4a24, 0x9a7a44, 0x4c3a22, 0x69702f, 0x7e8a3a, 0x8a4f26]
    def leaf(col, w, curl, dark):
        def fn(u, v):
            e = w * np.sin(np.clip((u + 1) / 2, 0, 1) * np.pi) ** .75 * (1 - .25 * u); m = (np.abs(v) < e) & (np.abs(u) < 1); rib = np.exp(-(v / .025) ** 2); vein = (np.sin((np.abs(v) * 1.1 - u) * 34) > .82) * 1.; edge = np.abs(v) / (e + 1e-3)
            return m, 2.2 + curl * v * v * 26 + 1.6 * edge ** 3 - rib * .7 - vein * .25 + u * curl * 2, col * (dark + .16 * u - .2 * edge ** 4 + rib * .28 - vein * .09)[..., None]
        return fn
    def twig(col):
        def fn(u, v): b = .06 * np.sin(u * 3); m = (np.abs(v - b) < .035) & (np.abs(u) < .98); return m, 5.5 * np.sqrt(np.clip(1 - ((v - b) / .035) ** 2, 0, 1)), col * (.8 + .35 * (v - b < 0))[..., None]
        return fn
    for i in range(1500): stamp(H, A, r.uniform(0, n), r.uniform(0, n), r.uniform(0, 6.3), r.uniform(15, 40), leaf(rgb(pal[r.integers(0, 9)]), r.uniform(.24, .46), r.uniform(.2, 1), r.uniform(.6, 1.05)))
    for i in range(70): stamp(H, A, r.uniform(0, n), r.uniform(0, n), r.uniform(0, 6.3), r.uniform(40, 120), twig(rgb(0x6a5238)))
    for i in range(260): stamp(H, A, r.uniform(0, n), r.uniform(0, n), r.uniform(0, 6.3), r.uniform(14, 34), leaf(rgb(pal[r.integers(0, 9)]), r.uniform(.24, .42), r.uniform(.2, 1), r.uniform(.85, 1.2)))
    k = np.clip((moss - .6 + (g - .5) * .5) * 5, 0, 1); tuft = gaussian_filter(r.normal(size=(n, n)), 1.3, mode=W); tuft /= tuft.std(); H += k * (3 + tuft * 1.5); A = A * (1 - k[..., None] * .85) + (rgb(0x4f6a26) * (.75 + .16 * tuft + .5 * g)[..., None]) * k[..., None] * .85; return H, A, 1.
def sand():
    r = np.random.default_rng(33); f, g, w = noise(1.6, 1), noise(.55, 2), noise(1.9, 3); y, x = np.mgrid[0:n, 0:n] / n; w = gaussian_filter(noise(2.1, 3), 14, mode=W); w = (w - w.mean()) / w.std(); ph = (y * 20 + x * 3) + w * .85 + np.sin(x * 6.283 * 2 + y * 6.283) * .22; s = ph % 1; rip = np.where(s < .72, s / .72, (1 - s) / .28); amp = .45 + .75 * rank(noise(1.8, 4)); H = gaussian_filter(rip, 1.6, mode=W) * 9 * amp + (g - .5) * 3 + f * 8
    t = gaussian_filter(rip, 3, mode=W); A = rgb(0xc79a63) * (.82 + .2 * t + (g - .5) * .5 + (f - .5) * .25)[..., None]; spk = r.random((n, n)); A[spk > .994] *= .6; A[spk < .004] *= 1.25
    def stone(col, asp):
        def fn(u, v): d = (u * u + (v / asp) ** 2) * (1 + .3 * np.sin(np.arctan2(v, u) * 3 + asp * 9)); m = d < 1; return m, 9 * np.sqrt(np.clip(1 - d, 0, 1)) * asp, col * (.72 + .4 * np.clip(-v * .7 - u * .3, -.5, .8))[..., None]
        return fn
    for i in range(420): L = 2 + r.random() ** 4 * 17; stamp(H, A, r.uniform(0, n), r.uniform(0, n), r.uniform(0, 6.3), L, stone(rgb([0xa87c50, 0x8a6442, 0xb99a72, 0x7a4a2e, 0x9c8468][r.integers(0, 5)]), r.uniform(.55, .95)))
    return H, A, .9
H, A, k = globals()[sys.argv[1]](); H = gaussian_filter(H, .7, mode=W); ao = np.clip(1 - np.clip(gaussian_filter(H, 5, mode=W) - H, 0, 9) * .075 - np.clip(gaussian_filter(H, 16, mode=W) - H, 0, 14) * .025, .3, 1.1); A = A * ao[..., None]
gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .42 * k, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .42 * k; l = np.sqrt(gx ** 2 + gy ** 2 + 1); N = np.stack([-gx / l, -gy / l, 1 / l], -1) * .5 + .5
for f, a, q in (('ground', A, 80), ('ground-nor', N, 80)): Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{sys.argv[2]}/{f}.webp', quality=q, method=6)
