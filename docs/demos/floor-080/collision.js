// 步行碰撞（可站立表面、大廳碰撞盒、地面射線）。從 index.html 原樣搬來。
import * as THREE from "three";
import { ctx } from "./core/ctx.js?v=f1a";

const walkColliders = [];

// 碰撞世界。擋人的形狀登錄在這裡，每個形狀有 zMin／zMax（腳底高度範圍，世界座標）；
// 寬相用 8 m 的均勻格子，只查玩家所在的格子和相鄰 8 格。水平推出最多 3 輪、沿牆面滑動。
// 地面使用各區登錄的可走面與解析高度。
const PLAYER = { radius: 0.38, height: 1.72, eye: 1.58, step: 0.35, slopeDeg: 35 };
const CELL = 8;
const world = { shapes: [], version: 0, gridVersion: -1, grid: new Map() };

// 形狀：
//   box       { cx, cz, hx, hz, yaw = 0 }（OBB；yaw 是 0 就是 AABB）。wall 也用 box 表示（線段 → 中心、半長、半厚、yaw）
//   circle    { cx, cz, r }
//   edgeGuard { ax, az, bx, bz, inx, inz, margin, minEyeY } 看不見的一側擋邊：線段 A→B，inx／inz 是朝「裡面」的單位法向量；
//             玩家中心跨出去（在 margin 之內）就被拉回邊上。沿線段的範圍是 A→B 本身
function addCollider(group, shape) {
  shape.group = group;
  shape.zMin ??= -Infinity;
  shape.zMax ??= Infinity;
  world.shapes.push(shape);
  world.version++;
  return shape;
}
function clearColliders(group) {
  const n = world.shapes.length;
  world.shapes = world.shapes.filter((sh) => sh.group !== group);
  if (world.shapes.length !== n) world.version++;
}
function shapeBounds(sh) {
  if (sh.kind === "circle") return [sh.cx - sh.r, sh.cz - sh.r, sh.cx + sh.r, sh.cz + sh.r];
  if (sh.kind === "box") {
    const c = Math.abs(Math.cos(sh.yaw || 0)), sn = Math.abs(Math.sin(sh.yaw || 0));
    const ex = sh.hx * c + sh.hz * sn, ez = sh.hx * sn + sh.hz * c;
    return [sh.cx - ex, sh.cz - ez, sh.cx + ex, sh.cz + ez];
  }
  const m = sh.margin ?? 0;
  return [Math.min(sh.ax, sh.bx) - m, Math.min(sh.az, sh.bz) - m, Math.max(sh.ax, sh.bx) + m, Math.max(sh.az, sh.bz) + m];
}
function buildGrid() {
  world.grid.clear();
  world.shapes.forEach((sh, idx) => {
    sh.idx = idx;
    const [x0, z0, x1, z1] = shapeBounds(sh);
    const pad = PLAYER.radius + 0.05;
    for (let gx = Math.floor((x0 - pad) / CELL); gx <= Math.floor((x1 + pad) / CELL); gx++) {
      for (let gz = Math.floor((z0 - pad) / CELL); gz <= Math.floor((z1 + pad) / CELL); gz++) {
        const k = gx * 100003 + gz;
        let l = world.grid.get(k);
        if (!l) world.grid.set(k, (l = []));
        l.push(sh);
      }
    }
  });
  world.gridVersion = world.version;
}
const _near = [];
function nearShapes(x, z) {
  if (world.gridVersion !== world.version) buildGrid();
  _near.length = 0;
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) {
    for (let gz = cz - 1; gz <= cz + 1; gz++) {
      const l = world.grid.get(gx * 100003 + gz);
      if (!l) continue;
      for (const sh of l) if (!_near.includes(sh)) _near.push(sh);
    }
  }
  if (_near.length > 1) _near.sort((a, b) => a.idx - b.idx); // 照登錄順序推出，跟舊版的順序一樣
  return _near;
}

// 一個形狀把玩家中心（半徑 r）推出去，回傳有沒有動
function pushOut(sh, pos, r) {
  if (sh.kind === "circle") {
    const dx = pos.x - sh.cx, dz = pos.z - sh.cz, mr = sh.r + r, d2 = dx * dx + dz * dz;
    if (d2 < mr * mr) {
      const d = Math.sqrt(d2);
      pos.x = sh.cx + (d > 0 ? dx / d : 1) * mr;
      pos.z = sh.cz + (d > 0 ? dz / d : 0) * mr;
      return true;
    }
    return false;
  }
  if (sh.kind === "box" && sh.square) {
    // 舊版副爐的矩形：半長各加玩家半徑的「方形」（沒有圓角），沿重疊比較小的那一軸推出
    const hx = sh.hx + r, hz = sh.hz + r, dx = pos.x - sh.cx, dz = pos.z - sh.cz;
    if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
      const ox = hx - Math.abs(dx), oz = hz - Math.abs(dz);
      if (ox < oz) pos.x = sh.cx + (dx >= 0 ? hx : -hx);
      else pos.z = sh.cz + (dz >= 0 ? hz : -hz);
      return true;
    }
    return false;
  }
  if (sh.kind === "box") {
    // 轉到盒子自己的座標（yaw 是 0 時是單位轉換），再做跟舊版 tdHallCollide 一樣的實心 AABB 推出
    const yaw = sh.yaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
    let lx = pos.x - sh.cx, lz = pos.z - sh.cz;
    if (yaw !== 0) { const t = lx * c + lz * sn; lz = -lx * sn + lz * c; lx = t; }
    const px = Math.max(-sh.hx, Math.min(sh.hx, lx)), pz = Math.max(-sh.hz, Math.min(sh.hz, lz));
    const dx = lx - px, dz = lz - pz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    let nx, nz;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      nx = px + (dx / d) * r;
      nz = pz + (dz / d) * r;
    } else {
      const dl = lx + sh.hx, dr = sh.hx - lx, dt = lz + sh.hz, db = sh.hz - lz;
      const m = Math.min(dl, dr, dt, db);
      nx = lx; nz = lz;
      if (m === dl) nx = -sh.hx - r;
      else if (m === dr) nx = sh.hx + r;
      else if (m === dt) nz = -sh.hz - r;
      else nz = sh.hz + r;
    }
    if (yaw !== 0) { pos.x = sh.cx + nx * c - nz * sn; pos.z = sh.cz + nx * sn + nz * c; }
    else { pos.x = sh.cx + nx; pos.z = sh.cz + nz; }
    return true;
  }
  if (sh.kind === "edgeGuard") {
    if (sh.minEyeY !== undefined && pos.y < sh.minEyeY) return false;
    const ex = sh.bx - sh.ax, ez = sh.bz - sh.az, len = Math.hypot(ex, ez) || 1;
    const t = ((pos.x - sh.ax) * ex + (pos.z - sh.az) * ez) / len;
    // 只在相鄰線段確實相接的端點留出膠囊半徑，讓凸角接縫有重疊的推出區。
    // 弧段首尾和其他真正的通道開口維持原範圍。
    if (t <= (sh.joinStart ? -r : 0) || t > len + (sh.joinEnd ? r : 0)) return false;
    const sd = (pos.x - sh.ax) * sh.inx + (pos.z - sh.az) * sh.inz; // 到擋邊的有號距離，正＝在裡面
    if (sd >= 0 || sd < -(sh.margin ?? 0)) return false;
    pos.x -= sd * sh.inx;
    pos.z -= sd * sh.inz;
    return true;
  }
  return false;
}

// 水平碰撞：把 pos 推出附近所有擋人的形狀（最多 3 輪）。footY ＝ 腳底的世界高度
function resolveHorizontal(pos, radius = PLAYER.radius) {
  const footY = pos.y - ctx.EYE_H;
  let hit = null;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const sh of nearShapes(pos.x, pos.z)) {
      // 可走面高度來自 Float32 幾何，保留接在同一高度的碰撞盒。
      if (footY > sh.zMax + 1e-6 || footY < sh.zMin - 1e-6) continue;
      if (pushOut(sh, pos, radius)) {
        moved = true;
        hit = sh.label ?? sh.group;
      }
    }
    if (!moved) break;
  }
  return hit;
}

// 路線測試只判定膠囊中心進入實體，不把正常接觸或防墜擋邊算作穿牆。
function solidAt(pos) {
  const centerY = pos.y - ctx.EYE_H + PLAYER.height / 2;
  for (const shape of nearShapes(pos.x, pos.z)) {
    if (shape.kind !== "box" || centerY <= shape.zMin || centerY >= shape.zMax) continue;
    const dx = pos.x - shape.cx, dz = pos.z - shape.cz;
    const c = Math.cos(shape.yaw ?? 0), s = Math.sin(shape.yaw ?? 0);
    if (Math.abs(dx * c + dz * s) < shape.hx - 1e-7 && Math.abs(dz * c - dx * s) < shape.hz - 1e-7) {
      return shape.label ?? shape.group;
    }
  }
  return null;
}

// 將各區指定的三角面放進格子，與場景網格的顯示及 NPC 擺位分開。
const groundGrid = { cells: new Map(), big: [], tris: 0, sources: [] };
function buildGroundGrid(meshes, surfaces) {
  groundGrid.cells.clear();
  groundGrid.big.length = 0;
  groundGrid.tris = 0;
  const sources = new Set();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const batches = [];
  for (const mesh of meshes) {
    const rules = surfaces.filter(surface => surface.mesh === mesh.name);
    if (rules.length === 0) continue;
    mesh.updateWorldMatrix(true, false);
    batches.push({ pos: mesh.geometry.attributes.position, idx: mesh.geometry.index, matrix: mesh.matrixWorld, rules });
  }
  for (const surface of surfaces) {
    if (!surface.positions) continue;
    batches.push({
      pos: new THREE.Float32BufferAttribute(surface.positions, 3), idx: null,
      matrix: new THREE.Matrix4(), rules: [surface],
    });
  }
  for (const { pos, idx, matrix, rules } of batches) {
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(matrix);
      const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
      const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (ny <= 1e-9) continue;
      const rule = rules.find(surface => surface.positions || surface.includes(a, b, c));
      if (!rule) continue;
      sources.add(rule.name);
      const t = {
        ax: a.x, ay: a.y, az: a.z, bx: b.x, bz: b.z, cx: c.x, cz: c.z, ny, nx, nz,
        slope: ny / Math.hypot(nx, ny, nz), source: rule.name, continuous: rule.continuous,
      };
      const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z);
      const gx0 = Math.floor(x0 / CELL), gx1 = Math.floor(x1 / CELL), gz0 = Math.floor(z0 / CELL), gz1 = Math.floor(z1 / CELL);
      groundGrid.tris++;
      if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 64) {
        groundGrid.big.push(Object.assign(t, { x0, x1, z0, z1 }));
        continue;
      }
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = gx * 100003 + gz;
          let list = groundGrid.cells.get(k);
          if (!list) groundGrid.cells.set(k, (list = []));
          list.push(t);
        }
      }
    }
  }
  groundGrid.sources = Array.from(sources);
}
function triY(t, x, z) {
  // 點 (x, z) 在三角形 xz 投影裡嗎？在的話回傳該點的高度，不在回傳 NaN
  const d1 = (x - t.bx) * (t.az - t.bz) - (t.ax - t.bx) * (z - t.bz);
  const d2 = (x - t.cx) * (t.bz - t.cz) - (t.bx - t.cx) * (z - t.cz);
  const d3 = (x - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (z - t.az);
  const tolerance = 1e-8;
  const neg = d1 < -tolerance || d2 < -tolerance || d3 < -tolerance;
  const pos = d1 > tolerance || d2 > tolerance || d3 > tolerance;
  if (neg && pos) return NaN;
  return t.ay - (t.nx * (x - t.ax) + t.nz * (z - t.az)) / t.ny;
}
// 從腳底上方取最高的地面，回傳高度、坡面方向及登錄來源。
const slabFloor = { y: 0.0, slope: 1, source: "主底板" };
const townFloor = { y: 0.4, slope: 1, source: "主城基座" };
function analyticGround(x, z, yTop) {
  const rt = ctx.runtime, h = rt?.zones?.helios;
  if (!h) return null;
  if (yTop >= townFloor.y && Math.hypot(x - h.x, z + h.y) <= h.r) return townFloor;
  if (yTop >= slabFloor.y && Math.hypot(x, z) <= (rt.rimRadius ?? 0)) return slabFloor;
  return null;
}

function groundFromGrid(x, z, yTop, far = 25) {
  const yBot = yTop - far;
  let base = analyticGround(x, z, yTop);
  if (base && base.y < yBot) base = null;
  let best = base?.y ?? -Infinity;
  let triangle = null;
  let continuous = null;
  const footY = yTop - PLAYER.step - 0.05;
  const test = (t) => {
    const y = triY(t, x, z);
    if (t.continuous && y >= footY - PLAYER.step && y <= footY + PLAYER.step
      && (!continuous || continuous.y < y)) {
      continuous = { y, slope: t.slope, source: t.source };
    }
    if (y <= yTop + 1e-8 && y >= yBot && y > best + 1e-8) {
      best = y;
      triangle = t;
    }
  };
  const list = groundGrid.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
  if (list) for (const t of list) test(t);
  for (const t of groundGrid.big) {
    if (x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1) test(t);
  }
  // 連橋頂面與螺旋坡道末段重疊。繼續貼著坡面，直到與連橋高度相接。
  if (continuous && best - continuous.y > 0.05) return continuous;
  return triangle ? { y: best, slope: triangle.slope, source: triangle.source } : base;
}

// 餘燼亭：舊的 API 名稱。牆的 AABB 用 box 登錄（group "hall"），爐用 circle／box
const tdHallBoxes = [];
function tdHallAddBox(x0, x1, y0, y1) {
  const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(-y0, -y1), d = Math.max(-y0, -y1);
  tdHallBoxes.push({ x0: a, x1: b, z0: c, z1: d });
  addCollider("hall", { kind: "box", cx: (a + b) / 2, cz: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, zMax: ctx.HALL.wallTop + 1.0 });
}
function tdHallClear() {
  tdHallBoxes.length = 0;
  clearColliders("hall");
}
function tdHallAddStoves() {
  const H = ctx.HALL, top = H.wallTop + 1.0;
  addCollider("hall", { kind: "circle", cx: H.mainStove.x, cz: -H.mainStove.y, r: H.mainStove.colR, zMax: top }); // 主爐圓柱
  addCollider("hall", { kind: "box", cx: H.auxStove.x, cz: -H.auxStove.y, hx: H.auxStove.colHx, hz: H.auxStove.colHy, square: true, zMax: top }); // 副爐矩形（方形推出，跟舊版一樣）
}
// 舊名稱：main.js 在玩家移動後呼叫
function tdHallCollide(pos) { resolveHorizontal(pos); }

const raycaster = new THREE.Raycaster();
const downVec = new THREE.Vector3(0, -1, 0);

export { PLAYER, addCollider, buildGroundGrid, groundFromGrid, groundGrid, clearColliders, downVec, raycaster, resolveHorizontal, solidAt, tdHallAddBox, tdHallAddStoves, tdHallBoxes, tdHallClear, tdHallCollide, walkColliders, world };
