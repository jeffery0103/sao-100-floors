// 手機自動分級。開機判一次裝置檔位，之後不再改；
// 自動降級只調不會讓著色器重編的東西（雲的步數和解析度），天空畫質留在開機時的檔位。
import * as skyRender from "../../shared/sky/sky-render.js";
import { renderer } from "./core/ctx.js?v=f1a";

// 共用天空 v0.3（feat/shared-sky-v0.3）的 deviceProfile 合併後，下面兩段刪掉
const WEAK_PHONE_GPU = /Mali-(4\d\d|T\d+|G31|G51|G52)\b|Adreno \(TM\) (3\d\d|4\d\d|50\d|61[023])\b|PowerVR (SGX|Rogue GE8)/i;
function ownDeviceProfile(r) {
  const nav = typeof navigator !== "undefined" ? navigator : {};
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || "") || (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches);
  let gpu = "";
  try {
    const gl = r.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
  } catch { /* 瀏覽器不給看 */ }
  const memoryGB = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const pick = (tier, reason) => ({ tier, reason, mobile, gpu, memoryGB });
  if (mobile) {
    if (WEAK_PHONE_GPU.test(gpu)) return pick("minimal", "weak-gpu");
    if (memoryGB != null && memoryGB <= 2) return pick("minimal", "low-memory");
    return pick("mobile", "mobile");
  }
  if (/Intel|UHD|Iris|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|llvmpipe/i.test(gpu)) return pick("medium", "integrated-gpu");
  return pick("high", "default");
}

function f80DeviceTier(r) {
  return (skyRender.deviceProfile ?? ownDeviceProfile)(r);
}

// sky：共用天空沒有這一檔時（minimal 要 v0.3 才有）退回 mobile
const skyName = (name) => (skyRender.SKY_QUALITY[name] ? name : "mobile");
const MOBILE_SKY_CAP = skyRender.SKY_QUALITY.mobile?.pixelRatioCap ?? 1;

// cloud 同時決定雲海、後製、表面細節三組預設（三組用同一個檔名）。cull＝小物件的裁剪距離，沒有就不裁
const TIERS = {
  high:    { pixelRatio: 1.25, cloud: "high",   sky: skyName("high"),    shadows: true,  props: true,  quickSurface: false, lodRadius: 100 },
  medium:  { pixelRatio: 1.25, cloud: "medium", sky: skyName("medium"),  shadows: true,  props: true,  quickSurface: false, lodRadius: 100 },
  low:     { pixelRatio: 1.0,  cloud: "low",    sky: skyName("low"),     shadows: true,  props: true,  quickSurface: false, lodRadius: 60,  cull: { npc: 500, hall: 120, smoke: 600, steam: 120, rails: 250 }, caps: { iceGust: 1000, iceNormal: 500, smoke: 16, smokeSize: 5.0, steam: 12, wind: 220 } },
  mobile:  { pixelRatio: Math.min(1.5, MOBILE_SKY_CAP), cloud: "low", sky: skyName("mobile"), shadows: true, props: true, quickSurface: false, lodRadius: 60, cull: { npc: 500, hall: 120, smoke: 600, steam: 120, rails: 250 }, caps: { iceGust: 800, iceNormal: 400, smoke: 12, smokeSize: 3.5, steam: 8, wind: 140 }, walkShadowHalf: 100 },
  minimal: { pixelRatio: 1.0,  cloud: "off",    sky: skyName("minimal"), shadows: false, props: false, quickSurface: true,  lodRadius: 30,  cull: { npc: 300, hall: 80, smoke: 600, steam: 120, rails: 150 }, caps: { iceGust: 300, iceNormal: 150, smoke: 8, smokeSize: 3.5, steam: 6, wind: 80 } },
};

// ?tier= 強制指定；tdQ／tdFreeze（回歸和效能腳本）不判斷，維持原本的預設
const qs = new URLSearchParams(location.search);
const forced = Object.hasOwn(TIERS, qs.get("tier") ?? "") ? qs.get("tier") : null;
const judge = !forced && !qs.has("tdQ") && qs.get("tdFreeze") !== "1";
const profile = f80DeviceTier(renderer);
// 內顯桌機（Iris、UHD、Apple GPU）自動套 low；deviceProfile 判的是 medium
const auto = profile.tier === "medium" ? "low" : profile.tier;
const name = forced ?? (judge ? auto : null);

const TIER = { ...profile, tier: name, detected: profile.tier, reason: forced ? "forced" : judge ? profile.reason : "td-params" };
const TIER_CFG = name ? TIERS[name] : null; // null＝不套任何檔位

// ?tdOff=dome,stars,cloudsea,f81,post,shadow,npc,props 量各項成本（只改可見性或跳過 pass）
const TD_OFF = new Set((qs.get("tdOff") ?? "").split(",").map((s) => s.trim()).filter(Boolean));

// 要在天空建立之前定案（陰影開關是 program 的參數）
if (TIER_CFG && !TIER_CFG.shadows) renderer.shadowMap.enabled = false;

export { TD_OFF, TIER, TIER_CFG, f80DeviceTier };
