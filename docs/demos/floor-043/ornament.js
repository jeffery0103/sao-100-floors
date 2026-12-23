import { T, pi, tau, sin, cos, random, round, post, ball, metal, ring } from './kit.js';
import { bronze, brass, azur, limestone } from './artisan.js';
// 依照銅盤和鋪地的葉瓣輪廓塑形，葉脈高起，葉尖向兩側收窄。
const frond = new T.PlaneGeometry(1, 1, 6, 12);
for (let i = 0; i < frond.attributes.position.count; i++) {
  const u = frond.attributes.uv.getX(i) * 2 - 1,
    v = frond.attributes.uv.getY(i);
  const span = Math.pow(Math.max(0, sin(v * pi)), 0.68);
  frond.attributes.position.setXYZ(
    i,
    0.5 * u * span * (0.87 + 0.13 * cos(6 * pi * v)) + 0.16 * v * v,
    v - 0.5,
    (0.061 + 0.19 * (1 - Math.abs(u))) * span,
  );
}
frond.computeVertexNormals();
const curl = new T.TubeGeometry(
  new T.CatmullRomCurve3(
    Array.from({ length: 24 }, (_, i) => {
      const a = i * 0.26,
        r = 0.47 * (1 - i * 0.034);
      return new T.Vector3(r * cos(a), r * sin(a), 0.037 * sin(a * 0.5));
    }),
  ),
  24,
  0.043,
  5,
  false,
);
export function blossom(b, x, y, z, r, rot, metallic = true) {
  const mat = metallic ? bronze : limestone;
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * tau) / 6;
    b.add(
      frond,
      mat,
      metallic ? 0xd3a35e : 0xf0cc9a,
      x - r * 0.47 * sin(a),
      y + r * 0.47 * cos(a),
      z,
      r * 0.56,
      r * 0.94,
      r * 0.54,
      0,
      0,
      a,
    );
  }
  b.add(ball, mat, metallic ? 0xf9bd65 : 0xefdeb9, x, y, z + 0.019 * r, r * 0.23, r * 0.23, r * 0.19);
}
export function chasing(b) {
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const t = (j + 0.5) / 8,
        y = 0.86 + 1.66 * t;
      const x = s * (1.71 + 0.049 * sin(pi * t));
      b.add(
        frond,
        bronze,
        j % 2 ? 0xd7a65b : 0xab7538,
        x,
        y,
        0.184,
        0.119,
        0.221,
        0.19,
        0,
        0,
        s * (j % 2 ? 0.51 : -0.51),
      );
    }
    for (let j = 0; j < 15; j++) {
      const a = ((j + 0.5) * pi) / 30;
      const x = s * (1.688 * cos(a)),
        y = 2.535 + 1.87 * sin(a);
      b.add(frond, azur, 0x79bba8, x, y, 0.184, 0.123, 0.231, 0.143, 0, 0, a * s);
      b.add(ball, bronze, brass, x, y, 0.209, 0.026, 0.028, 0.025);
    }
    for (let k = 0; k < 4; k++) {
      const y = 0.87 + k * 0.48;
      b.add(round, bronze, 0xb58b4b, 1.707 * s, y, 0, 0.192, 0.053, 0.205);
    }
    blossom(b, 1.73 * s, 2.48, 0.202, 0.119, 0.22);
    b.add(curl, bronze, brass, 1.563 * s, 3.721, 0.19, 0.345, 0.32, 0.38, 0, 0, s * 1.23);
  }
}
export function lintel(b, x, y, z, w) {
  const end = w * 0.5;
  for (let i = 0; i < 9; i++) {
    const u = x + end * (i - 4) * 0.22;
    b.add(curl, bronze, 0xad8244, u, y, z, w * 0.092, 0.27, 0.29, 0, 0, i % 2 ? pi : 0);
  }
  for (const s of [-1, 1]) blossom(b, x + s * (end - 0.064), y, z + 0.017, 0.157, 0.14);
}
export function gateRelief(b, s, forge) {
  for (let j = 1; j < 8; j++) {
    const y = j * 5 + 0.21;
    for (let k = 1; k <= 3; k++) {
      const x = s * k * 4;
      if (y > 27 + Math.sqrt(16 * 16 - x * x)) continue;
      b.b(forge, 0x563621, x, y, 58.968, 0.862, 0.862, 0.119, 0, 0, pi / 4);
      b.add(ring, bronze, 0x986934, x, y, 59.04, 0.364, 0.364, 0.73);
      blossom(b, x, y, 59.067, 0.355, j * 0.51);
    }
  }
  for (let j = 0; j < 9; j++) {
    const y = 2.57 + 4.69 * j;
    b.add(curl, bronze, 0xb37f40, s * 0.424, y, 59.334, 0.605, 0.734, 0.49, 0, 0, s * 1.3);
  }
}
// 半橢圓碼頭順切線逐塊砌石，潮線以下外擴，避開正面石階。
export function batter(b, mat) {
  const rand = random(407);
  const block = new T.BoxGeometry(1, 1, 1, 4, 6, 3);
  const p = block.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j);
    const cut = Math.pow(Math.abs(2 * x), 6) * 0.043 + Math.pow(Math.abs(y * 2), 7) * 0.049;
    p.setZ(j, z - cut + 0.029 * sin(x * 22 + y * 5) + 0.025 * sin(y * 24 - x * 11));
  }
  block.computeVertexNormals();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 46; i++) {
      const a = 0.296 + (i + 0.5) * 0.0278;
      const r = Math.atan2(22 * sin(a), 38.4 * cos(a));
      const w = 0.0278 * Math.hypot(38.4 * cos(a), 22 * sin(a));
      const x = 38.4 * sin(a),
        z = 60 + 22 * cos(a);
      b.add(
        block,
        mat,
        [0xc59863, 0xbc9463, 0xad8765, 0xdab58b][Math.floor(rand() * 4)],
        s * x,
        -2.204 + 0.042 * rand(),
        z,
        w + 0.024,
        4.38,
        1.89 + 0.17 * rand(),
        s * r,
        0.178 + 0.034 * rand(),
      );
      if (rand() > 0.58) continue;
      const center = -2.21 - rand() * 0.84;
      for (let k = 0; k < 6 + rand() * 11; k++) {
        const dx = (rand() - 0.5) * w,
          dy = center - 0.57 * rand();
        const u = 1.04 - (dy + 2.2) * 0.18;
        const size = 0.021 + 0.105 * rand();
        b.add(
          post,
          limestone,
          k % 3 ? 0xa69a73 : 0x656126,
          s * (x + u * sin(r) + dx * cos(r)),
          dy,
          z + u * cos(r) - dx * sin(r),
          size,
          0.115,
          size,
          s * r,
          pi / 2,
        );
      }
    }
  }
}
