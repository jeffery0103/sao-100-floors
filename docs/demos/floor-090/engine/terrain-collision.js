/**
 * 第 90 層《蒼穹迴廊》— 1:1 高懸崖巨峽谷地形、2048px 世界空間三級道路色標貼圖、35m 岩鐵底盤與 MeshBVH 碰撞引擎 (Pass 4)
 *
 * Pass 4 核心升級：
 * 1. 純天然高懸崖巨峽谷（零人工圓柱體）：直接將大峽谷東岸高地與東南礦場地形拔高至 Y = +52m ~ +70m，
 *    西岸城外崖脊隆起至 +38m ~ +62m，配合谷底深切至 -24.5m（仍完整包覆於 -35m 實心岩鐵承重盤內）與高密度地形網格，
 *    純靠地形本身呈現 76m–94m 壯闊刀削深淵落差！
 * 2. 世界空間道路顏色直接標記系統（2048×2048 CanvasTexture -> Terrain Shader）：
 *    不對地面道路進行 3D 網格建模（徹底杜絕斜坡穿模與吃土黑線），直接在地形表面以分級清晰色彩繪製
 *    「一級主幹道與廣場 → 二級街區小路 → 三級每戶門前入戶小路」。
 */

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import {
  METRICS,
  PALETTE,
  SUB_ZONES,
  TOWN_PLAZAS,
  HERO_LANDMARK_SLOTS
} from '../config/world-data.js';
import { injectClayShader } from './asset-slots.js';

const F090_TEX_BASE = new URL('../textures/', import.meta.url);
const _f090TexLoader = new THREE.TextureLoader();
const _f090TexCache = new Map();

function loadF090Tex2k(filename, { isColor = false } = {}) {
  const key = `${filename}::${isColor ? 'srgb' : 'lin'}`;
  if (_f090TexCache.has(key)) return _f090TexCache.get(key);
  const url = new URL(filename, F090_TEX_BASE).href;
  const tex = _f090TexLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  _f090TexCache.set(key, tex);
  return tex;
}

function loadF090Pbr2kSuite(prefix) {
  return {
    diff: loadF090Tex2k(`${prefix}_diff.webp`, { isColor: true }),
    nor: loadF090Tex2k(`${prefix}_nor.webp`, { isColor: false }),
    hra: loadF090Tex2k(`${prefix}_hra.webp`, { isColor: false }) // R=Displacement, G=Roughness, B=AO
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 平滑階梯斷層量化：台頂平緩覆雪、階緣形成清晰陡峭冷岩斷層崖面 */
function smoothTerrace(val, steps = 3, sharpness = 3.8) {
  const v = clamp(val, 0, 0.9999) * steps;
  const idx = Math.floor(v);
  const frac = v - idx;
  const halfBand = 0.5 / sharpness;
  const s = smoothstep(0.5 - halfBand, 0.5 + halfBand, frac);
  return (idx + s) / steps;
}

function distToSegment2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz || 1e-6;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function terrainFbm(x, z) {
  const n1 = Math.sin(x * 0.0085 + 0.4) * Math.cos(z * 0.0078 - 0.3);
  const n2 = Math.sin(x * 0.019 - z * 0.016 + 1.7) * 0.52;
  const n3 = Math.cos(x * 0.041 + z * 0.037 - 0.9) * 0.24;
  const n4 = Math.sin(x * 0.085 - z * 0.079) * 0.10;
  return n1 + n2 + n3 + n4;
}

const GORGE_SPINE = [
  [292, 545],  // 鑄鐘坊東側深淵起點
  [335, 360],  // 雙索纜車橫跨峽谷段
  [410, 155],  // 懸索橋橫跨峽谷中北段
  [515, 25],   // 東北彎折深谷
  [665, -15],  // 向東緣張開峽口
  [815, -30]   // 圓盤東緣懸崖裂口
];

export function getGorgeMetrics(x, z) {
  let minDist = 1e9;
  let bestIdx = 0;
  let bestT = 0;

  for (let i = 0; i < GORGE_SPINE.length - 1; i++) {
    const [ax, az] = GORGE_SPINE[i];
    const [bx, bz] = GORGE_SPINE[i + 1];
    const { dist, t } = distToSegment2D(x, z, ax, az, bx, bz);
    if (dist < minDist) {
      minDist = dist;
      bestIdx = i;
      bestT = t;
    }
  }

  const progress = (bestIdx + bestT) / (GORGE_SPINE.length - 1);
  const halfWidth = 46 + progress * 54 + Math.sin(x * 0.055 + z * 0.048) * 8.0;
  const rimWidth = 11.5;
  const raw = 1.0 - smoothstep(halfWidth - rimWidth, halfWidth + rimWidth * 0.25, minDist);
  return {
    factor: x < 192 ? 0 : Math.pow(raw, 0.75),
    minDist,
    halfWidth,
    progress
  };
}

export function getGorgeFactor(x, z) {
  if (x < 192) return 0;
  return getGorgeMetrics(x, z).factor;
}

const FLATTEN_PADS = [
  ...TOWN_PLAZAS.map((p) => ({ x: p.mapX, z: -p.mapY, y: p.floorZ, r: p.radiusM + 14 })),
  // 報時古鐘樓中央小廣場平滑整平墊（拆除中央方塊台後，讓鐘樓周圍成為寬敞平坦的城心石板小廣場！）
  { x: 0, z: 528, y: 12.2, r: 30 },
  ...HERO_LANDMARK_SLOTS
    .filter((s) => s.id !== 'lantern-rim-overlook' && s.id !== 'keepers-vestibule')
    .map((s) => ({
      x: s.mapPos.x,
      z: -s.mapPos.y,
      y: s.mapPos.floorZ,
      r: Math.max(s.size[0], s.size[2]) * 0.65 + 10
    })),
  // 東南峽谷對岸高崖《深谷礦索中途驛》與《天穹隕鐵露天礦場》
  { x: 382, z: 460, y: 53.5, r: 34 },
  { x: 520, z: 420, y: 54.0, r: 88 },
  // 西郊 8 人擴編版《斷拱守風營》、下沉式《破碎星象石環遺址》、《星海晶簇露頭》與正北 Ø96m《無頂星海劍塚》
  { x: -390, z: 110, y: 17.5, r: 46 },
  { x: -425, z: -125, y: 27.5, r: 36 },
  { x: 325, z: -125, y: 39.5, r: 32 },
  { x: -565, z: -65, y: 18.5, r: 28 },
  { x: 0, z: -505, y: 24.0, r: 62 },
  { x: -16, z: -380, y: 22.0, r: 22 }
];

// 支援外部獨立編輯器導出之輕量純資料地形微調清單（terrainSculpts，附包圍盒早退極速濾除！）
let _terrainSculpts = [];
let _sculptBounds = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };

export function setTerrainSculpts(list) {
  _terrainSculpts = Array.isArray(list) ? list : [];
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < _terrainSculpts.length; i++) {
    const sc = _terrainSculpts[i];
    const r = sc.radius || 18;
    if (sc.x - r < minX) minX = sc.x - r;
    if (sc.x + r > maxX) maxX = sc.x + r;
    if (sc.z - r < minZ) minZ = sc.z - r;
    if (sc.z + r > maxZ) maxZ = sc.z + r;
  }
  _sculptBounds = { minX, maxX, minZ, maxZ };
}

export function getTerrainSculpts() {
  return _terrainSculpts;
}

export function applyTerrainSculptsOffset(x, z, baseH) {
  if (x < _sculptBounds.minX || x > _sculptBounds.maxX || z < _sculptBounds.minZ || z > _sculptBounds.maxZ) {
    return baseH;
  }
  let h = baseH;
  for (let i = 0; i < _terrainSculpts.length; i++) {
    const sc = _terrainSculpts[i];
    const r = sc.radius || 18;
    const dx = x - sc.x;
    const dz = z - sc.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    const t = Math.sqrt(d2) / r;
    const falloff = (1 - t * t);
    const w = falloff * falloff; // 平滑四次方權重，零硬邊折痕！
    if (sc.mode === 'flatten' && typeof sc.targetY === 'number') {
      const k = clamp(w * (sc.strength ?? 0.85), 0, 1);
      h = h * (1 - k) + sc.targetY * k;
    } else if (sc.mode === 'raise' || sc.mode === 'lower') {
      const dir = sc.mode === 'lower' ? -1 : 1;
      h += dir * (sc.amount ?? 1.5) * w;
    }
  }
  return h;
}

/** 即時重算地形表面網格頂點高度與法線（可限定局部圓域只重算筆刷附近頂點，供獨立編輯器 60 FPS 即時刷地！） */
export function refreshTerrainMeshGeometry(topMesh, region = null) {
  if (!topMesh || !topMesh.geometry) return;
  const posAttr = topMesh.geometry.attributes.position;
  const count = posAttr.count;
  const hasRegion = region && typeof region.x === 'number' && typeof region.z === 'number' && region.radius > 0;
  const r2Max = hasRegion ? (region.radius + 14) * (region.radius + 14) : 0;

  for (let i = 0; i < count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    if (hasRegion) {
      const dx = vx - region.x;
      const dz = vz - region.z;
      if (dx * dx + dz * dz > r2Max) continue;
    }
    posAttr.setY(i, getTerrainHeight(vx, vz));
  }
  posAttr.needsUpdate = true;
  topMesh.geometry.computeVertexNormals();
  topMesh.geometry.computeBoundingSphere();
}

export function getTerrainHeight(x, z) {
  // 1. 南城《守燈廊》流暢平滑的天然緩坡碗狀山城（零突兀台階斷坎、零馬路斑馬線假樓梯！）
  const distTown = Math.hypot((x + 8) * 0.92, z - 535);
  const inTown = 1.0 - smoothstep(225, 298, distTown);

  const townSlopeT = clamp((730 - z) / (730 - 315), 0, 1);
  // 順暢連續 4.8% 緩坡爬升（配合廣域水平廣場與地標整平墊，讓青石板大道平順優雅貫穿全城！）
  const valleySideRise = smoothstep(22, 195, Math.abs(x)) * 4.2;
  const townBaseY = clamp(2.0 + townSlopeT * 20.0 + valleySideRise, 2.0, 25.5);

  // 2. 城外基底高台 + 郊區起伏山坡
  const northT = clamp((320 - z) / 860, 0, 1);
  let wildY = 15.5 + northT * 7.5;

  const axisRoadMask = smoothstep(24, 92, Math.abs(x));
  const fbm = terrainFbm(x, z);
  wildY += fbm * 4.8 * (0.28 + 0.72 * axisRoadMask);

  // 西郊《覆霜斷拱荒原》階梯狀風蝕冷岩斷層台地與矮石嶺（Sightline Blockers，徹底打破一眼望穿的平坦雪餅感！）
  const westHillMask = smoothstep(-215, -340, x) * smoothstep(545, 310, z);
  const westMesaWave = clamp(0.52 + 0.48 * Math.sin(x * 0.011 + z * 0.009 + fbm * 0.55), 0, 1);
  wildY += westHillMask * smoothTerrace(westMesaWave, 3, 4.0) * 18.5;

  // 西南斷層前嶺（環抱 8 人斷拱營南翼）
  const swMesaDist = Math.hypot((x + 485) * 0.72, (z - 285) * 0.95);
  const swMesa = smoothTerrace(1.0 - smoothstep(25, 185, swMesaDist), 2, 4.2) * 16.0;
  wildY += swMesa;

  // 【大峽谷兩岸天然高懸崖地形大幅拉高！】
  // (A) 東岸與東南整片高崖台地大幅抬升 (+35m 疊加基礎地形，使東岸懸崖頂高達 Y = +52m ~ +70m！)
  const eastHighMesaMask = smoothstep(235, 390, x) * smoothstep(-160, 120, z + (x - 320) * 0.55);
  wildY += eastHighMesaMask * 35.5;

  // (B) 峽谷西岸／北岸天然懸崖山脊抬升（位於守燈廊東城牆外側 X>205、Z<465，使西岸懸崖同樣高聳險峻達 +46m~+64m！）
  if (x > 185) {
    const gm = getGorgeMetrics(x, z);
    const cliffBand = 1.0 - smoothstep(gm.halfWidth + 8, gm.halfWidth + 215, gm.minDist);
    const northOfFoundry = smoothstep(495, 340, z);
    wildY += cliffBand * northOfFoundry * (28.0 + fbm * 3.5);
  }

  // 東北三階風蝕岩層高台與山峰（托起東北墜落巨齒輪與星象遺址）
  const nePeakDist = Math.hypot((x - 315) * 0.68, (z + 195) * 0.88);
  const neTerrace = smoothTerrace(1.0 - smoothstep(30, 245, nePeakDist), 3, 4.2) * 24.5;
  wildY += Math.max(0, neTerrace + (1.0 - smoothstep(40, 220, nePeakDist)) * fbm * 3.5);

  // 西北三階斷層雪嶺（成為正北劍塚西翼的天然岩壁屏風）
  const nwHillDist = Math.hypot((x + 295) * 0.72, (z + 275) * 0.86);
  const nwTerrace = smoothTerrace(1.0 - smoothstep(28, 225, nwHillDist), 3, 4.0) * 21.5;
  wildY += Math.max(0, nwTerrace + (1.0 - smoothstep(40, 200, nwHillDist)) * fbm * 3.0);

  // 北中軸 4 道共鳴門兩側天然岩脊隘口隆起
  if (z < 60 && z > -365) {
    const gateChoke = smoothstep(14, 38, Math.abs(x)) * (1.0 - smoothstep(85, 165, Math.abs(x)));
    const alongGates = Math.pow(Math.cos((z - 15) * 0.0314), 2);
    wildY += gateChoke * (4.2 + alongGates * 5.5);
  }

  let h = townBaseY * inTown + wildY * (1.0 - inTown);

  // 南緣弧形託付迴廊帶平順延伸至南懸崖最外緣 (+2.2m)
  const rCenter = Math.hypot(x, z);
  if (z > 695 && Math.abs(x) < 155) {
    const southArcT = smoothstep(705, 748, rCenter);
    h = h * (1.0 - southArcT) + 2.2 * southArcT;
  }

  // 3. 地標與廣場整平台座融合
  for (let i = 0; i < FLATTEN_PADS.length; i++) {
    const pad = FLATTEN_PADS[i];
    const d = Math.hypot(x - pad.x, z - pad.z);
    if (d < pad.r) {
      const w = 1.0 - smoothstep(pad.r * 0.54, pad.r, d);
      h = h * (1.0 - w) + pad.y * w;
    }
  }

  // 東南高崖礦場中央下凹階梯露天採礦坑
  const pitDist = Math.hypot(x - 535, z - 415);
  if (pitDist < 46) {
    const pitStep = Math.floor((1.0 - pitDist / 46) * 3.5) / 3.5;
    h -= pitStep * 6.8;
  }

  // 4. 東側《冰霧配重裂谷》深切至 -24.5m 封底深淵（包於 -35m 實心岩鐵底板內，兩岸天然懸崖落差達 76~94m！）
  const gorge = getGorgeFactor(x, z);
  if (gorge > 0.001) {
    const gorgeFloorY = -24.5 + Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.85;
    h = h * (1.0 - gorge) + gorgeFloorY * gorge;
  }

  // 5. 疊加 scene-overrides.json 純資料地形雕刻微調（無資料時零開銷）
  if (_terrainSculpts.length > 0) {
    h = applyTerrainSculptsOffset(x, z, h);
  }

  return h;
}

function getDiscRimRadius(angleRad) {
  const n =
    Math.sin(angleRad * 11.0) * 3.0 +
    Math.cos(angleRad * 23.0 + 0.7) * 2.0 +
    Math.sin(angleRad * 47.0) * 1.0;
  let southDiff = Math.abs(angleRad - Math.PI * 0.5);
  if (southDiff > Math.PI) southDiff = Math.PI * 2 - southDiff;
  const noiseScale = smoothstep(0.22, 0.34, southDiff);
  return METRICS.discRadiusM + 0.6 * (1.0 - noiseScale) + n * noiseScale;
}

export function querySubZone(wx, wz) {
  const mx = wx;
  const my = -wz;
  for (const z of SUB_ZONES) {
    const d = Math.hypot(mx - z.centerMap.x, my - z.centerMap.y);
    if (d <= z.radiusM) return z;
  }
  const r = Math.hypot(wx, wz);
  if (r >= 745) {
    return {
      id: 'starlight-rim-ring',
      nameZh: '外環星海懸廊 (750–775m 露天帶)',
      safeZone: false,
      tempOffsetC: -2.0,
      windFactor: 1.05,
      friction: 0.66
    };
  }
  return SUB_ZONES[SUB_ZONES.length - 1];
}

/**
 * 通用世界空間分級石板路網烘焙器：支援全島總圖（1600m）與守燈廊專屬 3.2 倍高清城區圖（500m，4.1 px/m！）
 */
let _townRoadSurfaceGrid = null;
const _TOWN_ROAD_GRID_SIZE = 256;

/**
 * 查詢世界座標 (x, z) 的地表行走材質（供 S09 三材質動態腳步聲與互動判斷，零額外 GPU 讀回！）
 * @returns {'marble' | 'stone' | 'snow'}
 */
export function sampleSurfaceType(x, z) {
  // 正南外懸白大理石觀景長廊與託付迴廊前平台
  if (Math.abs(x) <= 46.0 && z >= 758.0 && z <= 822.0) {
    return 'marble';
  }
  if (_townRoadSurfaceGrid) {
    const u = (x - -265.0) / 500.0;
    const v = (z - 265.0) / 500.0;
    if (u >= 0.0 && u <= 1.0 && v >= 0.0 && v <= 1.0) {
      const ix = Math.min(_TOWN_ROAD_GRID_SIZE - 1, Math.max(0, Math.floor(u * _TOWN_ROAD_GRID_SIZE)));
      const iz = Math.min(_TOWN_ROAD_GRID_SIZE - 1, Math.max(0, Math.floor(v * _TOWN_ROAD_GRID_SIZE)));
      if (_townRoadSurfaceGrid[iz * _TOWN_ROAD_GRID_SIZE + ix] > 82) {
        return 'stone';
      }
    }
  }
  return 'snow';
}

function buildWorldRoadColorTexture(
  roadPaintItems = [],
  { size = 2048, minX = -800.0, maxX = 800.0, minZ = -800.0, maxZ = 800.0, detailedPlaza = false } = {}
) {
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const SCALE = size / spanX;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const toX = (wx) => ((wx - minX) / spanX) * size;
  const toY = (wz) => ((wz - minZ) / spanZ) * size;

  const paths = roadPaintItems.filter((it) => it.type === 'path' && it.points?.length >= 2);
  const plazas = roadPaintItems.filter((it) => it.type === 'plaza');
  const doorRects = roadPaintItems.filter((it) => it.type === 'doorrect');

  // 利用 RGB 色彩通道區分「主路／廣場（冷灰藍 R<=B）」與「小徑／支巷／門階（暖褐標記 R-B>0.18）」，零額外紋理採樣！
  // 收緊 borderExtraM 與廣場外緣，嚴格貼齊 3D 切石石壆，徹底杜絕石磚紋理溢畫到外側雪地！
  const tierStyle = {
    doorstep: { fill: '#9c6848', border: '#6c4933', borderExtraM: 0.25 },
    alley:    { fill: '#966344', border: '#664530', borderExtraM: 0.35 },
    trail:    { fill: '#946142', border: '#64442f', borderExtraM: 0.35 },
    main:     { fill: '#545a68', border: '#333945', borderExtraM: 0.40 }
  };

  function strokeTierPaths(tierName, isBorderPass) {
    const st = tierStyle[tierName] || tierStyle.alley;
    ctx.strokeStyle = isBorderPass ? st.border : st.fill;
    for (const p of paths) {
      if (p.tier !== tierName) continue;
      const widthM = p.width || 4.0;
      ctx.lineWidth = Math.max(1.5, (widthM + (isBorderPass ? st.borderExtraM : 0)) * SCALE);
      ctx.beginPath();
      ctx.moveTo(toX(p.points[0][0]), toY(p.points[0][1]));
      for (let i = 1; i < p.points.length; i++) {
        ctx.lineTo(toX(p.points[i][0]), toY(p.points[i][1]));
      }
      ctx.stroke();
    }
  }

  function fillDoorRects(isBorderPass) {
    if (isBorderPass) return; // 取消暗灰外擴框，讓門階石板直接以 2K 實拍石塊高度咬入積雪！
    ctx.fillStyle = '#966344';
    for (const dr of doorRects) {
      ctx.save();
      ctx.translate(toX(dr.x), toY(dr.z));
      ctx.rotate(-(dr.rotY || 0));
      const rw = dr.w * SCALE;
      const rd = dr.d * SCALE;
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }
  }

  // 第一遍：由次到主繪製所有道路、方正門階與廣場的深色路緣石邊框（已徹底移除醜陋孤立黑圓餅 doorpad！）
  fillDoorRects(true);
  strokeTierPaths('doorstep', true);
  strokeTierPaths('trail', true);
  strokeTierPaths('alley', true);
  strokeTierPaths('main', true);

  for (const pl of plazas) {
    ctx.fillStyle = '#3e424b';
    ctx.beginPath();
    ctx.arc(toX(pl.x), toY(pl.z), (pl.r + 0.08) * SCALE, 0, Math.PI * 2);
    ctx.fill();
  }

  // 第二遍：由次到主填充石板主路面
  fillDoorRects(false);
  strokeTierPaths('doorstep', false);
  strokeTierPaths('trail', false);
  strokeTierPaths('alley', false);
  strokeTierPaths('main', false);

  // 第三遍（僅城區高清圖）：一級主幹道雙側白石導引內邊線＋中央淺灰大理石中脊帶！
  if (detailedPlaza) {
    ctx.strokeStyle = 'rgba(176, 186, 202, 0.34)';
    for (const p of paths) {
      if (p.tier !== 'main') continue;
      ctx.lineWidth = Math.max(2.0, ((p.width || 8.2) * 0.24) * SCALE);
      ctx.beginPath();
      ctx.moveTo(toX(p.points[0][0]), toY(p.points[0][1]));
      for (let i = 1; i < p.points.length; i++) {
        ctx.lineTo(toX(p.points[i][0]), toY(p.points[i][1]));
      }
      ctx.stroke();
    }
  }

  for (const pl of plazas) {
    const px = toX(pl.x);
    const pz = toY(pl.z);
    ctx.fillStyle = '#545a68';
    ctx.beginPath();
    ctx.arc(px, pz, pl.r * SCALE, 0, Math.PI * 2);
    ctx.fill();

    const isPolarPlaza =
      (Math.abs(pl.x) < 1.0 && Math.abs(pl.z - 686.0) < 1.5) ||
      (Math.abs(pl.x + 192.0) < 1.5 && Math.abs(pl.z - 582.0) < 1.5) ||
      (Math.abs(pl.x) < 1.0 && Math.abs(pl.z - 355.0) < 1.5) ||
      (Math.abs(pl.x - 56.0) < 1.5 && Math.abs(pl.z - 632.0) < 1.5) ||
      (Math.abs(pl.x) < 1.0 && Math.abs(pl.z - 528.0) < 1.5);
    if (!isPolarPlaza) {
      // 其他小廣場維持雙層白石星環 Canvas 裝飾鋪面線；三大圓形廣場皆由片元著色器 4K 數學級極座標同心石磚精繪！
      ctx.strokeStyle = '#9aa0ac';
      ctx.lineWidth = 1.35 * SCALE;
      ctx.beginPath();
      ctx.arc(px, pz, Math.max(4, pl.r - 2.4) * SCALE, 0, Math.PI * 2);
      ctx.stroke();

      if (detailedPlaza && pl.r > 18) {
        ctx.strokeStyle = 'rgba(196, 200, 210, 0.62)';
        ctx.lineWidth = 1.15 * SCALE;
        ctx.beginPath();
        ctx.arc(px, pz, pl.r * 0.56 * SCALE, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(182, 188, 198, 0.50)';
        ctx.lineWidth = 0.9 * SCALE;
        ctx.beginPath();
        ctx.arc(px, pz, pl.r * 0.28 * SCALE, 0, Math.PI * 2);
        ctx.stroke();

        for (let ri = 0; ri < 8; ri++) {
          const ang = (ri / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(ang) * pl.r * 0.28 * SCALE, pz + Math.sin(ang) * pl.r * 0.28 * SCALE);
          ctx.lineTo(px + Math.cos(ang) * (pl.r - 2.4) * SCALE, pz + Math.sin(ang) * (pl.r - 2.4) * SCALE);
          ctx.stroke();
        }
      }
    }
  }

  // 為城區高清道路圖生成 ~1.25m 寬平滑距離場（SDF）：供片元著色器做 100% 實體雪緣 HeightLerp，徹底告別 90° 硬切割且絕不半透明漸變！
  let finalCanvas = canvas;
  if (detailedPlaza) {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = size;
    outCanvas.height = size;
    const outCtx = outCanvas.getContext('2d');
    outCtx.clearRect(0, 0, size, size);
    outCtx.filter = 'blur(4.5px)';
    outCtx.drawImage(canvas, 0, 0);
    outCtx.filter = 'none';
    // 有 3D 切石石壆的三大圓形廣場保持內緣清晰收口，不讓模糊外滲過石壆！
    for (const pl of plazas) {
      const isPolarPlaza =
        (Math.abs(pl.x) < 1.0 && Math.abs(pl.z - 686.0) < 1.5) ||
        (Math.abs(pl.x + 192.0) < 1.5 && Math.abs(pl.z - 582.0) < 1.5) ||
        (Math.abs(pl.x) < 1.0 && Math.abs(pl.z - 355.0) < 1.5);
      if (!isPolarPlaza) continue;
      outCtx.fillStyle = '#545a68';
      outCtx.beginPath();
      outCtx.arc(toX(pl.x), toY(pl.z), (pl.r + 0.05) * SCALE, 0, Math.PI * 2);
      outCtx.fill();
    }
    finalCanvas = outCanvas;
    // 同步烘焙 256×256 輕量地表道路查表（僅 64 KB）供 S09 三材質動態腳步聲查詢
    try {
      const gridCanvas = document.createElement('canvas');
      gridCanvas.width = _TOWN_ROAD_GRID_SIZE;
      gridCanvas.height = _TOWN_ROAD_GRID_SIZE;
      const gCtx = gridCanvas.getContext('2d');
      gCtx.drawImage(finalCanvas, 0, 0, _TOWN_ROAD_GRID_SIZE, _TOWN_ROAD_GRID_SIZE);
      const img = gCtx.getImageData(0, 0, _TOWN_ROAD_GRID_SIZE, _TOWN_ROAD_GRID_SIZE).data;
      const grid = new Uint8Array(_TOWN_ROAD_GRID_SIZE * _TOWN_ROAD_GRID_SIZE);
      for (let i = 0; i < grid.length; i++) {
        grid[i] = img[i * 4 + 3];
      }
      _townRoadSurfaceGrid = grid;
    } catch {}
  }

  const tex = new THREE.CanvasTexture(finalCanvas);
  tex.flipY = false; // 使 (u,v) 與世界 (X,Z) 直接同向線性對應，零南北翻轉誤差！
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3A 建築牆腳自動 Contact AO（R 通道）＋ 全城暖燈柔和光池 Lightmap（G 通道）雙通道合一烘焙器（1024×1024）
 * 0 額外 Sampler、0 Draw Call、0 FPS 損耗，讓整座冬夜山城自然流淌溫暖琥珀地面光暈！
 */
function buildTownContactAoTexture(roadPaintItems = []) {
  const size = 1024;
  const minX = -265.0;
  const spanX = 500.0;
  const minZ = 265.0;
  const spanZ = 500.0;
  const SCALE = size / spanX;

  // (A) R 通道：建築牆根 Contact AO（純紅色繪製 + 高斯羽化）
  const aoRaw = document.createElement('canvas');
  aoRaw.width = size;
  aoRaw.height = size;
  const ctx = aoRaw.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const buildings = roadPaintItems.filter((it) => it.type === 'building_ao');
  for (const b of buildings) {
    const cx = ((b.x - minX) / spanX) * size;
    const cz = ((b.z - minZ) / spanZ) * size;
    const bw = (b.w || 10) * SCALE;
    const bd = (b.d || 10) * SCALE;
    ctx.save();
    ctx.translate(cx, cz);
    ctx.rotate(-(b.rotY || 0));
    for (const [padM, alpha] of [[2.2, 0.20], [0.9, 0.42]]) {
      const pad = padM * SCALE;
      ctx.fillStyle = `rgba(255, 0, 0, ${alpha})`;
      ctx.fillRect(-(bw * 0.5 + pad), -(bd * 0.5 + pad), bw + pad * 2, bd + pad * 2);
    }
    ctx.restore();
  }

  // (B) G 通道：全城路燈／火盆／暖爐／屋門暖窗 柔和暖琥珀地面光池（純綠色 lighter 疊加，與 R 通道 100% 正交不串擾！）
  const lampCanvas = document.createElement('canvas');
  lampCanvas.width = size;
  lampCanvas.height = size;
  const lCtx = lampCanvas.getContext('2d');
  lCtx.fillStyle = '#000000';
  lCtx.fillRect(0, 0, size, size);
  lCtx.globalCompositeOperation = 'lighter';

  const lamps = roadPaintItems.filter((it) => it.type === 'warm_lamp');
  for (const lp of lamps) {
    const cx = ((lp.x - minX) / spanX) * size;
    const cz = ((lp.z - minZ) / spanZ) * size;
    // 1:1 對齊 IMG_4770 精緻局部暖光圈（燈下 4.5–7m 緊緻金琥珀光池，防止街道多燈 lighter 疊爆洗成一片黃漆！）
    const rPx = Math.max(4.5, (lp.r || 9.0) * 0.64 * SCALE);
    if (cx < -rPx || cx > size + rPx || cz < -rPx || cz > size + rPx) continue;
    const inten = Math.min(0.72, Math.max(0.06, (lp.intensity ?? 0.65) * 0.62));
    const grad = lCtx.createRadialGradient(cx, cz, 0, cx, cz, rPx);
    grad.addColorStop(0.0, `rgba(0, 255, 0, ${inten.toFixed(3)})`);
    grad.addColorStop(0.32, `rgba(0, 255, 0, ${(inten * 0.56).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(0, 255, 0, ${(inten * 0.16).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(0, 255, 0, 0)');
    lCtx.fillStyle = grad;
    lCtx.beginPath();
    lCtx.arc(cx, cz, rPx, 0, Math.PI * 2);
    lCtx.fill();
  }

  // 合成 R（羽化 AO）+ G（柔和暖燈光池）進單張 1024×1024 貼圖
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const bCtx = canvas.getContext('2d');
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, size, size);
  bCtx.filter = 'blur(9px)';
  bCtx.drawImage(aoRaw, 0, 0);
  bCtx.filter = 'none';
  bCtx.globalCompositeOperation = 'lighter';
  bCtx.drawImage(lampCanvas, 0, 0);
  bCtx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function buildTerrainAndSlabGroup(roadPaintItems = []) {
  const group = new THREE.Group();
  group.name = 'f090_terrain_and_slab';

  // 加密極座標網格解析度，讓 85m 天然高懸崖峽谷切面陡峭銳利！
  const radialSegs = 176;
  const angularSegs = 336;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  const cSnow = new THREE.Color(PALETTE.clayTerrainSnow);
  const cTown = new THREE.Color(0xafb7c4);
  const cQuarry = new THREE.Color(0x7c828d);
  const cRock = new THREE.Color(PALETTE.clayTerrainRock);
  const cGorge = new THREE.Color(0x2e3746);
  const tmpCol = new THREE.Color();

  for (let ir = 0; ir <= radialSegs; ir++) {
    const rt = ir / radialSegs;
    const rNorm = Math.pow(rt, 0.92);

    for (let ia = 0; ia <= angularSegs; ia++) {
      const ang = (ia / angularSegs) * Math.PI * 2;
      const maxR = getDiscRimRadius(ang);
      const r = rNorm * maxR;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = getTerrainHeight(x, z);

      positions.push(x, y, z);
      uvs.push(x * 0.02, z * 0.02);

      const distTown = Math.hypot((x + 8) * 0.92, z - 535);
      const townW = 1.0 - smoothstep(220, 265, distTown);
      const distQuarry = Math.hypot(x - 525, z - 420);
      const quarryW = 1.0 - smoothstep(45, 80, distQuarry);
      const gorgeW = getGorgeFactor(x, z);

      // 城外荒原注入概念圖級「階梯斷層陡坡冷玄武岩壁 + 斑駁風化破雪肌理」
      const wildMask = 1.0 - townW;
      const slopeX = (getTerrainHeight(x + 3.6, z) - y) / 3.6;
      const slopeZ = (getTerrainHeight(x, z + 3.6) - y) / 3.6;
      const slopeMag = Math.hypot(slopeX, slopeZ);
      const cliffStepRock = smoothstep(0.30, 0.78, slopeMag) * 0.88;

      const outcropNoise =
        Math.sin(x * 0.037 + z * 0.029) * Math.cos(z * 0.043 - x * 0.021) +
        Math.sin(x * 0.091 - z * 0.083) * 0.45;
      const ridgeExposure = smoothstep(22.0, 52.0, y) * 0.26 + smoothstep(0.40, 0.88, outcropNoise) * 0.40;

      tmpCol.copy(cSnow).lerp(cRock, wildMask * clamp(Math.max(cliffStepRock, ridgeExposure), 0, 0.90));
      tmpCol.lerp(cTown, townW * 0.55).lerp(cQuarry, quarryW * 0.85);
      if (gorgeW > 0.015) {
        const wallBand = smoothstep(0.03, 0.35, gorgeW) * (1.0 - smoothstep(0.72, 0.98, gorgeW));
        tmpCol.lerp(cRock, wallBand * 0.94);
        tmpCol.lerp(cGorge, smoothstep(0.45, 0.96, gorgeW));
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  topGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();
  topGeo.computeBoundingSphere();

  const roadTexture = buildWorldRoadColorTexture(roadPaintItems);
  // 守燈廊專屬 2048×2048 高清城鎮道路遮罩（覆蓋 500m × 500m -> 4.1 px/m，精細度比全島圖暴增 3.2 倍！）
  const townRoadTexture = buildWorldRoadColorTexture(roadPaintItems, {
    size: 2048,
    minX: -265.0,
    maxX: 235.0,
    minZ: 265.0,
    maxZ: 765.0,
    detailedPlaza: true
  });
  const cobble2k = loadF090Pbr2kSuite('cobble_2k');
  const snow2k = loadF090Pbr2kSuite('snow_2k');
  const mud2k = loadF090Pbr2kSuite('mud_2k');
  const stoneDetailNor2k = loadF090Tex2k('stone_detail_2k_nor.webp', { isColor: false });
  const townAoTexture = buildTownContactAoTexture(roadPaintItems);

  const topMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.82
  });

  topMat.customProgramCacheKey = () => 'f090-terrain-top-pbr-2k-pom-30snow-frostglaze-v19';
  topMat.onBeforeCompile = (shader) => {
    // 嚴格控制在 13 個 Sampler（遠低於 WebGL 16 上限），全線原生 2048×2048 實拍掃描 PBR！
    shader.uniforms.uRoadMap = { value: roadTexture };
    shader.uniforms.uTownRoadMap = { value: townRoadTexture };
    shader.uniforms.uTownAoMap = { value: townAoTexture };
    shader.uniforms.uCobbleDiff = { value: cobble2k.diff };
    shader.uniforms.uCobbleNor = { value: cobble2k.nor };
    shader.uniforms.uCobbleHra = { value: cobble2k.hra };
    shader.uniforms.uSnowDiff = { value: snow2k.diff };
    shader.uniforms.uSnowNor = { value: snow2k.nor };
    shader.uniforms.uSnowHra = { value: snow2k.hra };
    shader.uniforms.uMudDiff = { value: mud2k.diff };
    shader.uniforms.uMudNor = { value: mud2k.nor };
    shader.uniforms.uMudHra = { value: mud2k.hra };
    shader.uniforms.uStoneDetailNor = { value: stoneDetailNor2k };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vF090WorldPos;\nvarying vec3 vF090WorldNrm;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vF090WorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vF090WorldNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vF090WorldPos;
         varying vec3 vF090WorldNrm;
         uniform sampler2D uRoadMap;
         uniform sampler2D uTownRoadMap;
         uniform sampler2D uTownAoMap;
         uniform sampler2D uCobbleDiff;
         uniform sampler2D uCobbleNor;
         uniform sampler2D uCobbleHra;
         uniform sampler2D uSnowDiff;
         uniform sampler2D uSnowNor;
         uniform sampler2D uSnowHra;
         uniform sampler2D uMudDiff;
         uniform sampler2D uMudNor;
         uniform sampler2D uMudHra;
         uniform sampler2D uStoneDetailNor;

         // 2D Simplex Noise（純三角形晶格，徹底終結 20m×20m 正方形雪塊！）
         // 有機手鑿圓角石塊 SDF：回傳 vec3(stoneMask, bevelBand, crown) 與倒角斜坡法線梯度
         vec3 f090RoundedStone(vec2 cellUv, float edgeGap, float cornerR) {
           vec2 q = abs(cellUv - 0.5) - (0.5 - edgeGap - cornerR);
           float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - cornerR;
           float stoneMask = smoothstep(0.028, -0.024, sd);
           float bevelBand = smoothstep(-0.135, -0.028, sd) * smoothstep(0.024, -0.018, sd);
           float crown = smoothstep(-0.02, -0.22, sd);
           return vec3(stoneMask, bevelBand, crown);
         }
         vec2 f090RoundedStoneGrad(vec2 cellUv, float edgeGap, float cornerR) {
           vec2 d = cellUv - 0.5;
           vec2 q = abs(d) - (0.5 - edgeGap - cornerR);
           vec2 dir = (q.x > 0.0 && q.y > 0.0)
             ? normalize(q + vec2(0.0001))
             : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
           float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - cornerR;
           float slope = smoothstep(-0.135, -0.018, sd) * (1.0 - smoothstep(-0.002, 0.042, sd));
           return dir * sign(d) * slope;
         }
         vec3 f090Mod289_3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
         vec2 f090Mod289_2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
         vec3 f090Permute(vec3 x) { return f090Mod289_3(((x * 34.0) + 1.0) * x); }

         float f090Snoise(vec2 v) {
           const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
           vec2 i  = floor(v + dot(v, C.yy));
           vec2 x0 = v - i + dot(i, C.xx);
           vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
           vec4 x12 = x0.xyxy + C.xxzz;
           x12.xy -= i1;
           i = f090Mod289_2(i);
           vec3 p = f090Permute(f090Permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
           vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
           m = m * m;
           m = m * m;
           vec3 x = 2.0 * fract(p * C.www) - 1.0;
           vec3 h = abs(x) - 0.5;
           vec3 ox = floor(x + 0.5);
           vec3 a0 = x - ox;
           m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
           vec3 g;
           g.x = a0.x * x0.x + h.x * x0.y;
           g.yz = a0.yz * x12.xz + h.yz * x12.yw;
           return 0.5 + 0.5 * clamp(130.0 * dot(m, g), -1.0, 1.0);
         }

         float f090Hash21(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }

         // Simplex 3-Octave 有機分形噪聲（無任何正交方格痕跡！）
         float f090Fbm4(vec2 p) {
           float v = 0.0;
           float amp = 0.54;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 3; i++) {
             v += amp * f090Snoise(p);
             p = rot * p * 2.07 + vec2(19.3, -11.7);
             amp *= 0.48;
           }
           return clamp(v / 0.96, 0.0, 1.0);
         }

         // Domain-Warped 自然雪原分形（模擬真實寒風吹塑的流暢弧線雪丘，絕無方塊切邊！）
         float f090OrganicSnowField(vec2 p) {
           vec2 q = vec2(f090Snoise(p + vec2(1.7, 9.2)), f090Snoise(p + vec2(8.3, 2.8))) - 0.5;
           return f090Fbm4(p + q * 1.35);
         }

         // 3A 實拍物理高度混合（HeightLerp）
         float f090HeightLerpSnow(float stoneH, float snowDepth, float contrast) {
           float h = clamp(stoneH, 0.0, 1.0);
           float d = snowDepth * (1.0 + contrast * 2.0) - contrast;
           return clamp((d - h) / max(contrast, 0.001) + 0.5, 0.0, 1.0);
         }

         vec4 f090SampleRoad(vec2 wpXZ) {
           vec2 tUv = (wpXZ - vec2(-265.0, 265.0)) / 500.0;
           if (tUv.x > 0.01 && tUv.x < 0.99 && tUv.y > 0.01 && tUv.y < 0.99) {
             return texture2D(uTownRoadMap, tUv);
           }
           vec2 wUv = (wpXZ + 800.0) / 1600.0;
           if (wUv.x >= 0.0 && wUv.x <= 1.0 && wUv.y >= 0.0 && wUv.y <= 1.0) {
             return texture2D(uRoadMap, wUv);
           }
           return vec4(0.0);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         // 【全城 2K 實拍掃描 PBR 地表引擎 v8：2K 真實石板 × 2K 實拍雪地 × 2K 濕泥 × 零波點零白紙！】
         vec2 wpXZ = vF090WorldPos.xz;
         vec4 roadSample = f090SampleRoad(wpXZ);
         float f090RawRoadA = roadSample.a;

         vec2 aoUv = (wpXZ - vec2(-265.0, 265.0)) / 500.0;
         float f090BuildingAo = 0.0;
         float f090WarmLamp = 0.0;
         vec2 f090LampGrad = vec2(0.0);
         if (aoUv.x > 0.015 && aoUv.x < 0.985 && aoUv.y > 0.015 && aoUv.y < 0.985) {
           vec2 aoAndLamp = texture2D(uTownAoMap, aoUv).rg;
           f090BuildingAo = aoAndLamp.r;
           f090WarmLamp = aoAndLamp.g;
           // [Phase 3 薄冰倒影方向性] 透過寬跨距中心差分萃取平滑 uTownAoMap.g 梯度，避免雙燈中線鞍點出現折角亮線！
           if (f090WarmLamp > 0.008) {
             float gStep = 6.0 / 1024.0;
             float gPx = texture2D(uTownAoMap, aoUv + vec2(gStep, 0.0)).g;
             float gMx = texture2D(uTownAoMap, aoUv - vec2(gStep, 0.0)).g;
             float gPz = texture2D(uTownAoMap, aoUv + vec2(0.0, gStep)).g;
             float gMz = texture2D(uTownAoMap, aoUv - vec2(0.0, gStep)).g;
             f090LampGrad = vec2(gPx - gMx, gPz - gMz);
           }
         }

         float townDist = length(vec2((wpXZ.x + 12.0) * 0.92, wpXZ.y - 532.0));
         float f090InTown = 1.0 - smoothstep(195.0, 245.0, townDist);

         vec3 wNrm = normalize(vF090WorldNrm);
         float f090Steep = 1.0 - smoothstep(0.56, 0.92, abs(wNrm.y));

         // (1) 半風格化 3A 奶油厚雪毯（對齊新 H3.5 民居屋頂純淨厚雪：零髒泥巴雜點、低頻大波浪柔和起伏、溫柔冷藍暗部！）
         float fbmMacro = f090OrganicSnowField(wpXZ * 0.024);
         float fbmMid   = f090Fbm4(wpXZ * 0.085 + vec2(9.3, -4.1));
         float fbmHi    = f090Snoise(wpXZ * 0.55);
         mat2 rotSnow   = mat2(0.82, -0.57, 0.57, 0.82);

         vec2 snowUvA = wpXZ * 0.11;
         vec2 snowUvB = (rotSnow * wpXZ) * 0.24 + vec2(3.1, 7.4);
         vec3 snowDiffA = texture2D(uSnowDiff, snowUvA).rgb;
         vec3 snowDiffB = texture2D(uSnowDiff, snowUvB).rgb;
         vec3 snowHraA  = texture2D(uSnowHra, snowUvA).rgb; // R=Disp, G=Rough, B=AO
         vec3 snowHraB  = texture2D(uSnowHra, snowUvB).rgb;
         vec2 snowNorA  = texture2D(uSnowNor, snowUvA).xy * 2.0 - 1.0;
         vec2 snowNorB  = texture2D(uSnowNor, snowUvB).xy * 2.0 - 1.0;

         float f090SnowDisp  = clamp(snowHraA.r * 0.65 + snowHraB.r * 0.35, 0.0, 1.0);
         // 溫潤絲絨啞光雪毯（0.82..0.93），徹底消除粗糙砂紙感與塑膠高光
         float f090SnowRough = clamp(mix(snowHraA.g, snowHraB.g, 0.40) * 0.22 + 0.78, 0.82, 0.93);
         float f090SnowAo    = clamp(snowHraA.b * 0.65 + snowHraB.b * 0.35, 0.68, 1.0);
         // 低頻柔和風蝕波浪起伏法線（保留極柔 2K 微肌理防止死白紙，告別高頻寫實照片碎噪點！）
         vec2 driftGrad = vec2(
           f090Fbm4((wpXZ + vec2(1.4, 0.0)) * 0.065) - f090Fbm4((wpXZ - vec2(1.4, 0.0)) * 0.065),
           f090Fbm4((wpXZ + vec2(0.0, 1.4)) * 0.065) - f090Fbm4((wpXZ - vec2(0.0, 1.4)) * 0.065)
         ) * 1.15;
         vec2  f090SnowBump  = snowNorA * 0.20 + snowNorB * 0.09 + driftGrad;

         // 屋頂同款純淨奶油厚雪色：柔和冷藍灰雪谷 (#9bb4d4) -> 純淨微暖奶油白雪脊 (#f1f5fc)
         float snowWave = smoothstep(0.16, 0.84, fbmMacro * 0.66 + fbmMid * 0.26 + f090SnowDisp * 0.08);
         vec3 creamySnowBase = mix(vec3(0.68, 0.76, 0.88), vec3(0.95, 0.97, 1.00), snowWave);
         float snowRawLuma = dot(mix(snowDiffA, snowDiffB, 0.36), vec3(0.299, 0.587, 0.114));
         float gentleGrain = clamp(0.92 + (snowRawLuma - 0.5) * 0.22, 0.84, 1.05);
         vec3 f090RealSnowCol = clamp(creamySnowBase * gentleGrain * mix(0.93, 1.02, f090SnowAo), 0.0, 1.0);

         // 2K 實拍濕泥碎石（brown_mud_02）採樣（僅城內低窪空地與牆根處以真實物理高度咬合雪地！）
         vec2 mudUv = wpXZ * 0.28;
         vec3 mudDiff = texture2D(uMudDiff, mudUv).rgb;
         vec3 mudHra  = texture2D(uMudHra, mudUv).rgb;
         vec2 f090MudBump = texture2D(uMudNor, mudUv).xy * 2.0 - 1.0;
         float f090MudDisp  = mudHra.r;
         float f090MudRough = clamp(mudHra.g * 0.86 + 0.06, 0.36, 0.84);
         vec3 mudCol = mudDiff * mix(0.62, 1.05, mudHra.b) * vec3(0.78, 0.76, 0.78);

         // 城外陡坡玄武岩（使用 2K 實拍鑿石法線，絕不帶城堡磚牆格子！）
         vec2 cliffUv = wpXZ * 0.24 + vF090WorldPos.y * 0.18;
         vec2 f090CliffBump = texture2D(uStoneDetailNor, cliffUv).xy * 2.0 - 1.0;
         float cliffLuma = clamp(0.50 + f090CliffBump.x * 0.42 + f090CliffBump.y * 0.28, 0.18, 0.92);

         // 套用屋頂同款純淨奶油厚雪毯至全島平地基底（不再被暗灰頂點色拉髒！）
         diffuseColor.rgb = mix(diffuseColor.rgb * f090RealSnowCol * 1.15, f090RealSnowCol, (1.0 - f090Steep * 0.72) * 0.94);

         // 陡坡與高脊冷玄武岩露頭（城內平地 f090Steep ≈ 0，不觸發）
         float rkExposure = clamp(f090Steep * 1.18 + smoothstep(0.72, 0.96, fbmMacro) * f090Steep * 0.28, 0.0, 0.94);
         vec3 basaltCol = vec3(0.22, 0.26, 0.33) * (0.64 + cliffLuma * 0.76);
         diffuseColor.rgb = mix(diffuseColor.rgb, basaltCol, rkExposure * (1.0 - f090RawRoadA * 0.92) * 0.82);

         // (1B) 城內非道路空地：徹底清除黑褐色髒泥巴雜點！改為柔和冷藍灰壓實雪窪起伏，與屋頂厚雪 100% 統一為同一場純淨大雪！
         float f090TownEarthW = 0.0;
         if (f090InTown > 0.02) {
           float softHollow = smoothstep(0.62, 0.92, (1.0 - fbmMacro) * 0.72 + (1.0 - fbmMid) * 0.28) * (1.0 - f090Steep * 0.75);
           vec3 coolPackedSnow = vec3(0.62, 0.71, 0.84) * gentleGrain;
           diffuseColor.rgb = mix(diffuseColor.rgb, coolPackedSnow, f090InTown * softHollow * 0.34);
           f090TownEarthW = f090InTown * softHollow * 0.08;
         }

         // (2) 全城鎮統一 2K 實拍深炭石板 ＋ 近景 6 步 POM 真 3D 視差凹凸 ＋ SDF 零漸變實雪過渡 ＋ 寒夜壓實薄冰釉面！
         float f090RoadFinal = 0.0;
         float f090RoadSnowMask = 0.0;
         float f090FrostGlazeMask = 0.0;
         float f090CobRough = 0.62;
         vec2  f090CobBump  = vec2(0.0);

         if (f090RawRoadA > 0.015) {
           float isTrailPath = smoothstep(0.05, 0.16, roadSample.r - roadSample.b);

           // 【v18 半風格化有機手鑿圓角大石板（對齊建築一樓深炭冷青灰 #2b3446 ＋ 去現代水泥碎麻點！）】
           vec2 cobUv = wpXZ * 0.18;
           float camDistToFrag = length(cameraPosition - vF090WorldPos);
           float pomFade = 1.0 - smoothstep(14.0, 24.0, camDistToFrag);
           if (pomFade > 0.02 && f090RawRoadA > 0.08) {
             vec3 viewDirW = normalize(cameraPosition - vF090WorldPos);
             vec2 pStep = (viewDirW.xz / max(viewDirW.y, 0.38)) * (0.056 * pomFade * 0.18) / 6.0;
             vec2 curUv = cobUv;
             float curLayer = 1.0;
             float layerStep = 1.0 / 6.0;
             float hSample = texture2D(uCobbleHra, curUv).r;
             for (int pi = 0; pi < 6; pi++) {
               if (curLayer <= hSample) break;
               curUv -= pStep;
               curLayer -= layerStep;
               hSample = texture2D(uCobbleHra, curUv).r;
             }
             vec2 prevUv = curUv + pStep;
             float afterD = hSample - curLayer;
             float beforeD = texture2D(uCobbleHra, prevUv).r - (curLayer + layerStep);
             float wPom = clamp(afterD / max(afterD - beforeD, 0.001), 0.0, 1.0);
             cobUv = mix(curUv, prevUv, wPom);
           }

           // 低頻 Domain Warping ＋ 錯縫手鑿圓角石塊 SDF（徹底告別死直角雷射切割水泥磚！）
           vec2 roadWarp = vec2(
             f090Fbm4(wpXZ * 0.24 + vec2(2.7, -5.1)) - 0.5,
             f090Fbm4(wpXZ * 0.24 + vec2(-6.3, 3.9)) - 0.5
           ) * 0.13 + vec2(fbmHi - 0.5, f090Snoise(wpXZ * 0.62 + 11.4)) * 0.032;
           vec2 stoneGridP = (wpXZ + roadWarp) * vec2(0.86, 1.04);
           float rowIdx = floor(stoneGridP.y);
           stoneGridP.x += 0.5 * mod(rowIdx, 2.0);
           vec2 stId = floor(stoneGridP);
           vec2 stUv = fract(stoneGridP);
           float stHash1 = f090Hash21(stId);
           float stHash2 = f090Hash21(stId + vec2(29.7, 13.3));
           float stHash3 = f090Hash21(stId + vec2(71.1, 47.9));
           // 單磚有機尺寸微變化，保持手鑿大塊錯落韻律
           vec3 stSdf = f090RoundedStone(stUv, 0.048 + stHash3 * 0.014, 0.155);
           vec2 stBevelN = f090RoundedStoneGrad(stUv, 0.048 + stHash3 * 0.014, 0.155);
           float stMask = stSdf.x;
           float stBevel = stSdf.y;
           float stCrown = stSdf.z;

           vec3 cobRaw = texture2D(uCobbleDiff, cobUv + vec2(stHash1 * 0.37, stHash2 * 0.29)).rgb;
           vec3 cobHra = texture2D(uCobbleHra, cobUv).rgb; // R=Disp, G=Rough, B=AO
           // 倒角法線收斂至自然手鑿厚石坡度，搭配適量柔和實拍石面法線消除枕頭塊感
           vec2 rawCobNor = (texture2D(uCobbleNor, cobUv).xy * 2.0 - 1.0) * 0.36;
           f090CobBump = stBevelN * 0.56 + rawCobNor;

           float stoneAo = mix(0.60, 1.06, stMask * 0.82 + stCrown * 0.18) * mix(0.86, 1.08, cobHra.b);
           float stoneH  = clamp(mix(0.18, 0.90, stMask) * (0.80 + 0.20 * stHash3 + (cobHra.r - 0.5) * 0.08), 0.0, 1.0);

           f090RoadFinal = smoothstep(0.02, 0.16, f090RawRoadA);

           // --- (A) 全城主路與小徑：沈穩深炭青灰 (#2b3446 基調) ＋ ±14% 單磚跳色 ＋ 含蓄手鑿倒角！ ---
           float macroTone = f090Fbm4(wpXZ * 0.085);
           vec3 stTileBaseMain  = mix(vec3(0.145, 0.168, 0.214), vec3(0.222, 0.242, 0.288), stHash2);
           vec3 stTileBaseTrail = mix(vec3(0.162, 0.184, 0.228), vec3(0.236, 0.256, 0.300), stHash2);
           vec3 stTileBase = mix(stTileBaseMain, stTileBaseTrail, isTrailPath) * mix(0.92, 1.08, macroTone);
           float stLumaVar = 0.86 + stHash1 * 0.28; // ±14% 單磚明度跳色！
           // 高頻寫實碎噪點強度降低 60%（0.58 -> 0.23），保持半風格化乾淨塊面！
           float cobLumaOnly = dot(cobRaw, vec3(0.299, 0.587, 0.114));
           float cobSoftGrain = mix(0.90, 0.66 + cobLumaOnly * 0.68, 0.28);
           float dampPatch = smoothstep(0.36, 0.72, fbmMacro);
           vec3 pavedRgb = stTileBase * stLumaVar * cobSoftGrain * stoneAo * mix(1.0, 0.88, dampPatch * 0.24);
           // 含蓄柔和的手鑿磨損倒角（不再描出白亮邊框！）
           pavedRgb *= mix(vec3(1.0), vec3(1.08, 1.10, 1.14), stBevel * 0.36);
           // 凹縫維持沈穩深炭灰（不再到處均勻填成亮白格子！）
           pavedRgb = mix(vec3(0.068, 0.082, 0.112), pavedRgb, smoothstep(0.08, 0.76, stMask));

           float edgeInMin = mix(0.08, 0.10, isTrailPath);
           float edgeInMax = mix(0.88, 0.90, isTrailPath);
           float roadEdgeDist = 1.0 - smoothstep(edgeInMin, edgeInMax, f090RawRoadA);
           float driftField = f090OrganicSnowField(wpXZ * 0.068 + vec2(3.7, -8.2));
           float driftDetail = f090Fbm4(wpXZ * 0.14 + vec2(-4.1, 6.5));
           float edgeSnowDepth = roadEdgeDist * 1.26 + (driftField - 0.50) * 0.42 * smoothstep(0.04, 0.58, roadEdgeDist);

           float snowPatch = smoothstep(0.46, 0.88, driftField * 0.72 + driftDetail * 0.28);
           // 石縫嵌雪：路中央保持乾爽深炭暗縫，越靠近路邊與風吹雪斑處嵌雪越飽滿！
           float roadEdgeSnowBand = smoothstep(0.28, 0.85, roadEdgeDist);
           float grooveFill = (1.0 - stMask) * (roadEdgeSnowBand * 0.62 + snowPatch * 0.26);
           float centerCreviceMain = 0.08 + snowPatch * 0.16 + grooveFill * 0.34;
           float trailStepField = f090Fbm4(wpXZ * 0.42 + vec2(11.3, -5.7));
           float centerCreviceTrail = 0.16 + snowPatch * 0.16 + (1.0 - trailStepField) * 0.08 + grooveFill * 0.40;
           float centerCreviceSnow = mix(centerCreviceMain, centerCreviceTrail, isTrailPath);
           float roadSnowDepth = clamp(
             max(edgeSnowDepth, centerCreviceSnow) + (f090SnowDisp - 0.5) * 0.08,
             0.0, 1.28
           );

           // 依每塊圓角石磚高度逐塊從薄雪中自然浮現，徹底消除一刀切硬邊與全街白線網格！
           float snowContrast = mix(0.088, 0.095, isTrailPath);
           float mainSnowMask = max(
             f090HeightLerpSnow(stoneH, roadSnowDepth, snowContrast),
             (1.0 - stMask) * clamp(roadEdgeSnowBand * 0.82 + snowPatch * 0.34, 0.0, 0.88)
           );
           float snowContactAo = smoothstep(0.14, 0.0, abs(stoneH - roadSnowDepth)) * (1.0 - mainSnowMask) * smoothstep(0.18, 0.46, roadSnowDepth);
           float mainWetRim = smoothstep(0.20, 0.0, max(stoneH - roadSnowDepth, 0.0)) * (1.0 - mainSnowMask) * smoothstep(0.20, 0.48, roadSnowDepth);
           pavedRgb *= mix(vec3(1.0), vec3(0.76, 0.80, 0.88), max(mainWetRim * 0.36, snowContactAo * 0.42));

           float snowThick = clamp(roadSnowDepth - stoneH, 0.0, 0.55) / 0.55;
           vec3 snowOnCobble = f090RealSnowCol * mix(vec3(0.92, 0.95, 1.00), vec3(1.02, 1.03, 1.04), smoothstep(0.05, 0.55, snowThick));
           vec3 seamlessSnow = mix(diffuseColor.rgb, snowOnCobble, smoothstep(0.12, 0.55, f090RawRoadA));
           pavedRgb = mix(pavedRgb, seamlessSnow, mainSnowMask);
           f090RoadSnowMask = mainSnowMask;

           // 寒夜壓實薄冰釉面（僅裸露圓角石磚凸面呈現光滑薄冰 0.16–0.28，石縫嵌雪保持粉狀啞光 0.88！）
           float snowDryFactor = smoothstep(0.08, 0.38, mainSnowMask);
           float stoneTopPolish = smoothstep(0.32, 0.72, stMask * (0.65 + 0.35 * stCrown)) * (1.0 - snowDryFactor);
           f090FrostGlazeMask = stoneTopPolish * mix(0.92, 0.58, isTrailPath);
           float iceGlazeRough = mix(0.27, 0.15, clamp(f090WarmLamp * 1.45, 0.0, 1.0));
           float stoneRough = mix(0.46 + cobHra.g * 0.22, iceGlazeRough, f090FrostGlazeMask);
           f090CobRough = clamp(mix(stoneRough, max(f090SnowRough, 0.88), snowDryFactor), 0.14, 0.94);

           // --- (B) 五大圓形廣場（v16 納入星火 56,632 與鐘樓 0,528！）：圖 1 優雅同心環磚格局 × 2K 實拍粗獷鑿石 PBR 肌理！ ---
           if (wpXZ.y > 298.0 && wpXZ.y < 734.0 && wpXZ.x > -244.0 && wpXZ.x < 84.0 && isTrailPath < 0.5) {
             vec2 tpCenter = vec2(0.0, 686.0);
             float tpMaxR = 42.15;
             float tpInnerR = 23.15;
             float tpDaisR = 11.4;
             float tpHasStarInner = 1.0;
             float dTP0 = length(wpXZ - vec2(0.0, 686.0));
             float dTP1 = length(wpXZ - vec2(-192.0, 582.0));
             float dTP2 = length(wpXZ - vec2(0.0, 355.0));
             float dTP3 = length(wpXZ - vec2(56.0, 632.0));
             float dTP4 = length(wpXZ - vec2(0.0, 528.0));
             float tpR = dTP0;
             if (dTP1 < tpR && dTP1 < 46.15) {
               tpR = dTP1; tpCenter = vec2(-192.0, 582.0); tpMaxR = 45.85; tpInnerR = 24.5; tpDaisR = 5.4; tpHasStarInner = 0.35;
             }
             if (dTP2 < tpR && dTP2 < 51.15) {
               tpR = dTP2; tpCenter = vec2(0.0, 355.0); tpMaxR = 50.85; tpInnerR = 26.5; tpDaisR = 4.6; tpHasStarInner = 0.45;
             }
             if (dTP3 < tpR && dTP3 < 23.2) {
               tpR = dTP3; tpCenter = vec2(56.0, 632.0); tpMaxR = 22.4; tpInnerR = 11.8; tpDaisR = 4.2; tpHasStarInner = 0.45;
             }
             if (dTP4 < tpR && dTP4 < 23.2) {
               tpR = dTP4; tpCenter = vec2(0.0, 528.0); tpMaxR = 22.4; tpInnerR = 12.2; tpDaisR = 7.8; tpHasStarInner = 0.40;
             }
             if (tpR < tpMaxR) {
               vec2 tpD = wpXZ - tpCenter;
               // 與主路交界微幅揉合，兩側皆為 2K 實拍粗獷石質，無塑膠斷裂感！
               float tpBlend = 1.0 - smoothstep(tpMaxR - 0.85, tpMaxR, tpR);
               float tpAng = atan(tpD.y, tpD.x);
               float tpAng01 = tpAng / 6.2831853 + 0.5;
               vec2 radDir = tpD / max(tpR, 1e-4);
               vec2 tanDir = vec2(-radDir.y, radDir.x);

               // 低頻有機微扭曲（Domain Warping）將死直角圓環磚轉化為手鑿圓角厚石塊！
               vec2 microStoneUv = wpXZ * 0.42;
               vec2 rockDetN = texture2D(uStoneDetailNor, microStoneUv).xy * 2.0 - 1.0;
               float rockMicroH = clamp(0.50 + rockDetN.x * 0.32 - rockDetN.y * 0.28, 0.0, 1.0);

               float organicWarpR = (f090Fbm4(wpXZ * 0.22 + vec2(4.1, -3.3)) - 0.5) * 0.13 + (fbmHi - 0.5) * 0.052 + (rockMicroH - 0.5) * 0.032;
               float tpRw = tpR + organicWarpR;
               float ringW = 1.24;
               float ringId = floor(tpRw / ringW);
               float ringF = fract(tpRw / ringW);
               float brickSegs = max(18.0, floor(6.2831853 * (ringId + 0.5) * ringW / 1.16));
               float angWarp = (f090Fbm4(wpXZ * 0.26 + vec2(-7.2, 5.4)) - 0.5) * 0.12 + (rockMicroH - 0.5) * 0.045;
               float angShift = tpAng01 * brickSegs + 0.5 * mod(ringId, 2.0) + angWarp;
               float brickId = floor(angShift);
               float brickF = fract(angShift);

               float bHash  = f090Hash21(vec2(ringId, brickId));
               float bHash2 = f090Hash21(vec2(ringId + 37.0, brickId + 19.0));
               float bHash3 = f090Hash21(vec2(ringId + 11.0, brickId + 67.0));
               // 單磚 ±14% 明度跳色
               float bTintVar = 0.86 + bHash * 0.28;

               // Rounded Stone SDF 圓角石塊 ＋ 外緣磨損倒角亮邊
               vec3 pSdf = f090RoundedStone(vec2(brickF, ringF), 0.052 + bHash3 * 0.014, 0.155);
               vec2 pGrad = f090RoundedStoneGrad(vec2(brickF, ringF), 0.052 + bHash3 * 0.014, 0.155);
               float outerTileH = pSdf.x;
               float outerBevel = pSdf.y;
               float outerCrown = pSdf.z;

               // 降 60% 高頻寫實碎噪點，維持乾淨半風格化塊面
               vec2 perBrickUv = wpXZ * 0.24 + vec2(bHash * 2.13, bHash2 * 1.79);
               vec3 brickTexDiff = texture2D(uCobbleDiff, perBrickUv).rgb;
               vec2 brickTexNor  = texture2D(uStoneDetailNor, perBrickUv * 0.95).xy * 2.0 - 1.0;
               vec3 brickTexHra  = texture2D(uCobbleHra, perBrickUv).rgb;
               float brickTexLuma = mix(0.92, 0.68 + dot(brickTexDiff, vec3(0.299, 0.587, 0.114)) * 0.64, 0.21);
               float chiselShade  = clamp(brickTexLuma + (brickTexNor.x - brickTexNor.y) * 0.045, 0.78, 1.12);

               vec2 polarBump = radDir * pGrad.y * 0.86 + tanDir * pGrad.x * 0.82;

               float innerSegs = 12.0;
               float secF = fract(tpAng01 * innerSegs);
               float radialDist = min(secF, 1.0 - secF) * (6.2831853 * tpR / innerSegs);
               float radialGroove = smoothstep(0.045, 0.14, radialDist);

               float bandMid = 1.0 - smoothstep(0.45, 0.72, abs(tpR - tpInnerR));
               float bandInner = 1.0 - smoothstep(0.24, 0.44, abs(tpR - tpInnerR * 0.715));
               float bandOuter = 1.0 - smoothstep(0.30, 0.52, abs(tpR - (tpMaxR - 1.25)));
               float trimBand = clamp(max(max(bandMid, bandInner), bandOuter), 0.0, 1.0);

               float trimSegs = max(20.0, floor(6.2831853 * tpR / 1.45));
               float trimF = fract(tpAng01 * trimSegs);
               vec3 trimSdf = f090RoundedStone(vec2(trimF, 0.5), 0.042, 0.12);
               float trimEdge = trimSdf.x;
               float trimBevel = trimSdf.y;
               float trimHash = f090Hash21(vec2(floor(tpAng01 * trimSegs), floor(tpR)));

               float slabRing = floor(tpRw / 2.45);
               float slabRf = fract(tpRw / 2.45);
               vec3 slabSdf = f090RoundedStone(vec2(secF, slabRf), 0.036, 0.095);
               float diagWave = abs(fract(tpAng01 * 12.0 + tpR * 0.095) - 0.5);
               float diagWave2 = abs(fract(tpAng01 * 12.0 - tpR * 0.095) - 0.5);
               float starLine = smoothstep(0.012, 0.036, min(diagWave, diagWave2));
               float innerTileH = radialGroove * slabSdf.x * mix(0.72, 1.0, starLine);
               float innerBevel = slabSdf.y * radialGroove;
               float innerHash = f090Hash21(vec2(slabRing, floor(tpAng01 * innerSegs)));

               float inInnerZone = (1.0 - smoothstep(tpInnerR - 0.75, tpInnerR + 0.05, tpR)) * tpHasStarInner;
               float tileH = mix(outerTileH, innerTileH, inInnerZone);
               float tileBevel = mix(outerBevel, innerBevel, inInnerZone);
               tileH = mix(tileH, trimEdge, trimBand);
               tileBevel = mix(tileBevel, trimBevel, trimBand);

               // 壓深整體明度 ~25% 對齊建築一樓沈穩深炭青灰 #2b3446 ＋ ±14% 單磚跳色 ＋ 含蓄手鑿倒角！
               vec3 brickWarmCool = mix(vec3(0.150, 0.172, 0.218), vec3(0.228, 0.248, 0.294), bHash2);
               vec3 outerBrickCol = brickWarmCool * bTintVar * chiselShade * mix(0.56, 1.08, outerTileH * 0.85 + outerCrown * 0.15);
               outerBrickCol *= mix(vec3(1.0), vec3(1.08, 1.10, 1.14), outerBevel * 0.38);
               outerBrickCol = mix(vec3(0.068, 0.082, 0.112), outerBrickCol, smoothstep(0.08, 0.78, outerTileH));

               vec3 innerSlabCol  = mix(vec3(0.172, 0.194, 0.238), vec3(0.240, 0.260, 0.304), innerHash) * chiselShade * mix(0.60, 1.06, innerTileH);
               innerSlabCol *= mix(vec3(1.0), vec3(1.07, 1.09, 1.13), innerBevel * 0.32);
               float radialRibbon = 1.0 - smoothstep(0.14, 0.38, radialDist);
               innerSlabCol = mix(innerSlabCol, vec3(0.256, 0.278, 0.324) * chiselShade, radialRibbon * 0.28);

               vec3 trimStoneCol = vec3(0.232, 0.254, 0.300) * (0.86 + trimHash * 0.24) * chiselShade * mix(0.60, 1.08, trimEdge);
               trimStoneCol *= mix(vec3(1.0), vec3(1.08, 1.10, 1.14), trimBevel * 0.36);

               vec3 tpCol = mix(outerBrickCol, innerSlabCol, inInnerZone);
               tpCol = mix(tpCol, trimStoneCol, trimBand);

               float stoneVarH = mix(bHash, innerHash, inInnerZone);
               float brickPhysH = clamp(mix(0.20, 0.92, tileH) * (0.78 + 0.22 * stoneVarH + (brickTexHra.r - 0.5) * 0.08), 0.0, 1.0);

               float outerAheadRoadA = f090SampleRoad(wpXZ + radDir * 2.2).a;
               float curbBlockMask = 1.0 - smoothstep(0.18, 0.72, outerAheadRoadA);

               float tpFbm = f090OrganicSnowField(wpXZ * 0.072 + vec2(-6.1, 4.3));
               float tpFbmDetail = f090Fbm4(wpXZ * 0.15 + vec2(2.4, -7.8));
               float driftMod = (tpFbm - 0.5) * 2.6 + (tpFbmDetail - 0.5) * 0.65;

               float rimBankOuter = smoothstep(tpMaxR - 3.6 + driftMod * 0.95, tpMaxR - 0.10, tpR) * (0.48 + 0.75 * tpFbm) * curbBlockMask;
               float rimBankDais  = (1.0 - smoothstep(0.20, 2.2 + driftMod * 0.55, abs(tpR - tpDaisR))) * smoothstep(0.46, 0.84, tpFbm) * 0.58;
               // 石縫僅在廣場外環與風吹雪斑處自然嵌白雪，中內區維持沈穩深炭石縫，絕不成白線巧克力格！
               float plazaEdgeFrac = smoothstep(tpInnerR + 1.5, tpMaxR, tpR);
               float plazaSnowDrift = smoothstep(0.48, 0.88, tpFbm * 0.74 + tpFbmDetail * 0.26);
               float grooveSnow = (1.0 - tileH) * (plazaEdgeFrac * 0.64 + plazaSnowDrift * 0.34);
               float ambientCrevice = 0.05 + plazaSnowDrift * 0.30 + grooveSnow * 0.38;

               float tpSnowDepth = clamp(
                 max(max(rimBankOuter * 1.14, rimBankDais), ambientCrevice) + (f090SnowDisp - 0.5) * 0.08,
                 0.0, 1.18
               );

               float tpSnowMask = max(
                 f090HeightLerpSnow(brickPhysH, tpSnowDepth, 0.095),
                 (1.0 - tileH) * clamp(plazaEdgeFrac * 0.76 + plazaSnowDrift * 0.38, 0.0, 0.86)
               );
               float tpWetRim = smoothstep(0.20, 0.0, max(brickPhysH - tpSnowDepth, 0.0)) * (1.0 - tpSnowMask) * smoothstep(0.16, 0.44, tpSnowDepth);
               tpCol *= mix(vec3(1.0), vec3(0.76, 0.80, 0.88), tpWetRim * 0.36);

               float tpSnowThick = clamp(tpSnowDepth - brickPhysH, 0.0, 0.55) / 0.55;
               vec3 tpSnowCol = f090RealSnowCol * mix(vec3(0.92, 0.95, 1.00), vec3(1.02, 1.03, 1.04), smoothstep(0.05, 0.55, tpSnowThick));
               tpCol = mix(tpCol, tpSnowCol, tpSnowMask);

               pavedRgb = mix(pavedRgb, tpCol, tpBlend);
               f090RoadSnowMask = mix(f090RoadSnowMask, tpSnowMask, tpBlend);
               // 含蓄倒角法線搭配適量柔和實拍石質法線（去白框巧克力感！）
               vec2 plazaStoneBump = polarBump * (1.0 - inInnerZone * 0.50) * 0.58 + brickTexNor * 0.32 + rockDetN * 0.12;
               f090CobBump = mix(f090CobBump, plazaStoneBump, tpBlend);
               float tpSnowDry = smoothstep(0.08, 0.38, tpSnowMask);
               float tpFrostGlaze = smoothstep(0.32, 0.70, brickPhysH) * (1.0 - tpSnowDry);
               f090FrostGlazeMask = mix(f090FrostGlazeMask, tpFrostGlaze, tpBlend);
               float tpIceRough = mix(0.25, 0.14, clamp(f090WarmLamp * 1.45, 0.0, 1.0));
               float tpStoneR = mix(clamp(0.44 + brickTexHra.g * 0.22, 0.40, 0.70), tpIceRough, tpFrostGlaze);
               f090CobRough = mix(f090CobRough, mix(tpStoneR, max(f090SnowRough, 0.88), tpSnowDry), tpBlend);
             }
           }

           diffuseColor.rgb = mix(diffuseColor.rgb, pavedRgb, f090RoadFinal);
         }

         // (3) 建築牆腳柔和冷靛藍 Contact AO（對齊高山寒冬藍調雪影！）＋ 路燈／火盆暖光池柔和反照
         diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.67, 0.84), f090BuildingAo * 0.54);
         if (f090WarmLamp > 0.01) {
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.01, 0.94), clamp(f090WarmLamp, 0.0, 1.0) * 0.28);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         // 寒夜壓實薄冰釉面石磚 (0.15–0.28) vs 石縫／厚雪粉狀漫反射 (0.86–0.94)
         if (f090RoadFinal > 0.02) {
           roughnessFactor = mix(roughnessFactor, f090CobRough, f090RoadFinal);
         } else {
           float snowR = clamp(f090SnowRough - f090BuildingAo * 0.05, 0.72, 0.94);
           roughnessFactor = mix(snowR, f090MudRough, f090TownEarthW);
         }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
         // 薄冰菲涅爾微反射基底（僅在裸露石磚凸面，絕不影響雪地）
         metalnessFactor = max(metalnessFactor, f090FrostGlazeMask * f090RoadFinal * 0.075);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         // 【柔化奶油雪法線精準隔離】雪地使用低頻柔和風蝕波浪法線（告別砂紙雜訊！），裸露石板保持立體 2K 法線
         vec2 townSoilN = mix(f090SnowBump * 0.55, f090SnowBump * 0.35, clamp(f090TownEarthW, 0.0, 1.0));
         townSoilN = mix(townSoilN, f090CliffBump * 0.85, smoothstep(0.18, 0.72, f090Steep));
         vec2 cobCleanN = f090CobBump * 0.78;
         vec2 roadOrSnowN = mix(cobCleanN, f090SnowBump * 0.52, smoothstep(0.08, 0.46, f090RoadSnowMask));
         vec2 finalBump = mix(townSoilN, roadOrSnowN, f090RoadFinal);
         vec3 worldPerturb = vec3(finalBump.x, 0.0, finalBump.y);
         vec3 viewPerturb = (viewMatrix * vec4(worldPerturb, 0.0)).xyz;
         normal = normalize(normal + viewPerturb);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         // 【A. 屋頂同款奶油厚雪柔和次表面冷藍微散射（讓雪坡像蓬鬆棉花糖，告別發暗死灰！）】
         {
           float snowSssVis = mix(1.0 - f090TownEarthW, f090RoadSnowMask, f090RoadFinal) * (1.0 - f090Steep);
           totalEmissiveRadiance += vec3(0.048, 0.062, 0.088) * snowSssVis * (1.0 - f090BuildingAo * 0.42);
         }
         // 【B. 物理視角相依微晶雪閃（Physical Micro-Facet Snow Glint）】
         // 5cm 隨機微雪晶格獨立 3D 微法線，零規律波點、隨視角移動閃爍如鑽石星芒（<0.2ms, 0 Draw Call）！
         {
           float glintDistFade = 1.0 - smoothstep(14.0, 26.0, length(cameraPosition - vF090WorldPos));
           float snowVis = mix(1.0 - f090TownEarthW, f090RoadSnowMask, f090RoadFinal) * (1.0 - f090Steep) * glintDistFade;
           if (snowVis > 0.15) {
             vec2 gCell = floor(wpXZ * 20.0);
             float gR1 = f090Hash21(gCell);
             float gR2 = f090Hash21(gCell + vec2(37.1, 91.7));
             float gR3 = f090Hash21(gCell + vec2(11.3, 53.9));
             // 僅約 8% 隨機微晶粒具備高反光切面，避免整片發亮
             if (gR3 > 0.90) {
               vec3 microN = normalize(vec3((gR1 - 0.5) * 1.1, 1.0, (gR2 - 0.5) * 1.1));
               vec3 vDirG = normalize(cameraPosition - vF090WorldPos);
               vec3 lDirG = normalize(vec3(0.45, 0.72, -0.52));
               vec3 hDirG = normalize(vDirG + lDirG);
               float specGlint = pow(max(dot(microN, hDirG), 0.0), 42.0);
               // 僅在微晶細胞中心呈現銳利針尖閃光，消除方塊感
               vec2 gFrac = fract(wpXZ * 20.0) - 0.5;
               float pin = smoothstep(0.32, 0.06, length(gFrac));
               totalEmissiveRadiance += vec3(0.84, 0.92, 1.0) * specGlint * pin * snowVis * 0.78;
             }
           }
         // 【C. 全城浴場門口同級 0 Draw Call 清透金琥珀光池 ＋ 凹凸石磚亮面高光 ＋ 方向性薄冰燈影光條】
         if (f090WarmLamp > 0.008) {
           float lampComp = clamp(f090WarmLamp / (0.68 + f090WarmLamp * 0.58), 0.0, 1.0);
           float lampSoft = pow(lampComp, 1.48);
           float snowSurf = mix(1.0 - f090TownEarthW, f090RoadSnowMask, f090RoadFinal);
           float iceGlazeVis = f090FrostGlazeMask * f090RoadFinal;
           // 僅微幅溫潤雪面與石縫（保留冷灰磚底，告別灰橙平面與紅磚漆！）
           float poolGain = mix(0.14, 0.19, snowSurf);
           vec3 warmAmberCol = mix(vec3(1.0, 0.54, 0.16), vec3(1.0, 0.78, 0.38), lampSoft * 0.68);
           // 近似真 PointLight 照在 2K 法線圓角石磚頂面的清透亮金高光（對齊圖 1/2 浴場門口質感！）
           vec3 pseudoN = normalize(vec3(f090CobBump.x * 0.52, 1.0, f090CobBump.y * 0.52));
           vec3 pseudoV = normalize(cameraPosition - vF090WorldPos);
           float gradL2 = length(f090LampGrad);
           vec2 lDir2 = gradL2 > 0.008 ? (f090LampGrad / gradL2) : vec2(0.0, 0.0);
           vec3 pseudoL = normalize(vec3(lDir2.x * 0.78, 0.68, lDir2.y * 0.78));
           vec3 pseudoH = normalize(pseudoV + pseudoL);
           float crownSpec = pow(max(dot(pseudoN, pseudoH), 0.0), 16.0);
           float crownLambert = clamp(0.45 + 0.55 * dot(pseudoN, pseudoL), 0.0, 1.0);
           float cobbleSheen = iceGlazeVis * pow(lampComp, 1.12) * (0.28 * crownLambert + 0.64 * crownSpec);
           totalEmissiveRadiance += warmAmberCol * (lampSoft * poolGain + cobbleSheen) * (0.82 + 0.18 * (1.0 - f090BuildingAo));

           // [Phase 3 薄冰倒影方向性] 利用平滑 uTownAoMap.g 梯度指向最近燈源，對齊視線反射拉出隨單塊石磚斷續閃耀的修長暖橘燈影光條！
           float gradLen = length(f090LampGrad);
           if (iceGlazeVis > 0.06 && gradLen > 0.012) {
             float glazeDistFade = 1.0 - smoothstep(40.0, 92.0, length(cameraPosition - vF090WorldPos));
             if (glazeDistFade > 0.01) {
               vec2 lampDirXZ = f090LampGrad / gradLen;
               // 在對稱雙燈中線鞍點處自然淡出為 0，杜絕路中央擠出 T 字銳折亮線！
               float gradConf = smoothstep(0.012, 0.068, gradLen);
               vec3 iceN = normalize(vec3(f090CobBump.x * 0.34, 1.0, f090CobBump.y * 0.34));
               vec3 viewW = normalize(cameraPosition - vF090WorldPos);
               vec3 reflW = reflect(-viewW, iceN);
               vec2 reflDirXZ = normalize(reflW.xz + vec2(0.0001, 0.0));
               // 僅在視線反射指向燈源方向上亮起修長光帶，杜絕整圈均勻橘餅！
               float reflAlign = smoothstep(0.22, 0.92, dot(reflDirXZ, lampDirXZ));
               vec3 virtL = normalize(vec3(lampDirXZ.x, 0.48, lampDirXZ.y));
               vec3 H = normalize(viewW + virtL);
               vec3 T = normalize(vec3(viewW.x, 0.0, viewW.z) + vec3(0.0001, 0.0, 0.0));
               vec3 B = vec3(-T.z, 0.0, T.x);
               float aT = 0.44; // 沿視線自然縱向拉長
               float aB = 0.24; // 柔順寬度不結成銳利線條
               float nh = max(dot(iceN, H), 0.001);
               float ht = dot(H, T) / aT;
               float hb = dot(H, B) / aB;
               float denom = ht * ht + hb * hb + nh * nh;
               float anisoGGX = min(1.35, 1.0 / (3.14159 * aT * aB * denom * denom) * 0.24);
               float iceFresnel = 0.08 + 0.92 * pow(1.0 - max(dot(iceN, viewW), 0.0), 3.4);
               float streakIntensity = anisoGGX * reflAlign * gradConf * iceFresnel * iceGlazeVis * glazeDistFade * clamp(f090WarmLamp * 2.1, 0.0, 1.15);
               vec3 streakCol = mix(vec3(1.0, 0.34, 0.04), vec3(1.0, 0.62, 0.16), clamp(streakIntensity * 0.72, 0.0, 1.0));
               totalEmissiveRadiance += streakCol * streakIntensity * 0.66;
             }
           }
         }
         }`
      );
  };

  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.name = 'f090_terrain_surface';
  topMesh.receiveShadow = true;
  topMesh.matrixAutoUpdate = false;
  topMesh.updateMatrix();
  group.add(topMesh);

  // 厚 35m 實心岩鐵承重盤懸崖外環護壁
  const cliffPos = [];
  const cliffIdx = [];
  const cliffTiers = [
    { yFrac: 0.0, inset: 0.0 },
    { yFixed: -10.5, inset: -2.0 },
    { yFixed: -23.0, inset: 3.5 },
    { yFixed: METRICS.slabBottomYM, inset: 12.0 }
  ];

  for (let t = 0; t < cliffTiers.length; t++) {
    const tier = cliffTiers[t];
    for (let ia = 0; ia <= angularSegs; ia++) {
      const ang = (ia / angularSegs) * Math.PI * 2;
      const baseR = getDiscRimRadius(ang) - tier.inset;
      const x = Math.cos(ang) * baseR;
      const z = Math.sin(ang) * baseR;
      const rimTopY = getTerrainHeight(Math.cos(ang) * getDiscRimRadius(ang), Math.sin(ang) * getDiscRimRadius(ang));
      const y = tier.yFixed !== undefined ? Math.min(rimTopY - 0.5, tier.yFixed) : rimTopY;
      cliffPos.push(x, y, z);
    }
  }

  for (let t = 0; t < cliffTiers.length - 1; t++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = t * stride + ia;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      cliffIdx.push(a, c, b, c, d, b);
    }
  }

  const cliffGeo = new THREE.BufferGeometry();
  cliffGeo.setAttribute('position', new THREE.Float32BufferAttribute(cliffPos, 3));
  cliffGeo.setIndex(cliffIdx);
  cliffGeo.computeVertexNormals();

  const cliffMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: PALETTE.clayTerrainRock,
      roughness: 0.76,
      metalness: 0.22
    }),
    { cacheKey: 'slab-cliff', baseAoHeight: 1.0, baseAoStrength: 0.0, grainStrength: 0.09 }
  );

  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.receiveShadow = true;
  cliffMesh.matrixAutoUpdate = false;
  cliffMesh.updateMatrix();
  group.add(cliffMesh);

  const bottomCapGeo = new THREE.CircleGeometry(METRICS.discRadiusM - 11, 96);
  bottomCapGeo.rotateX(Math.PI * 0.5);
  bottomCapGeo.translate(0, METRICS.slabBottomYM, 0);
  const bottomCap = new THREE.Mesh(bottomCapGeo, cliffMat);
  bottomCap.matrixAutoUpdate = false;
  bottomCap.updateMatrix();
  group.add(bottomCap);

  const ribCount = 80;
  const ribGeo = new THREE.BoxGeometry(5.8, 32.0, 8.0);
  const ribInst = new THREE.InstancedMesh(ribGeo, cliffMat, ribCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const ang = (i / ribCount) * Math.PI * 2;
    const r = getDiscRimRadius(ang) - 1.5;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const topY = getTerrainHeight(x, z);
    const h = Math.max(12, topY - METRICS.slabBottomYM - 2);
    dummy.position.set(x, METRICS.slabBottomYM + h * 0.5, z);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, h / 32.0, 1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  ribInst.matrixAutoUpdate = false;
  ribInst.updateMatrix();
  group.add(ribInst);

  return { group, topMesh, roadTexture };
}

export function createBVHCollisionWorld() {
  let bvh = null;
  let bvhGeometry = null;
  let cameraBvh = null;
  let cameraBvhGeometry = null;

  const _tempBox = new THREE.Box3();
  const _mat4 = new THREE.Matrix4();
  const _seg = new THREE.Line3();
  const _triPoint = new THREE.Vector3();
  const _capPoint = new THREE.Vector3();
  const _delta = new THREE.Vector3();
  const _ray = new THREE.Ray();
  const _camDir = new THREE.Vector3();

  function rebuildBVH(rootScene, meshes) {
    rootScene.updateMatrixWorld(true);
    const posChunks = [];
    const camPosChunks = [];
    let totalVerts = 0;
    let camTotalVerts = 0;

    function pushNonIndexedGeometry(geo, worldMatrix, isCameraBlocker) {
      const posAttr = geo.attributes.position;
      if (!posAttr) return;
      const index = geo.index;
      const count = index ? index.count : posAttr.count;
      const chunk = new Float32Array(count * 3);
      const v = new THREE.Vector3();

      for (let i = 0; i < count; i++) {
        const vi = index ? index.getX(i) : i;
        v.fromBufferAttribute(posAttr, vi).applyMatrix4(worldMatrix);
        chunk[i * 3] = v.x;
        chunk[i * 3 + 1] = v.y;
        chunk[i * 3 + 2] = v.z;
      }
      posChunks.push(chunk);
      totalVerts += count;
      if (isCameraBlocker) {
        camPosChunks.push(chunk);
        camTotalVerts += count;
      }
    }

    for (const m of meshes) {
      if (!m || !m.geometry) continue;
      // 僅將未標記 cameraBlocker=false 之地形、外城牆、主地標與建築碰撞殼納入 cameraBvh，徹底避免市集攤位／路燈／樹幹彈跳鏡頭！
      const isCamBlocker = m.userData?.cameraBlocker !== false;
      if (m.isInstancedMesh) {
        const instMat = new THREE.Matrix4();
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, instMat);
          _mat4.multiplyMatrices(m.matrixWorld, instMat);
          pushNonIndexedGeometry(m.geometry, _mat4, isCamBlocker);
        }
      } else if (m.isMesh) {
        pushNonIndexedGeometry(m.geometry, m.matrixWorld, isCamBlocker);
      }
    }

    if (bvhGeometry) bvhGeometry.dispose();
    const merged = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const c of posChunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    bvhGeometry = new THREE.BufferGeometry();
    bvhGeometry.setAttribute('position', new THREE.BufferAttribute(merged, 3));
    bvh = new MeshBVH(bvhGeometry, { maxLeafTris: 12 });

    if (cameraBvhGeometry) cameraBvhGeometry.dispose();
    if (camTotalVerts > 0) {
      const camMerged = new Float32Array(camTotalVerts * 3);
      let camOffset = 0;
      for (const c of camPosChunks) {
        camMerged.set(c, camOffset);
        camOffset += c.length;
      }
      cameraBvhGeometry = new THREE.BufferGeometry();
      cameraBvhGeometry.setAttribute('position', new THREE.BufferAttribute(camMerged, 3));
      cameraBvh = new MeshBVH(cameraBvhGeometry, { maxLeafTris: 12 });
    } else {
      cameraBvhGeometry = null;
      cameraBvh = bvh;
    }

    return {
      triangleCount: Math.floor(totalVerts / 3),
      cameraTriangleCount: Math.floor(camTotalVerts / 3)
    };
  }

  function sampleFloorY(x, z, refY = 120) {
    if (!bvh) return getTerrainHeight(x, z);
    _ray.origin.set(x, refY + 2.2, z);
    _ray.direction.set(0, -1, 0);
    const hit = bvh.raycastFirst(_ray, THREE.DoubleSide);
    if (hit && hit.point.y >= METRICS.slabBottomYM) {
      return hit.point.y;
    }
    return getTerrainHeight(x, z);
  }

  function raycastWorld(ray) {
    if (!bvh) return null;
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit ? hit.point.clone() : null;
  }

  function movePlayerCapsule(position, velocity, dt) {
    const radius = METRICS.capsuleRadiusM;
    const height = METRICS.playerHeightM;
    const segLen = Math.max(0.2, height - radius * 2);
    const prevX = position.x;
    const prevY = position.y;
    const prevZ = position.z;

    velocity.y -= 24.0 * dt;
    position.addScaledVector(velocity, dt);
    const desiredX = position.x;
    const desiredZ = position.z;
    const horizMoveDist = Math.hypot(desiredX - prevX, desiredZ - prevZ);

    let onGround = false;

    const resolveCapsule = (iters = 3) => {
      let grounded = false;
      for (let iter = 0; iter < iters; iter++) {
        _seg.start.set(position.x, position.y + radius, position.z);
        _seg.end.set(position.x, position.y + radius + segLen, position.z);

        _tempBox.makeEmpty();
        _tempBox.expandByPoint(_seg.start);
        _tempBox.expandByPoint(_seg.end);
        _tempBox.min.addScalar(-radius);
        _tempBox.max.addScalar(radius);

        bvh.shapecast({
          intersectsBounds: (box) => box.intersectsBox(_tempBox),
          intersectsTriangle: (tri) => {
            const dist = tri.closestPointToSegment(_seg, _triPoint, _capPoint);
            if (dist < radius) {
              const depth = radius - dist;
              _delta.subVectors(_capPoint, _triPoint);
              if (_delta.lengthSq() < 1e-10) {
                tri.getNormal(_delta);
              } else {
                _delta.normalize();
              }
              _seg.start.addScaledVector(_delta, depth);
              _seg.end.addScaledVector(_delta, depth);
              if (_delta.y > 0.56) {
                grounded = true;
              }
            }
          }
        });

        position.set(_seg.start.x, _seg.start.y - radius, _seg.start.z);
      }
      return grounded;
    };

    if (bvh) {
      onGround = resolveCapsule(3);

      // 真實 Trimesh 台階自動平滑跨階（Auto-Step ≤ 0.48m）：
      // 當角色正面遇見 ≤ 0.48m 真實石階／門前台階被水平頂住時，沿移動方向前探至膠囊前緣並平順抬腳跨上！
      if (horizMoveDist > 0.004 && velocity.y <= 1.2) {
        const actualMoveDist = Math.hypot(position.x - prevX, position.z - prevZ);
        if (actualMoveDist < horizMoveDist * 0.72) {
          const dirX = (desiredX - prevX) / horizMoveDist;
          const dirZ = (desiredZ - prevZ) / horizMoveDist;
          const probeX = desiredX + dirX * (radius * 0.9);
          const probeZ = desiredZ + dirZ * (radius * 0.9);
          const stepProbeY = sampleFloorY(probeX, probeZ, prevY + METRICS.maxStepUpM + 0.08);
          const stepRise = stepProbeY - prevY;
          if (stepRise > 0.015 && stepRise <= METRICS.maxStepUpM + 0.04) {
            const savedX = position.x;
            const savedY = position.y;
            const savedZ = position.z;
            position.set(desiredX, stepProbeY + 0.015, desiredZ);
            const stepGrounded = resolveCapsule(2);
            const steppedProgress = Math.hypot(position.x - prevX, position.z - prevZ);
            // 僅當跨上後確實更接近目標且未穿入高牆才採納 Auto-Step
            if (steppedProgress > actualMoveDist + 0.002 && position.y <= stepProbeY + 0.14) {
              if (stepGrounded || position.y <= stepProbeY + 0.06) onGround = true;
              if (velocity.y < 0) velocity.y = 0;
            } else {
              position.set(savedX, savedY, savedZ);
            }
          }
        }
      }

      if (onGround && velocity.y < 0) {
        velocity.y = 0;
      } else if (!onGround && velocity.y <= 0) {
        // 下台階貼地吸附（0.48m 容差），走下真實石階平順不浮空
        const floorY = sampleFloorY(position.x, position.z, position.y + 0.50);
        const gap = position.y - floorY;
        if (gap >= -0.05 && gap <= METRICS.maxStepUpM) {
          position.y = floorY;
          velocity.y = 0;
          onGround = true;
        }
      }
    } else {
      const ty = getTerrainHeight(position.x, position.z);
      if (position.y <= ty) {
        position.y = ty;
        velocity.y = 0;
        onGround = true;
      }
    }

    const inSouthOverlook = Math.abs(position.x) <= 46 && position.z >= 752 && position.z <= 821;
    const inWestDepot = Math.hypot(position.x + 736, position.z - 268) <= 72;
    if (!inSouthOverlook && !inWestDepot) {
      const r = Math.hypot(position.x, position.z);
      const maxWalkR = METRICS.discRadiusM - 3.0;
      if (r > maxWalkR) {
        const s = maxWalkR / r;
        position.x *= s;
        position.z *= s;
      }
    }

    if (position.y < -28.0) {
      position.y = sampleFloorY(position.x, position.z, 80);
      velocity.y = 0;
      onGround = true;
    }

    return { onGround };
  }

  function resolveCameraOcclusion(pivotPos, idealCamPos, minDist = 0.9) {
    const targetBvh = cameraBvh || bvh;
    if (!targetBvh) return idealCamPos;
    _camDir.subVectors(idealCamPos, pivotPos);
    const maxDist = _camDir.length();
    if (maxDist < 0.05) return idealCamPos;

    _camDir.divideScalar(maxDist);
    _ray.origin.copy(pivotPos);
    _ray.direction.copy(_camDir);

    const hit = targetBvh.raycastFirst(_ray, THREE.DoubleSide);
    if (hit && hit.distance < maxDist) {
      const safeDist = Math.max(minDist, hit.distance - 0.32);
      return pivotPos.clone().addScaledVector(_camDir, safeDist);
    }
    return idealCamPos;
  }

  function dispose() {
    if (bvhGeometry) bvhGeometry.dispose();
    if (cameraBvhGeometry) cameraBvhGeometry.dispose();
    bvh = null;
    cameraBvh = null;
  }

  return {
    rebuildBVH,
    sampleFloorY,
    raycastWorld,
    movePlayerCapsule,
    resolveCameraOcclusion,
    dispose
  };
}
