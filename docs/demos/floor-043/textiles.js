import {
  T,
  pi,
  tau,
  random,
  sin,
  cos,
  mesh,
  canvas,
  metal,
  matte,
  post,
  ball,
  round,
  wood,
  ring,
} from './kit.js';
import { brass, bronze, sphere } from './artisan.js';

const rand = random(3821);
const copperMap = canvas(512, (c, n) => {
  c.fillStyle = '#cc8a60';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 2300; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = rand() * 10 + 1;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rand() < 0.55 ? '#782f1355' : '#ffd4878a');
    g.addColorStop(1, '#a54d2100');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
});
const beaten = new T.MeshPhysicalMaterial({
  map: copperMap,
  bumpMap: copperMap,
  bumpScale: 0.026,
  metalness: 0.83,
  roughness: 0.26,
  clearcoat: 0.32,
  envMapIntensity: 1.6,
});
const glaze = new T.MeshPhysicalMaterial({
  roughness: 0.14,
  clearcoat: 0.82,
  clearcoatRoughness: 0.11,
  metalness: 0.19,
  envMapIntensity: 1.7,
});
const pastry = new T.MeshStandardMaterial({
  map: copperMap,
  bumpMap: copperMap,
  bumpScale: 0.02,
  roughness: 0.52,
});
export function counter(b, pot, z) {
  b.add(pot, beaten, 0xffd3a6, -2.56, 1.06, z - 0.23, 1, 1, 1);
  const stirring = new T.CylinderGeometry(0.018, 0.027, 0.58, 14);
  b.add(stirring, wood, 0xca8654, -2.35, 1.61, z - 0.18, 1, 1, 1, 0, 0.02, -0.78);
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 2; k++) {
      const x = -2.27 - j * 0.26,
        v = z + 0.177 + k * 0.238;
      const a0 = rand() * pi;
      b.add(round, pastry, 0xffca70, x, 1.172, v, 0.105, 0.114, 0.105);
      b.add(sphere, glaze, 0xe9902c, x, 1.231, v, 0.116, 0.04, 0.116);
      for (let i = 0; i < 14; i++) {
        const a = a0 + (i * tau) / 14,
          px = x + sin(a) * 0.103,
          pz = v + cos(a) * 0.103;
        b.add(sphere, pastry, 0xffcf79, px, 1.175, pz, 0.022, 0.06, 0.024);
        b.add(sphere, glaze, 0xe79738, px, 1.227, pz, 0.024, 0.028, 0.025);
        if (rand() > 0.64)
          b.add(
            sphere,
            glaze,
            0xfdb345,
            x + sin(a) * 0.121,
            1.209,
            v + cos(a) * 0.121,
            0.008,
            0.018 + 0.02 * rand(),
            0.008,
          );
        b.add(
          ball,
          matte,
          0xffe2ad,
          x + 0.086 * rand() * sin(a),
          1.269,
          v + 0.079 * rand() * cos(a),
          0.008,
          0.004,
          0.003,
          a,
        );
      }
    }
}
function brocade(base) {
  const cloth = canvas(512, (c, n) => {
    c.fillStyle = base;
    c.fillRect(0, 0, n, n);
    for (let j = 0; j < 512; j++) {
      c.fillStyle = j % 2 ? '#ffffff15' : '#08070723';
      c.fillRect(j, 0, 1, n);
      c.fillStyle = rand() < 0.5 ? '#ffffd31a' : '#11090026';
      c.fillRect(0, j, n, 1);
    }
    for (let i = 0; i < 19; i++)
      for (let j = 0; j < 7; j++) {
        c.fillStyle = '#fbe2b55c';
        c.beginPath();
        c.ellipse(34 + j * 74 + (i % 2) * 36, 8 + i * 27, 3, 1.05, 0, 0, tau);
        c.fill();
      }
    c.fillStyle = '#ffd48a';
    c.strokeStyle = '#edbf64';
    c.lineWidth = 2;
    for (let v of [11, 39, 44, 455, 468, 492]) c.fillRect(0, v, n, 1 + (v % 4));
    for (let i = 0; i < 12; i++) {
      c.beginPath();
      c.moveTo(i * 43, 478);
      c.lineTo(i * 43 + 20, 470);
      c.lineTo(i * 43 + 40, 478);
      c.lineTo(i * 43 + 20, 486);
      c.closePath();
      c.stroke();
    }
  });
  return new T.MeshPhysicalMaterial({
    map: cloth,
    bumpMap: cloth,
    bumpScale: 0.003,
    roughness: 0.84,
    sheen: 0.54,
    sheenColor: new T.Color(0xffddb0),
    side: T.DoubleSide,
  });
}
export function drapery(parent, b, z) {
  const palette = ['#143866', '#d48927', '#812e1c', '#356066'].map(brocade);
  for (let i = 0; i < 6; i++) {
    const fabric = palette[i % 4];
    const x = 2.305 + i * 0.49,
      h = 1.33 + 0.11 * rand();
    const geo = new T.PlaneGeometry(1, 1, 36, 24),
      uv = geo.getAttribute('uv'),
      p = geo.getAttribute('position');
    const sample = (u, v) => {
      const fold = sin(u * 22 + i * 3 + sin(v * 4 + i) * 0.64),
        y = 1.42 + v * h + 0.028 * cos(u * tau + i) * Math.pow(1 - v, 4);
      return [
        x + (u - 0.5) * (0.506 + 0.07 * (1 - v)) + 0.056 * sin(v * 4 + i),
        y,
        z - 0.245 + 0.033 * fold + 0.059 * (1 - v) + 0.026 * sin(27 * u + i - v * 4),
      ];
    };
    for (let j = 0; j < p.count; j++) p.setXYZ(j, ...sample(uv.getX(j), uv.getY(j)));
    geo.computeVertexNormals();
    const bolt = mesh(parent, geo, fabric);
    bolt.castShadow = true;
    for (let j = 0; j < 41; j++) {
      const [u, y, d] = sample(j / 40, 0);
      b.add(
        post,
        matte,
        j % 2 ? 0xe2ac64 : 0xf4d894,
        u,
        y - 0.05,
        d,
        0.0044,
        0.095 + 0.025 * rand(),
        0.0044,
        0,
        0,
        (rand() - 0.5) * 0.22,
      );
    }
  }
  // 展開一端跨過櫃檯的布匹，以圓弧過渡到垂墜段。
  const cloth = new T.PlaneGeometry(1, 1, 28, 48);
  const p = cloth.attributes.position,
    uv = cloth.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i),
      a = (Math.min(1, Math.max(0, (v - 0.24) * 5)) * pi) / 2;
    const f = 0.014 * sin(22 * u + v * 3);
    p.setXYZ(
      i,
      2.905 + (u - 0.5) * 0.42,
      1.414 - 0.106 * (1 - cos(a)) - Math.max(0, v - 0.44) * 1.36 + f,
      z + 0.262 + Math.min(0.24, v) + 0.106 * sin(a) + f,
    );
  }
  cloth.computeVertexNormals();
  mesh(parent, cloth, palette[0]).castShadow = true;
}
