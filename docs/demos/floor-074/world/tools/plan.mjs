// World plan for Floor 074. Single source for the generators; exported to data/world.json for the runtime.
// Axes are three.js / glTF: +X east, +Y up, -Z north (map.yaml y = -z). Metres.
// Zone centres, radii, elevations and outdoor_routes follow floors/floor-074/map.yaml v0.1.
// Items marked `proposal:true` are additions made here and need the floor keeper's review.
export const R = 1350;
export const TOWN = [-650, 878];                 // world position of the south gate = local origin of the v0.2 alpha demo
export const T = (u, v) => [TOWN[0] + u, TOWN[1] + v];

export const zones = [
  { id: 'kamdet-plaza', sub: 'floor-074-kamdet', zh: '卡姆戴特', en: 'Kamdet', x: -650, z: 790, r: 120, safe: true },
  { id: 'hillway', sub: 'floor-074-hills-plains', zh: '丘陵行路區', en: 'Hillway', x: -520, z: 190, r: 360 },
  { id: 'windridge-lookout', sub: 'floor-074-hills-plains', zh: '風脊望台', en: 'Windridge Lookout', x: -940, z: -60, r: 45 },
  { id: 'windmill-knoll', sub: 'floor-074-hills-plains', zh: '風車丘', en: 'Windmill Knoll', x: -396, z: 268, r: 45, proposal: true },
  { id: 'mirror-lake', sub: 'floor-074-hills-plains', zh: '鏡灣湖', en: 'Mirrorbay Lake', x: -40, z: 330, r: 150, proposal: true },
  { id: 'woodland-way', sub: 'floor-074-old-forest', zh: '林地測繪區', en: 'Woodland Survey Way', x: -140, z: -280, r: 300 },
  { id: 'sunken-colonnade', sub: 'floor-074-old-forest', zh: '沉柱遺跡', en: 'Sunken Colonnade', x: -336, z: -468, r: 48, proposal: true },
  { id: 'meadow', sub: 'floor-074-blue-meadow', zh: '藍花草甸', en: 'Blue Meadow', x: 300, z: -590, r: 190 },
  { id: 'retreat-camp', sub: 'floor-074-blue-meadow', zh: '藍花退路營', en: 'Retreat Camp', x: 200, z: -530, r: 35 },
  { id: 'labyrinth-entrance', sub: 'floor-074-labyrinth', zh: '迷宮入口', en: 'Labyrinth Entrance', x: 590, z: -823, r: 155 },
];

// Labyrinth facade: centre of the cut in the mountain, and the direction it faces (towards the meadow road).
export const FACADE = { x: 564.5, z: -779.7, fx: -.507, fz: .862, y: 50 };
export const facadeLocal = (s, t) => [FACADE.x + FACADE.fx * s - FACADE.fz * t, FACADE.z + FACADE.fz * s + FACADE.fx * t]; // s forward, t right

// [x, z, y] centre lines. Heights are the map.yaml z values.
export const roads = [
  { id: 'supply-to-hills', w: 6, pts: [[-583, 730, 3.1], [-545, 694, 4], [-480, 615, 6], [-560, 512, 9], [-690, 440, 12], [-730, 390, 14], [-640, 290, 17], [-520, 190, 20]] },
  { id: 'hills-to-woodland', w: 4, pts: [[-520, 190, 20], [-630, 90, 28], [-700, -30, 34], [-590, -120, 32], [-440, -170, 30], [-290, -215, 30], [-140, -280, 30]] },
  { id: 'lookout-detour', w: 3, pts: [[-520, 190, 20], [-690, 178, 31], [-850, 140, 42], [-960, 128, 54], [-1010, 90, 62], [-988, 10, 66], [-940, -60, 68]] },
  { id: 'woodland-to-meadow', w: 3.4, pts: [[-140, -280, 30], [-70, -390, 32], [-40, -500, 34], [30, -590, 35], [120, -650, 36], [210, -625, 37], [300, -590, 38]] },
  { id: 'meadow-to-camp', w: 3, pts: [[300, -590, 38], [245, -552, 38], [200, -530, 38]] },
  { id: 'meadow-to-entrance', w: 4, pts: [[300, -590, 38], [400, -618, 41], [500, -670, 44], [540, -738, 49], [559, -770, 50]] },
  { id: 'south-approach', w: 5, proposal: true, pts: [[-650, 879, 0], [-650, 900, 0], [-642, 925, -.4], [-620, 960, -1]] },
  { id: 'windmill-path', w: 2.4, proposal: true, pts: [[-520, 190, 20], [-470, 226, 23], [-420, 242, 27], [-396, 262, 30.4]] },
  { id: 'lake-path', w: 2.6, proposal: true, pts: [[-396, 262, 30.4], [-340, 300, 20], [-268, 352, 10], [-208, 352, 6], [-184, 340, 5]] },
  { id: 'colonnade-path', w: 2.4, proposal: true, pts: [[-140, -280, 30], [-198, -338, 31], [-262, -392, 33], [-300, -430, 34], [-326, -447, 34], [-335, -441, 34], [-336, -446, 34]] },
];

// Water. y is the surface level at each node; w is the half width.
export const LAKE = { x: -40, z: 330, rx: 138, rz: 98, y: 4, depth: 7 };
export const rivers = [
  { id: 'moss-brook', pts: [[-196, -960, 66, 2.2], [-130, -820, 50, 2.6], [-60, -700, 38, 3], [22, -582, 31.6, 3.4], [96, -470, 28.4, 4], [180, -360, 25, 4.4], [196, -220, 20, 5], [150, -60, 13, 5.6], [104, 90, 8, 6.5], [70, 215, 4.4, 9], [30, 280, 4, 14]] },
  { id: 'clay-brook', pts: [[-1090, 560, 34, 1.8], [-960, 500, 22, 2.2], [-800, 470, 11.4, 2.8], [-642, 466, 7.6, 3.2], [-470, 452, 6.2, 3.6], [-300, 420, 4.8, 4.4], [-170, 372, 4.05, 8], [-110, 345, 4, 14]] },
  { id: 'rim-river', pts: [[30, 392, 4, 14], [84, 470, 3.7, 10], [150, 640, 2.6, 9], [216, 820, 1.4, 9], [262, 1000, .4, 10], [318, 1180, -.6, 11], [366, 1330, -1.5, 13]] },
];
export const bridges = [
  { id: 'moss-bridge', kind: 'stone', road: 'woodland-to-meadow', at: [22, -582], len: 17, w: 4.2 },
  { id: 'clay-bridge', kind: 'timber', road: 'supply-to-hills', at: [-642, 466], len: 17, w: 5.4 },
];

// ---- town, local (u, v): gate at 0,0, town towards -v ----
export const wall = [[-24, 0], [24, 0], [62, -16], [92, -60], [97, -104], [78, -140], [34, -164], [-18, -172], [-62, -152], [-90, -108], [-88, -58], [-58, -15]];
export const streets = [
  { w: 7, pts: [[0, 3], [0, -22]] },
  { w: 6.4, pts: [[-7, -33], [-9.5, -50], [-7, -70]] },
  { w: 6.2, pts: [[14, -104], [34, -118], [53, -128], [66, -146.6]] },
  { w: 4.4, pts: [[-25, -92], [-46, -88], [-64, -76], [-62, -50], [-40, -34], [-14, -29]] },
  { w: 4.4, pts: [[17, -90], [42, -86], [64, -72], [58, -44], [36, -31], [14, -28]] },
  { w: 3.2, pts: [[-24, -102], [-46, -112], [-52, -128], [-34, -142], [-8, -148], [14, -148], [32, -138], [34, -118]] },
  { w: 2.6, pts: [[42, -86], [41, -102], [34, -118]] },
  { w: 2.6, pts: [[-64, -76], [-70, -96], [-52, -128]] },
];
export const northGateAt = { u: 66, v: -146.6, ry: Math.atan2(.479, -.878) };
export const plazas = [{ u: -4, v: -92, r: 23 }, { u: 0, v: -28.5, hw: 15, hd: 7.6 }];
export const garden = { u: 35, v: -58, hw: 11, hd: 8.5 };
export const townY = (u, v) => { const k = Math.min(1, Math.max(0, (-v - 55) / 95)); return 3.2 * k * k * (3 - 2 * k); };

const FRY = Math.atan2(FACADE.fx, FACADE.fz), inF = z => ({ x: FACADE.x + Math.sin(FRY) * z, z: FACADE.z + Math.cos(FRY) * z, ry: FRY });
export const TOWER = { x: 600, z: -840, refuge: 135, boss: 250 }; // map.yaml elevations
// Interior volumes: terrain is ignored for collision inside them and daylight is dimmed (dark 0..1). ground = floor surface for footsteps/logic.
export const interiors = [
  { id: 'colonnade-stair', zone: 'sunken-colonnade', zh: '沉柱階道', en: 'Colonnade Stair', x: -336, z: -454.9, ry: 0, hw: 2.2, hd: 5.7, y0: 20.4, y1: 33.6, dark: .55, fog: [.05, .075, .065] },
  { id: 'colonnade-hall', zone: 'sunken-colonnade', zh: '沉柱大廳', en: 'Colonnade Hall', x: -336, z: -486, ry: 0, hw: 17.6, hd: 26.1, y0: 20.4, y1: 32.8, dark: .62, fog: [.030, .058, .050] },
  { id: 'labyrinth-passage', zone: 'labyrinth-entrance', zh: '迷宮門道', en: 'Labyrinth Passage', ...inF(-13), hw: 3.4, hd: 11.8, y0: 50.4, y1: 62, dark: .5, fog: [.03, .04, .07] },
  { id: 'labyrinth-hall', zone: 'labyrinth-entrance', zh: '諸徑之廳', en: 'Hall of Paths', ...inF(-45), hw: 17.4, hd: 21.4, y0: 50.4, y1: 73, dark: .60, fog: [.024, .036, .070] },
  { id: 'labyrinth-refuge', zone: 'labyrinth-refuge', zh: '迷宮休整區', en: 'Labyrinth Refuge', x: TOWER.x, z: TOWER.z, ry: 0, hw: 21.5, hd: 21.5, y0: 134, y1: 146.5, dark: .62, fog: [.05, .04, .03], safe: true },
  { id: 'floor-encounter', zone: 'boss-room', zh: '守層關卡（預留）', en: 'Floor Encounter (reserved)', x: TOWER.x, z: TOWER.z, ry: 0, hw: 28.4, hd: 28.4, y0: 249, y1: 279, dark: .42, fog: [.022, .038, .088], antiCrystal: true },
];
// Openings cut in the terrain surface. Boxes use half sizes in their own frame.
export const holes = [
  { kind: 'box', x: -336, z: -454.9, ry: 0, hw: 2.15, hd: 5.5 },
  { kind: 'circle', x: -336, z: -492, r: 2.75 },
  { kind: 'box', ...inF(-8), hw: 3.5, hd: 9.4, top: 61.5 },
];
export const spawns = {
  'south-gate': { zh: '卡姆戴特南城門', en: 'Kamdet South Gate', x: -650, z: 893, yaw: 0, default: true },
};
// Teleport points (S29 travel stones). arrive is where the player stands; yaw 0 looks north (-Z).
export const stones = [
  { id: 'south-gate', zh: '南城門', en: 'South Gate', at: [-645.2, 889], arrive: [-650, 893], yaw: 0 },
  { id: 'plaza', zh: '中央廣場轉移門', en: 'Plaza Teleport Gate', at: T(9, -79), arrive: T(3.6, -84.4), yaw: .785 },
  { id: 'windmill', zh: '風車丘', en: 'Windmill Knoll', at: [-409, 248], arrive: [-424, 236], yaw: -2.2 },
  { id: 'lake', zh: '鏡灣湖畔', en: 'Lake Shore', at: [-206, 346], arrive: [-202, 352], yaw: -1.7 },
  { id: 'lookout', zh: '風脊望台', en: 'Windridge Lookout', at: [-951, -54], arrive: [-944, -52], yaw: -2.1 },
  { id: 'woodland', zh: '林地測繪點', en: 'Woodland Survey Point', at: [-146, -272], arrive: [-150, -284], yaw: -.75 },
  { id: 'colonnade', zh: '沉柱遺跡', en: 'Sunken Colonnade', at: [-316, -440], arrive: [-320, -434], yaw: .5 },
  { id: 'camp', zh: '藍花退路營', en: 'Retreat Camp', at: [208, -522], arrive: [212, -528], yaw: -.95 },
  { id: 'labyrinth', zh: '迷宮入口', en: 'Labyrinth Entrance', at: facadeLocal(34, -9), arrive: facadeLocal(46, 0), yaw: Math.atan2(.507, .862) * -1 },
  // Lift stones inside the labyrinth: each reaches the elevation given in map.yaml.
  { id: 'lift-hall', group: 'lift', to: 'lift-refuge', zh: '諸徑之廳升降石', en: 'Hall of Paths Lift Stone', at: Object.values(inF(-61.3)).slice(0, 2), arrive: Object.values(inF(-57)).slice(0, 2), y: 51.2, yaw: FRY },
  { id: 'lift-refuge', group: 'lift', to: 'lift-boss', zh: '休整區升降石', en: 'Refuge Lift Stone', at: [600, -850.3], arrive: [600, -845.5], y: 135, yaw: 0 },
  { id: 'lift-boss', group: 'lift', to: 'lift-hall', zh: '守層關卡升降石', en: 'Encounter Lift Stone', at: [600, -824.3], arrive: [600, -820.4], y: 250, yaw: 0 },
];
