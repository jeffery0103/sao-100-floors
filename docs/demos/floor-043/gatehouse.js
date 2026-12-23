import { gateRelief, batter } from './ornament.js';
import { apron } from './layout.js';
import { hammered, weather, breaker } from './maritime.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  mesh,
  group,
  Batch,
  metal,
  matte,
  round,
  post,
  ring,
  ball,
  iron,
  emblem,
} from './kit.js';
import { paint, bronze, brass, quay, disk, sphere, shade } from './artisan.js';

const salt = paint('salt', 24, 0.84, 0.04, { nx: 10, ny: 14, depth: 0.28 });
const forge = paint('forge', 7, 0.61, 0.72, { depth: 0.087 });
const filigree = hammered();
weather(filigree, 'iron');
weather(forge, 'iron');
weather(salt, 'stone');
weather(quay, 'stone');
tide(salt);
tide(quay);
const nut = new T.CylinderGeometry(1, 1, 1, 6);
function bolt(b, x, y, z, r) {
  b.add(post, metal, 0x362720, x, y, z, r * 1.29, r * 0.46, r * 1.29, 0, pi / 2);
  b.add(sphere, bronze, 0xf2b675, x, y, z + r * 0.19, r, r, r * 0.76);
}
function archivolt(b, r, w, d, tint, mat) {
  const n = 35;
  for (let j = 0; j < n; j++) {
    const a = (pi * (j + 0.5)) / n;
    b.b(mat, tint, cos(a) * r, 27 + sin(a) * r, 65 + d / 2, w, (pi * r) / n - 0.024, d, 0, 0, a);
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 12; j++) b.b(mat, tint, s * r, 1.125 + j * 2.25, 65 + d / 2, w, 2.232, d);
}
function leaf(parent, s) {
  const g = group(parent),
    b = new Batch();
  b.b(forge, 0x372720, s * 8, 22, 58, 16, 44, 1);
  // 獨立鑄板、拼縫與雙列鉚釘。
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 9; j++) {
      const x = s * (2 + i * 4),
        y = 2.5 + j * 5;
      b.b(filigree, (j + i) % 3 ? 0x9e7246 : 0x93603b, x, y, 58.58, 3.964, 4.956, 0.24);
      for (let k of [-1, 1]) for (let h of [-1, 0, 1]) bolt(b, x + k * 1.59, y + h * 1.97, 58.72, 0.245);
      for (let k = 0; k < 4; k++) {
        const a = pi / 4 + (pi / 2) * k;
        b.b(bronze, 0xbe8a4b, x + cos(a) * 0.75, y + sin(a) * 0.75, 58.735, 0.065, 1.49, 0.045, 0, 0, a);
      }
    }
  for (let j = 0; j < 8; j++) {
    const y = j * 5 + 0.21;
    b.b(forge, 0x473627, s * 8, y, 58.79, 16, 0.35, 0.23);
    b.b(bronze, 0xba8152, s * 8, y + 0.145, 58.941, 16, 0.065, 0.091);
    for (let x = 1.5; x < 16; x += 1.5) bolt(b, s * x, y, 58.94, 0.091);
  }
  b.b(bronze, 0x9b6b39, s * 0.425, 22, 59, 0.819, 44, 0.66);
  for (let j = 0; j < 23; j++) bolt(b, s * 0.43, j * 1.89 + 1.3, 59.34, 0.28);
  b.b(forge, 0x342a22, s * 14.31, 14, 59, 1.35, 28, 0.68);
  for (let y of [4, 9, 18, 25]) {
    b.add(round, bronze, 0x61341f, s * 14.29, y, 59.45, 0.85, 2.12, 0.85);
    for (let k = -2; k <= 2; k++)
      b.add(round, metal, k % 2 ? 0xe3a25e : 0x37271d, s * 14.29, y + k * 0.39, 59.45, 1.04, 0.17, 1.04);
  }
  // 轉軸的輪緣、止推墊片和青銅箍。
  for (const y of [4, 9, 18, 25])
    for (const k of [-1, 1]) {
      b.add(round, bronze, 0xc4844d, s * 14.29, y + k * 1.04, 59.45, 1.17, 0.21, 1.17);
      b.add(round, metal, brass, s * 14.29, y + k * 1.18, 59.45, 1.02, 0.085, 1.02);
    }
  for (let y of [2, 6.3, 13.5, 21.5, 29.2]) {
    b.b(forge, 0x342819, s * 13.84, y, 60, 4.1, 1.22, 0.7);
    b.b(bronze, 0xd49b57, s * 13.84, y, 60.37, 3.88, 0.93, 0.22);
    b.b(forge, 0x35221b, s * 13.84, y, 60.48, 3.53, 0.69, 0.19);
    for (let j of [12.6, 13.84, 15.08]) bolt(b, s * j, y, 60.66, 0.295);
    b.add(ring, metal, brass, s * 12.4, y - 0.4, 60.8, 0.32, 0.52, 0.32, 0, 0, s * 0.65);
  }
  // 長鉸鏈外緣的鍛鐵卷草和鑄造螺帽。
  for (const y of [2, 6.3, 13.5, 21.5, 29.2]) {
    for (const d of [-1, 1]) {
      b.beam(forge, 0x36251c, [s * 12.82, y, 60.62], [s * 11.31, y + d * 0.72, 60.64], 0.21);
      b.add(ring, bronze, 0xdb9952, s * 11.37, y + d * 0.498, 60.68, 0.44, 0.374, 0.52);
      bolt(b, s * 11.37, y + d * 0.498, 60.723, 0.163);
    }
    b.add(nut, bronze, brass, s * 12.26, y, 60.762, 0.41, 0.18, 0.41, 0, pi / 2);
  }
  for (let k = 1; k < 4; k++) {
    const x = s * k * 4;
    b.b(forge, 0x42342b, x, 18, 58.865, 0.149, 36, 0.12);
    for (let j = 0; j < 7; j++) bolt(b, x, 2.58 + j * 5, 58.98, 0.125);
  }
  gateRelief(b, s, forge);
  b.finish(g);
  return g;
}
export function gatehouse(root) {
  const enamel = [];
  const b = new Batch();
  const wall = salt.clone();
  wall.color.set(0xedd3b2);
  wall.side = T.DoubleSide;
  wall.customProgramCacheKey = salt.customProgramCacheKey;
  wall.onBeforeCompile = salt.onBeforeCompile;
  const shape = new T.Shape();
  shape.moveTo(-22, 0);
  shape.lineTo(-16, 0);
  shape.lineTo(-16, 27);
  shape.absarc(0, 27, 16, pi, 0, true);
  shape.lineTo(16, 0);
  shape.lineTo(22, 0);
  shape.lineTo(22, 62);
  shape.lineTo(-22, 62);
  shape.closePath();
  mesh(
    root,
    new T.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 40 }),
    wall,
    0,
    0,
    59,
  ).castShadow = true;
  for (const [r, w, d, t] of [
    [16.34, 0.66, 0.72, 0xb59577],
    [17.29, 1.21, 1.27, 0xffebca],
    [18.37, 0.89, 0.82, 0xe7c6a2],
    [19.42, 1.2, 1.22, 0xffdfbc],
    [20.84, 1.62, 1.96, 0xf9d5ad],
    [21.84, 0.38, 1.59, 0xeacaa3],
  ])
    archivolt(b, r, w, d, t, salt);
  // 拱背鑲邊與門框內沿。
  const bend = new T.TorusGeometry(15.9, 0.34, 10, 80, pi);
  for (let z of [59.5, 61.1, 64.7]) {
    b.add(bend, bronze, z === 61.1 ? 0xd19861 : 0x443226, 0, 27, z, 1, 1, 1);
    for (const s of [-1, 1]) b.b(bronze, 0x70492b, 15.92 * s, 13.5, z, 0.68, 27, 0.71);
  }
  for (let j = 0; j <= 50; j++) {
    const a = (j * pi) / 50;
    bolt(b, 15.45 * cos(a), 27 + 15.45 * sin(a), 59.55, 0.162);
  }
  for (let i = 0; i < 5; i++) {
    const x = 8.03 * (i - 2);
    b.add(round, bronze, 0x805335, x, 53.86, 65.35, 3.84, 0.7, 3.84, 0, pi / 2);
    for (const [r, t, mat] of [
      [3.79, 0.087, bronze],
      [3.51, 0.08, metal],
      [3.24, 0.103, bronze],
    ]) {
      b.add(new T.TorusGeometry(r, t, 8, 64), mat, brass, x, 53.86, 66.3, 1, 1, 1);
    }
    const seal = emblem(root, i, x, 53.86, 66.27, 3.075, false, true);
    seal.emissiveMap = seal.map;
    seal.emissive.set(0xffffff);
    seal.emissiveIntensity = 0;
    enamel.push(seal);
    for (let j = 0; j < 12; j++)
      bolt(b, x + 3.337 * cos((j * pi) / 6), 53.86 + 3.337 * sin((j * pi) / 6), 66.35, 0.066);
  }
  const flanks = group(root);
  b.finish(root);
  for (const s of [-1, 1]) {
    for (const [x, z] of [
      [23.2, 64.92],
      [35, 55.15],
    ]) {
      b.b(salt, 0xe3c29c, s * x, 31, z - 2.55, 4.73, 62, 6.3);
      b.b(forge, 0xa1774a, s * x, 31, z + 0.45, 3.46, 62, 1.47);
      for (const d of [-1, 1]) b.b(bronze, 0xb17b49, s * x + d * 1.6, 31, z + 1.27, 0.24, 62, 0.32);
      for (let j = 0; j < 29; j++) {
        bolt(b, x * s, j * 2.13 + 0.62, z + 1.22, 0.419);
        for (let d of [-1, 1]) bolt(b, s * x + d * 1.23, j * 2.13 + 0.62, z + 1.22, 0.141);
      }
      for (let y of [12.9, 36.5, 55]) {
        for (const edge of [-1, 1])
          b.b(forge, 0x392a18, s * x, y + edge * 1.156, z + 1.05, 4.814, 0.254, 1.84);
        b.b(bronze, 0xd99a50, s * x, y, z + 0.69, 4.86, 2.15, 2.1);
        for (let d of [-1, 0, 1]) bolt(b, s * x + d * 1.53, y, z + 1.81, 0.386);
      }
    }
  }
  const slots = new Batch();
  for (const s of [-1, 1]) {
    // 牆面順切線開窄窗，外沿放射拱石。
    const bay = group(flanks, 0.797 * s, 45.8 * s, 0, 44.86);
    for (const y of [16, 38]) {
      slots.b(matte, 0x170f0d, 0, y, 0.09, 3.6, 10, 0.34);
      slots.add(round, matte, 0x170f0d, 0, y + 5, 0.09, 1.8, 0.34, 1.8, 0, pi / 2);
      for (const k of [-1, 1]) slots.b(salt, 0xe3ccb2, k * 1.99, y, 0.32, 0.44, 10, 0.69);
      for (let k = 0; k < 13; k++) {
        const a = (pi * (k + 0.5)) / 13;
        slots.b(salt, 0xf2d4ac, 2 * cos(a), y + 5 + 2 * sin(a), 0.32, 0.48, 0.46, 0.69, 0, 0, a);
      }
      slots.b(salt, 0xf2d4ac, 0, y - 5, 0.42, 4.55, 0.5, 1.02);
    }
    slots.finish(bay);
  }
  // 外牆腳的收分與拋石基座避開正面門洞。
  const foot = new T.CylinderGeometry(64.04, 67.71, 16, 192, 14, true, 0.424, tau - 0.848);
  const rocks = foot.attributes.position,
    chip = random(839);
  for (let i = 0; i < rocks.count; i++) {
    const stratum = 1 - foot.attributes.uv.getY(i);
    const r = 1 + stratum * (chip() - 0.42) * 0.013;
    rocks.setXYZ(
      i,
      rocks.getX(i) * r,
      rocks.getY(i) + stratum * (chip() - 0.5) * 0.33,
      rocks.getZ(i) * r,
    );
  }
  foot.computeVertexNormals();
  b.add(foot, quay, 0xe1bf98, 0, 3.36, 0, 1, 1, 1);
  const spray = breaker(root);
  batter(b, quay);
  b.finish(flanks);
  // 正面平台由半圓、徑向壓頂石與短階組成。
  b.add(disk, quay, 0xd5aa7f, 0, -2.65, apron.center, apron.radius, 5.36, apron.depth);
  for (let j = -19; j <= 19; j++) {
    const a = (j * pi) / 40;
    if (Math.abs(j) < 4) continue;
    b.b(
      quay,
      0xb79b7e,
      (apron.radius - 0.37) * sin(a),
      -1.18,
      60 + 21.54 * cos(a),
      3.05,
      2.51,
      1.75,
      Math.atan2(sin(a) * apron.depth, cos(a) * apron.radius),
    );
  }
  for (let j = 0; j < 5; j++) {
    b.b(quay, 0xb59372, 0, -0.414 - j * 0.782, 81.9 + j * 1.76, 2 * apron.stair, 0.828, 2.1);
    b.b(quay, 0xd3af93, 0, -0.096 - j * 0.782, 82.86 + j * 1.76, 2 * apron.stair, 0.17, 0.28);
  }
  // 每級踏面收邊，立面保留交錯石縫與細小缺口。
  const worn = random(630);
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * apron.stair * 0.2;
      b.b(
        quay,
        [0xc09a71, 0xd5ae8b, 0x967152][(i + j * 2) % 3],
        x,
        -0.48 - j * 0.782,
        82.98 + j * 1.76,
        apron.stair * 0.2 - 0.026,
        0.695,
        0.14 + worn() * 0.076,
      );
    }
  }
  // 表面的淺色壓頂石與下方浸水的基座用不同的毛面。
  for (let j = -19; j <= 19; j++) {
    if (Math.abs(j) < 4) continue;
    const a = (j * pi) / 40,
      theta = Math.atan2(sin(a) * apron.depth, cos(a) * apron.radius);
    b.b(
      quay,
      [0xe2be95, 0xdeb389, 0xf1c696, 0xc69c75, 0xe3c7a2][Math.floor(worn() * 5)],
      (apron.radius - 0.3) * sin(a),
      -0.256 + (worn() - 0.5) * 0.065,
      60 + (21.5 + worn() * 0.125) * cos(a),
      3.03 + worn() * 0.08,
      0.58 + worn() * 0.013,
      1.94 + worn() * 0.28,
      theta + (worn() - 0.5) * 0.028,
    );
    b.b(
      quay,
      worn() < 0.45 ? 0x907a5e : 0x837454,
      apron.radius * sin(a),
      -2.76,
      60 + (21.94 + worn() * 0.12) * cos(a),
      3.15,
      3.32,
      2 + worn() * 0.32,
      theta,
      0.13 + worn() * 0.04,
    );
  }
  const lathe = new T.LatheGeometry(
    [
      [0, 0],
      [2.2, 0],
      [2.2, 0.41],
      [1.56, 0.52],
      [1.23, 0.91],
      [1.07, 1.74],
      [1.22, 2.67],
      [1.93, 2.94],
      [2.01, 3.32],
      [1.75, 3.67],
      [1, 3.94],
      [0, 4.01],
    ].map((p) => new T.Vector2(...p)),
    48,
  );
  for (let s of [-1, 1]) {
    const x = 27.75 * s;
    for (let i = 0; i < 8; i++) {
      b.add(round, metal, 0xbd7f41, x, 0.33 + i * 0.052, 71, 2.51 - i * 0.055, 0.055, 2.51 - i * 0.055);
    }
    b.add(lathe, bronze, 0xd08b51, x, 0.03, 71, 1.23, 1.21, 1.23);
    for (let j = 0; j < 10; j++) {
      const a = (j * tau) / 10;
      b.add(nut, metal, 0xa87546, x + 2.09 * cos(a), 0.59, 71 + 2.09 * sin(a), 0.224, 0.24, 0.224);
    }
    shade(root, x, 0.12, 71, 8, 8, 0.8);
  }
  b.finish(root);
  const doors = [leaf(root, -1), leaf(root, 1)];
  return { doors, spray, flanks, enamel };
}

// 潮線以上的褐色水痕、含鹽晶斑及藻苔，依塔基的空間高度分佈。
export function tide(mat) {
  const setup = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + 'tide';
  mat.onBeforeCompile = (s) => {
    setup(s);
    s.vertexShader =
      'varying vec3 stonePoint;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    vec4 stoneLocal=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      stoneLocal=instanceMatrix*stoneLocal;
    #endif
    stonePoint=(modelMatrix*stoneLocal).xyz;`,
      );
    s.fragmentShader =
      'varying vec3 stonePoint;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec2 uvP=vec2(stonePoint.x+stonePoint.z*.4,stonePoint.y);
    float roughStone=texture2D(bumpMap,vBumpMapUv*3.7).r;
    float streak=texture2D(bumpMap,uvP*vec2(.32,.062)).r;
    vec2 mineralUV=vec2(uvP.x+stonePoint.z*.38,uvP.y);
    float drip=fbm(mineralUV*vec2(1.67,.113));
    float chips=noise(mineralUV*21.);
    float stain=fbm(mineralUV*vec2(.77,.44)+chips*.22);
    float edgeTide=1.-smoothstep(-.7,16.8,stonePoint.y+21.*(drip-.46)+roughStone*3.-3.);
    diffuseColor.rgb*=mix(vec3(1.15,1.11,1.04),vec3(.54,.33,.15),smoothstep(.47,.72,stain+.32*(chips-.5)));
    diffuseColor.rgb+=.19*smoothstep(.62,.92,stain*.62+chips*.38);
    float upFace=abs(normalize(cross(dFdx(stonePoint),dFdy(stonePoint))).y);
    float moss=edgeTide*(1.-.83*upFace);
    float brine=smoothstep(.53,.71,roughStone+.15*(streak-.62));
    moss=clamp(moss*1.27+(brine-.5)*.6*edgeTide,0.,1.);
    float seaSalt=smoothstep(.77,.94,roughStone+.38*(streak-.55));
    diffuseColor.rgb*=max(vec3(.29),vec3(1.+(roughStone-.65)*.9+(streak-.65)*.88));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.071,.087,.015)*(.44+roughStone*.84),moss*(.73+.21*streak));
    float lichen=texture2D(bumpMap,uvP*vec2(.47,.36)).r;
    float lip=(1.-upFace)*(1.-smoothstep(-1.79,.12,stonePoint.y+.85*(streak-.58)));
    float mossCover=lip*smoothstep(.43,.71,lichen*.63+roughStone*.37);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.017,.023,.006),vec3(.22,.18,.044),roughStone*lichen),mossCover);
    diffuseColor.rgb+=edgeTide*(seaSalt*.46+smoothstep(.68,.84,stain*.6+chips*.4)*.64)+lip*.22*smoothstep(.66,.86,roughStone);
    float splash=fbm(mineralUV*vec2(4.7,2.47)+drip*1.42);
    float veins=1.-smoothstep(.013,.087,abs(splash-.49));
    float tideLine=(1.-upFace)*smoothstep(.15,.8,edgeTide);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.027,.043,.009),tideLine*smoothstep(.25,.64,lichen+drip*.24)*.65);
    diffuseColor.rgb+=tideLine*(.27*veins*smoothstep(.51,.78,chips)+.26*smoothstep(.58,.74,splash));
    float crust=fbm(mineralUV*vec2(6.72,2.37)+chips*.58);
    float tracks=fbm(mineralUV*vec2(4.1,.161)+.22*crust);
    float brown=smoothstep(.55,.72,tracks*.63+stain*.37);
    diffuseColor.rgb*=1.-(1.-upFace)*brown*vec3(.41,.62,.69);
    float waterMark=stonePoint.y+1.71*(tracks-.46)+1.33*(stain-.49);
    float wetBand=(1.-upFace)*(1.-smoothstep(-2.72,.73,waterMark));
    float algae=smoothstep(.32,.65,crust*.64+chips*.19+drip*.17);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.019,.028,.007),vec3(.133,.095,.027),crust),wetBand*(.19+.62*algae));
    float lime=smoothstep(.52,.706,crust*.47+chips*.4+tracks*.13);
    diffuseColor.rgb+=vec3(.56,.52,.44)*lime*(.18+edgeTide*.36+wetBand*.34)*(1.-upFace);
    float calcite=smoothstep(.485,.696,tracks*.74+chips*.27);
    diffuseColor.rgb+=vec3(.229,.212,.16)*calcite*(1.-upFace)*(.1+.91*edgeTide);
    diffuseColor.rgb*=1.+upFace*(.18*chips-.1);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.15,edgeTide*.94);`,
        );
  };
  return mat;
}
