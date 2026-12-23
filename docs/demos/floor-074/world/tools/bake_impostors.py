import base64, io, sys, numpy as np, cv2
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from browser import *
s, root = serve()
with sync_playwright() as p:
    b = launch(p); pg = b.new_page(); pg.on('console', lambda m: print(m.text)); pg.on('pageerror', lambda e: print('ERR', e)); pg.goto(root + BASE + 'tools/bake-impostors.html'); pg.wait_for_function('window.__out', timeout=90000); o = pg.evaluate('window.__out'); b.close()
a = np.frombuffer(base64.b64decode(o['d']), np.uint8).reshape(o['h'], o['w'], 4).astype(np.float32)
rgb, al = a[..., :3], a[..., 3:] / 255; c, w = rgb * (al > 0), (al > 0).astype(np.float32)
for k in (3, 7, 15, 31):
    cb, wb = cv2.blur(c, (k, k)), cv2.blur(w[..., 0], (k, k))[..., None]; h = w[..., 0] < .02; c[h] = cb[h]; w[h] = wb[h]
im = np.dstack([(c / np.maximum(w, 1e-4))[..., ::-1], a[..., 3:]]).clip(0, 255).astype(np.uint8); f = HERE.parents[1] / 'textures' / 'impostors.webp'
for q in range(84, 30, -6):
    cv2.imwrite(str(f), im, [cv2.IMWRITE_WEBP_QUALITY, q])
    if f.stat().st_size < 480e3: break
print(f.name, f.stat().st_size // 1024, 'KB', im.shape)
