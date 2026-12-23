// __td（機位表、網址參數、效能量測、回歸入口）。從 index.html 原樣搬來。
import * as THREE from "three";
import { TD_FREEZE, TD_FREEZE_T, camera, ctx, postCam, renderer, scene, state } from "./core/ctx.js?v=f1a";
import { TD_LIGHT, cloudBounceLight, sunLight, syncLampNightVisuals } from "./lighting.js?v=f1a";
import { TD_MATS, allSurfaceMats, tdPropLoader } from "./materials.js?v=f1a";
import { CLOUD_PRESETS, _prevViewProj, cloudUniforms, compositeMat, resizeCloudTargets, syncSceneRTQuality } from "./core/post.js?v=f1a";
import { F80_SKY_T, cloudRayMat, f80Look, f80SetWeather, f80SkyLock, shaftMat } from "./sky.js?v=f1a";
import { TIER_CFG } from "./tier.js?v=f1a";

// 四時段基準追加的機位（不進回歸截圖組）。座標用 map 座標。
// LK1＝黃昏受光面（G5）：商隊貨運碼頭的西向牆面，DUSK 時直射光穿過穹頂，牆上有鋼肋影
const LOOK_SHOTS = {
  LK1: { from: [85.0, -690.0, 0.65], to: [135.0, -665.0], pitch: 0.10, fov: 60, time: "DUSK" },
};

// 回歸截圖固定相機的腳底基準；走路時仍使用各區的實際地面。
// 舊機位以 1.70 m 眼高定稿。只依新眼高垂直平移相機，沿用已定稿的視線角度。
const SHOT_AIM_EYE_Y = 1.70;
const REGRESSION_FOOT_Y = {
  H1: 0.65, A01: 0.4, A02: 0.4, A03: 6, A04: 2, A05: 8,
  E1: 0.4, E1d: 0.4, E2: 0.4, X1: 0.4, X1d: 0.4, N2: 0.58,
  P1: 0.65, U1: 0.5, S1: 6.15, S2: 0, S3: 6.15, S4: 0.15,
  S5: 0.65, S6: 0, S8: 0.65, W1: 6,
};

window.__td = {
  look: f80Look,
  setWeather: f80SetWeather, // "clear"｜"shear"
  mats: TD_MATS,
  maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
  anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  sceneSamples: 0,
  debugMode: null,
  post: { ao: true, bloom: true, grade: true, windows: true, props: true, motion: true, shaft: true, sun: true, warning: 0 },
  shot(name, keepSky = false) { // keepSky：英雄鏡頭／按鈕不鎖定天空時刻，維持現實時間
    const lockSky = (k) => { if (!keepSky) f80SkyLock(k); };
    state._heroBreathing = false;
    if (typeof state.tdEmberFrame !== "undefined") state.tdEmberFrame = 0;
    lockSky("D28"); // 預設白天鎖定時刻（各機位下面再換）
    if (camera.fov !== 50) {
      camera.fov = 50;
      camera.updateProjectionMatrix();
    }
    const selCQ = document.getElementById("selCloudQuality");
    if (!TIER_CFG && selCQ && selCQ.value !== "medium") { // 有分級時照分級（或玩家自己選的），不改回中
      selCQ.value = "medium";
      selCQ.dispatchEvent(new Event("change"));
    }
    const chkL = document.getElementById("chkLabels");
    if (chkL && chkL.checked) {
      chkL.checked = false;
      chkL.dispatchEvent(new Event("change"));
    }
    const lookAtMap = (mx0, my0, mz0, mx1, my1, pitch, mz1 = null, aimEyeY = SHOT_AIM_EYE_Y) => {
      ctx.setMode("walk");
      ctx.player.pos.set(mx0, mz0 + ctx.EYE_H, -my0);
      ctx.player.velY = 0;
      const dx = mx1 - mx0, dz = (-my1) - (-my0);
      ctx.player.yaw = Math.atan2(-dx, -dz);
      ctx.player.pitch = (mz1 !== null)
        ? Math.atan2(mz1 - (mz0 + aimEyeY), Math.hypot(dx, dz))
        : pitch;
    };
    // 自訂除錯機位仍瞄準指定的世界座標。
    window.__td._lookAtMap = (mx0, my0, mz0, mx1, my1, pitch, mz1) =>
      lookAtMap(mx0, my0, mz0, mx1, my1, pitch, mz1, ctx.EYE_H);
    window.__td._cam = { camera, controls: ctx.controls, setMode: ctx.setMode, player: ctx.player }; // 除錯用
    const ww = ctx.runtime.zones.walkway;
    const spW = ctx.spawnPoints.walkway;
    const spG = ctx.spawnPoints.gate;
    if (name === "S1") {
      ctx.setMode("walk");
      ctx.player.pos.set(ww.startX, ww.floorZ + ctx.EYE_H, -ww.startY);
      ctx.player.velY = 0; ctx.player.yaw = spW.yaw; ctx.player.pitch = -1.016;
    } else if (name === "S2") {
      lookAtMap(36.0, 470.0, 0, 36.0, 360.0, -1.016);
    } else if (name === "S3") {
      ctx.setMode("walk");
      ctx.player.pos.set(ww.startX, ww.floorZ + ctx.EYE_H, -ww.startY);
      ctx.player.velY = 0; ctx.player.yaw = spW.yaw; ctx.player.pitch = -0.12;
    } else if (name === "S4") {
      lookAtMap(0, 500, 0, 0, 680, 0.05);
    } else if (name === "S5") {
      ctx.setMode("walk");
      ctx.player.pos.set(spG.pos[0], spG.pos[1], spG.pos[2]);
      ctx.player.velY = 0; ctx.player.yaw = 0; ctx.player.pitch = -0.25;
    } else if (name === "S6") {
      lookAtMap(-520, 160, 0, -520, 300, -0.35);
    } else if (name === "S7") {
      ctx.setMode("orbit");
      camera.position.set(180, 60, 1000);
      ctx.controls.target.set(0, 0, 800);
      ctx.controls.update();
    } else if (name === "S8") {
      ctx.setMode("walk");
      ctx.player.pos.set(spG.pos[0], spG.pos[1], spG.pos[2]);
      ctx.player.velY = 0; ctx.player.yaw = 0.26; ctx.player.pitch = 0.60;
    } else if (name === "H1") {
      ctx.setMode("walk");
      ctx.player.pos.set(-14.0, 0.65 + ctx.EYE_H, 1012.0);
      ctx.player.velY = 0; ctx.player.yaw = -0.304; ctx.player.pitch = 0.0645;
      camera.fov = 55; camera.updateProjectionMatrix();
      lockSky("D14");
      if (!ctx._heroInputDone) state._heroBreathing = true;
    } else if (name === "H2") {
      lookAtMap(-20.0, -1030.0, 0.65, -330.0, -1060.0, 0.0, 35.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D14");
    } else if (name === "N1") {
      ctx.setMode("walk");
      ctx.player.pos.set(-14.0, 0.65 + ctx.EYE_H, 1012.0);
      ctx.player.velY = 0; ctx.player.yaw = -0.304; ctx.player.pitch = 0.0645;
      camera.fov = 55; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "N2") {
      lookAtMap(0.0, -980.0, 0.0, 0.0, -600.0, 0.0, 3.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "W1") {
      const b0 = (ww.braziers && ww.braziers[0])
        ? ww.braziers[0]
        : (ctx.outerBrazierCenters[0]
          ? { x: ctx.outerBrazierCenters[0].mx, y: ctx.outerBrazierCenters[0].my, z: ww.floorZ }
          : { x: ww.startX, y: ww.startY, z: ww.floorZ });
      const dxS = ww.startX - b0.x, dyS = ww.startY - b0.y;
      const dS = Math.hypot(dxS, dyS) || 1.0;
      const w1x = b0.x + (dxS / dS) * 15.0, w1y = b0.y + (dyS / dS) * 15.0;
      lookAtMap(w1x, w1y, b0.z, b0.x, b0.y, 0.0, b0.z + 2.0);
      lockSky("D14");
    } else if (name === "C1") {
      lookAtMap(0, -1070, 0.15, 0, -1140, -0.055, -2.0);
    } else if (name === "C2") {
      lookAtMap(0, -1070, 0.15, 0, -1072.5, -0.60);
    } else if (name && name.startsWith("C3")) {
      const stepIdx = Number(name.split("_")[1] || 0);
      lookAtMap(0, -1070.0 - 0.5 * stepIdx, 0.15, 0, -1140, -0.055, -2.0);
    } else if (name === "S4W") {
      lookAtMap(-180, 760, 0, 0, 680, 0.0, 20.0);
    } else if (name === "A01") {
      lookAtMap(-10.0, -985.0, 0.0, 0.0, -1045.0, 0.0, 7.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D10");
    } else if (name === "A02") {
      state.tdEmberFrame = 0;
      lookAtMap(52.0, -850.0, 0.0, 40.0, -840.0, 0.0, 1.6);
      camera.fov = 55; camera.updateProjectionMatrix();
      lockSky("D10");
    } else if (name === "A03") {
      state.tdEmberFrame = 0;
      lookAtMap(1022.7, -159.4, 6.0, 1031.1, -90.0, 0.0, 7.5);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D10");
    } else if (name === "A04") {
      lookAtMap(1.5, -1212.0, 2.0, -1.5, -1100.0, 0.0, 2.5);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "A05") {
      lookAtMap(-30.0, 300.0, 8.0, 0.0, 560.0, 0.0, 30.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D18");
    } else if (name === "A06") {
      state.tdEmberFrame = 0;
      lookAtMap(0.0, 612.0, 82.0, 0.0, 700.0, 0.0, 74.0);
      camera.fov = 65; camera.updateProjectionMatrix();
      lockSky("D14");
    } else if (name === "U1") {
      lookAtMap(620.0, 500.0, 0.0, 780.0, 650.0, 0.0, 95.0);
      camera.fov = 70; camera.updateProjectionMatrix();
      lockSky("D14");
    } else if (name === "P1") {
      lookAtMap(-8.0, -1000.0, 0.0, -8.0, -940.0, 0.0, 1.2);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "P1d") {
      lookAtMap(-8.0, -1000.0, 0.0, -8.0, -940.0, 0.0, 1.2);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D18");
    } else if (name === "E1") {
      lookAtMap(40.0, -857.0, 0.0, 40.0, -820.5, 0.0, 4.5);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "E1d") {
      lookAtMap(40.0, -857.0, 0.0, 40.0, -820.5, 0.0, 4.5);
      camera.fov = 60; camera.updateProjectionMatrix();

      lockSky("D14");
    } else if (name === "E1u") {
      lookAtMap(40.0, -840.0, 12.7, 40.01, -840.0, -1.553);
      camera.fov = 110; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "E2") {
      lookAtMap(53.0, -833.85, 0.4, 1028.5, -41.9, 0.0, 7.4);
      camera.fov = 50; camera.updateProjectionMatrix();
      lockSky("NIGHT");
      const chkBz = document.getElementById("chkBraziers");
      if (chkBz && !chkBz.checked) { chkBz.checked = true; chkBz.onchange({ target: chkBz }); }
    } else if (name === "X1") {
      lookAtMap(88.0, -880.0, 0.0, 40.0, -842.0, 0.0, 7.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("NIGHT");
    } else if (name === "X1d") {
      lookAtMap(88.0, -880.0, 0.0, 40.0, -842.0, 0.0, 7.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D14");
    } else if (name === "SKYN") { // 北緣外側往北看 35°，紅玉星在畫面中央
      lookAtMap(0.0, 1040.0, 0.0, 0.0, 1100.0, 0.6109);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKYS") { // 南緣往南看 30.5°，空白名板在畫面中央
      lookAtMap(0.0, -1040.0, 0.0, 0.0, -1100.0, 0.5323);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKY1") { // 懸橋上的星空與遮擋
      lookAtMap(0.0, -1200.0, 0.0, 0.0, -1400.0, 0.0, 260.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKY2") { // 從主城隔著穹頂看外緣
      lookAtMap(0.0, -800.0, 0.0, 0.0, -1300.0, 0.0, 420.0);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKY4") { // 名板前往北看（仰角 58°），邊緣在畫面中心下方 5.5° 左右
      lookAtMap(-2.9, -1217.5, 0.15, -2.9, -1100.0, 1.0123);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKYG") { // 閘門口往北看（仰角 80°），邊緣約 82°
      lookAtMap(0.0, -1045.0, 0.15, 0.0, -1000.0, 1.3963);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("STAR");
    } else if (name === "SKYW") { // 西側 270° 的 atan 接縫（外側鋼板立面），從外面往上看（懸停）
      lookAtMap(-1250.0, 0.0, 0.0, -1000.0, 0.0, 0.82);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D28");
    } else if (name === "SKYST") { // 北緣甲板往上看螺旋鋼梯穿進第 81 層底板（懸停）
      lookAtMap(0.0, 726.0, 68.0, 0.0, 740.0, 1.3963);
      camera.fov = 60; camera.updateProjectionMatrix();
      lockSky("D28");
    } else if (name === "HZ1") { // 往南看雲海：體積雲淡出、接上共用雲帶的接縫
      lookAtMap(0.0, -1040.0, 0.0, 0.0, -1500.0, -0.10);
      camera.fov = 60; camera.updateProjectionMatrix();
    } else if (name === "HZ2") { // 往北橫看整層：遠景加霧之後的顏色
      lookAtMap(0.0, -1040.0, 0.0, 0.0, 0.0, 0.03);
      camera.fov = 60; camera.updateProjectionMatrix();
    } else if (name === "SUN1" || name === "SUN1o") { // 正對太陽（方位 80°、仰角 28°）；SUN1o 左轉 60°
      lookAtMap(1022.7, -159.4, 6.0, 1121.2, -142.0, 0.49);
      if (name === "SUN1o") ctx.player.yaw += Math.PI / 3;
      camera.fov = 60; camera.updateProjectionMatrix();
    } else if (LOOK_SHOTS[name]) {
      const s = LOOK_SHOTS[name];
      lookAtMap(...s.from, ...s.to, s.pitch);
      camera.fov = s.fov; camera.updateProjectionMatrix();
      lockSky(s.time);
    } else if (name === "H1k") { // H1 的相機，黃昏
      window.__td.shot("H1");
      lockSky("DUSK");
    }
    // ?tdTime=<代號> 覆寫鎖定時刻（例如日夜各拍一張）；沒有 tdTime 時用上面各機位的預設
    const _tt = new URLSearchParams(location.search).get("tdTime");
    if (_tt && F80_SKY_T[_tt]) lockSky(_tt);
    state._tdHoverLock = (name === "A06" || name === "E1u" || name === "SKYN" || name === "SKYS" || name === "SUN1" || name === "SKYST" || name === "SKYW");
    if (TD_FREEZE && !keepSky && Object.hasOwn(REGRESSION_FOOT_Y, name)) {
      ctx.player.pos.y = Math.fround(REGRESSION_FOOT_Y[name]) + ctx.EYE_H;
      ctx.player.velY = 0;
      state._tdHoverLock = true;
    }
    if (window.__td?.updatePropLod) window.__td.updatePropLod(true);
    return { shot: name, mode: ctx.mode, pos: ctx.player.pos.toArray(), yaw: ctx.player.yaw, pitch: ctx.player.pitch, fov: camera.fov };
  },
  _debugSaved: null,
  setDebug(dbgMode) {
    const map = { albedo: 1.0, snow: 2.0, rust: 3.0, wear: 4.0, age: 5.0, seam: 6.0 };
    const lMap = { sunvis: 1, ambvis: 2 };
    const val = map[dbgMode] || 0.0;
    const lVal = lMap[dbgMode] || 0;
    if (val > 0.0 || lVal > 0) {
      if (!this._debugSaved) {
        this._debugSaved = {
          toneMapping: renderer.toneMapping,
          compositeToneMapped: compositeMat.toneMapped,
          fog: scene.fog,
          cloudQuality: state.cloudQuality,
          windVisible: ctx.windLines.visible,
        };
      }
      renderer.toneMapping = THREE.NoToneMapping;
      compositeMat.toneMapped = false;
      compositeMat.needsUpdate = true;
      scene.fog = null;
      state.cloudQuality = "off";
      const selCQ = document.getElementById("selCloudQuality");
      if (selCQ) selCQ.value = "off";
      syncSceneRTQuality();
      resizeCloudTargets();
      ctx.windLines.visible = false;
      this.debugMode = dbgMode;
    } else {
      if (this._debugSaved) {
        renderer.toneMapping = this._debugSaved.toneMapping;
        compositeMat.toneMapped = this._debugSaved.compositeToneMapped;
        compositeMat.needsUpdate = true;
        scene.fog = this._debugSaved.fog;
        const selCQ = document.getElementById("selCloudQuality");
        if (selCQ) {
          selCQ.value = this._debugSaved.cloudQuality;
          selCQ.dispatchEvent(new Event("change"));
        } else {
          state.cloudQuality = this._debugSaved.cloudQuality;
        }
        ctx.windLines.visible = this._debugSaved.windVisible;
        this._debugSaved = null;
      }
      this.debugMode = null;
    }
    for (const m of allSurfaceMats) {
      if (m.userData?.tdUniforms?.uTdDebug) m.userData.tdUniforms.uTdDebug.value = val;
    }
    TD_LIGHT.uTdDbgLight.value = lVal;
    return this.debugMode;
  },
  lightOrder() {
    return scene.children
      .filter((c) => c.isDirectionalLight)
      .map((c) => (c === sunLight ? "sunLight" : (c === cloudBounceLight ? "cloudBounceLight" : (c.name || "dirLight"))));
  },
  roofBakeMs: 0,
  roofDebug(show) {
    let cv = document.getElementById("tdRoofDebug");
    const nextShow = (typeof show === "boolean") ? show : (!cv || cv.style.display === "none");
    if (!nextShow) {
      if (cv) cv.style.display = "none";
      return false;
    }
    if (!TD_LIGHT.uTdRoofTex.value) return false;
    if (!cv) {
      cv = document.createElement("canvas");
      cv.id = "tdRoofDebug";
      cv.width = 512;
      cv.height = 512;
      cv.style.cssText = "position:fixed;right:12px;bottom:12px;width:512px;height:512px;border:1px solid #7cd4ff;z-index:50;pointer-events:none;";
      document.body.appendChild(cv);
    }
    cv.style.display = "block";
    const dbgRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false });
    const dbgMat = new THREE.ShaderMaterial({
      uniforms: { uTex: TD_LIGHT.uTdRoofTex, uOff: TD_LIGHT.uTdRoofOff },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uTex;
        uniform float uOff;
        void main() {
          float raw = texture2D(uTex, vUv).r;
          if (raw < 0.5) { gl_FragColor = vec4(0.04, 0.06, 0.10, 1.0); return; }
          float h = clamp((raw - uOff + 20.0) / 100.0, 0.08, 1.0);
          gl_FragColor = vec4(h * 0.65, h * 0.90, h, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });
    const dbgScene = new THREE.Scene();
    dbgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dbgMat));
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(dbgRT);
    renderer.render(dbgScene, postCam);
    const px = new Uint8Array(512 * 512 * 4);
    renderer.readRenderTargetPixels(dbgRT, 0, 0, 512, 512, px);
    renderer.setRenderTarget(prevRT);
    dbgRT.dispose();
    dbgMat.dispose();
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(512, 512);
    for (let y = 0; y < 512; y++) {
      const srcOff = (511 - y) * 512 * 4;
      img.data.set(px.subarray(srcOff, srcOff + 512 * 4), y * 512 * 4);
    }
    ctx.putImageData(img, 0, 0);
    return true;
  },
};
window.__td._propLoader = tdPropLoader;

let _tdUrlApplied = false;
function tryApplyTdUrlParams() {
  if (_tdUrlApplied || !window.__loaded) return;
  const qs = new URLSearchParams(location.search);
  const tdQ = qs.get("tdQ");
  const tdShot = qs.get("tdShot");
  const tdDebug = qs.get("tdDebug");
  const tdPost = qs.get("tdPost");
  const tdTimeQ = qs.get("tdTime");
  if (qs.has("tdWeather")) f80SetWeather(qs.get("tdWeather")); // ?tdWeather=clear|shear，可跟任何 tdTime 組合
  if (!tdQ && !tdShot && !tdDebug && !tdPost && !tdTimeQ && !qs.has("tdPerf") && !TD_FREEZE) { _tdUrlApplied = true; return; }
  _tdUrlApplied = true;
  if (!tdShot) f80SkyLock(F80_SKY_T[tdTimeQ] ? tdTimeQ : "D28"); // ?tdPerf= ／ ?tdQ= 沒給 tdTime 時一律 D28，效能數字才能比較
  if (tdPost && window.__td?.post) {
    for (const pair of tdPost.split(",")) {
      const [k, v] = pair.split(":");
      if (!k || v === undefined) continue;
      const key = k.trim();
      const val = v.trim();
      if (key === "warning") window.__td.post.warning = Number(val) || 0;
      else if (key in window.__td.post) window.__td.post[key] = (val !== "0" && val !== "false");
    }
  }
  if (tdShot && window.__td?.shot) {
    window.__td.shot(tdShot);
  }
  if (tdQ && CLOUD_PRESETS[tdQ]) {
    const selCQ = document.getElementById("selCloudQuality");
    if (selCQ) {
      selCQ.value = tdQ;
      selCQ.dispatchEvent(new Event("change"));
    }
  }
  if (tdDebug && window.__td?.setDebug) {
    window.__td.setDebug(tdDebug);
  }
}

// GPU 計時（EXT_disjoint_timer_query_webgl2，每 4 幀查詢一次，非同步不阻塞）
const _tdGl = renderer.getContext();
const _tdGpuExt = (_tdGl && typeof WebGL2RenderingContext !== "undefined" && _tdGl instanceof WebGL2RenderingContext)
  ? _tdGl.getExtension("EXT_disjoint_timer_query_webgl2")
  : null;
const _tdDebugRendererExt = _tdGl ? _tdGl.getExtension("WEBGL_debug_renderer_info") : null;
const _tdGpuRendererName = (_tdGl && _tdDebugRendererExt)
  ? String(_tdGl.getParameter(_tdDebugRendererExt.UNMASKED_RENDERER_WEBGL) || "Unknown GPU")
  : String((_tdGl && _tdGl.getParameter(_tdGl.RENDERER)) || "Unknown GPU");
const _tdGpuPendingQueries = [];
const _tdGpuSamples = [];
state._tdPerfFrameIdx = 0;
window.__td.perf = {
  gpuMs: null,
  wallFps: 60,
  renderer: _tdGpuRendererName,
  downgrades: [],
};

function pollGpuTimerQueries() {
  if (!_tdGpuExt || !_tdGl) return;
  while (_tdGpuPendingQueries.length > 0) {
    const q = _tdGpuPendingQueries[0];
    const avail = _tdGl.getQueryParameter(q, _tdGl.QUERY_RESULT_AVAILABLE);
    if (!avail) break;
    _tdGpuPendingQueries.shift();
    const disjoint = _tdGl.getParameter(_tdGpuExt.GPU_DISJOINT_EXT);
    if (!disjoint) {
      const ns = _tdGl.getQueryParameter(q, _tdGl.QUERY_RESULT);
      if (Number.isFinite(ns) && ns > 0) {
        _tdGpuSamples.push(ns / 1e6);
        if (_tdGpuSamples.length > 30) _tdGpuSamples.shift();
        const sorted = [..._tdGpuSamples].sort((a, b) => a - b);
        window.__td.perf.gpuMs = Number(sorted[Math.floor(sorted.length / 2)].toFixed(2));
      }
    }
    _tdGl.deleteQuery(q);
  }
}

// 清掉時間累積用的歷史（雲海、體積光的上一幀貼圖、frame 計數、上一幀的 viewProj），讓同一機位從同樣的起點開始累積。
// 用法：__td.shot(name); __td.f10Reset(); 然後等 N 幀（f10Hook 在第 N 幀擷取）。
window.__td.f10Reset = () => {
  const _oc = new THREE.Color(), _oa = renderer.getClearAlpha();
  renderer.getClearColor(_oc);
  for (const rt of [state.cloudRT, state.cloudPrevRT, state.shaftRT, state.shaftPrevRT]) {
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, true);
  }
  renderer.setClearColor(_oc, _oa);
  renderer.setRenderTarget(null);
  state.cloudFrame = 0;
  _prevViewProj.identity();
  state._hasPrevViewProj = false;
  window._prevCamPos = undefined; // 雲海的 camMoved 判斷用的上一幀相機
  state.tdEmberFrame = 0; // 炭火光池每 30 幀更新一次，要跟擷取幀數對齊
  // 路燈的發光材質是 GLB 道具載入完才登記的；freeze 的 dt = 0，燈光斜率不會再觸發 syncLampNightVisuals，所以 reset 時補一次
  if (typeof syncLampNightVisuals === "function") syncLampNightVisuals(TD_LIGHT.uTdLampW.value / 70.0);
  cloudUniforms.uTime.value = TD_FREEZE_T;
  return { frameNo: state._tdPerfFrameIdx, freeze: TD_FREEZE };
};
window.__td.tdFreeze = TD_FREEZE;
window.__td._uniforms = () => ({ cloudUniforms, cloudRay: cloudRayMat.uniforms, composite: compositeMat.uniforms, shaft: shaftMat.uniforms, TD_LIGHT });

export { _tdGl, _tdGpuExt, _tdGpuPendingQueries, _tdGpuRendererName, pollGpuTimerQueries, tryApplyTdUrlParams };
