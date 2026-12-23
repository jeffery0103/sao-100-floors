// Collision checks for the free walker: pillar foot plates and the pass tower's body. Called from selftest.js as solidTests(ok, S).
import * as T from './render/terrain.js';
import * as W from './walk3d.js';

export function solidTests(ok, S){
  const end = T.walkEnd(S), face = T.towerSite(S).face, pillars = T.pillarSites(S), rz = T.roadZ;
  ok("[實體] 巨柱腳板：半徑 + PILLAR_FOOT 內被擋、外 0.1 m 能走（blocked 本身仍只認柱身半徑）", pillars.every(p =>
    T.walkBlocked(p.x + p.radius + T.PILLAR_FOOT - 0.1, p.z, S) && !T.walkBlocked(p.x + p.radius + T.PILLAR_FOOT + 0.1, p.z, S) && !T.blocked(p.x + p.radius + 0.1, p.z, S)));
  let worst = 1e9;
  for (const p of pillars) for (const a of [0, 1.1, 2.2, 3.3, 4.4, 5.5]){   // from 60 m out, straight at the pillar from six sides
    const q = {x: p.x + 60 * Math.cos(a), z: p.z + 60 * Math.sin(a)};
    if (T.walkBlocked(q.x, q.z, S)) continue;
    for (let i = 0; i < 400; i++) W.moveBy(T, S, q, -0.5 * Math.cos(a), -0.5 * Math.sin(a), end);
    worst = Math.min(worst, Math.hypot(q.x - p.x, q.z - p.z));
  }
  ok("[實體] 從六個方向正面衝向巨柱，都停在腳板之外（≥ 半徑 + PILLAR_FOOT）", worst >= pillars[0].radius + T.PILLAR_FOOT - 1e-6);
  const t = {x: end - 100, z: rz(end - 100)};
  for (let i = 0; i < 400; i++) W.moveBy(T, S, t, 1, 0, end);
  ok("[實體] 沿路走到底：停在 walkEnd，離塔正面 TOWER_STOP，沒進塔身", Math.abs(t.x - end) < 1e-6 && t.x < face - 11);
  ok("[實體] walkEnd 之外（塔身）一律擋住", T.walkBlocked(face + 1, rz(face), S) && T.walkBlocked(end + 0.5, rz(end), S) && !T.walkBlocked(end, rz(end), S));
  const L = T.valleyLength(S);
  ok("[實體] 路沒堵死：路心每 5 m 一格，0 到 walkEnd 全部能站", (() => { for (let x = 0; x <= end; x += 5) if (T.walkBlocked(x, rz(x), S)) return false; return true; })());
  ok("[實體] 避讓台（3 處）的路心與南緣都能站", T.laybySites(S).every(l => !T.walkBlocked(l.x, rz(l.x), S) && !T.walkBlocked(l.x, rz(l.x) + 9, S)));
  ok("[實體] 走路碰撞（walkBlocked）比 blocked 嚴但只多出腳板環與塔身，其餘格點相同", (() => {
    for (let x = 0; x <= L; x += 37) for (let z = -40; z <= 300; z += 29){
      const near = pillars.some(p => Math.hypot(x - p.x, z - p.z) < p.radius + T.PILLAR_FOOT + 1e-6);
      if (!near && T.walkBlocked(x, z, S) !== T.blocked(x, z, S)) return false;
    }
    return true;
  })());
}
