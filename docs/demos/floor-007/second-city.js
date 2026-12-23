// second-city.js — Lectio 萊克西奧（原作主城，東北海岸山城 255,-205）：山體起伏＋海岸灣岬＋城市嵌進山坡＋40 棟錯落白牆建築
// uyu 定：此城即 Lectio 原作主城。核心功能：傳送門廣場、旅店、市集、港口勞務。
// 維護者拍板擴可走世界：鬥技場外環 NE 出口沿盤山路可走至 Lectio，出生點傳送門雙向直達。
// 高度分層（總高差 48m）：港區 y3.5 → 住宅嵌坡台面 y11.5/19.5/27.5/35.5/43.5/51.5（每階 8m）→ 瞭望塔基座 y55（塔頂最高）。
// 2026-12-20 山城化：等高線台面只是嵌坡的切台，台面之間是陡坡/高擋土牆；台面外山體有山脊與沖溝起伏、
// 北側背山隆起、東西側翼抬升，海岸線以灣岬調制橢圓收邊（海灣＋岬角＋海崖），不是平地擺台地。
// 房屋沿等高線弧錯落（不排格）、大小高低變化、藍圓頂/紅坡頂/平頂混、基礎裙牆向下嵌坡。
// 全部 InstancedMesh／合併幾何；碰撞為座標式 OBB（index 讀 CITY2_COLLIDERS）。
// 不改賭場／抗火／Boss 數值。

export const LECTIO = { name: 'Lectio', name_zh: '萊克西奧', role_zh: '原作主城' };
export const SECOND_CITY = { center: [255, -205], rx: 92, rz: 76 }; // 內部代號（檔名/識別字沿用，玩家可見名稱一律 Lectio）
export const CITY2_PORTAL = { x: 262, z: -148, landing: [252, -140] }; // 山城傳送門（港區入口廣場東側）
export const MAIN_PORT = { x: -16, z: 74, boat: [-16, 84], landing: [-10, 62] };   // 主城南岸港口（出生棧道西側）
export const CITY2_PORT = { x: 308, z: -150, boat: [320, -142], landing: [302, -154] }; // Lectio 山腳港口（東南沿岸）
export const MAIN_PORTAL = { x: 6.5, z: 58, landing: [-3.5, 58] };     // 主城傳送門（出生點東側，不擋出生朝向）

// 盤山之字路（switchback）：主城外環 NE → 傳送門廣場 → 住宅坡地 → 瞭望塔，[x, z, 路面 y]；
// 不走直線陡坡、也不走折線尖角：折返彎是連續圓弧髮夾彎，路段本身帶緩彎，
// 全程曲線；轉彎不做平台，燈籠/路牌只作彎道標示，建模避開路徑或作擋土/護欄。
export const CITY2_PORTAL_Y = 14; // 傳送門高台（港區上方第一切台）
// 控制點（之字骨架）：主城外環 NE → 傳送門廣場之字切過山環（舊直線段被
// 山體埋住、且穿過東北遠景聚落屋群），再之字折返上山至瞭望塔
// （舊段坡度達 28.8% 陡坡，拉長折返腿降至 <13%）。
export const CITY2_ROAD_CONTROL = [
  [74, -54, 0], [94, -82, 2.4], [112, -66, 4.2], [136, -90, 6], [154, -74, 7.8],
  [178, -98, 9.6], [196, -82, 11.2], [220, -106, 12.8], [238, -122, 13.6], [248, -142, 14],
];
// 上段（傳送門廣場 → 瞭望塔）平行腿 serpentine：腿與腿平行、間距 13.5m，
// 折返是半徑 6.75m 半圓髮夾彎（不抄近路，弧長完整保留，坡度才壓得住）；
// 對角 V 形折返圓弧化會抄掉四成路長、弧段坡度衝上 28%，故不用。
const CITY2_ROAD_UPPER = { xWest: 196, xEast: 242, zFirst: -155.5, zStep: 13.5, legs: 5 };
// 折線骨架 → 連續曲線路心：每個折返點以圓弧（fillet）取代尖角，半徑盡量
// 取大（受相鄰腿長限制）；腿段中段以 sin² 緩彎側偏，兩端切線連續，
// 路面/切山/淨空/BFS 全部讀同一條密取樣曲線，不再有筆直長段。
export function curveRoad(control, { radius = 12, bow = 2.4, step = 3.2 } = {}) {
  const pts = [];
  const push = (x, z, y) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) > .4) pts.push([x, z, y]);
  };
  // 各折返點的圓弧切點與圓心
  const bends = control.map((b, i) => {
    if (i === 0 || i === control.length - 1) return null;
    const a = control[i - 1], c = control[i + 1];
    const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (!l1 || !l2) return { r: 0, trim: 0, from: [...b], to: [...b], center: [b[0], b[1]] }; // 重複控制點防呆：零長邊不除零
    const u1 = [d1[0] / l1, d1[1] / l1], u2 = [d2[0] / l2, d2[1] / l2];
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
    const delta = Math.acos(cos); if (delta < 1e-6) return { r: 0, trim: 0, from: [...b], to: [...b], center: [b[0], b[1]] }; // delta≈0 共線防呆：tan(delta/2)≈0 使 r=trim/tan 變 0/0 NaN，退化為直通點
    const trim = Math.min(radius * Math.tan(delta / 2), .46 * Math.min(l1, l2));
    const r = trim / Math.tan(delta / 2);
    const bis = [-u1[0] + u2[0], -u1[1] + u2[1]], bl = Math.hypot(...bis) || 1;
    const dist = r / Math.cos(delta / 2);
    return {
      r, trim,
      from: [b[0] - u1[0] * trim, b[1] - u1[1] * trim, b[2] - (b[2] - a[2]) * trim / l1],
      to: [b[0] + u2[0] * trim, b[1] + u2[1] * trim, b[2] + (c[2] - b[2]) * trim / l2],
      center: [b[0] + bis[0] / bl * dist, b[1] + bis[1] / bl * dist],
    };
  });
  for (let i = 0; i < control.length - 1; i++) {
    const start = i === 0 ? control[0] : bends[i].to;
    const end = i === control.length - 2 ? control[i + 1] : bends[i + 1].from;
    const dx = end[0] - start[0], dz = end[1] - start[1], len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / step));
    const side = i % 2 ? 1 : -1; // 緩彎左右交替，路段不筆直
    const bowAmp = Math.min(bow, len * .09);
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n, off = bowAmp * side * Math.sin(Math.PI * t) ** 2;
      push(start[0] + dx * t - dz / (len || 1) * off,
        start[1] + dz * t + dx / (len || 1) * off,
        start[2] + (end[2] - start[2]) * t);
    }
    const bend = bends[i + 1];
    if (bend) { // 圓弧髮夾彎：繞圓心等角取樣，y 沿弧長緩升
      const a0 = Math.atan2(bend.from[1] - bend.center[1], bend.from[0] - bend.center[0]);
      let a1 = Math.atan2(bend.to[1] - bend.center[1], bend.to[0] - bend.center[0]);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
      while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const m = Math.max(3, Math.round(Math.abs(a1 - a0) * bend.r / step));
      for (let k = 1; k <= m; k++) {
        const t = k / m, ang = a0 + (a1 - a0) * t;
        push(bend.center[0] + Math.cos(ang) * bend.r,
          bend.center[1] + Math.sin(ang) * bend.r,
          bend.from[2] + (bend.to[2] - bend.from[2]) * t);
      }
    }
  }
  return pts;
}
// 上段 serpentine 路心：入口斜腿 → 半圓髮夾彎＋帶緩彎的平行腿交替 → 出口斜腿；
// y 按全段弧長均分（傳送門 14 → 瞭望塔 54），坡度全程一致、不在彎上陡升。
function upperRoad() {
  const { xWest, xEast, zFirst, zStep, legs } = CITY2_ROAD_UPPER;
  const r = zStep / 2, pts = [];
  const push = (x, z) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) > .4) pts.push([x, z, 0]);
  };
  const leg = (ax, az, bx, bz, side) => { // 帶 sin² 緩彎的腿段，兩端切線連續
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.round(len / 3.2)), bowAmp = Math.min(2.4, len * .06);
    for (let k = 0; k <= n; k++) {
      const t = k / n, off = bowAmp * side * Math.sin(Math.PI * t) ** 2;
      push(ax + dx * t - dz / len * off, az + dz * t + dx / len * off);
    }
  };
  const hairpin = (cx, cz, west) => { // 半圓髮夾彎：由南腿切點繞外側到北腿切點
    const m = 8;
    for (let k = 0; k <= m; k++) {
      const ang = Math.PI / 2 + (west ? 1 : -1) * Math.PI * k / m;
      push(cx + Math.cos(ang) * r, cz + Math.sin(ang) * r);
    }
  };
  leg(248, -142, xWest, zFirst, -1); // 入口斜腿（傳送門廣場西出）
  for (let i = 0; i < legs; i++) {
    const zLeg = zFirst - zStep * (i + 1), east = i % 2 === 0;
    hairpin(east ? xWest : xEast, zLeg + r, east);
    leg(east ? xWest : xEast, zLeg, east ? xEast : xWest, zLeg, i % 2 ? 1 : -1);
  }
  leg(xEast, zFirst - zStep * legs, 255, -250, 1); // 出口斜腿至瞭望塔
  let total = 0;
  const cum = pts.map((p, i) => (total += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  pts.forEach((p, i) => { p[2] = CITY2_PORTAL_Y + (54 - CITY2_PORTAL_Y) * cum[i] / total; });
  return pts;
}
// 接點平滑：傳送門廣場轉向與出口斜腿接點以二次 Bezier 圓弧化，不留尖角
function smoothJunction(pts, idx, trim) {
  const at = (dir) => {
    let d = 0;
    for (let i = idx; dir > 0 ? i < pts.length - 1 : i > 0; i += dir) {
      const seg = Math.hypot(pts[i + dir][0] - pts[i][0], pts[i + dir][1] - pts[i][1]);
      if (d + seg >= trim) {
        const t = (trim - d) / seg;
        return { i: dir > 0 ? i : i + dir, p: [0, 1, 2].map((k) => pts[i][k] + (pts[i + dir][k] - pts[i][k]) * t) };
      }
      d += seg;
    }
    return { i: dir > 0 ? pts.length - 1 : 0, p: pts[dir > 0 ? pts.length - 1 : 0] };
  };
  const A = at(-1), C = at(1), B = pts[idx], arc = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, u = 1 - t;
    arc.push([0, 1, 2].map((j) => u * u * A.p[j] + 2 * u * t * B[j] + t * t * C.p[j]));
  }
  return [...pts.slice(0, A.i + 1), ...arc, ...pts.slice(C.i + 1)];
}
const _lowerRoad = curveRoad(CITY2_ROAD_CONTROL);
let _road = [..._lowerRoad, ...upperRoad().slice(1)];
_road = smoothJunction(_road, _lowerRoad.length - 1, 13);
_road = smoothJunction(_road,
  _road.reduce((bi, p, i) => Math.hypot(p[0] - 242, p[1] + 223) < Math.hypot(_road[bi][0] - 242, _road[bi][1] + 223) ? i : bi, 0), 12);
export const CITY2_ROAD = _road;
// 折返彎頂：只放彎道燈籠/路牌作標示，不做平台建模
export const CITY2_ROAD_BENDS = [
  ...CITY2_ROAD_CONTROL.slice(1, -1).map(([x, z, y]) => ({ x, z, y })),
  ...Array.from({ length: CITY2_ROAD_UPPER.legs }, (_, i) => {
    const east = i % 2 === 0, { xWest, xEast, zFirst, zStep } = CITY2_ROAD_UPPER;
    const x = (east ? xWest : xEast) + (east ? -1 : 1) * zStep / 2;
    const z = zFirst - zStep * (i + .5);
    return { x, z, y: CITY2_ROAD.reduce((best, p) =>
      Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best)[2] };
  }),
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
// 確定性種子 RNG（同 seed 同城，新增內容不漂移既有排布的原則沿用）
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function city2RoadInfo(x, z) {
  let best = { d: Infinity, y: 0 };
  for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
    const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best.d) best = { d, y: lerp(ay, by, t) };
  }
  return best;
}

// ── 梯田等高線 ──────────────────────────────────────────────────────────────
// 等高線座標 t = -z + curve(x)：curve 讓台地邊緣呈海灣弧形，房屋/擋土牆/巷道共用同一函式。
export const CITY2_CURVE = (x) => 14 * Math.sin((x - 255) / 48) + 6 * Math.sin((x - 255) / 23 + 1.3);
const curveDeriv = (x) => (14 / 48) * Math.cos((x - 255) / 48) + (6 / 23) * Math.cos((x - 255) / 23 + 1.3);
const contourT = (x, z) => -z + CITY2_CURVE(x);
const contourZ = (x, t) => CITY2_CURVE(x) - t;
// 台面（t 中心→高度）與擋土牆邊界（t→下層高度）：台面平坦、邊界 4m 內陡升 3.5m
export const CITY2_TERRACE_STEP = 8; // 每階高差 8m，港區→上城總高差 48m
export const CITY2_TERRACES = [
  { t: 150, y: 3.5, tier: 'harbour' }, { t: 166, y: 11.5, tier: 'residential' },
  { t: 182, y: 19.5, tier: 'residential' }, { t: 198, y: 27.5, tier: 'residential' },
  { t: 214, y: 35.5, tier: 'residential' }, { t: 230, y: 43.5, tier: 'upper' },
  { t: 244, y: 51.5, tier: 'upper' },
];
const RISERS = [158, 174, 190, 206, 222, 237]; // 擋土牆/陡坡等高線 t
function terraceLevel(t) {
  let h = 3.5;
  for (const b of RISERS) h += CITY2_TERRACE_STEP * smoothstep(b - 2.2, b + 2.2, t);
  return h;
}
export const CITY2_LANE_TS = [154.8, 170.8, 186.8, 202.8, 218.8, 234.8]; // 等高線巷（嵌坡切台邊緣步道）
// 山體起伏：沿坡向的山脊/沖溝（相位隨 t 扭轉，脊線不直）、北側背山、東西側翼。
// 只作用在切台之外；房屋/巷道/市集切台由 padTarget 壓平，城市是嵌進山坡而非山坡遷就城市。
function mountainRelief(x, z) {
  const t = contourT(x, z);
  const inland = clamp01((t - 140) / 100);
  const ridge = Math.sin((x - 255) / 17 + Math.sin(t / 38) * 1.15) * .62
    + Math.sin((x - 255) / 7.3 - t / 55 + 1.2) * .38;
  const gully = -Math.pow(Math.max(0, Math.sin((x - 255) / 27 + 2.1 + Math.sin(t / 60))), 3) * 3.2 * inland;
  const backMountain = smoothstep(242, 268, t) * 13 - smoothstep(272, 294, t) * 9;
  const flanks = Math.pow(Math.abs(x - 255) / 88, 2) * 11 * inland;
  return ridge * (1.4 + inland * 6.4) + gully + backMountain + flanks;
}
const ellipseE = (x, z) => Math.hypot((x - SECOND_CITY.center[0]) / SECOND_CITY.rx, (z - SECOND_CITY.center[1]) / SECOND_CITY.rz);

// 放射階梯巷 x 位置（天階 254 另計）：房屋與擋土牆在巷口留缺口
const ALLEY_X = [238, 270, 296];
const nearAlley = (x, z, pad = 0) =>
  (z < -146 && z > -238 && ALLEY_X.some((ax) => Math.abs(x - ax) < 3.4 + pad)) ||
  (z < -148 && z > -216 && Math.abs(x - 254) < 3.6 + pad);

// ── 40 棟建築：沿等高線弧錯落 ──────────────────────────────────────────────
// 每台面沿弧取位、間距不均、留巷口；大小/高低/屋頂型式逐棟變化，朝向沿等高線法線（面海）。
export const CITY2_STALLS = Array.from({ length: 8 }, (_, i) => {
  const x = 276 + i * 4.4;
  return { x, z: contourZ(x, 170.8), y: 11.5 }; // 市集街：第一住宅台面等高線巷（俯瞰港區）
});
function buildBuildingList() {
  const rng = mulberry(20261220);
  const plan = [ // [台面索引, 棟數, x 範圍]
    [0, 2, 212, 284], [1, 6, 200, 328], [2, 9, 190, 336], [3, 9, 198, 334],
    [4, 8, 200, 332], [5, 4, 224, 308], [6, 2, 228, 284], // 之字路切台面，住宅台面 x 範圍放寬補滿
  ];
  const roofCycle = ['flat', 'flat', 'hip', 'flat', 'flat', 'hip', 'flat', 'dome']; // 平頂為主、橙坡頂次之、藍圓頂地標配給 1/8
  const list = [];
  let ri = Math.floor(rng() * roofCycle.length);
  for (const [ti, count, x0, x1] of plan) {
    const { t, y, tier } = CITY2_TERRACES[ti];
    const cands = [];
    for (let x = x0; x <= x1; x += 1.5) {
      const w = tier === 'harbour' ? 5.6 + rng() * 2.2 : 5.8 + rng() * 4.4;
      const d = 5 + rng() * 2.6, z = contourZ(x, t) + (rng() - .5) * 2.2;
      if (ellipseE(x, z) > .95) continue;
      if (city2RoadInfo(x, z).d < Math.hypot(w, d) / 2 + 1.65) continue;
      if (Math.hypot(x - 248, z + 142) < 13.5) continue;
      if (Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) < 11) continue;
      if (Math.hypot(x - CITY2_PORT.landing[0], z - CITY2_PORT.landing[1]) < 9.5) continue;
      if (Math.hypot(x - 255, z + 254) < 13) continue;
      if (CITY2_STALLS.some((s2) => Math.hypot(x - s2.x, z - s2.z) < 4.6)) continue;
      if (nearAlley(x, z, w / 2 - 2.2)) continue;
      cands.push({ x, z, w, d, score: rng() - Math.abs(x - 262) / 230 }); // 密度中心密、邊緣疏
    }
    if (cands.length < count * 3) for (let x = x0; x <= x1; x += 1.5) { // 放寬池：小屋補滿
      const w = 5.2 + rng() * 1.6, d = 4.8 + rng() * 1.6, z = contourZ(x, t) + (rng() - .5) * 2.2;
      if (ellipseE(x, z) > .94) continue;
      if (city2RoadInfo(x, z).d < Math.hypot(w, d) / 2 + 1.7) continue;
      if (Math.hypot(x - 248, z + 142) < 13) continue;
      if (Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) < 10.5) continue;
      if (Math.hypot(x - CITY2_PORT.landing[0], z - CITY2_PORT.landing[1]) < 9) continue;
      if (nearAlley(x, z, w / 2 - 1.8)) continue;
      cands.push({ x, z, w, d, score: rng() * .5 - Math.abs(x - 262) / 230 });
    }
    cands.sort((a, b) => b.score - a.score);
    const placed = [];
    for (const gap of [10.6, 9.6, 8.8, 8.0, 7.4, 6.9, 6.3, 5.8, 5.2, 4.8]) { // 之字路切台面後補滿 40 棟的放寬階梯
      for (const c of cands) {
        if (placed.length >= count) break;
        if (placed.some((b) => Math.abs(c.x - b.x) < gap)) continue;
        if (list.some((b) => Math.hypot(c.x - b.x, c.z - b.z) < (c.w + b.w) / 2 + 1.2)) continue;
        placed.push(c);
      }
      if (placed.length >= count) break;
    }
    placed.sort((a, b) => a.x - b.x);
    for (const c of placed) {
      const tall = rng() < .18;
      const roof = roofCycle[ri++ % roofCycle.length];
      list.push({
        x: c.x, z: c.z, y, tier, w: c.w, d: c.d, roof,
        h: tier === 'harbour' ? 4.2 + rng() * 2.4 : tall ? 7.6 + rng() * 1.6 : 4.4 + rng() * 3.4,
        ry: -Math.atan(curveDeriv(c.x)) + (rng() - .5) * .09,
        roofH: roof === 'dome' ? 1.5 + rng() * 1.1 : roof === 'hip' ? 1.7 + rng() * 1.2 : .32,
        tint: rng(), shutter: Math.floor(rng() * 4), annex: rng() < .42,
        doorSide: (rng() - .5) * .5,
      });
    }
  }
  return list;
}
const CITY2_LOOKOUT_POS = [255, -254];
export const CITY2_BUILDINGS = buildBuildingList();
export const CITY2_LOOKOUT = { x: 255, z: -254, y: 55, r: 4.2 }; // 基座最高，塔頂約 y72 為全城最高
// ── Lectio 主城核心功能錨點 ──
export const LECTIO_PORTAL_PLAZA = { x: CITY2_PORTAL.x, z: CITY2_PORTAL.z, y: 14 };
export const LECTIO_MARKET = { x: CITY2_STALLS.reduce((a, t) => a + t.x, 0) / CITY2_STALLS.length,
  z: CITY2_STALLS.reduce((a, t) => a + t.z, 0) / CITY2_STALLS.length, y: 11.5 };
export const LECTIO_LABOUR = { x: 296, z: -152, y: 3.5 }; // 港區貨箱旁搬貨勞務點
const _innBuilding = CITY2_BUILDINGS
  .filter((b) => b.y === 11.5 || b.y === 19.5)
  .sort((a, b) => Math.hypot(a.x - CITY2_PORTAL.landing[0], a.z - CITY2_PORTAL.landing[1])
    - Math.hypot(b.x - CITY2_PORTAL.landing[0], b.z - CITY2_PORTAL.landing[1]))[0];
_innBuilding.roof = 'dome'; _innBuilding.h = Math.max(_innBuilding.h, 7.4); // 旅店藍圓頂地標
export const LECTIO_INN = { x: _innBuilding.x, z: _innBuilding.z, y: _innBuilding.y,
  doorX: _innBuilding.x + Math.sin(_innBuilding.ry) * (_innBuilding.d / 2 + 2.2),
  doorZ: _innBuilding.z + Math.cos(_innBuilding.ry) * (_innBuilding.d / 2 + 2.2),
  ry: _innBuilding.ry, building: _innBuilding };
export const CITY2_COLLIDERS = [...CITY2_BUILDINGS.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 + .35, hd: b.d / 2 + .35, ry: b.ry })),
  ...CITY2_STALLS.map((t) => ({ x: t.x, z: t.z, hw: 1.5, hd: 1.1, ry: 0 }))];

// 階梯路線資料先行（與 Three 解耦）：只借資料先行機制，不複製任何 layout 座標/名稱/常數；
// Lectio 座標（255,-205）與階梯建模皆為本層自有（原作道路為貼地色帶，階梯為自加）。
export const CITY2_SEED = 'f007-city2-20261219';
export const CITY2_STAIRS = [
  { id: 'sky-stair', name_zh: '天階', from: [254, -154, 11.5], to: [254, -212, 35.5], width: 3.2, stepH: 0.2 },
  // 放射階梯巷：逐台面分段（每段跨一面擋土牆，台階面與台面高度對齊）
  ...ALLEY_X.flatMap((ax, ai) => {
    const segs = [];
    const top = ax === 296 ? 3 : 5; // 東巷只上到第三台面（港區側）
    for (let i = 0; i < top; i++) {
      const a = CITY2_TERRACES[i], b = CITY2_TERRACES[i + 1];
      segs.push({
        id: `alley-${ax}-${i + 1}`, name_zh: `階梯巷${'一二三'[ai]}段${i + 1}`,
        from: [ax, +contourZ(ax, a.t).toFixed(2), a.y], to: [ax, +contourZ(ax, b.t).toFixed(2), b.y],
        width: 2.6, stepH: 0.2,
      });
    }
    return segs;
  }),
];
export function city2LayoutData() {
  return { seed: CITY2_SEED, center: SECOND_CITY.center, road: CITY2_ROAD,
    buildings: CITY2_BUILDINGS.map((b) => [b.x, b.z, b.y, b.tier]),
    stairs: CITY2_STAIRS, stalls: CITY2_STALLS };
}
export function city2StairInfo(x, z) {
  let best = null;
  for (const r of CITY2_STAIRS) {
    const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d <= r.width / 2 && (!best || d < best.d)) {
      const rawY = lerp(ay, by, t);
      const y = ay + Math.floor((rawY - ay) / r.stepH) * r.stepH; // 台階面高度（heightAt 對齊）
      best = { d, y, route: r, t };
    }
  }
  return best;
}

// 切台壓平目標：房屋台面/等高線巷/市集/風車台。回傳 {y, w} w=壓平權重（邊緣漸入山坡）。
function padTarget(x, z) {
  let best = null;
  const consider = (d, r, y) => {
    if (d > r + 5) return;
    const w = 1 - smoothstep(r, r + 5, d);
    if (!best || w > best.w) best = { y, w };
  };
  consider(Math.hypot(x - 236, z + 240), 6.5, 50); // 風車台（盤山路山脊肩部，優先於鄰屋台面）
  consider(Math.hypot(x - 305, z + 152), 21, 3.5); // 港區盆地：碼頭/貨箱/渡船落點貼水，不被東側山坡埋掉
  for (const b of CITY2_BUILDINGS) consider(Math.hypot(x - b.x, z - b.z), Math.max(b.w, b.d) * .72, b.y);
  for (const st of CITY2_STALLS) consider(Math.hypot(x - st.x, z - st.z), 3.2, st.y);
  const t = contourT(x, z);
  for (const lt of CITY2_LANE_TS) {
    const d = Math.abs(t - lt);
    if (d < 7 && ellipseE(x, z) < .98) {
      const w = (1 - smoothstep(2.2, 7, d)) * .92;
      if (!best || w > best.w) best = { y: terraceLevel(lt), w };
    }
  }
  return best;
}

function baseHeight(x, z) {
  // 海岸山體：等高線切台高度 + 山脊/沖溝/背山/側翼起伏；海岸線灣岬調制，海崖陡收邊入海。
  const theta = Math.atan2((z - SECOND_CITY.center[1]) / SECOND_CITY.rz, (x - SECOND_CITY.center[0]) / SECOND_CITY.rx);
  const coastMod = 1 + .055 * Math.sin(theta * 5 + 1.7) + .035 * Math.sin(theta * 9 - .6);
  const e = ellipseE(x, z) / coastMod;
  const edge = 1 - smoothstep(0.98, 1.13, e);
  let mountain = terraceLevel(contourT(x, z)) + mountainRelief(x, z);
  if (mountain > 57) mountain = 57 + (mountain - 57) * .25; // 背山軟上限：瞭望塔（基座55/塔頂72）仍為最高地標
  const pad = edge > 0 ? padTarget(x, z) : null;
  if (pad) mountain = lerp(mountain, pad.y, pad.w);
  return lerp(-2.4, mountain, edge);
}

const _secondCityHeightCache = new Map(); export function secondCityHeightAt(x, z) { const _hk = x + ',' + z; const _cached = _secondCityHeightCache.get(_hk); if (_cached !== undefined) return _cached; if (_secondCityHeightCache.size > 8192) _secondCityHeightCache.clear(); // 快取包裝：每幀同座標多次呼叫只算一次（精確座標鍵、值不變、上限清空防無界成長）
  let h = baseHeight(x, z);
  // 盤山路走廊：路基隆起連主城，路面壓平（邊坡陡收，不埋鄰屋）
  const road = city2RoadInfo(x, z);
  if (road.d < 42) {
    // 盤山路沿西側山脊切出：路基是寬山脊而非窄堤，之字彎外側陡落、內側切坡
    const ridge = road.y - 0.35 - Math.max(0, road.d - 4) * 0.48;
    h = Math.max(h, ridge);
    h = lerp(h, road.y, 1 - smoothstep(2.6, 6.5, road.d));
  }
  const ld = Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z);
  if (ld < 11) h = lerp(h, CITY2_LOOKOUT.y, 1 - smoothstep(6, 11, ld));
  const pd = Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z);
  if (pd < 9) h = lerp(h, CITY2_PORTAL_Y, 1 - smoothstep(4.5, 9, pd)); // 傳送門石台廣場（高台，擋土牆圍邊）
  const stair = city2StairInfo(x, z);
  if (stair) h = stair.y; _secondCityHeightCache.set(_hk, h); // 可走高度按階梯函式：不懸空不穿階；結果寫入快取
  return h;
}

export function inSecondCityWalkable(x, z) {
  if (ellipseE(x, z) < 0.98) return true;
  return city2RoadInfo(x, z).d < 13; // 盤山路走廊
}

// ── paper() 材質工廠（紙雕：3 階 toon、陰影面偏冷、flat shading）──
let _toonMap = null;
function paper(THREE, color, opts = {}) {
  if (!_toonMap) {
    _toonMap = new THREE.DataTexture(new Uint8Array([
      77, 94, 138, 255, 171, 176, 184, 255, 255, 252, 242, 255,
    ]), 3, 1, THREE.RGBAFormat);
    _toonMap.minFilter = _toonMap.magFilter = THREE.NearestFilter;
    _toonMap.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({ color, gradientMap: _toonMap, ...opts });
  m.flatShading = true;
  return m;
}

export function buildPortal(THREE, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.name = 'city-portal'; g.position.set(x, y, z); g.rotation.y = ry;
  const stone = paper(THREE, 0xe8dfc8);
  const cobalt = paper(THREE, 0x2456a6);
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.7, 4.6, .7), stone);
    pillar.position.set(s * 1.9, 2.3, 0); pillar.castShadow = true; g.add(pillar);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 8), cobalt);
    cap.position.set(s * 1.9, 4.85, 0); g.add(cap);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, .16, 10, 36),
    new THREE.MeshStandardMaterial({ color: 0x7fd4e8, emissive: 0x2a9ec4, emissiveIntensity: .9, roughness: .3 }));
  ring.position.y = 2.5; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.78, 32),
    new THREE.MeshBasicMaterial({ color: 0x9fe4f2, transparent: true, opacity: .38, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.y = 2.5; g.add(disc);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.0, .35, 24), stone);
  step.position.y = .17; step.receiveShadow = true; g.add(step);
  g.userData.ring = ring; g.userData.disc = disc;
  return g;
}

export function buildFerryBoat(THREE, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.name = 'ferry-boat'; g.position.set(x, y, z); g.rotation.y = ry;
  const hullMat = paper(THREE, 0x7a5230);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.2, 11, 8), hullMat);
  hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, .55); hull.position.y = .8; hull.castShadow = true; g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, .35, 9.4), paper(THREE, 0xc9a86a));
  deck.position.y = 1.75; g.add(deck);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 3.4), paper(THREE, 0xebe7df));
  cabin.position.set(0, 2.85, -1.6); cabin.castShadow = true; g.add(cabin);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.3, 4), paper(THREE, 0x2456a6));
  roof.position.set(0, 4.45, -1.6); roof.rotation.y = Math.PI / 4; g.add(roof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 7.5, 6), hullMat);
  mast.position.set(0, 5.4, 1.8); g.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6),
    paper(THREE, 0xf7f1de, { side: THREE.DoubleSide }));
  sail.position.set(0, 5.6, 1.72); g.add(sail);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.2 }));
  lamp.position.set(0, 9.3, 1.8); g.add(lamp);
  return g;
}

export function buildSecondCity(THREE, scene, { eco = false, mainHeightAt = null, scheduler = null } = {}) {
  // 開場分批建構：碰撞/BFS 資料為純資料先載，幾何分 4 步經 frameJobs 分批；
  // 傳送/渡船前 ensureBuilt() 同步補完。不做完整空間分段，鳥瞰靠合併/instanced。
  const group = new THREE.Group(); group.name = 'lectio'; scene.add(group);
  const dummy = new THREE.Object3D();
  const rng = mulberry(20261220);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  // InstancedMesh 輔助：items = {p:[x,y,z], ry, rx, rz, s:[sx,sy,sz], c:color}
  function im(geo, mat, items, { shadow = true } = {}) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const col = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(...it.p);
      dummy.rotation.order = it.order || 'XYZ'; dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(...(it.s || [1, 1, 1]));
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (it.c !== undefined) m.setColorAt(i, col.set(it.c));
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m); return m;
  }
  const local = (b, ox, oy, oz) => [
    b.x + ox * Math.cos(b.ry) + oz * Math.sin(b.ry), b.y + oy,
    b.z - ox * Math.sin(b.ry) + oz * Math.cos(b.ry)];

  const steps = [];
  steps.push(() => {
    // ── 梯田地形 patch ──
    // 2026-12-20 融合優化（純視覺，不改高度/碰撞/座標）：海岸水深色階→濕沙→乾沙→草地
    // 連續漸層、陡坡岩層分層、沖溝暗/山脊亮、草地 fbm 色斑、路緣塵土暈、背山空氣透視。
    const X0 = 55, X1 = 350, Z0 = -300, Z1 = -52, SX = eco ? 112 : 180, SZ = eco ? 94 : 150;
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, SX, SZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const hash2 = (ix, iz) => { const v = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return v - Math.floor(v); };
    const vnoise = (x, z) => {
      const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
      return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), ux), lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux), uz);
    };
    const fbm = (x, z) => vnoise(x, z) * .55 + vnoise(x * 2.13 + 7, z * 2.13 + 3) * .3 + vnoise(x * 4.7 + 13, z * 4.7 + 9) * .15;
    const hs = new Float32Array(pos.count), xs = new Float32Array(pos.count), zs = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (X0 + X1) / 2, z = pos.getZ(i) + (Z0 + Z1) / 2;
      let h = secondCityHeightAt(x, z);
      if (mainHeightAt && x < 182 && z > -182) h = Math.max(h, mainHeightAt(x, z) - 0.05);
      xs[i] = x; zs[i] = z; hs[i] = h;
      pos.setXYZ(i, x, h, z);
    }
    const C = (hex) => new THREE.Color(hex);
    const deepSea = C(0x185a7d), midSea = C(0x2f84a3), shallow = C(0x86c8ba),
      wetSand = C(0xb08a5e), drySand = C(0xe6d3a3), algae = C(0x5d6b52),
      grassA = C(0xb5bd86), grassB = C(0x8fae67), lush = C(0x6f9a58), dry = C(0xcbb98f),
      earth = C(0xa3906f), rockWarm = C(0xab9c80), rockCool = C(0x8d968c), rockDark = C(0x767d72),
      dust = C(0xd6c49c), quay = C(0xcabfa4), haze = C(0xa9c8cf), c = new THREE.Color(), c2 = new THREE.Color();
    const W = SX + 1;
    for (let i = 0; i < pos.count; i++) {
      const x = xs[i], z = zs[i], h = hs[i], t = contourT(x, z);
      const hl = hs[Math.max(0, i - 1)], hr = hs[Math.min(pos.count - 1, i + 1)];
      const hu = hs[Math.max(0, i - W)], hd = hs[Math.min(pos.count - 1, i + W)];
      const slope = Math.max(Math.abs(hr - hl), Math.abs(hd - hu)) / 2; // 每格(~1.65m)高差
      const lap = (hl + hr + hu + hd) / 4 - h; // >0 沖溝/凹、<0 山脊/凸
      const nBig = fbm(x * .021 + 40, z * .021), nMid = fbm(x * .05, z * .05 + 17), nFine = fbm(x * .16 + 9, z * .16);
      if (h < -0.25) { // 水深色階：高度＋離岸距離雙梯度（外海 h 飽和，靠 e 拉開深淺）
        const eSea = ellipseE(x, z);
        const depthT = Math.min(smoothstep(-0.25, -2.2, h), smoothstep(1.0, 1.27, eSea));
        c.copy(shallow).lerp(midSea, smoothstep(0, .55, depthT)).lerp(deepSea, smoothstep(.45, 1, depthT));
        c.lerp(wetSand, smoothstep(-0.55, -0.25, h) * .45); // 淺灘透沙色
      } else if (h < 2.8 && slope < 1.15) { // 沙灘：濕沙帶→乾沙→草緣
        c.copy(wetSand).lerp(drySand, smoothstep(0.15, 1.5, h));
        c.lerp(grassB, smoothstep(1.9, 2.8, h) * (0.35 + nMid * .65));
        c.lerp(algae, (1 - smoothstep(-0.25, 0.55, h)) * .28); // 水線藻綠暈
      } else {
        // 草地色斑：橄欖基底＋乾黃斑＋濃綠斑（fbm，非台階條紋）
        c.copy(grassB).lerp(grassA, nMid);
        c.lerp(dry, smoothstep(.56, .8, nBig) * .55);
        c.lerp(lush, smoothstep(.6, .85, fbm(x * .03 + 80, z * .03)) * .45);
        c.lerp(dry, clamp01((h - 14) / 36) * .3); // 高處轉乾
        c.lerp(rockCool, smoothstep(40, 56, h) * .42); // 山頂植被退場→岩色
        // 坡面：緩草→陡土→岩層分層（層理隨高度＋噪聲扭曲）
        const strata = .5 + .5 * Math.sin(h * 1.05 + nBig * 5.2);
        c2.copy(rockWarm).lerp(rockCool, strata).lerp(rockDark, smoothstep(.78, .95, strata) * .5);
        c.lerp(earth, smoothstep(.75, 1.7, slope) * .72);
        c.lerp(c2, smoothstep(1.55, 2.9, slope));
        if (h < 1.6) c.lerp(algae, (1 - smoothstep(0.1, 1.6, h)) * smoothstep(1.2, 2.4, slope) * .55); // 海崖水線濕岩/藻帶
        if (lap > .18) c.lerp(lush, Math.min(.4, (lap - .18) * .5)); // 沖溝聚濕偏綠暗
        if (lap < -.18) c.lerp(dry, Math.min(.35, (-lap - .18) * .45)); // 山脊乾燥亮
        // 台地邊緣：牆腳土暈＋台唇草緣
        if (ellipseE(x, z) < 1.02) for (const bt of RISERS) {
          const dFoot = bt - 2.6 - t, dLip = t - bt - 1.6;
          if (dFoot > -1 && dFoot < 3.4) c.lerp(earth, (1 - Math.abs(dFoot - 1.2) / 2.4) * .34);
          if (dLip > -1 && dLip < 3) c.lerp(lush, (1 - Math.abs(dLip - 1) / 2.2) * .3);
        }
        // 路緣/巷緣塵土暈：路面不硬切草地
        const rd = city2RoadInfo(x, z).d;
        if (rd < 5.4) c.lerp(dust, (1 - smoothstep(2.7, 5.4, rd)) * .52);
        if (ellipseE(x, z) < .99) {
          const ld = Math.min(...CITY2_LANE_TS.map((lt) => Math.abs(t - lt)));
          if (ld < 3.6) c.lerp(dust, (1 - smoothstep(1.6, 3.6, ld)) * .38);
        }
        // 港區石岸接地：碼頭周邊轉石鋪色，與沙/草漸入
        const qd = Math.hypot(x - 305, z + 152);
        if (qd < 26 && h < 5.5) c.lerp(quay, (1 - smoothstep(13, 26, qd)) * .58);
        // 背山/側翼空氣透視：與遠景脊線同霾色融合
        c.lerp(haze, smoothstep(246, 288, t) * .36);
        if (h > 26) c.lerp(haze, smoothstep(.9, 1.08, ellipseE(x, z)) * .22);
      }
      const n = 0.95 + nFine * 0.1;
      colors[i * 3] = c.r * n; colors[i * 3 + 1] = c.g * n; colors[i * 3 + 2] = c.b * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, paper(THREE, 0xffffff, { vertexColors: true }));
    terrain.receiveShadow = true; terrain.name = 'lectio-terrain'; group.add(terrain);

    // ── 海岸交界帶：淺水色階帶＋泡沫蕾絲（沿 h 等高線追蹤，不改地形）──
    {
      const coastPt = (theta, targetH) => {
        const dx = Math.cos(theta) * SECOND_CITY.rx, dz = Math.sin(theta) * SECOND_CITY.rz;
        let lo = .5, hi = 1.42;
        if (baseHeight(SECOND_CITY.center[0] + dx * lo, SECOND_CITY.center[1] + dz * lo) < targetH) return null;
        for (let k = 0; k < 22; k++) {
          const mid = (lo + hi) / 2;
          if (baseHeight(SECOND_CITY.center[0] + dx * mid, SECOND_CITY.center[1] + dz * mid) > targetH) lo = mid; else hi = mid;
        }
        const s = (lo + hi) / 2;
        return [SECOND_CITY.center[0] + dx * s, SECOND_CITY.center[1] + dz * s];
      };
      const strip = (hIn, hOut, y, color, opacity, breakFn) => {
        const P2 = [], I2 = []; let prev = -1;
        const N = 200;
        for (let i = 0; i <= N; i++) {
          const th = i / N * Math.PI * 2;
          const a = coastPt(th, hIn), b = coastPt(th, hOut);
          const ok = a && b && !(a[0] < 192 && a[1] > -172) && (!breakFn || breakFn(th, a));
          if (!ok) { prev = -1; continue; }
          const base = P2.length / 3;
          P2.push(a[0], y, a[1], b[0], y, b[1]);
          if (prev >= 0) I2.push(prev, prev + 1, base, prev + 1, base + 1, base);
          prev = base;
        }
        if (!I2.length) return;
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
        g2.setIndex(I2);
        const m2 = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({
          color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
        m2.renderOrder = 2; group.add(m2);
      };
      strip(-0.1, -2.05, .035, 0x6fc7b4, .46); // 淺水透光帶
      strip(0.4, -1.55, .08, 0xf4fbf6, .72, (th) => fbm(Math.cos(th) * 9 + 30, Math.sin(th) * 9) > .34); // 主泡沫線（斷續蕾絲）
      strip(-1.15, -2.0, .06, 0xeaf7f2, .42, (th) => fbm(Math.cos(th) * 13 + 60, Math.sin(th) * 13) > .46); // 外碎浪
      // 海崖腳/港區礁石：石岸接地，崖腳密、沙灘疏
      const rngC = mulberry(20261221), rocks = [];
      for (let i = 0; i < 340; i++) {
        const th = rngC() * Math.PI * 2, pt = coastPt(th, 0.25 + rngC() * .8);
        if (!pt || (pt[0] < 192 && pt[1] > -172)) continue;
        const cliff = Math.abs(baseHeight(pt[0], pt[1] + 3) - baseHeight(pt[0], pt[1])) > 1.6;
        if (!cliff && rngC() < .45) continue;
        const s = .55 + rngC() * (cliff ? 2.1 : 1.1);
        rocks.push({ p: [pt[0] + (rngC() - .5) * 2.4, .12 + rngC() * .35, pt[1] + (rngC() - .5) * 2.4],
          ry: rngC() * 6.28, rz: (rngC() - .5) * .5, s: [s, s * (.45 + rngC() * .4), s * (.7 + rngC() * .5)],
          c: [0x8d968c, 0x9a8f78, 0x7d8578, 0xa89a80][Math.floor(rngC() * 4)] });
      }
      for (let i = 0; i < 46; i++) { // 港區石岸：碼頭兩側加密
        const a = rngC() * Math.PI * 2, r = 15 + rngC() * 11;
        const x = 308 + Math.cos(a) * r, z = -150 + Math.sin(a) * r * .72;
        const h = baseHeight(x, z);
        if (h > 2.2 || h < -1.6) continue;
        const s = .6 + rngC() * 1.5;
        rocks.push({ p: [x, Math.max(.1, h + .25), z], ry: rngC() * 6.28, s: [s, s * .55, s * .8],
          c: [0x8d968c, 0x9a8f78, 0x7d8578][Math.floor(rngC() * 3)] });
      }
      im(new THREE.DodecahedronGeometry(1, 0), paper(THREE, 0xffffff), rocks);
    }

    // ── 路面/巷道 ribbon 合併一幾何（盤山路＋等高線巷＋港區步道）──
    const P = [], idx = [], SP = [], SI = [];
    const ribbon = (pts, width) => {
      let prev = -1, sPrev = -1;
      const sw = width + 2.1; // 土色路肩：路面→塵土→草地三段過渡
      pts.forEach(([x, y, z], i) => {
        const [px, , pz] = pts[Math.max(0, i - 1)], [nx, , nz] = pts[Math.min(pts.length - 1, i + 1)];
        let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const base = P.length / 3;
        P.push(x - dz * width / 2, y, z + dx * width / 2, x + dz * width / 2, y, z - dx * width / 2);
        if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
        prev = base;
        const sBase = SP.length / 3;
        SP.push(x - dz * sw / 2, y - .038, z + dx * sw / 2, x + dz * sw / 2, y - .038, z - dx * sw / 2);
        if (sPrev >= 0) SI.push(sPrev, sPrev + 1, sBase, sPrev + 1, sBase + 1, sBase);
        sPrev = sBase;
      });
    };
    ribbon(CITY2_ROAD.map(([x, z, y]) => [x, y + .07, z]), 5.2);
    for (const lt of CITY2_LANE_TS) {
      const pts = [];
      for (let x = 202; x <= 330; x += 4) {
        const z = contourZ(x, lt);
        if (ellipseE(x, z) > .97 || city2RoadInfo(x, z).d < 3.4) { if (pts.length > 1) ribbon(pts, lt < 160 ? 4.4 : 2.7); pts.length = 0; continue; }
        pts.push([x, terraceLevel(lt) + .07, z]);
      }
      if (pts.length > 1) ribbon(pts, lt < 160 ? 4.4 : 2.7);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    const roads = new THREE.Mesh(rg, paper(THREE, 0xe2d4b4, { side: THREE.DoubleSide }));
    roads.receiveShadow = true; group.add(roads);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3));
    sg.setIndex(SI); sg.computeVertexNormals();
    const shoulders = new THREE.Mesh(sg, paper(THREE, 0xc7b088, { side: THREE.DoubleSide }));
    shoulders.receiveShadow = true; group.add(shoulders);

    // ── 擋土牆＋牆帽（沿擋土牆等高線，巷口/路口留缺口）──
    const walls = [], caps = [], footStones = [], footShrubs = [], lipTufts = [];
    const rngW = mulberry(20261222);
    const stoneTints = [0xa08a6c, 0x96805f, 0xa89474, 0x8f8a72];
    for (const bt of RISERS) {
      const lowerY = terraceLevel(bt - 3);
      for (let x = 200; x <= 330; x += 3.4) {
        const z = contourZ(x, bt);
        if (ellipseE(x, z) > .97 || city2RoadInfo(x, z).d < 5.2 || nearAlley(x, z, .6)) continue;
        const ry = -Math.atan(curveDeriv(x));
        // 高擋土牆：向下深嵌坡腳、向上托住上層切台（8m 階差）
        walls.push({ p: [x, lowerY + 2.1, z], ry, s: [3.6, 11.8, 1.3], c: pick(stoneTints) });
        caps.push({ p: [x, lowerY + CITY2_TERRACE_STEP + .18, z], ry, s: [3.6, .36, 1.6], c: 0xc4b294 });
        // 牆腳碎石＋灌木帶：擋土牆與台面草地之間不硬切（獨立 rng，不漂移既有排布）
        if (rngW() < .8) {
          const fx = x + (rngW() - .5) * 2.6, fs = .32 + rngW() * .62;
          footStones.push({ p: [fx, lowerY + .16, contourZ(fx, bt - 3.2 - rngW() * 1.1)],
            ry: rngW() * 6.28, s: [fs, fs * .55, fs * .8], c: stoneTints[Math.floor(rngW() * 4)] });
        }
        if (rngW() < .5) {
          const fx = x + (rngW() - .5) * 3, fs = .5 + rngW() * .65;
          footShrubs.push({ p: [fx, lowerY + .34 * fs, contourZ(fx, bt - 3.9 - rngW() * 1.4)],
            ry: rngW() * 6.28, s: [fs * 1.3, fs * .68, fs * 1.3],
            c: [0x74904e, 0x86a45c, 0x5d7f45][Math.floor(rngW() * 3)] });
        }
        if (rngW() < .55) { // 牆頂台唇草簇，軟化牆帽直線
          const fx = x + (rngW() - .5) * 3;
          lipTufts.push({ p: [fx, lowerY + CITY2_TERRACE_STEP + .28, contourZ(fx, bt + 1.9 + rngW())],
            ry: rngW() * 6.28, rz: (rngW() - .5) * .3, s: [.8 + rngW() * .7, .8 + rngW() * .7, .8 + rngW() * .7],
            c: [0x93b364, 0x86a45c, 0xa4bd72][Math.floor(rngW() * 3)] });
        }
      }
      // 巷口兩側牆垛
      for (const ax of [...ALLEY_X, 254]) {
        const z = contourZ(ax, bt);
        if (ellipseE(ax, z) > .97) continue;
        for (const s of [-1, 1]) walls.push({ p: [ax + s * 2.1, lowerY + 3.4, z], s: [.8, 10.4, 2.6], c: 0xa8977a });
      }
    }
    // 傳送門高台圍牆環
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = CITY2_PORTAL.x + Math.cos(a) * 7.8, z = CITY2_PORTAL.z + Math.sin(a) * 7.8;
      const gy = baseHeight(x, z), hh = Math.max(1, CITY2_PORTAL_Y - gy);
      walls.push({ p: [x, gy + hh / 2, z], ry: -a, s: [3.2, hh, 1], c: pick(stoneTints) });
    }
    // 盤山路下坡側擋土牆＋路緣石
    const edgeStones = [];
    for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
      const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
      const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 4);
      let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (let k = 0; k <= n; k++) {
        const t = k / Math.max(1, n), x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const s of [-1, 1]) {
          const ex = x - dz * s * 2.85, ez = z + dx * s * 2.85;
          edgeStones.push({ p: [ex, y + .16, ez], ry: Math.atan2(dx, dz), s: [.55, .34, 1.5], c: pick(stoneTints) });
          const gy = baseHeight(ex - dz * s * 1.2, ez + dx * s * 1.2);
          if (y - gy > 1.7) walls.push({ p: [ex - dz * s * .8, gy + (y - gy) / 2, ez + dx * s * .8], ry: Math.atan2(dx, dz), s: [1, y - gy + .4, 4.1], c: pick(stoneTints) });
        }
      }
    }
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), [...walls, ...caps, ...edgeStones]);
    im(new THREE.DodecahedronGeometry(1, 0), paper(THREE, 0xffffff), footStones);
    im(new THREE.IcosahedronGeometry(.85, 1), paper(THREE, 0xffffff), footShrubs);
    im(new THREE.ConeGeometry(.42, .85, 5), paper(THREE, 0xffffff), lipTufts, { shadow: false });
  });

  steps.push(() => {
    // ── 40 棟建築：白牆（#EBE7DF 上限，奶油色系微差）/三種屋頂/窗/門/遮陽棚 ──
    const wallTints = [0xebe7df, 0xf3ead8, 0xe9e2d2, 0xf0e6da, 0xf2ddd2, 0xdfe8ea];
    const shutterTints = [0x2456a6, 0x2456a6, 0x2e7d86, 0xe8dfc8];
    const walls = [], plinths = [], domes = [], hips = [], slabs = [], annexes = [];
    const windows = [], shutters = [], doors = [], awnings = [];
    for (const b of CITY2_BUILDINGS) {
      const tint = wallTints[Math.min(wallTints.length - 1, Math.floor(b.tint * wallTints.length))];
      walls.push({ p: [b.x, b.y + b.h / 2 - .25, b.z], ry: b.ry, s: [b.w, b.h, b.d], c: tint });
      plinths.push({ p: [b.x, b.y + .18, b.z], ry: b.ry, s: [b.w + .55, .75, b.d + .55], c: 0xb3a284 });
      // 基礎裙牆：石砌向下嵌進山坡，下坡側露出高牆、上坡側埋入切台
      plinths.push({ p: [b.x, b.y - 2.6, b.z], ry: b.ry, s: [b.w + .3, 5.6, b.d + .3], c: 0xa8977a });
      const topY = b.y + b.h - .25;
      if (b.roof === 'dome') {
        domes.push({ p: [b.x, topY, b.z], ry: b.ry, s: [b.w * 1.02, b.roofH * 2.3, b.d * 1.02] });
        slabs.push({ p: [b.x, topY + .05, b.z], ry: b.ry, s: [b.w + .3, .22, b.d + .3], c: 0xd9cdb2 });
      } else if (b.roof === 'hip') {
        hips.push({ p: [b.x, topY + b.roofH / 2, b.z], ry: b.ry + Math.PI / 4, s: [b.w * 1.12, b.roofH, b.d * 1.12], c: pick([0xc2704e, 0xb75d43, 0xcb7f57]) });
        slabs.push({ p: [b.x, topY + .02, b.z], ry: b.ry, s: [b.w + .45, .2, b.d + .45], c: 0xe8dfc8 });
      } else { // flat + pergola/annex
        slabs.push({ p: [b.x, topY + .16, b.z], ry: b.ry, s: [b.w + .5, .34, b.d + .5], c: pick([0xd8c39a, 0xc2704e, 0xd8c39a, 0xe2d4b4]) });
        if (b.annex) annexes.push({ p: local(b, -b.w * .22, b.h + .55, -b.d * .18), ry: b.ry, s: [2.3, 1.7, 2.1], c: tint });
      }
      if (b.annex && b.roof !== 'flat') // 煙囪/屋頂小間
        annexes.push({ p: local(b, b.w * .3, b.h + .35, -b.d * .25), ry: b.ry, s: [.62, 1.5, .62], c: 0xb3a284 });
      // 窗：正面 2-3 列 × 樓層，側面偶有
      const floors = b.h > 6.9 ? 3 : b.h > 5 ? 2 : 1;
      const cols = b.w > 8.2 ? 3 : 2;
      for (let f = 0; f < floors; f++) for (let ci = 0; ci < cols; ci++) {
        const ox = (ci - (cols - 1) / 2) * b.w * .3, oy = 1.9 + f * 2.15;
        if (oy > b.h - .9) continue;
        if (f === 0 && Math.abs(ox - b.doorSide * b.w) < 1.1) continue; // 門位讓窗
        windows.push({ p: local(b, ox, oy, b.d / 2 + .04), ry: b.ry, c: rng() < .82 ? 0x1d4e9e : 0x9fc4d8 });
        for (const s of [-1, 1])
          shutters.push({ p: local(b, ox + s * .56, oy, b.d / 2 + .03), ry: b.ry, c: shutterTints[b.shutter] });
      }
      if (rng() < .6) windows.push({ p: local(b, b.w / 2 + .04, 2.6, 0), ry: b.ry + Math.PI / 2, c: 0x1d4e9e });
      doors.push({ p: local(b, b.doorSide * b.w, 1.05, b.d / 2 + .04), ry: b.ry, c: pick([0x1d4e9e, 0x1d4e9e, 0x6e4a2f, 0x2e7d86]) });
      if (b.tier === 'harbour' || rng() < .3) // 門口遮陽棚
        awnings.push({ p: local(b, b.doorSide * b.w, 2.45, b.d / 2 + .75), ry: b.ry, rx: -.42, order: 'YXZ', s: [2.4, .09, 1.6], c: pick([0xc96f3b, 0x2e7d86, 0xd8c39a]) });
    }
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), [...walls, ...plinths, ...slabs, ...annexes, ...awnings]);
    im(new THREE.SphereGeometry(.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), paper(THREE, 0x2456a6), domes);
    im(new THREE.ConeGeometry(.72, 1, 4), paper(THREE, 0xffffff), hips);
    im(new THREE.PlaneGeometry(.74, 1.08),
      paper(THREE, 0xffffff), windows, { shadow: false });
    im(new THREE.PlaneGeometry(.34, 1.08), paper(THREE, 0xffffff), shutters, { shadow: false });
    im(new THREE.PlaneGeometry(1.05, 2.1), paper(THREE, 0xffffff), doors, { shadow: false });
  });

  steps.push(() => {
    // ── 階梯：天階＋放射階梯巷＋門口石台階，全部 1 call ──
    const stepItems = [];
    for (const r of CITY2_STAIRS) {
      const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(Math.abs(by - ay) / 0.2), Math.round(len / 0.95));
      const ry = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
        stepItems.push({ p: [x, city2StairInfo(x, z).y - .17, z], ry, s: [r.width, 1, len / n + .1], c: pick([0xd8cdb4, 0xcfc0a4, 0xe2d6bc]) });
      }
      // 天階/巷口平台
      stepItems.push({ p: [ax, ay - .17, az], ry, s: [r.width + 1.2, 1, 2.2], c: 0xd8cdb4 });
    }
    for (const b of CITY2_BUILDINGS) for (let k = 0; k < 2; k++)
      stepItems.push({ p: local(b, b.doorSide * b.w, -.16 - k * .18, b.d / 2 + .5 + k * .55), ry: b.ry, s: [2.2, 1, .62], c: 0xd8cdb4 });
    const stepIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .34, 1), paper(THREE, 0xffffff), stepItems.length);
    { const col = new THREE.Color();
      stepItems.forEach((it, i) => {
        dummy.position.set(...it.p); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(...it.s);
        dummy.updateMatrix(); stepIM.setMatrixAt(i, dummy.matrix); stepIM.setColorAt(i, col.set(it.c));
      });
      if (stepIM.instanceColor) stepIM.instanceColor.needsUpdate = true; }
    stepIM.castShadow = stepIM.receiveShadow = true;
    group.add(stepIM);
    // 天階兩側矮牆
    const cheeks = [];
    for (let z = -156; z >= -210; z -= 4.2) {
      const y = city2StairInfo(254, z)?.y ?? 11.5;
      for (const s of [-1, 1]) cheeks.push({ p: [254 + s * 2.05, y + .45, z], s: [.5, 1.15, 4.4], c: 0xb3a284 });
    }
    const boxItems = [...cheeks];

    // ── 市集小攤（港區步道沿弧）──
    const counters = [], canopies = [], stallCrates = [], stallPosts = [];
    CITY2_STALLS.forEach((t, i) => {
      const ry = -Math.atan(curveDeriv(t.x));
      counters.push({ p: [t.x, t.y + .55, t.z], ry, s: [2.6, 1.1, 1.8], c: 0x9a7a54 });
      canopies.push({ p: [t.x, t.y + 2.25, t.z], ry: ry + Math.PI / 4, s: [1, 1, 1], c: pick([0xc96f3b, 0x2e7d86, 0xd8c39a, 0xc94f7c]) });
      stallCrates.push({ p: [t.x + 1.8, t.y + .45, t.z + .6], ry: i * .7, s: [.9, .9, .9], c: 0xb08a5a });
      for (const sx of [-1.15, 1.15]) for (const sz of [-.8, .8])
        stallPosts.push({ p: [t.x + sx * Math.cos(ry) + sz * Math.sin(ry), t.y + 1.05, t.z - sx * Math.sin(ry) + sz * Math.cos(ry)] });
    });
    boxItems.push(...counters);
    im(new THREE.ConeGeometry(2.1, 1.05, 4), paper(THREE, 0xffffff), canopies);
    boxItems.push(...stallCrates);
    im(new THREE.CylinderGeometry(.06, .07, 2.1, 5), paper(THREE, 0x6e5638), stallPosts);

    // ── 瞭望塔（高遠地標）＋廣場 ──
    const stone = paper(THREE, 0xe8dfc8), cobalt = paper(THREE, 0x2456a6);
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.2, .5, 24), paper(THREE, 0xd9cdb2));
    plaza.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + .1, CITY2_LOOKOUT.z); plaza.receiveShadow = true; group.add(plaza);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.5, 13, 12), stone);
    tower.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + 6.5, CITY2_LOOKOUT.z); tower.castShadow = true; group.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.05, 1.1, 12), cobalt);
    band.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + 10.6, CITY2_LOOKOUT.z); group.add(band);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, .6, 12), stone);
    deck.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + 13.2, CITY2_LOOKOUT.z); group.add(deck);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.4, 12), cobalt);
    roof.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + 15.7, CITY2_LOOKOUT.z); roof.castShadow = true; group.add(roof);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.85, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.4 }));
    beacon.position.set(CITY2_LOOKOUT.x, CITY2_LOOKOUT.y + 13.9, CITY2_LOOKOUT.z); group.add(beacon);
    const slits = [0, 2.2, 4.4].map((a, i) => ({
      p: [CITY2_LOOKOUT.x + Math.sin(a) * 3.05, CITY2_LOOKOUT.y + 4 + i * 3, CITY2_LOOKOUT.z + Math.cos(a) * 3.05], ry: a, c: 0xffd98a }));
    im(new THREE.PlaneGeometry(.55, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb84d, emissiveIntensity: .7 }), slits, { shadow: false });

    // ── 風車（西側上台地剪影地標，與瞭望塔對望）──
    {
      const wx = 236, wz = -240, wy = 50; // 上城切台（瞭望塔之下）
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5, 1, 14), paper(THREE, 0xd9cdb2));
      plinth.position.set(wx, wy, wz); plinth.receiveShadow = true; group.add(plinth);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.1, 8.6, 12), paper(THREE, 0xf3ead8));
      body.position.set(wx, wy + 4.8, wz); body.castShadow = true; group.add(body);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.2, 12), paper(THREE, 0xc2704e));
      cap.position.set(wx, wy + 10.2, wz); cap.castShadow = true; group.add(cap);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 8), paper(THREE, 0xc2704e));
      hub.position.set(wx, wy + 9.3, wz + 2.5); group.add(hub);
      const blades = [];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + .5;
        blades.push({ p: [wx + Math.cos(a) * 3.1, wy + 9.3 + Math.sin(a) * 3.1, wz + 2.55], rz: a + Math.PI / 2, s: [.34, 6.4, .1], c: 0xf7f1de });
      }
      im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), blades);
      const wmDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.1), paper(THREE, 0x1d4e9e));
      wmDoor.position.set(wx, wy + 1.55, wz + 3.02); group.add(wmDoor);
    }

    // ── 港口：棧橋板/樁/繫船柱/貨箱/木桶/小船/吊桿 ──
    const pierA = -.5, pierC = [310, -148];
    const pierLocal = (lx, ly, lz) => [pierC[0] + lx * Math.cos(pierA) + lz * Math.sin(pierA), ly,
      pierC[1] - lx * Math.sin(pierA) + lz * Math.cos(pierA)];
    const planks = [], posts = [], bollards = [];
    for (let i = 0; i < 17; i++) {
      const lx = -16 + i * 2;
      planks.push({ p: pierLocal(lx, 3.55, 0), ry: pierA, s: [1.85, .32, 7], c: pick([0x9a7a54, 0xa8895e, 0x8f6f4a]) });
      if (i % 2 === 0) for (const s of [-1, 1]) {
        posts.push({ p: pierLocal(lx, 1.7, s * 3.3), s: [1, 1.35, 1] });
        bollards.push({ p: pierLocal(lx, 4.15, s * 3.1), s: [1, 1, 1] });
      }
    }
    boxItems.push(...planks);
    im(new THREE.CylinderGeometry(.22, .26, 3.4, 6), paper(THREE, 0x6e5638), posts);
    im(new THREE.CylinderGeometry(.24, .3, .85, 7), paper(THREE, 0x3a3f46), bollards);
    const crates = [], barrels = [];
    for (let i = 0; i < 18; i++)
      crates.push({ p: [292 + (i % 6) * 2.6, 4.3 + Math.floor(i / 6) * 1.42, -156 + (i % 2) * 2.2], ry: i * .37, s: [1.4, 1.4, 1.4], c: pick([0xb08a5a, 0xa37c4e, 0xbd9868]) });
    for (let i = 0; i < 10; i++)
      barrels.push({ p: [298 + (i % 5) * 1.7, 4.05, -151.5 + Math.floor(i / 5) * 1.8], s: [1, 1, 1], c: pick([0x8a6238, 0x7a5230]) });
    boxItems.push(...crates);
    // Lectio 核心功能招牌：旅店（藍牌＋雙燈籠）/市集（陶土牌）/勞務（木牌）
    const inn = LECTIO_INN;
    boxItems.push({ p: [inn.doorX, inn.y + 3.1, inn.doorZ], ry: inn.ry, s: [3.4, .85, .18], c: 0x2456a6 });
    boxItems.push({ p: [LECTIO_MARKET.x - 17, LECTIO_MARKET.y + 3.4, LECTIO_MARKET.z + 2], s: [4.2, .9, .18], c: 0xc2704e });
    boxItems.push({ p: [LECTIO_LABOUR.x, LECTIO_LABOUR.y + 2.6, LECTIO_LABOUR.z], s: [3, .8, .18], c: 0x8a6238 });
    for (const sgn of [-1, 1]) boxItems.push({ p: [inn.doorX + Math.cos(inn.ry) * sgn * 1.9, inn.y + 1.5, inn.doorZ - Math.sin(inn.ry) * sgn * 1.9], s: [.22, 3, .22], c: 0x6e5638 });
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), boxItems);
    im(new THREE.SphereGeometry(.34, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.3 }),
      [-1, 1].map((sgn) => ({ p: [inn.doorX + Math.cos(inn.ry) * sgn * 1.9, inn.y + 3.15, inn.doorZ - Math.sin(inn.ry) * sgn * 1.9] })), { shadow: false });
    im(new THREE.CylinderGeometry(.55, .62, 1.15, 9), paper(THREE, 0xffffff), barrels);
    const boats = [[330, -124, .9], [319, -116, 1.25], [340, -144, .45]];
    im(new THREE.CylinderGeometry(1.15, .55, 6.8, 7), paper(THREE, 0xffffff),
      boats.map(([x, z, ry], i) => ({ p: [x, .95, z], rx: Math.PI / 2, ry, order: 'YXZ', s: [1.2, 1, .8], c: pick([0x7a5230, 0x8a5a34, 0x9c3d34]) })));
    im(new THREE.CylinderGeometry(.07, .1, 5.2, 6), paper(THREE, 0x6e5638),
      boats.map(([x, z]) => ({ p: [x, 3.4, z] })));
    im(new THREE.PlaneGeometry(2.2, 3.1), paper(THREE, 0xf7f1de, { side: THREE.DoubleSide }),
      boats.map(([x, z, ry]) => ({ p: [x, 3.7, z], ry })), { shadow: false });
    const craneMat = paper(THREE, 0x6e5638);
    const cranePost = new THREE.Mesh(new THREE.BoxGeometry(.55, 7.5, .55), craneMat);
    cranePost.position.set(305, 7.2, -145); cranePost.castShadow = true; group.add(cranePost);
    const craneArm = new THREE.Mesh(new THREE.BoxGeometry(8.5, .45, .45), craneMat);
    craneArm.position.set(308.5, 10.6, -144); craneArm.rotation.y = -.35; craneArm.rotation.z = .16; group.add(craneArm);
    const hookCrate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), paper(THREE, 0xb08a5a));
    hookCrate.position.set(312, 7.8, -143); group.add(hookCrate);
  });

  steps.push(() => {
    // ── 之字路彎道標示＋護石：彎頂外側燈籠/路牌（不做平台），護石作擋土/護欄不擋路 ──
    const lampPosts = [], lampHeads = [], guardStones = [], signs = [], signPosts = [];
    CITY2_ROAD_BENDS.forEach(({ x, z, y }, i) => {
      const a = i * 2.4;
      const lx = x + Math.cos(a) * 4.4, lz = z + Math.sin(a) * 4.4;
      if (city2RoadInfo(lx, lz).d >= 3.1) { // 燈側路廊淨空；路牌在對側另驗（下），兩側互不連帶
      lampPosts.push({ p: [lx, secondCityHeightAt(lx, lz) + 1.25, lz] });
      lampHeads.push({ p: [lx, secondCityHeightAt(lx, lz) + 2.65, lz] }); }
      if (i % 3 === 1) { const sx = x - Math.cos(a) * 4.2, sz = z - Math.sin(a) * 4.2; if (city2RoadInfo(sx, sz).d >= 3.1) { const gy = secondCityHeightAt(sx, sz); signs.push({ p: [sx, gy + 1.7, sz], ry: a, s: [1.7, .5, .09], c: 0xf2e8d2 }); signPosts.push({ p: [sx, gy + .85, sz] }); } } // 對側路廊淨空（原只驗燈側）＋落點地面高（原用彎道 y）＋立柱（原懸空）
    });
    im(new THREE.CylinderGeometry(.08, .1, 2.5, 6), paper(THREE, 0x4a3b2c), lampPosts);
    im(new THREE.SphereGeometry(.32, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.4 }), lampHeads, { shadow: false });
    im(new THREE.CylinderGeometry(.06, .08, 1.7, 6), paper(THREE, 0x4a3b2c), signPosts); im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), signs);
    for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
      const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let d = 3; d < len; d += 3.4) {
        const t = d / len, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const sd of [-1, 1]) {
          const ex = x - dz / len * 3.3 * sd, ez = z + dx / len * 3.3 * sd;
          if (CITY2_BUILDINGS.some((b) => Math.hypot(ex - b.x, ez - b.z) < Math.hypot(b.w, b.d) / 2 + .8)) continue;
          guardStones.push({ p: [ex, Math.max(secondCityHeightAt(ex, ez), y - .4) + .24, ez],
            ry: rng() * 6.28, s: [.6 + rng() * .45, .55, .6 + rng() * .45], c: pick([0xa89474, 0x968a74, 0xb5a582]) });
        }
      }
    }
    im(new THREE.DodecahedronGeometry(.66, 0), paper(THREE, 0xffffff), guardStones);
  });
  steps.push(() => {
    // ── 植被 scatter：密度梯度（市集軸密、邊緣疏、留白）、抖動、避路避巷 ──
    const laneTs = CITY2_LANE_TS;
    const clearOf = (x, z, houseD) =>
      city2RoadInfo(x, z).d > 5.5 && !nearAlley(x, z, .8) &&
      !CITY2_BUILDINGS.some((b) => Math.hypot(x - b.x, z - b.z) < houseD) &&
      !CITY2_STALLS.some((s) => Math.hypot(x - s.x, z - s.z) < 4.5) &&
      Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) > 9 &&
      Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z) > 10 &&
      laneTs.every((lt) => Math.abs(contourT(x, z) - lt) > 2.4);
    const scatter = (count, houseD, minH = 1.4) => {
      const pts = [];
      for (let guard = 0; pts.length < count && guard++ < count * 30;) {
        const x = 192 + rng() * 142, z = -266 + rng() * 128, e = ellipseE(x, z);
        if (e > .96 || rng() < e * .5) continue; // 密度梯度：邊緣疏
        const h = secondCityHeightAt(x, z);
        if (h < minH || !clearOf(x, z, houseD)) continue;
        if (Math.abs(secondCityHeightAt(x, z + 3) - h) > 5.2) continue; // 不在海崖/陡沖溝上種樹
        pts.push([x, h, z]);
      }
      return pts;
    };
    const treePts = scatter(eco ? 64 : 128, 7.6);
    const trunks = [], canopies = [], discs = [];
    for (const b of CITY2_BUILDINGS)
      discs.push({ p: [b.x, b.y + .04, b.z], ry: b.ry, s: [b.w * .62, 1, b.d * .62] });
    for (const [x, h, z] of treePts) {
      const s = .75 + rng() * .85, tilt = (rng() - .5) * .14;
      trunks.push({ p: [x, h + .85 * s, z], ry: rng() * 6.28, rz: tilt, s: [s, s, s] });
      canopies.push({ p: [x, h + 2.6 * s, z], ry: rng() * 6.28, s: [s * 1.3, s * .92, s * 1.3], c: pick([0x6f8f4e, 0x7fa055, 0x5d7f45, 0x87a75a]) });
      canopies.push({ p: [x + (rng() - .5) * 1.6, h + 3.3 * s, z + (rng() - .5) * 1.6], ry: rng() * 6.28, s: [s * .85, s * .6, s * .85], c: pick([0x7fa055, 0x87a75a, 0x6f8f4e]) });
      discs.push({ p: [x, h + .04, z], s: [1.9 * s, 1, 1.9 * s] });
    }
    im(new THREE.CylinderGeometry(.16, .32, 1.8, 6), paper(THREE, 0x6e5638), trunks);
    im(new THREE.IcosahedronGeometry(1.4, 1), paper(THREE, 0xffffff), canopies);
    // 絲柏：盤山路邊＋天階兩側＋瞭望塔環（垂直節奏）
    const cypress = [];
    { // 沿曲線弧長每 ~21m 一棵（路心已密取樣，不能按段數）
      let acc = 0, side = 1;
      for (let i = 1; i < CITY2_ROAD.length; i++) {
        const [ax, az] = CITY2_ROAD[i - 1], [bx, bz] = CITY2_ROAD[i];
        acc += Math.hypot(bx - ax, bz - az);
        if (acc < 21) continue;
        acc = 0; side = -side;
        let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const x = bx - dz * side * 4.6, z = bz + dx * side * 4.6;
        if (ellipseE(x, z) > .98 || city2RoadInfo(x, z).d < 3.4) continue;
        cypress.push({ p: [x, secondCityHeightAt(x, z) + 2.3, z], ry: rng() * 6.28, s: [1, .85 + rng() * .5, 1] });
      }
    }
    for (const z of [-162, -178]) for (const s of [-1, 1])
      cypress.push({ p: [254 + s * 3.6, (city2StairInfo(254, z)?.y ?? 6) + 2.3, z], s: [1, 1.05, 1] });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + .4;
      cypress.push({ p: [CITY2_LOOKOUT.x + Math.cos(a) * 7.4, CITY2_LOOKOUT.y + 2.3, CITY2_LOOKOUT.z + Math.sin(a) * 7.4], s: [1, 1.1, 1] });
    }
    im(new THREE.ConeGeometry(.62, 4.8, 7), paper(THREE, 0x3f6142), cypress);
    // 灌木＋草叢＋九重葛（牆腳/屋前 accent，配給）
    const shrubs = scatter(eco ? 80 : 160, 6.2).map(([x, h, z]) => {
      const s = .55 + rng() * .8;
      return { p: [x, h + .42 * s, z], ry: rng() * 6.28, s: [s * 1.25, s * .7, s * 1.25], c: pick([0x74904e, 0x86a45c, 0x5d7f45]) };
    });
    im(new THREE.IcosahedronGeometry(.85, 1), paper(THREE, 0xffffff), shrubs);
    const grass = scatter(eco ? 110 : 230, 5.6).map(([x, h, z]) => {
      const s = .6 + rng() * .9;
      return { p: [x, h + .34 * s, z], ry: rng() * 6.28, rz: (rng() - .5) * .3, s: [s, s, s], c: pick([0x93b364, 0x86a45c, 0xa4bd72]) };
    });
    im(new THREE.ConeGeometry(.42, .85, 5), paper(THREE, 0xffffff), grass, { shadow: false });
    const boug = [];
    for (const b of CITY2_BUILDINGS) if (rng() < .62)
      boug.push({ p: local(b, (rng() < .5 ? -1 : 1) * b.w * .42, .85, b.d / 2 + .55), ry: rng() * 6.28, s: [1.15, .8, 1.15], c: pick([0xc94f7c, 0xd96a8a, 0xb83a5e]) });
    for (const bt of RISERS) for (let x = 214; x <= 322; x += 9 + rng() * 14) {
      const z = contourZ(x, bt - 2.6);
      if (ellipseE(x, z) > .96 || nearAlley(x, z, .4) || city2RoadInfo(x, z).d < 5) continue;
      boug.push({ p: [x, terraceLevel(bt - 3) + .8, z], ry: rng() * 6.28, s: [1.3, .95, 1.3], c: pick([0xc94f7c, 0xd96a8a]) });
    }
    im(new THREE.IcosahedronGeometry(.8, 1), paper(THREE, 0xffffff), boug);
    // 假陰影圓盤（接地，1 call；真陰影之外補接觸感）
    const discGeo = new THREE.CircleGeometry(1, 20); discGeo.rotateX(-Math.PI / 2);
    const discIM = im(discGeo, new THREE.MeshBasicMaterial({ color: 0x2f4f3e, transparent: true, opacity: .18, depthWrite: false }), discs, { shadow: false });
    if (discIM) discIM.receiveShadow = false;

    // ── 山體植被密度梯度＋草地色斑（獨立 rng，不漂移既有 scatter）──
    {
      const rngM = mulberry(20261223);
      const scrub = [], pines = [], patches = [];
      for (let guard = 0; guard < 5200 && (scrub.length < (eco ? 120 : 240) || pines.length < (eco ? 45 : 95)); guard++) {
        const x = 188 + rngM() * 150, z = -272 + rngM() * 138, e = ellipseE(x, z);
        if (e > .99) continue;
        const h = secondCityHeightAt(x, z), t = contourT(x, z);
        const dh = Math.abs(secondCityHeightAt(x, z + 3) - h);
        if (!clearOf(x, z, 7.4)) continue;
        // 灌叢：中低坡最密、高處退場（密度梯度），陡沖溝與平切台不種
        const scrubP = smoothstep(4, 12, h) * (1 - smoothstep(34, 50, h)) * smoothstep(.7, 1.8, dh) * (1 - smoothstep(4.6, 6.4, dh));
        if (scrub.length < (eco ? 120 : 240) && rngM() < scrubP * .85) {
          const sc = .55 + rngM() * .95;
          scrub.push({ p: [x, h + .36 * sc, z], ry: rngM() * 6.28, s: [sc * 1.35, sc * .66, sc * 1.35],
            c: [0x5d7f45, 0x6f8f4e, 0x74904e, 0x87a75a][Math.floor(rngM() * 4)] });
          continue;
        }
        // 松形錐：背山（t>238）與東西側翼，給山脊暗綠質感、與遠景脊線銜接
        const pineZone = smoothstep(236, 252, t) + smoothstep(56, 76, Math.abs(x - 255)) * .8;
        if (pines.length < (eco ? 45 : 95) && h > 15 && h < 54 && dh < 4.6 && rngM() < Math.min(1, pineZone) * (1 - smoothstep(44, 54, h)) * .8) {
          const sc = .8 + rngM() * .9;
          pines.push({ p: [x, h + 1.9 * sc, z], ry: rngM() * 6.28, rz: (rngM() - .5) * .1, s: [sc, sc * (1 + rngM() * .45), sc],
            c: [0x46684a, 0x3f6142, 0x527550][Math.floor(rngM() * 3)] });
        }
      }
      im(new THREE.IcosahedronGeometry(.9, 1), paper(THREE, 0xffffff), scrub);
      im(new THREE.ConeGeometry(1.05, 4.4, 7), paper(THREE, 0xffffff), pines);
      // 草地色斑圓盤：台面大尺度噪聲（頂點色之外的第二層），緩坡才貼
      for (let guard = 0; patches.length < (eco ? 130 : 260) && guard < 4200; guard++) {
        const x = 196 + rngM() * 138, z = -262 + rngM() * 124;
        if (ellipseE(x, z) > .95 || !clearOf(x, z, 6.4)) continue;
        const h = secondCityHeightAt(x, z);
        if (h < 2.2 || Math.abs(secondCityHeightAt(x, z + 3) - h) > 1.5) continue;
        const r = 2.1 + rngM() * 3.1;
        patches.push({ p: [x, h + .03, z], ry: rngM() * 6.28, s: [r, 1, r * (.62 + rngM() * .5)],
          c: [0x9db56e, 0xc2bd8a, 0x86a45c, 0xb5bd86][Math.floor(rngM() * 4)] });
      }
      const patchGeo = new THREE.CircleGeometry(1, 18); patchGeo.rotateX(-Math.PI / 2);
      const patchIM = im(patchGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: .09, depthWrite: false }), patches, { shadow: false });
      if (patchIM) { patchIM.receiveShadow = false; patchIM.renderOrder = 1; }
    }

    // ── 路燈：盤山路＋等高線巷＋港區步道 ──
    const lampPts = [];
    { // 沿曲線弧長每 ~17m 一盞，偏路側 3.2m（垂直路向）
      let acc = 0;
      for (let i = 1; i < CITY2_ROAD.length; i++) {
        const [ax, az, ay] = CITY2_ROAD[i - 1], [bx, bz, by] = CITY2_ROAD[i];
        const len = Math.hypot(bx - ax, bz - az);
        acc += len;
        if (acc < 17) continue;
        acc = 0;
        lampPts.push([bx - (bz - az) / len * 3.2, by, bz + (bx - ax) / len * 3.2]);
      }
    }
    for (const lt of [154.8, 186.8, 218.8])
      for (let x = 222; x <= 318; x += 27) {
        const z = contourZ(x, lt - 2.2);
        if (ellipseE(x, z) < .96 && !nearAlley(x, z, 0)) lampPts.push([x, terraceLevel(lt), z]);
      }
    im(new THREE.CylinderGeometry(.07, .1, 3.2, 6), paper(THREE, 0x3a3f46),
      lampPts.map(([x, y, z]) => ({ p: [x, y + 1.6, z] })));
    im(new THREE.SphereGeometry(.27, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.2 }),
      lampPts.map(([x, y, z]) => ({ p: [x, y + 3.35, z] })), { shadow: false });

    const portal = buildPortal(THREE, CITY2_PORTAL.x, CITY2_PORTAL_Y, CITY2_PORTAL.z, -0.5);
    group.add(portal);
    const portalPlaza = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, .3, 24), paper(THREE, 0xd3c3a2));
    portalPlaza.position.set(CITY2_PORTAL.x, CITY2_PORTAL_Y + .02, CITY2_PORTAL.z); portalPlaza.receiveShadow = true; group.add(portalPlaza);
    group.add(buildFerryBoat(THREE, CITY2_PORT.boat[0], 0.55, CITY2_PORT.boat[1], 0.7));
    group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
    portal.userData.ring.matrixAutoUpdate = true; portal.userData.disc.matrixAutoUpdate = true;
  });

  const stats = { meshes: 0, tris: 0, buildings: CITY2_BUILDINGS.length };
  let nextStep = 0;
  const runStep = () => {
    if (nextStep >= steps.length) return;
    steps[nextStep++]();
    let meshes = 0, tris = 0;
    group.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const g = o.geometry;
      tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    });
    stats.meshes = meshes; stats.tris = Math.round(tris);
  };
  const ensureBuilt = () => { while (nextStep < steps.length) runStep(); };
  if (scheduler) steps.forEach(() => scheduler(runStep));
  else ensureBuilt();
  return { group, stats, ensureBuilt, isBuilt: () => nextStep >= steps.length };
}
