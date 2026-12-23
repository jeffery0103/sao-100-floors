// 第 46 層｜無字殿前場景：南宋簡約宮苑的殿前庭院。
// 構圖（馬遠、夏圭「一角半邊」）：殿居北岸正中，方池占前景大片留白水面；三面粉牆黛瓦圍合，牆外竹林、垂柳越過牆頭；
// 遠山只是霧中層疊的淡剪影。殿前依規格不種植物：植物只在照影亭（黑松）、待晴亭（芭蕉）旁與牆外。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildOuterGround, distToGravel } from './ground.js';
import { POND, HALL, PAV, PAL, LANTERN_EDGE, COURT, WATERGATE, lanternPos, lanternDir, lanternReach } from './config.js';
import { buildCourt } from './court.js';
import { buildGallery, galleryRects } from './gallery.js';
import { createUpper } from './upper.js';
import { createPond } from './pond.js';
import { createTelegraph, createParticles } from './fx.js';
import { RAMP } from './boss.js';

export { COURT };                                                       // 院落範圍改在 config.js（無字殿院）
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(62));
const FOG_COLOR = 0xd3d8d3;

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// 燈籠編號：不再浮字。每座燈籠旁立一根素木樁（木架），樁身兩面淺刻宋代縱式算籌記數：
// 一＝丨、二＝‖、三＝|||、四＝||||、五＝|||||、六＝丄（上一橫當五、下一豎當一）。
// 刻痕是貼在樁面上的薄片：alphaMap 只露出槽，槽色比木頭暗一階，法線貼圖做出槽壁的明暗；刻痕高約 12 cm，6 m 內看得清。
const TALLY_PX = 128, TALLY_M = 0.15;                                   // 貼片 128 px = 15 cm 見方
function tallyStrokes(n) {   // 回傳刻痕矩形（像素，左上原點）：[x, y, w, h]
  const H = 100, y0 = (TALLY_PX - H) / 2, w = 9;                        // 槽寬 9 px ≈ 1.05 cm，槽長 100 px ≈ 11.7 cm
  if (n === 6) return [[TALLY_PX / 2 - 34, y0, 68, w], [TALLY_PX / 2 - w / 2, y0 + 26, w, H - 26]];
  const gap = 15, x0 = TALLY_PX / 2 - ((n - 1) * gap + w) / 2;
  return Array.from({ length: n }, (_, i) => [x0 + i * gap, y0, w, H]);
}
function tallyTextures(n) {
  // 高度場：槽內 0、槽外 1，邊緣斜一點（刀刻 V 槽）
  const S = TALLY_PX, hgt = new Float32Array(S * S).fill(1), strokes = tallyStrokes(n), bev = 3;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let h = 1;
    for (const [sx, sy, sw, sh] of strokes) {
      const dx = Math.max(sx - x, x - (sx + sw), 0), dy = Math.max(sy - y, y - (sy + sh), 0);
      const inX = Math.min(x - sx, sx + sw - x), inY = Math.min(y - sy, sy + sh - y);
      if (dx === 0 && dy === 0) h = Math.min(h, Math.max(0, 1 - Math.min(inX, inY) / bev));
    }
    hgt[y * S + x] = h;
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cc = mk(), nc = mk(), cg = cc.getContext('2d'), ng = nc.getContext('2d');
  const ci = cg.createImageData(S, S), ni = ng.createImageData(S, S), at = (x, y) => hgt[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, h = hgt[y * S + x];
    const v = Math.round(255 * (1 - h));                                  // alphaMap：槽內不透明、槽外全透明（只看綠色通道）
    ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = v; ci.data[i + 3] = 255;
    const gx = (at(x + 1, y) - at(x - 1, y)) * 1.6, gy = (at(x, y + 1) - at(x, y - 1)) * 1.6;
    const len = Math.hypot(gx, gy, 1);
    ni.data[i] = Math.round((-gx / len * 0.5 + 0.5) * 255); ni.data[i + 1] = Math.round((gy / len * 0.5 + 0.5) * 255); ni.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255); ni.data[i + 3] = 255;
  }
  cg.putImageData(ci, 0, 0); ng.putImageData(ni, 0, 0);
  const alpha = new THREE.CanvasTexture(cc); alpha.anisotropy = 4;
  const normal = new THREE.CanvasTexture(nc); normal.anisotropy = 4;
  return { alpha, normal };
}

function skyDome(sunDir) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uZen: { value: new THREE.Color(0xa7bcc2) }, uHor: { value: new THREE.Color(FOG_COLOR) }, uSun: { value: sunDir.clone().normalize() }, uGlow: { value: new THREE.Color(0xfff3e0) } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uZen, uHor, uSun, uGlow; varying vec3 vDir;
      void main() { vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 c = mix(uHor, uZen, pow(h, 0.55));
        float s = max(dot(d, uSun), 0.0); c += uGlow * (pow(s, 12.0) * 0.25 + pow(s, 600.0) * 2.5);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat); m.renderOrder = -100; m.frustumCulled = false; m.name = 'sky-dome'; return m;
}

// 低頻雜訊貼圖（青苔分佈、鋪面大尺度色差用），可平鋪
function noiseTexture(size, seed) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'), img = g.createImageData(size, size), r = rng(seed);
  const oct = [[4, 0.5], [8, 0.25], [16, 0.15], [32, 0.1]], grids = oct.map(([n]) => Array.from({ length: n * n }, r));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    oct.forEach(([n, a], k) => {
      const fx = x / size * n, fy = y / size * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const G = grids[k], at = (i, j) => G[((j % n) * n) + (i % n)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      v += a * ((at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy);
    });
    const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v * 255); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}

// 鋪面材質補丁：大尺度色差（打散方磚重複感）＋牆根、池岸、殿基的青苔過渡。全部用世界座標，不受 UV 影響。
function addGroundWeathering(mat, noise, mossGLSL) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noise };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uNoise; varying vec3 vWPos;
float mossDist(vec2 p) { ${mossGLSL} }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 p = vWPos.xz;
  float macro = texture2D(uNoise, p / 61.0).r, fine = texture2D(uNoise, p / 9.0 + 0.37).r;
  diffuseColor.rgb *= mix(0.86, 1.1, macro);
  float d = mossDist(p);
  float moss = smoothstep(2.6, 0.0, d + (fine - 0.5) * 2.2) * smoothstep(0.25, 0.6, fine * 0.6 + macro * 0.5);
  vec3 mossCol = mix(vec3(0.20, 0.25, 0.13), vec3(0.32, 0.36, 0.19), fine);
  diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, clamp(moss, 0.0, 0.9));
  vMossK = moss;
}`)
      .replace('uniform sampler2D uNoise;', 'uniform sampler2D uNoise; float vMossK = 0.0;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, vMossK);');
  };
}

// 遠山剪影：一張帶山形 alpha 的長條貼圖，底部漸隱成霧
function ridgeTexture(seed, peaks, rough) {
  const W = 2048, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = rng(seed);
  const pts = [];
  const pk = Array.from({ length: peaks }, () => ({ x: r(), h: 0.3 + r() * 0.62, w: 0.04 + r() * 0.1 }));
  const TAU = Math.PI * 2;
  for (let x = 0; x <= W; x += 4) {                               // 首尾相接（可沿圓周平鋪，無接縫）
    const u = x / W; let h = 0.1;
    for (const p of pk) { const du = Math.abs(u - p.x), d = Math.min(du, 1 - du) / p.w; h = Math.max(h, p.h * Math.exp(-d * d * 1.4) * (1 - 0.1 * Math.abs(Math.sin(TAU * 14 * u + p.x * 20)))); }
    h += (Math.sin(TAU * 33 * u + seed) * 0.5 + Math.sin(TAU * 82 * u + seed * 3) * 0.3) * rough;
    pts.push([x, H * (1 - Math.min(0.97, Math.max(0.05, h)))]);
  }
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.62, 'rgba(255,255,255,0.92)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.beginPath(); g.moveTo(0, H); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(W, H); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// 疊石／孤石：擾動的多面體，世界座標三平面貼圖（見 triplanar）
function boulderGeometry(rx, ry, rz, seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position; const r = rng(seed);
  const k = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.16 * Math.sin(x * 3.1 + k[0]) * Math.sin(y * 2.7 + k[1]) + 0.09 * Math.sin(z * 5.3 + k[2] + x * 2) + (r() - 0.5) * 0.05;
    let yy = y; if (yy > 0.55) yy = 0.55 + (yy - 0.55) * 0.35;      // 頂面較平（可落腳、可承亭）
    p.setXYZ(i, x * rx * n, yy * ry * n, z * rz * n);
  }
  g.computeVertexNormals(); return g;
}

// 條狀層石（疊石、駁岸用）：細分立方體加擾動，硬邊著色，呈層理分明的方折石形
function slabGeometry(sx, sy, sz, seed) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3).toNonIndexed(); const p = g.attributes.position; const r = rng(seed);
  const k = [r() * 9, r() * 9, r() * 9], key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`, memo = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), id = key(x, y, z);
    if (!memo.has(id)) {
      const top = y > 0.49 ? 0.06 : 0.16, n = Math.sin(x * 5.1 + k[0]) * Math.sin(z * 4.3 + k[1]) * 0.12 + Math.sin(y * 7 + k[2] + x * 3) * 0.06 + (r() - 0.5) * top;
      const taper = 1 - (y + 0.5) * 0.12;
      memo.set(id, [x * (1 + n) * taper * sx, (y + (y > 0.49 ? (r() - 0.5) * 0.08 : 0)) * sy, z * (1 + n) * taper * sz]);
    }
    p.setXYZ(i, ...memo.get(id));
  }
  g.computeVertexNormals(); return g;
}

// 三平面投影（石頭不用 UV，避免拉伸）
function triplanar(mat, scale) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTriScale = { value: scale };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTriP = (modelMatrix * vec4(transformed, 1.0)).xyz; vTriN = normalize(mat3(modelMatrix) * objectNormal);');
    const tri = (tex) => `(texture2D(${tex}, vTriP.zy * uTriScale) * bw.x + texture2D(${tex}, vTriP.xz * uTriScale) * bw.y + texture2D(${tex}, vTriP.xy * uTriScale) * bw.z)`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTriScale; varying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <map_fragment>', `vec3 bw = pow(abs(normalize(vTriN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  diffuseColor *= ${tri('map')};`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * ${tri('roughnessMap')}.g;`);
  };
  return mat;
}

// meshopt 壓縮的 GLB 頂點是正規化整數（KHR_mesh_quantization），直接 applyMatrix4 會被夾在 [-1, 1]：先解成 Float32
function toFloat(src) {
  const g = new THREE.BufferGeometry(); g.setIndex(src.index ? src.index.clone() : null);
  for (const [k, a] of Object.entries(src.attributes)) {
    const arr = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
  }
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

// 把 GLB 場景（可多個網格）展開成 InstancedMesh 群（同模型大量擺放：牆段、竹叢、柳）
function instanced(src, mats4, opts = {}) {
  const g = new THREE.Group(); src.updateMatrixWorld(true);
  src.traverse((m) => {
    if (!m.isMesh) return;
    const geo = toFloat(m.geometry).applyMatrix4(m.matrixWorld);
    const im = new THREE.InstancedMesh(geo, m.material, mats4.length);
    mats4.forEach((M, i) => im.setMatrixAt(i, M));
    im.castShadow = opts.cast !== false; im.receiveShadow = true; im.frustumCulled = false; g.add(im);
  });
  return g;
}
const TRS = (x, y, z, ry = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));

// 植物葉片卡片：雙面打光不翻法線（法線是球形冠層法線，翻面會讓逆光面發黑）＋前向散射的次表面近似
function foliage(mat, sunDir) {
  if (mat.userData.foliage) return; mat.userData.foliage = true;
  mat.side = THREE.DoubleSide; mat.roughness = Math.max(mat.roughness, 0.85); mat.envMapIntensity = 0.45; mat.transparent = false;
  mat.alphaTest = mat.alphaTest || 0.5; mat.alphaToCoverage = true;          // 沿用 GLB 的 cutoff（細葉 0.35）＋MSAA 覆蓋率：邊緣乾淨、遠處細針葉不消失
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunW = { value: sunDir.clone().normalize() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW;')
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;`)
      // 遠處葉片不消失：alpha 貼圖在 mipmap 裡會被平均到低於 alphaTest，每降一級 mip 把 alpha 放大 32%（alpha-to-coverage 銳化）
      .replace('#include <alphatest_fragment>', `#ifdef USE_MAP
{ vec2 tsz = vec2(textureSize(map, 0)); vec2 ddx = dFdx(vMapUv * tsz), ddy = dFdy(vMapUv * tsz);
  float lod = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy)))); diffuseColor.a *= 1.0 + lod * 0.32; }
#endif
#include <alphatest_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 sunV = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
  float fwd = pow(clamp(dot(normalize(-vViewPosition), sunV), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * (0.03 + 0.4 * fwd); }`);
  };
  mat.needsUpdate = true;
}

export async function buildWorld({ scene, renderer, camera, flags }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = (n) => loader.loadAsync(`./models/${n}.glb`);
  const names = ['hall_wuzi', 'lantern_song', 'pavilion_tingfeng', 'steel_pillar_rock', 'K13', 'K12', 'K02', 'K07', 'K09', 'K10', 'K24', 'K24_b', 'K24_c', 'K25', 'K30', 'K31'];
  const G = Object.fromEntries((await Promise.all(names.map(load))).map((g, i) => [names[i], g]));
  const root = new THREE.Group(); root.name = 'floor-046-world'; scene.add(root);
  const shadowed = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return o; };
  const tl = new THREE.TextureLoader();
  const tex = (path, srgb, rep = 1) => { const t = tl.load(path); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const noise = noiseTexture(256, 4646);

  // ---------- 天空、霧與光（仲春晴日、濕度 72%：天色淡、空氣透視重） ----------
  const sky = skyDome(SUN_DIR); root.add(sky);
  const envScene = new THREE.Scene(); const envSky = skyDome(SUN_DIR); envScene.add(envSky);
  const pm = new THREE.PMREMGenerator(renderer);
  const envRT = pm.fromScene(envScene, 0.02); scene.environment = envRT.texture; scene.environmentIntensity = 0.7;
  pm.dispose(); envSky.geometry.dispose(); envSky.material.dispose();
  scene.fog = new THREE.Fog(FOG_COLOR, 70, 520);

  const hemi = new THREE.HemisphereLight(0xdfe5e2, 0x7a7766, 0.6); root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1de, 3.0);
  sun.position.copy(SUN_DIR).multiplyScalar(110).add(new THREE.Vector3(0, 0, -14)); sun.target.position.set(0, 0, -14);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 5, far: 260 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  root.add(sun, sun.target);

  // ---------- 材質 ----------
  // 條石：沿用 K13 台基的石材貼圖（世界座標 UV，1 張 = 2.73 m）
  let stoneSrc = null; G.K13.scene.traverse((o) => { if (o.isMesh && !stoneSrc) stoneSrc = o.material; });
  const stoneMat = (tint) => {
    const m = stoneSrc.clone(); m.color = new THREE.Color(tint); m.vertexColors = false;   // K13 帶頂點色，程序幾何沒有
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k] = m[k].clone(); m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; m[k].needsUpdate = true; }
    return m;
  };
  // 庭院鋪地：Poly Haven large_floor_tiles_02（CC0，3 m × 3 m 一張 = 方磚每塊約 0.75 m）
  const pave = (n, srgb) => tex(`./textures/paving_${n}.webp`, srgb, 1 / 3);
  const pavingMat = new THREE.MeshStandardMaterial({ map: pave('diff', true), normalMap: pave('nor', false), roughnessMap: pave('rough', false), roughness: 1, color: 0xd9d6cc });
  const wallLine = `float dw = min(min(${COURT.x.toFixed(1)} - abs(p.x), p.y - (${COURT.zN.toFixed(1)})), ${COURT.zS.toFixed(1)} - p.y);
    vec2 hq = abs(p - vec2(${HALL.x.toFixed(1)}, ${((HALL.back + HALL.steps) / 2).toFixed(2)})) - vec2(${(HALL.halfW + 0.2).toFixed(2)}, ${((HALL.steps - HALL.back) / 2 + 0.2).toFixed(2)}); float dh = max(hq.x, hq.y);
    vec2 pq = abs(p - vec2(${POND.x.toFixed(1)}, ${((POND.zN + POND.zS) / 2).toFixed(1)})) - vec2(${(POND.hx + 0.95).toFixed(2)}, ${((POND.zS - POND.zN) / 2 + 0.95).toFixed(2)}); float dp = max(pq.x, pq.y);
    return min(dw, min(dh * 1.8, dp * 2.4));`;
  addGroundWeathering(pavingMat, noise, wallLine);
  // 草地（土丘、南岸）：Poly Haven sparse_grass（CC0）
  const grassMat = new THREE.MeshStandardMaterial({ map: tex('./textures/grass_diff.webp', true, 0.5), normalMap: tex('./textures/grass_nor.webp', false, 0.5), roughnessMap: tex('./textures/grass_rough.webp', false, 0.5), roughness: 1, color: 0xa9ad92 });
  // 自然石（駁岸、疊石、孤石）：Poly Haven rock_pitted_mossy（CC0，1 m 一張），三平面投影
  const rockMat = triplanar(new THREE.MeshStandardMaterial({ flatShading: false, map: tex('./textures/rock_diff.webp', true), normalMap: tex('./textures/rock_nor.webp', false), roughnessMap: tex('./textures/rock_rough.webp', false), roughness: 1, color: 0x8f8d84, normalScale: new THREE.Vector2(1.2, 1.2) }), 1 / 2.2);

  // ---------- 地面：院內全鋪方磚（不種草，規格：院內不植），方池與水門明渠由南面切入；牆外暗草坡（扣掉牆外大池） ----------
  {
    const X = COURT.x, ZN = COURT.zN, ZS = COURT.zS, W0 = WATERGATE.x0, W1 = WATERGATE.x1;
    const pts = [[-X, ZN], [X, ZN], [X, ZS], [W1, ZS], [W1, POND.zS], [POND.hx, POND.zS], [POND.hx, POND.zN], [-POND.hx, POND.zN], [-POND.hx, POND.zS], [W0, POND.zS], [W0, ZS], [-X, ZS]];
    const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath();   // 形狀座標 (x, -z)
    const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
    const paving = new THREE.Mesh(g, pavingMat); paving.receiveShadow = true; paving.name = 'court-paving'; root.add(paving);
    // 牆外地面（草地＋碎石小徑＋濕泥）改由 ground.js 建
  }

  // ---------- 方池：池壁、池底、北東西三面方整條石壓頂、南面自然駁岸 ----------
  const W = POND.hx, ZN = POND.zN, ZS = POND.zS;
  {
    const wallStone = stoneMat(0x6d716b);
    for (const m of ['map', 'normalMap', 'roughnessMap']) if (wallStone[m]) wallStone[m].repeat.set(1 / 2.73, 1 / 2.73);
    const depth = 0.15 - POND.bedY;
    const side = (len, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, depth, 1, 1), wallStone); m.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * depth : v * len; }); m.position.set(x, (0.15 + POND.bedY) / 2, z); m.rotation.y = ry; m.receiveShadow = true; root.add(m); };
    side(W * 2, 0, ZN, 0); side(W * 2, 0, ZS, Math.PI); side(ZS - ZN, -W, (ZN + ZS) / 2, Math.PI / 2); side(ZS - ZN, W, (ZN + ZS) / 2, -Math.PI / 2);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, ZS - ZN).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: PAL.bed, roughness: 1 }));
    bed.position.set(0, POND.bedY, (ZN + ZS) / 2); bed.receiveShadow = true; root.add(bed);
    // 池底卵石與沉石：給觀測者判斷深度的參照
    const r = rng(7), rm = triplanar(rockMat.clone(), 1 / 2.2); rm.color = new THREE.Color(0x5d6a60);
    for (let i = 0; i < 22; i++) {
      const s = 0.6 + r() * 1.5, m = new THREE.Mesh(boulderGeometry(s * 1.3, s * 0.55, s, 100 + i, 1), rm);
      m.position.set((r() - 0.5) * (W * 2 - 4), POND.bedY + 0.15, ZN + 3 + r() * (ZS - ZN - 6)); m.rotation.y = r() * 6.28; m.receiveShadow = m.castShadow = true; root.add(m);
    }

    // 方整條石壓頂：寬 0.9 m、厚 0.35 m（頂面 y = 0.15），逐塊長 1.2–2.1 m，留 1.5 cm 縫，每塊色差
    const copeMat = stoneMat(0xc8c4ba); copeMat.vertexColors = false;
    const blocks = [];
    const run = (x0, z0, x1, z1, skip) => {
      const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len; let t = 0; const r2 = rng(Math.round(x0 * 13 + z0 * 7 + 999));
      while (t < len - 0.05) {
        const L = Math.min(len - t, 1.2 + r2() * 0.9); const c = t + L / 2, x = x0 + dx * c, z = z0 + dz * c;
        if (!skip || !skip(x, z)) blocks.push({ x, z, L: L - 0.015, ry: Math.atan2(-dz, dx), tint: 0.9 + r2() * 0.16 });
        t += L;
      }
    };
    const off = 0.45;                                                       // 條石中線在岸線外 0.45 m
    run(-W - 0.9, ZN - off, W + 0.9, ZN - off, (x) => Math.abs(x) < RAMP.halfW + 0.2);   // 北岸（入水石坡處斷開）
    run(-W - off, ZN, -W - off, ZS, null);                                   // 西岸
    run(W + off, ZN, W + off, ZS, null);                                     // 東岸
    const box = new THREE.BoxGeometry(1, 0.35, 0.9);
    box.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 0.5; });
    const cope = new THREE.InstancedMesh(box, copeMat, blocks.length);
    blocks.forEach((b, i) => { cope.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(b.x, -0.025, b.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.ry), new THREE.Vector3(b.L, 1, 1))); cope.setColorAt(i, new THREE.Color(b.tint, b.tint * 0.99, b.tint * 0.96)); });
    cope.castShadow = cope.receiveShadow = true; cope.name = 'pond-coping'; root.add(cope);

    // 入水石坡（贔屓出入池的路）：北岸正中，兩側夾石
    const sh = new THREE.Shape(); sh.moveTo(RAMP.z0, 0); sh.lineTo(RAMP.z1, -RAMP.depth); sh.lineTo(RAMP.z1, POND.bedY + 0.05); sh.lineTo(RAMP.z0, POND.bedY + 0.05); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: RAMP.halfW * 2, bevelEnabled: false }); rg.rotateY(-Math.PI / 2); rg.translate(RAMP.halfW, 0, 0);
    const rampMat = stoneMat(0x8d8b84); for (const m of ['map', 'normalMap', 'roughnessMap']) if (rampMat[m]) rampMat[m].repeat.set(1 / 2.73, 1 / 2.73);
    const ramp = new THREE.Mesh(rg, rampMat); ramp.receiveShadow = true; ramp.name = 'pond-ramp'; root.add(ramp);
    for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 3.2), copeMat); c.position.set(sx * (RAMP.halfW + 0.35), 0.05, ZN - 0.2); c.castShadow = c.receiveShadow = true; root.add(c); }

    // 南岸自然駁岸：大小湖石沿岸疊放，石根入水
    const r3 = rng(2046);
    for (let x = -W - 1.5; x <= W + 1.5;) {
      const w = 1.4 + r3() * 2.0, hh = 0.5 + r3() * 0.6; x += w * (0.85 + r3() * 0.6);
      if (x > WATERGATE.x0 - 1.2 && x < WATERGATE.x1 + 1.2) continue;               // 水門明渠出池處不疊石
      const m = new THREE.Mesh(slabGeometry(w, hh, 1.4 + r3() * 1.2, 300 + Math.round(x * 10)), rockMat);
      m.position.set(x, -0.75 + hh / 2 + (r3() - 0.3) * 0.3, ZS + 0.1 + r3() * 0.9); m.rotation.y = (r3() - 0.5) * 0.7; m.castShadow = m.receiveShadow = true; root.add(m);
      if (r3() < 0.4) { const t = new THREE.Mesh(slabGeometry(w * 0.6, hh * 0.7, 1.1, 500 + Math.round(x * 10)), rockMat); t.position.set(x + (r3() - 0.5), hh * 0.7, ZS + 1.4 + r3() * 0.8); t.rotation.y = (r3() - 0.5); t.castShadow = t.receiveShadow = true; root.add(t); }
    }
  }

  // ---------- 水面 ----------
  const pond = createPond(renderer, camera, SUN_DIR);
  root.add(pond.mesh);

  // ---------- 殿：北岸正中，殿前不植 ----------
  // 殿放大 1.55 倍、坐上 1.2 m 素石台基（三級踏步），在院內全景裡要有份量；殿後貼北牆，前緣（含踏步）往南多出約 6 m（平台邊界 PLATFORM、池、燈籠不變）
  const hallObj = shadowed(G.hall_wuzi.scene); hallObj.scale.setScalar(HALL.scale); hallObj.position.set(HALL.x, HALL.podiumH, HALL.z); root.add(hallObj);
  {
    const podMat = stoneMat(0xa6a296); for (const k of ['map', 'normalMap', 'roughnessMap']) if (podMat[k]) podMat[k].repeat.set(2, 1);
    const PD = HALL.front - HALL.back, ph = HALL.podiumH;
    const pod = new THREE.Mesh(new THREE.BoxGeometry(HALL.halfW * 2, ph, PD), podMat); pod.position.set(HALL.x, ph / 2, (HALL.front + HALL.back) / 2); root.add(shadowed(pod));
    const capMat = stoneMat(0xb9b5a9);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(HALL.halfW * 2 + 0.24, 0.16, PD + 0.12), capMat); cap.position.set(HALL.x, ph - 0.08, (HALL.front + HALL.back) / 2 + 0.06); root.add(shadowed(cap));   // 階條石壓沿
    const n = 3, sd = (HALL.steps - HALL.front) / n, sw = 7.2;
    for (let i = 0; i < n; i++) { const h = ph * (n - i) / (n + 1); const st = new THREE.Mesh(new THREE.BoxGeometry(sw, h, sd * (i + 1)), capMat); st.position.set(HALL.x, h / 2, HALL.front + sd * (i + 1) / 2); root.add(shadowed(st)); }
    for (const sx of [-1, 1]) { const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.4, ph, HALL.steps - HALL.front), podMat); cheek.position.set(HALL.x + sx * (sw / 2 + 0.2), ph / 2, (HALL.front + HALL.steps) / 2); root.add(shadowed(cheek)); }   // 垂帶
  }

  // ---------- 無字殿院：四面粉牆、Boss 大門、鐵柵水門、牆外柳岸（court.js） ----------
  const waterNormals = tl.load('./textures/waternormals.png'); waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping; waterNormals.repeat.set(6, 6);
  buildOuterGround({ root, tex, noise });
  const court = buildCourt({ root, G, instanced, TRS, stoneMat, rockMat, grassMat, pavingMat, tex, slabGeometry, rng, waterNormals });

  // ---------- 牆外：北面竹林（三種竹叢變體，隨機旋轉縮放），東西與南側垂柳 ----------
  {
    const r = rng(2424), lists = { K24: [], K24_b: [], K24_c: [] };
    const pick = () => { const v = r(); return v < 0.4 ? 'K24' : v < 0.72 ? 'K24_b' : 'K24_c'; };
    const plant = (x, z) => { lists[pick()].push(TRS(x, -0.3, z, r() * 6.28, 0.85 + r() * 0.35, 0.85 + r() * 0.45)); };
    for (let x = -COURT.x - 14; x <= COURT.x + 14; x += 5.2) for (let row = 0; row < 2; row++) plant(x + (row ? 2.6 : 0) + (r() - 0.5) * 3, COURT.zN - 4.5 - row * 6.5 - r() * 3);
    for (const sx of [-1, 1]) for (let z = COURT.zN; z <= -24; z += 7) plant(sx * (COURT.x + 4.5 + r() * 4), z + (r() - 0.5) * 3);
    // 牆外第二圈（俯瞰看得到的範圍）：碎石小徑外側的竹林塊與柳；離路面中線至少 4 m，不進院內
    const ok = (x, z, m = 4) => distToGravel(x, z) > m && !(Math.abs(x) < COURT.x + 3 && z > COURT.zN - 3 && z < COURT.zS + 3) && z < WATERGATE.outerZ - 3;
    const grove = (cx, cz, n, rad) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (ok(x, z)) plant(x, z); } };
    for (const [cx, cz, n, rad] of [[-62, -70, 9, 11], [-58, -30, 7, 9], [-66, 2, 6, 9], [60, -78, 8, 10], [66, -40, 7, 10], [-20, -92, 8, 12], [24, -90, 7, 11], [-92, -48, 6, 10], [94, -20, 5, 9]]) grove(cx, cz, n, rad);
    for (const sx of [-1, 1]) for (let z = -20; z <= 20; z += 8) { const x = sx * (COURT.x + 5.5 + r() * 2.5); if (ok(x, z, 3) && Math.abs(z + 8) > 9) plant(x, z + (r() - 0.5) * 3); }   // 東西牆外第一排往南補齊（避開觀測亭）
    // 牆外植物不投影（陽光在東南，影子落向園外；省下一整趟陰影繪製）
    for (const k of Object.keys(lists)) { const g = instanced(G[k].scene, lists[k], { cast: false }); g.name = `bamboo-${k}`; root.add(g); }
    const willows = [...court.willows];                                     // 柳岸：牆外大池北岸（court.js）＋東西牆外南段＋小徑旁
    for (const sx of [-1, 1]) for (let z = 8; z <= 24; z += 14) willows.push(TRS(sx * (COURT.x + 6 + r() * 3), -0.3, z + (r() - 0.5) * 4, r() * 6.28, 0.95 + r() * 0.3));
    for (const [x, z] of [[-52, 30], [-70, 36], [-88, 30], [54, 28], [72, 36], [90, 26], [-106, 38], [108, 34], [-60, 14], [62, 0]]) { const jx = x + (r() - 0.5) * 4, jz = z + (r() - 0.5) * 3; if (ok(jx, jz)) willows.push(TRS(jx, -0.3, jz, r() * 6.28, 0.95 + r() * 0.3)); }
    const wg = instanced(G.K25.scene, willows, { cast: false }); wg.name = 'willows'; root.add(wg);
  }

  // ---------- 遠景：霧中層疊遠山（多層半透明山形剪影，越遠越淡） ----------
  {
    const layers = [
      { r: 230, h: 46, col: 0x9eaaa5, op: 0.85, seed: 11, peaks: 9, rough: 0.012 },
      { r: 330, h: 74, col: 0xb0bab5, op: 0.7, seed: 23, peaks: 7, rough: 0.01 },
      { r: 460, h: 118, col: 0xc0c8c3, op: 0.55, seed: 37, peaks: 6, rough: 0.008 },
      { r: 620, h: 170, col: 0xcdd3cf, op: 0.42, seed: 53, peaks: 5, rough: 0.006 },
    ];
    layers.forEach((L, i) => {
      const geo = new THREE.CylinderGeometry(L.r, L.r, L.h, 128, 1, true);
      const mat = new THREE.MeshBasicMaterial({ map: ridgeTexture(L.seed, L.peaks, L.rough), color: L.col, transparent: true, opacity: L.op, side: THREE.BackSide, depthWrite: false, fog: false });
      mat.map.repeat.set(3 - (i >> 1), 1); mat.map.offset.x = i * 0.37;
      const m = new THREE.Mesh(geo, mat); m.position.set(0, L.h / 2 - 6 - i * 4, -10); m.renderOrder = -10 + i * -1; m.name = `far-ridge-${i}`; root.add(m);
    });
  }

  // ---------- 六座石燈籠（寫實 GLB，放大 1.6 倍以便辨識）；編號只淺刻在燈籠旁素木樁上（算籌，不浮字） ----------
  const lanterns = [];
  const postMap = (k, srgb) => { const t = tex(`./textures/door_wood_${k}.webp`, srgb, 1); t.repeat.set(0.35, 2.2); return t; };
  const postMat = new THREE.MeshStandardMaterial({ map: postMap('diff', true), normalMap: postMap('nor', false), roughnessMap: postMap('rough', false), roughness: 1, metalness: 0, color: 0xf2e6d2 });   // 素木：比門板淺一階（風化灰白木）
  const POST = { w: 0.16, h: 1.25, carveY: 0.98 };
  const postGeo = new THREE.BoxGeometry(POST.w, POST.h, POST.w), capGeo = new THREE.BoxGeometry(POST.w + 0.05, 0.05, POST.w + 0.05), carveGeo = new THREE.PlaneGeometry(TALLY_M, TALLY_M);
  const PLATFORM_EYE = new THREE.Vector3(0, 0, -32);                    // 平台內側（玩家在殿前平台活動的中心）
  for (let i = 0; i < 6; i++) {
    const p = lanternPos(i), d = lanternDir(i), [ex, ez, nx, nz] = LANTERN_EDGE[i], n = new THREE.Vector3(nx, 0, nz);
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = Math.atan2(-nx, -nz); // 燈籠正面朝池
    const m = shadowed(G.lantern_song.scene.clone(true)); m.scale.setScalar(1.6); g.add(m);
    // 素木樁：立在燈籠側邊（沿池岸切線方向離燈籠 0.45 m），刻痕面一面朝平台內側、一面朝較近的亭子
    const lb = new THREE.Box3().setFromObject(m), t = new THREE.Vector3(-nz, 0, nx);
    const postPos = p.clone().addScaledVector(t, Math.max(lb.max.x, -lb.min.x, lb.max.z, -lb.min.z) + 0.45).addScaledVector(n, 0.1);
    const post = new THREE.Group(); post.name = `lantern-post-${i + 1}`; post.position.copy(postPos); post.rotation.y = g.rotation.y;
    const postMesh = new THREE.Mesh(postGeo, postMat); postMesh.position.y = POST.h / 2; postMesh.castShadow = postMesh.receiveShadow = true; post.add(postMesh);
    const cap = new THREE.Mesh(capGeo, postMat); cap.position.y = POST.h + 0.025; cap.castShadow = cap.receiveShadow = true; post.add(cap);
    const tt = tallyTextures(i + 1);
    const carveMat = new THREE.MeshStandardMaterial({ color: 0x45382a, roughness: 1, metalness: 0, alphaMap: tt.alpha, normalMap: tt.normal, normalScale: new THREE.Vector2(1.2, 1.2), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const faces = [n, n.clone().negate(), t, t.clone().negate()];
    const pav = i < 3 ? PAV.west : PAV.east, toPav = new THREE.Vector3(pav.x - postPos.x, 0, pav.z - postPos.z).normalize();
    const toPlat = PLATFORM_EYE.clone().sub(postPos).setY(0).normalize();
    const best = (dir, skip) => faces.filter((f) => f !== skip).reduce((a, f) => (f.dot(dir) > a.dot(dir) ? f : a));
    const fA = best(toPlat), fB = best(toPav, fA);
    for (const f of [fA, fB]) {
      const c = new THREE.Mesh(carveGeo, carveMat); c.name = `lantern-tally-${i + 1}`;
      c.position.copy(postPos).addScaledVector(f, POST.w / 2 + 0.002).setY(POST.carveY); c.lookAt(c.position.clone().add(f));
      root.add(c);
    }
    root.add(post);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x8fb3ac, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 40), ringMat); ring.rotation.x = -Math.PI / 2;
    ring.position.copy(p).addScaledVector(n, -1.2).setY(0.18); root.add(ring);
    root.add(g);
    const reach = lanternReach(i);
    lanterns.push({ n: i + 1, pos: p, dir: d, normal: n, reach, group: g, ring, ringMat, post,
      stand: p.clone().addScaledVector(n, -1.0),                                 // 坦克站位（燈籠與池岸之間）
      water: new THREE.Vector3(POND.x, POND.waterY, POND.z).addScaledVector(d, reach - 1.4) });
    void ex; void ez;
  }

  // ---------- 北岸欄杆（K12），燈籠前與入水石坡留缺口 ----------
  {
    const mats = [];
    for (let x = -W + 1.8; x <= W - 1.8; x += 3.6) {
      if (Math.abs(x) < RAMP.halfW + 1.8 || lanterns.some((l) => l.normal.z < 0 && Math.abs(l.pos.x - x) < 2.6)) continue;
      mats.push(TRS(x, 0.15, ZN - 0.62, 0));
    }
    root.add(instanced(G.K12.scene, mats));
  }

  // ---------- 臨池雙亭（倚院牆）：照影亭（東院牆，6 m 疊石孤峰 + 牆外黑松）、待晴亭（西院牆，4 m 土丘 + 牆外芭蕉） ----------
  // 孤峰與土丘跨在牆線上、由它們接續院牆；上亭走爬山廊（gallery.js）。院內不植，松與芭蕉只種在牆外半邊。
  const pavilions = {};
  // 疊石：逐層收分的層石圍著石心
  const stackedRock = (c, layers, R0, rs, seed) => {
    const r = rng(rs), peak = new THREE.Group(), lh = c.h / layers;
    for (let L = 0; L < layers; L++) {
      const R = R0 - L * 0.32, n = 7 + (L % 2);
      for (let i = 0; i < n; i++) {
        const a = (i + (L % 2) * 0.5) / n * Math.PI * 2 + (r() - 0.5) * 0.3;
        const w = 2.4 + r() * 1.6, d = 2.2 + r() * 1.2, hh = lh * (1.05 + r() * 0.35);
        const m = new THREE.Mesh(slabGeometry(w, hh, d, seed + L * 17 + i), rockMat);
        m.position.set(c.x + Math.cos(a) * (R - d * 0.45), L * lh + hh / 2 - 0.05, c.z + Math.sin(a) * (R - d * 0.45)); m.rotation.y = -a + (r() - 0.5) * 0.4;
        peak.add(m);
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.4, R - 1.2, lh, 9), rockMat); core.position.set(c.x, L * lh + lh / 2, c.z); peak.add(core);
    }
    return peak;
  };
  for (const id of ['east', 'west']) {
    const c = PAV[id]; const active = flags.pavilions.includes(id);
    if (id === 'east') {   // 疊石孤峰：六層層石逐層收分疊起，頂面一塊整石平台承亭
      const peak = stackedRock(c, 6, 5.6, 61, 610); peak.name = 'east-rock';
      const top = new THREE.Mesh(slabGeometry(7.0, 0.5, 6.8, 699), rockMat); top.position.set(c.x, c.h - 0.25, c.z); peak.add(top);
      root.add(shadowed(peak));
      // 黑松 K30：孤峰北側兩株、南側一株小的
      // K30 是臨水斜出的松（樹幹沿局部 +z 斜出）：種在疊石腰部的石縫，樹身朝外探出
      const pine = (a, y, rr, s) => TRS(c.x + Math.sin(a) * rr, y, c.z + Math.cos(a) * rr, a, s);
      const pines = [pine(2.4, c.h * 0.55, 3.6, 1.3), pine(1.1, c.h * 0.3, 4.6, 1.1), pine(0.4, c.h * 0.15, 5.0, 0.9)];   // sin(a) > 0：全在牆外
      root.add(instanced(G.K30.scene, pines));
    } else {               // 土丘：平頂草丘
      const prof = []; for (let i = 0; i <= 14; i++) { const t = i / 14, rr = 4.0 + t * 3.4; prof.push(new THREE.Vector2(rr, c.h * (1 - t * t * (3 - 2 * t)))); }
      prof.unshift(new THREE.Vector2(0, c.h)); prof.reverse();   // 由下往上，法線才朝外
      const mound = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), grassMat); mound.position.set(c.x, -0.05, c.z); mound.castShadow = mound.receiveShadow = true; root.add(mound);
      mound.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * 10 : v * 30; });
      const guard = shadowed(stackedRock(c, 4, 6.2, 62, 910)); guard.name = 'west-rock'; root.add(guard);   // 護坡疊石，與東側孤峰同一種做法
      const top = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.8, 0.3, 32), stoneMat(0xa29e94)); top.position.set(c.x, c.h - 0.1, c.z); top.castShadow = top.receiveShadow = true; root.add(top);
      // 芭蕉 K31：亭南、亭西各一叢
      const bananas = [TRS(c.x - 3.0, c.h - 0.6, c.z + 2.6, 0.4, 1.05), TRS(c.x - 4.6, c.h * 0.55, c.z - 3.2, 2.1, 1.2), TRS(c.x - 6.8, 0.6, c.z + 4.2, 4.3, 1.0), TRS(c.x - 3.6, 0, c.z + 9.0, 1.3, 0.9)];   // 全在西牆外
      root.add(instanced(G.K31.scene, bananas));
    }
    const p = shadowed(G.pavilion_tingfeng.scene.clone(true)); p.position.set(c.x, c.h - 0.04, c.z); p.rotation.y = c.yaw; root.add(p);
    if (!active) continue;   // 待晴亭：亭子還在，但爬山廊塌了上不去；旗標成立才可用
    const eye = new THREE.Vector3(0, 0.4 + 1.62, 1.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw).add(new THREE.Vector3(c.x, c.h, c.z));
    pavilions[id] = { ...c, eye, yawLook: Math.atan2(-eye.x + POND.x, -eye.z + POND.z), blind: 0 };
  }

  buildGallery({ root, G, instanced, stoneMat, rockMat, slabGeometry, rng, westRepaired: flags.pavilions.includes('west') });

  // 只在水面以上的遠景（圍牆、牆外竹柳、遠山）放到圖層 1：主相機與倒影相機看得到，折射（水下）那一趟跳過
  camera.layers.enable(1);
  for (const n of [...court.layer1, 'bamboo-K24', 'bamboo-K24_b', 'bamboo-K24_c', 'willows', 'far-ridge-0', 'far-ridge-1', 'far-ridge-2', 'far-ridge-3']) root.getObjectByName(n).traverse((o) => o.layers.set(1));

  // 葉片卡片：雙面打光、前向散射（逆光不發黑）
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name && m.name.startsWith('F_')) foliage(m, SUN_DIR); });

  // ---------- 鋼鐵錨點：立在南岸池中（第 47 層鋼鐵底盤的錨） ----------
  { const s = shadowed(G.steel_pillar_rock.scene.clone(true)); s.position.set(-10.5, POND.waterY - 0.2, 16.6); s.rotation.y = 0.5; s.scale.setScalar(1.4); root.add(s); }

  // ---------- 預告貼花與粒子 ----------
  const telegraph = createTelegraph(); root.add(telegraph.mesh);
  const fx = createParticles(renderer); root.add(fx.points);

  // 碰撞（圓與矩形，供玩家與贔屓共用）
  const circles = lanterns.map((l) => ({ x: l.pos.x, z: l.pos.z, r: 0.75 }));
  for (const l of lanterns) circles.push({ x: l.post.position.x, z: l.post.position.z, r: 0.14 });   // 燈籠旁素木樁（0.16 m 方柱，外接圓半徑約 0.11 m）
  circles.push({ x: PAV.east.x, z: PAV.east.z, r: 5.7 }, { x: PAV.west.x, z: PAV.west.z, r: 7.2 });   // 孤峰、土丘
  // 院內障礙矩形：爬山廊、水門明渠的兩段明水
  const courtRects = [
    ...galleryRects,
    { x0: WATERGATE.x0 - 0.5, x1: WATERGATE.x1 + 0.5, z0: POND.zS - 0.5, z1: WATERGATE.bridgeZ0 },
    { x0: WATERGATE.x0 - 0.5, x1: WATERGATE.x1 + 0.5, z0: WATERGATE.bridgeZ1, z1: COURT.zS + 1 },
  ];
  const hallRect = { x0: HALL.x - HALL.halfW - 0.1, x1: HALL.x + HALL.halfW + 0.1, z0: HALL.back, z1: HALL.steps };

  function dispose() {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }
    });
    noise.dispose(); pond.dispose(); telegraph.dispose(); fx.dispose(); envRT.dispose(); scene.remove(root);
  }

  const pavilionSideFor = (idx) => (pavilions.west && idx < 3 ? 'west' : 'east'); // 漣漪遮住離浮出點較近的那座亭
  return { root, sun, pond, lanterns, pavilions, telegraph, fx, circles, hallRect, courtRects, galleryRects, court, upper: createUpper({ westRepaired: flags.pavilions.includes('west') }), clamp: null, extraColliders: [], pavilionSideFor, dispose };
}
