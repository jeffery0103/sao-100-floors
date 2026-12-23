// 第 46 層｜贔屓材質修飾：B+ 畫風（ART_DIRECTION_BIBLE §1「日系半寫實動畫 3D」）
// 載入後依材質名稱套用；換成別的模型時名稱對不上就整段略過。
//   0. 柔和分層明暗（soft layered shading）：直射光的受光量改成三層柔邊色階（暗面／半調／亮面），
//      仍保留 PBR 的粗糙度與清漆反應，所以殼、皮、碑三種表面的光澤差異還在。不加任何描邊。
//   1. 殼（天青釉）：中等光澤＋清漆；v5 背甲是一整片連續穹頂，盾片（5 脊盾＋兩側各 4 肋盾＋24 緣盾）只用\n//      細刻線（約 3.5 cm、同色系壓暗）、同心生長紋與每片色調微差畫在殼面上，沒有縫隙。
//   2. 皮（苔綠）：低光澤；程序化分塊鱗紋（3D Voronoi），每塊鱗片色調略有差異、鱗縫略暗略凹。
//      頭、頸、前肢比後肢與尾巴略亮，從亭上往下看時亮的一端就是頭。
//   3. 碑（石灰白）：粗石，大顆粒凹凸；少量由碑頂往下的淡水痕。碑面依規格無字。
import * as THREE from 'three';

const NOISE = /* glsl */`
vec3 bxHash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
// 3D Voronoi：x = F2 - F1（越小越接近鱗縫），yzw = 所在細胞的亂數
vec4 bxCell(vec3 x) {
  vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0; vec3 id = vec3(0.0);
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int h = -1; h <= 1; h++) {
    vec3 g = vec3(float(h), float(j), float(k)); vec3 o = bxHash3(i + g); vec3 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = o; } else if (d < d2) d2 = d;
  }
  return vec4(sqrt(d2) - sqrt(d1), id);
}
float bxNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bxHash3(i).x, bxHash3(i + vec3(1, 0, 0)).x, f.x), mix(bxHash3(i + vec3(0, 1, 0)).x, bxHash3(i + vec3(1, 1, 0)).x, f.x), f.y),
             mix(mix(bxHash3(i + vec3(0, 0, 1)).x, bxHash3(i + vec3(1, 0, 1)).x, f.x), mix(bxHash3(i + vec3(0, 1, 1)).x, bxHash3(i + vec3(1, 1, 1)).x, f.x), f.y), f.z); }
vec3 bxBump(vec3 surfPos, vec3 N, float h, float scale) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec2 dH = vec2(dFdx(h), dFdy(h)) * scale;
  vec3 R1 = cross(sy, N), R2 = cross(N, sx); float det = dot(sx, R1);
  vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2);
  return normalize(abs(det) * N - grad);
}
// 柔和分層：三層柔邊色階，與原本的 Lambert 混合（保留一點體積感）
float bxBand(float d) {
  float s = 0.42 * smoothstep(0.0, 0.07, d) + 0.58 * smoothstep(0.30, 0.42, d);
  return mix(d, s, 0.5);
}`;


// 背甲盾片佈局（v5）：★ 與 build_bixi.py 的 SC_RM / SC_V / SC_C / scute_field 一致，改一邊要改另一邊。
// 輸入 Blender 平面座標 (x, y)（公尺，-y = 頭），回傳 (盾片編號, 離最近盾縫的距離 m)。0–4 脊盾、5–12 肋盾、100–123 緣盾（100 = 頸盾）。
const SCUTE_GLSL = /* glsl */`
const float BX_A = 4.5, BX_C = 5.6, BX_RM = 0.84, BX_NM = 24.0, BX_TAU = 6.28318531;
vec2 bxCen(int i) {
  if (i < 5) return vec2(0.0, i == 0 ? -3.15 : i == 1 ? -1.40 : i == 2 ? 0.35 : i == 3 ? 2.10 : 3.85);
  int k = i - 5; float s = k < 4 ? -1.0 : 1.0; int j = k - (k < 4 ? 0 : 4);
  return vec2(s * 2.8, j == 0 ? -2.30 : j == 1 ? -0.55 : j == 2 ? 1.20 : 2.95);
}
vec2 bxScute(vec2 p) {
  vec2 q = p / vec2(BX_A, BX_C); float rn = length(q), rxy = length(p), mpr = rxy / max(rn, 1e-6);
  vec2 res = vec2(0.0);
  if (rn < BX_RM) {
    int k = 0; float bd = 1e9;
    for (int i = 0; i < 13; i++) { vec2 d = p - bxCen(i); float e = dot(d, d); if (e < bd) { bd = e; k = i; } }
    vec2 c1 = bxCen(k); float best = (BX_RM - rn) * mpr;
    for (int i = 0; i < 13; i++) { if (i != k) { vec2 c = bxCen(i), n = normalize(c - c1); best = min(best, dot((c1 + c) * 0.5 - p, n)); } }
    res = vec2(float(k), best);
  } else {
    float th = mod(atan(q.x, -q.y), BX_TAU), s = th / BX_TAU * BX_NM, da = 0.0, idx = 100.0;
    if (s >= BX_NM - 1.0) s -= BX_NM;
    if (s < 1.0) { da = 1.0 - abs(s); } else { float f = fract(s); da = min(f, 1.0 - f); idx = 100.0 + floor(s); }
    res = vec2(idx, min(da * (BX_TAU / BX_NM) * rxy, (rn - BX_RM) * mpr));
  }
  return res;
}`;

// 把 RE_Direct_Physical 的 irradiance 換成分層版本（只動這一行；陰影仍由 directLight.color 帶入）
const LAYERED = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = bxBand( dotNL ) * directLight.color;');

function patch(mat, key, { vert = '', vertMain = '', frag = '', afterMap = '', afterColor = '', afterRough = '', afterNormal = '', afterLights = '' }) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertMain}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\n${frag}`)
      .replace('#include <lights_physical_pars_fragment>', LAYERED)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${afterMap}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${afterColor}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${afterRough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${afterNormal}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${afterLights}`);
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

// 靜止姿勢下的頂點位置（公尺，模型根座標）。glb 用了 KHR_mesh_quantization，position 是正規化整數，
// 必須乘上節點矩陣才是真實尺寸；鱗紋頻率以公尺為準。
function restPos(mesh, rootInv) {
  const p = mesh.geometry.attributes.position, M = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld), v = new THREE.Vector3(), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
  mesh.geometry.setAttribute('aBxP', new THREE.BufferAttribute(a, 3));
  return a;
}

// v6：皮膚細鱗（頻率 4.2 ≈ 24 cm 一格、縫線淺）；覆瓦鱗本身已是幾何，只留極淡的色調變化（seam 0.25）
const SKIN_SCALES = (freq, tint, seam = 1.0) => ({
  vert: 'attribute vec3 aBxP; varying vec3 vBxP;', vertMain: 'vBxP = aBxP;', frag: 'varying vec3 vBxP; float bxSeam;',
  afterColor: `{ vec4 c = bxCell(vBxP * ${freq.toFixed(2)});
      bxSeam = 1.0 - smoothstep(0.02, 0.12, c.x);                               // 鱗縫
      diffuseColor.rgb *= ${tint} * (0.95 + 0.08 * c.y) * (1.0 - ${(0.14 * seam).toFixed(3)} * bxSeam); }`,
  afterRough: 'roughnessFactor = clamp(roughnessFactor + 0.1 * bxSeam, 0.6, 1.0);',
  afterNormal: `normal = bxBump(-vViewPosition, normal, -bxSeam * ${(0.006 * seam).toFixed(4)}, 1.0);`,
});

export function applyBossMaterials(rig) {
  const byName = new Map();
  rig.scene.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rig.scene.matrixWorld).invert();
  rig.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (m && m.name) { if (!byName.has(m.name)) byName.set(m.name, []); byName.get(m.name).push(o); } });
  const fore = new Set();
  for (const k of ['neck', 'head', 'jaw', 'foreL', 'foreR']) if (rig[k]) rig[k].traverse((o) => { if (o.isMesh) fore.add(o); });

  // ---- 2. 皮：前半身（頭頸前肢）略亮、後半身略暗；鱗紋 ----
  for (const nm of ['M_bixi_skin', 'M_bixi_skin_plate']) {
    const list = byName.get(nm); if (!list) continue;
    const base = list[0].material, plate = nm.endsWith('plate');
    const front = base.clone(); front.name = nm + '_fore';
    patch(front, `bx-${nm}-fore-v6`, SKIN_SCALES(plate ? 6.0 : 4.2, '1.06', plate ? 0.25 : 0.75));
    patch(base, `bx-${nm}-hind-v6`, SKIN_SCALES(plate ? 6.0 : 4.2, '0.86', plate ? 0.25 : 0.75));
    for (const o of list) { restPos(o, rootInv); if (fore.has(o)) o.material = front; }
    rig.mats.add(front);
    if (!plate) {   // v7：頭與頸的皮膚改細紋、淺縫，讓大片頭甲與頸部皺褶（幾何）當主角
      const hn = base.clone(); hn.name = nm + '_head'; patch(hn, `bx-${nm}-head-v7`, SKIN_SCALES(7.5, '1.0', 0.35));
      const legs = new Set(); for (const k of ['foreL', 'foreR']) if (rig[k]) rig[k].traverse((o) => legs.add(o));
      for (const o of list) if (fore.has(o) && !legs.has(o)) o.material = hn;
      rig.mats.add(hn);
    }
  }

  // ---- 1. 殼：天青釉（v5 連續穹頂；盾片只用淺刻線＋生長紋＋色調畫在殼面上，不挖縫） ----
  const shell = byName.get('M_bixi_shell');
  if (shell) {
    for (const s of shell) restPos(s, rootInv);
    for (const m of new Set(shell.map((o) => o.material))) {
      if (m.clearcoat !== undefined) { m.clearcoat = 0.4; m.clearcoatRoughness = 0.32; }
      patch(m, 'bx-shell-v5', {
        vert: 'attribute vec3 aBxP; varying vec3 vBxP;', vertMain: 'vBxP = aBxP;',
        frag: `varying vec3 vBxP; float bxD, bxSeam, bxRing; ${SCUTE_GLSL}`,
        afterColor: `{ vec2 sf = bxScute(vec2(vBxP.x, -vBxP.z)); bxD = sf.y;           // glTF (x, -z) = Blender (x, y)
          float fw = max(fwidth(bxD), 1e-4);
          bxSeam = 1.0 - smoothstep(0.018 - fw, 0.018 + fw, bxD);                      // 盾縫：約 3.5 cm 寬的細刻線
          float rp = fract(bxD / 0.17), rf = max(fwidth(bxD / 0.17), 1e-3);
          bxRing = (1.0 - smoothstep(0.08 - rf, 0.08 + rf, min(rp, 1.0 - rp))) * smoothstep(0.08, 0.16, bxD) * (1.0 - smoothstep(0.45, 0.75, bxD));   // 同心生長紋，盾片中央（初生甲）留白
          float id = sf.x, h = fract(sin(id * 12.9898) * 43758.5453);
          float tone = (id >= 100.0 ? (mod(id, 2.0) < 0.5 ? 1.0 : 0.92) : 1.0) * (0.94 + 0.12 * h);
          diffuseColor.rgb *= tone * mix(0.82, 1.06, smoothstep(0.0, 0.8, bxD)) * (1.0 - 0.13 * bxRing) * (0.97 + 0.06 * bxNoise(vBxP * 0.6));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.64, 0.58), bxSeam); }`,   // 縫線：同色系壓暗（不是黑線、不是缺口）
        afterRough: 'roughnessFactor = mix(roughnessFactor, 0.75, bxSeam);',
        afterNormal: 'normal = bxBump(-vViewPosition, normal, -0.012 * bxSeam - 0.004 * bxRing, 1.0);',
        afterLights: '#ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - 0.7 * bxSeam;\n#endif',
      });
    }
  }

  // ---- 腹甲、爪、眼：只套分層明暗 ----
  for (const nm of ['M_bixi_plastron', 'M_bixi_claw', 'M_bixi_eye', 'M_bixi_iris']) {
    const list = byName.get(nm); if (!list) continue;
    for (const m of new Set(list.map((o) => o.material))) patch(m, 'bx-flat-' + nm, {});
  }

  // ---- 角質喙（v7）：低對比的橫向生長層紋 ----
  for (const o of byName.get('M_bixi_beak') || []) {
    restPos(o, rootInv);
    patch(o.material, 'bx-beak-v7', {
      vert: 'attribute vec3 aBxP; varying vec3 vBxP;', vertMain: 'vBxP = aBxP;', frag: 'varying vec3 vBxP;',
      afterColor: 'diffuseColor.rgb *= 0.86 + 0.22 * bxNoise(vBxP * vec3(2.5, 9.0, 5.0)) + 0.06 * bxNoise(vBxP * 17.0);',
    });
  }

  // ---- 3. 碑：石灰白粗石 ----
  const stele = byName.get('M_bixi_stele'), core = byName.get('M_bixi_stele_core');
  if (stele && rig.stele) {
    // 頂點換到碑座（Stele 節點）座標，碎片飛出去時紋路跟著碎片走
    rig.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(rig.stele.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3();
    let yMin = Infinity, yMax = -Infinity; const parts = [];
    for (const o of [...stele, ...(core || [])]) {
      M.multiplyMatrices(inv, o.matrixWorld); const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); a.set([v.x, v.y, v.z], i * 3); yMin = Math.min(yMin, v.y); yMax = Math.max(yMax, v.y); }
      parts.push([o, a]);
    }
    for (const [o, a] of parts) if (!o.geometry.attributes.aSteleP) o.geometry.setAttribute('aSteleP', new THREE.BufferAttribute(a, 3));
    const mats = new Set([...stele, ...(core || [])].map((o) => o.material));
    for (const m of mats) patch(m, 'bx-stele-bplus-' + m.name, {
      vert: 'attribute vec3 aSteleP; varying vec3 vSP;', vertMain: 'vSP = aSteleP;',
      frag: `varying vec3 vSP; float bxGr; const float BX_Y0 = ${yMin.toFixed(3)}, BX_Y1 = ${yMax.toFixed(3)};`,
      afterColor: `{
        float h = clamp((vSP.y - BX_Y0) / (BX_Y1 - BX_Y0), 0.0, 1.0);
        float u = vSP.x + vSP.z * 1.7;
        bxGr = bxNoise(vSP * 7.0) * 0.6 + bxNoise(vSP * 19.0) * 0.4;                  // 粗石顆粒
        float streak = smoothstep(0.55, 0.75, bxNoise(vec3(u * 2.2, 0.0, 1.7))) * smoothstep(0.35, 1.0, h);   // 少量淡水痕
        diffuseColor.rgb *= (0.9 + 0.14 * bxGr) * (1.0 - 0.22 * streak) * mix(0.9, 1.0, h); }`,
      afterRough: 'roughnessFactor = 0.97;',
      afterNormal: 'normal = bxBump(-vViewPosition, normal, bxGr * 0.012, 1.0);',
    });
  }
}
