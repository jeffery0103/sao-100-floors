import {
  T,
  tau,
  pi,
  sin,
  cos,
  group,
  mesh,
  round,
  ball,
  post,
  metal,
  matte,
  iron,
  ring,
  Batch,
  random,
} from './kit.js';
import { brass, bronze, paint, disk } from './artisan.js';
import {
  floor,
  landing,
  turns,
  steps,
  pitch,
  axis,
  inner,
  outer,
  bridges,
  flight,
  weight,
} from './flight.js';

const gold = 0xdd9f52,
  deep = 0x433024,
  tan = 0xd1ac80,
  rim = 0xf0cc96;
const band = new T.CylinderGeometry(1, 1, 1, 64);

const light = new T.MeshBasicMaterial({ color: new T.Color(2.9, 2.25, 1.55) });
function arch(b, mat, x, y, z, r, h, trim, front = matte, c = 0x160f0c) {
  b.b(front, c, x, y + h * 0.5, z, r * 2, h, 0.33);
  b.add(round, front, c, x, y + h, z, r, 0.32, r, 0, pi / 2);
  for (const s of [-1, 1]) {
    b.b(mat, 0xc3a37c, x + (r + trim * 0.5) * s, y + h * 0.5, z + 0.22, trim, h, 0.78);
    b.b(mat, tan, x + (r + trim * 0.5) * s, y + h, z + 0.35, trim * 1.4, trim * 0.5, 1.13);
  }
  for (let i = 0; i < 17; i++) {
    const a = ((i + 0.5) * pi) / 17;
    b.b(
      mat,
      i === 8 ? rim : tan,
      x + (r + trim * 0.5) * cos(a),
      y + h + (r + trim * 0.5) * sin(a),
      z + 0.33,
      trim,
      ((r + trim * 0.65) * pi) / 17,
      0.84,
      0,
      0,
      a,
    );
  }
  b.b(mat, rim, x, y - 0.15, z + 0.18, 2 * r + 2.5 * trim, 0.39, 1.31);
}
// 扇形踏面兩端貼合內外圓弧，踏板下緣保留承重厚度。
function tread() {
  const g = new T.BoxGeometry(1, 1, 1);
  const p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const r = (outer + inner) * 0.5 + p.getX(j) * (outer - inner);
    const a = ((p.getZ(j) * tau) / steps) * 1.02;
    p.setXYZ(j, cos(a) * r, (p.getY(j) - 0.5) * 1.12, sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}
function staircases(root, ashlar) {
  const b = new Batch(),
    stone = tread(),
    rand = random(436);
  const count = steps * turns;
  for (let s of [-1, 1]) {
    const x = s * axis;
    b.add(band, ashlar, tan, x, floor / 2, 0, inner + 0.09, floor, inner + 0.09);
    for (let k = 0; k < turns; k++) {
      const y = landing + k * pitch;
      for (let hi of [y + 5.24, y + 16.52]) {
        b.add(band, metal, deep, x, hi, 0, inner + 0.26, 1.07, inner + 0.26);
        for (let side of [-1, 1])
          b.add(band, bronze, gold, x, hi + side * 0.548, 0, inner + 0.29, 0.12, inner + 0.29);
        for (let i = 0; i < 24; i++) {
          const a = (i * tau) / 24;
          b.add(
            ball,
            bronze,
            brass,
            x + cos(a) * (inner + 0.26),
            hi,
            (inner + 0.26) * sin(a),
            0.16,
            0.16,
            0.16,
          );
        }
      }
    }
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / steps,
        y = landing + (i * pitch) / steps;
      const yaw = (s === 1 ? pi : 0) - s * a;
      b.add(
        stone,
        ashlar,
        [0xc3a17d, 0xdab78c, 0xdea77b, 0xcba985, 0xdac19f][Math.floor(rand() * 5)],
        x,
        y,
        0,
        1,
        1,
        1,
        yaw,
      );
      if (i % 4) continue;
      const gap = bridges.some((h) => Math.abs(y - h) < 1.02) || i < 6 || i > count - 7;
      if (gap) continue;
      const [u, , v] = flight(s, i, outer - 0.24);
      b.add(post, metal, 0x644633, u, y + 1.07, v, 0.102, 2.32, 0.102);
      for (const h of [0.16, 1.08, 2.21]) {
        b.add(round, bronze, gold, u, y + h, v, 0.177, 0.175, 0.177);
        if (h === 0.16) continue;
        const [x1, y1, z1] = flight(s, i + 4, outer - 0.24);
        b.beam(
          bronze,
          h === 1.08 ? 0x8b5a2f : brass,
          [u, y + h, v],
          [x1, y1 + h, z1],
          h === 1.08 ? 0.096 : 0.162,
        );
      }
    }
    // 上層獨立出口接入直徑 48 m 的圓廳地板。
    b.b(ashlar, tan, s * 15.1, floor - 0.53, 0, 8.4, 1.06, 4.16);
  }
  b.add(disk, ashlar, tan, 0, floor - 0.71, 0, 24, 1.42, 24);
  b.finish(root);
}
function crossing(b, y, stone) {
  const reach = axis - outer + 0.46;
  for (let j = 0; j < 16; j++) {
    const x = reach * ((j + 0.5) / 8 - 1);
    b.b(bronze, j % 2 ? 0xaf7441 : 0x966034, x, y - 0.265, 0, reach / 8 - 0.018, 0.53, 5.1);
    for (let z of [-2.61, 2.61]) {
      b.add(ball, bronze, brass, x, y - 0.57, z, 0.107, 0.107, 0.102);
    }
  }
  for (const s of [-1, 1]) {
    const z = s * 2.44;
    b.b(metal, iron, 0, y - 0.673, z, reach * 2, 1.22, 0.307);
    for (const h of [-1.28, -0.062]) b.b(bronze, gold, 0, y + h, z, reach * 2, 0.108, 0.472);
    for (const h of [0.85, 2.06]) b.b(bronze, brass, 0, y + h, z, 2 * reach, 0.149, 0.143);
    for (let i = -3; i <= 3; i++) {
      const u = (i * reach) / 3;
      b.add(post, metal, 0x543420, u, y + 0.96, z, 0.122, 2.14, 0.122);
      for (let h of [0.16, 0.91, 2.1]) b.add(round, bronze, gold, u, y + h, z, 0.192, 0.206, 0.192);
      b.add(ball, bronze, brass, u, y + 2.24, z, 0.174, 0.184, 0.174);
    }
    b.b(stone, tan, 12.65 * s, y - 0.89, 0, 4.55, 1.78, 5.8);
    b.b(bronze, gold, 11.8 * s, y + 0.014, 0, 1.5, 0.075, 4.9);
    for (let side of [-1, 1]) {
      const x = reach * s,
        z = side * 2.53;
      b.b(metal, deep, x, y + 0.42, z, 0.683, 3.476, 0.433);
      for (let k = 0; k < 6; k++)
        b.add(ball, bronze, brass, x, y - 1 + k * 0.555, z + 0.23, 0.124, 0.126, 0.118);
      b.beam(bronze, 0xab7242, [x, y - 1.28, z], [x - s * 2.3, y - 0.15, z], 0.31);
    }
  }
}
function machinery(b) {
  const h = bridges[0] - 2;
  // 橋後的回程索串接三個導輪，分開承重鏈與導向索的空間。
  for (const s of [-1, 1]) {
    const x = s * (axis - outer - 1.09),
      z = -3.33;
    const low = bridges[0] - 1.45,
      high = bridges.at(-1) - 1.45;
    b.add(post, metal, 0x6a4f31, x, (low + high) / 2, z, 0.068, high - low, 0.068);
    for (const level of bridges) {
      const y = level - 1.45;
      b.add(round, bronze, gold, x, y, -1.72, 0.179, 3.66, 0.179, 0, pi / 2);
      b.add(round, metal, iron, x, y, z, 0.51, 0.42, 0.51, 0, pi / 2);
      b.add(ring, bronze, brass, x, y, z + 0.24, 0.417, 0.417, 0.84);
    }
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = bridges[i] - 1.82;
      b.add(round, metal, iron, s * 0.86, y, 0, 0.73, 0.83, 0.73, 0, pi / 2);
      for (let f of [-1, 1])
        b.add(round, bronze, brass, s * 0.86, y, f * 0.459, 0.79, 0.117, 0.79, 0, pi / 2);
      b.beam(metal, iron, [s * 1.52, y, 0], [s * 2.5, y + 1.34, 0], 0.34);
      // 共用牽引索沿橋底轉向側牆的導輪。
      b.beam(metal, deep, [s * 0.86, y + 0.37, 0], [s * 11.5, y + 0.37, 0], 0.16);
    }
    const n = 52;
    for (let j = 0; j <= n; j++) {
      const y = weight.top + ((h - weight.top) * j) / n;
      b.add(
        ring,
        bronze,
        j % 2 ? gold : 0x775434,
        s * 0.88,
        y,
        0,
        0.224,
        0.329,
        0.913,
        ((j % 2) * pi) / 2,
      );
    }
    b.add(ring, bronze, gold, s * 0.88, weight.top, 0, 0.448, 0.52, 0.912);
  }
  const cy = (weight.top + weight.bottom) / 2;
  b.b(metal, 0x553622, 0, cy, 0, weight.width, weight.top - weight.bottom, weight.depth);
  for (let x of [-1.81, 0, 1.81]) {
    b.b(bronze, 0x8b562f, x, cy, 1.781, 0.394, 8.13, 0.24);
    for (let t = 0; t < 8; t++)
      b.add(ball, bronze, brass, x, weight.bottom + 0.51 + t, 1.901, 0.125, 0.134, 0.132);
  }
  for (let y of [weight.top - 0.19, weight.bottom + 0.19]) b.b(bronze, gold, 0, y, 0, 4.61, 0.404, 3.66);
}
function entry(root, stone) {
  const b = new Batch();
  const vestibule = group(root, 0, 0, 0, 11);
  b.b(stone, 0x444344, 0, 23.5, 17.6, 5.6, 47, 4.4);
  for (let s of [-1, 1]) {
    b.b(stone, 0x706b68, s * 25.6, 23.5, 17.6, 16, 47, 4.4);
    // 兩道拱門各自保留通行淨空。
    const x = s * 10.18,
      r = 7.46;
    const shape = new T.Shape();
    shape.moveTo(-r, 0);
    shape.absarc(0, 0, r, pi, 0, true);
    shape.lineTo(r, 24);
    shape.lineTo(-r, 24);
    shape.closePath();
    b.add(
      new T.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false, curveSegments: 24 }),
      stone,
      0x424446,
      x,
      30,
      15.8,
      1,
      1,
      1,
    );
    for (let j = 0; j < 22; j++) {
      const a = (pi * (j + 0.5)) / 22;
      b.b(stone, 0x897968, x + 7.96 * cos(a), 30 + 7.96 * sin(a), 20.19, 1.02, 1.12, 0.99, 0, 0, a);
    }
    for (let f of [-1, 1]) {
      b.b(stone, 0x93826d, x + f * 7.95, 15.02, 20.13, 1, 30, 0.98);
      b.b(stone, tan, x + f * 7.95, 30.02, 20.24, 1.61, 0.52, 1.2);
    }
    b.finish(vestibule);
    b.b(stone, 0x84796b, s * 19.96, 21, 39, 4, 42, 39);
    b.b(stone, 0x0d1620, s * 8, 19, -18.83, 16, 38, 1.01);
    b.b(stone, 0x242831, s * 10, 27.54, 15.2, 16, 0.71, 18);
    b.b(stone, 0x272c32, s * 10, 33, 25.8, 16, 13, 0.65);

    b.finish(root);
  }
  b.b(stone, 0x413933, 0, 45.5, 33, 42, 1, 54);
  b.b(stone, 0xc19a71, 0, -0.34, 38.7, 39, 0.71, 42.36);
  b.finish(root);
}

// 窗口斜射的浮塵光束採用深度測試，前景踏步和橋面可遮擋。
function shaft(root, y) {
  const g = new T.PlaneGeometry(1, 1),
    m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p;
 void main(){
   p=uv;float t=1.-uv.y;
   vec3 q=vec3((uv.x-.5)*(2.4+12.*t)-t*13.,-t*37.,t*21.);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
 }`,
      fragmentShader: `varying vec2 p;
 void main(){
  float ray=exp(-pow(abs(p.x-.51)*4.73,2.));
  float fibers=.86+.07*sin(p.x*67.)+.08*cos(p.x*42.);
  gl_FragColor=vec4(1.,.652,.304,ray*fibers*pow(p.y,1.27)*.36*smoothstep(0.,.13,1.-p.y));
 }`,
    });
  const beam = mesh(root, g, m, 0, y + 4, -24);
  beam.frustumCulled = false;
}
export function section(parent) {
  const all = group(parent),
    landingHall = group(all),
    cutaway = group(all);
  const stone = paint('towerInside', 12, 0.85, 0.075, { nx: 7, ny: 10, depth: 0.195 });
  const b = new Batch();
  staircases(all, stone);
  for (let y of bridges) crossing(b, y, stone);
  machinery(b);
  b.b(stone, 0x957958, 0, -0.58, 0, 93, 1.16, 66);
  // 連續後牆、壁龕及銅製立柱
  b.b(stone, 0x605346, 0, floor / 2, -28, 93, floor, 5.54);
  for (let s of [-1, 1]) {
    b.b(stone, 0xb29370, s * 43.6, floor / 2, -1, 8.41, floor, 52.11);
    b.b(stone, 0xe0c49d, s * 36.84, floor / 2, 14.4, 7.25, floor, 6.82);
    for (let x of [34.46, 38.62]) {
      b.b(metal, deep, x * s, floor / 2, 17.89, 1.13, floor, 0.47);
      for (let i = 0; i < 62; i++) {
        const y = 2 + i * 5.33;
        b.b(bronze, gold, x * s, y, 18.15, 1.87, 0.96, 0.667);
        b.add(ball, metal, iron, x * s, y, 18.55, 0.25, 0.25, 0.25);
      }
    }
    for (let k = 0; k < turns; k++) {
      let y = k * pitch + landing;
      arch(b, stone, 28 * s, y, -24.8, 3.44, 10.44, 1.19);
      if (k === 0) b.b(stone, 0xc1a581, 16.14 * s, floor / 2, -24.04, 1.75, floor, 2.51);
      arch(b, stone, s * 14.06, y - 3.4, -23.73, 1.24, 6.37, 0.51);
    }
  }
  b.finish(all);
  const windows = [42, 57.8, 75.6, 91.4];
  for (let y of windows) {
    arch(b, stone, 0, y, -24.91, 1.03, 5.61, 0.64, light, 0xfff8e7);
    shaft(cutaway, y);
  }
  for (let y = 121; y < 332; y += 19) arch(b, stone, 0, y, -24.91, 1.03, 5.61, 0.64, light, 0xfff8e7);
  for (let s of [-1, 1]) {
    for (let y of [15, 44, 71, 99]) {
      const glow = new T.PointLight(0xffc37f, 296, 39, 1.78);
      glow.position.set(s * 16, y, 9);
      cutaway.add(glow);
    }
  }
  b.finish(cutaway, false);
  entry(landingHall, stone);
  // 切除門廳時仍然顯示踏步。兩段引梯在軸心平面接入螺旋線。
  for (const s of [-1, 1]) {
    for (let j = 0; j < 48; j++) {
      const t = (j + 1) / 48,
        y = landing * t,
        z = (48 - j - 0.5) * 0.79;
      const u = s * (9.31 + 5.41 * t * t * t),
        w = 10.09 - 2.21 * t * t;
      b.b(stone, j % 3 ? 0xa18a71 : 0xbaa284, u, y * 0.5 - 0.06, z, w, y + 0.12, 0.798);
      b.b(stone, j % 3 ? 0x816951 : 0xaa8e6f, u, y - 0.09, z + 0.394, w + 0.029, 0.168, 0.15);
    }
  }
  b.finish(all);
  const fill = new T.PointLight(0x96c3ed, 38, 61, 1.71);
  fill.position.set(-7, 22, 38);
  landingHall.add(fill);
  const spill = new T.SpotLight(0xffbd74, 1287, 56, 0.41, 0.64, 1.63);
  spill.position.set(3.5, 13.5, 47);
  spill.target.position.set(-9, 3, 33);
  landingHall.add(spill, spill.target);
  return {
    show(cut, open) {
      all.visible = cut || open;
      landingHall.visible = open;
      cutaway.visible = cut;
    },
  };
}
