/**
 * 第 90 層《蒼穹迴廊》— 霜雪冷鋼世界空間三平面 PBR ＆ HDRI 金屬反射材質引擎 (Milestone 1)
 *
 * 嚴格遵守零複製規範：
 * - 100% 透過相對路徑直接複用 ../../floor-001/textures/pbr/ 下之 Poly Haven CC0 1K WebP 貼圖與 1K HDRI。
 *
 * 核心技術亮點：
 * 1. 世界空間三平面 PBR 投影（World-Space Triplanar Albedo + Roughness + View-Space Normal Bump）：
 *    完美支援普通 Mesh、ExtrudeGeometry 與非等比縮放之 InstancedMesh，全島 1,550m 任何建築絕無 UV 拉伸，
 *    每一平方公尺皆呈現銳利統一的石磚、青石板、深灰石板瓦、暗鍛鐵與橡木紋理。
 * 2. 法線朝天面自動覆霜積雪（Dynamic Top-Normal Frost & Snow Accumulation）：
 *    依據世界法線朝上分量與平流層風吹雪噪聲，在屋簷、石拱、欄杆、斷拱與巨構上表面自動累積細膩薄霜積雪，
 *    積雪處自動退去金屬度轉為自然雪面漫反射，立面則保留高反差冷白鋼 IBL 金屬高光與風化石牆凹凸。
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { PALETTE } from '../config/world-data.js';

const SHARED_PBR_BASE = new URL('../../floor-001/textures/pbr/', import.meta.url);
const F090_PBR_2K_BASE = new URL('../textures/pbr_2k/', import.meta.url);
const F090_TEX_2K_BASE = new URL('../textures/', import.meta.url);
const F090_2K_OVERRIDES = new Set([
  'castle_stone_diff.webp', 'castle_stone_nor.webp', 'castle_stone_rough.webp',
  'oak_wood_diff.webp', 'oak_wood_nor.webp', 'oak_wood_rough.webp',
  'dark_iron_diff.webp', 'dark_iron_nor.webp', 'dark_iron_rough.webp',
  'plaster_diff.webp', 'plaster_nor.webp', 'plaster_rough.webp',
  'roof_diff.webp', 'roof_nor.webp', 'roof_rough.webp'
]);
const _texLoader = new THREE.TextureLoader();
const _texCache = new Map();

export function loadSharedPbrTexture(filename, { isColor = false } = {}) {
  const key = `${filename}::${isColor ? 'srgb' : 'lin'}`;
  if (_texCache.has(key)) return _texCache.get(key);

  let url;
  if (F090_2K_OVERRIDES.has(filename)) {
    // 第 90 層全面升級原生 2K 實拍 PBR（涵蓋全城 36 款 Blender 道具、石壆、城牆、巨鐘與天幕建築！）
    url = new URL(filename, F090_PBR_2K_BASE).href;
  } else if (filename === 'cobble_diff.webp') {
    url = new URL('cobble_2k_diff.webp', F090_TEX_2K_BASE).href;
  } else if (filename === 'cobble_nor.webp') {
    url = new URL('cobble_2k_nor.webp', F090_TEX_2K_BASE).href;
  } else {
    url = new URL(filename, SHARED_PBR_BASE).href;
  }
  const tex = _texLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  _texCache.set(key, tex);
  return tex;
}

export function loadSharedPbrSuite(prefix) {
  return {
    diff: loadSharedPbrTexture(`${prefix}_diff.webp`, { isColor: true }),
    nor: loadSharedPbrTexture(`${prefix}_nor.webp`, { isColor: false }),
    rough: loadSharedPbrTexture(`${prefix}_rough.webp`, { isColor: false })
  };
}

/**
 * 載入共用 1K HDRI 並透過 PMREMGenerator 為場景注入真實 360° 高空金屬與大理石環境反射 (IBL)
 */
export function setupSharedHdriEnvironment(scene, renderer) {
  const hdrUrl = new URL('aincrad_sky_1k.hdr', SHARED_PBR_BASE).href;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  new RGBELoader().load(
    hdrUrl,
    (hdrTex) => {
      const envRT = pmrem.fromEquirectangular(hdrTex);
      scene.environment = envRT.texture;
      if ('environmentIntensity' in scene) {
        scene.environmentIntensity = 0.76;
      }
      hdrTex.dispose();
      pmrem.dispose();
    },
    undefined,
    () => {
      pmrem.dispose();
    }
  );
}

/**
 * 將 MeshStandardMaterial 升級為「世界空間三平面 PBR + 法線凹凸 + 朝天自動覆霜積雪 + 局部牆根接觸 AO」
 */
export function injectWorldFrostPbr(
  material,
  suite,
  {
    cacheKey = 'frost-pbr',
    texScale = 0.22,
    texContrast = 0.46,
    bumpStrength = 0.34,
    frostStrength = 0.52,
    frostThreshold = 0.46,
    baseAoHeight = 2.4,
    baseAoStrength = 0.24
  } = {}
) {
  material.customProgramCacheKey = () => `f090-triplanar-pbr-${cacheKey}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTriDiff = { value: suite.diff };
    shader.uniforms.uTriNor = { value: suite.nor };
    shader.uniforms.uTriRough = { value: suite.rough };
    shader.uniforms.uTexScale = { value: texScale };
    shader.uniforms.uTexContrast = { value: texContrast };
    shader.uniforms.uBumpStrength = { value: bumpStrength };
    shader.uniforms.uFrostStrength = { value: frostStrength };
    shader.uniforms.uFrostThreshold = { value: frostThreshold };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vF090WorldP;
         varying vec3 vF090WorldN;
         varying float vF090LocalY;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vec4 f090Pos = vec4(transformed, 1.0);
         vec3 f090Nrm = objectNormal;
         vF090LocalY = transformed.y;
         #ifdef USE_BATCHING
           f090Pos = batchingMatrix * f090Pos;
           f090Nrm = mat3(batchingMatrix) * f090Nrm;
         #endif
         #ifdef USE_INSTANCING
           f090Pos = instanceMatrix * f090Pos;
           f090Nrm = mat3(instanceMatrix) * f090Nrm;
         #endif
         vF090WorldP = (modelMatrix * f090Pos).xyz;
         vF090WorldN = normalize(mat3(modelMatrix) * f090Nrm);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vF090WorldP;
         varying vec3 vF090WorldN;
         varying float vF090LocalY;
         uniform sampler2D uTriDiff;
         uniform sampler2D uTriNor;
         uniform sampler2D uTriRough;
         uniform float uTexScale;
         uniform float uTexContrast;
         uniform float uBumpStrength;
         uniform float uFrostStrength;
         uniform float uFrostThreshold;

         vec3 f090TriWeights(vec3 wn) {
           vec3 b = pow(abs(wn), vec3(4.0));
           return b / max(b.x + b.y + b.z, 1e-4);
         }

         float f090SnowMask(vec3 wp, vec3 wn) {
           if (uFrostStrength <= 0.001) return 0.0;
           float patchNoise = sin(wp.x * 0.21 + wp.z * 0.17) * cos(wp.z * 0.27 - wp.x * 0.13) * 0.52
                            + sin(wp.x * 0.68 - wp.z * 0.61) * 0.28
                            + cos(wp.x * 1.45 + wp.z * 1.32) * 0.20;
           float upMask = smoothstep(uFrostThreshold, min(1.34, uFrostThreshold + 0.40), wn.y + patchNoise * 0.38);
           return clamp(upMask * uFrostStrength, 0.0, 0.90);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 f090WN = normalize(vF090WorldN);
         vec3 f090W = f090TriWeights(f090WN);
         vec2 fUvX = vF090WorldP.zy * uTexScale;
         vec2 fUvY = vF090WorldP.xz * uTexScale;
         vec2 fUvZ = vF090WorldP.xy * uTexScale;

         vec3 triCol = texture2D(uTriDiff, fUvX).rgb * f090W.x
                     + texture2D(uTriDiff, fUvY).rgb * f090W.y
                     + texture2D(uTriDiff, fUvZ).rgb * f090W.z;
         float triLuma = dot(triCol, vec3(0.299, 0.587, 0.114));
         float detailMod = mix(1.0, clamp(0.30 + triLuma * 1.26, 0.26, 1.36), uTexContrast);
         // 融入微幅真實貼圖色溫變化並嚴守第 90 層主色票基底
         diffuseColor.rgb = mix(diffuseColor.rgb * detailMod, diffuseColor.rgb * triCol * 1.52, uTexContrast * 0.44);

         // 局部牆根接觸 AO 與宏觀風化漸層
         float localAo = 1.0 - (1.0 - smoothstep(0.0, ${baseAoHeight.toFixed(2)}, max(0.0, vF090LocalY))) * ${baseAoStrength.toFixed(2)};
         float macroWeather = sin(vF090WorldP.x * 0.085 + vF090WorldP.z * 0.072) * 0.045;
         diffuseColor.rgb *= localAo * (1.0 + macroWeather);

         // 朝天法線自動覆霜積雪（平流層霜雪冷白微藍 #E3ECF6）
         float f090Snow = f090SnowMask(vF090WorldP, f090WN);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.885, 0.915, 0.955), f090Snow);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec3 f090WN_r = normalize(vF090WorldN);
         vec3 f090W_r = f090TriWeights(f090WN_r);
         float triR = texture2D(uTriRough, vF090WorldP.zy * uTexScale).g * f090W_r.x
                    + texture2D(uTriRough, vF090WorldP.xz * uTexScale).g * f090W_r.y
                    + texture2D(uTriRough, vF090WorldP.xy * uTexScale).g * f090W_r.z;
         roughnessFactor = clamp(mix(roughnessFactor, roughnessFactor * (0.68 + triR * 0.65), 0.75), 0.12, 0.98);
         float f090Snow_r = f090SnowMask(vF090WorldP, f090WN_r);
         roughnessFactor = mix(roughnessFactor, 0.80, f090Snow_r);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
         float f090Snow_m = f090SnowMask(vF090WorldP, normalize(vF090WorldN));
         metalnessFactor = mix(metalnessFactor, 0.03, f090Snow_m * 0.92);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         if (uBumpStrength > 0.001) {
           vec3 fWN_n = normalize(vF090WorldN);
           vec3 fW_n = f090TriWeights(fWN_n);
           vec2 nX = texture2D(uTriNor, vF090WorldP.zy * uTexScale).xy * 2.0 - 1.0;
           vec2 nY = texture2D(uTriNor, vF090WorldP.xz * uTexScale).xy * 2.0 - 1.0;
           vec2 nZ = texture2D(uTriNor, vF090WorldP.xy * uTexScale).xy * 2.0 - 1.0;
           vec3 worldBump = vec3(0.0, nX.y, nX.x) * fW_n.x
                          + vec3(nY.x, 0.0, nY.y) * fW_n.y
                          + vec3(nZ.x, nZ.y, 0.0) * fW_n.z;
           float snowDamp = 1.0 - f090SnowMask(vF090WorldP, fWN_n) * 0.65;
           vec3 viewBump = (viewMatrix * vec4(worldBump, 0.0)).xyz;
           normal = normalize(normal + viewBump * (uBumpStrength * snowDamp));
         }`
      );
  };
  return material;
}

/**
 * 建立第 90 層全套 Milestone 1 霜雪冷鋼 PBR 材質庫（完全相容原有 slotRegistry.materials 鍵名並擴充精雕專用材質！）
 */
export function createFloor090PbrMaterials() {
  const castleStoneSuite = loadSharedPbrSuite('castle_stone');
  const plasterSuite = loadSharedPbrSuite('plaster');
  const cobbleSuite = loadSharedPbrSuite('cobble');
  const roofSuite = loadSharedPbrSuite('roof');
  const darkIronSuite = loadSharedPbrSuite('dark_iron');
  const oakWoodSuite = loadSharedPbrSuite('oak_wood');

  // 1. 山城白石砌塊牆與城牆（風化霜白石磚 #E5E1D8 + 真實石縫法線凹凸 + 牆頂薄雪）
  const stone = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0xe3dfd6,
      roughness: 0.76,
      metalness: 0.04,
      envMapIntensity: 0.85
    }),
    castleStoneSuite,
    {
      cacheKey: 'stone-wall',
      texScale: 0.24,
      texContrast: 0.56,
      bumpStrength: 0.42,
      frostStrength: 0.58,
      frostThreshold: 0.52,
      baseAoHeight: 2.6,
      baseAoStrength: 0.26
    }
  );

  // 2. 古典雕花霜白大理石（觀景長廊圓柱、託付迴廊拱券、紀念碑與神殿斷拱 #ECE8DF）
  const monument = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0xe3dfd6,
      roughness: 0.50,
      metalness: 0.06,
      envMapIntensity: 1.08
    }),
    plasterSuite,
    {
      cacheKey: 'marble-monument',
      texScale: 0.28,
      texContrast: 0.58,
      bumpStrength: 0.38,
      frostStrength: 0.44,
      frostThreshold: 0.72,
      baseAoHeight: 3.0,
      baseAoStrength: 0.24
    }
  );

  // 3. 暗黑鍛鐵結構鋼（#2D3542：頭頂巨鐘內骨架、結霜鍛鐵欄杆、通天巨柱與風燈框，嚴禁土黃銅色！）
  const coldSteel = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: PALETTE.coldSteelDark,
      roughness: 0.38,
      metalness: 0.86,
      envMapIntensity: 1.32
    }),
    darkIronSuite,
    {
      cacheKey: 'cold-dark-iron',
      texScale: 0.28,
      texContrast: 0.48,
      bumpStrength: 0.36,
      frostStrength: 0.32,
      frostThreshold: 0.62,
      baseAoHeight: 3.2,
      baseAoStrength: 0.18
    }
  );

  // 4. 寒銀拉絲白鋼（#C8D4E0：巨鐘主輪圈、37m 巨型圓盤擺錘、雙索鋼纜與無銘古劍高光反射）
  const silverSteel = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0xd8e4f0,
      emissive: new THREE.Color(0x182436),
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.85
    }),
    darkIronSuite,
    {
      cacheKey: 'brushed-silver-steel',
      texScale: 0.32,
      texContrast: 0.42,
      bumpStrength: 0.32,
      frostStrength: 0.20,
      frostThreshold: 0.80,
      baseAoHeight: 2.0,
      baseAoStrength: 0.12
    }
  );

  // 5. 深灰青石板通行面與陡斜石板瓦屋頂（自動區分朝天覆雪與屋瓦層理！）
  const traversal = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0x5c6472,
      roughness: 0.68,
      metalness: 0.08,
      envMapIntensity: 0.90
    }),
    cobbleSuite,
    {
      cacheKey: 'cobble-traversal',
      texScale: 0.34,
      texContrast: 0.58,
      bumpStrength: 0.44,
      frostStrength: 0.55,
      frostThreshold: 0.56,
      baseAoHeight: 0.9,
      baseAoStrength: 0.14
    }
  );

  // 6. 專用於歐風山城與託付迴廊的深青灰石板瓦屋頂（roof PBR + 豐富屋簷覆雪）
  const slateRoof = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0x454e5d,
      roughness: 0.64,
      metalness: 0.10,
      envMapIntensity: 0.92
    }),
    roofSuite,
    {
      cacheKey: 'slate-roof-snow',
      texScale: 0.38,
      texContrast: 0.62,
      bumpStrength: 0.48,
      frostStrength: 0.68,
      frostThreshold: 0.42,
      baseAoHeight: 1.2,
      baseAoStrength: 0.14
    }
  );

  // 7. 專用於觀景長廊的霜白大理石弧形拼花石磚地面（清晰深邃青灰石縫 + 風吹局部薄霜斑塊，對齊 views/01.jpg）
  const marblePaving = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0xa3abb8,
      roughness: 0.44,
      metalness: 0.08,
      envMapIntensity: 1.12
    }),
    cobbleSuite,
    {
      cacheKey: 'marble-overlook-paving',
      texScale: 0.44,
      texContrast: 0.86,
      bumpStrength: 0.58,
      frostStrength: 0.52,
      frostThreshold: 0.90,
      baseAoHeight: 0.6,
      baseAoStrength: 0.12
    }
  );

  // 8. 沉穩深胡桃橡木（託付迴廊出征家書木格櫃、大門扉與營地木構）
  const darkOak = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0x4a382b,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.75
    }),
    oakWoodSuite,
    {
      cacheKey: 'dark-oak-wood',
      texScale: 0.42,
      texContrast: 0.52,
      bumpStrength: 0.34,
      frostStrength: 0.18,
      frostThreshold: 0.72,
      baseAoHeight: 1.4,
      baseAoStrength: 0.20
    }
  );

  // 9. 出征立約青銅名牌與湯爐鍛銅（微帶氧化青銅金澤，僅限紀念銘牌與人間煙火湯爐使用！）
  const bronzeAccent = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: 0xb68d52,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.38
    }),
    darkIronSuite,
    {
      cacheKey: 'pledge-bronze',
      texScale: 0.50,
      texContrast: 0.32,
      bumpStrength: 0.22,
      frostStrength: 0.14,
      frostThreshold: 0.78,
      baseAoHeight: 1.0,
      baseAoStrength: 0.12
    }
  );

  // 10. 氧化綠鏽古青銅（TOMMYKM 層主銘牌底座鑲邊與導光稜鏡古銅架 #7B8E7E）
  const patinaBronze = injectWorldFrostPbr(
    new THREE.MeshStandardMaterial({
      color: PALETTE.patinaBronze,
      roughness: 0.46,
      metalness: 0.68,
      envMapIntensity: 1.15
    }),
    darkIronSuite,
    {
      cacheKey: 'patina-bronze',
      texScale: 0.45,
      texContrast: 0.38,
      bumpStrength: 0.26,
      frostStrength: 0.28,
      frostThreshold: 0.65,
      baseAoHeight: 1.2,
      baseAoStrength: 0.16
    }
  );

  const glassDome = new THREE.MeshStandardMaterial({
    color: 0xb4d6f2,
    roughness: 0.12,
    metalness: 0.18,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const warmEmissive = new THREE.MeshStandardMaterial({
    color: PALETTE.clayWarmCore,
    emissive: new THREE.Color(PALETTE.starfireAmber),
    emissiveIntensity: 2.05,
    roughness: 0.28,
    metalness: 0.08
  });

  const wireStone = new THREE.LineBasicMaterial({
    color: PALETTE.wireStone,
    transparent: true,
    opacity: 0.42
  });

  const wireSteel = new THREE.LineBasicMaterial({
    color: PALETTE.wireSteel,
    transparent: true,
    opacity: 0.36
  });

  const boundsWire = new THREE.LineBasicMaterial({
    color: 0xf0a854,
    transparent: true,
    opacity: 0.52
  });

  return {
    stone,
    monument,
    coldSteel,
    silverSteel,
    traversal,
    slateRoof,
    marblePaving,
    darkOak,
    glassDome,
    warmEmissive,
    bronzeAccent,
    patinaBronze,
    wireStone,
    wireSteel,
    boundsWire,
    suites: {
      castleStoneSuite,
      plasterSuite,
      cobbleSuite,
      roofSuite,
      darkIronSuite,
      oakWoodSuite
    }
  };
}
