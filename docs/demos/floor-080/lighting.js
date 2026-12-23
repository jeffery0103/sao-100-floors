// 光照（TD_LIGHT 的 ShaderChunk 修補、燈、光池、屋頂遮蔽烘焙、日夜）。從 index.html 原樣搬來。
import * as THREE from "three";
import { AINCRAD_CINEMA_GLSL, createAincradMoodUniforms, setMoodWeights } from "./cinema-chunks.js";
import { camera, ctx, moodUniforms, postCam, postGeo, renderer, scene, state } from "./core/ctx.js?v=f1a";
import { TIER } from "./tier.js?v=f1a";

// low／mobile／minimal 用便宜的光照（屋頂遮蔽 4 次取樣、積雪遮蔽 1 次、PCF 陰影、炭盆先剔除）。開機定案，之後不變
const TD_LIGHT_LITE = TIER.tier === "low" || TIER.tier === "mobile" || TIER.tier === "minimal";
if (TD_LIGHT_LITE) renderer.shadowMap.type = THREE.PCFShadowMap;

// 全域光照遮蔽共用 uniform 與 ShaderChunk 修補
// 第 81 層是 r ≤ 1000、y 246～285 的實心圓柱；光線在這個 y 區間內只要有一點離軸心 ≤ 1000 m 就算被擋。
// 同一份解析式給 TD_LIGHT（tdF81SunVis）和兩個體積光 shader（tdShaftF81Vis）共用，JS 版是 tdF81SunVisJS。
const TD_F81_VIS_GLSL = (name) => `
float ${name}(vec3 wp, vec3 L) {
  if (uTdF81On < 0.5 || wp.y > 245.5 || L.y < 0.01) return 1.0;
  float t0 = (246.0 - wp.y) / L.y, t1 = (285.0 - wp.y) / L.y;
  vec2 a = wp.xz + L.xz * t0, b = wp.xz + L.xz * t1, ab = b - a;
  float h = clamp(-dot(a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  float dmin = length(a + ab * h);
  float pen = max(1.5, t0 * 0.0047);
  return smoothstep(1000.0 - pen, 1000.0 + pen, dmin);
}
`;
function tdF81SunVisJS(p, L) { // p：{x,y,z} 世界座標；L：單位向量（朝太陽）
  if (p.y > 245.5 || L.y < 0.01) return 1.0;
  const t0 = (246.0 - p.y) / L.y, t1 = (285.0 - p.y) / L.y;
  const ax = p.x + L.x * t0, az = p.z + L.z * t0;
  const abx = L.x * (t1 - t0), abz = L.z * (t1 - t0);
  const h = Math.max(0.0, Math.min(1.0, -(ax * abx + az * abz) / Math.max(abx * abx + abz * abz, 1e-6)));
  const dmin = Math.hypot(ax + abx * h, az + abz * h);
  const pen = Math.max(1.5, t0 * 0.0047);
  const s = Math.max(0.0, Math.min(1.0, (dmin - (1000.0 - pen)) / (2.0 * pen)));
  return s * s * (3.0 - 2.0 * s);
}
const TD_LIGHT = {
  uTdF81On:     { value: 0.0 },
  uTdRoofOn:    { value: 0.0 },
  uTdRoofTex:   { value: null },
  uTdRoofOff:   { value: 1000.0 },
  uTdRoofTol:   { value: 0.4 },
  uTdIndoorAmb: { value: 0.22 },
  uTdDbgLight:  { value: 0 },
  uTdEmbers:    { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uTdEmberCol:  { value: new THREE.Vector3(1.0, 0.56, 0.24) },
  uTdEmberN:    { value: 0 }, // 以下三個只有 TD_LIGHT_LITE 的 shader 會讀
  uTdEmberMin:  { value: new THREE.Vector3() },
  uTdEmberMax:  { value: new THREE.Vector3() },
  uTdEmberFlicker: { value: 1.0 },
  uTdLampW:     { value: 0.0 },
  uTdLampCol:   { value: new THREE.Vector3(1.0, 0.70, 0.42) },
  uTdLampY:     { value: 4.35 },
  uTdPlazaLamps:{ value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -1000, 0)) },
  uTdHall:      { value: Array.from({ length: 22 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uTdHallR:     { value: new THREE.Vector3(12.0, 4.0, 14.0) },
  uTdHallOn:    { value: 0.0 },
  uTdHallAmb:   { value: 0.14 },
  uTdSpillCol:  { value: new THREE.Vector3(1.0, 0.38, 0.07) },
  uTdSkylightTint: { value: new THREE.Vector3(0.88, 1.00, 1.30) },
};
// 大廳玻璃（天窗／東窗）專用 uniform；天空色隨日夜切換
const TD_GLASS = {
  uGlassZen: { value: new THREE.Vector3(0.04, 0.07, 0.13) },
  uGlassHor: { value: new THREE.Vector3(0.36, 0.41, 0.48) },
  uTdFrostTint: { value: new THREE.Vector3(0.62, 0.74, 1.00) },
  uTdFrostMix: { value: 0.3 },
  uGlassSkyBoost: { value: 12.0 },
};
window.__tdTune = { TD_GLASS, TD_LIGHT };
// w＝白天權重（1＝白天、0＝夜晚、中間依太陽仰角連續內插）；端點的數字跟以前的二選一完全一樣
function tdSetGlassSky(w) {
  if (w >= 1) { TD_GLASS.uGlassZen.value.set(0.04, 0.07, 0.13); TD_GLASS.uGlassHor.value.set(0.36, 0.41, 0.48); TD_GLASS.uGlassSkyBoost.value = 12.0; }
  else if (w <= 0) { TD_GLASS.uGlassZen.value.set(0.005, 0.009, 0.022); TD_GLASS.uGlassHor.value.set(0.025, 0.045, 0.09); TD_GLASS.uGlassSkyBoost.value = 60.0; }
  else {
    TD_GLASS.uGlassZen.value.set(0.005 + (0.04 - 0.005) * w, 0.009 + (0.07 - 0.009) * w, 0.022 + (0.13 - 0.022) * w);
    TD_GLASS.uGlassHor.value.set(0.025 + (0.36 - 0.025) * w, 0.045 + (0.41 - 0.045) * w, 0.09 + (0.48 - 0.09) * w);
    TD_GLASS.uGlassSkyBoost.value = 60.0 + (12.0 - 60.0) * w;
  }
}
function tdAttachLight(mat) {
  if (!mat || mat.userData.tdLight) return;
  mat.userData.tdLight = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev.call(mat, s, r);
    Object.assign(s.uniforms, TD_LIGHT);
  };
  // three 預設拿 onBeforeCompile.toString() 當 program key，包過之後全部長一樣，不同的 shader 會共用（誰先編用誰的）
  if (!Object.prototype.hasOwnProperty.call(mat, "customProgramCacheKey")) {
    const prevSrc = prev ? prev.toString() : "";
    mat.customProgramCacheKey = function () { return this.onBeforeCompile.toString() + prevSrc; };
  }
}
THREE.ShaderChunk.common += (TD_LIGHT_LITE ? "\n#define TD_LIGHT_LITE\n" : "") + `
#ifdef TD_LIGHT_LITE
uniform int uTdEmberN;
uniform vec3 uTdEmberMin;
uniform vec3 uTdEmberMax;
#endif
uniform float uTdF81On;
uniform float uTdRoofOn;
uniform sampler2D uTdRoofTex;
uniform float uTdRoofOff;
uniform float uTdRoofTol;
uniform float uTdIndoorAmb;
uniform int uTdDbgLight;
uniform vec4 uTdEmbers[16];
uniform vec3 uTdEmberCol;
uniform float uTdEmberFlicker;
uniform float uTdLampW;
uniform vec3 uTdLampCol;
uniform float uTdLampY;
uniform vec3 uTdPlazaLamps[4];
uniform vec4 uTdHall[22];
uniform vec3 uTdHallR;
uniform float uTdHallOn;
uniform float uTdHallAmb;
uniform vec3 uTdSpillCol;
uniform vec3 uTdSkylightTint;
float tdSunVisOut = 1.0;
float tdAmbVisOut = 1.0;
float tdOpenOut = 0.0;
bool tdInHallAABB(vec3 p) {
  return uTdHallOn > 0.5 && p.x > 23.7 && p.x < 56.3 && p.z > 818.7 && p.z < 861.3 && p.y < 15.0;
}
vec3 tdHallIrr(vec3 wp, vec3 n) {
  vec3 hLamp = vec3(0.0);
  vec3 hEmb = vec3(0.0);
  for (int i = 0; i < 22; i++) {
    vec4 h = uTdHall[i];
    if (h.w <= 0.0) continue;
    vec3 L = h.xyz - wp;
    float d2 = dot(L, L);
    float rr = (i == 10) ? uTdHallR.z : ((i < 10) ? uTdHallR.x : uTdHallR.y);
    if (d2 > rr * rr) continue;
    float d = sqrt(d2);
    float win = pow(clamp(1.0 - pow(d / rr, 4.0), 0.0, 1.0), 2.0);
    float ndl = max(dot(n, L / max(d, 0.001)), 0.0) * 0.8 + 0.2;
    float e = h.w * win / (1.0 + d2) * ndl;
    if (i < 8) hLamp += e; else hEmb += e;
  }
  return hLamp * uTdLampCol + hEmb * uTdEmberCol * uTdEmberFlicker;
}
${TD_F81_VIS_GLSL("tdF81SunVis")}
float tdRoofHit(vec2 cell, float y) {
  vec2 uv = (floor((cell + 0.5) * 2.0) + 0.5) / 2048.0;
  return step(y + uTdRoofTol, texture2D(uTdRoofTex, uv).r - uTdRoofOff);
}
// 遮蔽判定做雙線性（比較完再內插），頂上結構的影子不再是 1 texel 的硬邊矩形
float tdRoofCover(vec2 xz, float y) {
  vec2 t = vec2(xz.x + 1060.0, 1060.0 - xz.y) / 2120.0 * (2048.0 / 2.0) - 0.75; // 每格取第 2 個 texel 的中心，-0.75 讓內插不偏移
  vec2 c = floor(t), f = fract(t);
  return mix(mix(tdRoofHit(c, y), tdRoofHit(c + vec2(1.0, 0.0), y), f.x),
             mix(tdRoofHit(c + vec2(0.0, 1.0), y), tdRoofHit(c + vec2(1.0, 1.0), y), f.x), f.y);
}
float tdAmbVis(vec3 wp, vec3 nW) {
  if (uTdRoofOn < 0.5) return 1.0;
  vec2 p = wp.xz + nW.xz * 1.5;
  float y = wp.y;
#ifdef TD_LIGHT_LITE
  float c = tdRoofCover(p, y); // 只取中心一格（4 次取樣，原本 5 格 20 次）
#else
  float c = 0.40 * tdRoofCover(p, y)
          + 0.15 * (tdRoofCover(p + vec2( 4.0, 0.0), y) + tdRoofCover(p + vec2(-4.0, 0.0), y)
                  + tdRoofCover(p + vec2( 0.0, 4.0), y) + tdRoofCover(p + vec2( 0.0,-4.0), y));
#endif
  tdOpenOut = 1.0 - c;
  return mix(1.0, tdInHallAABB(wp) ? uTdHallAmb : uTdIndoorAmb, c);
}
`;
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replace(
    /vec3\s+geometryNormal\s*=\s*normal\s*;/,
    `vec3 geometryNormal = normal;
    {
      mat3 tdV2W0 = transpose(mat3(viewMatrix));
      tdAmbVisOut = tdAmbVis(cameraPosition + tdV2W0 * geometryPosition, normalize(tdV2W0 * geometryNormal));
    }`
  )
  .replace(
    "getDirectionalLightInfo( directionalLight, directLight );",
    `getDirectionalLightInfo( directionalLight, directLight );
    {
      mat3 tdV2W = transpose(mat3(viewMatrix));
      vec3 tdWp = cameraPosition + tdV2W * geometryPosition;
      if (UNROLLED_LOOP_INDEX == 0) {
        float sv = tdF81SunVis(tdWp, normalize(tdV2W * directionalLight.direction));
        directLight.color *= sv;
        tdSunVisOut = sv;
      } else {
        directLight.color *= tdAmbVisOut;
      }
    }`
  )
  .replace(
    /directLight\.color\s*\*=\s*([^;]+getShadow\([^;]+);/,
    (_, expr) => `float tdSh = (${expr});\n\tdirectLight.color *= tdSh;\n\t#if UNROLLED_LOOP_INDEX == 0\n\t\ttdSunVisOut *= tdSh;\n\t#endif`
  );
THREE.ShaderChunk.lights_fragment_end = `
{
  irradiance *= tdAmbVisOut;
  vec3 tdSkyTint = vec3(1.0);
  {
    vec3 tdHwp = cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition;
    if (tdInHallAABB(tdHwp)) tdSkyTint = mix(vec3(1.0), uTdSkylightTint, tdOpenOut);
  }
  irradiance *= tdSkyTint;
  #if defined( RE_IndirectSpecular )
    iblIrradiance *= tdAmbVisOut * tdSkyTint;
    radiance *= mix(tdAmbVisOut, 1.0, 0.15);
  #endif
}
` + THREE.ShaderChunk.lights_fragment_end + `
{
  // 炭盆的暖光（物理光源，不投影；4 盞 PointLight 以外的炭盆全部用這個）
  mat3 tdEmV2W = transpose(mat3(viewMatrix));
  vec3 tdEmWp = cameraPosition + tdEmV2W * geometryPosition;
  vec3 tdEmN = normalize(tdEmV2W * normal);
  vec3 emb = vec3(0.0);
  vec3 embOut = vec3(0.0);
  bool tdInHallE = tdInHallAABB(tdEmWp);
#ifdef TD_LIGHT_LITE
  // 所有要算的炭盆光球包在一個盒子裡，盒外的片段整個迴圈跳過
  if (all(greaterThanEqual(tdEmWp, uTdEmberMin)) && all(lessThanEqual(tdEmWp, uTdEmberMax)))
#endif
  for (int i = 0; i < 16; i++) {
#ifdef TD_LIGHT_LITE
    if (i >= uTdEmberN) break;
#endif
    vec4 e = uTdEmbers[i];
    float ew = e.w;
    if (ew < 0.0) { if (tdInHallE) continue; ew = -ew; }
    if (ew <= 0.0) continue;
    vec3 L = e.xyz - tdEmWp;
    float d2 = dot(L, L);
    if (d2 > 196.0) continue;
    float d = sqrt(d2);
    float win = pow(clamp(1.0 - pow(d / 14.0, 4.0), 0.0, 1.0), 2.0);
    float ndl = max(dot(tdEmN, L / d), 0.0) * 0.8 + 0.2;
    if (e.w < 0.0) {
      ndl = max(tdEmN.y, 0.0) * 0.9 + 0.02; // 窗光斑：主要落在地面，牆面幾乎不吃
      embOut += ew * win / (1.0 + d2) * ndl;
    } else {
      emb += ew * win / (1.0 + d2) * ndl;
    }
  }
  reflectedLight.directDiffuse += (emb * uTdEmberCol + embOut * uTdSpillCol) * diffuseColor.rgb * uTdEmberFlicker;
  // 路燈光池（規則網格解析光，不佔 uTdEmbers）
  if (uTdLampW > 0.01) {
    vec3 lampAcc = vec3(0.0);
    float tdLmy = -tdEmWp.z;
    if (abs(tdEmWp.x) < 22.0 && tdLmy >= -1032.0 && tdLmy <= -448.0) {
      float k0 = floor((tdLmy + 1020.0) / 24.0 + 0.5);
      for (int dk = -1; dk <= 1; dk++) {
        float lmy = -1020.0 + (k0 + float(dk)) * 24.0;
        if (lmy < -1020.5 || lmy > -459.5 || abs(lmy + 740.0) < 11.0) continue;
        for (int s = -1; s <= 1; s += 2) {
          vec3 lp = vec3(float(s) * 9.0, uTdLampY, -lmy);
          vec3 L = lp - tdEmWp;
          float d2 = dot(L, L);
          if (d2 < 49.0) {
            float d = sqrt(d2);
            float win = pow(clamp(1.0 - (d2 * d2) / 2401.0, 0.0, 1.0), 2.0);
            float ndl = max(dot(tdEmN, L / max(d, 0.001)), 0.0) * 0.85 + 0.15;
            float poleMask = smoothstep(0.28, 0.85, length(L.xz));
            lampAcc += uTdLampW * win / (1.0 + d2) * ndl * poleMask;
          }
        }
      }
    }
    if (abs(tdLmy + 740.0) < 22.0 && abs(tdEmWp.x) <= 288.0) {
      float k0 = floor((tdEmWp.x + 276.0) / 24.0 + 0.5);
      for (int dk = -1; dk <= 1; dk++) {
        float lmx = -276.0 + (k0 + float(dk)) * 24.0;
        if (lmx < -276.5 || lmx > 276.5 || abs(lmx) < 11.0) continue;
        for (int s = -1; s <= 1; s += 2) {
          float lmy = -740.0 + float(s) * 9.0;
          vec3 lp = vec3(lmx, uTdLampY, -lmy);
          vec3 L = lp - tdEmWp;
          float d2 = dot(L, L);
          if (d2 < 49.0) {
            float d = sqrt(d2);
            float win = pow(clamp(1.0 - (d2 * d2) / 2401.0, 0.0, 1.0), 2.0);
            float ndl = max(dot(tdEmN, L / max(d, 0.001)), 0.0) * 0.85 + 0.15;
            float poleMask = smoothstep(0.28, 0.85, length(L.xz));
            lampAcc += uTdLampW * win / (1.0 + d2) * ndl * poleMask;
          }
        }
      }
    }
    for (int i = 0; i < 4; i++) {
      vec3 lp = uTdPlazaLamps[i];
      if (lp.y < -900.0) continue;
      vec3 L = lp - tdEmWp;
      float d2 = dot(L, L);
      if (d2 < 49.0) {
        float d = sqrt(d2);
        float win = pow(clamp(1.0 - (d2 * d2) / 2401.0, 0.0, 1.0), 2.0);
        float ndl = max(dot(tdEmN, L / max(d, 0.001)), 0.0) * 0.85 + 0.15;
        float poleMask = smoothstep(0.28, 0.85, length(L.xz));
        lampAcc += uTdLampW * win / (1.0 + d2) * ndl * poleMask;
      }
    }
    reflectedLight.directDiffuse += lampAcc * uTdLampCol * diffuseColor.rgb;
  }
  // 餘燼亭室內解析光（0..7 掛燈、8..9 火盆、10 副爐、11..20 提燈；只在室內 AABB 內計算，白天也開）
  if (tdInHallAABB(tdEmWp)) {
    reflectedLight.directDiffuse += tdHallIrr(tdEmWp, tdEmN) * diffuseColor.rgb;
  }
}
`;

const hemiLight = new THREE.HemisphereLight(0xb9c1c9, 0x2a2c30, 0.34);
scene.add(hemiLight);
const sunLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
sunLight.position.set(-900, 1400, 800);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -450;
sunLight.shadow.camera.right = 450;
sunLight.shadow.camera.top = 450;
sunLight.shadow.camera.bottom = -450;
sunLight.shadow.camera.near = 300;
sunLight.shadow.camera.far = 3400;
sunLight.shadow.bias = -0.0005;
sunLight.target.position.set(0, 0, 740);
scene.add(sunLight);
scene.add(sunLight.target);

// 雲海與外緣反射上來的間接補光（照亮第 81 層鋼骨底部）
const cloudBounceLight = new THREE.DirectionalLight(0xb4c0cc, 0.22);
cloudBounceLight.position.set(0, -350, 0);
cloudBounceLight.target.position.set(0, 240, 0);
scene.add(cloudBounceLight);
scene.add(cloudBounceLight.target);

// 烘好的屋頂高度圖只留這一張（沒有深度緩衝），重烘重用。原本每次烘焙都新建一個 RT、舊的不釋放。
let tdRoofRT = null;
function bakeRoofMap() {
  const t0 = performance.now();
  const N = 2048;
  const gl = renderer.getContext();
  const hasFloat = Boolean(gl && gl.getExtension("EXT_color_buffer_float"));
  const roofOff = hasFloat ? 1000.0 : 100.0;
  const roofTol = hasFloat ? 0.4 : 0.6;
  TD_LIGHT.uTdRoofOff.value = roofOff;
  TD_LIGHT.uTdRoofTol.value = roofTol;
  const rtOpts = {
    type: hasFloat ? THREE.FloatType : THREE.HalfFloatType,
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  };
  if (!tdRoofRT) tdRoofRT = new THREE.WebGLRenderTarget(N, N, { ...rtOpts, depthBuffer: false });
  const rt = new THREE.WebGLRenderTarget(N, N, { ...rtOpts, depthBuffer: true }); // 暫存：烘完連深度一起 dispose
  const cam = new THREE.OrthographicCamera(-1060, 1060, 1060, -1060, 1, 1200);
  cam.up.set(0, 0, -1);
  cam.position.set(0, 600, 0);
  cam.lookAt(0, 0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRoofOff: { value: roofOff } },
    vertexShader: "varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying float vY; uniform float uRoofOff; void main(){ gl_FragColor = vec4(vY + uRoofOff, 0.0, 0.0, 1.0); }",
  });
  const hidden = [];
  const hideObj = (o) => {
    if (!o) return;
    hidden.push([o, o.visible]);
    o.visible = false;
  };
  hideObj(ctx.f81Node);
  hideObj(ctx.f80Sky?.group);
  hideObj(ctx.windLines);
  hideObj(ctx.labelGroup);
  ctx.root.traverse((o) => {
    if (o.isInstancedMesh || (o.name && o.name.startsWith("brazier_glow_"))) hideObj(o);
  });
  scene.traverse((o) => {
    if (o.userData?.tdSkipRoofBake) hideObj(o);
  });
  const prevOverride = scene.overrideMaterial;
  const prevRT = renderer.getRenderTarget();
  const oldClear = renderer.getClearColor(new THREE.Color());
  const oldAlpha = renderer.getClearAlpha();
  scene.overrideMaterial = mat;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(scene, cam);
  scene.overrideMaterial = prevOverride;
  // 同尺寸、Nearest，逐 texel 抄到常駐的那張
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: rt.texture } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "precision highp float; precision highp sampler2D; varying vec2 vUv; uniform sampler2D uTex; void main(){ gl_FragColor = texture2D(uTex, vUv); }",
    depthTest: false,
    depthWrite: false,
  });
  const copyScene = new THREE.Scene();
  copyScene.add(new THREE.Mesh(postGeo, copyMat));
  renderer.setRenderTarget(tdRoofRT);
  renderer.render(copyScene, postCam);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(oldClear, oldAlpha);
  for (const [o, vis] of hidden) o.visible = vis;
  mat.dispose();
  copyMat.dispose();
  rt.dispose();
  TD_LIGHT.uTdRoofTex.value = tdRoofRT.texture;
  TD_LIGHT.uTdRoofOn.value = 1.0;
  const bakeMs = Number((performance.now() - t0).toFixed(2));
  window.__td.roofBakeMs = bakeMs;
  window.__td.bakeRoof = bakeRoofMap;
  ctx.lastSceneRenderInfo.roofBakeMs = bakeMs;
  window.__td.renderInfo = ctx.lastSceneRenderInfo;
}

// 16 盞解析式炭盆光池清單（轉移門廣場、外殼棧道、破雲外甲板、主城其他炭盆）
let tdEmberSources = null;
function buildEmberPoolSources() {
  // 各區的炭盆清單搬到區域檔（helios-outpost、gearwork、ember-hall），這裡依原本順序串接
  tdEmberSources = [...ctx.emberLists.town, ...ctx.emberLists.deck].map((e) => ({ ...e }));
  const braziers = ctx.runtime.zones?.walkway?.braziers || [];
  for (const bz of braziers) {
    tdEmberSources.push({ x: bz.x, y: (Number(bz.z) || 6.0) + 1.4, z: -bz.y, w: 60.0 });
  }
  for (const e of ctx.emberLists.spill) tdEmberSources.push({ ...e });
  window.__tdTune.ember = tdEmberSources;
  // 在破雲外甲板放置兩座可見炭盆幾何（A06，地板 y = 68.0 m）
  const deckBrazierBowls = window.__td._deckBrazierBowls || (window.__td._deckBrazierBowls = []);
  deckBrazierBowls.length = 0;
  const deckIron = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.78, metalness: 0.65 });
  tdAttachLight(deckIron);
  const deckCoal = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.48, 0.14).multiplyScalar(4.0) });
  for (const bx of [-12.0, 12.0]) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 0.85, 10), deckIron);
    bowl.position.set(bx, 68.42, -670.0);
    bowl.receiveShadow = true;
    bowl.visible = !window.__td?.propStats?.loadedSlugs;
    scene.add(bowl);
    deckBrazierBowls.push(bowl);
    const coal = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), deckCoal);
    coal.scale.set(1, 0.45, 1);
    coal.position.set(bx, 69.02, -670.0);
    scene.add(coal);
  }
}

// 畫面外和遠處的炭盆不送進 shader。光球半徑 14 m（shader 的 d2 > 196 就不算），所以畫面外剔除不改畫面；
// 只有超過 EMBER_FAR 的光池會消失（爐身的自發光還在）。轉頭就要換，所以每幀算，清單和暫存物件重用
const EMBER_REACH = 14, EMBER_FAR = 250;
const emberFrustum = new THREE.Frustum(), emberViewProj = new THREE.Matrix4();
const emberSphere = new THREE.Sphere(new THREE.Vector3(), EMBER_REACH);
const emberPicked = [];
const byEmberDist = (a, b) => a.tdD2 - b.tdD2;
function updateEmberPoolsLite() {
  camera.updateMatrixWorld();
  emberViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  emberFrustum.setFromProjectionMatrix(emberViewProj);
  emberPicked.length = 0;
  const far2 = (EMBER_FAR + EMBER_REACH) ** 2;
  for (const p of tdEmberSources) {
    if (p.night && state.isDayMode) continue;
    emberSphere.center.set(p.x, p.y, p.z);
    p.tdD2 = camera.position.distanceToSquared(emberSphere.center);
    if (p.tdD2 > far2 || !emberFrustum.intersectsSphere(emberSphere)) continue;
    emberPicked.push(p);
  }
  emberPicked.sort(byEmberDist);
  const n = Math.min(16, emberPicked.length);
  const min = TD_LIGHT.uTdEmberMin.value.setScalar(1e9), max = TD_LIGHT.uTdEmberMax.value.setScalar(-1e9);
  const arr = TD_LIGHT.uTdEmbers.value;
  for (let i = 0; i < 16; i++) {
    if (i >= n) { arr[i].set(0, 0, 0, 0); continue; }
    const p = emberPicked[i];
    arr[i].set(p.x, p.y, p.z, p.outsideOnly ? -p.w : p.w);
    min.x = Math.min(min.x, p.x - EMBER_REACH); max.x = Math.max(max.x, p.x + EMBER_REACH);
    min.y = Math.min(min.y, p.y - EMBER_REACH); max.y = Math.max(max.y, p.y + EMBER_REACH);
    min.z = Math.min(min.z, p.z - EMBER_REACH); max.z = Math.max(max.z, p.z + EMBER_REACH);
  }
  TD_LIGHT.uTdEmberN.value = n;
}

function updateEmberPools(w) {
  if (!tdEmberSources) buildEmberPoolSources();
  const tNow = ctx.cloudUniforms.uTime.value;
  TD_LIGHT.uTdEmberFlicker.value = 0.92 + 0.08 * Math.sin(tNow * (7.0 + w.speed * 0.2));
  if (TD_LIGHT_LITE) return updateEmberPoolsLite();
  if ((state.tdEmberFrame++ % 30) !== 0) return;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  const sorted = tdEmberSources
    .map((s) => ({ s, d2: (s.x - cx) ** 2 + (s.y - cy) ** 2 + (s.z - cz) ** 2 }))
    .sort((a, b) => a.d2 - b.d2);
  const arr = TD_LIGHT.uTdEmbers.value;
  for (let i = 0; i < 16; i++) {
    if (i < sorted.length) {
      const p = sorted[i].s;
      arr[i].set(p.x, p.y, p.z, (p.night && state.isDayMode) ? 0.0 : (p.outsideOnly ? -p.w : p.w));
    } else {
      arr[i].set(0, 0, 0, 0);
    }
  }
}

function syncLampNightVisuals(nightFactor) {
  if (window.__td?._procLampHeadMat) {
    window.__td._procLampHeadMat.color.setRGB(1.0, 0.70, 0.42).multiplyScalar(0.15 + 4.85 * nightFactor);
  }
  if (window.__td?._glbLampEmissiveMats) {
    for (const mat of window.__td._glbLampEmissiveMats) {
      if (mat.isMeshBasicMaterial) {
        mat.color.setRGB(1.0, 0.70, 0.42).multiplyScalar(0.15 + 4.85 * nightFactor);
      } else {
        mat.emissiveIntensity = 5.0 * nightFactor;
      }
    }
  }
  if (window.__td?._haloMat) {
    window.__td._haloMat.uniforms.uNight.value = nightFactor;
  }
}

// 霧濃度和飽和度＝日夜基準值 × 天氣倍率（晴天倍率是 1）
function applyWeatherMood() {
  const dw = state.dayW, w = ctx.weather;
  ctx.compositeMat.uniforms.uHazeSigma.value = dayMix(1.0 / 2600.0, 1.0 / 1400.0, dw) * (w?.fogMul ?? 1);
  if (moodUniforms.uSat) moodUniforms.uSat.value = dayMix(0.85, 0.78, dw) * (w?.satMul ?? 1);
}

// 色溫偏移（ctx.weather.kelvinShift，正值＝偏冷）。回傳保持亮度的線性 RGB 乘數；偏移 0 時回傳 null，晴天不碰任何顏色
function kelvinLinearRGB(kelvin) {
  const t = kelvin / 100;
  const c = (v) => Math.pow(Math.min(255, Math.max(0, v)) / 255, 2.2);
  return [
    c(t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592)),
    c(t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492)),
    c(t >= 66 ? 255 : (t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307)),
  ];
}
function weatherTint(baseKelvin) {
  const shift = ctx.weather?.kelvinShift || 0;
  if (!shift) return null;
  const a = kelvinLinearRGB(baseKelvin), b = kelvinLinearRGB(baseKelvin + shift);
  const r = a.map((v, i) => b[i] / Math.max(v, 1e-4));
  const y = 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2];
  return r.map((v) => v / y);
}

// 日夜轉換連續化。曝光、霧、環境光、飽和度、半球光地面色、玻璃天空色，依太陽仰角在 F2C_EL_DAY～F2C_EL_NIGHT 之間內插（曝光用對數內插，其餘線性）；
// 端點（≥ F2C_EL_DAY 和 ≤ F2C_EL_NIGHT）的數字跟以前的二選一完全一樣。二值的 state.isDayMode（−4°／−2° 遲滯）只留給路燈開關、按鈕狀態、光柱和神光開關。
// 區間 +2°～−16°：起點留在 +2°，鎖定時刻最低的白天 DUSK（+5.94°）才在區間外；終點 −16°，NIGHT（−32.4°）也在區間外，畫面不變。
// 曝光是倍率，用對數內插（每度 ×1.043）；其他欄位線性內插。
const F2C_EL_DAY = 2, F2C_EL_NIGHT = -16;
function dayWeight(elDeg) {
  if (elDeg >= F2C_EL_DAY) return 1;
  if (elDeg <= F2C_EL_NIGHT) return 0;
  return (elDeg - F2C_EL_NIGHT) / (F2C_EL_DAY - F2C_EL_NIGHT);
}
state.dayW = 1;
function dayMix(night, day, w = state.dayW) { return w >= 1 ? day : w <= 0 ? night : night + (day - night) * w; }
const _gcDay = new THREE.Color(0x2a2c30), _gcNight = new THREE.Color(0x101418), _gcTmp = new THREE.Color();
function applyDayNightLook() {
  const w = state.dayW;
  applyWeatherMood();
  scene.environmentIntensity = dayMix(0.42, 0.40, w);
  renderer.toneMappingExposure = w >= 1 ? 0.82 : w <= 0 ? 1.75 : 0.82 * Math.pow(1.75 / 0.82, 1 - w);
  if (w >= 1) hemiLight.groundColor.setHex(0x2a2c30);
  else if (w <= 0) hemiLight.groundColor.setHex(0x101418);
  else hemiLight.groundColor.copy(_gcTmp.copy(_gcNight).lerp(_gcDay, w));
  tdSetGlassSky(w);
}

function setDayNight(isDay, instant = false) {
  state.isDayMode = isDay;
  document.getElementById("btnDay").classList.toggle("active", isDay);
  document.getElementById("btnNight").classList.toggle("active", !isDay);
  // 天空背景、霧色、主光／半球光／雲海反射光的顏色與強度改由 f80SkyApply() 負責；這裡只留霧濃度、曝光、環境光強度（改成依 state.dayW 連續）
  applyDayNightLook();
  ctx.cloudUniforms.uIsDay.value = isDay ? 1.0 : 0.0;
  if (instant) {
    TD_LIGHT.uTdLampW.value = isDay ? 0.0 : 70.0;
    syncLampNightVisuals(isDay ? 0.0 : 1.0);
  }
  setMoodWeights(moodUniforms, { dusk: isDay ? state.duskT : 1.0, dawn: 0, warning: Number(window.__td?.post?.warning || 0) });
}

export { TD_F81_VIS_GLSL, TD_GLASS, TD_LIGHT, applyDayNightLook, applyWeatherMood, dayMix, dayWeight, bakeRoofMap, cloudBounceLight, hemiLight, setDayNight, sunLight, syncLampNightVisuals, tdAttachLight, tdF81SunVisJS, updateEmberPools, weatherTint };
