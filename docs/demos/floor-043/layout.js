// 方案 A，米。局部座標向右為 X，沿主街向外為 -Z。
export const R = 2900,
  H = 380,
  step = (2 * Math.PI) / 5,
  half = step / 2;
export const gate = R * Math.cos(step),
  corner = gate / Math.cos(half),
  span = gate * Math.tan(half);
export const sea = (R - gate) / 3,
  tower = gate + sea,
  radius = 64;
export function point(a, r, x = 0, y = 0) {
  return [r * Math.sin(a) + x * Math.cos(a), y, -r * Math.cos(a) + x * Math.sin(a)];
}
export const streets = [0, 1, 2, 3, 4].map((i) => i * step);
export const tips = streets.map((a) => point(a, R));
export const corners = streets.map((a) => point(a + half, corner));
export const gates = streets.map((a) => point(a, gate));
export const center = point(step, tower);

// 孤塔登陸台與浪線共用同一組尺寸，軸向以塔心朝向水門。
export const apron = { radius: 38.4, depth: 22, center: 60, stair: 11.36 };
export const tideDrop = 1.55;
