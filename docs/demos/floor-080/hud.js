// HUD、toast、分區標籤和控制面板事件。從 index.html 原樣搬來。
import * as THREE from "three";
import { camera, ctx, scene, state } from "./core/ctx.js?v=f1a";
import { f80Clock, f80Sky, f80SkyLock } from "./sky.js?v=f1a";

function showToast(msg, bg = "rgba(180,45,35,0.92)") {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.style.background = bg;
  toast.style.display = "block";
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { toast.style.display = "none"; }, 3000);
}

document.getElementById("btnOrbit").onclick = () => ctx.setMode("orbit");
document.getElementById("btnWalk").onclick = () => ctx.setMode("walk");
document.getElementById("btnResetTimer").onclick = () => { state.walkTimer = 0; };
document.querySelectorAll("button[data-spawn]").forEach((b) => { b.onclick = () => ctx.teleportWalk(b.dataset.spawn);});

const POTION_COUNT = 0;
const btnPotionEl = document.getElementById("btnPotion");
btnPotionEl.disabled = POTION_COUNT <= 0;

function togglePotion() {
  if (POTION_COUNT <= 0) {
    state.potionRem = 0;
    btnPotionEl.classList.remove("active");
    return;
  }
  state.potionRem = state.potionRem > 0 ? 0 : 1200;
  btnPotionEl.classList.toggle("active", state.potionRem > 0);
}
function toggleBroth() {
  state.brothRem = state.brothRem > 0 ? 0 : 1200;
  document.getElementById("btnBroth").classList.toggle("active", state.brothRem > 0);
}
btnPotionEl.onclick = togglePotion;
document.getElementById("btnBroth").onclick = toggleBroth;

// 建立 8 個 3D 區名 Sprite 標籤（零外部套件，於 1280×720 全景清晰可辨）
const labelGroup = new THREE.Group();
labelGroup.visible = false;
scene.add(labelGroup);

function makeLabelSprite(text, bgHex = "rgba(15, 23, 36, 0.88)", fgHex = "#eef5fc", borderHex = "rgba(160, 195, 230, 0.7)") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 12, 496, 72, 16);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 38px "Microsoft JhengHei", sans-serif';
  ctx.fillStyle = fgHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 固定螢幕比例，讓遠端 F3 與 Boss 標籤在 1280×720 全景下同樣清晰直讀
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false});
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.24, 0.045, 1);
  sp.renderOrder = 999;
  return sp;
}

function rebuildDistrictLabels() {
  while (labelGroup.children.length > 0) {
    const ch = labelGroup.children.pop();
    if (ch.material?.map) ch.material.map.dispose();
    if (ch.material) ch.material.dispose();
  }
  const entries = [
    { text: "主城・赫利奧斯破雲站", mx: ctx.runtime.zones.helios.x, my: ctx.runtime.zones.helios.y, mz: 58, bg: "rgba(38, 52, 72, 0.92)", fg: "#ffd27a", bd: "rgba(255, 210, 122, 0.85)" },
    { text: "齒輪風道中樞（Boss）", mx: ctx.runtime.zones.gearwork.x, my: ctx.runtime.zones.gearwork.y, mz: 105, bg: "rgba(74, 54, 28, 0.92)", fg: "#ffe2a3", bd: "rgba(232, 180, 90, 0.85)" },
    ...ctx.runtime.fieldZones.map((fz) => ({
      text: fz.name, mx: fz.x, my: fz.y, mz: 48,
      bg: "rgba(18, 28, 42, 0.88)", fg: "#e6f2ff", bd: "rgba(155, 195, 230, 0.72)",
    })),
  ];
  for (const e of entries) {
    const sp = makeLabelSprite(e.text, e.bg, e.fg, e.bd);
    sp.position.set(e.mx, e.mz, -e.my);
    labelGroup.add(sp);
  }
}
window.__labelCount = () => labelGroup.children.length;

document.getElementById("toggleUi").onclick = () => { document.getElementById("ui").classList.toggle("open"); };
document.getElementById("toggleHud").onclick = () => { document.getElementById("hud").classList.toggle("open"); };
document.getElementById("chkLabels").onchange = (e) => { labelGroup.visible = e.target.checked; };

const ex = document.getElementById("ex"), exv = document.getElementById("exv");
function applyEx() {
  const s = +ex.value;
  ctx.root.scale.set(1, s, 1);
  for (const pl of ctx.brazierLights) {
    if (typeof pl.userData.baseY === "number") pl.position.y = pl.userData.baseY * s;
  }
  exv.textContent = s.toFixed(2).replace(/\.00$/, ".0") + "×";
}

document.getElementById("chkF81").onchange = (e) => { if (ctx.f81Node) ctx.f81Node.visible = e.target.checked; };
document.getElementById("chkWind").onchange = (e) => { ctx.windLines.visible = e.target.checked; };
document.getElementById("chkBraziers").onchange = (e) => {
  state.braziersLit = e.target.checked;
  for (const g of ctx.glowNodes) g.visible = state.braziersLit;
  // 開關燈改 intensity，不改 visible（燈數一變，表面 shader 全部重編）
  for (const pl of ctx.brazierLights) pl.intensity = (pl.userData.always || state.braziersLit) ? pl.userData.intensity : 0;
};

// 天空時刻滑桿（不鎖定，從該時刻起照現實速度走）與「現實時間」按鈕
document.getElementById("skyHour").oninput = (e) => { state.f80SkyLocked = false; f80Sky.meteorRateScale = 1; f80Clock.setSpeed(1); f80Clock.setHours(Number(e.target.value)); };
document.getElementById("btnSkyReal").onclick = () => { state.f80SkyLocked = false; f80Sky.meteorRateScale = 1; f80Clock.sync(); };
document.getElementById("btnDay").onclick = () => f80SkyLock("D28");
document.getElementById("btnNight").onclick = () => f80SkyLock("NIGHT");

const views = {
  top:     { pos: [0, 2600, 1], tgt: [0, 0, 0], flat: true },
  town:    { pos: [-260, 180, 1280], tgt: [0, 10, 740] },
  catwalk: { pos: [95, 55, 1260], tgt: [0, 5, 1130] },
  walkway: { pos: [1220, 110, 220], tgt: [1020, 10, 0] },
  cistern: { pos: [-820, 140, 260], tgt: [-550, 0, 0] },
  boss:    { pos: [180, 170, -480], tgt: [0, 68, -680] },
};
document.querySelectorAll("button[data-v]").forEach((b) => b.onclick = () => {
  ctx.stopHeroBreathing();
  if (ctx.mode === "walk") ctx.setMode("orbit");
  const v = views[b.dataset.v], s = v.flat ? 1 : +ex.value;
  camera.position.set(v.pos[0], v.pos[1] * s, v.pos[2]);
  ctx.controls.target.set(v.tgt[0], v.tgt[1] * s, v.tgt[2]);
});
document.getElementById("btnViewH1").onclick = () => { ctx.stopHeroBreathing(); window.__td.shot("H1", true); };
document.getElementById("btnViewH2").onclick = () => { ctx.stopHeroBreathing(); window.__td.shot("H2", true); };

const hudPos = document.getElementById("hudPos");
const hudZone = document.getElementById("hudZone");
const hudWeather = document.getElementById("hudWeather");
const hudTimer = document.getElementById("hudTimer");
const hudHypo = document.getElementById("hudHypo");
const hudRate = document.getElementById("hudRate");
const hypoBar = document.getElementById("hypoBar");
const hudBuffs = document.getElementById("hudBuffs");
const hudWindCycle = document.getElementById("hudWindCycle");
const hudAcoustic = document.getElementById("hudAcoustic");
const interactPrompt = document.getElementById("interactPrompt");
const hudFps = document.getElementById("hudFps");
const hudRender = document.getElementById("hudRender");
const hudPerf = document.getElementById("hudPerf");

export { applyEx, ex, hudAcoustic, hudBuffs, hudFps, hudHypo, hudPerf, hudPos, hudRate, hudRender, hudTimer, hudWeather, hudWindCycle, hudZone, hypoBar, interactPrompt, labelGroup, rebuildDistrictLabels, showToast, toggleBroth, togglePotion };
