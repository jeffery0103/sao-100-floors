import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  metal,
  matte,
  round,
  post,
  ball,
  ring,
  iron,
  tile,
} from './kit.js';
import { limestone, bronze, azur, brass, ebony } from './artisan.js';
import { chestnut, glass } from './joinery.js';
import { cascade } from './garden.js';
import { lupins } from './grove.js';

const facets = new T.CylinderGeometry(1, 1, 1, 8);
const cap = new T.CylinderGeometry(0.18, 1, 1, 8);
const hues = [0xd1ab85, 0xebd6b1, 0xe2c096, 0xf6d9ab, 0xcda789];
const rand = random(13091);

// 轉角挑窗由五個獨立窗格、斜撐和八角銅頂組成。
export function oriel(b, x, y, z, size, green) {
  const r = size,
    h = r * 1.94,
    roof = green ? azur : tile;
  const add = (g, m, c, v, w, l) => b.add(g, m, c, x, y + v * r, z, r * w, r * l, r * w, pi / 8);
  add(facets, chestnut, ebony, 0, 0.985, 1.94);
  add(facets, limestone, 0xd3ad84, -1.13, 1.1, 0.26);
  add(cap, chestnut, 0x724022, -0.908, 1.043, 0.22);
  add(facets, chestnut, 0x69381e, 1, 1.16, 0.21);
  add(cap, roof, green ? 0x588e80 : 0xcc7141, 1.62, 1.276, 1.19);
  add(round, bronze, 0x9c6936, 2.23, 0.285, 0.12);
  add(post, bronze, brass, 2.48, 0.05, 0.59);
  add(ball, metal, brass, 2.68, 0.12, 0.15);
  for (let j = -2; j <= 2; j++) {
    const a = (j * pi) / 4;
    const spot = (d, u, v) => [
      x + r * (d * sin(a) + u * cos(a)),
      y + r * v,
      z + r * (d * cos(a) - u * sin(a)),
    ];
    b.b(glass, j % 2 ? 0xe3d9c2 : 0xadcad6, ...spot(0.936, 0, 0), 0.72 * r, 0.86 * h, 0.046 * r, a);
    for (const t of [-1, 0, 1]) {
      b.b(chestnut, 0xa26434, ...spot(0.967, 0.371 * t, 0), r * (t ? 0.089 : 0.034), h, 0.071 * r, a);
      b.b(chestnut, 0xab7035, ...spot(0.969, 0, t * 0.486), r * 0.766, r * 0.053, r * 0.072, a);
    }
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const v = (i - 1) * 0.48;
        b.beam(bronze, brass, spot(0.987, -0.31, v + 0.21 * s), spot(0.987, 0, v - 0.21 * s), 0.016 * r);
        b.beam(bronze, brass, spot(0.987, 0, v - 0.21 * s), spot(0.987, 0.31, v + 0.21 * s), 0.016 * r);
      }
    b.beam(bronze, 0xa57440, spot(1.18, 0.48, 1.04), spot(0.207, 0.085, 2.23), 0.056 * r);
    if (Math.abs(j) < 2) b.beam(chestnut, ebony, spot(0.91, 0, -1.21), spot(0.03, 0, -1.99), 0.167 * r);
  }
  cascade(b, x, y - r * 0.81, z + r * 1.05, 1.62 * r, 0.64 * r, 6, green ? 0xffb1be : 0xffdb8a);
}
// 砌石拱廊有前後兩道拱券和凹進的門洞。
export function arch(b, x, z, w) {
  const r = w * 0.436;
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++)
      b.b(
        limestone,
        hues[Math.floor(rand() * 5)],
        x + s * r,
        0.243 + j * 0.463,
        z + 0.83,
        0.55 + rand() * 0.05,
        0.455,
        1.42,
      );
    for (const y of [0.29, 3.13, 3.33])
      b.b(limestone, 0xffe2b4, x + s * r, y, z + 0.84, 0.832, y < 1 ? 0.58 : 0.18, 1.69);
  }
  for (let j = 0; j < 21; j++) {
    const a = (pi * (j + 0.5)) / 21,
      key = j === 10;
    b.b(
      limestone,
      hues[Math.floor(rand() * 5)],
      x + r * cos(a),
      3.36 + r * sin(a),
      z + 0.89,
      key ? 0.89 : 0.62,
      (r * pi) / 21 - 0.013,
      1.56 + rand() * 0.12 + (key ? 0.19 : 0),
      0,
      0,
      a,
    );
    b.b(
      limestone,
      0xfce1bb,
      x + (r + 0.33) * cos(a),
      3.36 + (r + 0.33) * sin(a),
      z + 1.51,
      0.146,
      ((r + 0.33) * pi) / 21,
      0.54,
      0,
      0,
      a,
    );
  }
  b.b(chestnut, ebony, x, 3.73 + r, z + 0.89, w + 0.16, 0.27, 1.95);
  for (let j = 0; j < 12; j++)
    b.b(
      chestnut,
      0x8a4d2c,
      x + w * ((j + 0.5) / 12 - 0.5),
      3.56 + r,
      z + 1.71,
      0.105,
      0.33,
      0.42,
      0,
      -0.38,
    );
}
export function planter(b, x, z, pink) {
  b.add(round, matte, 0x543426, x, 0.259, z, 1.405, 0.414, 1.405);
  for (let i = 0; i < 23; i++) {
    const a = (tau * i) / 23,
      X = x + 1.37 * sin(a),
      Z = z + 1.37 * cos(a);
    b.b(limestone, hues[Math.floor(rand() * 5)], X, 0.258, Z, 0.37, 0.48, 0.316, a);
    b.b(limestone, 0xf1d8af, X, 0.506 + rand() * 0.018, Z, 0.38, 0.119, 0.44, a);
    if (i % 3 === 0) lupins(b, x + 1.025 * sin(a), 0.47, z + 1.025 * cos(a), 0.43 + rand() * 0.31);
  }
  cascade(b, x, 0.74, z + 1.19, 1.97, 0.46, 8, pink ? 0xffd3df : 0xffefad);
}
// 兩家店各自以蜂巢和織梭作為鏤雕招牌。
export function guild(batch, s) {
  const x = s * 4.68,
    y = s < 0 ? 3.32 : 3.51,
    z = -126.7;
  const b = {
    add: (g, m, c, u, v, d, w, h, k, ...a) =>
      batch.add(g, m, c, x + (u - x) * 0.71, y + (v - y) * 0.71, d, w * 0.71, h * 0.71, k * 0.71, ...a),
  };
  batch.b(chestnut, ebony, s * 6.24, y + 0.77, z, 4.87, 0.115, 0.14);
  batch.beam(bronze, brass, [s * 8.24, y + 0.13, z], [s * 4.79, y + 0.77, z], 0.057);
  for (const t of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      b.add(
        ring,
        metal,
        brass,
        x + t * 0.317,
        y + 1 - j * 0.099,
        z,
        0.048,
        0.073,
        0.04,
        ((j % 2) * pi) / 2,
      );
  }
  const tint = s < 0 ? 0x723210 : 0x164649;
  b.add(round, chestnut, ebony, x, y, z, 0.712, 0.096, 0.712, 0, pi / 2);
  b.add(round, matte, tint, x, y, z + 0.055, 0.639, 0.042, 0.639, 0, pi / 2);
  for (const r of [0.66, 0.589]) b.add(ring, bronze, brass, x, y, z + 0.088, r, r, r);
  if (s < 0) {
    for (let j = 0; j < 4; j++)
      b.add(ball, bronze, 0xffb029, x, y - 0.22 + j * 0.138, z + 0.12, 0.39 - 0.049 * j, 0.096, 0.073);
    b.add(ball, chestnut, ebony, x, y - 0.145, z + 0.187, 0.1, 0.143, 0.041);
    b.add(ring, metal, brass, x, y + 0.336, z + 0.14, 0.09, 0.087, 0.049);
  } else {
    for (const t of [-1, 1]) {
      b.add(ball, bronze, brass, x, y, z + 0.116, 0.094, 0.49, 0.048, 0, 0, t * 0.66);
      b.add(
        ball,
        matte,
        tint,
        x + t * 0.138,
        y + 0.184,
        z + 0.166,
        0.047,
        0.127,
        0.037,
        0,
        0,
        -t * 0.66,
      );
    }
    for (let i = -2; i <= 2; i++)
      b.add(round, metal, 0xf4c884, x, y + i * 0.054, z + 0.179, 0.019, 0.435, 0.019, 0, 0, pi / 2);
  }
}
