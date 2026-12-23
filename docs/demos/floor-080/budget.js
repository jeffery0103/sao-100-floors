// 材質稽核與效能預算（只讀場景，不改畫面）。
import * as THREE from "three";
import { renderer, scene } from "./core/ctx.js?v=f1a";
import { pbrMats } from "./materials.js?v=f1a";

const Y = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const GLOBAL = [0.00797, 0.801]; // sRGB #14161A～#EBE7DF

// 材質庫表的 albedo 範圍（線性 Y）
const ROWS = {
  steelPlate: [0.08, 0.16], galvSteel: [0.20, 0.30], treadSteel: [0.10, 0.16], grating: [0.08, 0.16], hullPaint: [0.015, 0.40],
  castIron: [0.03, 0.06], brass: [0.25, 0.60], stoneWall: [0.15, 0.20], oak: [0.04, 0.12], roof: [0.12, 0.22], cobble: [0.15, 0.26], frost: [0.25, 0.40],
};
const KEY_ROW = {
  instancedSteel: "galvSteel", instancedTruss: "galvSteel", instancedPost: "galvSteel", instancedRail: "galvSteel", instancedGirder: "galvSteel",
  instancedGirderWarren: "galvSteel", rivetStrip: "galvSteel", gratingVent: "galvSteel", f81Ceiling: "galvSteel", gearChain: "galvSteel",
  checkerPlateWalkway: "treadSteel", checkerPlateRoute: "treadSteel", gratingCatwalk: "grating",
  hullSlab: "hullPaint", hullTown: "hullPaint", hullDefault: "hullPaint", hullGearwork: "hullPaint", hullF079: "hullPaint", hullPillarsF81: "hullPaint",
  ice: "frost",
};
const SUITE_ROW = { castle_stone: "stoneWall", oak_wood: "oak", roof: "roof", cobble: "cobble", dark_iron: "castIron" };

// ---- 貼圖平均（只取 UV 有覆蓋的像素；沒有 UV 就整張）----
const imgCache = new Map();
function pixels(tex) {
  if (imgCache.has(tex)) return imgCache.get(tex);
  let out = null;
  try {
    const img = tex.image;
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, 256, 256);
    out = g.getImageData(0, 0, 256, 256).data;
  } catch { out = null; }
  imgCache.set(tex, out);
  return out;
}
function uvMask(geometry, flipY) {
  const uv = geometry?.attributes?.uv;
  if (!uv) return null;
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff";
  const idx = geometry.index;
  const n = idx ? idx.count : uv.count;
  const at = (i) => {
    const k = idx ? idx.getX(i) : i;
    let u = uv.getX(k), v = uv.getY(k);
    // 只把超出 0～1 的 UV 折回來；剛好 1.0 不能折成 0，不然整片四邊形的遮罩會變空的
    if (u < 0 || u > 1) u -= Math.floor(u);
    if (v < 0 || v > 1) v -= Math.floor(v);
    return [u * 256, (flipY ? 1 - v : v) * 256];
  };
  g.beginPath();
  for (let i = 0; i + 2 < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath();
  }
  g.fill();
  return g.getImageData(0, 0, 256, 256).data;
}
function texMean(tex, geometries) {
  const d = pixels(tex);
  if (!d) return null;
  const srgb = tex.colorSpace === THREE.SRGBColorSpace;
  const masks = geometries.map((geo) => uvMask(geo, tex.flipY)).filter(Boolean);
  let sum = 0, weight = 0, dark = 0, covered = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (masks.length && !masks.some((m) => m[i + 3] > 127)) continue;
    const w = d[i + 3] / 255;
    const y = srgb ? 0.2126 * lin(d[i] / 255) + 0.7152 * lin(d[i + 1] / 255) + 0.0722 * lin(d[i + 2] / 255)
      : (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    sum += w * y; weight += w;
    if (w > 0.5) { covered += 1; if (y < GLOBAL[0]) dark += 1; }
  }
  return weight ? { Y: sum / weight, darkRatio: covered ? dark / covered : 0 } : null;
}

// ---- 材質走訪 ----
function collect() {
  const map = new Map();
  scene.traverse((o) => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      let r = map.get(m.uuid);
      if (!r) { r = { m, objects: [] }; map.set(m.uuid, r); }
      r.objects.push(o);
    }
  });
  return [...map.values()];
}

// 頂點色／instance 色的最小、最大（線性、乘上材質色後的 Y）
function colorRange(m, objects) {
  const base = m.color ? m.color : new THREE.Color(1, 1, 1);
  const tmp = new THREE.Color();
  let lo = Infinity, hi = -Infinity, tinted = false;
  const see = (c) => { const y = Y(c.multiply(base)); if (y < lo) lo = y; if (y > hi) hi = y; };
  for (const o of objects) {
    if (o.isInstancedMesh && o.instanceColor) {
      tinted = true;
      for (let i = 0; i < o.count; i++) { o.getColorAt(i, tmp); see(tmp); }
    } else {
      const ca = m.vertexColors && o.geometry?.attributes?.color;
      if (ca && ca.count) { tinted = true; for (let i = 0; i < ca.count; i++) see(tmp.setRGB(ca.getX(i), ca.getY(i), ca.getZ(i))); }
    }
  }
  if (tinted && !Number.isFinite(lo)) return { lo: null, hi: null, tinted }; // instance 數 0 的池子：沒有實際上色的表面，不判
  if (!tinted) { const y = m.color ? Y(m.color) : null; return { lo: y, hi: y, tinted }; }
  return { lo, hi, tinted: true };
}

const r4 = (v) => (v === null || v === undefined ? null : +v.toFixed(4));

export function matAudit() {
  const names = new Map(Object.entries(pbrMats).map(([k, m]) => [m.uuid, k]));
  const rows = [];
  for (const { m, objects } of collect()) {
    const u = m.userData?.tdUniforms, p = m.userData?.tdParams;
    const key = names.get(m.uuid) || null;
    const lit = m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
    const glass = lit && m.transparent && m.opacity < 1;
    let row = null;
    if (u && p) row = KEY_ROW[key] || (u.uBrassVerdi?.value > 0.5 ? "brass" : null) || (key ? null : SUITE_ROW[p.key] || null);
    else if (lit && !m.map && m.color && m.color.getHex() === 0x383a3e) row = "castIron";
    const range = row ? ROWS[row] : null;
    const cr = colorRange(m, objects);
    const tex = lit && m.map ? texMean(m.map, u ? [] : [...new Set(objects.map((o) => o.geometry))]) : null;
    const age = u ? (u.uAge?.value ?? p?.age ?? 0) : 0;
    // 基底 Y：共用表面 shader 的 diff 貼圖只當細節，底色＝材質色 × 頂點色 ×（1 − 0.3 × age）；一般有貼圖的材質＝貼圖平均 × color
    let lo = cr.lo, hi = cr.hi;
    if (u && lo !== null) { lo *= 1 - 0.3 * age; hi *= 1 - 0.3 * age; }
    else if (tex) { lo = hi = tex.Y * (m.color ? Y(m.color) : 1); }
    else if (lit && m.map) { lo = hi = null; } // 有貼圖但讀不到平均：不拿材質色（白）來判
    const exempt = !lit ? "發光／光源／非受光材質" : (m.userData?.tdAlbedoExempt || null);
    const inGlobal = lo === null || exempt || glass ? null : lo >= GLOBAL[0] - 1e-6 && hi <= GLOBAL[1] + 1e-6;
    const inRow = lo === null || !range || exempt || glass ? null : lo >= range[0] - 1e-3 && hi <= range[1] + 1e-3;
    let level = "ok";
    if (exempt) level = "exempt";
    else if (glass) level = "glass";
    else if (inGlobal === false) level = "error";
    else if (inRow === false) level = cr.tinted || row === "frost" ? "warn" : "error";
    const w = (name) => (u?.[name] ? r4(u[name].value) : null);
    rows.push({
      uuid: m.uuid.slice(0, 8), type: m.type, name: m.name || "", key, row, range,
      colorY: m.color ? r4(Y(m.color)) : null, baseY: exempt || glass ? null : [r4(lo), r4(hi)],
      texY: tex ? r4(tex.Y * (m.color ? Y(m.color) : 1)) : null, texDarkRatio: tex ? r4(tex.darkRatio) : null,
      roughness: p ? [p.roughMin, p.roughMax] : (m.roughness ?? null),
      weather: u ? { rustAmt: w("uRustAmt"), grimeAmt: w("uGrimeAmt"), streakAmt: w("uStreakAmt"), snowBase: w("uSnowBase"), frostAmt: w("uFrostAmt"), age: r4(age), modeUp: w("uModeUp"), modeSide: w("uModeSide"), upAlbedoScale: w("uUpAlbedoScale") } : null,
      vertexColored: cr.tinted, surface: Boolean(u), exempt, inGlobal, inRow, level, meshes: objects.length,
    });
  }
  const byLevel = rows.reduce((a, r) => { a[r.level] = (a[r.level] || 0) + 1; return a; }, {});
  return { count: rows.length, byLevel, errors: rows.filter((r) => r.level === "error"), materials: rows };
}

// 舊介面（頂點色／instance 色的全域上下限檢查），保留給舊的驗收腳本
export function albedoAudit() {
  const a = matAudit();
  const bad = [], exempt = [];
  let checked = 0, textured = 0, glass = 0;
  for (const r of a.materials) {
    if (r.level === "exempt") { if (r.exempt && r.exempt !== "發光／光源／非受光材質") exempt.push({ name: r.key || r.name || r.uuid, reason: r.exempt }); continue; }
    if (r.level === "glass") { glass += 1; continue; }
    if (r.texY !== null && !r.surface) { textured += 1; continue; }
    checked += 1;
    if (r.inGlobal === false) bad.push({ name: r.key || r.name || r.uuid, Y: r.baseY, vc: r.vertexColored });
  }
  return { checked, textured, glass, violations: bad.length, bad, exempt };
}

// ---- 預算 ----
const LIMITS = { calls: 160, triangles: 450000, gpuMs: 11.0, lights: 4 };
const TEX_LIMITS = { off: [160, 256], low: [160, 256], medium: [224, 320], high: [320, 512] }; // [材質貼圖 MB, GPU 總量 MB]

// f4_texmem.mjs 在載入前掛好 window.__glmem（WebGL 實際配置）；沒掛就回 null（不用公式估）
function textureMB() {
  if (typeof window.__glmem !== "function") return null;
  const gl = window.__glmem();
  const sum = (list) => list.reduce((s, t) => s + t.bytes, 0) / 1048576;
  const material = sum(gl.textures.filter((t) => t.mips !== 1));
  return { material: +material.toFixed(1), total: +(sum(gl.textures) + sum(gl.renderbuffers)).toFixed(1) };
}

// 讓所有場景材質引用的貼圖都上傳到 GPU（量記憶體前用）
export function uploadAllTextures() {
  const seen = new Set();
  const add = (t) => { if (t?.isTexture && !t.isRenderTargetTexture && t.image && !seen.has(t)) { seen.add(t); try { renderer.initTexture(t); } catch { /* 略 */ } } };
  scene.traverse((o) => {
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      Object.values(m).forEach(add);
      Object.values(m.uniforms || {}).forEach((x) => add(x?.value));
      Object.values(m.userData?.tdUniforms || {}).forEach((x) => add(x?.value));
    }
  });
  return seen.size;
}

export function budget() {
  const ri = window.__td?.renderInfo || {};
  const gpuMs = window.__td?.perf?.gpuMs ?? null;
  let lights = 0, lightsVisible = 0;
  scene.traverse((o) => { if (o.isPointLight || o.isSpotLight) { lights += 1; if (o.visible) lightsVisible += 1; } });
  const tier = document.getElementById("selCloudQuality")?.value || "medium";
  const tex = textureMB();
  const [texMax, totalMax] = TEX_LIMITS[tier] || TEX_LIMITS.medium;
  const over = [];
  const check = (what, value, limit) => { if (value !== null && value !== undefined && value > limit) over.push({ what, value, limit, by: +(value - limit).toFixed(2) }); };
  check("calls", ri.calls ?? null, LIMITS.calls);
  check("triangles", ri.triangles ?? null, LIMITS.triangles);
  check("gpuMs", gpuMs, LIMITS.gpuMs);
  check("lights", lights, LIMITS.lights);
  if (tex) { check("textureMaterialMB", tex.material, texMax); check("textureTotalMB", tex.total, totalMax); }
  return {
    tier, calls: ri.calls ?? null, triangles: ri.triangles ?? null, gpuMs, textureMB: tex, lights, lightsVisible,
    limits: { ...LIMITS, textureMaterialMB: texMax, textureTotalMB: totalMax }, over, budgetOk: over.length === 0,
  };
}
