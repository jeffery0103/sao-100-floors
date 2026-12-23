import { circle } from "./collision-shapes.js?v=f1a";
// central-load-pillars。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "central-load-pillars",
  get subZoneId() { return ctx.runtime.zones.pillars.subId; },
  priority: 70,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    return Math.hypot(mx - z.pillars.x, my - z.pillars.y) <= z.pillars.r + 10;
  },
  info() { const z = ctx.runtime.zones.pillars; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders() {
    return Array.from({ length: 3 }, (_, i) => {
      const angle = Math.PI / 2 + i * Math.PI * 2 / 3;
      return circle("中央承重鋼柱", 38 * Math.cos(angle), -38 * Math.sin(angle), 16, -2, 260);
    });
  },
};
