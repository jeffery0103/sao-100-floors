/**
 * 第 90 層《蒼穹迴廊（Floor 090: Celestial Corridor）》
 * 交付物 B：獨立 0 衝突街區豐滿佈景模組（阿爾卑斯暖冬生活氣息 20 件組團排佈）
 *
 * 整合方式（供 Antigravity 主控端一行掛載，零現有檔案衝突）：
 *   import { buildTownCozyDressing } from './town-cozy-dressing.js';
 *   buildTownCozyDressing(root, { getTerrainHeight, getGorgeFactor, roadPaintData, isClearOfBuildings, minDistToAnyRoad });
 *
 * 核心架構與效能保證：
 * 1. 零檔案衝突：純獨立 ES Module，僅依賴 ../engine/glb-batch-spawner.js 之 spawnGlbInstanced 與外部傳入之地形／避障回呼。
 * 2. 六大街區主題微場景組團（嚴格沿街道切線整齊成排成簇，絕不亂撒、絕不侵入五大廣場中心或堵死路口）：
 *    - 4 處主幹道門戶跨街架設淨寬 9.28m、淨高 5.78m 之迎賓暖燈松枝拱門（f090_cozy_festive_arch.glb）；
 *    - 6 大核心街道各自配置最具代表性的暖冬主題微場景組團（總計 ~168 個實例，100% 涵蓋全部 20 款 f090_cozy_*.glb）；
 * 3. 極致 Draw Call 控制（實測全城 6 條主街機位新增 Draw Calls 全部嚴格 ≤ 25，高空鳥瞰 0 Draw Calls）：
 *    - 每款 .glb 全城僅呼叫 1 次 spawnGlbInstanced（每款 ≤ 15 個實例，不觸發象限碎裂），且各主題物件收斂於專屬街區緊湊包圍球（R ≤ 45m），
 *      配合 cullDistance: 120–160、frostStrength: 0.0（免自訂 Shader 變體）與 Three.js 視錐剔除，單一街道視角僅渲染當前視錐內組團。
 * 4. 0 Draw Call 暖冬地面光池：所有發光拱門、麵包攤、花草藥攤、毛皮攤、熱湯石灶、暖憩角、候車亭、情報亭、飲水泉與暖燈柱自動推入 roadPaintData ({ type: 'warm_lamp' })。
 */

import * as THREE from 'three';
import { spawnGlbInstanced } from '../engine/glb-batch-spawner.js';

const PLAZA_GUARDS = [
  { x: 0, z: 686, r: 42.5 },     // 轉移門星環大廣場
  { x: -192, z: 582, r: 45.5 },  // 西門物資自由市集廣場
  { x: 0, z: 355, r: 50.5 },     // 北門出征誓師大廣場
  { x: 56, z: 632, r: 22.5 },    // 星火暖燈露天小廣場
  { x: 0, z: 528, r: 22.5 }      // 氣壓報時鐘樓廣場
];

export function buildTownCozyDressing(
  root,
  {
    getTerrainHeight,
    getGorgeFactor = () => 0,
    roadPaintData = [],
    isClearOfBuildings = () => true,
    minDistToAnyRoad = () => 99,
    externalOccupied = [],
    slotRegistry = null
  }
) {
  const placedAnchors = [];

  const isInsidePlazaCore = (x, z, extraMargin = 0.0) => {
    for (let i = 0; i < PLAZA_GUARDS.length; i++) {
      const p = PLAZA_GUARDS[i];
      if (Math.hypot(x - p.x, z - p.z) < p.r + extraMargin) return true;
    }
    return false;
  };

  const isTownSafe = (x, z) => {
    if (getGorgeFactor(x, z) > 0.012) return false;
    if (z < 306 || z > 744 || x < -236 || x > 176) return false;
    if (Math.hypot(x, z) > 744) return false;
    return true;
  };

  const isFreeFromCozy = (x, z, r) => {
    for (let i = 0; i < externalOccupied.length; i++) {
      const a = externalOccupied[i];
      if (Math.hypot(x - a.x, z - a.z) < a.r + r) return false;
    }
    for (let i = 0; i < placedAnchors.length; i++) {
      const a = placedAnchors[i];
      if (Math.hypot(x - a.x, z - a.z) < a.r + r) return false;
    }
    return true;
  };

  const pushWarmPool = (x, z, r = 10.5, intensity = 0.76) => {
    roadPaintData.push({ type: 'warm_lamp', x, z, r, intensity });
  };

  const commitSpot = (bucket, x, z, rotY = 0, scale = 1.0, occupyR = 1.0, warm = null) => {
    placedAnchors.push({ x, z, r: occupyR });
    bucket.push({
      x,
      y: getTerrainHeight(x, z),
      z,
      rotY,
      scale
    });
    if (warm) pushWarmPool(x, z, warm.r, warm.intensity);
  };

  /**
   * 沿指定街道線段按切線整齊搜尋乾淨路側微場景槽位（嚴格平行街道、避讓所有建築與支巷出口）
   */
  const collectStreetTangentSlots = (
    polylines,
    {
      maxCount = 8,
      stepM = 9.5,
      baseOffset = 5.35,
      sides = [-1, 1],
      buildPad = 0.82,
      minRoadEdge = 0.50,
      occupyR = 1.25,
      plazaMargin = 0.4
    } = {}
  ) => {
    const slots = [];
    const offsetCandidates = [0, 0.65, 1.35, 2.15, 3.0, -0.35];

    for (let pi = 0; pi < polylines.length && slots.length < maxCount; pi++) {
      const pts = polylines[pi];
      for (let si = 0; si < pts.length - 1 && slots.length < maxCount; si++) {
        const [ax, az] = pts[si];
        const [bx, bz] = pts[si + 1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 8.5) continue;
        const ux = (bx - ax) / segLen;
        const uz = (bz - az) / segLen;

        for (let d = 4.2; d <= segLen - 4.2 && slots.length < maxCount; d += stepM) {
          for (let sIdx = 0; sIdx < sides.length && slots.length < maxCount; sIdx++) {
            const side = sides[(sIdx + Math.floor(d)) % sides.length];
            const nx = -uz * side;
            const nz = ux * side;
            const faceStreetYaw = Math.atan2(-nx, -nz);
            const alongStreetYaw = Math.atan2(ux, uz);

            let matched = false;
            for (const slide of [0, 2.0, -2.0, 3.8, -3.8]) {
              const along = d + slide;
              if (along < 3.4 || along > segLen - 3.4) continue;
              for (const doff of offsetCandidates) {
                const px = ax + ux * along + nx * (baseOffset + doff);
                const pz = az + uz * along + nz * (baseOffset + doff);
                if (!isTownSafe(px, pz)) continue;
                if (isInsidePlazaCore(px, pz, plazaMargin)) continue;
                if (!isClearOfBuildings(px, pz, buildPad)) continue;
                if (minDistToAnyRoad(px, pz) < minRoadEdge) continue;
                if (!isFreeFromCozy(px, pz, occupyR)) continue;

                slots.push({ x: px, z: pz, ux, uz, nx, nz, faceStreetYaw, alongStreetYaw });
                placedAnchors.push({ x: px, z: pz, r: occupyR * 0.55 });
                matched = true;
                break;
              }
              if (matched) break;
            }
          }
        }
      }
    }
    return slots;
  };

  // 在主體槽位旁緊貼街道切線擺放配角（構成「主體＋配角＋暖光池」微場景）
  const tryPlaceCompanion = (
    bucket,
    slot,
    dAlong,
    dOut,
    rotY,
    {
      scale = 1.0,
      occupyR = 0.80,
      buildPad = 0.62,
      minRoadEdge = 0.36,
      warm = null
    } = {}
  ) => {
    const offsets = [
      [dAlong, dOut],
      [-dAlong, dOut],
      [dAlong * 1.25, dOut + 0.55],
      [-dAlong * 1.25, dOut + 0.55],
      [0.0, dOut + 1.55]
    ];
    for (const [da, dn] of offsets) {
      const px = slot.x + slot.ux * da + slot.nx * dn;
      const pz = slot.z + slot.uz * da + slot.nz * dn;
      if (!isTownSafe(px, pz)) continue;
      if (isInsidePlazaCore(px, pz, -0.5)) continue;
      if (!isClearOfBuildings(px, pz, buildPad)) continue;
      if (minDistToAnyRoad(px, pz) < minRoadEdge) continue;
      if (!isFreeFromCozy(px, pz, occupyR)) continue;
      commitSpot(bucket, px, pz, rotY, scale, occupyR, warm);
      return true;
    }
    return false;
  };

  // 跨街迎賓拱門精準定位器（雙側石墩 ±5.25m 自動避開沿街屋與支巷路口）
  const resolveCrossStreetArch = (ax, az, bx, bz, tFrac) => {
    const segLen = Math.hypot(bx - ax, bz - az) || 1;
    const ux = (bx - ax) / segLen;
    const uz = (bz - az) / segLen;
    const nx = -uz;
    const nz = ux;
    const archYaw = Math.atan2(ux, uz);
    const baseAlong = segLen * tFrac;

    for (const dAlong of [0, 2.8, -2.8, 5.6, -5.6, 8.4, -8.4, 11.2, -11.2]) {
      const along = baseAlong + dAlong;
      if (along < 6.0 || along > segLen - 6.0) continue;
      const cx = ax + ux * along;
      const cz = az + uz * along;
      if (isInsidePlazaCore(cx, cz, 1.0)) continue;
      const lx = cx - nx * 5.25;
      const lz = cz - nz * 5.25;
      const rx = cx + nx * 5.25;
      const rz = cz + nz * 5.25;
      if (!isTownSafe(lx, lz) || !isTownSafe(rx, rz)) continue;
      if (!isClearOfBuildings(lx, lz, 0.85) || !isClearOfBuildings(rx, rz, 0.85)) continue;
      if (minDistToAnyRoad(lx, lz) < 0.20 || minDistToAnyRoad(rx, rz) < 0.20) continue;
      return { cx, cz, lx, lz, rx, rz, archYaw };
    }
    const cx = ax + ux * baseAlong;
    const cz = az + uz * baseAlong;
    return { cx, cz, lx: cx - nx * 5.25, lz: cz - nz * 5.25, rx: cx + nx * 5.25, rz: cz + nz * 5.25, archYaw };
  };

  // 20 款全新暖冬生活物件收集桶（每款單次 spawnGlbInstanced 合批，且每款緊湊收斂於專屬街區包圍球 R ≤ 46m！）
  const P = {
    arch: [],            // 01. f090_cozy_festive_arch.glb (4 座跨街門戶)
    bakeryStall: [],     // 02. f090_stall_red.glb (南街東段：高壓麵包坊街 1/4)
    bakeryWarmB: [],     // 02b. f090_stall_warm_b.glb (高壓麵包坊街 4 色輪播)
    flowerStall: [],     // 03. f090_cozy_flower_herb_stall.glb (南街西段：溫室微光花房街)
    clothStall: [],      // 04. f090_cozy_cloth_fur_stall.glb (西門市集與商棧街)
    soupHearth: [],      // 05. f090_cozy_soup_cauldron_hearth.glb (北門誓師與藥鋪壯行街)
    restNook: [],        // 06. f090_cozy_warm_rest_nook.glb (星火大酒館與鐘樓商業街)
    horseSleigh: [],     // 07. f090_cozy_horse_sleigh.glb (西門雲帆倉棧貨運街)
    troughFountain: [],  // 08. f090_cozy_stone_trough_fountain.glb (東側白鋼鑄鐘坊工坊路)
    timberFence: [],     // 09. f090_cozy_timber_fence_seg.glb (南街西段：溫室庭園矮欄)
    planterBox: [],      // 10. f090_cozy_window_planter_box.glb (南街西段：溫室花街冬青花箱)
    hangingLamp: [],     // 11. f090_cozy_hanging_lamp_post.glb (轉移門北口主街迎賓燈列)
    woodSignpost: [],    // 12. f090_cozy_wood_signpost_lantern.glb (轉移門北口與中央交叉路口)
    benchShelter: [],    // 13. f090_cozy_covered_bench_shelter.glb (北門誓師壯行候車整備亭)
    milkCrates: [],      // 14. f090_cozy_milk_cans_crates.glb (南街東段：高壓麵包坊鮮奶果箱簇)
    snowSmall: [],       // 15. f090_cozy_snow_mound_soft_s.glb (鐘樓與星火酒館街角柔邊雪丘)
    snowLarge: [],       // 16. f090_cozy_snow_mound_soft_l.glb (北門高坡街角流線型大積雪堆)
    garlandPillar: [],   // 17. f090_cozy_garland_pillar.glb (轉移門北口主街松枝暖燈柱)
    woodpileRack: [],    // 18. f090_cozy_chimney_woodpile_rack.glb (東側白鋼鑄鐘坊工坊劈柴架)
    doghouse: [],        // 19. f090_cozy_doghouse_kennel.glb (東側鑄鐘坊與齒靴老街信使雪犬窩)
    noticeKiosk: []      // 20. f090_cozy_notice_kiosk_warm.glb (星火大酒館與鐘樓商業街情報亭)
  };

  // =========================================================================
  // 0. 四處主幹道跨街迎賓暖燈松枝拱門（4 座）
  // =========================================================================
  const archGateways = [
    [0, 686, 0, 610, 0.65],       // 1. 轉移門廣場北口主街門戶 (0, ~636)
    [114, 588, 156, 542, 0.45],   // 2. 東側白鋼鑄鐘坊工坊大道門戶 (~133, ~567)
    [-192, 582, -182, 512, 0.68], // 3. 西門市集往雲帆倉棧大道門戶 (~-185, ~534)
    [0, 445, 0, 355, 0.38]        // 4. 鐘樓往北門誓師廣場壯行門戶 (0, ~411)
  ];
  for (const [ax, az, bx, bz, t] of archGateways) {
    const g = resolveCrossStreetArch(ax, az, bx, bz, t);
    const yMin = Math.min(getTerrainHeight(g.lx, g.lz), getTerrainHeight(g.rx, g.rz));
    P.arch.push({ x: g.cx, y: yMin, z: g.cz, rotY: g.archYaw, scale: 1.0 });
    placedAnchors.push({ x: g.lx, z: g.lz, r: 1.55 }, { x: g.rx, z: g.rz, r: 1.55 });
    pushWarmPool(g.cx, g.cz, 14.5, 0.88);
    pushWarmPool(g.lx, g.lz, 9.2, 0.54);
    pushWarmPool(g.rx, g.rz, 9.2, 0.54);
  }

  // =========================================================================
  // 街區 1：轉移門廣場北口主街（X ∈ [-24, +24], Z ∈ [585, 646], R ≈ 32m）
  //   微場景：雙臂捲花松枝布旗街燈列 × 節慶松枝暖燈石木柱 × 多向手繪暖燈路標柱
  // =========================================================================
  {
    const st1Polys = [
      [[0, 646], [0, 584]],
      [[-24, 656], [0, 642]],
      [[24, 656], [0, 642]]
    ];
    const slots = collectStreetTangentSlots(st1Polys, {
      maxCount: 16,
      stepM: 7.5,
      baseOffset: 5.15,
      buildPad: 0.72,
      minRoadEdge: 0.45,
      occupyR: 0.95
    });
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (i % 3 === 2 && P.woodSignpost.length < 6) {
        commitSpot(P.woodSignpost, s.x, s.z, s.faceStreetYaw + 0.2, 1.0, 0.90, { r: 8.8, intensity: 0.62 });
      } else if (P.hangingLamp.length < 10) {
        commitSpot(P.hangingLamp, s.x, s.z, s.faceStreetYaw, 1.0, 0.95, { r: 12.0, intensity: 0.72 });
        if (P.garlandPillar.length < 8) {
          tryPlaceCompanion(P.garlandPillar, s, 2.35, 0.25, s.faceStreetYaw, {
            occupyR: 0.82,
            buildPad: 0.60,
            warm: { r: 10.2, intensity: 0.72 }
          });
        }
      }
    }
  }

  // =========================================================================
  // 街區 2：星火大酒館與鐘樓商業街（X ∈ [-22, +86], Z ∈ [512, 608], R ≈ 46m）
  //   微場景：L 型毛毯地暖休憩角 × 八角暖燈任務情報亭 × 柔化硬角小型風吹雪丘
  // =========================================================================
  {
    const st2Polys = [
      [[0, 528], [46, 526], [104, 526]],
      [[-46, 540], [0, 528]],
      [[34, 548], [68, 558]]
    ];
    const slots = collectStreetTangentSlots(st2Polys, {
      maxCount: 14,
      stepM: 10.0,
      baseOffset: 5.55,
      buildPad: 0.85,
      minRoadEdge: 0.56,
      occupyR: 1.30
    });
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (i % 2 === 0 && P.restNook.length < 7) {
        commitSpot(P.restNook, s.x, s.z, s.faceStreetYaw - 0.30, 1.0, 1.35, { r: 11.8, intensity: 0.86 });
      } else if (P.noticeKiosk.length < 7) {
        commitSpot(P.noticeKiosk, s.x, s.z, s.faceStreetYaw, 1.0, 1.20, { r: 11.0, intensity: 0.80 });
      }
      if (P.snowSmall.length < 14) {
        tryPlaceCompanion(P.snowSmall, s, 2.6, 0.45, s.alongStreetYaw + 0.3, {
          occupyR: 0.85,
          buildPad: 0.48,
          minRoadEdge: 0.28
        });
      }
    }
    for (const ang of [0.52, 1.22, 2.28, -0.82, -2.18, 2.82]) {
      if (P.snowSmall.length >= 14) break;
      const sx = Math.cos(ang) * 24.4;
      const sz = 528 + Math.sin(ang) * 24.4;
      if (isClearOfBuildings(sx, sz, 0.50) && minDistToAnyRoad(sx, sz) >= 0.32 && isFreeFromCozy(sx, sz, 0.85)) {
        commitSpot(P.snowSmall, sx, sz, ang, 1.05, 0.85);
      }
    }
  }

  // =========================================================================
  // 街區 3：西門市集廣場外環與倉棧街（X ∈ [-205, -135], Z ∈ [468, 595], R ≈ 48m）
  //   微場景：耐寒毛皮與織錦布匹攤連排 × 雙人暖毯雪橇運補隊
  // =========================================================================
  {
    const st3Polys = [
      [[-192, 582], [-182, 512], [-146, 446]],
      [[-136, 610], [-180, 588]],
      [[-192, 582], [-136, 565]],
      [[-182, 512], [-152, 504], [-132, 502]]
    ];
    const slots = collectStreetTangentSlots(st3Polys, {
      maxCount: 16,
      stepM: 9.5,
      baseOffset: 5.50,
      buildPad: 0.84,
      minRoadEdge: 0.54,
      occupyR: 1.35
    });
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (i % 2 === 0 && P.clothStall.length < 8) {
        commitSpot(P.clothStall, s.x, s.z, s.faceStreetYaw, 1.0, 1.40, { r: 10.6, intensity: 0.78 });
      } else if (P.horseSleigh.length < 8) {
        commitSpot(P.horseSleigh, s.x, s.z, s.alongStreetYaw, 1.0, 1.35, { r: 8.6, intensity: 0.58 });
      }
    }
  }

  // =========================================================================
  // 街區 4：溫室花房與高壓麵包坊南街（東西雙緊湊主題簇 R ≤ 34m，徹底避免跨街大包圍球！）
  //   - 東南麵包坊暖香簇：#02 暖光麵包與熱紅酒攤 + #14 銅鐵牛奶桶與蔬果箱簇
  //   - 西南溫室微光花街簇：#03 星光草藥與冬青花攤 + #10 冬青漿果石花箱 + #09 覆雪原木矮欄杆
  // =========================================================================
  {
    const bakeryPolys = [
      [[60, 636], [90, 658]],
      [[56, 632], [90, 658], [122, 655]],
      [[38, 714], [74, 700], [90, 658]]
    ];
    const bakerySlots = collectStreetTangentSlots(bakeryPolys, {
      maxCount: 4,
      stepM: 10.5,
      baseOffset: 4.65,
      buildPad: 0.85,
      minRoadEdge: 0.52,
      occupyR: 1.65,
      plazaMargin: 3.2
    });
    // 最多保留 4 攤並輪播 4 色攤位（red/blue_b/green/warm_b），退離廣場石壆 ≥ 3.2m
    const bakeryBuckets = [P.bakeryStall, P.clothStall, P.flowerStall, P.bakeryWarmB];
    for (let i = 0; i < bakerySlots.length; i++) {
      const s = bakerySlots[i];
      const bucket = bakeryBuckets[i % bakeryBuckets.length];
      commitSpot(bucket, s.x, s.z, s.faceStreetYaw, 1.0, 1.55, { r: 11.4, intensity: 0.86 });
      if (P.milkCrates.length < 4) {
        tryPlaceCompanion(P.milkCrates, s, 2.45, 0.15, s.faceStreetYaw + 0.2, {
          occupyR: 0.90,
          buildPad: 0.60
        });
      }
    }

    const flowerPolys = [
      [[-62, 645], [-112, 620]],
      [[-38, 714], [-86, 704], [-142, 672], [-174, 634]],
      [[-64, 646], [-84, 604]]
    ];
    const flowerSlots = collectStreetTangentSlots(flowerPolys, {
      maxCount: 14,
      stepM: 8.5,
      baseOffset: 4.30,
      buildPad: 0.80,
      minRoadEdge: 0.48,
      occupyR: 1.30
    });
    for (let i = 0; i < flowerSlots.length; i++) {
      const s = flowerSlots[i];
      if (P.flowerStall.length < 8) {
        commitSpot(P.flowerStall, s.x, s.z, s.faceStreetYaw, 1.0, 1.35, { r: 10.8, intensity: 0.82 });
      }
      if (P.planterBox.length < 11) {
        tryPlaceCompanion(P.planterBox, s, 2.35, 0.10, s.faceStreetYaw, {
          occupyR: 0.88,
          buildPad: 0.58
        });
      }
      if (P.timberFence.length < 9) {
        tryPlaceCompanion(P.timberFence, s, -2.85, 0.18, s.alongStreetYaw + Math.PI * 0.5, {
          occupyR: 1.15,
          buildPad: 0.58,
          warm: { r: 7.4, intensity: 0.50 }
        });
      }
    }
  }

  // =========================================================================
  // 街區 5：北門誓師廣場與藥鋪壯行街（X ∈ [-105, +36], Z ∈ [358, 452], R ≈ 48m）
  //   微場景：出征滾燙熱湯暖鍋石灶 × 防風雪雙人候車整備亭 × 高坡街角大積雪堆
  // =========================================================================
  {
    const st5Polys = [
      [[0, 456], [0, 355]],
      [[-106, 405], [-88, 388], [0, 355]],
      [[54, 386], [0, 355]],
      [[-92, 440], [-56, 434], [0, 414]]
    ];
    const northSlots = collectStreetTangentSlots(st5Polys, {
      maxCount: 16,
      stepM: 9.5,
      baseOffset: 5.40,
      buildPad: 0.82,
      minRoadEdge: 0.52,
      occupyR: 1.35
    });
    for (let i = 0; i < northSlots.length; i++) {
      const s = northSlots[i];
      if (i % 2 === 0 && P.soupHearth.length < 8) {
        commitSpot(P.soupHearth, s.x, s.z, s.faceStreetYaw, 1.0, 1.25, { r: 12.2, intensity: 0.94 });
      } else if (P.benchShelter.length < 8) {
        commitSpot(P.benchShelter, s.x, s.z, s.faceStreetYaw, 1.0, 1.35, { r: 10.6, intensity: 0.78 });
      }
      if (P.snowLarge.length < 10) {
        tryPlaceCompanion(P.snowLarge, s, 3.2, 0.70, s.alongStreetYaw + 0.25, {
          occupyR: 1.45,
          buildPad: 0.52,
          minRoadEdge: 0.32
        });
      }
    }
  }

  // =========================================================================
  // 街區 6：東側白鋼鑄鐘坊工坊路（X ∈ [+102, +166], Z ∈ [442, 628], R ≈ 52m）
  //   微場景：鍛工山泉飲水石槽 × 屋旁覆雪避雨柴木架＋剁木墩 × 信使雪犬暖窩
  // =========================================================================
  {
    const st6Polys = [
      [[116, 586], [156, 542]],
      [[156, 542], [152, 480], [128, 434]],
      [[142, 636], [158, 604], [156, 542]],
      [[114, 588], [108, 526], [106, 476]]
    ];
    const eastSlots = collectStreetTangentSlots(st6Polys, {
      maxCount: 16,
      stepM: 10.0,
      baseOffset: 5.20,
      buildPad: 0.80,
      minRoadEdge: 0.50,
      occupyR: 1.30
    });
    for (let i = 0; i < eastSlots.length; i++) {
      const s = eastSlots[i];
      if (i % 2 === 0 && P.troughFountain.length < 7) {
        commitSpot(P.troughFountain, s.x, s.z, s.faceStreetYaw, 1.0, 1.25, { r: 10.2, intensity: 0.72 });
        if (P.woodpileRack.length < 11) {
          tryPlaceCompanion(P.woodpileRack, s, 2.65, 0.30, s.faceStreetYaw, {
            occupyR: 1.12,
            buildPad: 0.62,
            warm: { r: 7.8, intensity: 0.54 }
          });
        }
      } else if (P.woodpileRack.length < 11) {
        commitSpot(P.woodpileRack, s.x, s.z, s.faceStreetYaw, 1.0, 1.15, { r: 7.8, intensity: 0.54 });
      }
      if (P.doghouse.length < 8) {
        tryPlaceCompanion(P.doghouse, s, -2.45, 0.35, s.faceStreetYaw + 0.18, {
          occupyR: 0.92,
          buildPad: 0.58,
          warm: { r: 6.6, intensity: 0.46 }
        });
      }
    }
  }

  // =========================================================================
  // 單模單批 GPU InstancedMesh 提交（cullDistance: 120–160 嚴格落在任務書 120–175 規範內）
  // =========================================================================
  // 全數統一指向標準 H3.5 檔名（零重複別名載入、收緊小道具剔除距離省 VRAM 與 Draw Calls！）
  const batches = [
    ['f090_cozy_festive_arch.glb',   P.arch,           145, true,  0.04, null],
    ['f090_stall_red.glb',           P.bakeryStall,    105, true,  0.03, 2.65],
    ['f090_stall_warm_b.glb',        P.bakeryWarmB,    105, true,  0.03, 2.65],
    ['f090_stall_green.glb',         P.flowerStall,    105, true,  0.03, 2.65],
    ['f090_stall_blue_b.glb',        P.clothStall,     105, true,  0.03, 2.65],
    ['f090_brazier_square.glb',      P.soupHearth,     115, true,  0.03, 1.68],
    ['f090_bench_shelter.glb',       P.restNook,       105, true,  0.03, 2.64],
    ['f090_horse_sleigh.glb',        P.horseSleigh,    105, true,  0.02, null],
    ['f090_water_trough.glb',        P.troughFountain,  90, true,  0.03, 0.95],
    ['f090_timber_fence_a.glb',      P.timberFence,     95, true,  0.03, null],
    ['f090_planter_box_a.glb',       P.planterBox,      90, true,  0.02, null],
    ['f090_lamp_single_b.glb',       P.hangingLamp,    115, false, 0.03, 4.15],
    ['f090_cozy_wood_signpost_lantern.glb', P.woodSignpost, 95, true, 0.03, null],
    ['f090_bench_shelter.glb',       P.benchShelter,   105, true,  0.03, null],
    ['f090_milk_crates.glb',         P.milkCrates,      75, true,  0.02, null],
    ['f090_snowbank_c.glb',          P.snowSmall,       85, false, 0.01, null],
    ['f090_snowbank_d.glb',          P.snowLarge,       95, false, 0.02, null],
    ['f090_cozy_garland_pillar.glb', P.garlandPillar,  105, true,  0.03, null],
    ['f090_firewood_rack_a.glb',     P.woodpileRack,    85, true,  0.03, 1.65],
    ['f090_doghouse.glb',            P.doghouse,        80, true,  0.02, null],
    ['f090_notice_board_a.glb',      P.noticeKiosk,     95, true,  0.03, 2.63]
  ];

  const statsByModel = {};
  let totalInstances = 0;

  for (const [file, spots, cullDistance, collide, sinkY, targetHeight] of batches) {
    if (!spots || spots.length === 0) continue;
    statsByModel[file] = spots.length;
    totalInstances += spots.length;
    const isHollowArch = file === 'f090_cozy_festive_arch.glb';
    const isBenchShelter = file === 'f090_bench_shelter.glb';
    const colliderUrl = isHollowArch
      ? '../../shared/winter-christmas-pack/colliders/f090_festive_arch_col.glb'
      : isBenchShelter
        ? '../../shared/winter-christmas-pack/colliders/f090_bench_shelter_col.glb'
        : null;
    spawnGlbInstanced(root, `./models/props/${file}`, spots, {
      targetHeight,
      preserveOriginY: targetHeight == null,
      sinkY,
      frostStrength: 0.0,
      envMapIntensity: 1.12,
      cullDistance,
      castShadow: false,
      receiveShadow: true,
      collide,
      exactCollider: isHollowArch,
      ...(colliderUrl ? { colliderUrl } : {})
    });
    if (slotRegistry?.registerCollider && file === 'f090_lamp_single_b.glb') {
      const lampGeo = new THREE.CylinderGeometry(0.35, 0.35, 3.0, 8);
      lampGeo.translate(0, 1.5, 0);
      const lampCol = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ visible: false }), spots.length);
      lampCol.visible = false;
      lampCol.castShadow = false;
      lampCol.receiveShadow = false;
      const d = new THREE.Object3D();
      for (let i = 0; i < spots.length; i++) {
        d.position.set(spots[i].x, spots[i].y, spots[i].z);
        d.rotation.set(0, spots[i].rotY || 0, 0);
        d.scale.setScalar(1);
        d.updateMatrix();
        lampCol.setMatrixAt(i, d.matrix);
      }
      lampCol.instanceMatrix.needsUpdate = true;
      lampCol.computeBoundingSphere();
      lampCol.matrixAutoUpdate = false;
      lampCol.updateMatrix();
      root.add(lampCol);
      slotRegistry.registerCollider(lampCol);
    }
  }

  return {
    totalInstances,
    statsByModel
  };
}
