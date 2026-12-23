// 開機、載 YAML 和 GLB、繪製迴圈、模式切換。原本是 index.html 裡的 <script type="module">。
import * as THREE from "three";
import { followWalkRoute } from "./walk-test.js?v=f1a";
import { collectWalkProbes, repairedPassages, runWalkProbe } from "./walk-probes.js?v=f1a";
import { scaleAudit } from "./scale-audit.js?v=f1a";
import { debugLines } from "./zones/collision-shapes.js?v=f1a";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as jsyaml from "js-yaml";
import { AINCRAD_CINEMA_GLSL, createAincradMoodUniforms, setMoodWeights } from "./cinema-chunks.js";
import { launchLinkStartLogin } from "../../shared/link-start-login.js";
import { createPropLoader } from "./prop-loader.js";
import { AincradClock, jstToMs, starInfo, getStarCatalog } from "../../shared/sky/sky-core.js";
import { AincradSky, loadStarData, loadPreset } from "../../shared/sky/sky-render.js";
import { TD_FREEZE, TD_FREEZE_T, camera, ctx, moodUniforms, postCam, postGeo, renderer, scene, state, tdSharedIsDay, tdSharedTime } from "./core/ctx.js?v=f1a";
import { TD_F81_VIS_GLSL, TD_GLASS, TD_LIGHT, bakeRoofMap, cloudBounceLight, hemiLight, setDayNight, sunLight, syncLampNightVisuals, tdAttachLight, tdF81SunVisJS, updateEmberPools } from "./lighting.js?v=f1a";
import { TD_MATS, allSurfaceMats, makeSurfaceMat, pbrMats, pbrSuites, tdCheckInstancedSurfaces, tdFoldSurfaces, tdPropLoader } from "./materials.js?v=f1a";
import { CLOUD_PRESETS, POST_PRESETS, _prevViewProj, applySurfaceQuality, cloudUniforms, cloudPassDue, compositeMat, compositeScene, renderBloomChain, resizeCloudTargets, sceneRT, syncSceneRTQuality } from "./core/post.js?v=f1a";
import { F80_SKY_Q, F80_SKY_REF, F80_SKY_T, cloudQuadScene, cloudRayMat, f80Clock, f80Sky, f80SkyApply, f80SkyLock, f80SkyRatios, shaftMat, shaftQuadScene, startCloudNoise, sunElevationDeg } from "./sky.js?v=f1a";
import { TD_OFF, TIER, TIER_CFG } from "./tier.js?v=f1a";
import { applyEx, ex, hudBuffs, hudFps, hudHypo, hudPerf, hudPos, hudRate, hudRender, hudTimer, hudWeather, hudWindCycle, hudZone, hypoBar, interactPrompt, labelGroup, rebuildDistrictLabels, showToast, toggleBroth, togglePotion } from "./hud.js?v=f1a";
import { audioCtx, audioNodes, setSoundscape, triggerMetallicClang, updateAcousticState } from "./audio.js?v=f1a";
import { _tdGl, _tdGpuExt, _tdGpuPendingQueries, _tdGpuRendererName, pollGpuTimerQueries, tryApplyTdUrlParams } from "./shots.js?v=f1a";
import { PLAYER, addCollider, buildGroundGrid, clearColliders, groundFromGrid, groundGrid, resolveHorizontal, solidAt, walkColliders, world } from "./collision.js?v=f1a";
import { F80_FX_SKY, F80_FX_SKY_GLSL, TD_HALL_NPCS, buildMotionActors, f80FxSkyUpdate, updateMotion } from "./actors.js?v=f1a";
import { HALL, TD_HALL_COUNTER, TD_HALL_PLAN, buildEmberHall, tdHallBlend, tdHallInside, tdHallPlaceOk } from "./zones/helios-outpost/ember-hall.js?v=f1a";
import { TOWN_RED_OFF_COLOR, TOWN_RED_ON_COLOR, buildTownProps, heliosDomeGroup, townAwningMat, townFlagSpecs, townLampHeadTargets, townPropsGroup, townSilhouetteGroup, townWarnLightsMesh, townWarnRedIndices } from "./zones/helios-outpost.js?v=f1a";
import { updateGroundDetailLOD } from "./zones/main-slab.js?v=f1a";
import { EMBER_LISTS, collectColliders, collectRoutes, collectWalkables, detectSubZone, zoneProbe } from "./zones/registry.js?v=f1a";
import { albedoAudit, budget, matAudit, uploadAllTextures } from "./budget.js?v=f1a";
import { FIELD_FALLBACK } from "./zones/fields.js?v=f1a";
import { createQuickTwins } from "./core/quickmat.js?v=f1b";
import { compilePrograms, createLoadScreen, loadRequiredModel, requireWorldGeometry, StartupError, withDeadline } from "./core/startup.js";
// lighting.js 要用、但在這裡才建立的物件，用 getter 掛到 ctx（呼叫時才讀，跟原本同一個 TDZ 行為）
Object.defineProperties(ctx, {
  emberLists: { get: () => EMBER_LISTS },
  compositeMat: { get: () => compositeMat },
  cloudUniforms: { get: () => cloudUniforms },
  f81Node: { get: () => f81Node },
  windLines: { get: () => windLines },
  labelGroup: { get: () => labelGroup },
  root: { get: () => root },
  f80Sky: { get: () => f80Sky },
  lastSceneRenderInfo: { get: () => lastSceneRenderInfo },
  runtime: { get: () => runtime },
  cloudRayMat: { get: () => cloudRayMat },
  shaftMat: { get: () => shaftMat },
  EYE_H: { get: () => EYE_H },
  PLAYER: { value: PLAYER }, // 膠囊半徑 0.30、高 1.72、眼高 1.58、台階 0.35、坡度 35°
  _heroInputDone: { get: () => _heroInputDone },
  brazierLights: { get: () => brazierLights },
  controls: { get: () => controls },
  glowNodes: { get: () => glowNodes },
  mode: { get: () => mode },
  outerBrazierCenters: { get: () => outerBrazierCenters },
  player: { get: () => player },
  setMode: { get: () => setMode },
  spawnPoints: { get: () => spawnPoints },
  stopHeroBreathing: { get: () => stopHeroBreathing },
  tdHallBlend: { get: () => tdHallBlend },
  teleportWalk: { get: () => teleportWalk },
  windClock: { get: () => windClock },
  HALL: { get: () => HALL },
  townAwningMat: { get: () => townAwningMat },
  townFlagSpecs: { get: () => townFlagSpecs },
  townLampHeadTargets: { get: () => townLampHeadTargets },
});

// LINK START 進場流程（帶自動化參數時跳過）
const _tdIntroQs = new URLSearchParams(location.search);
const skipIntro = _tdIntroQs.has("tdShot") || _tdIntroQs.has("tdDebug") || _tdIntroQs.has("tdQ") || _tdIntroQs.get("linkstart") === "0";
const _tdGateDisabledByUrl = _tdIntroQs.has("tdShot") || _tdIntroQs.has("tdDebug") || _tdIntroQs.has("tdQ") || _tdIntroQs.has("tdPerf");
const _tdShowPerfHud = _tdIntroQs.has("tdPerf") && _tdIntroQs.get("tdPerf") !== "0";
let _tdManualQualityChosen = false;
const introDone = skipIntro
  ? Promise.resolve({ playerId: null, skipped: true })
  : launchLinkStartLogin({ floorNumber: 80, floorTitle: "雲層穿破點", allowCustomId: true, muted: false });

const startup = createLoadScreen(document, () => location.reload());
let finishStartupFailure;
const startupFailure = new Promise((resolve) => { finishStartupFailure = resolve; });
Object.defineProperty(window.__td, "loadStatus", { get: () => startup.status });

function failLoad(error) {
  if (!startup.fail(error)) return false;
  state.worldReadyToDraw = false;
  renderer.setAnimationLoop(null);
  finishStartupFailure(false);
  performance.mark("f11:loadError", { detail: {
    tier: TIER.tier, stage: error?.stage ?? "graphics", status: error?.status ?? "exception",
  } });
  console.error("第 80 層載入失敗", error);
  return false;
}
scene.background = null; // 天空盒（AincradSky）整個蓋滿，包括地平線以下
scene.fog = null; // 改由 compositeMat 以深度重建世界座標計算解析高度霧

// 共用 CC0 HDRI 環境反射（僅作 IBL 反射，天空背景維持平流層深色）
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
// 有沒有環境圖是 program 的參數。先放一張同格式（CubeUV、256）的深色佔位，HDR 到了只換貼圖、不重編
const envPlaceholderScene = new THREE.Scene();
envPlaceholderScene.background = new THREE.Color(0x0b0f16);
const envPlaceholder = pmrem.fromScene(envPlaceholderScene, 0, 0.1, 100);
scene.environment = envPlaceholder.texture;
scene.environmentIntensity = state.isDayMode ? 0.40 : 0.26;
let _resolveHdr = null;
const hdrReady = new Promise((r) => { _resolveHdr = r; });
new RGBELoader().load("../floor-001/textures/pbr/aincrad_sky_1k.hdr", (hdr) => {
  const envRT = pmrem.fromEquirectangular(hdr);
  scene.environment = envRT.texture;
  scene.environmentIntensity = state.isDayMode ? 0.40 : 0.26;
  envPlaceholder.dispose();
  hdr.dispose();
  pmrem.dispose();
  _resolveHdr();
}, undefined, (err) => { console.warn("HDR 載入失敗，保留佔位環境圖", err); _resolveHdr(); });
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 20, -40);
// 偵錯與驗收用
window.__td.sky = { clock: f80Clock, sky: f80Sky, lock: f80SkyLock, T: F80_SKY_T };
// 驗收入口（除錯用）：f81VisTest（日照遮擋單元測試）、f81EdgeElev（外緣仰角）、f81StairCheck（鋼梯與外緣鋼板）
{
  const _dir = (azDeg, elDeg) => { // 方位 0°＝北（−Z）、90°＝東（+X）
    const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180;
    return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  };
  window.__td.f81VisTest = () => {
    const cases = [
      [1, { x: 0, y: 1.85, z: 740 }, 0, 90, 0],
      [2, { x: 0, y: 1.85, z: 1218 }, 0, 50, 0],
      [3, { x: 0, y: 1.85, z: 1218 }, 0, 54, 1],
      [4, { x: 0, y: 1.85, z: 1218 }, 0, 47, 0],
      [5, { x: 0, y: 1.85, z: 1218 }, 180, 30, 1],
      [6, { x: 0, y: 1.85, z: 1040 }, 0, 83, 1],
    ];
    const rows = cases.map(([n, p, az, el, want]) => {
      const v = tdF81SunVisJS(p, _dir(az, el));
      return { "#": n, az, el, vis: +v.toFixed(3), expect: want, ok: Math.abs(v - want) < 0.5 };
    });
    console.table(rows);
    return { allOk: rows.every((r) => r.ok), rows };
  };
  window.__td.f81EdgeElev = (x, y, eyeY = 0.15 + EYE_H) => {
    if (!f81Node) return null;
    f81Node.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const o = new THREE.Vector3(x, eyeY, -y);
    for (let e = 30.0; e <= 89.0001; e += 0.05) {
      rc.set(o, _dir(0, e));
      rc.far = 4000;
      if (rc.intersectObject(f81Node, true).length === 0) return +e.toFixed(2);
    }
    return null;
  };
  window.__td.f81StairCheck = () => {
    const out = { ok: true };
    let gear = null; scene.traverse((o) => { if (o.name === "gearwork_core_and_boss_arena") gear = o; });
    const edge = f81Node && f81Node.getObjectByName("f81_edge_plate");
    if (!gear || !edge) return { ok: false, error: "gear or edge mesh missing" };
    gear.updateMatrixWorld(true);
    const pa = gear.geometry.attributes.position, v = new THREE.Vector3(), stair = [];
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(gear.matrixWorld);
      if (Math.hypot(v.x, v.z + 740) <= 12 && v.y > 200) stair.push(v.clone());
    }
    out.stairVerts = stair.length;
    out.stairTopY = stair.length ? +Math.max(...stair.map((q) => q.y)).toFixed(2) : null;
    out.stairMinR = stair.length ? +Math.min(...stair.map((q) => Math.hypot(q.x, q.z))).toFixed(1) : null;
    out.stairMaxR = stair.length ? +Math.max(...stair.map((q) => Math.hypot(q.x, q.z))).toFixed(1) : null;
    out.nearestHorizontalToEdge = stair.length ? +(1000 - out.stairMaxR).toFixed(1) : null;
    const eb = new THREE.Box3().setFromObject(edge);
    out.edgeBox = { minY: +eb.min.y.toFixed(2), maxY: +eb.max.y.toFixed(2) };
    out.f81MaxY = +new THREE.Box3().setFromObject(f81Node).max.y.toFixed(2);
    // 視線：從 F80 各處往鋼梯頂端（0, 285, −740）打 raycast，第一個交點必須在底板／桁架或 246 以下
    const target = new THREE.Vector3(0, out.stairTopY || 285, -740);
    const eyes = [];
    for (let i = 0; i < 20; i++) eyes.push(new THREE.Vector3(-300 + i * 31.6, 1.85, 700 + (i % 5) * 70)); // 主城一帶
    for (let i = 0; i < 20; i++) eyes.push(new THREE.Vector3(-30 + i * 3.1, 68 + EYE_H, -(700 + (i % 4) * 10))); // 北緣甲板
    for (let i = 0; i < 20; i++) eyes.push(new THREE.Vector3(-2.5 + (i % 5) * 1.25, 1.85, 1040 + Math.floor(i / 5) * 60 + (i === 19 ? -20 : 0))); // 懸橋
    const rc = new THREE.Raycaster();
    const targets = [f81Node, gear];
    let visible = 0; const detail = [];
    eyes.forEach((e, i) => {
      const d = target.clone().sub(e), dist = d.length();
      rc.set(e, d.normalize()); rc.far = dist + 1;
      const hits = rc.intersectObjects(targets, true);
      const first = hits[0];
      const blocked = first && (first.distance < dist - 0.5) && (first.point.y <= 246.01 || f81Node.getObjectById(first.object.id));
      if (!blocked) { visible++; detail.push({ i, eye: e.toArray().map((q) => +q.toFixed(1)), firstDist: first ? +first.distance.toFixed(1) : null, dist: +dist.toFixed(1) }); }
    });
    out.eyes = eyes.length; out.stairTopVisible = visible; if (visible) out.visibleDetail = detail.slice(0, 6);
    out.ok = (out.nearestHorizontalToEdge ?? 0) >= 250 && out.edgeBox.maxY <= 285.01 && visible === 0;
    return out;
  };
}
window.__td.skyHour = (h) => { state.f80SkyLocked = false; f80Sky.meteorRateScale = 1; f80Clock.setSpeed(1); f80Clock.setHours(h); };
window.__td.skyLines = (on) => f80Sky.showConstellations("f080", on);
// R(x) 與即時值對參考值（D28／NIGHT 時刻都應該是 1.00±0.01）
window.__td.skyCal = () => {
  const q = f80SkyRatios(), ref = F80_SKY_REF[q.mode];
  const dev = (cur, r) => Math.max(...cur.map((v, i) => Math.abs(v / Math.max(r[i], 1e-9) - 1)));
  return { mode: q.mode, RK: q.RK.map((v) => +v.toFixed(4)), RH: q.RH.map((v) => +v.toFixed(4)), RF: q.RF.map((v) => +v.toFixed(4)), maxDevK: +dev(q.K, ref.K).toFixed(4), maxDevH: +dev(q.H, ref.H).toFixed(4), maxDevF: +dev(q.F, ref.F).toFixed(4), ms: f80Clock.ms, T: Object.fromEntries(Object.entries(F80_SKY_T)) };
};
// 7 個時刻的紅玉星（HR 6134）與空白名板（HR 8781／8775／15／39）方位仰角
window.__td.skyCheck = () => {
  const cat = getStarCatalog(), out = {};
  for (const [k, ms] of Object.entries(F80_SKY_T)) {
    const r = starInfo(cat, 6134, ms);
    const pl = [8781, 8775, 15, 39].map((hr) => starInfo(cat, hr, ms));
    const v = pl.reduce((acc, i) => { const e = (i.el * Math.PI) / 180, a = (i.az * Math.PI) / 180; acc[0] += Math.cos(e) * Math.sin(a); acc[1] += Math.sin(e); acc[2] += -Math.cos(e) * Math.cos(a); return acc; }, [0, 0, 0]);
    const n = Math.hypot(...v); const el = (Math.asin(v[1] / n) * 180) / Math.PI; let az = (Math.atan2(v[0], -v[2]) * 180) / Math.PI; if (az < 0) az += 360;
    out[k] = { ruby: { az: +r.az.toFixed(2), el: +r.el.toFixed(2) }, plate: { az: +az.toFixed(1), el: +el.toFixed(1) } };
  }
  return out;
};
window.__cloudState = {
  quality: state.cloudQuality,
  steps: CLOUD_PRESETS.medium.steps,
  resScale: CLOUD_PRESETS.medium.resScale,
  windDir: [0.92, 0.38],
  cloudOffset: [0, 0],
  autoDowngraded: false,
};
window.__td.sceneSamples = sceneRT.samples;
window.__td.zoneProbe = zoneProbe; // 驗收：各區中心與邊界內外的 detectSubZone 對照表
resizeCloudTargets();

document.getElementById("selCloudQuality").onchange = (e) => {
  if (e && e.isTrusted) _tdManualQualityChosen = true;
  state.cloudQuality = e.target.value;
  state.skyQualityHeld = null; // 玩家或腳本自己選的畫質，天空跟著走
  if (state.cloudQuality !== "off") startCloudNoise();
  applySurfaceQuality(state.cloudQuality);
  syncSceneRTQuality();
  resizeCloudTargets();
  const p = CLOUD_PRESETS[state.cloudQuality] || CLOUD_PRESETS.medium;
  cloudRayMat.uniforms.uSteps.value = p.steps;
  cloudRayMat.uniforms.uLightSteps.value = p.lightSteps;
  shaftMat.uniforms.uShaftSteps.value = p.shaftSteps || 0;
  shaftMat.uniforms.uShaftMax.value = p.shaftMax || 120.0;
  compositeMat.uniforms.uGodRaySamples.value = p.godSamples;
};
// 記下誰換了天空畫質（換了會重編），揭幕後新編 program 時一起印出來
window.__td.skyQualityLog = [];
const setSkyQuality = f80Sky.setQuality.bind(f80Sky);
f80Sky.setQuality = (q) => {
  window.__td.skyQualityLog.push({ q, ms: Math.round(performance.now()), stack: String(new Error().stack).split("\n").slice(2, 5).join(" | ") });
  setSkyQuality(q);
};
// ?tdOff=post 直接把 sceneRT 貼到畫面（場景照樣畫到 sceneRT，材質的 program 不變）
const blitScene = new THREE.Scene();
if (TD_OFF.has("post")) {
  blitScene.add(new THREE.Mesh(postGeo, new THREE.ShaderMaterial({
    uniforms: { uTex: { value: null } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D uTex; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uTex, vUv);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    depthTest: false,
    depthWrite: false,
  })));
}
if (TD_OFF.has("props")) window.__td.post.props = false;
function applyTdOff() {
  if (!TD_OFF.size) return;
  if (TD_OFF.has("dome")) f80Sky.skyMesh.visible = false;
  if (TD_OFF.has("stars")) {
    for (const o of f80Sky.group.children) if (o !== f80Sky.skyMesh && o !== f80Sky.rain && o !== f80Sky.snow) o.visible = false;
  }
  if (TD_OFF.has("f81") && f81Node) f81Node.visible = false;
  if (TD_OFF.has("npc")) { const g = scene.getObjectByName("TD3i_NPCs"); if (g) g.visible = false; }
  if (TD_OFF.has("rails")) for (const b of window.__td.railBatches || []) for (const o of b.objs) o.visible = false; // 量測用
  if (TD_OFF.has("hallin")) { const h = scene.getObjectByName("TD4l_EmberHall"); if (h) for (const c of h.children) if (c.userData.tdCull === "hallInterior") c.visible = false; }
}
// 開機檔位在這裡套一次（像素比、雲海／後製／表面預設、天空畫質）
window.__td.tier = { ...TIER, settings: TIER_CFG };
if (TIER_CFG) {
  console.info("[tier]", TIER.tier, TIER.reason, TIER.gpu);
  renderer.setPixelRatio(Math.min(devicePixelRatio, TIER_CFG.pixelRatio));
  const selTier = document.getElementById("selCloudQuality");
  selTier.value = TIER_CFG.cloud;
  selTier.dispatchEvent(new Event("change"));
  state.skyQualityHeld = TIER_CFG.sky;
}
// 低檔位的不透明物件由近到遠分層（比較過幾種做法，量測後只留這一步）。
// three 排不透明物件先比 renderOrder，再比材質編號，最後才比遠近，所以原本等於照材質建立的順序畫，
// 室內時會先畫完外面的甲板、主城、第 81 層再被牆蓋掉。大廳 −30、主城和道具 −20、甲板 0、第 81 層 10。
// 半透明的不動（它們照遠近排，換順序會換混色結果）。low／mobile 才套，high／medium、minimal 和回歸不變
const LAYER_LITE = Boolean(TIER_CFG) && (TIER.tier === "low" || TIER.tier === "mobile"); // minimal（Mali-G52 手機）A01 量到慢約 7%，不套
function applyOpaqueLayers() {
  if (!LAYER_LITE) return;
  const layer = (top, order) => top?.traverse((o) => {
    if (!o.isMesh || o.renderOrder !== 0) return;
    const m = o.material;
    if (Array.isArray(m) ? m.some((x) => x.transparent) : m?.transparent) return;
    o.renderOrder = order;
  });
  layer(scene.getObjectByName("TD4l_EmberHall"), -30);
  layer(root.getObjectByName("helios_outpost"), -20);
  layer(townPropsGroup, -20);
  layer(heliosDomeGroup, -20);
  layer(f81Node, 10);
}


// 高空切風粒子線（WNW → ESE）
const WIND_COUNT = 220;
const windData = [];
const windPos = new Float32Array(WIND_COUNT * 6);
for (let i = 0; i < WIND_COUNT; i++) {
  const u1 = (((i * 1103515245 + 12345) >>> 0) % 10000) / 10000;
  const u2 = (((i * 214013 + 2531011) >>> 0) % 10000) / 10000;
  const u3 = (((i * 16807 + 7) >>> 0) % 10000) / 10000;
  windData.push({
    x: (u1 * 2 - 1) * 1150,
    y: 4 + u3 * 95,
    z: (u2 * 2 - 1) * 1200,
    len: 18 + u3 * 24,
    spd: 22 + u1 * 18,
});
}
const windGeo = new THREE.BufferGeometry();
windGeo.setAttribute("position", new THREE.BufferAttribute(windPos, 3));
const WIND_N = TIER_CFG?.caps?.wind ?? WIND_COUNT; // 各檔位的風線數
windGeo.setDrawRange(0, WIND_N * 2);
const windLineMat = new THREE.LineBasicMaterial({ color: 0xcce6ff, transparent: true, opacity: 0.34 });
windLineMat.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, F80_FX_SKY);
  shader.vertexShader = "varying vec3 vWindWp;\n" + shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\nvWindWp = (modelMatrix * vec4(transformed, 1.0)).xyz;"
  );
  shader.fragmentShader = "varying vec3 vWindWp;\n" + F80_FX_SKY_GLSL + shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `#include <opaque_fragment>
    { // 一般混合，畫面 = 天空 + a × (src − 天空)，所以 src 上限是天空 × (1 + cap / a)
      float s = normalize(vWindWp - cameraPosition).y;
      gl_FragColor.rgb *= f80FxScale(gl_FragColor.rgb, f80FxSkyLum(s) * (1.0 + uFxCap / max(gl_FragColor.a, 1e-3)), s);
    }`
  ).replace(
    "#include <clipping_planes_fragment>",
    `#include <clipping_planes_fragment>
    if (vWindWp.x >= 23.0 && vWindWp.x <= 57.0 && vWindWp.z >= 818.0 && vWindWp.z <= 862.0 && vWindWp.y < 15.0) discard;`
  );
};
const windLines = new THREE.LineSegments(windGeo, windLineMat);
windLines.onBeforeRender = f80FxSkyUpdate;
scene.add(windLines);

// 暖爐燈光由載入的 GLB brazier_glow_* 節點包圍盒中心自動建立
const brazierLights = [];
// 點光源數量是 program 的參數。GLB 裡的火盆燈開機就建好（intensity 0），GLB 到了只搬位置、設強度
const F80_BRAZIER_LIGHTS = 4;
const brazierSlots = Array.from({ length: F80_BRAZIER_LIGHTS }, () => {
  const pl = new THREE.PointLight(0xff8433, 0, 45, 1.4);
  scene.add(pl);
  return pl;
});
const glowNodes = [];
const outerBrazierCenters = [];

const root = new THREE.Group();
scene.add(root);
let f81Node = null;

const modelReady = (async () => {
  const url = new URL("./floor-080-greybox.glb", import.meta.url);
  try {
    const model = await loadRequiredModel(url, (data) => new GLTFLoader().parseAsync(data, new URL("./", url).href));
    if (startup.status !== "loading") return;
    requireWorldGeometry(model.scene);
    installWorldModel(model);
  } catch (error) {
    throw error instanceof StartupError ? error : new StartupError("model", "invalid", error);
  }
})();

function installWorldModel(g) {
  root.add(g.scene);
  root.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (o.isMesh) {
      if (o.name.startsWith("brazier_glow_")) {
        o.material = new THREE.MeshStandardMaterial({
          color: 0xff8433,
          emissive: 0xff6a1a,
          emissiveIntensity: 1.8,
          roughness: 0.4,
});
      } else {
        // 僅對主城與近處懸橋開啟 castShadow，其餘遠端節點關閉以節省陰影 Pass
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.name === "slab_and_rim") {
          o.material = pbrMats.hullSlab;
        } else if (o.name === "helios_outpost") {
          o.material = pbrMats.hullTown;
        } else if (o.name === "outer_truss_walkway") {
          o.material = pbrMats.checkerPlateWalkway;
        } else if (o.name === "connecting_routes") {
          o.material = pbrMats.checkerPlateRoute;
        } else if (o.name === "gearwork_core_and_boss_arena") {
          o.material = pbrMats.hullGearwork;
        } else if (o.name === "froststeel_cistern") {
          o.material = pbrMats.ice;
        } else if (o.name === "starvault_catwalk_and_blindspot") {
          o.material = pbrMats.gratingCatwalk;
        } else if (o.name === "central_pillars_and_f81_truss") {
          o.material = pbrMats.hullPillarsF81;
        } else if (o.name === "f079_service_shaft") {
          o.material = pbrMats.hullF079;
        } else {
          o.material = pbrMats.hullDefault;
        }
      }
      walkColliders.push(o);
    }
    if (o.name === "central_pillars_and_f81_truss") {
      f81Node = o;
      // 全景預設隱藏第 81 層頭頂鋼架，避免遮蔽整層分區
      f81Node.visible = document.getElementById("chkF81").checked;
    }
    if (o.name.startsWith("brazier_glow_")) {
      const box = new THREE.Box3().setFromObject(o);
      const center = new THREE.Vector3();
      box.getCenter(center);
      const isTown = (o.name === "brazier_glow_town");
      let pl = brazierSlots[brazierLights.length];
      if (!pl) {
        console.error(`GLB 的火盆燈超過 ${F80_BRAZIER_LIGHTS} 盞：${o.name} 會讓著色器重編`);
        pl = new THREE.PointLight();
        scene.add(pl);
      }
      pl.color.setHex(isTown ? 0xff9a50 : 0xff8433);
      pl.distance = isTown ? 18 : 45;
      pl.decay = isTown ? 2.0 : 1.4;
      pl.userData.intensity = isTown ? 185 : 320;
      pl.intensity = (isTown || state.braziersLit !== false) ? pl.userData.intensity : 0;
      pl.position.copy(center).add(new THREE.Vector3(0, 1.5, 0));
      pl.userData.always = isTown;
      pl.userData.baseY = pl.position.y;
      brazierLights.push(pl);
      if (isTown) {
        // 餘燼亭自發光方塊換成鑄鐵爐（Ø4.0 m × 1.1 m，反照率 0.05，上鍋 Ø1.6 m，僅正面 0.9×0.5 m 爐口自發光）
        o.visible = false;
        const stoveGrp = new THREE.Group();
        stoveGrp.position.set(center.x, 0.4, center.z);
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x383a3e, roughness: 0.78, metalness: 0.65 });
        tdAttachLight(ironMat);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 1.1, 20), ironMat);
        body.position.y = 0.55;
        body.castShadow = true;
        body.receiveShadow = true;
        stoveGrp.add(body);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.72, 0.45, 16), ironMat);
        pot.position.y = 1.1 + 0.225;
        pot.castShadow = true;
        pot.receiveShadow = true;
        stoveGrp.add(pot);
        const mouthMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.45, 0.12).multiplyScalar(6.0) });
        const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), mouthMat);
        // 主爐爐口朝正南（+z）
        const yawM = 0.0;
        mouth.position.set(0.0, 0.48, 2.02);
        mouth.rotation.y = yawM;
        stoveGrp.add(mouth);
        scene.add(stoveGrp);
      } else {
        if (o.material) {
          o.material.emissive = new THREE.Color(1.0, 0.30, 0.05);
          o.material.emissiveIntensity = 0.2;
        }
        glowNodes.push(o);
        outerBrazierCenters.push({ mx: center.x, my: -center.z, y: center.y });
      }
    }
});
  if (outerBrazierCenters.length > 0) {
    const outerHaloMat = new THREE.ShaderMaterial({
      // 核心（x）與近光暈（y）維持 d05984a 的大小與色相（R/B ≥ 2），另加一圈更大、橘色的外暈（z，色 uHaloWide）讓遠景光點看起來更大更橘；
      // 外暈尺寸 uHaloSz = (最小 m, 倍距離)；核心 px 大小不隨外暈變大（vK 補償）
      uniforms: { uHaloK: { value: new THREE.Vector3(1.0, 0.7, 0.6) }, uHaloCol: { value: new THREE.Vector3(1.0, 0.10, 0.003) }, uHaloWide: { value: new THREE.Vector3(1.0, 0.22, 0.01) }, uHaloSz: { value: new THREE.Vector2(6.5, 0.026) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec2 uHaloSz;
        varying vec2 vUv;
        varying float vK;
        void main() {
          vUv = uv;
          vec4 centerView = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float d = length(centerView.xyz);
          centerView.z += min(2.8, d * 0.25);
          float sz = max(uHaloSz.x, d * uHaloSz.y);
          vK = sz / max(5.0, d * 0.018);
          centerView.xy += position.xy * sz;
          gl_Position = projectionMatrix * centerView;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uHaloK;
        uniform vec3 uHaloCol;
        uniform vec3 uHaloWide;
        varying vec2 vUv;
        varying float vK;
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float rk = min(r * vK, 1.0);
          float core = exp(-rk * rk * 7.5);
          float glow = pow(1.0 - rk, 2.0) * 0.90;
          float wide = pow(1.0 - r, 1.6) * smoothstep(0.10, 0.45, r); // 中心不加，核心 R/B 不受影響
          vec3 col = uHaloCol * (core * uHaloK.x + glow * uHaloK.y) + uHaloWide * (wide * uHaloK.z);
          gl_FragColor = vec4(col, clamp(core + glow + wide * uHaloK.z, 0.0, 1.0));
        }
      `,
    });
    const ohm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), outerHaloMat, outerBrazierCenters.length);
    ohm.renderOrder = 10;
    const od = new THREE.Object3D();
    outerBrazierCenters.forEach((b, i) => {
      od.position.set(b.mx, b.y ?? 8.2, -b.my);
      od.updateMatrix();
      ohm.setMatrixAt(i, od.matrix);
    });
    ohm.instanceMatrix.needsUpdate = true;
    ohm.frustumCulled = false;
    ohm.visible = state.braziersLit;
    scene.add(ohm);
    glowNodes.push(ohm);
    window.__td._outerHalo = { mat: outerHaloMat, glowNodes };
  }
  if (brazierLights.length !== F80_BRAZIER_LIGHTS) console.error(`GLB 的火盆燈 ${brazierLights.length} 盞，預期 ${F80_BRAZIER_LIGHTS}`);
  buildEmberHall();
  buildInstancedDetails();
  bakeRoofMap();
  root.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach(tdAttachLight);
      else tdAttachLight(obj.material);
    }
  });
  tdAttachLight(pbrMats.f81Ceiling);
  computeEastLOS();
  window.__loaded = true;
  if (skipIntro) {
    if (window.__td?.shot) window.__td.shot("H1", true);
    if (typeof tryApplyTdUrlParams === "function") tryApplyTdUrlParams();
  }
}

function syncRuntimeSurfaceUniforms() {
  const rRim = runtime.rimRadius || 1050.0;
  const ww = runtime.zones.walkway;
  const ho = runtime.zones.helios;
  const gw = runtime.zones.gearwork;
  const rb = runtime.groundDetails?.rivet_bands || {};
  const gridM = Number(rb.grid_m) || 12.0;
  const rowOff = Number(rb.row_offset_m) || 0.08;
  const pitch = Number(rb.stud_spacing_m) || 0.40;
  const rRad = (Number(rb.stud_diam_m) || 0.060) * 0.5;
  const rings = [
    new THREE.Vector4(0, 0, rRim - 1.2, 1.5),
    new THREE.Vector4(0, 0, ww.arcR + ww.w / 2.0 - 0.5, 0.8),
    new THREE.Vector4(0, 0, ww.arcR - ww.w / 2.0, 0.8),
    new THREE.Vector4(ho.x, -ho.y, ho.r, 1.2),
    new THREE.Vector4(gw.x, -gw.y, gw.r, 1.0),
    new THREE.Vector4(0, 0, 0, 0.0),
  ];
  for (const m of Object.values(pbrMats)) {
    const u = m.userData?.tdUniforms;
    if (!u) continue;
    if (u.uDriftRings) u.uDriftRings.value = rings;
  }
  for (const key of ["hullSlab", "hullTown", "hullGearwork", "hullDefault", "hullF079", "hullPillarsF81", "rivetStrip", "gratingCatwalk"]) {
    const u = pbrMats[key]?.userData?.tdUniforms;
    if (!u) continue;
    u.uPlateSizeUp.value.set(gridM, gridM);
    u.uRivetRowOffsetUp.value = rowOff;
    u.uRivetPitchUp.value = pitch;
    u.uRivetRUp.value = rRad;
  }
  if (pbrMats.checkerPlateWalkway?.userData?.tdUniforms) {
    pbrMats.checkerPlateWalkway.userData.tdUniforms.uWalkArcR.value = ww.arcR || 1035.0;
  }
  if (pbrMats.hullGearwork?.userData?.tdUniforms) {
    pbrMats.hullGearwork.userData.tdUniforms.uCylCenter.value.set(gw.x, -gw.y);
    pbrMats.hullGearwork.userData.tdUniforms.uCylR.value = gw.r || 160.0;
  }
}

// 重複結構物件（外殼桁架斜撐、真實尺寸欄杆柱／扶手管／鋼索、Boss 緣螺栓）
function buildInstancedDetails() {
  syncRuntimeSurfaceUniforms();
  const dummy = new THREE.Object3D();

  // 1. 外殼桁架斜撐（沿圓盤外緣 rimRadius + 0.3 m 分布 72 組切線向交叉斜撐）
  const trussCount = 144;
  const trussMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 24.0, 1.4), pbrMats.instancedTruss, trussCount);
  trussMesh.castShadow = true;
  trussMesh.receiveShadow = true;
  let idx = 0;
  const rimR = (runtime.rimRadius || 1050.0) + 0.3;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const tx = rimR * Math.cos(a), tz = rimR * Math.sin(a);
    for (const sgn of [-1, 1]) {
      dummy.position.set(tx, -12.0, tz);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(sgn * 0.65, -a, 0);
      dummy.updateMatrix();
      trussMesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  trussMesh.instanceMatrix.needsUpdate = true;
  root.add(trussMesh);

  // 2. 懸橋與東側棧道欄杆柱（柱距 1.8 m、直徑 70 mm、高 1.10 m）＋頂端扶手管＋雙層 28 mm 鋼索
  const cw = runtime.zones.catwalk;
  const ww = runtime.zones.walkway;
  // 欄杆柱、扶手、鋼索各切成懸橋和棧道兩批（一批散得太開，包圍球就永遠在畫面裡）
  // 棧道的弧很長（球半徑 350 m），再分成 4 段，視錐和距離裁剪才切得掉遠的那幾段
  const WALK_CHUNKS = 4;
  const catPosts = [], catSpans = [], walkPostsC = [], walkSpansC = [];
  const halfCatW = (cw.w || 6.0) / 2.0 - 0.25;
  const catMinY = Math.min(cw.yStart, cw.yEnd) + 4.0;
  const catMaxY = Math.max(cw.yStart, cw.yEnd) - 4.0;
  const catSegs = Math.max(1, Math.round((catMaxY - catMinY) / 1.8));
  for (let k = 0; k <= catSegs; k++) {
    const my = catMinY + (catMaxY - catMinY) * (k / catSegs);
    catPosts.push([-halfCatW, 0.55, -my], [halfCatW, 0.55, -my]);
    if (k < catSegs) {
      const myNext = catMinY + (catMaxY - catMinY) * ((k + 1) / catSegs);
      catSpans.push({ x0: -halfCatW, z0: -my, x1: -halfCatW, z1: -myNext, baseY: 0.0});
      catSpans.push({ x0: halfCatW, z0: -my, x1: halfCatW, z1: -myNext, baseY: 0.0});
    }
  }
  const halfAng = (ww.arcLen / 2.0) / ww.arcR;
  const outerPostR = ww.arcR + ww.w / 2.0 - 0.25;
  const WALK_SEGS = Math.round(ww.arcLen / 1.8);
  const walkOuterPts = [];
  for (let k = 0; k <= WALK_SEGS; k++) {
    const ang = -halfAng + (2.0 * halfAng) * (k / WALK_SEGS);
    const px = outerPostR * Math.cos(ang), pz = -outerPostR * Math.sin(ang);
    (walkPostsC[Math.min(WALK_CHUNKS - 1, Math.floor(k * WALK_CHUNKS / (WALK_SEGS + 1)))] ??= []).push([px, ww.floorZ + 0.55, pz]);
    walkOuterPts.push([px, pz]);
    if (k > 0) {
      const [px0, pz0] = walkOuterPts[k - 1];
      (walkSpansC[Math.min(WALK_CHUNKS - 1, Math.floor(k * WALK_CHUNKS / (WALK_SEGS + 1)))] ??= []).push({ x0: px0, z0: pz0, x1: px, z1: pz, baseY: ww.floorZ});
    }
  }
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x8a9199, metalness: 0.85, roughness: 0.45 });
  cableMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSegLen = { value: 1.80 };
    shader.uniforms.uAge = { value: 0.75 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vCableUv;\nvarying vec3 vCableNormW;\nvarying float vCableSeed;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vCableUv = uv;
        vCableSeed = 0.0;
        vec3 cNormL = objectNormal;
        #ifdef USE_INSTANCING
          cNormL = mat3(instanceMatrix) * cNormL;
          // one integer per cable, so ice beads do not repeat span after span
          vCableSeed = floor(fract(dot(instanceMatrix[3].xyz, vec3(0.731, 1.913, 0.417))) * 97.0);
        #endif
        vCableNormW = normalize(mat3(modelMatrix) * cNormL);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uSegLen, uAge;
        varying vec2 vCableUv;
        varying vec3 vCableNormW;
        varying float vCableSeed;
        float tdCableHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float tdCableNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tdCableHash(i), tdCableHash(i + vec2(1.0, 0.0)), f.x), mix(tdCableHash(i + vec2(0.0, 1.0)), tdCableHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float lay = fract(vCableUv.x * 6.0 + vCableUv.y * uSegLen / 0.09);
        float strandRust = smoothstep(0.0, 0.12, lay) * (1.0 - smoothstep(0.18, 0.30, lay))
                         * smoothstep(0.35, 0.65, tdCableNoise(vec2(vCableUv.y * uSegLen * 2.0, 0.0))) * uAge;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.028, 0.013), strandRust * 0.8);
        // ice beads: one per 0.22 m cell (4.5 per metre), 35-75 mm long, on the underside only
        float iceSeed = floor(vCableSeed + 0.5);
        float iceS = vCableUv.y * uSegLen + iceSeed / 97.0 * 0.22;   // metres along the cable
        float iceCell = floor(iceS / 0.22);
        vec2 iceKey = vec2(iceCell, iceSeed);
        float iceLen = mix(0.035, 0.075, tdCableHash(iceKey));
        float iceMid = (iceCell + 0.5) * 0.22 + (tdCableHash(iceKey + 17.0) - 0.5) * 0.09;
        float icePx = fwidth(iceS);
        float iceMask = clamp((iceLen * 0.5 - abs(iceS - iceMid)) / max(icePx, 0.004) + 0.5, 0.0, 1.0);
        float iceFar = smoothstep(0.02, 0.06, icePx);
        iceMask = mix(iceMask, 0.25, iceFar);   // far away: average coverage, no flicker
        float iceT = (iceS - iceMid) / (iceLen * 0.5);
        float iceCap = mix(sqrt(max(1.0 - iceT * iceT, 0.0)), 1.0, iceFar);   // rounded ends, not a band of tape
        float iceBead = smoothstep(-0.3, -0.7, normalize(vCableNormW).y + (1.0 - iceCap) * 0.6) * iceMask;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.70, 0.78), iceBead);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.55, iceBead);`
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.0, iceBead);`
      )
      .replace(
        "#include <opaque_fragment>",
        `if (uTdDbgLight == 1) outgoingLight = vec3(tdSunVisOut);
        else if (uTdDbgLight == 2) outgoingLight = vec3(tdAmbVisOut);
        #include <opaque_fragment>`
      );
  };
  state.tdPostMeshes = [];
  state.tdTopRailMeshes = [];
  const railBatches = []; // { name, objs:[柱, 扶手, 鋼索] }，距離裁剪和 tdOff=rails 用
  window.__td.railBatches = railBatches;
  const buildRailBatch = (name, postPositions, railSpans) => {
    const postMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.10, 8), pbrMats.instancedPost, postPositions.length);
    state.tdPostMeshes.push(postMesh);
    postMesh.castShadow = (state.cloudQuality === "medium" || state.cloudQuality === "high");
    postMesh.receiveShadow = true;
    postPositions.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
  });
    postMesh.instanceMatrix.needsUpdate = true;
    root.add(postMesh);

    // 2b. 頂端扶手管（h = 1.10 m, 半徑 0.024 m）與雙層扶手鋼索（h = 0.55 / 0.85 m, 半徑 0.014 m）
    const topRailMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.024, 0.024, 1.0, 8), pbrMats.instancedRail, railSpans.length);
    state.tdTopRailMeshes.push(topRailMesh);
    topRailMesh.castShadow = (state.cloudQuality === "medium" || state.cloudQuality === "high");
    topRailMesh.receiveShadow = true;
    const cableMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 1.0, 6), cableMat, railSpans.length * 2);
    cableMesh.castShadow = false;
    cableMesh.receiveShadow = true;
    let cIdx = 0;
    railSpans.forEach((sp, idxR) => {
      const mx = (sp.x0 + sp.x1) * 0.5, mz = (sp.z0 + sp.z1) * 0.5;
      const len = Math.hypot(sp.x1 - sp.x0, sp.z1 - sp.z0) + 0.02;
      const yaw = Math.atan2(sp.x1 - sp.x0, sp.z1 - sp.z0);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(Math.PI / 2, yaw, 0);
      dummy.scale.set(1, len, 1);
      dummy.position.set(mx, sp.baseY + 1.10, mz);
      dummy.updateMatrix();
      topRailMesh.setMatrixAt(idxR, dummy.matrix);
      for (const hOff of [0.55, 0.85]) {
        dummy.position.set(mx, sp.baseY + hOff, mz);
        dummy.updateMatrix();
        cableMesh.setMatrixAt(cIdx++, dummy.matrix);
      }
  });
    topRailMesh.instanceMatrix.needsUpdate = true;
    cableMesh.instanceMatrix.needsUpdate = true;
    root.add(topRailMesh);
    root.add(cableMesh);
    railBatches.push({ name, objs: [postMesh, topRailMesh, cableMesh] });
  };
  buildRailBatch("catwalk", catPosts, catSpans);
  for (let c = 0; c < WALK_CHUNKS; c++) if (walkPostsC[c]?.length) buildRailBatch("walkway" + c, walkPostsC[c], walkSpansC[c] || []);
  dummy.scale.set(1, 1, 1);
  dummy.rotation.order = "XYZ";

  // 3. Boss 破雲外甲板八角緣 64 顆螺栓頭（懸橋與南緣廣場鉚釘已由程序化鉚釘取代）
  const rivetPositions = [];
  const gw = runtime.zones.gearwork;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    rivetPositions.push([gw.x + 46.5 * Math.cos(a), 68.02, -(gw.y + 46.5 * Math.sin(a))]);
  }
  const rivetMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 6), pbrMats.instancedSteel, rivetPositions.length);
  rivetMesh.castShadow = false;
  rivetMesh.receiveShadow = true;
  rivetPositions.forEach((p, i) => {
    dummy.position.set(p[0], p[1], p[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rivetMesh.setMatrixAt(i, dummy.matrix);
});
  rivetMesh.instanceMatrix.needsUpdate = true;
  root.add(rivetMesh);

  // 4. 第 81 層底部鋼骨與桁架（R = 1000 m, z = 240 m，保留外圍 50 m 環帶直視天空）
  if (f81Node) {
    const f81DeckMat = pbrMats.f81Ceiling;
    f81DeckMat.shadowSide = THREE.DoubleSide;
    const f81Deck = new THREE.Mesh(
      new THREE.CircleGeometry(996, 48),
      f81DeckMat
    );
    f81Deck.rotation.x = Math.PI / 2;
    f81Deck.position.y = 246.0;
    f81Deck.castShadow = false;
    f81Deck.receiveShadow = true;
    f81Node.add(f81Deck);

    // 第 81 層底盤外緣（r 1000、z 260～285）。外側鋼板＋上緣收邊（外側面和底面），合成一個 mesh；頂面、護欄、燈都不做。
    {
      const edgeSkirt = new THREE.CylinderGeometry(1000, 1000, 25, 256, 1, true);
      edgeSkirt.translate(0, 272.5, 0);
      const edgeLipOuter = new THREE.CylinderGeometry(1000.6, 1000.6, 0.8, 256, 1, true);
      edgeLipOuter.translate(0, 284.6, 0);
      const edgeLipBottom = new THREE.RingGeometry(1000.0, 1000.6, 256, 1);
      edgeLipBottom.rotateX(Math.PI / 2); // 法線朝下
      edgeLipBottom.translate(0, 284.2, 0);
      const f81EdgeMesh = new THREE.Mesh(mergeGeometries([edgeSkirt, edgeLipOuter, edgeLipBottom], false), f81DeckMat);
      f81EdgeMesh.name = "f81_edge_plate";
      f81EdgeMesh.castShadow = false;
      f81EdgeMesh.receiveShadow = false;
      f81Node.add(f81EdgeMesh);
    }

    const girderSpecs = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      girderSpecs.push({ x: 520 * Math.cos(a), z: 520 * Math.sin(a), len: 880, rotY: -a});
    }
    const girderMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 5.5, 4.5), pbrMats.instancedGirder, girderSpecs.length);
    girderMesh.castShadow = true;
    girderMesh.receiveShadow = true;
    girderSpecs.forEach((g, i) => {
      dummy.position.set(g.x, 243.0, g.z);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(0, g.rotY, 0);
      dummy.scale.set(g.len, 1, 1);
      dummy.updateMatrix();
      girderMesh.setMatrixAt(i, dummy.matrix);
});
    dummy.scale.set(1, 1, 1);
    dummy.rotation.order = "XYZ";
    girderMesh.instanceMatrix.needsUpdate = true;
    f81Node.add(girderMesh);

    // 48 m 正交次桁架網格（R <= 990 m，y = 240..246 m）+ 節點方塊（1 draw call）
    const trussSpecs = [];
    for (let gx = -960; gx <= 960; gx += 48) {
      for (let gz = -960; gz <= 960; gz += 48) {
        if (Math.hypot(gx, gz) <= 990.0) {
          trussSpecs.push({ x: gx, y: 243.5, z: gz, sx: 3.0, sy: 7.0, sz: 3.0 });
        }
        if (gx < 960 && Math.hypot(gx + 24, gz) <= 966.0) {
          trussSpecs.push({ x: gx + 24, y: 243.0, z: gz, sx: 48.0, sy: 6.0, sz: 1.2 });
        }
        if (gz < 960 && Math.hypot(gx, gz + 24) <= 966.0) {
          trussSpecs.push({ x: gx, y: 243.0, z: gz + 24, sx: 1.2, sy: 6.0, sz: 48.0 });
        }
      }
    }
    if (trussSpecs.length > 0) {
      const tGridMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedGirderWarren, trussSpecs.length);
      tGridMesh.castShadow = false;
      tGridMesh.receiveShadow = true;
      trussSpecs.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        tGridMesh.setMatrixAt(i, dummy.matrix);
      });
      dummy.scale.set(1, 1, 1);
      tGridMesh.instanceMatrix.needsUpdate = true;
      f81Node.add(tGridMesh);
    }

    // 懸吊管線（240 根 Ø1.2 m × 48 m，y = 238.0 m）與 36 座檢修吊籠（4×4×3 m，最低點 235.0 >= 232 m）
    const pipeSpecs = [];
    const cageSpecs = [];
    const anchors = [
      { cx: 0, cz: 740, r: 300 },
      { cx: 0, cz: -680, r: 220 },
      { cx: 680, cz: 0, r: 280 },
    ];
    for (let k = 0; k < 240; k++) {
      const a = anchors[k % anchors.length];
      const ang = ((k * 137.5) % 360) * (Math.PI / 180);
      const dist = ((k * 31) % 100) / 100 * a.r;
      const px = a.cx + Math.cos(ang) * dist;
      const pz = a.cz + Math.sin(ang) * dist;
      if (Math.hypot(px, pz) > 940.0) continue;
      pipeSpecs.push({ x: px, y: 238.0 - (k % 2) * 1.4, z: pz, rotY: (k % 2 === 0) ? 0 : Math.PI * 0.5 });
    }
    if (pipeSpecs.length > 0) {
      const pGeo = new THREE.CylinderGeometry(0.6, 0.6, 48.0, 8);
      pGeo.rotateZ(Math.PI * 0.5);
      const pMesh = new THREE.InstancedMesh(pGeo, pbrMats.instancedSteel, pipeSpecs.length);
      pMesh.castShadow = false;
      pMesh.receiveShadow = true;
      pipeSpecs.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
      });
      pMesh.instanceMatrix.needsUpdate = true;
      f81Node.add(pMesh);
    }
    for (let ci = 0; ci < 36; ci++) {
      const a = anchors[ci % anchors.length];
      const ang = ((ci * 97.3) % 360) * (Math.PI / 180);
      const dist = 40.0 + ((ci * 43) % 180);
      const cx = Math.round((a.cx + Math.cos(ang) * dist) / 48) * 48;
      const cz = Math.round((a.cz + Math.sin(ang) * dist) / 48) * 48;
      if (Math.hypot(cx, cz) <= 950.0) {
        cageSpecs.push({ x: cx, y: 236.5, z: cz });
      }
    }
    if (cageSpecs.length > 0) {
      const cMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.0, 3.0, 4.0), pbrMats.instancedGirderWarren, cageSpecs.length);
      cMesh.castShadow = false;
      cMesh.receiveShadow = true;
      cageSpecs.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cMesh.setMatrixAt(i, dummy.matrix);
      });
      cMesh.instanceMatrix.needsUpdate = true;
      f81Node.add(cMesh);
    }
  }
  buildTownProps();
}

window.__td.hallClear = () => {
  const hel = runtime.zones?.helios || { x: 0, y: -740, r: 300 };
  const sphR = (hel.r * hel.r + 42.0 * 42.0) / (2 * 42.0);
  const sphCy = 42.0 - sphR;
  const domeHAt = (x, y) => {
    const d = Math.hypot(x - hel.x, y - hel.y);
    if (d >= hel.r) return 0;
    return sphCy + Math.sqrt(Math.max(0, sphR * sphR - d * d));
  };
  const corners = [
    [HALL.xMin, HALL.yMin, 9.4], [HALL.xMax, HALL.yMin, 9.4],
    [HALL.xMin, HALL.yMax, 9.4], [HALL.xMax, HALL.yMax, 9.4],
    [40.0, -840.0, 14.9], [HALL.chimney.x, HALL.chimney.y, HALL.chimney.topY],
  ];
  const domeOk = corners.every(([x, y, h]) => (domeHAt(x, y) - h) >= 10.0);

  const aabbDist = (x0, x1, y0, y1) => {
    const dx = Math.max(HALL.xMin - x1, x0 - HALL.xMax, 0);
    const dy = Math.max(HALL.yMin - y1, y0 - HALL.yMax, 0);
    return Math.hypot(dx, dy);
  };
  const blocks = (hel.townLayout?.blocks || []).filter((b) => b.id !== "ember-pavilion");
  const blocksOk = blocks.every((b) => {
    if (b.radius_m) {
      const dx = Math.max(HALL.xMin - b.center.x, b.center.x - HALL.xMax, 0);
      const dy = Math.max(HALL.yMin - b.center.y, b.center.y - HALL.yMax, 0);
      return (Math.hypot(dx, dy) - b.radius_m) >= 15.0;
    }
    const hx = b.size_m.x * 0.5, hy = b.size_m.y * 0.5;
    return aabbDist(b.center.x - hx, b.center.x + hx, b.center.y - hy, b.center.y + hy) >= 15.0;
  });

  const ptDist = (mx, my) => aabbDist(mx, mx, my, my);
  const lampsOk = (window.__td._lampCoords || []).every((p) => ptDist(p.mx, p.my) >= 10.0);
  const stovesOk = (window.__td._townStoves || []).every((s) => ptDist(s.mx, s.my) >= 8.0);
  const flagsOk = (window.__td._flagCoords || []).every((f) => ptDist(f.mx, f.my) >= 10.0);
  const walkersOk = (window.__td._npcSpecs || []).filter((n) => n.walker && !n.hall).every((w) => {
    const wyMin = -(w.maxZ ?? w.z), wyMax = -(w.minZ ?? w.z);
    return w.x < HALL.xMin || w.x > HALL.xMax || wyMax < HALL.yMin || wyMin > HALL.yMax;
  });
  return { dome: domeOk, blocks: blocksOk, lamps: lampsOk, stoves: stovesOk, flags: flagsOk, walkers: walkersOk };
};

// 驗收：音訊節點即時快照（lowpass／atten／reverb／床聲增益／hallBlend）
window.__td.audio = () => audioNodes ? {
  hallBlend: window.__td.hallBlend ?? 0,
  lowpassHz: audioNodes.domeFilter.frequency.value, atten: audioNodes.domeGain.gain.value,
  reverbSend: audioNodes.reverbSend.gain.value, crackle: audioNodes.crackleGain.gain.value, murmur: audioNodes.murmurGain.gain.value,
  windGain: audioNodes.windGain.gain.value, t: audioCtx.currentTime,
} : null;
window.__td.tdHallBlend = tdHallBlend;
// matAudit／budget 在 budget.js；albedoAudit 是舊名的轉呼叫
window.__td.matAudit = matAudit;
window.__td.budget = budget;
window.__td.albedoAudit = albedoAudit;
window.__td.uploadAllTextures = uploadAllTextures;
window.__td.npcProportions = () => {
  const specs = window.__td._npcSpecs || [];
  const out = {};
  for (const sex of ['m', 'f']) {
    const sc = sex === 'f' ? 1.62 / 1.72 : 1.0;
    const height = 1.72 * sc, headTop = 1.602 + 0.056 * 0.5 + 0.09, headBottom = 1.602 - 0.056 * 0.5 - 0.09;
    const headH = (headTop - headBottom) * sc;
    out[sex] = { height: +height.toFixed(3), headTopY: +(headTop * sc).toFixed(3), headHeight: +headH.toFixed(3), heads: +(height / headH).toFixed(2) };
  }
  out.count = specs.length;
  out.female = specs.filter((n) => n.female).length;
  return out;
};

// 驗收：道具違規、道具互撞、NPC 與道具包圍盒交集（NPC 以半徑 0.3 m 圓、porter 取整條路徑）
window.__td.hallPropAudit = () => {
  const items = TD_HALL_PLAN.items;
  const violationList = items.filter((it) => !tdHallPlaceOk(it.x, it.my, it.exempt)).map((it) => `${it.kind}@${it.x.toFixed(2)},${it.my.toFixed(2)}`);
  const mkObb = (cx, cz, hx, hz, ry) => ({ cx, cz, hx, hz, ry });
  const rectObb = (r) => mkObb((r.x0 + r.x1) / 2, -(r.y0 + r.y1) / 2, (r.x1 - r.x0) / 2, Math.abs(r.y1 - r.y0) / 2, 0);
  const obbs = items.map((it) => ({ ...mkObb(it.x, -it.my, it.fw / 2, it.fd / 2, it.ry), dy: it.dy, tag: it.kind }));
  obbs.push({ ...rectObb(TD_HALL_COUNTER.long), dy: 0, tag: "counter" }, { ...rectObb(TD_HALL_COUNTER.short), dy: 0, tag: "counter" });
  const axes = (o) => [[Math.cos(o.ry), -Math.sin(o.ry)], [Math.sin(o.ry), Math.cos(o.ry)]];
  const rad = (o, n) => { const [u, v] = axes(o); return o.hx * Math.abs(n[0] * u[0] + n[1] * u[1]) + o.hz * Math.abs(n[0] * v[0] + n[1] * v[1]); };
  const hit = (a, b) => {
    for (const n of [...axes(a), ...axes(b)]) {
      const d = Math.abs((a.cx - b.cx) * n[0] + (a.cz - b.cz) * n[1]);
      if (d >= rad(a, n) + rad(b, n) - 1e-6) return false;
    }
    return true;
  };
  const pairs = [];
  const circHitStove = (o) => { const [u, v] = axes(o); const dx = 40.0 - o.cx, dz = 840.0 - o.cz; const lx = Math.max(-o.hx, Math.min(o.hx, dx * u[0] + dz * u[1])); const lz = Math.max(-o.hz, Math.min(o.hz, dx * v[0] + dz * v[1])); const qx = o.cx + lx * u[0] + lz * v[0], qz = o.cz + lx * u[1] + lz * v[1]; return Math.hypot(40.0 - qx, 840.0 - qz) < 2.0; };
  for (let i = 0; i < obbs.length; i++) for (let j = i + 1; j < obbs.length; j++) {
    if (Math.abs(obbs[i].dy - obbs[j].dy) > 0.05) continue;
    if (obbs[i].tag === "counter" && obbs[j].tag === "counter") continue;
    if (hit(obbs[i], obbs[j])) pairs.push(`${obbs[i].tag}/${obbs[j].tag}`);
  }
  for (const o of obbs) if (o.dy < 0.3 && circHitStove(o)) pairs.push(`${o.tag}/stove`);
  const circHit = (px, pz, r, o) => {
    const [u, v] = axes(o);
    const dx = px - o.cx, dz = pz - o.cz;
    const lx = Math.max(-o.hx, Math.min(o.hx, dx * u[0] + dz * u[1]));
    const lz = Math.max(-o.hz, Math.min(o.hz, dx * v[0] + dz * v[1]));
    const qx = o.cx + lx * u[0] + lz * v[0], qz = o.cz + lx * u[1] + lz * v[1];
    return Math.hypot(px - qx, pz - qz) < r;
  };
  const npcs = (window.__td._npcSpecs || []).filter((n) => n.hall);
  const npcHits = [];
  let inWall = 0;
  for (const n of npcs) {
    if (!tdHallInside(n.x, -n.z)) inWall++;
    const zs = n.walker ? [n.minZ, (n.minZ + n.maxZ) / 2, n.maxZ] : [n.z];
    for (let z = n.walker ? n.minZ : n.z; z <= (n.walker ? n.maxZ : n.z) + 1e-6; z += 0.25) zs.push(z);
    for (const z of zs) {
      if (Math.hypot(n.x - 40.0, z - 840.0) < 2.0 + 0.3) npcHits.push(`${n.id}/stove`);
    }
    for (const z of zs) for (const o of obbs) {
      if (o.tag === "sack" || o.dy > 0.3) continue;
      if (circHit(n.x, z, 0.3, o)) npcHits.push(`${n.id}/${o.tag}`);
    }
  }
  const fixedRef = TD_HALL_NPCS.fixed;
  const s10Err = Math.max(...fixedRef.map((f) => { const n = npcs.find((q) => q.id === f.id); if (!n) return 9; return f.walker ? Math.max(Math.abs(n.x - f.x), Math.abs(n.minZ - 821.5), Math.abs(n.maxZ - 826.0)) : Math.hypot(n.x - f.x, n.z - (-f.my)); }));
  return {
    propCount: items.length, violations: violationList.length, violationList,
    propOverlaps: pairs.length, propOverlapList: [...new Set(pairs)],
    npcHits: [...new Set(npcHits)].length, npcHitList: [...new Set(npcHits)], npcInWall: inWall,
    s10MaxErrM: +s10Err.toFixed(3), hallNpcs: npcs.length, totalNpcs: (window.__td._npcSpecs || []).length,
  };
};

function computeEastLOS() {
  const eye = new THREE.Vector3(53.0, 2.1, 833.85);
  const targets = outerBrazierCenters.length >= 3
    ? outerBrazierCenters.slice(0, 3).map((b) => new THREE.Vector3(b.mx, b.y ?? 8.2, -b.my))
    : [
        new THREE.Vector3(1026.8, 8.2, 129.7),
        new THREE.Vector3(1031.1, 8.2, -89.9),
        new THREE.Vector3(988.9, 8.2, -305.4),
      ];
  const rc = new THREE.Raycaster();
  const objs = [...walkColliders];
  if (heliosDomeGroup) {
    heliosDomeGroup.traverse((o) => { if (o.isInstancedMesh) objs.push(o); });
  }
  const res = [];
  for (const tgt of targets) {
    const dir = tgt.clone().sub(eye);
    const dist = dir.length();
    dir.divideScalar(dist);
    rc.set(eye, dir);
    rc.far = dist;
    const hits = rc.intersectObjects(objs, false).filter((h) => h.distance > 1.0);
    res.push(hits.length === 0);
  }
  window.__td.eastLOS = res;
  return res;
}

// ───────────────────────── YAML 數據驅動層 ─────────────────────────
const EYE_H = PLAYER.eye;

// 內建 fallback（僅在離線／無法 fetch YAML 時啟用，並於 HUD 明確標示）
const runtime = {
  rimRadius: 1050.0,
  zones: {
    helios:    { x: 0, y: -740, r: 300, gateY: -1040, subId: "floor-080-helios-dome", name: "赫利奧斯破雲站", townLayout: null },
    catwalk:   { yStart: -1040, yEnd: -1220, w: 6, subId: "floor-080-starvault-catwalk", name: "星穹觀測懸橋" },
    blindspot: { x: 0, y: -1059, sx: 25, sy: 18, floorZ: -15, topZ: -9, ladderX: 3.3, ladderY: -1055, subId: "floor-080-hull-rivet-blindspot", name: "外殼鉚釘盲區" },
    walkway:   { arcR: 1035, arcLen: 700, w: 15, startX: 976.4, startY: -343.4, floorZ: 6, subId: "floor-080-outer-truss-walkway", name: "外殼桁架棧道" },
    cistern:   { x: -550, y: 0, sx: 450, sy: 300, floorZ: 0.6, subId: "floor-080-froststeel-cistern", name: "霜鋼蓄水堰" },
    shaft:     { x: -650.5, y: -650.5, r: 20, subId: "floor-080-f079-service-shaft", name: "第 79 層維修通風井" },
    pillars:   { x: 0, y: 0, r: 85, subId: "floor-080-central-pillars", name: "中央三根承重鋼柱群" },
    gearwork:  { x: 0, y: 680, r: 160, floorZ: 0, subId: "floor-080-gearwork-core", name: "齒輪風道中樞" },
  },
  // v0.3 六大擴展野外區（含內建 fallback，啟動後由 map.yaml 動態覆寫）
  fieldZones: FIELD_FALLBACK,
  warm: { townRate: -3.0, brazierRadius: 10.0, brazierRate: -3.0 },
  env: {
    dayTemp: -4.0,
    nightTemp: -14.0,
    windRange: [12.0, 26.0],
    subZones: {
      "floor-080-helios-dome":          { tempOffset: 6.0,  windFactor: 0.20, name: "赫利奧斯破雲站（防風穹頂內）" },
      "floor-080-outer-truss-walkway":  { tempOffset: 0.0,  windFactor: 1.00, name: "外殼桁架棧道" },
      "floor-080-starvault-catwalk":    { tempOffset: -2.0, windFactor: 1.05, name: "星穹觀測懸橋" },
      "floor-080-froststeel-cistern":   { tempOffset: -3.0, windFactor: 0.65, name: "霜鋼蓄水堰" },
      "floor-080-gearwork-core":        { tempOffset: -2.0, windFactor: 0.90, name: "齒輪風道中樞" },
      "floor-080-hull-rivet-blindspot": { tempOffset: 1.5,  windFactor: 0.15, name: "外殼鉚釘盲區" },
      "floor-080-central-pillars":      { tempOffset: 0.0,  windFactor: 0.75, name: "中央三根承重鋼柱群" },
      "floor-080-f079-service-shaft":   { tempOffset: -1.0, windFactor: 0.85, name: "第 79 層維修通風井" },
      "floor-080-se-rigging-yard":      { tempOffset: 0.0,  windFactor: 0.95, name: "風力配重吊索場（F1）" },
      "floor-080-ne-starsteel-quarry":  { tempOffset: -1.0, windFactor: 0.90, name: "斜樑星鐵露天採場（F2）" },
      "floor-080-nw-louver-forest":     { tempOffset: -1.5, windFactor: 0.70, name: "防風冷卻百葉林（F3）" },
      "floor-080-sw-retired-truss":     { tempOffset: -1.0, windFactor: 0.85, name: "舊檢修桁架廢區（F4）" },
      "floor-080-spine-plaza":          { tempOffset: -0.5, windFactor: 0.88, name: "主軸迎風廣場（F5）" },
      "floor-080-caravan-deck":         { tempOffset: 0.0,  windFactor: 0.80, name: "商隊緩衝裝卸坪（F6）" },
    },
  },
};

const spawnPoints = {
  gate:    { pos: [0, EYE_H + 0.5, 1038], yaw: Math.PI },
  walkway: { pos: [976.4, 6.0 + EYE_H + 0.5, 343.4], yaw: -(700.0 / 2.0) / 1035.0 },
  cistern: { pos: [-310.0, 0.6 + EYE_H + 0.5, 0.0], yaw: Math.PI / 2 },
  ramp:    { pos: [0.0, EYE_H + 0.5, -516.5], yaw: -Math.PI * 0.65 },
};

function syncSpawnPointsFromRuntime() {
  const z = runtime.zones;
  spawnPoints.gate = { pos: [z.helios.x, EYE_H + 0.5, -(z.helios.gateY + 2.0)], yaw: Math.PI };
  spawnPoints.walkway = {
    pos: [z.walkway.startX, z.walkway.floorZ + EYE_H + 0.5, -z.walkway.startY],
    yaw: -(z.walkway.arcLen / 2.0) / z.walkway.arcR,
  };
  spawnPoints.cistern = {
    pos: [z.cistern.x + z.cistern.sx / 2.0 + 15.0, z.cistern.floorZ + EYE_H + 0.5, -z.cistern.y],
    yaw: Math.PI / 2,
  };
  spawnPoints.ramp = {
    pos: [z.gearwork.x, z.gearwork.floorZ + EYE_H + 0.5, -(z.gearwork.y - z.gearwork.r - 3.5)],
    yaw: -Math.PI * 0.65,
  };
}

async function fetchFirstYaml(paths) {
  for (const url of paths) {
    try {
      const controller = new AbortController();
      const doc = await withDeadline((async () => {
        const res = await fetch(url, { signal: controller.signal });
        return res.ok ? jsyaml.load(await res.text()) : null;
      })(), 10000, () => {
        controller.abort();
        return new StartupError("world", "data-timeout");
      });
      if (doc) return doc;
    } catch (_) { /* 繼續嘗試下一個路徑 */ }
  }
  return null;
}

const yamlReady = (async () => {
  const hudSrc = document.getElementById("hudDataSource");
  try {
    const [mapDoc, envDoc] = await Promise.all([
      fetchFirstYaml(["./map.yaml"]),
      fetchFirstYaml(["./environment.yaml"]),
    ]);
    if (startup.status !== "loading") return;
    if (!mapDoc || !envDoc || !Array.isArray(mapDoc.zones) || !Array.isArray(envDoc.sub_zones)) {
      throw new Error("missing map.yaml or environment.yaml");
    }
    const mustNum = (v, label) => {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`invalid number: ${label}`);
      return n;
    };
    const byId = Object.fromEntries(mapDoc.zones.map((z) => [z.id, z]));
    const needZone = (id) => {
      if (!byId[id]) throw new Error(`missing zone: ${id}`);
      return byId[id];
    };
    const h = needZone("helios-outpost");
    const s = needZone("starvault-catwalk");
    const b = needZone("hull-rivet-blindspot");
    const o = needZone("outer-truss-walkway");
    const c = needZone("froststeel-cistern");
    const f = needZone("f079-service-shaft");
    const p = needZone("central-load-pillars");
    const g = needZone("gearwork-wind-tunnel-core");

    const nextWarm = { ...runtime.warm };
    for (const wz of (mapDoc.warm_zones || [])) {
      if (wz.zone_id === "helios-outpost") nextWarm.townRate = mustNum(wz.rate_per_sec, "warm.townRate");
      if (wz.around === "brazier_stations") {
        nextWarm.brazierRadius = mustNum(wz.radius_m, "warm.brazierRadius");
        nextWarm.brazierRate = mustNum(wz.rate_per_sec, "warm.brazierRate");
      }
    }

    const baseTemp = envDoc.climate?.base_temp_c;
    const windRangeRaw = envDoc.climate?.wind?.speed_m_s_range;
    if (!baseTemp || !Array.isArray(windRangeRaw) || windRangeRaw.length < 2) {
      throw new Error("missing climate.base_temp_c or wind.speed_m_s_range");
    }
    const nextSubZones = {};
    for (const sz of envDoc.sub_zones) {
      if (!sz || !sz.zone_id) throw new Error("invalid sub_zone entry");
      nextSubZones[sz.zone_id] = {
        tempOffset: mustNum(sz.temp_offset_c ?? 0, `${sz.zone_id}.temp_offset_c`),
        windFactor: mustNum(sz.wind_speed_factor ?? 1, `${sz.zone_id}.wind_speed_factor`),
        name: String(sz.name || sz.zone_id),
      };
    }

    const gateY = mustNum(h.landmarks?.[0]?.pos?.y ?? (h.center.y - h.radius_m), "helios.gateY");
    // 動態載入 map.yaml 中除了既有 8 區以外的矩形野外區（F1–F6）
    const knownCoreIds = new Set([
      "helios-outpost", "starvault-catwalk", "hull-rivet-blindspot", "outer-truss-walkway",
      "froststeel-cistern", "f079-service-shaft", "central-load-pillars", "gearwork-wind-tunnel-core",
    ]);
    const nextFieldZones = mapDoc.zones
      .filter((z) => z.type === "field" && !knownCoreIds.has(z.id) && z.center && z.size_m)
      .map((z) => ({
        x: mustNum(z.center.x, `${z.id}.x`),
        y: mustNum(z.center.y, `${z.id}.y`),
        sx: mustNum(z.size_m.x, `${z.id}.sx`),
        sy: mustNum(z.size_m.y, `${z.id}.sy`),
        subId: z.sub_zone_id,
        name: z.name_zh,
      }));
    // 全部欄位驗證通過後，才一次性原子更新 runtime（避免半更新）
    const nextRuntime = {
      rimRadius: mustNum(mapDoc.dimensions?.radius_m, "dimensions.radius_m"),
      zones: {
        helios:    { x: mustNum(h.center.x, "h.x"), y: mustNum(h.center.y, "h.y"), r: mustNum(h.radius_m, "h.r"), gateY, subId: h.sub_zone_id, name: h.name_zh, townLayout: h.town_layout || null },
        catwalk:   { yStart: mustNum(s.start.y, "s.y0"), yEnd: mustNum(s.end.y, "s.y1"), w: mustNum(s.width_m, "s.w"), subId: s.sub_zone_id, name: s.name_zh },
        blindspot: {
          x: mustNum(b.center.x, "b.x"), y: mustNum(b.center.y, "b.y"),
          sx: mustNum(b.size_m.x, "b.sx"), sy: mustNum(b.size_m.y, "b.sy"),
          floorZ: mustNum(b.floor_z, "b.fz"), topZ: mustNum(b.top_z, "b.tz"),
          ladderX: mustNum(b.ladder?.x, "b.ladder.x"), ladderY: mustNum(b.ladder?.y, "b.ladder.y"),
          subId: b.sub_zone_id, name: b.name_zh,
        },
        walkway:   {
          arcR: mustNum(o.arc_radius_m, "o.arcR"), arcLen: mustNum(o.arc_length_m, "o.arcLen"), w: mustNum(o.width_m, "o.w"),
          startX: mustNum(o.start.x, "o.sx"), startY: mustNum(o.start.y, "o.sy"), floorZ: mustNum(o.floor_z, "o.fz"),
          braziers: Array.isArray(o.brazier_stations)
            ? o.brazier_stations.map((bs) => ({
                id: bs.id,
                x: mustNum(bs.pos?.x, "brazier.x"),
                y: mustNum(bs.pos?.y, "brazier.y"),
                z: Number(bs.pos?.z ?? o.floor_z),
              }))
            : [],
          subId: o.sub_zone_id, name: o.name_zh,
        },
        cistern:   { x: mustNum(c.center.x, "c.x"), y: mustNum(c.center.y, "c.y"), sx: mustNum(c.size_m.x, "c.sx"), sy: mustNum(c.size_m.y, "c.sy"), floorZ: mustNum(c.floor_z, "c.fz"), subId: c.sub_zone_id, name: c.name_zh },
        shaft:     { x: mustNum(f.center.x, "f.x"), y: mustNum(f.center.y, "f.y"), r: mustNum(f.radius_m, "f.r"), topZ: mustNum(f.top_z, "f.tz") + 1.2, subId: f.sub_zone_id, name: f.name_zh },
        pillars:   { x: mustNum(p.center.x, "p.x"), y: mustNum(p.center.y, "p.y"), r: mustNum(p.radius_m, "p.r"), subId: p.sub_zone_id, name: p.name_zh },
        gearwork:  { x: mustNum(g.center.x, "g.x"), y: mustNum(g.center.y, "g.y"), r: mustNum(g.radius_m, "g.r"), floorZ: mustNum(g.floor_z, "g.fz"), spiral: g.exterior_spiral_ramp, stair: g.floor_81_stairwell, labyrinth: g.labyrinth_levels, subId: g.sub_zone_id, name: g.name_zh },
      },
      fieldZones: nextFieldZones,
      arrivalStair: (() => {
        const a = byId["f079-arrival-stairwell"];
        return a && { x: a.center.x, y: a.center.y, r: a.radius_m, floorZ: a.floor_z };
      })(),
      routes: Array.isArray(mapDoc.routes) ? mapDoc.routes : [],
      groundDetails: mapDoc.ground_details || null,
      warm: nextWarm,
      env: {
        dayTemp: mustNum(baseTemp.day, "climate.day"),
        nightTemp: mustNum(baseTemp.night, "climate.night"),
        windRange: [mustNum(windRangeRaw[0], "wind[0]"), mustNum(windRangeRaw[1], "wind[1]")],
        subZones: nextSubZones,
      },
    };
    Object.assign(runtime, nextRuntime);
    syncSpawnPointsFromRuntime();
    syncRuntimeSurfaceUniforms();
    rebuildDistrictLabels();
    if (window.__loaded) {
      buildTownProps();
      bakeRoofMap();
      applyOpaqueLayers();
      window.__td.propsReady?.then(applyOpaqueLayers);
    }
    if (typeof tryApplyTdUrlParams === "function") tryApplyTdUrlParams();
    state.lastLodX = 1e9;
    updateGroundDetailLOD(controls.target.x, controls.target.z);
    window.__mapYamlLoaded = true;
    window.__envYamlLoaded = true;
    hudSrc.textContent = "資料來源：map.yaml + environment.yaml";
    hudSrc.style.color = "#80e5a8";
  } catch (err) {
    syncSpawnPointsFromRuntime();
    window.__mapYamlLoaded = false;
    window.__envYamlLoaded = false;
    window.__yamlLoadError = String(err?.message || err);
    hudSrc.textContent = "資料來源：使用內建預設值（YAML 讀取／驗證失敗）";
    hudSrc.style.color = "#ffb347";
  }
})();

// 全數改由 runtime（來自 map.yaml）判定子區域

function formatWeather(subZoneId) {
  const sz = runtime.env.subZones[subZoneId] || { tempOffset: 0.0, windFactor: 1.0 };
  let temp = (state.isDayMode ? runtime.env.dayTemp : runtime.env.nightTemp) + sz.tempOffset;
  if (!state.isDayMode && state.braziersLit && subZoneId === "floor-080-outer-truss-walkway") temp += 6.0;
  const wMin = (runtime.env.windRange[0] * sz.windFactor).toFixed(1);
  const wMax = (runtime.env.windRange[1] * sz.windFactor).toFixed(1);
  return `${state.isDayMode ? "日間" : "夜間"} ${temp.toFixed(1)}°C · 風速 ${wMin}–${wMax} m/s`;
}

// ───────────────────────── 步行模式＋寒害值模擬 ─────────────────────────
let mode = "orbit";
const WALK_SPEED = 2.0; // 對齊 #315 全塔基準；Shift = RFC-0004 move.sprint；本層不做 run 4.5
const RUN_SPEED = 6.5;
const GRAVITY = 9.81;
const player = { pos: new THREE.Vector3(0, EYE_H + 0.5, 1038), velY: 0, yaw: Math.PI, pitch: 0 };
state._tdHoverLock = false;
state._heroBreathing = false;
let _heroInputDone = false;
function stopHeroBreathing() {
  if (_heroInputDone) return;
  _heroInputDone = true;
  state._heroBreathing = false;
}
function resetShotFovOnUserMove() {
  if (camera.fov !== 50) {
    camera.fov = 50;
    camera.updateProjectionMatrix();
  }
}
const keys = {};
// 步行自動測試自己的按鍵，跟玩家的實體按鍵分開（測試期間的 keyup、失焦都不會改到路線，測完也不會恢復舊的按鍵）
const walkTestKeys = {};
state.walkTimer = 0;

let hypo = 0.0;
state.potionRem = 0.0;
state.brothRem = 0.0;
state.braziersLit = true;
let windClock = 0.0;

function teleportWalk(key) {
  const sp = spawnPoints[key];
  if (!sp) return;
  if (mode !== "walk") setMode("walk");
  player.pos.set(sp.pos[0], sp.pos[1], sp.pos[2]);
  player.velY = 0;
  player.yaw = sp.yaw;
  player.pitch = 0;
  state.walkTimer = 0;
}

// 軌道俯瞰離地面可達幾公里，24-bit 深度配 0.25 m 近面分不開只差幾公分的地面分層（z-fighting）。
// 軌道模式近面照鏡頭到目標的距離拉遠（最多 5 m）；走路要貼牆，維持 0.25
function applyCameraNear() {
  const want = mode === "orbit" ? THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.005, 0.25, 5) : 0.25;
  const near = Math.round(want * 20) / 20; // 0.05 m 一格，免得每幀更新投影矩陣
  if (camera.near === near) return;
  camera.near = near;
  camera.updateProjectionMatrix();
  compositeMat.uniforms.uNear.value = near; // 深度還原要跟著換
  cloudRayMat.uniforms.uNear.value = near;
  shaftMat.uniforms.uNear.value = near;
}

function setMode(next) {
  mode = next;
  document.getElementById("btnOrbit").classList.toggle("active", mode === "orbit");
  document.getElementById("btnWalk").classList.toggle("active", mode === "walk");
  document.getElementById("hudMode").textContent = mode.toUpperCase();
  document.getElementById("crosshair").style.display = mode === "walk" ? "block" : "none";
  document.getElementById("interactPrompt").style.display = "none";
  controls.enabled = (mode === "orbit");
  syncTouchHud();
  if (mode === "walk") {
    document.getElementById("ex").value = "1";
    applyEx();
    // 步行模式預設顯示第 81 層鋼骨底部（R=1000 m, z=240 m）
    document.getElementById("chkF81").checked = true;
    if (f81Node) f81Node.visible = true;
    const sp = spawnPoints.gate;
    player.pos.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    player.velY = 0;
    player.yaw = sp.yaw;
    player.pitch = 0;
    state.walkTimer = 0;
  } else {
    document.getElementById("chkF81").checked = false;
    if (f81Node) f81Node.visible = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
}

renderer.domElement.addEventListener("click", () => {
  if (startup.status !== "ready") return;
  stopHeroBreathing();
  if (mode === "walk" && document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock();
  }
});
document.addEventListener("mousemove", (e) => {
  if (mode === "walk" && document.pointerLockElement === renderer.domElement) {
    stopHeroBreathing();
    resetShotFovOnUserMove();
    player.yaw -= e.movementX * 0.0022;
    player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch - e.movementY * 0.0022));
  }
});

function tryLadderInteract() {
  if (mode !== "walk") return;
  const bl = runtime.zones.blindspot;
  const mx = player.pos.x, my = -player.pos.z, mz = player.pos.y - EYE_H;
  const nearLadderXY = Math.hypot(mx - bl.ladderX, my - bl.ladderY) <= 10.0;
  const inBlindspot = detectSubZone(mx, my, mz).id === bl.subId;
  if (nearLadderXY && mz > -5) {
    player.pos.set(bl.x, bl.floorZ + EYE_H + 0.1, -bl.y);
    player.velY = 0;
    player.yaw = Math.PI;
    showToast(`已沿 15 m 維修爬梯進入「${bl.name}」室內（z = ${bl.floorZ} m）`, "rgba(32, 95, 140, 0.92)");
  } else if (inBlindspot) {
    player.pos.set(0.0, 0.15 + EYE_H + 0.25, -bl.ladderY);
    player.velY = 0;
    showToast("已沿維修爬梯返回「星穹觀測懸橋」", "rgba(32, 95, 140, 0.92)");
  } else {
    showToast("這裡沒有可以攀爬的東西", "rgba(180, 95, 40, 0.92)");
  }
}

// v0.14：觸控裝置的步行模式接上全塔共用觸控 HUD（docs/shared/aincrad-hud，S08 / #421）。
// 只在步行模式掛載、離開就 destroy；鍵盤照舊由本層處理（F 互動），不另外 bindKeyboard，避免同一個鍵觸發兩次。
// 共用模組用動態 import：載入失敗時頁面照常運作，只是沒有觸控按鈕。
const TOUCH_HUD_ON = (() => {
  const q = new URLSearchParams(location.search).get("touchHud");
  if (q === "1") return true;
  if (q === "0") return false;
  return matchMedia("(pointer: coarse)").matches;
})();
const touchMove = { "move.forward": false, "move.back": false, "move.left": false, "move.right": false };
let touchSprint = false;
const NO_TOUCH_MOVE = Object.freeze({});
let touchHud = null, touchHudLoading = null, touchInteractId = null;
const TOUCH_LOOK = 0.0045; // rad / CSS px（滑鼠是 0.0022 / 實體 px；手指拖一個畫面寬約轉 1.7 rad）
function clearTouchInput(reason) {
  if (reason) { touchEvents.push(`reset ${reason}`); if (touchEvents.length > 20) touchEvents.shift(); }
  for (const k of Object.keys(touchMove)) touchMove[k] = false;
  touchSprint = false;
}
function touchDispatch(e) {
  const r = touchDispatchInner(e);
  if (e.id !== "camera.look") { touchEvents.push(`${e.id} ${e.phase} ${r}`); if (touchEvents.length > 20) touchEvents.shift(); }
  return r;
}
function touchDispatchInner(e) {
  if (startup.status !== "ready" || mode !== "walk") return "rejected";
  if (e.id in touchMove) {
    if (e.phase === "start") { touchMove[e.id] = true; stopHeroBreathing(); resetShotFovOnUserMove(); }
    else if (e.phase === "stop") touchMove[e.id] = false;
    return "accepted";
  }
  if (e.id === "camera.look") {
    stopHeroBreathing();
    resetShotFovOnUserMove();
    player.yaw -= e.dx * TOUCH_LOOK;
    player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch - e.dy * TOUCH_LOOK));
    return "accepted";
  }
  if (e.id === "move.sprint") {
    if (e.phase === "hold") touchSprint = true;
    else if (e.phase === "stop") touchSprint = false;
    return "accepted"; // tap（閃避）本層沒有，按一下不做事
  }
  if (e.id === "world.interact") {
    if (e.target !== "ladder" || !touchInteractId) return "rejected";
    tryLadderInteract();
    return "accepted";
  }
  if (e.id === "ui.back") {
    document.getElementById("ui").classList.toggle("open");
    return "accepted";
  }
  return "unsupported";
}
async function mountTouchHud() {
  const base = new URL("../../shared/aincrad-hud/", import.meta.url).href;
  if (!document.querySelector("link[data-aincrad-hud]")) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = base + "hud.css";
    link.dataset.aincradHud = "";
    document.head.append(link);
  }
  const [{ createTouchHud }, { createActionBridge }] = await Promise.all([import(base + "hud.js"), import(base + "action-bridge.js")]);
  const bridge = createActionBridge({ dispatch: touchDispatch, reset: clearTouchInput });
  touchInteractId = null;
  return createTouchHud({ bridge, trapBack: false });
}
function syncTouchHud() {
  if (!TOUCH_HUD_ON) return;
  const want = mode === "walk";
  document.body.classList.toggle("th-on", want);
  if (want && !touchHud && !touchHudLoading) {
    touchHudLoading = mountTouchHud()
      .then((hud) => { if (mode === "walk") touchHud = hud; else hud.destroy(); })
      .catch((err) => { console.warn("共用觸控 HUD 載入失敗，改用無觸控按鈕的版本", err); document.body.classList.remove("th-on"); })
      .finally(() => { touchHudLoading = null; });
  } else if (!want && touchHud) {
    touchHud.destroy();
    touchHud = null;
    touchInteractId = null;
    clearTouchInput();
  }
}
// 測試用：__td.touch.events 記最近的派送（headless／DevTools 驗收）
const touchEvents = [];
window.__td.touch = { get hud() { return touchHud; }, move: touchMove, get sprint() { return touchSprint; }, events: touchEvents };
// 每幀呼叫：靠近爬梯時登記互動目標，離開就撤銷（只在狀態改變時動 DOM）
function syncTouchInteract(kind) {
  if (!touchHud) return;
  if (kind === touchInteractId) return;
  touchHud.unregisterInteract("ladder");
  touchInteractId = kind;
  if (kind === "down") touchHud.registerInteract({ id: "ladder", label: ["下探爬梯", "Climb down"], icon: "up" });
  else if (kind === "up") touchHud.registerInteract({ id: "ladder", label: ["返回懸橋", "Climb up"], icon: "up" });
}

// 焦點在表單控制項（文字欄、文字區、下拉選單、可編輯區）時，按鍵交給控制項，不當成遊戲操作
const isFormControl = (t) => Boolean(t && (["INPUT", "TEXTAREA", "SELECT", "OPTION"].includes(t.tagName) || t.isContentEditable));
addEventListener("keydown", (e) => {
  if (startup.status !== "ready" || document.querySelector(".sao-ls-overlay") || isFormControl(e.target)) return;
  if (e.isComposing || e.keyCode === 229) return; // 輸入法組字中
  // 按住的鍵被清掉後（失焦、解除鎖定），瀏覽器可能還在送同一個鍵的自動重複；要放開再按才算
  if (e.repeat && !keys[e.code]) return;
  stopHeroBreathing();
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    resetShotFovOnUserMove();
  }
  keys[e.code] = true;
  // 以下是按一次做一次的動作：按住時的自動重複和 Ctrl／Alt／Meta 組合鍵（瀏覽器快捷鍵）都不算。
  // 爬梯上下是兩個相反的動作，按住 F 時自動重複會讓角色下去又上來
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === "Digit1") togglePotion();
  if (e.code === "Digit2") {
    const sel = document.getElementById("selCloak");
    sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
  }
  if (e.code === "Digit3") toggleBroth();
  // 互動只用 F（RFC-0004 的 world.interact）；E 是 combat.skill（劍技），不拿來互動
  if (e.code === "KeyF") tryLadderInteract();
});
addEventListener("keyup", (e) => { keys[e.code] = false;});
// 解除滑鼠鎖定、視窗失焦或分頁隱藏時，瀏覽器不一定會送出按住鍵的 keyup（例如按住 W 時按 Esc），
// 角色會一直走下去。這三種情況一律清掉按住的鍵（步行自動測試用自己的 walkTestKeys，不受影響）
function releaseHeldKeys() {
  for (const key of Object.keys(keys)) delete keys[key];
}
let _wasPointerLocked = false;
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (_wasPointerLocked && !locked) releaseHeldKeys();
  _wasPointerLocked = locked;
});
addEventListener("blur", releaseHeldKeys);
// 焦點移進表單控制項時，之後的 keyup 可能被控制項吃掉，先放開按住的鍵
document.addEventListener("focusin", (e) => { if (isFormControl(e.target)) releaseHeldKeys(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseHeldKeys(); });
rebuildDistrictLabels();
ex.oninput = applyEx; applyEx();

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  resizeCloudTargets();
});
// 模型和區域資料都到齊後建碰撞，避免使用暫時的街區與道具配置。
let collisionReady = false;
const worldReady = Promise.all([modelReady, yamlReady]).then(() => {
  if (startup.status !== "loading") return;
  try {
    clearColliders("zone");
    for (const sh of collectColliders()) addCollider("zone", sh);
    buildGroundGrid(walkColliders, collectWalkables());
    if (!walkColliders.length || !groundGrid.tris || !world.shapes.length) throw new StartupError("world", "missing-collision");
    invalidateGround();
    collisionReady = true;
  } catch (error) {
    throw error instanceof StartupError ? error : new StartupError("world", "collision-failed", error);
  }
});
window.__td.colWorld = () => ({
  shapes: world.shapes.length, groups: [...new Set(world.shapes.map(s => s.group))],
  kinds: world.shapes.reduce((counts, s) => ((counts[s.kind] = (counts[s.kind] || 0) + 1), counts), {}),
  groundTriangles: groundGrid.tris, sources: groundGrid.sources.slice(),
});
let collisionLines = null;
window.__td.colDebug = (on) => {
  if (collisionLines) {
    scene.remove(collisionLines);
    collisionLines.geometry.dispose();
    collisionLines.material.dispose();
    collisionLines = null;
  }
  if (on) {
    collisionLines = debugLines(world.shapes);
    scene.add(collisionLines);
  }
  return Boolean(collisionLines);
};

function colliderDistance(shape, point) {
  const dx = point.x - shape.cx, dz = point.z - shape.cz;
  if (shape.kind === "circle") return Math.hypot(dx, dz) - shape.r;
  const c = Math.cos(shape.yaw ?? 0), s = Math.sin(shape.yaw ?? 0);
  return Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - shape.hx),
    Math.max(0, Math.abs(-dx * s + dz * c) - shape.hz));
}

// 從建築正面朝實體外牆移動，用同一個步行碰撞解算測距。
window.__td.colProbe = () => {
  const labels = new Set((runtime.zones.helios.townLayout?.blocks ?? [])
    .filter(b => b.id !== "ember-pavilion").map(b => b.name_zh ?? b.id));
  labels.add("卡蓮鍛造坊");
  return world.shapes.filter(shape => labels.has(shape.label)).map(shape => {
    const half = shape.kind === "circle" ? shape.r : shape.hz;
    const pos = new THREE.Vector3(shape.cx, EYE_H + 0.4, shape.cz + half + 1.5);
    let min = Infinity;
    for (let i = 0; i < 90; i++) {
      pos.z -= 0.04;
      resolveHorizontal(pos);
      min = Math.min(min, colliderDistance(shape, pos));
    }
    return { name: shape.label, min, at: pos.toArray() };
  });
};
let lastT = performance.now();

// 每幀重用的暫存向量（不在迴圈裡 new／clone）
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _move = new THREE.Vector3();
const _sunDirNow = new THREE.Vector3(), _shCenter = new THREE.Vector3(), _shX = new THREE.Vector3(), _shY = new THREE.Vector3(), _shZ = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0), _upZ = new THREE.Vector3(0, 0, 1), _clearColor = new THREE.Color();
// HUD 有變才寫 DOM。顏色和寬度瀏覽器會改寫成別的格式，所以記上次寫的值來比
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const setShown = (el, v) => { if (el.style.display !== v) el.style.display = v; };
const setCss = (el, prop, v) => { const k = `f80_${prop}`; if (el[k] === v) return; el[k] = v; el.style[prop] = v; };

// 陰影圖只在內容或視角變了才重畫。key＝視角和光的參數；still＝投影物的清單、可見性、數量；
// motion＝投影物的位移（NPC 走動、門）。low／mobile 只因位移重畫時最多每 4 幀一次
const shadowCache = { casters: [], geoms: -1, age: 0, frame: 0, key: "", still: 0, motion: 0 };
window.__td.shadowRedraws = 0;
function shadowNeedsRedraw(key) {
  const c = shadowCache;
  c.frame += 1;
  c.age += 1;
  if (renderer.info.memory.geometries !== c.geoms || c.age >= 60) { // 有新幾何（道具到貨），或每 60 幀重新收一次
    c.geoms = renderer.info.memory.geometries;
    c.age = 0;
    c.casters.length = 0;
    scene.traverse((o) => { if (o.isMesh && o.castShadow) c.casters.push(o); });
  }
  let still = c.casters.length, motion = 0;
  for (let i = 0; i < c.casters.length; i++) {
    const o = c.casters[i];
    let p = o;
    while (p && p.visible) p = p.parent;
    if (p) { still = (still * 31 + 1) | 0; continue; } // 自己或某一層上面是隱藏的
    still = (still * 31 + 2 + (o.isInstancedMesh ? o.count : 0)) | 0;
    if (o.isInstancedMesh) motion += o.instanceMatrix.version;
    const e = o.matrixWorld.elements;
    motion += e[0] + 3 * e[2] + 5 * e[5] + 7 * e[12] + 11 * e[13] + 13 * e[14];
  }
  const changed = key !== c.key || still !== c.still;
  const slow = TIER.tier === "low" || TIER.tier === "mobile";
  if (!changed && (motion === c.motion || (slow && c.frame % 4 !== 0))) return false;
  c.key = key;
  c.still = still;
  c.motion = motion;
  window.__td.shadowRedraws += 1;
  return true;
}

// 快取站定時的查詢，移動、落下或傳送後仍以實際腳底為準。
const groundCache = { valid: false, x: 0, z: 0, top: 0, hit: null };
function invalidateGround() { groundCache.valid = false; }
window.__td.invalidateGround = invalidateGround;
const maxSlopeCos = Math.cos(THREE.MathUtils.degToRad(PLAYER.slopeDeg));
function groundAt(x, z, footY) {
  const c = groundCache;
  const top = footY + PLAYER.step + 0.05;
  if (c.valid && c.x === x && c.z === z && c.top === top) return c.hit;
  c.valid = true;
  c.x = x;
  c.z = z;
  c.top = top;
  c.hit = groundFromGrid(x, z, top);
  return c.hit;
}
window.__td.groundAt = (x, z, eyeY = EYE_H + 1.3) => groundAt(x, z, eyeY - EYE_H)?.y ?? null;
window.__td.groundAtGrid = window.__td.groundAt;
// 只有玩家移動和重力分子步，場景動畫和警示燈每幀更新一次。
let warnRedOn = null;
let _colMs = 0;
window.__td.colTime = 0;
window.__td.glassTune = { day: [0.35, 0.23, 0.17], night: [0.085, 0.09, 0.14] }; // 便宜玻璃的顏色係數
function stepFrame(dt) {
  cloudUniforms.uTime.value += dt;
  const targetLampW = state.isDayMode ? 0.0 : 70.0;
  if (Math.abs(TD_LIGHT.uTdLampW.value - targetLampW) > 0.001) {
    const stepW = (70.0 / 2.0) * dt;
    if (TD_LIGHT.uTdLampW.value < targetLampW) TD_LIGHT.uTdLampW.value = Math.min(targetLampW, TD_LIGHT.uTdLampW.value + stepW);
    else TD_LIGHT.uTdLampW.value = Math.max(targetLampW, TD_LIGHT.uTdLampW.value - stepW);
    syncLampNightVisuals(TD_LIGHT.uTdLampW.value / 70.0);
  }
  const _tM0 = performance.now();
  updateMotion(dt);
  if (window.__td) window.__td.motionMs = performance.now() - _tM0;
  if (townWarnLightsMesh && townWarnRedIndices.length > 0 && townWarnLightsMesh.instanceColor) {
    const redOn = (cloudUniforms.uTime.value % 1.0) < 0.5;
    if (redOn !== warnRedOn) { // 亮暗切換時才寫、才上傳
      warnRedOn = redOn;
      const col = redOn ? TOWN_RED_ON_COLOR : TOWN_RED_OFF_COLOR;
      for (let k = 0; k < townWarnRedIndices.length; k++) {
        townWarnLightsMesh.setColorAt(townWarnRedIndices[k], col);
      }
      townWarnLightsMesh.instanceColor.needsUpdate = true;
    }
  }
  windClock = (windClock + dt) % 40.0;
  const revSign = (windClock < 20.0) ? 1.0 : -1.0;
  const curWindSpd = (window.__audioState && window.__audioState.windSpeed) ? window.__audioState.windSpeed : 20.0;
  const driftRate = (curWindSpd * 0.0011) * dt * revSign;
  cloudUniforms.uCloudOffset.value.x += 0.92 * driftRate;
  cloudUniforms.uCloudOffset.value.y += 0.38 * driftRate;
  cloudUniforms.uWindDir.value.set(0.92 * revSign, 0.38 * revSign);
  if (state.falconAlertRem > 0) state.falconAlertRem = Math.max(0, state.falconAlertRem - dt);
  if (state.manualGustRem > 0) state.manualGustRem = Math.max(0, state.manualGustRem - dt);
  if (state.gustPrecursorRem > 0) state.gustPrecursorRem = Math.max(0, state.gustPrecursorRem - dt);
  if (state.clangEnvRem > 0) state.clangEnvRem = Math.max(0, state.clangEnvRem - dt);
  state.clangCooldown -= dt;
  if (state.clangCooldown <= 0) {
    triggerMetallicClang();
    state.clangCooldown = 8.0 + Math.random() * 22.0;
  }

  if (windLines.visible) {
    const arr = windGeo.attributes.position.array;
    for (let i = 0; i < WIND_N; i++) {
      const w = windData[i];
      w.x += 0.92 * w.spd * dt;
      w.z += 0.38 * w.spd * dt;
      if (w.x > 1180 || w.z > 1250) { w.x = -1180; w.z = ((i * 7919) % 2300) - 1150; }
      const idx = i * 6;
      arr[idx] = w.x; arr[idx + 1] = w.y; arr[idx + 2] = w.z;
      arr[idx + 3] = w.x - 0.92 * w.len; arr[idx + 4] = w.y; arr[idx + 5] = w.z - 0.38 * w.len;
    }
    windGeo.attributes.position.needsUpdate = true;
  }

}

// 玩家移動、重力、掉出世界。每個子步一次
function stepWalk(dt) {
  if (mode !== "walk") return;
  const _tC0 = performance.now();

  // 步行自動測試期間只看測試自己的按鍵，玩家的鍵盤和觸控不影響路線
  const K = walkTestActive ? walkTestKeys : keys;
  const tMove = walkTestActive ? NO_TOUCH_MOVE : touchMove;
  const speed = (K["ShiftLeft"] || K["ShiftRight"] || (!walkTestActive && touchSprint)) ? RUN_SPEED : WALK_SPEED;
  const fwd = _fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const move = _move.set(0, 0, 0);
  if (K["KeyW"] || K["ArrowUp"] || tMove["move.forward"]) move.add(fwd);
  if (K["KeyS"] || K["ArrowDown"] || tMove["move.back"]) move.sub(fwd);
  if (K["KeyD"] || K["ArrowRight"] || tMove["move.right"]) move.add(right);
  if (K["KeyA"] || K["ArrowLeft"] || tMove["move.left"]) move.sub(right);
  const oldX = player.pos.x, oldZ = player.pos.z, footY = player.pos.y - EYE_H;
  const moving = move.lengthSq() > 0;
  window.__td.colHit = null;
  if (moving) {
    state._tdHoverLock = false;
    move.normalize().multiplyScalar(speed * dt);
    player.pos.add(move);
    state.walkTimer += dt;
    // 鏡頭轉向時，近平面的兩側仍要在牆外；超寬畫面才需加大水平保護。
    const halfWidth = camera.near * camera.aspect * Math.tan(THREE.MathUtils.degToRad(25));
    const radius = Math.max(PLAYER.radius, Math.hypot(camera.near, halfWidth) + 0.025);
    window.__td.colHit = resolveHorizontal(player.pos, radius);
  }

  if (state._tdHoverLock) {
    player.velY = 0;
  } else if (collisionReady) {
    let ground = groundAt(player.pos.x, player.pos.z, footY);
    if (moving && ground && ground.y > footY + 1e-7
      && (ground.y - footY > PLAYER.step + 1e-7 || ground.slope < maxSlopeCos)) {
      window.__td.colHit = ground.source;
      player.pos.x = oldX;
      player.pos.z = oldZ;
      ground = groundAt(oldX, oldZ, footY);
    }
    window.__td.groundSrc = ground?.source ?? null;
    const maxRise = moving ? PLAYER.step : PLAYER.step + 0.05;
    if (ground && ground.y - footY >= -PLAYER.step && ground.y - footY <= maxRise
      && (player.velY === 0 || ground.y >= footY)) {
      player.pos.y = ground.y + EYE_H;
      player.velY = 0;
    } else {
      player.velY -= GRAVITY * dt;
      player.pos.y += player.velY * dt;
      if (ground && ground.y <= footY && player.pos.y <= ground.y + EYE_H) {
        player.pos.y = ground.y + EYE_H;
        player.velY = 0;
      }
    }
  }

  if (player.pos.y - EYE_H < -100) {
    const sp = spawnPoints.gate;
    player.pos.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    player.velY = 0;
    invalidateGround();
    showToast("墜入雲海！已傳送回轉移門廣場");
  }
  _colMs += performance.now() - _tC0;
}

let advanceWalkTest = null;
let walkTestActive = false;
async function withWalkTest(run) {
  if (!collisionReady) throw new Error("碰撞世界尚未載入");
  if (walkTestActive) throw new Error("已有步行測試執行中");
  const saved = {
    mode, position: player.pos.clone(), vy: player.velY, yaw: player.yaw, pitch: player.pitch,
    cameraPosition: camera.position.clone(), cameraRotation: camera.rotation.clone(),
    hover: state._tdHoverLock, timer: state.walkTimer, time: _colMs,
    groundSrc: window.__td.groundSrc, hit: window.__td.colHit,
  };
  const clearKeys = () => { for (const key of Object.keys(walkTestKeys)) delete walkTestKeys[key]; };
  walkTestActive = true;
  mode = "walk";
  applyCameraNear();
  clearKeys();
  walkTestKeys.KeyW = true;
  try {
    return await run();
  } finally {
    advanceWalkTest = null;
    walkTestActive = false;
    mode = saved.mode;
    clearKeys();
    player.pos.copy(saved.position);
    player.velY = saved.vy;
    player.yaw = saved.yaw;
    player.pitch = saved.pitch;
    camera.position.copy(saved.cameraPosition);
    camera.rotation.copy(saved.cameraRotation);
    state._tdHoverLock = saved.hover;
    state.walkTimer = saved.timer;
    _colMs = saved.time;
    window.__td.groundSrc = saved.groundSrc;
    window.__td.colHit = saved.hit;
    invalidateGround();
    applyCameraNear();
  }
}

function startWalkTest([x, z, y], speed) {
  player.pos.set(x, y + EYE_H, z);
  player.velY = 0;
  player.pitch = 0;
  state._tdHoverLock = false;
  walkTestKeys.ShiftLeft = speed === RUN_SPEED;
  invalidateGround();
}

window.__td.walkTest = (routeName, { realtime = !TD_FREEZE } = {}) => {
  const routes = collectRoutes();
  if (!Object.hasOwn(routes, routeName)) throw new Error("找不到路線：" + routeName);
  const points = routes[routeName];
  return withWalkTest(async () => {
    const results = [];
    for (const speed of [WALK_SPEED, RUN_SPEED]) {
      startWalkTest(points[0], speed);
      const walk = followWalkRoute(points, speed, player, stepWalk, solidAt, EYE_H);
      let next = walk.next();
      if (realtime) {
        await new Promise((resolve, reject) => {
          advanceWalkTest = dt => {
            if (next.done) return;
            try {
              next = walk.next(dt);
              if (next.done) resolve();
            } catch (error) {
              reject(error);
            }
          };
        });
      } else {
        while (!next.done) next = walk.next(1 / 60);
      }
      results.push(next.value);
    }
    return { route: routeName, points, results };
  });
};
window.__td.walkProbes = () => withWalkTest(() => {
  const probes = collectWalkProbes(world.shapes, runtime.zones.helios.townLayout?.blocks ?? []);
  return probes.map(probe => {
    startWalkTest(probe[2], WALK_SPEED);
    return runWalkProbe(probe, player, stepWalk, solidAt, () => window.__td.colHit, EYE_H, WALK_SPEED);
  });
});
window.__td.walkPassages = () => withWalkTest(() => repairedPassages.map(([id, name, points]) => {
  startWalkTest(points[0], WALK_SPEED);
  const walk = followWalkRoute(points, WALK_SPEED, player, stepWalk, solidAt, EYE_H);
  let next = walk.next();
  while (!next.done) next = walk.next(1 / 60);
  return { id, name, points, result: next.value };
}));
window.__td.scaleAudit = () => scaleAudit(runtime, HALL, { eyeHeight: EYE_H, targetEye: PLAYER.eye });

// 藥水、湯、失溫計。每幀一次用整幀的 dt
function stepStatus(dt) {
  if (mode !== "walk") return;
  if (state.potionRem > 0) {
    state.potionRem = Math.max(0, state.potionRem - dt);
    if (state.potionRem === 0) document.getElementById("btnPotion").classList.remove("active");
  }
  if (state.brothRem > 0) {
    state.brothRem = Math.max(0, state.brothRem - dt);
    if (state.brothRem === 0) document.getElementById("btnBroth").classList.remove("active");
  }

  const mx = player.pos.x, my = -player.pos.z, mz = player.pos.y - EYE_H;
  const zInfo = detectSubZone(mx, my, mz);
  const nearLitBrazier = state.braziersLit && outerBrazierCenters.some((b) => Math.hypot(mx - b.mx, my - b.my) <= runtime.warm.brazierRadius);
  let rate = 1.0;
  if (zInfo.id === runtime.zones.helios.subId) {
    rate = runtime.warm.townRate;
  } else if (nearLitBrazier) {
    rate = runtime.warm.brazierRate;
  } else if (state.potionRem > 0) {
    rate = 0.0;
  } else {
    const cloakMult = parseFloat(document.getElementById("selCloak").value);
    if (cloakMult < 1) rate *= cloakMult;
    if (state.brothRem > 0) rate *= 0.5;
    if (state.braziersLit && zInfo.id === runtime.zones.walkway.subId) rate *= 0.5;
  }
  hypo = Math.max(0, Math.min(720, hypo + rate * dt));
  window.__lastHypoRate = rate;
}

// 一幀的模擬。動畫等用整幀 dt 一次；玩家移動和重力照 50 ms 以內分子步；狀態（失溫等）一次
function runSim(subDt, steps) {
  _colMs = 0;
  stepFrame(subDt * steps);
  if (advanceWalkTest) {
    for (let i = 0; i < steps; i++) advanceWalkTest(subDt);
  } else {
    for (let i = 0; i < steps; i++) stepWalk(subDt);
    stepStatus(subDt * steps);
  }
  window.__td.colTime = _colMs;
}
window.__td.runSim = (rawDt) => { const n = Math.max(1, Math.ceil(rawDt / 0.05)); runSim(rawDt / n, n); }; // 量測用：自己指定 dt 推進模擬

let fpsFrames = 0;
let fpsAccum = 0;
let lowFpsAccum = 0;
let lastWallFps = 60;
if (hudPerf && _tdShowPerfHud) {
  hudPerf.style.display = "block";
}
const _sunProj = new THREE.Vector3();
let lastSceneRenderInfo = { calls: 0, triangles: 0 }; // 比對兩次載入的 uniform 用（除錯）
renderer.setAnimationLoop((now) => {
  if (!state.worldReadyToDraw) { lastT = now; return; } // 著色器編好之前只有載入畫面
  if (state.knownPrograms) warnLatePrograms();
  const rawDt = TD_FREEZE ? 1 / 60 : Math.min((now - lastT) / 1000, 1.0);
  lastT = now;
  fpsFrames += 1;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    lastWallFps = fps;
    window.__td.perf.wallFps = fps;
    setText(hudFps, `${fps} fps`);
    setCss(hudFps, "color", fps >= 45 ? "#7ee787" : "#ffb347");
    if (hudRender) {
      const ri = lastSceneRenderInfo;
      setText(hudRender, `渲染：${ri.calls} calls · ${(ri.triangles / 1000).toFixed(1)}k tris · aniso ${window.__td.anisotropy || 8}× · MSAA ${window.__td.sceneSamples || 0}×`);
    }
    if (hudPerf && _tdShowPerfHud) {
      const gMs = window.__td.perf.gpuMs;
      setText(hudPerf, `GPU ${gMs !== null ? gMs.toFixed(1) : "--"} ms · ${_tdGpuRendererName}`);
    }
    const gateEnabled = !TD_FREEZE && !_tdGateDisabledByUrl && !_tdManualQualityChosen && document.visibilityState === "visible" && state.cloudQuality !== "off" && now > 10000;
    const gpuMsNow = window.__td.perf.gpuMs;
    const overBudget = (_tdGpuExt && gpuMsNow !== null)
      ? (gpuMsNow > 22.0)
      : (fps < 40 && document.hasFocus() && !navigator.webdriver);
    if (gateEnabled && overBudget) {
      lowFpsAccum += fpsAccum;
      if (lowFpsAccum >= 5.0) {
        const order = ["high", "medium", "low"]; // 最低降到 low
        const nextIdx = Math.min(order.length - 1, order.indexOf(state.cloudQuality) + 1);
        if (order[nextIdx] !== state.cloudQuality) {
          const prevQ = state.cloudQuality;
          state.skyQualityHeld ??= f80Sky.qualityName; // 自動降級不換天空畫質
          state.cloudQuality = order[nextIdx];
          state.cloudAutoDowngraded = true;
          document.getElementById("selCloudQuality").value = state.cloudQuality;
          resizeCloudTargets();
          const p = CLOUD_PRESETS[state.cloudQuality];
          cloudRayMat.uniforms.uSteps.value = p.steps;
          cloudRayMat.uniforms.uLightSteps.value = p.lightSteps;
          shaftMat.uniforms.uShaftSteps.value = p.shaftSteps || 0;
          shaftMat.uniforms.uShaftMax.value = p.shaftMax || 120.0;
          compositeMat.uniforms.uGodRaySamples.value = p.godSamples;
          window.__td.perf.downgrades.push({
            t: Number((now / 1000).toFixed(2)),
            from: prevQ,
            to: state.cloudQuality,
            gpuMs: gpuMsNow,
            wallFps: fps,
          });
          const msLabel = gpuMsNow !== null ? `${gpuMsNow.toFixed(1)} ms` : `${fps} fps`;
          showToast(`GPU 每幀 ${msLabel}，已將雲海品質降為「${state.cloudQuality}」`, "rgba(120, 82, 24, 0.92)");
        }
        lowFpsAccum = 0;
      }
    } else {
      lowFpsAccum = 0;
    }
    fpsFrames = 0;
    fpsAccum = 0;
  }
  const steps = Math.max(1, Math.ceil(rawDt / 0.05));
  const subDt = TD_FREEZE ? 0 : rawDt / steps;
  if (TD_FREEZE) cloudUniforms.uTime.value = TD_FREEZE_T;
  runSim(subDt, steps);
  updateDrawDistance(rawDt);

  const cw = windClock < 20.0;
  const rem = cw ? (20.0 - windClock) : (40.0 - windClock);
  setText(hudWindCycle, (cw ? "順時針" : "逆時針") + ` · ${rem.toFixed(1)} s` + (rem <= 3.0 ? " ⚠ 洩氣哨音！" : ""));
  setCss(hudWindCycle, "color", rem <= 3.0 ? "#ffb347" : "#a8d8ff");

  if (mode === "walk" && state._heroBreathing && !_heroInputDone && !TD_FREEZE) { // freeze 時不做呼吸機位（用 performance.now）
    const bt = performance.now() * 0.001;
    player.yaw = -0.304 + 0.010 * Math.sin(bt * 0.21);
    player.pitch = 0.0645 + 0.004 * Math.sin(bt * 0.17);
  }
  if (mode === "walk") {
    camera.position.copy(player.pos);
    camera.rotation.order = "YXZ";
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    camera.rotation.z = 0;

    const mx = player.pos.x, my = -player.pos.z, mz = player.pos.y - EYE_H;
    const zInfo = detectSubZone(mx, my, mz);
    setText(hudPos, `x=${mx.toFixed(1)}, y=${my.toFixed(1)}, z=${mz.toFixed(1)} m`);
    setText(hudZone, zInfo.label);
    setText(hudWeather, formatWeather(zInfo.id));
    setText(hudTimer, `${state.walkTimer.toFixed(1)} s`);

    const bl = runtime.zones.blindspot;
    const nearLadder = Math.hypot(mx - bl.ladderX, my - bl.ladderY) <= 10.0 && mz > -5;
    const inBlind = zInfo.id === bl.subId;
    syncTouchInteract(nearLadder ? "down" : inBlind ? "up" : null);
    if (nearLadder) {
      setText(interactPrompt, touchHud ? `點「下探爬梯」沿 15 m 維修爬梯進入「${bl.name}」室內` : `按 [F] 沿 15 m 維修爬梯下探「${bl.name}」室內`);
      setShown(interactPrompt, "block");
    } else if (inBlind) {
      setText(interactPrompt, touchHud ? "點「返回懸橋」沿維修爬梯回到「星穹觀測懸橋」" : "按 [F] 沿維修爬梯返回「星穹觀測懸橋」");
      setShown(interactPrompt, "block");
    } else if (Math.hypot(mx - 0.0, my - (-1218.0)) <= 4.0) {
      setText(interactPrompt, "未完名冊青銅鉚釘名板（懸橋盡頭）");
      setShown(interactPrompt, "block");
    } else {
      setShown(interactPrompt, "none");
    }

    const nearLitBrazier = state.braziersLit && outerBrazierCenters.some((b) => Math.hypot(mx - b.mx, my - b.my) <= runtime.warm.brazierRadius);
    const activeLabels = [];
    if (zInfo.id === runtime.zones.helios.subId) {
      activeLabels.push(`暖爐防風圈(${runtime.warm.townRate}/s)` + (tdHallBlend(mx, my) > 0.5 ? "・餘燼亭室內（無風）" : ""));
    } else if (nearLitBrazier) {
      activeLabels.push(`暖爐防風圈(${runtime.warm.brazierRate}/s)`);
    } else if (state.potionRem > 0) {
      activeLabels.push(`抗低壓藥劑(×0, ${Math.ceil(state.potionRem)}s)`);
    } else {
      const cloakMult = parseFloat(document.getElementById("selCloak").value);
      if (cloakMult < 1) activeLabels.push(`披風(×${cloakMult})`);
      if (state.brothRem > 0) activeLabels.push(`熱湯(×0.5, ${Math.ceil(state.brothRem)}s)`);
      if (state.braziersLit && zInfo.id === runtime.zones.walkway.subId) activeLabels.push("三爐棧道(×0.5)");
    }
    const rate = window.__lastHypoRate ?? 0;
    setText(hudHypo, `${hypo.toFixed(1)} / 720` + (hypo >= 720 ? " ⚠失溫低壓" : ""));
    setCss(hudHypo, "color", hypo >= 720 ? "#ff6b6b" : "#d6e4f2");
    setText(hudRate, (rate >= 0 ? "+" : "") + rate.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") + "/s");
    setCss(hypoBar, "width", `${((hypo / 720) * 100).toFixed(2)}%`);
    setText(hudBuffs, "防護：" + (activeLabels.length ? activeLabels.join(" · ") : "無"));
    updateAcousticState(zInfo.id, rem, mx, my);
  } else {
    controls.update();
    const mx = controls.target.x, my = -controls.target.z, mz = controls.target.y;
    const zInfo = detectSubZone(mx, my, mz);
    setText(hudPos, `x=${mx.toFixed(1)}, y=${my.toFixed(1)}, z=${mz.toFixed(1)} m`);
    setText(hudZone, zInfo.label);
    setText(hudWeather, formatWeather(zInfo.id));
    updateAcousticState(zInfo.id, rem, mx, my);
  }
  const refLod = (mode === "walk") ? player.pos : controls.target;
  updateGroundDetailLOD(refLod.x, refLod.z);

  // 以相機／目標為中心、品質分級與 texel 對齊的陰影貼圖
  // 天空更新（截圖鎖定時，雲帶漂移、閃爍、時間全部停住）；之後換算成本層的光照
  const skyDt = state.f80SkyLocked ? 0 : rawDt;
  const skyQ = state.skyQualityHeld ?? F80_SKY_Q[state.cloudQuality];
  if (f80Sky.qualityName !== skyQ) f80Sky.setQuality(skyQ);
  f80Sky.update(f80Clock.tick(skyDt), skyDt);
  f80SkyApply();
  { // 白天整個關掉主城光暈（白天每個像素算完都丟掉）。揭幕前（state.knownPrograms 還沒有）不關，免得第一次轉夜晚才編 program
    const halo = window.__td._haloMesh, hm = window.__td._haloMat;
    if (halo && hm) halo.visible = !state.knownPrograms || hm.uniforms.uNight.value > 0.001;
  }
  const cheapGlass = heliosDomeGroup?.userData.glassMat; // 便宜的穹頂玻璃。白天是霧色的一小部分，夜晚是固定的微亮藍灰（原本被主城的燈打亮），中間照 dayW 內插
  if (cheapGlass) {
    const gt = window.__td.glassTune, w = state.dayW ?? 1, fc = f80Sky.lighting.fogColor;
    cheapGlass.color.setRGB(fc.r * gt.day[0] * w + gt.night[0] * (1 - w), fc.g * gt.day[1] * w + gt.night[1] * (1 - w), fc.b * gt.day[2] * w + gt.night[2] * (1 - w));
  }
  {
    const tm = f80Clock.time, txt = `${String(tm.hh).padStart(2, "0")}:${String(tm.mm).padStart(2, "0")}` + (state.f80SkyLocked ? "（鎖定）" : f80Clock.following ? "（現實）" : "");
    const hv = document.getElementById("skyHourVal");
    if (hv.textContent !== txt) { hv.textContent = txt; if (document.activeElement?.id !== "skyHour") document.getElementById("skyHour").value = String(tm.hours); }
  }
  if (!state.f80SkyLocked) {
    const elNow = (Math.asin(Math.min(1, Math.max(-1, f80Sky.lighting.sunDir.y))) * 180) / Math.PI;
    if (state.isDayMode && elNow < -4) setDayNight(false);
    else if (!state.isDayMode && elNow > -2) setDayNight(true);
  }
  const sunDirNow = _sunDirNow.copy(f80Sky.lighting.keyDir);
  const elRadSh = Math.asin(Math.min(1, Math.max(-1, sunDirNow.y)));
  const shDist = Math.min(3000.0, 300.0 / Math.max(Math.sin(elRadSh), 0.1));
  const isWalkSh = (mode === "walk");
  const effShQ = window.__td?._debugSaved ? window.__td._debugSaved.cloudQuality : state.cloudQuality;
  // castShadow 一變所有表面 shader 都要重編，固定開著；low 檔走路改成不更新陰影圖並清成全亮
  const shTierHalf = TIER_CFG?.walkShadowHalf; // mobile 檔
  const shUpdate = !(isWalkSh && effShQ === "low" && !shTierHalf);
  const shHalf = isWalkSh ? (shTierHalf ?? (effShQ === "high" ? 200.0 : 140.0)) : 450.0;
  const shMapSize = (isWalkSh && effShQ === "high") ? 2048 : 1024;
  if (sunLight.shadow.mapSize.x !== shMapSize) {
    sunLight.shadow.mapSize.set(shMapSize, shMapSize);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }
  sunLight.shadow.autoUpdate = false; // 要重畫時才設 needsUpdate（見下面）
  if (shUpdate) sunLight.userData.f80Cleared = null;
  else if (!sunLight.shadow.map) sunLight.shadow.needsUpdate = true; // 先建出陰影圖
  else if (sunLight.userData.f80Cleared !== sunLight.shadow.map) {
    const cc = renderer.getClearColor(_clearColor), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(sunLight.shadow.map);
    renderer.setClearColor(0xffffff, 1); // 深度 1＝最遠，看起來沒有陰影
    renderer.clear();
    renderer.setClearColor(cc, ca);
    sunLight.userData.f80Cleared = sunLight.shadow.map;
    shadowCache.key = ""; // 清掉之後要恢復更新時一定重畫
  }
  const shCenter = isWalkSh
    ? _shCenter.set(player.pos.x, 0, player.pos.z)
    : _shCenter.copy(controls.target);
  const shTexel = (2.0 * shHalf) / shMapSize;
  const shUp = Math.abs(sunDirNow.y) > 0.99 ? _upZ : _upY;
  const shZ = _shZ.copy(sunDirNow).normalize();
  const shX = _shX.crossVectors(shUp, shZ).normalize();
  const shY = _shY.crossVectors(shZ, shX);
  const shU = Math.round(shCenter.dot(shX) / shTexel) * shTexel;
  const shV = Math.round(shCenter.dot(shY) / shTexel) * shTexel;
  const shW = shCenter.dot(shZ);
  shCenter.copy(shX).multiplyScalar(shU).addScaledVector(shY, shV).addScaledVector(shZ, shW);
  sunLight.target.position.copy(shCenter);
  sunLight.target.updateMatrixWorld();
  sunLight.position.copy(shCenter).addScaledVector(sunDirNow, shDist);
  const shFar = shDist + 300.0;
  const sc = sunLight.shadow.camera;
  if (sc.left !== -shHalf || sc.far !== shFar) {
    sc.left = -shHalf; sc.right = shHalf; sc.top = shHalf; sc.bottom = -shHalf;
    sc.near = 1.0; sc.far = shFar;
    sc.updateProjectionMatrix();
  }
  sunLight.shadow.bias = -0.04 / (shFar - 1.0);
  sunLight.shadow.normalBias = 0.6 * shTexel;
  if (shUpdate) {
    const key = `${Math.round(shU / shTexel)},${Math.round(shV / shTexel)},${shHalf},${shMapSize},${Math.round(shFar)},` +
      `${sunDirNow.x.toFixed(3)},${sunDirNow.y.toFixed(3)},${sunDirNow.z.toFixed(3)}`;
    const redraw = shadowNeedsRedraw(key) || !sunLight.shadow.map;
    if (redraw && !(TD_OFF.has("shadow") && sunLight.shadow.map)) sunLight.shadow.needsUpdate = true;
  }
  TD_LIGHT.uTdF81On.value = (mode === "walk" && f81Node && f81Node.visible) ? 1.0 : 0.0;

  const curPreset = CLOUD_PRESETS[state.cloudQuality] || CLOUD_PRESETS.medium;
  window.__cloudState = {
    quality: state.cloudQuality,
    steps: curPreset.steps,
    resScale: curPreset.resScale,
    windDir: [Number(cloudUniforms.uWindDir.value.x.toFixed(3)), Number(cloudUniforms.uWindDir.value.y.toFixed(3))],
    cloudOffset: [Number(cloudUniforms.uCloudOffset.value.x.toFixed(4)), Number(cloudUniforms.uCloudOffset.value.y.toFixed(4))],
    autoDowngraded: state.cloudAutoDowngraded,
    sunElevationDeg,
    f81CeilingVisible: Boolean(f81Node && f81Node.visible),
  };

  pollGpuTimerQueries();
  state._tdPerfFrameIdx++;
  window.__td.frameNo = state._tdPerfFrameIdx;
  let _activeGpuQuery = null;
  if (_tdGpuExt && _tdGl && (state._tdPerfFrameIdx % 4 === 0) && _tdGpuPendingQueries.length < 3) {
    _activeGpuQuery = _tdGl.createQuery();
    if (_activeGpuQuery) _tdGl.beginQuery(_tdGpuExt.TIME_ELAPSED_EXT, _activeGpuQuery);
  }
  applyTdOff();
  applyCameraNear();
  const isDbgRender = Boolean(window.__td?.debugMode) || TD_LIGHT.uTdDbgLight.value > 0;
  if (townPropsGroup) {
    townPropsGroup.visible = (window.__td?.post?.props !== false);
    if (townPropsGroup.visible && window.__td?.updatePropLod) window.__td.updatePropLod(false);
  }
  if (isDbgRender) {
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    lastSceneRenderInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  } else {
    const pp = POST_PRESETS[state.cloudQuality] || POST_PRESETS.medium;
    const pFlags = window.__td.post || {};
    const curCp = CLOUD_PRESETS[state.cloudQuality] || CLOUD_PRESETS.medium;
    const shaftOn = (pFlags.shaft !== false && state.isDayMode && (curCp.shaftSteps || 0) > 0 && state.cloudQuality !== "off");
    shaftMat.uniforms.uShaftSteps.value = shaftOn ? (curCp.shaftSteps || 0) : 0;
    shaftMat.uniforms.uShaftMax.value = curCp.shaftMax || 120.0;
    compositeMat.uniforms.uShaftOn.value = shaftOn ? 1.0 : 0.0;
    if ("sun" in pFlags) sunLight.visible = (pFlags.sun !== false);
    compositeMat.uniforms.uAoTaps.value = pp.aoTaps;
    compositeMat.uniforms.uAoOn.value = (pFlags.ao !== false && pp.aoTaps > 0) ? 1.0 : 0.0;
    compositeMat.uniforms.uBloomOn.value = (pFlags.bloom !== false && pp.bloom > 0) ? 1.0 : 0.0;
    compositeMat.uniforms.uGradeOn.value = (pFlags.grade !== false && pp.grade > 0) ? 1.0 : 0.0;
    compositeMat.uniforms.uCloudOn.value = (state.cloudQuality !== "off" && !TD_OFF.has("cloudsea")) ? 1.0 : 0.0;
    compositeMat.uniforms.uStretch.value.set(2.0 / camera.projectionMatrix.elements[0], 2.0 / camera.projectionMatrix.elements[5]);
    setMoodWeights(moodUniforms, { dusk: state.isDayMode ? state.duskT : 1.0, dawn: 0, warning: Number(pFlags.warning || 0) });
    const winOnVal = (pFlags.windows !== false) ? 1.0 : 0.0;
    for (const m of allSurfaceMats) {
      if (m.userData?.tdUniforms?.uTdWinPost) m.userData.tdUniforms.uTdWinPost.value = winOnVal;
    }

    camera.updateMatrixWorld();
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    lastSceneRenderInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    if (TD_OFF.has("post")) { // 跳過整個後製鏈
      blitScene.children[0].material.uniforms.uTex.value = sceneRT.texture;
      renderer.setRenderTarget(null);
      renderer.render(blitScene, postCam);
    } else {

    if (compositeMat.uniforms.uBloomOn.value > 0.5 && pp.bloomMips > 0) {
      renderBloomChain(pp.bloomMips);
    }

    const cloudPass = state.cloudQuality !== "off" && !TD_OFF.has("cloudsea");
    const cloudDue = cloudPass && cloudPassDue(); // low／mobile 隔幀才畫雲，沒畫的幀合成沿用上一張
    if (cloudPass) {
      state.cloudFrame += 1;
      const camMoved = (window._prevCamPos && (window._prevCamPos.distanceToSquared(camera.position) > 0.05 || Math.abs(window._prevCamQuatDot - Math.abs(camera.quaternion.dot(window._prevCamQuat))) > 0.0002));
      if (!window._prevCamPos) {
        window._prevCamPos = camera.position.clone();
        window._prevCamQuat = camera.quaternion.clone();
        window._prevCamQuatDot = 1.0;
      } else if (cloudDue) { // 比的是「上一次畫雲」到現在的移動量
        window._prevCamPos.copy(camera.position);
        window._prevCamQuat.copy(camera.quaternion);
        window._prevCamQuatDot = 1.0;
      }
      cloudRayMat.uniforms.uTemporalBlend.value = camMoved ? 0.08 : 0.42;
      cloudRayMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      cloudRayMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
      cloudRayMat.uniforms.uCamPos.value.copy(camera.position);
      cloudRayMat.uniforms.uFrame.value = state.cloudFrame;
      cloudRayMat.uniforms.uPrevCloudTex.value = state.cloudPrevRT.texture;
      cloudRayMat.uniforms.uHasShadow.value = (sunLight.castShadow && sunLight.shadow.map) ? 1.0 : 0.0;
      if (sunLight.shadow.map) cloudRayMat.uniforms.uShadowMap.value = sunLight.shadow.map.texture;
      cloudRayMat.uniforms.uShadowMatrix.value.copy(sunLight.shadow.matrix);
      if (cloudDue) {
        renderer.setRenderTarget(state.cloudRT);
        renderer.render(cloudQuadScene, postCam);
      }

      if (cloudDue && compositeMat.uniforms.uShaftOn.value > 0.5) {
        shaftMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
        shaftMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
        shaftMat.uniforms.uCamPos.value.copy(camera.position);
        shaftMat.uniforms.uFrame.value = state.cloudFrame;
        shaftMat.uniforms.uPrevShaftTex.value = state.shaftPrevRT.texture;
        shaftMat.uniforms.uShaftBlend.value = !state._hasPrevViewProj ? 0.0 : (camMoved ? 0.70 : 0.90);
        shaftMat.uniforms.uPrevViewProj.value.copy(_prevViewProj);
        shaftMat.uniforms.uHasShadow.value = (sunLight.visible && sunLight.castShadow && sunLight.shadow.map) ? 1.0 : 0.0;
        if (sunLight.shadow.map) shaftMat.uniforms.uShadowMap.value = sunLight.shadow.map.texture;
        shaftMat.uniforms.uShadowMatrix.value.copy(sunLight.shadow.matrix);
        renderer.setRenderTarget(state.shaftRT);
        renderer.render(shaftQuadScene, postCam);
        compositeMat.uniforms.uShaftTex.value = state.shaftRT.texture;
      }

      _sunProj.copy(f80Sky.lighting.sunDir).multiplyScalar(5000).add(camera.position).project(camera);
      const sunVis = (_sunProj.z < 1.0 && Math.abs(_sunProj.x) <= 1.35 && Math.abs(_sunProj.y) <= 1.35) ? 1.0 : 0.0;
      let sunVisF81 = 1.0;
      if (TD_LIGHT.uTdF81On.value > 0.5 && camera.position.y <= 245.5 && cloudUniforms.uSunDir.value.y >= 0.01) {
        sunVisF81 = tdF81SunVisJS(camera.position, cloudUniforms.uSunDir.value);
      }
      compositeMat.uniforms.uSunUV.value.set(_sunProj.x * 0.5 + 0.5, _sunProj.y * 0.5 + 0.5);
      compositeMat.uniforms.uSunVisible.value = sunVis * sunVisF81;
      if (cloudDue) compositeMat.uniforms.uCloudTex.value = state.cloudRT.texture; // 沒畫的幀不動：它還指著上一次畫好的那張
    }

    compositeMat.uniforms.uInvView.value.copy(camera.matrixWorld);
    compositeMat.uniforms.uCamPos.value.copy(camera.position);
    compositeMat.uniforms.uFrame.value = state.cloudFrame;
    renderer.setRenderTarget(null);
    renderer.render(compositeScene, postCam);

    if (state.cloudQuality !== "off" && (cloudDue || !cloudPass)) {
      const tmpRT = state.cloudPrevRT;
      state.cloudPrevRT = state.cloudRT;
      state.cloudRT = tmpRT;
      if (compositeMat.uniforms.uShaftOn.value > 0.5) {
        const tmpS = state.shaftPrevRT;
        state.shaftPrevRT = state.shaftRT;
        state.shaftRT = tmpS;
      }
      _prevViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      state._hasPrevViewProj = true;
    }
    }
  }
  if (_activeGpuQuery && _tdGpuExt && _tdGl) {
    _tdGl.endQuery(_tdGpuExt.TIME_ELAPSED_EXT);
    _tdGpuPendingQueries.push(_activeGpuQuery);
  }
  lastSceneRenderInfo.roofBakeMs = window.__td.roofBakeMs || 0;
  window.__td.renderInfo = lastSceneRenderInfo;
  if (window.__td.f10Hook) window.__td.f10Hook(state._tdPerfFrameIdx); // 畫完這一幀之後呼叫（drawing buffer 還有效），回歸截圖在這裡擷取
});

// 開機順序。燈光和環境圖已定案 → 替代材質、後製在實際的 render target 上編好 → 蓋著畫暖機幀
// （天空、陰影深度）→ 第一幀（FF）→ 最後才分批送真材質，編好就換上（LOOK）。
// 先送小的、後送大的：GPU 行程大致照送進去的順序編，重型表面 shader 排前面的話後面全部要等。
const quick = createQuickTwins(scene, { surfaceOnly: Boolean(TIER_CFG?.quickSurface) });
const FLOOR_WAIT_MS = 4000;
const REQUIRED_COMPILE_MS = 7500;
const OPTIONAL_COMPILE_MS = 25000;
const SERIAL_WAIT_MS = 25000;
const FLOOR_MATS = [pbrMats.hullTown, pbrMats.hullSlab];
const _progress = (text) => startup.progress(text);

function compileInto(target, object, cam, lightScene, timeoutMs = REQUIRED_COMPILE_MS, parallel = true) {
  try {
    return compilePrograms(renderer, target, object, cam, lightScene, {
      parallel, timeoutMs,
      // 明確送編的 program 不算成繪製時才遇到的 program。
      onSubmit(programs) {
        if (state.knownPrograms) for (const p of programs) state.knownPrograms.add(p.id);
      },
    });
  } catch (error) {
    if (parallel) return Promise.reject(error);
    throw error;
  }
}
const compilePost = () => Promise.all([
  compileInto(state.cloudRT, cloudQuadScene, postCam),
  compileInto(state.shaftRT, shaftQuadScene, postCam),
  compileInto(null, compositeScene, postCam),
]);
const _parallel = Boolean(renderer.extensions.get("KHR_parallel_shader_compile"));
const _nextFrame = () => new Promise((r) => requestAnimationFrame(r));
let _realSent = false;
let _resolveQuickReady;
const _quickReady = new Promise((r) => { _resolveQuickReady = r; });
window.__td.realMaterial = (o) => quick.realMaterial(o);
window.__td.compileProp = async (meshes) => {
  if (!_parallel || !meshes?.length) return meshes;
  if (!await _quickReady || startup.status === "failed") return null;
  if (!_realSent) quick.add(meshes);
  const holder = new THREE.Group();
  holder.add(...meshes);
  try {
    await compileInto(sceneRT, holder, camera, scene, OPTIONAL_COMPILE_MS);
    return startup.status === "failed" ? null : meshes;
  } catch (error) {
    console.warn("道具材質無法準備，保留原有道具", error);
    return null;
  }
};

function markCompile(name, status, programCount = 0) {
  const detail = {
    tier: TIER.tier, status, success: status === "ready", compiled: programCount > 0, programCount,
  };
  performance.mark(name + "Status", { detail });
  if (detail.success) performance.mark(name, { detail });
}

async function optionalCompile(name, send) {
  if (startup.status === "failed") return false;
  if (!send) {
    markCompile(name, "skipped");
    return false;
  }
  try {
    const result = await send();
    if (startup.status === "failed") return false;
    markCompile(name, "ready", result.programCount);
    return true;
  } catch (error) {
    if (startup.status !== "failed") {
      markCompile(name, error.status ?? "compile-failed", error.programCount);
      console.warn("保留替代畫面或材質", error);
    }
    return false;
  }
}
// 連續 2 幀 program 數沒有增加（天空 LUT、陰影深度、後製都畫過了）
async function waitProgramsStable() {
  for (let i = 0, same = 0, n = -1; i < 60 && same < 2; i++) {
    await _nextFrame();
    const m = renderer.info.programs.length;
    same = m <= n ? same + 1 : 0;
    n = m;
  }
}
window.__td.latePrograms = [];
function warnLatePrograms() {
  for (const p of renderer.info.programs) {
    if (state.knownPrograms.has(p.id)) continue;
    state.knownPrograms.add(p.id);
    window.__td.latePrograms.push(p.name || p.type);
    console.warn("揭幕後新編的 program:", p.type, p.name, `tier=${TIER.tier} sky=${f80Sky.qualityName} cloud=${state.cloudQuality}`, window.__td.skyQualityLog.at(-1)?.stack || "");
  }
}
// 小物件的距離裁剪。只裁下面明列的小東西；GLB 的大節點、迷宮、穹頂、剪影、三根鋼柱一律不裁（太大，1 km 外仍有十幾到幾十 px）。
// 每項有自己的距離（TIER_CFG.cull）；關掉後要靠近到 90% 才重新打開，站在邊界不會閃。只在走路模式做：軌道模式是整層俯瞰
const drawCull = { list: null, ready: false, wait: 0 };
const CULL_PAD = 1.1;
function buildCullList() {
  const cfg = TIER_CFG?.cull || {};
  const list = [];
  const add = (name, objs, far) => {
    objs = objs.filter(Boolean);
    if (!far || !objs.length) return;
    const ball = new THREE.Box3();
    for (const o of objs) ball.union(new THREE.Box3().setFromObject(o));
    const sp = ball.getBoundingSphere(new THREE.Sphere());
    if (sp.radius > 0) list.push({ name, objs, far, ball: sp, culled: false });
  };
  // NPC：離「所有」NPC 都超過才整組關（球半徑多留 30 m，NPC 會走動）
  const npc = scene.getObjectByName("TD3i_NPCs");
  add("npc", npc ? [npc] : [], cfg.npc);
  if (list.length) list.at(-1).ball.radius += 30;
  // 餘燼亭室內的東西（提燈、火盆、掛燈、櫃台陳設）：外殼、屋頂、牆、窗、煙囪不在內
  const hall = scene.getObjectByName("TD4l_EmberHall");
  add("hallInterior", hall ? hall.children.filter((c) => c.userData.tdCull === "hallInterior") : [], cfg.hall);
  // 欄杆（懸橋、棧道各一批，每批的柱、扶手、鋼索一起關）
  for (const b of window.__td.railBatches || []) add("rails-" + b.name, b.objs, cfg.rails);
  return list;
}
function updateDrawDistance(dt) {
  if (!TIER_CFG?.cull || !drawCull.ready) return;
  drawCull.wait -= dt;
  if (drawCull.wait > 0) return;
  drawCull.wait = 0.5;
  drawCull.list ??= buildCullList();
  for (const e of drawCull.list) {
    const d = camera.position.distanceTo(e.ball.center) - e.ball.radius;
    const out = mode === "walk" && (e.culled ? d > e.far / CULL_PAD : d > e.far);
    if (out === e.culled) continue;
    e.culled = out;
    for (const o of e.objs) o.visible = !out;
  }
}
window.__td.culled = () => (drawCull.list || []).filter((e) => e.culled).map((e) => e.name);
window.__td.cullList = () => (drawCull.list || []).map((e) => ({ name: e.name, far: e.far, r: +e.ball.radius.toFixed(1), c: [e.ball.center.x, e.ball.center.y, e.ball.center.z].map(Math.round), culled: e.culled, n: e.objs.length }));
// 沒有平行編譯的裝置：compileAsync 一樣會卡住，改成一幀編一個物件、更新進度
// LINK START 的潛行動畫正在播（登入畫面開著、輸入框已經收起）
const _diving = () => {
  const ov = document.querySelector(".sao-ls-overlay.active");
  return Boolean(ov && !ov.querySelector(".sao-ls-login.show"));
};
async function compileOneByOne() {
  const groups = new Map();
  scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    const key = [].concat(o.material).map((m) => m.uuid).join() + (o.isInstancedMesh ? "i" : "") + (o.instanceColor ? "c" : "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  const jobs = [...groups.values()].map((objects) => [objects, sceneRT, camera, scene]);
  jobs.push(
    [[cloudQuadScene], state.cloudRT, postCam],
    [[shaftQuadScene], state.shaftRT, postCam],
    [[compositeScene], null, postCam],
  );
  let floorOk = false, floorError, floorPrograms = 0, surfaceError, surfacePrograms = 0;
  for (let i = 0; i < jobs.length; i++) {
    const [objects, target, cam, lightScene] = jobs[i], object = objects[0];
    _progress("準備材質 " + (i + 1) + "/" + jobs.length);
    let expired = false;
    const work = (async () => {
      // 潛行動畫播放中不編譯，每幀進入同步呼叫前重新確認。
      do {
        await _nextFrame();
        if (expired || startup.status !== "loading") return false;
      } while (_diving());
      if (i === 0) {
        // 共用天空已預編 LUT，在第一個安全時段驗證同一個 program。
        compileInto(f80Sky.lutDome, f80Sky.lutScene, f80Sky.lutCamera, undefined, undefined, false);
      }
      const materials = [].concat(object.material ?? []);
      const floor = materials.some((m) => FLOOR_MATS.includes(m));
      const surface = materials.some((m) => m.userData?.tdParams);
      try {
        const result = compileInto(target, object, cam, lightScene, undefined, false);
        if (floor) { floorOk = true; floorPrograms += result.programCount; }
        else if (surface) surfacePrograms += result.programCount;
      } catch (error) {
        if (!surface || error.status !== "link-failed") throw error;
        if (floor) floorError = error;
        else surfaceError = error;
        quick.add(objects);
        compileInto(target, object, cam, lightScene, undefined, false);
      }
      return true;
    })();
    // 每個工作只開一次計時，取得安全幀並完成後，下一個工作才開始計時。
    const complete = await withDeadline(work, SERIAL_WAIT_MS, () => {
      expired = true;
      return new StartupError("graphics", "serial-timeout");
    });
    if (!complete) return false;
  }
  markCompile("f11:floorShader", floorError?.status ?? (floorOk ? "ready" : "skipped"),
    floorPrograms + (floorError?.programCount ?? 0));
  markCompile("f11:surface", surfaceError?.status ?? (surfacePrograms ? "ready" : "skipped"),
    surfacePrograms + (surfaceError?.programCount ?? 0));
  return { floorOk: floorOk && !floorError, surfaceOk: !surfaceError && surfacePrograms > 0 };
}

// program 只看燈、環境圖、陰影、霧和材質種類，跟 GLB 無關。開機就用一個三角形的代理物件
// 把最慢的先送編（表面 → 天空穹頂 → 替代材質 → 雲、後製），不等 GLB／HDR。代理材質不 dispose（program 會跟著被放掉）。
function sendProxies() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  // [材質, instancing, instanceColor]
  const group = (variants) => {
    const g = new THREE.Group();
    for (const [material, instanced, tinted] of variants) {
      const o = instanced ? new THREE.InstancedMesh(geo, material, 1) : new THREE.Mesh(geo, material);
      if (tinted) o.setColorAt(0, new THREE.Color(1, 1, 1));
      o.castShadow = true;      // 陰影深度的 program 在暖機幀裡一起編
      o.frustumCulled = false;
      g.add(o);
    }
    return g;
  };
  // 表面材質全部先掛 tdAttachLight 再編：之後 program 相同，three 不會重跑 onBeforeCompile，光池的 uniform 就缺了。
  // 原本沒掛的表面材質是沿用「同一個 program 上一個畫過的材質」的值，看繪製歷史；全部掛上才固定
  allSurfaceMats.forEach(tdAttachLight);
  // 地面（第一眼最大的一塊：赫利俄斯前哨站和主板）用精簡版、最先送；揭幕前等它，揭幕時就是鋼板。
  // 其他表面材質共用的完整版等地面編好才送，不跟地面搶編譯（內顯上完整版要 10 秒以上）
  const quickOnly = Boolean(TIER_CFG?.quickSurface); // minimal 完全不編表面 shader
  if (!quickOnly) tdFoldSurfaces(FLOOR_MATS); // 兩個地面共用一個精簡版 program
  const surfaceMat = allSurfaceMats.find((m) => !FLOOR_MATS.includes(m));
  const floor = optionalCompile("f11:floorShader", quickOnly ? null
    : () => compileInto(sceneRT, group(FLOOR_MATS.map((m) => [m, false])), camera, scene, OPTIONAL_COMPILE_MS));
  const surface = floor.then(() => optionalCompile("f11:surface", quickOnly || startup.status === "failed" ? null
    : () => compileInto(sceneRT, group([[surfaceMat, false], [surfaceMat, true]]), camera, scene, OPTIONAL_COMPILE_MS)));
  const skyMesh = f80Sky.skyMesh;
  const status = { domeOk: false, surfaceOk: false, floorOk: false, floor };
  const lut = compileInto(f80Sky.lutDome, f80Sky.lutScene, f80Sky.lutCamera);
  const domeReady = optionalCompile("f11:skyShader", () => compileInto(sceneRT, skyMesh, camera, scene, OPTIONAL_COMPILE_MS))
    .then((ok) => {
      if (!ok || startup.status === "failed") return;
      status.domeOk = true;
      skyMesh.visible = true;
      scene.background = null;
    });
  // 替代材質實際會用到的組合（單／雙面、透明、instanceColor 都照原材質，所以不只 4 種）
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const twins = group([
    [std({}), true, true], [std({ side: THREE.DoubleSide }), true, true], [std({ side: THREE.DoubleSide }), true],
    [std({ side: THREE.DoubleSide, vertexColors: true }), false],
    [std({ side: THREE.BackSide, transparent: true }), false], [std({ transparent: true }), false],
  ]);
  const twinReady = compileInto(sceneRT, twins, camera, scene);
  const required = Promise.all([lut, twinReady, compilePost()]);
  required.catch(failLoad);
  Object.assign(status, { twins, required, domeReady });
  floor.then((ok) => { status.floorOk = ok; });
  surface.then((ok) => { status.surfaceOk = ok; });
  performance.mark("f11:proxySent", { detail: { tier: TIER.tier } });
  Promise.all([floor, surface, domeReady, required]).then(([floorOk, surfaceOk]) => {
    if (startup.status !== "failed") performance.mark("f11:proxyDone", { detail: { tier: TIER.tier, floorOk, surfaceOk } });
  }, () => {});
  return status;
}
async function bootDraw() {
  _progress("載入地形");
  const target = renderer.getRenderTarget();
  const proxy = _parallel ? sendProxies() : null;
  try {
    return await prepareDraw(proxy);
  } catch (error) {
    renderer.setRenderTarget(target);
    throw error;
  } finally {
    _resolveQuickReady(false);
    proxy?.twins.removeFromParent();
  }
}

async function prepareDraw(proxy) {
  await worldReady;
  if (startup.status !== "loading" || !collisionReady) return false;
  performance.mark("f11:world");
  tdCheckInstancedSurfaces(scene);
  // NPC、遊隼、冰晶、炭盆光池在第一次 updateMotion 時建立，之後不重建。要等 GLB 和 YAML 都到了才呼叫：
  // NPC 高度靠射線打 walkColliders，棧道火盆座標在 map.yaml。要在換替身材質和編譯之前呼叫
  updateMotion(0);
  if (!skipIntro && window.__td?.shot) window.__td.shot("H1", true);
  _progress("準備材質");
  const propsShown = (window.__td.propsReady || Promise.resolve()).catch((e) => console.warn("props", e));
  applyOpaqueLayers();
  propsShown.then(() => { if (startup.status !== "failed") applyOpaqueLayers(); });
  let serialResult;
  if (_parallel) {
    quick.swapIn();
    _resolveQuickReady(true);
    scene.add(proxy.twins);
    // 在 GLB 處理完之後才藏（屋頂遮蔽貼圖的烘焙不能吃到背景色）
    if (!proxy.domeOk) {
      f80Sky.skyMesh.visible = false;
      scene.background = new THREE.Color().copy(f80Sky.lighting.fogColor);
    }
    // 穹頂已經另外送編，這次先拿下來，不然第一幀要等它
    const skyMesh = f80Sky.skyMesh, parent = skyMesh.parent;
    let sceneReady;
    try {
      parent?.remove(skyMesh);
      sceneReady = compileInto(sceneRT, scene, camera);
    } finally {
      parent?.add(skyMesh);
    }
    await Promise.all([sceneReady, proxy.required]);
  } else {
    _progress("載入道具");
    await withDeadline(propsShown, SERIAL_WAIT_MS, () => new StartupError("graphics", "props-timeout"));
    if (TIER_CFG?.quickSurface) quick.swapIn();
    serialResult = await compileOneByOne();
    console.log("quick: skipped (no parallel compile)");
  }
  if (startup.status !== "loading") return false;
  performance.mark("f11:compiled", { detail: { tier: TIER.tier, compiled: true, success: true, status: "ready" } });
  _progress("進場");
  if (!skipIntro) {
    for (let i = 0; i < 8; i++) {
      camera.position.copy(player.pos);
      camera.rotation.order = "YXZ";
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      camera.rotation.z = 0;
      camera.updateMatrixWorld();
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      const warmMips = (POST_PRESETS[state.cloudQuality] || POST_PRESETS.medium).bloomMips || 0;
      if (compositeMat.uniforms.uBloomOn.value > 0.5 && warmMips > 0) {
        renderBloomChain(warmMips);
      }
      if (state.cloudQuality !== "off") {
        state.cloudFrame += 1;
        cloudRayMat.uniforms.uTemporalBlend.value = 0.42;
        cloudRayMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
        cloudRayMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
        cloudRayMat.uniforms.uCamPos.value.copy(camera.position);
        cloudRayMat.uniforms.uFrame.value = state.cloudFrame;
        cloudRayMat.uniforms.uPrevCloudTex.value = state.cloudPrevRT.texture;
        cloudRayMat.uniforms.uHasShadow.value = (sunLight.castShadow && sunLight.shadow.map) ? 1.0 : 0.0;
        if (sunLight.shadow.map) cloudRayMat.uniforms.uShadowMap.value = sunLight.shadow.map.texture;
        cloudRayMat.uniforms.uShadowMatrix.value.copy(sunLight.shadow.matrix);
        renderer.setRenderTarget(state.cloudRT);
        renderer.render(cloudQuadScene, postCam);
        compositeMat.uniforms.uCloudTex.value = state.cloudRT.texture;
        if (compositeMat.uniforms.uShaftOn.value > 0.5) {
          shaftMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
          shaftMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
          shaftMat.uniforms.uCamPos.value.copy(camera.position);
          shaftMat.uniforms.uFrame.value = state.cloudFrame;
          shaftMat.uniforms.uPrevShaftTex.value = state.shaftPrevRT.texture;
          shaftMat.uniforms.uShaftBlend.value = !state._hasPrevViewProj ? 0.0 : 0.90;
          shaftMat.uniforms.uPrevViewProj.value.copy(_prevViewProj);
          shaftMat.uniforms.uHasShadow.value = (sunLight.visible && sunLight.castShadow && sunLight.shadow.map) ? 1.0 : 0.0;
          if (sunLight.shadow.map) shaftMat.uniforms.uShadowMap.value = sunLight.shadow.map.texture;
          shaftMat.uniforms.uShadowMatrix.value.copy(sunLight.shadow.matrix);
          renderer.setRenderTarget(state.shaftRT);
          renderer.render(shaftQuadScene, postCam);
          compositeMat.uniforms.uShaftTex.value = state.shaftRT.texture;
          const tmpS = state.shaftPrevRT;
          state.shaftPrevRT = state.shaftRT;
          state.shaftRT = tmpS;
        }
        _prevViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        state._hasPrevViewProj = true;
        const tmpRT = state.cloudPrevRT;
        state.cloudPrevRT = state.cloudRT;
        state.cloudRT = tmpRT;
      }
      compositeMat.uniforms.uInvView.value.copy(camera.matrixWorld);
      compositeMat.uniforms.uCamPos.value.copy(camera.position);
      compositeMat.uniforms.uFrame.value = state.cloudFrame;
      renderer.setRenderTarget(null);
      renderer.render(compositeScene, postCam);
    }
  }
  lastT = performance.now();
  state.worldReadyToDraw = true;
  // 載入畫面蓋著先跑暖機幀，再檢查 program 數是否穩定。
  await withDeadline(waitProgramsStable(), REQUIRED_COMPILE_MS, () => new StartupError("graphics", "warmup-timeout"));
  // 地面先等一小段時間。只有已連結的實際地板 program 可以換回鋼板。
  if (proxy && !proxy.floorOk) {
    await withDeadline(proxy.floor, FLOOR_WAIT_MS, () => new StartupError("graphics", "floor-wait"))
      .catch((error) => { if (error.status !== "floor-wait") throw error; });
  }
  if (proxy) scene.remove(proxy.twins);
  let look = Promise.resolve({ failed: 0, complete: true });
  const sendReal = () => {
    _realSent = true;
    let active = true;
    const work = quick.compileReal((mesh) => compileInto(sceneRT, mesh, camera, scene, OPTIONAL_COMPILE_MS), _nextFrame, {
      keep: (mat) => FLOOR_MATS.includes(mat),
      active: () => active && startup.status !== "failed",
    });
    return withDeadline(work, OPTIONAL_COMPILE_MS, () => new StartupError("graphics", "optional-timeout"))
      .catch((error) => {
        console.warn("保留尚未準備好的替代材質", error);
        return { failed: 1, complete: false };
      })
      .finally(() => { active = false; });
  };
  const quickOnly = Boolean(TIER_CFG?.quickSurface);
  const hot = Boolean(proxy?.surfaceOk && proxy?.floorOk);
  if (proxy) console.log(quickOnly ? "quick: only" : hot ? "quick: skipped" : "quick: used");
  const floorIn = () => {
    if (!performance.getEntriesByName("f11:floor").length) {
      performance.mark("f11:floor", { detail: { tier: TIER.tier, compiled: true, success: true, status: "ready" } });
    }
  };
  if (proxy?.floorOk) quick.restore((m) => FLOOR_MATS.includes(m));
  if (hot) {
    look = sendReal();
    // 熱快取通常會立刻換完，其餘情況揭幕後繼續，不以真材質作為進場條件。
    await withDeadline(look, FLOOR_WAIT_MS, () => new StartupError("graphics", "look-wait"))
      .catch((error) => { if (error.status !== "look-wait") throw error; });
  }
  if (startup.status !== "loading") return false;
  state.knownPrograms = new Set(renderer.info.programs.map((p) => p.id));
  const detail = { tier: TIER.tier, success: true, compiled: true, status: "ready" };
  performance.mark("f11:ff", { detail });
  performance.mark("f11:tti", { detail });
  const floorVisible = !quickOnly && Boolean(serialResult?.floorOk || proxy?.floorOk);
  if (floorVisible) floorIn();
  startup.reveal();

  // 地面完成是揭幕後的視覺完成條件，沿用代理編譯原本的逾時上限。
  const floorReady = proxy && !quickOnly && !floorVisible
    ? proxy.floor.then((ok) => {
      if (!ok || startup.status !== "ready") return false;
      quick.restore((m) => FLOOR_MATS.includes(m));
      floorIn();
      return true;
    })
    : Promise.resolve(floorVisible);
  if (proxy && !hot && !quickOnly) look = sendReal();

  window.__td.lookReady = Promise.all([look, floorReady]).then(([result, floorOk]) => {
    const surfaceOk = proxy ? result.complete && !result.failed : Boolean(serialResult?.surfaceOk);
    const floor = quickOnly ? "skipped" : floorOk ? "ready" : "fallback";
    const surface = quickOnly ? "skipped" : surfaceOk ? "ready" : "fallback";
    const success = floor === "ready" && surface === "ready";
    const detail = { tier: TIER.tier, floor, surface, success,
      status: quickOnly ? "skipped" : success ? "ready" : "fallback" };
    performance.mark("f11:look", { detail });
    return detail;
  });
  const sceneAssets = [propsShown, hdrReady, proxy?.domeReady];
  // 距離裁剪沿用原有資源等待條件，地板是否換上不影響裁剪時機。
  Promise.all([look, ...sceneAssets]).then(() => { drawCull.ready = true; });
  window.__td.allReady = Promise.all([window.__td.lookReady, ...sceneAssets]);
  return true;
}
const _tdWarmupDone = Promise.race([bootDraw(), startupFailure]).catch(failLoad);
// 回歸腳本等材質（含替代方案）、道具和環境圖都確定後再拍。
window.__td.loadDone = _tdWarmupDone.then((ready) => ready ? window.__td.allReady : false);

Promise.all([introDone, _tdWarmupDone]).then(([introRes, ready]) => {
  if (!ready) return;
  const hudPlayerEl = document.getElementById("hudPlayer");
  if (hudPlayerEl) {
    hudPlayerEl.textContent = (introRes && introRes.playerId) ? String(introRes.playerId) : "—";
  }
  if (!skipIntro) {
    _heroInputDone = false;
    if (window.__td?.shot) window.__td.shot("H1", true);
    state._heroBreathing = true;
    if (navigator.userActivation?.hasBeenActive) {
      setSoundscape(true, true);
    }
  }
});
