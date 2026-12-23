// 五片花田的空間規則。渲染、踩踏、批量驗收共用同一個取樣器。
import { step, half, corner, R } from './layout.js';
export const fields = ['F01', 'F06', 'F07', 'F08', 'F09'];
export const species = [
  ['海風藍花', 0x789ff2, 0xbad8ff, 0x516ecc, 5, 0.59, 1.14],
  ['林緣穗花', 0xb496dc, 0xefdeff, 0x7b52ae, 8, 0.91, 0.81],
  ['溪岸白菊', 0xfff7d7, 0xfffef8, 0xffdc89, 12, 0.52, 0.77],
  ['暖坡杯花', 0xff984b, 0xffcf8c, 0xed5527, 6, 0.64, 1.21],
  ['石牆粉英', 0xf096ad, 0xffd5de, 0xd85179, 8, 0.61, 1.03],
];
export const pitch = 0.226;
export const tracks = [1, -3, 0, 3, 0];
export function trail(i, r) {
  return tracks[i] + 2.2 + 2.45 * Math.sin((r - 1146) * 0.138) + 4.35 * Math.sin((r - 1146) * 0.041);
}
export function locate(i, p) {
  const a = (i + 0.5) * step;
  return [p.x * Math.cos(a) + p.z * Math.sin(a), p.x * Math.sin(a) - p.z * Math.cos(a)];
}
export function inside(x, r) {
  return r > corner + Math.abs(x) * Math.tan(half) && x * x + r * r < R * R;
}
export function margin(i, x, r) {
  if (!inside(x, r)) return -100;
  if (i === 2) return Math.abs(x - 85 * Math.sin(0.009 * r)) - 4.48;
  const d = Math.abs(x - trail(i, r));
  if (i === 0) return Math.abs(d - 0.77) - 0.215;
  const wall =
    i === 4 && r > 1147 && r < 1181
      ? Math.abs(x - 1.93 - (r - 1147.4) / 6 - 0.17 * Math.sin(0.647 * (r - 1147.4))) - 0.48
      : 100;
  return Math.min(wall, i === 4 ? 100 : d - 0.43 - 0.094 * sin(r * 1.33));
}
export function hash(u, v, i) {
  let n = Math.imul(u, 1597334677) ^ Math.imul(v, 3812015801) ^ Math.imul(i + 1, 971731);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
export const key = (u, v) => u * 32768 + v;
const { sin, cos } = Math;
export function drift(x, r, seed) {
  const u = Math.floor(x),
    v = Math.floor(r);
  let a = x - u,
    b = r - v;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  const n = (j, k) => hash(j, k, seed) / 2147483648 - 1;
  return (
    (1 - b) * ((1 - a) * n(u, v) + a * n(u + 1, v)) + b * ((1 - a) * n(u, v + 1) + a * n(u + 1, v + 1))
  );
}
// 在大片色帶內疊加局部斑塊，避免長距離等間距的波紋。
export function band(i, x, r) {
  const seed = recipes[i].seed + i * 17,
    slow = drift(x / 72, r / 53, seed + 16),
    patch = drift(x / 16 + slow, r / 19, seed + 29);
  const braid = ribbon(i, x + slow * 8 + patch * 4, r + patch * 3);
  return Math.max(-1, Math.min(1, 0.61 * braid + 0.54 * slow + 0.41 * patch));
}
function ribbon(i, x, r) {
  const warp = sin(x * 0.076 + r * 0.053 + i) * 2.08 + cos(r * 0.117 - x * 0.041);
  switch (i) {
    case 0:
      return 0.59 * sin(0.22 * x + 0.13 * r + warp) + 0.41 * cos(0.57 * r - 0.11 * x);
    case 1:
      return 0.6 * cos(0.67 * x - 0.16 * r + warp) + 0.4 * sin(0.38 * r + 0.15 * x);
    case 2:
      return 0.52 * sin(1.14 * x + 0.53 * r + warp) + 0.48 * cos(0.33 * r - x * 0.23);
    case 3:
      return 0.74 * cos(0.29 * r + 0.08 * x + warp) + 0.26 * sin(0.31 * x - 0.29 * r);
    default:
      return (
        0.5 * sin(0.24 * x + 0.43 * r + warp) + 0.33 * cos(0.7 * x - 0.39 * r) + 0.17 * sin(0.93 * r)
      );
  }
}
// 固定格內的低相關偏移，地塊切換不會重新洗牌。
export function sample(i, u, v, out) {
  const config = recipes[i],
    n = hash(u, v, i + config.seed * 17),
    x = (u + 0.065 + (0.87 * (n & 1023)) / 1024) * pitch,
    r = (v + 0.065 + (0.87 * ((n >>> 10) & 1023)) / 1024) * pitch;
  const edge = margin(i, x, r);
  if (edge <= 0) return false;
  const pocket = drift(x * 0.87, r * 0.87, i + config.seed + 77),
    wave = band(i, x, r) * 0.83 + pocket * 0.42,
    q = hash(v, u, i + 31 + config.seed);
  if ((n >>> 20) / 4096 < 1.13 - config.density - wave * 0.18 + Math.max(0, 0.4 - edge) * 1.14)
    return false;
  out.x = x;
  out.r = r;
  out.id = key(u, v);
  out.gene = q;
  out.size = (0.56 + (0.49 * (q & 255)) / 255 + wave * 0.149 + pocket * 0.071) * config.height;
  out.tone = Math.max(0, Math.min(255, 126 + wave * 99 + (((q >>> 8) & 255) - 128) * 0.71));
  return true;
}
export const recipes = fields.map(() => ({ density: 1, height: 1, seed: 0 }));
export function configure(i, config) {
  if (!recipes[i] || !config || typeof config !== 'object') return false;
  const { density, height, seed } = { ...recipes[i], ...config };
  if (
    !Number.isFinite(density) ||
    !Number.isFinite(height) ||
    density < 0.52 ||
    density > 1.08 ||
    height < 0.7 ||
    height > 1.2 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 9999
  )
    return false;
  Object.assign(recipes[i], { density, height, seed });
  return true;
}
