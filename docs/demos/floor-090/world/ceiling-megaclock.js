/**
 * 第 90 層《蒼穹迴廊》— 《蒼穹古紀・渾天星殿巨構 (v2.0)》3D Skill 終極精雕版
 *
 * 完整實裝四大核心升級（零碰撞衝突、零點光源增加、單一共享 2K 貼圖池防爆 VRAM）：
 * 1. 共享 2K 渾天儀深蝕刻 PBR 材質池 (./textures/megaclock/f090_*_2k_{diff,nor,rough,emit}.webp)：
 *    刻滿游標尺刻度、黃道星軌、古盧恩符文與髮絲級冰藍星輝溝槽，自動釋放 GLB 內嵌小圖並統一替換為 2K 原生高刷貼圖。
 * 2. 第 91 層 1,252 米「哥德交叉肋拱星軌大穹頂」：
 *    底盤直接映射 2K 渾天大星盤星軌圖 + 16 道哥德弧形主拱肋 + 8 道外環聖堂尖拱門廊 + 5 圈蝕刻渾天浮雕環。
 * 3. 22 顆哥德開叉鏤空雕花巨輪 + Ø37m 多層星盤浮雕巨擺（最低點嚴守 Y = 80.50m）。
 * 4. 荒原 4 座「古神殿浮雕石座 × Ø15.6m 巨型咬合張力齒輪絞盤」：
 *    深埋 -8.5m 絕不露底，下段 60m 拉出立體交扣重型鍛鐵巨型鎖鏈與八芒星刺雕花抱箍，上段無縫接續 6 股螺旋絞股冷銀巨纜直通天頂！
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../../floor-001/glb-rig-loader.js';
import { FLOOR_META, METRICS } from '../config/world-data.js';
import { getTerrainHeight } from '../engine/terrain-collision.js';

const MEGACLOCK_GLB_BASE = new URL('../models/megaclock/', import.meta.url);
const MEGACLOCK_TEX_BASE = new URL('../textures/megaclock/', import.meta.url);

function makeRingExtrudeGeometry(outerR, innerR, depth, curveSegments = 84) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, Math.max(0.5, innerR), 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, depth * 0.5, 0);

  // Assign clean polar strip UVs to ring beams so 2K astrolabe vernier ticks wrap concentrically!
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const rSpan = Math.max(1.0, outerR - innerR);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    uvs[i * 2] = (ang / (Math.PI * 2) + 0.5) * 18.0;
    uvs[i * 2 + 1] = (rad - innerR) / rSpan;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function createStarVaultDiscGeometry(radius, segments = 96) {
  const geo = new THREE.CircleGeometry(radius, segments);
  geo.rotateX(Math.PI * 0.5); // Face straight DOWN toward the player looking up!
  return geo;
}

function computeTiltedGearVerticalRise(radius, tubeH, tiltX, tiltZ) {
  const cosTilt = Math.cos(tiltX) * Math.cos(tiltZ);
  const sinTilt = Math.sqrt(Math.max(0, 1.0 - cosTilt * cosTilt));
  const outerR = radius * 1.052 + 1.8;
  return outerR * sinTilt + tubeH * 1.15;
}

function createSharedAstrolabeMaterials() {
  const texLoader = new THREE.TextureLoader();
  const load2k = (rel, isColor, repeatX = 1, repeatY = 1) => {
    const t = texLoader.load(new URL(rel, MEGACLOCK_TEX_BASE).href);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 16;
    if (repeatX !== 1 || repeatY !== 1) t.repeat.set(repeatX, repeatY);
    return t;
  };

  const astrolabeRimMat = new THREE.MeshStandardMaterial({
    name: 'F090_Shared_Astrolabe_2K',
    map: load2k('f090_astrolabe_rim_2k_diff.webp', true),
    normalMap: load2k('f090_astrolabe_rim_2k_nor.webp', false),
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: load2k('f090_astrolabe_rim_2k_rough.webp', false),
    emissiveMap: load2k('f090_astrolabe_rim_2k_emit.webp', true),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.18,
    metalness: 0.89,
    roughness: 0.40,
    envMapIntensity: 1.42
  });

  const vaultStarchartMat = new THREE.MeshStandardMaterial({
    name: 'F090_Shared_Vault_Starchart_2K',
    map: load2k('f090_vault_starchart_2k_diff.webp', true),
    normalMap: load2k('f090_vault_starchart_2k_nor.webp', false),
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: load2k('f090_vault_starchart_2k_rough.webp', false),
    emissiveMap: load2k('f090_vault_starchart_2k_emit.webp', true),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.15,
    metalness: 0.78,
    roughness: 0.52,
    envMapIntensity: 1.2
  });

  const templeReliefMat = new THREE.MeshStandardMaterial({
    name: 'F090_Shared_Temple_Relief_2K',
    map: load2k('f090_temple_relief_2k_diff.webp', true),
    normalMap: load2k('f090_temple_relief_2k_nor.webp', false),
    normalScale: new THREE.Vector2(1.8, 1.8),
    roughnessMap: load2k('f090_temple_relief_2k_rough.webp', false),
    emissiveMap: load2k('f090_temple_relief_2k_emit.webp', true),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.82,
    metalness: 0.12,
    roughness: 0.76,
    envMapIntensity: 1.05
  });

  const darkForgedMat = new THREE.MeshStandardMaterial({
    name: 'F090_Shared_ColdSteel_Dark',
    color: new THREE.Color(0x27303f),
    metalness: 0.88,
    roughness: 0.44,
    envMapIntensity: 1.3
  });

  const coldSilverCableMat = new THREE.MeshStandardMaterial({
    name: 'F090_Shared_ColdSteel_Cable',
    color: new THREE.Color(0x9fb0c4),
    metalness: 0.90,
    roughness: 0.30,
    envMapIntensity: 1.42
  });

  return { astrolabeRimMat, vaultStarchartMat, templeReliefMat, darkForgedMat, coldSilverCableMat };
}

function swapToShared2kSuite(rootObj, suite) {
  const toDispose = new Set();
  rootObj.traverse((n) => {
    if (!n.isMesh) return;
    n.castShadow = false;
    n.receiveShadow = false;
    const oldM = n.material;
    if (!oldM) return;
    const mName = oldM.name || '';
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
      if (oldM[k]) toDispose.add(oldM[k]);
    }
    if (n.name && n.name.includes('wire_ropes')) {
      n.material = suite.coldSilverCableMat;
    } else if (mName.includes('Temple_Stone')) {
      n.material = suite.templeReliefMat;
    } else if (mName.includes('Astrolabe')) {
      n.material = suite.astrolabeRimMat;
    } else {
      n.material = suite.darkForgedMat;
    }
  });
  for (const tex of toDispose) {
    tex.dispose();
  }
}

export function buildCeilingAndMegaclock(scene, slotRegistry) {
  const mats = slotRegistry.materials;
  const root = new THREE.Group();
  root.name = 'f090_ceiling_and_megaclock';
  scene.add(root);

  const suite = createSharedAstrolabeMaterials();
  const loader = getSmartGltfLoader();
  const loadMasterGlb = (filename) =>
    new Promise((resolve, reject) => {
      loader.load(
        new URL(filename, MEGACLOCK_GLB_BASE).href,
        (gltf) => {
          swapToShared2kSuite(gltf.scene, suite);
          resolve(gltf.scene);
        },
        undefined,
        reject
      );
    });

  const trussBottomY = METRICS.floor91TrussBottomYM; // 314m
  const ceilingY = METRICS.floor91CeilingYM;         // 322m
  const ceilR = METRICS.floor91RadiusM;              // 626m
  const ceilCenterZ = METRICS.floor91CenterZM;       // +118m

  // =========================================================================
  // 1. 第 91 層 1,252 米「蒼穹渾天大星盤穹頂 ＋ 哥德交叉肋拱桁架」（零破洞）
  // =========================================================================
  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'f091_astrolabe_vault_deck';
  ceilingGroup.position.set(0, 0, ceilCenterZ);
  root.add(ceilingGroup);

  // Solid outer structural deck above Y=322m
  const slabThickness = 12.0;
  const fullDeckGeo = new THREE.CylinderGeometry(ceilR - 4.0, ceilR, slabThickness, 96);
  fullDeckGeo.translate(0, ceilingY + slabThickness * 0.5, 0);
  ceilingGroup.add(new THREE.Mesh(fullDeckGeo, suite.darkForgedMat));

  // Underside 1,252m Celestial Star-Chart Vault Face at Y = ceilingY - 0.35m!
  const vaultStarDisc = new THREE.Mesh(createStarVaultDiscGeometry(ceilR - 3.0, 96), suite.vaultStarchartMat);
  vaultStarDisc.position.y = ceilingY - 0.35;
  ceilingGroup.add(vaultStarDisc);

  // 5 Concentric Polar-Engraved Astrolabe Vault Rings
  for (const [ringR, ringW, ringH] of [
    [ceilR, 18.0, 9.5],
    [ceilR * 0.78, 12.0, 7.5],
    [ceilR * 0.56, 13.0, 8.2],
    [ceilR * 0.34, 12.0, 8.6],
    [118.0, 15.0, 9.6]
  ]) {
    const beamGeo = makeRingExtrudeGeometry(ringR, ringR - ringW, ringH, 96);
    beamGeo.translate(0, ceilingY - ringH * 0.5 + 0.4, 0);
    ceilingGroup.add(new THREE.Mesh(beamGeo, suite.astrolabeRimMat));
  }

  // Central Stepped Astrolabe Boss
  const centerBossGeo = new THREE.CylinderGeometry(48.0, 36.0, 12.0, 32);
  centerBossGeo.translate(0, ceilingY - 5.5, 0);
  ceilingGroup.add(new THREE.Mesh(centerBossGeo, suite.astrolabeRimMat));

  // 16 Curved Gothic Cathedral Vaulted Radial Arch Ribs (merged into 1 single Draw Call!)
  const archRibGeos = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const steps = 8;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const r0 = 42.0 + t0 * (ceilR - 50.0);
      const r1 = 42.0 + t1 * (ceilR - 50.0);
      // Graceful cathedral vault arch curve dipping down at outer pillar perimeter & center boss
      const y0 = ceilingY - 4.2 - Math.pow(Math.abs(t0 - 0.5) * 2.0, 2.2) * 14.5;
      const y1 = ceilingY - 4.2 - Math.pow(Math.abs(t1 - 0.5) * 2.0, 2.2) * 14.5;
      const segLen = Math.hypot(r1 - r0, y1 - y0) * 1.05;
      const pitch = Math.atan2(y1 - y0, r1 - r0);
      const midR = (r0 + r1) * 0.5;
      const midY = (y0 + y1) * 0.5;

      const segGeo = new THREE.BoxGeometry(7.2, 6.8, segLen);
      segGeo.rotateX(-pitch);
      segGeo.rotateY(-ang + Math.PI * 0.5);
      segGeo.translate(Math.cos(ang) * midR, midY, Math.sin(ang) * midR);
      archRibGeos.push(segGeo);
    }
  }
  ceilingGroup.add(new THREE.Mesh(mergeGeometries(archRibGeos, false), suite.astrolabeRimMat));

  // =========================================================================
  // 2. 外環 8 座哥德聖堂多束簇柱與傘狀尖拱柱頭 (f090_ceiling_rib_pillar.glb)
  // =========================================================================
  const pillarAnglesDeg = [24, 64, 116, 154, 206, 244, 296, 336];
  const pillarMounts = [];
  const pillarTopPts = [];

  for (let i = 0; i < pillarAnglesDeg.length; i++) {
    const rad = (pillarAnglesDeg[i] * Math.PI) / 180;
    const topX = Math.cos(rad) * (ceilR - 12.0);
    const topZ = ceilCenterZ + Math.sin(rad) * (ceilR - 12.0);
    pillarTopPts.push(new THREE.Vector3(topX, ceilingY - 16.0, topZ));

    let baseX = Math.cos(rad) * 726.0;
    let baseZ = Math.sin(rad) * 726.0;
    const baseR = Math.hypot(baseX, baseZ);
    if (baseR > 738) {
      baseX *= 738 / baseR;
      baseZ *= 738 / baseR;
    }

    const surfaceY = getTerrainHeight(baseX, baseZ);
    const anchorBottomY = -26.0;
    const plinthTopY = Math.max(surfaceY + 4.5, 8.5);
    const plinthH = plinthTopY - anchorBottomY;

    const deepPlinthGeo = new THREE.CylinderGeometry(16.5, 22.5, plinthH, 16);
    deepPlinthGeo.translate(baseX, anchorBottomY + plinthH * 0.5, baseZ);
    root.add(new THREE.Mesh(deepPlinthGeo, suite.templeReliefMat));

    const pStart = new THREE.Vector3(baseX, plinthTopY + 0.5, baseZ);
    const pEnd = new THREE.Vector3(topX, ceilingY - 1.0, topZ);
    const shaftVec = pEnd.clone().sub(pStart);
    const shaftLen = shaftVec.length();

    const shaftHolder = new THREE.Group();
    shaftHolder.position.copy(pStart);
    shaftHolder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftVec.clone().normalize());
    root.add(shaftHolder);
    pillarMounts.push({ holder: shaftHolder, shaftLen });
  }

  // Perimeter Gothic Pointed Vault Arches spanning between the 8 colossal pillars (1 Draw Call!)
  const perimeterArchGeos = [];
  for (let i = 0; i < pillarTopPts.length; i++) {
    const pA = pillarTopPts[i];
    const pB = pillarTopPts[(i + 1) % pillarTopPts.length];
    const segs = 10;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const ptAt = (t) => {
        const p = pA.clone().lerp(pB, t);
        // Pointed Gothic arch apex touching ceilingY - 4m at t=0.5, dipping -36m at pillar capitals
        const archLift = (1.0 - Math.pow(Math.abs(t - 0.5) * 2.0, 1.55)) * 28.0 - 16.0;
        p.y += archLift;
        return p;
      };
      const q0 = ptAt(t0);
      const q1 = ptAt(t1);
      const dir = q1.clone().sub(q0);
      const len = dir.length() * 1.06;
      const mid = q0.clone().add(q1).multiplyScalar(0.5);
      const box = new THREE.BoxGeometry(6.4, 7.6, len);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
      box.applyQuaternion(quat);
      box.translate(mid.x, mid.y, mid.z);
      perimeterArchGeos.push(box);
    }
  }
  root.add(new THREE.Mesh(mergeGeometries(perimeterArchGeos, false), suite.astrolabeRimMat));

  loadMasterGlb('f090_ceiling_rib_pillar.glb')
    .then((pillarMaster) => {
      for (const pm of pillarMounts) {
        const inst = pillarMaster.clone(true);
        inst.scale.set(1.05, pm.shaftLen / 100.0, 1.05);
        pm.holder.add(inst);
      }
    })
    .catch((err) => console.warn('[F090 Megaclock v2] Rib pillar GLB load warning:', err));

  // =========================================================================
  // 3. 22 顆哥德開叉鏤空雕花渾天巨輪 (f090_megaclock_gear_master.glb)
  // =========================================================================
  const clockHub = new THREE.Group();
  clockHub.name = 'f090_irregular_tilted_megaclock';
  clockHub.position.set(0, trussBottomY, ceilCenterZ + 18.0);
  root.add(clockHub);

  const armillarySpecs = [
    { ox: 14, yOff: -42, oz: -12, r: 380, tubeH: 8.2, tiltX: -0.05, tiltZ: 0.06, speed: -0.011 },
    { ox: -128, yOff: -56, oz: 42, r: 265, tubeH: 7.2, tiltX: 0.08, tiltZ: -0.10, speed: 0.015 },
    { ox: -46, yOff: -112, oz: 48, r: 222, tubeH: 6.8, tiltX: 0.12, tiltZ: 0.43, speed: 0.021 },
    { ox: 54, yOff: -110, oz: 14, r: 206, tubeH: 6.4, tiltX: -0.15, tiltZ: -0.45, speed: -0.027 },
    { ox: -16, yOff: -102, oz: 72, r: 174, tubeH: 5.8, tiltX: 0.47, tiltZ: -0.15, speed: 0.034 },
    { ox: 18, yOff: -104, oz: 52, r: 136, tubeH: 5.2, tiltX: -0.21, tiltZ: 0.56, speed: 0.048 }
  ];

  const subGearSpecs = [
    { x: -245, y: -68, z: 105, r: 118, h: 5.2, speed: -0.042, tiltX: 0.20, tiltZ: 0.25 },
    { x: -355, y: -62, z: -35, r: 136, h: 5.6, speed: 0.031, tiltX: -0.14, tiltZ: 0.19 },
    { x: -285, y: -74, z: -185, r: 96, h: 4.6, speed: -0.054, tiltX: 0.25, tiltZ: -0.22 },
    { x: 225, y: -70, z: 115, r: 108, h: 5.0, speed: 0.048, tiltX: -0.24, tiltZ: -0.28 },
    { x: 345, y: -62, z: -20, r: 132, h: 5.4, speed: -0.033, tiltX: 0.15, tiltZ: -0.18 },
    { x: 268, y: -68, z: -195, r: 102, h: 4.8, speed: 0.046, tiltX: -0.22, tiltZ: 0.23 },
    { x: -115, y: -102, z: 155, r: 74, h: 4.2, speed: -0.072, tiltX: 0.34, tiltZ: -0.20 },
    { x: 112, y: -98, z: 172, r: 68, h: 4.0, speed: 0.078, tiltX: -0.32, tiltZ: 0.24 },
    { x: 215, y: -58, z: -65, r: 128, h: 5.2, speed: 0.038, tiltX: 0.13, tiltZ: -0.20 },
    { x: -175, y: -58, z: -95, r: 146, h: 5.6, speed: -0.032, tiltX: -0.16, tiltZ: 0.17 },
    { x: 64, y: -74, z: -175, r: 112, h: 4.8, speed: 0.045, tiltX: -0.28, tiltZ: 0.22 },
    { x: -78, y: -68, z: -265, r: 152, h: 5.8, speed: -0.029, tiltX: 0.18, tiltZ: -0.21 },
    { x: 168, y: -76, z: -305, r: 88, h: 4.4, speed: 0.058, tiltX: -0.28, tiltZ: -0.23 },
    { x: -205, y: -68, z: -325, r: 82, h: 4.2, speed: 0.064, tiltX: 0.24, tiltZ: 0.27 },
    { x: 22, y: -72, z: -435, r: 124, h: 5.2, speed: 0.036, tiltX: 0.22, tiltZ: -0.18 },
    { x: -72, y: -82, z: -458, r: 66, h: 4.0, speed: -0.074, tiltX: -0.34, tiltZ: 0.28 }
  ];

  const rotatingGears = [];
  const hangerGeos = [];

  const registerGearMount = (gx, gy, gz, r, h, tiltX, tiltZ, speed) => {
    const rise = computeTiltedGearVerticalRise(r, h, tiltX, tiltZ);
    const safeY = Math.min(gy, -(rise + 8.5));

    const pivot = new THREE.Group();
    pivot.position.set(gx, safeY, gz);
    pivot.rotation.set(tiltX, 0, tiltZ);

    const spinNode = new THREE.Group();
    pivot.add(spinNode);
    clockHub.add(pivot);

    const hangerH = Math.abs(safeY) + 6.0;
    const hangerGeo = new THREE.CylinderGeometry(2.4, 3.6, hangerH, 12);
    hangerGeo.translate(gx, safeY + hangerH * 0.5, gz);
    hangerGeos.push(hangerGeo);

    rotatingGears.push({ spinNode, r, h, speed });
  };

  for (const s of armillarySpecs) {
    registerGearMount(s.ox, s.yOff, s.oz, s.r, s.tubeH, s.tiltX, s.tiltZ, s.speed);
  }
  for (const g of subGearSpecs) {
    registerGearMount(g.x, g.y, g.z, g.r, g.h, g.tiltX, g.tiltZ, g.speed);
  }
  clockHub.add(new THREE.Mesh(mergeGeometries(hangerGeos, false), suite.astrolabeRimMat));

  loadMasterGlb('f090_megaclock_gear_master.glb')
    .then((gearMaster) => {
      for (const item of rotatingGears) {
        const gClone = gearMaster.clone(true);
        const sXZ = item.r / 10.0;
        const sY = (item.h / 1.34) * 1.05;
        gClone.scale.set(sXZ, sY, sXZ);
        gClone.position.y = -0.80 * sY;
        item.spinNode.add(gClone);
      }
    })
    .catch((err) => console.warn('[F090 Megaclock v2] Gear master GLB load warning:', err));

  // =========================================================================
  // 4. 12 秒週期 Ø37m 星盤浮雕巨擺 (f090_megaclock_pendulum.glb，嚴守最低點 Y = 80.50m)
  // =========================================================================
  const pendulumPivot = new THREE.Group();
  pendulumPivot.name = 'f090_12s_giant_pendulum';
  pendulumPivot.position.set(-4, -118, 105); // 世界樞軸高度 Y = 196.0m
  clockHub.add(pendulumPivot);

  loadMasterGlb('f090_megaclock_pendulum.glb')
    .then((pendulumModel) => {
      pendulumModel.position.set(0, -115.50, 0);
      pendulumPivot.add(pendulumModel);
    })
    .catch((err) => console.warn('[F090 Megaclock v2] Pendulum GLB load warning:', err));

  // =========================================================================
  // 5. 荒原 4 座「古神殿巨齒輪張力錨墩 ＋ 下段 60m 重型交扣鎖鏈 ＋ 上段絞股星環鋼纜」
  // =========================================================================
  const tensionAnchors = [
    { gx: -545, gz: -195, tx: -340, tz: -180 },
    { gx: -585, gz: 135,  tx: -380, tz: 145 },
    { gx: 395,  gz: -285, tx: 250,  tz: -220 },
    { gx: 605,  gz: 285,  tx: 430,  tz: 265 }
  ];

  const anchorPlacements = [];
  for (const ta of tensionAnchors) {
    const gy = getTerrainHeight(ta.gx, ta.gz);
    const ceilPt = new THREE.Vector3(ta.tx, ceilingY - 4.0, ta.tz);
    const cableDirHoriz = new THREE.Vector3(ceilPt.x - ta.gx, 0, ceilPt.z - ta.gz).normalize();
    const anchorYaw = Math.atan2(cableDirHoriz.x, cableDirHoriz.z);

    const anchorHolder = new THREE.Group();
    // Lower 8.6m of temple stone cradle buries below gy -> ZERO floating box corner on sloped snow!
    anchorHolder.position.set(ta.gx, gy - 8.5, ta.gz);
    anchorHolder.rotation.y = anchorYaw;
    root.add(anchorHolder);

    // Chains launch cleanly out of the twin chain-hawse shackles above the Ø15.6m toothed winch gear
    const cableStart = new THREE.Vector3(
      ta.gx + cableDirHoriz.x * 5.2,
      gy + 14.2,
      ta.gz + cableDirHoriz.z * 5.2
    );
    const cableVec = ceilPt.clone().sub(cableStart);
    const cableLen = cableVec.length();
    const cableUnit = cableVec.clone().normalize();

    const cableHolder = new THREE.Group();
    cableHolder.position.copy(cableStart);
    const xRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), cableUnit).normalize();
    const zPerp = new THREE.Vector3().crossVectors(xRight, cableUnit).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(xRight, cableUnit, zPerp);
    cableHolder.quaternion.setFromRotationMatrix(rotMat);
    root.add(cableHolder);

    anchorPlacements.push({ anchorHolder, cableHolder, cableLen });
  }

  Promise.all([
    loadMasterGlb('f090_tension_anchor_base.glb'),
    loadMasterGlb('f090_anchor_chain_seg.glb'),
    loadMasterGlb('f090_twisted_steel_cable.glb')
  ])
    .then(([anchorMaster, chainSegMaster, cableSegMaster]) => {
      const segBaseLen = 20.0;
      const lowerChainSegCount = 3; // Lower 60m is giant interlocking forged iron chains + spiked star collars!
      const chainMatrices = [];
      const cableMatrices = [];
      const localMat = new THREE.Matrix4();
      const segPos = new THREE.Vector3();
      const segQuat = new THREE.Quaternion();
      const segScale = new THREE.Vector3();

      for (const ap of anchorPlacements) {
        ap.anchorHolder.add(anchorMaster.clone(true));
        ap.cableHolder.updateMatrix();

        const totalSegs = Math.max(4, Math.round(ap.cableLen / segBaseLen));
        const exactSegScaleY = ap.cableLen / (totalSegs * segBaseLen);
        for (let s = 0; s < totalSegs; s++) {
          segPos.set(0, s * segBaseLen * exactSegScaleY, 0);
          segScale.set(1.0, exactSegScaleY, 1.0);
          localMat.compose(segPos, segQuat, segScale);
          const worldMat = new THREE.Matrix4().multiplyMatrices(ap.cableHolder.matrix, localMat);
          if (s < lowerChainSegCount) chainMatrices.push(worldMat);
          else cableMatrices.push(worldMat);
        }
      }

      // Batch all chains and twisted cables into InstancedMeshes (~4 draw calls instead of ~150+)
      const buildInstanced = (masterObj, matrices, tag) => {
        if (!matrices.length) return;
        masterObj.updateMatrixWorld(true);
        const parts = [];
        masterObj.traverse((n) => {
          if (n.isMesh && n.geometry) parts.push(n);
        });
        const instMat = new THREE.Matrix4();
        for (const part of parts) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
          inst.name = `f090_${tag}_inst_${part.name || 'part'}`;
          inst.castShadow = false;
          inst.receiveShadow = false;
          inst.frustumCulled = false;
          for (let i = 0; i < matrices.length; i++) {
            instMat.multiplyMatrices(matrices[i], part.matrixWorld);
            inst.setMatrixAt(i, instMat);
          }
          inst.instanceMatrix.needsUpdate = true;
          root.add(inst);
        }
      };

      buildInstanced(chainSegMaster, chainMatrices, 'chain');
      buildInstanced(cableSegMaster, cableMatrices, 'cable');
    })
    .catch((err) => console.warn('[F090 Megaclock v2] Anchor / chain / cable GLB load warning:', err));

  let lastCycleIndex = -1;

  function update(elapsed, onPendulumBeat) {
    for (const item of rotatingGears) {
      item.spinNode.rotation.y = elapsed * item.speed;
    }

    const omega = (Math.PI * 2) / FLOOR_META.pendulumPeriodS;
    const swingAngle = Math.sin(elapsed * omega) * 0.32;
    pendulumPivot.rotation.z = swingAngle;

    const cycleIndex = Math.floor(elapsed / FLOOR_META.pendulumPeriodS);
    if (cycleIndex !== lastCycleIndex) {
      if (lastCycleIndex !== -1 && onPendulumBeat) {
        onPendulumBeat();
      }
      lastCycleIndex = cycleIndex;
    }

    return {
      swingAngle,
      phaseProgress: (elapsed % FLOOR_META.pendulumPeriodS) / FLOOR_META.pendulumPeriodS
    };
  }

  return { root, pendulumPivot, update };
}
