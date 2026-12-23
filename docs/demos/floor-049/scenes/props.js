// Owner: valley-floor builder. Small hand-made things on the road's south shoulder, built from the setting's own objects (no asset files, boxes / cylinders / cones only):
//   makeLantern   提燈: a notched pane (刻緣濾片) sits in the front-window slot; 1-4 V notches on the short edge = the guarantor count, a white lamp has no pane tint and no notch
//                 (items/item-notched-pane.md §1; README 燈籍; environment.yaml night_ambient_source). Rests in the groove on top of each mile stone
//                 (README §1 "暗夜交易道本身": 柱上有凹槽可以擱燈，商隊夜裡把燈擱上去報平安) and beside coloured caravans' set-down loads.
//   makeCrate     a wooden crate with iron bands and a pale wax seal brushed along its lid seam (environment.yaml olfactory: 秘銀箱 + 亞麻籽油混蜂蠟封蠟;
//                 npc-oren-carn.md: 秘銀 two crates; 桁架蛛會把帶封蠟氣味的貨箱拖上柱腳接縫).
//   makePorterLoad 挑夫的擔子 set down: the iron-wrapped hardwood pole across two crates (npc-oren-carn.md 外貌: 「挑擔的扁擔是硬木包鐵」, 「說話前先放下擔子」).
//                 The coloured porters' load has its lantern beside it; the Whitelamp porters' load has none (npc-oren-carn.md: 「他走全夜的谷底不點燈」, README 無燈挑夫).
//   makeLureJar   誘蛾罐: a coarse clay pot, wax-sealed, a ring of small holes round the lid, put on the shoulder scree (items/item-moth-lure-jar.md §1; never near a pillar foot, §2).
// Sizes the setting gives: pane 7.2 x 4.8 cm, jar ~11 cm; the lantern, pane and jar are drawn about 1.3-1.9x so they read at walking distance. Counts and the exact spots are stage choices.
// Pure part (no THREE, no DOM): propSites. Draw part: buildProps. Fixed spots avoid roadside.js's props, groundwork.js's rocks, mile stones, the three bays, pillar feet and the Hollow's houses.
import {rng} from './pillars.js';
import {roadsideSites, ROAD_HALF, CARAVAN_COL, WHITE} from './roadside.js';
import {groundSites} from './groundwork.js';
import {hollowLots} from './hollow-layout.js';

const HOT = 8, SHOW_M = 110;
const C = {wood: 0x4a3b2a, crate: 0x5a4630, crate2: 0x3f3224, iron: 0x242a32, wax: 0xcdb98a, clay: 0x6a5844, black: 0x0b0d10, stone: 0x6e6a62, stone2: 0x56524b};
// the 8 lanterns on the stones: colour index into CARAVAN_COL, or -1 = a white lamp (no notches)
const STONE_LAMP = [2, 0, 3, 1, -1, 0, 2, 3];
const LOAD_R = {w: 2.3, d: 1.3, lit: 3.4}, CRATE_R = {w: 1.1, d: 1.0}, JARS = 12;
const dim = (hex, k) => ((((hex >> 16) & 255) * k) << 16) | ((((hex >> 8) & 255) * k) << 8) | ((hex & 255) * k);
const rectAt = (x, z, w, d) => ({x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2});
const hit = (a, b, m = 0) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.z0 - m < b.z1 && a.z1 + m > b.z0;

/** Pure and deterministic. Where every prop stands: lanterns on the stones, set-down loads, wax-sealed crate stacks, lure jars. `rect`s are collision boxes (loads and crates only). */
export function propSites(T, spec){
  const r = rng(4951), E = T.walkEnd(spec), road = roadsideSites(T, spec), rocks = groundSites(T, spec).rocks, stones = T.stoneSites(spec), bays = T.laybySites(spec),
    pil = T.pillarSites(spec), lots = hollowLots(pil), rz = T.roadZ;
  const taken = [...road.rects, ...lots.houses.map(h => ({x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1}))];
  const clearOf = (x, z, rect, rockPad) => x > 30 && x < E - 30
    && stones.every(s => Math.abs(s.x - x) > 7) && bays.every(b => Math.abs(b.x - x) > b.length / 2 + 8) && pil.every(p => Math.hypot(p.x - x, p.z - z) > p.radius + 14)
    && taken.every(t => !hit(rect, t, 1.2)) && rocks.every(q => Math.hypot(q.x - x, q.z - z) > q.radius + rockPad);
  const place = (x, w, d, rockPad, tries = 12) => {          // the first free spot on the shoulder at or after x (jittered a little in z)
    for (let k = 0; k < tries; k++){
      const xx = x + k * 3.1, z = rz(xx) + ROAD_HALF + 1.4 + r() * 2.2, rect = rectAt(xx, z, w, d);
      if (clearOf(xx, z, rect, rockPad)) return {x: xx, z, rect};
    }
    return null;
  };
  const lamps = stones.map((s, i) => ({x: s.x, z: s.z, col: STONE_LAMP[i % STONE_LAMP.length], notches: STONE_LAMP[i % STONE_LAMP.length] < 0 ? 0 : 1 + (i % 4)}));
  const loads = [], crates = [], jars = [];
  // three Whitelamp porters' loads at the Hollow's road end (npc-oren-carn.md: 在白燈窪村口替當日入谷的商隊分派挑夫), the rest of the loads are coloured porters' dotted along the road
  const gx = lots.gate.x, want = [[gx - 22, 0], [gx - 10, 0], [gx + 14, 0], ...[190, 480, 800, 1010, 1700, 2230, 2790].map(x => [x, 1])];
  for (const [x, lit] of want){
    const p = place(x, lit ? LOAD_R.lit : LOAD_R.w, LOAD_R.d, 1.3); if (!p) continue;
    taken.push(p.rect); loads.push({...p, lit, col: CARAVAN_COL[loads.length % 4], yaw: (r() - 0.5) * 0.5, seed: (r() * 1e9) | 0});
  }
  for (const x of [120, 400, 640, 960, 1290, 1830, 2080, 2410, 2940]){
    const p = place(x, CRATE_R.w * 1.2, CRATE_R.d * 1.2, 1.3); if (!p) continue;
    taken.push(p.rect); crates.push({...p, n: 2 + (crates.length % 2), yaw: (r() - 0.5) * 0.7, seed: (r() * 1e9) | 0});
  }
  for (let k = 0; k < JARS; k++){
    const p = place(60 + (k + r() * 0.8) * (E - 160) / JARS, 0.4, 0.4, 0.35); if (!p) continue;
    taken.push(rectAt(p.x, p.z, 0.6, 0.6)); jars.push({x: p.x, z: p.z, seed: (r() * 1e9) | 0});
  }
  return {lamps, loads, crates, jars, rects: [...loads, ...crates].map(s => s.rect)};
}

/* ------------------------------------------------------------------ constructors. `at` = {x, y, z, yaw}: the prop's foot and heading; local +z is the way it faces (toward the road: -z at yaw 0). */
const local = (at, lx, lz) => { const c = Math.cos(at.yaw), s = Math.sin(at.yaw); return [at.x + lx * c + lz * s, at.z - lx * s + lz * c]; };
const bx = (B, at, col, lx, ly, lz, sx, sy, sz) => { const [x, z] = local(at, lx, lz); B.box(col, x, at.y + ly, z, sx, sy, sz, 0, at.yaw, 0); };

/** A wax-sealed crate (w x h x d), centre of its base at `at`. */
export function makeCrate(B, at, w = 0.9, h = 0.6, d = 0.7, col = C.crate){
  bx(B, at, col, 0, h / 2, 0, w, h, d);
  bx(B, at, dim(col, 0.8), 0, h - 0.02, 0, w + 0.04, 0.05, d + 0.04);                     // the lid
  for (const k of [0.22, 0.78]) bx(B, at, C.iron, 0, h * k, 0, w + 0.02, 0.045, d + 0.02);  // two iron bands
  bx(B, at, C.wax, 0, h - 0.07, -d / 2 - 0.012, w * 0.72, 0.035, 0.02);                    // the wax strip along the lid seam, on the road face
  for (const sx of [-0.28, 0.3]){ const [x, z] = local(at, sx * w, -d / 2 - 0.02); B.ball(C.wax, x, at.y + h - 0.07, z, 0.04); }   // the dabs where it was pressed
}

/** A lantern, height ~0.34, panes faces -z. `lit` pane instances go to `panes` ({add(x,y,z,yaw,hex)}); col -1 = white lamp. */
export function makeLantern(B, panes, at, hex, notches){
  const f = -0.085;
  bx(B, at, C.iron, 0, 0.015, 0, 0.2, 0.03, 0.2);                                          // base plate
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, at, C.iron, sx * 0.09, 0.14, sz * 0.09, 0.015, 0.22, 0.015);   // corner posts
  bx(B, at, C.iron, 0, 0.26, 0, 0.22, 0.02, 0.22);                                         // cap plate
  { const [x, z] = local(at, 0, 0); B.cone(C.iron, x, at.y + 0.31, z, 0.12, 0.08); }
  for (const sx of [-1, 1]) bx(B, at, C.iron, sx * 0.05, 0.37, 0, 0.012, 0.07, 0.012);   // the ring handle
  bx(B, at, C.iron, 0, 0.405, 0, 0.11, 0.012, 0.012);
  for (const sx of [-1, 1]) bx(B, at, C.iron, sx * 0.058, 0.14, f - 0.005, 0.014, 0.16, 0.025);   // the slot the pane slides into
  const [px, pz] = local(at, 0, f); panes.add(px, at.y + 0.14, pz, at.yaw, hex);          // pane 0.09 x 0.14 (7.2 x 4.8 cm scaled)
  for (let k = 0; k < notches; k++) bx(B, at, C.black, (k - (notches - 1) / 2) * 0.02, 0.21, f - 0.008, 0.012, 0.022, 0.012);   // V cuts on the short edge, drawn dark
  return {x: px, y: at.y + 0.14, z: pz};
}

/** A set-down porter's load: two crates and the iron-wrapped pole across them. `lit` adds a lantern beside it. Returns where the lantern is (or null). */
export function makePorterLoad(B, panes, at, {lit, hex, seed}){
  const r = rng(seed);
  for (const s of [-1, 1]){
    const a = {x: local(at, s * 0.7, 0)[0], y: at.y, z: local(at, s * 0.7, 0)[1], yaw: at.yaw + (r() - 0.5) * 0.15};
    makeCrate(B, a, 0.55, 0.45, 0.45, s < 0 ? C.crate : C.crate2);
  }
  const [x0, z0] = local(at, -1.0, 0), [x1, z1] = local(at, 1.0, 0), y = at.y + 0.5;
  B.rod([x0, y, z0], [x1, y + 0.04, z1], 0.07, C.wood);                                   // the pole, a little proud of the crates
  for (const s of [-1, 1]){ const [ex, ez] = local(at, s * 0.97, 0), [ix, iz] = local(at, s * 0.8, 0); B.rod([ex, y + 0.02, ez], [ix, y + 0.02, iz], 0.1, C.iron); }   // iron-wrapped ends
  if (!lit) return null;
  const la = {x: local(at, 1.35, -0.1)[0], y: at.y, z: local(at, 1.35, -0.1)[1], yaw: at.yaw};
  return makeLantern(B, panes, la, hex, 1 + (seed % 4));
}

/** A moth lure jar, ~0.14 m tall. */
export function makeLureJar(B, at){
  const [x, z] = local(at, 0, 0), y = at.y;
  B.cyl(x, y + 0.065, z, 0.075, 0.13, C.clay);
  B.cyl(x, y + 0.14, z, 0.05, 0.03, dim(C.clay, 0.9));                                     // neck
  B.cyl(x, y + 0.163, z, 0.056, 0.02, C.wax);                                              // the wax seal
  for (let k = 0; k < 6; k++){ const a = k * Math.PI / 3; B.box(C.black, x + Math.cos(a) * 0.033, y + 0.176, z + Math.sin(a) * 0.033, 0.012, 0.006, 0.012); }   // ring of small holes
}

/* ------------------------------------------------------------------ three.js */
/** Build every prop. ctx = scene context; Returns {sites, enter, exit, update(noon, px, pz)}. */
export function buildProps(ctx){
  const {THREE, group, batcher: B, terrain: T, material, spec} = ctx, sites = propSites(T, spec), Y = (x, z) => T.surfaceY(x, z, spec);
  const queued = [], colOf = i => i < 0 ? WHITE : CARAVAN_COL[i];
  const panes = {add: (x, y, z, yaw, hex) => { queued.push({x, y, z, yaw, hex}); }};
  const lantern = (at, i, notches) => makeLantern(B, panes, at, colOf(i), notches);

  // lanterns on the stones: the cairn top is the roadside stone's box (top = foot + 2.0), the lantern rests in a groove cut between two lips of stone
  sites.lamps.forEach(s => {
    const y = Y(s.x, s.z) + 2.0;
    B.box(C.stone2, s.x - 0.17, y + 0.02, s.z, 0.16, 0.04, 0.4); B.box(C.stone2, s.x + 0.17, y + 0.02, s.z, 0.16, 0.04, 0.4);   // the lips either side of the groove
    lantern({x: s.x, y: y + 0.03, z: s.z, yaw: 0}, s.col, s.notches);
  });
  for (const l of sites.loads){
    const at = {x: l.x, y: Y(l.x, l.z), z: l.z, yaw: l.yaw};
    makePorterLoad(B, panes, at, {lit: !!l.lit, hex: l.col, seed: l.seed});
  }
  for (const c of sites.crates){
    const y = Y(c.x, c.z), r = rng(c.seed);
    for (let k = 0; k < c.n; k++){
      const bottom = k < 2, at = {x: c.x + (bottom ? (k - 0.5) * 0.62 : 0), y: y + (bottom ? 0 : 0.6), z: c.z, yaw: c.yaw + (r() - 0.5) * 0.12};
      makeCrate(B, at, 0.55 + (k % 2) * 0.1, 0.6, 0.6, k % 2 ? C.crate : C.crate2);
    }
  }
  for (const j of sites.jars) makeLureJar(B, {x: j.x, y: Y(j.x, j.z) - 0.01, z: j.z, yaw: 0});
  const meshes = B.flush(group, material, {chunk: 128, castShadow: false, receiveShadow: false});

  // the panes: the only emissive part, one InstancedMesh (colour per instance). Dim at noon, hot (past the bloom threshold) in the dusk and the night.
  const mat = new THREE.MeshBasicMaterial({color: 0xffffff}), pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.14, 0.012), mat, Math.max(1, queued.length)), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), O = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  queued.forEach((p, i) => { pm.setMatrixAt(i, m4.compose(P.set(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.yaw), O)); pm.setColorAt(i, c.setHex(p.hex)); });
  pm.count = queued.length; pm.computeBoundingSphere(); pm.frustumCulled = false; group.add(pm);
  const rects = sites.rects.map(r => ({...r}));
  return {
    sites, rects, meshes, panes: pm,
    enter(){ spec.blockers = [...(spec.blockers || []), ...rects]; },
    exit(){ spec.blockers = (spec.blockers || []).filter(r => !rects.includes(r)); },
    update(noon, px, pz){
      mat.color.setScalar(0.3 + HOT * (1 - noon));
      for (const m of meshes){ const s = m.boundingSphere; m.visible = Math.hypot(s.center.x - px, s.center.z - pz) < SHOW_M + s.radius; }   // small things, lost in the fog beyond this
    }
  };
}
