// 第 46 層｜高處走道：平台東西兩側石階 → 殿側平廊／轉角 → 爬山廊 → 臨池雙亭。玩家走上來之後，由這裡決定能站哪裡、地面多高。
// 座標用 u = |x|（東西對稱）；各區塊已內縮玩家半徑，相鄰區塊互相重疊，走到接縫不會卡住。
import { HALL, PAV, GALLERY as Q } from './config.js';

const LANE = [Q.stairZ - Q.stairHalf + 0.4, Q.stairZ + Q.stairHalf - 0.4];
const FOOT = Q.x - Q.half - Q.stairRun, FLOOR = 0.35, PAV_HALF = 2.1, COL = 2.0;   // FOOT = 石階最外緣；FLOOR = 亭內地坪比亭台高
const ENTER = FOOT - 0.5;                                                          // 站在階前這條線以外算平地

export function createUpper({ westRepaired }) {
  const sides = [1, -1].map((s) => {
    const pav = s > 0 ? PAV.east : PAV.west, whole = s > 0 || westRepaired, pu = Math.abs(pav.x), y0 = HALL.podiumH;
    const zones = [
      { u0: ENTER, u1: Q.x - 0.7, z0: LANE[0], z1: LANE[1], y: (u) => y0 * Math.min(1, Math.max(0, (u - FOOT) / Q.stairRun)) },
      { u0: HALL.halfW + 0.5, u1: Q.x + 0.7, z0: Q.zLeg - 0.7, z1: Q.zLeg + 0.7, y: () => y0 },
      { u0: Q.x - 0.9, u1: Q.x + 0.7, z0: Q.zLeg - 0.7, z1: Q.zRise + 0.1, y: () => y0 },
    ];
    if (whole) zones.push(
      { u0: Q.x - 0.7, u1: Q.x + 0.7, z0: Q.zRise - 0.1, z1: Q.zTop, y: (u, z) => y0 + (pav.h - y0) * Math.min(1, Math.max(0, (z - Q.zRise) / (Q.zTop - Q.zRise))) },
      { u0: Q.x - 0.7, u1: pu + 0.9, z0: Q.zTop - 0.1, z1: pav.z - PAV_HALF + 0.1, y: () => pav.h },
      { u0: pu - PAV_HALF, u1: pu + PAV_HALF, z0: pav.z - PAV_HALF, z1: pav.z + PAV_HALF, y: () => pav.h + FLOOR, pav: pav.id });
    const cols = whole ? [-1, 1].flatMap((a) => [-1, 1].map((b) => [pu + a * COL, pav.z + b * COL])) : [];
    cols.push([Q.x - Q.colHalf, (Q.zLeg - Q.colHalf + Q.zRise) / 2], [Q.x - Q.colHalf, Q.zRise]);
    return { s, zones, cols };
  });
  const side = (x) => sides[x >= 0 ? 0 : 1];
  const zoneAt = (x, z) => { const u = Math.abs(x); let hit = null; for (const a of side(x).zones) if (u >= a.u0 && u <= a.u1 && z >= a.z0 && z <= a.z1) hit = a; return hit; };   // 重疊處取較後面（較高）的區塊
  const free = (x, z) => !!zoneAt(x, z) && !side(x).cols.some(([u, cz]) => Math.hypot(Math.abs(x) - u, z - cz) < 0.42);
  return {
    enters: (from, p) => Math.abs(from.x) <= ENTER + 0.05 && Math.abs(p.x) > ENTER && p.z > LANE[0] && p.z < LANE[1] && Math.abs(p.x) < Q.x,
    // 從 from 走到 p：分小步走，撞到邊就沿邊滑；回傳 false 表示已走回平地
    move(from, p) {
      const dx = p.x - from.x, dz = p.z - from.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12)); let x = from.x, z = from.z;
      for (let i = 0; i < n; i++) {
        const nx = x + dx / n, nz = z + dz / n;
        if (Math.abs(nx) < ENTER && zoneAt(x, z) === side(x).zones[0]) { p.x = nx; p.z = z; return false; }
        if (free(nx, nz)) { x = nx; z = nz; } else if (free(nx, z)) x = nx; else if (free(x, nz)) z = nz;
      }
      p.x = x; p.z = z; return true;
    },
    heightAt(x, z) { const a = zoneAt(x, z); return a ? a.y(Math.abs(x), z) : 0; },
    pavAt(x, z) { const a = zoneAt(x, z); return (a && a.pav) || null; },
    westEnd: (x, z) => !westRepaired && x < 0 && z > Q.zRise - 0.6,          // 走到西廊塌掉的地方
  };
}
