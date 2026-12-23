/**
 * 第 90 層《蒼穹迴廊》— 核心城鎮《守燈廊》每戶出入門口、三級全連通地面色標路網與零多餘天橋 (Pass 4)
 *
 * Pass 4 城鎮邏輯全面重構：
 * 1. 移除所有平地多餘天橋（徹底修復城東紅圈無故爬樓梯架橋與撞屋簷 BUG）：
 *    全城僅保留中央南北主街低谷上方、兩端真正平接左右 +5.2m/+10.4m 高台走廊的 4 座跨谷圓拱天橋。
 *    城東與城西腹地釋放為順應自然碗狀山坡的開闊聚落街廓。
 * 2. 每棟建築皆設計明確「出入門口（Doorway）」：
 *    一樓正面牆根中央設有立體深色門框挑簷與暖光門扉，二樓設亮燈窗帶，一眼可辨識每戶正門朝向。
 * 3. 「門口 → 入戶小路 → 街區小路 → 主幹道」三級樹狀有機路網（純地形顏色標記，零 3D 道路建模、零吃土黑線）：
 *    每一棟房屋生成時，必從其正門口牽出一條避開所有建築包圍盒的入戶小路，連入鄰近小路或街區支巷，再匯入主幹道與四大廣場，
 *    且後續房屋嚴格避讓所有已規劃道路，達成 100% 門門有路、路路相通、零孤島、零穿模。
 */

import * as THREE from 'three';
import { HERO_LANDMARK_SLOTS, TOWN_PLAZAS } from '../config/world-data.js';
import { getGorgeFactor, getTerrainHeight } from '../engine/terrain-collision.js';
import { spawnGlbClones, spawnGlbInstanced, spawnGlbLodInstanced } from '../engine/glb-batch-spawner.js';
import { buildTownCozyDressing } from './town-cozy-dressing.js';

function createArchedBridgeGeometry(span, deckTopY, archRadius, width) {
  const halfSpan = span * 0.5;
  const r = Math.min(archRadius, halfSpan * 0.68);
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, 0);
  shape.lineTo(-r, 0);
  shape.absarc(0, 0, r, Math.PI, 0, true);
  shape.lineTo(halfSpan, 0);
  shape.lineTo(halfSpan, deckTopY);
  shape.lineTo(-halfSpan, deckTopY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 20
  });
  geo.translate(0, 0, -width * 0.5);
  return geo;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz || 1e-6;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), cx, cz, t };
}

function segmentDistToPoint(ax, az, bx, bz, px, pz) {
  return distToSegment(px, pz, ax, az, bx, bz).dist;
}

export function buildTownAndCorridors(scene, slotRegistry) {
  const mats = slotRegistry.materials;
  const root = new THREE.Group();
  root.name = 'f090_lampwatch_bastion_and_corridors';
  scene.add(root);

  const roadPaintData = [];
  const dynamicLightAnchors = [];
  const townLodUpdaters = [];

  // 零畫質犧牲陰影代理材質：主畫面 100% 透明不寫顏色與深度（絕不干擾 Contact AO），僅在 ShadowMap 通道以極簡低模投射建築輪廓軟陰影！
  const shadowProxyMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false
  });

  function makeShadowCollider(geo) {
    const m = new THREE.Mesh(geo, shadowProxyMat);
    m.castShadow = true;
    m.receiveShadow = false;
    return m;
  }

  const hiddenColliderMat = new THREE.MeshBasicMaterial({ visible: false });

  // 樹幹與燈座極細圓柱碰撞 helper（8-segment = 16 tris/個，單一 InstancedMesh 零新增 Draw Calls！）
  function addSlimCylinderColliders(container, spots, radius, height, registry) {
    if (!spots || spots.length === 0 || !registry?.registerCollider) return null;
    const geo = new THREE.CylinderGeometry(radius, radius, height, 8);
    geo.translate(0, height * 0.5, 0);
    const inst = new THREE.InstancedMesh(geo, hiddenColliderMat, spots.length);
    inst.visible = false;
    inst.castShadow = false;
    inst.receiveShadow = false;
    const d = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      d.position.set(s.x, s.y ?? getTerrainHeight(s.x, s.z), s.z);
      d.rotation.set(0, s.rotY || 0, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    inst.userData.cameraBlocker = false; // 路燈／松樹幹不彈跳第三人稱鏡頭，由 <1.35m Bayer Dither 淡出
    container.add(inst);
    registry.registerCollider(inst);
    return inst;
  }

  function registerSlotWarmLight(slot, lx, ly, lz, color, intensity, distance, decay = 1.35) {
    const wx = slot.mapPos.x;
    const wz = -slot.mapPos.y;
    const wy = getTerrainHeight(wx, wz);
    const rot = slot.rotY || 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    dynamicLightAnchors.push({
      x: wx + lx * cosR + lz * sinR,
      y: wy + ly,
      z: wz - lx * sinR + lz * cosR,
      color,
      intensity,
      distance,
      decay,
      priorityBoost: 140
    });
  }

  // =========================================================================
  // 1. 四大廣場色標與一級主幹道、二級街區小路網（純地形顏色標記，零 3D 地面道路建模！）
  // =========================================================================
  for (const plaza of TOWN_PLAZAS) {
    const wx = plaza.mapX;
    const wz = -plaza.mapY;
    const wy = getTerrainHeight(wx, wz);

    // 廣場直接烘焙至地形 2048px 顏色遮罩，徹底消除斜坡上圓盤邊緣浮出或吃土！
    roadPaintData.push({
      type: 'plaza',
      x: wx,
      z: wz,
      r: plaza.radiusM
    });

    // 轉移門廣場中央：1:1 概念定稿圖《三層切石星環羅盤主壇＋哥德蒼穹轉移門》（直接啟用真實視覺網格 Trimesh 碰撞，三層石階所見即所踩！）
    if (plaza.id === 'teleport-gate-plaza') {
      spawnGlbClones(root, './models/props/f090_transfer_gate_monument.glb', [
        { x: wx, y: wy, z: wz, rotY: 0.0, scale: 1.0 }
      ], {
        targetHeight: null,
        preserveOriginY: true,
        sinkY: 0.02,
        frostStrength: 0.0,
        envMapIntensity: 1.12,
        cullDistance: 360,
        castShadow: false,
        collide: true,
        exactCollider: true,
        colliderUrl: './models/colliders/f090_transfer_gate_monument_col.glb'
      });
      // 轉移門主壇中央與四向石階暖金柔和地面光暈（告別圖 6 冷硬石壇感！）
      roadPaintData.push({ type: 'warm_lamp', x: wx, z: wz, r: 19.0, intensity: 0.78 });
      for (const ang of [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]) {
        roadPaintData.push({
          type: 'warm_lamp',
          x: wx + Math.cos(ang) * 11.2,
          z: wz + Math.sin(ang) * 11.2,
          r: 10.5,
          intensity: 0.56
        });
      }
    }
  }

  // (A) 莊嚴中軸南向御道（寬 14.2m：由轉移門廣場直穿託付迴廊中央大拱門接上半圓觀景台）
  const royalSouthPromenade = [[0, 686], [0, 730], [0, 775]];
  roadPaintData.push({ type: 'path', tier: 'main', width: 14.2, points: royalSouthPromenade });

  // (B) 一級主幹道（寬 8.2m：貫穿四大廣場、西門運補引橋、東崖鑄鐘坊與星樞北門）
  const mainStreets = [
    [[0, 686], [0, 610], [0, 528], [0, 445], [0, 355], [0, 298]],            // 中央南北主街
    [[0, 686], [-64, 646], [-132, 612], [-192, 582]],                        // 轉移門 -> 西門市集
    [[-192, 582], [-182, 512], [-146, 446], [-88, 388], [0, 355]],           // 西環商棧大道
    [[0, 686], [56, 632], [114, 588], [156, 542]],                           // 轉移門 -> 星火庭院 -> 東崖鑄鐘坊
    [[156, 542], [152, 480], [122, 422], [68, 376], [0, 355]],               // 東環工匠上城大道（城東開闊骨幹！）
    [[-192, 582], [-126, 562], [-62, 548], [0, 528]],                        // 西城中軸橫街
    [[0, 528], [46, 526], [108, 526], [156, 542]]                            // 東城酒館北側橫街
  ];

  // (C) 二級街區連通小路網（寬 4.2m：小路連小路、再匯入主幹道，徹底理順城東與城西聚落肌理！）
  const neighborhoodAlleys = [
    // --- 城東重新規劃有機街區小路網（無多餘大橋、無橫斷擋牆，層次分明！） ---
    [[56, 632], [90, 658], [134, 654], [158, 604], [156, 542]],              // 東南麵包坊—齒靴老街環巷
    [[56, 632], [56, 660], [59, 679], [74, 700]],                            // 麵包坊正門與烤爐弧形迎賓支路
    [[32, 718], [74, 700], [90, 658]],                                       // 東南近牆支巷
    [[114, 588], [108, 526], [106, 476], [86, 430], [68, 376]],              // 城東腹地南北脊線小路
    [[152, 480], [106, 476], [62, 476], [42, 452]],                          // 城東中段東西聯絡小路
    [[122, 422], [86, 430], [46, 424], [0, 414]],                            // 城東北段誓師前聯絡小路
    [[114, 588], [142, 578], [158, 604]],                                    // 鑄鐘坊南側小支巷

    // --- 城西有機街區小路網 ---
    [[-32, 718], [-86, 704], [-142, 672], [-180, 628], [-192, 582]],         // 西南花房外環小路
    [[-64, 646], [-86, 598], [-126, 562], [-124, 502], [-108, 442], [-88, 388]], // 城西腹地南北脊線小路
    [[-182, 512], [-152, 504], [-124, 502], [-72, 498], [-48, 492]],         // 城西中段東西聯絡小路
    [[-146, 446], [-108, 442], [-66, 436], [0, 414]],                        // 城西北段聯絡小路
    [[-64, 646], [-54, 594], [-62, 548]],                                    // 茶座至浴場東側內巷
    [[-132, 612], [-142, 642], [-142, 672]]                                  // 西南腹地串聯小路
  ];

  for (const pts of mainStreets) {
    roadPaintData.push({ type: 'path', tier: 'main', width: 8.2, points: pts });
  }
  for (const pts of neighborhoodAlleys) {
    roadPaintData.push({ type: 'path', tier: 'alley', width: 4.2, points: pts });
  }

  // 建立可供房屋查詢與入戶小路接駁的動態道路線段池（包含 halfWidth 供嚴格避讓）
  const roadSegments = [];
  function registerPathSegments(points, halfWidth, allowDoorHook = true) {
    for (let i = 0; i < points.length - 1; i++) {
      roadSegments.push({
        ax: points[i][0],
        az: points[i][1],
        bx: points[i + 1][0],
        bz: points[i + 1][1],
        halfW: halfWidth,
        allowDoorHook
      });
    }
  }

  registerPathSegments(royalSouthPromenade, 7.2, false);
  for (const pts of mainStreets) registerPathSegments(pts, 4.2, true);
  for (const pts of neighborhoodAlleys) registerPathSegments(pts, 2.2, true);

  // =========================================================================
  // 2. 防風外城牆：南端貼齊託付迴廊、西門咬合雙塔運補關卡、東端收口於鑄鐘坊露台
  // =========================================================================
  const perimeterNodes = [
    [-110, 761],
    [-178, 736],
    [-226, 668],
    [-242, 592],
    null,
    [-238, 558],
    [-222, 472],
    [-175, 392],
    [-102, 332],
    [-26, 302],
    null,
    [26, 302],
    [104, 334],
    [160, 395],
    [186, 468],
    [188, 515],
    null,
    [188, 565],
    [178, 648],
    [152, 716],
    [110, 761]
  ];

  const wallMats = [];
  const towerMats = [];
  const wDummy = new THREE.Object3D();

  for (let i = 0; i < perimeterNodes.length - 1; i++) {
    const p0 = perimeterNodes[i];
    const p1 = perimeterNodes[i + 1];
    if (!p0 || !p1) continue;

    const [x0, z0] = p0;
    const [x1, z1] = p1;
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(segLen / 22));

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const ax = x0 + (x1 - x0) * t0;
      const az = z0 + (z1 - z0) * t0;
      const bx = x0 + (x1 - x0) * t1;
      const bz = z0 + (z1 - z0) * t1;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (getGorgeFactor(mx, mz) > 0.02) continue;

      const subLen = Math.hypot(bx - ax, bz - az);
      const wy = Math.min(getTerrainHeight(ax, az), getTerrainHeight(bx, bz)) - 1.8;
      wDummy.position.set(mx, wy, mz);
      wDummy.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0);
      wDummy.scale.set(subLen + 0.8, 11.2, 4.5);
      wDummy.updateMatrix();
      wallMats.push(wDummy.matrix.clone());
    }
  }

  const towerPlacements = [];
  for (const node of perimeterNodes) {
    if (!node) continue;
    const [tx, tz] = node;
    if (getGorgeFactor(tx, tz) > 0.02) continue;
    const ty = getTerrainHeight(tx, tz) - 2.0;
    wDummy.position.set(tx, ty, tz);
    wDummy.rotation.set(0, 0, 0);
    wDummy.scale.set(7.4, 14.8, 7.4);
    wDummy.updateMatrix();
    towerMats.push(wDummy.matrix.clone());
    towerPlacements.push({
      x: tx,
      y: getTerrainHeight(tx, tz),
      z: tz,
      rotY: Math.atan2(-tx, 535 - tz)
    });
  }

  // 外城圍牆軟陰影代理（碰撞全面交由全新 2K 暖灰切石城牆與半木暖窗角塔真實網格接手！）
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  unitBoxGeo.translate(0, 0.5, 0);
  const wallInst = new THREE.InstancedMesh(unitBoxGeo, shadowProxyMat, wallMats.length + towerMats.length);
  wallInst.castShadow = true;
  wallInst.receiveShadow = false;
  let wIdx = 0;
  for (const m of wallMats) wallInst.setMatrixAt(wIdx++, m);
  for (const m of towerMats) wallInst.setMatrixAt(wIdx++, m);
  wallInst.instanceMatrix.needsUpdate = true;
  wallInst.computeBoundingSphere();
  wallInst.matrixAutoUpdate = false;
  wallInst.updateMatrix();
  root.add(wallInst);

  spawnGlbInstanced(root, './models/props/f090_city_wall_segment.glb', wallMats, {
    fitBoxSize: true,
    sinkY: 0,
    frostStrength: 0.02,
    envMapIntensity: 1.08,
    cullDistance: 320,
    castShadow: false,
    collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_city_wall_tower.glb', towerPlacements, {
    targetHeight: 18.8,
    sinkY: 1.4,
    frostStrength: 0.02,
    envMapIntensity: 1.12,
    cullDistance: 340,
    castShadow: false,
    collide: true,
    colliderUrl: './models/colliders/f090_city_wall_tower_col.glb'
  });
  for (const tp of towerPlacements) {
    roadPaintData.push({ type: 'warm_lamp', x: tp.x, z: tp.z, r: 14.0, intensity: 0.52 });
  }

  // =========================================================================
  // 3. 英雄地標槽位註冊 + 地標正門口與門前引道標記
  // =========================================================================
  const buildingObstacles = [];

  for (const slot of HERO_LANDMARK_SLOTS) {
    // Milestone 1：守燈人託付迴廊與正南外懸 45m 觀景長廊已獨立移交至 hero-south-overlook.js 精雕打造
    if (slot.id === 'keepers-vestibule' || slot.id === 'lantern-rim-overlook') continue;

    const wx = slot.mapPos.x;
    const wz = -slot.mapPos.y;
    const wy = getTerrainHeight(wx, wz);

    buildingObstacles.push({
      x: wx,
      z: wz,
      r: Math.hypot(slot.size[0], slot.size[2]) * 0.50 + 2.2
    });
    roadPaintData.push({
      type: 'building_ao',
      x: wx,
      z: wz,
      w: slot.size[0],
      d: slot.size[2],
      rotY: slot.rotY || 0
    });

    slotRegistry.mountSlot(
      root,
      slot,
      wy,
      (g, s) => {
        const [w, h, d] = s.size;
        const slotRot = s.rotY ?? s.rotationY ?? 0;
        const pushLandmarkWarmPool = (lx, lz, r = 16.0, intensity = 0.72) => {
          const sr = Math.sin(slotRot);
          const cr = Math.cos(slotRot);
          roadPaintData.push({
            type: 'warm_lamp',
            x: wx + lx * cr + lz * sr,
            z: wz - lx * sr + lz * cr,
            r,
            intensity
          });
        };

        if (s.id === 'starfire-tavern-inn') {
          // 1) 主 1《星火大酒館 & 十夜亭》— 2K 原生 PBR 無裂縫高模 ＋ 100% 貼身純幾何 Trimesh 碰撞殼！
          const tavernH = 29.0;
          const tavernCol = makeShadowCollider(new THREE.BoxGeometry(30.6, 18.0, 29.0));
          tavernCol.position.set(0, 9.0, -0.6);
          g.add(tavernCol);

          spawnGlbClones(g, './models/landmarks/f090_starfire_tavern.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: tavernH,
            sinkY: 0.95,
            frostStrength: 0.02,
            envMapIntensity: 1.18,
            castShadow: false,
            colliderUrl: './models/colliders/f090_starfire_tavern_col.glb'
          });

          registerSlotWarmLight(s, 0, 3.2, 16.5, 0xff8224, 20.0, 34.0, 1.40);
          registerSlotWarmLight(s, -8.2, 2.4, 16.2, 0xff7c20, 14.0, 22.0, 1.45);
          registerSlotWarmLight(s,  8.2, 2.4, 16.2, 0xff7c20, 14.0, 22.0, 1.45);
          pushLandmarkWarmPool(0, 16.5, 22.0, 0.88);
          pushLandmarkWarmPool(-12, 12, 14.0, 0.62);
          pushLandmarkWarmPool(12, 12, 14.0, 0.62);
          // 星火酒館前庭石板鋪裝 apron ＋ 兩側方形暖火盆（修正採用 slotRot 以精準對齊正門與雙火盆！）
          {
            const sr = Math.sin(slotRot);
            const cr = Math.cos(slotRot);
            roadPaintData.push({ type: 'plaza', x: wx + 14.2 * sr, z: wz + 14.2 * cr, r: 11.4 });
          }
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_brazier_square.glb', [
            { x: -8.2, y: 0, z: 16.2, rotY: 0 },
            { x:  8.2, y: 0, z: 16.2, rotY: 0 }
          ], { targetHeight: 1.65, sinkY: 0.04, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: true });
          // F-07 圓木高腳酒桶吧台＋雙高凳（收攏至星火大酒館前庭兩側，A 字牌轉正面向人流！）
          spawnGlbClones(g, './models/props/f090_barrel_table_set.glb', [
            { x: -5.8, y: 0, z: 14.2, rotY:  0.28 },
            { x:  5.8, y: 0, z: 14.2, rotY: -0.28 }
          ], { targetHeight: 1.22, sinkY: 0.04, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: true });
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_aframe_sign.glb', [{ x: -4.2, y: 0, z: 16.8, rotY: 0.18 + Math.PI * 0.5 }], {
            targetHeight: 1.28, sinkY: 0.03, frostStrength: 0.0, castShadow: false, collide: false
          });
        } else if (s.id === 'vanguard-conclave-hall') {
          // 2) 主 2《公會聯合前哨總部》— 2K 原生 PBR 無裂縫高模 ＋ 100% 貼身 Trimesh 碰撞殼（徹底消除牆位錯與踩空氣！）
          const hallH = 26.5;
          const hallCol = makeShadowCollider(new THREE.BoxGeometry(28.4, 16.5, 22.0));
          hallCol.position.set(0, 8.25, -0.5);
          g.add(hallCol);

          spawnGlbClones(g, './models/landmarks/f090_conclave_hall.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: hallH,
            sinkY: 0.90,
            frostStrength: 0.02,
            envMapIntensity: 1.15,
            castShadow: false,
            colliderUrl: './models/colliders/f090_conclave_hall_col.glb'
          });

          registerSlotWarmLight(s, 0, 5.8, 15.5, 0xff5a10, 10.5, 24.0, 1.25);
          pushLandmarkWarmPool(0, 14.0, 18.0, 0.72);
          // G-05 英雄持燈騎士石像（公會總部前廣場中央，附貼身碰撞殼與暖光）
          spawnGlbClones(g, './models/props/f090_hero_statue.glb', [{ x: 0, y: 0, z: 19.2, rotY: 0 }], {
            targetHeight: 6.40, sinkY: 0.14, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false,
            colliderUrl: './models/colliders/f090_hero_statue_col.glb'
          });
          registerSlotWarmLight(s, 0, 4.6, 20.2, 0xff6212, 6.5, 14.0, 1.15);
        } else if (s.id === 'barometric-clocktower') {
          // 3) 新 7《八角氣壓報時古鐘樓》— 2K 無裂縫高模 ＋ 貼身 Trimesh 碰撞殼
          const towerCol = makeShadowCollider(new THREE.BoxGeometry(13.8, h * 0.92, 13.8));
          towerCol.position.y = h * 0.46;
          g.add(towerCol);

          spawnGlbClones(g, './models/landmarks/f090_clocktower.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: h,
            sinkY: 0.85,
            frostStrength: 0.02,
            envMapIntensity: 1.15,
            castShadow: false,
            colliderUrl: './models/colliders/f090_clocktower_col.glb'
          });
          pushLandmarkWarmPool(0, 8.5, 16.0, 0.68);
        } else if (s.id === 'whitesteel-foundry') {
          // 4) 主 3《白鋼鑄鐘坊大鍛廳》— 2K 無裂縫三連拱大鍛廳 ＋ 貼身中空 Trimesh 碰撞殼（中軸通道真實可穿！）
          const foundryH = 20.5;
          const terraceCol = new THREE.Mesh(new THREE.BoxGeometry(w + 14, 4.2, d + 22), mats.traversal);
          terraceCol.position.set(0, -1.9, 7.0);
          terraceCol.visible = false;
          g.add(terraceCol);
          slotRegistry.registerCollider(terraceCol);

          for (const side of [-1, 1]) {
            const sideCol = makeShadowCollider(new THREE.BoxGeometry(4.2, 14.0, 24.0));
            sideCol.position.set(side * 12.6, 7.0, 0);
            g.add(sideCol);
          }
          const backCol = makeShadowCollider(new THREE.BoxGeometry(27.0, 14.0, 4.2));
          backCol.position.set(0, 7.0, -11.5);
          g.add(backCol);

          spawnGlbClones(g, './models/landmarks/f090_whitesteel_foundry.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: foundryH,
            sinkY: 0.85,
            frostStrength: 0.02,
            envMapIntensity: 1.22,
            castShadow: false,
            colliderUrl: './models/colliders/f090_whitesteel_foundry_col.glb'
          });

          registerSlotWarmLight(s, 0, 4.6, 2.0, 0xff7b24, 18.0, 32.0, 1.3);
          pushLandmarkWarmPool(0, 4.0, 22.0, 0.90);

          // D-11 獨立鍛鐵打鐵爐台 ＋ D-12 鋼鐵砧與武器展示架（擺在大鍛廳前院兩側拉滿近景銳利度！）
          spawnGlbClones(g, './models/props/f090_forge_hearth.glb', [{ x: -7.6, y: 0, z: 12.8, rotY: 0.35 }], {
            targetHeight: 3.40,
            sinkY: 0.12,
            frostStrength: 0.0,
            envMapIntensity: 1.15,
            castShadow: false,
            collide: true
          });
          registerSlotWarmLight(s, -7.2, 1.6, 13.5, 0xff7c22, 10.5, 18.0, 1.35);
          pushLandmarkWarmPool(-7.2, 13.5, 11.0, 0.85);
          spawnGlbClones(g, './models/props/f090_anvil_rack.glb', [{ x: 7.2, y: 0, z: 12.6, rotY: -0.32 }], {
            targetHeight: 1.95,
            sinkY: 0.08,
            frostStrength: 0.0,
            envMapIntensity: 1.15,
            castShadow: false,
            collide: true
          });
        } else if (s.id === 'cloudmist-bathhouse') {
          // 5) 新 5《雲霧暖湯大浴場》— 2K 無裂縫高模 ＋ 貼身 Trimesh 碰撞殼
          const bathH = 24.5;
          const bathCol = makeShadowCollider(new THREE.CylinderGeometry(11.6, 12.2, 17.5, 14));
          bathCol.position.y = 8.75;
          g.add(bathCol);

          spawnGlbClones(g, './models/landmarks/f090_cloudmist_bathhouse.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: bathH,
            sinkY: 0.90,
            frostStrength: 0.02,
            envMapIntensity: 1.15,
            castShadow: false,
            colliderUrl: './models/colliders/f090_cloudmist_bathhouse_col.glb'
          });

          // 雲霧大浴場真正雙開拱形正門朝向局部 +X（東偏南），前庭鋪裝、暖光與休憩組全數對齊正門並接入西城主街！
          registerSlotWarmLight(s, 14.5, 3.0, 0, 0xff8424, 17.5, 30.0, 1.40);
          registerSlotWarmLight(s, 14.0, 2.2, -4.2, 0xff7e20, 12.0, 18.0, 1.45);
          registerSlotWarmLight(s, 14.0, 2.2,  4.2, 0xff7e20, 12.0, 18.0, 1.45);
          pushLandmarkWarmPool(14.5, 0, 19.5, 0.84);
          {
            const sr = Math.sin(slotRot);
            const cr = Math.cos(slotRot);
            const porchX = wx + 15.2 * cr;
            const porchZ = wz - 15.2 * sr;
            roadPaintData.push({ type: 'plaza', x: porchX, z: porchZ, r: 9.2 });
            roadPaintData.push({
              type: 'path',
              tier: 'alley',
              width: 5.2,
              points: [[porchX, porchZ], [-75.5, 551.0]]
            });
          }
          // 雲霧大浴場暖湯前庭（局部 +X 正門兩側對稱休憩長椅＋石砌火盆＋冬青花槽，中央留出寬敞迎賓步道！）
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_bench_armrest.glb', [
            { x: 15.2, y: 0, z: -6.2, rotY: -0.30 },
            { x: 15.2, y: 0, z:  6.2, rotY: Math.PI + 0.30 }
          ], { targetHeight: 1.02, sinkY: 0.03, frostStrength: 0.0, castShadow: false, collide: true });
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_brazier_stone.glb', [
            { x: 14.0, y: 0, z: -4.2, rotY: 0 },
            { x: 14.0, y: 0, z:  4.2, rotY: 0 }
          ], { targetHeight: 1.18, sinkY: 0.03, frostStrength: 0.0, castShadow: false, collide: true });
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_planter_box_a.glb', [
            { x: 13.0, y: 0, z: -7.8, rotY: Math.PI * 0.5 - 0.15 },
            { x: 13.0, y: 0, z:  7.8, rotY: Math.PI * 0.5 + 0.15 }
          ], { targetHeight: 0.92, sinkY: 0.04, frostStrength: 0.0, castShadow: false, collide: true });
        } else if (s.id === 'cloudsail-terminal') {
          // 6) 主 4《雲帆商會大倉棧》— 2K 無裂縫高模 ＋ 貼身 Trimesh 碰撞殼
          const termH = 20.5;
          const termCol = makeShadowCollider(new THREE.BoxGeometry(22.4, 15.5, 22.0));
          termCol.position.y = 7.75;
          g.add(termCol);

          spawnGlbClones(g, './models/landmarks/f090_cloudsail_terminal.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: termH,
            sinkY: 0.95,
            frostStrength: 0.02,
            envMapIntensity: 1.16,
            castShadow: false,
            colliderUrl: './models/colliders/f090_cloudsail_terminal_col.glb'
          });

          registerSlotWarmLight(s, 0, 5.0, 13.5, 0xffaa4c, 12.0, 28.0, 1.35);
          pushLandmarkWarmPool(0, 12.0, 18.0, 0.75);
        } else if (s.id === 'north-apothecary-gate') {
          // 7)《星樞北門雙塔防風城門樓》— 2K 無裂縫中空城門洞 ＋ 貼身 Trimesh 碰撞殼 ＋ 兩翼 2K 暖石補牆真實碰撞！
          const gateH = 24.5;
          const clearOpening = 9.0;
          const towerColW = 8.6;
          const northWingMats = [];
          const nwDummy = new THREE.Object3D();
          for (const side of [-1, 1]) {
            const twCol = makeShadowCollider(new THREE.BoxGeometry(towerColW, gateH * 0.9, 20.0));
            twCol.position.set(side * (clearOpening * 0.5 + towerColW * 0.5), gateH * 0.45, 0);
            g.add(twCol);

            const wingCol = makeShadowCollider(new THREE.BoxGeometry(15.2, 11.4, 4.6));
            wingCol.position.set(side * 19.6, 5.2, 0);
            g.add(wingCol);

            nwDummy.position.set(side * 19.6, -1.2, 0);
            nwDummy.rotation.set(0, 0, 0);
            nwDummy.scale.set(16.0, 11.4, 4.6);
            nwDummy.updateMatrix();
            northWingMats.push(nwDummy.matrix.clone());
          }
          spawnGlbInstanced(g, './models/props/f090_city_wall_segment.glb', northWingMats, {
            fitBoxSize: true,
            sinkY: 0,
            frostStrength: 0.02,
            envMapIntensity: 1.08,
            castShadow: false,
            collide: true
          });
          const archTopCol = makeShadowCollider(new THREE.BoxGeometry(clearOpening + 1.0, 8.0, 18.0));
          archTopCol.position.set(0, 14.5, 0);
          g.add(archTopCol);

          spawnGlbClones(g, './models/landmarks/f090_north_gatehouse.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: gateH,
            sinkY: 0.95,
            frostStrength: 0.02,
            envMapIntensity: 1.18,
            castShadow: false,
            colliderUrl: './models/colliders/f090_north_gatehouse_col.glb'
          });
          // 北門門洞半降鍛鐵閘柵（底部高懸 y=4.1m 淨空暢通，單一 InstancedMesh = 1 Draw Call）
          {
            const barGeo = new THREE.BoxGeometry(1, 1, 1);
            const barDefs = [];
            for (let bx = -3.8; bx <= 3.81; bx += 0.95) {
              barDefs.push([bx, 6.4, 0, 0.12, 4.6, 0.12]);
            }
            for (const by of [4.65, 6.15, 7.65]) {
              barDefs.push([0, by, 0, 8.2, 0.14, 0.16]);
            }
            const grateInst = new THREE.InstancedMesh(barGeo, mats.coldSteel, barDefs.length);
            const gDummy = new THREE.Object3D();
            for (let i = 0; i < barDefs.length; i++) {
              const [px, py, pz, sx, sy, sz] = barDefs[i];
              gDummy.position.set(px, py, pz);
              gDummy.rotation.set(0, 0, 0);
              gDummy.scale.set(sx, sy, sz);
              gDummy.updateMatrix();
              grateInst.setMatrixAt(i, gDummy.matrix);
            }
            grateInst.instanceMatrix.needsUpdate = true;
            grateInst.computeBoundingSphere();
            g.add(grateInst);
          }

          registerSlotWarmLight(s, 0, 7.2, 11.0, 0xffac52, 14.0, 32.0, 1.3);
          pushLandmarkWarmPool(0, 9.0, 18.0, 0.80);
        } else if (s.id === 'starlight-greenhouse') {
          // 8) 新 10《溫室微光花房》— 2K 無裂縫高模 ＋ 貼身 Trimesh 碰撞殼
          const ghH = 15.5;
          const ghCol = makeShadowCollider(new THREE.BoxGeometry(16.4, 12.0, 16.2));
          ghCol.position.y = 6.0;
          g.add(ghCol);

          spawnGlbClones(g, './models/landmarks/f090_greenhouse.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: ghH,
            sinkY: 0.85,
            frostStrength: 0.02,
            envMapIntensity: 1.24,
            castShadow: false,
            colliderUrl: './models/colliders/f090_greenhouse_col.glb'
          });

          registerSlotWarmLight(s, 0, 4.8, 9.8, 0xffe1a6, 12.0, 26.0, 1.35);
          pushLandmarkWarmPool(0, 8.5, 16.0, 0.78);
          // E-04 矮腳石座花園燈柱（置於溫室花房正門兩側）
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_lamp_bollard.glb', [
            { x: -4.4, y: 0, z: 9.8, rotY: 0 },
            { x:  4.4, y: 0, z: 9.8, rotY: 0 }
          ], { targetHeight: 1.45, sinkY: 0.06, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: false });
          // F-08 廣場八角木石小涼亭（轉正台階朝向溫室／小路，內置暖石火盆與雙對向環椅！）
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_gazebo_small.glb', [{ x: 14.8, y: 0, z: 3.5, rotY: -1.15 }], {
            targetHeight: 5.60, sinkY: 0.14, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false,
            colliderUrl: '../../shared/winter-christmas-pack/colliders/f090_gazebo_small_col.glb'
          });
          spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_brazier_stone.glb', [{ x: 14.8, y: 0.22, z: 3.5, rotY: 0 }], {
            targetHeight: 0.92, sinkY: 0.03, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: true
          });
          spawnGlbClones(g, './models/props/f090_bench_rustic.glb', [
            { x: 14.8 + 1.25, y: 0.22, z: 3.5 - 0.55, rotY: Math.atan2(-1.25, 0.55) },
            { x: 14.8 - 1.25, y: 0.22, z: 3.5 + 0.55, rotY: Math.atan2(1.25, -0.55) }
          ], { targetHeight: 0.62, sinkY: 0.02, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: true });
          registerSlotWarmLight(s, 14.8, 3.4, 3.5, 0xffa850, 9.5, 16.0, 1.25);
          pushLandmarkWarmPool(14.8, 3.5, 11.0, 0.72);
        } else if (s.id === 'high-pressure-bakery' || s.id === 'skybridge-teahouse') {
          // 9) 新 6《89 層高壓麵包坊》＆ 新 8《天橋提燈茶座》— 2K 無裂縫高模 ＋ 貼身 Trimesh 碰撞殼
          const isBakery = s.id === 'high-pressure-bakery';
          const shopH = isBakery ? 14.2 : 14.8;
          const shopCol = makeShadowCollider(new THREE.BoxGeometry(14.0, 11.5, 13.8));
          shopCol.position.y = 5.75;
          g.add(shopCol);

          const shopUrl = isBakery ? './models/landmarks/f090_bakery_teahouse.glb' : './models/landmarks/f090_skybridge_teahouse.glb';
          const shopColUrl = isBakery ? './models/colliders/f090_bakery_teahouse_col.glb' : './models/colliders/f090_skybridge_teahouse_col.glb';
          spawnGlbClones(
            g,
            shopUrl,
            [{ x: 0, y: 0, z: 0, rotY: isBakery ? 0 : Math.PI * 0.08 }],
            {
              targetHeight: shopH,
              sinkY: 0.85,
              frostStrength: 0.02,
              envMapIntensity: 1.14,
              castShadow: false,
              colliderUrl: shopColUrl
            }
          );

          registerSlotWarmLight(s, 0, 4.2, 9.2, 0xffa448, 11.0, 24.0, 1.4);
          pushLandmarkWarmPool(0, 8.5, 15.0, 0.78);
          if (isBakery) {
            // 麵包坊正門與側院烤爐圓潤石板小前庭（無縫銜接東南弧形支路！）
            roadPaintData.push({ type: 'plaza', x: wx - 9.2, z: wz - 1.5, r: 9.0 });
            // B-07 社區公用石砌麵包烤爐亭：直接置於麵包坊側院（附爐火暖光）
            spawnGlbClones(g, './models/props/f090_communal_oven.glb', [{ x: 9.2, y: 0, z: 5.5, rotY: -0.45 }], {
              targetHeight: 3.60, sinkY: 0.12, frostStrength: 0.0, envMapIntensity: 1.15, castShadow: false, collide: true,
              colliderUrl: './models/colliders/f090_communal_oven_col.glb'
            });
            registerSlotWarmLight(s, 8.5, 1.4, 6.6, 0xff8228, 9.0, 15.0, 1.3);
            pushLandmarkWarmPool(8.5, 6.6, 9.5, 0.78);
            // H-14 A 字黑板招牌架 ＋ G-10 紅色皇家郵筒（麵包坊門口點綴）
            spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_aframe_sign.glb', [{ x: -3.2, y: 0, z: 8.4, rotY: 0.22 }], {
              targetHeight: 1.28, sinkY: 0.03, frostStrength: 0.0, castShadow: false, collide: false
            });
            spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_mailbox.glb', [{ x: -6.4, y: 0, z: 8.6, rotY: 0.15 }], {
              targetHeight: 1.52, sinkY: 0.04, frostStrength: 0.0, castShadow: false, collide: true
            });
            // I-10 木桶松枝紅果花盆（麵包坊門口兩側）
            spawnGlbClones(g, '../../shared/winter-christmas-pack/props/f090_barrel_planter_b.glb', [
              { x: -2.0, y: 0, z: 8.0, rotY: 0.1 },
              { x:  2.2, y: 0, z: 8.0, rotY: -0.2 }
            ], { targetHeight: 0.78, sinkY: 0.03, frostStrength: 0.0, castShadow: false, collide: true });
          }
        } else if (s.id === 'outfitters-row') {
          // 10) 新 11《防滑齒靴與耐寒大衣老街》— 貼身 Trimesh 碰撞殼
          const pairSpecs = [
            { url: './models/landmarks/f090_outfitter_shop.glb', colUrl: './models/colliders/f090_outfitter_shop_col.glb', x: -9.8, z: 0.6, rotY: 0.08, h: 13.4 },
            { url: './models/houses/f090_alpine_house_d.glb', colUrl: './models/colliders/f090_alpine_house_d_col.glb', x: 9.8, z: -0.8, rotY: -0.12, h: 13.0 }
          ];
          for (const ps of pairSpecs) {
            const pCol = makeShadowCollider(new THREE.BoxGeometry(11.0, 10.5, 11.0));
            pCol.position.set(ps.x, 5.25, ps.z);
            pCol.rotation.y = ps.rotY;
            g.add(pCol);

            spawnGlbClones(g, ps.url, [{ x: ps.x, y: 0, z: ps.z, rotY: ps.rotY }], {
              targetHeight: ps.h,
              sinkY: 0.80,
              frostStrength: 0.02,
              envMapIntensity: 1.12,
              castShadow: false,
              colliderUrl: ps.colUrl
            });
            pushLandmarkWarmPool(ps.x, ps.z + 6.5, 12.5, 0.62);
          }
        } else if (s.id === 'north-apothecary-tavern') {
          // 11) 新 12《北門急救藥鋪 & 壯行酒亭》— 貼身 Trimesh 碰撞殼
          const apothH = 15.0;
          const apothCol = makeShadowCollider(new THREE.BoxGeometry(14.4, 11.5, 14.0));
          apothCol.position.y = 5.75;
          g.add(apothCol);

          spawnGlbClones(g, './models/landmarks/f090_north_apothecary.glb', [{ x: 0, y: 0, z: 0, rotY: -0.15 }], {
            targetHeight: apothH,
            sinkY: 0.85,
            frostStrength: 0.02,
            envMapIntensity: 1.14,
            castShadow: false,
            colliderUrl: './models/colliders/f090_north_apothecary_col.glb'
          });

          registerSlotWarmLight(s, 0, 4.4, 9.6, 0xff6818, 11.0, 24.0, 1.3);
          pushLandmarkWarmPool(0, 8.8, 15.0, 0.78);
        } else if (s.id === 'recruitment-board-wall') {
          // 12) 新 9《千人公會招募公告牆》— 貼身 Trimesh 碰撞殼
          const regCol = makeShadowCollider(new THREE.BoxGeometry(12.6, 10.5, 12.0));
          regCol.position.set(-4.5, 5.25, -1.0);
          g.add(regCol);

          spawnGlbClones(g, './models/houses/f090_alpine_house_c.glb', [{ x: -4.5, y: 0, z: -1.0, rotY: 0.06 }], {
            targetHeight: 13.0,
            sinkY: 0.80,
            frostStrength: 0.02,
            envMapIntensity: 1.12,
            castShadow: false,
            colliderUrl: './models/colliders/f090_alpine_house_c_col.glb'
          });
          pushLandmarkWarmPool(-4.5, 5.5, 13.0, 0.65);

          // 側翼公會招募公告大棚（A-10 獨立 H3.5 2K 實模 ＋ 貼身 Trimesh 碰撞殼，徹底替換舊方塊灰盒！）
          spawnGlbClones(g, './models/landmarks/f090_recruitment_hall_board.glb', [{ x: 8.2, y: 0, z: 1.5, rotY: 0 }], {
            targetHeight: 5.8,
            sinkY: 0.28,
            frostStrength: 0.02,
            envMapIntensity: 1.12,
            castShadow: false,
            colliderUrl: './models/colliders/f090_recruitment_hall_board_col.glb'
          });
          pushLandmarkWarmPool(8.2, 3.0, 12.0, 0.65);
        } else {
          spawnGlbClones(g, './models/houses/f090_alpine_house_a.glb', [{ x: 0, y: 0, z: 0 }], {
            targetHeight: 11.5,
            sinkY: 0.80,
            frostStrength: 0.15,
            colliderUrl: './models/colliders/f090_alpine_house_a_col.glb'
          });
        }
      },
      {
        showBounds: slot.id !== 'keepers-vestibule' && slot.id !== 'lantern-rim-overlook',
        showLabel: true
      }
    );
  }

  // 為主要英雄地標正門自動繪製寬 3.8m 門前入館引道連接至最近道路
  function findNearestRoadPoint(px, pz) {
    let bestD = 1e9;
    let bestX = px;
    let bestZ = pz;
    for (const seg of roadSegments) {
      if (!seg.allowDoorHook) continue;
      const res = distToSegment(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
      if (res.dist < bestD) {
        bestD = res.dist;
        bestX = res.cx;
        bestZ = res.cz;
      }
    }
    return { dist: bestD, cx: bestX, cz: bestZ };
  }

  // 只在「大門正前方視角錐內」尋找接駁道路點，徹底根治小徑往屋後／側面穿牆歪拉 BUG！
  function findForwardRoadPoint(px, pz, fwdX, fwdZ, maxDist = 26.0) {
    let bestD = Infinity;
    let bestX = px;
    let bestZ = pz;
    for (const seg of roadSegments) {
      if (!seg.allowDoorHook) continue;
      const res = distToSegment(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
      if (res.dist > maxDist || res.dist >= bestD) continue;
      const vx = res.cx - px;
      const vz = res.cz - pz;
      const vLen = Math.hypot(vx, vz) || 1;
      const dot = (vx * fwdX + vz * fwdZ) / vLen;
      if (dot > 0.30 || res.dist < 3.5) {
        bestD = res.dist;
        bestX = res.cx;
        bestZ = res.cz;
      }
    }
    return { dist: bestD, cx: bestX, cz: bestZ };
  }

  // 記錄所有大門與小徑接駁點，供 3D 路緣石壆自動預留平滑出口缺口！
  const doorExitAnchors = [];

  for (const slot of HERO_LANDMARK_SLOTS) {
    if (
      slot.id === 'keepers-vestibule' ||
      slot.id === 'lantern-rim-overlook' ||
      slot.id === 'north-apothecary-gate' ||
      slot.id === 'barometric-clocktower'
    ) {
      continue;
    }
    const wx = slot.mapPos.x;
    const wz = -slot.mapPos.y;
    const rot = slot.rotY || 0;
    const fwdX = Math.sin(rot);
    const fwdZ = Math.cos(rot);
    const halfD = slot.size[2] * 0.5;
    const doorX = wx + fwdX * (halfD + 0.6);
    const doorZ = wz + fwdZ * (halfD + 0.6);
    const stepOutX = doorX + fwdX * 2.4;
    const stepOutZ = doorZ + fwdZ * 2.4;

    // 貼齊地標正門寬度鋪設方正迎賓石板門階（取代原本孤立圓餅！）
    roadPaintData.push({
      type: 'doorrect',
      x: doorX + fwdX * 1.1,
      z: doorZ + fwdZ * 1.1,
      w: Math.max(4.4, Math.min(10.5, slot.size[0] * 0.42)),
      d: 3.4,
      rotY: rot
    });
    doorExitAnchors.push([doorX, doorZ], [stepOutX, stepOutZ]);

    const near = findForwardRoadPoint(stepOutX, stepOutZ, fwdX, fwdZ, 38.0);
    if (near.dist < 38.0) {
      roadPaintData.push({
        type: 'path',
        tier: 'alley',
        width: 3.8,
        points: [[doorX, doorZ], [stepOutX, stepOutZ], [near.cx, near.cz]]
      });
      doorExitAnchors.push([near.cx, near.cz]);
    }
  }

  // =========================================================================
  // 4. 拆除早期灰盒方塊高台與懸浮天橋，釋放報時古鐘樓為開闊「鐘樓青石小廣場」！
  // =========================================================================
  const skybridges = [];

  // 為報時鐘樓 (0, 528) 鋪設專屬圓形石板小廣場，讓中央南北主街在城心豁然開朗！
  roadPaintData.push({ type: 'plaza', x: 0, z: 528, r: 22.0 });

  const plazaExclusions = [
    ...TOWN_PLAZAS.map((p) => ({ x: p.mapX, z: -p.mapY, r: p.radiusM + 3.5 })),
    { x: 0, z: 528, r: 24.0 }
  ];

  function isBridgeCorridorBlocked(px, pz, radius = 4.5) {
    for (const br of skybridges) {
      const { dist } = distToSegment(px, pz, br.ax, br.az, br.bx, br.bz);
      if (dist < 4.2 + radius) return true;
      if (Math.hypot(px - br.ax, pz - br.az) < 6.8 + radius) return true;
      if (Math.hypot(px - br.bx, pz - br.bz) < 6.8 + radius) return true;
    }
    return false;
  }

  function isInsideTownSafeEnvelope(px, pz) {
    if (getGorgeFactor(px, pz) > 0.01) return false;
    if (getGorgeFactor(px + 14, pz) > 0.02 || getGorgeFactor(px, pz + 14) > 0.02) return false;
    if (pz < 318 || pz > 740) return false;
    if (px > 176 || px < -224) return false;
    // 西門運補引橋走廊禁建保護
    if (px < -188 && pz > 555 && pz < 595) return false;
    const ellipR = Math.hypot((px + 16) / 208, (pz - 532) / 216);
    if (ellipR > 0.96) return false;
    if (Math.hypot(px, pz) > 742) return false;
    return true;
  }

  function isOverlappingAnyRoadOrPlaza(px, pz, houseRadius) {
    if (isBridgeCorridorBlocked(px, pz, houseRadius * 0.7)) return true;
    for (const pl of plazaExclusions) {
      if (Math.hypot(px - pl.x, pz - pl.z) < pl.r + houseRadius * 0.85) return true;
    }
    for (const obs of buildingObstacles) {
      if (Math.hypot(px - obs.x, pz - obs.z) < obs.r + houseRadius * 0.88) return true;
    }
    for (const seg of roadSegments) {
      const { dist } = distToSegment(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
      if (dist < seg.halfW + houseRadius + 1.0) return true;
    }
    return false;
  }

  // =========================================================================
  // 5. 全套 7 款 OBB 0.0° 精準扶正後之 Tripo PBR 民居真實尺規池（已依層主指示停用尖塔型 house_e，剩餘 7 款嚴格均勻輪播！）
  // =========================================================================
  const nativeHouseVariants = [
    {
      url: './models/houses/f090_alpine_house_a.glb',
      lodUrl: './models/houses/f090_alpine_house_a_lod.glb',
      targetHeight: 11.4,
      widthRatio: 0.772,
      depthRatio: 0.964,
      doorOffsetXFrac: 0.0,
      minScale: 0.88,
      maxScale: 1.12,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_b.glb',
      lodUrl: './models/houses/f090_alpine_house_b_lod.glb',
      targetHeight: 13.4,
      widthRatio: 0.569,
      depthRatio: 0.539,
      doorOffsetXFrac: 0.0,
      minScale: 0.88,
      maxScale: 1.14,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_c.glb',
      lodUrl: './models/houses/f090_alpine_house_c_lod.glb',
      targetHeight: 10.6,
      widthRatio: 1.160,
      depthRatio: 0.877,
      doorOffsetXFrac: -0.14,
      minScale: 0.86,
      maxScale: 1.10,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_d.glb',
      lodUrl: './models/houses/f090_alpine_house_d_lod.glb',
      targetHeight: 10.4,
      widthRatio: 1.106,
      depthRatio: 1.232,
      doorOffsetXFrac: 0.0,
      minScale: 0.86,
      maxScale: 1.08,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_f.glb',
      lodUrl: './models/houses/f090_alpine_house_f_lod.glb',
      targetHeight: 10.6,
      widthRatio: 1.190,
      depthRatio: 1.079,
      doorOffsetXFrac: 0.0,
      minScale: 0.86,
      maxScale: 1.10,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_g.glb',
      lodUrl: './models/houses/f090_alpine_house_g_lod.glb',
      targetHeight: 12.6,
      widthRatio: 0.759,
      depthRatio: 0.911,
      doorOffsetXFrac: 0.0,
      minScale: 0.88,
      maxScale: 1.12,
      frostStrength: 0.02
    },
    {
      url: './models/houses/f090_alpine_house_h.glb',
      lodUrl: './models/houses/f090_alpine_house_h_lod.glb',
      targetHeight: 15.2,
      widthRatio: 0.560,
      depthRatio: 0.425,
      doorOffsetXFrac: 0.0,
      minScale: 0.90,
      maxScale: 1.14,
      frostStrength: 0.02
    }
  ];

  // 區分「大型固定障礙（地標/高台牆）」與「民居緊密相鄰碰撞」：讓民居彼此能自然肩並肩緊密依偎，絕不留大片空地！
  const houseFootprints = [];

  function isOverlappingLandmarksOrRoads(px, pz, footRadius, roadMargin = 0.65) {
    if (isBridgeCorridorBlocked(px, pz, footRadius * 0.65)) return true;
    for (const pl of plazaExclusions) {
      if (Math.hypot(px - pl.x, pz - pl.z) < pl.r + footRadius * 0.78) return true;
    }
    for (const obs of buildingObstacles) {
      if (Math.hypot(px - obs.x, pz - obs.z) < obs.r + footRadius * 0.82) return true;
    }
    for (const seg of roadSegments) {
      const { dist } = distToSegment(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
      if (dist < seg.halfW + footRadius * 0.86 + roadMargin) return true;
    }
    return false;
  }

  function isOverlappingOtherHouses(px, pz, footRadius, tightness = 0.80) {
    for (let i = 0; i < houseFootprints.length; i++) {
      const hf = houseFootprints[i];
      if (Math.hypot(px - hf.x, pz - hf.z) < (hf.r + footRadius) * tightness) return true;
    }
    return false;
  }

  // =========================================================================
  // 5B. 已徹底拆除中央正方塊水泥高台（terracePromenades = []），還原自然連貫的歐洲山城街廓！
  // =========================================================================
  const terracePromenades = [];

  const plinthMats = [];
  const walkDeckMats = [];
  const parapetMats = [];
  const stepMats = [];
  const houseEntries = [];
  const pDummy = new THREE.Object3D();

  let hSeed = 90924;
  const hRand = () => {
    hSeed = (hSeed * 1664525 + 1013904223) >>> 0;
    return hSeed / 4294967296;
  };

  let houseVariantCursor = 0;
  function sampleHouseSpec(preferVariant = -1) {
    // 實際落位時優先以全局均衡計數器輪播，確保 7 款民居在全城均勻分佈！
    const variantIdx =
      preferVariant >= 0 ? preferVariant % nativeHouseVariants.length : houseVariantCursor++ % nativeHouseVariants.length;
    const v = nativeHouseVariants[variantIdx];
    const scale = v.minScale + hRand() * (v.maxScale - v.minScale);
    const realH = v.targetHeight * scale;
    const realW = realH * v.widthRatio;
    const realD = realH * v.depthRatio;
    const footR = Math.hypot(realW, realD) * 0.44;
    return { variantIdx, scale, realW, realH, realD, footR, doorOffsetXFrac: v.doorOffsetXFrac || 0 };
  }

  function addStoneStaircase(sx, topY, sz, dx, dz, width = 4.0) {
    const dLen = Math.hypot(dx, dz) || 1;
    const ux = dx / dLen;
    const uz = dz / dLen;
    const runLen = Math.max(8.0, Math.min(15.0, (topY - getTerrainHeight(sx + ux * 10, sz + uz * 10)) * 1.4));
    const endX = sx + ux * runLen;
    const endZ = sz + uz * runLen;
    const endGroundY = getTerrainHeight(endX, endZ);
    const dropH = Math.max(2.0, topY - endGroundY);
    const steps = Math.max(8, Math.ceil(dropH / 0.34));
    const yaw = Math.atan2(ux, uz);

    for (let i = 0; i < steps; i++) {
      const f = (i + 0.5) / steps;
      const px = sx + ux * runLen * f;
      const pz = sz + uz * runLen * f;
      const stepTopY = topY - dropH * (i / steps);
      const localGround = Math.min(endGroundY, getTerrainHeight(px, pz)) - 0.8;
      const stepColH = Math.max(0.6, stepTopY - localGround);

      pDummy.position.set(px, localGround, pz);
      pDummy.rotation.set(0, yaw, 0);
      pDummy.scale.set(width, stepColH, (runLen / steps) * 1.18);
      pDummy.updateMatrix();
      stepMats.push(pDummy.matrix.clone());
    }

    // 樓梯落地處自動在地形上畫一條短石板引道連入最近主街／小路！
    const near = findNearestRoadPoint(endX, endZ);
    if (near.dist < 28.0) {
      roadPaintData.push({
        type: 'path',
        tier: 'alley',
        width: 3.4,
        points: [[endX, endZ], [near.cx, near.cz]]
      });
    }
  }

  for (const band of terracePromenades) {
    const segLen = Math.hypot(band.x1 - band.x0, band.z1 - band.z0);
    const dirX = (band.x1 - band.x0) / (segLen || 1);
    const dirZ = (band.z1 - band.z0) / (segLen || 1);
    const bandYaw = Math.atan2(dirX, dirZ);

    const subSteps = Math.max(2, Math.ceil(segLen / 10.0));
    const totalDepth = band.houseDepth + band.walkW;
    const walkOffset = band.houseDepth * 0.5 + band.walkW * 0.5;
    const baseCenterOffset = band.walkW * 0.5;

    // 將整塊高台包圍區註冊進障礙清單，避免平地房屋穿入高台牆腳！
    for (let s = 0; s < subSteps; s++) {
      const tMid = (s + 0.5) / subSteps;
      const cx = band.x0 + dirX * segLen * tMid;
      const cz = band.z0 + dirZ * segLen * tMid;
      buildingObstacles.push({
        x: cx + band.fnX * baseCenterOffset,
        z: cz + band.fnZ * baseCenterOffset,
        r: totalDepth * 0.52
      });

      const subLen = segLen / subSteps + 0.4;
      const gY = getTerrainHeight(cx, cz);
      const topY = gY + band.raiseY;
      const plinthH = band.raiseY + 3.2;

      pDummy.position.set(cx + band.fnX * baseCenterOffset, topY - plinthH, cz + band.fnZ * baseCenterOffset);
      pDummy.rotation.set(0, bandYaw, 0);
      pDummy.scale.set(totalDepth + 1.2, plinthH, subLen);
      pDummy.updateMatrix();
      plinthMats.push(pDummy.matrix.clone());

      const wx = cx + band.fnX * walkOffset;
      const wz = cz + band.fnZ * walkOffset;
      pDummy.position.set(wx, topY - 0.15, wz);
      pDummy.rotation.set(0, bandYaw, 0);
      pDummy.scale.set(band.walkW, 0.42, subLen + 0.2);
      pDummy.updateMatrix();
      walkDeckMats.push(pDummy.matrix.clone());

      const railX = cx + band.fnX * (walkOffset + band.walkW * 0.44);
      const railZ = cz + band.fnZ * (walkOffset + band.walkW * 0.44);
      if (!isBridgeCorridorBlocked(railX, railZ, 1.5) && s > 0 && s < subSteps - 1) {
        pDummy.position.set(railX, topY + 0.2, railZ);
        pDummy.rotation.set(0, bandYaw, 0);
        pDummy.scale.set(0.55, 0.95, subLen * 0.86);
        pDummy.updateMatrix();
        parapetMats.push(pDummy.matrix.clone());
      }
    }

    const startWalkX = band.x0 + band.fnX * walkOffset;
    const startWalkZ = band.z0 + band.fnZ * walkOffset;
    const startTopY = getTerrainHeight(band.x0, band.z0) + band.raiseY + 0.22;
    addStoneStaircase(startWalkX, startTopY, startWalkZ, -dirX * 0.85 + band.fnX * 0.52, -dirZ * 0.85 + band.fnZ * 0.52, 4.0);

    const endWalkX = band.x1 + band.fnX * walkOffset;
    const endWalkZ = band.z1 + band.fnZ * walkOffset;
    const endTopY = getTerrainHeight(band.x1, band.z1) + band.raiseY + 0.22;
    addStoneStaircase(endWalkX, endTopY, endWalkZ, dirX * 0.85 + band.fnX * 0.52, dirZ * 0.85 + band.fnZ * 0.52, 4.0);

    if (segLen > 95) {
      const midX = (startWalkX + endWalkX) * 0.5;
      const midZ = (startWalkZ + endWalkZ) * 0.5;
      if (!isBridgeCorridorBlocked(midX, midZ, 5.0)) {
        const midTopY = getTerrainHeight((band.x0 + band.x1) * 0.5, (band.z0 + band.z1) * 0.5) + band.raiseY + 0.22;
        addStoneStaircase(midX, midTopY, midZ, band.fnX, band.fnZ, 3.8);
      }
    }

    // 緊密肩並肩排布＋交替混搭 B/D 款＋前後錯落進退＋自然微偏轉角（不再排排站！）
    let cursor = 2.0;
    let tIdx = 0;
    while (cursor < segLen - 4.0) {
      const spec = sampleHouseSpec((tIdx + (hRand() > 0.72 ? 1 : 0)) % nativeHouseVariants.length);
      tIdx++;
      const pushOut = (hRand() - 0.5) * 2.1; // 前後錯落進退，打破僵直牆線
      const px = band.x0 + dirX * (cursor + spec.realW * 0.5) + band.fnX * pushOut;
      const pz = band.z0 + dirZ * (cursor + spec.realW * 0.5) + band.fnZ * pushOut;
      // 緊密棟距：僅留 0.3m ~ 1.4m 歐風老街夾縫（或輕微石牆相接）
      cursor += spec.realW * 0.90 + 0.35 + hRand() * 1.15;

      if (!isInsideTownSafeEnvelope(px, pz)) continue;
      if (isBridgeCorridorBlocked(px, pz, 2.2)) continue;
      if (isOverlappingOtherHouses(px, pz, spec.footR, 0.76)) continue;

      const terraceTopY = getTerrainHeight(px, pz) + band.raiseY;
      // 端正對齊高台走廊（僅留 ±3° 極微自然手工感，徹底告別歪斜！）
      const baseYaw = Math.atan2(band.fnX, band.fnZ);
      const jitter = (hRand() - 0.5) * 0.10;
      const faceYaw = baseYaw + jitter;
      houseEntries.push({
        x: px,
        y: terraceTopY - 0.12,
        doorY: terraceTopY + 0.22,
        minCornerY: terraceTopY - 0.6,
        isTerrace: true,
        z: pz,
        w: spec.realW,
        h: spec.realH,
        d: spec.realD,
        r: spec.footR,
        rotY: faceYaw,
        variantIdx: spec.variantIdx,
        scale: spec.scale
      });
      houseFootprints.push({ x: px, z: pz, r: spec.footR });
    }
  }

  // =========================================================================
  // 6. 端正山城階梯街廓排布：「沿街整齊老街排屋 ＋ 水平院落圍合群落 ＋ 每戶四角吃地厚實石砌基礎墩」
  // =========================================================================
  const houseFoundationMats = [];

  function sampleFootprintTerrain(hx, hz, w, d, rotY, doorOffsetXFrac = 0) {
    const sinY = Math.sin(rotY);
    const cosY = Math.cos(rotY);
    const sideX = cosY;
    const sideZ = -sinY;
    const hw = w * 0.45;
    const hd = d * 0.45;
    const centerY = getTerrainHeight(hx, hz);
    // 依每款民居 Blender 實測大門偏心 (doorOffsetXFrac) 精準定位正門石階中心！
    const doorX = hx + sinY * (d * 0.5 + 0.18) + sideX * (w * doorOffsetXFrac);
    const doorZ = hz + cosY * (d * 0.5 + 0.18) + sideZ * (w * doorOffsetXFrac);
    const doorY = getTerrainHeight(doorX, doorZ);
    let minY = Math.min(centerY, doorY);
    let maxY = Math.max(centerY, doorY);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = hx + sx * hw * cosY + sz * hd * sinY;
        const cz = hz - sx * hw * sinY + sz * hd * cosY;
        const cy = getTerrainHeight(cx, cz);
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
      }
    }
    return { centerY, doorX, doorZ, doorY, minY, maxY };
  }

  function tryPlaceGroundHouse(hx, hz, faceYaw, spec, { allowTightRoad = false, connectDoorPath = true, courtTarget = null } = {}) {
    if (!isInsideTownSafeEnvelope(hx, hz)) return false;
    if (isOverlappingLandmarksOrRoads(hx, hz, spec.footR, allowTightRoad ? 0.35 : 0.7)) return false;
    if (isOverlappingOtherHouses(hx, hz, spec.footR, 0.78)) return false;

    const elev = sampleFootprintTerrain(hx, hz, spec.realW, spec.realD, faceYaw, spec.doorOffsetXFrac || 0);
    if (elev.maxY - elev.minY > 3.6) return false;

    const seatY = Math.max(elev.doorY - 0.10, elev.centerY - 0.14);

    houseEntries.push({
      x: hx,
      y: seatY,
      doorX: elev.doorX,
      doorZ: elev.doorZ,
      doorY: elev.doorY - 0.04,
      minCornerY: elev.minY,
      isTerrace: false,
      z: hz,
      w: spec.realW,
      h: spec.realH,
      d: spec.realD,
      r: spec.footR,
      rotY: faceYaw,
      variantIdx: spec.variantIdx,
      scale: spec.scale
    });
    houseFootprints.push({ x: hx, z: hz, r: spec.footR });

    const fwdX = Math.sin(faceYaw);
    const fwdZ = Math.cos(faceYaw);
    const outX = elev.doorX + fwdX * 1.9;
    const outZ = elev.doorZ + fwdZ * 1.9;

    // 貼齊大門石階正前方鋪設方正迎賓門墊（徹底取代孤立圓餅，並填補沿街屋門前純白三角空隙！）
    roadPaintData.push({
      type: 'doorrect',
      x: elev.doorX + fwdX * 0.85,
      z: elev.doorZ + fwdZ * 0.85,
      w: Math.max(2.9, spec.realW * 0.44),
      d: 2.3,
      rotY: faceYaw
    });
    doorExitAnchors.push([elev.doorX, elev.doorZ], [outX, outZ]);

    let connectedDirectly = false;
    if (courtTarget) {
      // 院落房屋：從真實大門正前方筆直連入院落中心石板庭院，絕不穿牆斜拉去外面馬路！
      roadPaintData.push({
        type: 'path',
        tier: 'doorstep',
        width: 2.2,
        points: [[elev.doorX, elev.doorZ], [outX, outZ], [courtTarget[0], courtTarget[1]]]
      });
      connectedDirectly = true;
    } else if (connectDoorPath) {
      // 沿街排屋：只接「大門正前方視角錐內」且短距直達 (< 10.5m) 的前方道路；較遠或被前排屋擋住的內排屋統一交給 6A 避障後巷尋路系統！
      const hook = findForwardRoadPoint(outX, outZ, fwdX, fwdZ, 10.5);
      if (hook.dist < 10.5) {
        roadPaintData.push({
          type: 'path',
          tier: 'doorstep',
          width: 2.2,
          points: [[elev.doorX, elev.doorZ], [outX, outZ], [hook.cx, hook.cz]]
        });
        doorExitAnchors.push([hook.cx, hook.cz]);
        connectedDirectly = true;
      }
    }
    houseEntries[houseEntries.length - 1].hasDirectRoad = connectedDirectly;
    houseEntries[houseEntries.length - 1].doorOutX = outX;
    houseEntries[houseEntries.length - 1].doorOutZ = outZ;
    return true;
  }

  // --- 階段 A：沿全部主幹道與街區支巷左右兩側「端正老街排屋」（嚴格貼齊街道切線，僅 ±3.5° 自然微差！） ---
  const streetRows = [
    ...mainStreets.map((pts) => ({ pts, halfW: 4.2 })),
    ...neighborhoodAlleys.map((pts) => ({ pts, halfW: 2.2 }))
  ];
  for (const row of streetRows) {
    for (let si = 0; si < row.pts.length - 1; si++) {
      const [ax, az] = row.pts[si];
      const [bx, bz] = row.pts[si + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 8.0) continue;
      const ux = (bx - ax) / segLen;
      const uz = (bz - az) / segLen;
      const nx = -uz;
      const nz = ux;

      for (const side of [-1, 1]) {
        let distAlong = 3.0 + hRand() * 2.4;
        let rowCount = 0;
        while (distAlong < segLen - 3.0) {
          const spec = sampleHouseSpec(-1);
          const setback = row.halfW + spec.realD * 0.5 + 0.9 + hRand() * 1.1;
          const hx = ax + ux * distAlong + nx * side * setback;
          const hz = az + uz * distAlong + nz * side * setback;
          // 嚴格面向街道（-nx*side, -nz*side），僅保留 ±1.2° 極微手工感，整齊大氣！
          const baseYaw = Math.atan2(-nx * side, -nz * side);
          const yaw = baseYaw + (hRand() - 0.5) * 0.04;

          tryPlaceGroundHouse(hx, hz, yaw, spec, { allowTightRoad: true, connectDoorPath: true });
          distAlong += spec.realW * 0.94 + 0.85 + hRand() * 1.05;
          rowCount++;
        }
      }
    }
  }

  // --- 階段 B：街廓腹地「端正方正小院落群落」（只建於真正寬敞腹地，嚴格正交不撞屋簷、絕不塞在兩排沿街屋之間！） ---
  let clusterTries = 0;
  let clustersBuilt = 0;
  while (clustersBuilt < 28 && clusterTries < 700 && houseEntries.length < 310) {
    clusterTries++;
    const cx = -206 + hRand() * 368;
    const cz = 332 + hRand() * 392;
    if (!isInsideTownSafeEnvelope(cx, cz)) continue;
    if (isOverlappingLandmarksOrRoads(cx, cz, 10.5, 1.5)) continue;
    if (isOverlappingOtherHouses(cx, cz, 12.0, 1.0)) continue;

    // 院落基準角對齊最近道路主軸（正交 0°/90°/180°/270° 秩序井然不亂歪！）
    const nearRoad = findNearestRoadPoint(cx, cz);
    const baseAngle = Math.atan2(nearRoad.cz - cz, nearRoad.cx - cx);
    const ringCount = 4;
    const courtRadius = 11.2 + hRand() * 1.8;
    let placedInCluster = 0;

    for (let k = 0; k < ringCount; k++) {
      const ang = baseAngle + (k / ringCount) * Math.PI * 2;
      const spec = sampleHouseSpec(-1);
      const hx = cx + Math.cos(ang) * courtRadius;
      const hz = cz + Math.sin(ang) * courtRadius;
      // 嚴格檢查不與現有沿街房屋撞簷（tightness 0.98）
      if (isOverlappingOtherHouses(hx, hz, spec.footR, 0.98)) continue;
      const inwardYaw = Math.atan2(cx - hx, cz - hz);
      if (tryPlaceGroundHouse(hx, hz, inwardYaw, spec, { allowTightRoad: false, connectDoorPath: false, courtTarget: [cx, cz] })) {
        placedInCluster++;
      }
    }
    if (placedInCluster >= 2) {
      clustersBuilt++;
      roadPaintData.push({ type: 'doorrect', x: cx, z: cz, w: 6.8, d: 6.8, rotY: baseAngle });
      if (nearRoad.dist < 36.0) {
        roadPaintData.push({ type: 'path', tier: 'doorstep', width: 2.6, points: [[cx, cz], [nearRoad.cx, nearRoad.cz]] });
        doorExitAnchors.push([nearRoad.cx, nearRoad.cz]);
      }
    }
  }

  // （已停用舊版「階段 C 零星縫隙隨機亂塞民居」，徹底根治圖 2 正中間硬塞撞簷與朝向奇怪的怪房子！）

  // =========================================================================
  // 6A. 全城 100% 零孤島「避障匯流後巷尋路器」（重現橙線效果：內排無路屋先匯入共同後巷，再從最適屋縫穿出連主幹道！）
  // =========================================================================
  {
    const CELL = 2.0;
    const MIN_X = -246.0;
    const MIN_Z = 296.0;
    const GW = 226;
    const GH = 230;
    const N = GW * GH;
    // grid: 0 = 空地可走, 1 = 建築實體障礙不可穿牆, 2 = 已連通道路/廣場/後巷（尋路目標！）
    const grid = new Uint8Array(N);
    const wallAdj = new Uint8Array(N); // 緊貼牆體加權，鼓勵後巷走兩屋縫隙正中央

    const toGX = (wx) => Math.floor((wx - MIN_X) / CELL);
    const toGZ = (wz) => Math.floor((wz - MIN_Z) / CELL);
    const inG = (gx, gz) => gx >= 0 && gx < GW && gz >= 0 && gz < GH;

    // 1) 光柵化所有已存在主幹道、二級巷道、廣場為目標路網 (grid = 2)
    const markRoadLine = (ax, az, bx, bz, halfW) => {
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(len / (CELL * 0.6)));
      const rCells = Math.max(1, Math.ceil(halfW / CELL));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = toGX(ax + (bx - ax) * t);
        const cz = toGZ(az + (bz - az) * t);
        for (let dz = -rCells; dz <= rCells; dz++) {
          for (let dx = -rCells; dx <= rCells; dx++) {
            const nx = cx + dx;
            const nz = cz + dz;
            if (inG(nx, nz) && dx * dx + dz * dz <= rCells * rCells + 1) {
              grid[nz * GW + nx] = 2;
            }
          }
        }
      }
    };
    for (const seg of roadSegments) markRoadLine(seg.ax, seg.az, seg.bx, seg.bz, seg.halfW);
    for (const pl of plazaExclusions) {
      const cx = toGX(pl.x);
      const cz = toGZ(pl.z);
      const rCells = Math.ceil((pl.r - 1.5) / CELL);
      for (let dz = -rCells; dz <= rCells; dz++) {
        for (let dx = -rCells; dx <= rCells; dx++) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (inG(nx, nz) && dx * dx + dz * dz <= rCells * rCells) grid[nz * GW + nx] = 2;
        }
      }
    }

    // 2) 光柵化全部核心地標與民居旋轉矩形為不可穿越障礙 (grid = 1)
    const markRectObstacle = (ox, oz, w, d, rotY, shrink = 0.90) => {
      const hw = w * 0.5 * shrink;
      const hd = d * 0.5 * shrink;
      const rad = Math.hypot(hw, hd) + CELL * 1.5;
      const x0 = Math.max(0, toGX(ox - rad));
      const x1 = Math.min(GW - 1, toGX(ox + rad));
      const z0 = Math.max(0, toGZ(oz - rad));
      const z1 = Math.min(GH - 1, toGZ(oz + rad));
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (let gz = z0; gz <= z1; gz++) {
        const wz = MIN_Z + (gz + 0.5) * CELL;
        for (let gx = x0; gx <= x1; gx++) {
          const wx = MIN_X + (gx + 0.5) * CELL;
          const dx = wx - ox;
          const dz = wz - oz;
          const lx = dx * cosR - dz * sinR;
          const lz = dx * sinR + dz * cosR;
          const idx = gz * GW + gx;
          if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
            if (grid[idx] !== 2) grid[idx] = 1;
          } else if (Math.abs(lx) <= hw + CELL * 1.1 && Math.abs(lz) <= hd + CELL * 1.1) {
            wallAdj[idx] = 1;
          }
        }
      }
    };

    for (const slot of HERO_LANDMARK_SLOTS) {
      if (slot.id === 'keepers-vestibule' || slot.id === 'lantern-rim-overlook') continue;
      markRectObstacle(slot.mapPos.x, -slot.mapPos.y, slot.size[0], slot.size[2], slot.rotY || 0, 0.92);
    }
    for (const h of houseEntries) {
      markRectObstacle(h.x, h.z, h.w, h.d, h.rotY, 0.88);
    }

    // 3) 收集所有尚未連通道路的內排房屋（按離主路距離由近到遠排序，先打通主後巷、更深處的屋子自動匯流！）
    const isolatedHouses = houseEntries
      .filter((h) => !h.isTerrace && !h.hasDirectRoad)
      .map((h) => ({
        h,
        roadDist: findNearestRoadPoint(h.doorOutX ?? h.x, h.doorOutZ ?? h.z).dist
      }))
      .sort((a, b) => a.roadDist - b.roadDist);

    // 輕量陣列重用緩衝區（51k 格尋路零 GC 壓力！）
    const gScore = new Float32Array(N);
    const parentIdx = new Int32Array(N);
    const visitedStamp = new Uint16Array(N);
    let curStamp = 0;

    // 極簡二元最小堆（Min-Heap）
    const heapNode = new Int32Array(N);
    const heapCost = new Float32Array(N);
    const dirs = [
      [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    const findAlleyPath = (startWX, startWZ) => {
      let sx = toGX(startWX);
      let sz = toGZ(startWZ);
      if (!inG(sx, sz)) return null;
      // 若門口外點剛好擦到建築邊緣，向四周 2 格找最近可走格
      if (grid[sz * GW + sx] === 1) {
        let found = false;
        for (let r = 1; r <= 2 && !found; r++) {
          for (let dz = -r; dz <= r && !found; dz++) {
            for (let dx = -r; dx <= r && !found; dx++) {
              const nx = sx + dx;
              const nz = sz + dz;
              if (inG(nx, nz) && grid[nz * GW + nx] !== 1) {
                sx = nx;
                sz = nz;
                found = true;
              }
            }
          }
        }
        if (!found) return null;
      }
      if (grid[sz * GW + sx] === 2) return null; // 已經緊貼路網

      curStamp++;
      let hSize = 0;
      const pushHeap = (node, cost) => {
        let i = hSize++;
        heapNode[i] = node;
        heapCost[i] = cost;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heapCost[p] <= heapCost[i]) break;
          const tn = heapNode[p]; const tc = heapCost[p];
          heapNode[p] = heapNode[i]; heapCost[p] = heapCost[i];
          heapNode[i] = tn; heapCost[i] = tc;
          i = p;
        }
      };
      const popHeap = () => {
        const top = heapNode[0];
        hSize--;
        if (hSize > 0) {
          heapNode[0] = heapNode[hSize];
          heapCost[0] = heapCost[hSize];
          let i = 0;
          while (true) {
            const l = i * 2 + 1;
            const r = l + 1;
            let sm = i;
            if (l < hSize && heapCost[l] < heapCost[sm]) sm = l;
            if (r < hSize && heapCost[r] < heapCost[sm]) sm = r;
            if (sm === i) break;
            const tn = heapNode[i]; const tc = heapCost[i];
            heapNode[i] = heapNode[sm]; heapCost[i] = heapCost[sm];
            heapNode[sm] = tn; heapCost[sm] = tc;
            i = sm;
          }
        }
        return top;
      };

      const sIdx = sz * GW + sx;
      visitedStamp[sIdx] = curStamp;
      gScore[sIdx] = 0;
      parentIdx[sIdx] = -1;
      pushHeap(sIdx, 0);

      let goalIdx = -1;
      let expansions = 0;
      while (hSize > 0 && expansions < 3200) {
        const u = popHeap();
        expansions++;
        if (grid[u] === 2) {
          goalIdx = u;
          break;
        }
        const ux = u % GW;
        const uz = (u / GW) | 0;
        const ug = gScore[u];
        if (ug > 42.0) continue; // 最多尋路 84m

        for (let di = 0; di < 4; di++) {
          const [dx, dz, stepC] = dirs[di];
          const nx = ux + dx;
          const nz = uz + dz;
          if (!inG(nx, nz)) continue;
          const v = nz * GW + nx;
          if (grid[v] === 1) continue;
          const ng = ug + stepC + (wallAdj[v] ? 0.55 : 0.0);
          if (visitedStamp[v] !== curStamp || ng < gScore[v]) {
            visitedStamp[v] = curStamp;
            gScore[v] = ng;
            parentIdx[v] = u;
            pushHeap(v, ng);
          }
        }
      }
      if (goalIdx < 0) return null;

      // 改為僅 4 正交方向尋路（徹底杜絕 45° 斜線扭曲蛇形小巷！）＋ Line-of-Sight 直線拉直！
      const rawCells = [];
      let cur = goalIdx;
      while (cur >= 0) {
        const gx = cur % GW;
        const gz = (cur / GW) | 0;
        if (grid[cur] === 0) grid[cur] = 2;
        rawCells.push([gx, gz]);
        cur = parentIdx[cur];
      }
      rawCells.reverse();

      // Line-of-Sight String Pulling：兩點之間無建築障礙格就直接拉成平直大氣的石板小巷！
      const hasClearLine = (a, b) => {
        const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2;
        if (steps <= 1) return true;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const gx = Math.round(a[0] + (b[0] - a[0]) * t);
          const gz = Math.round(a[1] + (b[1] - a[1]) * t);
          if (!inG(gx, gz) || grid[gz * GW + gx] === 1) return false;
        }
        return true;
      };

      const pulled = [rawCells[0]];
      let anchorIdx = 0;
      while (anchorIdx < rawCells.length - 1) {
        let farthest = anchorIdx + 1;
        for (let test = rawCells.length - 1; test > anchorIdx + 1; test--) {
          if (hasClearLine(rawCells[anchorIdx], rawCells[test])) {
            farthest = test;
            break;
          }
        }
        pulled.push(rawCells[farthest]);
        anchorIdx = farthest;
      }

      return pulled.map(([gx, gz]) => [MIN_X + (gx + 0.5) * CELL, MIN_Z + (gz + 0.5) * CELL]);
    };

    for (const item of isolatedHouses) {
      const h = item.h;
      const startX = h.doorOutX ?? h.x;
      const startZ = h.doorOutZ ?? h.z;
      const alleyPts = findAlleyPath(startX, startZ);
      if (!alleyPts || alleyPts.length < 2) continue;

      const fullPts = [[h.doorX ?? h.x, h.doorZ ?? h.z], ...alleyPts];
      roadPaintData.push({
        type: 'path',
        tier: 'doorstep',
        width: 2.35,
        points: fullPts
      });
      // 同步註冊進道路線段與石壆出口清單，確保新後巷上不會長出松樹、且主路 3D 石壆自動留出巷口！
      registerPathSegments(fullPts, 1.35, false);
      const exitPt = fullPts[fullPts.length - 1];
      doorExitAnchors.push([exitPt[0], exitPt[1]]);
    }
  }

  // =========================================================================
  // 6B. 已移除馬路中間突兀假樓梯與生硬白條路緣石，純粹呈現 4.1 px/m 高清青石板 PBR 大道與自然緩坡！
  // =========================================================================
  const curbMats = [];
  const roadStepMats = [];

  function addInstancedBatch(matrices, material, castShadow = true) {
    if (matrices.length === 0) return null;
    const inst = new THREE.InstancedMesh(unitBoxGeo, material, matrices.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    root.add(inst);
    slotRegistry.registerCollider(inst);
    return inst;
  }

  addInstancedBatch(plinthMats, mats.stone, true);
  addInstancedBatch(walkDeckMats, mats.traversal, false);
  addInstancedBatch(parapetMats, mats.monument, false);
  addInstancedBatch(curbMats, mats.monument, false);
  addInstancedBatch(roadStepMats, mats.traversal, false);

  // =========================================================================
  // 7. 中央主街低谷上方 4 座真圓拱天橋（改用精緻暗鐵矮燈柱＋溫潤小燈芯，移除懸空刺眼大黃球！）
  // =========================================================================
  const bridgePostGeo = new THREE.CylinderGeometry(0.08, 0.11, 1.05, 6);
  const bridgeLanternGeo = new THREE.OctahedronGeometry(0.18, 0);
  for (const br of skybridges) {
    const { ax, az, bx, bz, deckOffsetY } = br;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const span = Math.hypot(bx - ax, bz - az);
    const groundA = getTerrainHeight(ax, az);
    const groundB = getTerrainHeight(bx, bz);
    const targetTopY = Math.max(groundA, groundB) + deckOffsetY + 0.25;
    const archSpringY = targetTopY - Math.min(4.8, deckOffsetY * 0.55);
    const deckH = targetTopY - archSpringY;
    const yaw = -Math.atan2(bz - az, bx - ax);

    const bGroup = new THREE.Group();
    bGroup.position.set(mx, archSpringY, mz);
    bGroup.rotation.y = yaw;

    const archGeo = createArchedBridgeGeometry(span, deckH, Math.min(span * 0.34, deckH * 0.85), 3.6);
    bGroup.add(slotRegistry.makeBlockMesh(archGeo, mats.stone));

    const walkStripGeo = new THREE.BoxGeometry(span + 1.2, 0.28, 3.4);
    walkStripGeo.translate(0, deckH + 0.05, 0);
    bGroup.add(slotRegistry.makeBlockMesh(walkStripGeo, mats.traversal));

    for (const side of [-1, 1]) {
      const endX = side * (span * 0.46);
      const endGround = side < 0 ? groundA : groundB;
      const pierH = Math.max(2.0, archSpringY - endGround + 1.5);
      const pierGeo = new THREE.BoxGeometry(3.8, pierH, 4.0);
      pierGeo.translate(endX, -pierH * 0.5 + 0.2, 0);
      bGroup.add(slotRegistry.makeBlockMesh(pierGeo, mats.stone));
    }

    for (let li = -2; li <= 2; li += 2) {
      for (const railSide of [-1.52, 1.52]) {
        const lx = li * (span * 0.19);
        const post = new THREE.Mesh(bridgePostGeo, mats.coldSteel);
        post.position.set(lx, deckH + 0.65, railSide);
        bGroup.add(post);
        const lamp = new THREE.Mesh(bridgeLanternGeo, mats.warmEmissive);
        lamp.position.set(lx, deckH + 1.22, railSide);
        bGroup.add(lamp);
      }
    }
    root.add(bGroup);
  }

  addInstancedBatch(stepMats, mats.traversal, false);

  // =========================================================================
  // 8. 全城民居 3A 零畫質犧牲管線：近景 (<60m) 100% 滿血 2K 無裂縫原模 ＋ 遠景 12K LOD ＋ 100% 貼身 Trimesh 碰撞殼 ＋ 極簡軟陰影代理！
  // =========================================================================
  const hCount = houseEntries.length;
  // 極簡軟陰影投射器（不再註冊錯位方盒碰撞，物理碰撞 100% 交由 5 款貼身純幾何 *_col.glb 精準 Trimesh 接手，徹底根治民居踩空氣與牆位錯！）
  const houseColliderInst = new THREE.InstancedMesh(unitBoxGeo, shadowProxyMat, hCount);
  houseColliderInst.castShadow = true;
  houseColliderInst.receiveShadow = false;
  // 民居內縮 62% 中心實心防鑽核心（僅 ~2,280 tris，絕不觸及外牆與門前石階，與外層貼身 900-face *_col.glb 組成雙保險，永絕穿進屋內！）
  const houseInnerCoreInst = new THREE.InstancedMesh(unitBoxGeo, shadowProxyMat, hCount);
  houseInnerCoreInst.visible = false;

  const houseBuckets = nativeHouseVariants.map(() => []);

  for (let i = 0; i < hCount; i++) {
    const h = houseEntries[i];
    const sinY = Math.sin(h.rotY);
    const cosY = Math.cos(h.rotY);
    pDummy.position.set(h.x, h.y - 0.18, h.z);
    pDummy.rotation.set(0, h.rotY, 0);
    pDummy.scale.set(h.w * 0.78, h.h * 0.78, h.d * 0.78);
    pDummy.updateMatrix();
    houseColliderInst.setMatrixAt(i, pDummy.matrix);

    pDummy.position.set(h.x, h.y - 0.4, h.z);
    pDummy.rotation.set(0, h.rotY, 0);
    pDummy.scale.set(h.w * 0.62, h.h * 0.74, h.d * 0.62);
    pDummy.updateMatrix();
    houseInnerCoreInst.setMatrixAt(i, pDummy.matrix);

    // 僅在確實有坡地縫隙時，於屋牆內側深處（嚴格 0.64× 寬深且低於門口 0.55m，絕不冒出石階側邊！）補暗石基座擋縫
    if (!h.isTerrace) {
      const drop = h.y - (h.minCornerY ?? h.y);
      if (drop > 0.45) {
        const fBottom = (h.minCornerY ?? h.y) - 1.2;
        const fTop = h.y - 0.58;
        const fHeight = Math.max(0.5, fTop - fBottom);
        pDummy.position.set(h.x, fBottom, h.z);
        pDummy.rotation.order = 'XYZ';
        pDummy.rotation.set(0, h.rotY, 0);
        pDummy.scale.set(h.w * 0.64, fHeight, h.d * 0.64);
        pDummy.updateMatrix();
        houseFoundationMats.push(pDummy.matrix.clone());
      }
    }

    roadPaintData.push({
      type: 'building_ao',
      x: h.x,
      z: h.z,
      w: h.w * 0.96,
      d: h.d * 0.96,
      rotY: h.rotY
    });
    // 每棟民居暖門窗朝向街道灑出柔和暖琥珀地面光暈（0 Draw Call 進 Lightmap G 通道！）
    roadPaintData.push({
      type: 'warm_lamp',
      x: h.x + sinY * (h.d * 0.52),
      z: h.z + cosY * (h.d * 0.52),
      r: 8.8,
      intensity: 0.44
    });
    houseBuckets[h.variantIdx].push({
      x: h.x,
      y: h.y,
      z: h.z,
      rotY: h.rotY,
      scale: h.scale
    });
  }
  houseColliderInst.instanceMatrix.needsUpdate = true;
  houseColliderInst.computeBoundingSphere();
  houseColliderInst.matrixAutoUpdate = false;
  houseColliderInst.updateMatrix();
  root.add(houseColliderInst);

  houseInnerCoreInst.instanceMatrix.needsUpdate = true;
  houseInnerCoreInst.computeBoundingSphere();
  houseInnerCoreInst.matrixAutoUpdate = false;
  houseInnerCoreInst.updateMatrix();
  root.add(houseInnerCoreInst);
  slotRegistry.registerCollider(houseInnerCoreInst);

  addInstancedBatch(houseFoundationMats, mats.traversal, false);

  for (let vi = 0; vi < nativeHouseVariants.length; vi++) {
    const v = nativeHouseVariants[vi];
    const colUrl = v.url.replace('./models/houses/', './models/colliders/').replace('.glb', '_col.glb');
    console.log(`[F090] house variant ${v.url.split('/').pop()} count=${houseBuckets[vi].length}`);
    const lodHandle = spawnGlbLodInstanced(root, v.url, v.lodUrl, houseBuckets[vi], {
      targetHeight: v.targetHeight,
      sinkY: 0.62,
      frostStrength: v.frostStrength,
      envMapIntensity: 1.12,
      lodDistance: 68.0,
      castShadow: false,
      receiveShadow: true,
      colliderUrl: colUrl
    });
    townLodUpdaters.push(lodHandle);
  }

  // =========================================================================
  // 9. 1:1 照《守燈廊核心廣場與主街 3A 佈局定稿參考圖》向心組團化編排（徹底告別散亂擺設與過多防撞柱！）
  // =========================================================================
  const extraLifeGlowAnchors = [];
  const steamVentAnchors = [];

  // 城內通用避障檢驗器（確保所有路燈、植被與生活道具不穿建築、不擋主路中心、不落入峽谷）
  const isClearOfBuildings = (px, pz, pad = 2.0) => {
    if (getGorgeFactor(px, pz) > 0.015) return false;
    for (let i = 0; i < buildingObstacles.length; i++) {
      const ob = buildingObstacles[i];
      if (Math.hypot(px - ob.x, pz - ob.z) < ob.r + pad) return false;
    }
    for (let i = 0; i < houseEntries.length; i++) {
      const h = houseEntries[i];
      if (Math.hypot(px - h.x, pz - h.z) < Math.max(h.w, h.d) * 0.58 + pad) return false;
    }
    return true;
  };
  const minDistToAnyRoad = (px, pz) => {
    let best = 1e9;
    for (let i = 0; i < roadSegments.length; i++) {
      const seg = roadSegments[i];
      const d = segmentDistToPoint(seg.ax, seg.az, seg.bx, seg.bz, px, pz) - seg.halfW;
      if (d < best) best = d;
    }
    return best;
  };

  // --- 各類生活道具統一收集桶（先按「參考圖向心組團」注入，再合批渲染！） ---
  const fountainSpots = [];
  const brazierPlacements = [];
  const streetLampSpots = [];
  const planterSpots = [];
  const woodBenchSpots = [];
  const outdoorTableSpots = [];
  const stoveSpots = [];
  const marketStallSpots = [];
  const barrelSpots = [];
  const crateSpots = [];
  const sledSpots = [];

  const pushProp = (arr, x, z, rotY, extra = null) => {
    const y = getTerrainHeight(x, z);
    arr.push(extra ? { x, y, z, rotY, ...extra } : { x, y, z, rotY });
  };

  /**
   * 1:1 參照概念定稿圖：打造向心對稱核心廣場組團
   * - 中心：覆霜雕花石噴泉
   * - 內環 4 方位對稱：石砌花槽（外）＋背靠長椅（面向噴泉）＋4 座哥德暖火盆＋4 盞對稱鍛鐵街燈
   * - 左弧市集帶：成排藍白條紋防雪攤棚＋緊密堆疊木箱酒桶簇＋拉貨雪橇車
   * - 右弧茶座帶：整齊對齊木桌＋雙側長凳＋暖桶爐＋酒桶
   */
  // 已徹底拔除暖黃褐舊 f090_plaza_hero_kit.glb！改由全新冷灰奶油雪弧形花壇（C-07/C-08）圍繞中央 G-01 噴泉！
  const plazaCurvedPlanterA = [];
  const plazaCurvedPlanterB = [];

  function addReferenceMatchedPlaza(
    cx,
    cz,
    { ringR = 8.4, withFountain = true, withHeroKit = false, kitScale = 1.0, marketArc = null, cafeArc = null, lampCount = 4 } = {}
  ) {
    if (withFountain) {
      const fy = getTerrainHeight(cx, cz);
      fountainSpots.push({ x: cx, y: fy, z: cz, rotY: 0.0, scale: withHeroKit ? Math.max(1.12, kitScale * 1.15) : 1.0 });
    }
    // 4 方位嚴格對稱休憩組團（45°, 135°, 225°, 315°）
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI * 0.5 + Math.PI * 0.25;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const faceCenterYaw = Math.atan2(-cosA, -sinA);

      if (withHeroKit) {
        const arcR = 8.85 * kitScale;
        const ax = cx + cosA * arcR;
        const az = cz + sinA * arcR;
        const spot = { x: ax, y: getTerrainHeight(ax, az), z: az, rotY: faceCenterYaw, scale: kitScale * 0.68 };
        if (i % 2 === 0) plazaCurvedPlanterA.push(spot);
        else plazaCurvedPlanterB.push(spot);
      } else {
        const px = cx + cosA * (ringR + 1.05);
        const pz = cz + sinA * (ringR + 1.05);
        pushProp(planterSpots, px, pz, faceCenterYaw);
      }

      // 內側背貼弧形切石花壇、面向噴泉的漆木長椅
      const benchR = withHeroKit ? 7.35 * kitScale : ringR - 0.15;
      const bx = cx + cosA * benchR;
      const bz = cz + sinA * benchR;
      pushProp(woodBenchSpots, bx, bz, faceCenterYaw);

      // 緊貼內環四角對稱 4 座哥德暖火盆 + 4 盞對稱鍛鐵街燈（精準卡在弧形花壇兩端石墩外側！）
      const fireR = withHeroKit ? 6.55 * kitScale : ringR - 1.45;
      const fireAng = ang + 0.36;
      const fx = cx + Math.cos(fireAng) * fireR;
      const fz = cz + Math.sin(fireAng) * fireR;
      const fy = getTerrainHeight(fx, fz);
      brazierPlacements.push({ x: fx, y: fy, z: fz, rotY: fireAng });
      if (brazierPlacements.length <= 6) {
        dynamicLightAnchors.push({ x: fx, y: fy + 1.85, z: fz, color: 0xff9a3c, intensity: 6.0, distance: 18.0, decay: 1.45 });
      }

      if (i < lampCount) {
        const lampR = withHeroKit ? 9.85 * kitScale : ringR + 1.25;
        const lampAng = ang - 0.38;
        const lx = cx + Math.cos(lampAng) * lampR;
        const lz = cz + Math.sin(lampAng) * lampR;
        const ly = getTerrainHeight(lx, lz);
        streetLampSpots.push({ x: lx, y: ly, z: lz, rotY: Math.atan2(-Math.cos(lampAng), -Math.sin(lampAng)) });
        extraLifeGlowAnchors.push([lx, ly + 3.4, lz, 15.5, 0xff7018]);
      }
    }

    // 左弧商業市集帶：成排緊密對齊藍白防雪攤棚＋成簇木箱酒桶＋雪橇車（絕不零散！）
    if (marketArc) {
      const { radius, startAng, stepAng, count } = marketArc;
      for (let mi = 0; mi < count; mi++) {
        const a = startAng + mi * stepAng;
        const sx = cx + Math.cos(a) * radius;
        const sz = cz + Math.sin(a) * radius;
        if (!isClearOfBuildings(sx, sz, 1.4)) continue;
        const faceIn = Math.atan2(-Math.cos(a), -Math.sin(a));
        const sy = getTerrainHeight(sx, sz);
        marketStallSpots.push({ x: sx, y: sy, z: sz, rotY: faceIn });
        extraLifeGlowAnchors.push([sx, sy + 2.2, sz, 11.0, 0xffb456]);
        // 緊貼每個攤棚側後方堆疊一簇木箱與橡木酒桶
        const tx = -Math.sin(a);
        const tz = Math.cos(a);
        pushProp(crateSpots, sx + tx * 2.2, sz + tz * 2.2, faceIn + 0.15, { scale: 0.96 });
        pushProp(barrelSpots, sx + tx * 2.5 - Math.cos(a) * 0.9, sz + tz * 2.5 - Math.sin(a) * 0.9, faceIn);
        if (mi === 0) {
          pushProp(sledSpots, sx - tx * 3.1, sz - tz * 3.1, faceIn + 0.35);
        }
      }
    }

    // 右弧露天茶座帶：整齊對齊 3–4 組「一體式歐式厚橡木餐桌＋前後對坐雙長凳＋燭火酒杯」＋鍛鐵暖爐＋橡木酒桶！
    if (cafeArc) {
      const { radius, startAng, stepAng, count } = cafeArc;
      for (let ci = 0; ci < count; ci++) {
        const a = startAng + ci * stepAng;
        const tx = cx + Math.cos(a) * radius;
        const tz = cz + Math.sin(a) * radius;
        if (!isClearOfBuildings(tx, tz, 1.2)) continue;
        const faceIn = Math.atan2(-Math.cos(a), -Math.sin(a));
        const ty = getTerrainHeight(tx, tz);
        pushProp(outdoorTableSpots, tx, tz, faceIn);
        extraLifeGlowAnchors.push([tx, ty + 1.05, tz, 6.2, 0xffb24c]);
        const sideX = Math.cos(faceIn);
        const sideZ = -Math.sin(faceIn);
        if (ci === 0 || ci === count - 1) {
          pushProp(brazierPlacements, tx + Math.cos(a) * 2.2, tz + Math.sin(a) * 2.2, faceIn);
          pushProp(barrelSpots, tx + Math.cos(a) * 2.4 + sideX * 1.0, tz + Math.sin(a) * 2.4 + sideZ * 1.0, faceIn);
        }
      }
    }
  }

  // (1) 星火暖燈核心廣場 (56, 632, R=22) — 掛載 1:1 Blender 5.3 精雕《核心廣場一體切石套件》！
  addReferenceMatchedPlaza(56, 632, {
    ringR: 7.4,
    withFountain: true,
    withHeroKit: true,
    kitScale: 1.0,
    marketArc: { radius: 15.8, startAng: 2.35, stepAng: 0.42, count: 3 },
    cafeArc:   { radius: 15.6, startAng: -0.55, stepAng: 0.48, count: 3 },
    lampCount: 4
  });

  // (2) 西門物資自由市集大廣場 (-192, 582, R=45) — 內環保留噴泉/弧壇/長椅/火盆，市集攤棚與雙頭燈統一交由 9B-EXT 外環 R=37.8m 排布（零重疊！）
  addReferenceMatchedPlaza(-192, 582, {
    ringR: 9.6,
    withFountain: true,
    withHeroKit: true,
    kitScale: 1.38,
    marketArc: null,
    cafeArc: null,
    lampCount: 0
  });

  // 掛載全新 H3.5 冷灰奶油雪雕刻弧形花壇（C-07/C-08 交替，徹底取代暖黃褐舊 plaza_hero_kit！）
  if (plazaCurvedPlanterA.length > 0) {
    spawnGlbInstanced(root, './models/props/f090_curved_planter_a.glb', plazaCurvedPlanterA, {
      targetHeight: null, preserveOriginY: true, sinkY: 0.06, frostStrength: 0.0, cullDistance: 165, castShadow: false, collide: true,
      colliderUrl: './models/colliders/f090_curved_planter_a_col.glb'
    });
  }
  if (plazaCurvedPlanterB.length > 0) {
    spawnGlbInstanced(root, './models/props/f090_curved_planter_b.glb', plazaCurvedPlanterB, {
      targetHeight: null, preserveOriginY: true, sinkY: 0.06, frostStrength: 0.0, cullDistance: 165, castShadow: false, collide: true,
      colliderUrl: './models/colliders/f090_curved_planter_b_col.glb'
    });
  }

  // (3) 轉移門星環大廣場 (0, 686, R=42) — 1:1 概念定稿藍圖（5 段弧形切石花壇＋6 高街燈＋前 2 火盆＋外環 5 大設施組團，絕不擋 6 條路！）
  {
    const tcx = 0;
    const tcz = 686;
    const tcy = getTerrainHeight(tcx, tcz);
    // 哥德轉移門柱基四面暖燈與拱頂淡冰藍符文微光
    extraLifeGlowAnchors.push([tcx - 6.08, tcy + 2.4, tcz + 0.8, 10.5, 0xffb452]);
    extraLifeGlowAnchors.push([tcx + 6.08, tcy + 2.4, tcz + 0.8, 10.5, 0xffb452]);
    extraLifeGlowAnchors.push([tcx, tcy + 11.4, tcz, 16.0, 0x66ccff]);

    // 5 段弧形切石花壇矮牆（與星火廣場 100% 同款石工，嚴格避開 6 條主道路出口！）
    const curvedPlanterArcSpots = [];
    const tpArcConfigs = [
      { ang: -2.44, withBench: true },   // 西北弧
      { ang: -0.70, withBench: true },   // 東北弧
      { ang:  2.44, withBench: true },   // 西南弧
      { ang:  0.70, withBench: true },   // 東南弧
      { ang:  1.45, withBench: false }   // 正南微偏東低矮覆雪收口花壇
    ];
    for (const cfg of tpArcConfigs) {
      const ca = Math.cos(cfg.ang);
      const sa = Math.sin(cfg.ang);
      const faceCenter = Math.atan2(-ca, -sa);
      const px = tcx + ca * 22.0;
      const pz = tcz + sa * 22.0;
      curvedPlanterArcSpots.push({ x: px, y: getTerrainHeight(px, pz), z: pz, rotY: faceCenter, scale: 1.0 });
      if (cfg.withBench) {
        const bx = tcx + ca * 20.1;
        const bz = tcz + sa * 20.1;
        pushProp(woodBenchSpots, bx, bz, faceCenter);
      }
    }
    spawnGlbInstanced(root, './models/props/f090_curved_planter_a.glb', curvedPlanterArcSpots, {
      targetHeight: null,
      preserveOriginY: true,
      sinkY: 0.06,
      frostStrength: 0.04,
      cullDistance: 240,
      castShadow: false,
      collide: true,
      colliderUrl: './models/colliders/f090_curved_planter_a_col.glb'
    });

    // 6 盞對稱鍛鐵高街燈（沿中環 R=21.6m，卡在花壇端墩與道路口兩側！）
    for (const la of [-1.92, -1.22, -2.92, -0.22, 2.04, 1.08]) {
      const lx = tcx + Math.cos(la) * 21.6;
      const lz = tcz + Math.sin(la) * 21.6;
      streetLampSpots.push({ x: lx, y: getTerrainHeight(lx, lz), z: lz, rotY: Math.atan2(-Math.cos(la), -Math.sin(la)) });
    }

    // 正前對稱 2 座哥德暖火盆（概念圖主壇南階前最醒目的雙暖火盆！）
    for (const fa of [2.04, 1.56]) {
      const fx = tcx + Math.cos(fa) * 16.5;
      const fz = tcz + Math.sin(fa) * 16.5;
      const fy = getTerrainHeight(fx, fz);
      brazierPlacements.push({ x: fx, y: fy, z: fz, rotY: fa });
      dynamicLightAnchors.push({ x: fx, y: fy + 1.85, z: fz, color: 0xff9a3c, intensity: 6.2, distance: 20.0, decay: 1.4 });
    }

    // 外環設施 1：正南主御道入口對稱雕花方石大門柱（旁配藍金紋章旗幟！）
    const gatePillarSpots = [
      { x: -9.0, y: getTerrainHeight(-9.0, 725.5), z: 725.5, rotY: 0.0 },
      { x:  9.0, y: getTerrainHeight( 9.0, 725.5), z: 725.5, rotY: 0.0 }
    ];
    spawnGlbInstanced(root, './models/props/f090_wall_pillar_lamp.glb', gatePillarSpots, {
      targetHeight: 4.20,
      sinkY: 0.08,
      frostStrength: 0.0,
      cullDistance: 260,
      castShadow: false,
      collide: true
    });
    // 西南入口內側：酒桶與木立架收邊
    pushProp(barrelSpots, -17.2, 719.2, 0.4);
    pushProp(crateSpots, -18.4, 718.6, 0.2, { scale: 0.92 });

    // 外環設施 2：正東偏北高海拔古青銅渾天星象儀觀測台＋行旅補給木箱簇
    const astroSpots = [
      { x: 34.8, y: getTerrainHeight(34.8, 677.5), z: 677.5, rotY: -1.1 }
    ];
    spawnGlbInstanced(root, './models/props/f090_armillary_monument.glb', astroSpots, {
      targetHeight: 3.85,
      sinkY: 0.04,
      frostStrength: 0.0,
      cullDistance: 240,
      castShadow: false,
      collide: true,
      colliderUrl: './models/colliders/f090_armillary_monument_col.glb'
    });
    pushProp(crateSpots, 36.4, 681.2, 0.35, { scale: 0.96 });
    pushProp(crateSpots, 37.6, 680.1, -0.2, { scale: 0.88 });
    pushProp(crateSpots, 36.9, 682.5, 0.85, { scale: 0.82 });
    streetLampSpots.push({ x: 35.8, y: getTerrainHeight(35.8, 673.8), z: 673.8, rotY: -1.5 });

    // 外環設施 3：東南覆雪實木迎賓驛亭＋橡木酒桶＋U 形暖爐候車休憩角！
    const kioskSpots = [
      { x: 36.2, y: getTerrainHeight(36.2, 694.2), z: 694.2, rotY: Math.atan2(-36.2, 686 - 694.2) }
    ];
    spawnGlbInstanced(root, './models/props/f090_notice_board_a.glb', kioskSpots, {
      targetHeight: 2.90,
      sinkY: 0.06,
      frostStrength: 0.0,
      cullDistance: 220,
      castShadow: false,
      collide: true
    });
    extraLifeGlowAnchors.push([35.2, getTerrainHeight(35.2, 694.2) + 2.1, 694.2, 10.5, 0xffb858]);
    pushProp(barrelSpots, 35.8, 690.8, 0.2);
    pushProp(barrelSpots, 36.6, 697.6, 0.8);
    pushProp(barrelSpots, 35.4, 698.1, -0.3);

    // 東南暖爐休憩角（1 座發光方形大火盆＋3 張 U 形圍繞長椅，1:1 還原概念圖右下溫暖休息區！）
    const hfx = 30.8;
    const hfz = 703.2;
    pushProp(brazierPlacements, hfx, hfz, Math.atan2(-hfx, 686 - hfz));
    pushProp(woodBenchSpots, hfx - 2.4, hfz - 1.5, Math.atan2(2.4, 1.5));
    pushProp(woodBenchSpots, hfx - 2.3, hfz + 1.8, Math.atan2(2.3, -1.8));
    pushProp(woodBenchSpots, hfx + 1.9, hfz + 2.2, Math.atan2(-1.9, -2.2));

    // 外環設施 4：西北外緣小驛站貨角（對應概念圖左上小木箱與路燈）
    pushProp(crateSpots, -28.8, 659.8, 0.65, { scale: 0.94 });
    pushProp(crateSpots, -27.5, 659.1, 0.25, { scale: 0.85 });
    pushProp(barrelSpots, -30.0, 660.6, 0.4);
    streetLampSpots.push({ x: -31.8, y: getTerrainHeight(-31.8, 661.5), z: 661.5, rotY: 0.9 });
  }

  // (4) 北門誓師大廣場 (0, 355, R=50) — 改由下方 9B-EXT 依層主 5 張 Grok 定稿圖 1:1 精準鋪設（中央三層雕石噴泉＋紅綠條紋攤棚＋篷車＋雙頭路燈＋雙迎賓火盆！）

  // 掛載 H3.5 火盆（E-05 方形石座 / E-06 三腳炭火盆輪播，淘汰 floor-001 舊檔！）
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_brazier_square.glb', brazierPlacements.filter((_, i) => i % 2 === 0), {
    targetHeight: 1.85, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_brazier_tripod.glb', brazierPlacements.filter((_, i) => i % 2 === 1), {
    targetHeight: 1.70, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });
  for (const bp of brazierPlacements) {
    roadPaintData.push({ type: 'warm_lamp', x: bp.x, z: bp.z, r: 12.0, intensity: 0.92 });
    dynamicLightAnchors.push({ x: bp.x, y: bp.y + 2.0, z: bp.z, color: 0xff8c2c, intensity: 16.5, distance: 26.0, decay: 1.40, priorityBoost: 45 });
  }

  // (B) 4 輛歐式條紋帆布市集攤車（將西門廣場兩側孤立推車全數收進市集團旁，遵循成團不成散！）
  const marketCartSpots = [
    [-168.5, 558.5, 0.78], [-212.5, 557.5, 0.72], [68, 672, -0.55], [-162, 504, 0.35]
  ].map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  // (B) 4 輛 H3.5 運貨推車（D-07 麻袋 / D-08 木箱輪播，淘汰 floor-001 舊檔！）
  spawnGlbInstanced(root, './models/props/f090_cart_sacks.glb', marketCartSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 1.65, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_cart_crates.glb', marketCartSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 1.65, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });

  // (C) 3 座鐵匠武器鍛造與磨刀攤（GPU InstancedMesh 合批＋真實碰撞，避開北門廣場內部！）
  const smithSpots = [
    [146, 554, -1.57], [-22, 536, 1.15], [62, 398, -2.35]
  ].map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  // (C) 3 座 H3.5 鍛鐵設施（D-11 打鐵爐台 / D-12 鋼鐵砧架，淘汰 floor-001 舊檔！）
  spawnGlbInstanced(root, './models/props/f090_forge_hearth.glb', smithSpots.filter((_, i) => i < 2), {
    targetHeight: 3.40, sinkY: 0.08, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_anvil_rack.glb', smithSpots.filter((_, i) => i >= 2), {
    targetHeight: 1.95, sinkY: 0.05, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });

  // （已徹底移除帶違和大白方磚托盤的 env_bench_planter.glb，全面改用乾淨貼地漆木長椅＋雕刻石砌花槽組團！）

  // (E) 全城實體歐式鍛鐵路燈網 — 三大圓形核心廣場由專屬對稱星環燈陣佈置，禁止道路自動插燈滲入廣場破壞秩序！
  const tryAddStreetLamp = (lx, lz, rotY, minSpacing = 12.5, allowCloseRoad = true) => {
    if (!isClearOfBuildings(lx, lz, 1.35)) return false;
    if (!allowCloseRoad && minDistToAnyRoad(lx, lz) < -0.6) return false;
    if (
      Math.hypot(lx, lz - 686) < 42.5 ||
      Math.hypot(lx + 192, lz - 582) < 45.5 ||
      Math.hypot(lx, lz - 355) < 50.5
    ) {
      return false;
    }
    for (let i = 0; i < streetLampSpots.length; i++) {
      const s = streetLampSpots[i];
      if (Math.hypot(lx - s.x, lz - s.z) < minSpacing) return false;
    }
    streetLampSpots.push({ x: lx, y: getTerrainHeight(lx, lz), z: lz, rotY });
    return true;
  };

  for (let lz = 638; lz >= 412; lz -= 28) {
    for (const side of [-1, 1]) {
      tryAddStreetLamp(side * 8.2, lz, side < 0 ? 0 : Math.PI, 10.0);
    }
  }
  // 三大圓形核心廣場由專屬對稱星環燈陣精準佈置，此處僅為其餘中小廣場自動補燈，徹底杜絕歪角火柴棒亂插！
  const CUSTOM_LIT_PLAZAS = new Set(['teleport-gate-plaza', 'west-market-plaza', 'north-oath-plaza']);
  for (const plaza of TOWN_PLAZAS) {
    if (CUSTOM_LIT_PLAZAS.has(plaza.id)) continue;
    const px = plaza.mapX;
    const pz = -plaza.mapY;
    const ringCount = plaza.radiusM > 32 ? 8 : 6;
    const ringR = plaza.radiusM * 0.88;
    for (let ri = 0; ri < ringCount; ri++) {
      const ang = (ri / ringCount) * Math.PI * 2 + 0.18;
      tryAddStreetLamp(px + Math.cos(ang) * ringR, pz + Math.sin(ang) * ringR, ang + Math.PI, 11.5);
    }
  }
  for (let ci = 0; ci < 6; ci++) {
    const ang = (ci / 6) * Math.PI * 2 + 0.25;
    tryAddStreetLamp(Math.cos(ang) * 18.5, 528 + Math.sin(ang) * 18.5, ang + Math.PI, 10.0);
  }
  // 鐘樓廣場 (0, 528) 對稱四季休憩環：4 座花槽＋4 張扶手木長椅＋4 座方形大火盆（改推 stoveSpots 確保同步渲染與暖光池！）
  for (let i = 0; i < 4; i++) {
    const ang = i * Math.PI * 0.5 + Math.PI * 0.25;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const faceIn = Math.atan2(-ca, -sa);
    pushProp(planterSpots, ca * 17.6, 528 + sa * 17.6, faceIn);
    pushProp(woodBenchSpots, ca * 15.2, 528 + sa * 15.2, faceIn);
    pushProp(stoveSpots, ca * 12.6, 528 + sa * 12.6, faceIn);
  }
  const sampleRoadEdgeLamps = (polylines, stepM, offsetM, minSp) => {
    let sideFlip = 1;
    for (const pts of polylines) {
      let accum = stepM * 0.45;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const segL = Math.hypot(bx - ax, bz - az);
        if (segL < 1) continue;
        const dx = (bx - ax) / segL;
        const dz = (bz - az) / segL;
        const nx = -dz;
        const nz = dx;
        while (accum < segL - 6.0) {
          sideFlip = -sideFlip;
          const lx = ax + dx * accum + nx * (offsetM * sideFlip);
          const lz = az + dz * accum + nz * (offsetM * sideFlip);
          tryAddStreetLamp(lx, lz, Math.atan2(-nx * sideFlip, -nz * sideFlip), minSp);
          accum += stepM;
        }
        accum = Math.max(8.0, accum - segL);
      }
    }
  };
  // Phase 3 加密路燈網：主街 26→18m、巷弄 34→22m，並補亮 7 處偏暗核心街區
  sampleRoadEdgeLamps(mainStreets.slice(1), 18.0, 5.2, 11.5);
  sampleRoadEdgeLamps(neighborhoodAlleys, 22.0, 3.1, 12.5);
  for (const [lx, lz, lRot] of [
    [-74, 678, -1.2], [-94, 676, 1.4], [-82, 702, 0.0],     // 溫室花房
    [-84, 394, -1.5], [-104, 398, 1.5],                      // 北門藥鋪
    [-80, 534, -1.5], [-108, 538, 1.5], [-92, 558, 0.0],     // 雲霧大浴場
    [-142, 498, -0.4], [-160, 498, 0.4],                     // 雲帆大倉棧
    [60, 672, -0.6], [52, 682, -1.2], [76, 666, 0.4],        // 高壓麵包坊彎道
    [120, 646, 0.8], [142, 632, -0.8],                       // 齒靴老街
    [44, 648, 0.6], [68, 648, -0.6]                          // 星火廣場南緣
  ]) {
    tryAddStreetLamp(lx, lz, lRot, 9.5);
  }

  const lampZones = [[], [], [], []];
  for (let si = 0; si < streetLampSpots.length; si++) {
    const s = streetLampSpots[si];
    const zi = s.z > 620 ? 0 : s.z > 520 ? 1 : s.z > 420 ? 2 : 3;
    lampZones[zi].push(s);
    roadPaintData.push({ type: 'warm_lamp', x: s.x, z: s.z, r: 12.6, intensity: 0.86 });
    dynamicLightAnchors.push({ x: s.x, y: s.y + 3.6, z: s.z, color: 0xff9434, intensity: 14.5, distance: 24.0, decay: 1.42, priorityBoost: 0 });
    if (si % 3 === 0) extraLifeGlowAnchors.push([s.x, s.y + 3.4, s.z, 15.5, 0xff8424]);
  }
  for (const bucket of lampZones) {
    if (bucket.length === 0) continue;
    // 徹底淘汰無燈光黑短樁 street_lamp_01.glb！全城 ~130 盞全面升級為發光歐式古典鍛鐵街燈 f090_lamp_single.glb！
    spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_lamp_single_a.glb', bucket, {
      targetHeight: 4.15,
      sinkY: 0.04,
      frostStrength: 0.0,
      cullDistance: 155,
      castShadow: false
    });
  }
  addSlimCylinderColliders(root, streetLampSpots, 0.35, 3.0, slotRegistry);

  // (F) 酒館外、倉棧與鑄鐘坊額外酒桶、木箱與暖爐（與廣場市集/茶座組團合併單次 GPU InstancedMesh 渲染＋真實碰撞！）
  for (const [x, z, rotY] of [
    [52, 588, 0.2], [53.2, 588.6, 1.1], [-146, 496, 0.4], [-147.3, 496.5, 1.5]
  ]) pushProp(barrelSpots, x, z, rotY);
  spawnGlbInstanced(root, './models/props/f090_barrel_single.glb', barrelSpots, {
    targetHeight: 1.08,
    sinkY: 0.06,
    frostStrength: 0.22,
    cullDistance: 155,
    castShadow: false,
    collide: true
  });

  for (const [x, z, rotY, scale] of [
    [-142, 494, 0.15, 1.0], [-140.6, 494.3, 0.45, 0.92], [-168, 494, 0.65, 1.05],
    [-82, 408, -0.5, 1.0]
  ]) pushProp(crateSpots, x, z, rotY, { scale });
  // 鑄鐘坊鍛造區專用封閉貨箱（嚴禁混入裝麵包／果物的 crate_open！）
  const foundryCrateSpots = [
    [154, 548, 0.6, 1.05], [156, 526, -0.3, 1.02],
    [154, 534, 0.4, 1.0], [156, 546, -0.8, 0.96]
  ].map(([x, z, rotY, scale]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale }));
  spawnGlbInstanced(root, './models/props/f090_crate_stack.glb', foundryCrateSpots, {
    targetHeight: 1.35, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  // 淘汰跨樓層舊 wooden_crate_01.glb，改用 H-05 疊箱與 H-06A/B 半開麵包貨箱輪播！
  spawnGlbInstanced(root, './models/props/f090_crate_stack.glb', crateSpots.filter((_, i) => i % 3 === 0), {
    targetHeight: 1.35, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_crate_open.glb', crateSpots.filter((_, i) => i % 3 === 1), {
    targetHeight: 0.92, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_crate_open_b.glb', crateSpots.filter((_, i) => i % 3 === 2), {
    targetHeight: 1.08, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });

  for (const [x, z, rotY] of [
    [82, 672, -0.6], [-56, 614, 0.9], [-78, 678, 0.2], [-146, 492, 1.1], [148, 536, -0.8], [-86, 404, 0.3]
  ]) pushProp(stoveSpots, x, z, rotY);
  // 淘汰未發光小黑鐵筒 hearth_stove，統一升級為發光方形暖火盆！
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_brazier_square.glb', stoveSpots, {
    targetHeight: 1.68,
    sinkY: 0.04,
    frostStrength: 0.0,
    cullDistance: 155,
    castShadow: false,
    collide: true
  });
  for (const st of stoveSpots) {
    roadPaintData.push({ type: 'warm_lamp', x: st.x, z: st.z, r: 10.5, intensity: 0.92 });
    dynamicLightAnchors.push({ x: st.x, y: st.y + 1.8, z: st.z, color: 0xff8828, intensity: 15.5, distance: 24.0, decay: 1.42, priorityBoost: 35 });
  }

  for (const [x, z, rotY] of [
    [-58, 624, 0.35], [-62, 628, -0.25], [-88, 408, 0.15]
  ]) pushProp(outdoorTableSpots, x, z, rotY);
  spawnGlbInstanced(root, './models/props/f090_cafe_table_set.glb', outdoorTableSpots, {
    targetHeight: 1.03,
    sinkY: 0.02,
    frostStrength: 0.14,
    cullDistance: 150,
    castShadow: false,
    collide: true
  });
  for (const tb of outdoorTableSpots) {
    roadPaintData.push({ type: 'warm_lamp', x: tb.x, z: tb.z, r: 6.2, intensity: 0.45 });
  }

  // 移除茶座背後重疊長椅 [-58,622.6],[-62,626.6] 與北門擋路長椅 [-14,318],[14,318]
  for (const [x, z, rotY] of [
    [-80, 680, 0.6], [-96, 680, -0.4]
  ]) pushProp(woodBenchSpots, x, z, rotY);
  // U 形休憩座統一改用扶手木長椅（移除會造成側面怪墩錯覺的 bench_stone 混插！）
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_bench_armrest.glb', woodBenchSpots, {
    targetHeight: 1.02, sinkY: 0.03, frostStrength: 0.0, cullDistance: 150, castShadow: false, collide: true
  });

  // 倉棧區貨箱與麻袋（鑄鐘坊座標已拆入上方 foundryCrateSpots 封閉貨箱）
  const toolboxSpots = [
    [-144, 488, 0.2], [-164, 496, 1.1]
  ].map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  // 淘汰 floor-080 現代工具箱，改用 H-06A 半開貨箱 / H-07 麻袋堆輪播！
  spawnGlbInstanced(root, './models/props/f090_crate_open.glb', toolboxSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 0.92, sinkY: 0.03, frostStrength: 0.0, cullDistance: 130, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_sack_pile_a.glb', toolboxSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 0.95, sinkY: 0.03, frostStrength: 0.0, cullDistance: 130, castShadow: false, collide: true
  });

  // 移除堵浴場正門 [-82,540] 與擋麵包坊前道路 [84,678] 之柴堆
  const steamPipeSpots = [
    [154, 526, 0.0, 1.05], [154, 554, Math.PI, 1.0],
    [-106, 564, -1.1, 0.95]
  ].map(([x, z, rotY, scale]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale }));
  // 淘汰 floor-080 現代工業鐵管，改用 H-09 整齊柴火架 / H-12 石砌飲水槽！
  spawnGlbInstanced(root, './models/props/f090_firewood_rack_a.glb', steamPipeSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 1.65, sinkY: 0.05, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_water_trough.glb', steamPipeSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 0.92, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });

  // 移除鐘樓廣場中央突兀的 4 盞微縮 1.35m 矮柱燈（保留空陣列避免下方變數參考失效）
  const lanternPropSpots = [];

  // 鑄鐘坊正門擋門燈 [156,540] 改為門兩側對稱 [156,551]/[156,531]（並移除倉棧外孤立彎燈 [-152,492]）
  const industrialLampSpots = [
    [156, 551, 0], [156, 531, 0], [168, 528, 1.57]
  ].map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_lamp_single_b.glb', industrialLampSpots, {
    targetHeight: 4.15, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: false
  });
  addSlimCylinderColliders(root, industrialLampSpots, 0.35, 3.0, slotRegistry);

  // =========================================================================
  // 9B. 廣場噴泉、市集攤棚、古井、路標、極簡儀式柱與精細生活小物
  // =========================================================================
  // 淘汰跨樓層舊 env_fountain.glb，改用 G-01 雙層歐式結冰柱石噴泉（附碰撞殼！）
  spawnGlbInstanced(root, './models/props/f090_stone_fountain.glb', fountainSpots, {
    targetHeight: 4.42,
    sinkY: 0.08,
    frostStrength: 0.0,
    cullDistance: 165,
    castShadow: false,
    colliderUrl: './models/colliders/f090_stone_fountain_col.glb'
  });

  const wellSpots = [
    [98, 636, 0.4], [116, 468, -0.8], [-114, 524, 1.2], [-118, 636, -0.5], [48, 428, 0.9]
  ]
    .filter(([x, z]) => isClearOfBuildings(x, z, 2.0))
    .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  spawnGlbInstanced(root, './models/props/f090_stone_well.glb', wellSpots, {
    targetHeight: 3.55,
    sinkY: 0.06,
    frostStrength: 0.0,
    cullDistance: 165,
    castShadow: false,
    collide: true,
    colliderUrl: './models/colliders/f090_stone_well_col.glb'
  });

  const signpostSpots = [
    [-38.5, 690.2, 0.55], [11, 560, -0.4], [-11, 496, 0.8], [11, 412, -0.2],
    [-162, 566, 0.3], [132, 548, -1.1]
  ]
    .filter(([x, z]) => isClearOfBuildings(x, z, 1.0))
    .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  spawnGlbInstanced(root, './models/props/f090_signpost_a.glb', signpostSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 2.87, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_signpost_b.glb', signpostSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 3.48, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });

  const noticePillarSpots = [
    [-36.2, 686.4, 1.35], [-16.6, 719.8, 0.35], [16, 514, -0.3], [-18, 434, 0.5], [16, 344, -0.5]
  ]
    .filter(([x, z]) => isClearOfBuildings(x, z, 1.2))
    .map(([x, z, rotY]) => {
      const y = getTerrainHeight(x, z);
      extraLifeGlowAnchors.push([x, y + 2.15, z, 9.0, 0xffb85c]);
      roadPaintData.push({ type: 'warm_lamp', x, z, r: 9.0, intensity: 0.58 });
      return { x, y, z, rotY };
    });
  spawnGlbInstanced(root, './models/props/f090_notice_pillar.glb', noticePillarSpots, {
    targetHeight: 3.05,
    sinkY: 0.04,
    frostStrength: 0.14,
    cullDistance: 155,
    castShadow: false,
    collide: true
  });

  // 掛載所有成排對齊之高精 H3.5 6 款條紋木攤輪播（附真實碰撞！）
  if (marketStallSpots.length > 0) {
    const stallVariants = [
      'f090_stall_blue.glb',
      'f090_stall_red.glb',
      'f090_stall_green.glb',
      'f090_stall_warm.glb',
      'f090_stall_blue_b.glb',
      'f090_stall_warm_b.glb'
    ];
    stallVariants.forEach((sv, idx) => {
      const bucket = marketStallSpots.filter((_, i) => i % stallVariants.length === idx);
      if (bucket.length === 0) return;
      spawnGlbInstanced(root, `./models/props/${sv}`, bucket, {
        targetHeight: 2.65,
        sinkY: 0.04,
        frostStrength: 0.0,
        cullDistance: 165,
        castShadow: false,
        collide: true
      });
    });
  }

  const milCrateSpots = [
    [-150, 496, 0.2, 1.0], [-148.6, 496.5, -0.15, 0.92], [-162, 488, 0.5, 1.05],
    [-18, 326, 0.05, 1.02], [-16.6, 326.4, 0.4, 0.95], [18, 326, -0.1, 1.02],
    [150, 534, 0.2, 1.0], [151.4, 534.5, 0.7, 0.92]
  ].map(([x, z, rotY, scale]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale }));
  // 淘汰 floor-080 軍用木箱，改用 H-05 三箱疊堆 / H-08 五袋麻袋堆輪播！
  spawnGlbInstanced(root, './models/props/f090_crate_stack.glb', milCrateSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 1.28, sinkY: 0.04, frostStrength: 0.0, cullDistance: 145, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_sack_pile_b.glb', milCrateSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 1.18, sinkY: 0.04, frostStrength: 0.0, cullDistance: 145, castShadow: false, collide: true
  });

  // （已移除純灰低模 f090_shop_sign_wall.glb）

  // 民居側牆防雨劈柴棚
  const firewoodSpots = [];
  for (let i = 0; i < houseEntries.length && firewoodSpots.length < 22; i += 4) {
    const h = houseEntries[i];
    const side = i % 8 === 0 ? 1 : -1;
    const cosY = Math.cos(h.rotY);
    const sinY = Math.sin(h.rotY);
    const fx = h.x + cosY * (h.w * 0.56 * side);
    const fz = h.z - sinY * (h.w * 0.56 * side);
    if (minDistToAnyRoad(fx, fz) < 0.8) continue;
    if (getGorgeFactor(fx, fz) > 0.015) continue;
    firewoodSpots.push({ x: fx, y: getTerrainHeight(fx, fz), z: fz, rotY: h.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) });
  }
  spawnGlbInstanced(root, './models/props/f090_firewood_rack_a.glb', firewoodSpots, {
    targetHeight: 1.65,
    sinkY: 0.06,
    frostStrength: 0.0,
    cullDistance: 95,
    castShadow: false,
    collide: true
  });

  // 倉棧與市集隊尾拉貨雪橇車（移除撞上北門旗座 [-18,338]/[18,338] 之雙雪橇！）
  for (const [x, z, rotY] of [
    [-156, 502, 0.45], [148, 548, 1.55]
  ]) if (isClearOfBuildings(x, z, 1.2)) pushProp(sledSpots, x, z, rotY);
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_cargo_sled.glb', sledSpots, {
    targetHeight: 1.18,
    sinkY: 0.03,
    frostStrength: 0.10,
    cullDistance: 145,
    castShadow: false,
    collide: true
  });

  // 極簡儀式界柱（大幅精簡 85%！徹底消除圖 3 滿地消防柱的雜亂感，僅在南御道入口兩側對稱留 8 根）
  const bollardSpots = [];
  for (const bz of [754, 740]) {
    bollardSpots.push({ x: -8.0, y: getTerrainHeight(-8.0, bz), z: bz, rotY: 0 });
    bollardSpots.push({ x: 8.0, y: getTerrainHeight(8.0, bz), z: bz, rotY: 0 });
  }
  spawnGlbInstanced(root, './models/props/f090_bollard_a.glb', bollardSpots.filter((_, i) => i < 2), {
    targetHeight: 1.18, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, './models/props/f090_bollard_b.glb', bollardSpots.filter((_, i) => i >= 2), {
    targetHeight: 1.18, sinkY: 0.04, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
  });

  // 主街暖氣蒸氣口粒子（已移除純灰鐵蓋 f090_drain_grate.glb，保留地面蒸氣氛圍！）
  for (let dz = 656; dz >= 384; dz -= 48) {
    for (const side of [-1, 1]) {
      const gx = side * 3.6;
      const gy = getTerrainHeight(gx, dz);
      if ((dz + side) % 2 !== 0) steamVentAnchors.push([gx, gy + 0.18, dz, 0.45]);
    }
  }

  // 68.2 kPa 氣壓測風柱（精準置於三大地標入口側邊，鐘樓柱移離路燈 ≥ 5m！）
  const barometerSpots = [
    [19.0, 540.5, -0.6], [148, 550, -1.2], [-22, 356, 0.2]
  ]
    .filter(([x, z]) => isClearOfBuildings(x, z, 1.0))
    .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  spawnGlbInstanced(root, './models/props/f090_barometer_pillar.glb', barometerSpots, {
    targetHeight: 4.15,
    sinkY: 0.05,
    frostStrength: 0.12,
    cullDistance: 175,
    castShadow: false,
    collide: true
  });

  const bannerSpots = [
    [-9.5, 742, 1.57], [9.5, 742, -1.57], [-11.2, 725.5, 1.57], [11.2, 725.5, -1.57],
    [-16, 464, 0.2], [16, 464, -0.2], [-18, 430, 0.3], [18, 430, -0.3],
    [-18, 338, 0.1], [18, 338, -0.1], [-22, 316, 0.0], [22, 316, 0.0]
  ]
    .filter(([x, z]) => isClearOfBuildings(x, z, 1.0))
    .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY }));
  spawnGlbInstanced(root, './models/props/f090_guild_banner_pole.glb', bannerSpots, {
    targetHeight: 7.2,
    sinkY: 0.08,
    frostStrength: 0.10,
    cullDistance: 240,
    castShadow: false
  });

  // 額外門前雕刻花槽（附真實碰撞，徹底禁止穿模！）
  for (const [x, z, rotY] of [
    [-76, 682, 0.3], [-98, 682, -0.3],
    [68, 676, -0.2], [84, 676, 0.2], [-15, 542, 0], [15, 542, 0],
    [-15, 514, 0], [15, 514, 0]
  ]) if (isClearOfBuildings(x, z, 0.9)) pushProp(planterSpots, x, z, rotY);
  // 改用 I-09 石花槽 / I-10 木桶松枝紅果花盆輪播！
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_planter_box_a.glb', planterSpots.filter((_, i) => i % 2 === 0), {
    targetHeight: 0.92, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_barrel_planter_b.glb', planterSpots.filter((_, i) => i % 2 === 1), {
    targetHeight: 0.78, sinkY: 0.04, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true
  });

  // 城內覆雪矮冷杉與高寒松（點綴於廣場邊角、花房庭園與外城牆內環綠帶，徹底打破純石白地單調感！）
  const townSpruceSpots = [];
  const townTallPineSpots = [];
  const tryAddTownTree = (tx, tz, tall = false) => {
    // 嚴禁任何松樹長進大廣場青石板鋪面內（徹底清除廣場石板內孤立松樹！）
    for (const pl of plazaExclusions) {
      if (Math.hypot(tx - pl.x, tz - pl.z) < pl.r + 3.2) return false;
    }
    if (!isClearOfBuildings(tx, tz, tall ? 3.8 : 2.8)) return false;
    if (minDistToAnyRoad(tx, tz) < (tall ? 2.6 : 1.6)) return false;
    for (const t of townSpruceSpots) if (Math.hypot(tx - t.x, tz - t.z) < 5.5) return false;
    for (const t of townTallPineSpots) if (Math.hypot(tx - t.x, tz - t.z) < 6.5) return false;
    const entry = {
      x: tx,
      y: getTerrainHeight(tx, tz),
      z: tz,
      rotY: hRand() * Math.PI * 2,
      scale: tall ? 0.72 + hRand() * 0.34 : 0.78 + hRand() * 0.42
    };
    if (tall) townTallPineSpots.push(entry);
    else townSpruceSpots.push(entry);
    return true;
  };

  // 優先在溫室花房庭園、轉移門石壆外側雪角、鐘樓街角、外城牆內緣種植精選冷杉
  const curatedTreeSeeds = [
    [-108, 694, false], [-74, 704, false], [-116, 674, true], [-64, 718, true],
    [-46, 674, true], [-42, 718, true], [48, 672, true], [46, 708, false], [34, 646, true],
    [42, 728, true], [96, 722, true], [128, 692, false], [148, 658, true],
    [-156, 712, true], [-196, 672, true], [-216, 616, false], [-212, 526, true],
    [-192, 444, true], [-142, 372, true], [-76, 332, false], [74, 336, false],
    [136, 384, true], [166, 448, true], [168, 594, false], [156, 682, false],
    [-36, 526, false], [36, 536, false],
    [-72, 578, false], [-112, 572, false], [88, 592, false], [46, 566, false]
  ];
  for (const [tx, tz, tall] of curatedTreeSeeds) tryAddTownTree(tx, tz, tall);

  for (let attempt = 0; attempt < 420 && townSpruceSpots.length < 72; attempt++) {
    const ang = hRand() * Math.PI * 2;
    const rad = 38 + hRand() * 176;
    const tx = -8 + Math.cos(ang) * rad * 1.05;
    const tz = 535 + Math.sin(ang) * rad * 0.96;
    if (tz > 744 || tz < 318) continue;
    tryAddTownTree(tx, tz, attempt % 3 === 0 && rad > 95);
  }
  // 城內升級為 4 款 H3.5 2K 雙級 LOD 大雪松混林（bushy / wide / young 幼松 / old 雙叉老松）！
  townLodUpdaters.push(spawnGlbLodInstanced(
    root, '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy.glb', '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy_lod1.glb',
    townSpruceSpots.filter((_, i) => i % 2 === 0),
    { targetHeight: 13.5, sinkY: 0.18, frostStrength: 0.0, lodDistance: 85.0, castShadow: false }
  ));
  townLodUpdaters.push(spawnGlbLodInstanced(
    root, '../../shared/winter-christmas-pack/props/f090_alpine_pine_young.glb', '../../shared/winter-christmas-pack/props/f090_alpine_pine_young_lod1.glb',
    townSpruceSpots.filter((_, i) => i % 2 === 1),
    { targetHeight: 11.2, sinkY: 0.16, frostStrength: 0.0, lodDistance: 80.0, castShadow: false }
  ));
  townLodUpdaters.push(spawnGlbLodInstanced(
    root, '../../shared/winter-christmas-pack/props/f090_alpine_pine_wide.glb', '../../shared/winter-christmas-pack/props/f090_alpine_pine_wide_lod1.glb',
    townTallPineSpots.filter((_, i) => i % 2 === 0),
    { targetHeight: 16.8, sinkY: 0.22, frostStrength: 0.0, lodDistance: 90.0, castShadow: false }
  ));
  townLodUpdaters.push(spawnGlbLodInstanced(
    root, '../../shared/winter-christmas-pack/props/f090_alpine_pine_old.glb', '../../shared/winter-christmas-pack/props/f090_alpine_pine_old_lod1.glb',
    townTallPineSpots.filter((_, i) => i % 2 === 1),
    { targetHeight: 18.2, sinkY: 0.24, frostStrength: 0.0, lodDistance: 92.0, castShadow: false }
  ));
  addSlimCylinderColliders(root, [...townSpruceSpots, ...townTallPineSpots], 0.45, 3.6, slotRegistry);

  const refExternalOccupied = [];
  // =========================================================================
  // 9B-EXT. 3A 緊密成團微場景佈局（嚴守 1:1 尺度絕不放大、嚴格對齊圓弧切線、零散落孤件！）
  //   - placeMarketBay：2~3 座條紋攤棚緊密並排面向中心＋腳邊堆疊木箱簇＋雙橡木酒桶＋平行雪橇/篷車＋雙頭暖路燈
  //   - placeHearthRestBay：炭火暖爐/方座火盆＋左右 ±45° 圍爐扶手長椅＋待燒原木柴堆＋告示牌＋暖街燈
  //   - placeTavernTerraceBay：2~3 組燭火厚橡木餐桌組嚴格沿弧對齊＋炭火暖爐＋三疊酒桶＋雙頭暖路燈
  // =========================================================================
  {
    const mkPt = (x, z, rotY = 0, scale = 1.0) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale });
    const safePush = (arr, x, z, rotY = 0, scale = 1.0, pad = 1.0) => {
      if (isClearOfBuildings(x, z, pad)) arr.push(mkPt(x, z, rotY, scale));
    };

    const refStallBlue = [];
    const refStallRed = [];
    const refStallGreen = [];
    const refCanvasWagon = [];
    const refCartGreen = [];
    const refOpenWagonSacks = [];
    const refOpenWagonCrates = [];
    const refCanopy = [];
    const refLampSingle = [];
    const refLampBracket = [];
    const refLampDouble = [];
    const refBenchRustic = [];
    const refBenchArmrest = [];
    const refCrateClosed = [];
    const refCrateAjar = [];
    const refBarrelSingle = [];
    const refBarrelSide = [];
    const refBarrelStack = [];
    const refBrazierSquare = [];
    const refBrazierTripod = [];
    const refBrazierStone = [];
    const refNoticeBoard = [];
    const refFirewoodNeat = [];
    const refFirewoodPile = [];
    const refStoneFountain = [];
    const refCafeSet = [];
    const refHearthStove = [];
    const refCargoSled = [];
    const refCurvedPlanter = [];
    const refPineWide = [];
    const refPineBushy = [];

    const pushStallByColor = (color, x, z, rotY) => {
      if (color === 'red') safePush(refStallRed, x, z, rotY);
      else if (color === 'green') safePush(refStallGreen, x, z, rotY);
      else safePush(refStallBlue, x, z, rotY);
      extraLifeGlowAnchors.push([x, getTerrainHeight(x, z) + 2.25, z, 11.5, 0xffb656]);
    };

    // 緊密市集排組團（攤棚間距 3.92m 緊密並排面向中心＋箱桶簇＋雪橇/篷車；withLamps 控制是否自動插燈以防破壞廣場星環對稱）
    const placeMarketBay = (cx, cz, radius, centerAng, colors = ['blue', 'red', 'blue'], vehicle = 'sled', withLamps = true) => {
      const stepAng = 3.92 / radius; // 攤寬 3.5m + 0.42m 緊密間距
      const half = (colors.length - 1) * 0.5;
      for (let i = 0; i < colors.length; i++) {
        const a = centerAng + (i - half) * stepAng;
        const sx = cx + Math.cos(a) * radius;
        const sz = cz + Math.sin(a) * radius;
        const faceIn = Math.atan2(-Math.cos(a), -Math.sin(a));
        pushStallByColor(colors[i], sx, sz, faceIn);
      }
      // 隊首與隊尾緊貼箱桶簇、車輛（方向嚴格貼齊切線！）
      const aLeft = centerAng - (half + 0.72) * stepAng;
      const aRight = centerAng + (half + 0.72) * stepAng;
      const lx = cx + Math.cos(aLeft) * radius;
      const lz = cz + Math.sin(aLeft) * radius;
      const rx = cx + Math.cos(aRight) * radius;
      const rz = cz + Math.sin(aRight) * radius;
      const faceL = Math.atan2(-Math.cos(aLeft), -Math.sin(aLeft));
      const faceR = Math.atan2(-Math.cos(aRight), -Math.sin(aRight));
      const tanLx = -Math.sin(aLeft), tanLz = Math.cos(aLeft);
      const tanRx = -Math.sin(aRight), tanRz = Math.cos(aRight);

      // 左側緊密堆疊：封閉木箱＋掀蓋木箱＋並排雙橡木酒桶（轉移門北側出口左方路燈旁移除突兀外凸之三疊酒桶，保持視野開闊無懸空感！）
      safePush(refCrateClosed, lx, lz, faceL + 0.12);
      safePush(refCrateAjar,   lx + tanLx * 1.05, lz + tanLz * 1.05, faceL - 0.18);
      safePush(refBarrelSingle, lx - Math.cos(aLeft) * 1.05, lz - Math.sin(aLeft) * 1.05, faceL);
      if (!(cx === 0 && cz === 686 && centerAng < 0)) {
        safePush(refBarrelStack, lx + Math.cos(aLeft) * 0.42 - tanLx * 0.50, lz + Math.sin(aLeft) * 0.42 - tanLz * 0.50, faceL + 0.3);
      }
      if (withLamps) {
        safePush(refLampDouble, lx - Math.cos(aLeft) * 2.1, lz - Math.sin(aLeft) * 2.1, faceL);
      }

      // 右側緊靠車輛（方向嚴格順切線停放！）
      const vehYaw = faceR + Math.PI * 0.5;
      if (vehicle === 'sled') safePush(refCargoSled, rx + tanRx * 0.6, rz + tanRz * 0.6, vehYaw);
      else if (vehicle === 'wagon') safePush(refCanvasWagon, rx + tanRx * 1.2, rz + tanRz * 1.2, vehYaw);
      else if (vehicle === 'sacks') safePush(refOpenWagonSacks, rx + tanRx * 1.1, rz + tanRz * 1.1, vehYaw);
      else if (vehicle === 'crates') safePush(refOpenWagonCrates, rx + tanRx * 1.1, rz + tanRz * 1.1, vehYaw);
      else if (vehicle === 'cart') safePush(refCartGreen, rx + tanRx * 1.1, rz + tanRz * 1.1, vehYaw);
      safePush(refBarrelSide, rx - Math.cos(aRight) * 1.1, rz - Math.sin(aRight) * 1.1, faceR + 0.2);
      if (withLamps) {
        safePush(refLampDouble, rx - Math.cos(aRight) * 2.1, rz - Math.sin(aRight) * 2.1, faceR);
      }
    };

    // 緊密暖爐候車／烤火微場景（爐居中央＋雙長椅 45° 圍爐＋分離 ≥ 2.5m 之柴堆與酒桶＋可選告示牌）
    const placeHearthRestBay = (cx, cz, radius, ang, useSquareBrazier = false, withLamps = true, withBoard = true) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const tx = -sa, tz = ca;
      const hx = cx + ca * radius;
      const hz = cz + sa * radius;
      const faceIn = Math.atan2(-ca, -sa);
      if (useSquareBrazier) safePush(refBrazierSquare, hx, hz, faceIn);
      else safePush(refHearthStove, hx, hz, faceIn);
      // 兩張帶扶手覆雪長椅 45° 面向暖爐圍坐
      safePush(refBenchArmrest, hx + tx * 2.35 + ca * 0.75, hz + tz * 2.35 + sa * 0.75, Math.atan2(-tx * 2.35 - ca * 0.75, -tz * 2.35 - sa * 0.75));
      safePush(refBenchArmrest, hx - tx * 2.35 + ca * 0.75, hz - tz * 2.35 + sa * 0.75, Math.atan2( tx * 2.35 - ca * 0.75,  tz * 2.35 - sa * 0.75));
      // 柴堆與三疊酒桶沿切線左右拉開 3.0m（杜絕穿模！）
      safePush(refFirewoodNeat, hx + ca * 2.35 - tx * 1.6, hz + sa * 2.35 - tz * 1.6, faceIn + 0.15);
      safePush(refBarrelStack,  hx + ca * 2.35 + tx * 1.4, hz + sa * 2.35 + tz * 1.4, faceIn - 0.2);
      if (withBoard) {
        safePush(refNoticeBoard, hx + tx * 3.85 + ca * 1.1, hz + tz * 3.85 + sa * 1.1, faceIn - 0.25);
      }
      if (withLamps) {
        safePush(refLampBracket, hx - tx * 3.65 + ca * 1.0, hz - tz * 3.65 + sa * 1.0, faceIn + 0.25);
      }
    };

    // 緊密露天燭火茶座微場景（2~3 組厚橡木餐桌組沿弧對齊＋炭火暖爐＋三疊酒桶）
    const placeTavernTerraceBay = (cx, cz, radius, centerAng, count = 3, withLamps = true) => {
      const stepAng = 4.15 / radius;
      const half = (count - 1) * 0.5;
      for (let i = 0; i < count; i++) {
        const a = centerAng + (i - half) * stepAng;
        const tx = cx + Math.cos(a) * radius;
        const tz = cz + Math.sin(a) * radius;
        const faceIn = Math.atan2(-Math.cos(a), -Math.sin(a));
        safePush(refCafeSet, tx, tz, faceIn);
      }
      const aEnd = centerAng + (half + 0.65) * stepAng;
      const sx = cx + Math.cos(aEnd) * (radius + 0.6);
      const sz = cz + Math.sin(aEnd) * (radius + 0.6);
      const fEnd = Math.atan2(-Math.cos(aEnd), -Math.sin(aEnd));
      safePush(refHearthStove, sx, sz, fEnd);
      safePush(refBarrelStack, sx + Math.cos(aEnd) * 1.4, sz + Math.sin(aEnd) * 1.4, fEnd + 0.4);
      if (withLamps) {
        safePush(refLampDouble,  sx - Math.cos(aEnd) * 1.8, sz - Math.sin(aEnd) * 1.8, fEnd);
      }
    };

    // =========================================================================
    // 【廣場 A：轉移門星環大廣場 (0, 686, R=42) — 低角度人眼視角 1:1 溫暖生活微場景】
    //   嚴格避讓 6 條主道路（正南 +1.57 / 正北 -1.57 / 東北 -0.77 / 西北 -2.58 / 東南 +0.78 / 西南 +2.36）
    // =========================================================================
    placeMarketBay(0, 686, 34.8, 2.92, ['blue', 'red', 'blue'], 'wagon', false);
    placeHearthRestBay(0, 686, 34.5, 1.98, true, false, false);
    placeTavernTerraceBay(0, 686, 34.2, 0.16, 2, false);
    placeMarketBay(0, 686, 34.8, -2.06, ['green', 'red'], 'sled', false);
    placeHearthRestBay(0, 686, 34.5, -1.14, true, false, false);
    // 轉移門外環 6 盞對稱星環雙頭暖燈（精準避開 6 條出口）
    for (const a of [2.92, 1.98, 1.12, 0.16, -1.14, -2.06]) {
      safePush(refLampDouble, Math.cos(a) * 38.6, 686 + Math.sin(a) * 38.6, Math.atan2(-Math.cos(a), -Math.sin(a)));
    }

    // =========================================================================
    // 【廣場 B：北門誓師大廣場 (0, 355, R=50) — 皇家軸線對稱 × 外弧緊貼石壆包圍（徹底根治圖 3 雜亂！）】
    // =========================================================================
    refStoneFountain.push(mkPt(0, 355, 0.0, 1.15));
    // 1) 內環 45° 四隅嚴格對稱：4 段弧形切石花壇矮牆＋緊貼內側面向噴泉的長椅＋同軸線對稱 4 座方形大火盆！
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + Math.PI * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      const faceIn = Math.atan2(-ca, -sa);
      refCurvedPlanter.push(mkPt(ca * 15.6, 355 + sa * 15.6, faceIn, 0.90));
      safePush(refBenchRustic, ca * 13.6, 355 + sa * 13.6, faceIn);
      // 火盆精準對齊在花壇兩端同心對稱角（嚴格對稱，絕不歪斜！）
      safePush(refBrazierSquare, ca * 9.2, 355 + sa * 9.2, faceIn);
    }
    // 2) 雙環 16 盞統一雙頭暖光路燈星陣（內環 R=24.8m、外環 R=46.8m，嚴格 8 向放射對稱且避開四方大道！）
    for (let i = 0; i < 8; i++) {
      const la = (i + 0.5) * (Math.PI * 0.25); // 22.5°, 67.5°, 112.5°, 157.5°...
      const ca = Math.cos(la), sa = Math.sin(la);
      const faceIn = Math.atan2(-ca, -sa);
      safePush(refLampDouble, ca * 24.8, 355 + sa * 24.8, faceIn);
      safePush(refLampDouble, ca * 46.8, 355 + sa * 46.8, faceIn);
    }
    // 3) 四大象限改為出征軍需檢閱與補給整備陣（移除民用市集攤棚與露天茶座！）
    for (const [ang, veh] of [
      [2.14, 'wagon'], [1.00, 'wagon'], [-2.02, 'crates'], [-1.12, 'sacks']
    ]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const tx = -sa, tz = ca;
      const rx = ca * 41.2, rz = 355 + sa * 41.2;
      const faceIn = Math.atan2(-ca, -sa);
      const vehYaw = faceIn + Math.PI * 0.5;
      if (veh === 'wagon') safePush(refCanvasWagon, rx, rz, vehYaw);
      else if (veh === 'crates') safePush(refOpenWagonCrates, rx, rz, vehYaw);
      else safePush(refOpenWagonSacks, rx, rz, vehYaw);
      safePush(refCrateClosed, rx + tx * 3.8, rz + tz * 3.8, faceIn);
      safePush(refBarrelStack, rx - tx * 3.6, rz - tz * 3.6, faceIn + 0.2);
      safePush(refBrazierSquare, rx + tx * 6.4, rz + tz * 6.4, faceIn);
    }
    for (const ang of [-2.52, -0.62, 2.58, 0.56]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const tx = -sa, tz = ca;
      const mx = ca * 40.6, mz = 355 + sa * 40.6;
      const faceIn = Math.atan2(-ca, -sa);
      safePush(refCargoSled, mx, mz, faceIn + Math.PI * 0.5);
      safePush(refFirewoodNeat, mx + tx * 3.0, mz + tz * 3.0, faceIn);
    }
    // 4) 南北禮儀中軸對稱迎賓門柱大火盆＋雙頭路燈（正南主路口與正北城門口左右嚴格對齊！）
    for (const sx of [-9.2, 9.2]) {
      safePush(refBrazierSquare, sx, 408.2, 0.0);
      safePush(refLampDouble,    sx * 0.90, 403.5, sx < 0 ? 1.57 : -1.57);
      safePush(refBrazierSquare, sx, 307.2, Math.PI);
      safePush(refLampDouble,    sx * 0.90, 311.8, sx < 0 ? 1.57 : -1.57);
    }
    // 5) 廣場外圈石壆外側對稱雪松環抱（R=54.2m，避開正南北與東西入口，打造濃厚包圍感！）
    for (const a of [0.36, 0.72, 1.16, 1.98, 2.42, 2.78, -0.36, -0.72, -1.12, -2.02, -2.42, -2.78]) {
      safePush(refPineWide, Math.cos(a) * 54.2, 355 + Math.sin(a) * 54.2, a, 1.0, 2.2);
    }

    // =========================================================================
    // 【廣場 C：西門自由市集大廣場 (-192, 582, R=45) — 成團不成散！收緊至 R=33.8–34.8m 並以 4 組市集棚架＋雙頭燈框住石盤！】
    // =========================================================================
    placeMarketBay(-192, 582, 34.4,  2.22, ['red', 'green', 'warm', 'red'], 'wagon', false);
    placeTavernTerraceBay(-192, 582, 34.2, 0.92, 3, false);
    placeMarketBay(-192, 582, 34.4, -2.18, ['green', 'blue', 'red', 'warm'], 'sacks', false);
    placeMarketBay(-192, 582, 33.8, -0.86, ['blue', 'red', 'warm'], 'crates', false);
    // 補 4 座帆布遮雪大棚緊貼各市集團兩端形成飽滿遮蔽空間感
    for (const [caAng, caR] of [[1.86, 34.4], [2.62, 34.2], [-0.58, 34.4], [-2.52, 34.4]]) {
      const cpx = -192 + Math.cos(caAng) * caR;
      const cpz = 582 + Math.sin(caAng) * caR;
      safePush(refCanopy, cpx, cpz, Math.atan2(-Math.cos(caAng), -Math.sin(caAng)));
    }
    // 避開 5 條主路（-3.00 / 1.32 / 0.46 / -0.29 / -1.43）沿 R=30.6m 設 8 盞暖金雙頭路燈框住核心視線
    for (const la of [2.56, 1.88, 0.92, 0.08, -0.82, -1.82, -2.42, -2.72]) {
      const ca = Math.cos(la), sa = Math.sin(la);
      safePush(refLampDouble, -192 + ca * 30.6, 582 + sa * 30.6, Math.atan2(-ca, -sa));
    }
    for (const [x, z] of [[-236, 612], [-234, 556], [-184, 634], [-152, 618], [-224, 626], [-160, 540]]) {
      safePush(refPineWide, x, z, x * 0.15, 1.0, 2.2);
    }

    // =========================================================================
    // 【三大街區緊密生活角落：西城倉棧 / 溫室右側雪地庭園 / 東城鑄鐘坊】
    // =========================================================================
    // 1) 西城雲帆大倉棧門前貨運組團（緊貼倉棧雙拱門前 Z≈494–497！）
    safePush(refOpenWagonSacks,  -152.5, 496.2, 0.25);
    safePush(refOpenWagonCrates, -145.6, 496.8, -0.40);
    safePush(refBarrelStack,     -148.2, 494.4, 0.2);
    safePush(refCrateClosed,     -146.4, 494.0, 0.15);
    safePush(refCrateAjar,       -144.8, 494.4, -0.35);
    safePush(refHearthStove,     -155.8, 495.6, 0.55);
    extraLifeGlowAnchors.push([-155.8, getTerrainHeight(-155.8, 495.6) + 1.35, 495.6, 13.5, 0xff9234]);
    safePush(refBenchRustic,     -157.4, 497.0, 0.75);
    safePush(refLampDouble,      -159.0, 495.0, 0.4);
    safePush(refLampDouble,      -140.5, 494.5, -0.5);

    // 2) 溫室微光花房右側庭園（精準座標 x ∈ [-52, -70] 避開溫室包圍盒，成組溫馨庭園！）
    safePush(refCanopy,           -62.5, 666.0, -0.35);
    safePush(refCafeSet,          -61.8, 672.5, -0.30);
    extraLifeGlowAnchors.push([-61.8, getTerrainHeight(-61.8, 672.5) + 1.08, 672.5, 7.5, 0xffb24c]);
    safePush(refBrazierStone,     -65.5, 671.5, 0.0);
    extraLifeGlowAnchors.push([-65.5, getTerrainHeight(-65.5, 671.5) + 1.35, 671.5, 13.5, 0xff9234]);
    safePush(refBenchArmrest,     -67.8, 673.2, 0.85);
    safePush(refFirewoodNeat,     -66.8, 668.2, 0.25);
    safePush(refBarrelStack,      -59.2, 667.2, 0.4);
    safePush(refLampDouble,       -58.0, 670.5, -0.4);
    safePush(refCanvasWagon,      -55.0, 682.5, -0.65);
    safePush(refNoticeBoard,      -58.5, 685.0, 0.45);
    for (const [x, z] of [[-54, 658], [-64, 652], [-50, 672], [-72, 690]]) {
      safePush(refPineBushy, x, z, x * 0.15, 0.95, 1.6);
    }

    // 3) 東城白鋼鑄鐘坊鍛造前坪組團（緊靠鑄鐘坊西正門外！）
    safePush(refCanopy,           142.5, 548.5, -1.55);
    safePush(refOpenWagonCrates,  144.2, 541.5, -1.35);
    safePush(refOpenWagonSacks,   144.8, 536.2, -1.75);
    safePush(refBarrelStack,      147.2, 544.5, 0.2);
    safePush(refCrateClosed,      147.0, 546.2, 0.1);
    safePush(refBrazierSquare,    146.5, 552.0, -1.5);
    extraLifeGlowAnchors.push([146.5, getTerrainHeight(146.5, 552.0) + 1.65, 552.0, 14.5, 0xff9234]);
    safePush(refFirewoodNeat,     148.0, 550.2, 0.2);
    safePush(refLampDouble,       142.0, 553.5, -1.4);
    safePush(refLampDouble,       141.5, 534.5, -1.6);

    // --- 單次 GPU InstancedMesh 批次合批＋全實體道具自動啟用 WYSIWYG 真實碰撞＋暖燈光池烘焙！ ---
    const batchSpawn = (file, spots, targetHeight, sinkY = 0.04, cull = 130, preserveOriginY = false, collide = true, exactCollider = false, colliderUrl = null) => {
      if (spots.length === 0) return;
      spawnGlbInstanced(root, `./models/props/${file}`, spots, {
        targetHeight, sinkY, preserveOriginY, frostStrength: 0.0, cullDistance: cull, castShadow: false, collide, exactCollider,
        ...(colliderUrl ? { colliderUrl } : {})
      });
    };
    // 6 款 H3.5 市集條紋木攤輪播（深藍 A/B、酒紅、墨綠、暖赭 A/B）
    batchSpawn('f090_stall_blue.glb',   refStallBlue.filter((_, i) => i % 2 === 0),  2.65, 0.04, 145, false, true);
    batchSpawn('f090_stall_blue_b.glb', refStallBlue.filter((_, i) => i % 2 === 1),  2.65, 0.04, 145, false, true);
    batchSpawn('f090_stall_red.glb',    refStallRed.filter((_, i) => i % 2 === 0),   2.62, 0.04, 145, false, true);
    batchSpawn('f090_stall_warm.glb',   refStallRed.filter((_, i) => i % 2 === 1),   2.62, 0.04, 145, false, true);
    batchSpawn('f090_stall_green.glb',  refStallGreen.filter((_, i) => i % 2 === 0), 2.62, 0.04, 145, false, true);
    batchSpawn('f090_stall_warm_b.glb', refStallGreen.filter((_, i) => i % 2 === 1), 2.62, 0.04, 145, false, true);
    batchSpawn('f090_canvas_wagon.glb',       refCanvasWagon,     2.45, 0.03, 140, false, true);
    batchSpawn('f090_cart_crates.glb',        refCartGreen,       1.65, 0.03, 140, false, true);
    batchSpawn('f090_cart_sacks.glb',         refOpenWagonSacks,  1.65, 0.03, 105, false, true);
    batchSpawn('f090_cart_crates.glb',        refOpenWagonCrates, 1.65, 0.03, 105, false, true);
    batchSpawn('f090_cargo_sled.glb',         refCargoSled,       1.18, 0.03,  95, false, true);
    batchSpawn('f090_canvas_canopy.glb',      refCanopy.filter((_, i) => i % 2 === 0), 2.55, 0.05, 115, false, true);
    batchSpawn('f090_canvas_canopy_b.glb',    refCanopy.filter((_, i) => i % 2 === 1), 2.55, 0.05, 115, false, true);
    batchSpawn('f090_cafe_table_set.glb',     refCafeSet.filter((_, i) => i % 2 === 0), 1.03, 0.02, 95, false, true);
    batchSpawn('f090_cafe_round_set.glb',     refCafeSet.filter((_, i) => i % 2 === 1), 1.02, 0.02, 95, false, true);
    batchSpawn('f090_brazier_square.glb',     refHearthStove,     1.68, 0.04, 115, false, true);
    batchSpawn('f090_lamp_single_a.glb',      refLampSingle,      4.15, 0.04, 130, false, false);
    batchSpawn('f090_lamp_single_b.glb',      refLampBracket,     4.15, 0.04, 130, false, false);
    batchSpawn('f090_lamp_double.glb',        refLampDouble,      4.35, 0.04, 145, false, false);
    batchSpawn('f090_bench_rustic.glb',       refBenchRustic,     0.68, 0.03,  85, false, true);
    batchSpawn('f090_bench_armrest.glb',      refBenchArmrest,    1.04, 0.03,  85, false, true);
    batchSpawn('f090_crate_stack.glb',        refCrateClosed.filter((_, i) => i % 2 === 0), 1.18, 0.03, 80, false, true);
    batchSpawn('f090_sack_pile_a.glb',        refCrateClosed.filter((_, i) => i % 2 === 1), 0.95, 0.03, 80, false, true);
    batchSpawn('f090_crate_open.glb',         refCrateAjar.filter((_, i) => i % 2 === 0), 0.92, 0.03, 80, false, true);
    batchSpawn('f090_crate_open_b.glb',       refCrateAjar.filter((_, i) => i % 2 === 1), 1.08, 0.03, 80, false, true);
    batchSpawn('f090_barrel_single.glb',      refBarrelSingle,    1.08, 0.06,  85, false, true);
    batchSpawn('f090_barrel_rack.glb',        refBarrelSide,      1.05, 0.06,  80, false, true);
    batchSpawn('f090_barrel_stack.glb',       refBarrelStack,     2.08, 0.14,  90, false, true);
    batchSpawn('f090_brazier_square.glb',     refBrazierSquare,   1.68, 0.03, 115, false, true);
    batchSpawn('f090_brazier_tripod.glb',     refBrazierTripod,   1.58, 0.03, 110, false, true);
    batchSpawn('f090_brazier_stone.glb',      refBrazierStone,    1.22, 0.03, 110, false, true);
    batchSpawn('f090_notice_board_a.glb',     refNoticeBoard,     2.65, 0.04,  95, false, true);
    batchSpawn('f090_firewood_rack_a.glb',    refFirewoodNeat,    1.65, 0.03,  80, false, true);
    batchSpawn('f090_firewood_pile_b.glb',    refFirewoodPile,    0.88, 0.03,  80, false, true);
    batchSpawn('f090_stone_fountain.glb',     refStoneFountain,   4.55, 0.05, 175, false, true,  false, './models/colliders/f090_stone_fountain_col.glb');
    batchSpawn('f090_curved_planter_a.glb',   refCurvedPlanter,   null, 0.06, 165, true,  true,  false, './models/colliders/f090_curved_planter_a_col.glb');
    addSlimCylinderColliders(root, [...refLampSingle, ...refLampBracket, ...refLampDouble], 0.35, 3.0, slotRegistry);
    townLodUpdaters.push(spawnGlbLodInstanced(
      root,
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_wide.glb',
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_wide_lod1.glb',
      refPineWide,
      { targetHeight: 14.5, sinkY: 0.18, frostStrength: 0.0, lodDistance: 85.0, castShadow: false }
    ));
    townLodUpdaters.push(spawnGlbLodInstanced(
      root,
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy.glb',
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy_lod1.glb',
      refPineBushy,
      { targetHeight: 11.8, sinkY: 0.16, frostStrength: 0.0, lodDistance: 80.0, castShadow: false }
    ));
    addSlimCylinderColliders(root, [...refPineWide, ...refPineBushy], 0.45, 3.6, slotRegistry);

    for (const [arr, r] of [
      [refStallBlue, 2.2], [refStallRed, 2.2], [refStallGreen, 2.2],
      [refCanvasWagon, 2.5], [refCartGreen, 1.9], [refOpenWagonSacks, 1.9], [refOpenWagonCrates, 1.9],
      [refCargoSled, 1.8], [refCanopy, 2.4], [refCafeSet, 1.6], [refHearthStove, 1.4],
      [refLampSingle, 0.9], [refLampBracket, 0.9], [refLampDouble, 0.9],
      [refBenchRustic, 1.3], [refBenchArmrest, 1.4], [refCrateClosed, 1.1], [refCrateAjar, 1.1],
      [refBarrelSingle, 0.9], [refBarrelSide, 1.0], [refBarrelStack, 1.3],
      [refBrazierSquare, 1.4], [refBrazierTripod, 1.3], [refBrazierStone, 1.3],
      [refNoticeBoard, 1.5], [refFirewoodNeat, 1.3], [refFirewoodPile, 1.1],
      [refStoneFountain, 3.6], [refCurvedPlanter, 2.8], [refPineWide, 1.6], [refPineBushy, 1.5]
    ]) {
      for (const p of arr) refExternalOccupied.push({ x: p.x, z: p.z, r });
    }
    // 將 9B-EXT 全部街燈、暖爐、火盆、攤棚與餐桌燭火推進 0 Draw Call 全城暖冬 Lightmap G 通道！
    for (const lp of [...refLampSingle, ...refLampBracket, ...refLampDouble]) {
      roadPaintData.push({ type: 'warm_lamp', x: lp.x, z: lp.z, r: 12.6, intensity: 0.78 });
    }
    for (const fp of [...refHearthStove, ...refBrazierSquare, ...refBrazierTripod, ...refBrazierStone]) {
      roadPaintData.push({ type: 'warm_lamp', x: fp.x, z: fp.z, r: 11.2, intensity: 0.94 });
    }
    for (const sp of [...refStallBlue, ...refStallRed, ...refStallGreen, ...refCanopy]) {
      roadPaintData.push({ type: 'warm_lamp', x: sp.x, z: sp.z, r: 8.5, intensity: 0.56 });
    }
    for (const cp of refCafeSet) {
      roadPaintData.push({ type: 'warm_lamp', x: cp.x, z: cp.z, r: 6.4, intensity: 0.48 });
    }
  }

  // =========================================================================
  // 9C. Blender 5.3 精雕《立體切石塊連續 3D 路緣石壆》(f090_carved_curb_unit.glb) ＋ 街區矮石圍院與寫實松樹綠帶
  // （徹底替換先前程式擠出平滑白帶！以 1.20m 短節 3 塊寬倒角手工切石塊按 1.08m 密排＋實時貼坡傾角，首尾無縫、塊塊立體！）
  // =========================================================================
  const isNearDoorExitOrPlaza = (px, pz, exitClear = 3.2) => {
    for (const pl of plazaExclusions) {
      if (Math.hypot(px - pl.x, pz - pl.z) < pl.r + 1.0) return true;
    }
    for (let i = 0; i < doorExitAnchors.length; i++) {
      const a = doorExitAnchors[i];
      if (Math.hypot(px - a[0], pz - a[1]) < exitClear) return true;
    }
    return false;
  };

  {
    const carvedCurbPlacements = [];
    const pushCurbStrip = (samples) => {
      // 至少連續 5 節（~5.4m）才生成路沿石，徹底消除被路口／門前切碎的孤立單節路沿石！
      if (samples.length < 5) return;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const prev = i > 0 ? samples[i - 1] : s;
        const next = i < samples.length - 1 ? samples[i + 1] : s;
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const tLen = Math.hypot(tx, tz) || 1;
        // 切石單元沿 local +X 軸排列，rotY 使 +X 對齊切線 (tx, tz)，tiltZ 精準貼合上下坡斜率！
        const yaw = Math.atan2(-tz, tx);
        const slopePitch = Math.atan2(next.y - prev.y, tLen);
        carvedCurbPlacements.push({
          x: s.x,
          y: s.y,
          z: s.z,
          rotY: yaw,
          tiltZ: slopePitch
        });
      }
    };

    const isPointOpenForRoadCurb = (cx, cz, ownSegIdx) => {
      if (getGorgeFactor(cx, cz) > 0.015) return false;
      if (isNearDoorExitOrPlaza(cx, cz, 3.0)) return false;
      if (!isClearOfBuildings(cx, cz, 0.45)) return false;
      for (let ri = 0; ri < roadSegments.length; ri++) {
        if (ri === ownSegIdx) continue;
        const rs = roadSegments[ri];
        if (segmentDistToPoint(rs.ax, rs.az, rs.bx, rs.bz, cx, cz) < rs.halfW + 0.35) return false;
      }
      return true;
    };

    // (1) 全城一級主幹道與南御道雙側：每 1.08m 密排 Blender 1.20m 3 塊倒角切石單元（微咬合 12cm 零縫隙！）
    const allCurbPolylines = [royalSouthPromenade, ...mainStreets];
    const curbHalfWidths = [7.35, ...mainStreets.map(() => 4.28)];
    let segCounter = 0;
    for (let pi = 0; pi < allCurbPolylines.length; pi++) {
      const pts = allCurbPolylines[pi];
      const halfW = curbHalfWidths[pi];
      for (let si = 0; si < pts.length - 1; si++) {
        const ownIdx = segCounter++;
        const [ax, az] = pts[si];
        const [bx, bz] = pts[si + 1];
        const segL = Math.hypot(bx - ax, bz - az);
        if (segL < 8.0) continue;
        const dx = (bx - ax) / segL;
        const dz = (bz - az) / segL;
        const nx = -dz;
        const nz = dx;

        for (const side of [-1, 1]) {
          let run = [];
          for (let dCur = 3.2; dCur <= segL - 3.2; dCur += 1.08) {
            const cx = ax + dx * dCur + nx * side * halfW;
            const cz = az + dz * dCur + nz * side * halfW;
            if (isPointOpenForRoadCurb(cx, cz, ownIdx)) {
              run.push({ x: cx, y: getTerrainHeight(cx, cz), z: cz });
            } else {
              pushCurbStrip(run);
              run = [];
            }
          }
          pushCurbStrip(run);
        }
      }
    }

    // (2) 五大廣場外環圓弧：每 1.08m 密排 Blender 立體切石單元（在每條接入馬路處自動平滑斷開！）
    const plazaCurbRings = [
      ...TOWN_PLAZAS.map((p) => ({ x: p.mapX, z: -p.mapY, r: p.radiusM + 0.25 })),
      { x: 0, z: 528, r: 22.25 }
    ];
    for (const pl of plazaCurbRings) {
      const arcSteps = Math.max(64, Math.round((pl.r * Math.PI * 2) / 1.08));
      let run = [];
      for (let i = 0; i <= arcSteps; i++) {
        const ang = (i / arcSteps) * Math.PI * 2;
        const cx = pl.x + Math.cos(ang) * pl.r;
        const cz = pl.z + Math.sin(ang) * pl.r;
        let blocked = getGorgeFactor(cx, cz) > 0.015 || !isClearOfBuildings(cx, cz, 0.55);
        if (!blocked) {
          for (let ri = 0; ri < roadSegments.length; ri++) {
            const rs = roadSegments[ri];
            if (segmentDistToPoint(rs.ax, rs.az, rs.bx, rs.bz, cx, cz) < rs.halfW + 1.65) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked && isNearDoorExitOrPlaza(cx, cz, 3.6)) {
          // 僅對門前小徑出口放行（跳過 plazaExclusions 自身檢查）
          for (let di = 0; di < doorExitAnchors.length; di++) {
            const a = doorExitAnchors[di];
            if (Math.hypot(cx - a[0], cz - a[1]) < 3.6) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          run.push({ x: cx, y: getTerrainHeight(cx, cz), z: cz });
        } else {
          pushCurbStrip(run);
          run = [];
        }
      }
      pushCurbStrip(run);
    }

    // 南北分 4 區 GPU InstancedMesh 合批渲染（單材質、132 tris/節、155m 視距剔除，極輕量零掉幀！）
    const curbZones = [[], [], [], []];
    for (const c of carvedCurbPlacements) {
      curbZones[c.z > 620 ? 0 : c.z > 520 ? 1 : c.z > 420 ? 2 : 3].push(c);
    }
    for (const bucket of curbZones) {
      if (bucket.length === 0) continue;
      spawnGlbInstanced(root, './models/props/f090_carved_curb_unit.glb', bucket, {
        targetHeight: null,
        sinkY: 0.34,
        frostStrength: 0.0,
        envMapIntensity: 1.0,
        cullDistance: 110,
        castShadow: false
      });
    }
    // 石壆方案 A 補強：同為 12 tris 之 33° 雙坡梯形倒角條帶（底寬 0.72m、頂寬 0.26m、頂高 0.15m，法線 ny=0.838 >> 0.56，正斜慢走零卡頓！）
    if (carvedCurbPlacements.length > 0 && slotRegistry?.registerCollider) {
      const curbRampShape = new THREE.Shape();
      curbRampShape.moveTo(-0.36, 0);
      curbRampShape.lineTo(0.36, 0);
      curbRampShape.lineTo(0.13, 0.15);
      curbRampShape.lineTo(-0.13, 0.15);
      curbRampShape.closePath();
      const curbColGeo = new THREE.ExtrudeGeometry(curbRampShape, { depth: 1.16, bevelEnabled: false });
      curbColGeo.translate(0, 0, -0.58);
      curbColGeo.rotateY(Math.PI * 0.5); // 沿 local +X 延展 1.16m、Z 方向呈雙坡梯形
      const curbColInst = new THREE.InstancedMesh(curbColGeo, hiddenColliderMat, carvedCurbPlacements.length);
      curbColInst.visible = false;
      curbColInst.castShadow = false;
      curbColInst.receiveShadow = false;
      const curbDummy = new THREE.Object3D();
      for (let i = 0; i < carvedCurbPlacements.length; i++) {
        const c = carvedCurbPlacements[i];
        curbDummy.position.set(c.x, c.y, c.z);
        curbDummy.rotation.set(0, c.rotY, c.tiltZ);
        curbDummy.scale.setScalar(1);
        curbDummy.updateMatrix();
        curbColInst.setMatrixAt(i, curbDummy.matrix);
      }
      curbColInst.instanceMatrix.needsUpdate = true;
      curbColInst.computeBoundingSphere();
      curbColInst.matrixAutoUpdate = false;
      curbColInst.updateMatrix();
      curbColInst.userData.cameraBlocker = false; // 33° 石壆條帶不阻擋相機射線
      root.add(curbColInst);
      slotRegistry.registerCollider(curbColInst);
    }
  }

  // 紅線空地立體化：自動掃描主幹道旁大片空曠綠地（如麵包坊旁、西側大道兩側），鋪設優雅分段不規則砌石矮院牆＋額外寫實松樹與灌叢！
  const lowWallPlacements = [];
  const lawnSpruceExtras = [];
  for (let pi = 0; pi < mainStreets.length; pi++) {
    const pts = mainStreets[pi];
    for (let si = 0; si < pts.length - 1; si++) {
      const [ax, az] = pts[si];
      const [bx, bz] = pts[si + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      if (segL < 16.0) continue;
      const dx = (bx - ax) / segL;
      const dz = (bz - az) / segL;
      const nx = -dz;
      const nz = dx;
      const segYaw = Math.atan2(-dz, dx);

      for (const side of [-1, 1]) {
        for (let dCur = 9.0; dCur < segL - 9.0; dCur += 8.6) {
          // 檢查路側退縮 7.6m 處是否為大片空地（無房屋、無地標、無其他道路）
          const wx = ax + dx * dCur + nx * side * 7.6;
          const wz = az + dz * dCur + nz * side * 7.6;
          if (!isInsideTownSafeEnvelope(wx, wz)) continue;
          if (!isClearOfBuildings(wx, wz, 4.2)) continue;
          if (isNearDoorExitOrPlaza(wx, wz, 5.2)) continue;
          if (minDistToAnyRoad(wx, wz) < 2.2) continue;
          let tooCloseWall = false;
          for (const lw of lowWallPlacements) if (Math.hypot(wx - lw.x, wz - lw.z) < 6.4) { tooCloseWall = true; break; }
          if (tooCloseWall) continue;

          lowWallPlacements.push({
            x: wx,
            y: getTerrainHeight(wx, wz),
            z: wz,
            rotY: segYaw + (hRand() - 0.5) * 0.06
          });

          // 在矮石院牆後方 5.2m 的大片空地腹地補種寫實 Alpha-Card 覆雪冷杉，形成生氣勃勃的街邊松林小公園！
          const px = ax + dx * dCur + nx * side * 13.2;
          const pz = az + dz * dCur + nz * side * 13.2;
          if (isInsideTownSafeEnvelope(px, pz) && isClearOfBuildings(px, pz, 3.6) && minDistToAnyRoad(px, pz) > 2.4) {
            let nearTree = false;
            for (const t of lawnSpruceExtras) if (Math.hypot(px - t.x, pz - t.z) < 5.5) { nearTree = true; break; }
            for (const t of townSpruceSpots) if (Math.hypot(px - t.x, pz - t.z) < 5.5) { nearTree = true; break; }
            if (!nearTree && lawnSpruceExtras.length < 36) {
              lawnSpruceExtras.push({
                x: px,
                y: getTerrainHeight(px, pz),
                z: pz,
                rotY: hRand() * Math.PI * 2,
                scale: 0.85 + hRand() * 0.45
              });
            }
          }
        }
      }
    }
  }

  // 四大空白雪原生活化補實（轉移門東→麵包坊→酒館、浴場周邊、公會總部兩翼、西南三角區）＋ 4 座跨街拱門矮石護翼
  for (const [gx, gz, uy, ux] of [
    [0, 636, 0, 1],        // 轉移門北口拱門 (東西向護翼)
    [133, 567, -0.73, 0.68], // 鑄鐘坊大道拱門
    [-185, 534, 0.14, 0.99], // 雲帆倉棧大道拱門
    [0, 411, 0, 1]         // 北門壯行大道拱門
  ]) {
    const yaw = Math.atan2(-uy, ux);
    for (const side of [-1, 1]) {
      const wx = gx + ux * side * 7.6;
      const wz = gz + uy * side * 7.6;
      if (isClearOfBuildings(wx, wz, 2.0)) {
        lowWallPlacements.push({ x: wx, y: getTerrainHeight(wx, wz), z: wz, rotY: yaw });
      }
    }
  }
  const blankFieldSeeds = [
    [42, 668, 0.45], [48, 676, 0.25], [46, 696, -0.35], [54, 704, 0.15], // 轉移門東→麵包坊
    [-118, 534, 1.4], [-116, 548, 0.8], [-72, 548, -0.5],               // 浴場周邊
    [-34, 456, 0.2], [34, 456, -0.2], [-38, 444, 0.0], [38, 444, 0.0],  // 公會總部兩翼
    [-102, 650, 0.6], [-116, 668, 0.3], [-126, 682, -0.4]               // 西南三角區
  ];
  for (const [wx, wz, rotY] of blankFieldSeeds) {
    if (!isInsideTownSafeEnvelope(wx, wz) || !isClearOfBuildings(wx, wz, 2.8) || minDistToAnyRoad(wx, wz) < 1.8) continue;
    lowWallPlacements.push({ x: wx, y: getTerrainHeight(wx, wz), z: wz, rotY });
    const tx = wx + Math.cos(rotY) * 3.8;
    const tz = wz - Math.sin(rotY) * 3.8;
    if (isClearOfBuildings(tx, tz, 2.8) && minDistToAnyRoad(tx, tz) > 2.0) {
      lawnSpruceExtras.push({ x: tx, y: getTerrainHeight(tx, tz), z: tz, rotY: hRand() * Math.PI * 2, scale: 0.90 + hRand() * 0.32 });
    }
  }

  if (lowWallPlacements.length > 0) {
    // 升級為 C-01～C-03 三款 H3.5 覆雪矮石院牆輪播！
    spawnGlbInstanced(root, './models/props/f090_low_wall_a.glb', lowWallPlacements.filter((_, i) => i % 3 === 0), {
      targetHeight: 1.25, sinkY: 0.12, frostStrength: 0.0, cullDistance: 120, castShadow: false, collide: true
    });
    spawnGlbInstanced(root, './models/props/f090_low_wall_b.glb', lowWallPlacements.filter((_, i) => i % 3 === 1), {
      targetHeight: 1.25, sinkY: 0.12, frostStrength: 0.0, cullDistance: 120, castShadow: false, collide: true
    });
    spawnGlbInstanced(root, './models/props/f090_low_wall_c.glb', lowWallPlacements.filter((_, i) => i % 3 === 2), {
      targetHeight: 1.45, sinkY: 0.12, frostStrength: 0.0, cullDistance: 120, castShadow: false, collide: true
    });
  }

  // 全城民居牆根＋轉移門石壇轉角與花壇腳下 3D 積雪堆裙邊（柔和包覆 90° 硬角，消滅圖 6 尖硬方正接縫！）
  {
    const snowbankSkirtSpots = [];
    // （新版 HD v3.5 哥德轉移門石階已自帶自然積雪裙邊，不再外掛舊 25m 圓台雪條）
    // (B) 民居左右與背面牆根自然積雪堆
    for (let i = 0; i < houseEntries.length; i++) {
      const h = houseEntries[i];
      const sinY = Math.sin(h.rotY);
      const cosY = Math.cos(h.rotY);
      for (const side of [-1, 1]) {
        const sx = h.x + cosY * (h.w * 0.48 * side) - sinY * (h.d * 0.08);
        const sz = h.z - sinY * (h.w * 0.48 * side) - cosY * (h.d * 0.08);
        if (minDistToAnyRoad(sx, sz) > 1.35) {
          snowbankSkirtSpots.push({
            x: sx,
            y: getTerrainHeight(sx, sz) + 0.02,
            z: sz,
            rotY: h.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
            scaleXYZ: [Math.min(1.85, h.d * 0.19), 0.82 + (i % 3) * 0.16, 0.95]
          });
        }
      }
      const bx = h.x - sinY * (h.d * 0.49);
      const bz = h.z - cosY * (h.d * 0.49);
      if (minDistToAnyRoad(bx, bz) > 1.35) {
        snowbankSkirtSpots.push({
          x: bx,
          y: getTerrainHeight(bx, bz) + 0.02,
          z: bz,
          rotY: h.rotY + Math.PI,
          scaleXYZ: [Math.min(1.95, h.w * 0.21), 0.90 + ((i + 1) % 3) * 0.14, 1.05]
        });
      }
    }
    if (snowbankSkirtSpots.length > 0) {
      spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snowbank_a.glb', snowbankSkirtSpots, {
        preserveOriginY: true,
        sinkY: 0.0,
        frostStrength: 0.0,
        cullDistance: 95,
        castShadow: false
      });
    }

    // (C) B-03/B-04 城門與廣場入口守衛崗亭（石木方亭 ＋ 八角尖頂）
    const guardBoothASpots = [
      [-18.5, 318.0, 0.25], [18.5, 318.0, -0.25],
      [-28.0, 654.0, 0.45], [28.0, 654.0, -0.45]
    ].filter(([x, z]) => minDistToAnyRoad(x, z) > 1.8 && isClearOfBuildings(x, z, 2.2))
     .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale: 1.0 }));
    // 西門廣場精簡為 1 座守衛崗亭（[-172,560]）＋ 1 座郵亭（[-178,610]），移除重複崗亭 [-212,602]
    const guardBoothBSpots = [
      [-172.0, 560.0, 0.65],
      [-32.0, 384.0, 0.35], [32.0, 384.0, -0.35]
    ].filter(([x, z]) => minDistToAnyRoad(x, z) > 1.8 && isClearOfBuildings(x, z, 2.2))
     .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale: 1.0 }));
    if (guardBoothASpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_guard_booth_a.glb', guardBoothASpots, {
        targetHeight: 4.20, sinkY: 0.12, frostStrength: 0.0, cullDistance: 165, castShadow: false,
        colliderUrl: './models/colliders/f090_guard_booth_a_col.glb'
      });
    }
    if (guardBoothBSpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_guard_booth_b.glb', guardBoothBSpots, {
        targetHeight: 6.20, sinkY: 0.14, frostStrength: 0.0, cullDistance: 175, castShadow: false,
        colliderUrl: './models/colliders/f090_guard_booth_b_col.glb'
      });
    }

    // (D) B-05/B-06 民居庭院柴房工具棚（嚴格避讓道路與建築，為民居後院／側院增添生活氣息！）
    const woodshedASpots = [];
    const woodshedBSpots = [];
    for (let i = 0; i < houseEntries.length && (woodshedASpots.length + woodshedBSpots.length) < 20; i += 3) {
      const h = houseEntries[i];
      const sinY = Math.sin(h.rotY);
      const cosY = Math.cos(h.rotY);
      const side = (i % 2 === 0) ? 1 : -1;
      const wx = h.x + cosY * (h.w * 0.5 + 2.8) * side;
      const wz = h.z - sinY * (h.w * 0.5 + 2.8) * side;
      if (minDistToAnyRoad(wx, wz) > 2.8 && isClearOfBuildings(wx, wz, 2.5)) {
        const spot = { x: wx, y: getTerrainHeight(wx, wz), z: wz, rotY: h.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), scale: 0.92 + (i % 3) * 0.08 };
        if (woodshedASpots.length <= woodshedBSpots.length) woodshedASpots.push(spot);
        else woodshedBSpots.push(spot);
      }
    }
    if (woodshedASpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_woodshed_a.glb', woodshedASpots, {
        targetHeight: 2.95, sinkY: 0.10, frostStrength: 0.0, cullDistance: 140, castShadow: false, collide: true
      });
    }
    if (woodshedBSpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_woodshed_b.glb', woodshedBSpots, {
        targetHeight: 2.75, sinkY: 0.10, frostStrength: 0.0, cullDistance: 140, castShadow: false, collide: true
      });
    }

    // (E) B-07 社區公用麵包烤爐亭（全城民居社區分散最多 3 座，彼此間距 > 45m，另 1 座已綁死在麵包坊側院）
    const ovenSpots = [];
    for (let i = 2; i < houseEntries.length && ovenSpots.length < 3; i += 7) {
      const h = houseEntries[i];
      const sinY = Math.sin(h.rotY);
      const cosY = Math.cos(h.rotY);
      const ox = h.x + sinY * (h.d * 0.5 + 3.8);
      const oz = h.z + cosY * (h.d * 0.5 + 3.8);
      const farEnough = ovenSpots.every((p) => Math.hypot(p.x - ox, p.z - oz) > 45.0)
        && Math.hypot(ox, oz - 528) > 36.0;
      if (farEnough && minDistToAnyRoad(ox, oz) > 2.0 && isClearOfBuildings(ox, oz, 2.8)) {
        ovenSpots.push({ x: ox, y: getTerrainHeight(ox, oz), z: oz, rotY: h.rotY, scale: 1.0 });
        extraLifeGlowAnchors.push([ox, getTerrainHeight(ox, oz) + 1.4, oz, 10.5, 0xff8228]);
      }
    }
    if (ovenSpots.length > 0) {
      for (const p of ovenSpots) refExternalOccupied.push({ x: p.x, z: p.z, r: 2.5 });
      spawnGlbInstanced(root, './models/props/f090_communal_oven.glb', ovenSpots, {
        targetHeight: 3.60, sinkY: 0.12, frostStrength: 0.0, cullDistance: 155, castShadow: false, collide: true,
        colliderUrl: './models/colliders/f090_communal_oven_col.glb'
      });
    }

    // (F) B-08 信鴿與飛空艇郵政小屋（三大廣場外環顯眼處各 1 座，面向廣場中心）
    const postKioskSpots = [
      [30.5, 670.0, Math.atan2(0 - 30.5, 686 - 670.0)],
      [38.0, 342.0, Math.atan2(0 - 38.0, 355 - 342.0)],
      [-178.0, 610.0, Math.atan2(-192 - (-178.0), 582 - 610.0)]
    ].filter(([x, z]) => isClearOfBuildings(x, z, 2.4))
     .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale: 1.0 }));
    if (postKioskSpots.length > 0) {
      for (const p of postKioskSpots) refExternalOccupied.push({ x: p.x, z: p.z, r: 2.2 });
      spawnGlbInstanced(root, './models/props/f090_post_office_kiosk.glb', postKioskSpots, {
        targetHeight: 5.60, sinkY: 0.12, frostStrength: 0.0, cullDistance: 175, castShadow: false, collide: true,
        colliderUrl: './models/colliders/f090_post_office_kiosk_col.glb'
      });
    }
  }
  if (lawnSpruceExtras.length > 0) {
    townLodUpdaters.push(spawnGlbLodInstanced(
      root,
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy.glb',
      '../../shared/winter-christmas-pack/props/f090_alpine_pine_bushy_lod1.glb',
      lawnSpruceExtras,
      { targetHeight: 12.8, sinkY: 0.18, frostStrength: 0.0, lodDistance: 80.0, castShadow: false }
    ));
    addSlimCylinderColliders(root, lawnSpruceExtras, 0.45, 3.6, slotRegistry);
  }

  // 牆腳寫實 Alpha-Card 覆雪針葉灌叢（沿民居牆角、冷杉腳下與矮石院牆邊鋪設 ~115 叢！）
  const townBushSpots = [];
  for (let i = 0; i < houseEntries.length && townBushSpots.length < 70; i += 2) {
    const h = houseEntries[i];
    const side = i % 4 === 0 ? 1 : -1;
    const cosY = Math.cos(h.rotY);
    const sinY = Math.sin(h.rotY);
    const bx = h.x + sinY * (h.d * 0.44) + cosY * (h.w * 0.52 * side);
    const bz = h.z + cosY * (h.d * 0.44) - sinY * (h.w * 0.52 * side);
    if (minDistToAnyRoad(bx, bz) < 0.35 || getGorgeFactor(bx, bz) > 0.015) continue;
    townBushSpots.push({
      x: bx,
      y: getTerrainHeight(bx, bz),
      z: bz,
      rotY: hRand() * Math.PI * 2,
      scale: 0.78 + hRand() * 0.55
    });
  }
  for (const t of [...townSpruceSpots.slice(0, 22), ...lawnSpruceExtras.slice(0, 24)]) {
    const ang = hRand() * Math.PI * 2;
    const bx = t.x + Math.cos(ang) * 2.2;
    const bz = t.z + Math.sin(ang) * 2.2;
    if (minDistToAnyRoad(bx, bz) > 0.6) {
      townBushSpots.push({
        x: bx,
        y: getTerrainHeight(bx, bz),
        z: bz,
        rotY: hRand() * Math.PI * 2,
        scale: 0.72 + hRand() * 0.48
      });
    }
  }
  // I-05～I-07 三款覆雪常綠灌木輪播（球形／寬扁低叢／紅果冬青！）
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snow_bush_a.glb', townBushSpots.filter((_, i) => i % 3 === 0), {
    targetHeight: 1.18, sinkY: 0.06, frostStrength: 0.0, cullDistance: 90, castShadow: false
  });
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snow_bush_b.glb', townBushSpots.filter((_, i) => i % 3 === 1), {
    targetHeight: 0.68, sinkY: 0.05, frostStrength: 0.0, cullDistance: 90, castShadow: false
  });
  spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snow_bush_c.glb', townBushSpots.filter((_, i) => i % 3 === 2), {
    targetHeight: 0.98, sinkY: 0.06, frostStrength: 0.0, cullDistance: 90, castShadow: false
  });

  // 補齊轉移門／鐘樓廣場中景白雪空地民居生活層次（成對木柵欄＋紅果冬青＋矮壯幼松），並柔化浴場彎道與星火正南空白雪地
  {
    const yardFenceASpots = [];
    const yardFenceBSpots = [];
    const yardHollySpots = [];
    const yardYoungPineSpots = [];
    const isNearCenterPlazas = (x, z) => {
      const dTp = Math.hypot(x, z - 686);
      const dCk = Math.hypot(x, z - 528);
      return (dTp > 32 && dTp < 145) || (dCk > 22 && dCk < 135);
    };
    for (let i = 0; i < houseEntries.length; i++) {
      const h = houseEntries[i];
      if (!isNearCenterPlazas(h.x, h.z)) continue;
      const cosY = Math.cos(h.rotY);
      const sinY = Math.sin(h.rotY);
      for (const side of [-1, 1]) {
        const fx = h.x + cosY * (h.w * 0.56 + 1.8) * side + sinY * (h.d * 0.16);
        const fz = h.z - sinY * (h.w * 0.56 + 1.8) * side + cosY * (h.d * 0.16);
        if (minDistToAnyRoad(fx, fz) > 1.85 && isClearOfBuildings(fx, fz, 1.4) && getGorgeFactor(fx, fz) < 0.015) {
          const spot = { x: fx, y: getTerrainHeight(fx, fz), z: fz, rotY: h.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), scale: 0.96 };
          if ((i + (side > 0 ? 1 : 0)) % 2 === 0) yardFenceASpots.push(spot);
          else yardFenceBSpots.push(spot);
          // 柵欄端點補一叢紅果冬青灌木
          const hx = fx + cosY * 1.6 * side;
          const hz = fz - sinY * 1.6 * side;
          if (minDistToAnyRoad(hx, hz) > 1.35 && isClearOfBuildings(hx, hz, 0.9)) {
            yardHollySpots.push({ x: hx, y: getTerrainHeight(hx, hz), z: hz, rotY: hRand() * Math.PI * 2, scale: 0.92 + hRand() * 0.32 });
          }
        }
      }
      // 民居側後方補矮壯幼松
      const px = h.x - cosY * (h.w * 0.55 + 3.4) * (i % 2 === 0 ? 1 : -1) - sinY * (h.d * 0.25);
      const pz = h.z + sinY * (h.w * 0.55 + 3.4) * (i % 2 === 0 ? 1 : -1) - cosY * (h.d * 0.25);
      if (minDistToAnyRoad(px, pz) > 2.0 && isClearOfBuildings(px, pz, 1.8) && getGorgeFactor(px, pz) < 0.015) {
        yardYoungPineSpots.push({ x: px, y: getTerrainHeight(px, pz), z: pz, rotY: hRand() * Math.PI * 2, scale: 0.85 + hRand() * 0.35 });
      }
    }
    // 大浴場前彎道左側軟奶油雪堆＋紅果冬青收邊，以及星火大酒館正南空白雪地過渡
    const bathEdgeBanks = [
      [-74.0, 557.2, 0.35, 1.15, 0.95],
      [-68.8, 559.0, 0.22, 1.05, 0.88]
    ].filter(([x, z]) => isClearOfBuildings(x, z, 1.1))
     .map(([x, z, rotY, sx, sy]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scaleXYZ: [sx, sy, 0.95] }));
    if (bathEdgeBanks.length > 0) {
      spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snowbank_b.glb', bathEdgeBanks, {
        preserveOriginY: true, sinkY: 0.05, frostStrength: 0.0, cullDistance: 120, castShadow: false
      });
    }
    for (const [bx, bz, sc] of [[-71.2, 558.4, 1.05], [-66.5, 559.6, 0.92], [53.2, 601.5, 1.08], [62.8, 604.2, 1.02]]) {
      if (minDistToAnyRoad(bx, bz) > 1.25 && isClearOfBuildings(bx, bz, 1.0)) {
        yardHollySpots.push({ x: bx, y: getTerrainHeight(bx, bz), z: bz, rotY: hRand() * Math.PI * 2, scale: sc });
      }
    }
    for (const [px, pz, sc] of [[50.8, 605.5, 1.05], [66.5, 608.0, 0.95], [-19.5, 650.5, 0.92], [22.5, 646.0, 0.98]]) {
      if (minDistToAnyRoad(px, pz) > 1.8 && isClearOfBuildings(px, pz, 1.6)) {
        yardYoungPineSpots.push({ x: px, y: getTerrainHeight(px, pz), z: pz, rotY: hRand() * Math.PI * 2, scale: sc });
      }
    }
    for (const [fx, fz, ry] of [[56.2, 602.8, 0.35], [59.8, 604.1, 0.35]]) {
      if (minDistToAnyRoad(fx, fz) > 1.6 && isClearOfBuildings(fx, fz, 1.1)) {
        yardFenceASpots.push({ x: fx, y: getTerrainHeight(fx, fz), z: fz, rotY: ry, scale: 0.95 });
      }
    }
    if (yardFenceASpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_timber_fence_a.glb', yardFenceASpots, {
        targetHeight: 1.24, sinkY: 0.06, frostStrength: 0.0, cullDistance: 120, castShadow: false, collide: true
      });
    }
    if (yardFenceBSpots.length > 0) {
      spawnGlbInstanced(root, './models/props/f090_timber_fence_b.glb', yardFenceBSpots, {
        targetHeight: 1.24, sinkY: 0.06, frostStrength: 0.0, cullDistance: 120, castShadow: false, collide: true
      });
    }
    if (yardHollySpots.length > 0) {
      spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snow_bush_c.glb', yardHollySpots, {
        targetHeight: 1.02, sinkY: 0.06, frostStrength: 0.0, cullDistance: 115, castShadow: false
      });
    }
    if (yardYoungPineSpots.length > 0) {
      townLodUpdaters.push(spawnGlbLodInstanced(
        root,
        '../../shared/winter-christmas-pack/props/f090_alpine_pine_young.glb',
        '../../shared/winter-christmas-pack/props/f090_alpine_pine_young_lod1.glb',
        yardYoungPineSpots,
        { targetHeight: 5.6, sinkY: 0.14, frostStrength: 0.0, lodDistance: 72.0, castShadow: false }
      ));
    }
  }

  // I-16 可愛覆雪大雪人（紅圍巾木桶帽彩蛋，轉移門內環雪人移至石壆外側雪地！）
  const snowmanSpots = [
    [44.5, 699.0, -2.35],
    [-44.0, 622.0, 0.85],
    [-34.0, 368.0, 1.15]
  ].filter(([x, z]) => isClearOfBuildings(x, z, 1.6))
   .map(([x, z, rotY]) => ({ x, y: getTerrainHeight(x, z), z, rotY, scale: 1.0 }));
  if (snowmanSpots.length > 0) {
    spawnGlbInstanced(root, '../../shared/winter-christmas-pack/props/f090_snowman.glb', snowmanSpots, {
      targetHeight: 1.68, sinkY: 0.06, frostStrength: 0.0, cullDistance: 135, castShadow: false, collide: true
    });
  }

  // 彙整全城既有 props 全局避障表傳給 buildTownCozyDressing，杜絕攤位與既有物件穿模疊放
  const externalOccupied = [...refExternalOccupied];
  for (const [arr, r] of [
    [barrelSpots, 1.0], [crateSpots, 1.1], [foundryCrateSpots, 1.2], [stoveSpots, 1.3],
    [outdoorTableSpots, 1.6], [woodBenchSpots, 1.4], [toolboxSpots, 1.1], [steamPipeSpots, 1.4],
    [industrialLampSpots, 0.9], [fountainSpots, 3.6], [wellSpots, 2.0], [signpostSpots, 1.0],
    [brazierPlacements, 1.4], [streetLampSpots, 0.9], [planterSpots, 1.1], [marketCartSpots, 2.0],
    [smithSpots, 2.0], [barometerSpots, 1.1], [bannerSpots, 1.0], [sledSpots, 1.8],
    [firewoodSpots, 1.3], [townSpruceSpots, 1.6], [townTallPineSpots, 1.8],
    [lawnSpruceExtras, 1.6], [snowmanSpots, 1.3]
  ]) {
    for (const p of arr) externalOccupied.push({ x: p.x, z: p.z, r });
  }

  // 整合桌面版 Gemini App 產出之 20 件「阿爾卑斯暖冬生活氣息」六大街區獨立佈景模組（自動推進 roadPaintData 暖冬光池！）
  buildTownCozyDressing(root, {
    getTerrainHeight,
    getGorgeFactor,
    roadPaintData,
    isClearOfBuildings,
    minDistToAnyRoad,
    externalOccupied,
    slotRegistry
  });

  // (6) 煙囪嫋嫋輕煙＆地下蒸汽暖氣排氣口白霧 GPU 粒子系統（1 Draw Call，賦予整座冰雪山城真實呼吸感！）
  const smokeSources = [
    [68, 565, 21.5, 1.45],   // 星火大酒館主煙囪
    [168, 540, 17.5, 1.85],  // 白鋼鑄鐘坊鍛爐高煙囪
    [-94, 536.4, 21.2, 2.65],  // 雲霧暖湯大浴場穹頂蒸汽排氣頂（精準對齊穹頂中心！）
    [-81.8, 536.8, 1.2, 2.35], // 雲霧大浴場正門北側溫泉地熱霧口
    [-79.0, 545.6, 1.2, 2.35], // 雲霧大浴場正門南側溫泉地熱霧口
    [-78.8, 541.2, 0.8, 2.05], // 雲霧大浴場正門前庭低空溫熱白霧
    [76, 682, 12.2, 1.25],   // 89 層高壓麵包坊烤爐煙囪
    [0, 445, 17.0, 1.15],    // 公會聯合前哨壁爐
    [-66, 618, 12.0, 1.05],  // 天橋提燈茶座
    [-94, 396, 11.8, 1.05]   // 北門藥鋪暖爐
  ].map(([x, z, hOff, scale]) => [x, getTerrainHeight(x, z) + hOff, z, scale]);

  for (let i = 0; i < houseEntries.length && smokeSources.length < 30; i += 6) {
    const h = houseEntries[i];
    smokeSources.push([h.x + (hRand() - 0.5) * 2.2, h.y + h.h * 0.92, h.z + (hRand() - 0.5) * 2.2, 0.82]);
  }
  for (const sv of steamVentAnchors) smokeSources.push(sv);

  const puffsPerSource = 20;
  const totalSmokePuffs = smokeSources.length * puffsPerSource;
  const smokeOrigin = new Float32Array(totalSmokePuffs * 3);
  const smokeSeed = new Float32Array(totalSmokePuffs * 3); // [phase, riseHeight, puffSize]
  let sIdx = 0;
  for (const [sx, sy, sz, sc] of smokeSources) {
    const isChimney = sc > 0.75;
    for (let k = 0; k < puffsPerSource; k++) {
      smokeOrigin[sIdx * 3] = sx + (hRand() - 0.5) * (isChimney ? 1.45 : 0.72);
      smokeOrigin[sIdx * 3 + 1] = sy + (hRand() - 0.5) * 0.25;
      smokeOrigin[sIdx * 3 + 2] = sz + (hRand() - 0.5) * (isChimney ? 1.45 : 0.72);
      smokeSeed[sIdx * 3] = (k / puffsPerSource) + hRand() * 0.11;
      smokeSeed[sIdx * 3 + 1] = (isChimney ? 10.6 : 2.6) * sc;
      smokeSeed[sIdx * 3 + 2] = (isChimney ? 3.5 : 1.35) * sc;
      sIdx++;
    }
  }

  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 64;
  smokeCanvas.height = 64;
  const sctx = smokeCanvas.getContext('2d');
  const sGrad = sctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  // 極柔羽化漸層＋低單顆不透明度，徹底消除「實心白色乒乓球排隊」感
  sGrad.addColorStop(0.0, 'rgba(222, 234, 248, 0.24)');
  sGrad.addColorStop(0.32, 'rgba(204, 218, 238, 0.15)');
  sGrad.addColorStop(0.68, 'rgba(186, 204, 228, 0.05)');
  sGrad.addColorStop(1.0, 'rgba(176, 194, 220, 0.0)');
  sctx.fillStyle = sGrad;
  sctx.fillRect(0, 0, 64, 64);
  const smokeTex = new THREE.CanvasTexture(smokeCanvas);
  smokeTex.colorSpace = THREE.SRGBColorSpace;

  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokeOrigin, 3));
  smokeGeo.setAttribute('aSmokeSeed', new THREE.BufferAttribute(smokeSeed, 3));
  const smokeUniforms = {
    uTime: { value: 0 },
    uMap: { value: smokeTex }
  };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: smokeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSmokeSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        float life = fract(aSmokeSeed.x + uTime * 0.062);
        float rise = life * aSmokeSeed.y;
        float ph = aSmokeSeed.x * 37.3 + position.x * 0.71 + position.z * 0.53;
        float swirlX = sin(uTime * 0.55 + ph) * 1.65 + cos(ph * 1.7 + life * 2.4) * 1.15;
        float swirlZ = cos(uTime * 0.48 + ph * 1.2) * 1.45 + sin(ph * 1.3 + life * 2.1) * 1.05;
        float driftX = life * life * (aSmokeSeed.y * 0.42) + swirlX * (0.28 + life * 1.25);
        float driftZ = -life * (aSmokeSeed.y * 0.18) + swirlZ * (0.28 + life * 1.15);
        vec3 wp = position + vec3(driftX, rise, driftZ);
        vec4 mvPos = modelViewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(12.0, -mvPos.z);
        vAlpha = smoothstep(0.0, 0.24, life) * (1.0 - smoothstep(0.42, 1.0, life)) * (1.0 - smoothstep(220.0, 380.0, dist));
        // 粒子尺寸放大 ~2.4× 並隨生命週期大幅膨脹重疊，融合成連續半透明寒煙
        gl_PointSize = clamp((aSmokeSeed.z * (1.45 + life * 3.15)) * (520.0 / dist), 16.0, 178.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        // 單顆最終 opacity 壓低至 ~0.07–0.11，交疊成輕柔連續霧氣
        float a = tex.a * vAlpha * 0.46;
        if (a < 0.004) discard;
        gl_FragColor = vec4(tex.rgb, a);
      }
    `
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.name = 'f090_town_chimney_smoke_and_steam';
  smokePoints.frustumCulled = false;
  root.add(smokePoints);

  // （已依層主審美定案徹底移除無立柱懸空跨街串燈 festoonSpans 與漂浮假橘紅光球點雲 f090_town_warm_lantern_halos，
  //   全城光影 100% 由帶真實 3D 燈柱的發光歐式街燈、建築暖窗、火盆暖爐與動態點光源池呈現！）

  // 12 盞全域動態浴場級真物理琥珀暖光池（自動吸附玩家周邊最近的地標屋簷／火盆／路燈並帶低頻爐火呼吸微閃！）
  const POINT_LIGHT_POOL_SIZE = 12;
  const pointLightPool = [];
  for (let i = 0; i < POINT_LIGHT_POOL_SIZE; i++) {
    const pl = new THREE.PointLight(0xff8424, 0.0, 28.0, 1.48);
    pl.position.set(0, -100, 0);
    pl.userData._baseIntensity = 0;
    pl.userData._flickerAmp = 0.04;
    pl.userData._phase = i * 1.93;
    root.add(pl);
    pointLightPool.push(pl);
  }
  let lastLightCamX = 1e9;
  let lastLightCamZ = 1e9;
  let lastLightStrength = -1;

  function updateDynamicPointLightPool(cameraPos, lanternStrength, elapsed) {
    if (!cameraPos || dynamicLightAnchors.length === 0) return;
    const dx = cameraPos.x - lastLightCamX;
    const dz = cameraPos.z - lastLightCamZ;
    const needResort = dx * dx + dz * dz >= 16.0 || Math.abs(lanternStrength - lastLightStrength) >= 0.04;

    if (needResort) {
      lastLightCamX = cameraPos.x;
      lastLightCamZ = cameraPos.z;
      lastLightStrength = lanternStrength;

      const scored = dynamicLightAnchors.map((a) => {
        const d2 = (a.x - cameraPos.x) ** 2 + (a.y - cameraPos.y) ** 2 + (a.z - cameraPos.z) ** 2;
        return { a, d2, score: d2 - (a.priorityBoost || 0) };
      });
      scored.sort((u, v) => u.score - v.score);

      const strengthScale = 0.36 + lanternStrength * 1.15;
      for (let i = 0; i < POINT_LIGHT_POOL_SIZE; i++) {
        const pl = pointLightPool[i];
        const pick = scored[i];
        if (!pick || pick.d2 > 180 * 180) {
          pl.userData._baseIntensity = 0;
          pl.intensity = 0;
          continue;
        }
        pl.color.setHex(pick.a.color);
        pl.position.set(pick.a.x, pick.a.y, pick.a.z);
        pl.distance = pick.a.distance;
        pl.decay = pick.a.decay;
        pl.userData._baseIntensity = pick.a.intensity * strengthScale;
        // 火盆與鍛爐（偏深橘紅或低高度）呼吸振幅 ±8%，屋簷／街燈柔和 ±3.5%
        pl.userData._flickerAmp = pick.a.y < 14.0 && pick.a.distance <= 22.0 ? 0.08 : 0.035;
      }
    }

    // 零成本低頻雙正弦爐火呼吸微閃
    for (let i = 0; i < POINT_LIGHT_POOL_SIZE; i++) {
      const pl = pointLightPool[i];
      const base = pl.userData._baseIntensity;
      if (base <= 0.001) {
        pl.intensity = 0;
        continue;
      }
      const ph = pl.userData._phase;
      const amp = pl.userData._flickerAmp;
      const flicker = 1.0 + (Math.sin(elapsed * 3.1 + ph) * 0.65 + Math.sin(elapsed * 5.7 + ph * 1.7) * 0.35) * amp;
      pl.intensity = base * flicker;
    }
  }

  function update(elapsed, lanternStrength = 1.0, cameraPos = null) {
    smokeUniforms.uTime.value = elapsed;
    if (cameraPos) {
      for (let i = 0; i < townLodUpdaters.length; i++) {
        townLodUpdaters[i].update(cameraPos);
      }
      updateDynamicPointLightPool(cameraPos, lanternStrength, elapsed);
    }
  }

  return { root, houseCount: hCount, roadPaintData, update };
}
