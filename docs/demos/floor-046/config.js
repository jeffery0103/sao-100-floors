// 第 46 層｜Boss 戰切片：場景幾何與規格數字的單一來源
// 規格來源：floors/floor-046/boss.md（v0.4 分支版）前言與 §3 招式表。改數字時 boss.md 與此檔要一起改。
import * as THREE from 'three';

// 宋式方整石岸長方池：東西 44 m × 南北 40 m（x ±hx，z zN..zS）。r = 池內切圓半徑，贔屓在池中的游動路徑都在此圓內。
export const POND = { x: 0, z: 0, r: 20, hx: 22, zN: -20, zS: 20, waterY: -0.5, bedY: -12 };
// 點到池岸的有號距離（m）：池外為正、池內為負（長方形 SDF）
export function pondSdf(x, z) {
  const cz = (POND.zN + POND.zS) / 2, hz = (POND.zS - POND.zN) / 2;
  const qx = Math.abs(x - POND.x) - POND.hx, qz = Math.abs(z - cz) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
// 把點推出池外，至少離池岸 m 公尺（回傳是否有推）
export function pushOutOfPond(p, m) {
  const d = pondSdf(p.x, p.z); if (d >= m) return false;
  const cz = (POND.zN + POND.zS) / 2, hz = (POND.zS - POND.zN) / 2;
  const qx = Math.abs(p.x - POND.x) - POND.hx, qz = Math.abs(p.z - cz) - hz;
  if (d > 0 && qx > 0 && qz > 0) { const k = m / d; const ex = Math.sign(p.x - POND.x) * POND.hx + POND.x, ez = Math.sign(p.z - cz) * hz + cz; p.x = ex + (p.x - ex) * k; p.z = ez + (p.z - ez) * k; return true; }
  if (qx > qz) p.x = POND.x + Math.sign(p.x - POND.x || 1) * (POND.hx + m); else p.z = cz + Math.sign(p.z - cz || 1) * (hz + m);
  return true;
}
export const PLATFORM = { halfW: 30, zNorth: -52, zSouth: 6 };           // 無字殿前石砌平台（頂面 y = 0）
// 無字殿：hall_wuzi.glb 放大 1.55 倍、坐在 1.2 m 高石台基上（殿後緊貼北牆內側）。
// 模型原尺寸 15.3 × 13.05 × 9.6 m（模型原點前 7.4 m、後 5.65 m）。back = 台基後緣，steps = 台基前三級踏步的前緣。
export const HALL = { x: 0, z: -47.6, scale: 1.55, podiumH: 1.2, back: -56.6, front: -35.8, steps: -34.2, halfW: 12.6 };
export const MIN_TELEGRAPH = 0.8;                                         // boss.md min_telegraph_sec

// boss.md frontmatter phase2_reflection（原值）
export const P2 = {
  pond_diameter_m: 40, surfacing_points: 6, surfacing_interval_sec: 18, observer_lead_sec: 4,
  frontline_telegraph_sec: 1.0, ripple_blind_sec: 3, switch_window_sec: 6,
};
export const HP_P1_END = 60, HP_P2_END = 25;

// 六座石燈籠，編號 1–6，由西到東，沿池岸：西岸 1、北岸 2–5、東岸 6。
// LANTERN_EDGE = 燈籠正前方的池岸點（x, z）與岸線外法線（nx, nz）。方位角約 -70°, -37°, -14°, 14°, 37°, 70°（0° = 正北 -z）。
export const LANTERN_EDGE = [[-22, -8, -1, 0], [-15, -20, 0, -1], [-5, -20, 0, -1], [5, -20, 0, -1], [15, -20, 0, -1], [22, -8, 1, 0]];
export const LANTERN_SET = 2.2;                                           // 燈籠離池岸 2.2 m
export function lanternPos(i) {
  const [x, z, nx, nz] = LANTERN_EDGE[i];
  return new THREE.Vector3(x + nx * LANTERN_SET, 0, z + nz * LANTERN_SET);
}
export function lanternDir(i) { // 池心指向燈籠前池岸點的單位向量（水平）
  const [x, z] = LANTERN_EDGE[i];
  return new THREE.Vector3(x - POND.x, 0, z - POND.z).normalize();
}
export function lanternReach(i) { // 池心沿 lanternDir 到池岸的距離（圓池時代即 POND.r）
  const [x, z] = LANTERN_EDGE[i]; return Math.hypot(x - POND.x, z - POND.z);
}

// 無字殿院（design-spec.yaml floor_layout.boss_room）：四面白牆圍合、上方露天。東西牆 x = ±32（東西 64 m）。
// 殿、平台、方池、燈籠位置維持舊值不動，所以南北向由殿後北牆 z = -57 到南牆 z = 26（見 README 的偏差說明）。
export const COURT = { x: 32, zN: -57, zS: 26, wallH: 7.8 };
// Boss 大門：南牆正中，高 9 m 素木雙扇門（每扇寬 2.6 m），向院內開；openSec = 推開所需秒數
export const GATE = { x: 0, z: COURT.zS, halfW: 2.6, h: 9, openSec: 2.6, closeSec: 3.2, reach: 4.2 };
// 南牆下鐵柵水門：明渠 x 12–16，池南岸接到牆外水園大池；渠中段一座石板平橋讓人走過
export const WATERGATE = { x0: 12, x1: 16, bridgeZ0: 22.4, bridgeZ1: 24.6, outerZ: 46 };
// 玩家開場位置：院門外南側的石板路上
export const START = { x: 0, z: 38 };

// 臨池雙亭：倚院牆而建，由爬山廊與無字殿相連。照影亭（東院牆，孤石 6 m）、待晴亭（西院牆邊，土丘 4 m）。
export const PAV = {
  east: { id: 'east', name: '照影亭', x: 33, z: -8, h: 6, yaw: -Math.PI / 2 },
  west: { id: 'west', name: '待晴亭', x: -34, z: -8, h: 4, yaw: Math.PI / 2 },
};

// 爬山廊（gallery.js）：廊心離院牆 1.6 m；zLeg = 殿側平廊的中線，zRise 起爬、zTop 到亭台高度
export const GALLERY = { x: 30.4, half: 1.3, colHalf: 1.05, colH: 2.55, zLeg: -39, zRise: -33, zTop: -11.4,
  stairZ: -34.8, stairHalf: 1.4, stairRun: 2.2 };                         // 平台上廊的石階：中線 z、半寬、水平長
// 把點推出一組矩形（留 R 公尺）
export function pushOutOfRects(p, rects, R) {
  for (const r of rects) {
    if (p.x <= r.x0 - R || p.x >= r.x1 + R || p.z <= r.z0 - R || p.z >= r.z1 + R) continue;
    const dl = p.x - (r.x0 - R), dr = (r.x1 + R) - p.x, db = (r.z1 + R) - p.z, dt = p.z - (r.z0 - R), m = Math.min(dl, dr, db, dt);
    if (m === dl) p.x = r.x0 - R; else if (m === dr) p.x = r.x1 + R; else if (m === db) p.z = r.z1 + R; else p.z = r.z0 - R;
  }
}

// 世界旗標（boss.md「世界旗標的影響」表）。網址 ?flags=schedule,forced,sketch（也接受完整旗標名）
export function resolveFlags(search) {
  const raw = (new URLSearchParams(search).get('flags') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const has = (...names) => raw.some((r) => names.includes(r));
  const f = {
    sluice_schedule_kept: has('schedule', 'sluice_schedule_kept', 'flag_f046_sluice_schedule_kept'),
    gates_forced_open: has('forced', 'gates_forced_open', 'flag_f046_gates_forced_open'),
    builders_sketch_found: has('sketch', 'builders_sketch_found', 'flag_f046_builders_sketch_found'),
  };
  const kept = f.sluice_schedule_kept && !f.gates_forced_open; // 兩者互斥時以「強開」為準
  return {
    ...f,
    pavilions: kept ? ['east', 'west'] : ['east'],
    frontTelegraph: f.gates_forced_open ? 1.6 : P2.frontline_telegraph_sec,
    rippleBlind: f.builders_sketch_found ? 1.5 : P2.ripple_blind_sec,
    shallow: f.gates_forced_open,
    label: ['未抉擇（預設）'].filter(() => !raw.length).concat(
      f.sluice_schedule_kept ? ['sluice_schedule_kept'] : [], f.gates_forced_open ? ['gates_forced_open'] : [],
      f.builders_sketch_found ? ['builders_sketch_found'] : []).join(' + '),
  };
}

// 招式數字（boss.md §3）。dmg / block 皆為「前衛最大 HP 的百分比」，直接當玩家 HP% 扣。
export const MOVES = {
  charge:  { name: '負碑衝撞', tele: 1.2, dmg: 35, block: 10, laneW: 6, laneL: 25 },
  stomp:   { name: '踏地', tele: 1.0, dmg: 20, radius: 8 },
  rear:    { name: '立身前撲', tele: 1.4, dmg: 45, block: 12, fanDeg: 120, radius: 10, windowBelly: 4, windowMiss: 1 },
  sweep:   { name: '碑尾橫掃', tele: 0.9, dmg: 30, block: 9, radius: 12, knock: 6 },
  bite:    { name: '燈下撲咬', dmg: 25, block: 8 },
  tide:    { name: '潛流拍岸', tele: 1.2, dmg: 12, edge: 2, push: 3 },
  crack:   { name: '碑裂', tele: 1.5, dmg: 15, block: 5, radius: 10, window: 3 },
  triple:  { name: '卸甲三連撲', tele: 0.8, dmg: 20, block: 7, len: 10, rest: 2 },
  spin:    { name: '甩尾旋身', tele: 0.9, dmg: 25, block: 8, radius: 9, knock: 5, dizzy: 1.5 },
  rubble:  { name: '殘碑衝撞', tele: 0.8, dmg: 30, block: 10, laneW: 5, laneL: 30, stuck: 3 },
};

export const PAL = { stone: 0x8a8780, ground: 0x6e6f68, bed: 0x34463f, wall: 0x4a5450, waterColor: 0x2a4a48, sunColor: 0xf4f6f2, celadon: 0x7fa79f };
