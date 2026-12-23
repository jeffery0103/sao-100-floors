// 材質（PBR 貼圖組、makeSurfaceMat、pbrMats、道具風化）。從 index.html 原樣搬來。
import * as THREE from "three";
import { createPropLoader } from "./prop-loader.js";
import { moodUniforms, renderer, tdSharedIsDay, tdSharedTime } from "./core/ctx.js?v=f1a";
import { tdAttachLight } from "./lighting.js?v=f1a";

const TD_PROP_AGE = { value: 0.72 };
function attachPropWeather(mat, slug) {
  if (!mat || mat.userData.tdPropWeather) return;
  mat.userData.tdPropWeather = true;
  // 室內長椅老化（uAge 0.65）＋ albedo 往亮度去飽和（≥ 0.6），避免鮮豔漆色
  const isBench = slug === "painted_wooden_bench";
  const propAge = isBench ? { value: 0.65 } : TD_PROP_AGE;
  const propDesat = { value: isBench ? 0.7 : 0.0 }; // 規格 0.6；實測 albedo 飽和度 0.6 → 0.249（邊界），0.7 → 0.196
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev.call(mat, s, r);
    s.uniforms.uPropAge = propAge;
    s.uniforms.uPropDesat = propDesat;
    s.vertexShader = `
      varying vec3 vTdPropWp;
      varying vec3 vTdPropWn;
      varying float vTdPropLocalY;
    ` + s.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vTdPropLocalY = transformed.y;
      vec4 tdPWp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        tdPWp = instanceMatrix * tdPWp;
      #endif
      tdPWp = modelMatrix * tdPWp;
      vTdPropWp = tdPWp.xyz;
      mat3 tdPNM = mat3(modelMatrix);
      #ifdef USE_INSTANCING
        tdPNM = tdPNM * mat3(instanceMatrix);
      #endif
      vTdPropWn = normalize(tdPNM * objectNormal);`
    );
    s.fragmentShader = `
      uniform float uPropAge;
      uniform float uPropDesat;
      varying vec3 vTdPropWp;
      varying vec3 vTdPropWn;
      varying float vTdPropLocalY;
    ` + s.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), uPropDesat);
      vec3 tdPn = normalize(vTdPropWn);
      float tdRoofCov = (uTdRoofOn > 0.5) ? tdRoofCover(vTdPropWp.xz, vTdPropWp.y) : 0.0;
      float tdGrime = (1.0 - smoothstep(0.0, 0.38, vTdPropLocalY)) * (0.28 + 0.16 * uPropAge);
      diffuseColor.rgb *= (1.0 - tdGrime);
      float tdSnow = smoothstep(0.35, 0.78, tdPn.y) * (1.0 - tdRoofCov * 0.92) * (0.45 + 0.35 * uPropAge);
      if (tdInHallAABB(vTdPropWp)) tdSnow = 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.79, 0.84), tdSnow * 0.65);`
    );
  };
  tdAttachLight(mat);
}
const tdPropLoader = createPropLoader({
  basePath: "./models/props/",
  version: "td4j2v4",
  onMaterial: (mat, slug) => attachPropWeather(mat, slug),
  // 畫質選單的當下值；道具貼圖載入時依它縮小，換檔要重新整理頁面才生效
  getQuality: () => document.getElementById("selCloudQuality")?.value ?? "medium",
});

// 貼圖真實尺寸（由凸紋／磚皮／紋理線距實測推算）
const TEX_REAL_SIZE = {
  dark_iron:    { tileM: 0.60, meanLum: 0.036 }, // 凸紋 42 px = 25 mm
  plaster:      { tileM: 1.50, meanLum: 0.273 }, // 只借法線當鋼板微凹坑
  castle_stone: { tileM: 2.00, meanLum: 0.208 }, // F80 不使用
  oak_wood:     { tileM: 0.50, meanLum: 0.043 }, // F80 不使用
};

const texLoader = new THREE.TextureLoader();
const pbrSuites = {};
function loadPBRSuite(key) {
  if (pbrSuites[key]) return pbrSuites[key];
  const base = `../floor-001/textures/pbr/${key}`;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const prep = (url, srgb) => {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  pbrSuites[key] = {
    diff: prep(`${base}_diff.webp`, true),
    nor: prep(`${base}_nor.webp`, false),
    rough: prep(`${base}_rough.webp`, false),
  };
  return pbrSuites[key];
}

// 像素尺寸換算：像素寬(m) = 2 * d * tan(39.66°) / 1600 ≈ 0.00104 * d；圖案週期 < 2 px 淡出
// 統一表面 shader：一個共用 shader，靠 uniform 切換 M1～M7 模式
// 表面 shader 的版本只在開機時決定一次。lite 給手機（接上分級之前，用 ?tdSurf=lite 強制）
const SURFACE_BUILD = new URLSearchParams(location.search).get("tdSurf") === "lite" ? "lite" : "full";
const allSurfaceMats = [];
// InstancedMesh 用的表面 program 沒有一個材質開這些功能，編那一版時直接當常數拿掉（D3D 編譯時間少快一半）。
// 之後要讓 instancing 的表面材質用到其中任何一項，先從這裡移掉。
const TD_SINGLE_ONLY = ["uPolarPlateUp", "uCaravanOverlay", "uCatwalkMask", "uF81Split", "uArchedWin", "uGearLouvers", "uWindowOn", "uWalkArcR", "uCylR"];
const _tdInstDefines = (instancing) => instancing
  ? `#define TD_SINGLE false\n${TD_SINGLE_ONLY.map((n) => `#define ${n} 0.0`).join("\n")}`
  : "#define TD_SINGLE true";
// 地面專用的精簡版：把建材質之後就不會再改的結構開關（模式、各功能開關、特殊疊層）直接寫成常數，
// 編譯器會把其他模式的分支整段拿掉（D3D 上編譯時間約少 60%）。只給第一眼就看得到的地面用，其他表面材質仍共用完整版。
// 幾個地面材質一起傳進來時，只把它們值都相同的開關寫成常數，讓它們共用同一個 program（D3D 上兩個 program 平行編並不會比較快）。
// 品質、視窗後製、除錯這些執行中會改的 uniform 不在清單裡；之後要在執行中改清單裡的任何一項，先從這裡移掉。
const TD_FOLDABLE = ["uModeUp", "uModeSide", "uPolarPlateUp", "uCaravanOverlay", "uCatwalkMask", "uF81Split", "uRustOn", "uSeamOn", "uRivetOn",
  "uWearOn", "uGrimeOn", "uPlateGridWeather", "uSnowOn", "uFrostOn", "uBaseGrime", "uEnableFrostSector", "uSideWeather", "uZincPatina",
  "uRailPolish", "uBrassVerdi", "uWarrenTruss", "uArchedWin", "uGearLouvers", "uChainLinks", "uWindowOn", "uUseVCol", "uWalkArcR", "uCylR"];
function tdFoldSurfaces(mats) {
  const us = mats.map((m) => m?.userData?.tdUniforms);
  if (!us.length || us.some((u) => !u) || mats.some((m) => m.userData.tdFold)) return;
  const fold = TD_FOLDABLE.filter((n) => us.every((u) => u[n].value === us[0][n].value)).map((n) => [n, us[0][n].value]);
  const key = fold.map(([n, v]) => `${n}=${v}`).join(",");
  for (const m of mats) { m.userData.tdFold = fold; m.userData.tdFoldKey = key; }
}
// 宣告之後才 #define，宣告本身不受影響；instancing 版已經把 TD_SINGLE_ONLY 定成 0，不重複定義
const _tdFoldDefines = (mat, instancing) => (mat.userData.tdFold || [])
  .filter(([n]) => !(instancing && TD_SINGLE_ONLY.includes(n)))
  .map(([n, v]) => `#define ${n} ${Number(v).toFixed(4)}`).join("\n");
// 場景建好後檢查一次：有 InstancedMesh 的表面材質開了被拿掉的功能（或冰面、天花板模式）就報錯
function tdCheckInstancedSurfaces(scene) {
  for (const m of allSurfaceMats) {
    const changed = (m.userData.tdFold || []).filter(([n, v]) => m.userData.tdUniforms[n].value !== v).map(([n]) => n);
    if (changed.length) console.error(`地面精簡版寫成常數的 uniform 被改過（${m.userData.tdParams.key}）：${changed.join()}`);
  }
  scene.traverse((o) => {
    if (!o.isInstancedMesh) return;
    for (const m of [].concat(o.material)) {
      const u = m?.userData?.tdUniforms;
      if (!u) continue;
      const bad = TD_SINGLE_ONLY.filter((n) => u[n].value !== 0);
      for (const n of ["uModeUp", "uModeSide"]) if (u[n].value > 2) bad.push(`${n}=${u[n].value}`);
      if (bad.length) console.error(`instancing 表面材質（${m.userData.tdParams.key}，${o.name}）用到精簡版沒有的功能：${bad.join()}`);
    }
  });
}
function makeSurfaceMat(opts) {
  const {
    key = "plaster",
    tileM,
    metalness = 0.30,
    roughMin = 0.50,
    roughMax = 0.72,
    detailStrength = 0.35,
    normalStrength = 0.35,
    fadeNear = 6.0,
    fadeFar = 18.0,
    useVertexColors = true,
    modeUp = 1,
    modeSide = 1,
    plateSizeUp = [12.0, 12.0],
    secPlateSizeUp = [4.0, 4.0],
    seamHalfWUp = 0.006,
    secSeamHalfWUp = 0.003,
    rivetRowOffsetUp = 0.08,
    rivetPitchUp = 0.40,
    rivetRUp = 0.030,
    rivetFadeNearUp = 15.0,
    rivetFadeFarUp = 35.0,
    rivetsUp = 1,
    plateSizeSide = [2.40, 1.20],
    seamHalfWSide = 0.005,
    rivetInsetSide = 0.050,
    rivetPitchSide = 0.100,
    rivetRSide = 0.020,
    rivetFadeNearSide = 8.0,
    rivetFadeFarSide = 18.0,
    rivetsSide = 1,
    polarPlateUp = 0,
    cylCenter = [0.0, 0.0],
    cylR = 0.0,
    caravanOverlay = 0,
    catwalkMask = 0,
    gratingPitch = [0.030, 0.100],
    f81Split = 0,
    rustAmt = 0.45,
    grimeAmt = 0.40,
    rustColor = 0x7a4325,
    streakAmt = 0.80,
    walkArcR = 0.0,
    walkHalfW = 3.0,
    snowBase = 0.06,
    frostAmt = 0.10,
    enableFrostSector = 1,
    noSnow = 0,
    upAlbedoScale = 1.0,
    age = 0.70,
    ageRimBoost = 0.0,
    vertexSat = 0.40,
    rustMacro = 0.20,
    abrasionAmt = 0.50,
    flakeAmt = 0.0,
    baseY = 0.0,
    zincPatina = 0,
    railPolish = 0,
    brassVerdi = 0,
    warrenTruss = 0,
    archedWin = 0,
    gearLouvers = 0,
    chainLinks = 0,
    instHalfH = 0.0,
    windowOn = 0,
  } = opts;

  // 舊呼叫點的連動只在建材質時換算一次，之後每一層有獨立的數值。
  const oldSideWeather = modeSide > 0.5 && modeSide < 1.5;
  const {
    rustOn = 1, seamOn = 1, rivetOn = 1, wearOn = 1, grimeOn = 1,
    plateGridWeather = Number(rustAmt > 0.001),
    snowOn = Number(noSnow < 0.5), frostOn = Number(noSnow < 0.5),
    baseGrime = Number(windowOn > 0.5),
    sideRustMacro = oldSideWeather ? 0.20 : rustMacro,
    sideAbrasion = oldSideWeather ? 1.0 : abrasionAmt,
    sideFlake = oldSideWeather ? 1.0 : flakeAmt,
  } = opts;
  const sideWeather = oldSideWeather || sideRustMacro !== rustMacro || sideAbrasion !== abrasionAmt || sideFlake !== flakeAmt;
  // 檔位套用後才建的材質，也沿用目前場景已套用的品質 uniform。
  const activeQuality = allSurfaceMats[0]?.userData.tdUniforms;
  const quality = (name, fallback) => activeQuality?.[name]?.value ?? fallback;
  const suite = loadPBRSuite(key);
  const ironSuite = loadPBRSuite("dark_iron");
  const realSpec = TEX_REAL_SIZE[key] || { tileM: 1.50, meanLum: 0.273 };
  const useTileM = tileM || realSpec.tileM;
  const uTriScaleVal = 1.0 / useTileM;

  const mat = new THREE.MeshStandardMaterial({
    map: suite.diff,
    normalMap: suite.nor,
    roughnessMap: suite.rough,
    metalness,
    roughness: 1.0,
    // 一律開頂點色，少一個 program 變體；不吃頂點色的材質由 uUseVCol = 0 忽略 vColor
    vertexColors: true,
    color: useVertexColors ? 0xffffff : 0x98a6b8,
});
  mat.userData.tdUseVCol = useVertexColors; // 需要「原本吃不吃頂點色」時讀這個，不要讀 mat.vertexColors

  const tdUniforms = {
    uUseVCol: { value: useVertexColors ? 1.0 : 0.0 }, // 只乘 rgb：灰盒頂點色是 VEC3，表面材質不透明
    uTriNormSign: { value: 1.0 }, // -1：幾何法線反轉過（原本用 BackSide 畫的件），表面圖案仍照原本的法線算
    uTriScale: { value: uTriScaleVal },
    uTexMeanLum: { value: realSpec.meanLum },
    uDetailStrength: { value: detailStrength },
    uRoughMin: { value: roughMin },
    uRoughMax: { value: roughMax },
    uNormalStrength: { value: normalStrength },
    uFadeNear: { value: fadeNear },
    uFadeFar: { value: fadeFar },
    uModeUp: { value: modeUp },
    uModeSide: { value: modeSide },
    uPlateSizeUp: { value: new THREE.Vector2(plateSizeUp[0], plateSizeUp[1]) },
    uSecPlateSizeUp: { value: new THREE.Vector2(secPlateSizeUp[0], secPlateSizeUp[1]) },
    uSeamHalfWUp: { value: seamHalfWUp },
    uSecSeamHalfWUp: { value: secSeamHalfWUp },
    uRivetRowOffsetUp: { value: rivetRowOffsetUp },
    uRivetPitchUp: { value: rivetPitchUp },
    uRivetRUp: { value: rivetRUp },
    uRivetFadeNearUp: { value: rivetFadeNearUp },
    uRivetFadeFarUp: { value: rivetFadeFarUp },
    uRivetsUp: { value: rivetsUp },
    uPlateSizeSide: { value: new THREE.Vector2(plateSizeSide[0], plateSizeSide[1]) },
    uSeamHalfWSide: { value: seamHalfWSide },
    uRivetInsetSide: { value: rivetInsetSide },
    uRivetPitchSide: { value: rivetPitchSide },
    uRivetRSide: { value: rivetRSide },
    uRivetFadeNearSide: { value: rivetFadeNearSide },
    uRivetFadeFarSide: { value: rivetFadeFarSide },
    uRivetsSide: { value: rivetsSide },
    uPolarPlateUp: { value: polarPlateUp },
    uCylCenter: { value: new THREE.Vector2(cylCenter[0], cylCenter[1]) },
    uCylR: { value: cylR },
    uCaravanOverlay: { value: caravanOverlay },
    uCatwalkMask: { value: catwalkMask },
    uGratingPitch: { value: new THREE.Vector2(gratingPitch[0], gratingPitch[1]) },
    uF81Split: { value: f81Split },
    uRustAmt: { value: rustAmt },
    uGrimeAmt: { value: grimeAmt },
    uRustColor: { value: new THREE.Color(rustColor) },
    uStreakAmt: { value: streakAmt },
    uWalkArcR: { value: walkArcR },
    uWalkHalfW: { value: walkHalfW },
    uSnowBase: { value: snowBase },
    uFrostAmt: { value: frostAmt },
    uEnableFrostSector: { value: enableFrostSector },
    uRustOn: { value: rustOn },
    uSeamOn: { value: seamOn },
    uRivetOn: { value: rivetOn },
    uWearOn: { value: wearOn },
    uGrimeOn: { value: grimeOn },
    uPlateGridWeather: { value: plateGridWeather },
    uSnowOn: { value: snowOn },
    uFrostOn: { value: frostOn },
    uBaseGrime: { value: baseGrime },
    uQMacroC: { value: quality("uQMacroC", 1.0) },
    uQDriftCount: { value: quality("uQDriftCount", 6) },
    uQStreak: { value: quality("uQStreak", 1.0) },
    uQVoronoi: { value: quality("uQVoronoi", 1.0) },
    uQRivetsUp: { value: quality("uQRivetsUp", 1.0) },
    uQRivetsSide: { value: quality("uQRivetsSide", 1.0) },
    uDriftRings: { value: [
      new THREE.Vector4(0, 0, 1048.8, 1.5),
      new THREE.Vector4(0, 0, 1042.0, 0.8),
      new THREE.Vector4(0, 0, 1027.5, 0.8),
      new THREE.Vector4(0, 740.0, 300.0, 1.2),
      new THREE.Vector4(0, -680.0, 160.0, 1.0),
      new THREE.Vector4(0, 0, 0, 0.0),
    ] },
    uIronMap: { value: ironSuite.diff },
    uIronNor: { value: ironSuite.nor },
    uIronRough: { value: ironSuite.rough },
    uIronScale: { value: 1.0 / TEX_REAL_SIZE.dark_iron.tileM },
    uIronMeanLum: { value: TEX_REAL_SIZE.dark_iron.meanLum },
    uUpAlbedoScale: { value: upAlbedoScale },
    uTdDebug: { value: 0.0 },
    uAge: { value: age },
    uAgeRimBoost: { value: ageRimBoost },
    uVertexSat: { value: vertexSat },
    uSideWeather: { value: Number(sideWeather) },
    uSideRustMacro: { value: sideRustMacro },
    uSideAbrasion: { value: sideAbrasion },
    uSideFlake: { value: sideFlake },
    uRustMacro: { value: rustMacro },
    uAbrasionAmt: { value: abrasionAmt },
    uFlakeAmt: { value: flakeAmt },
    uBaseY: { value: baseY },
    uQRustTail: { value: quality("uQRustTail", 1.0) },
    uQFlake: { value: quality("uQFlake", 1.0) },
    uZincPatina: { value: zincPatina },
    uRailPolish: { value: railPolish },
    uBrassVerdi: { value: brassVerdi },
    uWarrenTruss: { value: warrenTruss },
    uArchedWin: { value: archedWin },
    uGearLouvers: { value: gearLouvers },
    uChainLinks: { value: chainLinks },
    uInstHalfH: { value: instHalfH },
    uWindowOn: { value: windowOn },
    uTdWinPost: { value: 1.0 },
    uDusk: moodUniforms.uDusk,
    uTime: tdSharedTime,
    uIsDay: tdSharedIsDay,
  };
  allSurfaceMats.push(mat);
  mat.userData.tdParams = {
    key, tileM: useTileM, uTriScale: uTriScaleVal, meanLum: realSpec.meanLum,
    metalness, roughMin, roughMax, detailStrength, normalStrength, fadeNear, fadeFar,
    modeUp, modeSide, age, ageRimBoost, vertexSat,
  };
  mat.userData.tdUniforms = tdUniforms;
  // 原始碼不隨 key／useVertexColors 改變（差別全在 uniform），所以 cache key 只分開機版本
  mat.customProgramCacheKey = () => `td-surf-v3-${SURFACE_BUILD}` + (mat.userData.tdFoldKey ? `-fold:${mat.userData.tdFoldKey}` : "");

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, tdUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uBaseY, uInstHalfH, uTriNormSign;\nvarying vec3 vTriPos;\nvarying vec3 vTriNorm;\nvarying float vInstBaseY;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 triLocalPos = vec4(transformed, 1.0);
        vec3 triLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          triLocalPos = instanceMatrix * triLocalPos;
          triLocalNorm = mat3(instanceMatrix) * triLocalNorm;
          vInstBaseY = (modelMatrix * instanceMatrix * vec4(0.0, -uInstHalfH, 0.0, 1.0)).y;
        #else
          vInstBaseY = uBaseY;
        #endif
        vTriPos = (modelMatrix * triLocalPos).xyz;
        vTriNorm = normalize(mat3(modelMatrix) * triLocalNorm) * uTriNormSign;`
      );
    const triFn = `
      const vec3 TD_LUMA = vec3(0.2126, 0.7152, 0.0722);
      float tdHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float tdNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(tdHash(i), tdHash(i + vec2(1.0, 0.0)), u.x),
                   mix(tdHash(i + vec2(0.0, 1.0)), tdHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float tdFbm2(vec2 p) { return 0.65 * tdNoise(p) + 0.35 * tdNoise(p * 2.13 + 17.1); }
      float tdLine(float d, float w) {
        float px = max(fwidth(d), 1e-5);
        float ww = max(w, px);
        return (1.0 - smoothstep(ww - px, ww + px, abs(d))) * (w / ww);
      }
      float tdFade(float dist, float near, float far) { return 1.0 - smoothstep(near, far, dist); }

      uniform float uTriScale, uTexMeanLum, uDetailStrength, uRoughMin, uRoughMax, uNormalStrength, uFadeNear, uFadeFar;
      uniform float uModeUp, uModeSide;
      uniform vec2 uPlateSizeUp, uSecPlateSizeUp, uPlateSizeSide, uCylCenter;
      uniform float uSeamHalfWUp, uSecSeamHalfWUp, uRivetRowOffsetUp, uRivetPitchUp, uRivetRUp, uRivetFadeNearUp, uRivetFadeFarUp, uRivetsUp;
      uniform float uSeamHalfWSide, uRivetInsetSide, uRivetPitchSide, uRivetRSide, uRivetFadeNearSide, uRivetFadeFarSide, uRivetsSide;
      uniform float uPolarPlateUp, uCylR, uCaravanOverlay, uCatwalkMask, uF81Split;
      uniform float uRustAmt, uGrimeAmt, uStreakAmt, uWalkArcR, uWalkHalfW;
      uniform float uSnowBase, uFrostAmt, uEnableFrostSector, uSnowOn, uFrostOn;
      uniform float uRustOn, uSeamOn, uRivetOn, uWearOn, uGrimeOn, uBaseGrime, uPlateGridWeather;
      uniform float uQMacroC, uQDriftCount, uQStreak, uQVoronoi, uQRivetsUp, uQRivetsSide;
      uniform vec4 uDriftRings[6];
      uniform vec3 uRustColor;
      uniform vec2 uGratingPitch;
      uniform sampler2D uIronMap, uIronNor, uIronRough;
      uniform float uIronScale, uIronMeanLum, uUpAlbedoScale, uTdDebug;
      uniform float uAge, uAgeRimBoost, uVertexSat;
      uniform float uRustMacro, uAbrasionAmt, uFlakeAmt, uBaseY, uQRustTail, uQFlake;
      uniform float uSideWeather, uSideRustMacro, uSideAbrasion, uSideFlake;
      uniform float uZincPatina, uRailPolish, uBrassVerdi, uWarrenTruss, uArchedWin, uGearLouvers, uChainLinks;
      uniform float uWindowOn, uTdWinPost, uDusk, uTime, uIsDay;
      uniform float uUseVCol;
      ${_tdInstDefines(shader.instancing)}
      ${_tdFoldDefines(mat, shader.instancing)}
      // 精簡版少掉低畫質本來就關掉的功能（鉚釘、冰裂 voronoi、鏽尾、剝漆、水痕、3 圈以後的積雪環）
      #ifdef TD_SURF_LITE
        #define TD_DRIFT_RINGS 2
      #else
        #define TD_DRIFT_RINGS 6
      #endif
      varying vec3 vTriPos;
      varying vec3 vTriNorm;
      varying float vInstBaseY;

      vec4 triSample(sampler2D tex, vec3 p, vec3 n, float s) {
        vec3 w = pow(abs(n), vec3(4.0));
        w /= max(w.x + w.y + w.z, 0.0001);
        vec4 acc = vec4(0.0);
        if (w.x > 0.01) acc += texture2D(tex, p.yz * s) * w.x;
        if (w.y > 0.01) acc += texture2D(tex, p.xz * s) * w.y;
        if (w.z > 0.01) acc += texture2D(tex, p.xy * s) * w.z;
        return acc;
      }
      vec3 triWorldNormal(sampler2D nTex, vec3 p, vec3 n, float s) {
        vec3 w = pow(abs(n), vec3(4.0));
        w /= max(w.x + w.y + w.z, 0.0001);
        vec3 acc = vec3(0.0);
        if (w.x > 0.01) {
          vec3 tnx = texture2D(nTex, p.yz * s).xyz * 2.0 - 1.0;
          acc += vec3(n.x, tnx.y, tnx.x * (n.x >= 0.0 ? 1.0 : -1.0)) * w.x;
        }
        if (w.y > 0.01) {
          vec3 tny = texture2D(nTex, p.xz * s).xyz * 2.0 - 1.0;
          acc += vec3(tny.x, n.y, tny.y * (n.y >= 0.0 ? 1.0 : -1.0)) * w.y;
        }
        if (w.z > 0.01) {
          vec3 tnz = texture2D(nTex, p.xy * s).xyz * 2.0 - 1.0;
          acc += vec3(tnz.x * (n.z >= 0.0 ? 1.0 : -1.0), tnz.y, n.z) * w.z;
        }
        return normalize(acc);
      }

      float tdCaravanMask(vec3 wp3) {
        if (uCaravanOverlay < 0.5) return 0.0;
        float R = length(wp3.xz);
        float az = degrees(atan(wp3.x, -wp3.z));
        if (az < 0.0) az += 360.0;
        float eastAz = smoothstep(65.0, 80.0, az) * (1.0 - smoothstep(145.0, 160.0, az));
        float eastR = smoothstep(200.0, 240.0, R) * (1.0 - smoothstep(980.0, 1020.0, R));
        float eastMask = eastAz * eastR;
        float southAxis = (1.0 - smoothstep(5.0, 7.0, abs(wp3.x))) * step(0.0, wp3.z)
                        * smoothstep(65.0, 85.0, R) * (1.0 - smoothstep(420.0, 460.0, R));
        return clamp(max(eastMask, southAxis), 0.0, 1.0) * 0.85;
      }

      void evalPlateSeamRivets(vec2 pc, vec2 pSize, float seamHW, float doRivets, float rOffset, float rPitch, float rRad, float fNear, float fFar, float camDist, float dualRow, float cornerMode, out float seamOut, out float rivetOut, out float seamNearOut, out vec2 rivetGradOut, out float dSeamOut, out float dRivetOut) {
        // 繪製開關不改變結構距離。舊材質要不要為風化求板格，已在建材質時換算。
        if (seamHW <= 0.0001 && doRivets < 0.5 && uPlateGridWeather < 0.5) {
          seamOut = 0.0; rivetOut = 0.0; seamNearOut = 0.0; rivetGradOut = vec2(0.0); dSeamOut = 10.0; dRivetOut = 10.0;
          return;
        }
        vec2 cell = pc / pSize;
        vec2 local = (fract(cell) - 0.5) * pSize;
        vec2 toEdge = 0.5 * pSize - abs(local);
        dSeamOut = min(toEdge.x, toEdge.y);
        seamOut = max(tdLine(toEdge.x, seamHW), tdLine(toEdge.y, seamHW));
        seamNearOut = 1.0 - smoothstep(0.0, 0.030, dSeamOut);
        rivetOut = 0.0;
        dRivetOut = 10.0;
        rivetGradOut = vec2(0.0);
        #ifndef TD_SURF_LITE
        if (doRivets > 0.5) {
          if (cornerMode > 0.5) {
            vec2 cOff = toEdge - vec2(rOffset);
            float d = length(cOff);
            dRivetOut = d;
            float rv = 1.0 - smoothstep(rRad - fwidth(d), rRad + fwidth(d), d);
            rivetOut = rv;
            if (rv > 0.01) rivetGradOut = (cOff * sign(local)) / max(rRad, 1e-4);
          } else {
            for (int k = 0; k < 2; k++) {
              float along = (k == 0) ? local.y : local.x;
              float across = (k == 0) ? toEdge.x : toEdge.y;
              float a = (fract(along / rPitch) - 0.5) * rPitch;
              float dAcross = (dualRow > 0.5) ? (across - rOffset) : (across - rOffset);
              if (dualRow > 0.5 && abs(across - rOffset) > rRad * 1.5) dAcross = across + rOffset;
              float d = (dualRow > 0.5) ? length(vec2(a, abs(across - rOffset))) : length(vec2(a, across - rOffset));
              dRivetOut = min(dRivetOut, d);
              float rv = 1.0 - smoothstep(rRad - fwidth(d), rRad + fwidth(d), d);
              if (rv > rivetOut) {
                rivetOut = rv;
                vec2 g = (k == 0) ? vec2(dAcross * sign(local.x), a) : vec2(a, dAcross * sign(local.y));
                rivetGradOut = g / max(rRad, 1e-4);
              }
            }
          }
          rivetOut *= tdFade(camDist, fNear, fFar);
        }
        #endif
      }
      float tdCatwalkBridgeMask(vec3 wp3) {
        if (uCatwalkMask < 0.5) return 1.0;
        return step(abs(wp3.x), 3.0) * step(1040.0, wp3.z) * step(wp3.z, 1400.0) * step(-1.0, wp3.y);
      }

      float tdBarInt(float t, float p, float w) {
        return floor(t / p) * w + clamp(mod(t, p) - (p - w), 0.0, w);
      }
      float tdBarFiltered(float t, float p, float w) {
        float fw = max(fwidth(t) * 1.5, 1e-5);
        return (tdBarInt(t + 0.5 * fw, p, w) - tdBarInt(t - 0.5 * fw, p, w)) / fw;
      }

      float tdEvalIceVoronoi(vec2 wp, float camDist) {
      #ifdef TD_SURF_LITE
        return smoothstep(0.65, 0.85, tdNoise(wp / 2.5)) * 0.35 * tdFade(camDist, 15.0, 40.0);
      #else
        if (uQVoronoi < 0.5) return smoothstep(0.65, 0.85, tdNoise(wp / 2.5)) * 0.35 * tdFade(camDist, 15.0, 40.0);
        vec2 g = floor(wp / 2.5), f = fract(wp / 2.5);
        float f1 = 8.0, f2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(float(x), float(y));
            vec2 h = vec2(tdHash(g + o), tdHash(g + o + 19.7));
            float d = length(o + h - f);
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
          }
        }
        return tdLine((f2 - f1) * 2.5, 0.004) * tdFade(camDist, 15.0, 40.0);
      #endif
      }

      // tdFbm2 的分位數表（TD 以 40 萬點實測；T(c) = 讓面積等於 c 的門檻）
      float tdSnowThreshold(float c) {
        if (c < 0.02) return mix(1.000, 0.813, c / 0.02);
        if (c < 0.05) return mix(0.813, 0.761, (c - 0.02) / 0.03);
        if (c < 0.10) return mix(0.761, 0.710, (c - 0.05) / 0.05);
        if (c < 0.20) return mix(0.710, 0.642, (c - 0.10) / 0.10);
        if (c < 0.35) return mix(0.642, 0.565, (c - 0.20) / 0.15);
        if (c < 0.50) return mix(0.565, 0.497, (c - 0.35) / 0.15);
        if (c < 0.70) return mix(0.497, 0.407, (c - 0.50) / 0.20);
        return mix(0.407, 0.0, (c - 0.70) / 0.30);
      }
      float tdMax3(vec3 v) { return max(v.x, max(v.y, v.z)); }
      float tdAge() {
        float R = length(vTriPos.xz);
        return clamp(uAge + uAgeRimBoost * smoothstep(700.0, 1050.0, R), 0.0, 1.0);
      }
      const vec3 TD_WIND = vec3(0.924, 0.0, 0.382);
      struct TdWeatherMasks {
        float windward;
        float lee;
        float wet;
        float curv;
        float bottom;
        float scour;
      };
      TdWeatherMasks tdWeatherMasks(vec3 n, vec3 wp, float seamNear, float rivet, float h) {
        TdWeatherMasks m;
        float wd = dot(n, -TD_WIND);
        m.windward = smoothstep(0.15, 0.70, wd) * (1.0 - smoothstep(0.6, 0.9, n.y));
        m.lee      = smoothstep(0.10, 0.60, -wd) * (1.0 - smoothstep(0.6, 0.9, n.y));
        float c = length(fwidth(n)) / max(length(fwidth(wp)), 1e-4);
        m.curv = clamp(c * 0.05, 0.0, 1.0);
        m.bottom = 1.0 - smoothstep(0.0, 0.6, h);
        m.wet = clamp(0.65 * seamNear + 0.55 * rivet + 0.35 * m.bottom + 0.30 * m.lee, 0.0, 1.0);
        vec3 wPerp = vec3(-TD_WIND.z, 0.0, TD_WIND.x);
        m.scour = tdNoise(vec2(dot(wp, wPerp) * 38.0, dot(wp, TD_WIND) * 1.6));
        return m;
      }
    `;
    shader.fragmentShader = (SURFACE_BUILD === "lite" ? "#define TD_SURF_LITE\n" : "") + shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${triFn}`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, uUseVCol);")
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
        float ageW = tdAge();
        float lumV = dot(diffuseColor.rgb, TD_LUMA);
        diffuseColor.rgb = mix(vec3(lumV), diffuseColor.rgb, uVertexSat);
        diffuseColor.rgb *= mix(1.0, 0.70, ageW);
        float camDist = length(vTriPos - cameraPosition);
        float upMix = smoothstep(0.65, 0.75, vTriNorm.y);
        float effModeUp = (uModeUp > 1.5 && uModeUp < 2.5 && tdCatwalkBridgeMask(vTriPos) < 0.5) ? 1.0 : uModeUp;
        if (uF81Split > 0.5 && vTriPos.y > 200.0) effModeUp = 4.0;
        float effModeSide = (uF81Split > 0.5 && vTriPos.y > 200.0) ? 4.0 : uModeSide;
        float activeMode = mix(effModeSide, effModeUp, upMix);
        float caravanW = tdCaravanMask(vTriPos) * upMix;

        float seam = 0.0, rivet = 0.0, rivetWeather = 0.0, seamNear = 0.0, edgeWear = 0.0, dSeam = 10.0, dRivet = 10.0, seamDebugOut = 0.0;
        float rustMask = 0.0, worn = 0.0, snow = 0.0, dryFrost = 0.0, streakOut = 0.0;
        float abrasionOut = 0.0, polishOut = 0.0, lugTop = 0.0, zLossOut = 0.0, isZincOut = 0.0;
        float winGlass = 0.0, botGrimeOut = 0.0;
        vec3 winEmissive = vec3(0.0);
        vec2 rivetGrad = vec2(0.0);
        float m1Up = (effModeUp < 0.5) ? upMix : 0.0;
        float ironW = max(caravanW, m1Up);
        if (TD_SINGLE && activeMode < 3.5 && activeMode > 2.5) {
          // M7 薄冰鋼面（Voronoi 2.5 m 裂紋）
          float crack = tdEvalIceVoronoi(vTriPos.xz, camDist);
          vec3 under = diffuseColor.rgb * 0.35;
          under = mix(under, vec3(0.06, 0.03, 0.015), 0.35 * ageW);
          vec3 iceCol = mix(under, vec3(0.55, 0.70, 0.80), 0.55 + 0.25 * tdNoise(vTriPos.xz / 6.0));
          diffuseColor.rgb = mix(iceCol, vec3(0.85, 0.90, 0.95), crack * 0.8);
          dryFrost = uFrostOn * uFrostAmt * smoothstep(0.4, 0.8, tdNoise(vTriPos.xz / 0.9 + vTriPos.y * 0.7));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.58, 0.62), dryFrost * 0.45);
        } else if (TD_SINGLE && activeMode > 3.5) {
          // M5 F81 天花板：12 m 板縫 + 48 m 主梁暗帶 + 巨觀 150/61 m，不取樣貼圖
          vec2 pcF81 = vTriPos.xz;
          float rF81 = length(vTriPos.xz);
          if (upMix < 0.5 && rF81 > 900.0) {
            // 外圈立面沿圓周展開（6288 m = 524×12 m = 131×48 m，−X 的接縫也對得上）
            pcF81 = vec2(atan(vTriPos.z, vTriPos.x) * (6288.0 / 6.2831853), vTriPos.y);
          }
          float s12, r12, sn12, ds12, dr12; vec2 rg12;
          evalPlateSeamRivets(pcF81, vec2(12.0, 12.0), 0.008, 0.0, 0.0, 1.0, 0.01, 5.0, 10.0, camDist, 0.0, 0.0, s12, r12, sn12, rg12, ds12, dr12);
          vec2 gCell = abs(fract(pcF81 / 48.0) - 0.5) * 48.0;
          float girderBand = max(1.0 - smoothstep(2.0, 2.5, gCell.x), 1.0 - smoothstep(2.0, 2.5, gCell.y));
          float mA5 = tdFbm2(pcF81 / 150.0);
          float mB5 = tdNoise(pcF81 / 61.0 + 7.7);
          float drip5 = sn12 * smoothstep(0.5, 0.8, tdNoise(pcF81 / 1.8));
          TdWeatherMasks m5 = tdWeatherMasks(normalize(vTriNorm), vTriPos, sn12, 0.0, 10.0);
          m5.wet = max(m5.wet, drip5);
          float rustN5 = tdNoise(vTriPos.xz * 4.0 + vTriPos.y * 3.0);
          rustMask = uRustOn * smoothstep(0.30, 0.60, pow(ageW, 1.3) * (m5.wet * 0.80 + mA5 * 0.35) * (0.55 + 0.9 * rustN5));
          float gM5 = smoothstep(0.35, 0.80, tdNoise(pcF81 / 95.0 + 5.3)) * 0.60;
          vec3 rustCol5 = mix(vec3(0.075, 0.028, 0.013), uRustColor, 0.35 * m5.wet);
          diffuseColor.rgb *= 0.80;
          diffuseColor.rgb = mix(diffuseColor.rgb, rustCol5, rustMask);
          diffuseColor.rgb *= mix(1.0, 0.72, gM5 * uGrimeOn);
          diffuseColor.rgb *= mix(1.0, 0.55, girderBand);
          seam = s12 * uSeamOn;
          diffuseColor.rgb *= mix(1.0, 0.55, seam);
        } else {
          bool isGrating = (activeMode > 1.5 && activeMode < 2.5);
          if (uWarrenTruss > 0.5 && abs(vTriNorm.y) < 0.3) {
            // F81 次桁架與吊籠解析式 Warren 桁架鏤空（12 m V 形、上下弦 0.8 m、斜桿 0.5 m）
            float wu = (abs(vTriNorm.z) > abs(vTriNorm.x)) ? vTriPos.x : vTriPos.z;
            float wv = mod(max(0.0, vTriPos.y - 235.0), 6.0);
            float wChord = step(wv, 0.8) + step(6.0 - 0.8, wv);
            float wPh = fract((wu + wv) / 12.0) * 12.0;
            float wDiag = 1.0 - smoothstep(0.25, 0.25 + max(fwidth(wPh), 1e-4), min(wPh, 12.0 - wPh) * 0.7071);
            float wPh2 = fract((wu - wv) / 12.0) * 12.0;
            wDiag = max(wDiag, 1.0 - smoothstep(0.25, 0.25 + max(fwidth(wPh2), 1e-4), min(wPh2, 12.0 - wPh2) * 0.7071));
            float wSolid = max(wChord, wDiag);
            float wFar = smoothstep(250.0, 450.0, camDist);
            if (wFar < 0.5) {
              if (wSolid < 0.5) discard;
            } else {
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.09, 0.11), (1.0 - wSolid) * 0.62 * wFar);
            }
          }
          float grBarX = 0.0, grBarZ = 0.0, grHole = 0.0, grInter = 0.0, grCosE = 1.0, grHoleFrost = 0.0, grWeld = 0.0, grHoleW = 0.02;
          vec2 pcSide = vec2(0.0);
          if (isGrating) {
            // M6 鏤空鋼格柵：盒狀濾波 + 斜視遮擋 + 三來源鍍鋅流失
            vec3 Vgr = normalize(cameraPosition - vTriPos);
            grCosE = max(Vgr.y, 0.02);
            float barWx = (uCatwalkMask > 0.5) ? 0.003 : 0.005;
            float barHx = (uCatwalkMask > 0.5) ? 0.030 : 0.025;
            float holeWx = max(uGratingPitch.x - barWx, 0.005);
            float barWz = 0.005;
            float barHz = 0.020;
            float holeWz = max(uGratingPitch.y - barWz, 0.010);
            grHoleW = min(holeWx, holeWz);
            float holeVisX = clamp(1.0 - barHx * abs(Vgr.x) / grCosE / holeWx, 0.0, 1.0);
            float holeVisZ = clamp(1.0 - barHz * abs(Vgr.z) / grCosE / holeWz, 0.0, 1.0);
            grBarX = tdBarFiltered(vTriPos.x, uGratingPitch.x, barWx);
            grBarZ = tdBarFiltered(vTriPos.z, uGratingPitch.y, barWz);
            grHole = (1.0 - grBarX) * (1.0 - grBarZ) * holeVisX * holeVisZ;
            grInter = grBarX * grBarZ;
            float centerWear = (uCatwalkMask > 0.5)
              ? (1.0 - smoothstep(0.45, 0.65, abs(vTriPos.x)))
              : (uWalkArcR > 1.0 ? (1.0 - smoothstep(0.45, 0.65, abs(length(vTriPos.xz) - uWalkArcR))) : 0.0);
            grWeld = (uCatwalkMask > 0.5)
              ? (1.0 - smoothstep(0.10, 0.15, abs(3.0 - abs(vTriPos.x))))
              : (uWalkArcR > 1.0 ? (1.0 - smoothstep(0.10, 0.15, abs(uWalkHalfW - abs(length(vTriPos.xz) - uWalkArcR)))) : 0.0);
            zLossOut = clamp(max(centerWear, max(grWeld, grInter)), 0.0, 1.0);
            dSeam = min(dSeam, mix(0.5, 0.02, max(grWeld, grInter)));
            isZincOut = 1.0;
            vec3 zincPatina = vec3(0.265, 0.275, 0.270);
            vec3 bareSteel  = vec3(0.043, 0.041, 0.039);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(zincPatina, bareSteel, zLossOut), 0.35);
          } else {
            vec4 texD = triSample(map, vTriPos, vTriNorm, uTriScale);
            float fadeD = tdFade(camDist, uFadeNear, uFadeFar);
            float ratio = clamp(dot(texD.rgb, TD_LUMA) / uTexMeanLum, 0.35, 1.80);
            float detail = mix(1.0, ratio, uDetailStrength * mix(0.30, 1.0, fadeD));
            if (ironW > 0.01) {
              vec4 ironD = triSample(uIronMap, vTriPos, vTriNorm, uIronScale);
              float fadeI = tdFade(camDist, 8.0, 22.0);
              float ratioI = clamp(dot(ironD.rgb, TD_LUMA) / uIronMeanLum, 0.35, 1.80);
              float detailI = mix(1.0, ratioI, 0.85 * mix(0.30, 1.0, fadeI));
              detail = mix(detail, detailI, ironW);
            }
            diffuseColor.rgb *= detail;
            diffuseColor.rgb *= mix(1.0, uUpAlbedoScale, upMix);

            vec2 pcUp = vTriPos.xz;
            if (uPolarPlateUp > 0.5) {
              float rad = length(vTriPos.xz);
              float ang = atan(vTriPos.z, vTriPos.x);
              pcUp = vec2(rad * ang, rad);
            }
            float seamUp = 0.0, rivetUp = 0.0, seamNearUp = 0.0, dSeamUp = 10.0, dRivetUp = 10.0; vec2 rgUp = vec2(0.0);
            if (effModeUp < 1.5) {
              float isCorner = (effModeUp < 0.5) ? 1.0 : 0.0;
              evalPlateSeamRivets(pcUp, uPlateSizeUp, uSeamHalfWUp, uRivetsUp * uQRivetsUp, uRivetRowOffsetUp, uRivetPitchUp, uRivetRUp, uRivetFadeNearUp, uRivetFadeFarUp, camDist, 1.0, isCorner, seamUp, rivetUp, seamNearUp, rgUp, dSeamUp, dRivetUp);
              if (uSecPlateSizeUp.x > 0.5) {
                float s2, r2, sn2, ds2, dr2; vec2 rg2;
                evalPlateSeamRivets(pcUp, uSecPlateSizeUp, uSecSeamHalfWUp, 0.0, 0.0, 1.0, 0.01, 5.0, 10.0, camDist, 0.0, 0.0, s2, r2, sn2, rg2, ds2, dr2);
                seamUp = max(seamUp, s2 * 0.75);
                seamNearUp = max(seamNearUp, sn2 * 0.5);
                dSeamUp = min(dSeamUp, ds2);
              }
            }
            float uSide = (uCylR > 1.0)
              ? (atan(vTriPos.z - uCylCenter.y, vTriPos.x - uCylCenter.x) * uCylR)
              : (abs(vTriNorm.x) > abs(vTriNorm.z) ? vTriPos.z : vTriPos.x);
            pcSide = vec2(uSide, vTriPos.y);
            float seamSide = 0.0, rivetSide = 0.0, seamNearSide = 0.0, dSeamSide = 10.0, dRivetSide = 10.0; vec2 rgSide = vec2(0.0);
            if (effModeSide < 1.5) {
              evalPlateSeamRivets(pcSide, uPlateSizeSide, uSeamHalfWSide, uRivetsSide * uQRivetsSide, uRivetInsetSide, uRivetPitchSide, uRivetRSide, uRivetFadeNearSide, uRivetFadeFarSide, camDist, 0.0, 0.0, seamSide, rivetSide, seamNearSide, rgSide, dSeamSide, dRivetSide);
            }
            seam = mix(seamSide, seamUp, upMix) * uSeamOn;
            // 風化使用板格原始鉚釘遮罩，繪製開關只影響鉚釘本身。
            rivetWeather = mix(rivetSide, rivetUp, upMix);
            rivet = rivetWeather * uRivetOn;
            rivetGrad = mix(rgSide, rgUp, upMix) * uRivetOn;
            seamNear = mix(seamNearSide, seamNearUp, upMix);
            dSeam = mix(dSeamSide, dSeamUp, upMix);
            dRivet = mix(dRivetSide, dRivetUp, upMix);
            edgeWear = seamNear * smoothstep(0.55, 0.75, tdNoise(mix(pcSide, pcUp, upMix) / 0.35));
          }

          // 共用風化層（M1/M2/M3/M6 共用，取代舊的純噪點鏽）
          vec2 wp = vTriPos.xz;
          float macroA = tdFbm2(wp / 37.0);
          float grimeMask = smoothstep(0.35, 0.80, tdNoise(wp / 23.0 + 5.3)) * uGrimeAmt;

          if (!isGrating) {
            if (uWalkArcR > 1.0 && upMix > 0.5) {
              float distC = abs(length(wp) - uWalkArcR);
              float wb = 1.0 - smoothstep(uWalkHalfW, uWalkHalfW + 1.5, distC);
              worn = wb * smoothstep(0.30, 0.70, tdNoise(wp / 1.7));
            } else if (caravanW > 0.05) {
              float wb = clamp(caravanW / 0.85, 0.0, 1.0);
              worn = wb * smoothstep(0.30, 0.70, tdNoise(wp / 1.7));
            }
          }

          vec3 wNorm = normalize(vTriNorm);
          TdWeatherMasks wm = tdWeatherMasks(wNorm, vTriPos, seamNear, rivetWeather, vTriPos.y - vInstBaseY);
          if (uZincPatina > 0.5 && !isGrating) {
            float zincM4 = tdFbm2(wp / 0.35 + vTriPos.y * 1.7);
            zLossOut = smoothstep(1.0 - ageW - 0.08, 1.0 - ageW + 0.08, zincM4);
            isZincOut = 1.0;
            vec3 zincPatina4 = vec3(0.265, 0.275, 0.270);
            vec3 bareSteel4  = vec3(0.043, 0.041, 0.039);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(zincPatina4, bareSteel4, zLossOut), 0.6);
          }
          if (isGrating) {
            wm.wet = max(wm.wet, 0.9 * grInter);
          }
          if (!isGrating && ironW > 0.01) {
            float nIz = triSample(uIronNor, vTriPos, vTriNorm, uIronScale).z * 2.0 - 1.0;
            float lugEdge = (1.0 - smoothstep(0.86, 0.97, nIz)) * ironW;
            wm.wet = max(wm.wet, 0.6 * lugEdge);
            lugTop = smoothstep(0.97, 0.995, nIz) * worn * ironW;
          }
          #ifndef TD_SURF_LITE
          if (!isGrating && uQRustTail > 0.5 && effModeUp > 0.5 && effModeUp < 1.5 && uRivetsUp * uQRivetsUp > 0.5 && upMix > 0.5) {
            float tail = 0.0;
            for (int i = 1; i <= 2; i++) {
              vec2 back = wp - TD_WIND.xz * (0.07 * float(i));
              float sT, rT, snT, dsT, drT; vec2 gT;
              evalPlateSeamRivets(back, uPlateSizeUp, uSeamHalfWUp, uRivetsUp * uQRivetsUp, uRivetRowOffsetUp, uRivetPitchUp,
                                  uRivetRUp * 1.4, uRivetFadeNearUp, uRivetFadeFarUp, camDist, 1.0, 0.0, sT, rT, snT, gT, dsT, drT);
              tail = max(tail, rT * (1.0 - 0.35 * float(i)));
            }
            wm.wet = max(wm.wet, 0.8 * tail);
          }
          #endif

          float sideWeather = (uF81Split > 0.5 && vTriPos.y > 200.0) ? 0.0 : (1.0 - upMix) * uSideWeather;
          float effRustMacro = mix(uRustMacro, uSideRustMacro, sideWeather);
          float effAbrAmt = mix(uAbrasionAmt, uSideAbrasion, sideWeather);
          float effFlakeAmt = mix(uFlakeAmt, uSideFlake, sideWeather);

          abrasionOut = wm.windward * ageW * (0.55 + 0.45 * wm.scour) * effAbrAmt;
          // 鏽只從接縫、鉚釘或格柵焊點／交叉點長出來（噪點加在距離上）
          float wRust = mix(0.015, 0.14, pow(ageW, 1.3)) * (0.6 + 0.8 * macroA);
          float dNoiseR = tdNoise(wp * 22.0 + vTriPos.y * 7.0) - 0.5;
          float dN = dSeam + 0.035 * dNoiseR;
          float rustSeam = 1.0 - smoothstep(0.4 * wRust, wRust, dN);
          float dRN = dRivet + 0.015 * dNoiseR;
          float rustRiv = 1.0 - smoothstep(0.02, 0.02 + 0.6 * wRust, dRN);
          if (isGrating) {
            float grRustNear = max(grWeld, (camDist < 4.0) ? grInter : 0.0);
            rustSeam = max(rustSeam, grRustNear * pow(ageW, 1.1));
          }
          float rustEnable = smoothstep(0.0, 0.02, uRustAmt) * uRustOn;
          rustMask = clamp(max(rustSeam, rustRiv) + 0.5 * wm.lee * rustSeam * upMix, 0.0, 1.0) * (1.0 - 0.7 * abrasionOut) * (1.0 - worn) * rustEnable;
          vec3 rustCol = mix(vec3(0.075, 0.028, 0.013), uRustColor, 0.35 * wm.wet);
          diffuseColor.rgb = mix(diffuseColor.rgb, rustCol, 0.10 * macroA * ageW * effRustMacro * rustEnable);
          if (isGrating && camDist >= 4.0) {
            diffuseColor.rgb = mix(diffuseColor.rgb, rustCol, 0.08 * ageW * grInter * uRustOn);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, rustCol, rustMask);
          seamDebugOut = clamp(max(1.0 - dSeam / 0.15, 1.0 - dRivet / 0.15), 0.0, 1.0) * uSeamOn;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.107, 0.110), abrasionOut * 0.8 * uWearOn);
          #ifndef TD_SURF_LITE
          if (!isGrating && uQFlake > 0.5 && effFlakeAmt > 0.01) {
            float flake = (1.0 - step(0.3, abs(wNorm.y))) * seamNear * smoothstep(0.62, 0.78, tdNoise(pcSide / 0.12)) * ageW * effFlakeAmt;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.036, 0.034), flake * uWearOn);
          }
          #endif
          diffuseColor.rgb *= mix(1.0, 0.72, grimeMask * uGrimeOn);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.31, 0.32), worn * 0.45 * uWearOn);
          if (lugTop > 0.01) {
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.33, 0.34) * 0.6, lugTop * uWearOn);
          }
          if (uBrassVerdi > 0.5) {
            float verdiA = clamp((0.35 + 0.45 * ageW) * (0.55 + 0.45 * tdNoise(wp * 4.0 + vTriPos.y * 2.0)), 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, uRustColor, verdiA * uRustOn);
          }
          if (uRailPolish > 0.5 && !isGrating) {
            polishOut = smoothstep(0.55, 0.85, wNorm.y) * (0.7 + 0.3 * tdNoise(wp * 3.0));
            vec3 polCol = (uBrassVerdi > 0.5) ? vec3(0.55, 0.40, 0.18) : vec3(0.30, 0.31, 0.32);
            diffuseColor.rgb = mix(diffuseColor.rgb, polCol, polishOut * uWearOn);
            rustMask *= (1.0 - polishOut);
          }

          #ifndef TD_SURF_LITE
          if (!isGrating && abs(vTriNorm.y) < 0.3 && uStreakAmt * uQStreak > 0.01) {
            float below = uPlateSizeSide.y - fract(pcSide.y / uPlateSizeSide.y) * uPlateSizeSide.y;
            float streak = tdNoise(vec2(pcSide.x * 9.0, pcSide.y * 0.35)) * tdNoise(vec2(pcSide.x * 2.3 + 3.1, 0.0));
            streakOut = smoothstep(0.35, 0.75, streak) * (1.0 - smoothstep(0.0, 1.2, below)) * smoothstep(0.20, 0.40, rustSeam) * uStreakAmt * uQStreak * (0.4 + 0.6 * wm.lee) * (ageW / 0.7);
            diffuseColor.rgb = mix(diffuseColor.rgb, uRustColor, clamp(streakOut * 0.85, 0.0, 1.0));
          }
          #endif
          if (uBaseGrime > 0.0 && abs(vTriNorm.y) < 0.3) {
            float hBot = max(0.0, vTriPos.y - uBaseY);
            botGrimeOut = (1.0 - smoothstep(0.0, 1.5, hBot)) * uBaseGrime;
            diffuseColor.rgb *= mix(0.62, 1.0, 1.0 - botGrimeOut);
          }
          if (uWindowOn > 0.5 && abs(vTriNorm.y) < 0.3) {
            if (uTdWinPost > 0.5) {
              #ifdef USE_COLOR
                const vec3 WIN_A = vec3(0.0203, 0.0343, 0.0545);
                const vec3 WIN_B = vec3(0.0242, 0.0382, 0.0578);
                vec3 vc = vColor.rgb;
                float isWin = max(step(tdMax3(abs(vc - WIN_A)), 0.004), step(tdMax3(abs(vc - WIN_B)), 0.004));
                if (isWin > 0.5) {
                  // 改寫自 floor-041 harbour.js（michaelthwan, LICENSE-CODE）：依頂點色辨識窗帶＋程序化窗格
                  float cellX = floor(pcSide.x / 1.8);
                  float inX = fract(pcSide.x / 1.8) * 1.8;
                  float inY = mod(vTriPos.y, 3.0);
                  float pane = step(0.3, inX) * step(inX, 1.5);
                  float archTop = (uArchedWin > 0.5 && inY > 2.4) ? step(length(vec2(inX - 0.9, inY - 2.4)), 0.6) : 1.0;
                  pane *= archTop;
                  float frame = clamp(tdLine(inX - 0.3, 0.04) + tdLine(inX - 1.5, 0.04), 0.0, 1.0);
                  float winPane = pane * (1.0 - frame);
                  float lit = step(tdHash(vec2(cellX, floor(vTriPos.y / 3.0)) + 17.3), mix(0.25, 0.70, uDusk));
                  float flick = 0.92 + 0.08 * tdNoise(vec2(cellX * 3.1, uTime * 0.7));
                  vec3 warm = vec3(1.0, 0.55, 0.22);
                  winEmissive = winPane * lit * flick * warm * mix(0.8, 3.0, uDusk);
                  winGlass = winPane * (1.0 - lit);
                  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), winGlass);
                }
              #endif
            }
          }

          if (uGearLouvers > 0.5 && abs(vTriNorm.y) < 0.3) {
            float inBand = step(12.0, vTriPos.y) * step(vTriPos.y, 20.0) + step(36.0, vTriPos.y) * step(vTriPos.y, 44.0);
            if (inBand > 0.5) {
              float lPh = fract(vTriPos.y / 0.4);
              float slatDark = 1.0 - smoothstep(0.0, 0.25, lPh);
              diffuseColor.rgb *= mix(1.0, 0.35, slatDark);
            }
          }
          if (uChainLinks > 0.5) {
            float cPh = fract(vTriPos.y / 0.45);
            float linkGap = smoothstep(0.35, 0.48, abs(cPh - 0.5));
            diffuseColor.rgb *= mix(0.28, 1.0, 1.0 - linkGap * 0.7);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.31, 0.32), edgeWear * 0.40 * uWearOn);
          diffuseColor.rgb *= mix(1.0, 0.45, seam);
          diffuseColor.rgb *= mix(1.0, 1.18, rivet);

          if (isGrating) {
            float edgeBand = (uCatwalkMask > 0.5) ? smoothstep(2.0, 2.8, abs(wp.x)) : 0.5;
            grHoleFrost = smoothstep(0.55, 0.75, tdNoise(wp / 0.6)) * (0.25 + 0.75 * edgeBand) * ageW;
            float bridgeOverCloud = (uCatwalkMask > 0.5 && tdCatwalkBridgeMask(vTriPos) > 0.5) ? 1.0 : 0.0;
            vec3 belowCol = mix(vec3(0.06, 0.07, 0.10), vec3(0.50, 0.55, 0.62), uIsDay);
            vec3 holeCol = (bridgeOverCloud > 0.5) ? (belowCol * pow(grCosE, 0.5)) : vec3(0.02);
            float hxC = abs(fract(vTriPos.x / uGratingPitch.x) - 0.5) * uGratingPitch.x;
            float hzC = abs(fract(vTriPos.z / uGratingPitch.y) - 0.5) * uGratingPitch.y;
            float holeEdgeDist = max(0.0, 0.5 * grHoleW - max(hxC, hzC));
            float frostRim = grHoleFrost * (1.0 - smoothstep(0.0, 0.25, holeEdgeDist / max(grHoleW, 1e-4)));
            holeCol = mix(holeCol, vec3(0.65), frostRim * 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.85, 1.0, grCosE), holeCol, grHole);
          }

          // 雪依風向堆積（背風遮蔽 + 路緣積雪 + 順風條紋 + 柔邊 ±0.07）
          float frostSec = 0.0;
          if (uEnableFrostSector > 0.5) {
            float azS = degrees(atan(vTriPos.x, -vTriPos.z));
            if (azS < 0.0) azS += 360.0;
            float radS = length(vTriPos.xz);
            frostSec = smoothstep(240.0, 255.0, azS) * (1.0 - smoothstep(325.0, 340.0, azS))
                     * smoothstep(220.0, 260.0, radS) * (1.0 - smoothstep(900.0, 940.0, radS));
          }
          if (uSnowOn > 0.5) {
          float upSnow = smoothstep(0.75, 0.95, vTriNorm.y);
          float shelter = 0.0;
          if (uTdRoofOn > 0.5 && upSnow > 0.01) {
#ifdef TD_LIGHT_LITE
            for (int si = 0; si < 1; si++) { // 積雪遮蔽只看上風 2 m 一次（原本 2、4、8、16 m 四次；2 m 的畫面最接近原本）
#else
            for (int si = 0; si < 4; si++) {
#endif
              float dUp = (si == 0) ? 2.0 : ((si == 1) ? 4.0 : ((si == 2) ? 8.0 : 16.0));
              vec2 pUp = wp - TD_WIND.xz * dUp;
              vec2 uvR = vec2(pUp.x + 1060.0, 1060.0 - pUp.y) / 2120.0;
              float hR = texture2D(uTdRoofTex, uvR).r - uTdRoofOff;
              shelter = max(shelter, smoothstep(0.0, 1.0, (hR - vTriPos.y) / (0.35 * dUp)));
            }
          }
          float kerbDrift = 0.0, kerbPile = 0.0;
          if (uCatwalkMask > 0.5 && tdCatwalkBridgeMask(vTriPos) > 0.5) {
            float dK = max(0.0, wp.x - (-3.0));
            kerbDrift = exp(-dK / 0.9);
            kerbPile = 1.0 - smoothstep(0.0, 0.3, max(0.0, 3.0 - wp.x));
          } else if (uWalkArcR > 1.0) {
            float rW = length(wp);
            float windDotR = dot(normalize(wp), TD_WIND.xz);
            float dIn = max(0.0, rW - 1027.5);
            float dOut = max(0.0, 1042.5 - rW);
            kerbDrift = (windDotR >= 0.0) ? exp(-dIn / 0.9) : exp(-dOut / 0.9);
            kerbPile = (windDotR >= 0.0) ? (1.0 - smoothstep(0.0, 0.3, dOut)) : (1.0 - smoothstep(0.0, 0.3, dIn));
          }
          float exposed = (1.0 - shelter) * smoothstep(0.25, 0.75, tdNoise(wp * 0.35));
          vec3 wPerpS = vec3(-TD_WIND.z, 0.0, TD_WIND.x);
          float snowNoise = tdFbm2(vec2(dot(vTriPos, wPerpS) / 2.2, dot(vTriPos, TD_WIND) / 9.0));
          float drift = 0.0;
          for (int i = 0; i < TD_DRIFT_RINGS; i++) {
            if (float(i) >= uQDriftCount) break;
            vec4 drRing = uDriftRings[i];
            if (drRing.w <= 0.0) continue;
            float dr = abs(length(vTriPos.xz - drRing.xy) - drRing.z);
            drift = max(drift, 1.0 - smoothstep(0.0, drRing.w, dr));
          }
          float cov = uSnowBase + frostSec * 0.35 + 0.55 * shelter + 0.75 * kerbDrift + 0.60 * kerbPile + drift * 0.85 - 0.35 * exposed;
          float snowT = tdSnowThreshold(clamp(cov, 0.0, 1.0));
          float snowA = upSnow * smoothstep(snowT - 0.07, snowT + 0.07, snowNoise) * (1.0 - worn);
          if (isGrating) {
            float holeFill = smoothstep(0.85, 1.0, cov);
            snow = mix(snowA * (1.0 - grHole), snowA, holeFill);
          } else {
            snow = snowA;
          }
          float thinSnow = (1.0 - abs(2.0 * snow - 1.0)) * step(0.02, snow);
          vec3 snowAlbedo = mix(vec3(0.70, 0.73, 0.76), vec3(0.55, 0.58, 0.62), thinSnow * 0.40);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowAlbedo, snow);
          }
          if (uFrostOn > 0.5) {
            float effFrost = mix(uFrostAmt, 0.35, frostSec);
            dryFrost = effFrost * smoothstep(0.4, 0.8, tdNoise(wp / 0.9 + vTriPos.y * 0.7));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.58, 0.62), dryFrost * 0.45);
          }
          // 雪與鏽已取用幾何磨耗遮罩。只在後續粗糙度和磨耗偵錯調整磨耗可見性。
          abrasionOut *= uWearOn;
          worn *= uWearOn;
          edgeWear *= uWearOn;
          polishOut *= uWearOn;
          lugTop *= uWearOn;
        }
        #endif`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
        if (TD_SINGLE && activeMode > 2.5 && activeMode < 3.5) {
          float crk = tdEvalIceVoronoi(vTriPos.xz, camDist);
          roughnessFactor = mix(0.08, 0.45, clamp(crk + dryFrost, 0.0, 1.0));
        } else if (TD_SINGLE && activeMode > 3.5) {
          roughnessFactor = 0.70;
        } else {
          vec4 texR = triSample(roughnessMap, vTriPos, vTriNorm, uTriScale);
          roughnessFactor = mix(uRoughMin, uRoughMax, texR.g);
          if (ironW > 0.01) {
            vec4 ironR = triSample(uIronRough, vTriPos, vTriNorm, uIronScale);
            roughnessFactor = mix(roughnessFactor, mix(0.42, 0.78, ironR.g), ironW);
          }
          if (isZincOut > 0.5) roughnessFactor = mix(0.72, 0.55, zLossOut);
          roughnessFactor = mix(roughnessFactor, 0.92, rustMask);
          roughnessFactor = mix(roughnessFactor, 0.66, abrasionOut);
          roughnessFactor = mix(roughnessFactor, 0.32, worn * 0.6);
          roughnessFactor = mix(roughnessFactor, 0.30, lugTop);
          if (polishOut > 0.01) roughnessFactor = mix(roughnessFactor, (uBrassVerdi > 0.5) ? 0.28 : 0.25, polishOut);
          roughnessFactor = mix(roughnessFactor, 0.35, edgeWear);
          roughnessFactor = mix(roughnessFactor, 0.85, seam);
          roughnessFactor = mix(roughnessFactor, 0.78, snow);
          roughnessFactor = mix(roughnessFactor, 0.55, dryFrost);
          if (botGrimeOut > 0.01) roughnessFactor = mix(roughnessFactor, 0.88, botGrimeOut);
          if (winGlass > 0.01) roughnessFactor = mix(roughnessFactor, 0.08, winGlass);
        }
        #endif`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        #ifdef USE_MAP
        totalEmissiveRadiance += winEmissive;
        #endif`
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        if (isZincOut > 0.5) metalnessFactor = mix(0.20, 0.60, zLossOut);
        metalnessFactor = mix(metalnessFactor, 0.05, rustMask);
        metalnessFactor = mix(metalnessFactor, 0.55, abrasionOut);
        metalnessFactor = mix(metalnessFactor, 0.85, lugTop);
        if (polishOut > 0.01) metalnessFactor = mix(metalnessFactor, (uBrassVerdi > 0.5) ? 1.0 : 0.90, polishOut);
        metalnessFactor = mix(metalnessFactor, 0.0, snow);
        if (TD_SINGLE && activeMode > 2.5 && activeMode < 3.5) metalnessFactor = 0.0;`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#ifdef USE_NORMALMAP_TANGENTSPACE
        float camDistN = length(vTriPos - cameraPosition);
        float fadeDN = tdFade(camDistN, uFadeNear, uFadeFar);
        float upMixN = smoothstep(0.65, 0.75, vTriNorm.y);
        float effUpN = (uModeUp > 1.5 && uModeUp < 2.5 && tdCatwalkBridgeMask(vTriPos) < 0.5) ? 1.0 : uModeUp;
        if (uF81Split > 0.5 && vTriPos.y > 200.0) effUpN = 4.0;
        float effSideN = (uF81Split > 0.5 && vTriPos.y > 200.0) ? 4.0 : uModeSide;
        float actN = mix(effSideN, effUpN, upMixN);
        if (actN < 1.5) {
          vec3 worldN = triWorldNormal(normalMap, vTriPos, normalize(vTriNorm), uTriScale);
          float nStr = uNormalStrength * fadeDN * (1.0 - snow);
          float ironWN = max(caravanW, (effUpN < 0.5) ? upMixN : 0.0);
          if (ironWN > 0.01) {
            vec3 worldNI = triWorldNormal(uIronNor, vTriPos, normalize(vTriNorm), uIronScale);
            worldN = normalize(mix(worldN, worldNI, ironWN));
            nStr = mix(nStr, 0.80 * tdFade(camDistN, 8.0, 22.0) * (1.0 - snow), ironWN);
          }
          if (rivet > 0.01) {
            vec3 rPerturb = (upMixN > 0.5)
              ? vec3(rivetGrad.x, 0.0, rivetGrad.y)
              : ((abs(vTriNorm.x) > abs(vTriNorm.z)) ? vec3(0.0, rivetGrad.y, rivetGrad.x) : vec3(rivetGrad.x, rivetGrad.y, 0.0));
            worldN = normalize(worldN + rPerturb * 0.6 * rivet);
          }
          vec3 viewPerturb = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
          normal = normalize(mix(normal, viewPerturb, nStr));
        }
        if (camDistN < 30.0 && snow > 0.01 && snow < 0.99) {
          vec2 gS = vec2(dFdx(snow), dFdy(snow));
          vec3 vp = -vViewPosition;
          vec3 dxVp = dFdx(vp) / max(length(dFdx(vp)), 1e-5);
          vec3 dyVp = dFdy(vp) / max(length(dFdy(vp)), 1e-5);
          vec3 bumpN = normalize(normal - 0.35 * (gS.x * dxVp + gS.y * dyVp) / max(length(fwidth(vp)), 1e-3) * 0.02);
          normal = normalize(mix(normal, bumpN, snow * (1.0 - snow) * 4.0));
        }
        if (uGearLouvers > 0.5 && abs(vTriNorm.y) < 0.3) {
          float inBandN = step(12.0, vTriPos.y) * step(vTriPos.y, 20.0) + step(36.0, vTriPos.y) * step(vTriPos.y, 44.0);
          if (inBandN > 0.5) {
            vec3 tiltV = normalize((viewMatrix * vec4(0.0, -0.5, 0.0, 0.0)).xyz);
            normal = normalize(normal + tiltV * 0.45);
          }
        }
        #endif`
      )
      .replace(
        "#include <opaque_fragment>",
        `#ifdef USE_MAP
        if (uTdDebug > 0.5) {
          if (uTdDebug < 1.5)      outgoingLight = diffuseColor.rgb;
          else if (uTdDebug < 2.5) outgoingLight = vec3(snow);
          else if (uTdDebug < 3.5) outgoingLight = vec3(clamp(rustMask + streakOut, 0.0, 1.0));
          else if (uTdDebug < 4.5) outgoingLight = vec3(abrasionOut, clamp(max(polishOut, max(worn, lugTop)), 0.0, 1.0), 0.0);
          else if (uTdDebug < 5.5) outgoingLight = vec3(ageW);
          else                     outgoingLight = vec3(seamDebugOut);
        }
        #endif
        if (uTdDbgLight == 1) outgoingLight = vec3(tdSunVisOut);
        else if (uTdDbgLight == 2) outgoingLight = vec3(tdAmbVisOut);
        #include <opaque_fragment>`
      );
  };
  return mat;
}

const pbrMats = {
  checkerPlateWalkway: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.45, roughMin: 0.48, roughMax: 0.70,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 0, modeSide: 1, plateSizeUp: [2.44, 1.22], secPlateSizeUp: [0, 0], seamHalfWUp: 0.003,
    rivetsUp: 1, rivetRowOffsetUp: 0.050, rivetPitchUp: 1.22, rivetRUp: 0.010, rivetFadeNearUp: 5.0, rivetFadeFarUp: 12.0,
    polarPlateUp: 1, rustAmt: 0.35, grimeAmt: 0.50, rustColor: 0x7a4325, streakAmt: 0.80, walkArcR: 1035.0, walkHalfW: 3.0,
    upAlbedoScale: 0.65, age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.25, abrasionAmt: 0.6, flakeAmt: 0.0, baseY: 6.0,
  }),
  checkerPlateRoute: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.45, roughMin: 0.48, roughMax: 0.70,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 0, modeSide: 1, plateSizeUp: [1.22, 2.44], secPlateSizeUp: [0, 0], seamHalfWUp: 0.003,
    rivetsUp: 1, rivetRowOffsetUp: 0.050, rivetPitchUp: 1.22, rivetRUp: 0.010, rivetFadeNearUp: 5.0, rivetFadeFarUp: 12.0,
    rustAmt: 0.35, grimeAmt: 0.50, rustColor: 0x7a4325, streakAmt: 0.80,
    upAlbedoScale: 0.65, age: 0.55, ageRimBoost: 0.20, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.25, abrasionAmt: 0.6, flakeAmt: 0.0, baseY: 0.0,
  }),
  hullSlab: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1, caravanOverlay: 1,
    rustAmt: 0.45, grimeAmt: 0.40, rustColor: 0x7a4325, streakAmt: 0.80, walkHalfW: 4.0,
    upAlbedoScale: 0.65, age: 0.50, ageRimBoost: 0.30, vertexSat: 0.40,
    rustWet: 1.0, rustMacro: 0.30, abrasionAmt: 0.5, flakeAmt: 0.0, baseY: 0.0,
  }),
  hullTown: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1, secPlateSizeUp: [3.0, 3.0],
    snowBase: 0.02, frostAmt: 0.03, enableFrostSector: 0,
    upAlbedoScale: 0.65, age: 0.30, ageRimBoost: 0.0, vertexSat: 0.55,
    rustWet: 1.0, rustMacro: 0.30, abrasionAmt: 0.5, flakeAmt: 0.0, baseY: 0.4, windowOn: 1, archedWin: 1,
  }),
  hullGearwork: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1, cylCenter: [0.0, -680.0], cylR: 160.0,
    upAlbedoScale: 0.65, age: 0.70, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 1.0, rustMacro: 0.30, abrasionAmt: 0.5, flakeAmt: 0.0, baseY: 0.0, windowOn: 1, gearLouvers: 1,
  }),
  gearChain: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.65, roughMin: 0.42, roughMax: 0.68,
    detailStrength: 0.25, normalStrength: 0.25, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.55, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.0,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40, chainLinks: 1,
  }),
  hullDefault: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1,
    upAlbedoScale: 0.65, age: 0.70, ageRimBoost: 0.0, vertexSat: 0.60,
    rustWet: 1.0, rustMacro: 0.30, abrasionAmt: 0.5, flakeAmt: 0.0, baseY: 0.0, windowOn: 1,
  }),
  instancedSteel: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1,
  }),
  instancedTruss: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1, instHalfH: 12.0,
  }),
  instancedPost: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1, instHalfH: 0.55,
  }),
  instancedGirder: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1, instHalfH: 2.75,
  }),
  instancedGirderWarren: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1, warrenTruss: 1, instHalfH: 3.0,
  }),
  instancedRail: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.75,
    detailStrength: 0.30, normalStrength: 0.30, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, rivetsUp: 0, rivetsSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.60, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 0.60,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.20, abrasionAmt: 1.0, flakeAmt: 0.5, baseY: 0.0, zincPatina: 1, railPolish: 1,
  }),
  hullF079: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1, rustAmt: 0.55, grimeAmt: 0.30, rustColor: 0x6b3a1e, streakAmt: 1.0,
    upAlbedoScale: 0.65, age: 1.00, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 1.0, rustMacro: 0.30, abrasionAmt: 0.5, flakeAmt: 0.0, baseY: 0.0,
  }),
  ice: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.48, roughMax: 0.70,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 3, modeSide: 1, snowBase: 0.06, frostAmt: 0.20, enableFrostSector: 0,
    age: 0.70, ageRimBoost: 0.0, vertexSat: 0.40,
  }),
  gratingCatwalk: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.45, roughMin: 0.48, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 2, modeSide: 1, catwalkMask: 1, gratingPitch: [0.030, 0.100],
    age: 0.90, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 1.2, rustMacro: 0.10, abrasionAmt: 0.7, flakeAmt: 0.0, baseY: 0.15, railPolish: 1,
  }),
  gratingVent: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.45, roughMin: 0.48, roughMax: 0.72,
    detailStrength: 0.30, normalStrength: 0.20, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 2, modeSide: 2, gratingPitch: [0.080, 0.160],
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 1.2, rustMacro: 0.10, abrasionAmt: 0.7, flakeAmt: 0.0, baseY: 0.0,
  }),
  checkerInstanced: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.45, roughMin: 0.48, roughMax: 0.70,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 0, modeSide: 0, plateSizeUp: [2.0, 2.0], secPlateSizeUp: [0, 0],
    rivetsUp: 1, rivetRowOffsetUp: 0.050, rivetPitchUp: 1.22, rivetRUp: 0.010, rivetFadeNearUp: 5.0, rivetFadeFarUp: 12.0, rivetsSide: 0,
    age: 0.75, ageRimBoost: 0.0, vertexSat: 0.40,
    rustWet: 0.9, rustMacro: 0.25, abrasionAmt: 0.6, flakeAmt: 0.0, baseY: 0.0,
  }),
  rivetStrip: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.35, roughMin: 0.48, roughMax: 0.72,
    detailStrength: 0.25, normalStrength: 0.25, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, secPlateSizeUp: [0, 0], rivetsUp: 1, rivetsSide: 0,
    age: 0.80, ageRimBoost: 0.0, vertexSat: 0.40,
  }),
  hullPillarsF81: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.30, roughMin: 0.50, roughMax: 0.72,
    detailStrength: 0.35, normalStrength: 0.35, fadeNear: 6.0, fadeFar: 18.0,
    modeUp: 1, modeSide: 1, f81Split: 1,
    age: 0.85, ageRimBoost: 0.0, vertexSat: 0.40,
  }),
  f81Ceiling: makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 0.35, roughMin: 0.60, roughMax: 0.75,
    detailStrength: 0.0, normalStrength: 0.0, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 4, modeSide: 4, rivetsUp: 0, rivetsSide: 0,
    age: 0.85, ageRimBoost: 0.0, vertexSat: 0.40,
  }),
};

const TD_MATS = Object.fromEntries(Object.entries(pbrMats).map(([k, m]) => [k, m.userData.tdParams]));

// 基底亮度範圍以線性 Y 記錄。呼叫點保留舊值，之後再逐一對應。
const MAT_LIB = {
  steelPlate: { albedoY: [0.08, 0.16], options: { key: "plaster", tileM: 1.5, color: 0x606060, useVertexColors: false, roughMin: 0.50, roughMax: 0.72, age: 0.7, upAlbedoScale: 0.65, rustAmt: 0.35, rustColor: 0x7a4325 } },
  galvSteel: { albedoY: [0.20, 0.30], options: { key: "plaster", tileM: 1.5, color: 0x898989, useVertexColors: false, roughMin: 0.48, roughMax: 0.75, age: 0.8, zincPatina: 1, rustAmt: 0.35, rustColor: 0x6b3a1e } },
  treadSteel: { albedoY: [0.10, 0.16], options: { key: "plaster", tileM: 1.5, roughMin: 0.48, roughMax: 0.70, age: 0.7, upAlbedoScale: 0.65, rustAmt: 0.35, rustColor: 0x7a4325 } },
  grating: { albedoY: [0.08, 0.16], options: { key: "plaster", tileM: 1.5, modeUp: 2, roughMin: 0.48, roughMax: 0.72, age: 0.9, rustAmt: 0.35, rustColor: 0x7a4325 } },
  hullPaint: { albedoY: [0.015, 0.40], options: { key: "plaster", tileM: 1.5, roughMin: 0.50, roughMax: 0.72, age: 0.7, upAlbedoScale: 0.65, rustAmt: 0.35 } },
  castIron: { albedoY: [0.03, 0.06], options: { key: "dark_iron", tileM: 0.6, color: 0x383a3e, useVertexColors: false, roughMin: 0.45, roughMax: 0.78, age: 0.6, rustAmt: 0.35, noSnow: 1 } },
  brass: { albedoY: [0.25, 0.60], options: { key: "plaster", tileM: 1.5, color: 0xc59a55, useVertexColors: false, roughMin: 0.38, roughMax: 0.52, age: 0.6, brassVerdi: 1, rustAmt: 0.35, rustColor: 0x4a5236 } },
  stoneWall: { albedoY: [0.15, 0.20], options: { key: "castle_stone", tileM: 2, color: 0x747474, useVertexColors: false, roughMin: 0.74, roughMax: 0.92, age: 0.45, upAlbedoScale: 0.85, rustAmt: 0, rustOn: 0, noSnow: 1 } },
  oak: { albedoY: [0.04, 0.12], options: { key: "oak_wood", tileM: 0.5, color: 0x59432b, useVertexColors: false, roughMin: 0.62, roughMax: 0.88, age: 0.35, upAlbedoScale: 0.85, rustAmt: 0, rustOn: 0, noSnow: 1 } },
  roof: { albedoY: [0.12, 0.22], options: { key: "roof", tileM: 1.5, color: 0x707070, useVertexColors: false, roughMin: 0.58, roughMax: 0.80, age: 0.55, upAlbedoScale: 0.72, rustAmt: 0.35, snowBase: 0.38, frostAmt: 0.15 } },
  cobble: { albedoY: [0.15, 0.26], options: { key: "cobble", tileM: 1.5, roughMin: 0.75, roughMax: 0.92, age: 0.4, upAlbedoScale: 0.5, rustAmt: 0, rustOn: 0, noSnow: 1 } },
  glass: { color: 0xe7ecf1, skylightGain: 0.24, eastWindowGain: 0.131 },
  snow: { albedoY: [0.70, 0.80], linearColor: [0.70, 0.73, 0.76], thinSnowY: 0.58 },
  frost: { albedoY: [0.25, 0.40], options: { key: "plaster", tileM: 1.5, modeUp: 3, roughMin: 0.48, roughMax: 0.70, age: 0.7, frostAmt: 0.20, rustAmt: 0.35 } },
};

function matLib(key, overrides = {}) {
  if (!Object.hasOwn(MAT_LIB, key)) throw new Error(`材質庫沒有登記 ${key}`);
  const entry = MAT_LIB[key];
  if (!entry.options) throw new Error(`${key} 由玻璃或表面層程式處理`);
  // 原型的板格需求先定案。呼叫端可獨立覆寫板格或開關鏽層。
  const plateGridWeather = Number((entry.options.rustAmt ?? 0.45) > 0.001);
  const options = { plateGridWeather, ...entry.options, ...overrides };
  if (overrides.rust !== undefined) {
    options.rustOn = Number(Boolean(overrides.rust));
    options.rustAmt = overrides.rust ? (overrides.rustAmt ?? 0.35) : 0;
  }
  const material = makeSurfaceMat(options);
  if (options.color !== undefined) material.color.set(options.color);
  return material;
}

export { MAT_LIB, matLib, SURFACE_BUILD, TD_MATS, allSurfaceMats, makeSurfaceMat, tdCheckInstancedSurfaces, tdFoldSurfaces, pbrMats, pbrSuites, tdPropLoader };
