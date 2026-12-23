import {
  T,
  pi,
  cos,
  sin,
  tau,
  group,
  random,
  metal,
  wood,
  iron,
  ball,
  post,
  round,
  tile,
  ring,
  matte,
  Batch,
  emblem,
} from './kit.js';
import { brass, bronze, limestone, pavement, ebony, shade } from './artisan.js';

import { tub, cascade } from './garden.js';
import { hall, lamp } from './market.js';
import { crown } from './grove.js';
import { curvedLane, framing, oakBeam as chestnut } from './lane.js';
import { gate, step } from './layout.js';

const oak = 0xbb7841,
  pale = 0xe0ae72;
const hoop = new T.TorusGeometry(1, 0.063, 8, 64);
const ironRim = new T.CylinderGeometry(1, 1, 1, 64, 1, true);
const woodRim = new T.CylinderGeometry(1, 1, 1, 48, 1, true);
// 輪輞分段，箍鐵環繞外緣；輪轂的軸孔朝向局部 +Z。
export function wheel(b, x, y, z, r, yaw, count = 14) {
  const P = (u, v, d = 0) => [x + u * cos(yaw) + d * sin(yaw), y + v, z - u * sin(yaw) + d * cos(yaw)];
  const shaft = (g, m, c, rad, thick, d = 0) =>
    b.add(g, m, c, ...P(0, 0, d), rad * r, thick * r, rad * r, yaw, pi / 2);
  shaft(ironRim, metal, iron, 1.018, 0.193);
  shaft(woodRim, chestnut, oak, 0.902, 0.186);
  shaft(round, chestnut, 0xb77443, 0.226, 0.332);
  shaft(round, chestnut, 0xd2995b, 0.161, 0.462);
  for (const s of [-1, 1]) {
    b.add(hoop, chestnut, oak, ...P(0, 0, s * 0.072 * r), 0.96 * r, 0.96 * r, 0.73 * r, yaw);
    shaft(round, metal, 0x483323, 0.188, 0.043, s * 0.182);
    shaft(round, bronze, 0x8f5429, 0.156, 0.036, s * 0.234);
    shaft(round, matte, 0x1d110d, 0.084, 0.017, s * 0.255);
  }
  for (let j = 0; j < count; j++) {
    const a = (tau * j) / count,
      f = (u, d = 0) => P(r * u * cos(a), r * u * sin(a), d * r);
    b.beam(chestnut, j % 2 ? oak : pale, f(0.15), f(0.953), 0.074 * r, 0.088 * r);
    b.add(ball, bronze, brass, ...f(0.965, 0.119), 0.018 * r, 0.018 * r, 0.018 * r);
    b.add(ball, metal, 0x694628, ...f(0.187, 0.172), 0.021 * r, 0.021 * r, 0.021 * r);
  }
}
// 木架以相同榫接語彙分別承載車輪和水門絞盤。
export function timberRoof(b, x, z, w, d, h, steep = 0.34) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const X = x + w * i * 0.5,
        Z = z + d * j * 0.5;
      b.b(chestnut, 0x92502d, X, h * 0.5, Z, 0.258, h, 0.258);
      b.b(limestone, 0xc9ac86, X, 0.207, Z, 0.386, 0.414, 0.39);
      for (const y of [0.46, h - 0.44, h - 0.27]) b.b(metal, iron, X, y, Z, 0.286, 0.075, 0.29);
      b.beam(chestnut, oak, [X, h - 0.87, Z], [X - i * 0.88, h - 0.1, Z], 0.154);
      b.beam(chestnut, 0x754021, [X, h - 0.87, Z], [X, h - 0.1, Z - j * 0.85], 0.143);
      for (const y of [h - 0.78, h - 0.32, h - 0.14])
        b.add(ball, bronze, brass, X, y, Z + j * 0.136, 0.045, 0.045, 0.034);
    }
  for (const s of [-1, 1]) {
    b.b(chestnut, 0x814524, x, h, z + d * s * 0.5, w + 0.65, 0.26, 0.256);
    b.b(chestnut, ebony, x + s * w * 0.5, h, z, 0.248, 0.26, d + 0.42);
    const rise = (w / 2 + 0.48) * steep;
    b.b(
      tile,
      s > 0 ? 0xb95a29 : 0xc8743b,
      x + s * (w / 4 + 0.24),
      h + 0.19 + rise * 0.5,
      z,
      (w / 2 + 0.56) * Math.sqrt(1 + steep * steep),
      0.127,
      d + 0.94,
      0,
      0,
      -s * Math.atan(steep),
    );
    for (let j = 0; j <= 14; j++) {
      const u = z + (d + 0.78) * (j / 14 - 0.5);
      b.beam(chestnut, oak, [x, h + 0.27 + rise, u], [x + s * (w / 2 + 0.5), h + 0.117, u], 0.133);
    }
    b.b(chestnut, 0x834b25, x + s * (w / 2 + 0.46), h + 0.092, z, 0.145, 0.22, d + 1.06);
    for (let k = -4; k <= 4; k++)
      b.add(
        ball,
        metal,
        0xc18a49,
        x + s * (w / 2 + 0.54),
        h + 0.08,
        z + k * d * 0.12,
        0.027,
        0.027,
        0.027,
      );
  }
  b.add(round, wood, 0x9f5832, x, h + 0.32 + (w / 2 + 0.48) * steep, z, 0.119, d + 1, 0.119, 0, pi / 2);
}
function wagon(root) {
  const g = group(root, -0.973, 1.383, 0.02, -8.14),
    b = new Batch();
  for (const s of [-1, 1]) {
    wheel(b, s * 0.78, 0.757, 0, 0.683, (s * pi) / 2, 12);
    b.b(chestnut, oak, s * 0.617, 0.727, 1.17, 0.092, 0.13, 4.18, 0, 0.205);
    b.b(chestnut, 0x834728, s * 0.6, 0.98, 0, 0.133, 0.16, 2.31);
    for (let j = 0; j < 3; j++) {
      b.b(chestnut, j % 2 ? pale : oak, s * 0.61, 1.185 + j * 0.173, 0, 0.09, 0.154, 2.21);
      b.b(chestnut, j % 2 ? oak : pale, 0, 1.18 + j * 0.173, s * 1.06, 1.21, 0.154, 0.077);
      b.b(metal, iron, s * 0.666, 1.35, j - 1, 0.04, 0.628, 0.095);
      for (let h of [1.16, 1.53]) b.add(ball, bronze, brass, s * 0.691, h, j - 1, 0.022, 0.022, 0.022);
    }
  }
  for (let i = 0; i < 8; i++) b.b(chestnut, 0xb57e46, (i - 3.5) * 0.148, 1.05, 0, 0.14, 0.085, 2.1);
  for (let s of [-1, 1]) {
    b.b(chestnut, ebony, s * 0.61, 0.198, 2.86, 0.101, 0.27, 0.097, 0, 0.04);
    b.b(metal, iron, s * 0.61, 0.313, 2.86, 0.145, 0.126, 0.153);
    b.b(metal, iron, s * 0.621, 1.38, 1.04, 0.143, 0.61, 0.153);
    b.b(metal, iron, s * 0.621, 1.622, 0, 0.147, 0.056, 2.234);
  }
  b.b(chestnut, oak, 0, 0.382, 2.73, 1.33, 0.09, 0.105);
  b.b(metal, iron, 0, 0.753, 0, 1.83, 0.104, 0.115);
  b.finish(g);
  shade(g, 0, 0.112, 0, 2.69, 3.9, 0.79);
}
export function wheelCourt(scene) {
  const frame = group(scene, -step * 2),
    root = group(frame, 0, 0, 0, -gate + 32);
  const b = new Batch(),
    rand = random(9891);
  curvedLane(root, b);
  // 弧形街廓隨街心線左折；檐高和店面進深分開控制。
  for (const [k, [x, z, yaw, width, height]] of [
    [-10.53, -1.7, 1.55, 10.7, 9.36],
    [-10.68, -11.63, 1.578, 9.46, 8.93],
    [-12.38, -20.49, 1.187, 10.25, 10.53],
    [-19.01, -26.82, 0.696, 9.77, 8.43],
    [-27.66, -29.86, 0.069, 10.16, 9.82],
    [-37.76, -30.29, 0.025, 10.31, 8.3],
  ].entries()) {
    const front = group(root, yaw, x, 0, z);
    const shops = new Batch();
    hall(shops, 0, 0, width, height, [4, 6, 3, 7, 5, 8][k], true);
    framing(shops, width, height, k);
    for (const side of [-1, 1]) tub(shops, side * 3.18, 1.44, 0.93, side < 0 ? 0xffe7a6 : 0xae8aff);
    front.scale.y = 0.862;
    shops.finish(front);
  }
  timberRoof(b, 4.86, -4.53, 4.62, 4.42, 3.71);
  lamp(b, 3.99, 3.57, -4.2, 0.86);
  // 工作檯與立起的樣輪
  for (const side of [-1, 1]) {
    for (const z of [-3.52, -4.8])
      b.b(chestnut, 0x77402b, 3.88 + 1.21 * side, 0.365, z, 0.157, 0.64, 0.167);
    b.b(chestnut, 0x9f6838, 3.88 + 1.21 * side, 0.348, -4.16, 0.12, 0.134, 1.49);
  }
  for (let j = 0; j < 8; j++)
    b.b(chestnut, j % 2 ? 0xbe7941 : 0xa56436, 3.88, 0.734, -3.43 - j * 0.21, 2.97, 0.124, 0.199);
  wheel(b, 3.275, 1.659, -4.37, 0.846, -0.21, 16);
  for (let i = 0; i < 4; i++) wheel(b, 4.84, 0.953, -5.16 - 0.295 * i, 0.863, -0.33);
  for (let i = 0; i < 5; i++) {
    let x = 2.418 + (i % 3) * 0.226,
      y = 0.929 + Math.floor(i / 3) * 0.229;
    b.add(round, chestnut, oak, x, y, -4.29, 0.123, 0.52, 0.123, -0.64, pi / 2);
    b.add(round, metal, iron, x - 0.138, y, -4.104, 0.124, 0.041, 0.15, -0.64, pi / 2);
    b.add(round, matte, 0x2b1711, x - 0.162, y, -4.076, 0.056, 0.038, 0.056, -0.64, pi / 2);
  }
  for (let i = 0; i < 740; i++) {
    let u = rand(),
      x = 1.96 + rand() * 2.87,
      z = -2.2 - rand() * 3.61;
    const shelf = x > 2.43 && z > -4.86 && z < -3.34;
    b.b(
      wood,
      i % 4 ? pale : 0xffdd9e,
      x,
      shelf ? 0.807 : 0.105,
      z,
      0.016 + 0.028 * u,
      0.012,
      0.039 + rand() * 0.137,
      rand() * pi,
      0.35 * rand(),
    );
  }
  for (let column = 0; column < 3; column++) {
    const x = 4.15 + column * 1.69;
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 5 - j; k++) {
        const u = x + (k + j * 0.5 - 2) * 0.307,
          y = 0.247 + j * 0.277,
          z = -10.56 + 0.16 * rand();
        b.add(round, chestnut, 0x98542c, u, y, z, 0.152, 3.65, 0.152, 0, pi / 2);
        b.add(round, wood, pale, u, y, z + 1.834, 0.136, 0.028, 0.136, 0, pi / 2);
      }
    for (let d of [-11.9, -9.31])
      for (const s of [-1, 1])
        b.beam(metal, iron, [x + s * 0.83, 0.09, d], [x + s * 0.304, 1.18, d], 0.061);
  }
  // 作坊前架、榫肩、鉚接角鐵和輪箍存架。
  for (const [x, z] of [
    [1.785, -4.83],
    [5.41, -4.83],
  ]) {
    b.b(chestnut, 0x703c21, x, 2.02, z, 0.316, 3.89, 0.325);
    b.b(limestone, 0xd6b281, x, 0.31, z, 0.412, 0.47, 0.435);
    for (const y of [0.64, 3.02, 3.755]) {
      b.b(metal, iron, x, y, z, 0.349, 0.155, 0.368);
      for (const u of [-1, 1]) b.add(ball, bronze, brass, x + u * 0.098, y, z + 0.19, 0.03, 0.03, 0.028);
    }
    for (let y of [1.94, 2.196, 2.502, 2.763]) {
      b.add(ball, metal, 0x674226, x - 0.047, y, z + 0.169, 0.027, 0.027, 0.021);
      b.add(ball, bronze, brass, x - 0.047, y, z + 0.185, 0.016, 0.016, 0.011);
    }
    b.b(metal, 0x49322a, x, 3.555, z + 0.18, 0.136, 1.138, 0.053);
    for (let j = 0; j < 6; j++)
      b.add(ball, bronze, brass, x, 3.107 + j * 0.17, z + 0.214, 0.029, 0.029, 0.022);
    b.beam(chestnut, 0x985836, [x, 2.87, z], [x + 0.995, 3.881, z], 0.176, 0.21);
    b.beam(chestnut, oak, [x, 2.96, z], [x, 3.83, z + 1.14], 0.166);
    b.b(chestnut, ebony, x, 3.88, z, 0.22, 0.25, 5.48);
  }
  b.b(chestnut, 0x93532d, 3.83, 3.91, -4.83, 4.52, 0.241, 0.308);
  b.b(chestnut, 0x65371e, 4.99, 2.787, -5.024, 2.1, 0.125, 0.16);
  for (let k = 0; k < 7; k++) {
    let x = 4.14 + k * 0.188;
    b.add(ironRim, metal, k % 2 ? iron : 0x6f4731, x, 2.114, -5.024, 0.702, 0.123, 0.707, 0, 0, pi / 2);
    for (let i = 0; i < 18; i++) {
      let a = (tau * i) / 18;
      b.add(
        ball,
        bronze,
        0xdca55a,
        x,
        2.114 + 0.703 * cos(a),
        -5.024 + 0.703 * sin(a),
        0.015,
        0.015,
        0.015,
      );
    }
  }
  for (let i = 0; i < 16; i++) {
    let x = 2.43 + (i % 4) * 0.097,
      y = 0.853 + Math.floor(i / 4) * 0.081;
    b.b(chestnut, i % 2 ? 0xd69455 : pale, x, y, -3.752, 0.089, 0.081, 0.688 + rand() * 0.42, -0.119);
    b.add(round, wood, 0xffcc88, x - 0.051, y, -3.347, 0.033, 0.159, 0.029, -0.119, pi / 2);
  }
  const curl = new T.TorusGeometry(1, 0.13, 4, 10, 1.69 * pi);
  for (let i = 0; i < 162; i++) {
    let d = rand() * 0.046 + 0.014,
      above = i < 72;
    b.add(
      curl,
      wood,
      i % 2 ? 0xffd595 : 0xffbb6b,
      2.21 + rand() * 2.28,
      above ? 0.817 + d : 0.113 + d,
      above ? -3.41 - rand() * 0.19 : -3.24 + rand() * 0.65,
      d,
      d,
      d * 2.66,
      rand() * pi,
      rand(),
      rand() * pi,
    );
  }
  wagon(root);
  for (let j = 0; j < 11; j++) {
    const z = -32.71 - j * 1.42;
    b.b(pavement, 0xd8b994, 0.17 * j, 0.127 + j * 0.329, z, 4.27, 0.365, 1.58, 0, 0.149);
    for (const s of [-1, 1])
      b.b(limestone, 0x92784f, 0.17 * j + s * 2.2, 0.324 + j * 0.33, z, 0.36, 0.48, 1.62);
  }
  for (let s of [-1, 1])
    for (const z of [-4.83, -3.46]) {
      b.b(metal, iron, 3.88 + 1.21 * s, 0.617, z, 0.183, 0.085, 0.191);
    }
  for (let i = 0; i < 7; i++) {
    const y = 0.195 + i * 0.209;
    b.b(chestnut, i % 2 ? oak : pale, 5.49, y, -14.08, 5, 0.194, 1.28, 0.073 * sin(i));
  }
  for (const t of [-1, 1]) b.b(chestnut, ebony, 5.49 + t * 1.26, 0.83, -13.37, 0.14, 1.62, 0.16);
  // 低矮內牆和木紋門與既有木區同軸
  for (const s of [-1, 1]) {
    b.b(limestone, 0xe9c99e, s * 36, 2.84, -32, 66, 5.68, 2.41);
    b.b(limestone, 0xe6bd8b, s * 36, 5.77, -32, 66, 0.32, 2.66);
    for (let j = 0; j < 9; j++) {
      const u = (3.14 + j * 4.48) * s;
      b.b(limestone, 0xe9cfa3, u, 3.11, -31.34, 1.038, 6.22, 2.31);
      for (const y of [0.65, 5.86, 6.31]) b.b(limestone, 0xfae4ba, u, y, -31.31, 1.37, 0.29, 2.62);
      b.add(ball, limestone, 0xf2c492, u, 6.86, -31.3, 0.389, 0.49, 0.389);
      if (j % 2) cascade(b, u, 5.89, -30.06, 2.73, 2.49, 6, 0xffeee1);
    }
    const door = group(root, -s * 1.175, s * 2.68, 0.06, -30.57),
      leaf = new Batch();
    for (let j = 0; j < 10; j++)
      leaf.b(chestnut, j % 2 ? oak : 0x905127, -s * (j + 0.5) * 0.247, 2.6, 0, 0.24, 5.12, 0.19);
    for (const y of [0.47, 2.48, 4.77]) leaf.b(metal, iron, -s * 1.22, y, 0.13, 2.53, 0.235, 0.093);
    for (let j = 0; j < 10; j++) {
      const x = -s * (j + 0.5) * 0.247;
      for (let y of [0.47, 2.48, 4.77]) leaf.add(ball, bronze, brass, x, y, 0.198, 0.044, 0.044, 0.033);
      leaf.add(post, bronze, 0x885222, x, 5.296, 0, 0.045, 0.317, 0.045);
    }
    leaf.finish(door);
    for (let y of [0.73, 1.15, 5.65, 6.51]) {
      b.b(limestone, 0xe1be92, s * 3.15, y, -31.16, 1.59, 0.174, 2.67);
      b.b(limestone, 0xffe4c1, s * 3.15, y + 0.13, -31.16, 1.356, 0.117, 2.53);
    }
    for (let i = 0; i < 7; i++)
      cascade(
        b,
        s * (4.53 + i * 1.27),
        5.863,
        -30.513,
        1.54,
        1.14 + rand() * 2.15,
        4,
        i % 2 ? 0xda94db : 0xffeed8,
      );
    emblem(root, 2, s * 3.15, 5.05, -30.12, 0.463, false, true);
    for (let i = 0; i < 5; i++) crown(b, s * (7 + 8 * i), -39 - rand() * 12, 17 + rand() * 9);
    for (let j = 0; j < 7; j++) {
      const u = 2 + j * 0.154 + rand() * 1.1;
      const d = j * 1.11;
      cascade(b, s * u, 0.54 + d * 0.235, -32.16 - d, 1.3, 0.47, 6, j % 2 ? 0xfed1aa : 0xd9a5fb);
      if (j % 4 === 0) crown(b, s * (u + 1), -33 - d, 5 + rand() * 3);
    }
  }
  for (let i = 0; i < 7; i++) crown(b, (i - 3) * 6, -55 - rand() * 16, 11 + rand() * 7);
  crown(b, 7.86, -18.4, 19.31);
  crown(b, 3.84, -14.84, 14.35);
  crown(b, 8.56, 1.41, 16.59);
  crown(b, 13.25, -28.69, 20.48);
  // 街上方可見的天穹桁架
  for (const z of [-46, -93]) {
    for (const y of [25, 27.3]) b.b(metal, iron, 0, y, z, 172, 0.48, 1.62);
    for (let j = -26; j < 26; j++) {
      b.beam(metal, 0x695745, [j * 3, 25, z], [j * 3 + 3, 27.3, z], 0.23);
      b.b(metal, iron, j * 3, 26, z, 0.31, 2.3, 0.66);
    }
  }
  b.finish(root);
  shade(root, 0, 0.103, -4, 12, 9, 0.23);
  shade(root, 3.55, 0.108, -3.58, 4, 4.21, 0.79);
  return frame;
}
