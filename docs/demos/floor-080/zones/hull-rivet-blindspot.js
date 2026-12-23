import { box, flatAt } from "./collision-shapes.js?v=f1a";
// hull-rivet-blindspot。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "hull-rivet-blindspot",
  get subZoneId() { return ctx.runtime.zones.blindspot.subId; },
  priority: 10,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    const bl = z.blindspot;
    return Math.abs(mx - bl.x) <= bl.sx / 2 + 1.5 && Math.abs(my - bl.y) <= bl.sy / 2 + 1 && mz <= bl.topZ + 2;
  },
  info() { const z = ctx.runtime.zones.blindspot; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders(rt) {
    const b = rt.zones.blindspot, z = -b.y, half = b.sx / 2, halfDepth = b.sy / 2;
    const t = 0.8, side = half - 3;
    return [
      box("盲區北牆", b.x, z - halfDepth + t / 2, b.sx, t, b.floorZ, b.topZ),
      box("盲區西牆", b.x - half + t / 2, z, t, b.sy, b.floorZ, b.topZ),
      box("盲區東牆", b.x + half - t / 2, z, t, b.sy, b.floorZ, b.topZ),
      ...[-1, 1].map(sign => box("盲區南牆", b.x + sign * (3 + side / 2), z + halfDepth - t / 2, side, t, b.floorZ, b.topZ)),
    ];
  },
  walkable(rt) {
    return [{ mesh: "starvault_catwalk_and_blindspot", name: "盲區鋼室地板",
      includes: (a, b, c) => flatAt(a, b, c, rt.zones.blindspot.floorZ) }];
  },
};
