import {
  T,
  pi,
  sin,
  cos,
  tau,
  group,
  Batch,
  canvas,
  matte,
  metal,
  round,
  post,
  ball,
  iron,
  random,
} from './kit.js';
import { brass, bronze, shade, paint } from './artisan.js';

import { lamp } from './market.js';
import { wornBlock, oakBeam as chestnut } from './lane.js';
import { noise } from './sky.js';
import { timberRoof, wheel } from './yard.js';
import { gate, step } from './layout.js';

const fibre = canvas(256, (g, n) => {
  const rand = random(487);
  g.fillStyle = '#987458';
  g.fillRect(0, 0, n, n);
  for (let i = -16; i < 32; i++) {
    g.beginPath();
    g.moveTo(0, i * 16);
    g.lineTo(n, i * 16 + n);
    g.strokeStyle = '#eac684';
    g.lineWidth = 11;
    g.stroke();
    for (let j = 0; j < 12; j++) {
      const h = i * 16 + rand() * 14 - 7;
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(n, h + n);
      g.lineWidth = 0.83;
      g.strokeStyle = rand() < 0.56 ? '#5737196b' : '#ffeeb588';
      g.stroke();
    }
  }
});
const hemp = new T.MeshStandardMaterial({
  map: fibre,
  bumpMap: fibre,
  bumpScale: 0.016,
  roughness: 0.86,
});
// 沿繩芯的平行移動標架絞合三股麻繩。捲筒沿軸向連續排繩。
function cable(b, points, turns, segments, r, closed = false) {
  const center = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
  );
  const basis = center.computeFrenetFrames(segments, closed);
  const pts = center.getSpacedPoints(segments);
  for (let k = 0; k < 3; k++) {
    const strand = pts.map((p, i) => {
      const a = tau * ((i * turns) / segments + k / 3);
      return p
        .clone()
        .addScaledVector(basis.normals[i], r * 0.47 * cos(a))
        .addScaledVector(basis.binormals[i], r * 0.47 * sin(a));
    });
    if (closed) strand.pop();
    const tube = new T.TubeGeometry(
      new T.CatmullRomCurve3(strand, closed),
      segments,
      r * 0.565,
      6,
      closed,
    );
    const uv = tube.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * turns * 0.7);
    b.add(tube, hemp, [0xb79874, 0x927351, 0xeac590][k], 0, 0, 0, 1, 1, 1);
  }
}
function wetSteps() {
  const stone = paint('wetsetts', 1.54, 0.48, 0.06, { depth: 0.09 });
  const setup = stone.onBeforeCompile;
  stone.onBeforeCompile = (shader) => {
    setup(shader);
    shader.vertexShader =
      'varying vec3 localStep;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    localStep=(instanceMatrix*vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      'varying vec3 localStep;\n' +
      noise +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     float horizontal=abs(normalize(cross(dFdx(localStep),dFdy(localStep))).y);
     vec2 uv=mix(vec2(localStep.z+localStep.x,localStep.y),localStep.xz,horizontal);
     float seam=texture2D(bumpMap,vMapUv*2.6).x;
     float scale=fbm(uv*vec2(7.1,1.23)+seam*.48);
     float crack=fbm(uv*6.);
     float grit=noise(uv*145.);
     float bloom=fbm(uv*1.76+crack*.73);
     float tide=1.-smoothstep(-2.18,-.92,localStep.y+1.1*(bloom-.5));
     float waterFilm=smoothstep(.462,.551,bloom*.76+crack*.19+grit*.05+tide*.081)*(.38+.62*horizontal);
     float moss=smoothstep(.45,.76,crack*.51+bloom*.37+grit*.17);
     diffuseColor.rgb*=mix(1.18,.32,waterFilm)*(.61+.77*grit);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.088,.105,.014)*(.24+.83*grit),moss*(.16+.79*tide));
     diffuseColor.rgb+=vec3(.21,.176,.122)*smoothstep(.54,.83,grit*.42+crack*.4+bloom*.2);
     float seaweed=smoothstep(.31,.6,scale*.45+.33*crack+.22*grit)*(1.-horizontal*.84)*(1.-smoothstep(-1.46,.72,localStep.y+scale*.54));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.131,.129,.023)*(.32+grit),min(1.,seaweed*1.48));
     diffuseColor.rgb*=vec3(.68,.61,.56)*(.62+seam*.72+crack*.39);
     diffuseColor.rgb+=vec3(.52,.458,.33)*smoothstep(.63,.79,grit*.32+scale*.52+seam*.16);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=mix(.76,.088,waterFilm);
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     vec3 refl=reflect(-normalize(vViewPosition),normal);
     float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
     vec3 refWorld=mat3(viewMatrix[0].xyz,viewMatrix[1].xyz,viewMatrix[2].xyz)*vec3(.0,1.,0.);
     float skyExposure=smoothstep(-.08,.56,dot(refl,refWorld));
     float reflection=mix(.08,1.,smoothstep(-3.7,-1.4,localStep.x+refl.x*3.));
     outgoingLight+=vec3(.37,.56,.88)*waterFilm*(.14+fresnel)*skyExposure*reflection;
     outgoingLight+=vec3(1.,.87,.61)*smoothstep(.67,.91,seam*.32+scale*.41+grit*.27)*waterFilm*.32;
     #include <opaque_fragment>
   `,
        );
  };
  return stone;
}
export function waterfront(scene) {
  const frame = group(scene, -step),
    root = group(frame, 0, 0, 0, -gate),
    b = new Batch();
  const rand = random(2349),
    wet = wetSteps();
  // 城岸水線在 -2 m，十級原始骨架上面逐塊鋪石。
  for (let j = 0; j < 10; j++)
    for (let i = -20; i <= 20; i++) {
      const y = -0.061 - j * 0.22 + (rand() - 0.5) * 0.023,
        z = -j * 0.66;
      b.add(
        wornBlock,
        wet,
        [0xb19b75, 0xc6a784, 0x98846c, 0xbd9e7a][Math.floor(rand() * 4)],
        (i + (j % 2) * 0.5) * 1.01,
        y,
        z,
        0.995,
        0.318,
        0.673,
        0,
        0,
        (rand() - 0.5) * 0.0035,
      );
      b.b(wet, 0x71583c, (i + (j % 2) * 0.5) * 1.01, y - 0.026, z - 0.337, 0.99, 0.257, 0.046);
    }
  b.finish(root);
  const hut = group(root, 0, -2.99, 0, -2.42);
  b.b(wet, 0x846345, -6.84, -1.11, -1.21, 8.84, 2.6, 9.48);
  for (let j = 0; j < 10; j++) {
    for (let k = 0; k < 6; k++) {
      b.add(
        wornBlock,
        wet,
        [0x947a56, 0xae8864, 0x90704c][(j + k) % 3],
        -2.422 + rand() * 0.039,
        -0.012 - k * 0.393,
        -5.61 + j * 0.93,
        0.537,
        0.387,
        0.917,
      );
    }
    b.add(wornBlock, wet, 0xd5b890, -2.395, 0.221, -5.61 + j * 0.93, 0.59, 0.17, 0.91);
  }
  // 左岸橡木絞盤、收繩架和多股晾繩
  timberRoof(b, -4.55, -3.86, 3.19, 4.46, 3.41);
  const x = -3.18,
    z = -4.75;
  const drum = group(hut, 0.093, x, 0, z);
  const winch = new Batch();
  wheel(winch, 0, 1.22, 1.065, 0.778, 0, 10);
  const flange = new T.TorusGeometry(0.758, 0.068, 8, 52);
  winch.add(flange, metal, iron, 0, 1.22, 1.12, 1, 1, 1);
  for (let j = 0; j < 10; j++) {
    let a = (tau * j) / 10;
    winch.beam(
      metal,
      0x4e3521,
      [0, 1.22, 1.11],
      [0.74 * cos(a), 1.22 + 0.74 * sin(a), 1.11],
      0.079,
      0.104,
    );
    winch.add(ball, bronze, brass, 0.642 * cos(a), 1.22 + 0.642 * sin(a), 1.182, 0.029, 0.032, 0.025);
  }
  for (let j = 0; j < 26; j++) {
    const a = (j * tau) / 26;
    winch.b(metal, iron, 0.835 * cos(a), 1.22 + 0.835 * sin(a), 1.072, 0.115, 0.118, 0.195, 0, 0, a);
    winch.add(ball, metal, 0xb68347, 0.818 * cos(a), 1.22 + 0.818 * sin(a), 1.18, 0.025, 0.025, 0.022);
  }
  for (const s of [-1, 1]) {
    winch.add(round, chestnut, 0x986640, 0, 1.21, s * 0.731, 0.713, 0.159, 0.713, 0, pi / 2);
    winch.add(round, metal, iron, 0, 1.21, s * 0.828, 0.695, 0.077, 0.695, 0, pi / 2);
    for (let j = 0; j < 16; j++) {
      const a = (j * tau) / 16;
      winch.add(
        ball,
        bronze,
        brass,
        0.583 * cos(a),
        1.21 + 0.583 * sin(a),
        s * 0.885,
        0.046,
        0.046,
        0.049,
      );
    }
    for (let f of [-1, 1])
      winch.beam(chestnut, 0x835233, [f * 0.59, 0.21, s * 0.908], [0, 1.26, s * 0.908], 0.188);
    winch.b(metal, iron, 0, 1.21, s * 0.95, 0.33, 0.33, 0.216);
  }
  winch.add(round, metal, iron, 0, 1.21, 0, 0.127, 2.35, 0.127, 0, pi / 2);
  winch.add(round, chestnut, 0xb97a36, 0, 1.21, 0, 0.481, 1.4, 0.481, 0, pi / 2);
  const wind = [];
  for (let i = 0; i <= 14 * 28; i++) {
    let a = (tau * i) / 28;
    wind.push([0.523 * cos(a), 1.21 + 0.523 * sin(a), -0.638 + (i * 0.091) / 28]);
  }
  cable(winch, wind, 142, 1480, 0.049);
  for (const s of [-1, 1]) {
    winch.b(chestnut, 0x604023, 0, 0.372, 0.86 * s, 1.72, 0.17, 0.274);
    for (const g of [-1, 1]) {
      winch.b(metal, iron, 0.612 * g, 0.506, 0.86 * s, 0.28, 0.39, 0.289, 0, 0, 0.43 * g);
      for (let i = 0; i < 3; i++)
        winch.add(
          ball,
          bronze,
          brass,
          g * (0.657 - i * 0.052),
          0.375 + i * 0.09,
          0.86 * s + 0.15,
          0.036,
          0.036,
          0.036,
        );
    }
  }
  winch.add(round, metal, 0x3b2819, 0, 1.22, 1.205, 0.206, 0.15, 0.206, 0, pi / 2);
  winch.add(post, bronze, 0x9d6c3d, 0, 1.22, 1.308, 0.137, 0.081, 0.137, 0, pi / 2);
  winch.finish(drum);
  for (let s of [-1, 1]) {
    b.b(chestnut, 0x5f361d, -3.22, 0.398, -4.6 + s * 0.93, 1.48, 0.233, 0.231);
    b.beam(chestnut, 0x764520, [-2.57, 0.46, -4.6 + s * 0.93], [-3.14, 1.35, -4.6 + s * 0.93], 0.187);
  }
  b.add(round, chestnut, 0x85542d, -3.07, 2.867, z, 0.057, 4.47, 0.057, 0, pi / 2);
  for (let i = 0; i < 4; i++) {
    const u = -2.61 - i * 0.91;
    b.add(round, chestnut, 0x653818, -3.13, 2.889, u, 0.091, 0.75, 0.091, pi / 2, pi / 2);
    b.add(round, metal, iron, -2.772, 2.889, u, 0.114, 0.07, 0.114, pi / 2, pi / 2);
    b.add(ball, bronze, brass, -2.727, 2.889, u, 0.033, 0.04, 0.04);
    for (let j = 0; j < 4; j++) {
      let bottom = 1.51 + 0.29 * sin(i * 4.116) + j * 0.044;
      const x = -3.19 + j * 0.093,
        d = 0.254 - j * 0.015;
      cable(
        b,
        [
          [x, 3.03, u],
          [x, 2.93, u + d * 0.72],
          [x + 0.07, 2.46, u + d],
          [x + 0.04, bottom + 0.11, u + d * 0.78],
          [x, bottom, u],
          [x - 0.04, bottom + 0.15, u - d],
          [x + 0.03, 2.51, u - d],
          [x, 2.945, u - d * 0.71],
        ],
        15,
        138,
        0.046,
        true,
      );
    }
  }
  for (let i = 0; i < 4; i++) {
    const d = -2.45 - i * 1.02;
    b.b(chestnut, 0x946741, -3.05, 3.16, d, 0.236, 0.34, 0.156);
    b.add(ball, metal, brass, -2.924, 3.1, d, 0.041, 0.041, 0.041);
  }
  for (const d of [-2.94, -5.71]) {
    b.add(round, bronze, brass, -2.34, 0.368, d, 0.197, 0.102, 0.197);
    b.add(round, bronze, 0x966024, -2.34, 0.524, d, 0.107, 0.29, 0.107);
    b.add(round, bronze, brass, -2.34, 0.68, d, 0.175, 0.071, 0.175);
    b.add(round, bronze, brass, -2.34, 0.615, d, 0.054, 0.51, 0.054, 0, pi / 2);
  }
  lamp(b, -3.64, 2.59, -2.14, 0.624);
  for (const dz of [-2.17, -6.04]) {
    b.b(chestnut, 0x985729, -2.88, 1.8, dz, 0.194, 3.21, 0.216);
    for (const v of [0.58, 1.09, 2.74, 3.12]) b.b(metal, iron, -2.88, v, dz, 0.205, 0.106, 0.23);
  }
  for (let i = 0; i < 8; i++) {
    const u = -6.19 + i * 0.603;
    b.b(chestnut, 0x61371c, -2.97, 3.313, u, 0.56, 0.121, 0.115);
    b.add(ball, bronze, brass, -2.684, 3.31, u, 0.033, 0.034, 0.034);
  }
  b.b(chestnut, 0x77411f, -2.82, 3.41, -3.85, 0.21, 0.179, 4.82);
  for (const end of [-1, 1]) {
    const z = -4.19 + end * 1.884;
    b.b(chestnut, 0x543319, -2.91, 1.846, z, 0.224, 3.27, 0.221);
    for (let i = 0; i < 10; i++) {
      let a = ((i + 0.5) * pi) / 20;
      b.b(
        chestnut,
        0x885229,
        -2.916,
        2.54 + 0.791 * sin(a),
        z + end * 0.81 * (cos(a) - 1),
        0.15,
        0.17,
        0.169,
        0,
        -end * a,
      );
    }
    for (let y of [0.59, 2.52, 3.17]) {
      b.b(metal, 0x806039, -2.91, y, z, 0.267, 0.165, 0.282);
      b.add(ball, bronze, brass, -2.767, y, z, 0.038, 0.04, 0.038);
    }
  }
  for (let k = 0; k < 23; k++) {
    const d = -6.43 + k * 0.229;
    b.b(chestnut, k % 3 === 1 ? 0x65381c : 0x8b5a32, -2.66, 3.51, d, 0.627, 0.16, 0.19, 0, 0, 0.27);
    b.b(metal, iron, -2.378, 3.46, d, 0.102, 0.196, 0.207, 0, 0, 0.27);
    b.add(ball, bronze, brass, -2.325, 3.48, d, 0.025, 0.026, 0.026);
    b.b(chestnut, 0x54331e, -4.23, 1.812, d, 0.104, 3.15, 0.221);
  }
  b.finish(hut);
  shade(hut, -3.8, 0.209, -4.31, 2.71, 3.2, 0.79);
  return frame;
}
