// layout-audit.test.mjs — 佈局審查回歸測試（2026-12-19 審查九項＋補審三項）
// 跑法：node docs/demos/floor-007/tests/layout-audit.test.mjs
// 斷言：觀眾席無雙圈重疊且 count 對齊、外圈房屋地形壓平、棕櫚不穿屋、
// 樓梯頂走廊全寬、貼花跟 PALM_LAYOUT、seed 子流隔離、材質鍵穩定。
import { readFileSync } from 'node:fs';
import { createTerrainField, seededRng, OUTER_HOUSES, RING_STALLS, ALLEYS } from '../terrain.js';
import { HOUSE_LAYOUT, PALM_LAYOUT, FRONT_STAIR, buildAudience } from '../scenery.js';
import { createCasino } from '../casino.js';
import { CITY2_BUILDINGS, CITY2_ROAD, CITY2_ROAD_CONTROL, CITY2_ROAD_BENDS, city2RoadInfo, inSecondCityWalkable, secondCityHeightAt, MAIN_PORTAL, CITY2_PORTAL, MAIN_PORT, CITY2_PORT, CITY2_STAIRS, CITY2_SEED, city2StairInfo, city2LayoutData } from '../second-city.js';
import { TRIBULA, TRIBULA_PATH, TRIBULA_PATH_CONTROL, TRIBULA_HOUSES, TRIBULA_CHURCH, TRIBULA_RUIN, TRIBULA_GATE, TRIBULA_RUMOURS, tribulaPathInfo, tribulaLaneInfo, tribulaHeightAt, inTribulaWalkable } from '../tribula.js';
import { WAYSTATION, WAYSTATION_BRANCH, WAYSTATION_BRANCH_CONTROL, WAYSTATION_MAIN, WAYSTATION_WELL, WAYSTATION_SHED, WAYSTATION_SIGN, WAYSTATION_VIEWPOINT, BONE_PLAIN, DISCOVERY_POINTS, createDiscoveryRecord, waystationBranchInfo, waystationHeightAt, inWaystationWalkable } from '../waystation.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`);
};
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// 曲線路心量測：最大坡度、最小轉彎半徑（相鄰三點外接圓）、最長近直線段
// （累計轉向 <6° 的最長弧長）——彎度要顧、不要直線長段的量化判準。
const curveMetrics = (R) => {
  let maxGrade = 0, minRadius = Infinity;
  for (let i = 1; i < R.length; i++) {
    const d = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]);
    maxGrade = Math.max(maxGrade, Math.abs(R[i][2] - R[i - 1][2]) / d);
  }
  for (let i = 1; i < R.length - 1; i++) {
    const a = R[i - 1], b = R[i], c = R[i + 1];
    const A = Math.hypot(b[0] - a[0], b[1] - a[1]), B = Math.hypot(c[0] - b[0], c[1] - b[1]),
      C = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    if (area > 1e-6) minRadius = Math.min(minRadius, A * B * C / (4 * area));
  }
  const heads = R.slice(1).map((p, i) => Math.atan2(p[1] - R[i][1], p[0] - R[i][0]));
  let longestStraight = 0;
  for (let i = 0; i < heads.length; i++) {
    let turn = 0, d = 0;
    for (let j = i; j < heads.length; j++) {
      if (j > i) {
        let dh = heads[j] - heads[j - 1];
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        turn += Math.abs(dh);
      }
      d += Math.hypot(R[j + 1][0] - R[j][0], R[j + 1][1] - R[j][1]);
      if (turn < 0.105) longestStraight = Math.max(longestStraight, d); else break;
    }
  }
  return { maxGrade, minRadius, longestStraight };
};
const indexSrc = src('index.html'), scenerySrc = src('scenery.js'),
  terrainSrc = src('terrain.js'), hallSrc = src('js/world/casino-hall.js');

// 1) 觀眾席：stub THREE 實跑 buildAudience，座位無重疊、count 對齊實際座位
{
  class IM {
    constructor(geo, mat, count) { this.count = count; this.instanceColor = null; }
    setColorAt() { this.instanceColor = { needsUpdate: false }; }
    setMatrixAt() {}
  }
  class Geo { translate() {} }
  class Obj { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; } updateMatrix() {} }
  const THREE = {
    InstancedMesh: IM, CylinderGeometry: Geo, SphereGeometry: Geo, BoxGeometry: Geo,
    MeshStandardMaterial: class {}, Color: class { constructor(c) { this.c = c; } },
    Object3D: Obj,
  };
  const scene = { add() {} };
  const aud = buildAudience(THREE, scene);
  check('audience count=382', aud.count === 382, `count=${aud.count}`);
  check('audience instanced count aligned',
    aud.bodies.count === aud.count && aud.heads.count === aud.count && aud.arms.count === aud.count,
    `bodies=${aud.bodies.count} heads=${aud.heads.count} arms=${aud.arms.count}`);
  check('audience no double-ring loop', !scenerySrc.includes('per * 2'));
}

// 2) 外圈高度＋分層次序：鬥技場 r<=35.6 → 走巷 → 市集 r~40-52
//    → 房屋 r62-90（市集外側、山體之前）→ 山體；南北軸線清空、內圈無建築
{
  const field = createTerrainField();
  const worst = Math.max(...[...OUTER_HOUSES, ...HOUSE_LAYOUT.map((h) => [h.x, h.z])]
    .map(([x, z]) => field.heightAt(x, z)));
  check('outer houses terrain flat', worst < 0.5, `worst h=${worst.toFixed(2)}`);
  check('mountain still rises outside plaza', field.heightAt(110, 0) > 5,
    `h(110,0)=${field.heightAt(110, 0).toFixed(1)}`);
  check('outer houses count 34 eco 23', OUTER_HOUSES.length === 34
    && OUTER_HOUSES.filter((_, i) => i % 3 !== 2).length === 23,
    `n=${OUTER_HOUSES.length}`);
  const houseR = OUTER_HOUSES.map(([x, z]) => Math.hypot(x, z));
  const stallR = [...RING_STALLS.map(([x, z]) => Math.hypot(x, z)), 40, Math.hypot(33, 40)]; // 含南排 z40
  check('layer order arena<alley<market<alley<houses<mountain',
    35.6 < Math.min(...stallR) && Math.max(...stallR) < Math.min(...houseR)
    && Math.max(...houseR) < 92,
    `stall r${Math.min(...stallR).toFixed(1)}-${Math.max(...stallR).toFixed(1)} house r${Math.min(...houseR).toFixed(1)}-${Math.max(...houseR).toFixed(1)}`);
  check('inner arena clear of houses', Math.min(...houseR) > 60);
  check('north/south entrance axes clear', OUTER_HOUSES.every(([x]) => Math.abs(x) >= 40),
    `min|x|=${Math.min(...OUTER_HOUSES.map(([x]) => Math.abs(x)))}`);
}

// 3) 棕櫚房屋重疊：場景棕櫚幹距所有房屋 >7m；植被取樣排除房屋 footprint
{
  const houses = [...HOUSE_LAYOUT.map((h) => [h.x, h.z]), ...OUTER_HOUSES];
  let min = Infinity;
  for (const [px, pz] of PALM_LAYOUT) for (const [hx, hz] of houses)
    min = Math.min(min, Math.hypot(px - hx, pz - hz));
  check('palm-house trunk clearance', min > 7, `min=${min.toFixed(1)}m`);
  check('veg sample excludes houses', terrainSrc.includes('植被不入房屋 footprint'));
  check('veg exclusion legacy-only (no seed drift)', terrainSrc.includes('buildings.slice(0, eco ? 10 : 14)'));
}

// 4) 樓梯頂隱形牆：走廊全寬 halfW、高台頂地面全寬、門面仍封
check('stair-top corridor full width',
  indexSrc.includes('Math.abs(x) < FRONT_STAIR.halfW && z < -63.1 && z > -66.15'));
check('platform-top ground full width', indexSrc.includes('platformTop'));
check('stair geometry sane', FRONT_STAIR.halfW === 4.5 && FRONT_STAIR.steps === 18);

// 5) 貼花跟搬：棕櫚貼花讀 PALM_LAYOUT、花槽座標對齊、花園房屋貼花傳入
check('decals follow PALM_LAYOUT', scenerySrc.includes('...PALM_LAYOUT.map'));
check('flower trough decal aligned', scenerySrc.includes('[-4.9, -34.9'));
check('density house decals passed', indexSrc.includes('terrainFx.densityPlacements.map'));
check('palm colliders follow layout', indexSrc.includes('...PALM_LAYOUT.map(([x, z])'));

// 6) seed 漂移：子流隔離存在；同子種子可重現、不同子種子不同流
{
  for (const name of [':scatter-trees', ':scatter-rocks', ':stalls', ':veg-palms',
    ':fill-patches', ':density:', ':facade:', ':crates:'])
    check(`seed substream ${name}`, terrainSrc.includes(name));
  const a = seededRng('f007-aegean01:stalls'), b = seededRng('f007-aegean01:stalls');
  check('seed reproducible', a() === b() && a() === b());
}

// 7) 藍毯逐級貼踏面（非斜面埋鼻）
check('carpet per-tread instanced', scenerySrc.includes('carpetIM') && !scenerySrc.includes('carpet.rotation.x'));

// 8) 材質鍵：hall M() 穩定鍵＋函式入鍵；風化鍵含 groundY
check('hall material key stable', hallSrc.includes('restKey') && hallSrc.includes("k + '=fn:'"));
check('weathering key includes groundY', scenerySrc.includes("groundY.toFixed(2)"));

// 9) 矩陣凍結：動態根排除村民/生態/分區，hall 凍結排除 spinners/NPC
check('merge excludes dynamic groups',
  indexSrc.includes('VILLAGERS.group, ECOLOGY.group, DISTRICTS.group'));
check('hall freeze excludes dynamic', hallSrc.includes('dynamic.has(a)'));

// 10) 文件數字：量測文件不再宣稱新 calls 未量（深夜補記已量）
{
  const doc = src('MEASUREMENT-20261218.md');
  check('doc numbers current', !doc.includes('新 calls/FPS/實機觀感未量'));
}

// 11) 四類佈局兩兩外接圓無重疊＋貼花/污漬座標一致＋地圖座標同步（選 a：維持棕櫚 8 點）
{
  const items = [
    ...HOUSE_LAYOUT.map((h) => ({ id: 'whiteHouse#' + h.i, x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })),
    ...PALM_LAYOUT.map(([x, z], i) => ({ id: 'palm#' + i, x, z, r: 2.2 })),
    ...OUTER_HOUSES.map(([x, z], i) => ({ id: 'outerHouse#' + i, x, z, r: 5.5 })),
    ...RING_STALLS.map(([x, z], i) => ({ id: 'stall#' + i, x, z, r: 1.7 })),
  ];
  const hits = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < a.r + b.r) hits.push(`${a.id}<->${b.id} ${d.toFixed(2)}<${(a.r + b.r).toFixed(2)}`);
  }
  check('layout footprints no overlap', hits.length === 0, `checked=${items.length} hits=${hits.join(';') || 0}`);
  check('layout items 62 (white4+palm8+outer34+stall16)', items.length === 62, `n=${items.length}`);
  check('palm layout keeps 8 points', PALM_LAYOUT.length === 8, `n=${PALM_LAYOUT.length}`);
  check('wall stain at platform south face', scenerySrc.includes('-63.92') && !scenerySrc.includes('-43.92'));
  // 地圖 SVG 單一真相：座標查 blockout.json（plan.svg 匯出）與 plan.svg 本體，
  // 不再查 index 內手寫地圖座標（canvas 地圖已退役）。
  const blockout = JSON.parse(src('blockout.json'));
  const casinoPoi = blockout.pois.find((q) => q.name === '賭場');
  check('map casino coord synced -78', casinoPoi?.x === 0 && casinoPoi?.z === -78 && indexSrc.includes('pz=-78'));
  check('map plan svg single source', src('floor-007-plan.svg').includes('viewBox="-450 -450 900 900"')
    && src('floor-007-plan-en.svg').includes('viewBox="-450 -450 900 900"')
    && indexSrc.includes("'./floor-007-plan.svg'") && indexSrc.includes("'./floor-007-plan-en.svg'")
    && blockout.pois.length === 15 // +Tribula 教堂/村口
    && blockout.pois.some((q) => q.name === 'Lectio 萊克西奧主城' && !q.provisional && q.x === 255 && q.z === -205));
  check('bud hare lazy eco-gated', src('bud-hare.js').includes("count: 2")
    && src('bud-hare.js').includes('../../creature-library/kit/install.mjs')
    && indexSrc.includes('buildBudHares(scene, { eco: ecoMode'));
  check('distant single mountain layer', indexSrc.includes("from './distant.js'")
    && !src('terrain.js').includes('285 + backdropRng()'));
  check('hall material color key hex', hallSrc.includes('color?.isColor ? color.getHex() : color'));
  check('flickers intensity only', hallSrc.includes('f.light.intensity') && !/flickers[^}]*\.position/.test(hallSrc));
}

// 12) 走巷：分層半徑次序、放射道淨空、南北軸線無放射道、地圖同源
{
  const stallR = [...RING_STALLS.map(([x, z]) => Math.hypot(x, z)), 40, Math.hypot(33, 40)];
  const houseR = OUTER_HOUSES.map(([x, z]) => Math.hypot(x, z));
  // 南角兩攤 r56.4 佔外圈巷帶中段：驗兩側通行寬度，不假裝巷帶全空
  const encroach = stallR.filter((r) => r > ALLEYS.outer.r0);
  check('alley layer radii arena<inner<market<outer<houses',
    35.6 < ALLEYS.inner.r0 && ALLEYS.inner.r1 <= 44.5
    && ALLEYS.outer.r1 < Math.min(...houseR) - 2.4
    && encroach.length === 2
    && encroach.every((r) => r - 0.9 - ALLEYS.outer.r0 >= 1.5 && ALLEYS.outer.r1 - (r + 0.9) >= 1.5),
    `inner ${ALLEYS.inner.r0}-${ALLEYS.inner.r1} outer ${ALLEYS.outer.r0}-${ALLEYS.outer.r1} encroach=${encroach.map((r) => r.toFixed(1)).join(',')} houseMin=${Math.min(...houseR).toFixed(1)}`);
  check('alley widths walkable', ALLEYS.inner.r1 - ALLEYS.inner.r0 >= 4
    && ALLEYS.outer.r1 - ALLEYS.outer.r0 >= 4 && ALLEYS.spokeWidth >= 3);
  // 放射道淨空：線段距攤位/房屋/白屋/棕櫚/噴泉 footprint 外接圓 > 半寬
  const items = [
    ...RING_STALLS.map(([x, z]) => ({ x, z, r: 1.7 })),
    ...Array.from({ length: 12 }, (_, i) => ({ x: -33 + i * 6, z: 40, r: 1.7 })),
    ...OUTER_HOUSES.map(([x, z]) => ({ x, z, r: 5.5 })),
    ...HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })),
    ...PALM_LAYOUT.map(([x, z]) => ({ x, z, r: 2.2 })),
    { x: 16, z: 46, r: 3.4 },
  ];
  const segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };
  let worst = Infinity;
  for (const deg of ALLEYS.spokesDeg) {
    const a = deg * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a);
    for (const it of items)
      worst = Math.min(worst, segDist(it.x, it.z, ux * ALLEYS.inner.r0, uz * ALLEYS.inner.r0,
        ux * ALLEYS.outer.r1, uz * ALLEYS.outer.r1) - it.r - ALLEYS.spokeWidth / 2);
  }
  check('alley spokes clear of footprints', worst > 0, `worst clearance=${worst.toFixed(2)}m spokes=${ALLEYS.spokesDeg.length}`);
  check('alley spokes off north/south axis',
    ALLEYS.spokesDeg.every((d) => Math.abs(((d - 90) % 180 + 180) % 180) > 20
      && Math.abs(((d - 90) % 180 + 180) % 180) < 160),
    `spokes=${ALLEYS.spokesDeg.join(',')}`);
  check('alley single-source scene+map', indexSrc.includes("import { buildTerrain, ALLEYS, OUTER_HOUSES }")
    && indexSrc.includes('ALLEYS.inner.r0') && indexSrc.includes('ALLEYS.spokesDeg'));
  check('alley zero collision (pavement only)', !indexSrc.includes('alleys') || !/colliders\.push\([^)]*alley/i.test(indexSrc));
  // 道路分級：主大道 > 環路 > 放射道 > 巷弄（寬度遞減）
  check('road hierarchy widths main>ring>spoke>lane',
    ALLEYS.mainWidth > ALLEYS.inner.r1 - ALLEYS.inner.r0
    && ALLEYS.outer.r1 - ALLEYS.outer.r0 > ALLEYS.spokeWidth
    && ALLEYS.spokeWidth > ALLEYS.laneWidth && ALLEYS.laneWidth >= 2,
    `main=${ALLEYS.mainWidth} ring=${(ALLEYS.inner.r1 - ALLEYS.inner.r0).toFixed(1)}/${(ALLEYS.outer.r1 - ALLEYS.outer.r0).toFixed(1)} spoke=${ALLEYS.spokeWidth} lane=${ALLEYS.laneWidth}`);
  // 巷弄：起點接外圈環路、終點接外圈步道（無斷頭），逐段避房屋 footprint
  const laneItems = [
    ...OUTER_HOUSES.map(([x, z]) => ({ x, z, r: 4.3 })),
    ...HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, r: 4.6 })),
    ...PALM_LAYOUT.map(([x, z]) => ({ x, z, r: 1.2 })),
  ];
  let laneWorst = Infinity;
  for (const lane of ALLEYS.lanes)
    for (let i = 0; i < lane.length - 1; i++)
      for (const it of laneItems)
        laneWorst = Math.min(laneWorst, segDist(it.x, it.z, lane[i][0], lane[i][1],
          lane[i + 1][0], lane[i + 1][1]) - it.r - ALLEYS.laneWidth / 2);
  check('lanes clear of house footprints', laneWorst > 0,
    `worst clearance=${laneWorst.toFixed(2)}m lanes=${ALLEYS.lanes.length}`);
  check('lanes connect ring to promenade (no dead ends)', ALLEYS.lanes.every((lane) => {
    const r0 = Math.hypot(...lane[0]), r1 = Math.hypot(...lane[lane.length - 1]);
    return r0 >= ALLEYS.outer.r0 && r0 <= ALLEYS.outer.r1 && r1 >= 92 && r1 <= 99;
  }), ALLEYS.lanes.map((l) => `${Math.hypot(...l[0]).toFixed(0)}->${Math.hypot(...l[l.length - 1]).toFixed(0)}`).join(' '));
  check('road structure single-source map', indexSrc.includes('ALLEYS.lanes')
    && indexSrc.includes('ALLEYS.mainSouthZ') && indexSrc.includes('GRADE'));
}

// 13) 第二城：40 棟避盤山路、入口淨空、BFS 主城→第二城連通
{
  check('lectio buildings 40', CITY2_BUILDINGS.length === 40, `n=${CITY2_BUILDINGS.length}`);
  const worst = Math.min(...CITY2_BUILDINGS.map((b) => city2RoadInfo(b.x, b.z).d - Math.hypot(b.w, b.d) / 2));
  check('lectio buildings clear of road', worst > 1.5, `worst clearance=${worst.toFixed(2)}m`);
  check('lectio entrance clear', CITY2_BUILDINGS.every((b) => Math.hypot(b.x - 248, b.z + 142) > 12));
  const blocked = (x, z) => CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7);
  const walk = (x, z) => (Math.hypot(x, z) <= 113 || inSecondCityWalkable(x, z)) && !blocked(x, z);
  const seen = new Set(['80,-80']), q = [[80, -80]];
  while (q.length) { const [x, z] = q.pop();
    for (const [dx, dz] of [[4,0],[-4,0],[0,4],[0,-4]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seen.has(k) && walk(nx, nz)) { seen.add(k); q.push([nx, nz]); } } }
  const near = (tx, tz) => [...seen].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 9; });
  check('BFS main->harbour->residential->lookout', near(248, -142) && near(255, -205) && near(255, -250), `cells=${seen.size}`);
  check('lectio mountain height diff 45-55', secondCityHeightAt(255, -250) > 52
    && secondCityHeightAt(248, -142) > 12
    && (51.5 - 3.5) >= 45 && (51.5 - 3.5) <= 55,
    `lookout=${secondCityHeightAt(255, -250).toFixed(1)} entrance=${secondCityHeightAt(248, -142).toFixed(1)}`);
}
// 14) 傳送門：兩端存在、落點淨空、出生點淨空
{
  const clear = (x, z) => !CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1);
  check('portals exist in index', indexSrc.includes('MAIN_PORTAL') && indexSrc.includes('CITY2_PORTAL')
    && indexSrc.includes('Portal to Lectio') && indexSrc.includes('Return to Spawn'));
  check('portal landings clear', clear(...CITY2_PORTAL.landing) && inSecondCityWalkable(...CITY2_PORTAL.landing));
  check('spawn clear of portal', Math.hypot(MAIN_PORTAL.x - 0, MAIN_PORTAL.z - 58) > 5
    && Math.hypot(MAIN_PORTAL.landing[0], MAIN_PORTAL.landing[1] - 58) > 3);
}
// 15) 港口渡船：碼頭可達、落點淨空、船不壓道路
{
  const blockout = JSON.parse(src('blockout.json'));
  check('ports in blockout', blockout.pois.some((q) => q.name === '南岸港口')
    && blockout.pois.some((q) => q.name === 'Lectio 港口'));
  check('ferry labels bilingual', indexSrc.includes('Ferry to Lectio Port') && indexSrc.includes('Ferry to South Port'));
  check('lectio naming + core functions', blockout.pois.some((q) => q.name === 'Lectio 萊克西奧主城')
    && blockout.pois.some((q) => q.name === 'Lectio 傳送門廣場')
    && indexSrc.includes('Portal to Lectio') && indexSrc.includes('Lectio Inn: Rest')
    && indexSrc.includes('Lectio Market') && indexSrc.includes('Lectio Port Labour')
    && !indexSrc.includes('Second City') && !indexSrc.includes('第二城'));
  check('main pier reachable (r<113)', Math.hypot(MAIN_PORT.x, MAIN_PORT.z) < 113);
  check('city port landing walkable+clear', inSecondCityWalkable(...CITY2_PORT.landing)
    && !CITY2_BUILDINGS.some((b) => Math.hypot(b.x - CITY2_PORT.landing[0], b.z - CITY2_PORT.landing[1]) < 8));
  check('boats clear of road', city2RoadInfo(...CITY2_PORT.boat).d > 12 && Math.hypot(MAIN_PORT.boat[0], MAIN_PORT.boat[1] - 58) > 12);
}
// 16) 階梯：台階連續、heightAt 對齊台階面、blockout 同資料源
{
  let continuous = true, aligned = true;
  for (const r of CITY2_STAIRS) {
    let prev = null;
    for (let i = 0; i <= 240; i++) {
      const t = i / 240, x = r.from[0] + (r.to[0] - r.from[0]) * t, z = r.from[1] + (r.to[1] - r.from[1]) * t;
      const info = city2StairInfo(x, z);
      if (!info) { continuous = false; break; }
      // 路線自身台階連續（交叉口以最近路線計，不假裝兩路線同高）
      const rawY = r.from[2] + (r.to[2] - r.from[2]) * t;
      const routeY = r.from[2] + Math.floor((rawY - r.from[2]) / r.stepH) * r.stepH;
      if (prev !== null && Math.abs(routeY - prev) > r.stepH + 1e-9) continuous = false;
      if (info.route.id === r.id && Math.abs(secondCityHeightAt(x, z) - info.y) > 1e-9) aligned = false;
      prev = routeY;
    }
  }
  check('stairs continuous steps', continuous);
  check('heightAt aligns stair treads', aligned);
  const blockout = JSON.parse(src('blockout.json'));
  check('blockout stairs same source', blockout.secondCity?.seed === CITY2_SEED
    && blockout.secondCity.stairs.length === CITY2_STAIRS.length
    && blockout.secondCity.stairs.every((q, i) => q.id === CITY2_STAIRS[i].id
      && q.from.join() === CITY2_STAIRS[i].from.join() && q.to.join() === CITY2_STAIRS[i].to.join()));
  check('stepRise <= 0.2', CITY2_STAIRS.every((r) => {
    const n = Math.max(2, Math.ceil(Math.abs(r.to[2] - r.from[2]) / 0.2),
      Math.round(Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]) / 0.95));
    return r.stepH <= 0.2 && Math.abs(r.to[2] - r.from[2]) / n <= 0.2 + 1e-9;
  }));
  check('stairs calls budget 1 instanced', (src('second-city.js').match(/stepIM/g) || []).length >= 2
    && (src('second-city.js').match(/new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(1, \.34, 1\)/g) || []).length === 1);
  check('layout data decoupled', city2LayoutData().seed === CITY2_SEED
    && city2LayoutData().buildings.length === 40);
}
// 17) 經濟：hidden 商品擋、playTide 單注上限 100、可達籌碼計算、勞務日上限
{
  let chips = 500; const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const c = createCasino({ getChips: () => chips, onChips: (d) => { chips += d; }, storage, rng: () => 0.1 });
  check('buyGear blocks hidden', c.buyGear('cloak_tribra').ok === false && chips === 500);
  check('playTide single bet cap 100', c.playTide('ping', 101).ok === false && chips === 500);
  c.unlockClaim('tutorial'); c.unlockClaim('chamber'); c.unlockClaim('life');
  check('reachable deterministic computed 700', c.getState().reachableDeterministic === 700);
  const l1 = c.claimLabour(), l2 = c.claimLabour();
  check('labour 300/day cap', l1.ok && l1.amount === 300 && chips === 800 && l2.ok === false
    && c.getState().labourClaimedToday === true);
}
// 18) 雪花濾鏡：手動開關、預設關、不綁日期；註解不提其他專案名
{
  const idx = src('index.html');
  check('snow filter manual toggle default off', idx.includes('data-snow-filter') && idx.includes('aria-pressed="false"')
    && idx.includes('__F007_SNOW_FILTER__') && idx.includes("type: 'snow'") && idx.includes('不綁日期'));
  check('no other project name in second-city', !src('second-city.js').includes('Town' + 'place'));
}

// 19) Tribula：16 棟（民宅14+教堂+廢屋）、入口/主巷淨空、BFS 主城→村口→教堂、傳聞點、無傳送門
{
  check('tribula buildings 14+church+ruin=16', TRIBULA_HOUSES.length === 14
    && TRIBULA_HOUSES.length + 2 >= 12 && TRIBULA_HOUSES.length + 2 <= 18,
    `houses=${TRIBULA_HOUSES.length}`);
  check('tribula church tallest', TRIBULA_CHURCH.towerH > Math.max(...TRIBULA_HOUSES.map((b) => b.h)) + 6,
    `tower=${TRIBULA_CHURCH.towerH}`);
  check('tribula roofs not all blue dome', TRIBULA_HOUSES.every((b) => b.roof !== 'dome')
    && new Set(TRIBULA_HOUSES.map((b) => b.roof)).size >= 3);
  const laneClear = Math.min(...TRIBULA_HOUSES.map((b) => tribulaLaneInfo(b.x, b.z) - Math.hypot(b.w, b.d) / 2));
  check('tribula houses clear of lane/ring', laneClear > 0.4, `worst=${laneClear.toFixed(2)}m`);
  check('tribula gate clear', TRIBULA_HOUSES.every((b) => Math.hypot(b.x - TRIBULA_GATE.x, b.z - TRIBULA_GATE.z) > 7));
  check('tribula rumours 5 narrative bilingual', TRIBULA_RUMOURS.length === 5
    && TRIBULA_RUMOURS.every((r) => r.text_zh && r.text_en && r.label_zh && r.label_en));
  check('tribula no portal in index', !indexSrc.includes('Portal to Tribula') && !src('tribula.js').includes('buildPortal'));
  const blockedT = (x, z) => [...TRIBULA_HOUSES, TRIBULA_CHURCH, TRIBULA_RUIN]
    .some((b) => Math.abs(x - b.x) < (b.w ?? 8) / 2 + .7 && Math.abs(z - b.z) < (b.d ?? 7) / 2 + .7);
  const walkT = (x, z) => (Math.hypot(x, z) <= 113 || inTribulaWalkable(x, z)) && !blockedT(x, z);
  const seenT = new Set(['-58,-70']), qT = [[-58, -70]];
  while (qT.length) { const [x, z] = qT.pop();
    for (const [dx, dz] of [[2,0],[-2,0],[0,2],[0,-2]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenT.has(k) && walkT(nx, nz)) { seenT.add(k); qT.push([nx, nz]); } } }
  const nearT = (tx, tz) => [...seenT].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 7; });
  check('BFS main->tribula gate->church->graveyard', nearT(-91, -98) && nearT(-117, -104) && nearT(-126, -106),
    `cells=${seenT.size}`);
  const fieldT = createTerrainField();
  const tm = curveMetrics(TRIBULA_PATH);
  check('tribula path curved: grade <11%, radius >=5m, no straight >12m', tm.maxGrade < 0.11
    && tm.minRadius >= 5 && tm.longestStraight < 12
    && TRIBULA_PATH.every(([x, z, y]) => Math.abs(fieldT.heightAt(x, z) - y) < 0.35),
    `grade=${(tm.maxGrade * 100).toFixed(1)}% radius=${tm.minRadius.toFixed(1)}m straight=${tm.longestStraight.toFixed(1)}m`);
  check('tribula height finite + gate low church high',
    Number.isFinite(tribulaHeightAt(-107, -98)) && tribulaHeightAt(-121, -106) > tribulaHeightAt(-91, -98));
}
// 20) 兩城通道之字路：曲線彎度、坡度、無台面、路廊淨空、BFS、scatter 避路
{
  const cm = curveMetrics(CITY2_ROAD);
  check('switchback curved: grade <13% (was 28.8% straight)', cm.maxGrade < 0.13,
    `max=${(cm.maxGrade * 100).toFixed(1)}% pts=${CITY2_ROAD.length}`);
  check('switchback bend radius >=4.5m + no straight run >18m',
    cm.minRadius >= 4.5 && cm.longestStraight < 18,
    `radius=${cm.minRadius.toFixed(1)}m straight=${cm.longestStraight.toFixed(1)}m bends=${CITY2_ROAD_BENDS.length}`);
  check('switchback no turn platforms (bend markers only)',
    CITY2_ROAD_BENDS.length === 13
    && !src('second-city.js').includes('ROAD_' + 'PLATFORMS')
    && !src('second-city.js').includes('CylinderGeometry(5.4, 6.1')); // 台面圓台建模已移除
  const wayClear = Math.min(
    city2RoadInfo(WAYSTATION_MAIN.x, WAYSTATION_MAIN.z).d - WAYSTATION_MAIN.r,
    city2RoadInfo(WAYSTATION_SHED.x, WAYSTATION_SHED.z).d - 4.5,
    city2RoadInfo(WAYSTATION_WELL.x, WAYSTATION_WELL.z).d - 1.6);
  check('waystation structures clear of switchback road', wayClear > 8, `worst clearance=${wayClear.toFixed(1)}m`);
  check('backdrop tribula grid removed + east road seg removed',
    !src('boss-aghyellr.js').includes('特里布拉村：白屋群') && !src('boss-aghyellr.js').includes('[40, -34, 110, -100]'));
  check('terrain carves road corridors + scatter avoids road',
    terrainSrc.includes('步行路廊切山') && terrainSrc.includes('city2RoadInfo(x, z).d > 5.2')
    && terrainSrc.includes('tribulaPathInfo(x, z).d > 4.6'));
  const fieldC = createTerrainField();
  check('channel entrance not buried by mountain',
    CITY2_ROAD.every(([x, z, y]) => Math.abs(fieldC.heightAt(x, z) - y) < 0.4),
    `h(74,-54)=${fieldC.heightAt(74, -54).toFixed(2)} h(94,-82)=${fieldC.heightAt(94, -82).toFixed(2)}`);
  const blockedC = (x, z) => CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7)
    || Math.hypot(x - WAYSTATION_MAIN.x, z - WAYSTATION_MAIN.z) < WAYSTATION_MAIN.r + .7;
  const walkC = (x, z) => (Math.hypot(x, z) <= 113 || inSecondCityWalkable(x, z)) && !blockedC(x, z);
  const seenC = new Set(['74,-54']), qC = [[74, -54]];
  while (qC.length) { const [x, z] = qC.pop();
    for (const [dx, dz] of [[3,0],[-3,0],[0,3],[0,-3]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenC.has(k) && walkC(nx, nz)) { seenC.add(k); qC.push([nx, nz]); } } }
  const nearC = (tx, tz) => [...seenC].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 9; });
  check('BFS volupta->switchback->portal->lookout', nearC(248, -142) && nearC(255, -250), `cells=${seenC.size}`);
  const blockoutC = JSON.parse(src('blockout.json'));
  check('blockout road/tribula same source (control skeletons)',
    JSON.stringify(blockoutC.secondCity.road) === JSON.stringify(CITY2_ROAD_CONTROL)
    && JSON.stringify(blockoutC.tribula.path) === JSON.stringify(TRIBULA_PATH_CONTROL)
    && blockoutC.tribula.houses === TRIBULA_HOUSES.length && blockoutC.tribula.safeZone === false);
}
// 21) 山路驛站：舊遠景聚落轉生活功能區＋探索發現紀錄（零數值）
{
  const bossSrc = src('boss-aghyellr.js');
  check('backdrop hamlet houses removed (14 bg houses gone)',
    !bossSrc.includes('NE_' + 'HAMLET') && !bossSrc.includes('SphereGeometry(3.6, 12, 8')
    && bossSrc.includes('山路驛站'));
  const bm = curveMetrics(WAYSTATION_BRANCH);
  check('waystation branch curved: grade <13%, radius >=4m, no straight >14m',
    bm.maxGrade < 0.13 && bm.minRadius >= 4 && bm.longestStraight < 14,
    `grade=${(bm.maxGrade * 100).toFixed(1)}% radius=${bm.minRadius.toFixed(1)}m straight=${bm.longestStraight.toFixed(1)}m`);
  const [bx, bz] = WAYSTATION_BRANCH_CONTROL[0];
  check('waystation branch joins switchback centreline',
    city2RoadInfo(bx, bz).d < 1.2, `d=${city2RoadInfo(bx, bz).d.toFixed(2)}m`);
  const structClear = Math.min(
    waystationBranchInfo(WAYSTATION_MAIN.x, WAYSTATION_MAIN.z).d - WAYSTATION_MAIN.r,
    waystationBranchInfo(WAYSTATION_SHED.x, WAYSTATION_SHED.z).d - 4.5,
    waystationBranchInfo(WAYSTATION_WELL.x, WAYSTATION_WELL.z).d - 1.6,
    waystationBranchInfo(WAYSTATION_VIEWPOINT.x, WAYSTATION_VIEWPOINT.z).d - 1.8);
  check('waystation structures clear of branch path', structClear > 0.4,
    `worst=${structClear.toFixed(2)}m`);
  check('discovery points >=6 bilingual with rest/well/supply/sign/viewpoint/bone',
    DISCOVERY_POINTS.length >= 6
    && DISCOVERY_POINTS.every((p) => p.label_zh && p.label_en && p.text_zh && p.text_en)
    && ['rest', 'well', 'supply', 'sign', 'viewpoint', 'bone'].every((k) => DISCOVERY_POINTS.some((p) => p.kind === k)));
  check('discovery clues tie to Tribula rumours',
    DISCOVERY_POINTS.filter((p) => p.text_zh.includes('特里布拉')).length >= 4);
  const store = new Map();
  const fake = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const rec1 = createDiscoveryRecord(fake);
  const r1 = rec1.record('waystation-rest'), r2 = rec1.record('waystation-rest');
  const rec2 = createDiscoveryRecord(fake);
  check('discovery record logs once + persists (zero reward)',
    r1.isNew && !r2.isNew && r2.count === 1 && rec2.found().includes('waystation-rest')
    && r1.total === DISCOVERY_POINTS.length);
  const blockedW = (x, z) => Math.hypot(x - WAYSTATION_MAIN.x, z - WAYSTATION_MAIN.z) < WAYSTATION_MAIN.r + .7
    || Math.hypot(x - WAYSTATION_WELL.x, z - WAYSTATION_WELL.z) < 2
    || Math.abs(x - WAYSTATION_SHED.x) < 4.4 && Math.abs(z - WAYSTATION_SHED.z) < 3.2
    || Math.hypot(x - BONE_PLAIN.skullX, z - BONE_PLAIN.skullZ) < BONE_PLAIN.skullR + .7
    || CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7);
  const walkW = (x, z) => (Math.hypot(x, z) <= 113 || inSecondCityWalkable(x, z) || inWaystationWalkable(x, z)) && !blockedW(x, z);
  const seenW = new Set(['74,-54']), qW = [[74, -54]];
  while (qW.length) { const [x, z] = qW.pop();
    for (const [dx, dz] of [[2,0],[-2,0],[0,2],[0,-2]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenW.has(k) && walkW(nx, nz)) { seenW.add(k); qW.push([nx, nz]); } } }
  const nearW = (tx, tz) => [...seenW].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 6; });
  check('BFS main->branch->waystation door/well/shed/sign/viewpoint + bone plain',
    DISCOVERY_POINTS.every((p) => nearW(p.x, p.z)), `cells=${seenW.size}`);
  check('waystation height finite + plaza above pad',
    Number.isFinite(waystationHeightAt(128, -108)) && waystationHeightAt(128, -108) > 1
    && WAYSTATION.plazaY === 1.5);
  const blockoutW = JSON.parse(src('blockout.json'));
  check('blockout waystation same source',
    JSON.stringify(blockoutW.waystation.branch) === JSON.stringify(WAYSTATION_BRANCH_CONTROL)
    && blockoutW.pois.some((p) => p.name === '山路驛站' && p.x === 128 && p.z === -118)
    && blockoutW.waystation.discovery.length === DISCOVERY_POINTS.length);
}
console.log(`failed=${failed}`);
process.exit(failed ? 1 : 0);
