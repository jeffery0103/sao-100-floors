"""烘焙第 16、33 層共用格式的特效圖集。自行模擬，未使用外部素材。
用法：python3 bake-vfx.py <輸出資料夾> [2x2灰階圖.png]（需要 numpy、scipy、pillow）
第二個參數可換成 GPT 等工具生成的 2x2 灰階遮罩（黑底白形），只取代 marks 的形狀色版
flow.webp   8x8 格，每格 256px，各 32 格動畫。R 密度、G 受光、B 細絲
            第 0-3 列：翻捲煙塵（膨脹雲球＋雜訊侵蝕）；第 4-7 列：冠狀水花（彈道水膜）
marks.webp  2x2。R 形狀、G 擾動雜訊、B 細節。左上刀光筆絲、右上爆閃、左下環狀飛濺、右下雲霧"""
import sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import gaussian_filter
from PIL import Image
C = 256
def noise(n, beta, seed):
    r = np.random.default_rng(seed); k = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]); k[0, 0] = 1
    f = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) / k ** beta).real; f -= f.min(); return f / f.max()
def puff(seed=5):
    r = np.random.default_rng(seed); n = C * 2; K = 330; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1; dr = r.normal(size=(K, 3)); dr /= np.linalg.norm(dr, axis=1)[:, None]
    lump = r.normal(size=(9, 3)); lump /= np.linalg.norm(lump, axis=1)[:, None]; reach = (.45 + .55 * r.random(K) ** .5) * (.72 + .42 * np.max(dr @ lump.T, 1).clip(0) ** 3); sz = r.uniform(.1, .25, K) * (1.25 - .5 * reach); spin = r.normal(0, .55, K)
    n1 = np.stack([noise(n, 1.42, seed + 20 + q) for q in range(3)]) - .5; er = noise(n, 1.9, seed + 30); er = (np.argsort(np.argsort(er.ravel())) / n ** 2).reshape(n, n); out = []; sun = np.array([-.42, -.72, .55]); sun /= np.linalg.norm(sun)
    for fr in range(32):
        q = fr / 31; grow = .3 + .52 * (1 - np.exp(-q * 4.6)) / .99 + .05 * q; a = spin * q * 1.5; P = dr * (reach * grow)[:, None]; P = np.stack([P[:, 0] * np.cos(a) - P[:, 1] * np.sin(a), P[:, 0] * np.sin(a) + P[:, 1] * np.cos(a) - q * .07, P[:, 2]], 1); R = sz * (.62 + .75 * q ** .6)
        amp = .2 + .22 * q; X, Y = x + n1[0] * amp, y + n1[1] * amp; z = np.full((n, n), -9.); N = np.zeros((n, n, 3)); T = np.zeros((n, n)); c = np.zeros((n, n))
        for k in range(K):
            x0, x1, y0, y1 = [int(np.clip((v + 1) / 2 * n, 0, n)) for v in (P[k, 0] - R[k] - .12, P[k, 0] + R[k] + .12, P[k, 1] - R[k] - .12, P[k, 1] + R[k] + .12)]; b = np.s_[y0:y1, x0:x1]; dx, dy = X[b] - P[k, 0], Y[b] - P[k, 1]; h2 = R[k] ** 2 - dx ** 2 - dy ** 2; h = np.sqrt(h2.clip(0)); T[b] += h; zz = np.where(h2 > 0, P[k, 2] + h, -9); m = zz > z[b]; z[b] = np.where(m, zz, z[b]);
            for c_, v in enumerate((dx, dy, h)): N[b][..., c_][m] = v[m] / R[k]
        N = np.stack([gaussian_filter(N[..., c_], 2.8 + 4 * q) for c_ in range(3)], -1); L = (N @ sun).clip(-.35, 1); glob = -(y * .55 + x * .3) / (grow + .1); L = np.clip(.4 + L * .42 + glob * .2 + (er - .5) * .1 + (n1[2] * .16), 0, 1)
        dens = gaussian_filter(T, 2 + 4 * q); al = 1 - np.exp(-dens * (13 - 8 * q)); cut = q ** 1.5 * 1.25; al *= np.clip((al * .35 + er * .8 + .42 - cut) / .55, 0, 1); al *= np.clip((1 - q) / .3, 0, 1) ** .7 * np.clip((1 - np.maximum(np.abs(x), np.abs(y))) / .08, 0, 1)
        out.append([v.reshape(C, 2, C, 2).mean((1, 3)) for v in (al, gaussian_filter(L, .8), al * er)])
    return out
def crown(seed=8):
    r = np.random.default_rng(seed); S = C * 2; N = 620000; nf, nb = 38, 13; g = 2.3; out = []
    fa = r.uniform(0, 6.283, nf); fs = .28 + .92 * r.random(nf) ** 1.5; tilt = r.uniform(.22, .95, nf) * (1.15 - .5 * fs); thick = r.uniform(.6, 1.7, nf); wig = r.normal(0, 1, (nf, 3))
    fing = r.random(N) < .56; i = r.integers(0, nf, N); s = np.where(fing, r.random(N) ** .8, r.random(N) ** .7); b = np.clip((s * nb).astype(int), 0, nb - 1); bs = (np.arange(nb) + .5) / nb; bj = r.normal(size=(nf, nb, 3)); br = r.uniform(.3, 1.5, (nf, nb)) ** 1.3
    ang = r.uniform(0, 6.283, N); rad = np.sqrt(r.random(N)); sa = r.uniform(0, 6.283, N); holes = noise(512, 1.6, 77); holes = np.argsort(np.argsort(holes.ravel())).reshape(512, 512) / 512 ** 2; hv = holes[(sa / 6.284 * 512).astype(int), (s * 240).astype(int)]
    for fr in range(32):
        T = (fr + 1) / 32 * 1.3; brk = np.clip((T - .24) * 1.9, 0, 1); brk = brk * brk * (3 - 2 * brk)
        sf = s * (1 - brk) + bs[b] * brk; pw = fs[i] * (.42 + .58 * sf); th = np.where(fing, fa[i] + wig[i, 0] * .22 * sf * sf + bj[i, b, 0] * .1 * brk, sa)
        lip = .46 + .13 * np.sin(sa * 3 + 1) + .09 * np.sin(sa * 8 + 2) + .05 * np.sin(sa * 19); vy = np.where(fing, pw * 1.72, lip * s * 1.75); vr = np.where(fing, .16 + tilt[i] * pw * .95, .2 + .38 * s * s)
        t = np.clip(T - np.where(fing, .015, 0.), 0, None); R = .07 + .05 * (1 - np.exp(-T * 9)) + vr * t; Yy = vy * t - g * t * t / 2 + np.where(fing, (bj[i, b, 1] * .035 + wig[i, 1] * .02 * np.sin(sf * 5)) * brk, 0)
        w = np.where(fing, .017 * thick[i] * (1.2 - .95 * sf) * (1 - brk) + .0125 * br[i, b] * brk, .007); X = R * np.cos(th) + np.cos(ang) * rad * w; Z = R * np.sin(th); Yy = Yy + np.sin(ang) * rad * w * 1.2; keep = fing | (hv > .12 + T * .95); on = (Yy > -.02) & keep
        px = X * .8 + .5; py = .94 - Yy * .84 + Z * .17
        def H(m): h, *_ = np.histogram2d(py[m] * S, px[m] * S, bins=S, range=[[0, S], [0, S]]); return h
        d = gaussian_filter(H(on & fing & (Z > -.02)), 1.25) + gaussian_filter(H(on & fing & (Z <= -.02)), 1.5) * .5; q = gaussian_filter(H(on & ~fing & (Z > 0)) + .55 * H(on & ~fing & (Z <= 0)), 1.7)
        a1 = np.clip((1 - np.exp(-d * .7) - .1) / .6, 0, 1); a2 = np.clip(1 - np.exp(-q * .62), 0, .9) * np.clip(1.25 - T * .7, 0, 1); foam = gaussian_filter(np.maximum(a1, a2), 5) * np.clip(.75 - T * .5, 0, 1) * .7; al = 1 - (1 - np.maximum(a1, a2)) * (1 - foam)
        e = gaussian_filter(d + q * .8, 1.5); gy, gx = np.gradient(e); L = np.clip(.62 + np.tanh((gy + gx * .4) * .3) * .38, 0, 1); spec = np.clip(np.tanh((gy + gx * .3) * .35) - .3, 0, 1) * 1.5 * a1
        fade = np.clip((1.3 - T) / .25, 0, 1); yy = np.linspace(0, 1, S)[:, None]; xx = np.linspace(-1, 1, S)[None]; al = al * fade * np.clip((1 - yy) / .06, 0, 1) * np.clip((1 - np.abs(xx)) / .05, 0, 1)
        out.append([v.reshape(C, 2, C, 2).mean((1, 3)) for v in (al, L, spec * fade)])
    return out
def marks():
    n = 512; A = np.zeros((n * 2, n * 2, 3)); y, x = np.mgrid[0:n, 0:n] / n
    r = np.random.default_rng(3); row = gaussian_filter(r.normal(size=n), 1.2); row = (row - row.min()) / np.ptp(row); wob = noise(n, 1.7, 4); yy = np.clip(((y + (wob - .5) * .05) * n).astype(int), 0, n - 1)
    st = row[yy]; long = gaussian_filter(r.normal(size=(n, n)), (1.1, 42), mode='wrap'); long = (long - long.min()) / np.ptp(long); body = np.exp(-(((y - .62) / .2) ** 2)) + .55 * np.exp(-(((y - .2) / .13) ** 2)); A[:n, :n, 0] = np.clip(body * (.35 + st * .8) * (.25 + long * 1.35), 0, 1); A[:n, :n, 2] = long
    dx, dy = x - .5, y - .5; d = np.hypot(dx, dy) * 2; a = np.arctan2(dy, dx); ray = np.zeros_like(d)
    for i in range(34): c = r.uniform(-np.pi, np.pi); L = r.uniform(.35, .98); da = np.angle(np.exp(1j * (a - c))); ray += np.exp(-((da * d / (.008 + .018 * (1 - d / L).clip(0))) ** 2)) * np.clip(1 - d / L, 0, 1) ** .8 * r.uniform(.4, 1)
    A[:n, n:, 0] = np.clip(ray + np.exp(-(d * 5) ** 2) * 1.2 + np.exp(-d * 5) * .35, 0, 1) * np.clip((1 - d) / .08, 0, 1); A[:n, n:, 2] = noise(n, 1.2, 9)
    nz = noise(n, 1.35, 12); rg = np.zeros_like(d)
    for i in range(3): rr = .6 + i * .07 + (nz - .5) * .3; rg += np.exp(-(((d - rr) / (.035 + .02 * i)) ** 2)) * [1, .7, .5][i]
    sp = np.zeros((n, n))
    for i in range(420):
        q = r.uniform(0, 6.283); l = .33 + abs(r.normal(0, .06)); X0, Y0 = int((.5 + np.cos(q) * l) * n), int((.5 + np.sin(q) * l) * n); s = r.uniform(1, 3)
        if 6 < X0 < n - 6 and 6 < Y0 < n - 6: sub = np.s_[Y0 - 6:Y0 + 6, X0 - 6:X0 + 6]; sp[sub] = np.maximum(sp[sub], np.exp(-(((x[sub] * n - X0) ** 2 + (y[sub] * n - Y0) ** 2) / s ** 2)))
    A[n:, :n, 0] = np.clip(rg * (.4 + nz) + sp, 0, 1) * np.clip((1 - d) / .06, 0, 1); A[n:, :n, 2] = nz
    m = noise(n, 1.75, 21); A[n:, n:, 0] = np.clip((m - .38) * 2.2, 0, 1) * np.clip(1 - d, 0, 1) ** .6; A[n:, n:, 2] = noise(n, 1.4, 22)
    A[..., 1] = np.tile(noise(n, 1.35, 33), (2, 2)); return A
if __name__ == '__main__':
    out = sys.argv[1]
    with ProcessPoolExecutor(3) as ex: p, c, m = ex.submit(puff), ex.submit(crown), ex.submit(marks); p, c, m = p.result(), c.result(), m.result()
    if len(sys.argv) > 2: m[..., 0] = np.asarray(Image.open(sys.argv[2]).convert('L').resize((1024, 1024))) / 255
    F = np.zeros((C * 8, C * 8, 3))
    for i, fr in enumerate(p + c):
        for ch in range(3): F[i // 8 * C:(i // 8 + 1) * C, i % 8 * C:(i % 8 + 1) * C, ch] = fr[ch]
    F[..., 1] = np.where(F[..., 0] > .004, F[..., 1], .5)
    for n, a, q in (('flow', F, 80), ('marks', m, 84)): Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{out}/{n}.webp', quality=q, method=6)
