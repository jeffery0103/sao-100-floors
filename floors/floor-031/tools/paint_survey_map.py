"""Step 2 of docs/demos/floor-031/floor-031-survey.webp: paints the map from the two files of build_survey_map.html.

    python3 paint_survey_map.py <folder with survey-top.png and survey-data.json> <out.webp>

Needs numpy, scipy and Pillow. ai_assisted: true
"""
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy import ndimage as nd
S, out = sys.argv[1:3]; R = 360.0
im = Image.open(f'{S}/survey-top.png').convert('RGB'); W = im.width; k = W / (2 * R)
px = lambda x, z: ((x + R) * k, (z + R) * k)
a = np.asarray(im).astype(np.float32) / 255
key = (a[..., 0] > a[..., 1] * 2 + .25) & (a[..., 2] > a[..., 1] * 2 + .25)
lab, n = nd.label(~key); sizes = nd.sum(~key, lab, range(1, n + 1)); land = nd.binary_fill_holes(lab == (1 + int(np.argmax(sizes))))
alpha = nd.gaussian_filter(nd.binary_erosion(land, iterations=3).astype(np.float32), 1.2)
idx = nd.distance_transform_edt(key | ~nd.binary_erosion(land, iterations=3), return_distances=False, return_indices=True); a = a[idx[0], idx[1]]
# brighter, softer, flat like gouache
a = np.clip(a, 0, 1) ** 0.66 * 1.12
a = np.stack([nd.median_filter(a[..., c], 3) for c in range(3)], -1)
grey = a.mean(-1, keepdims=True); a = grey + (a - grey) * 0.86
a = a * np.array([1.05, 1.0, .92])
lum = nd.gaussian_filter(a.mean(-1), 1.0); edge = np.hypot(nd.sobel(lum, 0), nd.sobel(lum, 1))
a = a * (1 - np.clip((edge - .22) * .75, 0, .5))[..., None]
p = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
d = json.load(open(f'{S}/survey-data.json')); trees = d['trees']
def layer(draw, blur=0):
    m = Image.new('L', (W, W)); draw(ImageDraw.Draw(m)); return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m
def tint(colour, mask): p.paste(Image.new('RGB', p.size, colour), (0, 0), mask)
def roads(extra, v):
    def go(q):
        for r in d['roads']:
            pts = [px(*c) for c in r['points']]; w = r['half'] * 1.7 * k + extra
            q.line(pts, fill=v, width=round(w), joint='curve')
            for x, y in (pts[0], pts[-1]): q.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=v)
    return go
# keep roads off bridges and off the paved ground of the gates: only where the picture is not stone or water
roadmask = Image.fromarray((nd.gaussian_filter(((np.asarray(p).astype(int)[..., 0] - np.asarray(p).astype(int)[..., 2]) > 14).astype(np.float32), 1.5) * 255).astype(np.uint8))
# the stone bridge (blockout.json, road_bridge) stays free of road paint
bridge = [(121 + math.cos(2.25) * u * 10.5 + math.sin(2.25) * v * 5, -80 - math.sin(2.25) * u * 10.5 + math.cos(2.25) * v * 5) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
ImageDraw.Draw(roadmask).polygon([px(*c) for c in bridge], fill=0)
tint('#4a3a28', ImageChops.multiply(layer(roads(5, 150), 1.2), roadmask)); tint('#c9a873', ImageChops.multiply(layer(roads(0, 205), 1), roadmask))
# fields: rows of what grows there
for f, c1, c2 in zip(d['fields'], ('#c2ae5c', '#6f8f43'), ('#a08a42', '#4d6a2f')):
    poly = [px(*c) for c in f['wall']]
    inside = layer(lambda q: q.polygon(poly, fill=255)); tint(c1, inside.point(lambda v: v * .42))
    rows = Image.new('L', (W, W))
    ux, uy = poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]; vx, vy = poly[3][0] - poly[0][0], poly[3][1] - poly[0][1]
    wx, wy = poly[2][0] - poly[1][0], poly[2][1] - poly[1][1]
    n = 17; q0 = ImageDraw.Draw(rows)
    for i in range(1, n): t = i / n; q0.line([(poly[0][0] + vx * t, poly[0][1] + vy * t), (poly[1][0] + wx * t, poly[1][1] + wy * t)], fill=130, width=4)
    tint(c2, rows); q = ImageDraw.Draw(p); q.line(poly, fill='#4b4a44', width=9, joint='curve'); q.line(poly, fill='#aaa698', width=5, joint='curve')
rnd = random.Random(31)
for h in d['hedges']:
    for (x0, z0), (x1, z1) in zip(h, h[1:]):
        m = int(np.hypot(x1 - x0, z1 - z0) / 1.6)
        for i in range(m + 1):
            x, y = px(x0 + (x1 - x0) * i / m, z0 + (z1 - z0) * i / m); r = 6 + rnd.random() * 3; q = ImageDraw.Draw(p)
            q.ellipse([x - r, y - r, x + r, y + r], fill='#2f4a2a'); q.ellipse([x - r * .7, y - r * .9, x + r * .3, y + r * .1], fill='#5a7a40')
# pines, drawn from the side like on the old map
sh = Image.new('L', (W, W)); qs = ImageDraw.Draw(sh)
for x, z, s in trees: u, v = px(x, z); r = s * 1.9 * k; qs.ellipse([u - r * .5, v - r * .28, u + r * 1.3, v + r * .42], fill=105)
tint('#101a14', sh.filter(ImageFilter.GaussianBlur(3)))
big = p.resize((W * 2, W * 2), Image.LANCZOS); q = ImageDraw.Draw(big)
for x, z, s in sorted(trees, key=lambda t: t[1]):
    u, v = (c * 2 for c in px(x, z)); h = s * 5.6 * k * 2 * .8; w = h * .36; g = rnd.random()
    dark = (int(24 + g * 14), int(48 + g * 16), int(38 + g * 8)); lit = (int(66 + g * 30), int(98 + g * 26), int(62 + g * 12))
    for j in range(3):
        top = v - h * (.42 + .29 * j); bot = v - h * (.02 + .27 * j); ww = w * (1 - .26 * j)
        q.polygon([(u, top - h * .04), (u + ww, bot), (u, bot + h * .05), (u - ww, bot)], fill=dark, outline=(14, 26, 22))
        q.polygon([(u, top), (u - ww * .1, bot - h * .02), (u - ww * .82, bot - h * .02)], fill=lit)
p = big.resize((W, W), Image.LANCZOS)
rgba = np.dstack([np.asarray(p), (alpha * 255).astype(np.uint8)])
q = Image.fromarray(rgba, 'RGBA').resize((2560, 2560), Image.LANCZOS)
for quality in range(82, 20, -4):
    q.save(out, quality=quality, method=6, alpha_quality=80)
    if os.path.getsize(out) < 490_000: break   # images may have 500 KB
print(quality, os.path.getsize(out))
