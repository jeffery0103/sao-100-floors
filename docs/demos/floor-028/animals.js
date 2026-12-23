// 第 028 層的森林與草原動物（第四階段，2026-12）【本計畫原創】：
// 紅鹿（林間空地的鹿群，一頭公鹿帶角）、野兔（草原，跳著逃）、狐狸（林緣與草原，小跑、坐下）、
// 野豬（林內；平時拱地，靠太近會噴氣警告後衝撞，被砍就反擊，打倒掉皮與獠牙）、
// 松鼠（林緣樹幹上，有人靠近就往上爬）、烏鴉（草原地上啄食，被驚起後繞一圈落到別處）、
// 貓頭鷹（夜裡停在枯立木頂，頭跟著玩家轉、眼睛反光）、溪魚（水面下的影子，偶爾竄一下）。
// 每隻都是程序化的分件模型（車削的軀幹、錐形的腿與頭，不用球體或膠囊充當身體），頂點色上色；
// 腿、頭、尾、翅膀各自是一個樞紐，用相位擺動。遠處的動物不更新、太遠就隱藏。
// 鹿、兔、狐、烏鴉會被玩家（跑步或氣味重時距離加大）和狼群驚跑。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, waterLevelAt, surfaceAt, inTown, FOREST, GLADE, POND, STREAM, forestK, forestClear, CABINS } from './world.js';
import { USE_TRIPO, deerModelFactory } from './tripo-models.js';

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V2 = (a, b) => new THREE.Vector2(a, b);

// ---------------- 幾何小工具（全部帶頂點色） ----------------
function paint(g, col) {
  const gg = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(gg.attributes)) if (k !== 'position' && k !== 'normal') gg.deleteAttribute(k);
  const c = new THREE.Color(col), n = gg.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  gg.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!gg.attributes.normal) gg.computeVertexNormals();
  return gg;
}
/** 腹部顏色：y 低於 yCut 的頂點改成 belly 色（軀幹下緣較淺）。 */
function belly(g, yCut, col) {
  const c = new THREE.Color(col), p = g.attributes.position, a = g.attributes.color;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < yCut) a.setXYZ(i, c.r, c.g, c.b);
  return g;
}
/** 軀幹：沿 z 軸車削的輪廓（[z, 半徑] 由尾到頭），再壓扁成橢圓截面。 */
function torso(prof, sy = 1, sx = 0.85, seg = 10) {
  const g = new THREE.LatheGeometry(prof.map(([z, r]) => V2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) * sx); p.setY(i, p.getY(i) * sy); }
  g.computeVertexNormals();
  return g;
}
const cyl = (r0, r1, h, seg = 6) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(0, -h / 2, 0); return g; };   // 從原點往下長（腿）
const cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const M = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return g; };
const merge = (list) => mergeGeometries(list);

// ---------------- 各物種的分件 ----------------
// 每個物種回傳 { body, head:{geo, at}, legs:[{geo, at}], tail:{geo, at}, wings? }；座標以腳底為 y=0、面向 +z。
const SPECIES = {
  deer(stag) {
    const coat = stag ? 0x7a4a2a : 0x8a5a34, pale = 0xd8c4a0, dark = 0x2a1c14;
    const body = belly(paint(torso([[-0.62, 0.05], [-0.56, 0.2], [-0.38, 0.28], [0, 0.29], [0.3, 0.31], [0.5, 0.27], [0.62, 0.12]], 1.05, 0.74, 12), coat), -0.13, pale);
    M(body, 0, 1.12, 0);
    const rump = paint(M(new THREE.CircleGeometry(0.17, 10), 0, 1.15, -0.6, 0, Math.PI, 0), 0xefe6d6);   // 白色臀斑
    const neckG = new THREE.CylinderGeometry(0.085, 0.14, 0.58, 7); neckG.translate(0, 0.29, 0); const neck = paint(M(neckG, 0, -0.08, -0.08, 0.8), coat);   // 從肩部往前上方伸到頭
    const skull = paint(torso([[-0.04, 0.09], [0.08, 0.11], [0.22, 0.08], [0.36, 0.045], [0.4, 0.0]], 1.0, 0.8, 8), coat);
    M(skull, 0, 0.42, 0.36, 0.35);
    const nose = paint(M(cone(0.03, 0.05, 5), 0, 0.29, 0.71, Math.PI / 2), dark);
    const ears = [-1, 1].map((sx) => paint(M(cone(0.05, 0.2, 5), sx * 0.1, 0.52, 0.28, -0.3, 0, sx * -1.0, 1, 1, 0.45), coat));
    const parts = [neck, skull, nose, ...ears];
    if (stag) for (const sx of [-1, 1]) {                         // 鹿角：主幹往上往後，三個分叉
      const beam = paint(M(cyl(0.025, 0.015, 0.7, 5), 0, 0, 0, -2.6, 0, sx * 0.4), 0x6a5a44); M(beam, sx * 0.07, 0.55, 0.32);
      parts.push(beam);
      for (const [h, a] of [[0.18, 0.5], [0.38, 0.9], [0.55, 0.6]]) { const t = paint(M(cyl(0.015, 0.008, 0.26, 4), 0, 0, 0, -2.0 + a, 0, sx * 0.2), 0x7a6a54); M(t, sx * (0.07 + h * 0.28), 0.55 + h * 0.7, 0.32 - h * 0.35); parts.push(t); }
    }
    const head = { geo: merge(parts), at: [0, 1.25, 0.5] };
    const leg = (fr) => merge([paint(cyl(fr ? 0.065 : 0.085, 0.04, 0.55, 6), coat), paint(M(cyl(0.035, 0.025, 0.55, 5), 0, -0.55, fr ? 0 : -0.04), coat), paint(M(cyl(0.03, 0.035, 0.06, 5), 0, -1.08, 0), dark)]);
    const legs = [[-0.13, 0.42, 1], [0.13, 0.42, 1], [-0.14, -0.45, 0], [0.14, -0.45, 0]].map(([x, z, fr]) => ({ geo: leg(fr), at: [x, 1.12, z] }));
    const tail = { geo: paint(M(cone(0.05, 0.16, 5), 0, -0.07, 0, Math.PI), 0xefe6d6), at: [0, 1.22, -0.62] };
    return { body: merge([body, rump]), head, legs, tail, H: 1.25 };
  },
  boar() {
    const coat = 0x3a3028, dark = 0x221c18, tusk = 0xe8e0cc;
    const body = paint(torso([[-0.55, 0.08], [-0.45, 0.26], [-0.15, 0.34], [0.2, 0.37], [0.42, 0.33], [0.55, 0.2]], 1.15, 0.82), coat);
    M(body, 0, 0.68, 0);
    const mane = paint(M(new THREE.BoxGeometry(0.06, 0.12, 0.8), 0, 1.08, 0.1), dark);   // 背上的鬃
    const skull = paint(torso([[-0.05, 0.22], [0.12, 0.2], [0.3, 0.13], [0.45, 0.08], [0.48, 0.0]], 1.0, 0.9, 8), coat);
    const snout = paint(M(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 8), 0, 0, 0.49, Math.PI / 2), 0x5a4038);
    const tusks = [-1, 1].map((sx) => paint(M(cone(0.022, 0.16, 5), sx * 0.08, 0.04, 0.4, -0.5, 0, sx * -0.5), tusk));
    const ears = [-1, 1].map((sx) => paint(M(cone(0.06, 0.14, 4), sx * 0.12, 0.18, 0.02, -0.5, 0, sx * -0.6, 1, 1, 0.5), dark));
    const head = { geo: merge([skull, snout, ...tusks, ...ears]), at: [0, 0.72, 0.5] };
    const leg = () => merge([paint(cyl(0.07, 0.045, 0.3, 6), coat), paint(M(cyl(0.045, 0.035, 0.28, 5), 0, -0.3, 0), dark)]);
    const legs = [[-0.15, 0.32], [0.15, 0.32], [-0.15, -0.36], [0.15, -0.36]].map(([x, z]) => ({ geo: leg(), at: [x, 0.58, z] }));
    const tail = { geo: paint(M(cyl(0.02, 0.01, 0.22, 4), 0, 0, 0, 0.4), dark), at: [0, 0.82, -0.56] };
    return { body: merge([body, mane]), head, legs, tail, H: 0.95 };
  },
  fox() {
    const coat = 0xb8582a, pale = 0xeee4d2, dark = 0x2a1c16;
    const body = belly(paint(torso([[-0.36, 0.05], [-0.28, 0.12], [0, 0.14], [0.2, 0.13], [0.34, 0.07]], 1.0, 0.8), coat), -0.06, pale);
    M(body, 0, 0.42, 0);
    const skull = belly(paint(torso([[-0.04, 0.08], [0.06, 0.09], [0.16, 0.05], [0.26, 0.02], [0.28, 0.0]], 1.0, 0.95, 8), coat), -0.02, pale);
    const ears = [-1, 1].map((sx) => paint(M(cone(0.05, 0.12, 4), sx * 0.06, 0.1, 0.0, -0.15, 0, sx * -0.3, 1, 1, 0.5), dark));
    const nose = paint(M(cone(0.015, 0.03, 4), 0, 0, 0.29, Math.PI / 2), dark);
    const head = { geo: merge([skull, ...ears, nose]), at: [0, 0.5, 0.36] };
    const leg = () => merge([paint(cyl(0.035, 0.022, 0.22, 5), coat), paint(M(cyl(0.02, 0.016, 0.2, 4), 0, -0.22, 0), dark)]);
    const legs = [[-0.07, 0.22], [0.07, 0.22], [-0.07, -0.24], [0.07, -0.24]].map(([x, z]) => ({ geo: leg(), at: [x, 0.42, z] }));
    const brush = belly(paint(torso([[-0.5, 0.0], [-0.44, 0.06], [-0.25, 0.08], [-0.05, 0.05], [0, 0.03]], 1, 1, 7), coat), -10, coat);
    { const p = brush.attributes.position, a = brush.attributes.color, w = new THREE.Color(pale); for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.42) a.setXYZ(i, w.r, w.g, w.b); }   // 白色尾尖
    const tail = { geo: brush, at: [0, 0.44, -0.33] };
    return { body, head, legs, tail, H: 0.55 };
  },
  hare() {
    const coat = 0x8a6e50, pale = 0xd8ccb8;
    const body = belly(paint(torso([[-0.18, 0.04], [-0.12, 0.11], [0.02, 0.12], [0.14, 0.08], [0.2, 0.02]], 1.15, 0.8), coat), -0.04, pale);
    M(body, 0, 0.2, 0, -0.25);
    const skull = paint(torso([[-0.03, 0.05], [0.04, 0.06], [0.1, 0.035], [0.13, 0.0]], 1, 0.85, 7), coat);
    const ears = [-1, 1].map((sx) => paint(M(cone(0.025, 0.2, 4), sx * 0.03, 0.12, -0.02, -0.35, 0, sx * -0.15, 1, 1, 0.45), coat));
    const head = { geo: merge([skull, ...ears]), at: [0, 0.3, 0.18] };
    const hind = () => paint(M(cyl(0.04, 0.025, 0.2, 5), 0, 0, 0.04, 0.6), coat);
    const fore = () => paint(cyl(0.02, 0.015, 0.16, 4), coat);
    const legs = [[-0.05, 0.12, fore], [0.05, 0.12, fore], [-0.06, -0.1, hind], [0.06, -0.1, hind]].map(([x, z, f]) => ({ geo: f(), at: [x, 0.16, z] }));
    const tail = { geo: paint(M(cone(0.035, 0.05, 5), 0, 0, 0, -Math.PI / 2), 0xf2ede4), at: [0, 0.24, -0.2] };
    return { body, head, legs, tail, H: 0.35 };
  },
  crow() {
    const black = 0x141418, sheen = 0x22242e;
    const body = paint(torso([[-0.16, 0.0], [-0.1, 0.05], [0.04, 0.07], [0.12, 0.05], [0.16, 0.0]], 1, 0.85, 8), black);
    M(body, 0, 0.16, 0, -0.3);
    const tailG = paint(M(new THREE.PlaneGeometry(0.1, 0.16), 0, 0, -0.08, -Math.PI / 2 - 0.3), black);
    const skull = paint(torso([[-0.03, 0.04], [0.03, 0.045], [0.06, 0.02], [0.11, 0.0]], 1, 0.9, 6), sheen);
    const beak = paint(M(cone(0.015, 0.06, 4), 0, 0, 0.1, Math.PI / 2), 0x2a2a2a);
    const head = { geo: merge([skull, beak]), at: [0, 0.24, 0.12] };
    const leg = () => paint(cyl(0.006, 0.006, 0.1, 3), 0x2a2a2a);
    const legs = [[-0.025, 0.0], [0.025, 0.0]].map(([x, z]) => ({ geo: leg(), at: [x, 0.1, z] }));
    const wing = (sx) => { const g = new THREE.PlaneGeometry(0.32, 0.14); g.translate(sx * 0.16, 0, 0); g.rotateX(-Math.PI / 2); return paint(g, black); };
    return { body: merge([body, tailG]), head, legs, tail: null, wings: [-1, 1].map((sx) => ({ geo: wing(sx), at: [sx * 0.04, 0.2, 0.02] })), H: 0.3 };
  },
  owl() {
    const coat = 0x7a6248, pale = 0xc8b494;
    const body = belly(paint(torso([[-0.16, 0.0], [-0.1, 0.12], [0.04, 0.14], [0.14, 0.1], [0.18, 0.0]], 1, 0.95, 9), coat), 0.1, pale);
    M(body, 0, 0.2, 0, -1.35);
    const skull = paint(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 9), coat);
    const disk = paint(M(new THREE.CircleGeometry(0.1, 10), 0, 0, 0.11), pale);           // 臉盤
    const tufts = [-1, 1].map((sx) => paint(M(cone(0.025, 0.08, 4), sx * 0.07, 0.09, 0.02, -0.2, 0, sx * -0.3), coat));
    const beak = paint(M(cone(0.012, 0.035, 4), 0, -0.02, 0.12, Math.PI / 2), 0x3a3020);
    const head = { geo: merge([skull, disk, ...tufts, beak]), at: [0, 0.44, 0.02] };
    return { body, head, legs: [], tail: { geo: paint(M(new THREE.PlaneGeometry(0.1, 0.12), 0, -0.06, 0, 0.3), coat), at: [0, 0.08, -0.08] }, H: 0.5 };
  },
  squirrel() {
    const coat = 0x9a4a24, pale = 0xe8d8c0;
    const body = belly(paint(torso([[-0.09, 0.02], [-0.05, 0.05], [0.04, 0.05], [0.09, 0.02]], 1, 0.85, 7), coat), -0.02, pale);
    const skull = paint(M(torso([[-0.02, 0.03], [0.02, 0.035], [0.06, 0.0]], 1, 0.9, 6), 0, 0, 0.09), coat);
    const ears = [-1, 1].map((sx) => paint(M(cone(0.012, 0.035, 4), sx * 0.018, 0.035, 0.09), coat));
    const tail = paint(M(torso([[-0.2, 0.0], [-0.16, 0.05], [-0.06, 0.045], [0, 0.02]], 1, 1, 7), 0, 0.05, -0.06, 0.9), coat);
    return { body: merge([body, skull, ...ears, tail]), head: null, legs: [], tail: null, H: 0.15 };
  },
  fish() {
    const g = paint(torso([[-0.18, 0.0], [-0.12, 0.03], [0.04, 0.05], [0.12, 0.03], [0.16, 0.0]], 1.4, 0.45, 6), 0x2a3030);
    const fin = paint(M(new THREE.PlaneGeometry(0.08, 0.08), 0, 0, -0.2, 0, Math.PI / 2, Math.PI / 4), 0x2a3030);
    return { body: merge([g, fin]), head: null, legs: [], tail: null, H: 0.1 };
  }
};

// ---------------- 族群配置 ----------------
const KIND = {
  deer: { walk: 1.1, run: 9.5, alert: 24, home: 16, gait: 3.2, legAmp: 0.5 },
  boar: { walk: 1.0, run: 8.5, alert: 0, home: 14, gait: 4.0, legAmp: 0.5, hp: 1400 },
  fox: { walk: 1.6, run: 8.0, alert: 16, home: 30, gait: 5.5, legAmp: 0.6 },
  hare: { walk: 0.9, run: 7.5, alert: 11, home: 18, gait: 3.5, legAmp: 0.4 },
  crow: { walk: 0.4, run: 9.0, alert: 10, home: 20, gait: 6, legAmp: 0.3 },
  owl: {}, squirrel: {}, fish: {}
};

export function createAnimals(scene, { snagTops = [], birches = [], hooks = {} } = {}) {
  const rand = mulberry(9241);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc04a });
  const root = new THREE.Group(); root.name = 'animals'; scene.add(root);
  const geoCache = {};
  const list = [];

  function make(kind, x, z, opt = {}) {
    const key = kind + (opt.stag ? '-stag' : '');
    const P = geoCache[key] || (geoCache[key] = SPECIES[kind](opt.stag));
    const g = new THREE.Group();
    const shadow = kind === 'deer' || kind === 'boar' || kind === 'fox';   // 小動物不投影（省陰影貼圖的繪製）
    const add = (part) => { if (!part) return null; const pv = new THREE.Group(); pv.position.set(...part.at); const m = new THREE.Mesh(part.geo, mat); m.castShadow = shadow; pv.add(m); g.add(pv); return pv; };
    const body = new THREE.Mesh(P.body, mat); body.castShadow = shadow; g.add(body);
    const a = {
      kind, g, body, head: add(P.head), tail: add(P.tail), legs: (P.legs || []).map(add), wings: (P.wings || []).map(add),
      x, z, hx: x, hz: z, heading: rand() * 6.28, speed: 0, phase: rand() * 6, state: 'idle', t: 1 + rand() * 4, tx: x, tz: z, y: 0, fly: 0, H: P.H,
      hp: KIND[kind].hp || 0, maxHp: KIND[kind].hp || 0, name: { deer: opt.stag ? '紅鹿（公）' : '紅鹿', boar: '野豬', fox: '狐狸', hare: '野兔', crow: '烏鴉', owl: '貓頭鷹', squirrel: '松鼠', fish: '溪魚' }[kind], ...opt
    };
    if (kind === 'owl') {                                            // 夜裡反光的眼睛
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.022, 8), eyeMat); e.position.set(sx * 0.045, 0.01, 0.112); a.head.add(e); }
    }
    root.add(g); list.push(a);
    return a;
  }

  // 林間空地的鹿群（公鹿一頭）、林內另外兩頭
  for (let i = 0; i < 5; i++) make('deer', GLADE.pos[0] + (rand() - 0.5) * 12, GLADE.pos[1] + (rand() - 0.5) * 12, { stag: i === 0, homeX: GLADE.pos[0], homeZ: GLADE.pos[1] });
  for (const [x, z] of [[150, -20], [200, 60]]) make('deer', x, z, { homeX: x, homeZ: z });
  for (const [x, z] of [[176, -30], [204, -40], [140, 70]]) make('boar', x, z, { homeX: x, homeZ: z });
  for (const [x, z] of [[112, 60], [60, 88]]) make('fox', x, z, { homeX: x, homeZ: z });
  for (const [x, z] of [[30, 50], [-50, 40], [-70, -40], [70, 10], [-30, -30], [90, -70], [-100, 80], [20, 100]]) make('hare', x, z, { homeX: x, homeZ: z });
  // 林內的野兔：小木屋附近、林間空地邊、林緣（森林住民篇）
  for (const c of CABINS) for (let i = 0; i < 2; i++) { const a = rand() * 6.28, r = 11 + rand() * 5, x = c.pos[0] + Math.cos(a) * r, z = c.pos[1] + Math.sin(a) * r; make('hare', x, z, { homeX: x, homeZ: z }); }
  for (const [x, z] of [[GLADE.pos[0] + 14, GLADE.pos[1] - 6], [GLADE.pos[0] - 12, GLADE.pos[1] + 10], [130, 30], [150, 100], [200, -100]]) make('hare', x, z, { homeX: x, homeZ: z });
  for (let i = 0; i < 7; i++) make('crow', -40 + (rand() - 0.5) * 8, 60 + (rand() - 0.5) * 8, { homeX: -40, homeZ: 60 });
  snagTops.filter((t) => t.x < FOREST.x1 - 8 && Math.abs(t.z) < FOREST.z1 - 8).slice(0, 4).forEach((s) => { const o = make('owl', s.x, s.z, { perchY: s.y }); o.heading = rand() * 6.28; });
  [...birches.filter(([x]) => x < FOREST.x0 + 24).slice(0, 7), ...birches.filter(([x]) => x >= FOREST.x0 + 24).filter((_, i) => i % 6 === 0).slice(0, 14)].forEach(([x, z]) => { make('squirrel', x, z, { treeX: x, treeZ: z, climb: 1 + rand() * 1.5, side: rand() * 6.28 }); });
  for (let i = 0; i < 12; i++) { const k = 2 + Math.floor(rand() * 9), [ax, az] = STREAM[k], [bx, bz] = STREAM[k + 1], t = rand(); make('fish', ax + (bx - ax) * t, az + (bz - az) * t, { seg: k, segT: t, dir: rand() < 0.5 ? 1 : -1 }); }

  const ok = (x, z) => x > -122 && x < 232 && Math.abs(z) < 118 && !inTown(x, z) && surfaceAt(x, z) !== 'water';
  const pickTarget = (a, r) => { for (let i = 0; i < 12; i++) { const ang = rand() * 6.28, d = rand() * r, x = a.homeX + Math.cos(ang) * d, z = a.homeZ + Math.sin(ang) * d; if (ok(x, z) && (a.kind !== 'boar' || forestK(x, z) > 0.5)) { a.tx = x; a.tz = z; return; } } a.tx = a.homeX; a.tz = a.homeZ; };
  const turnTo = (a, ang, dt, rate = 4) => { let d = ang - a.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); a.heading += d * Math.min(1, dt * rate); };

  /** 威脅：玩家（跑步、氣味重時距離加大）與狼群。回傳最近威脅的 [x, z, d] 或 null。 */
  function threat(a, ctx) {
    const K = KIND[a.kind]; let best = null;
    if (ctx.playerActive) {
      const mult = (ctx.running ? 1.5 : 1) * (1 + Math.min(1, ctx.scent / 100) * 0.5) * (ctx.crouch ? 0.6 : 1);
      const d = Math.hypot(ctx.px - a.x, ctx.pz - a.z);
      if (d < K.alert * mult) best = [ctx.px, ctx.pz, d];
    }
    for (const w of ctx.wolves || []) { const d = Math.hypot(w.x - a.x, w.z - a.z); if (d < K.alert * 1.4 && (!best || d < best[2])) best = [w.x, w.z, d]; }
    return best;
  }

  function stepGround(a, dt, ctx) {
    const K = KIND[a.kind];
    const th = a.kind === 'boar' ? null : threat(a, ctx);
    a.t -= dt;
    if (th && a.state !== 'flee') { a.state = 'flee'; a.t = 3 + rand() * 3; if (a.kind === 'crow') { a.fly = 1; a.t = 5 + rand() * 4; } hooks.onStartle?.(a); }
    if (a.state === 'flee') {
      const src = th || [a.fx ?? a.x, a.fz ?? a.z];
      if (th) { a.fx = th[0]; a.fz = th[1]; }
      let ang = Math.atan2(a.x - src[0], a.z - src[1]) + (a.kind === 'hare' ? Math.sin(a.t * 5) * 0.6 : 0);
      const nx = a.x + Math.sin(ang) * 4, nz = a.z + Math.cos(ang) * 4;
      if (!ok(nx, nz)) ang += 1.6;
      turnTo(a, ang, dt, 6);
      a.speed += (K.run - a.speed) * Math.min(1, dt * 3);
      if (a.t <= 0 && !th) {
        if (a.kind === 'crow' && !ok(a.x, a.z)) a.t = 1;            // 烏鴉不落在城裡或水上，再飛一段
        else { a.state = 'idle'; a.t = 2 + rand() * 3; if (a.kind !== 'deer') { a.homeX = a.x; a.homeZ = a.z; } if (a.kind === 'crow') a.landing = 1; }
      }
    } else if (a.state === 'walk') {
      const d = Math.hypot(a.tx - a.x, a.tz - a.z);
      turnTo(a, Math.atan2(a.tx - a.x, a.tz - a.z), dt, 2.5);
      a.speed += (K.walk - a.speed) * Math.min(1, dt * 2);
      if (d < 0.8 || a.t <= 0) { a.state = rand() < 0.6 ? 'graze' : 'idle'; a.t = 3 + rand() * 7; }
    } else {
      a.speed *= Math.max(0, 1 - dt * 4);
      if (a.t <= 0) { a.state = 'walk'; a.t = 12; pickTarget(a, K.home); }
    }
    const nx = a.x + Math.sin(a.heading) * a.speed * dt, nz = a.z + Math.cos(a.heading) * a.speed * dt;
    if (ok(nx, nz) || a.fly > 0) { a.x = nx; a.z = nz; } else { a.speed = 0; a.state = 'idle'; a.t = 0.5; a.heading += Math.PI * 0.6; }
  }

  function stepBoar(a, dt, ctx) {
    const K = KIND.boar;
    if (a.dead) { a.deadT += dt; a.g.rotation.z = Math.min(Math.PI / 2, a.deadT * 3); if (a.deadT > 4) { a.g.visible = false; if (a.deadT > 240) { a.dead = false; a.hp = a.maxHp; a.x = a.homeX; a.z = a.homeZ; a.g.rotation.z = 0; a.g.visible = true; a.state = 'idle'; } } return; }
    a.stagger = Math.max(0, (a.stagger || 0) - dt);
    a.hitCd = Math.max(0, (a.hitCd || 0) - dt);
    const d = ctx.playerActive ? Math.hypot(ctx.px - a.x, ctx.pz - a.z) : 999;
    const toP = Math.atan2(ctx.px - a.x, ctx.pz - a.z);
    a.t -= dt;
    if (a.stagger > 0) { a.speed *= 0.8; }
    else if (a.state === 'warn') {
      turnTo(a, toP, dt, 6); a.speed *= 0.85;
      if (a.t <= 0) { a.state = 'charge'; a.t = 1.7; a.cx = ctx.px; a.cz = ctx.pz; hooks.onBoarCharge?.(a); }
      else if (d > 13 && !a.angry) { a.state = 'idle'; a.t = 2; }
    } else if (a.state === 'charge') {
      turnTo(a, Math.atan2(a.cx - a.x, a.cz - a.z), dt, 1.6);
      a.speed += (K.run - a.speed) * Math.min(1, dt * 5);
      if (d < 1.3 && a.hitCd <= 0) { a.hitCd = 1.2; hooks.hurtPlayer?.(a); a.state = 'recover'; a.t = 1.6; }
      else if (a.t <= 0) { a.state = 'recover'; a.t = 1.4; }
    } else if (a.state === 'recover') {
      a.speed *= Math.max(0, 1 - dt * 3);
      if (a.t <= 0) {
        if (a.angry && d < 26) { a.state = 'warn'; a.t = 0.7; }
        else { a.angry = false; a.state = 'walk'; a.t = 10; a.tx = a.x + Math.sin(toP + Math.PI) * 14; a.tz = a.z + Math.cos(toP + Math.PI) * 14; }
      }
    } else {
      if (d < 7 || (d < 10 && ctx.running) || (a.angry && d < 26)) { a.state = 'warn'; a.t = a.angry ? 0.6 : 1.3; hooks.onBoarWarn?.(a); }
      else if (a.state === 'walk') {
        turnTo(a, Math.atan2(a.tx - a.x, a.tz - a.z), dt, 2.5); a.speed += (K.walk - a.speed) * Math.min(1, dt * 2);
        if (Math.hypot(a.tx - a.x, a.tz - a.z) < 0.8 || a.t <= 0) { a.state = 'graze'; a.t = 4 + rand() * 8; }
      } else { a.speed *= Math.max(0, 1 - dt * 4); if (a.t <= 0) { a.state = 'walk'; a.t = 12; pickTarget(a, K.home); } }
    }
    const nx = a.x + Math.sin(a.heading) * a.speed * dt + (a.kbx || 0) * dt, nz = a.z + Math.cos(a.heading) * a.speed * dt + (a.kbz || 0) * dt;
    a.kbx = (a.kbx || 0) * Math.max(0, 1 - dt * 6); a.kbz = (a.kbz || 0) * Math.max(0, 1 - dt * 6);
    if (ok(nx, nz)) { a.x = nx; a.z = nz; } else { a.speed = 0; if (a.state === 'charge') { a.state = 'recover'; a.t = 1; } }
  }

  function poseQuad(a, dt) {
    const K = KIND[a.kind];
    const run = a.speed > K.walk * 2.2;
    a.phase += dt * (a.speed * K.gait / Math.max(0.6, a.speed * 0.35 + 0.6));
    const amp = Math.min(1, a.speed / K.walk) * K.legAmp * (run ? 1.25 : 1);
    a.legs.forEach((l, i) => {
      if (!l) return;
      const off = run ? (i < 2 ? 0 : Math.PI * 0.9) + (i % 2) * 0.35 : [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5][i];
      l.rotation.x = Math.sin(a.phase + off) * amp * (a.kind === 'hare' && run ? 1.6 : 1);
      l.lift = Math.max(0, -Math.cos(a.phase + off)) * Math.min(1, a.speed / K.walk) * (run ? 1.2 : 0.8);   // 往前擺的那半拍抬腳（給有骨架的模型折膝）
    });
    let bob = 0;
    if (run && (a.kind === 'deer' || a.kind === 'hare')) bob = Math.max(0, Math.sin(a.phase)) * (a.kind === 'deer' ? 0.35 : 0.22);   // 跳躍
    else bob = Math.abs(Math.sin(a.phase)) * 0.03 * Math.min(1, a.speed);
    const graze = a.state === 'graze' ? 1 : 0;
    a.grazeK = (a.grazeK || 0) + (graze - (a.grazeK || 0)) * Math.min(1, dt * 2);
    if (a.head) {
      const look = a.state === 'warn' ? 0.25 : 0;
      a.head.rotation.x = a.grazeK * (a.kind === 'deer' ? 1.1 : a.kind === 'boar' ? 0.5 : 0.7) + Math.sin(performance.now() / 1000 * 3 + a.phase) * 0.05 * a.grazeK + look;
      a.head.rotation.y = a.state === 'idle' ? Math.sin(performance.now() / 1300 + a.hx) * 0.4 : 0;
    }
    if (a.tail) a.tail.rotation.y = Math.sin(performance.now() / 160 + a.phase) * (a.kind === 'fox' ? 0.25 : 0.4);
    if (a.kind === 'boar' && a.state === 'warn') bob += Math.abs(Math.sin(performance.now() / 90)) * 0.04;   // 刨地噴氣
    return bob;
  }

  function stepCrow(a, dt, ctx) {
    stepGround(a, dt, ctx);
    const ground = heightAt(a.x, a.z);
    if (a.fly > 0) {
      a.fly = Math.min(1, a.fly + dt);
      a.alt = Math.min(9, (a.alt || 0) + dt * 6);
      if (a.landing) { a.alt = Math.max(0, a.alt - dt * 12); if (a.alt <= 0) { a.fly = 0; a.landing = 0; } }
      a.wings.forEach((w, i) => { w.rotation.z = Math.sin(performance.now() / 70 + i * Math.PI) * 0.9 * (i ? 1 : -1); });
    } else {
      a.alt = 0;
      a.wings.forEach((w) => { w.rotation.z = 0; });
      if (a.state === 'graze' && a.head) a.head.rotation.x = Math.max(0, Math.sin(performance.now() / 180 + a.phase)) * 0.9;   // 啄食
    }
    a.g.position.set(a.x, ground + (a.alt || 0), a.z);
    a.g.rotation.set(a.fly > 0 ? -0.15 : 0, a.heading, 0);
  }

  function stepOwl(a, dt, ctx) {
    a.g.visible = ctx.night > 0.45;
    if (!a.g.visible) return;
    a.g.position.set(a.x, a.perchY, a.z);
    const want = Math.atan2(ctx.px - a.x, ctx.pz - a.z) - a.heading;
    const d = Math.hypot(ctx.px - a.x, ctx.pz - a.z);
    const tgt = d < 30 ? Math.max(-2.2, Math.min(2.2, Math.atan2(Math.sin(want), Math.cos(want)))) : Math.sin(performance.now() / 2600 + a.x) * 1.4;
    a.head.rotation.y += (tgt - a.head.rotation.y) * Math.min(1, dt * 3);
    a.g.rotation.y = a.heading;
  }

  function stepSquirrel(a, dt, ctx) {
    const d = Math.hypot(ctx.px - a.treeX, ctx.pz - a.treeZ);
    const want = d < 9 ? 7.5 : (Math.sin(performance.now() / 7000 + a.side) > 0.3 ? 0.1 : a.climb);
    a.y = a.y || a.climb;
    const sp = want > a.y ? 3.5 : 1.0;
    a.y += Math.sign(want - a.y) * Math.min(Math.abs(want - a.y), sp * dt);
    a.side += (d < 9 ? 0.6 : 0.1) * dt;
    const r = 0.25 + Math.max(0, 1 - a.y / 9) * 0.05;
    const gx = a.treeX + Math.cos(a.side) * r, gz = a.treeZ + Math.sin(a.side) * r;
    a.g.position.set(gx, heightAt(a.treeX, a.treeZ) + a.y, gz);
    const moving = Math.abs(want - a.y) > 0.05;
    a.g.rotation.set(moving ? (want > a.y ? -Math.PI / 2 : Math.PI / 2) : 0, -a.side + Math.PI / 2, 0);
    a.g.visible = a.y < 7;
  }

  function stepFish(a, dt) {
    a.dart = Math.max(0, (a.dart || 0) - dt);
    if (rand() < dt * 0.15) a.dart = 0.6;
    const [ax, az] = STREAM[a.seg], [bx, bz] = STREAM[a.seg + 1], len = Math.hypot(bx - ax, bz - az);
    a.segT += a.dir * (a.dart > 0 ? 3 : 0.25) * dt / len;
    if (a.segT > 1) { if (a.seg + 1 < STREAM.length - 1) { a.seg++; a.segT = 0; } else { a.segT = 1; a.dir = -1; } }
    if (a.segT < 0) { if (a.seg > 1) { a.seg--; a.segT = 1; } else { a.segT = 0; a.dir = 1; } }
    const t = a.segT, nx = -(bz - az) / len, nz = (bx - ax) / len, off = Math.sin(performance.now() / 3000 + a.phase) * 1.4;
    a.x = ax + (bx - ax) * t + nx * off; a.z = az + (bz - az) * t + nz * off;
    a.g.position.set(a.x, waterLevelAt(a.x, a.z) - 0.2, a.z);   // 水面下 20 cm 的影子
    a.g.rotation.set(0, Math.atan2(bx - ax, bz - az) + (a.dir < 0 ? Math.PI : 0) + Math.sin(performance.now() / 150) * 0.2 * (a.dart > 0 ? 2 : 1), 0);
  }

  let slowT = 0;
  const api = { freeze: false };                 // 測試用：凍結（排列模型截圖）
  function update(dt, ctx) {
    if (api.freeze) return;
    slowT += dt;
    const slow = slowT > 0.5; if (slow) slowT = 0;
    for (const a of list) {
      const d = Math.hypot(ctx.camX - a.x, ctx.camZ - a.z);
      const far = d > 130;
      if (a.kind !== 'owl' && a.kind !== 'squirrel') a.g.visible = !far && !(a.dead && a.deadT > 4);
      if (far && !slow) continue;
      const step = far ? 0.5 : dt;
      if (a.kind === 'crow') { stepCrow(a, step, ctx); continue; }
      if (a.kind === 'owl') { stepOwl(a, step, ctx); continue; }
      if (a.kind === 'squirrel') { a.g.visible = !far; stepSquirrel(a, step, ctx); continue; }
      if (a.kind === 'fish') { stepFish(a, step); continue; }
      if (a.kind === 'boar') stepBoar(a, step, ctx); else stepGround(a, step, ctx);
      if (a.dead) { a.g.position.set(a.x, heightAt(a.x, a.z), a.z); continue; }
      const bob = far ? 0 : poseQuad(a, step);
      if (a.gx !== a.x || a.gz !== a.z) { a.gy = heightAt(a.x, a.z); a.gx = a.x; a.gz = a.z; }   // 沒動就不重算地面高度
      a.g.position.set(a.x, a.gy + bob, a.z);
      a.g.rotation.y = a.heading;
      if (a.rig && !far) a.rig({ legs: a.legs.map((l) => l.rotation.x), lift: a.legs.map((l) => l.lift || 0), headX: a.head.rotation.x, headY: a.head.rotation.y, tailY: a.tail ? a.tail.rotation.y : 0 });
      if (a.flash > 0) { a.flash -= dt; a.body.material = a.flash > 0 ? flashMat : mat; }
    }
  }
  // 紅鹿換成 Tripo 模型（tripo-models.js）：程序化的軀幹、頭、腿、尾照算但不畫，擺動角度每幀套到骨頭上
  if (USE_TRIPO) {
    deerModelFactory().then((make) => {
      for (const a of list) {
        if (a.kind !== 'deer') continue;
        const m = make(!!a.stag);
        a.body.visible = false;
        for (const pv of [a.head, a.tail, ...a.legs]) if (pv) pv.children.forEach((c) => { c.visible = false; });
        a.g.add(m.root);
        a.rig = m.drive;
      }
    }).catch((e) => console.warn('[f028] 紅鹿模型載入失敗，沿用程序化的鹿', e));
  }
  const flashMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, emissive: 0xff4422, emissiveIntensity: 0.6 });

  const boars = list.filter((a) => a.kind === 'boar');
  return Object.assign(api, {
    list, root, update,
    /** 劍的判定：前方扇形內的野豬。 */
    inArc(px, pz, heading, range, arcDeg) {
      const half = arcDeg * Math.PI / 360;
      return boars.filter((b) => {
        if (b.dead || !b.g.visible) return false;
        const d = Math.hypot(b.x - px, b.z - pz); if (d > range + 0.8) return false;
        let a = Math.atan2(b.x - px, b.z - pz) - heading; a = Math.atan2(Math.sin(a), Math.cos(a));
        return Math.abs(a) <= half + 0.25;
      });
    },
    targets: () => boars.filter((b) => !b.dead && b.g.visible),
    damage(b, dmg, px, pz, { push = 0 } = {}) {
      b.hp = Math.max(0, b.hp - dmg); b.flash = 0.15; b.angry = true; b.stagger = 0.25;
      const d = Math.hypot(b.x - px, b.z - pz) || 1; b.kbx = (b.x - px) / d * (2 + push * 0.5); b.kbz = (b.z - pz) / d * (2 + push * 0.5);
      if (b.state !== 'charge') { b.state = 'recover'; b.t = 0.5; }
      if (b.hp <= 0) { b.dead = true; b.deadT = 0; return 'kill'; }
      return 'hit';
    }
  });
}
