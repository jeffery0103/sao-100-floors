import { T, pi, sin, cos, tau, group, Batch, matte, metal, round, ball, random } from './kit.js';
import { brass, bronze, paint, disk } from './artisan.js';
import { tower, step, H } from './layout.js';

// 遠景輪廓按原圖的塔腳、直筒、塔冠三段放樣。塔心和上層標高仍由平面圖約束。
export function overhead(scene) {
  const frame = group(scene, -step),
    root = group(frame, 0, 0, 0, -tower),
    b = new Batch();
  const facade = paint('ashlar', 32, 0.91, 0.028, { nx: 8, ny: 12, depth: 0.205 });
  const steel = paint('plate', 17, 0.64, 0.49, { nx: 2, ny: 4, depth: 0.17 });
  const sand = 0xe3cfaf,
    dark = 0x39261d,
    trim = 0x9f693f;
  // 圓柱以連續弧長貼圖，避免在法線換向處拉伸磚縫。
  const project = facade.onBeforeCompile;
  facade.onBeforeCompile = (s) => {
    project(s);
    s.vertexShader = s.vertexShader.replace(
      'vMapUv=vBumpMapUv=vRoughnessMapUv=uvM/',
      `
    if(length(p.xz)>35. && abs(n.y)<.3)uvM=vec2(atan(p.x,p.z)*45.83662,p.y);
    vMapUv=vBumpMapUv=vRoughnessMapUv=uvM/`,
    );
  };
  const shell = (lo, hi, rb, rt, cut = 0) => {
    let geo = new T.CylinderGeometry(rt, rb, hi - lo, 144, 2, true, cut, tau - 2 * cut);
    b.add(geo, facade, sand, 0, (hi + lo) / 2, 0, 1, 1, 1);
  };
  shell(-4, 16, 60, 53, 0.48);
  shell(16, 98, 53, 47, 0.48);
  shell(98, 288, 47, 43.8);
  shell(288, H, 46, 46);
  b.add(disk, facade, sand, 0, 97.8, 0, 47, 0.6, 47);
  // 接縫石及門框延伸至塔壁
  for (const s of [-1, 1]) {
    b.b(facade, sand, s * 26.4, 48, 43, 5.2, 97.8, 17.6);
    b.b(steel, 0x58321a, s * 28.1, 48.4, 52.08, 3.69, 97.4, 2.18);
    for (let j = 0; j < 21; j++)
      b.add(ball, bronze, brass, s * 28.1, 1.7 + j * 4.66, 53.23, 0.55, 0.58, 0.58);
    for (let j = 0; j < 10; j++)
      b.b(facade, sand, s * 26.9, 97.3 + j * 0.83, 48 - j * 0.84, 4.9, 0.87, 10.94);
  }
  b.b(facade, sand, 0, 96, 43, 53.5, 3.1, 16.32);
  for (let j = 0; j < 9; j++) b.b(facade, sand, 0, 97.8 + j * 0.88, 45.2 - j * 0.73, 53, 0.95, 12.93);
  // 分層挑簷、墊石、環箍與板底鑄鐵承座
  for (const [h, r, t, mat, c] of [
    [98, 47.9, 1.1, facade, 0xcbad87],
    [243, 45.8, 4.8, steel, 0x654331],
    [240.6, 46.1, 0.65, metal, dark],
    [245.4, 46.1, 0.65, metal, dark],
    [269, 45.6, 1.15, metal, dark],
    [275.6, 47.9, 1.5, metal, trim],
    [279.6, 48.1, 6.7, facade, 0xf0cc9b],
    [283.3, 48.5, 1.1, steel, dark],
    [287.4, 47.6, 7.15, facade, sand],
    [291.3, 48.1, 1.05, bronze, trim],
    [369, 47.3, 2.4, facade, 0xe0b989],
    [371.5, 48.7, 2.7, steel, dark],
    [374, 50.1, 2.6, bronze, trim],
    [377.8, 52.4, 5.1, steel, dark],
  ])
    b.add(disk, mat, c, 0, h, 0, r, t, r);
  for (let i = 0; i < 64; i++) {
    const a = (tau * i) / 64;
    const radial = (r, y) => [r * sin(a), y, r * cos(a)];
    b.b(facade, i % 2 ? sand : 0xddbd96, ...radial(45, 272.45), 2.82, 5.9, 5.6, a);
    b.b(facade, 0xf6d9b6, ...radial(45, 274.91), 3.17, 1.18, 5.85, a);
    if (i % 2 === 0) b.b(steel, 0x694634, ...radial(46.4, 365), 2.11, 8.6, 2.35, a, -0.24);
    for (const [r, y] of [
      [46, 243],
      [48.6, 283],
      [50.25, 374],
    ])
      b.add(ball, bronze, brass, ...radial(r, y), 0.78, 0.81, 0.73);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      xb = sin(a),
      zb = cos(a);
    const pt = (u, y, r) => [r * xb + u * zb, y, r * zb - u * xb];
    // 連續縱向束帶依外牆收分，主帶穿過塔冠。
    if (i % 2) {
      const bands = [
        [98, 271, 47, 44],
        [290, 371, 46, 46],
      ];
      if (i !== 1 && i !== 15) bands.unshift([0, 98, 54, 47]);
      for (const [lo, hi, r1, r2] of bands) {
        const slope = (r2 - r1) / (hi - lo),
          r = (r1 + r2) / 2,
          y = (lo + hi) / 2;
        b.b(steel, 0x50331f, ...pt(0, y, r + 0.53), 4.43, hi - lo, 2.03, a, Math.atan(slope));
        for (const side of [-1, 1])
          b.b(bronze, trim, ...pt(side * 1.8, y, r + 1.61), 0.41, hi - lo, 0.57, a, Math.atan(slope));
        for (let j = lo + 2; j < hi; j += 5.3)
          b.add(ball, bronze, brass, ...pt(0, j, r1 + (j - lo) * slope + 1.56), 0.48, 0.58, 0.52);
        for (let j of [43, 108, 176, 261, 308]) {
          if (j < lo || j > hi) continue;
          const d = r1 + (j - lo) * slope + 1.71;
          b.b(steel, dark, ...pt(0, j, d), 6.18, 7.5, 1.82, a);
          b.b(bronze, trim, ...pt(0, j, d + 1), 5.9, 5.68, 1.44, a);
          for (const u of [-1.9, 1.9]) b.add(ball, metal, brass, ...pt(u, j, d + 1.9), 0.68, 0.69, 0.65);
        }
      }
    }
    for (const y of [143, 203, 335]) {
      if (y !== 335 && i % 4 !== 0) continue;
      const r = y === 335 ? 46 : 47 - ((y - 98) * 3.2) / 190;
      b.b(matte, 0x1f1713, ...pt(0, y, r + 0.36), 4.52, 24, 1.75, a);
      b.add(round, matte, 0x1f1713, ...pt(0, y + 12, r + 0.36), 2.26, 1.72, 2.26, a, pi / 2);
      for (const s of [-1, 1]) {
        b.b(facade, 0xb69065, ...pt(s * 2.72, y, r + 0.66), 1.1, 24, 2.3, a);
        b.b(facade, 0xfce1bd, ...pt(s * 3.56, y, r + 0.42), 0.68, 24, 2.6, a);
      }
      for (let j = 0; j < 11; j++) {
        const q = ((j + 0.5) * pi) / 11;
        b.b(
          facade,
          j === 5 ? 0xfde4bd : 0xdab693,
          ...pt(3.07 * cos(q), y + 12 + 3.07 * sin(q), r + 0.47),
          1.84,
          0.97,
          2.46,
          a,
          0,
          q,
        );
      }
      b.b(facade, 0x967149, ...pt(0, y - 12, r + 0.84), 8.26, 1.8, 3.4, a);
    }
  }
  // 頂板只向塔前延伸，保留遠處雲海；交錯工字梁及分片鉚釘。
  const rand = random(711);
  b.b(steel, 0x312620, 0, H + 6, 529, 3450, 12, 992);
  for (let j = -32; j <= 32; j++) {
    const x = j * 52;
    for (const [y, w, h] of [
      [-3.3, 2, 6.8],
      [-6.8, 5.1, 0.84],
      [-0.47, 5.5, 1.1],
    ])
      b.b(steel, 0x735342, x, H + y, 529, w, h, 992);
    for (let k = 0; k < 12; k++) {
      const z = 34 + k * 49;
      b.b(steel, rand() < 0.5 ? 0x392819 : 0x2e221a, x + 26, H - 0.55, z + 24, 51, 1.2, 48);
      b.b(steel, 0x95684b, x + 26, H - 1.75, z + 24, 51, 2, 1.38);
      b.b(steel, 0x493227, x + 26, H - 2.35, z, 51, 4.89, 2.65);
      b.b(bronze, 0x805735, x + 26, H - 4.91, z, 51, 0.56, 3.7);
      for (let m = -1; m <= 1; m++)
        b.add(ball, bronze, brass, x, H - 7.32, z + 2.5 * m, 0.57, 0.66, 0.68);
    }
  }
  b.finish(root, false);
  return frame;
}
