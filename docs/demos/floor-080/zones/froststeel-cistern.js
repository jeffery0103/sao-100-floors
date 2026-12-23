import { box, flatAt } from "./collision-shapes.js?v=f1a";
// froststeel-cistern。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "froststeel-cistern",
  get subZoneId() { return ctx.runtime.zones.cistern.subId; },
  priority: 50,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    return Math.abs(mx - z.cistern.x) <= z.cistern.sx / 2 && Math.abs(my - z.cistern.y) <= z.cistern.sy / 2;
  },
  info() { const z = ctx.runtime.zones.cistern; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders(rt) {
    const c = rt.zones.cistern, z = -c.y, west = c.x - c.sx / 2, east = c.x + c.sx / 2, half = c.sy / 2;
    const top = c.topZ ?? 3.4;
    const list = [box("蓄水堰西牆", west, z, 8, c.sy, 0, top)];
    for (const sign of [-1, 1]) {
      const stops = sign > 0 ? [-545, -340] : [-550];
      let x = west;
      for (const door of [...stops, east + 5]) {
        const end = door - 5;
        list.push(box("蓄水堰橫牆", (x + end) / 2, z + sign * half, end - x, 8, 0, top));
        x = door + 5;
      }
      list.push(box("蓄水堰東牆", east, z + sign * (half + 6) / 2, 8, half - 6, 0, top));
    }
    // 外冰臺的 0.6 m 立面只擋住低處；填平板與東側坡道接入口留空。
    const rx = c.sx / 2 - 8, rz = c.sy / 2 - 8, riserTop = c.floorZ - 0.35;
    list.push(box("蓄水堰外冰臺立面", c.x - rx, z, 0.4, 2 * rz, 0, riserTop));
    for (const [lo, hi] of [[-rz, -6], [6, rz]]) {
      list.push(box("蓄水堰外冰臺立面", c.x + rx, z + (lo + hi) / 2, 0.4, hi - lo, 0, riserTop));
    }
    for (const [side, doors] of [[1, [-545, -340]], [-1, [-550]]]) {
      let from = c.x - rx;
      for (const end of [...doors.map(x => x - 5), c.x + rx]) {
        list.push(box("蓄水堰外冰臺立面", (from + end) / 2, z + side * rz, end - from, 0.4, 0, riserTop));
        from = end + 10;
      }
    }
    // 冰臺的垂直面比玩家台階高；低於臺面時擋住側面。
    for (const [mult, level] of [[0.65, 1], [0.32, 2]]) {
      const iceTop = c.floorZ + level;
      list.push(box("蓄水堰冰臺立面", c.x, z, c.sx * mult, c.sy * mult, 0, iceTop - 0.35));
    }
    return list;
  },
  walkable(rt) {
    const y = rt.zones.cistern.floorZ;
    return [{ mesh: "froststeel_cistern", name: "霜鋼蓄水堰冰面", includes: (a, b, c) => flatAt(a, b, c, y, y + 1, y + 2) }];
  },
};
