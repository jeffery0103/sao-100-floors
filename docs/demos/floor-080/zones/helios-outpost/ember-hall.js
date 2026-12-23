// 餘燼亭（helios-outpost 內的大廳）：尺寸常數、配置、幾何、燈光、道具。從 index.html 原樣搬來。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ctx, scene } from "../../core/ctx.js?v=f1a";
import { TD_GLASS, TD_LIGHT, tdAttachLight } from "../../lighting.js?v=f1a";
import { makeSurfaceMat, pbrMats } from "../../materials.js?v=f1a";
import { tdHallAddBox, tdHallAddStoves, tdHallClear } from "../../collision.js?v=f1a";

// 餘燼亭室內大廳尺寸總表（map (x, y) = Three.js (x, -z)；y_abs 為絕對高度，townY = 0.4）
const HALL = {
  xMin: 23.0, xMax: 57.0, yMin: -862.0, yMax: -818.0, wallThick: 0.8,
  inXMin: 23.8, inXMax: 56.2, inYMin: -861.2, inYMax: -818.8,
  wallBot: 0.4, wallTop: 9.4, springY: 7.0, archInnerTop: 13.2, archOuterTop: 14.0,
  archRInner: 24.26, archROuter: 25.06,
  archesY: [-860.0, -853.5, -844.5, -835.5, -826.5],
  skylight: { xMin: 37.0, xMax: 43.0, yMin: -857.5, yMax: -822.5, ridgeY: 14.9 },
  chimney: { x: 40.0, y: -820.5, r: 0.30, topY: 20.0 },
  southDoor: { x: 40.0, y: -862.0, w: 4.8, h: 4.2, vestibuleDepth: 3.2, innerW: 3.0, innerH: 3.4 },
  westDoor: { x: 23.0, y: -840.0, w: 3.8, h: 3.6 },
  neDoor: { x: 48.5, y: -818.0, w: 4.2, h: 3.8, openW: 2.1 },
  eastWindowsY: [-849.0, -840.0, -831.0],
  eastWin: { w: 2.8, sillAbs: 1.6, topAbs: 6.8, archR: 1.4 },
  mainStove: { x: 40.0, y: -840.0, r: 2.0, colR: 2.3, h: 1.1 },
  auxStove: { x: 40.0, y: -820.5, sx: 3.2, sy: 2.0, h: 1.6, colHx: 1.9, colHy: 1.4 },
};

// 餘燼亭室內道具擺放計畫（map 座標 y；Three.js z = -y）。尺寸 = prop-loader 實測（含 targetHeight 的未縮放 w × d）。
const TD_HALL_DIMS = {
  table: [1.247, 0.541], bench: [0.655, 0.279], crate: [1.9, 0.938], mil: [1.737, 0.727],
  barrel: [0.563, 0.563], toolbox: [0.552, 0.373], sack: [0.75, 0.45],
};
function tdHallInside(mx, my) {
  return mx > HALL.inXMin && mx < HALL.inXMax && my > HALL.inYMin && my < HALL.inYMax;
}
// 大廳混合係數 hallBlend（0 戶外～1 廳內；每幀由 updateAcousticState 更新）
// 廳內（扣掉玄關）=1；南門玄關從外門洞口 my=inYMin 到內門洞口（深 vestibuleDepth）線性 0→1；
// 西門、東北門以門洞內外各 1.5 m 漸變；其他 = 0。
function tdHallBlend(mx, my) {
  const sd = HALL.southDoor, vy0 = HALL.inYMin, vy1 = HALL.inYMin + sd.vestibuleDepth;
  if (Math.abs(mx - sd.x) < sd.w * 0.5 && my >= vy0 - 1e-6 && my < vy1) return Math.max(0, Math.min(1, (my - vy0) / sd.vestibuleDepth));
  const wd = HALL.westDoor;
  if (Math.abs(my - wd.y) < wd.w * 0.5 && Math.abs(mx - wd.x) < 1.5) return Math.max(0, Math.min(1, (mx - (wd.x - 1.5)) / 3.0));
  const nd = HALL.neDoor;
  if (Math.abs(mx - nd.x) < nd.w * 0.5 && Math.abs(my - nd.y) < 1.5) return Math.max(0, Math.min(1, ((nd.y + 1.5) - my) / 3.0));
  return (tdHallInside(mx, my) && my >= vy1) ? 1 : 0;
}
// 室內分支（不套戶外規則；以道具中心判定）：
// ① 主軸淨空 ② 東西走道 ③ 門內 2.0 m 半圓 ④ 離牆 ≥ 0.6（exempt：櫃台／倉儲灣） ⑤ 離主爐圓心 ≥ 2.4；玄關內不可放
function tdHallPlaceOk(mx, my, exempt = false) {
  if (!tdHallInside(mx, my)) return false;
  if (my < -858.0) return false;
  if (Math.abs(mx - 40.0) < 1.8 && my < -842.5) return false;
  if (my >= -843.3 && my <= -836.2 && mx < 37.5) return false;
  if (my > -858.0 && Math.hypot(mx - 40.0, my + 858.0) < 2.0) return false;
  if (Math.hypot(mx - HALL.inXMin, my + 840.0) < 2.0) return false;
  if (Math.hypot(mx - 48.5, my - HALL.inYMax) < 2.0) return false;
  if (!exempt && (mx < HALL.inXMin + 0.6 || mx > HALL.inXMax - 0.6 || my > HALL.inYMax - 0.6 || my < -858.0 + 0.6)) return false;
  if (Math.hypot(mx - 40.0, my + 840.0) < 2.4) return false;
  return true;
}
const TD_HALL_COUNTER = {
  long: { x0: 28.3, x1: 30.5, y0: -836.5, y1: -826.8 },
  short: { x0: 24.0, x1: 28.3, y0: -836.5, y1: -834.3 },
  topAbs: 1.455,
};
const TD_HALL_PLAN = (() => {
  const items = [];
  const add = (kind, slug, x, my, ry, o = {}) => {
    const sx = o.sx ?? 1, sy = o.sy ?? 1, sz = o.sz ?? 1;
    const d = TD_HALL_DIMS[kind];
    items.push({ kind, slug, x, my, ry, sx, sy, sz, dy: o.dy ?? 0, fw: d[0] * sx, fd: d[1] * sz, exempt: !!o.exempt });
  };
  const HP = Math.PI / 2;
  // 長桌 8 + 長椅 16（長軸南北；桌 1.9 × 0.70 m、椅 1.6 × 0.36 m × 0.45 m，離桌緣 0.25 m）
  const tables = [[46.0, -845.0], [50.5, -845.0], [46.0, -834.5], [51.0, -834.5], [29.5, -845.0], [34.0, -845.0], [34.0, -834.5], [34.5, -850.0]];
  for (const [tx, ty] of tables) {
    add("table", "WoodenTable_03", tx, ty, HP, { sx: 1.52, sz: 1.3 });
    // 長椅模型的椅背在本地 −Z 側，桌子兩側各朝桌心，椅背留在外側。
    for (const side of [-1, 1]) add("bench", "painted_wooden_bench", tx + side * 0.78, ty, -side * HP, { sx: 2.45, sy: 0.9, sz: 1.3 });
  }
  // 圍爐矮座 5（r = 2.9 m，面向爐心；偏離規格的 165°／205° 以避開東西走道）
  for (const deg of [25, 75, 115, 143, 228]) {
    const a = (deg * Math.PI) / 180;
    add("crate", "wooden_crate_01", 40.0 + 2.9 * Math.cos(a), -840.0 + 2.9 * Math.sin(a), Math.atan2(Math.cos(a), -Math.sin(a)), { sx: 0.55, sy: 0.55, sz: 0.55 });
  }
  // 西北倉儲灣：軍用箱 4 疊 × 2 層、油桶 4、麵粉袋 6
  for (const [bx, by] of [[25.5, -819.95], [25.5, -821.15], [28.8, -819.95], [28.8, -821.15]]) {
    add("mil", "wooden_military_crate", bx, by, 0.0, { exempt: true });
    add("mil", "wooden_military_crate", bx + 0.05, by, 0.08, { exempt: true, dy: 0.63 });
  }
  for (const [bx, by] of [[25.3, -823.3], [26.15, -823.8], [25.3, -824.3], [29.4, -823.3]]) add("barrel", "Barrel_01", bx, by, 0.0, { exempt: true });
  for (const [bx, by, dy, ry] of [[27.3, -824.1, 0, 0.05], [28.15, -824.1, 0, -0.04], [27.3, -824.75, 0, 0.0], [28.15, -824.75, 0, 0.06], [27.72, -824.1, 0.2, 0.1], [27.72, -824.75, 0.2, -0.08]]) {
    add("sack", null, bx, by, ry, { exempt: true, dy });
  }
  // 東北貨運門內側油桶 2、工具箱 2（副爐旁、櫃台後方）
  add("barrel", "Barrel_01", 52.8, -820.3, 0.0);
  add("barrel", "Barrel_01", 54.5, -820.2, 0.0);
  add("toolbox", "metal_toolbox", 42.6, -821.0, 0.1);
  add("toolbox", "metal_toolbox", 25.2, -827.6, 0.3, { exempt: true });
  return { items };
})();
// 餘燼亭室內大廳外殼、5 榀鋼拱、屋面、天窗、門窗、碰撞與檢驗
let hallShellGroup = null;

function buildEmberHall() {
  if (hallShellGroup) {
    scene.remove(hallShellGroup);
    hallShellGroup.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose();
    });
    hallShellGroup = null;
  }
  tdHallClear();
  hallShellGroup = new THREE.Group();
  hallShellGroup.name = "TD4l_EmberHall";
  scene.add(hallShellGroup);

  const stoneGeoms = [];
  const addStoneBox = (x0, x1, my0, my1, y0, y1) => {
    const sx = x1 - x0, sy = y1 - y0, sz = my1 - my0;
    if (sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) return;
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, -(my0 + my1) * 0.5);
    stoneGeoms.push(g);
  };

  // 1. 南牆（x ∈ [23, 57], y_map ∈ [-862, -861.2]）＋玄關（y_map ∈ [-861.2, -858.0]）
  const sdHalf = HALL.southDoor.w * 0.5;
  const sdTop = HALL.wallBot + HALL.southDoor.h;
  addStoneBox(HALL.xMin, HALL.southDoor.x - sdHalf, HALL.yMin, HALL.inYMin, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.southDoor.x + sdHalf, HALL.xMax, HALL.yMin, HALL.inYMin, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.southDoor.x - sdHalf, HALL.southDoor.x + sdHalf, HALL.yMin, HALL.inYMin, sdTop, HALL.wallTop);
  // 玄關側牆與內門牆
  const vestY1 = HALL.inYMin + HALL.southDoor.vestibuleDepth;
  const inHalf = HALL.southDoor.innerW * 0.5;
  const inTop = HALL.wallBot + HALL.southDoor.innerH;
  addStoneBox(HALL.southDoor.x - sdHalf - 0.3, HALL.southDoor.x - sdHalf, HALL.inYMin, vestY1, HALL.wallBot, sdTop);
  addStoneBox(HALL.southDoor.x + sdHalf, HALL.southDoor.x + sdHalf + 0.3, HALL.inYMin, vestY1, HALL.wallBot, sdTop);
  addStoneBox(HALL.southDoor.x - sdHalf, HALL.southDoor.x - inHalf, vestY1 - 0.3, vestY1, HALL.wallBot, sdTop);
  addStoneBox(HALL.southDoor.x + inHalf, HALL.southDoor.x + sdHalf, vestY1 - 0.3, vestY1, HALL.wallBot, sdTop);
  addStoneBox(HALL.southDoor.x - inHalf, HALL.southDoor.x + inHalf, vestY1 - 0.3, vestY1, inTop, sdTop);
  addStoneBox(HALL.southDoor.x - sdHalf - 0.3, HALL.southDoor.x + sdHalf + 0.3, HALL.inYMin, vestY1, sdTop, sdTop + 0.3);

  // 2. 北牆（y_map ∈ [-818.8, -818.0]）＋東北貨運門（x=48.5, w=4.2, h=3.8）
  const ndHalf = HALL.neDoor.w * 0.5;
  const ndTop = HALL.wallBot + HALL.neDoor.h;
  addStoneBox(HALL.xMin, HALL.neDoor.x - ndHalf, HALL.inYMax, HALL.yMax, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.neDoor.x + ndHalf, HALL.xMax, HALL.inYMax, HALL.yMax, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.neDoor.x - ndHalf, HALL.neDoor.x + ndHalf, HALL.inYMax, HALL.yMax, ndTop, HALL.wallTop);

  // 3. 西牆（x ∈ [23.0, 23.8]）＋西側門（y=-840, w=3.8, h=3.6）
  const wdHalf = HALL.westDoor.w * 0.5;
  const wdTop = HALL.wallBot + HALL.westDoor.h;
  addStoneBox(HALL.xMin, HALL.inXMin, HALL.inYMin, HALL.westDoor.y - wdHalf, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.xMin, HALL.inXMin, HALL.westDoor.y + wdHalf, HALL.inYMax, HALL.wallBot, HALL.wallTop);
  addStoneBox(HALL.xMin, HALL.inXMin, HALL.westDoor.y - wdHalf, HALL.westDoor.y + wdHalf, wdTop, HALL.wallTop);

  // 4. 東牆（x ∈ [56.2, 57.0]）＋3 扇窗（y=-849, -840, -831, w=2.8, y_abs 1.6..6.8）
  const ewHalf = HALL.eastWin.w * 0.5;
  addStoneBox(HALL.inXMax, HALL.xMax, HALL.inYMin, HALL.inYMax, HALL.wallBot, HALL.eastWin.sillAbs);
  addStoneBox(HALL.inXMax, HALL.xMax, HALL.inYMin, HALL.inYMax, HALL.eastWin.topAbs, HALL.wallTop);
  let prevY = HALL.inYMin;
  for (const wy of HALL.eastWindowsY) {
    addStoneBox(HALL.inXMax, HALL.xMax, prevY, wy - ewHalf, HALL.eastWin.sillAbs, HALL.eastWin.topAbs);
    prevY = wy + ewHalf;
  }
  addStoneBox(HALL.inXMax, HALL.xMax, prevY, HALL.inYMax, HALL.eastWin.sillAbs, HALL.eastWin.topAbs);

  // 5. 壁柱（5 榀拱 × 2 側，0.9 × 0.5 m，y_abs 0.4→7.0，頂設 0.3 m 石托）
  for (const ay of HALL.archesY) {
    addStoneBox(HALL.inXMin, HALL.inXMin + 0.5, ay - 0.45, ay + 0.45, HALL.wallBot, HALL.springY);
    addStoneBox(HALL.inXMin, HALL.inXMin + 0.65, ay - 0.5, ay + 0.5, HALL.springY - 0.3, HALL.springY);
    addStoneBox(HALL.inXMax - 0.5, HALL.inXMax, ay - 0.45, ay + 0.45, HALL.wallBot, HALL.springY);
    addStoneBox(HALL.inXMax - 0.65, HALL.inXMax, ay - 0.5, ay + 0.5, HALL.springY - 0.3, HALL.springY);
  }

  // 6. 副爐石砌基座（(40, -820.5), 3.2 × 2.0 × 1.6 m）
  const ax0 = HALL.auxStove.x - HALL.auxStove.sx * 0.5;
  const ax1 = HALL.auxStove.x + HALL.auxStove.sx * 0.5;
  const ay0 = HALL.auxStove.y - HALL.auxStove.sy * 0.5;
  const ay1 = HALL.auxStove.y + HALL.auxStove.sy * 0.5;
  addStoneBox(ax0, ax1, ay0, ay1, HALL.wallBot, HALL.wallBot + HALL.auxStove.h);

  // 6b. 南北山牆封頂（y_abs 9.4 → 屋頂弧面，封閉大廳兩端三角縫）
  const gableCy = HALL.archInnerTop - HALL.archRInner;
  const gableR = HALL.archROuter + 0.05;
  const gableSlices = 18;
  const gableW = (HALL.xMax - HALL.xMin) / gableSlices;
  for (let i = 0; i < gableSlices; i++) {
    const gx0 = HALL.xMin + i * gableW;
    const gx1 = gx0 + gableW;
    const gxm = (gx0 + gx1) * 0.5;
    const dx = Math.abs(gxm - 40.0);
    const roofH = (dx < 3.0)
      ? (HALL.skylight.ridgeY - (HALL.skylight.ridgeY - (gableCy + Math.sqrt(gableR * gableR - 9.0))) * (dx / 3.0))
      : (gableCy + Math.sqrt(Math.max(0, gableR * gableR - dx * dx))) * (1.0 - Math.max(0, Math.min(1, (dx - 3.0) / 14.0)) * 0.25) + HALL.wallTop * (Math.max(0, Math.min(1, (dx - 3.0) / 14.0)) * 0.25);
    if (roofH > HALL.wallTop + 0.05) {
      addStoneBox(gx0, gx1, HALL.yMin, HALL.inYMin, HALL.wallTop, roofH);
      addStoneBox(gx0, gx1, HALL.inYMax, HALL.yMax, HALL.wallTop, roofH);
    }
  }

  const wallGeo = mergeGeometries(stoneGeoms, false);
  stoneGeoms.forEach((g) => g.dispose());
  const stoneMat = makeSurfaceMat({
    key: "castle_stone", tileM: 2.0, metalness: 0.05, roughMin: 0.74, roughMax: 0.92,
    useVertexColors: false, modeUp: 1, modeSide: 1,
    rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.0, streakAmt: 0.0, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1,
    age: 0.45, ageRimBoost: 0.0, grimeAmt: 0.55, vertexSat: 0.25, upAlbedoScale: 0.85, baseY: 0.4,
  });
  stoneMat.color.setHex(0x73777c);
  tdAttachLight(stoneMat);
  const wallMesh = new THREE.Mesh(wallGeo, stoneMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  hallShellGroup.add(wallMesh);

  // 南門外石鋼引道斜坡（8.0 m 寬 × 2.0 m 長，貼地）
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.12, 2.0), stoneMat);
  rampMesh.position.set(HALL.southDoor.x, HALL.wallBot - 0.04, -(HALL.yMin - 1.0));
  rampMesh.receiveShadow = true;
  hallShellGroup.add(rampMesh);

  // 7. 5 榀鋼拱（InstancedMesh，420 個實例，1 draw call）
  const archCy = HALL.archInnerTop - HALL.archRInner; // 13.2 - 24.26 = -11.06
  const angW = Math.atan2(HALL.springY - archCy, HALL.inXMin - 40.0);
  const angE = Math.atan2(HALL.springY - archCy, HALL.inXMax - 40.0);
  const nSeg = 28;
  const archInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedSteel, HALL.archesY.length * 84);
  archInst.castShadow = true;
  archInst.receiveShadow = true;
  const _ad = new THREE.Object3D();
  const _ap0 = new THREE.Vector3();
  const _ap1 = new THREE.Vector3();
  const _adir = new THREE.Vector3();
  const _aq = new THREE.Quaternion();
  const _az = new THREE.Vector3(0, 0, 1);
  let aIdx = 0;
  const pushStrut = (p0, p1, thick) => {
    _adir.subVectors(p1, p0);
    const len = _adir.length();
    if (len < 1e-4) return;
    _adir.divideScalar(len);
    _aq.setFromUnitVectors(_az, _adir);
    _ad.position.copy(p0).add(p1).multiplyScalar(0.5);
    _ad.quaternion.copy(_aq);
    _ad.scale.set(thick, thick, len + 0.04);
    _ad.updateMatrix();
    archInst.setMatrixAt(aIdx++, _ad.matrix);
  };
  for (const ay of HALL.archesY) {
    const zPos = -ay;
    for (let i = 0; i < nSeg; i++) {
      const a0 = angW + (angE - angW) * (i / nSeg);
      const a1 = angW + (angE - angW) * ((i + 1) / nSeg);
      const am = (a0 + a1) * 0.5;
      // 下弦
      _ap0.set(40.0 + HALL.archRInner * Math.cos(a0), archCy + HALL.archRInner * Math.sin(a0), zPos);
      _ap1.set(40.0 + HALL.archRInner * Math.cos(a1), archCy + HALL.archRInner * Math.sin(a1), zPos);
      pushStrut(_ap0, _ap1, 0.30);
      // 上弦
      _ap0.set(40.0 + HALL.archROuter * Math.cos(a0), archCy + HALL.archROuter * Math.sin(a0), zPos);
      _ap1.set(40.0 + HALL.archROuter * Math.cos(a1), archCy + HALL.archROuter * Math.sin(a1), zPos);
      pushStrut(_ap0, _ap1, 0.30);
      // Warren 腹桿
      if (i % 2 === 0) {
        _ap0.set(40.0 + HALL.archRInner * Math.cos(a0), archCy + HALL.archRInner * Math.sin(a0), zPos);
        _ap1.set(40.0 + HALL.archROuter * Math.cos(a1), archCy + HALL.archROuter * Math.sin(a1), zPos);
      } else {
        _ap0.set(40.0 + HALL.archROuter * Math.cos(a0), archCy + HALL.archROuter * Math.sin(a0), zPos);
        _ap1.set(40.0 + HALL.archRInner * Math.cos(a1), archCy + HALL.archRInner * Math.sin(a1), zPos);
      }
      pushStrut(_ap0, _ap1, 0.12);
    }
  }
  archInst.count = aIdx;
  archInst.instanceMatrix.needsUpdate = true;
  hallShellGroup.add(archInst);

  // 8. 屋面（內面橡木板 ＋ 外面 roof 雪地，只在 |x - 40| >= 3.0，16 × 44 段）
  const buildWingRoofGeo = (yOff) => {
    const geoms = [];
    const rRoof = HALL.archROuter + 0.05 + yOff;
    const roofYAtX = (x) => {
      const dx = Math.abs(x - 40.0);
      const t = Math.max(0, Math.min(1, (dx - 3.0) / 14.0));
      const cylY = archCy + Math.sqrt(Math.max(0, rRoof * rRoof - dx * dx));
      return cylY * (1.0 - t * 0.25) + (HALL.wallTop + yOff) * (t * 0.25);
    };
    const nx = 16, ny = 44;
    for (const side of [-1, 1]) {
      const pos = [];
      const uvs = [];
      const idx = [];
      for (let iy = 0; iy <= ny; iy++) {
        const my = HALL.yMin + (HALL.yMax - HALL.yMin) * (iy / ny);
        for (let ix = 0; ix <= nx; ix++) {
          const dx = 3.0 + 14.0 * (ix / nx);
          const x = 40.0 + side * dx;
          pos.push(x, roofYAtX(x), -my);
          uvs.push(x * 0.5, my * 0.5);
        }
      }
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const a = iy * (nx + 1) + ix;
          const b = a + 1;
          const c = a + (nx + 1);
          const d = c + 1;
          if (side > 0) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      geoms.push(g);
    }
    const merged = mergeGeometries(geoms, false);
    geoms.forEach((g) => g.dispose());
    return merged;
  };
  const oakMat = makeSurfaceMat({
    key: "oak_wood", tileM: 0.5, metalness: 0.02, roughMin: 0.72, roughMax: 0.88,
    useVertexColors: false, modeUp: 1, modeSide: 1,
    rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.0, streakAmt: 0.0, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1,
    age: 0.3, upAlbedoScale: 0.65, baseY: 9.0,
  });
  oakMat.color.setHex(0x6b5642);
  // 不用 BackSide（FLIP_SIDED 是另一個 program 變體），改把幾何翻面：三角形順序顛倒、法線 ×−1。
  // 打光法線因此跟原本的 FLIP_SIDED 一樣；表面圖案（vTriNorm）原本用未翻的法線算，由 uTriNormSign = −1 翻回去。
  const innerRoofGeo = buildWingRoofGeo(0.0);
  const roofIdx = innerRoofGeo.index.array;
  for (let i = 0; i < roofIdx.length; i += 3) { const t = roofIdx[i + 1]; roofIdx[i + 1] = roofIdx[i + 2]; roofIdx[i + 2] = t; }
  const roofNrm = innerRoofGeo.attributes.normal.array;
  for (let i = 0; i < roofNrm.length; i++) roofNrm[i] = -roofNrm[i];
  oakMat.userData.tdUniforms.uTriNormSign.value = -1.0;
  tdAttachLight(oakMat);
  const innerRoofMesh = new THREE.Mesh(innerRoofGeo, oakMat);
  innerRoofMesh.receiveShadow = true;
  hallShellGroup.add(innerRoofMesh);

  const outerRoofMat = makeSurfaceMat({
    key: "roof", tileM: 1.5, metalness: 0.25, roughMin: 0.58, roughMax: 0.80,
    useVertexColors: false, modeUp: 1, modeSide: 1,
    rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0.004, secPlateSizeUp: [3.0, 3.0],
    rustAmt: 0.35, streakAmt: 0.45, snowBase: 0.38, frostAmt: 0.15, enableFrostSector: 0,
    age: 0.55, upAlbedoScale: 0.72, baseY: 9.4,
  });
  outerRoofMat.color.setHex(0x7c848c);
  tdAttachLight(outerRoofMat);
  const outerRoofMesh = new THREE.Mesh(buildWingRoofGeo(0.14), outerRoofMat);
  outerRoofMesh.castShadow = true;
  outerRoofMesh.receiveShadow = true;
  hallShellGroup.add(outerRoofMesh);

  // 9. 採光天窗（x 37..43, y_map -857.5..-822.5, ridgeY 14.9）
  const skyEaveY = archCy + Math.sqrt(HALL.archROuter * HALL.archROuter - 3.0 * 3.0) + 0.05;
  const skyW = HALL.skylight.xMax - HALL.skylight.xMin;
  const skyL = HALL.skylight.yMax - HALL.skylight.yMin;
  const skyPos = [];
  const skyIdx = [];
  const skyNy = 14;
  for (let iy = 0; iy <= skyNy; iy++) {
    const my = HALL.skylight.yMin + skyL * (iy / skyNy);
    skyPos.push(37.0, skyEaveY, -my, 40.0, HALL.skylight.ridgeY, -my, 43.0, skyEaveY, -my);
  }
  for (let iy = 0; iy < skyNy; iy++) {
    const r0 = iy * 3, r1 = r0 + 3;
    skyIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1, r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute("position", new THREE.Float32BufferAttribute(skyPos, 3));
  skyGeo.setIndex(skyIdx);
  skyGeo.computeVertexNormals();
  const skyMat = makeHallGlassMat({ pane: 0, hor: 0, inward: [0, -1, 0], alpha: 0.55, gain: 0.24, outGain: 1.0 });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.tdSkipRoofBake = true;
  hallShellGroup.add(skyMesh);

  // 天窗 45° 斜交鋼骨格框
  const diagBars = [];
  for (let s = -40; s <= 40; s += 1.2) {
    for (const dirSign of [-1, 1]) {
      const yA = -840.0 + s - 3.0 * dirSign;
      const yB = -840.0 + s + 3.0 * dirSign;
      if (Math.max(yA, yB) < HALL.skylight.yMin || Math.min(yA, yB) > HALL.skylight.yMax) continue;
      diagBars.push({ p0: new THREE.Vector3(37.0, skyEaveY, -Math.max(HALL.skylight.yMin, Math.min(HALL.skylight.yMax, yA))),
                      p1: new THREE.Vector3(40.0, HALL.skylight.ridgeY, -Math.max(HALL.skylight.yMin, Math.min(HALL.skylight.yMax, (yA + yB) * 0.5))) });
      diagBars.push({ p0: new THREE.Vector3(40.0, HALL.skylight.ridgeY, -Math.max(HALL.skylight.yMin, Math.min(HALL.skylight.yMax, (yA + yB) * 0.5))),
                      p1: new THREE.Vector3(43.0, skyEaveY, -Math.max(HALL.skylight.yMin, Math.min(HALL.skylight.yMax, yB))) });
    }
  }
  if (diagBars.length > 0) {
    const skyRibs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedSteel, diagBars.length);
    diagBars.forEach((b, i) => {
      _adir.subVectors(b.p1, b.p0);
      const len = Math.max(0.05, _adir.length());
      _adir.divideScalar(len);
      _aq.setFromUnitVectors(_az, _adir);
      _ad.position.copy(b.p0).add(b.p1).multiplyScalar(0.5);
      _ad.quaternion.copy(_aq);
      _ad.scale.set(0.10, 0.10, len);
      _ad.updateMatrix();
      skyRibs.setMatrixAt(i, _ad.matrix);
    });
    skyRibs.instanceMatrix.needsUpdate = true;
    hallShellGroup.add(skyRibs);
  }

  // 10. 東窗 ×3（鐵欞 InstancedMesh ＋ 雙層結霜玻璃）
  const winBars = [];
  const winGlassGeoms = [];
  const wH = HALL.eastWin.topAbs - HALL.eastWin.sillAbs;
  for (const wy of HALL.eastWindowsY) {
    for (let dx = -1.4; dx <= 1.401; dx += 0.466) {
      winBars.push({ x: 56.6, y: (HALL.eastWin.sillAbs + HALL.eastWin.topAbs) * 0.5, z: -(wy + dx), sx: 0.06, sy: wH, sz: 0.06 });
    }
    winBars.push({ x: 56.6, y: HALL.eastWin.sillAbs, z: -wy, sx: 0.06, sy: 0.06, sz: HALL.eastWin.w });
    for (let dy = HALL.eastWin.sillAbs + 0.25; dy <= HALL.eastWin.topAbs + 0.01; dy += 0.47) {
      winBars.push({ x: 56.6, y: dy, z: -wy, sx: 0.06, sy: 0.06, sz: HALL.eastWin.w });
    }
    const wg = new THREE.PlaneGeometry(HALL.eastWin.w, wH);
    wg.rotateY(Math.PI * 0.5);
    wg.translate(56.6, (HALL.eastWin.sillAbs + HALL.eastWin.topAbs) * 0.5, -wy);
    winGlassGeoms.push(wg);
  }
  const winMullions = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbrMats.instancedSteel, winBars.length);
  winBars.forEach((b, i) => {
    _ad.position.set(b.x, b.y, b.z);
    _ad.quaternion.identity();
    _ad.scale.set(b.sx, b.sy, b.sz);
    _ad.updateMatrix();
    winMullions.setMatrixAt(i, _ad.matrix);
  });
  winMullions.instanceMatrix.needsUpdate = true;
  hallShellGroup.add(winMullions);

  const winGlassGeo = mergeGeometries(winGlassGeoms, false);
  winGlassGeoms.forEach((g) => g.dispose());
  const winGlassMat = makeHallGlassMat({ pane: 1, hor: 1, inward: [-1, 0, 0], alpha: 0.2, frostA: 0.7, gain: 0.131, outGain: 2.4, outTint: [1.0, 0.93, 0.78] });
  const winGlassMesh = new THREE.Mesh(winGlassGeo, winGlassMat);
  winGlassMesh.userData.tdSkipRoofBake = true;
  hallShellGroup.add(winGlassMesh);

  // 11. 門（固定角度、不做動畫）
  const doorMat = makeSurfaceMat({
    key: "oak_wood", tileM: 0.5, metalness: 0.12, roughMin: 0.65, roughMax: 0.85,
    useVertexColors: false, modeUp: 1, modeSide: 1, rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.0, streakAmt: 0.0, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1, age: 0.35, baseY: 0.4,
  });
  doorMat.color.setHex(0x5a4634);
  tdAttachLight(doorMat);
  const addDoorLeaf = (hx, hy, hz, w, h, thick, ry) => {
    const g = new THREE.BoxGeometry(w, h, thick);
    g.translate(w * 0.5, h * 0.5, 0);
    const m = new THREE.Mesh(g, doorMat);
    m.position.set(hx, hy, hz);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    hallShellGroup.add(m);
  };
  // 南外門雙扇（各 2.35 × 4.2 m，固定朝玄關內側開 84° 不穿玄關側牆）
  addDoorLeaf(HALL.southDoor.x - 2.36, HALL.wallBot, -(HALL.inYMin), 2.35, 4.2, 0.12, Math.PI * (84 / 180));
  addDoorLeaf(HALL.southDoor.x + 2.36, HALL.wallBot, -(HALL.inYMin), 2.35, 4.2, 0.12, Math.PI * (96 / 180));
  // 西門雙扇（各 1.9 × 3.6 m，固定開 90°）
  addDoorLeaf(HALL.inXMin, HALL.wallBot, -(HALL.westDoor.y - 1.9), 1.9, 3.6, 0.10, 0.0);
  addDoorLeaf(HALL.inXMin, HALL.wallBot, -(HALL.westDoor.y + 1.9), 1.9, 3.6, 0.10, 0.0);
  // 東北滑軌鐵門（拉開一半）
  const neDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.8, 0.14), pbrMats.instancedSteel);
  neDoorMesh.position.set(HALL.neDoor.x - 2.1, HALL.wallBot + 1.9, -(HALL.inYMax + 0.12));
  neDoorMesh.castShadow = true;
  hallShellGroup.add(neDoorMesh);

  // 12. 地板（cobble，tile 1.5 m，y_abs 0.405，主爐 3 m 內炭灰加深 + 排灰格柵）
  const floorGeo = new THREE.PlaneGeometry(HALL.inXMax - HALL.inXMin, HALL.inYMax - HALL.inYMin, 24, 32);
  floorGeo.rotateX(-Math.PI * 0.5);
  const fPos = floorGeo.attributes.position;
  const fCol = new Float32Array(fPos.count * 3);
  for (let i = 0; i < fPos.count; i++) {
    const wx = 40.0 + fPos.getX(i);
    const wz = 840.0 + fPos.getZ(i);
    const dStove = Math.hypot(wx - HALL.mainStove.x, wz + HALL.mainStove.y);
    const shade = (dStove < 3.0) ? 0.70 : 1.0;
    fCol[i * 3] = shade; fCol[i * 3 + 1] = shade; fCol[i * 3 + 2] = shade;
  }
  floorGeo.setAttribute("color", new THREE.BufferAttribute(fCol, 3));
  const floorMat = makeSurfaceMat({
    key: "cobble", tileM: 1.5, metalness: 0.05, roughMin: 0.75, roughMax: 0.92,
    useVertexColors: true, modeUp: 1, modeSide: 1,
    rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.0, streakAmt: 0.0, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1,
    age: 0.4, upAlbedoScale: 0.50, baseY: 0.405,
  });
  floorMat.color.setHex(0x90949a);
  floorMat.polygonOffset = true;
  floorMat.polygonOffsetFactor = -1;
  floorMat.polygonOffsetUnits = -1;
  tdAttachLight(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(40.0, 0.405, 840.0);
  floorMesh.receiveShadow = true;
  hallShellGroup.add(floorMesh);

  // 主爐前方排灰格柵 (40, -842.6), 1.2 × 0.6 m
  const grateMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.6), pbrMats.instancedSteel);
  grateMesh.position.set(40.0, 0.415, 842.6);
  grateMesh.receiveShadow = true;
  hallShellGroup.add(grateMesh);

  // 13. 副爐爐門、錐形集煙罩（y_abs 3.6→5.6）與煙囪（y_abs 5.6→20.0）
  const auxDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.4, 0.08),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.45, 0.12).multiplyScalar(4.0) })
  );
  auxDoor.position.set(HALL.auxStove.x, HALL.wallBot + 0.55, -(HALL.auxStove.y - HALL.auxStove.sy * 0.5 - 0.04));
  hallShellGroup.add(auxDoor);

  const hoodGeo = new THREE.CylinderGeometry(0.30, 2.0, 2.0, 20, 1, true);
  const hoodMesh = new THREE.Mesh(hoodGeo, pbrMats.instancedSteel);
  hoodMesh.position.set(HALL.auxStove.x, 4.6, -HALL.auxStove.y);
  hoodMesh.castShadow = true;
  hallShellGroup.add(hoodMesh);

  const chimMat = makeSurfaceMat({
    key: "dark_iron", tileM: 0.6, metalness: 0.65, roughMin: 0.45, roughMax: 0.72,
    useVertexColors: false, modeUp: 1, modeSide: 1, rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.45, streakAmt: 0.35, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, age: 0.65, baseY: 5.6,
  });
  tdAttachLight(chimMat);
  const chimMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 14.4, 16), chimMat);
  chimMesh.position.set(HALL.chimney.x, 5.6 + 7.2, -HALL.chimney.y);
  chimMesh.castShadow = true;
  hallShellGroup.add(chimMesh);

  const shellCount = hallShellGroup.children.length;
  buildHallLighting();
  // 之後加進來的都是室內的東西（距離裁剪用）
  for (let i = shellCount; i < hallShellGroup.children.length; i++) hallShellGroup.children[i].userData.tdCull = "hallInterior";

  // 14. 註冊 2D 實心 AABB 碰撞（含 0.8 m 牆體完整厚度與玄關側牆，扣掉門洞）
  tdHallAddBox(HALL.xMin, HALL.southDoor.x - sdHalf, HALL.yMin, HALL.inYMin);
  tdHallAddBox(HALL.southDoor.x + sdHalf, HALL.xMax, HALL.yMin, HALL.inYMin);
  tdHallAddBox(HALL.southDoor.x - sdHalf - 0.3, HALL.southDoor.x - sdHalf, HALL.inYMin, vestY1);
  tdHallAddBox(HALL.southDoor.x + sdHalf, HALL.southDoor.x + sdHalf + 0.3, HALL.inYMin, vestY1);
  tdHallAddBox(HALL.southDoor.x - sdHalf, HALL.southDoor.x - inHalf, vestY1 - 0.3, vestY1);
  tdHallAddBox(HALL.southDoor.x + inHalf, HALL.southDoor.x + sdHalf, vestY1 - 0.3, vestY1);
  // 北牆（東北門留一半開度：48.5..50.6 可通行）
  tdHallAddBox(HALL.xMin, HALL.neDoor.x, HALL.inYMax, HALL.yMax);
  tdHallAddBox(HALL.neDoor.x + ndHalf, HALL.xMax, HALL.inYMax, HALL.yMax);
  // 西牆
  tdHallAddBox(HALL.xMin, HALL.inXMin, HALL.inYMin, HALL.westDoor.y - wdHalf);
  tdHallAddBox(HALL.xMin, HALL.inXMin, HALL.westDoor.y + wdHalf, HALL.inYMax);
  // 東牆
  tdHallAddBox(HALL.inXMax, HALL.xMax, HALL.inYMin, HALL.inYMax);
  tdHallAddStoves(); // 主爐圓柱、副爐矩形（登錄在所有牆之後，推出順序跟舊版一樣）
}


// 大廳玻璃。從室內看＝透射另一側（天空）的冷光；從室外看＝透射室內的暖光（tdHallIrr）。
function makeHallGlassMat(o) {
  const uniforms = Object.assign({}, TD_LIGHT, TD_GLASS, {
    uGlassGain: { value: o.gain }, uGlassOutGain: { value: o.outGain }, uGlassOutTint: { value: new THREE.Vector3(...(o.outTint ?? [1, 1, 1])) }, uGlassAlpha: { value: o.alpha },
    uUseHor: { value: o.hor }, uPane: { value: o.pane }, uGlassFrostA: { value: o.frostA ?? 0.35 }, uGlassFrostW: { value: o.frostW ?? 0.35 }, uGlassCenterK: { value: o.centerK ?? 1.0 }, uInward: { value: new THREE.Vector3(...o.inward) },
  });
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWp = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uGlassZen, uGlassHor, uTdFrostTint, uInward, uGlassOutTint;
      uniform float uGlassSkyBoost;
      uniform float uGlassFrostA, uGlassFrostW, uGlassCenterK;
      uniform float uTdFrostMix, uGlassGain, uGlassOutGain, uGlassAlpha, uUseHor, uPane;
      varying vec3 vWp;
      varying vec2 vUv;
      void main() {
        #include <logdepthbuf_fragment>
        float frost = 0.0;
        if (uPane > 0.5) {
          vec2 pu = fract(vec2(vUv.x * 6.0, vUv.y * 11.0));
          float e = min(min(pu.x, 1.0 - pu.x), min(pu.y, 1.0 - pu.y));
          frost = smoothstep(uGlassFrostW, 0.0, e);
        }
        vec3 col; float a;
        if (tdInHallAABB(cameraPosition)) {
          vec3 sky = mix(uGlassZen, uGlassHor, uUseHor);
          float fm = clamp(uTdFrostMix + 0.2 * frost, 0.0, 1.0);
          col = 0.55 * mix(sky * uGlassSkyBoost, uTdFrostTint, fm) * uGlassGain * (uPane > 0.5 ? (uGlassCenterK + (1.3 - uGlassCenterK) * frost) : 1.0);
          a = clamp(uGlassAlpha + frost * uGlassFrostA, 0.14, 0.92);
        } else {
          col = tdHallIrr(vWp, uInward) * 0.8 * uGlassOutGain * uGlassOutTint;
          a = 0.85;
        }
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  m.userData.tdSkipRoofBake = true;
  (window.__td.glassMats || (window.__td.glassMats = [])).push(m);
  return m;
}

// 餘燼亭室內照明燈具（8 掛燈、2 懸吊火盆、副爐爐門、10 提燈）與解析光槽位
function buildHallLighting() {
  const hallArr = TD_LIGHT.uTdHall.value;
  hallArr.forEach((v) => v.set(0, 0, 0, 0));
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x383a3e, roughness: 0.78, metalness: 0.65 });
  tdAttachLight(ironMat);
  const archCy = HALL.archInnerTop - HALL.archRInner;
  const chordY = (x) => archCy + Math.sqrt(HALL.archRInner * HALL.archRInner - (x - 40.0) * (x - 40.0));
  const chains = [];
  const addChain = (a, b) => chains.push([a, b]);
  // 燈具瓦數為名目值；實測以大廳機位的亮度分位數校準（p50 +21%、p90 +11%、下半部 R/B 1.60），乘上 0.12
  const HALL_LIGHT_GAIN = 0.12;
  const slot = (i, x, y, my, w) => hallArr[i].set(x, y, -my, w * HALL_LIGHT_GAIN);
  const m4 = new THREE.Matrix4();

  // 掛燈 ×8：拱 y_map × x = 29/51，燈底 y_abs 6.0
  const lampXs = [29.0, 51.0], lampYs = [-853.5, -844.5, -835.5, -826.5];
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x383a3e, roughness: 0.7, metalness: 0.7, side: THREE.DoubleSide });
  tdAttachLight(shadeMat);
  const shadeInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.30, 0.30, 14, 1, true), shadeMat, 8);
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.30).multiplyScalar(0.6) }), 8);
  let li = 0;
  for (const my of lampYs) for (const x of lampXs) {
    m4.makeTranslation(x, 6.0 + 0.55 - 0.15, -my); shadeInst.setMatrixAt(li, m4);
    m4.makeTranslation(x, 6.0 + 0.15, -my); bulbInst.setMatrixAt(li, m4);
    addChain(new THREE.Vector3(x, 6.55, -my), new THREE.Vector3(x, chordY(x) - 0.05, -my));
    slot(li, x, 6.08, my, 58.0);
    li++;
  }
  hallShellGroup.add(shadeInst, bulbInst);
  // 掛燈光暈：8 片 billboard（直徑 0.9 m，以公尺計），AdditiveBlending
  const lampHaloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    uniforms: { uTdLampCol: TD_LIGHT.uTdLampCol, uLampHaloCol: { value: new THREE.Vector3(0.55, 0.28, 0.09) } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 cv = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        cv.z += 0.3;
        cv.xy += position.xy * 0.45;
        gl_Position = projectionMatrix * cv;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uLampHaloCol;
      varying vec2 vUv;
      void main() {
        #include <logdepthbuf_fragment>
        float r = length(vUv - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float k = exp(-r * r * 6.0);
        gl_FragColor = vec4(uLampHaloCol * k, k);
      }
    `,
  });
  const lampHalo = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), lampHaloMat, 8);
  lampHalo.renderOrder = 11;
  lampHalo.userData.tdSkipRoofBake = true;
  { let hi = 0; for (const my of lampYs) for (const x of lampXs) { m4.makeTranslation(x, 6.4, -my); lampHalo.setMatrixAt(hi++, m4); } }
  lampHalo.instanceMatrix.needsUpdate = true;
  hallShellGroup.add(lampHalo);
  const lampPts = [];
  for (const my of lampYs) for (const x of lampXs) lampPts.push(new THREE.Vector3(x, 6.4, -my));
  const occluders = () => { const arr = []; hallShellGroup.traverse((o) => { if ((o.isMesh) && o !== shadeInst && o !== bulbInst && o !== lampHalo && !(o.material && o.material.isShaderMaterial)) arr.push(o); }); return arr; };
  window.__td.hallLampVis = (shotName) => {
    const shots = {
      E1: { eye: [40.0, ctx.EYE_H, 857.0], yaw: 0.0, pitch: Math.atan2(4.5 - ctx.EYE_H, 36.5), fov: 60 },
      E1u: { eye: [40.0, 12.7 + ctx.EYE_H, 840.0], yaw: -Math.PI / 2, pitch: -1.553, fov: 110 },
    };
    const sh = shots[shotName]; if (!sh) return null;
    const cam = new THREE.PerspectiveCamera(sh.fov, 16 / 9, 0.1, 2000);
    cam.position.set(...sh.eye); cam.rotation.order = 'YXZ'; cam.rotation.set(sh.pitch, sh.yaw, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    const rc = new THREE.Raycaster(); const objs = occluders(); const vis = [];
    lampPts.forEach((p, i) => {
      const ndc = p.clone().project(cam);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1) return;
      const dir = p.clone().sub(cam.position); const dist = dir.length(); dir.normalize();
      rc.set(cam.position, dir); rc.far = dist - 0.3;
      if (rc.intersectObjects(objs, false).length === 0) vis.push(i);
    });
    return vis;
  };

  // 懸吊火盆 ×2
  const bowlInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.30, 0.40, 14), ironMat, 2);
  const coalInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.40, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.30, 0.05).multiplyScalar(1.0) }), 2);
  [[35.0, -844.5], [45.0, -835.5]].forEach(([x, my], i) => {
    m4.makeTranslation(x, 5.8, -my); bowlInst.setMatrixAt(i, m4);
    m4.makeScale(1, 0.4, 1); m4.setPosition(x, 6.0, -my); coalInst.setMatrixAt(i, m4);
    const apexY = chordY(x) - 0.1;
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + k * Math.PI * 2 / 3;
      addChain(new THREE.Vector3(x + 0.42 * Math.cos(a), 6.0, -my + 0.42 * Math.sin(a)), new THREE.Vector3(x, apexY, -my));
    }
    slot(8 + i, x, 6.3, my, 117.0);
  });
  hallShellGroup.add(bowlInst, coalInst);

  // 副爐爐門自發光 0.7×0.4（貼在副爐南面），HDR 5.0
  const asv = HALL.auxStove;
  const doorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.24).multiplyScalar(5.0), side: THREE.DoubleSide }));
  doorMesh.position.set(asv.x, 1.0, -(asv.y - asv.sy * 0.5) + 0.03);
  doorMesh.userData.tdSkipRoofBake = true;
  hallShellGroup.add(doorMesh);
  slot(10, asv.x, 1.0, asv.y - asv.sy * 0.5 - 0.6, 150.0);

  // 提燈 ×10（壁鉤 4、桌上 4、櫃台兩端 2）。桌與櫃台都有了，拿掉之前的細鐵架；桌上提燈放在桌面（y_abs 1.17）、離桌心 0.5 m
  const lanterns = [
    { x: 24.25, y: -853.5, h: 2.8, wall: 23.8 }, { x: 24.25, y: -844.5, h: 2.8, wall: 23.8 },
    { x: 55.75, y: -853.5, h: 2.8, wall: 56.2 }, { x: 55.75, y: -826.5, h: 2.8, wall: 56.2 },
    { x: 50.5, y: -844.5, h: 1.17 }, { x: 51.0, y: -834.0, h: 1.17 },
    { x: 29.5, y: -844.5, h: 1.17 }, { x: 34.0, y: -834.0, h: 1.17 },
    { x: 29.4, y: -836.2, h: 1.455 }, { x: 29.4, y: -827.1, h: 1.455 },
  ];
  const lanBody = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.30, 0.22), ironMat, lanterns.length);
  const lanGlow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.20, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.24).multiplyScalar(3.0) }), lanterns.length);
  lanterns.forEach((l, i) => {
    m4.makeTranslation(l.x, l.h + 0.15, -l.y); lanBody.setMatrixAt(i, m4); lanGlow.setMatrixAt(i, m4);
    if (l.wall) addChain(new THREE.Vector3(l.wall, l.h + 0.32, -l.y), new THREE.Vector3(l.x, l.h + 0.32, -l.y));
    slot(11 + i, l.x, l.h + 0.2, l.y, 8.0);
  });
  hallShellGroup.add(lanBody, lanGlow);

  // 鐵鍊／支臂／鐵架共用 InstancedMesh（Ø0.03 圓柱）
  const chainInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 5), ironMat, chains.length);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), sc = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
  chains.forEach(([a, b], i) => {
    dir.subVectors(b, a); const len = dir.length();
    dir.divideScalar(len); q.setFromUnitVectors(up, dir); mid.addVectors(a, b).multiplyScalar(0.5); sc.set(1, len, 1);
    m4.compose(mid, q, sc); chainInst.setMatrixAt(i, m4);
  });
  hallShellGroup.add(chainInst);
  [shadeInst, bulbInst, bowlInst, coalInst, lanBody, lanGlow, chainInst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true; // 位置固定，恢復視錐裁剪
    m.userData.tdSkipRoofBake = true;
  });
  window.__tdTune.hall = { bulbInst, coalInst, lanGlow, lampHaloMat, doorMesh };
  const hallBaseW = hallArr.map((v) => v.w);
  window.__td.setHallGain = (k) => { hallArr.forEach((v, i) => { v.w = hallBaseW[i] * k; }); };
  TD_LIGHT.uTdHallOn.value = 1.0;
  window.__td.hallLights = { slots: hallArr.filter((v) => v.w > 0).length, lamps: 8, braziers: 2, lanterns: lanterns.length, aux: 1 };
  buildHallProps();
}

// 粉筆黑板貼圖（CanvasTexture，無檔案）
function tdChalkTexture(title, rows, foot, W = 512, H = 384) {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  c.fillStyle = "#1c2622"; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    c.fillStyle = `rgba(150,160,150,${0.02 + ((i * 37) % 7) * 0.006})`;
    c.fillRect(((i * 89) % W) - 40, ((i * 53) % H) - 10, 120 + ((i * 29) % 90), 14 + ((i * 17) % 22));
  }
  const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC","Heiti TC",sans-serif';
  c.textBaseline = "middle"; c.fillStyle = "#e6e2d2"; c.textAlign = "center";
  c.font = `700 ${Math.round(H * 0.11)}px ${FONT}`;
  c.fillText(title, W / 2, H * 0.12);
  c.strokeStyle = "rgba(230,226,210,0.7)"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(W * 0.08, H * 0.21); c.lineTo(W * 0.92, H * 0.21); c.stroke();
  c.font = `600 ${Math.round(H * 0.085)}px ${FONT}`;
  rows.forEach(([a, b], i) => {
    const y = H * (0.31 + i * 0.125);
    c.textAlign = "left"; c.fillText(a, W * 0.07, y);
    if (b) { c.textAlign = "right"; c.fillText(b, W * 0.93, y); }
  });
  c.textAlign = "center"; c.font = `600 ${Math.round(H * 0.08)}px ${FONT}`;
  foot.forEach((t, i) => c.fillText(t, W / 2, H * (0.80 + i * 0.1)));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 櫃台（L 形）、櫃台陳設、倉儲灣麵粉袋、大黑板、門外小黑板（程序化；GLB 道具由 buildTownProps 併進現有清單）
function buildHallProps() {
  const grp = hallShellGroup;
  const FLOOR = 0.405;
  const colGeo = (geo, hex) => {
    const c = new THREE.Color(hex);
    const n = geo.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return geo;
  };
  const bx = (x0, x1, y0, y1, z0, z1) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    return g;
  };
  const cyl = (r0, r1, h, x, y, z, seg = 10) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, seg);
    g.translate(x, y, z);
    return g;
  };
  const finish = (m) => { m.userData.tdSkipRoofBake = true; grp.add(m); return m; };
  const C = TD_HALL_COUNTER;
  const top = C.topAbs;
  const zN = (my) => -my;
  const L = C.long, S = C.short;

  // --- 櫃台本體（oak_wood）＋ dark_iron 角鋼包邊 ---
  const oak = makeSurfaceMat({
    key: "oak_wood", tileM: 0.5, metalness: 0.08, roughMin: 0.62, roughMax: 0.82,
    useVertexColors: false, modeUp: 1, modeSide: 1, rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.0, streakAmt: 0.0, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1, age: 0.4, baseY: 0.4,
  });
  oak.color.setHex(0x7a6247);
  tdAttachLight(oak);
  const oakGeos = [
    bx(L.x0 + 0.02, L.x1 - 0.02, FLOOR, top - 0.055, zN(L.y1) + 0.02, zN(L.y0) - 0.02),
    bx(S.x0 + 0.02, S.x1 + 0.1, FLOOR, top - 0.055, zN(S.y1) + 0.02, zN(S.y0) - 0.02),
    bx(L.x0, L.x1 + 0.06, top - 0.055, top, zN(L.y1) - 0.06, zN(L.y0) + 0.06),
    bx(S.x0 - 0.06, S.x0 + (S.x1 - S.x0), top - 0.055, top, zN(S.y1) - 0.06, zN(S.y0) + 0.06),
  ];
  const oakMesh = finish(new THREE.Mesh(mergeGeometries(oakGeos, false), oak));
  oakMesh.castShadow = true; oakMesh.receiveShadow = true;
  oakGeos.forEach((g) => g.dispose());

  const iron = makeSurfaceMat({
    key: "dark_iron", tileM: 0.6, metalness: 0.65, roughMin: 0.45, roughMax: 0.72,
    useVertexColors: false, modeUp: 1, modeSide: 1, rivetsUp: 0, rivetsSide: 0, seamHalfWUp: 0, seamHalfWSide: 0, secPlateSizeUp: [0, 0],
    rustAmt: 0.30, streakAmt: 0.2, snowBase: 0.0, frostAmt: 0.0, enableFrostSector: 0, noSnow: 1, age: 0.6, baseY: 0.4,
  });
  iron.color.setHex(0x2b2d31);
  tdAttachLight(iron);
  const zA = zN(L.y1) - 0.06, zB = zN(L.y0) + 0.06;       // 長臂北端／南端（含檯面出沿）
  const xA = S.x0 - 0.06, xB = L.x1 + 0.06;
  const zS = zN(S.y1) - 0.06;                              // 短臂北緣
  const t0 = top - 0.06, t1 = top + 0.012;
  const ironGeos = [
    bx(xB, xB + 0.025, t0, t1, zA - 0.025, zB + 0.025),           // 長臂東面（客人側）
    bx(L.x0, xB + 0.025, t0, t1, zA - 0.025, zA),                // 長臂北端
    bx(L.x0 - 0.025, L.x0, t0, t1, zA - 0.025, zS),             // 長臂西面（店員側）
    bx(xA, L.x0, t0, t1, zS - 0.025, zS),                       // 短臂北緣
    bx(xA - 0.025, xA, t0, t1, zS - 0.025, zB + 0.025),         // 短臂西端
    bx(xA - 0.025, xB + 0.025, t0, t1, zB, zB + 0.025),         // 南面
  ];
  for (const zc of [828.2, 830.6, 833.0, 835.4]) ironGeos.push(bx(L.x1 - 0.005, L.x1 + 0.03, FLOOR, top - 0.06, zc - 0.03, zc + 0.03));
  for (const [cx0, cz0] of [[L.x1, zN(L.y0) - 0.02], [L.x1, zN(L.y1) + 0.02], [S.x0 + 0.02, zN(S.y0) - 0.02]]) ironGeos.push(bx(cx0 - 0.05, cx0 + 0.05, FLOOR, top - 0.06, cz0 - 0.05, cz0 + 0.05));
  const ironMesh = finish(new THREE.Mesh(mergeGeometries(ironGeos, false), iron));
  ironMesh.castShadow = false; ironMesh.receiveShadow = true;
  ironGeos.forEach((g) => g.dispose());

  // --- 櫃台陳設：布垛 3、黃銅磅秤、帳冊木牌、牆邊藥瓶架（單一頂點色 mesh）＋ 24 個玻璃瓶（InstancedMesh）---
  const dg = [];
  const cx = 29.4;
  [[829.4, 0x5a4e44], [833.0, 0x56504a], [834.7, 0x5e5046]].forEach(([zc, hex]) => {
    for (let k = 0; k < 3; k++) {
      const off = (k % 2 ? 0.03 : -0.02);
      dg.push(colGeo(bx(cx - 0.28 + off, cx + 0.28 + off, top + k * 0.07, top + (k + 1) * 0.07 - 0.006, zc - 0.38 + off, zc + 0.38 + off), hex));
    }
  });
  const BRASS = 0xb08d57, zs = 831.2;
  dg.push(colGeo(cyl(0.13, 0.15, 0.03, cx, top + 0.015, zs, 14), BRASS));
  dg.push(colGeo(cyl(0.02, 0.02, 0.34, cx, top + 0.2, zs, 8), BRASS));
  dg.push(colGeo(bx(cx - 0.012, cx + 0.012, top + 0.36, top + 0.385, zs - 0.27, zs + 0.27), BRASS));
  for (const sgn of [-1, 1]) {
    dg.push(colGeo(cyl(0.11, 0.09, 0.015, cx, top + 0.13, zs + sgn * 0.25, 14), BRASS));
    for (const dz of [-0.07, 0.07]) dg.push(colGeo(bx(cx - 0.003, cx + 0.003, top + 0.135, top + 0.37, zs + sgn * 0.25 + dz - 0.003, zs + sgn * 0.25 + dz + 0.003), BRASS));
  }
  dg.push(colGeo(bx(cx - 0.015, cx + 0.015, top + 0.10, top + 0.40, 828.1 - 0.26, 828.1 + 0.26), 0x4a3828));
  for (const dz of [-0.2, 0.2]) dg.push(colGeo(bx(cx - 0.05, cx + 0.05, top, top + 0.10, 828.1 + dz - 0.015, 828.1 + dz + 0.015), 0x3a2c20));
  // 牆邊藥瓶架（西牆內面 x = 23.8，z 829～832）
  for (const y of [1.5, 1.9, 2.3]) dg.push(colGeo(bx(23.8, 24.3, y, y + 0.04, 828.93, 832.07), 0x4a3828));
  for (const z of [828.93, 832.03]) dg.push(colGeo(bx(23.8, 24.3, FLOOR, 2.6, z, z + 0.04), 0x4a3828));
  const dispMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.12 });
  tdAttachLight(dispMat);
  const dispMesh = finish(new THREE.Mesh(mergeGeometries(dg, false), dispMat));
  dispMesh.receiveShadow = true;
  dg.forEach((g) => g.dispose());

  const botMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.0 });
  tdAttachLight(botMat);
  const bottles = finish(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), botMat, 24));
  const pal = [0x5f7f72, 0x8a6a34, 0x4e6b7a, 0x6e5a74];
  const m4 = new THREE.Matrix4();
  const bc = new THREE.Color();
  let bi = 0;
  for (const y of [1.5, 1.9, 2.3]) {
    for (let i = 0; i < 8; i++) {
      m4.makeTranslation(24.04 + (i % 2) * 0.12, y + 0.04 + 0.1, 829.15 + i * 0.37);
      bottles.setMatrixAt(bi, m4);
      bottles.setColorAt(bi, bc.setHex(pal[(bi * 5 + (i >> 1)) % pal.length]));
      bi++;
    }
  }
  bottles.instanceMatrix.needsUpdate = true;
  if (bottles.instanceColor) bottles.instanceColor.needsUpdate = true;

  // --- 倉儲灣麵粉麻袋 6（壓扁的膠囊體）---
  const sacks = TD_HALL_PLAN.items.filter((it) => it.kind === "sack");
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.95, metalness: 0.0 });
  tdAttachLight(sackMat);
  const sackMesh = finish(new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16, 0.34, 4, 8), sackMat, sacks.length));
  const qz = new THREE.Quaternion(), qy = new THREE.Quaternion();
  const vS = new THREE.Vector3(0.62, 1.0, 1.35), vP = new THREE.Vector3();
  sacks.forEach((it, i) => {
    qz.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    qy.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.ry);
    qy.multiply(qz);
    vP.set(it.x, FLOOR + 0.11 + it.dy, -it.my);
    m4.compose(vP, qy, vS);
    sackMesh.setMatrixAt(i, m4);
    sackMesh.setColorAt(i, bc.setHex(0x8a7a62).offsetHSL(0, 0, ((i * 7) % 5 - 2) * 0.012));
  });
  sackMesh.instanceMatrix.needsUpdate = true;
  if (sackMesh.instanceColor) sackMesh.instanceColor.needsUpdate = true;

  // --- 大黑板（37.0, -822.0）1.4 × 1.0 m，板底 y_abs 1.5；門外小黑板（西牆外面 (22.95, -837.0)）0.8 × 0.6 m，板底 1.4 ---
  const woodG = [];
  const WD = 0x4a3a2a;
  for (const px of [36.2, 37.8]) woodG.push(colGeo(bx(px - 0.045, px + 0.045, FLOOR, 2.62, 821.93, 822.03), WD));
  woodG.push(colGeo(bx(36.25, 37.75, 1.45, 1.50, 821.96, 822.05), WD));
  woodG.push(colGeo(bx(36.25, 37.75, 2.50, 2.55, 821.96, 822.05), WD));
  woodG.push(colGeo(bx(36.25, 36.30, 1.50, 2.50, 821.96, 822.05), WD));
  woodG.push(colGeo(bx(37.70, 37.75, 1.50, 2.50, 821.96, 822.05), WD));
  woodG.push(colGeo(bx(36.40, 37.60, 1.42, 1.45, 822.0, 822.10), WD));
  woodG.push(colGeo(bx(22.97, 23.0, 1.37, 2.03, 836.57, 837.43), WD));
  woodG.push(colGeo(bx(22.94, 22.97, 1.37, 1.40, 836.57, 837.43), WD));
  woodG.push(colGeo(bx(22.94, 22.97, 2.00, 2.03, 836.57, 837.43), WD));
  woodG.push(colGeo(bx(22.94, 22.97, 1.40, 2.00, 836.57, 836.60), WD));
  woodG.push(colGeo(bx(22.94, 22.97, 1.40, 2.00, 837.40, 837.43), WD));
  const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.0 });
  tdAttachLight(woodMat);
  const woodMesh = finish(new THREE.Mesh(mergeGeometries(woodG, false), woodMat));
  woodMesh.receiveShadow = true;
  woodG.forEach((g) => g.dispose());

  const PRESS = "72.4";   // floors/floor-080/environment.yaml atmospheric_pressure_kpa
  const bigTex = tdChalkTexture("今日價目", [
    ["熱香料湯", "1,400 Col"], ["抗低壓緩衝藥劑", "4,800 Col"], ["一般防風斗篷", "14,000 Col"], ["三爐點亮 88 折", "棄護 +15%"],
  ], [`氣壓 ${PRESS} kPa`]);
  const bigBoard = finish(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshStandardMaterial({ map: bigTex, roughness: 0.92, metalness: 0.0 })));
  tdAttachLight(bigBoard.material);
  bigBoard.position.set(37.0, 2.0, 822.06);
  const smallTex = tdChalkTexture("東側高危", [["東側三爐常亮", ""]], [`氣壓 ${PRESS} kPa`], 512, 384);
  const smallBoard = finish(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshStandardMaterial({ map: smallTex, roughness: 0.92, metalness: 0.0 })));
  tdAttachLight(smallBoard.material);
  smallBoard.position.set(22.93, 1.7, 837.0);
  smallBoard.rotation.y = -Math.PI / 2;

  // 櫃台是場景幾何。GLB 道具在模型成功加入場景時登錄碰撞。
  tdHallAddBox(L.x0, L.x1, L.y0, L.y1);
  tdHallAddBox(S.x0, S.x1, S.y0, S.y1);
  window.__td.hallPropMeshes = { oakMesh, ironMesh, dispMesh, bottles, sackMesh, woodMesh, bigBoard, smallBoard };
}

export { HALL, TD_HALL_COUNTER, TD_HALL_PLAN, buildEmberHall, tdHallBlend, tdHallInside, tdHallPlaceOk };

// 餘燼亭東窗與南正門溢光（只在夜間）；lighting.js 依原順序串接在步道炭盆後面
export const EMBERS_SPILL = [
  { x: 60.5, y: 1.2, z: 849.0, w: 40.0, night: true, outsideOnly: true },
  { x: 60.5, y: 1.2, z: 840.0, w: 40.0, night: true, outsideOnly: true },
  { x: 60.5, y: 1.2, z: 831.0, w: 40.0, night: true, outsideOnly: true },
  { x: 40.0, y: 1.2, z: 865.0, w: 40.0, night: true, outsideOnly: true },
];
