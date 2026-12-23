import { circle } from "./collision-shapes.js?v=f1a";
// f079-service-shaft。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "f079-service-shaft",
  get subZoneId() { return ctx.runtime.zones.shaft.subId; },
  priority: 60,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    return Math.hypot(mx - z.shaft.x, my - z.shaft.y) <= z.shaft.r + 5;
  },
  info() { const z = ctx.runtime.zones.shaft; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders(rt) {
    const shaft = rt.zones.shaft;
    return [circle("維修通風井", shaft.x, -shaft.y, shaft.r, 0, shaft.topZ ?? 3.2)];
  },
};
