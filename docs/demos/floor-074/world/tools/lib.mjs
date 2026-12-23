// Small deterministic maths helpers shared by the generators.
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (lo, hi) => lo + (hi - lo) * f(); f.pick = a => a[Math.floor(f() * a.length)]; f.chance = p => f() < p;
  return f;
}
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const P = new Uint8Array(512); { const r = rng(740); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const G = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
export function noise2(x, y) { // gradient noise, about -1..1
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (i, j) => { const h = G[P[P[(X + i) & 255] + ((Y + j) & 255)] & 7]; return h[0] * (xf - i) + h[1] * (yf - j); };
  return 1.5 * lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v);
}
export function fbm(x, y, o = 4, gain = .5) { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x + i * 17.3, y - i * 9.1); n += a; a *= gain; x *= 2.03; y *= 2.03; } return s / n; }
export function ridged(x, y, o = 5) { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(noise2(x + i * 31.7, y + i * 11.9)); v *= v * w; w = clamp(v * 1.6); s += a * v; n += a; a *= .5; x *= 2.1; y *= 2.1; } return s / n; }
// Catmull-Rom resample of an N-dimensional polyline.
export function spline(pts, step = 4) {
  const out = []; const n = pts.length, d = pts[0].length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, q = []; for (let c = 0; c < d; c++) q.push(.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)); out.push(q); }
  }
  out.push([...pts[n - 1]]); return out;
}
// Nearest point on a polyline: [distance, interpolated extra components...]
export function nearest(line, x, z) {
  let best = 1e18, bi = 0, bt = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, q = ex * ex + ez * ez;
    if (q < best) { best = q; bi = i; bt = t; }
  }
  const a = line[bi], b = line[bi + 1]; return [Math.sqrt(best), lerp(a[2] ?? 0, b[2] ?? 0, bt), lerp(a[3] ?? 0, b[3] ?? 0, bt), bi + bt];
}
export function inPoly(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [p, q] = poly[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; }
export function polyDist(poly, x, y) { return nearest([...poly, poly[0]], x, y)[0]; }
