/**
 * 第 90 層《蒼穹迴廊》— 8 人擴編《斷拱守風營》、上古墜落斷裂巨齒輪、破碎星象石環、外環殘塔與寒松林帶 (Pass 6)
 *
 * Pass 6 城外豐富度與世界觀敘事全面升級（嚴守「不設喧鬧村莊」紅線，以中尺度遺蹟與地貌徹底消除大圓盤空曠感）：
 * 1. 微地標 #1《斷拱守風營》擴編至 8 人前哨駐營規模 (64×54m)：
 *    - L 型雙跨巨型神殿斷拱防風屏障 + 半圈乾砌防風石垣；
 *    - 7 座營帳石棚組合（1 座大型星圖測繪指揮主石棚 + 4 頂雙人重帆布斜脊防寒行軍帳篷 + 2 座裝備雪橇與糧草遮棚）；
 *    - 中央 8 人圍坐石木長凳圈、大篝火三腳鐵架熱湯吊鍋、武器插架、補給雪橇木箱堆與營口雙警戒火盆燈柱。
 * 2. 天地機械呼應：3 處半埋入荒原岩雪的「上古墜落斷裂冷白鋼巨齒輪殘骸」（R=20m~25m 斜插雪嶺）。
 * 3. 中尺度上古神殿遺址：2 座下沉式《破碎星象石環廣場 & 折斷日晷巨針》 + 西荒原《上古三拱石斷橋》。
 * 4. 外環邊界收緊：沿 750–775m《外環星海懸廊》斷續排布崩塌崖邊古石護牆與 5 座無人半塌圓石瞭望殘塔。
 * 5. 植被與前線動線敘事：擴展為 32 處順應斷層山谷蔓延的高低錯落寒松林帶（12–15m 大松 + 4–7m 幼松 + 覆雪矮灌木），
 *    並沿城外古道設置先鋒攻略組「三層疊石指路石堆 & 防風微光引路鐵燈」（全數 InstancedMesh 批次渲染）。
 */

import * as THREE from 'three';
import { METRICS, OUTSKIRTS_AND_BOSS_SLOTS } from '../config/world-data.js';
import { getGorgeFactor, getTerrainHeight } from '../engine/terrain-collision.js';
import { injectClayShader } from '../engine/asset-slots.js';
import { spawnGlbClones, spawnGlbInstanced } from '../engine/glb-batch-spawner.js';
import { createOverlookStonePavingMaterial } from './hero-south-overlook.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToSegment2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz || 1e-6;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

const _outskirtsShadowProxyMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false
});

function makeOutskirtsShadowCollider(geo) {
  const m = new THREE.Mesh(geo, _outskirtsShadowProxyMat);
  m.castShadow = true;
  m.receiveShadow = false;
  return m;
}

function buildResonanceGateProxy(
  container,
  slotRegistry,
  width = 24.0,
  height = 14.0,
  depth = 6.0,
  { addFlankWalls = false } = {}
) {
  const mats = slotRegistry.materials;
  const clearOpening = 6.4;
  const pillarW = (width - clearOpening) * 0.5;

  // 低模雙門墩保留作為軟陰影代理，物理碰撞全面升級為 100% 貼身純幾何 Trimesh 碰撞殼（中央 6.4m 拱門暢通無阻！）
  for (const side of [-1, 1]) {
    const pCol = makeOutskirtsShadowCollider(new THREE.BoxGeometry(pillarW, height + 2.0, depth));
    pCol.position.set(side * (clearOpening * 0.5 + pillarW * 0.5), height * 0.5, 0);
    container.add(pCol);

    if (addFlankWalls) {
      const flankSegments = [
        { ox: width * 0.5 + 5.4, w: 11.2, h: 9.6, d: 4.2 },
        { ox: width * 0.5 + 15.8, w: 10.4, h: 7.4, d: 3.6 },
        { ox: width * 0.5 + 25.0, w: 8.8, h: 5.2, d: 3.2 }
      ];
      for (const seg of flankSegments) {
        const sink = 5.0;
        const wGeo = new THREE.BoxGeometry(seg.w, seg.h + sink, seg.d);
        wGeo.translate(side * seg.ox, (seg.h - sink) * 0.5, 0);
        container.add(slotRegistry.makeBlockMesh(wGeo, mats.stone));
      }
      const ruinPillar = new THREE.BoxGeometry(4.4, 11.2 + 5.0, 4.8);
      ruinPillar.translate(side * (width * 0.5 + 10.8), (11.2 - 5.0) * 0.5, 0);
      container.add(slotRegistry.makeBlockMesh(ruinPillar, mats.monument));
    }
  }

  // 掛載 2K 原生 PBR《雙峰白石 & 青銅雙星盤咬合齒輪共鳴門》.glb ＋ 100% 貼身 Trimesh 碰撞殼！
  spawnGlbClones(container, './models/landmarks/f090_resonance_gate.glb', [{ x: 0, y: 0, z: 0 }], {
    targetHeight: height + 4.5,
    sinkY: 0.78,
    frostStrength: 0.22,
    envMapIntensity: 1.25,
    castShadow: false,
    colliderUrl: './models/colliders/f090_resonance_gate_col.glb'
  });
}

/** 建立低矮斜頂背風石棚 */
function addLowStoneShelter(parent, slotRegistry, mats, x, z, w, h, d, rotY, hasGlow = true) {
  const hut = new THREE.Group();
  hut.position.set(x, 0, z);
  hut.rotation.y = rotY;

  const wallH = h * 0.62;
  const bodyGeo = new THREE.BoxGeometry(w, wallH + 1.4, d);
  bodyGeo.translate(0, (wallH - 1.4) * 0.5, 0);
  hut.add(slotRegistry.makeBlockMesh(bodyGeo, mats.stone));

  const roofGeo = new THREE.BoxGeometry(w + 1.1, 0.55, d + 1.2);
  roofGeo.rotateX(0.22);
  roofGeo.translate(0, wallH + 0.35, 0.15);
  hut.add(slotRegistry.makeBlockMesh(roofGeo, mats.traversal));

  if (hasGlow) {
    const doorGlow = new THREE.BoxGeometry(1.25, 1.85, 0.25);
    doorGlow.translate(0, 0.92, d * 0.5 + 0.06);
    hut.add(new THREE.Mesh(doorGlow, mats.warmEmissive));
  }

  parent.add(hut);
}

/** 建立雙人重帆布斜脊防寒行軍帳篷（A-Frame Heavy Expedition Tent，供 8 人前哨駐營使用） */
function addExpeditionTent(parent, slotRegistry, mats, canvasMat, x, z, w, h, len, rotY) {
  const tent = new THREE.Group();
  tent.position.set(x, 0, z);
  tent.rotation.y = rotY;

  // 壓艙防風矮石基圈
  const skirtGeo = new THREE.BoxGeometry(w + 0.5, 0.8, len + 0.4);
  skirtGeo.translate(0, 0.1, 0);
  tent.add(slotRegistry.makeBlockMesh(skirtGeo, mats.stone));

  // 雙斜脊重帆布帳體（梯形底 + 陡三角頂防積雪壓垮）
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, 0.35);
  shape.lineTo(w * 0.5, 0.35);
  shape.lineTo(w * 0.42, 1.15);
  shape.lineTo(0, h);
  shape.lineTo(-w * 0.42, 1.15);
  shape.closePath();

  const tentGeo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  tentGeo.translate(0, 0, -len * 0.5);
  tent.add(slotRegistry.makeBlockMesh(tentGeo, canvasMat));

  // 頂部冷鋼抗風脊樑桿與前後突出帳柱
  const ridgePole = new THREE.CylinderGeometry(0.11, 0.11, len + 1.4, 6);
  ridgePole.rotateX(Math.PI * 0.5);
  ridgePole.translate(0, h + 0.06, 0);
  tent.add(new THREE.Mesh(ridgePole, mats.coldSteel));

  // 帳篷正面掀簾透出的溫暖琥珀營燈光
  const tentGlowShape = new THREE.Shape();
  tentGlowShape.moveTo(-0.68, 0.4);
  tentGlowShape.lineTo(0.68, 0.4);
  tentGlowShape.lineTo(0, 2.05);
  tentGlowShape.closePath();
  const glowGeo = new THREE.ExtrudeGeometry(tentGlowShape, { depth: 0.18, bevelEnabled: false });
  glowGeo.translate(0, 0, len * 0.5 - 0.05);
  tent.add(new THREE.Mesh(glowGeo, mats.warmEmissive));

  // 四角斜拉防風繩與鍛鐵地釘
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const rope = new THREE.CylinderGeometry(0.03, 0.03, 2.3, 4);
      rope.rotateZ(sx * -0.68);
      rope.translate(sx * (w * 0.5 + 0.7), 0.75, sz * (len * 0.38));
      tent.add(new THREE.Mesh(rope, mats.silverSteel));
    }
  }

  parent.add(tent);
}

/** 建立覆霜冷石鋼格柵裂隙與物理星海礦晶簇 */
function buildCrystalGridFissure(container, slotRegistry, mats, crystalMat, rockMat, scale = 1.0) {
  for (const side of [-1, 1]) {
    const rimGeo = new THREE.BoxGeometry(22.0 * scale, 2.6 * scale, 4.4 * scale);
    rimGeo.rotateY(side * 0.08);
    rimGeo.rotateX(side * -0.22);
    rimGeo.translate(0, 0.3 * scale, side * 4.6 * scale);
    container.add(slotRegistry.makeBlockMesh(rimGeo, rockMat));
  }

  const pitFloor = new THREE.BoxGeometry(20.0 * scale, 0.8, 6.8 * scale);
  pitFloor.translate(0, -0.85 * scale, 0);
  container.add(slotRegistry.makeBlockMesh(pitFloor, mats.coldSteel));

  for (let gx = -8; gx <= 8; gx += 3.2) {
    const crossBeam = new THREE.BoxGeometry(0.55 * scale, 0.65 * scale, 7.2 * scale);
    crossBeam.translate(gx * scale, -0.32 * scale, 0);
    container.add(new THREE.Mesh(crossBeam, mats.silverSteel));
  }
  for (const gz of [-1.8, 1.8]) {
    const longBeam = new THREE.BoxGeometry(20.5 * scale, 0.6 * scale, 0.5 * scale);
    longBeam.translate(0, -0.35 * scale, gz * scale);
    container.add(new THREE.Mesh(longBeam, mats.silverSteel));
  }

  const spikes = [
    [0.0, 0.0, 1.85, 8.8, 0.14, 0.08],
    [-3.6, 0.6, 1.45, 6.8, -0.26, -0.18],
    [3.8, -0.5, 1.55, 7.4, 0.28, -0.15],
    [-6.8, -0.4, 1.15, 5.2, -0.35, 0.22],
    [7.2, 0.8, 1.10, 4.9, 0.36, 0.24],
    [-1.8, -1.2, 1.05, 4.6, 0.12, -0.34],
    [2.1, 1.3, 1.12, 5.1, -0.16, 0.32]
  ];
  for (const [sx, sz, sr, sh, rx, rz] of spikes) {
    const cGeo = new THREE.ConeGeometry(sr * scale, sh * scale, 6);
    cGeo.translate(0, sh * scale * 0.42, 0);
    const cMesh = new THREE.Mesh(cGeo, crystalMat);
    cMesh.position.set(sx * scale, -0.4 * scale, sz * scale);
    cMesh.rotation.set(rz, sx * 0.4, rx);
    cMesh.castShadow = true;
    container.add(cMesh);
  }
}

/** 建立半埋入雪原岩層的「上古墜落斷裂冷白鋼巨齒輪殘骸」（呼應頭頂遮天巨鐘世界觀！） */
function buildFallenBrokenGearRelic(container, slotRegistry, mats, rockMat, radius = 24.0, tiltX = 0.88, tiltZ = 0.22) {
  const gearPivot = new THREE.Group();
  gearPivot.position.set(0, -2.5, 0);
  gearPivot.rotation.set(tiltX, 0, tiltZ);

  const rimW = radius * 0.14;
  const arcStart = -0.15;
  const arcEnd = Math.PI * 1.15; // 約 234° 斷裂殘缺巨型半圓齒圈（下半截深埋雪坡下）
  const arcShape = new THREE.Shape();
  arcShape.absarc(0, 0, radius, arcStart, arcEnd, false);
  arcShape.lineTo(Math.cos(arcEnd) * (radius - rimW), Math.sin(arcEnd) * (radius - rimW));
  arcShape.absarc(0, 0, radius - rimW, arcEnd, arcStart, true);
  arcShape.closePath();

  const rimGeo = new THREE.ExtrudeGeometry(arcShape, { depth: 2.8, bevelEnabled: false, curveSegments: 36 });
  rimGeo.translate(0, 0, -1.4);
  gearPivot.add(slotRegistry.makeBlockMesh(rimGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));

  // 內圈殘環
  const innerR = radius * 0.52;
  const inShape = new THREE.Shape();
  inShape.absarc(0, 0, innerR, 0.05, Math.PI * 0.96, false);
  inShape.lineTo(Math.cos(Math.PI * 0.96) * (innerR - rimW * 0.6), Math.sin(Math.PI * 0.96) * (innerR - rimW * 0.6));
  inShape.absarc(0, 0, innerR - rimW * 0.6, Math.PI * 0.96, 0.05, true);
  inShape.closePath();
  const inGeo = new THREE.ExtrudeGeometry(inShape, { depth: 2.2, bevelEnabled: false, curveSegments: 24 });
  inGeo.translate(0, 0, -1.1);
  gearPivot.add(slotRegistry.makeBlockMesh(inGeo, mats.coldSteel, { wireframeMat: mats.wireSteel }));

  // 4 根殘存與折斷的巨型冷鋼輻條
  for (const spAng of [0.22, 0.98, 1.82, 2.68]) {
    const spLen = spAng === 1.82 ? radius * 0.65 : radius - rimW * 0.4;
    const spGeo = new THREE.BoxGeometry(rimW * 0.52, spLen, 2.0);
    spGeo.translate(0, spLen * 0.5, 0);
    const spMesh = slotRegistry.makeBlockMesh(spGeo, mats.coldSteel, { wireframeMat: mats.wireSteel });
    spMesh.rotation.z = spAng - Math.PI * 0.5;
    gearPivot.add(spMesh);
  }

  // 外緣殘缺巨型咬合齒塊
  const toothCount = 13;
  for (let ti = 0; ti < toothCount; ti++) {
    if (ti === 4 || ti === 9) continue; // 歲月崩斷缺齒！
    const ang = 0.06 + (ti / (toothCount - 1)) * (Math.PI * 0.98);
    const tr = radius + 1.1;
    const tGeo = new THREE.BoxGeometry(2.4, 2.6, 2.5);
    const tMesh = slotRegistry.makeBlockMesh(tGeo, mats.coldSteel, { wireframeMat: mats.wireSteel });
    tMesh.position.set(Math.cos(ang) * tr, Math.sin(ang) * tr, 0);
    tMesh.rotation.z = ang - Math.PI * 0.5;
    gearPivot.add(tMesh);
  }

  container.add(gearPivot);

  // 撞擊地面的隆起凍土裂岩座
  for (const [rx, rz, rs] of [[-8.5, 3.5, 4.6], [9.2, -2.8, 5.2], [1.5, 5.5, 3.8]]) {
    const impactRock = new THREE.DodecahedronGeometry(rs, 0);
    impactRock.scale(1.3, 0.65, 1.1);
    impactRock.translate(rx, 0.6, rz);
    container.add(slotRegistry.makeBlockMesh(impactRock, rockMat));
  }
}

/** 建立下沉式《破碎星象石環廣場 & 折斷日晷巨針》中尺度上古神殿遺址 */
function buildShatteredAstrolabeRuin(container, slotRegistry, mats, radius = 24.0) {
  // 1) 同心雙層斷裂白大理石環階
  const arcSegments = [
    [0.12, 1.35],
    [1.68, 2.85],
    [3.35, 4.62],
    [4.95, 5.95]
  ];
  for (const [a0, a1] of arcSegments) {
    const outerStep = new THREE.Shape();
    outerStep.absarc(0, 0, radius, a0, a1, false);
    outerStep.lineTo(Math.cos(a1) * (radius - 3.6), Math.sin(a1) * (radius - 3.6));
    outerStep.absarc(0, 0, radius - 3.6, a1, a0, true);
    outerStep.closePath();

    const stepGeo = new THREE.ExtrudeGeometry(outerStep, { depth: 2.4, bevelEnabled: false, curveSegments: 20 });
    stepGeo.rotateX(Math.PI * 0.5);
    stepGeo.translate(0, 1.5, 0);
    container.add(slotRegistry.makeBlockMesh(stepGeo, mats.stone));
  }

  // 內圈星盤殘環
  const innerR = radius * 0.52;
  for (const [a0, a1] of [[0.4, 2.4], [3.2, 5.6]]) {
    const inStep = new THREE.Shape();
    inStep.absarc(0, 0, innerR, a0, a1, false);
    inStep.lineTo(Math.cos(a1) * (innerR - 2.2), Math.sin(a1) * (innerR - 2.2));
    inStep.absarc(0, 0, innerR - 2.2, a1, a0, true);
    inStep.closePath();

    const inGeo = new THREE.ExtrudeGeometry(inStep, { depth: 1.8, bevelEnabled: false, curveSegments: 16 });
    inGeo.rotateX(Math.PI * 0.5);
    inGeo.translate(0, 0.9, 0);
    container.add(slotRegistry.makeBlockMesh(inGeo, mats.monument));
  }

  // 2) 中央八角星象基座與斜指天頂巨鐘的 15.5m 折斷冷白鋼日晷巨針（Gnomon Obelisk）
  const altarBase = new THREE.CylinderGeometry(4.2, 5.4, 2.2, 8);
  altarBase.translate(0, 0.8, 0);
  container.add(slotRegistry.makeBlockMesh(altarBase, mats.monument));

  const gnomon = new THREE.Group();
  gnomon.position.set(0, 1.5, 0);
  gnomon.rotation.set(-0.36, 0.25, 0.14);
  const needleGeo = new THREE.ConeGeometry(1.45, 15.5, 4);
  needleGeo.translate(0, 7.75, 0);
  gnomon.add(slotRegistry.makeBlockMesh(needleGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));

  const ringSight = new THREE.TorusGeometry(2.8, 0.36, 8, 24);
  ringSight.translate(0, 9.2, 0);
  gnomon.add(new THREE.Mesh(ringSight, mats.coldSteel));
  container.add(gnomon);

  // 3) 外圈參差殘缺的 7 根星象刻度石柱
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.2;
    const ch = 4.2 + ((i * 2.7) % 6.5);
    const colGeo = new THREE.CylinderGeometry(0.92, 1.08, ch, 10);
    colGeo.translate(Math.cos(ang) * (radius - 1.8), ch * 0.5 + 1.2, Math.sin(ang) * (radius - 1.8));
    container.add(slotRegistry.makeBlockMesh(colGeo, mats.monument));
  }
}

export function buildOutskirtsAndBoss(scene, slotRegistry) {
  const mats = slotRegistry.materials;
  const root = new THREE.Group();
  root.name = 'f090_outskirts_wonders_and_boss_cairn';
  scene.add(root);

  const craneCrates = [];
  const oreBaskets = [];
  const pulleyWheels = [];
  const roadPaintData = [];

  const wildRockMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: 0x505968,
      roughness: 0.88,
      metalness: 0.07
    }),
    { cacheKey: 'wild-outcrop-rock', baseAoHeight: 1.8, baseAoStrength: 0.24, grainStrength: 0.085 }
  );

  const tentCanvasMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: 0xc2bdb2,
      roughness: 0.85,
      metalness: 0.02
    }),
    { cacheKey: 'expedition-tent-canvas', baseAoHeight: 1.4, baseAoStrength: 0.22, grainStrength: 0.06 }
  );

  const starlightCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xaad6ee,
    emissive: new THREE.Color(0x23445e),
    emissiveIntensity: 0.32,
    roughness: 0.16,
    metalness: 0.24,
    transparent: true,
    opacity: 0.84
  });

  const frostPineFoliageMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: 0x2c3c3d,
      roughness: 0.86,
      metalness: 0.03
    }),
    { cacheKey: 'frost-pine-foliage', baseAoHeight: 2.2, baseAoStrength: 0.22, grainStrength: 0.07 }
  );

  const pineSnowCapMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ee,
      roughness: 0.80,
      metalness: 0.02
    }),
    { cacheKey: 'pine-snow-cap', baseAoHeight: 1.0, baseAoStrength: 0.10, grainStrength: 0.05 }
  );

  const deadwoodTrunkMat = injectClayShader(
    new THREE.MeshStandardMaterial({
      color: 0x4b4643,
      roughness: 0.92,
      metalness: 0.02
    }),
    { cacheKey: 'frost-deadwood', baseAoHeight: 1.6, baseAoStrength: 0.25, grainStrength: 0.08 }
  );

  // =========================================================================
  // 1. 註冊城外奇觀、8人擴編《斷拱守風營》、中途驛、星象石環、墜落巨齒輪、共鳴門與 Boss 劍塚槽位
  // =========================================================================
  for (const slot of OUTSKIRTS_AND_BOSS_SLOTS) {
    const wx = slot.mapPos.x;
    const wz = -slot.mapPos.y;
    const wy =
      slot.id === 'sky-winch-supply-depot' ||
      slot.id === 'starlight-blade-cairn' ||
      slot.id === 'boss-hundred-blade-pilgrim' ||
      slot.id === 'pulley-shaft-east'
        ? slot.mapPos.floorZ
        : getTerrainHeight(wx, wz);

    slotRegistry.mountSlot(
      root,
      slot,
      wy,
      (g, s) => {
        const [w, h, d] = s.size;

        if (s.id === 'sky-winch-supply-depot') {
          const deckGeo = new THREE.BoxGeometry(w, 4.4, d);
          deckGeo.translate(0, -2.2, 4.0);
          g.add(slotRegistry.makeBlockMesh(deckGeo, mats.coldSteel, { wireframeMat: mats.wireSteel }));

          const dockH = 20.0;
          const dockGeo = new THREE.BoxGeometry(22.0, dockH, 25.0);
          dockGeo.translate(0, 1.6 - dockH * 0.5, -33.5);
          g.add(slotRegistry.makeBlockMesh(dockGeo, mats.traversal));

          for (const sideX of [-10.2, 10.2]) {
            const dockRail = new THREE.BoxGeometry(1.2, 1.1, 24.5);
            dockRail.translate(sideX, 2.15, -33.5);
            g.add(slotRegistry.makeBlockMesh(dockRail, mats.stone));
          }

          for (const bx of [-34, -12, 12, 34]) {
            const braceGeo = new THREE.BoxGeometry(4.4, 36.0, 5.6);
            braceGeo.rotateX(-0.56);
            braceGeo.translate(bx, -17.5, -4.0);
            g.add(slotRegistry.makeBlockMesh(braceGeo, mats.coldSteel, { wireframeMat: mats.wireSteel, collide: false }));
          }

          // 以 Blender 5.3 精雕《冷鋼斜頂防雪貨棚》f090_cargo_shed.glb 徹底替換早期灰盒方塊庫房棚！
          const cargoShedPlacements = [];
          for (const side of [-1, 1]) {
            const shedCol = makeOutskirtsShadowCollider(new THREE.BoxGeometry(28.0, 11.5, 16.0));
            shedCol.position.set(side * 28.0, 5.75, -d * 0.24);
            g.add(shedCol);
            slotRegistry.registerCollider(shedCol);

            cargoShedPlacements.push({
              x: side * 28.0,
              y: 0,
              z: -d * 0.24,
              rotY: 0
            });
          }
          spawnGlbInstanced(g, './models/props/f090_cargo_shed.glb', cargoShedPlacements, {
            targetHeight: 13.0,
            sinkY: 0.12,
            frostStrength: 0.20,
            envMapIntensity: 1.15,
            castShadow: false
          });

          // Batch 3：掛載 3 座 11.5 萬面 Tripo 原生 PBR《重載暗鋼懸崖絞盤吊臂》（低模陰影代理投射輪廓陰影！）
          const cranePlacements = [];
          for (let ci = -1; ci <= 1; ci++) {
            const cx = ci * 28.0;
            const winchCol = makeOutskirtsShadowCollider(new THREE.BoxGeometry(10.5, 14.0, 12.0));
            winchCol.position.set(cx, 7.0, 8.0);
            g.add(winchCol);

            cranePlacements.push({
              x: cx,
              y: 0,
              z: 17.5,
              rotY: -Math.PI * 0.5
            });

            const crateHolder = new THREE.Group();
            crateHolder.position.set(cx, -14.0, 32.5);

            const cableGeo = new THREE.CylinderGeometry(0.22, 0.22, 34.0, 6);
            cableGeo.translate(0, 17.0, 0);
            crateHolder.add(new THREE.Mesh(cableGeo, mats.silverSteel));

            spawnGlbClones(crateHolder, '../floor-080/models/props/wooden_military_crate.glb', [{ x: 0, y: -2.4, z: 0, rotY: ci * 0.4 }], {
              targetHeight: 4.8,
              sinkY: 0.0,
              frostStrength: 0.28,
              castShadow: false
            });
            g.add(crateHolder);
            craneCrates.push({ holder: crateHolder, phase: (ci + 1) * 2.1 });
          }
          spawnGlbClones(g, './models/outskirts/f090_cliff_winch_crane.glb', cranePlacements, {
            targetHeight: 28.5,
            sinkY: 0.72,
            frostStrength: 0.20,
            envMapIntensity: 1.26,
            castShadow: false,
            colliderUrl: './models/colliders/f090_cliff_winch_crane_col.glb'
          });

          // 懸崖物資平台共用工業道具（烤火鐵桶爐與金屬工具箱）
          spawnGlbInstanced(g, '../floor-080/models/props/metal_toolbox.glb', [
            { x: -16, y: 0, z: -2, rotY: 0.4 },
            { x: 16, y: 0, z: -2, rotY: -0.6 },
            { x: 0, y: 0, z: -8, rotY: 1.1 }
          ], { targetHeight: 0.52, sinkY: 0.02, frostStrength: 0.24 });
          spawnGlbInstanced(g, './models/props/f090_hearth_stove.glb', [
            { x: -12, y: 0, z: -12, rotY: 0.2 },
            { x: 12, y: 0, z: -12, rotY: -0.5 }
          ], { targetHeight: 1.36, sinkY: 0.03, frostStrength: 0.14 });
        } else if (s.id === 'windbreak-arch-camp') {
          // ===================================================================
          // 【微地標 #1：西郊《斷拱守風營》8 人前哨駐營擴編版 (64×54m)】
          // Batch 3 升級：L 型雙跨 11.5 萬面 Tripo 原生 PBR《破碎神殿斷拱》防風巨壁 + 7 座營帳石棚 + 8 人圍坐大篝火吊鍋圈！
          // ===================================================================
          // 1) 西北與東北 L 型雙跨原生 PBR 巨型神殿斷拱防風屏障（隱藏石柱碰撞盒防穿模）
          const campArchPlacements = [
            { x: -4.5, y: 0, z: -16.5, rotY: 0.12, tiltX: 0.05, tiltZ: -0.04, scale: 1.0 },
            { x: 15.5, y: 0, z: -8.5, rotY: -0.82, tiltX: 0.04, tiltZ: -0.06, scale: 0.76 }
          ];
          for (const cap of campArchPlacements) {
            for (const side of [-1, 1]) {
              const pCol = makeOutskirtsShadowCollider(new THREE.CylinderGeometry(2.1 * cap.scale, 2.5 * cap.scale, 18.0 * cap.scale, 8));
              const off = side * 9.5 * cap.scale;
              pCol.position.set(
                cap.x + Math.cos(cap.rotY) * off,
                9.0 * cap.scale,
                cap.z - Math.sin(cap.rotY) * off
              );
              g.add(pCol);
            }
          }
          spawnGlbClones(g, './models/outskirts/f090_ruined_temple_arch.glb', campArchPlacements, {
            targetHeight: 22.5,
            sinkY: 1.15,
            frostStrength: 0.28,
            envMapIntensity: 1.12,
            castShadow: false,
            colliderUrl: './models/colliders/f090_ruined_temple_arch_col.glb'
          });

          // 營地共用暖冬補給道具（烤火鐵桶爐、木長凳、餐桌與防風提燈）
          spawnGlbInstanced(g, './models/props/f090_hearth_stove.glb', [
            { x: -8.2, y: 0, z: -2.0, rotY: 0.4 },
            { x: 8.6, y: 0, z: -2.6, rotY: -0.8 }
          ], { targetHeight: 1.32, sinkY: 0.03, frostStrength: 0.14 });
          spawnGlbInstanced(g, './models/props/f090_cafe_table_set.glb', [
            { x: 5.2, y: 0, z: -2.2, rotY: 0.25 }
          ], { targetHeight: 1.03, sinkY: 0.02, frostStrength: 0.16, cullDistance: 155, castShadow: false });
          spawnGlbInstanced(g, '../floor-080/models/props/Lantern_01.glb', [
            { x: -10.2, y: 0, z: 2.2, rotY: 0.4 },
            { x: -8.6, y: 0, z: 10.6, rotY: 1.2 },
            { x: 9.8, y: 0, z: 2.0, rotY: -0.6 },
            { x: 8.2, y: 0, z: 10.2, rotY: -1.4 }
          ], { targetHeight: 0.58, sinkY: 0.02, frostStrength: 0.16, cullDistance: 140, castShadow: false });

          // 2) 外圍半環抱乾砌防風矮石圍牆（留出南側營門開口）
          for (let wi = 0; wi < 10; wi++) {
            const ang = -2.65 + wi * 0.34;
            if (ang > 0.9 && ang < 2.1) continue;
            const seg = new THREE.BoxGeometry(6.8, 2.5, 1.6);
            const wallM = slotRegistry.makeBlockMesh(seg, mats.stone);
            wallM.position.set(Math.cos(ang) * 23.5, 0.95, Math.sin(ang) * 20.5 + 1.5);
            wallM.rotation.y = -ang + Math.PI * 0.5;
            g.add(wallM);
          }

          // 3) 核心建築 #1：克洛伊＆隊長《大型星圖測繪指揮主石棚》（11.5×8.2m，倚靠主斷拱背風處）
          addLowStoneShelter(g, slotRegistry, mats, -2.5, -7.8, 11.6, 6.2, 8.2, 0.08, true);
          const mapTable = new THREE.BoxGeometry(4.2, 1.15, 2.4);
          mapTable.translate(4.8, 0.58, -1.8);
          g.add(slotRegistry.makeBlockMesh(mapTable, mats.monument));

          // 4) 建築 #2–#5：4 頂雙人重帆布斜脊防寒行軍帳篷（4 × 2 = 8 名隊員宿營帳，呈半弧面向中央大篝火！）
          addExpeditionTent(g, slotRegistry, mats, tentCanvasMat, -13.5, 1.5, 5.0, 3.6, 6.6, 1.15);
          addExpeditionTent(g, slotRegistry, mats, tentCanvasMat, -11.2, 11.2, 4.8, 3.4, 6.4, 1.95);
          addExpeditionTent(g, slotRegistry, mats, tentCanvasMat, 12.8, 1.2, 5.0, 3.6, 6.6, -1.12);
          addExpeditionTent(g, slotRegistry, mats, tentCanvasMat, 10.6, 10.8, 4.8, 3.5, 6.4, -1.92);

          // 5) 建築 #6–#7：2 座後勤矮石木棚（葛倫雪橇裝備修繕棚 & 乾糧柴炭儲備棚）
          addLowStoneShelter(g, slotRegistry, mats, -16.8, -7.2, 7.8, 4.6, 6.0, 0.62, false);
          addLowStoneShelter(g, slotRegistry, mats, 14.5, -7.6, 7.6, 4.5, 5.8, -0.55, true);

          // 6) 中央 8 人圍坐大篝火炭爐 + 三腳鐵架熱湯吊鍋 + 6 條圍火石木長凳圈
          const firePit = new THREE.CylinderGeometry(2.3, 2.7, 0.75, 16);
          firePit.translate(0, 0.38, 5.2);
          g.add(slotRegistry.makeBlockMesh(firePit, mats.stone));

          const fireCore = new THREE.ConeGeometry(1.45, 2.2, 10);
          fireCore.translate(0, 1.45, 5.2);
          g.add(new THREE.Mesh(fireCore, mats.warmEmissive));

          // 三腳鐵吊鍋架與熱湯鐵釜
          const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6);
          for (let ti = 0; ti < 3; ti++) {
            const ta = (ti / 3) * Math.PI * 2;
            const legMesh = new THREE.Mesh(legGeo, mats.coldSteel);
            legMesh.position.set(Math.cos(ta) * 0.95, 2.0, 5.2 + Math.sin(ta) * 0.95);
            legMesh.rotation.set(-Math.sin(ta) * 0.38, 0, Math.cos(ta) * 0.38);
            g.add(legMesh);
          }
          const kettle = new THREE.CylinderGeometry(0.75, 0.58, 0.95, 12);
          kettle.translate(0, 2.15, 5.2);
          g.add(new THREE.Mesh(kettle, mats.coldSteel));

          // 6 條圍坐長凳（足夠 8 名隊員圍火取暖用餐）
          for (let bi = 0; bi < 6; bi++) {
            const ba = (bi / 6) * Math.PI * 2 + 0.26;
            const bench = new THREE.BoxGeometry(2.6, 0.62, 0.82);
            const bm = slotRegistry.makeBlockMesh(bench, mats.traversal);
            bm.position.set(Math.cos(ba) * 4.4, 0.31, 5.2 + Math.sin(ba) * 4.4);
            bm.rotation.y = -ba + Math.PI * 0.5;
            g.add(bm);
          }

          // 武器整修架、荒原運補雪橇與成堆補給木箱
          const rackFrame = new THREE.BoxGeometry(3.6, 2.2, 0.9);
          rackFrame.translate(-6.5, 1.1, -2.2);
          g.add(slotRegistry.makeBlockMesh(rackFrame, mats.coldSteel, { wireframeMat: mats.wireSteel }));

          for (const [cx, cz, cs] of [[-14.2, -2.5, 1.7], [-12.4, -2.8, 1.3], [15.2, -2.4, 1.8], [13.5, -1.8, 1.4], [7.2, 14.5, 1.6]]) {
            const boxG = new THREE.BoxGeometry(cs, cs * 0.85, cs * 1.15);
            boxG.translate(cx, cs * 0.42, cz);
            g.add(slotRegistry.makeBlockMesh(boxG, mats.stone));
          }

          // 7) 南側營門雙座防風警戒火盆鐵燈柱
          for (const sideX of [-5.8, 5.8]) {
            const post = new THREE.CylinderGeometry(0.18, 0.24, 4.8, 8);
            post.translate(sideX, 2.4, 17.5);
            g.add(new THREE.Mesh(post, mats.coldSteel));

            const lamp = new THREE.SphereGeometry(0.52, 10, 8);
            lamp.translate(sideX, 4.95, 17.5);
            g.add(new THREE.Mesh(lamp, mats.warmEmissive));
          }
        } else if (s.id === 'shattered-astrolabe-west') {
          // 【西荒原中尺度上古神殿遺址：Ø48m 下沉式《破碎星象石環廣場 & 折斷日晷巨針》】
          buildShatteredAstrolabeRuin(g, slotRegistry, mats, 23.5);
        } else if (s.id === 'fallen-clockgear-northeast') {
          // 【東北三階斷層高台：《上古墜落斷裂冷白鋼巨齒輪殘骸》(R=25m 斜插岩雪中！)】
          buildFallenBrokenGearRelic(g, slotRegistry, mats, wildRockMat, 25.0, 0.92, 0.24);
        } else if (s.id === 'gorge-cable-waystation') {
          const deckGeo = new THREE.BoxGeometry(24.0, 3.4, 18.0);
          deckGeo.translate(4.0, -1.2, -10.5);
          g.add(slotRegistry.makeBlockMesh(deckGeo, mats.traversal));

          for (const bx of [-4.0, 4.0, 12.0]) {
            const strut = new THREE.BoxGeometry(1.8, 12.0, 2.2);
            strut.rotateX(0.45);
            strut.translate(bx, -6.5, -16.5);
            g.add(slotRegistry.makeBlockMesh(strut, mats.coldSteel, { wireframeMat: mats.wireSteel, collide: false }));
          }

          addLowStoneShelter(g, slotRegistry, mats, 7.5, -11.5, 11.5, 6.8, 8.2, -0.25, true);
          addLowStoneShelter(g, slotRegistry, mats, -4.5, -13.0, 6.8, 4.8, 5.8, 0.42, true);

          const soupBoiler = new THREE.CylinderGeometry(1.45, 1.65, 3.4, 16);
          soupBoiler.translate(0.8, 2.1, -6.2);
          g.add(slotRegistry.makeBlockMesh(soupBoiler, mats.bronzeAccent));

          const boilerFire = new THREE.CylinderGeometry(1.52, 1.52, 0.75, 16);
          boilerFire.translate(0.8, 0.85, -6.2);
          g.add(new THREE.Mesh(boilerFire, mats.warmEmissive));

          const mastGeo = new THREE.CylinderGeometry(0.28, 0.42, 10.5, 8);
          mastGeo.translate(-6.8, 5.25, -5.5);
          g.add(slotRegistry.makeBlockMesh(mastGeo, mats.coldSteel));

          const beaconArm = new THREE.BoxGeometry(2.8, 0.35, 0.35);
          beaconArm.translate(-8.0, 10.1, -5.5);
          g.add(new THREE.Mesh(beaconArm, mats.coldSteel));

          const beaconLamp = new THREE.CylinderGeometry(0.68, 0.52, 1.35, 10);
          beaconLamp.translate(-9.1, 9.2, -5.5);
          g.add(new THREE.Mesh(beaconLamp, mats.warmEmissive));
        } else if (s.id === 'pulley-shaft-east') {
          const wellRing = new THREE.CylinderGeometry(11.5, 13.0, 5.2, 8);
          wellRing.translate(0, 1.2, 0);
          g.add(slotRegistry.makeBlockMesh(wellRing, mats.coldSteel, { wireframeMat: mats.wireSteel }));

          const wellPit = new THREE.CylinderGeometry(8.2, 8.2, 5.4, 8);
          wellPit.translate(0, 1.35, 0);
          g.add(new THREE.Mesh(wellPit, wildRockMat));

          for (const sx of [-4.6, 4.6]) {
            const frameCol = new THREE.BoxGeometry(2.4, 21.0, 4.2);
            frameCol.translate(sx, 12.0, 0);
            g.add(slotRegistry.makeBlockMesh(frameCol, mats.coldSteel, { wireframeMat: mats.wireSteel }));
          }
          const topCross = new THREE.BoxGeometry(13.5, 2.4, 4.8);
          topCross.translate(0, 22.0, 0);
          g.add(slotRegistry.makeBlockMesh(topCross, mats.coldSteel, { wireframeMat: mats.wireSteel }));

          const giantWheel = new THREE.Group();
          giantWheel.position.set(0, 16.5, 0);
          const wheelRim = new THREE.TorusGeometry(5.4, 0.72, 10, 28);
          wheelRim.rotateY(Math.PI * 0.5);
          giantWheel.add(new THREE.Mesh(wheelRim, mats.silverSteel));
          for (let sp = 0; sp < 4; sp++) {
            const spoke = new THREE.BoxGeometry(0.65, 10.6, 0.55);
            spoke.rotateX((sp / 4) * Math.PI);
            giantWheel.add(new THREE.Mesh(spoke, mats.coldSteel));
          }
          g.add(giantWheel);
          pulleyWheels.push(giantWheel);

          for (const cz of [-5.2, 5.2]) {
            const cable = new THREE.CylinderGeometry(0.28, 0.28, 95.0, 6);
            cable.translate(0, 62.0, cz);
            g.add(new THREE.Mesh(cable, mats.silverSteel));
          }
        } else if (s.id === 'crystal-seam-west') {
          buildCrystalGridFissure(g, slotRegistry, mats, starlightCrystalMat, wildRockMat, 1.25);
        } else if (s.id === 'meteoric-iron-quarry') {
          for (let ri = 0; ri < 5; ri++) {
            const ang = -0.8 + ri * 0.58;
            const qr = 38.0;
            const benchGeo = new THREE.BoxGeometry(22.0, 6.5, 8.5);
            benchGeo.translate(0, -1.0, 0);
            const bench = slotRegistry.makeBlockMesh(benchGeo, mats.stone);
            bench.position.set(Math.cos(ang) * qr + 10, -1.2, Math.sin(ang) * qr);
            bench.rotation.y = -ang + Math.PI * 0.5;
            g.add(bench);
          }

          const veinCoords = [
            [12, -5.8, -4, 7.5, 12.0],
            [20, -5.4, 6, 5.8, 9.5],
            [5, -5.0, 8, 6.2, 9.0],
            [16, -4.8, -14, 5.2, 8.2]
          ];
          for (const [vx, vy, vz, vr, vh] of veinCoords) {
            const crystalGeo = new THREE.ConeGeometry(vr, vh, 6);
            crystalGeo.translate(vx, vy + vh * 0.5, vz);
            g.add(slotRegistry.makeBlockMesh(crystalGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));
          }

          const stationDeck = new THREE.BoxGeometry(36.0, 4.5, 28.0);
          stationDeck.translate(-26.0, 0.3, 4.0);
          g.add(slotRegistry.makeBlockMesh(stationDeck, mats.traversal));

          const mainCabin = new THREE.BoxGeometry(20.0, 10.2, 15.0);
          mainCabin.translate(-28.0, 6.0, -16.0);
          g.add(slotRegistry.makeBlockMesh(mainCabin, mats.monument));

          const cabinWin = new THREE.BoxGeometry(12.0, 2.0, 15.4);
          cabinWin.translate(-28.0, 5.2, -16.0);
          g.add(new THREE.Mesh(cabinWin, mats.warmEmissive));

          const sideShed = new THREE.BoxGeometry(15.0, 7.6, 12.0);
          sideShed.translate(-12.0, 4.4, 26.0);
          g.add(slotRegistry.makeBlockMesh(sideShed, mats.stone));

          const brazier = new THREE.SphereGeometry(1.1, 10, 8);
          brazier.translate(-16.0, 3.2, -2.0);
          g.add(new THREE.Mesh(brazier, mats.warmEmissive));
        } else if (s.id.startsWith('resonance-gate-')) {
          buildResonanceGateProxy(g, slotRegistry, w, h, d, { addFlankWalls: true });
        } else if (s.id === 'last-camp-before-blade') {
          // 微地標 #3《劍前最後孤營》— 保持原樣不動！
          const fireRingGeo = new THREE.CylinderGeometry(1.6, 1.9, 0.5, 12);
          fireRingGeo.translate(0, 0.25, 0);
          g.add(slotRegistry.makeBlockMesh(fireRingGeo, mats.stone));

          const fireFlame = new THREE.ConeGeometry(0.85, 1.6, 8);
          fireFlame.translate(0, 1.05, 0);
          g.add(new THREE.Mesh(fireFlame, mats.warmEmissive));

          for (const fx of [-3.4, 2.8]) {
            const poleGeo = new THREE.CylinderGeometry(0.13, 0.15, 6.8, 8);
            poleGeo.translate(fx, 3.4, -2.6);
            g.add(new THREE.Mesh(poleGeo, mats.coldSteel));

            const bannerGeo = new THREE.BoxGeometry(1.8, 3.6, 0.14);
            bannerGeo.translate(fx + 0.9, 4.4, -2.6);
            g.add(slotRegistry.makeBlockMesh(bannerGeo, mats.coldSteel, { wireframeMat: mats.wireSteel, collide: false }));
          }
        } else if (s.id === 'starlight-blade-cairn') {
          const radius = w * 0.5;
          const wallH = h;

          const arenaFloorGeo = new THREE.CylinderGeometry(radius + 2.5, radius + 6.0, 5.2, 64);
          arenaFloorGeo.translate(0, -2.55, 0);
          g.add(slotRegistry.makeBlockMesh(arenaFloorGeo, mats.traversal));

          const southGroundY = getTerrainHeight(wx, wz + radius + 18.0);
          const dropH = Math.max(1.2, wy - southGroundY + 0.35);
          const stepCount = 9;
          const stairLen = 18.0;
          const stairW = 12.4;
          for (let si = 0; si < stepCount; si++) {
            const st = si / stepCount;
            const topLocalY = -st * dropH;
            const stepD = stairLen / stepCount + 0.35;
            const stepH = dropH + 2.4;
            const stepGeo = new THREE.BoxGeometry(stairW, stepH, stepD);
            stepGeo.translate(0, topLocalY - stepH * 0.5, radius + 1.5 + (si + 0.5) * (stairLen / stepCount));
            g.add(slotRegistry.makeBlockMesh(stepGeo, mats.traversal));
          }
          for (const sideX of [-(stairW * 0.5 + 0.8), stairW * 0.5 + 0.8]) {
            const cheekGeo = new THREE.BoxGeometry(1.4, dropH + 3.2, stairLen + 1.6);
            cheekGeo.translate(sideX, -dropH * 0.45, radius + 1.5 + stairLen * 0.5);
            g.add(slotRegistry.makeBlockMesh(cheekGeo, mats.monument));
          }

          const segCount = 36;
          const wallMats = [];
          const pilasterMats = [];
          const cDummy = new THREE.Object3D();
          const chord = 2 * radius * Math.sin(Math.PI / segCount) + 0.5;

          for (let i = 0; i < segCount; i++) {
            const a0 = (i / segCount) * Math.PI * 2;
            const a1 = ((i + 1) / segCount) * Math.PI * 2;
            const aMid = (a0 + a1) * 0.5;
            const sx = Math.sin(aMid) * radius;
            const sz = Math.cos(aMid) * radius;

            if (sz > radius * 0.94 && Math.abs(sx) < 11.8) continue;

            cDummy.position.set(sx, 0, sz);
            cDummy.rotation.set(0, aMid, 0);
            cDummy.scale.set(chord, wallH, 3.2);
            cDummy.updateMatrix();
            wallMats.push(cDummy.matrix.clone());

            cDummy.position.set(Math.sin(a0) * radius, 0, Math.cos(a0) * radius);
            cDummy.rotation.set(0, a0, 0);
            cDummy.scale.set(1.4, wallH + 0.45, 4.4);
            cDummy.updateMatrix();
            pilasterMats.push(cDummy.matrix.clone());
          }

          const cUnitGeo = new THREE.BoxGeometry(1, 1, 1);
          cUnitGeo.translate(0, 0.5, 0);
          const cairnWallInst = new THREE.InstancedMesh(cUnitGeo, mats.monument, wallMats.length + pilasterMats.length);
          cairnWallInst.castShadow = true;
          cairnWallInst.receiveShadow = true;
          let cwIdx = 0;
          for (const m of wallMats) cairnWallInst.setMatrixAt(cwIdx++, m);
          for (const m of pilasterMats) cairnWallInst.setMatrixAt(cwIdx++, m);
          cairnWallInst.instanceMatrix.needsUpdate = true;
          cairnWallInst.computeBoundingSphere();
          g.add(cairnWallInst);
          slotRegistry.registerCollider(cairnWallInst);

          const southGateGroup = new THREE.Group();
          southGateGroup.position.set(0, 0, radius);
          buildResonanceGateProxy(southGateGroup, slotRegistry, 24.0, 14.5, 6.2, { addFlankWalls: false });
          g.add(southGateGroup);

          // 劍塚內圈 64 柄真實精雕冷兵器古劍碑林 (.glb 倒插凍土岩面，GPU InstancedMesh 合批)
          const swordRingCount = 64;
          const cairnSwordsA = [];
          const cairnSwordsB = [];
          for (let i = 0; i < swordRingCount; i++) {
            const ang = (i / swordRingCount) * Math.PI * 2;
            if (Math.cos(ang) > 0.96) continue;
            const sr = 34.0 + ((i % 3) - 1) * 1.8;
            const entry = {
              x: Math.sin(ang) * sr,
              y: 0,
              z: Math.cos(ang) * sr,
              tiltX: ((i % 5) - 2) * 0.055,
              rotY: ang,
              tiltZ: ((i % 3) - 1) * 0.065,
              scale: 0.88 + (i % 4) * 0.14
            };
            if (i % 3 === 0) cairnSwordsB.push(entry);
            else cairnSwordsA.push(entry);
          }
          spawnGlbInstanced(g, '../floor-001/models/weapon_straight_sword.glb', cairnSwordsA, {
            targetHeight: 2.35,
            invertSwordTipDown: true,
            frostStrength: 0.34,
            envMapIntensity: 1.65,
            cullDistance: 230,
            castShadow: false
          });
          spawnGlbInstanced(g, '../floor-001/models/weapon_nodachi.glb', cairnSwordsB, {
            targetHeight: 2.75,
            invertSwordTipDown: true,
            frostStrength: 0.34,
            envMapIntensity: 1.65,
            cullDistance: 230,
            castShadow: false
          });
        } else if (s.id === 'boss-hundred-blade-pilgrim') {
          const legsGeo = new THREE.BoxGeometry(1.25, 2.5, 0.75);
          legsGeo.translate(0, 1.25, 0);
          g.add(slotRegistry.makeBlockMesh(legsGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));

          const torsoGeo = new THREE.CylinderGeometry(1.05, 0.72, 2.0, 8);
          torsoGeo.translate(0, 3.5, 0);
          g.add(slotRegistry.makeBlockMesh(torsoGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));

          const helmGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.78, 8);
          helmGeo.translate(0, 5.15, 0);
          g.add(slotRegistry.makeBlockMesh(helmGeo, mats.monument));

          const capeGeo = new THREE.BoxGeometry(2.3, 3.8, 0.18);
          capeGeo.rotateZ(-0.22);
          capeGeo.rotateX(0.18);
          capeGeo.translate(0.55, 2.8, -0.65);
          g.add(slotRegistry.makeBlockMesh(capeGeo, mats.coldSteel, { wireframeMat: mats.wireSteel, collide: false }));

          const gsBladeGeo = new THREE.BoxGeometry(0.46, 3.55, 0.12);
          gsBladeGeo.translate(1.25, 1.78, 0.35);
          g.add(slotRegistry.makeBlockMesh(gsBladeGeo, mats.silverSteel, { wireframeMat: mats.wireSteel }));

          const gsGuardGeo = new THREE.BoxGeometry(1.35, 0.18, 0.24);
          gsGuardGeo.translate(1.25, 3.56, 0.35);
          g.add(slotRegistry.makeBlockMesh(gsGuardGeo, mats.coldSteel, { wireframeMat: mats.wireSteel }));
        } else {
          const hutGeo = new THREE.BoxGeometry(w * 0.65, h * 0.72, d * 0.65);
          hutGeo.translate(0, h * 0.36, 0);
          g.add(slotRegistry.makeBlockMesh(hutGeo, mats.stone));

          const fireGeo = new THREE.SphereGeometry(0.65, 10, 8);
          fireGeo.translate(0, 0.65, d * 0.45);
          g.add(new THREE.Mesh(fireGeo, mats.warmEmissive));
        }
      },
      {
        showBounds: slot.id !== 'boss-hundred-blade-pilgrim' && slot.id !== 'pulley-shaft-east',
        showLabel: true
      }
    );
  }

  // =========================================================================
  // 1B. 額外中尺度世界觀遺蹟：西荒原 & 西北「上古墜落斷裂巨齒輪殘骸」、東北星象石環、西荒原三拱古石斷橋、次級晶簇裂隙
  // =========================================================================
  // (1) 另外 2 處半埋雪原的斷裂巨齒輪殘骸（西荒原南嶺 & 西北雪嶺）
  for (const [gx, gz, gyaw, gr, gtx] of [[-485, 292, 0.72, 22.5, 0.98], [-285, -245, -0.45, 19.5, 0.84]]) {
    const fg = new THREE.Group();
    fg.position.set(gx, getTerrainHeight(gx, gz), gz);
    fg.rotation.y = gyaw;
    buildFallenBrokenGearRelic(fg, slotRegistry, mats, wildRockMat, gr, gtx, 0.18);
    root.add(fg);
  }

  // (2) 東北高地第 2 座下沉式《破碎星象石環遺址》(+325, -125)
  const neAstrolabe = new THREE.Group();
  neAstrolabe.position.set(325, getTerrainHeight(325, -125), -125);
  neAstrolabe.rotation.y = -0.52;
  buildShatteredAstrolabeRuin(neAstrolabe, slotRegistry, mats, 21.0);
  root.add(neAstrolabe);

  // 將兩座星象石環遺址與 8 人斷拱營的踩實營地圓坪一併繪入地面 2048px 色標貼圖！
  roadPaintData.push(
    { type: 'plaza', x: -390, z: 112, r: 21.0 },
    { type: 'plaza', x: -425, z: -125, r: 22.0 },
    { type: 'plaza', x: 325, z: -125, r: 19.5 }
  );

  // (3) 西荒原冰蝕谷《上古神殿三拱斷橋遺址》（-332, +18，西半段雙拱尚存、中段崩塌斷裂散落雪坡！）
  const brokenBridge = new THREE.Group();
  brokenBridge.position.set(-332, getTerrainHeight(-332, 18), 18);
  brokenBridge.rotation.y = 0.36;
  for (let pi = 0; pi < 3; pi++) {
    const px = -16.0 + pi * 11.5;
    const ph = pi === 2 ? 5.2 : 9.2;
    const pier = new THREE.BoxGeometry(3.8, ph + 3.0, 6.8);
    pier.translate(px, (ph - 3.0) * 0.5, 0);
    brokenBridge.add(slotRegistry.makeBlockMesh(pier, mats.stone));
  }
  const intactDeck = new THREE.BoxGeometry(20.5, 2.4, 6.4);
  intactDeck.translate(-9.5, 9.2, 0);
  brokenBridge.add(slotRegistry.makeBlockMesh(intactDeck, mats.monument));
  const brokenTip = new THREE.BoxGeometry(5.5, 2.1, 6.2);
  brokenTip.rotateZ(-0.28);
  brokenTip.translate(2.2, 8.2, 0);
  brokenBridge.add(slotRegistry.makeBlockMesh(brokenTip, mats.monument));
  const fallenArchBlock = new THREE.BoxGeometry(6.8, 2.2, 5.8);
  fallenArchBlock.rotateZ(0.42);
  fallenArchBlock.rotateX(0.18);
  fallenArchBlock.translate(9.5, 1.1, 1.2);
  brokenBridge.add(slotRegistry.makeBlockMesh(fallenArchBlock, mats.stone));
  root.add(brokenBridge);

  // (4) 西荒原 3 處次級冷石鋼格柵晶簇裂隙
  const minorFissureCoords = [
    [-468, 178, 0.65, 0.78],
    [-615, 38, -0.42, 0.85],
    [-495, -185, 0.95, 0.72]
  ];
  for (const [fx, fz, fyaw, fsc] of minorFissureCoords) {
    const fg = new THREE.Group();
    fg.position.set(fx, getTerrainHeight(fx, fz), fz);
    fg.rotation.y = fyaw;
    buildCrystalGridFissure(fg, slotRegistry, mats, starlightCrystalMat, wildRockMat, fsc);
    root.add(fg);
  }

  // =========================================================================
  // 1C. 外環 750–775m《外環星海懸廊》崩塌崖邊古石護牆 ＆ 5 座無人半塌圓石瞭望殘塔（收緊全島邊界空曠感！）
  // =========================================================================
  const rimWallUnit = new THREE.BoxGeometry(1, 1, 1);
  rimWallUnit.translate(0, 0.5, 0);
  const rimWallMats = [];
  const rimDummy = new THREE.Object3D();
  const rimSegTotal = 72;

  for (let ri = 0; ri < rimSegTotal; ri++) {
    // 斷續殘垣（留出自然風化豁口）
    if (ri % 3 === 1) continue;
    const ang = (ri / rimSegTotal) * Math.PI * 2;
    const deg = (ang * 180) / Math.PI;
    // 避開正南託付迴廊/觀景台 (62°~118°)、西南 250° 物資站 (146°~176°) 與東大峽谷裂口 (342°~16°)
    if (deg > 62 && deg < 118) continue;
    if (deg > 146 && deg < 176) continue;
    if (deg > 342 || deg < 16) continue;

    const rr = METRICS.discRadiusM - 9.5;
    const rx = Math.cos(ang) * rr;
    const rz = Math.sin(ang) * rr;
    if (getGorgeFactor(rx, rz) > 0.02) continue;

    const ry = getTerrainHeight(rx, rz) - 1.2;
    const wh = 2.8 + ((ri * 1.7) % 3.2);
    rimDummy.position.set(rx, ry, rz);
    rimDummy.rotation.set(0, -ang + Math.PI * 0.5, 0);
    rimDummy.scale.set(18.5, wh, 2.4);
    rimDummy.updateMatrix();
    rimWallMats.push(rimDummy.matrix.clone());
  }

  if (rimWallMats.length > 0) {
    const rimWallInst = new THREE.InstancedMesh(rimWallUnit, mats.stone, rimWallMats.length);
    rimWallInst.castShadow = true;
    rimWallInst.receiveShadow = true;
    rimWallMats.forEach((m, i) => rimWallInst.setMatrixAt(i, m));
    rimWallInst.instanceMatrix.needsUpdate = true;
    rimWallInst.computeBoundingSphere();
    rimWallInst.matrixAutoUpdate = false;
    rimWallInst.updateMatrix();
    root.add(rimWallInst);
    slotRegistry.registerCollider(rimWallInst);
  }

  // 5 座外環懸崖制高點「無人半塌上古圓石瞭望殘塔」
  const rimWatchtowers = [
    [-688, -295, 13.8],
    [-475, -602, 15.2],
    [218, -732, 12.6],
    [638, -418, 14.5],
    [658, 372, 13.4]
  ];
  for (const [wx, wz, wh] of rimWatchtowers) {
    if (getGorgeFactor(wx, wz) > 0.02) continue;
    const wy = getTerrainHeight(wx, wz) - 1.6;
    const wt = new THREE.Group();
    wt.position.set(wx, wy, wz);

    const baseCyl = new THREE.CylinderGeometry(5.2, 6.2, wh * 0.65, 12);
    baseCyl.translate(0, wh * 0.325, 0);
    wt.add(slotRegistry.makeBlockMesh(baseCyl, mats.stone));

    // 上半截半邊坍塌的弧形殘塔壁
    const brokenArc = new THREE.CylinderGeometry(4.9, 5.2, wh * 0.42, 10, 1, false, 0.2, Math.PI * 1.18);
    brokenArc.translate(0, wh * 0.82, 0);
    wt.add(slotRegistry.makeBlockMesh(brokenArc, mats.monument));

    // 殘塔內微弱防風孤火號誌
    const beacon = new THREE.SphereGeometry(0.72, 8, 8);
    beacon.translate(0, wh * 0.68, 0);
    wt.add(new THREE.Mesh(beacon, mats.warmEmissive));
    root.add(wt);
  }

  // =========================================================================
  // 2. 西南 250° 大弧形石拱高架橋 + 《西門運補關卡雙塔城門樓》 + 46.5m 實心落地引橋斜坡
  // =========================================================================
  const viaductGroup = new THREE.Group();
  viaductGroup.name = 'f090_250deg_curved_viaduct_and_west_gatehouse';
  root.add(viaductGroup);

  const viaductCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-667.0, 36.4, 241.0),
    new THREE.Vector3(-525.0, 36.5, 162.0),
    new THREE.Vector3(-336.0, 21.5, 561.0),
    new THREE.Vector3(-240.0, 13.8, 575.0)
  );
  const spanCount = 30;

  function sampleViaductPoint(t) {
    const pt = viaductCurve.getPoint(t);
    const endPin = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t);
    if (endPin > 0.001) {
      const minClearY = getTerrainHeight(pt.x, pt.z) + (13.5 * Math.sin(t * Math.PI) + 5.5) * endPin;
      pt.y = Math.max(pt.y, minClearY);
    }
    return pt;
  }

  const vUnitBox = new THREE.BoxGeometry(1, 1, 1);
  const vDeckInst = new THREE.InstancedMesh(vUnitBox, mats.traversal, spanCount);
  const vParapetInst = new THREE.InstancedMesh(vUnitBox, mats.stone, spanCount * 2);
  const vPierInst = new THREE.InstancedMesh(vUnitBox, mats.stone, spanCount - 1);
  const vLampGeo = new THREE.SphereGeometry(0.42, 8, 8);
  const vLampInst = new THREE.InstancedMesh(vLampGeo, mats.warmEmissive, spanCount * 2);
  vDeckInst.castShadow = true;
  vDeckInst.receiveShadow = true;
  vParapetInst.castShadow = true;
  vPierInst.castShadow = true;
  vPierInst.receiveShadow = true;

  const vDummy = new THREE.Object3D();
  const lDummy = new THREE.Object3D();
  const viaductPath2D = [];

  for (let i = 0; i < spanCount; i++) {
    const t0 = i / spanCount;
    const t1 = (i + 1) / spanCount;
    const p0 = sampleViaductPoint(t0);
    const p1 = sampleViaductPoint(t1);
    viaductPath2D.push([p0.x, p0.z]);
    if (i === spanCount - 1) viaductPath2D.push([p1.x, p1.z]);

    const pm = p0.clone().add(p1).multiplyScalar(0.5);
    const segVec = p1.clone().sub(p0);
    const segLen = segVec.length();
    const yaw = -Math.atan2(segVec.z, segVec.x);
    const pitch = Math.asin(segVec.y / (segLen || 1));

    vDummy.position.copy(pm);
    vDummy.rotation.order = 'YXZ';
    vDummy.rotation.set(0, yaw, pitch);
    vDummy.scale.set(segLen + 0.75, 2.4, 9.6);
    vDummy.updateMatrix();
    vDeckInst.setMatrixAt(i, vDummy.matrix);

    for (let si = 0; si < 2; si++) {
      const sideZ = si === 0 ? -4.45 : 4.45;
      const wxOff = -Math.sin(yaw) * sideZ;
      const wzOff = Math.cos(yaw) * sideZ;

      vDummy.position.set(pm.x + wxOff, pm.y + 1.62, pm.z + wzOff);
      vDummy.rotation.order = 'YXZ';
      vDummy.rotation.set(0, yaw, pitch);
      vDummy.scale.set(segLen + 0.7, 0.88, 0.68);
      vDummy.updateMatrix();
      vParapetInst.setMatrixAt(i * 2 + si, vDummy.matrix);

      if (i < spanCount - 2) {
        lDummy.position.set(pm.x + wxOff, pm.y + 2.38, pm.z + wzOff);
        lDummy.rotation.set(0, 0, 0);
        lDummy.scale.setScalar(1);
      } else {
        // 停用緊貼西門門洞的最後 2 段橋欄球燈，消除門洞黃球穿模
        lDummy.position.set(0, -999, 0);
        lDummy.scale.setScalar(0);
      }
      lDummy.updateMatrix();
      vLampInst.setMatrixAt(i * 2 + si, lDummy.matrix);
    }

    if (i > 0) {
      const groundY = Math.min(getTerrainHeight(p0.x, p0.z), -2.0);
      const pierTopY = p0.y - 0.85;
      const pierH = Math.max(4.5, pierTopY - groundY);
      vDummy.position.set(p0.x, pierTopY - pierH * 0.5, p0.z);
      vDummy.rotation.set(0, yaw, 0);
      vDummy.scale.set(4.6, pierH, 8.6);
      vDummy.updateMatrix();
      vPierInst.setMatrixAt(i - 1, vDummy.matrix);
    }
  }

  for (const inst of [vDeckInst, vParapetInst, vPierInst, vLampInst]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    viaductGroup.add(inst);
  }
  slotRegistry.registerCollider(vDeckInst);
  slotRegistry.registerCollider(vParapetInst);
  slotRegistry.registerCollider(vPierInst);

  const gateYaw = -Math.atan2(14.0, 96.0);
  const westGateGroup = new THREE.Group();
  westGateGroup.name = 'f090_west_logistics_gatehouse_and_ramp';
  westGateGroup.position.set(-240.0, 0, 575.0);
  westGateGroup.rotation.y = gateYaw;
  viaductGroup.add(westGateGroup);

  // 3B 西門雙塔運補關卡＋貼牆南北雙翼引道（v4.3 升級哥德堡壘切石＋統一主城手鑿圓角深炭青灰大石板 Shader＋100% 貼身 Trimesh 碰撞！）
  const rampTexLoader = new THREE.TextureLoader();
  const gateRoadTex = rampTexLoader.load('./textures/cobble_2k_diff.webp');
  gateRoadTex.colorSpace = THREE.SRGBColorSpace;
  gateRoadTex.wrapS = gateRoadTex.wrapT = THREE.RepeatWrapping;
  gateRoadTex.anisotropy = 8;
  const gateRoadNor = rampTexLoader.load('./textures/cobble_2k_nor.webp');
  gateRoadNor.wrapS = gateRoadNor.wrapT = THREE.RepeatWrapping;
  gateRoadNor.anisotropy = 8;
  const gateSnowDiff = rampTexLoader.load('./textures/snow_2k_diff.webp');
  gateSnowDiff.colorSpace = THREE.SRGBColorSpace;
  gateSnowDiff.wrapS = gateSnowDiff.wrapT = THREE.RepeatWrapping;
  gateSnowDiff.anisotropy = 8;
  // 將 6 座新弧形哥德雕石燈柱轉為世界座標供石板局部暖金光澤反照（收緊半徑防止整條斜坡染成紅磚！）
  const rampWarmLocal = [
    [13.68,  -8.40, 7.2, 0.72],
    [13.68,   8.40, 7.2, 0.72],
    [15.63, -18.48, 7.0, 0.70],
    [22.64, -27.45, 7.0, 0.68],
    [15.63,  18.48, 7.0, 0.70],
    [22.64,  27.45, 7.0, 0.68],
    [ 0.00,   0.00, 8.2, 0.58]
  ];
  const cosG = Math.cos(gateYaw), sinG = Math.sin(gateYaw);
  const rampWarmWorld = rampWarmLocal.map(([lx, lz, r, inten]) => [
    -240.0 + lx * cosG + lz * sinG,
    575.0 - lx * sinG + lz * cosG,
    r,
    inten
  ]);
  const unifiedWestPavingMat = createOverlookStonePavingMaterial(
    gateRoadTex,
    gateRoadNor,
    gateSnowDiff,
    rampWarmWorld,
    [],
    { useSouthWallSnow: false }
  );

  // (1) 實心連續城門橋台：東緣精準收口於 X = +4.46m，頂面 Y = 14.995m 採用與主城 100% 統一之手鑿圓角深炭青灰大石板 Shader！
  const plinthGeo = new THREE.BoxGeometry(13.96, 13.0, 23.0);
  plinthGeo.translate(-2.52, 8.495, 0);
  const plinthMesh = slotRegistry.makeBlockMesh(plinthGeo, unifiedWestPavingMat, { collide: true, castShadow: false });
  plinthMesh.name = 'f090_west_gate_solid_road_plinth';
  westGateGroup.add(plinthMesh);

  // (2) 雙塔城樓全面升級為 H3.5 2K《A-04 雙塔防風城門樓》＋ 貼身中空 Trimesh 碰撞殼
  spawnGlbClones(westGateGroup, './models/landmarks/f090_north_gatehouse.glb', [
    { x: 0, y: 14.95, z: 0, rotY: Math.PI * 0.5 }
  ], {
    targetHeight: 19.5,
    sinkY: 0.25,
    frostStrength: 0.02,
    envMapIntensity: 1.18,
    castShadow: false,
    colliderUrl: './models/colliders/f090_north_gatehouse_col.glb'
  });

  // (3) 貼牆南北雙翼哥德堡壘引道（已內建多段扶壁、壓頂垛口、圓潤 3D 雪帽與雕石燈柱；地板掛接統一城鎮大石板 Shader！）
  spawnGlbClones(westGateGroup, './models/arch/f090_west_split_ramp_3b.glb', [
    { x: 0, y: 0, z: 0, rotY: 0 }
  ], {
    preserveOriginY: true,
    sinkY: 0,
    frostStrength: 0.08,
    envMapIntensity: 1.12,
    castShadow: false,
    collide: true,
    exactCollider: true
  }).then((holders) => {
    for (const h of holders) {
      h.traverse((node) => {
        if (!node.isMesh) return;
        const m = node.material;
        const mName = (m?.name || node.name || '');
        if (/UnifiedPaving/i.test(mName)) {
          node.material = unifiedWestPavingMat;
        }
      });
    }
  });

  // (4) 無縫焊死西門雙塔與南北兩側外城角塔之間的城牆空隙
  const westConnectorMats = [];
  const wcDummy = new THREE.Object3D();
  for (const sideZ of [-13.8, 13.8]) {
    wcDummy.position.set(0.0, 2.2, sideZ);
    wcDummy.rotation.set(0, Math.PI * 0.5, 0);
    wcDummy.scale.set(11.6, 13.8, 4.8);
    wcDummy.updateMatrix();
    westConnectorMats.push(wcDummy.matrix.clone());
  }
  spawnGlbInstanced(westGateGroup, './models/props/f090_city_wall_segment.glb', westConnectorMats, {
    fitBoxSize: true,
    sinkY: 0,
    frostStrength: 0.14,
    envMapIntensity: 1.06,
    castShadow: false,
    collide: true
  });

  // (5) 西門引道中央凹龕懸掛 3 幅深藍金紋公會垂旗（對齊新扶壁柱之間凹龕，已移除重複舊雪條與醜黑細柱燈！）
  {
    const bCanvas = document.createElement('canvas');
    bCanvas.width = 256;
    bCanvas.height = 512;
    const bctx = bCanvas.getContext('2d');
    bctx.clearRect(0, 0, 256, 512);
    // 燕尾旗底形
    bctx.beginPath();
    bctx.moveTo(8, 0);
    bctx.lineTo(248, 0);
    bctx.lineTo(248, 430);
    bctx.lineTo(128, 504);
    bctx.lineTo(8, 430);
    bctx.closePath();
    const bgGrad = bctx.createLinearGradient(0, 0, 0, 504);
    bgGrad.addColorStop(0.0, '#182442');
    bgGrad.addColorStop(0.55, '#1f2d4f');
    bgGrad.addColorStop(1.0, '#121b33');
    bctx.fillStyle = bgGrad;
    bctx.fill();
    // 雙層金邊
    bctx.strokeStyle = '#d4a84e';
    bctx.lineWidth = 10;
    bctx.stroke();
    bctx.strokeStyle = '#8d6826';
    bctx.lineWidth = 3;
    bctx.strokeRect(24, 18, 208, 392);
    // 中央金色蒼穹翼徽（對稱幾何展翼＋十字星劍）
    bctx.save();
    bctx.translate(128, 210);
    bctx.fillStyle = '#e0b75e';
    for (const s of [-1, 1]) {
      bctx.beginPath();
      bctx.moveTo(0, -14);
      bctx.lineTo(s * 76, -54);
      bctx.lineTo(s * 62, -26);
      bctx.lineTo(s * 82, -16);
      bctx.lineTo(s * 54, 4);
      bctx.lineTo(s * 64, 24);
      bctx.lineTo(s * 24, 18);
      bctx.lineTo(0, 32);
      bctx.closePath();
      bctx.fill();
    }
    bctx.fillStyle = '#f2d080';
    bctx.fillRect(-5, -96, 10, 178);
    bctx.fillRect(-26, -42, 52, 9);
    bctx.beginPath();
    bctx.moveTo(0, -112);
    bctx.lineTo(14, -84);
    bctx.lineTo(0, -68);
    bctx.lineTo(-14, -84);
    bctx.closePath();
    bctx.fill();
    bctx.restore();

    const bannerTex = new THREE.CanvasTexture(bCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.14
    });
    const rodMat = new THREE.MeshStandardMaterial({
      color: 0x22262e,
      roughness: 0.45,
      metalness: 0.82
    });
    const bannerSpots = [
      { z: -5.6, x: 14.32, topY: 15.15, w: 2.35, h: 6.8 },
      { z:  0.0, x: 14.32, topY: 15.15, w: 2.35, h: 6.8 },
      { z:  5.6, x: 14.32, topY: 15.15, w: 2.35, h: 6.8 }
    ];
    for (const bs of bannerSpots) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(bs.w, bs.h), bannerMat);
      cloth.position.set(bs.x, bs.topY - bs.h * 0.5, bs.z);
      cloth.rotation.y = Math.PI * 0.5;
      westGateGroup.add(cloth);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, bs.w + 0.5, 8), rodMat);
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(bs.x - 0.04, bs.topY + 0.02, bs.z);
      westGateGroup.add(rod);
    }
  }

  // =========================================================================
  // 3. 仰角飛跨 80m 高崖深谷的雙索平行迴轉礦車纜車 + 兩岸天然高懸崖頂《十二秒律動懸索橋》
  // =========================================================================
  const cableGroup = new THREE.Group();
  cableGroup.name = 'f090_east_gorge_dual_loop_cableway';
  root.add(cableGroup);

  const cP0Center = new THREE.Vector3(202, 33.0, 550);
  const cMidCenter = new THREE.Vector3(292, 48.5, 504);
  const cP1Center = new THREE.Vector3(382, getTerrainHeight(382, 460) + 18.0, 460);
  const cP2Center = new THREE.Vector3(492, getTerrainHeight(492, 424) + 16.0, 424);

  const cableDirX = cP2Center.x - cP0Center.x;
  const cableDirZ = cP2Center.z - cP0Center.z;
  const cableDirLen = Math.hypot(cableDirX, cableDirZ) || 1;
  const cableYaw = -Math.atan2(cableDirZ, cableDirX);
  const perpX = -cableDirZ / cableDirLen;
  const perpZ = cableDirX / cableDirLen;
  const halfGauge = 2.8;

  const towerSpecs = [
    { pt: cP0Center, baseY: 2.0 },
    { pt: cP1Center, baseY: getTerrainHeight(cP1Center.x, cP1Center.z) - 3.0 },
    { pt: cP2Center, baseY: getTerrainHeight(cP2Center.x, cP2Center.z) - 3.0 }
  ];

  // Batch 3：東谷 3 座索道塔全面替換為 11.6 萬面 Tripo 原生 PBR《石座鋼桁架雙滑輪索道塔》（對照 views/04.jpg！）
  for (const ts of towerSpecs) {
    const th = Math.max(14.0, ts.pt.y - ts.baseY);
    const pylonGroup = new THREE.Group();
    pylonGroup.position.set(ts.pt.x, ts.baseY, ts.pt.z);
    pylonGroup.rotation.y = cableYaw;

    const mastCol = makeOutskirtsShadowCollider(new THREE.BoxGeometry(5.6, th, 5.6));
    mastCol.position.y = th * 0.5;
    pylonGroup.add(mastCol);

    spawnGlbClones(pylonGroup, './models/outskirts/f090_cableway_tower.glb', [
      { x: 0, y: 0, z: 0, rotY: Math.PI * 0.5 }
    ], {
      targetHeight: th + 2.2,
      sinkY: 0.85,
      frostStrength: 0.22,
      envMapIntensity: 1.26,
      castShadow: false,
      colliderUrl: './models/colliders/f090_cableway_tower_col.glb'
    });
    cableGroup.add(pylonGroup);
  }

  const offsetPoint = (v, s) => new THREE.Vector3(v.x + perpX * s, v.y, v.z + perpZ * s);
  const cableCurveNorth = new THREE.CatmullRomCurve3([
    offsetPoint(cP2Center, -halfGauge),
    offsetPoint(cP1Center, -halfGauge),
    offsetPoint(cMidCenter, -halfGauge),
    offsetPoint(cP0Center, -halfGauge)
  ]);
  const cableCurveSouth = new THREE.CatmullRomCurve3([
    offsetPoint(cP0Center, halfGauge),
    offsetPoint(cMidCenter, halfGauge),
    offsetPoint(cP1Center, halfGauge),
    offsetPoint(cP2Center, halfGauge)
  ]);

  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurveNorth, 56, 0.18, 6, false), mats.silverSteel));
  cableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurveSouth, 56, 0.18, 6, false), mats.silverSteel));

  // Batch 3：6 隻動態迴轉原礦吊籃全面升級為 11.7 萬面 Tripo 原生 PBR《鉚釘冷鋼原礦吊籃》！
  for (let bi = 0; bi < 6; bi++) {
    const isInbound = bi < 3;
    const laneIdx = bi % 3;
    const basket = new THREE.Group();

    const hangerGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.8, 6);
    hangerGeo.translate(0, -0.9, 0);
    basket.add(new THREE.Mesh(hangerGeo, mats.silverSteel));

    spawnGlbClones(basket, './models/outskirts/f090_ore_gondola.glb', [
      { x: 0, y: -5.8, z: 0, rotY: isInbound ? cableYaw : cableYaw + Math.PI }
    ], {
      targetHeight: 4.8,
      sinkY: 0.0,
      frostStrength: 0.18,
      envMapIntensity: 1.28,
      castShadow: false
    });

    cableGroup.add(basket);
    oreBaskets.push({
      group: basket,
      curve: isInbound ? cableCurveNorth : cableCurveSouth,
      offset: laneIdx / 3
    });
  }

  const suspGroup = new THREE.Group();
  suspGroup.name = 'f090_gorge_suspension_bridge';
  root.add(suspGroup);

  const sbW = new THREE.Vector3(282.0, getTerrainHeight(282.0, 252.0) + 0.45, 252.0);
  const sbE = new THREE.Vector3(466.0, getTerrainHeight(466.0, 234.0) + 0.45, 234.0);
  const sbVec = sbE.clone().sub(sbW);
  const sbSpan = Math.hypot(sbVec.x, sbVec.z);
  const sbYaw = -Math.atan2(sbVec.z, sbVec.x);
  const sbPerpX = -sbVec.z / sbSpan;
  const sbPerpZ = sbVec.x / sbSpan;
  const sbWidth = 6.6;

  for (const endPt of [sbW, sbE]) {
    const abutGroup = new THREE.Group();
    abutGroup.position.set(endPt.x, endPt.y, endPt.z);
    abutGroup.rotation.y = sbYaw;

    const abutGeo = new THREE.BoxGeometry(11.0, 10.0, sbWidth + 4.4);
    abutGeo.translate(0, -4.85, 0);
    abutGroup.add(slotRegistry.makeBlockMesh(abutGeo, mats.stone));

    for (const sideZ of [-(sbWidth * 0.5 + 0.9), sbWidth * 0.5 + 0.9]) {
      const postGeo = new THREE.BoxGeometry(1.8, 13.5, 1.8);
      postGeo.translate(0, 6.75, sideZ);
      abutGroup.add(slotRegistry.makeBlockMesh(postGeo, mats.coldSteel, { wireframeMat: mats.wireSteel }));
    }
    const topBeam = new THREE.BoxGeometry(1.8, 1.5, sbWidth + 4.2);
    topBeam.translate(0, 12.8, 0);
    abutGroup.add(slotRegistry.makeBlockMesh(topBeam, mats.coldSteel, { wireframeMat: mats.wireSteel }));
    suspGroup.add(abutGroup);
  }

  const sbSegs = 22;
  const sbDeckInst = new THREE.InstancedMesh(vUnitBox, mats.traversal, sbSegs);
  const sbRailInst = new THREE.InstancedMesh(vUnitBox, mats.coldSteel, sbSegs * 2);
  const sampleBridgeDeck = (t) => {
    const p = sbW.clone().lerp(sbE, t);
    p.y -= Math.sin(t * Math.PI) * 2.4;
    return p;
  };

  for (let i = 0; i < sbSegs; i++) {
    const p0 = sampleBridgeDeck(i / sbSegs);
    const p1 = sampleBridgeDeck((i + 1) / sbSegs);
    const pm = p0.clone().add(p1).multiplyScalar(0.5);
    const segL = p1.distanceTo(p0);
    const pitch = Math.asin((p1.y - p0.y) / (segL || 1));

    vDummy.position.copy(pm);
    vDummy.rotation.order = 'YXZ';
    vDummy.rotation.set(0, sbYaw, pitch);
    vDummy.scale.set(segL + 0.35, 0.75, sbWidth);
    vDummy.updateMatrix();
    sbDeckInst.setMatrixAt(i, vDummy.matrix);

    for (let si = 0; si < 2; si++) {
      const side = si === 0 ? -1 : 1;
      const off = side * (sbWidth * 0.5 - 0.25);
      vDummy.position.set(pm.x + sbPerpX * off, pm.y + 0.85, pm.z + sbPerpZ * off);
      vDummy.rotation.order = 'YXZ';
      vDummy.rotation.set(0, sbYaw, pitch);
      vDummy.scale.set(segL + 0.3, 1.05, 0.28);
      vDummy.updateMatrix();
      sbRailInst.setMatrixAt(i * 2 + si, vDummy.matrix);
    }
  }
  for (const inst of [sbDeckInst, sbRailInst]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    suspGroup.add(inst);
    slotRegistry.registerCollider(inst);
  }

  for (const side of [-1, 1]) {
    const off = side * (sbWidth * 0.5 + 0.9);
    const cPts = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const base = sbW.clone().lerp(sbE, t);
      const towerTopY = base.y + 12.6;
      const sag = Math.sin(t * Math.PI) * 10.6;
      cPts.push(new THREE.Vector3(base.x + sbPerpX * off, towerTopY - sag, base.z + sbPerpZ * off));
    }
    const mainSuspCurve = new THREE.CatmullRomCurve3(cPts);
    suspGroup.add(new THREE.Mesh(new THREE.TubeGeometry(mainSuspCurve, 36, 0.16, 6, false), mats.silverSteel));

    for (let hIdx = 1; hIdx < 12; hIdx++) {
      const t = hIdx / 12;
      const topPt = mainSuspCurve.getPoint(t);
      const deckPt = sampleBridgeDeck(t);
      const hLen = Math.max(0.8, topPt.y - deckPt.y);
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, hLen, 5), mats.silverSteel);
      hanger.position.set(topPt.x, deckPt.y + hLen * 0.5, topPt.z);
      suspGroup.add(hanger);
    }
  }

  // 城外地面古道、礦道與巡探小徑（延伸串聯 8 人斷拱營、西星象石環與東北墜落巨齒輪！）
  const wildTrails = [
    { width: 8.8, points: [[0, 302], [0, 160], [0, 15], [0, -85], [0, -185], [0, -330], [0, -440]] },
    { width: 5.4, points: [[0, 286], [96, 276], [188, 264], [278, 252]] },
    { width: 5.8, points: [[470, 234], [494, 312], [494, 412], [394, 452]] },
    { width: 3.8, points: [[-244, 545], [-294, 418], [-342, 272], [-378, 134]] }, // 西門外 -> 8 人《斷拱守風營》南門
    { width: 3.0, points: [[-394, 92], [-410, -15], [-422, -102]] },               // 斷拱營 -> 西荒原《破碎星象石環》巡探小徑
    { width: 3.0, points: [[188, 264], [218, 95], [238, -75], [244, -172]] }       // 東北山道 -> 墜落巨齒輪遺址
  ];
  for (const wt of wildTrails) {
    roadPaintData.push({ type: 'path', tier: 'trail', width: wt.width, points: wt.points });
  }

  // =========================================================================
  // 3B. 前線攻略組敘事動線：沿城外古道設置「三層疊石指路石堆（Wayfinder Cairns）& 防風微光引路鐵燈」
  // =========================================================================
  const cairnBaseMats = [];
  const lanternPostMats = [];
  const lanternBulbMats = [];

  for (const wt of wildTrails) {
    let accum = 22.0;
    for (let i = 0; i < wt.points.length - 1; i++) {
      const [ax, az] = wt.points[i];
      const [bx, bz] = wt.points[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / (segL || 1);
      const dz = (bz - az) / (segL || 1);
      const nx = -dz;
      const nz = dx;

      while (accum < segL - 12.0) {
        const side = (cairnBaseMats.length % 2 === 0 ? 1 : -1) * (wt.width * 0.5 + 2.4);
        const cx = ax + dx * accum + nx * side;
        const cz = az + dz * accum + nz * side;
        accum += 56.0;
        if (getGorgeFactor(cx, cz) > 0.02) continue;
        const cy = getTerrainHeight(cx, cz);

        // 三層遞減指路疊石堆
        for (let tier = 0; tier < 3; tier++) {
          const s = 1.45 - tier * 0.36;
          vDummy.position.set(cx, cy + tier * 0.55 + 0.25, cz);
          vDummy.rotation.set(0, tier * 0.8, 0);
          vDummy.scale.set(s, 0.62, s * 0.88);
          vDummy.updateMatrix();
          cairnBaseMats.push(vDummy.matrix.clone());
        }

        // 每隔一處疊石堆附設一支 3.2m 防風引路微光鐵燈桿
        if (cairnBaseMats.length % 6 === 3) {
          vDummy.position.set(cx + nx * 0.9, cy + 1.5, cz + nz * 0.9);
          vDummy.rotation.set(0, 0, 0);
          vDummy.scale.set(0.12, 3.2, 0.12);
          vDummy.updateMatrix();
          lanternPostMats.push(vDummy.matrix.clone());

          lDummy.position.set(cx + nx * 0.9, cy + 3.15, cz + nz * 0.9);
          lDummy.rotation.set(0, 0, 0);
          lDummy.scale.setScalar(0.68);
          lDummy.updateMatrix();
          lanternBulbMats.push(lDummy.matrix.clone());
        }
      }
      accum = Math.max(14.0, accum - segL);
    }
  }

  if (cairnBaseMats.length > 0) {
    const cairnStoneInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.65, 0), mats.stone, cairnBaseMats.length);
    cairnStoneInst.castShadow = true;
    cairnBaseMats.forEach((m, i) => cairnStoneInst.setMatrixAt(i, m));
    cairnStoneInst.instanceMatrix.needsUpdate = true;
    cairnStoneInst.computeBoundingSphere();
    cairnStoneInst.matrixAutoUpdate = false;
    cairnStoneInst.updateMatrix();
    root.add(cairnStoneInst);
  }
  if (lanternPostMats.length > 0) {
    const postInst = new THREE.InstancedMesh(vUnitBox, mats.coldSteel, lanternPostMats.length);
    const bulbInst = new THREE.InstancedMesh(vLampGeo, mats.warmEmissive, lanternBulbMats.length);
    lanternPostMats.forEach((m, i) => postInst.setMatrixAt(i, m));
    lanternBulbMats.forEach((m, i) => bulbInst.setMatrixAt(i, m));
    for (const inst of [postInst, bulbInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      root.add(inst);
    }
  }

  // =========================================================================
  // 4. Batch 3：荒原 9 處原生 PBR《破碎星海神殿斷拱》＋ 6 尊 2K 原生 PBR《無銘持劍守望巨石像》（GPU InstancedMesh 合批！）
  // =========================================================================
  const ruinArchCoords = [
    [-345, 85, 0.4, 16.5],
    [-455, 25, -0.3, 19.0],
    [-530, -65, 0.8, 17.5],
    [-385, -185, 0.2, 15.5],
    [-485, -245, -0.5, 19.5],
    [-295, -95, 1.1, 14.5],
    [-585, 75, -0.2, 16.5],
    [165, 65, -0.6, 17.0],
    [355, -25, 0.5, 18.0]
  ];

  const ruinArchPlacements = [];
  for (const [rx, rz, rYaw, rH] of ruinArchCoords) {
    if (getGorgeFactor(rx, rz) > 0.02) continue;
    const ry = getTerrainHeight(rx, rz);
    const sc = rH / 17.5;
    ruinArchPlacements.push({ x: rx, y: ry, z: rz, rotY: rYaw, scale: sc });

    // 左右雙石柱低模代理保留軟陰影，物理碰撞全面升級為貼身 Trimesh 碰撞殼（中央拱門自由穿越！）
    for (const side of [-1, 1]) {
      const off = side * 7.8 * sc;
      const pCol = makeOutskirtsShadowCollider(new THREE.CylinderGeometry(1.6 * sc, 1.9 * sc, rH * 0.9, 8));
      pCol.position.set(rx + Math.cos(rYaw) * off, ry + rH * 0.45, rz - Math.sin(rYaw) * off);
      root.add(pCol);
    }
  }
  spawnGlbInstanced(root, './models/outskirts/f090_ruined_temple_arch.glb', ruinArchPlacements, {
    targetHeight: 17.5,
    sinkY: 1.15,
    frostStrength: 0.30,
    envMapIntensity: 1.12,
    castShadow: false,
    colliderUrl: './models/colliders/f090_ruined_temple_arch_col.glb'
  });

  const sentinelStatues = [
    { x: -124, z: -48, yaw: 0.95, scale: 1.05, tiltZ: 0.08, brokenTop: false },
    { x: 128, z: -142, yaw: -1.12, scale: 1.12, tiltZ: -0.14, brokenTop: true },
    { x: -312, z: 228, yaw: 0.42, scale: 1.18, tiltZ: 0.24, brokenTop: false },
    { x: -468, z: -162, yaw: 0.78, scale: 1.0, tiltZ: -0.18, brokenTop: true },
    { x: 232, z: 312, yaw: -1.45, scale: 1.08, tiltZ: 0.11, brokenTop: false },
    { x: 488, z: 215, yaw: -2.25, scale: 1.15, tiltZ: -0.09, brokenTop: false }
  ];

  const statuePlacements = [];
  for (const st of sentinelStatues) {
    if (getGorgeFactor(st.x, st.z) > 0.02) continue;
    const sy = getTerrainHeight(st.x, st.z);
    statuePlacements.push({
      x: st.x,
      y: sy,
      z: st.z,
      rotY: st.yaw,
      tiltZ: st.tiltZ * 0.65,
      scale: st.scale
    });

    const stCol = makeOutskirtsShadowCollider(new THREE.CylinderGeometry(3.2 * st.scale, 3.8 * st.scale, 13.5 * st.scale, 10));
    stCol.position.set(st.x, sy + 6.75 * st.scale, st.z);
    root.add(stCol);
  }
  spawnGlbInstanced(root, './models/outskirts/f090_guardian_statue.glb', statuePlacements, {
    targetHeight: 16.0,
    sinkY: 1.05,
    frostStrength: 0.28,
    envMapIntensity: 1.15,
    castShadow: false,
    colliderUrl: './models/colliders/f090_guardian_statue_col.glb'
  });

  const shatteredRuinSites = [
    [-255, 135, 0.3], [-365, -35, 1.2], [-435, 195, -0.7], [-545, 155, 0.5],
    [-235, -195, -0.4], [-355, -285, 0.9], [-515, -335, -1.1], [-185, -315, 0.2],
    [165, -265, -0.8], [265, -115, 0.6], [335, -295, -0.3], [195, 115, 1.4],
    [545, 255, -0.6], [615, 345, 0.8], [-595, -115, 0.4], [145, -395, -0.5]
  ];

  const ruinColGeo = new THREE.CylinderGeometry(0.88, 1.02, 1.0, 10);
  ruinColGeo.translate(0, 0.5, 0);
  const ruinSlabGeo = new THREE.BoxGeometry(1, 1, 1);
  const ruinColMats = [];
  const ruinSlabMats = [];
  let rSeed = 90773;
  const rRand = () => {
    rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
    return rSeed / 4294967296;
  };

  for (const [sx, sz, baseYaw] of shatteredRuinSites) {
    if (getGorgeFactor(sx, sz) > 0.03) continue;
    const sy = getTerrainHeight(sx, sz);

    vDummy.position.set(sx, sy - 0.55, sz);
    vDummy.rotation.set((rRand() - 0.5) * 0.08, baseYaw, (rRand() - 0.5) * 0.08);
    vDummy.scale.set(11.5 + rRand() * 5.0, 1.6, 8.5 + rRand() * 4.0);
    vDummy.updateMatrix();
    ruinSlabMats.push(vDummy.matrix.clone());

    const colCount = 3 + Math.floor(rRand() * 2);
    for (let c = 0; c < colCount; c++) {
      const ang = baseYaw - 0.9 + c * 0.62;
      const rad = 5.4 + rRand() * 2.2;
      const cx = sx + Math.cos(ang) * rad;
      const cz = sz + Math.sin(ang) * rad;
      const ch = 3.2 + rRand() * 6.8;
      vDummy.position.set(cx, getTerrainHeight(cx, cz) - 0.6, cz);
      vDummy.rotation.set((rRand() - 0.5) * 0.14, ang, (rRand() - 0.5) * 0.14);
      vDummy.scale.set(1.0, ch, 1.0);
      vDummy.updateMatrix();
      ruinColMats.push(vDummy.matrix.clone());
    }

    for (let f = 0; f < 2; f++) {
      const fx = sx + (rRand() - 0.5) * 14.0;
      const fz = sz + (rRand() - 0.5) * 14.0;
      vDummy.position.set(fx, getTerrainHeight(fx, fz) + 0.15, fz);
      vDummy.rotation.set(Math.PI * 0.48 + (rRand() - 0.5) * 0.16, rRand() * Math.PI, 0.12);
      vDummy.scale.set(0.95, 4.2 + rRand() * 3.5, 0.95);
      vDummy.updateMatrix();
      ruinColMats.push(vDummy.matrix.clone());
    }
  }

  if (ruinColMats.length > 0) {
    const colInst = new THREE.InstancedMesh(ruinColGeo, mats.monument, ruinColMats.length);
    colInst.castShadow = true;
    colInst.receiveShadow = true;
    ruinColMats.forEach((m, i) => colInst.setMatrixAt(i, m));
    colInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    colInst.matrixAutoUpdate = false;
    colInst.updateMatrix();
    root.add(colInst);
    slotRegistry.registerCollider(colInst);
  }
  if (ruinSlabMats.length > 0) {
    const slabInst = new THREE.InstancedMesh(ruinSlabGeo, mats.stone, ruinSlabMats.length);
    slabInst.castShadow = true;
    slabInst.receiveShadow = true;
    ruinSlabMats.forEach((m, i) => slabInst.setMatrixAt(i, m));
    slabInst.instanceMatrix.needsUpdate = true;
    slabInst.computeBoundingSphere();
    slabInst.matrixAutoUpdate = false;
    slabInst.updateMatrix();
    root.add(slabInst);
    slotRegistry.registerCollider(slabInst);
  }

  // =========================================================================
  // 5. 擴展 32 處高低錯落「寒松林帶（大松 12–15m + 幼松 4–7m + 覆雪矮灌木叢）」& 破雪風化裸岩巨石簇
  // =========================================================================
  function isClearOutskirtsSpot(px, pz, margin = 7.5) {
    const r = Math.hypot(px, pz);
    if (r > 744 || r < 40) return false;
    if (Math.hypot((px + 10) * 0.92, pz - 535) < 252 + margin) return false;
    if (getGorgeFactor(px, pz) > 0.03) return false;
    if (Math.hypot(px, pz + 505) < 66 + margin) return false;
    if (pz < 310 && pz > -465 && Math.abs(px) < 22 + margin) return false;
    // 避開東北星象石環與西古斷橋
    if (Math.hypot(px - 325, pz + 125) < 26 + margin) return false;
    if (Math.hypot(px + 332, pz - 18) < 22 + margin) return false;
    if (Math.hypot(px + 485, pz - 292) < 25 + margin) return false;
    if (Math.hypot(px + 285, pz + 245) < 23 + margin) return false;

    for (const s of OUTSKIRTS_AND_BOSS_SLOTS) {
      const sr = Math.max(s.size[0], s.size[2]) * 0.56 + margin;
      if (Math.hypot(px - s.mapPos.x, pz + s.mapPos.y) < sr) return false;
    }
    for (const wt of wildTrails) {
      for (let i = 0; i < wt.points.length - 1; i++) {
        if (distToSegment2D(px, pz, wt.points[i][0], wt.points[i][1], wt.points[i + 1][0], wt.points[i + 1][1]) < wt.width * 0.6 + margin) {
          return false;
        }
      }
    }
    for (let i = 0; i < viaductPath2D.length - 1; i++) {
      if (distToSegment2D(px, pz, viaductPath2D[i][0], viaductPath2D[i][1], viaductPath2D[i + 1][0], viaductPath2D[i + 1][1]) < 11.0 + margin) {
        return false;
      }
    }
    return true;
  }

  // 32 處順應斷層山谷背風面蔓延的高低錯落寒松林帶
  const groveCenters = [
    [-315, 435, 38, 10], [-415, 345, 42, 11], [-348, 175, 34, 9], [-448, 68, 38, 10], [-268, 285, 32, 8],
    [-555, 225, 40, 10], [-615, -35, 38, 9], [-535, 385, 36, 9], [-395, 485, 32, 8],
    [-255, -55, 36, 9], [-385, -72, 32, 8], [-325, -215, 38, 10], [-465, -295, 38, 9], [-215, -385, 34, 8],
    [-565, -225, 36, 9], [-375, -425, 34, 8], [-155, -435, 30, 7],
    [-145, 135, 32, 8], [-165, -185, 34, 9], [-98, 225, 28, 7], [105, 215, 28, 7],
    [148, 155, 34, 9], [175, -95, 36, 9], [142, -335, 34, 8], [285, -355, 38, 9], [395, -215, 36, 9],
    [225, 385, 28, 7], [248, 175, 34, 8], [535, 325, 36, 9], [595, 185, 38, 10], [465, 95, 34, 8], [635, 485, 34, 8]
  ];

  const pineAMats = [];
  const pineBMats = [];
  const shrubMats = [];

  for (const [gx, gz, gRadius, treeTarget] of groveCenters) {
    let placed = 0;
    for (let att = 0; att < 46 && placed < treeTarget; att++) {
      const ang = rRand() * Math.PI * 2;
      const dist = Math.pow(rRand(), 0.68) * gRadius;
      const tx = gx + Math.cos(ang) * dist;
      const tz = gz + Math.sin(ang) * dist;
      if (!isClearOutskirtsSpot(tx, tz, 4.2)) continue;

      placed++;
      const ty = getTerrainHeight(tx, tz) - 0.18;
      // 主松 (0.95~1.35 -> 高 11.4~16.2m) 與幼松／迎風雙幹蒼松 (0.48~0.88 -> 高 4.8~10.2m) 真實 .glb 混生！
      const isElderPine = placed <= 3;
      const useWindBentVariant = !isElderPine && rRand() < 0.36;
      const hScale = isElderPine ? 0.96 + rRand() * 0.38 : 0.48 + rRand() * 0.42;
      const leanX = (rRand() - 0.45) * 0.08;
      const leanZ = (rRand() - 0.45) * 0.08;
      const yaw = rRand() * Math.PI * 2;

      vDummy.position.set(tx, ty, tz);
      vDummy.rotation.set(leanX, yaw, leanZ);
      vDummy.scale.set(hScale, hScale * (0.94 + rRand() * 0.14), hScale);
      vDummy.updateMatrix();
      if (useWindBentVariant) {
        pineBMats.push(vDummy.matrix.clone());
      } else {
        pineAMats.push(vDummy.matrix.clone());
      }

      // 林緣伴生精雕覆霜冬青灌木與微光花簇（取代多面體假灌木球！）
      if (rRand() < 0.72) {
        const sx = tx + (rRand() - 0.5) * 8.5;
        const sz = tz + (rRand() - 0.5) * 8.5;
        if (getGorgeFactor(sx, sz) < 0.03) {
          const bScale = 0.85 + rRand() * 0.95;
          shrubMats.push({
            x: sx,
            y: getTerrainHeight(sx, sz),
            z: sz,
            rotY: rRand() * Math.PI * 2,
            scale: bScale
          });
        }
      }
    }
  }

  // 批次掛載 Blender 5.3 獨立建模的兩款高海拔覆雪寒松 .glb（免投高模陰影以省 ShadowMap 算力，保留接收陰影！）
  spawnGlbInstanced(root, './models/foliage/f090_alpine_pine_a.glb', pineAMats, {
    targetHeight: 12.0,
    sinkY: 0.05,
    frostStrength: 0.18,
    castShadow: false
  });
  spawnGlbInstanced(root, './models/foliage/f090_alpine_pine_b.glb', pineBMats, {
    targetHeight: 9.6,
    sinkY: 0.05,
    frostStrength: 0.18,
    castShadow: false
  });

  if (shrubMats.length > 0) {
    spawnGlbInstanced(root, './models/props/f090_snow_bush.glb', shrubMats, {
      targetHeight: 1.15,
      sinkY: 0.06,
      frostStrength: 0.16,
      cullDistance: 210,
      castShadow: false
    });
  }

  // 破雪風化冷玄武岩巨石簇（0 積分 Blender 精雕 2 款覆雪玄武岩巨石替換原本 580 顆多面體假石頭！免投陰影省算力）
  const cragAPlacements = [];
  const boulderBPlacements = [];

  for (let attempt = 0; attempt < 1800 && (cragAPlacements.length + boulderBPlacements.length) < 420; attempt++) {
    const ang = rRand() * Math.PI * 2;
    const rad = 115 + Math.sqrt(rRand()) * 620;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    if (!isClearOutskirtsSpot(cx, cz, 3.6)) continue;

    const clusterCount = 1 + Math.floor(rRand() * 2.2);
    for (let k = 0; k < clusterCount; k++) {
      const ox = cx + (k === 0 ? 0 : (rRand() - 0.5) * 9.0);
      const oz = cz + (k === 0 ? 0 : (rRand() - 0.5) * 9.0);
      if (getGorgeFactor(ox, oz) > 0.04) continue;
      const oy = getTerrainHeight(ox, oz);
      const useTallCrag = k === 0 && rRand() < 0.34;
      const sc = useTallCrag ? 0.85 + rRand() * 1.15 : 0.72 + rRand() * 1.25;
      const entry = {
        x: ox,
        y: oy,
        z: oz,
        tiltX: (rRand() - 0.5) * 0.14,
        rotY: rRand() * Math.PI * 2,
        tiltZ: (rRand() - 0.5) * 0.14,
        scale: sc
      };
      if (useTallCrag) cragAPlacements.push(entry);
      else boulderBPlacements.push(entry);
    }
  }

  if (cragAPlacements.length > 0) {
    spawnGlbInstanced(root, './models/props/f090_snow_rock_b.glb', cragAPlacements, {
      targetHeight: 6.2,
      sinkY: 0.55,
      frostStrength: 0.12,
      cullDistance: 460,
      castShadow: false
    });
  }
  if (boulderBPlacements.length > 0) {
    spawnGlbInstanced(root, './models/props/f090_snow_rock_a.glb', boulderBPlacements, {
      targetHeight: 3.1,
      sinkY: 0.32,
      frostStrength: 0.12,
      cullDistance: 420,
      castShadow: false
    });
  }

  // =========================================================================
  // 6. 北中軸《無銘試劍原》320 柄真實冷兵器古劍 .glb 碑林（直劍 / 細劍 / 野太刀三款混插凍土！）
  // =========================================================================
  const wildSwordCount = 320;
  let sSeed = 90320;
  const sRand = () => {
    sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
    return sSeed / 4294967296;
  };

  const wildStraightSwords = [];
  const wildRapiers = [];
  const wildNodachis = [];

  for (let i = 0; i < wildSwordCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sx = side * (8.5 + Math.pow(sRand(), 1.35) * 145);
    let sz = 275 - sRand() * 710;
    for (const gateZ of [-15, -85, -185, -330]) {
      if (Math.abs(sz - gateZ) < 5.5 && Math.abs(sx) < 42) {
        sz += 8.5;
      }
    }
    const sy = getTerrainHeight(sx, sz);
    const isMonumental = i % 19 === 0;
    const sc = isMonumental ? 1.85 + sRand() * 0.85 : 0.78 + sRand() * 0.58;
    const entry = {
      x: sx,
      y: sy,
      z: sz,
      tiltX: (sRand() - 0.5) * 0.28,
      rotY: sRand() * Math.PI * 2,
      tiltZ: (sRand() - 0.5) * 0.32,
      scale: sc
    };
    if (isMonumental || i % 5 === 0) wildNodachis.push(entry);
    else if (i % 3 === 0) wildRapiers.push(entry);
    else wildStraightSwords.push(entry);
  }

  // 分為南北 3 區段合批＋250m 視距剔除：在守燈廊城內與南側鳥瞰時 0 繪製（省 518 萬面），步出北門立即 100% 滿血顯現！
  const swordZones = [
    { straight: [], rapier: [], nodachi: [] },
    { straight: [], rapier: [], nodachi: [] },
    { straight: [], rapier: [], nodachi: [] }
  ];
  for (const e of wildStraightSwords) swordZones[e.z > 0 ? 0 : e.z > -220 ? 1 : 2].straight.push(e);
  for (const e of wildRapiers) swordZones[e.z > 0 ? 0 : e.z > -220 ? 1 : 2].rapier.push(e);
  for (const e of wildNodachis) swordZones[e.z > 0 ? 0 : e.z > -220 ? 1 : 2].nodachi.push(e);

  for (const zBucket of swordZones) {
    spawnGlbInstanced(root, '../floor-001/models/weapon_straight_sword.glb', zBucket.straight, {
      targetHeight: 2.35,
      invertSwordTipDown: true,
      frostStrength: 0.36,
      envMapIntensity: 1.65,
      cullDistance: 250,
      castShadow: false
    });
    spawnGlbInstanced(root, '../floor-001/models/weapon_rapier.glb', zBucket.rapier, {
      targetHeight: 2.45,
      invertSwordTipDown: true,
      frostStrength: 0.36,
      envMapIntensity: 1.70,
      cullDistance: 250,
      castShadow: false
    });
    spawnGlbInstanced(root, '../floor-001/models/weapon_nodachi.glb', zBucket.nodachi, {
      targetHeight: 2.95,
      invertSwordTipDown: true,
      frostStrength: 0.36,
      envMapIntensity: 1.68,
      cullDistance: 250,
      castShadow: false
    });
  }

  // 前線營地精雕 .glb 道具補強（8 人斷拱守風營 & 北門劍前最後孤營 — 170m 遠距剔除＋免投陰影）
  spawnGlbClones(root, '../floor-001/models/env/env_gothic_brazier.glb', [
    { x: -12.5, y: getTerrainHeight(-12.5, -372), z: -372, rotY: 0.3 },
    { x: -374, y: getTerrainHeight(-374, 128), z: 128, rotY: 0.8 }
  ], { targetHeight: 2.05, frostStrength: 0.26, cullDistance: 170, castShadow: false });

  spawnGlbInstanced(root, '../floor-080/models/props/wooden_military_crate.glb', [
    { x: -16.5, y: getTerrainHeight(-16.5, -375), z: -375, rotY: 0.2, scale: 1.0 },
    { x: -15.1, y: getTerrainHeight(-15.1, -375.4), z: -375.4, rotY: 0.7, scale: 0.92 },
    { x: -386, y: getTerrainHeight(-386, 102), z: 102, rotY: 0.4, scale: 1.05 },
    { x: -384.5, y: getTerrainHeight(-384.5, 102.5), z: 102.5, rotY: -0.3, scale: 0.95 }
  ], { targetHeight: 0.95, frostStrength: 0.34, cullDistance: 170, castShadow: false });

  function update(elapsed) {
    for (const c of craneCrates) {
      c.holder.position.y = -14.0 + Math.sin(elapsed * 0.55 + c.phase) * 5.8;
      c.holder.rotation.z = Math.sin(elapsed * 0.95 + c.phase) * 0.04;
    }

    for (const b of oreBaskets) {
      const t = (elapsed * 0.042 + b.offset) % 1.0;
      const pos = b.curve.getPointAt(t);
      b.group.position.copy(pos);
      b.group.rotation.z = Math.sin(elapsed * 1.5 + b.offset * 6.28) * 0.05;
    }

    for (const pw of pulleyWheels) {
      pw.rotation.x = Math.sin(elapsed * ((Math.PI * 2) / 12.0)) * 0.85;
    }
  }

  return { root, update, roadPaintData };
}
