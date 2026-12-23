import os from 'node:os'; // Builds the height field (2 m grid), normal/AO map and splat masks. Pure functions of plan.mjs, no randomness at load.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { R, roads, rivers, LAKE, FACADE, TOWN, wall, streets, plazas, garden, townY, bridges } from './plan.mjs';
import { clamp, lerp, smooth, fbm, ridged, noise2, spline, nearest, inPoly, polyDist } from './lib.mjs';
export const N = 1401, CELL = 2, HALF = 1400;
const roadL = roads.map(r => ({ ...r, line: spline(r.pts, 6) })), rivL = rivers.map(r => ({ ...r, line: spline(r.pts, 8) }));
for (const r of [...roadL, ...rivL]) { r.bb = [1e9, 1e9, -1e9, -1e9]; for (const p of r.line) { r.bb[0] = Math.min(r.bb[0], p[0]); r.bb[1] = Math.min(r.bb[1], p[1]); r.bb[2] = Math.max(r.bb[2], p[0]); r.bb[3] = Math.max(r.bb[3], p[1]); } }
const near = (r, x, z, m) => x > r.bb[0] - m && x < r.bb[2] + m && z > r.bb[1] - m && z < r.bb[3] + m ? nearest(r.line, x, z) : null;

const ctrl = [ // broad land form
  [-650, 800, 1], [-650, 1000, 6], [-900, 850, 22], [-420, 850, 10], [-300, 700, 14], [-760, 560, 20], [-950, 620, 40], [-520, 190, 24], [-420, 60, 40], [-300, 160, 34], [-860, 300, 44], [-820, -140, 52], [-1010, 40, 66], [-940, -60, 70], [-1080, 200, 80],
  [-440, -170, 34], [-140, -280, 32], [-60, -120, 26], [40, -300, 34], [-330, -460, 38], [-480, -420, 52], [-240, -640, 48], [-60, -700, 44], [300, -590, 38], [200, -530, 38], [420, -420, 36], [330, -300, 34], [560, -520, 54], [300, -800, 56], [600, -620, 62], [820, -560, 80],
  [-40, 330, 8], [160, 330, 20], [330, 200, 34], [520, 0, 52], [420, 520, 34], [40, 560, 14], [250, 760, 12], [-180, 560, 24], [-120, 820, 26], [620, 420, 56], [800, 200, 70], [60, 60, 26], [500, 860, 34], [280, 1000, 6],
];
function broad(x, z) { let s = 0, w = 0; for (const [a, b, h] of ctrl) { const d = ((x - a) ** 2 + (z - b) ** 2 + 2500); const k = 1 / (d * Math.sqrt(d)); s += h * k; w += k; } return s / w; }
const townPoly = wall.map(([u, v]) => [TOWN[0] + u, TOWN[1] + v]);
export function height(x, z) {
  const r = Math.hypot(x, z), wx = x + 26 * noise2(x / 130, z / 130), wz = z + 26 * noise2(z / 120 + 9, x / 120);
  let h = broad(wx, wz);
  const dTown = inPoly(townPoly, x, z) ? 0 : polyDist(townPoly, x, z);
  const calm = smooth(0, 120, Math.hypot(x - 300, z + 590) - 110), hills = 1 - smooth(260, 620, Math.hypot(x + 560, z - 190));
  h += (24 * fbm(x / 250, z / 250, 4) + (13 + 8 * hills) * fbm(x / 118 + 5, z / 118, 3)) * lerp(.22, 1, calm) * smooth(10, 150, dTown);
  h += 1.6 * fbm(x / 34, z / 34, 3) * lerp(.35, 1, calm);
  // rim mountains, with a gap where the river leaves the floor
  const ang = Math.atan2(z, x), town = Math.exp(-((ang - 2.22) ** 2) / .12), gap = smooth(60, 210, Math.abs(x * .9635 - z * .2675 - 0) + (z < 0 ? 999 : 0));
  const rim = smooth(1090 - 40 * noise2(x / 160, z / 160), 1262, r) * (1 - .55 * smooth(1300, 1350, r)) * lerp(1, .34, town) * gap;
  h += rim * (54 + 150 * ridged(x / 330, z / 330, 5));
  const nw = Math.exp(-(((x + 250) / 330) ** 2 + ((z + 960) / 200) ** 2)); h += nw * (30 + 120 * ridged(x / 250 + 4, z / 250, 5));
  // labyrinth massif
  const px = x - FACADE.x, pz = z - FACADE.z, s = px * FACADE.fx + pz * FACADE.fz, t = -px * FACADE.fz + pz * FACADE.fx;
  const d = Math.hypot((x - 648) / 1.05, z + 918), rd = ridged(x / 150 + 7, z / 150 - 3, 5);
  const mass = 232 * Math.exp(-((d / 172) ** 2)) * (.72 + .5 * rd) + 70 * Math.exp(-((d / 330) ** 2)) * rd;
  const edge = Math.max(0, Math.abs(t) - 30) * .85 + 3 * noise2(t / 9, s / 9) * smooth(10, 26, Math.abs(t)), cut = smooth(-1, -15, s - edge);
  const court = (1 - smooth(34, 62, Math.abs(t))) * (1 - smooth(44, 92, s)) * smooth(-30, 0, s);
  h = lerp(h, 50 + .4 * noise2(x / 9, z / 9), court * (1 - cut * smooth(2, -8, s - edge)));
  const reach = 1 - smooth(150, 330, d); const up = smooth(-6, -118, s - edge * .6); h = lerp(h, Math.max(h, 50 + mass * lerp(.06, 1, up) + 33 * smooth(0, -11, s - edge) + 9 * rd * cut), cut * reach); h += mass * .25 * cut * (1 - reach);
  // authored places
  const flat = (cx, cz, r0, r1, y) => { const q = Math.hypot(x - cx, z - cz); if (q < r1) h = lerp(y, h, smooth(r0, r1, q)); };
  flat(-396, 268, 15, 78, 30.6); flat(-940, -60, 16, 60, 68); flat(200, -530, 20, 54, 38); flat(-336, -462, 24, 58, 34); flat(-140, -280, 12, 40, 30); flat(-196, 344, 5, 26, 4.7);
  if (dTown < 90) h = lerp(townY(x - TOWN[0], z - TOWN[1]) + .05 * noise2(x / 5, z / 5), h, smooth(4, 90, dTown));
  // roads are graded before water is cut
  for (const q of roadL) { const n = near(q, x, z, 30); if (n && n[0] < 28) h = lerp(n[1] + .06 * noise2(x / 3, z / 3), h, smooth(q.w / 2 + .4, q.w / 2 + 13 + Math.min(11, Math.abs(h - n[1]) * 1.5), n[0])); }
  const lk = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + .13 * noise2(x / 60, z / 60) + .05 * noise2(x / 19, z / 19);
  if (lk < 1.75) { const bed = LAKE.y + 1.2 - (LAKE.depth + 1.2) * smooth(1.06, .45, lk); h = lerp(Math.min(bed, LAKE.y + 1.2), h, smooth(1.02, 1.6, lk)); }
  for (const q of rivL) {
    const n = near(q, x, z, 44); if (!n) continue; const w = n[2] * (1 + .22 * noise2(x / 14, z / 14)), dd = n[0];
    if (dd < w + 30) { const deep = .5 + w * .13, bed = n[1] - deep * (1 - (dd / w) ** 2); const y = dd < w ? bed : n[1] + (dd - w) * .22; h = Math.min(h, lerp(y, h, smooth(w + 1.5, w + 26, dd))); if (h < n[1] && dd > w && dd < w + 16 && lk > 1.1) h = lerp(n[1] + .35, h, smooth(w + 6, w + 16, dd)); }
  }
  // keep the road grade up to the bridge heads
  for (const b of bridges) { const e = Math.hypot(x - b.at[0], z - b.at[1]); if (e > 34) continue; const q = roadL.find(r => r.id === b.road), n = near(q, x, z, 26); if (!n) continue; const rv = Math.min(...rivL.map(r => near(r, x, z, 44)?.[0] ?? 99)); h = lerp(h, n[1] - .04, (1 - smooth(b.w / 2 + .4, b.w / 2 + 8, n[0])) * smooth(5.6, 8, rv)); }
  return h;
}
export function sampler(H) { return (x, z) => { const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v; }; }
export function build() { const H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF; H[j * N + i] = Math.hypot(x, z) > R + 12 ? -30 : height(x, z); } return H; }

// masks: a = (path, forest, flowers), b = (paved, shore, dry)
export function masks(H, S = 2048) {
  const ground = sampler(H), a = new Uint8Array(S * S * 3), b = new Uint8Array(S * S * 3), px = 2 * HALF / S;
  const st = streets.map(s => ({ w: s.w, line: spline(s.pts, 3) }));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + .5) * px - HALF, z = (j + .5) * px - HALF, k = (j * S + i) * 3; if (Math.hypot(x, z) > R + 4) continue;
    const n = noise2(x / 7, z / 7), nb = fbm(x / 60, z / 60, 3); let path = 0, paved = 0;
    for (const q of roadL) { const e = near(q, x, z, 12); if (e) path = Math.max(path, 1 - smooth(q.w * .34, q.w * .62 + .9, e[0] + n * .7)); }
    path = Math.max(path, 1 - smooth(9, 15, Math.hypot(x - 200, z + 530) + n * 3), (1 - smooth(5, 11, Math.hypot(x + 396, z - 268) + n * 2)) * .8, 1 - smooth(6, 12, Math.hypot(x + 940, z + 60) + n * 2), (1 - smooth(5, 9, Math.hypot(x + 140, z + 280) + n * 2)));
    const u = x - TOWN[0], v = z - TOWN[1], inT = Math.abs(u) < 130 && v < 20 && v > -200 && inPoly(wall, u, v);
    if (inT) {
      let d = 1e9; for (const s of st) d = Math.min(d, nearest(s.line, u, v)[0] - s.w / 2);
      for (const p of plazas) d = Math.min(d, p.r ? Math.hypot(u - p.u, v - p.v) - p.r : Math.max(Math.abs(u - p.u) - p.hw, Math.abs(v - p.v) - p.hd));
      paved = 1 - smooth(-.2, 1.4, d + n * .5); path = Math.max(paved, .62 + .25 * n);
      const g = Math.max(Math.abs(u - garden.u) - garden.hw, Math.abs(v - garden.v) - garden.hd); if (g < 0) { const c = Math.min(Math.abs(u - garden.u), Math.abs(v - garden.v)); path = c < 1.5 ? 1 : 0; paved = path; }
    } else if (Math.abs(u) < 5 && v >= 0 && v < 9) paved = 1;
    const px_ = x - FACADE.x, pz = z - FACADE.z, s = px_ * FACADE.fx + pz * FACADE.fz, t = -px_ * FACADE.fz + pz * FACADE.fx;
    const court = (1 - smooth(20, 26, Math.abs(t) + n * 2)) * (1 - smooth(30, 40, s + n * 3)) * smooth(-14, -8, s); paved = Math.max(paved, court * .95); path = Math.max(path, court);
    const y = ground(x, z), dF = Math.hypot(x + 140, (z + 280) * .95);
    const r = Math.hypot(x, z), ruin = smooth(18, 30, Math.hypot(x + 336, z + 466));
    let forest = Math.max(1 - smooth(255, 350, dF + 46 * nb), .85 * (1 - smooth(150, 260, Math.hypot(x + 380, (z + 560) * 1.1) + 40 * nb)));
    forest = Math.max(forest, .8 * smooth(.12, .42, fbm(x / 150 + 40, z / 150, 3)) * smooth(330, 470, Math.hypot(x + 600, z - 230)) * smooth(230, 320, Math.hypot(x - 300, z + 590)) * smooth(110, 230, Math.hypot(u, v + 85)) * (1 - smooth(1210, 1290, r)));
    forest *= smooth(0, 6, polyDistRoad(x, z)) * ruin * smooth(150, 205, Math.hypot(x - 300, z + 590)) * smooth(20, 34, Math.hypot(x + 140, z + 280)); if (inT) forest = 0;
    const md = Math.hypot(x - 300, (z + 590) * 1.12); let fl = (1 - smooth(120, 205, md + 40 * nb)) * smooth(-.5, .25, fbm(x / 26, z / 26, 2) + .32);
    fl = Math.max(fl, .55 * smooth(.2, .5, fbm(x / 46 + 80, z / 46, 2)) * (1 - forest) * (1 - smooth(560, 760, Math.hypot(x + 520, z - 260))));
    if (inT) fl = 0; fl *= 1 - path;
    let shore = 0; const lk = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz); if (lk < 1.5) shore = 1 - smooth(LAKE.y + .25, LAKE.y + 1.5, y);
    for (const q of rivL) { const e = near(q, x, z, 26); if (e && e[0] < 26) shore = Math.max(shore, 1 - smooth(e[1] + .15, e[1] + 1, y + n * .2)); }
    const dry = clamp((1 - smooth(300, 720, Math.hypot(x + 640, z - 420))) * (.62 + .75 * nb) + .25 * smooth(.1, .5, fbm(x / 90 - 30, z / 90, 3)));
    a[k] = 255 * clamp(path); a[k + 1] = 255 * clamp(forest); a[k + 2] = 255 * clamp(fl); b[k] = 255 * clamp(paved); b[k + 1] = 255 * clamp(shore); b[k + 2] = 255 * dry;
  }
  return { a, b, S };
}
function polyDistRoad(x, z) { let d = 99; for (const q of roadL) { const e = near(q, x, z, 20); if (e) d = Math.min(d, e[0] - q.w / 2); } return d; }
export const roadDistance = polyDistRoad;
export const riverAt = (x, z) => { let best = null; for (const q of rivL) { const e = near(q, x, z, 40); if (e && (!best || e[0] - e[2] < best.d)) best = { d: e[0] - e[2], y: e[1] }; } return best; };
export const roadY = (id, x, z) => { const q = roadL.find(r => r.id === id); const e = nearest(q.line, x, z); const i = Math.min(q.line.length - 2, Math.floor(e[3])), a = q.line[i], b = q.line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { y: e[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; };

export async function write(dir, H, sharp) {
  // 16-bit, 1 cm steps, horizontal delta coded in two byte planes, gzip
  const lo = -40, q = new Uint16Array(N * N); for (let i = 0; i < q.length; i++) q[i] = Math.round((Math.max(lo, H[i]) - lo) * 100);
  const d = Buffer.alloc(q.length * 2); let c = 0;
  for (let j = 0; j < N; j++) { let p1 = 0, p2 = 0; for (let i = 0; i < N; i++, c++) { const pred = i < 2 ? p1 : 2 * p1 - p2; let e = (q[c] - pred) & 65535; if (e > 32767) e -= 65536; const zz = ((e << 1) ^ (e >> 31)) & 65535; d[c] = zz & 255; d[q.length + c] = zz >> 8; p2 = p1; p1 = q[c]; } }
  fs.writeFileSync(path.join(dir, 'height.bin'), zlib.gzipSync(d, { level: 9 }));
  const { a, b, S } = masks(H);
  await sharp(Buffer.from(a), { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 82, smartSubsample: true }).toFile(path.join(dir, 'mask-a.webp'));
  await sharp(Buffer.from(b), { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 78, smartSubsample: true }).toFile(path.join(dir, 'mask-b.webp'));
  return { a, b, S };
}
if (process.argv[1].endsWith('terrain.mjs')) {
  const { default: sharp } = await import('sharp'); console.time('height'); const H = build(); console.timeEnd('height');
  fs.writeFileSync(path.join(os.tmpdir(), 'H.f32'), Buffer.from(H.buffer)); const m = await write(process.argv[2], H, sharp);
  // shaded preview
  const im = Buffer.alloc(N * N * 3); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, dx = (H[k + 1] - H[k - 1]) / 4, dz = (H[k + N] - H[k - N]) / 4, l = Math.hypot(dx, dz, 1), sh = clamp((dx * .5 + .62 - dz * .5) / l + .25); const mi = Math.floor(i / N * m.S), mj = Math.floor(j / N * m.S), q = (mj * m.S + mi) * 3; const f = m.a[q + 1] / 255, p = m.a[q] / 255, fl = m.a[q + 2] / 255, dr = m.b[q + 2] / 255, slope = clamp((l - 1.25) * 2); let c = [110 + 60 * dr, 140, 70]; const mx = (t, w) => c = c.map((v, n) => lerp(v, t[n], w)); mx([50, 90, 45], f * .8); mx([90, 110, 220], fl * .8); mx([140, 132, 124], slope); mx([200, 170, 120], p); mx([150, 150, 155], m.b[q] / 255); const rv = riverAt(i * 2 - HALF, j * 2 - HALF), x = i * 2 - HALF, z = j * 2 - HALF; if ((rv && rv.d < 3 && H[k] < rv.y) || (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.5 && H[k] < LAKE.y)) c = [60, 130, 170]; if (Math.hypot(x, z) > R) c = [20, 25, 35]; for (let n = 0; n < 3; n++) im[k * 3 + n] = clamp(c[n] * (.35 + .85 * sh), 0, 255); }
  await sharp(im, { raw: { width: N, height: N, channels: 3 } }).jpeg().toFile(path.join(os.tmpdir(), 'terrain.jpg'));
}
