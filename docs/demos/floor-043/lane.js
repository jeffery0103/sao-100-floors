import { T, pi, sin, cos, random, wood, metal, iron, ball, post } from './kit.js';
import { limestone, paint, brass, bronze, ebony } from './artisan.js';
import { chestnut } from './joinery.js';
import { cascade } from './garden.js';

// 共享倒角石塊，平面保留硬邊，角點過渡到斜面。
export const wornBlock = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
const vertices = wornBlock.attributes.position;
for (let i = 0; i < vertices.count; i++) {
  const v = new T.Vector3().fromBufferAttribute(vertices, i);
  const outer = v.toArray().filter((x) => Math.abs(x) > 0.48).length;
  const edge = [0, 0.0, 0.009, 0.017][outer];
  vertices.setXYZ(
    i,
    ...v
      .toArray()
      .map((x, k) => Math.sign(x) * (0.5 - (Math.abs(x) > 0.48 ? edge : 0.036) * (k === 1 ? 1.7 : 1))),
  );
}
wornBlock.computeVertexNormals();
// 同一條弧長參數曲線控制鋪路石、路緣及車轍；按左右輪的轉彎半徑補足磚長。
export function curvedLane(root, b) {
  const rand = random(4182);
  const street = new T.CatmullRomCurve3(
    [
      [-0.82, 6],
      [-1.27, 0],
      [-2.35, -6],
      [-2.39, -12],
      [-3.79, -18],
      [-7.53, -24.1],
      [-14.82, -26.6],
      [-25, -26.95],
      [-38, -26.99],
    ].map(([x, z]) => new T.Vector3(x, 0, z)),
  );
  const size = street.getLength(),
    count = Math.ceil(size / 0.318);
  const P = (d, x) => {
    const t = Math.min(1, Math.max(0, d / size)),
      pos = street.getPointAt(t),
      dir = street.getTangentAt(t);
    return [pos.x - dir.z * x, pos.z + dir.x * x, Math.atan2(-dir.x, -dir.z)];
  };
  const blocks = paint('paving', 3.71, 0.85, 0.018, { nx: 10, ny: 14, depth: 0.144 });
  const cobble = paint('masonry', 1.24, 0.84, 0.013, { depth: 0.128 });
  const stoneProgram = cobble.onBeforeCompile;
  cobble.onBeforeCompile = (shader) => {
    stoneProgram(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float stonePatch=texture2D(bumpMap,vMapUv*.33).r;
      float granules=texture2D(map,vMapUv*4.52).r;
      float salt=texture2D(map,vMapUv*1.311+.29).r;
      diffuseColor.rgb*=.35+.65*granules+.29*salt;
      diffuseColor.rgb+=vec3(.137,.092,.061)*smoothstep(.52,.78,stonePatch*.6+salt*.4);
   `,
    );
  };
  b.b(blocks, 0xdabc94, -6, 0.037, -10.7, 73, 0.111, 44.6);
  const hues = [0xcbac89, 0xcdac8d, 0xc9b299, 0xb09881, 0xad9782, 0xcca980];
  for (let j = 0; j < count; j++) {
    const len = size / count,
      d = len * (j + 0.5),
      a = P(d, 0)[2];
    const slope = (P(d + 0.1, 0)[2] - P(d - 0.1, 0)[2]) / 0.2;
    for (let i = 0; i < 13; i++) {
      let x = (i - 6) * 0.451 + (j % 2 ? 0.106 : -0.106),
        [u, v] = P(d, x),
        h = 0.114 + rand() * 0.012;
      b.add(
        wornBlock,
        cobble,
        hues[Math.floor(rand() * 6)],
        u,
        h - 0.041,
        v,
        0.437,
        0.082,
        len * (1 + slope * x) - 0.011,
        a + 0.037 * (rand() - 0.5),
        0.018 * (rand() - 0.5),
        0.014 * (rand() - 0.5),
      );
    }
    for (let side of [-1, 1]) {
      // 路緣細碎的木屑、落葉和石縫碎礫。
      for (let k = 0; k < 4; k++) {
        const [u, v] = P(d + (rand() - 0.5) * 0.29, side * (2.83 - rand() ** 3 * 1.85));
        const r = 0.007 + 0.026 * rand();
        b.add(ball, wood, k % 3 ? 0x81603d : 0xe9ac5f, u, 0.127, v, r, 0.005, r * 1.67, rand() * pi);
      }
      for (const [x, w, y] of [
        [0.92, 0.112, 0.126],
        [1.029, 0.061, 0.136],
        [2.839, 0.089, 0.143],
        [3.046, 0.295, 0.186],
      ]) {
        const [u, v] = P(d, x * side);
        b.add(
          wornBlock,
          cobble,
          x < 1 ? 0x76604e : x > 3 ? 0xe4c7a4 : 0xc5a783,
          u,
          y - 0.046,
          v,
          w,
          0.092,
          len * (1 + slope * side * x) - 0.002,
          a,
        );
      }
    }
  }
}
export function framing(b, w, h, k) {
  const n = Math.max(2, Math.floor(w / 4.5)),
    bay = w / n;
  for (let j = 0; j < n; j++) {
    const x = (j + 0.5) * bay - w / 2;
    for (const side of [-1, 1]) {
      let u = x + side * (bay / 2 - 0.28);
      b.b(limestone, 0xf3d4ac, u, 2.295, 0.243, 0.364, 4.59, 0.483);
      for (let y of [0.53, 3.41, 4.38]) {
        b.b(limestone, 0xffdfb1, u, y, 0.255, 0.493, 0.176, 0.65);
        b.b(limestone, 0xd0af8c, u, y - 0.16, 0.261, 0.412, 0.104, 0.542);
      }
      b.beam(chestnut, 0x63381f, [u, 5.07, 0.483], [u - side * 0.88, 5.71, 0.483], 0.158, 0.177);
      b.b(metal, iron, u, 5.078, 0.629, 0.182, 0.72, 0.089);
      for (let t = 0; t < 3; t++)
        b.add(ball, bronze, brass, u, 4.86 + t * 0.23, 0.692, 0.033, 0.033, 0.032);
      for (let t = 0; t < 10; t++) {
        const q = ((t + 0.5) * pi) / 20;
        b.b(
          limestone,
          t === 9 ? 0xf2ce9f : 0xd8b88e,
          x + side * 1.71 * cos(q),
          2.977 + 1.71 * sin(q),
          0.312,
          0.23,
          0.264,
          0.29,
          0,
          0,
          side * q,
        );
      }
    }
    if ((k + j) % 3 === 1) cascade(b, x, 5.62, 1.05, bay * 0.55, 1.17, 7, 0xffe597);
  }
  if (k === 1 || k === 3) {
    for (let i = 0; i < 4; i++) {
      const u = -1.97 + 1.03 * i;
      for (let t = 0; t < 10; t++)
        b.b(
          wood,
          [0xdfc6a5, 0xdf9339, 0xb65544, 0xf6e7ce][i],
          u + t * 0.101,
          6.62 + 0.076 * sin(t * 0.57 + i),
          1.02 + 0.052 * cos(t * 1.68),
          0.114,
          1.38 + 0.172 * sin(t * 0.49 + i),
          0.056,
          0.27 * sin(t * 1.68),
        );
    }
    b.b(chestnut, ebony, 0, 7.37, 1.028, 4.57, 0.098, 0.104);
  }
  const x = w / 2 - 0.52;
  for (let t = 0; t < 12; t++) {
    const y = 1.47 + t * 0.59;
    b.add(post, bronze, 0x956541, x, y, 0.905, 0.089, 0.63, 0.085);
    b.add(post, bronze, brass, x, y + 0.18, 0.905, 0.15, 0.117, 0.156);
  }
}
// 梁柱按構件長軸鋪木紋，鐵件按各自表面附著鏽斑。
export const oakBeam = chestnut.clone();
oakBeam.bumpScale = 0.021;
oakBeam.roughness = 0.76;
oakBeam.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace(
    '#include <uv_vertex>',
    `
   #include <uv_vertex>
   vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vec3 pos=position*dims;
   vec2 knots=abs(normal.y)>.6?pos.xz:abs(normal.z)>.6?pos.xy:pos.zy;
   vec2 along=abs(normal.y)>.6?dims.xz:abs(normal.z)>.6?dims.xy:dims.zy;
   if(along.y>along.x) knots=knots.yx;
   vBumpMapUv=vMapUv=knots*vec2(.49,1.163)+instanceMatrix[3].xz;`,
  );
  s.fragmentShader = s.fragmentShader.replace(
    '#include <map_fragment>',
    `
   #include <map_fragment>
   float rings=texture2D(map,vMapUv*vec2(.431,.292)).r;
   float rough=texture2D(map,vMapUv*vec2(.226,.786)+rings*.031).g;
   float waterline=smoothstep(.32,.76,.58*rough+.42*rings);
   diffuseColor.rgb*=.37+waterline*.95;
   diffuseColor.rgb+=vec3(.12,.101,.07)*smoothstep(.56,.81,rings*.41+rough*.59);
 `,
  );
};
