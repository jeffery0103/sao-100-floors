// 後製（品質預設、render target、bloom 鏈、合成）。從 index.html 原樣搬來。
import * as THREE from "three";
import { AINCRAD_CINEMA_GLSL } from "../cinema-chunks.js";
import { camera, ctx, moodUniforms, postCam, postGeo, renderer, state, tdSharedIsDay, tdSharedTime } from "./ctx.js?v=f1a";
import { sunLight } from "../lighting.js?v=f1a";
import { allSurfaceMats, pbrSuites } from "../materials.js?v=f1a";
import { TIER, TIER_CFG } from "../tier.js?v=f1a";

// 場景和 bloom 的 render target 用「CSS 尺寸 × 比例」，最後的 composite 放大到畫布。
// high／medium（和不分級的 tdQ／tdFreeze）跟畫布像素比一樣；?tdScale= 強制指定。開機定案，之後不改
const TIER_RT_SCALE = { low: 0.75, mobile: 1.0, minimal: 0.6 };
const TD_SCALE = Number(new URLSearchParams(location.search).get("tdScale")) || 0;
function sceneScale() {
  if (TD_SCALE > 0) return Math.min(TD_SCALE, 2);
  const canvas = renderer.getPixelRatio();
  return Math.min(canvas, (TIER_CFG && TIER_RT_SCALE[TIER.tier]) || canvas);
}
function sceneSize() {
  const s = sceneScale();
  return [Math.max(1, Math.floor(innerWidth * s)), Math.max(1, Math.floor(innerHeight * s))];
}

const cloudUniforms = {
  uTime: tdSharedTime,
  uIsDay: tdSharedIsDay,
  uCloudOffset: { value: new THREE.Vector2(0.0, 0.0) },
  uWindDir: { value: new THREE.Vector2(0.92, 0.38) },
  uSunDir: { value: sunLight.position.clone().normalize() },
  uCloudSunCol: { value: new THREE.Vector3(1.0, 0.94, 0.84) }, // 由 f80SkyApply 寫入（參考時刻＝接入前的數值）
  uCloudAmbCol: { value: new THREE.Vector3(0.42, 0.54, 0.72) },
};

// 深度貼圖的值 → 沿視線方向的距離（公尺），post 和 sky 共用。
// TD_SKY_DEPTH 以上算天空：穹頂寫 0.999999 以上、清空值是 1；幾何要到約 24 km 才會超過
const TD_DEPTH_GLSL = `float tdViewZ(float d, float n, float f) { return (n * f) / (f - d * (f - n)); }
#define TD_SKY_DEPTH 0.999999`;

const CLOUD_PRESETS = {
  off:    { resScale: 0.0,  steps: 0,  lightSteps: 0, godSamples: 0,  shaftSteps: 0,  shaftMax: 120.0 },
  low:    { resScale: 0.35, steps: 24, lightSteps: 3, godSamples: 12, shaftSteps: 0,  shaftMax: 120.0 },
  medium: { resScale: 0.50, steps: 36, lightSteps: 4, godSamples: 0,  shaftSteps: 24, shaftMax: 120.0 },
  high:   { resScale: 0.75, steps: 56, lightSteps: 5, godSamples: 0,  shaftSteps: 32, shaftMax: 160.0 },
};
const SURFACE_PRESETS = {
  off:    { anisotropy: 2, rivetsSide: 0, rivetsUp: 0, macroC: 0, driftRings: 2, streak: 0, voronoi: 0, samples: 0, rustTail: 0, flake: 0 },
  low:    { anisotropy: 2, rivetsSide: 0, rivetsUp: 0, macroC: 0, driftRings: 2, streak: 0, voronoi: 0, samples: 0, rustTail: 0, flake: 0 },
  medium: { anisotropy: 8, rivetsSide: 1, rivetsUp: 1, macroC: 1, driftRings: 6, streak: 1, voronoi: 1, samples: 0, rustTail: 1, flake: 1 },
  high:   { anisotropy: 8, rivetsSide: 1, rivetsUp: 1, macroC: 1, driftRings: 6, streak: 1, voronoi: 1, samples: 4, rustTail: 1, flake: 1 },
};
const POST_PRESETS = {
  off:    { aoTaps: 0,  bloom: 0, grade: 1, bloomMips: 0 },
  low:    { aoTaps: 0,  bloom: 1, grade: 1, bloomMips: 4 },
  medium: { aoTaps: 8,  bloom: 1, grade: 1, bloomMips: 5 },
  high:   { aoTaps: 14, bloom: 1, grade: 1, bloomMips: 5 },
};
function applySurfaceQuality(tier) {
  const sp = SURFACE_PRESETS[tier] || SURFACE_PRESETS.medium;
  const maxA = Math.min(sp.anisotropy, renderer.capabilities.getMaxAnisotropy());
  for (const s of Object.values(pbrSuites)) {
    for (const tex of [s.diff, s.nor, s.rough]) {
      if (tex && tex.anisotropy !== maxA) { tex.anisotropy = maxA; tex.needsUpdate = true; }
    }
  }
  for (const m of allSurfaceMats) {
    const u = m.userData?.tdUniforms;
    if (!u) continue;
    u.uQMacroC.value = sp.macroC;
    u.uQDriftCount.value = sp.driftRings;
    u.uQStreak.value = sp.streak;
    u.uQVoronoi.value = sp.voronoi;
    u.uQRivetsUp.value = sp.rivetsUp;
    u.uQRivetsSide.value = sp.rivetsSide;
    if (u.uQRustTail) u.uQRustTail.value = sp.rustTail;
    if (u.uQFlake) u.uQFlake.value = sp.flake;
  }
  const railCast = (tier === "medium" || tier === "high");
  for (const m of state.tdPostMeshes || []) m.castShadow = railCast; // 欄杆柱、扶手各兩批（懸橋、棧道）
  for (const m of state.tdTopRailMeshes || []) m.castShadow = railCast;
  window.__td.anisotropy = maxA;
  window.__td.surfaceQuality = tier;
}
state.cloudQuality = "medium";
state.cloudFrame = 0;
state.cloudAutoDowngraded = false;

function createSceneRT(samples) {
  const [w, h] = sceneSize();
  const rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
    samples,
});
  rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  rt.depthTexture.format = THREE.DepthFormat;
  return rt;
}
let sceneRT = createSceneRT(0);

state.cloudRT = new THREE.WebGLRenderTarget(320, 180, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType});
state.cloudPrevRT = new THREE.WebGLRenderTarget(320, 180, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType});
const SHAFT_RT_OPTS = { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, type: THREE.HalfFloatType, depthBuffer: false };
state.shaftRT = new THREE.WebGLRenderTarget(320, 180, SHAFT_RT_OPTS);
state.shaftPrevRT = new THREE.WebGLRenderTarget(320, 180, SHAFT_RT_OPTS);
const _prevViewProj = new THREE.Matrix4();
state._hasPrevViewProj = false;
const BLOOM_RT_OPTS = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, type: THREE.HalfFloatType, depthBuffer: false };
const bloomDownRTs = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(320, 180, BLOOM_RT_OPTS));
const bloomUpRTs = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(320, 180, BLOOM_RT_OPTS));
const BLOOM_MIP_WEIGHTS = [1.0, 0.85, 0.70, 0.55, 0.45];

function syncSceneRTQuality() {
  const wantSamples = (state.cloudQuality === "high") ? 4 : 0;
  if (sceneRT.samples !== wantSamples) {
    if (sceneRT.depthTexture) sceneRT.depthTexture.dispose();
    sceneRT.dispose();
    sceneRT = createSceneRT(wantSamples);
    ctx.cloudRayMat.uniforms.uDepthTex.value = sceneRT.depthTexture;
    ctx.shaftMat.uniforms.uDepthTex.value = sceneRT.depthTexture;
    compositeMat.uniforms.uSceneTex.value = sceneRT.texture;
    compositeMat.uniforms.uDepthTex.value = sceneRT.depthTexture;
    window.__td.sceneSamples = sceneRT.samples;
  }
}

// low／mobile 檔位（開機定案）雲海 RT 有上限，而且隔幀才畫一次雲（沿用 cloudPrevRT 的時間混合）。
// 不分級的 tdQ／tdFreeze（TIER_CFG 是 null）和 high／medium 完全不變
const LOW_CLOUD_TIER = Boolean(TIER_CFG) && (TIER.tier === "low" || TIER.tier === "mobile");
const CLOUD_RT_CAP = [480, 270];
let cloudPassTick = 0;
function cloudPassDue() {
  if (!LOW_CLOUD_TIER) return true;
  return (cloudPassTick++ & 1) === 0;
}

function resizeCloudTargets() {
  const [w, h] = sceneSize();
  window.__td.sceneSize = [w, h];
  sceneRT.setSize(w, h);
  for (let i = 0; i < bloomDownRTs.length; i++) {
    const bw = Math.max(1, Math.ceil(w / (1 << (i + 1))));
    const bh = Math.max(1, Math.ceil(h / (1 << (i + 1))));
    bloomDownRTs[i].setSize(bw, bh);
    if (i < bloomUpRTs.length) bloomUpRTs[i].setSize(bw, bh);
  }
  compositeMat.uniforms.uTexel.value.set(1.0 / w, 1.0 / h);
  compositeMat.uniforms.uStretch.value.set(2.0 / camera.projectionMatrix.elements[0], 2.0 / camera.projectionMatrix.elements[5]);
  const preset = CLOUD_PRESETS[state.cloudQuality] || CLOUD_PRESETS.medium;
  const sc = Math.max(0.25, preset.resScale || 0.5);
  let cw = Math.max(160, Math.floor(innerWidth * sc));
  let ch = Math.max(90, Math.floor(innerHeight * sc));
  if (LOW_CLOUD_TIER) { // 低檔位的雲海和光柱 RT 長寬比不變，最大 480×270
    const k = Math.min(1, CLOUD_RT_CAP[0] / cw, CLOUD_RT_CAP[1] / ch);
    cw = Math.max(160, Math.floor(cw * k));
    ch = Math.max(90, Math.floor(ch * k));
  }
  cloudPassTick = 0; // RT 改了大小內容就清掉了，下一幀一定要畫
  state.cloudRT.setSize(cw, ch);
  state.cloudPrevRT.setSize(cw, ch);
  state.shaftRT.setSize(cw, ch);
  state.shaftPrevRT.setSize(cw, ch);
  if (typeof ctx.shaftMat !== "undefined") ctx.shaftMat.uniforms.uShaftTexel.value.set(1.0 / cw, 1.0 / ch);
  if (typeof compositeMat !== "undefined") compositeMat.uniforms.uShaftTexel.value.set(1.0 / cw, 1.0 / ch);
}

const bloomVertShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const bloomDownKarisMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uSrcTex: { value: sceneRT.texture },
    uTexel: { value: new THREE.Vector2(1 / innerWidth, 1 / innerHeight) },
    uBloomLo: { value: 0.9 },
    uBloomHi: { value: 2.4 },
    uBloomClamp: { value: 8.0 },
  },
  vertexShader: bloomVertShader,
  fragmentShader: `#define THRESHOLD\n#define KARIS\n${AINCRAD_CINEMA_GLSL.bloomDown13}`,
});
const bloomDownMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uSrcTex: { value: bloomDownRTs[0].texture },
    uTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) },
    uBloomLo: { value: 0.9 },
    uBloomHi: { value: 2.4 },
    uBloomClamp: { value: 8.0 },
  },
  vertexShader: bloomVertShader,
  fragmentShader: AINCRAD_CINEMA_GLSL.bloomDown13,
});
const bloomUpMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uSrcTex: { value: bloomDownRTs[4].texture },
    uBaseTex: { value: bloomDownRTs[3].texture },
    uTexel: { value: new THREE.Vector2(1 / 50, 1 / 29) },
    uSrcWeight: { value: 0.45 },
    uBaseWeight: { value: 0.55 },
  },
  vertexShader: bloomVertShader,
  fragmentShader: AINCRAD_CINEMA_GLSL.bloomUpTent,
});
const bloomQuadMesh = new THREE.Mesh(postGeo, bloomDownKarisMat);
const bloomQuadScene = new THREE.Scene();
bloomQuadScene.add(bloomQuadMesh);

function renderBloomChain(mipCount) {
  const mips = Math.max(2, Math.min(5, mipCount || 5));
  bloomDownKarisMat.uniforms.uSrcTex.value = sceneRT.texture;
  bloomDownKarisMat.uniforms.uTexel.value.set(1.0 / sceneRT.width, 1.0 / sceneRT.height);
  bloomQuadMesh.material = bloomDownKarisMat;
  renderer.setRenderTarget(bloomDownRTs[0]);
  renderer.render(bloomQuadScene, postCam);

  bloomQuadMesh.material = bloomDownMat;
  for (let i = 1; i < mips; i++) {
    const src = bloomDownRTs[i - 1];
    bloomDownMat.uniforms.uSrcTex.value = src.texture;
    bloomDownMat.uniforms.uTexel.value.set(1.0 / src.width, 1.0 / src.height);
    renderer.setRenderTarget(bloomDownRTs[i]);
    renderer.render(bloomQuadScene, postCam);
  }

  bloomQuadMesh.material = bloomUpMat;
  for (let i = mips - 2; i >= 0; i--) {
    const isFirstUp = (i === mips - 2);
    const src = isFirstUp ? bloomDownRTs[i + 1] : bloomUpRTs[i + 1];
    bloomUpMat.uniforms.uSrcTex.value = src.texture;
    bloomUpMat.uniforms.uBaseTex.value = bloomDownRTs[i].texture;
    bloomUpMat.uniforms.uTexel.value.set(1.0 / src.width, 1.0 / src.height);
    bloomUpMat.uniforms.uSrcWeight.value = isFirstUp ? BLOOM_MIP_WEIGHTS[i + 1] : 1.0;
    bloomUpMat.uniforms.uBaseWeight.value = BLOOM_MIP_WEIGHTS[i];
    renderer.setRenderTarget(bloomUpRTs[i]);
    renderer.render(bloomQuadScene, postCam);
  }
}

const compositeMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uSceneTex: { value: sceneRT.texture },
    uCloudTex: { value: state.cloudRT.texture },
    uShaftTex: { value: state.shaftRT.texture },
    uShaftTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) },
    uShaftOn: { value: 1.0 },
    uDepthTex: { value: sceneRT.depthTexture },
    uBloomTex: { value: bloomUpRTs[0].texture },
    uBloomGain: { value: 0.25 },
    uNear: { value: camera.near },
    uFar: { value: camera.far },
    uStretch: { value: new THREE.Vector2(1.0, 1.0) },
    uTexel: { value: new THREE.Vector2(1 / innerWidth, 1 / innerHeight) },
    uAoTaps: { value: POST_PRESETS.medium.aoTaps },
    uAoOn: { value: 1.0 },
    uBloomOn: { value: 1.0 },
    uGradeOn: { value: 1.0 },
    uCloudOn: { value: 1.0 },
    uSunUV: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVisible: { value: 0.0 },
    uIsDay: cloudUniforms.uIsDay,
    uGodRaySamples: { value: CLOUD_PRESETS.medium.godSamples },
    uGodRayStrength: { value: 0.42 },
    uFrame: { value: 0.0 },
    uInvView: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() },
    uSunDir: cloudUniforms.uSunDir,
    uHazeCol: { value: new THREE.Vector3(0.36 * 0.72, 0.41 * 0.72, 0.48 * 0.72) },
    uHazeSunCol: { value: new THREE.Vector3(1.0 * 0.60, 0.86 * 0.60, 0.66 * 0.60) },
    uHazeSigma: { value: 1.0 / 1400.0 },
    uSkyMul: { value: 1.0 }, // 天氣的天空亮度倍率，只乘天空像素
    uHazeH: { value: 180.0 },
    uHazeY0: { value: 0.0 },
    uGroundSigma: { value: 1.0 / 9000.0 },
    ...moodUniforms,
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;

    uniform sampler2D uSceneTex;
    uniform sampler2D uCloudTex;
    uniform sampler2D uShaftTex;
    uniform sampler2D uDepthTex;
    uniform sampler2D uBloomTex;
    uniform vec2 uShaftTexel;
    uniform float uShaftOn;
    uniform float uNear, uFar;
    uniform vec2 uStretch, uTexel;
    uniform int uAoTaps;
    uniform float uAoOn, uBloomOn, uGradeOn, uCloudOn, uBloomGain;
    uniform vec2 uSunUV;
    uniform float uSunVisible;
    uniform float uIsDay;
    uniform int uGodRaySamples;
    uniform float uGodRayStrength, uFrame;
    uniform mat4 uInvView;
    uniform vec3 uCamPos, uSunDir, uHazeCol, uHazeSunCol;
    uniform float uHazeSigma, uHazeH, uHazeY0, uGroundSigma, uSkyMul;
    uniform float uDusk, uDawn, uWarning, uSCurve, uSat, uVignette;

    ${TD_DEPTH_GLSL}
    #define AINCRAD_LINEAR_Z(uv) tdViewZ(texture2D(uDepthTex, uv).r, uNear, uFar)
    ${AINCRAD_CINEMA_GLSL.contactAO}
    ${AINCRAD_CINEMA_GLSL.grade}
    float tdIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

    void main() {
      vec3 sc = texture2D(uSceneTex, vUv).rgb;
      if (uAoOn > 0.5 && uAoTaps > 0) {
        float ao = aincradContactAO(vUv, uAoTaps, 88.0, 0.55);
        vec3 aoTint = mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.82, 0.84), uWarning);
        sc *= mix(aoTint, vec3(1.0), ao) * ao;
      }
      // 空氣透視與解析高度霧（在 AO 之後、雲合成之前，天空不加霧）
      float dHaze = texture2D(uDepthTex, vUv).r;
      if (dHaze < TD_SKY_DEPTH) {
        vec3 eyeP = aincradEyePos(vUv);
        vec3 wp = (uInvView * vec4(eyeP, 1.0)).xyz;
        float dist = length(eyeP);
        float hy0 = uCamPos.y - uHazeY0, hy1 = wp.y - uHazeY0;
        float k = 1.0 / uHazeH;
        float dy = hy1 - hy0;
        float od = uHazeSigma * dist * exp(-k * hy0) * ((abs(dy) > 0.01) ? (1.0 - exp(-k * dy)) / (k * dy) : 1.0);
        od += uGroundSigma * dist * exp(-max(min(hy0, hy1), 0.0) / 6.0);
        float T = exp(-od);
        float mu = max(dot(normalize(wp - uCamPos), uSunDir), 0.0);
        vec3 inscat = mix(uHazeCol, uHazeSunCol, pow(mu, 8.0) * 0.6);
        sc = sc * T + inscat * (1.0 - T);
      } else {
        sc *= uSkyMul; // 天空像素（深度＝far）；地面、建物和雲海（後面才合成）不動
      }
      if (uBloomOn > 0.5) {
        vec3 bloom = texture2D(uBloomTex, vUv).rgb * uBloomGain;
        sc += bloom * (0.10 + 0.22 * uDusk) * max(vec3(0.0), 1.0 - sc * 0.81);
      }

      vec3 col = sc;
      if (uCloudOn > 0.5) {
        vec4 cl = texture2D(uCloudTex, vUv);
        col = sc * (1.0 - cl.a) + cl.rgb;
        if (uShaftOn > 0.5) {
          // 4-tap 深度感知雙邊放大
          float zFull = (dHaze < TD_SKY_DEPTH) ? tdViewZ(dHaze, uNear, uFar) : 6000.0;
          vec2 tc = vUv / uShaftTexel - 0.5;
          vec2 f = fract(tc);
          vec2 baseUv = (floor(tc) + 0.5) * uShaftTexel;
          float sSum = 0.0, wSum = 0.0;
          for (int j = 0; j < 2; j++) {
            for (int i = 0; i < 2; i++) {
              vec2 uvTap = baseUv + vec2(float(i), float(j)) * uShaftTexel;
              float bw = (i == 0 ? (1.0 - f.x) : f.x) * (j == 0 ? (1.0 - f.y) : f.y);
              float dHalf = texture2D(uDepthTex, uvTap).r;
              float zHalf = (dHalf < TD_SKY_DEPTH) ? tdViewZ(dHalf, uNear, uFar) : 6000.0;
              float dw = exp(-abs(zFull - zHalf) / max(0.01, 0.05 * zFull));
              float w = bw * dw;
              sSum += texture2D(uShaftTex, uvTap).r * w;
              wSum += w;
            }
          }
          float shaftVal = (wSum > 1e-5) ? (sSum / wSum) : texture2D(uShaftTex, vUv).r;
          col += vec3(1.0, 0.94, 0.84) * shaftVal;
        }
        if (uIsDay > 0.5 && uSunVisible > 0.0 && uGodRaySamples > 0) {
          vec2 delta = (uSunUV - vUv) / float(uGodRaySamples);
          vec2 uv = vUv + delta * fract(tdIgn(gl_FragCoord.xy) + fract(uFrame * 0.61803398875));
          float illum = 0.0;
          float decay = 1.0;
          float weightSum = 0.0;
          for (int i = 0; i < 16; i++) {
            if (i >= uGodRaySamples) break;
            uv += delta;
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
            float d = texture2D(uDepthTex, uv).r;
            float skyOpen = smoothstep(0.999998, TD_SKY_DEPTH, d); // 只算天空
            float cloudGap = 1.0 - texture2D(uCloudTex, uv).a * 0.78;
            illum += skyOpen * cloudGap * decay;
            weightSum += decay;
            decay *= 0.92;
          }
          float sunDist = length(vUv - uSunUV);
          float radialMask = smoothstep(0.95, 0.05, sunDist);
          col += vec3(1.0, 0.90, 0.72) * (illum / max(weightSum, 1e-5)) * uGodRayStrength * radialMask * uSunVisible;
        }
      }

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if (uGradeOn > 0.5) {
        gl_FragColor.rgb = aincradGrade(gl_FragColor.rgb, vUv);
      }
      // 三角分布 dither，±1/255（兩個錯開的 interleaved gradient noise 相加）
      float dn = tdIgn(gl_FragCoord.xy) + tdIgn(gl_FragCoord.xy + vec2(47.0, 17.0)) - 1.0;
      gl_FragColor.rgb = clamp(gl_FragColor.rgb + dn / 255.0, 0.0, 1.0);
    }
  `,
});

const compositeScene = new THREE.Scene();
compositeScene.add(new THREE.Mesh(postGeo, compositeMat));

export { CLOUD_PRESETS, POST_PRESETS, TD_DEPTH_GLSL, _prevViewProj, applySurfaceQuality, cloudUniforms, compositeMat, cloudPassDue, compositeScene, renderBloomChain, resizeCloudTargets, sceneRT, syncSceneRTQuality };
