// 世界座標與試戰、種植、圖志共用同一套邊界及抽樣規則。
import { gate, span, R, step, tower, point } from './layout.js';
import { drift, hash, key } from './field-plan.js';
export const worlds = ['W01', 'W02', 'W03', 'W04', 'W05'];
export const profiles = [
  ['碎金風口', '礦隙金盞', '晶裂震暈', 0xffca4c, 0xfff2a3, 0xb77712, 2, 0.76, 0xefa626],
  ['鏡潮外海', '漂流藍蓮', '潮汐推離', 0x55cfff, 0xd4ffff, 0x426ae3, 0, 0.43, 0x59ddfa],
  ['古樹雨林', '林下粉英', '根系回血', 0xff87ad, 0xffe2df, 0xc13b75, 4, 1.03, 0x98d658],
  ['赤熔斷層', '餘燼杯花', '熱浪灼傷', 0xff4c19, 0xffd743, 0xb72309, 3, 0.68, 0xff491f],
  ['風蝕峽地', '耐旱紫穗', '流沙緩行', 0xc998ff, 0xefd1ff, 0x9156da, 1, 0.8, 0xf6ad63],
];
export const planting = worlds.map((_, i) => ({ seed: 117 + i * 607, density: 1, weather: 1 }));
export const starts = [
  [0.3, 11],
  [0.3, 132],
  [0.4, 12],
  [0.2, 12],
  [-0.2, 11],
];
export const defaults = planting.map((o) => ({ ...o }));
export const spacing = 0.269;
export const local = (i, p) => {
  const a = step * i;
  return [p.x * Math.cos(a) + p.z * Math.sin(a), p.x * Math.sin(a) - p.z * Math.cos(a)];
};
export function worldPoint(i, x, r) {
  const [east, , south] = point(i * step, r, x);
  return { x: east, z: south };
}
export function region(i, x, r, pad = 0) {
  return (
    r >= gate + pad &&
    Math.abs(x) + pad < ((R - r) * span) / (R - gate) &&
    (i !== 1 || Math.hypot(x, r - tower) > 73 + pad)
  );
}
export function validRecipe(c) {
  return (
    c &&
    Number.isInteger(c.seed) &&
    c.seed >= 0 &&
    c.seed <= 9999 &&
    Number.isFinite(c.density) &&
    c.density >= 0.25 &&
    c.density <= 1.4 &&
    Number.isFinite(c.weather) &&
    c.weather >= 0 &&
    c.weather <= 2
  );
}
export function parseRecipes(rows) {
  if (
    !Array.isArray(rows) ||
    rows.length !== 5 ||
    !rows.every((c, i) => validRecipe(c) && c.id === worlds[i])
  )
    return null;
  return rows.map(({ density, weather, seed }) => ({ density, weather, seed }));
}
const { sin, cos, abs } = Math;
export function bed(i, x, r, config = planting[i]) {
  const z = tower - r,
    p = config.seed * 0.413;
  // 主景附近沿用人工規劃的花帶，外圍按兩層緩變噪聲改變空隙和濃度。
  const edge = Math.min(1, Math.max(0, (Math.hypot(x, z - starts[i][1]) - 52) / 44));
  const spread =
    edge > 0
      ? edge *
        (0.38 * drift(x / 116, r / 94, config.seed + 13) + 0.22 * drift(x / 28, r / 41, config.seed + 7))
      : 0;
  const spot =
    spread + sin(0.47 * x + 0.65 * z + p + cos(0.89 * z)) * 0.21 + 0.17 * cos(1.35 * x - 0.42 * z + p);
  const terrace = cos(spread * 2.3 + x * 0.16 + z * 0.19 + 2 * sin(z * 0.23) + p);
  switch (i) {
    case 0:
      return 0.32 + 0.28 * cos(x * 1.26 - 0.48 * z + 1.36 * sin(z * 0.61)) + 0.13 * terrace + spot;
    case 1:
      return 0.29 + 0.45 * sin(0.77 * z - 0.35 * x + 0.78 * sin(x * 0.67) + p) + spot * 0.62;
    case 2:
      return 0.59 + 0.2 * terrace + spot - 0.33 * Math.exp(-((x - 1.77 * sin(z * 0.35)) ** 2));
    case 3: {
      const ridge = abs(x - 0.28 * z - 3.1 * sin(z * 0.36));
      const branches = abs(
        sin(0.092 * x + 0.036 * z + sin(0.052 * z) + 0.41 * cos(0.18 * x - 0.27 * z)),
      );
      return ridge < 2.5 + 0.52 * cos(z * 0.94) || (Math.hypot(x, z) > 34 && branches < 0.235)
        ? 0.71 + 0.28 * terrace + spot
        : 0;
    }
    default:
      return 0.31 + 0.26 * terrace + spot + 0.13 * sin(x * 1.9 + 0.13 * z);
  }
}
export function plant(i, u, v, q, c = planting[i]) {
  const bits = hash(u, v, c.seed + i * 47),
    x = spacing * (u + 0.05 + (0.9 * (bits & 1023)) / 1024),
    r = spacing * (v + 0.05 + (0.9 * ((bits >>> 10) & 1023)) / 1024);
  if (!region(i, x, r, 0.45)) return false;
  const cluster = bed(i, x, r, c);
  if ((bits >>> 20) / 4096 >= cluster * c.density) return false;
  const gene = hash(v, u, c.seed + 29);
  q.id = key(u, v);
  q.x = x;
  q.r = r;
  q.gene = gene;
  q.size = profiles[i][7] * (0.62 + (0.39 * (gene & 255)) / 255 + 0.23 * cluster);
  q.tone = Math.max(0, Math.min(255, 67 + cluster * 85 + (((gene >>> 8) & 255) - 105) * 0.86));
  return true;
}
