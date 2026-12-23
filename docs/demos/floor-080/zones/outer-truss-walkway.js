import { arcEdge, box, circle, flatAt } from "./collision-shapes.js?v=f1a";
// outer-truss-walkway。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "outer-truss-walkway",
  get subZoneId() { return ctx.runtime.zones.walkway.subId; },
  priority: 80,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    const r = Math.hypot(mx, my), ang = Math.atan2(my, mx);
    const halfAng = (z.walkway.arcLen / 2.0) / z.walkway.arcR + 0.02;
    return Math.abs(r - z.walkway.arcR) <= z.walkway.w && Math.abs(ang) <= halfAng;
  },
  info() { const z = ctx.runtime.zones.walkway; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},
  routes: {
    walkway: [
      [974.0894, -334.7386, 6],
      [981.7306, -311.6169, 6],
      [984.1377, -303.9293, 6],
      [988.823, -288.3211, 6],
      [995.3628, -264.8641, 6],
      [1001.3461, -241.259, 6],
      [1006.7698, -217.5191, 6],
      [1011.6307, -193.6576, 6],
      [1015.9262, -169.6879, 6],
      [1019.6538, -145.6233, 6],
      [1022.8114, -121.4773, 6],
      [1025.3974, -97.2634, 6],
      [1026.3126, -87.0769, 6],
      [1031.9, -80, 6],
      [1027.4102, -72.9952, 6],
      [1028.8487, -48.6861, 6],
      [1029.7121, -24.3499, 6],
      [1030.0, 0.0, 6],
      [1029.7121, 24.3499, 6],
      [1028.8487, 48.6861, 6],
      [1027.4102, 72.9952, 6],
      [1025.3974, 97.2634, 6],
      [1022.8114, 121.4773, 6],
      [1021.5739, 131.4789, 6],
      [1019.6538, 145.6233, 6],
      [1015.9262, 169.6879, 6],
      [1011.6307, 193.6576, 6],
      [1006.7698, 217.5191, 6],
      [1001.3461, 241.259, 6],
      [995.3628, 264.8641, 6],
      [988.823, 288.3211, 6],
      [981.7306, 311.6169, 6],
      [974.0894, 334.7386, 6]
    ],
  },

  colliders(rt) {
    const w = rt.zones.walkway, half = w.w / 2, angle = w.arcLen / (2 * w.arcR);
    const innerRadius = w.arcR - half + 0.35;
    const runway = [
      ...arcEdge("棧道外緣", 0, 0, w.arcR + half - 0.5, -angle, angle, 48, 1, () => w.floorZ),
    ];
    // 區間聯絡路與裝卸坪坡道接上內緣的地方留出口。
    const openings = [[-5 / innerRadius, 5 / innerRadius]];
    for (const route of rt.routes ?? []) {
      if (route.to !== "outer-truss-walkway" || route.waypoints.length < 2) continue;
      const [x0, y0] = route.waypoints.at(-2);
      const [x1, y1] = route.waypoints.at(-1);
      const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy);
      if (Math.hypot(x0, y0) >= innerRadius || Math.hypot(x1, y1) <= innerRadius || length === 0) continue;
      let from = 0, to = 1;
      for (let i = 0; i < 20; i++) {
        const t = (from + to) / 2;
        if (Math.hypot(x0 + dx * t, y0 + dy * t) > innerRadius) to = t;
        else from = t;
      }
      const x = x0 + dx * to, y = y0 + dy * to, a = Math.atan2(y, x);
      const cos = Math.abs((x * dx + y * dy) / (innerRadius * length));
      const width = (route.width_m / 2 + 0.6) / (innerRadius * Math.max(cos, 0.2));
      openings.push([a - width, a + width]);
    }
    let start = -angle;
    for (const [gapStart, gapEnd] of [...openings.sort((a,b) => a[0]-b[0]), [angle, angle]]) {
      const end = Math.min(angle, gapStart);
      if (end > start) runway.push(...arcEdge("棧道內緣", 0, 0, innerRadius, start, end,
        Math.max(1, Math.ceil((end - start) * 24 / angle)), -1, () => w.floorZ));
      start = Math.max(start, gapEnd);
    }
    for (const s of w.braziers ?? []) {
      const a = Math.atan2(s.y, s.x), y = s.z, c = Math.cos(a), n = Math.sin(a);
      runway.push(circle("棧道暖爐", s.x, -s.y, 2.55, y - 0.35, y + 3.8));
      runway.push(box("棧道暖爐棚外牆", s.x + 3.7 * c, -s.y - 3.7 * n, 0.6, 10, y - 0.35, y + 4.5, -a));
      runway.push(box("棧道暖爐棚北牆", s.x - 4.7 * n, -s.y - 4.7 * c, 8, 0.6, y - 0.35, y + 4.5, -a));
    }
    return runway;
  },
  walkable(rt) {
    const y = rt.zones.walkway.floorZ;
    return [{ mesh: "outer_truss_walkway", name: "外殼桁架棧道地板", includes: (a, b, c) => flatAt(a, b, c, y) }];
  },
};
