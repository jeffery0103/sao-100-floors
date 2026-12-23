import {
  T,
  cos,
  sin,
  pi,
  tau,
  random,
  canvas,
  wood,
  metal,
  matte,
  tile,
  post,
  round,
  ball,
  ring,
  iron,
} from './kit.js';
import { limestone, brass, bronze, ebony, azur } from './artisan.js';
import { cascade } from './garden.js';
const seed = random(43029);
const grain = canvas(512, (c, n) => {
  c.fillStyle = '#d9c5ac';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 820; i++) {
    let y = seed() * n,
      t = seed() * 6;
    c.beginPath();
    c.moveTo(-1, y);
    for (let j = 0; j <= 64; j++) {
      const x = j * 8,
        r = Math.hypot(x - 280, (y - 242) * 3);
      c.lineTo(
        x,
        y +
          sin(t + x * 0.03) * 1.2 +
          sin(y * 0.08 + sin(x * 0.013)) * 3 +
          Math.exp((-r * r) / 7800) * 12 * sin(y * 0.053),
      );
    }
    c.strokeStyle = i % 4 === 0 ? '#ffffd947' : '#3c1d1036';
    c.lineWidth = seed() * 1.8;
    c.stroke();
  }
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.ellipse(280, 242, 8 + i * 5.8, 2 + i * 2, 0.05, 0, tau);
    c.strokeStyle = '#36160759';
    c.stroke();
  }
});
export const chestnut = new T.MeshStandardMaterial({
  map: grain,
  bumpMap: grain,
  bumpScale: 0.009,
  roughness: 0.59,
});
const glassMap = canvas(256, (c, n) => {
  const grad = c.createLinearGradient(0, 0, 12, n);
  for (const [u, k] of [
    [0, '#c4e1ff'],
    [0.31, '#7193a7'],
    [0.46, '#392a23'],
    [0.79, '#937459'],
    [1, '#2e2220'],
  ])
    grad.addColorStop(u, k);
  c.fillStyle = grad;
  c.fillRect(0, 0, n, n);
  for (let j = 0; j < 25; j++) {
    c.fillStyle = j % 4 ? '#18141173' : '#f3c27868';
    c.fillRect(seed() * n, 62 + seed() * 134, 6 + seed() * 13, 90);
  }
  for (let j = 0; j < 62; j++) {
    c.fillStyle = '#fff1';
    c.beginPath();
    let x = seed() * 400;
    c.moveTo(x, 0);
    c.lineTo(x + seed() * 8, 0);
    c.lineTo(x - 162, n);
    c.fill();
  }
});
export const glass = new T.MeshStandardMaterial({
  map: glassMap,
  roughness: 0.22,
  metalness: 0.16,
  envMapIntensity: 0.71,
});
const amber = canvas(256, (c, n) => {
  const g = c.createLinearGradient(0, 0, n, 0);
  for (const [pos, v] of [
    [0, '#261006'],
    [0.12, '#d37811'],
    [0.22, '#ffde8a'],
    [0.25, '#fffacd'],
    [0.275, '#974509'],
    [0.38, '#3b1606'],
    [0.55, '#cf6410'],
    [0.6, '#ffcc58'],
    [0.63, '#fff3b4'],
    [0.68, '#b76f13'],
    [0.87, '#924211'],
    [1, '#311307'],
  ])
    g.addColorStop(pos, v);
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 200; i++) {
    c.fillStyle = '#ffefa847';
    c.fillRect(seed() * n, seed() * n, 2, 3);
  }
});
const flame = new T.MeshPhysicalMaterial({
  map: amber,
  metalness: 0.21,
  roughness: 0.22,
  clearcoat: 0.67,
  emissiveMap: amber,
  emissive: 0xffa42f,
  emissiveIntensity: 0.43,
});
export const lantern = new T.MeshStandardMaterial({
  emissive: 0xffae3e,
  emissiveIntensity: 0.98,
  emissiveMap: amber,
  color: 0xffb341,
  roughness: 0.34,
});
const jar = new T.LatheGeometry(
  [
    [0, 0],
    [0.9, 0],
    [1, 0.35],
    [0.92, 1.54],
    [0.58, 1.77],
    [0.56, 2.2],
    [0, 2.2],
  ].map((q) => new T.Vector2(...q)),
  12,
);
export function honey(b, x, y, z, r) {
  b.add(jar, flame, 0xffcf8d, x, y, z, r, r, r);
  for (const k of [0.11, 1.53, 2.04])
    b.add(
      post,
      metal,
      brass,
      x,
      y + k * r,
      z,
      (k === 2.04 ? 0.72 : 1.018) * r,
      0.1 * r,
      (k === 2.04 ? 0.72 : 1.018) * r,
    );
  b.add(post, chestnut, 0xa35521, x, y + 2.24 * r, z, 0.7 * r, 0.32 * r, 0.7 * r);
  b.add(ball, metal, brass, x - r * 0.28, y + 1.13 * r, z + 0.941 * r, r * 0.12, r * 0.31, r * 0.055);
}
// 石拱門廊、蜂蜜店的玻璃陳列櫃與裁縫店百葉窗。
export function shopfront(b, x, z, w, h, id, j) {
  const style = (id * 3 + j * 7) % 5,
    d = z + 0.43;
  const frame = style === 1 ? 0x39605b : style === 3 ? 0x67442f : 0x885331;
  for (const s of [-1, 1]) {
    const u = x + s * (w * 0.5 - 0.21);
    b.b(limestone, 0xeed5ac, u, 2.46, z + 0.24, 0.39, 4.84, 0.78);
    for (const y of [0.37, 1.04, 2.94, 3.11, 4.76])
      b.b(limestone, 0xffe4b6, u, y, z + 0.27, 0.56, 0.125, 0.87);
    b.b(chestnut, frame, x + s * 1.54, 7, z + 0.77, 0.23, 2.9, 0.18);
    if (style === 3 || style === 1) {
      const cx = x + s * 1.83;
      b.b(chestnut, frame, cx, 7, z + 0.67, 0.52, 2.65, 0.23);
      for (let k = 0; k < 15; k++)
        b.b(chestnut, frame, cx, 5.87 + k * 0.16, z + 0.81, 0.45, 0.1, 0.11, 0, 0.31);
      for (let k of [-1, 1]) b.b(metal, iron, cx, 7 + k * 0.98, z + 0.91, 0.44, 0.075, 0.057);
    }
    if (style !== 0)
      b.beam(chestnut, ebony, [x + s * 0.23, 5.42, z + 0.44], [x + s * 1.46, 6.34, z + 0.44], 0.14);
  }
  for (const [y, depth] of [
    [4.68, 0.71],
    [4.85, 0.9],
    [5.12, 1.05],
  ])
    b.b(limestone, 0xffe8c0, x, y, z + 0.26, w, 0.14, depth);
  if (style === 4 || style === 2) {
    b.b(chestnut, 0x5d301b, x, 2.17, d, 2.45, 2.59, 0.22);
    b.b(glass, 0x935f32, x, 2.22, d + 0.125, 2.29, 2.35, 0.05);
    for (let k = 0; k < 3; k++) {
      const y = 1.06 + 0.75 * k;
      b.b(chestnut, 0xad682c, x, y, d + 0.28, 2.54, 0.091, 0.45);
      b.b(bronze, brass, x, y, d + 0.519, 2.54, 0.03, 0.046);
      for (let i = -3; i <= 3; i++) honey(b, x + i * 0.313, y + 0.046, d + 0.32, 0.099 + seed() * 0.054);
    }
    for (const s of [-1, 1]) b.b(chestnut, frame, x + s * 1.21, 2.2, d + 0.28, 0.125, 2.64, 0.53);
    b.b(chestnut, 0x55321d, x, 0.546, d + 0.21, 2.51, 0.92, 0.63);
    for (let i = -3; i <= 3; i++)
      b.b(chestnut, 0xae6e38, x + i * 0.338, 0.58, d + 0.55, 0.309, 0.74, 0.088);
  } else {
    for (let i = -3; i <= 3; i++) {
      b.b(chestnut, frame, x + i * 0.343, 0.78, d - 0.13, 0.318, 1.27, 0.071);
      b.b(chestnut, 0x613316, x + i * 0.343, 0.78, d - 0.088, 0.236, 1.05, 0.035);
    }
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.304;
      b.beam(
        bronze,
        brass,
        [x, 3.44, d - 0.05],
        [x + sin(a) * 1.245, 3.44 + cos(a) * 0.86, d - 0.05],
        0.036,
      );
    }
  }
  if (style === 0 || style === 3) {
    for (let k = 0; k < 7; k++) {
      const a = ((k + 0.5) * pi) / 14;
      b.b(
        azur,
        0x79a6a1,
        x,
        3.97 + 0.67 * cos(a),
        z + 0.36 + 1.09 * sin(a),
        w - 0.32,
        0.108,
        0.25,
        0,
        a * 0.82,
      );
    }
    for (const s of [-1, 1])
      b.add(ring, metal, brass, x + s * 1.45, 3.75, z + 0.99, 0.285, 0.31, 0.31, pi / 2);
  }
  if (style === 2) cascade(b, x - w * 0.37, 7.4, z + 1.09, 1.08, 3.6, 5, 0xffa5bc);
}
// 挑出的山牆。瓦脊、木架、窗格及石煙囪均有側面厚度。
export function loft(b, x, h, z, w, id, roof) {
  const r = w * 0.5,
    peak = h + r * 0.817,
    y = h + 0.68;
  for (const k of [-1, 1]) {
    const u = x + k * r * 0.5;
    b.b(tile, roof, u, h + 0.41 * r, z - 0.3, r * 1.45, 0.21, 3.87, 0, 0, -k * 0.687);
    for (let j = 0; j < 12; j++)
      b.add(
        post,
        matte,
        j % 3 ? roof : 0xd79958,
        u,
        h + 0.41 * r + 0.132,
        z - 2.1 + j * 0.309,
        0.082,
        r * 1.39,
        0.082,
        0,
        0,
        k * 0.884,
      );
    b.beam(chestnut, ebony, [x, peak, z + 1.72], [x + k * r * 1.08, h - 0.2, z + 1.72], 0.186);
    b.beam(
      chestnut,
      0xad6d3a,
      [x, peak - 0.42, z + 1.666],
      [x + k * r * 0.81, h - 0.07, z + 1.666],
      0.126,
    );
    b.b(chestnut, ebony, x + k * r * 0.73, h - 0.66, z + 1.12, 0.2, 1.54, 0.241);
    b.beam(
      chestnut,
      0x7d4921,
      [x + k * r * 0.73, h - 1.19, z + 0.27],
      [x + k * r * 0.73, h - 0.46, z + 1.28],
      0.18,
    );
  }
  for (let j = 0; j < 13; j++)
    b.b(limestone, 0xe5cda0, x, h + j * r * 0.061, z + 0.48, 2 * r * (1 - j * 0.078), r * 0.07, 1.8);
  b.b(chestnut, ebony, x, h - 0.06, z + 1.46, w + 0.22, 0.296, 0.33);
  b.b(chestnut, ebony, x, h + 0.97, z + 1.42, 0.165, r * 0.79, 0.162);
  for (const s of [-1, 1]) {
    const u = x + s * r * 0.193;
    b.b(chestnut, 0x724021, u, y, z + 1.415, r * 0.33, 1.25, 0.16);
    b.b(glass, 0xc3bbbb, u, y, z + 1.511, r * 0.28, 1.1, 0.06);
    b.b(chestnut, 0xaf7647, u, y, z + 1.57, 0.05, 1.13, 0.08);
    for (let j of [-0.29, 0.02, 0.28])
      b.b(chestnut, 0x905529, u, y + j, z + 1.58, r * 0.29, 0.057, 0.065);
  }
}

// 端面拋光及木纖維微裂紋，遠距離由像素足跡淡出。
chestnut.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    vec2 timberUv=vMapUv;
    float cutEnd=min(timberUv.x,1.-timberUv.x);
    float pore=texture2D(map,timberUv*vec2(1.53,3.74)).g;
    float chip=(1.-smoothstep(.001,.024+0.02*pore,cutEnd))*(.14+.6*pore);
    float fiber=(1.-smoothstep(.03,.24,pore))*(1.-smoothstep(.001,.006,fwidth(timberUv.y)));
    diffuseColor.rgb *= 1.-fiber*.38;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.23,.094),chip*.34);
  `,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.18*fiber-.16*chip+.057*(.53-pore),.36,1.);
  `,
    );
};
chestnut.customProgramCacheKey = () => 'chestnut-weathered';
