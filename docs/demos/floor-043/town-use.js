import {
  T,
  pi,
  sin,
  cos,
  post,
  round,
  ball,
  ring,
  leaf,
  iron,
  wood,
  metal,
  stone,
  lit,
  matte,
  random,
} from './kit.js';
import { bronze, brass, limestone } from './artisan.js';
import { green, spray } from './grove.js';
// 同一條巷子的工作側與住家側採用不同佈置，物件不進入中間通道。
export function furnish(b, q, x, z, rear) {
  const R = random(q.seed),
    c = q.wood,
    g = q.gear,
    clay = 0xb16b43;
  function rack() {
    for (let s of [-1, 1]) b.b(wood, c, x + 1.76 * s, 1.62, z, 0.17, 3.24, 0.17);
    b.b(wood, c, x, 3.14, z, 3.92, 0.19, 0.18);
  }
  function barrel(u, v, t, open) {
    b.add(round, wood, 0x895329, u, 0.67 * t, v, 0.63 * t, 1.27 * t, 0.63 * t);
    for (let a of [0.17, 0.84, 1.26])
      b.add(ring, metal, iron, u, a * t, v, 0.635 * t, 0.635 * t, 0.55 * t, 0, pi / 2);
    b.add(round, matte, open ? 0x3c6565 : 0x593d24, u, t * 1.32, v, 0.58 * t, 0.052, 0.58 * t);
  }
  function box(u, y, v) {
    b.b(wood, 0xb28253, u, y, v, 1.27, 1.03, 1.12);
    for (let s of [-1, 1]) {
      b.b(wood, c, u + s * 0.55, y, v + 0.59, 0.11, 1.08, 0.091);
      b.b(wood, c, u, y + s * 0.446, v + 0.59, 1.22, 0.14, 0.08);
    }
    b.b(wood, c, u, y, v + 0.61, 1.33, 0.111, 0.08, 0, 0, 0.63);
  }
  function table() {
    b.b(wood, 0x925838, x, 1.08, z, 3.94, 0.19, 1.29);
    for (let a of [-1, 1])
      for (let t of [-1, 1]) b.b(wood, c, x + a * 1.69, 0.56, z + t * 0.47, 0.184, 1.12, 0.174);
  }
  switch (g) {
    case 'laundry':
    case 'net':
    case 'cloth':
      rack();
      for (let j = 0; j < 5; j++) {
        const u = x + (j - 2) * 0.68,
          h = 1.09 + R() * 1.1;
        if (g === 'net') {
          for (let n = 0; n < 14; n++)
            b.b(wood, 0x9d7647, u + n * 0.046 - 0.32, 2.18, z, 0.016, 1.9, 0.014, 0, 0, 0.07);
          for (let n = 0; n < 12; n++) b.b(wood, 0xc6a369, u, 1.36 + n * 0.15, z, 0.72, 0.015, 0.018);
          b.add(ring, wood, 0x9b683f, u, 0.72, z, 0.411, 0.45, 0.55);
        } else {
          const color =
            g === 'laundry'
              ? [0xe7d5be, 0x889b94, 0xdecbb2][j % 3]
              : [0x245a6f, 0x9e533c, 0xb67f36, 0x6d454e, 0x37736c][j];
          for (let t = 0; t < 6; t++)
            b.b(
              matte,
              color,
              u + (t - 2.5) * 0.1,
              3.11 - h * 0.5,
              z + 0.051 * sin(t * 2 + j),
              0.117,
              h + 0.047 * cos(t),
              0.061,
              0.13 * sin(j),
              -0.061 * j,
            );
        }
      }
      if (g !== 'net') barrel(x - 1.37, z + 0.55, 0.76, true);
      break;
    case 'wood':
    case 'wheel':
      for (let l = 0; l < 4; l++)
        for (let j = 0; j < 4 - l; j++) {
          const y = 0.28 + 0.38 * l,
            v = z - 0.73 + 0.47 * j + 0.19 * l;
          b.add(post, wood, 0x6b4226, x, y, v, 0.24, 3.68, 0.24, 0, 0, pi / 2);
          for (const s of [-1, 1])
            b.add(post, matte, 0xcaa163, x + s * 1.853, y, v, 0.203, 0.033, 0.203, 0, 0, pi / 2);
        }
      if (g === 'wheel') {
        for (let j = 0; j < 2; j++) {
          const u = x + (j ? 1 : -1) * 0.91;
          b.add(ring, wood, 0xa7672c, u, 1, z + 0.83, 0.95, 0.95, 2.2);
          b.add(post, metal, iron, u, 1, z + 0.83, 0.19, 0.43, 0.19, 0, pi / 2);
          for (let k = 0; k < 7; k++)
            b.b(wood, 0x94572b, u, 1, z + 0.83, 0.083, 1.89, 0.089, 0, 0, (k * pi) / 7);
        }
      }
      break;
    case 'well':
      b.add(round, limestone, 0xb9a078, x, 0.57, z, 1.14, 1.14, 1.14);
      b.add(round, matte, 0x2a4546, x, 1.17, z, 0.96, 0.051, 0.96);
      b.add(ring, stone, 0xd4ba95, x, 1.19, z, 1.08, 1.08, 1.57, 0, pi / 2);
      rack();
      b.add(round, wood, 0x70391d, x, 2.45, z, 0.25, 3.61, 0.25, 0, 0, pi / 2);
      b.add(post, wood, 0xc5a46b, x, 1.77, z + 0.24, 0.036, 1.25, 0.036);
      break;
    case 'forge':
    case 'oven':
      b.b(limestone, 0x9c654a, x, 0.71, z, 2.65, 1.44, 1.58);
      b.add(ball, stone, 0xa05a36, x, 1.46, z, 1.38, 1.07, 0.82);
      b.add(round, matte, 0x281816, x, 1.24, z + 0.81, 0.612, 0.082, 0.612, 0, pi / 2);
      b.add(round, lit, 0xff9446, x, 1.055, z + 0.869, 0.38, 0.041, 0.21, 0, pi / 2);
      b.add(post, metal, iron, x, 2.89, z, 0.26, 1.17, 0.26);
      if (g === 'forge')
        for (let j = 0; j < 5; j++)
          b.add(post, metal, iron, x + 1.49 + 0.12 * j, 1.08, z, 0.058, 2.33, 0.058, 0, -0.25);
      break;
    case 'clock':
    case 'balance':
      rack();
      table();
      if (g === 'clock') {
        b.add(round, bronze, brass, x, 2.29, z, 0.85, 0.26, 0.85, 0, pi / 2);
        b.add(round, matte, 0x272c31, x, 2.29, z + 0.15, 0.75, 0.12, 0.75, 0, pi / 2);
        for (let j = 0; j < 12; j++)
          b.b(
            bronze,
            brass,
            x + 0.61 * sin((j * pi) / 6),
            2.29 + 0.61 * cos((j * pi) / 6),
            z + 0.23,
            0.052,
            0.12,
            0.06,
            0,
            0,
            (-j * pi) / 6,
          );
        for (let a of [-1.06, 0.48])
          b.b(
            metal,
            brass,
            x + 0.26 * sin(a),
            2.29 + 0.26 * cos(a),
            z + 0.28,
            0.056,
            0.56,
            0.04,
            0,
            0,
            -a,
          );
      } else {
        b.add(post, bronze, brass, x, 2.11, z, 0.068, 1.89, 0.068);
        b.b(bronze, brass, x, 2.68, z, 2.94, 0.071, 0.082);
        for (const s of [-1, 1]) {
          b.add(ball, bronze, brass, x + s * 1.25, 1.69, z, 0.53, 0.116, 0.55);
          for (const d of [-1, 1])
            b.beam(metal, iron, [x + s * 1.25, 2.7, z], [x + s * 1.25 + d * 0.48, 1.7, z], 0.027);
        }
      }
      break;
    case 'fruit':
      table();
      for (let j = -1; j <= 1; j++) {
        const u = x + 1.25 * j;
        b.b(wood, 0xbb8b4e, u, 1.226, z, 1.18, 0.104, 1.12);
        for (const s of [-1, 1]) {
          b.b(wood, c, u, 1.4, z + s * 0.526, 1.18, 0.25, 0.071);
          b.b(wood, c, u + s * 0.558, 1.4, z, 0.062, 0.25, 1.04);
        }
        for (let t = -1; t <= 1; t++)
          for (let k = -1; k <= 1; k++) {
            const a = u + t * 0.343,
              r = z + k * 0.308;
            b.add(ball, matte, [0xaacc55, 0xcf4122, 0xffac31][j + 1], a, 1.431, r, 0.153, 0.161, 0.15);
            b.add(post, wood, c, a, 1.597, r, 0.013, 0.07, 0.014, 0, 0, R() * 0.55);
          }
      }
      break;
    case 'garden':
    case 'balcony':
      table();
      for (let j = 0; j < 8; j++) {
        const u = x - 1.61 + j * 0.46;
        b.add(post, matte, clay, u, 1.32, z, 0.21, 0.4, 0.21);
        for (let k = 0; k < 7; k++) {
          const v = z + 0.15 * sin(k),
            y = 1.56 + R() * 0.21;
          b.add(spray, green, 0xa4c859, u, y, v, 0.68, 0.85, 0.57, k, 0.32);
          b.add(leaf, matte, 0xee9e9d, u + R() * 0.15, y + 0.14, v, 0.127, 0.15, 0.118);
        }
      }
      break;
    case 'lantern':
      rack();
      for (let j = 0; j < 6; j++) {
        const u = x - 1.5 + j * 0.6,
          h = 2.52 - R() * 0.49;
        b.add(post, metal, iron, u, 2.8, z, 0.027, 0.75, 0.027);
        b.add(ball, lit, j % 2 ? 0xffad59 : 0xffe6a9, u, h, z, 0.259, 0.435, 0.259);
        for (const s of [-1, 1]) b.add(post, bronze, brass, u, h + s * 0.39, z, 0.178, 0.094, 0.178);
      }
      break;
    case 'vat':
      for (let j = 0; j < 3; j++) barrel(x + (j - 1) * 1.42, z, 0.83 + R() * 0.39, true);
      break;
    case 'stone':
      for (let j = 0; j < 12; j++)
        b.b(
          limestone,
          j % 3 ? 0xc3a881 : 0xa98961,
          x + ((j % 3) - 1) * 1.23,
          0.25 + Math.floor(j / 3) * 0.47,
          z,
          1.2,
          0.43,
          0.94,
          R() * 0.19,
        );
      break;
    case 'bench':
      table();
      rack();
      for (let j = 0; j < 8; j++) {
        b.b(wood, 0xa97e49, x + (j - 4) * 0.37, 1.26, z, 0.29, 0.17, 0.62);
        b.b(metal, iron, x + (j - 4) * 0.38, 2.81, z, 0.075, 0.7, 0.07);
      }
      break;
    default:
      box(x - 1, 0.56, z);
      box(x + 0.45, 0.56, z);
      box(x - 0.51, 1.62, z);
      barrel(x + 1.83, z, 0.8, false);
  }
  if (rear) {
    b.b(wood, c, x, 4.37, z - 0.28, 4.82, 0.16, 2.16, 0, 0.17);
    for (const s of [-1, 1])
      b.beam(wood, c, [x + s * 2, 3.12, z - 1.22], [x + s * 2, 4.26, z + 0.57], 0.154);
  }
}
