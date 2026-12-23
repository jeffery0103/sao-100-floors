/**
 * 第 90 層《蒼穹迴廊》— 正南外懸 45m《深炭切石燈火觀景長廊》＆ 貼崖連續圓拱《守燈人託付迴廊》
 *
 * v4.2 專項整容規格（0 灰盒白模、0 凌空碎片、0 浮空物件、與主城 v18/v19 同石同雪統一）：
 * 1. 拔除所有純白無貼圖圓柱、純白方塊矮牆、黑欄杆凌空褐色方塊碎片、突兀橘紅圓光斑貼片與低模幾何稜鏡柱；
 *    觀景台外弧與東西兩翼南緣統一換裝現成 3A 組件：深炭覆雪矮石院牆 (f090_low_wall_a / c) ＋ 帶燈石門柱
 *    (f090_wall_pillar_lamp) ＋ 哥德單頭鑄鐵路燈 (f090_lamp_single_a)，嚴格貼地並保留防墜透明碰撞體。
 * 2. 統一左右大型建築石材色溫、積雪與近景銳利度：
 *    - 中央巨型扶壁石墩 (f090_south_vestibule_gate.glb) 啟用高權重雙頻 2K 切石 Triplanar Detail Albedo + Normal
 *      及雪粒法線，並於左右扶壁底角補奶油雪堆 (f090_snowbank_a / d)、紅果冬青與覆雪幼松（留清側向繞行通道）；
 *    - 兩翼細柱鏤空哥德長廊 (f090_vestibule_arch_bay_tripo.glb) 壓深 ~24% 轉冷靛青灰並提高朝天奶油厚雪覆蓋。
 * 3. 廢除重複黑麻將鵝卵石地板與一刀切硬邊：
 *    - 觀景台與託付迴廊台基共用同一份世界座標「半風格化手鑿圓角深炭青灰大石板 Shader」（Domain Warping ＋
 *      Rounded Stone SDF ＋ ±14% 單磚跳色 ＋ 石縫嵌雪 ＋ 牆根 1.5m 奶油薄雪過渡 ＋ 薄冰微反射 ＋ 0 新增 PointLight
 *      之柔和深橘紅石磚暖光反照 ＋ 接地 Contact AO 暗角）；
 *    - 孤立長椅全面成團靠邊（北翼柱間外側 ×2 ＋ 南弧深炭石護欄內側 ×2），搭配火盆、劈柴架、冬青花箱與雪堆。
 */

import * as THREE from 'three';
import { HERO_LANDMARK_SLOTS } from '../config/world-data.js';
import { spawnGlbClones, spawnGlbInstanced } from '../engine/glb-batch-spawner.js';

const MAX_WARM_ANCHORS = 20;
const MAX_AO_ANCHORS = 12;

/**
 * 與主城 v18/v19 同源之「半風格化手鑿圓角深炭青灰大石板」世界座標材質：
 * 觀景台 deckGeo 與 託付迴廊台基 pavingGeo 共用此材質，實現跨幾何 100% 無縫拼磚與牆根奶油薄雪融合。
 */
export function createOverlookStonePavingMaterial(
  cobbleDiff,
  cobbleNor,
  snowDiff,
  warmAnchors,
  aoAnchors,
  { useSouthWallSnow = true } = {}
) {
  const warmVecs = [];
  for (let i = 0; i < MAX_WARM_ANCHORS; i++) {
    const a = warmAnchors[i];
    warmVecs.push(a ? new THREE.Vector4(a[0], a[1], a[2], a[3]) : new THREE.Vector4(0, 0, 1, 0));
  }
  const aoVecs = [];
  for (let i = 0; i < MAX_AO_ANCHORS; i++) {
    const a = aoAnchors[i];
    aoVecs.push(a ? new THREE.Vector4(a[0], a[1], a[2], a[3]) : new THREE.Vector4(0, 0, 1, 0));
  }

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.06
  });

  mat.customProgramCacheKey = () => `f090-overlook-handchisel-paving-v2-${useSouthWallSnow ? 'south' : 'west'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOvCobbleDiff = { value: cobbleDiff };
    shader.uniforms.uOvCobbleNor = { value: cobbleNor };
    shader.uniforms.uOvSnowDiff = { value: snowDiff };
    shader.uniforms.uOvWarmAnchors = { value: warmVecs };
    shader.uniforms.uOvAoAnchors = { value: aoVecs };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vOvWorldPos;
         varying vec3 vOvWorldNor;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 ovWp = modelMatrix * vec4(transformed, 1.0);
         vOvWorldPos = ovWp.xyz;
         vOvWorldNor = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vOvWorldPos;
         varying vec3 vOvWorldNor;
         uniform sampler2D uOvCobbleDiff;
         uniform sampler2D uOvCobbleNor;
         uniform sampler2D uOvSnowDiff;
         uniform vec4 uOvWarmAnchors[${MAX_WARM_ANCHORS}];
         uniform vec4 uOvAoAnchors[${MAX_AO_ANCHORS}];

         float ovHash21(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }
         float ovVnoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(ovHash21(i), ovHash21(i + vec2(1.0, 0.0)), u.x),
             mix(ovHash21(i + vec2(0.0, 1.0)), ovHash21(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }
         float ovFbm4(vec2 p) {
           float v = 0.0;
           float a = 0.5;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 4; i++) {
             v += a * ovVnoise(p);
             p = rot * p * 2.03 + vec2(17.1, 31.7);
             a *= 0.5;
           }
           return v;
         }
         vec3 ovRoundedStone(vec2 uv, float gap, float radius) {
           vec2 q = abs(uv - 0.5) - (0.5 - gap - radius);
           float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
           float mask = smoothstep(0.022, -0.024, sd);
           float bevel = smoothstep(0.012, -0.022, sd) * (1.0 - smoothstep(-0.024, -0.088, sd));
           float crown = smoothstep(-0.015, -0.145, sd);
           return vec3(mask, bevel, crown);
         }
         vec2 ovRoundedStoneGrad(vec2 uv, float gap, float radius) {
           float e = 0.022;
           float hx1 = ovRoundedStone(uv + vec2(e, 0.0), gap, radius).x;
           float hx0 = ovRoundedStone(uv - vec2(e, 0.0), gap, radius).x;
           float hy1 = ovRoundedStone(uv + vec2(0.0, e), gap, radius).x;
           float hy0 = ovRoundedStone(uv - vec2(0.0, e), gap, radius).x;
           return vec2(hx0 - hx1, hy0 - hy1) * 1.45;
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 ovXZ = vOvWorldPos.xz;
         float ovUp = smoothstep(0.45, 0.85, vOvWorldNor.y);
         float ovFbmMacro = ovFbm4(ovXZ * 0.068 + vec2(3.1, -5.4));
         float ovFbmMid   = ovFbm4(ovXZ * 0.17 + vec2(-6.7, 2.9));
         float ovFbmHi    = ovFbm4(ovXZ * 0.48 + vec2(8.3, 4.1));

         // 低頻有機 Domain Warping ＋ 錯縫手鑿圓角大石板（與主城 v18/v19 同款！）
         vec2 ovWarp = vec2(
           ovFbm4(ovXZ * 0.24 + vec2(2.7, -5.1)) - 0.5,
           ovFbm4(ovXZ * 0.24 + vec2(-6.3, 3.9)) - 0.5
         ) * 0.13 + vec2(ovFbmHi - 0.5, ovVnoise(ovXZ * 0.62 + 11.4) - 0.5) * 0.032;

         vec2 stGrid = (ovXZ + ovWarp) * vec2(0.76, 0.92);
         float stRow = floor(stGrid.y);
         stGrid.x += 0.5 * mod(stRow, 2.0);
         vec2 stId = floor(stGrid);
         vec2 stUv = fract(stGrid);
         float h1 = ovHash21(stId);
         float h2 = ovHash21(stId + vec2(29.7, 13.3));
         float h3 = ovHash21(stId + vec2(71.1, 47.9));

         vec3 stSdf = ovRoundedStone(stUv, 0.044 + h3 * 0.012, 0.145);
         vec2 stBevelN = ovRoundedStoneGrad(stUv, 0.044 + h3 * 0.012, 0.145);
         float stMask = stSdf.x;
         float stBevel = stSdf.y;
         float stCrown = stSdf.z;

         vec2 cobUv = ovXZ * 0.18 + vec2(h1 * 0.37, h2 * 0.29);
         vec3 cobRaw = texture2D(uOvCobbleDiff, cobUv).rgb;
         vec2 cobNorRaw = (texture2D(uOvCobbleNor, ovXZ * 0.18).xy * 2.0 - 1.0) * 0.32;
         // 對齊主城廣場 L1287：柔和含蓄倒角法線＋實拍石質法線（消除「雙層方糖內框」感！）
         vec2 ovStoneBump = stBevelN * 0.38 + cobNorRaw;

         // 對齊主城廣場 L1234–1237：深炭冷青灰 (#2b3446) ＋ ±14% 單磚跳色 ＋ 含蓄倒角！
         vec3 tileBase = mix(vec3(0.150, 0.172, 0.218), vec3(0.228, 0.248, 0.294), h2) * mix(0.92, 1.08, ovFbmMacro);
         float lumaVar = 0.86 + h1 * 0.28;
         float cobLuma = dot(cobRaw, vec3(0.299, 0.587, 0.114));
         float softGrain = mix(0.92, 0.68 + cobLuma * 0.64, 0.21);
         float stoneAo = mix(0.58, 1.06, stMask * 0.85 + stCrown * 0.15);
         vec3 ovPaved = tileBase * lumaVar * softGrain * stoneAo;
         ovPaved *= mix(vec3(1.0), vec3(1.05, 1.07, 1.10), stBevel * 0.20);
         ovPaved = mix(vec3(0.068, 0.082, 0.112), ovPaved, smoothstep(0.08, 0.78, stMask));

         // 中軸禮儀深炭青石導引帶（|x| < 3.4, z > 768）：略壓深細緻塊石收邊，絕不生硬拼接
         float runnerMask = (1.0 - smoothstep(3.15, 3.65, abs(ovXZ.x))) * smoothstep(766.5, 769.5, ovXZ.y) * (1.0 - smoothstep(811.5, 814.0, ovXZ.y));
         ovPaved = mix(ovPaved, ovPaved * vec3(0.84, 0.88, 0.96), runnerMask * 0.45);

         // 1:1 複製主城廣場 (terrain-collision.js L1256–1282) 大幅度有機風吹雪斑＋石縫嵌雪＋HeightLerp 高低浮現！
         float rCenter = length(ovXZ);
         float driftMacro = ovFbm4(ovXZ * 0.072 + vec2(-6.1, 4.3));
         float driftMid   = ovFbm4(ovXZ * 0.165 + vec2(2.4, -7.8));
         float driftFine  = ovVnoise(ovXZ * 0.42 + vec2(-3.7, 9.1));
         float driftMod   = (driftMacro - 0.5) * 4.4 + (driftMid - 0.5) * 1.45 + (driftFine - 0.5) * 0.45;
         ${useSouthWallSnow ? `
         // 1) 巨型石墩南側扶壁牆根（打散直線白帶，僅留有機風吹雪舌）
         float gateWallX = smoothstep(8.2, 11.4, abs(ovXZ.x)) * (1.0 - smoothstep(20.0, 23.4, abs(ovXZ.x)));
         float gateWallSnow = (1.0 - smoothstep(0.4, 2.8 + driftMod * 0.55, abs(rCenter - 767.4))) * gateWallX * smoothstep(0.32, 0.82, driftMacro) * 0.88;
         // 2) 兩翼哥德長廊柱腳：僅依風吹雪斑零星聚雪於柱根，徹底消除筆直白條帶！
         float wingWallX = smoothstep(24.5, 27.5, abs(ovXZ.x));
         float wingWallSnow = (1.0 - smoothstep(0.35, 2.4 + driftMod * 0.65, abs(rCenter - 766.9))) * wingWallX * smoothstep(0.38, 0.85, driftMacro * 0.72 + driftMid * 0.28) * 0.78;
         float wingNorthEdge = smoothstep(755.2 + driftMod * 0.45, 752.6, rCenter) * wingWallX * 0.88;
         // 3) 兩翼外南緣與觀景台外弧石護欄內側有機波浪積雪（不再是死直尺白邊！）
         float ovArcR = length(ovXZ - vec2(0.0, 777.0));
         float arcRimSnow = smoothstep(37.4 + driftMod * 0.65, 41.2, ovArcR) * step(773.2, ovXZ.y) * (0.52 + 0.58 * driftMacro);
         float sideRimSnow = smoothstep(38.2 + driftMod * 0.55, 41.3, abs(ovXZ.x)) * step(769.2, ovXZ.y) * (1.0 - step(777.2, ovXZ.y)) * (0.52 + 0.58 * driftMacro);
         float wingOuterRimSnow = smoothstep(769.8 + driftMod * 0.52, 773.2, rCenter) * smoothstep(41.2, 44.0, abs(ovXZ.x)) * (0.48 + 0.65 * driftMacro);
         float edgeBand = clamp(max(max(gateWallSnow, wingWallSnow), max(max(arcRimSnow, sideRimSnow), max(wingOuterRimSnow, wingNorthEdge))), 0.0, 1.0);` : `
         // 西門斜坡與橋台：僅保留自然風吹石縫微雪，絕不誤觸南觀景台牆根純白遮罩！
         float edgeBand = smoothstep(0.56, 0.90, driftMacro * 0.68 + driftMid * 0.32) * 0.26;` }

         // 主城廣場同款「單磚明顯高低落差 brickPhysH ＋ 石縫嵌雪 grooveSnow ＋ 銳利 HeightLerp」
         float plazaSnowDrift = smoothstep(0.46, 0.86, driftMacro * 0.70 + driftMid * 0.30);
         float grooveSnow = (1.0 - stMask) * (edgeBand * 0.72 + plazaSnowDrift * 0.38);
         float stoneH = clamp(mix(0.20, 0.92, stMask) * (0.74 + 0.26 * h3 + (driftFine - 0.5) * 0.12), 0.0, 1.0);
         float ovSnowDepth = clamp(max(edgeBand * 1.12, 0.04 + plazaSnowDrift * 0.28 + grooveSnow * 0.42), 0.0, 1.18);
         ovSnowDepth *= (1.0 - runnerMask * 0.65);
         // 銳利 HeightLerp：石磚一塊塊從薄雪中高低自然浮現（徹底消除半透明灰白霧邊！）
         float ovSnowMask = max(
           smoothstep(-0.048, 0.048, ovSnowDepth - stoneH),
           (1.0 - stMask) * clamp(edgeBand * 0.82 + plazaSnowDrift * 0.40, 0.0, 0.88)
         ) * ovUp;

         // 建築牆根與石磚濕雪接觸暗角
         float wetRim = smoothstep(0.20, 0.0, max(stoneH - ovSnowDepth, 0.0)) * (1.0 - ovSnowMask) * smoothstep(0.16, 0.44, ovSnowDepth);
         ovPaved *= mix(vec3(1.0), vec3(0.76, 0.80, 0.88), wetRim * 0.36);

         // 1:1 複製 terrain-collision.js L965–969 純淨奶油厚雪色公式（保證與左半邊地形雪 100% 同一個白色！）
         vec3 snowTex = texture2D(uOvSnowDiff, ovXZ * 0.14).rgb;
         float snowLuma = dot(snowTex, vec3(0.299, 0.587, 0.114));
         float ovSnowWave = smoothstep(0.16, 0.84, driftMacro * 0.66 + driftMid * 0.26);
         vec3 ovSnowBase = mix(vec3(0.68, 0.76, 0.88), vec3(0.95, 0.97, 1.00), ovSnowWave);
         float ovGentleGrain = clamp(0.92 + (snowLuma - 0.5) * 0.22, 0.84, 1.05);
         float ovSnowThick = clamp(ovSnowDepth - stoneH, 0.0, 0.55) / 0.55;
         vec3 ovSnowCol = clamp(ovSnowBase * ovGentleGrain * mix(0.93, 1.02, smoothstep(0.05, 0.55, ovSnowThick)), 0.0, 1.0);
         ovPaved = mix(ovPaved, ovSnowCol, ovSnowMask);

         // 垂直側面（台基側緣）：統一深炭冷切石壁，杜絕亮白大理石切面！
         vec3 cliffWallStone = vec3(0.155, 0.178, 0.224) * mix(0.84, 1.12, ovFbmMid);
         diffuseColor.rgb = mix(cliffWallStone, ovPaved, ovUp);

         // 牆根、長椅簇、火盆與銘碑台基 Contact AO（冷靛藍接地暗角，徹底消滅浮空視覺錯覺！）
         float ovContactAo = 0.0;
         ${useSouthWallSnow ? `
         ovContactAo = max(ovContactAo, (1.0 - smoothstep(0.2, 2.2, abs(rCenter - 767.2))) * gateWallX * 0.72);
         ovContactAo = max(ovContactAo, (1.0 - smoothstep(0.2, 1.9, abs(rCenter - 766.8))) * wingWallX * 0.58);
         ovContactAo = max(ovContactAo, smoothstep(39.4, 41.3, ovArcR) * step(773.2, ovXZ.y) * 0.52);` : ''}
         for (int ai = 0; ai < ${MAX_AO_ANCHORS}; ai++) {
           vec4 aoA = uOvAoAnchors[ai];
           if (aoA.w > 0.001) {
             float dA = length(ovXZ - aoA.xy);
             ovContactAo = max(ovContactAo, (1.0 - smoothstep(aoA.z * 0.25, aoA.z, dA)) * aoA.w);
           }
         }
         diffuseColor.rgb *= mix(vec3(1.0), vec3(0.54, 0.64, 0.82), clamp(ovContactAo, 0.0, 0.85) * 0.62);

         // 累計所有火盆、帶燈石門柱與單頭路燈對石面的暖光場（0 新增 PointLight！壓緊範圍避免刷成整灘紅磚！）
         float ovWarmSum = 0.0;
         vec2 ovWarmGrad = vec2(0.0);
         for (int wi = 0; wi < ${MAX_WARM_ANCHORS}; wi++) {
           vec4 wa = uOvWarmAnchors[wi];
           if (wa.w > 0.001) {
             vec2 dv = wa.xy - ovXZ;
             float dist = length(dv);
             float t = clamp(1.0 - dist / max(wa.z, 0.1), 0.0, 1.0);
             // 更緊緻自然的三次衰減，避免相鄰光圈互相糊成大橘餅
             float fall = pow(t, 2.35) * wa.w;
             ovWarmSum += fall;
             if (dist > 0.15 && fall > 0.004) {
               ovWarmGrad += (dv / dist) * fall;
             }
           }
         }
         float ovWarmComp = clamp(ovWarmSum / (0.95 + ovWarmSum * 0.72), 0.0, 1.0);
         if (ovWarmComp > 0.01) {
           // 僅微幅溫潤石色（保留 88%+ 冷炭青灰本色，徹底消除「灰磚變紅磚」！）
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.01, 0.94), ovWarmComp * 0.34);
         }

         float ovSnowDry = smoothstep(0.08, 0.38, ovSnowMask);
         float ovFrostGlaze = smoothstep(0.32, 0.72, stMask * (0.65 + 0.35 * stCrown)) * (1.0 - ovSnowDry) * ovUp;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float ovIceRough = mix(0.26, 0.15, clamp(ovWarmComp * 1.35, 0.0, 1.0));
         float ovStoneR = mix(0.52, ovIceRough, ovFrostGlaze);
         roughnessFactor = mix(0.76, mix(ovStoneR, 0.90, ovSnowDry), ovUp);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
         metalnessFactor = max(metalnessFactor, ovFrostGlaze * 0.075);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         vec2 ovFinalBump = mix(vec2(0.0), ovStoneBump * (1.0 - ovSnowDry * 0.72), ovUp);
         normal = normalize(normal + (viewMatrix * vec4(ovFinalBump.x, 0.0, ovFinalBump.y, 0.0)).xyz);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         // 奶油薄雪柔和次表面冷藍微散射（與 terrain-collision.js L1343 完全一致！）
         totalEmissiveRadiance += vec3(0.048, 0.062, 0.088) * ovSnowMask * (1.0 - ovContactAo * 0.42);
         // 清透暖金琥珀石面反光（1:1 對齊鍛造房火爐前那種「保留冷灰地板 × 凸面閃亮金光」高級感！）
         if (ovWarmComp > 0.01) {
           float wSoft = pow(ovWarmComp, 1.55);
           vec3 wCol = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.79, 0.40), clamp(ovWarmComp * 0.80, 0.0, 1.0));
           vec3 ovPseudoN = normalize(vec3(ovStoneBump.x * 0.52, 1.0, ovStoneBump.y * 0.52));
           vec3 ovPseudoV = normalize(cameraPosition - vOvWorldPos);
           float ogLen = length(ovWarmGrad);
           vec2 oDir = ogLen > 0.01 ? (ovWarmGrad / ogLen) : vec2(0.0);
           vec3 ovPseudoL = normalize(vec3(oDir.x * 0.78, 0.68, oDir.y * 0.78));
           float ovCrownSpec = pow(max(dot(ovPseudoN, normalize(ovPseudoV + ovPseudoL)), 0.0), 15.0);
           float crownMask = smoothstep(0.42, 0.86, stMask * (0.60 + 0.40 * stCrown)) * (1.0 - ovSnowMask);
           float sheen = ovFrostGlaze * crownMask * pow(ovWarmComp, 1.15) * (0.24 + 0.62 * ovCrownSpec);
           totalEmissiveRadiance += wCol * (wSoft * mix(0.12, 0.17, ovSnowMask) + sheen) * (0.82 + 0.18 * (1.0 - ovContactAo));

           float gLen = length(ovWarmGrad);
           if (ovFrostGlaze > 0.08 && gLen > 0.02) {
             vec2 lDir = ovWarmGrad / gLen;
             vec3 iceN = normalize(vec3(ovStoneBump.x * 0.36, 1.0, ovStoneBump.y * 0.36));
             vec3 viewW = normalize(cameraPosition - vOvWorldPos);
             vec3 reflW = reflect(-viewW, iceN);
             vec2 rDir = normalize(reflW.xz + vec2(0.0001, 0.0));
             float rAlign = smoothstep(0.28, 0.94, dot(rDir, lDir));
             float iceFres = 0.08 + 0.92 * pow(1.0 - max(dot(iceN, viewW), 0.0), 3.0);
             float streak = rAlign * iceFres * ovFrostGlaze * crownMask * clamp(ovWarmComp * 1.45, 0.0, 1.0);
             totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * streak * 0.42;
           }
         }`
      );
  };

  return mat;
}

export function buildHeroSouthOverlook(scene, slotRegistry) {
  const mats = slotRegistry.materials;
  const root = new THREE.Group();
  root.name = 'f090_hero_south_overlook_and_vestibule_m1';
  scene.add(root);

  const vestibuleSlot = HERO_LANDMARK_SLOTS.find((s) => s.id === 'keepers-vestibule');
  const overlookSlot = HERO_LANDMARK_SLOTS.find((s) => s.id === 'lantern-rim-overlook');

  const halfW = 42.0;
  const straightExt = 3.0;
  const ovOriginZ = 774.0; // overlookSlot.mapPos = (0, -774, 2.2) -> world (0, 2.2, 774)

  // 共用貼圖載入器（100% 複用本地 2K 實拍切石與雪地貼圖，不新增紋理資產）
  const texLoader = new THREE.TextureLoader();
  const cobbleDiff = texLoader.load('./textures/cobble_2k_diff.webp');
  cobbleDiff.colorSpace = THREE.SRGBColorSpace;
  cobbleDiff.wrapS = cobbleDiff.wrapT = THREE.RepeatWrapping;
  cobbleDiff.anisotropy = 8;

  const cobbleNor = texLoader.load('./textures/cobble_2k_nor.webp');
  cobbleNor.wrapS = cobbleNor.wrapT = THREE.RepeatWrapping;
  cobbleNor.anisotropy = 8;

  const snowDiff = texLoader.load('./textures/snow_2k_diff.webp');
  snowDiff.colorSpace = THREE.SRGBColorSpace;
  snowDiff.wrapS = snowDiff.wrapT = THREE.RepeatWrapping;
  snowDiff.anisotropy = 8;

  // =========================================================================
  // 預先佈局觀景台外弧護欄、路燈與 4 組靠邊休憩微場景（供 Shader 暖光與 AO 精準對齊）
  // =========================================================================
  const railR = halfW - 0.72; // 41.28m
  const pillarAnglesDeg = [-84, -60, -36, -12, 12, 36, 60, 84];
  const lampAnglesDeg = [-72, -48, -24, 24, 48, 72];

  // 4 組靠邊成團休憩微場景（北翼柱間外側 ×2 避開機位 -32.6,774.6 ＋ 南弧石護欄內側 ×2）
  const southRestDeg = 40;
  const southRestRadL = (-southRestDeg * Math.PI) / 180;
  const southRestRadR = (southRestDeg * Math.PI) / 180;
  const southBrazierRadL = (-33 * Math.PI) / 180;
  const southBrazierRadR = (33 * Math.PI) / 180;
  const southPlanterRadL = (-46 * Math.PI) / 180;
  const southPlanterRadR = (46 * Math.PI) / 180;

  const benchPlacements = [
    // 北翼哥德長廊前緣靠邊兩組（面向南側雲海與銘碑）
    { x: -26.2, y: 0.30, z: 1.4, rotY: 0.16 },
    { x:  26.2, y: 0.30, z: 1.4, rotY: -0.16 },
    // 南弧深炭石護欄內側兩組（緊靠護欄面向銘碑與廣場）
    { x: Math.sin(southRestRadL) * 37.5, y: 0.30, z: straightExt + Math.cos(southRestRadL) * 37.5, rotY: southRestRadL + Math.PI },
    { x: Math.sin(southRestRadR) * 37.5, y: 0.30, z: straightExt + Math.cos(southRestRadR) * 37.5, rotY: southRestRadR + Math.PI }
  ];

  const brazierPlacements = [
    { x: -23.0, y: 0.30, z: 2.3, rotY: 0.12 },
    { x:  23.0, y: 0.30, z: 2.3, rotY: -0.12 },
    { x: Math.sin(southBrazierRadL) * 36.6, y: 0.30, z: straightExt + Math.cos(southBrazierRadL) * 36.6, rotY: southBrazierRadL },
    { x: Math.sin(southBrazierRadR) * 36.6, y: 0.30, z: straightExt + Math.cos(southBrazierRadR) * 36.6, rotY: southBrazierRadR }
  ];

  const firewoodPlacements = [
    { x: -28.6, y: 0.30, z: 0.5, rotY: 0.24 },
    { x:  28.6, y: 0.30, z: 0.5, rotY: -0.24 }
  ];

  const planterPlacements = [
    { x: -24.6, y: 0.30, z: -0.2, rotY: 0.14 },
    { x:  24.6, y: 0.30, z: -0.2, rotY: -0.14 },
    { x: Math.sin(southPlanterRadL) * 38.2, y: 0.30, z: straightExt + Math.cos(southPlanterRadL) * 38.2, rotY: southPlanterRadL + Math.PI },
    { x: Math.sin(southPlanterRadR) * 38.2, y: 0.30, z: straightExt + Math.cos(southPlanterRadR) * 38.2, rotY: southPlanterRadR + Math.PI }
  ];

  const tipZ = straightExt + halfW - 3.8; // local z ≈ 41.2 -> world z ≈ 815.2

  // 彙整 0 Draw Call 暖光錨點（收緊半徑 6.2–8.4m，呈現精緻局部金光而非一整灘紅磚！）
  const warmAnchors = [];
  for (const b of brazierPlacements) {
    warmAnchors.push([b.x, ovOriginZ + b.z, 8.2, 0.88]);
  }
  for (const deg of lampAnglesDeg) {
    const rad = (deg * Math.PI) / 180;
    warmAnchors.push([Math.sin(rad) * (railR - 1.0), ovOriginZ + straightExt + Math.cos(rad) * (railR - 1.0), 7.8, 0.72]);
  }
  for (const deg of pillarAnglesDeg) {
    const rad = (deg * Math.PI) / 180;
    warmAnchors.push([Math.sin(rad) * railR, ovOriginZ + straightExt + Math.cos(rad) * railR, 6.2, 0.48]);
  }
  warmAnchors.push([0, ovOriginZ + tipZ, 8.0, 0.78]);
  // 確保不超過 MAX_WARM_ANCHORS (4 + 6 + 8 + 1 = 19 <= 20)

  const aoAnchors = [
    [0, ovOriginZ + tipZ, 4.8, 0.82]
  ];
  for (const b of benchPlacements) aoAnchors.push([b.x, ovOriginZ + b.z, 3.0, 0.68]);
  for (const f of brazierPlacements) aoAnchors.push([f.x, ovOriginZ + f.z, 2.5, 0.72]);
  for (const fw of firewoodPlacements) aoAnchors.push([fw.x, ovOriginZ + fw.z, 2.2, 0.58]);

  const sharedPavingMat = createOverlookStonePavingMaterial(cobbleDiff, cobbleNor, snowDiff, warmAnchors, aoAnchors);

  // =========================================================================
  // 1. 貼崖弧形《守燈人託付迴廊》（與觀景台完全同石同雪、底角雪堆幼松、兩翼深炭石護欄收邊）
  // =========================================================================
  if (vestibuleSlot) {
    slotRegistry.mountSlot(
      root,
      vestibuleSlot,
      2.2,
      (g) => {
        const centerLocalZ = -764.0;
        const rInner = 751.8;
        const rOuter = 773.8;
        const rMid = (rInner + rOuter) * 0.5; // 762.8
        const halfAng = 0.145; // X: -112m .. +112m
        const aStart = Math.PI * 0.5 - halfAng;
        const aEnd = Math.PI * 0.5 + halfAng;

        // (A) 深植南懸崖岩壁的厚實深炭石台基 ＋ 與觀景台齊平無縫的圓角石板鋪面 (localY=0.305 -> world 2.505)
        const arcShape = new THREE.Shape();
        arcShape.absarc(0, centerLocalZ, rOuter, aStart, aEnd, false);
        arcShape.absarc(0, centerLocalZ, rInner, aEnd, aStart, true);
        arcShape.closePath();

        const baseGeo = new THREE.ExtrudeGeometry(arcShape, { depth: 5.8, bevelEnabled: false, curveSegments: 48 });
        baseGeo.rotateX(Math.PI * 0.5);
        baseGeo.translate(0, 0.06, 0);
        g.add(slotRegistry.makeBlockMesh(baseGeo, mats.stone));

        const pavingShape = new THREE.Shape();
        pavingShape.absarc(0, centerLocalZ, rOuter, aStart, aEnd, false);
        pavingShape.absarc(0, centerLocalZ, rInner - 0.6, aEnd, aStart, true);
        pavingShape.closePath();
        const pavingGeo = new THREE.ExtrudeGeometry(pavingShape, { depth: 0.22, bevelEnabled: false, curveSegments: 48 });
        pavingGeo.rotateX(Math.PI * 0.5);
        pavingGeo.translate(0, 0.296, 0);
        g.add(slotRegistry.makeBlockMesh(pavingGeo, sharedPavingMat));

        // (B) 兩翼各 6 跨連續哥德雕石拱廊（深炭冷青灰壓深 ~24% ＋ 朝天奶油厚雪覆蓋，與巨型石墩 100% 統一！）
        const gateHalfAng = Math.asin(25.2 / rMid);
        const wingBays = 6;
        const archBayPlacements = [];
        const wingRanges = [
          [aStart, Math.PI * 0.5 - gateHalfAng],
          [Math.PI * 0.5 + gateHalfAng, aEnd]
        ];
        for (const [w0, w1] of wingRanges) {
          for (let bi = 0; bi < wingBays; bi++) {
            const angMid = w0 + ((bi + 0.5) / wingBays) * (w1 - w0);
            archBayPlacements.push({
              x: Math.cos(angMid) * rMid,
              y: 0.305,
              z: centerLocalZ + Math.sin(angMid) * rMid,
              rotY: -(angMid - Math.PI * 0.5) + Math.PI * 0.5,
              scale: 1.0
            });
          }
        }

        spawnGlbInstanced(g, './models/arch/f090_vestibule_arch_bay_tripo.glb', archBayPlacements, {
          targetHeight: 19.2,
          sinkY: 0.08,
          stoneDarken: 0.74,
          harmonyStrength: 0.72,
          frostStrength: 0.58,
          detailNormalStrength: 0.48,
          detailAlbedoStrength: 0.72,
          lockStoneRoughness: true,
          envMapIntensity: 1.12,
          castShadow: false,
          colliderUrl: './models/colliders/f090_vestibule_arch_bay_tripo_col.glb'
        });

        // (C) 中央高聳哥德凱旋大拱門／巨型扶壁石墩（高權重雙頻 2K 切石 Triplanar Detail ＋ 雪粒法線，消除放大水彩泥感！）
        spawnGlbClones(g, './models/landmarks/f090_south_vestibule_gate.glb', [
          { x: 0, y: 0.305, z: centerLocalZ + rMid, rotY: 0 }
        ], {
          targetHeight: 34.4,
          sinkY: 0.22,
          stoneDarken: 0.92,
          harmonyStrength: 0.55,
          frostStrength: 0.30,
          detailNormalStrength: 0.82,
          detailScale: 0.64,
          detailAlbedoStrength: 1.38,
          lockStoneRoughness: true,
          envMapIntensity: 1.12,
          castShadow: false,
          colliderUrl: './models/colliders/f090_south_vestibule_gate_col.glb'
        });

        // (D) 巨型石墩扶壁底角 ＋ 兩翼哥德柱礎 3D 奶油雪堆與覆雪幼松（留清中央通道 |x|<9.5 與左右側向繞行通道 |x|∈[21.5,25.5]！）
        const snowbankA = [];
        const snowbankB = [];
        const snowbankD = [];
        const cornerPines = [];
        const cornerBushes = [];

        // 1) 巨型石墩左右南側扶壁底角成團雪堆、紅果冬青與幼松
        for (const side of [-1, 1]) {
          const zGateS = centerLocalZ + rMid + 5.9;
          snowbankD.push(
            { x: side * 12.6, y: 0.305, z: zGateS + 0.4, rotY: side * 0.28, scaleXYZ: [1.35, 1.05, 1.15] },
            { x: side * 17.6, y: 0.305, z: zGateS + 0.1, rotY: -side * 0.22, scaleXYZ: [1.45, 1.15, 1.25] }
          );
          snowbankA.push(
            { x: side * 20.1, y: 0.305, z: zGateS - 1.6, rotY: side * 1.15, scaleXYZ: [1.25, 1.02, 1.10] },
            { x: side * 15.2, y: 0.305, z: zGateS + 1.1, rotY: side * 0.12, scaleXYZ: [1.18, 0.88, 1.05] }
          );
          cornerBushes.push(
            { x: side * 14.0, y: 0.305, z: zGateS + 1.2, rotY: side * 0.8, scale: 1.05 },
            { x: side * 18.9, y: 0.305, z: zGateS + 0.8, rotY: -side * 0.5, scale: 1.12 }
          );
          cornerPines.push(
            { x: side * 19.6, y: 0.305, z: zGateS + 1.3, rotY: side * 0.65, scale: 1.0 }
          );
        }

        // 2) 兩翼哥德長廊南側柱腳柔邊雪堆（徹底消除柱礎與鋪面硬接縫）
        for (const [w0, w1] of wingRanges) {
          for (let bi = 0; bi < wingBays; bi++) {
            const ang = w0 + ((bi + 0.5) / wingBays) * (w1 - w0);
            const rS = rMid + 4.85;
            const sx = Math.cos(ang) * rS;
            const sz = centerLocalZ + Math.sin(ang) * rS;
            const tanRot = -(ang - Math.PI * 0.5);
            if (bi % 2 === 0) {
              snowbankB.push({ x: sx, y: 0.305, z: sz, rotY: tanRot + 0.08, scaleXYZ: [1.28, 0.86, 1.02] });
            } else {
              snowbankA.push({ x: sx, y: 0.305, z: sz, rotY: tanRot - 0.10, scaleXYZ: [1.15, 0.82, 0.96] });
            }
            if (bi === 1 || bi === 4) {
              cornerBushes.push({ x: sx, y: 0.305, z: sz + 0.7, rotY: tanRot + 0.6, scale: 0.92 });
            }
          }
        }

        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_snowbank_a.glb', snowbankA, {
          preserveOriginY: true, sinkY: 0.08, frostStrength: 0.0, cullDistance: 165, castShadow: false
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_snowbank_b.glb', snowbankB, {
          preserveOriginY: true, sinkY: 0.08, frostStrength: 0.0, cullDistance: 165, castShadow: false
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_snowbank_d.glb', snowbankD, {
          preserveOriginY: true, sinkY: 0.09, frostStrength: 0.0, cullDistance: 165, castShadow: false
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_snow_bush_c.glb', cornerBushes, {
          targetHeight: 1.08, sinkY: 0.06, frostStrength: 0.0, cullDistance: 140, castShadow: false
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_alpine_pine_young.glb', cornerPines, {
          targetHeight: 5.4, sinkY: 0.12, frostStrength: 0.0, cullDistance: 180, castShadow: false
        });

        // (E) 兩翼懸崖南緣（|x| > 43m）補齊深炭覆雪矮石護欄與帶燈石門柱，消滅光禿禿切出的灰石平台邊緣！
        const wingWallA = [];
        const wingWallC = [];
        const wingPillars = [];
        const rWingRim = rOuter - 0.82;
        const overlookCutoffAng = Math.asin(43.2 / rWingRim);
        const wingRimRanges = [
          [aStart + 0.004, Math.PI * 0.5 - overlookCutoffAng],
          [Math.PI * 0.5 + overlookCutoffAng, aEnd - 0.004]
        ];
        for (const [r0, r1] of wingRimRanges) {
          const arcLen = (r1 - r0) * rWingRim;
          const segs = Math.max(4, Math.round(arcLen / 3.25));
          for (let si = 0; si < segs; si++) {
            const ang = r0 + ((si + 0.5) / segs) * (r1 - r0);
            const wx = Math.cos(ang) * rWingRim;
            const wz = centerLocalZ + Math.sin(ang) * rWingRim;
            const rotY = -(ang - Math.PI * 0.5);
            if (si % 2 === 0) wingWallA.push({ x: wx, y: 0.305, z: wz, rotY, scale: 1.06 });
            else wingWallC.push({ x: wx, y: 0.305, z: wz, rotY, scale: 0.94 });
          }
          for (const pFrac of [0.02, 0.35, 0.68, 0.98]) {
            const pAng = r0 + pFrac * (r1 - r0);
            wingPillars.push({
              x: Math.cos(pAng) * rWingRim,
              y: 0.305,
              z: centerLocalZ + Math.sin(pAng) * rWingRim,
              rotY: -(pAng - Math.PI * 0.5)
            });
          }
        }
        spawnGlbInstanced(g, './models/props/f090_low_wall_a.glb', wingWallA, {
          targetHeight: 1.28, sinkY: 0.06, frostStrength: 0.0, cullDistance: 190, castShadow: false, collide: false
        });
        spawnGlbInstanced(g, './models/props/f090_low_wall_c.glb', wingWallC, {
          targetHeight: 1.32, sinkY: 0.06, frostStrength: 0.0, cullDistance: 190, castShadow: false, collide: false
        });
        spawnGlbInstanced(g, './models/props/f090_wall_pillar_lamp.glb', wingPillars, {
          targetHeight: 3.05, sinkY: 0.06, frostStrength: 0.0, cullDistance: 210, castShadow: false, collide: true
        });
      },
      { showBounds: false, showLabel: true }
    );
  }

  // =========================================================================
  // 2. 正南外懸 45m《深炭切石燈火觀景長廊》（0 灰盒白模、0 凌空碎片、3A 深炭石護欄與成團暖冬休憩區）
  // =========================================================================
  if (overlookSlot) {
    slotRegistry.mountSlot(
      root,
      overlookSlot,
      2.2,
      (g) => {
        // (A) 主承重平台（北緣延伸至 -10.0m 完整覆蓋交界帶，徹底消滅任何 5mm 接縫線！）
        const uShape = new THREE.Shape();
        uShape.moveTo(-halfW, -10.2);
        uShape.lineTo(-halfW, straightExt);
        uShape.absarc(0, straightExt, halfW, Math.PI, 0, true);
        uShape.lineTo(halfW, -10.2);
        uShape.closePath();

        const deckGeo = new THREE.ExtrudeGeometry(uShape, {
          depth: 2.7,
          bevelEnabled: false,
          curveSegments: 56
        });
        deckGeo.rotateX(Math.PI * 0.5);
        deckGeo.translate(0, 0.30, 0);
        g.add(slotRegistry.makeBlockMesh(deckGeo, sharedPavingMat));

        // 中軸禮儀暗銅壓邊線（保留優雅中軸導引儀式感，去掉突兀重複貼圖塊）
        const trimBandL = new THREE.BoxGeometry(0.24, 0.032, halfW - 1.5);
        trimBandL.translate(-3.45, 0.312, (halfW - 4.5) * 0.5);
        g.add(new THREE.Mesh(trimBandL, mats.bronzeAccent));
        const trimBandR = trimBandL.clone();
        trimBandR.translate(6.90, 0, 0);
        g.add(new THREE.Mesh(trimBandR, mats.bronzeAccent));

        // (B) 下方五道重型暗鍛鐵鉚釘懸挑飛扶壁拱肋（頂入 Z=+775m 的 35m 厚岩鐵懸崖外壁）
        for (const [sx, sLen, pitch] of [
          [-28, 30.0, -0.74],
          [-14, 35.0, -0.78],
          [0, 37.5, -0.80],
          [14, 35.0, -0.78],
          [28, 30.0, -0.74]
        ]) {
          const strutGroup = new THREE.Group();
          strutGroup.position.set(sx, -14.2, 16.0);
          strutGroup.rotation.x = pitch;

          const web = new THREE.BoxGeometry(2.6, sLen, 3.8);
          strutGroup.add(slotRegistry.makeBlockMesh(web, mats.coldSteel, { collide: false }));

          const flange = new THREE.BoxGeometry(3.4, sLen * 0.96, 0.85);
          flange.translate(0, 0, 1.85);
          strutGroup.add(new THREE.Mesh(flange, mats.silverSteel));
          g.add(strutGroup);
        }

        // (C) 3A 觀景台邊界護欄：深炭覆雪矮石院牆 (f090_low_wall_a / c) ＋ 8 根帶燈石門柱 ＋ 6 盞哥德單頭鑄鐵路燈
        const lowWallASpots = [];
        const lowWallCSpots = [];
        const pillarLampSpots = [];
        const singleLampSpots = [];

        for (const deg of pillarAnglesDeg) {
          const rad = (deg * Math.PI) / 180;
          pillarLampSpots.push({
            x: Math.sin(rad) * railR,
            y: 0.30,
            z: straightExt + Math.cos(rad) * railR,
            rotY: rad
          });
        }

        // 在 8 根帶燈石門柱之間的 7 段圓弧，每段無縫切線密排 5 節深炭覆雪矮石牆
        for (let si = 0; si < pillarAnglesDeg.length - 1; si++) {
          const d0 = pillarAnglesDeg[si] + 2.4;
          const d1 = pillarAnglesDeg[si + 1] - 2.4;
          const segCount = 5;
          for (let k = 0; k < segCount; k++) {
            const deg = d0 + ((k + 0.5) / segCount) * (d1 - d0);
            const rad = (deg * Math.PI) / 180;
            const pt = {
              x: Math.sin(rad) * railR,
              y: 0.30,
              z: straightExt + Math.cos(rad) * railR,
              rotY: rad,
              scale: (si + k) % 2 === 0 ? 1.08 : 0.94
            };
            if ((si + k) % 2 === 0) lowWallASpots.push(pt);
            else lowWallCSpots.push(pt);
          }
        }

        // 東西兩側直邊收口段（z ∈ [-3.2, +3.0]）補齊 2 節矮牆無縫接往兩翼託付迴廊護牆
        for (const side of [-1, 1]) {
          const wallRot = side < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          lowWallASpots.push({ x: side * railR, y: 0.30, z: -1.6, rotY: wallRot, scale: 1.06 });
          lowWallCSpots.push({ x: side * railR, y: 0.30, z:  1.4, rotY: wallRot, scale: 0.94 });
        }

        // 6 盞哥德單頭鑄鐵路燈（緊貼深炭石護欄內側對稱排佈）
        for (const deg of lampAnglesDeg) {
          const rad = (deg * Math.PI) / 180;
          const lr = railR - 1.05;
          const lx = Math.sin(rad) * lr;
          const lz = straightExt + Math.cos(rad) * lr;
          singleLampSpots.push({ x: lx, y: 0.30, z: lz, rotY: rad + Math.PI });

          const lampCol = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 3.2, 8), mats.coldSteel);
          lampCol.position.set(lx, 1.90, lz);
          lampCol.visible = false;
          g.add(lampCol);
          slotRegistry.registerCollider(lampCol);
        }

        spawnGlbInstanced(g, './models/props/f090_low_wall_a.glb', lowWallASpots, {
          targetHeight: 1.28, sinkY: 0.06, frostStrength: 0.0, cullDistance: 210, castShadow: false, collide: false
        });
        spawnGlbInstanced(g, './models/props/f090_low_wall_c.glb', lowWallCSpots, {
          targetHeight: 1.32, sinkY: 0.06, frostStrength: 0.0, cullDistance: 210, castShadow: false, collide: false
        });
        spawnGlbInstanced(g, './models/props/f090_wall_pillar_lamp.glb', pillarLampSpots, {
          targetHeight: 3.15, sinkY: 0.06, frostStrength: 0.0, cullDistance: 230, castShadow: false, collide: true
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_lamp_single_a.glb', singleLampSpots, {
          targetHeight: 4.15, sinkY: 0.05, frostStrength: 0.0, cullDistance: 210, castShadow: false, collide: false
        });

        // 外弧柔邊防墜透明物理碰撞圍欄（貼齊新深炭石護欄內緣，行走絲滑不卡角）
        const railColliderGeo = new THREE.CylinderGeometry(railR - 0.35, railR - 0.35, 1.6, 40, 1, true, -Math.PI * 0.495, Math.PI * 0.99);
        railColliderGeo.translate(0, 1.10, straightExt);
        const railCollider = new THREE.Mesh(railColliderGeo, mats.coldSteel);
        railCollider.visible = false;
        g.add(railCollider);
        slotRegistry.registerCollider(railCollider);

        // 外弧內緣點綴軟奶油雪堆（自然嵌合矮石牆腳與圓角石板）
        const rimSnowSpots = [];
        for (const deg of [-78, -54, -18, 18, 54, 78]) {
          const rad = (deg * Math.PI) / 180;
          const sr = railR - 1.15;
          rimSnowSpots.push({
            x: Math.sin(rad) * sr,
            y: 0.30,
            z: straightExt + Math.cos(rad) * sr,
            rotY: rad,
            scaleXYZ: [1.15, 0.78, 0.92]
          });
        }
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_snowbank_c.glb', rimSnowSpots, {
          preserveOriginY: true, sinkY: 0.07, frostStrength: 0.0, cullDistance: 150, castShadow: false
        });

        // (D) 最南端中心：《第 90 層開拓層主 TOMMYKM 蒼穹星象青銅銘牌石碑座 2A — 雙階深炭切石八角基台》
        const ovDaisDiff = cobbleDiff.clone();
        ovDaisDiff.needsUpdate = true;
        ovDaisDiff.repeat.set(4.0, 1.0);
        const ovDaisNor = cobbleNor.clone();
        ovDaisNor.needsUpdate = true;
        ovDaisNor.repeat.set(4.0, 1.0);
        const overlookDaisMat = new THREE.MeshStandardMaterial({
          map: ovDaisDiff,
          normalMap: ovDaisNor,
          color: 0x455166,
          roughness: 0.68,
          metalness: 0.08
        });
        const daisBot = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.3, 0.32, 8), overlookDaisMat);
        daisBot.position.set(0, 0.46, tipZ);
        g.add(daisBot);
        slotRegistry.registerCollider(daisBot);

        const daisTopMat = overlookDaisMat.clone();
        daisTopMat.color.setHex(0x526078);
        const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.24, 8), daisTopMat);
        daisTop.position.set(0, 0.74, tipZ);
        g.add(daisTop);
        slotRegistry.registerCollider(daisTop);

        const keeperMonument = new THREE.Group();
        keeperMonument.position.set(0, 0.84, tipZ);

        spawnGlbClones(keeperMonument, './models/arch/f090_keeper_monument_tripo.glb', [
          { x: 0, y: 0, z: 0, rotY: Math.PI * 0.5 }
        ], {
          targetHeight: 3.65,
          sinkY: 0.02,
          frostStrength: 0.16,
          envMapIntensity: 1.20,
          castShadow: true,
          colliderUrl: './models/colliders/f090_keeper_monument_tripo_col.glb'
        });

        const lanternCoreMat = new THREE.MeshStandardMaterial({
          color: 0xffb86a,
          emissive: new THREE.Color(0xff741c),
          emissiveIntensity: 2.35,
          roughness: 0.20,
          metalness: 0.05
        });
        const lanternCoreGeo = new THREE.SphereGeometry(0.095, 14, 12);
        lanternCoreGeo.scale(0.85, 1.32, 0.85);
        for (const lxOff of [-1.66, 1.66]) {
          const coreMesh = new THREE.Mesh(lanternCoreGeo, lanternCoreMat);
          coreMesh.name = 'f090_2a_lantern_flame_core';
          coreMesh.position.set(lxOff, 1.21, 0.0);
          keeperMonument.add(coreMesh);
        }
        // 常駐 PointLight #1（全模組維持嚴格 3 盞，0 新增）
        const tipLight = new THREE.PointLight(0xff842a, 10.4, 22.0, 1.40);
        tipLight.position.set(0, 1.45, 0.18);
        keeperMonument.add(tipLight);

        const starOrbMat = new THREE.MeshStandardMaterial({
          color: 0xd8f3ff,
          emissive: new THREE.Color(0x68ccff),
          emissiveIntensity: 2.6,
          roughness: 0.12,
          metalness: 0.10
        });
        const starOrb = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), starOrbMat);
        starOrb.name = 'f090_2a_armillary_crystal_orb';
        starOrb.position.set(0, 2.83, 0);
        keeperMonument.add(starOrb);

        const starRingMat = new THREE.MeshStandardMaterial({
          color: 0xd9b372,
          emissive: new THREE.Color(0xb88636),
          emissiveIntensity: 0.65,
          roughness: 0.28,
          metalness: 0.85
        });
        for (const [rx, ry, rz] of [[0.42, 0.2, 0.18], [-0.52, -0.35, 0.65]]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 8, 32), starRingMat);
          ring.name = 'f090_2a_armillary_glow_ring';
          ring.position.set(0, 2.83, 0);
          ring.rotation.set(rx, ry, rz);
          keeperMonument.add(ring);
        }
        // 常駐 PointLight #2
        const starLight = new THREE.PointLight(0x8fd6ff, 3.4, 8.5, 1.55);
        starLight.position.set(0, 2.83, 0);
        keeperMonument.add(starLight);
        g.add(keeperMonument);

        // (E) 前景四角捲腳鍛鐵提手玻璃孤燈（紮實落於 y=0.30 石板面、退入新深炭石護欄內側，0 浮空！）
        const view01Deg = (-43.5 * Math.PI) / 180;
        const view01R = railR - 2.15;
        const lx = Math.sin(view01Deg) * view01R;
        const lz = straightExt + Math.cos(view01Deg) * view01R;
        spawnGlbClones(g, './models/props/f090_hurricane_lantern.glb', [
          { x: lx, y: 0.30, z: lz, rotY: -0.45 }
        ], {
          targetHeight: 1.05,
          sinkY: 0.02,
          frostStrength: 0.18,
          collide: true
        });
        // 常駐 PointLight #3
        const view01WarmLight = new THREE.PointLight(0xff842a, 8.8, 17.0, 1.42);
        view01WarmLight.position.set(lx, 0.82, lz);
        g.add(view01WarmLight);

        // (F) 4 組靠邊成團暖冬休憩區（嚴守 Cluster Rule：覆雪長椅＋方形大火盆＋劈柴架＋冬青花箱，中央石板零散落孤椅！）
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_bench_armrest.glb', benchPlacements, {
          targetHeight: 1.10, sinkY: 0.04, frostStrength: 0.0, cullDistance: 170, castShadow: false, collide: true
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_brazier_square.glb', brazierPlacements, {
          targetHeight: 1.55, sinkY: 0.05, frostStrength: 0.0, cullDistance: 175, castShadow: false, collide: true
        });
        spawnGlbInstanced(g, './models/props/f090_firewood_rack_a.glb', firewoodPlacements, {
          targetHeight: 1.42, sinkY: 0.05, frostStrength: 0.0, cullDistance: 150, castShadow: false, collide: true
        });
        spawnGlbInstanced(g, '../../shared/winter-christmas-pack/props/f090_planter_box_a.glb', planterPlacements, {
          targetHeight: 0.92, sinkY: 0.04, frostStrength: 0.0, cullDistance: 150, castShadow: false, collide: true
        });

        // 4 座大火盆炙熱橘紅炭心（與新石板 Shader 內建的 0 Draw Call 橘紅石面反光完美呼應，無人工圓光斑貼片！）
        const emberMat = new THREE.MeshStandardMaterial({
          color: 0xffb86a,
          emissive: new THREE.Color(0xff6a18),
          emissiveIntensity: 2.4,
          roughness: 0.24,
          metalness: 0.04
        });
        const emberInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.30, 10, 8), emberMat, brazierPlacements.length);
        const emberDummy = new THREE.Object3D();
        brazierPlacements.forEach((b, idx) => {
          emberDummy.position.set(b.x, 1.35, b.z);
          emberDummy.scale.set(1.12, 0.62, 1.12);
          emberDummy.updateMatrix();
          emberInst.setMatrixAt(idx, emberDummy.matrix);
        });
        emberInst.instanceMatrix.needsUpdate = true;
        emberInst.matrixAutoUpdate = false;
        emberInst.updateMatrix();
        g.add(emberInst);
      },
      { showBounds: false, showLabel: true }
    );
  }

  function update() {
    // 已移除 260 枚懸空名牌每幀矩陣重算，零 CPU 每幀負擔
  }

  return { root, update };
}
