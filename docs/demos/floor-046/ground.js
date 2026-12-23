// 第 46 層｜院牆外地面：草地＋碎石小徑＋濕潤泥土的混合（splat），三組 Poly Haven CC0 PBR 貼圖。
//   草地 sparse_grass（textures/grass_*）、碎石 gravel_floor_02（textures/gravel_*）、泥土 brown_mud_02（textures/mud_*）。
// 近處一張 2.5 m 格的網格（法線貼圖要小三角形才準），遠處一張大平面只用顏色。院內、方池明渠、牆外大池由 shader 挖掉。
// 碎石小徑：繞院牆外一圈（東西離牆 12 m、北面 18 m）＋接到門前石板路；濕泥：牆腳滴水線、大池北岸、低窪處（雜訊斑塊）。
import * as THREE from 'three';
import { COURT, WATERGATE } from './config.js';

const NEAR = { x0: -200, x1: 200, z0: -230, z1: 46, cell: 2.5 };   // 近景網格範圍（南界 = 牆外大池北岸）
// 碎石小徑中線（x, z 成對），寬 GRAVEL_W
const PX = COURT.x + 12, PZN = COURT.zN - 18, PZS = 40;   // 離東西牆 12 m、北牆 18 m（讓出牆外第一排竹叢）
export const GRAVEL_PATHS = [
  [[-3.4, PZS], [-PX, PZS], [-PX, PZN], [PX, PZN], [PX, PZS], [3.4, PZS]],      // 繞院一圈，南段接到門前石板路兩側
  [[-PX, -20], [-PX - 30, -34], [-PX - 62, -40]],                                 // 西側岔出一條往竹林
  [[PX, 4], [PX + 26, 14], [PX + 58, 12]],                                        // 東側岔出一條往柳岸
];
const GRAVEL_W = 1.6;   // 半寬（m）
// 點到碎石小徑中線的最短距離（種樹時避開路面）
export function distToGravel(x, z) {
  let d = Infinity;
  for (const line of GRAVEL_PATHS) for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

function segGLSL() {
  const segs = [];
  for (const line of GRAVEL_PATHS) for (let i = 0; i < line.length - 1; i++) segs.push([...line[i], ...line[i + 1]]);
  return { n: segs.length, list: segs.map((s) => `vec4(${s.map((v) => v.toFixed(2)).join(', ')})`).join(', ') };
}

export function buildOuterGround({ root, tex, noise, sunDir }) {
  const T = (name, srgb) => tex(`./textures/${name}.webp`, srgb, 1);
  const set = (k) => ({ d: T(`${k}_diff`, true), n: T(`${k}_nor`, false), r: T(`${k}_rough`, false) });
  const grass = set('grass'), gravel = set('gravel'), mud = set('mud');
  const S = segGLSL();
  const mat = new THREE.MeshStandardMaterial({ map: grass.d, normalMap: grass.n, roughnessMap: grass.r, roughness: 1, metalness: 0, color: 0xffffff });
  const hole = `bool bxHole(vec2 p) {
    if (abs(p.x) < ${(COURT.x + 0.15).toFixed(2)} && p.y > ${(COURT.zN - 0.15).toFixed(2)} && p.y < ${COURT.zS.toFixed(2)}) return true;            // 院內（方磚）
    if (p.x > ${(WATERGATE.x0 - 0.05).toFixed(2)} && p.x < ${(WATERGATE.x1 + 0.05).toFixed(2)} && p.y > ${COURT.zS.toFixed(2)} && p.y < ${WATERGATE.outerZ.toFixed(2)}) return true;   // 明渠
    if (abs(p.x) < 130.0 && p.y > ${(WATERGATE.outerZ - 0.2).toFixed(2)} && p.y < ${(WATERGATE.outerZ + 120).toFixed(2)}) return true;                // 牆外大池
    return false; }`;
  const head = `uniform sampler2D uNoise, uGravD, uGravN, uGravR, uMudD, uMudN, uMudR; varying vec2 vGW;
const int NSEG = ${S.n}; const vec4 SEGS[${S.n}] = vec4[${S.n}](${S.list});
float sdSeg(vec2 p, vec4 s) { vec2 a = s.xy, b = s.zw, pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
${hole}
float gW = 0.0, mW = 0.0;`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: noise }, uGravD: { value: gravel.d }, uGravN: { value: gravel.n }, uGravR: { value: gravel.r }, uMudD: { value: mud.d }, uMudN: { value: mud.n }, uMudR: { value: mud.r } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <map_fragment>', `{
  vec2 p = vGW; if (bxHole(p)) discard;
  float macro = texture2D(uNoise, p / 53.0).r, fine = texture2D(uNoise, p / 7.0 + 0.31).r, mid = texture2D(uNoise, p / 19.0 + 0.63).r;
  float d = 1e5; for (int i = 0; i < NSEG; i++) d = min(d, sdSeg(p, SEGS[i]));
  gW = 1.0 - smoothstep(${GRAVEL_W.toFixed(2)} - 0.35, ${GRAVEL_W.toFixed(2)} + 0.45, d + (fine - 0.5) * 0.9);
  // 濕泥：牆腳滴水線（離牆 0–1.6 m）、大池北岸（z > 40）、低窪斑塊（中尺度雜訊）、碎石路肩
  vec2 q = abs(p - vec2(0.0, ${((COURT.zN + COURT.zS) / 2).toFixed(2)})) - vec2(${COURT.x.toFixed(2)}, ${((COURT.zS - COURT.zN) / 2).toFixed(2)});
  float dw = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float drip = 1.0 - smoothstep(0.4, 1.9, dw + (fine - 0.5) * 0.8);
  float shore = smoothstep(${(WATERGATE.outerZ - 7).toFixed(1)}, ${(WATERGATE.outerZ - 1).toFixed(1)}, p.y + (mid - 0.5) * 4.0) * step(abs(p.x), 132.0);
  float patches = smoothstep(0.7, 0.8, mid * 0.65 + macro * 0.45 + fine * 0.12);
  float verge = (1.0 - smoothstep(${GRAVEL_W.toFixed(2)} + 0.3, ${GRAVEL_W.toFixed(2)} + 1.4, d)) * smoothstep(0.45, 0.6, fine);
  mW = clamp(max(max(drip, shore), max(patches, verge * 0.7)), 0.0, 1.0) * (1.0 - gW);
  vec3 cG = mix(texture2D(map, vMapUv / 2.2).rgb, texture2D(map, vMapUv / 7.9 + 0.5).rgb, 0.45) *   // 兩種尺度混合，高空看不出重複格
     mix(vec3(0.72, 1.55, 2.0), vec3(0.86, 1.78, 2.3), macro * 0.7 + fine * 0.3);   // 草：原圖平均 (80,61,21) 偏枯黃，往仲春嫩綠拉
  vec3 cR = texture2D(uGravD, vMapUv / 2.0 + 0.17).rgb * vec3(0.7, 0.69, 0.66) * mix(0.88, 1.04, mid);   // 碎石：壓暗到溪石灰
  vec3 cM = texture2D(uMudD, vMapUv / 2.6 + 0.43).rgb * vec3(0.78, 0.76, 0.72);                               // 濕泥：壓暗
  vec3 c = mix(mix(cG, cM, mW), cR, gW);
  diffuseColor.rgb *= c;
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
{ float rg = texture2D(roughnessMap, vMapUv / 2.2).g, rr = texture2D(uGravR, vMapUv / 2.0 + 0.17).g, rm = texture2D(uMudR, vMapUv / 2.6 + 0.43).g * 0.62;   // 濕泥偏亮面
  roughnessFactor *= mix(mix(rg, rm, mW), rr, gW); }`)
      .replace('#include <normal_fragment_maps>', `{
  vec3 nG = texture2D(normalMap, vMapUv / 2.2).xyz * 2.0 - 1.0, nR = texture2D(uGravN, vMapUv / 2.0 + 0.17).xyz * 2.0 - 1.0, nM = texture2D(uMudN, vMapUv / 2.6 + 0.43).xyz * 2.0 - 1.0;
  vec3 mapN = normalize(mix(mix(nG, nM * vec3(0.7, 0.7, 1.0), mW), nR * vec3(1.2, 1.2, 1.0), gW)); mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
}`);
  };
  mat.customProgramCacheKey = () => 'f046-outer-ground-v1';

  // 近景網格：UV = 世界公尺（x, -z），所以貼圖尺寸在 shader 裡用「幾公尺一張」表示
  const w = NEAR.x1 - NEAR.x0, l = NEAR.z1 - NEAR.z0;
  const g = new THREE.PlaneGeometry(w, l, Math.round(w / NEAR.cell), Math.round(l / NEAR.cell)).rotateX(-Math.PI / 2);
  g.translate((NEAR.x0 + NEAR.x1) / 2, 0, (NEAR.z0 + NEAR.z1) / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), -pos.getZ(i));
  const near = new THREE.Mesh(g, mat); near.position.y = -0.02; near.receiveShadow = true; near.name = 'outer-ground'; root.add(near);

  // 遠景：大平面（挖掉近景範圍、牆外大池與大池兩側）；只用顏色，不用法線貼圖（1.8 km 大三角形的螢幕導數切線會失準）
  const farMat = new THREE.MeshStandardMaterial({ map: tex('./textures/grass_diff.webp', true, 1 / 2.2), roughness: 1 }); farMat.color.setRGB(0.95, 1.45, 1.75);   // 與近景草同色調
  farMat.map.anisotropy = 4;
  const os = new THREE.Shape(); os.moveTo(-900, 900); os.lineTo(900, 900); os.lineTo(900, -900); os.lineTo(-900, -900); os.closePath();
  const pz1 = WATERGATE.outerZ + 120;
  const hp = [[NEAR.x0, NEAR.z0], [NEAR.x1, NEAR.z0], [NEAR.x1, pz1], [NEAR.x0, pz1]];   // 近景網格＋大池＋大池兩側
  const oh = new THREE.Path(); hp.forEach(([x, z], i) => (i ? oh.lineTo(x, -z) : oh.moveTo(x, -z))); oh.closePath(); os.holes.push(oh);
  const fg = new THREE.ShapeGeometry(os).rotateX(-Math.PI / 2);
  { const p2 = fg.attributes.position, u2 = fg.attributes.uv; for (let i = 0; i < p2.count; i++) u2.setXY(i, p2.getX(i), -p2.getZ(i)); }
  const far = new THREE.Mesh(fg, farMat); far.position.y = -0.03; far.receiveShadow = true; far.name = 'outer-land'; root.add(far);
  // 近景網格東西兩側在大池南方（z > 46）還要一塊：大池兩側（|x| 130–200）
  for (const sx of [-1, 1]) {
    const sg = new THREE.PlaneGeometry(70, pz1 - NEAR.z1, 28, Math.round((pz1 - NEAR.z1) / NEAR.cell)).rotateX(-Math.PI / 2);
    sg.translate(sx * 165, 0, (NEAR.z1 + pz1) / 2);
    const p3 = sg.attributes.position, u3 = sg.attributes.uv; for (let i = 0; i < p3.count; i++) u3.setXY(i, p3.getX(i), -p3.getZ(i));
    const m = new THREE.Mesh(sg, mat); m.position.y = -0.02; m.receiveShadow = true; m.name = 'outer-ground-' + (sx < 0 ? 'w' : 'e'); root.add(m);
  }
  return { mat, near, far };
}
