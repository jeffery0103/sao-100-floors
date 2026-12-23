import { thinLeaf } from './grove.js';
import {
  T,
  random,
  pi,
  tau,
  cos,
  sin,
  canvas,
  post,
  round,
  metal,
  wood,
  matte,
  ring,
  ball,
} from './kit.js';
import { brass, bronze, limestone, ebony } from './artisan.js';
const rand = random(7815),
  sprig = new T.PlaneGeometry(1, 1, 3, 3);
const pos = sprig.attributes.position;
for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.35 * pos.getX(i) ** 2 - 0.45 * pos.getY(i) ** 2);
sprig.computeVertexNormals();
function leafSpray(c, n) {
  c.translate(n / 2, n * 0.93);
  for (let i = 0; i < 25; i++) {
    const x = (rand() - 0.5) * n * 0.77,
      y = -rand() * n * 0.76;
    c.lineWidth = 1.6;
    c.strokeStyle = '#78613a';
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(0, y * 0.66, x, y);
    c.stroke();
    c.save();
    c.translate(x, y);
    c.rotate(rand() * 5);
    c.scale(0.75 + rand() * 0.6, 0.6 + rand() * 0.6);
    const path = new Path2D(
      'M0 4 Q-18 10 -23 -14 L-13 -13 L-16 -31 L-6 -27 L0 -51 L9 -27 L19 -32 L15 -13 L23 -16 Q15 7 0 4',
    );
    const g = c.createLinearGradient(-22, 0, 22, 0);
    g.addColorStop(0, '#736c48');
    g.addColorStop(0.55, '#fbf4d9');
    g.addColorStop(1, '#aea478');
    c.fillStyle = g;
    c.fill(path);
    c.strokeStyle = '#ffe8adab';
    c.lineWidth = 1;
    for (let j = 0; j < 4; j++)
      for (let k of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 1 - j * 9);
        c.lineTo(k * (17 - j * 4), -9 - j * 9);
        c.stroke();
      }
    c.fillRect(-0.65, -43, 1.3, 49);
    c.restore();
  }
}
function blooms(c, n) {
  for (let j = 0; j < 17; j++) {
    c.save();
    const a = j * 2.4,
      d = 185 * Math.sqrt(j / 17);
    c.translate(n * 0.5 + sin(a) * d, n * 0.5 + cos(a) * d);
    c.rotate(a);
    const k = 0.67 + rand() * 0.63;
    c.scale(k, k);
    for (let i = 0; i < 8; i++) {
      c.rotate(pi / 4);
      const g = c.createLinearGradient(0, -7, 0, -48);
      g.addColorStop(0, '#d05064');
      g.addColorStop(0.6, '#fffaba');
      g.addColorStop(1, '#fffbf6');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, -25, 10, 23, 0.04, 0, tau);
      c.fill();
    }
    c.fillStyle = '#ffb11e';
    c.beginPath();
    c.arc(0, 0, 9, 0, tau);
    c.fill();
    c.restore();
  }
}
const vineMat = new T.MeshLambertMaterial({
  map: canvas(512, leafSpray),
  side: T.DoubleSide,
  alphaTest: 0.29,
  emissive: 0x131804,
});
const blossomMat = new T.MeshLambertMaterial({
  map: canvas(512, blooms),
  side: T.DoubleSide,
  alphaTest: 0.32,
  emissive: 0x21110a,
});
thinLeaf(blossomMat, true);
thinLeaf(vineMat);
const greens = [0x457329, 0x83aa2a, 0x9db730, 0x60862a, 0x739b2e];
export function cascade(b, x, y, z, width, drop, count = 8, tone = 0xff93c3) {
  for (let j = 0; j < count; j++) {
    const a = x + (j / count - 0.5) * width,
      depth = drop * (0.3 + rand() * 0.7),
      n = Math.ceil(depth / 0.22);
    for (let i = 0; i < n; i++) {
      const q = i / n,
        X = a + 0.14 * sin(5 * q + j),
        Y = y - 0.22 * i,
        Z = z + rand() * 0.18;
      const s = (0.62 + rand() * 0.34) * (1 - 0.33 * q);
      b.add(
        sprig,
        vineMat,
        greens[Math.floor(rand() * 5)],
        X,
        Y,
        Z,
        s,
        s,
        0.69,
        rand() - 0.5,
        rand() * 0.51,
        pi + 0.79 * (rand() - 0.5),
      );
      if ((i === 0 || rand() < 0.33) && q < 0.77)
        b.add(
          sprig,
          blossomMat,
          rand() < 0.9 ? tone : 0xffeee1,
          X,
          Y + 0.12,
          Z + 0.19,
          0.55,
          0.55,
          0.35,
          0.41 * rand(),
          0,
          rand() * pi,
        );
    }
  }
}
export function tub(b, x, z, h = 1, theme = 0xfff5e7) {
  const y = 0.09;
  b.add(post, wood, 0x995932, x, y + h * 0.35, z, 0.49 * h, h * 0.7, 0.49 * h);
  for (const k of [0.06, 0.57, 0.71])
    b.add(round, metal, k === 0.57 ? 0x795234 : brass, x, y + k * h, z, 0.5 * h, 0.047 * h, 0.5 * h);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    b.add(
      post,
      wood,
      0x59382a,
      x + cos(a) * h * 0.47,
      y + h * 0.35,
      z + sin(a) * h * 0.47,
      0.021 * h,
      h * 0.73,
      0.021 * h,
    );
    const X = x + h * 0.43 * cos(a),
      Z = z + h * 0.43 * sin(a);
    b.add(
      sprig,
      vineMat,
      greens[i % 5],
      X,
      y + h * 0.88,
      Z,
      h * 0.59,
      h * 0.75,
      h * 0.42,
      a,
      0,
      0.8 * sin(a),
    );
    b.add(
      sprig,
      blossomMat,
      theme,
      X,
      y + h * (1 + rand() * 0.33),
      Z,
      0.45 * h,
      0.5 * h,
      0.41 * h,
      a,
      0.2,
      rand() * pi,
    );
  }
}
export function carpentry(b, x, y, z, w, id) {
  // 錯層窗檐、小陽台與木構斜撐。
  b.b(wood, 0x71391c, x, y - 1.59, z + 0.85, w + 0.24, 0.22, 1.59);
  for (const k of [-1, 1]) {
    const u = x + k * (w * 0.5 - 0.16);
    b.beam(wood, ebony, [u, y - 2.68, z + 0.53], [u, y - 1.59, z + 1.54], 0.17);
    b.b(wood, 0x754123, u, y - 1, z + 1.54, 0.115, 1.29, 0.115);
    b.add(ball, metal, brass, u, y - 0.31, z + 1.54, 0.11, 0.18, 0.11);
    b.b(wood, 0x654025, x + k * (w * 0.5 - 0.44), y, z + 0.82, 0.55, 2.71, 0.16, k * 0.31);
  }
  for (const j of [-0.46, -1.44]) b.b(wood, 0x9a592c, x, y + j, z + 1.54, w, 0.12, 0.16);
  for (let j = -3; j <= 3; j++) {
    const u = x + (j * w) / 8;
    for (const k of [-1, 1])
      b.beam(
        wood,
        0x805233,
        [u - (k * w) / 16, y - 0.48, z + 1.54],
        [u + (k * w) / 16, y - 1.45, z + 1.54],
        0.068,
      );
  }
  cascade(b, x, y - 0.71, z + 1.61, w, 0.75 + rand() * 1.65, 8, id % 2 ? 0xff96bf : 0xffbfcc);
}
export function wrought(b, x, y, z, width) {
  for (let s of [-1, 1]) {
    const span = width / 2;
    for (let j = 0; j < 10; j++) {
      const a = ((j + 0.5) * pi) / 20;
      b.b(
        metal,
        0x3d302a,
        x + s * span * cos(a),
        y + span * sin(a),
        z,
        0.095,
        span * 0.172,
        0.14,
        0,
        0,
        a * s,
      );
      b.add(
        ball,
        metal,
        brass,
        x + s * span * cos(a),
        y + span * sin(a),
        z + 0.096,
        0.034,
        0.034,
        0.034,
      );
    }
    b.add(
      ring,
      bronze,
      brass,
      x + s * width * 0.29,
      y + width * 0.422,
      z,
      0.175 * width,
      0.071 * width,
      0.211 * width,
      0,
      0,
      0.48 * s,
    );
  }
}
