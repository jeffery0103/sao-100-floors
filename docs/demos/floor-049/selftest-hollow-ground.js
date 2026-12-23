// ?selftest=1 : the ground of Whitelamp Hollow (scenes/hollow-ground.js groundPlan, wetAt). Pure: no THREE, no DOM, so this checks where the paths, discs and stones are,
// not how they look (that is checked in the browser). Called from selftest.js with its `ok`.
import {FALLBACK} from './world-data.js';
import * as T from './render/terrain.js';
import {hollowLots} from './scenes/hollow-layout.js';
import {groundPlan, wetAt, RING_D} from './scenes/hollow-ground.js';

export default function hollowGroundTests(ok){
  const S = FALLBACK, pil = T.pillarSites(S), HL = hollowLots(pil), P = groundPlan(HL, pil), H = HL.houses;
  const pts = P.paths.flatMap(p => p.pts.map((q, k) => ({x: q[0], z: q[1], w: p.w[k]}))), inRect = (x, z, b, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), nearPath = (x, z, m = 0) => pts.some(q => Math.hypot(q.x - x, q.z - z) < q.w / 2 + m);
  ok("[白燈窪地面] 同一份設定算兩次結果一樣", JSON.stringify(P) === JSON.stringify(groundPlan(HL, pil)));
  ok("[白燈窪地面] 每戶門口各一圈白光，共六十圈，直徑兩步（1.5 m）", P.rings.length === 60 && P.rings.length === H.length && P.rings.every(r => r.d === 1.5) && RING_D === 1.5);
  ok("[白燈窪地面] 六十圈是分開的：任兩圈的圈緣至少隔 1 m，不連成一片", P.rings.every((a, i) => P.rings.every((b, j) => i === j || d2(a, b) - RING_D >= 1)));
  ok("[白燈窪地面] 每圈白光落在自家門邊 2 m 內，且不壓進任何屋身", P.rings.every((r, i) => d2(r, P.doors[i]) < 2 && H.every(h => !inRect(r.x, r.z, h, RING_D / 2 - 0.05))));
  ok("[白燈窪地面] 每戶門口都有一條小徑起在門前（一戶一條）", P.doors.every(d => P.paths.filter(p => !p.first).some(p => Math.hypot(p.pts[0][0] - d.x, p.pts[0][1] - d.z) < 1.2)) && P.paths.length === 61);
  const first = P.paths.find(p => p.first), end = a => a.pts[a.pts.length - 1];
  ok("[白燈窪地面] 小徑只連三處：主徑從村口通到旅店門，其餘每條都止於前面已踩出的路", first && Math.hypot(first.pts[0][0] - P.gate.x, first.pts[0][1] - P.gate.z) < 1.2 && Math.hypot(end(first)[0] - P.inn.x, end(first)[1] - P.inn.z) < 1.2
    && P.paths.every((p, i) => p.first || P.paths.slice(0, i).some(o => o.pts.some(q => Math.hypot(q[0] - end(p)[0], q[1] - end(p)[1]) < 1.2))));
  ok("[白燈窪地面] 小徑不穿屋：旅店、貨棧、六十戶的牆內沒有任何一點（含 0.2 m 邊）", pts.every(q => H.every(h => !inRect(q.x, q.z, h, 0.2)) && !inRect(q.x, q.z, HL.inn, 0.2) && !inRect(q.x, q.z, HL.depot, 0.2)));
  ok("[白燈窪地面] 小徑不踩進巨柱柱腳", pts.every(q => pil.every(p => Math.hypot(q.x - p.x, q.z - p.z) > p.radius)));
  const len = a => a.pts.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - a.pts[k][0], q[1] - a.pts[k][1]), 0), line = a => Math.hypot(end(a)[0] - a.pts[0][0], end(a)[1] - a.pts[0][1]);
  ok("[白燈窪地面] 是走出來的不是畫出來的：主徑比直線長、寬窄不匀（最寬至少是最窄的 1.3 倍）", len(first) > line(first) * 1.02 && Math.max(...first.w) >= Math.min(...first.w) * 1.3);
  ok("[白燈窪地面] 多戶合走的段更寬：合走處最寬 > 單戶獨走的支徑平均寬", Math.max(...P.paths.flatMap(p => p.w)) > P.paths.filter(p => !p.first).reduce((s, p) => s + p.w[0], 0) / 60 * 1.5);
  ok("[白燈窪地面] 小徑之外是碎石：有數百顆，全在小徑、屋身、光圈、柱腳之外", P.rocks.length >= 200 && P.rocks.every(r => !nearPath(r.x, r.z) && H.every(h => !inRect(r.x, r.z, h)) && P.rings.every(g => Math.hypot(r.x - g.x, r.z - g.z) > RING_D) && pil.every(p => Math.hypot(r.x - p.x, r.z - p.z) > p.radius)));
  const wet = m => wetAt(S, m), mins = Array.from({length: 180 * 4}, (_, k) => k / 4);
  ok("[白燈窪地面] 乾濕：全夜濕得最透，正照末段曬乾，長昏（後）還沒乾透", wet(170) >= Math.max(...mins.map(wet)) - 1e-9 && wet(170) > 0.95 && wet(88) < 0.3 && wet(110) > 0.4 && wet(110) < wet(170));
  ok("[白燈窪地面] 乾濕是連續的，不閃：每分鐘變化不超過 0.1", mins.every((m, k) => k === 0 || Math.abs(wet(m) - wet(mins[k - 1])) < 0.1 / 4 * 1.0 + 1e-9) && Math.abs(wet(0) - wet(179.99)) < 0.05);
}
