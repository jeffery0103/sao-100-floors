// starvault-catwalk。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { box, flatAt } from "./collision-shapes.js?v=f1a";
import { ctx } from "../core/ctx.js?v=f1a";

export default {
  id: "starvault-catwalk",
  get subZoneId() { return ctx.runtime.zones.catwalk.subId; },
  priority: 20,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    const cw = z.catwalk;
    return Math.abs(mx) <= cw.w && my <= cw.yStart && my >= cw.yEnd - 5;
  },
  info() { const z = ctx.runtime.zones.catwalk; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},
  routes: {
    catwalk: [
      [0, 1030, 0.4],
      [0, 1042, 0.15],
      [1.9, 1070, 0.15],
      [1.9, 1100, 0.15],
      [0, 1150, 0.15],
      [1.95, 1195, 0.15],
      [1.95, 1218.9, 0.15],
      [0, 1219.3, 0.15],
      [-1.95, 1218.9, 0.15],
      [-1.95, 1195, 0.15],
      [-1.9, 1140, 0.15],
      [0, 1100, 0.15],
      [0, 1042, 0.15],
      [0, 1030, 0.4]
    ],
  },
  walkable(rt) {
    return [{ mesh: "starvault_catwalk_and_blindspot", name: "星穹懸橋橋面",
      includes: (a, b, c) => flatAt(a, b, c, rt.zones.catwalk.floorZ ?? 0.15) }];
  },
  // 舊的懸橋夾限改寫成三道看不見的擋邊：左右兩側把 x 拉回橋寬內，尾端把 z 拉回橋尾；
  // 範圍和舊的 if 條件一樣（z 在 1040.5 ～ 橋尾 + 1.5，離邊 0.8 m 內才拉；眼睛高度 ≥ 0）
  colliders(rt) {
    const cwHalf = (rt?.zones?.catwalk?.w || 6.0) * 0.5 - 0.42;
    const cwEndZ = -(rt?.zones?.catwalk?.yEnd || -1220) - 0.42;
    const z0 = 1040.5, z1 = cwEndZ + 1.5;
    const deckY = rt.zones.catwalk.floorZ;
    return [
      box("懸橋青銅名板柱", 0, cwEndZ - 1.58, 2.6, 0.8, deckY - 0.01, deckY + 2.2),
      { kind: "edgeGuard", ax: -cwHalf, az: z0, bx: -cwHalf, bz: z1, inx: 1, inz: 0, margin: 0.8, minEyeY: 0.0 },
      { kind: "edgeGuard", ax: cwHalf, az: z0, bx: cwHalf, bz: z1, inx: -1, inz: 0, margin: 0.8, minEyeY: 0.0 },
      { kind: "edgeGuard", ax: -cwHalf - 0.8, az: cwEndZ, bx: cwHalf + 0.8, bz: cwEndZ, inx: 0, inz: -1, margin: 1.5, minEyeY: 0.0 },
    ];
  },
};
