import { arcEdge } from "./collision-shapes.js?v=f1a";
// 主底板：地表分區常數和地面細節 LOD。從 index.html 原樣搬來。
import * as THREE from "three";
import { ctx, state } from "../core/ctx.js?v=f1a";
import { tdAttachLight } from "../lighting.js?v=f1a";
import { makeSurfaceMat, pbrMats } from "../materials.js?v=f1a";
import { TIER_CFG } from "../tier.js?v=f1a";

// 抄自 map.yaml ground_surfaces，YAML 改了要同步
const GROUND_REGIONS = {
  caravanEastAz: [80.0, 145.0],
  caravanEastR: [240.0, 980.0],
  caravanSouthHalfW: 6.0, // 路寬 12 m
  caravanSouthR: [85.0, 440.0],
  frostAz: [255.0, 325.0],
  frostR: [260.0, 900.0],
};

// 150 m LOD 地面細節 InstancedMesh（鉚釘帶、伸縮縫、通風格柵、檢修孔、管線溝、錨環／導輪樁）
state.tdPostMesh = null;
state.tdTopRailMesh = null;
let lodPools = null;
state.lastLodX = 1e9;
let lastLodZ = 1e9;
const LOD_RADIUS = TIER_CFG?.lodRadius ?? 100.0; // 依檔位
const lodCap = (n) => Math.ceil(n * (LOD_RADIUS / 100.0) ** 2); // 數量上限照面積比例縮

function ensureGroundDetailLOD() {
  if (lodPools) return lodPools;
  const brassMat = makeSurfaceMat({
    key: "plaster", tileM: 1.50, metalness: 1.0, roughMin: 0.38, roughMax: 0.52,
    detailStrength: 0.15, normalStrength: 0.15, fadeNear: 6.0, fadeFar: 18.0,
    useVertexColors: false, modeUp: 1, modeSide: 1, seamHalfWUp: 0.0, seamHalfWSide: 0.0, secPlateSizeUp: [0, 0],
    rivetsUp: 0, rivetsSide: 0, rustAmt: 0.35, grimeAmt: 0.20, rustColor: 0x4a5236, streakAmt: 0.0,
    age: 0.60, ageRimBoost: 0.0, vertexSat: 0.40, railPolish: 1, brassVerdi: 1,
  });
  brassMat.color.setHex(0xc9a45c);
  tdAttachLight(brassMat);
  Object.values(pbrMats).forEach(tdAttachLight);
  const makePool = (geo, mat, maxCount, cast = false) => {
    const im = new THREE.InstancedMesh(geo, mat, maxCount);
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = cast;
    im.receiveShadow = true;
    ctx.root.add(im);
    return im;
  };
  lodPools = {
    rivetStrip: makePool(new THREE.BoxGeometry(12.0, 0.015, 0.28), pbrMats.rivetStrip, 520, false),
    expJoint: makePool(new THREE.BoxGeometry(12.0, 0.03, 0.36), brassMat, 96, false),
    ventGrate: makePool(new THREE.BoxGeometry(3.2, 0.04, 1.6), pbrMats.gratingVent, 32, false),
    manhole: makePool(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 8), pbrMats.instancedSteel, 64, false),
    trenchPlate: makePool(new THREE.BoxGeometry(0.85, 0.05, 1.9), pbrMats.checkerInstanced, 220, false),
    anchorRing: makePool(new THREE.BoxGeometry(0.45, 0.08, 0.45), brassMat, 96, false),
    guidePost: makePool(new THREE.CylinderGeometry(0.12, 0.12, 0.65, 8), brassMat, 96, true),
  };
  return lodPools;
}

function updateGroundDetailLOD(refX, refZ) {
  if (Math.hypot(refX - state.lastLodX, refZ - lastLodZ) <= 6.0) return;
  state.lastLodX = refX;
  lastLodZ = refZ;
  const pools = ensureGroundDetailLOD();
  const gd = ctx.runtime.groundDetails || {
    rivet_bands: { grid_m: 12.0 },
    expansion_joints: { grid_m: 48.0 },
    pressure_vent_grates: { spacing_m: 96.0 },
    hull_manholes: { road_spacing_m: 60.0 },
    pneumatic_cable_trenches: { cover_plate_m: 2.0 },
    anchor_rings_and_guide_posts: { spacing_m: 24.0 },
  };
  const d = new THREE.Object3D();
  const R2 = LOD_RADIUS * LOD_RADIUS;
  const rimR2 = (ctx.runtime.rimRadius - 8.0) * (ctx.runtime.rimRadius - 8.0);
  const inDiscAndLod = (x, z) => {
    const dx = x - refX, dz = z - refZ;
    return (dx * dx + dz * dz) <= R2 && (x * x + z * z) <= rimR2;
  };

  // 1. 雙排鉚釘帶（12 m 正交格網）
  const rg = gd.rivet_bands?.grid_m || 12.0;
  let cRivet = 0;
  const x0 = Math.floor((refX - LOD_RADIUS) / rg) * rg;
  const z0 = Math.floor((refZ - LOD_RADIUS) / rg) * rg;
  for (let x = x0; x <= refX + LOD_RADIUS && cRivet < lodCap(518); x += rg) {
    for (let z = z0; z <= refZ + LOD_RADIUS && cRivet < lodCap(518); z += rg) {
      if (!inDiscAndLod(x, z)) continue;
      d.position.set(x, 0.02, z);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      pools.rivetStrip.setMatrixAt(cRivet++, d.matrix);
    }
  }
  pools.rivetStrip.count = cRivet;
  pools.rivetStrip.instanceMatrix.needsUpdate = true;

  // 2. 熱脹冷縮伸縮縫（48 m 格網）
  const eg = gd.expansion_joints?.grid_m || 48.0;
  let cExp = 0;
  const ex0 = Math.floor((refX - LOD_RADIUS) / eg) * eg;
  const ez0 = Math.floor((refZ - LOD_RADIUS) / eg) * eg;
  for (let x = ex0; x <= refX + LOD_RADIUS && cExp < lodCap(94); x += eg) {
    for (let z = ez0; z <= refZ + LOD_RADIUS && cExp < lodCap(94); z += eg) {
      if (!inDiscAndLod(x, z)) continue;
      d.position.set(x, 0.03, z);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      pools.expJoint.setMatrixAt(cExp++, d.matrix);
    }
  }
  pools.expJoint.count = cExp;
  pools.expJoint.instanceMatrix.needsUpdate = true;

  // 3. 壓差通風格柵（96 m 間距）
  const vg = gd.pressure_vent_grates?.spacing_m || 96.0;
  let cVent = 0;
  const vx0 = Math.floor((refX - LOD_RADIUS) / vg) * vg;
  const vz0 = Math.floor((refZ - LOD_RADIUS) / vg) * vg;
  for (let x = vx0; x <= refX + LOD_RADIUS && cVent < lodCap(32); x += vg) {
    for (let z = vz0; z <= refZ + LOD_RADIUS && cVent < lodCap(32); z += vg) {
      if (!inDiscAndLod(x, z)) continue;
      d.position.set(x, 0.03, z);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      pools.ventGrate.setMatrixAt(cVent++, d.matrix);
    }
  }
  pools.ventGrate.count = cVent;
  pools.ventGrate.instanceMatrix.needsUpdate = true;

  // 4–6. 沿路網配置的檢修孔、管線溝蓋板、錨環與導輪樁（僅在 150 m 內生成）
  let cMan = 0, cTrench = 0, cAnc = 0, cPost = 0;
  const routes = ctx.runtime.routes || [];
  for (const r of routes) {
    if (r.id === "route-town-to-catwalk") continue;
    const wps = r.waypoints || [];
    const rw = Number(r.width_m || 6.0);
    for (let i = 0; i < wps.length - 1; i++) {
      const ax = wps[i][0], ay = -wps[i][1], az = wps[i][2];
      const bx = wps[i + 1][0], by = -wps[i + 1][1], bz = wps[i + 1][2];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 1) continue;
      const ux = (bx - ax) / segLen, uz = (by - ay) / segLen;
      const nx = -uz, nz = ux;
      const yaw = Math.atan2(ux, uz);
      // 快速 AABB 排除距離超過 160 m 的路段
      const minX = Math.min(ax, bx) - 160, maxX = Math.max(ax, bx) + 160;
      const minZ = Math.min(ay, by) - 160, maxZ = Math.max(ay, by) + 160;
      if (refX < minX || refX > maxX || refZ < minZ || refZ > maxZ) continue;
      for (let s = 12; s < segLen; s += 12) {
        const px = ax + ux * s, pz = ay + uz * s;
        const py = az + (bz - az) * (s / segLen) + 0.16;
        if ((px - refX) ** 2 + (pz - refZ) ** 2 > R2) continue;
        if (s % 24 === 0 && cAnc < lodCap(94)) {
          d.position.set(px + nx * (rw / 2 + 0.8), py + 0.04, pz + nz * (rw / 2 + 0.8));
          d.rotation.set(0, yaw, 0); d.updateMatrix();
          pools.anchorRing.setMatrixAt(cAnc++, d.matrix);
          if (cPost < lodCap(94)) {
            d.position.set(px - nx * (rw / 2 + 0.8), py + 0.32, pz - nz * (rw / 2 + 0.8));
            d.updateMatrix();
            pools.guidePost.setMatrixAt(cPost++, d.matrix);
          }
        }
        if (s % 60 === 0 && cMan < lodCap(64)) {
          d.position.set(px + nx * (rw / 2 + 1.5), py + 0.03, pz + nz * (rw / 2 + 1.5));
          d.rotation.set(0, 0, 0); d.updateMatrix();
          pools.manhole.setMatrixAt(cMan++, d.matrix);
        }
        if (cTrench < lodCap(216)) {
          for (let ts = 0; ts < 10 && cTrench < lodCap(216); ts += 2.2) {
            d.position.set(px + ux * ts - nx * (rw / 2 + 1.1), py + 0.03, pz + uz * ts - nz * (rw / 2 + 1.1));
            d.rotation.set(0, yaw, 0); d.updateMatrix();
            pools.trenchPlate.setMatrixAt(cTrench++, d.matrix);
          }
        }
      }
    }
  }
  pools.manhole.count = cMan; pools.manhole.instanceMatrix.needsUpdate = true;
  pools.trenchPlate.count = cTrench; pools.trenchPlate.instanceMatrix.needsUpdate = true;
  pools.anchorRing.count = cAnc; pools.anchorRing.instanceMatrix.needsUpdate = true;
  pools.guidePost.count = cPost; pools.guidePost.instanceMatrix.needsUpdate = true;
}

export { updateGroundDetailLOD };

export default {
  id: "main-slab",
  subZoneId: "floor-080-main-slab",
  priority: 1000,
  contains() { return true; }, // 最後一個：圓盤內是主底板，圓盤外是雲海
  info(mx, my) {
    const r = Math.hypot(mx, my);
    return r <= ctx.runtime.rimRadius
      ? { id: "floor-080-main-slab", label: "floor-080-main-slab（主鋼鐵底板）" }
      : { id: "cloud-sea", label: "雲海上空（圓盤外）" };
  },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders(rt) {
    const r = rt.rimRadius, gap = Math.asin(4 / r);
    return arcEdge("主底板外緣", 0, 0, r - 1.5, -Math.PI / 2 + gap, Math.PI * 1.5 - gap, 128, 1, () => 0);
  },
  walkable: [{ mesh: "connecting_routes", name: "區間聯絡路", includes: () => true }],
};
