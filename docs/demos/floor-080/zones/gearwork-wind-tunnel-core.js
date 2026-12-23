import { arcWall, circle, edge, flatAt } from "./collision-shapes.js?v=f1a";
// gearwork-wind-tunnel-core。contains() 的條件是原本 detectSubZone 裡這一區的分支，逐字搬過來。
import { ctx } from "../core/ctx.js?v=f1a";

// 破雲外甲板炭盆（A06，甲板地板 y = 68.0 m，置於鏡頭中央 (-670)）；lighting.js 的 buildEmberPoolSources 依原順序串接
export const EMBERS_DECK = [
  { x: -12.0, y: 69.5, z: -670.0, w: 240.0 },
  { x: 12.0, y: 69.5, z: -670.0, w: 240.0 },
];

function spiralSections(g) {
  const ramp = g.spiral ?? { width_m: 6, start_z: 0, end_z: 68, turns: 0.75 };
  const halfWidth = ramp.width_m / 2, radius = g.r + halfWidth + 0.5;
  const sections = Array.from({ length: 73 }, (_, i) => {
    const t = i / 72, angle = -Math.PI / 2 + t * ramp.turns * Math.PI * 2;
    const y = ramp.start_z + t * (ramp.end_z - ramp.start_z);
    const nx = Math.cos(angle), nz = -Math.sin(angle);
    const x = g.x + radius * nx, z = -g.y + radius * nz;
    return { x, y, z, inner: [x - halfWidth * nx, y, z - halfWidth * nz], outer: [x + halfWidth * nx, y, z + halfWidth * nz] };
  });
  return { halfWidth, radius, sections };
}

function spiralSurface(g) {
  const { sections } = spiralSections(g);
  const positions = [];
  // 相鄰坡段共用同一條橫邊。這是不繪製的可走面，不修改灰盒。
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    positions.push(...a.inner, ...a.outer, ...b.outer, ...a.inner, ...b.outer, ...b.inner);
  }
  return { name: "風道螺旋坡道", continuous: true, positions };
}

export default {
  id: "gearwork-wind-tunnel-core",
  get subZoneId() { return ctx.runtime.zones.gearwork.subId; },
  priority: 40,
  contains(mx, my, mz) {
    const z = ctx.runtime.zones;
    return Math.hypot(mx - z.gearwork.x, my - z.gearwork.y) <= z.gearwork.r + 20;
  },
  info() { const z = ctx.runtime.zones.gearwork; return { id: z.subId, label: `${z.subId}（${z.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},
  routes: {
    ramp: [
      [0, -500, 0],
      [0.0, -516.5, 0.0],
      [10.69341, -516.85007, 0.94444],
      [21.34103, -517.89877, 1.88889],
      [31.89727, -519.64161, 2.83333],
      [42.31691, -522.07113, 3.77778],
      [52.55535, -525.17692, 4.72222],
      [62.56874, -528.9457, 5.66667],
      [72.3142, -533.36131, 6.61111],
      [81.75, -538.40485, 7.55556],
      [90.83573, -544.05472, 8.5],
      [99.53249, -550.28673, 9.44444],
      [107.80304, -557.07419, 10.38889],
      [115.61196, -564.38804, 11.33333],
      [122.92581, -572.19696, 12.27778],
      [129.71327, -580.46751, 13.22222],
      [135.94528, -589.16427, 14.16667],
      [141.59515, -598.25, 15.11111],
      [146.63869, -607.6858, 16.05556],
      [151.0543, -617.43126, 17.0],
      [154.82308, -627.44465, 17.94444],
      [157.92887, -637.68309, 18.88889],
      [160.35839, -648.10273, 19.83333],
      [162.10123, -658.65897, 20.77778],
      [163.14993, -669.30659, 21.72222],
      [163.5, -680.0, 22.66667],
      [163.14993, -690.69341, 23.61111],
      [162.10123, -701.34103, 24.55556],
      [160.35839, -711.89727, 25.5],
      [157.92887, -722.31691, 26.44444],
      [154.82308, -732.55535, 27.38889],
      [151.0543, -742.56874, 28.33333],
      [146.63869, -752.3142, 29.27778],
      [141.59515, -761.75, 30.22222],
      [135.94528, -770.83573, 31.16667],
      [129.71327, -779.53249, 32.11111],
      [122.92581, -787.80304, 33.05556],
      [115.61196, -795.61196, 34.0],
      [107.80304, -802.92581, 34.94444],
      [99.53249, -809.71327, 35.88889],
      [90.83573, -815.94528, 36.83333],
      [81.75, -821.59515, 37.77778],
      [72.3142, -826.63869, 38.72222],
      [62.56874, -831.0543, 39.66667],
      [52.55535, -834.82308, 40.61111],
      [42.31691, -837.92887, 41.55556],
      [31.89727, -840.35839, 42.5],
      [21.34103, -842.10123, 43.44444],
      [10.69341, -843.14993, 44.38889],
      [0.0, -843.5, 45.33333],
      [-10.69341, -843.14993, 46.27778],
      [-21.34103, -842.10123, 47.22222],
      [-31.89727, -840.35839, 48.16667],
      [-42.31691, -837.92887, 49.11111],
      [-52.55535, -834.82308, 50.05556],
      [-62.56874, -831.0543, 51.0],
      [-72.3142, -826.63869, 51.94444],
      [-81.75, -821.59515, 52.88889],
      [-90.83573, -815.94528, 53.83333],
      [-99.53249, -809.71327, 54.77778],
      [-107.80304, -802.92581, 55.72222],
      [-115.61196, -795.61196, 56.66667],
      [-122.92581, -787.80304, 57.61111],
      [-129.71327, -779.53249, 58.55556],
      [-135.94528, -770.83573, 59.5],
      [-141.59515, -761.75, 60.44444],
      [-146.63869, -752.3142, 61.38889],
      [-151.0543, -742.56874, 62.33333],
      [-154.82308, -732.55535, 63.27778],
      [-157.92887, -722.31691, 64.22222],
      [-160.35839, -711.89727, 65.16667],
      [-162.10123, -701.34103, 66.11111],
      [-163.14993, -690.69341, 67.05556],
      [-163.5, -680.0, 68.0],
      [-100, -680, 68],
      [-60, -680, 68],
      [-45, -680, 68],
      [-30, -680, 68]
    ],
    deck: [
      [-36.0, -680.0, 68],
      [-35.3083, -687.0233, 68],
      [-33.2597, -693.7766, 68],
      [-29.9329, -700.0005, 68],
      [-25.4558, -705.4558, 68],
      [-20.0005, -709.9329, 68],
      [-13.7766, -713.2597, 68],
      [-7.0233, -715.3083, 68],
      [0.0, -716.0, 68],
      [7.0233, -715.3083, 68],
      [13.7766, -713.2597, 68],
      [20.0005, -709.9329, 68],
      [25.4558, -705.4558, 68],
      [29.9329, -700.0005, 68],
      [33.2597, -693.7766, 68],
      [35.3083, -687.0233, 68],
      [36.0, -680.0, 68],
      [35.3083, -672.9767, 68],
      [33.2597, -666.2234, 68],
      [29.9329, -659.9995, 68],
      [25.4558, -654.5442, 68],
      [20.0005, -650.0671, 68],
      [13.7766, -646.7403, 68],
      [7.0233, -644.6917, 68],
      [0.0, -644.0, 68],
      [-7.0233, -644.6917, 68],
      [-13.7766, -646.7403, 68],
      [-20.0005, -650.0671, 68],
      [-25.4558, -654.5442, 68],
      [-29.9329, -659.9995, 68],
      [-33.2597, -666.2234, 68],
      [-35.3083, -672.9767, 68],
      [-36.0, -680.0, 68],
      [-25, -705, 68],
      [0, -716, 68],
      [0, -726, 68],
      [0, -730.5, 68]
    ],
  },

  colliders(rt) {
    const g = rt.zones.gearwork, z = -g.y;
    const door = -94.5 * Math.PI / 180, half = 7 / g.r;
    const list = arcWall("齒輪風道圓筒", g.x, z, g.r - 6, door + half, door - half + 2 * Math.PI, 48, 12, 0, 8);
    list.push(...arcWall("齒輪風道圓筒上段", g.x, z, g.r - 6, 0, 2 * Math.PI, 48, 12, 8, 67.98));
    const { halfWidth, radius: r, sections } = spiralSections(g);
    for (let i = 1; i < sections.length; i++) {
      const { x: ax, z: az, y: ay } = sections[i - 1];
      const { x: bx, z: bz, y: by } = sections[i];
      const length = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / length, nz = (bx - ax) / length;
      for (const side of [-1, 1]) {
        const offset = side * (halfWidth - 0.45);
        // 內緣末端接連橋，將擋邊收到橋面寬度之外。
        const end = i === sections.length - 1 && side < 0
          ? Math.max(0, Math.min(1, (z - 3.5 - az - nz * offset) / (bz - az))) : 1;
        list.push(edge("螺旋坡道擋邊", ax + nx * offset, az + nz * offset,
          ax + (bx - ax) * end + nx * offset, az + (bz - az) * end + nz * offset,
          -nx * side, -nz * side, ay - 0.4, by + 1.1, i > 1, i + 1 < sections.length));
      }
    }
    const deck = 48, deckY = 68;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4;
      const ax = g.x + deck * Math.cos(a), az = z - deck * Math.sin(a);
      const bx = g.x + deck * Math.cos(b), bz = z - deck * Math.sin(b);
      const length = Math.hypot(bx - ax, bz - az);
      const nx = (bz - az) / length, nz = -(bx - ax) / length;
      const start = [2,4].includes(i) ? 5 / length : 0;
      const end = [1,3].includes(i) ? 1 - 5 / length : 1;
      list.push(edge("破雲外甲板擋邊", ax + (bx - ax) * start + nx * 0.4, az + (bz - az) * start + nz * 0.4,
        ax + (bx - ax) * end + nx * 0.4, az + (bz - az) * end + nz * 0.4,
        nx, nz, deckY - 0.35, deckY + 1.1, start === 0, end === 1));
    }
    for (const side of [-1, 1]) {
      list.push(edge("甲板連橋", g.x - r, z + side * 3.5, g.x - 46, z + side * 3.5, 0, -side, 67.65, 69.1));
      list.push(edge("樓梯井連橋", g.x + side * 1.65, z - 65, g.x + side * 1.65, z - 46, -side, 0, 67.65, 69.1));
      list.push(circle("外甲板暖爐", g.x + side * 22, z, 1.5, 67.65, 70.2));
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      list.push(circle("風道承重柱", g.x + 85 * Math.cos(a), z - 85 * Math.sin(a), 7, 0, 36));
    }
    const shaft = g.stair ?? { center: { x: g.x, y: g.y + 60 }, radius_m: 10, top_z: 285 };
    list.push(circle("第 81 層樓梯井外壁", shaft.center.x, -shaft.center.y, shaft.radius_m, 68, shaft.top_z));
    return list;
  },
  walkable(rt) {
    const g = rt.zones.gearwork, mesh = "gearwork_core_and_boss_arena";
    const radius = p => Math.hypot(p.x - g.x, p.z + g.y);
    const within = (a,b,c,fn) => fn(a) && fn(b) && fn(c);
    return [
      spiralSurface(g),
      { mesh, name: "破雲甲板與連橋", includes: (a,b,c) => flatAt(a,b,c,68,66.5)
        && within(a,b,c,p => radius(p) <= 67 || (p.x < g.x && Math.abs(p.z + g.y) <= 4.02)) },
      { mesh, name: "風道各層走道", includes: (a,b,c) => (flatAt(a,b,c,0.8,12,24,36) && within(a,b,c,p => radius(p) < 134))
        || (within(a,b,c,p => radius(p) < 135 && p.y >= -0.01 && p.y <= 68.01)
          && Math.max(a.y,b.y,c.y) - Math.min(a.y,b.y,c.y) > 0.2) },
    ];
  },
};
