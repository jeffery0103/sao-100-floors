import { T, pi, tau, sin, cos, Batch, group, metal, stone, wood, matte } from './kit.js';
import { limestone, pavement, bronze, brass, azur } from './artisan.js';
import { step, point, gate } from './layout.js';
import { garden as ringTrees } from './town-plan.js';

import { createOctagonalArtisanFountain } from './props/fountain.js';
import { createArtisanPlanterBench } from './props/planter-bench.js';
import { createArtisanGazebo } from './props/gazebo.js';
import { createArtisanParkBench } from './props/park-bench.js';
import { createArtisanStreetlamp } from './props/streetlamp.js';
import { createArtisanHandcart } from './props/handcart.js';
import { createMarketPushcart } from './props/pushcart.js';
import { createQuestNoticeBoard } from './props/notice-board.js';
import { createFantasySignpost } from './props/signpost.js';
import { createArtisanMarketProps } from './props/market-props.js';
import { createPlanterUrnAsset } from './props/planter-urn.js';
import { createMapLecternAsset } from './props/map-lectern.js';
import { createBistroSetAsset } from './props/bistro-set.js';
import { createStoneBollardAsset } from './props/bollard.js';
import { createWishingWellAsset } from './props/wishing-well.js';
import { createArmillarySundialAsset } from './props/sundial.js';
import { createLookoutTelescopeAsset } from './props/telescope.js';
import { createPillarMailboxAsset } from './props/mailbox.js';
import { createMusicianCornerAsset } from './props/musician-corner.js';
import { createShibaDogAsset } from './props/shiba-dog.js';
import { createTabbyCatAsset } from './props/tabby-cat.js';
import { createCityPigeonAsset } from './props/city-pigeon.js';
import { createRedSquirrelAsset } from './props/red-squirrel.js';

// 中央鑲嵌花磚方盤範圍 |x|,|z|<=21.5 頂面為 y=0.092；其餘圓廣場 (r<=130) 頂面為 y=0.070。
function groundY(x, z) {
  return Math.abs(x) <= 21.5 && Math.abs(z) <= 21.5 ? 0.092 : 0.07;
}

function yawTo(x, z, tx, tz) {
  return Math.atan2(tx - x, tz - z);
}

// 將單一物件內共用相同材質的非實例化網格合併，大幅壓低 draw calls；
// 保留既有 InstancedMesh 子節點避免破壞色彩或動態屬性。
function optimizePrototype(root, castShadow = true) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const keptInstanced = [];
  const matVec = new T.Vector3();
  const rootInv = root.matrixWorld.clone().invert();
  const relMat = new T.Matrix4();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
    if (obj.isInstancedMesh) {
      obj.matrixAutoUpdate = true;
      obj.updateMatrixWorld(true);
      relMat.multiplyMatrices(rootInv, obj.matrixWorld);
      keptInstanced.push({
        geo: obj.geometry,
        mat: obj.material,
        count: obj.count,
        rel: relMat.clone(),
        arr: obj.instanceMatrix.array,
        colorArr: obj.instanceColor ? obj.instanceColor.array : null,
      });
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const g = obj.geometry;
    const hasNorm = !!g.attributes.normal;
    const hasUv = !!g.attributes.uv;
    const hasCol = !!g.attributes.color;
    const key = `${mat.uuid}|${hasNorm ? 1 : 0}|${hasUv ? 1 : 0}|${hasCol ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { mat, hasNorm, hasUv, hasCol, parts: [] });

    const src = g.index ? g.toNonIndexed() : g.clone();
    relMat.multiplyMatrices(rootInv, obj.matrixWorld);
    src.applyMatrix4(relMat);
    if (!src.attributes.normal && hasNorm) src.computeVertexNormals();
    buckets.get(key).parts.push(src);
  });

  const parts = [];
  for (const b of buckets.values()) {
    let totalVerts = 0;
    for (const p of b.parts) totalVerts += p.attributes.position.count;
    if (!totalVerts) continue;
    const pos = new Float32Array(totalVerts * 3);
    const nrm = b.hasNorm ? new Float32Array(totalVerts * 3) : null;
    const uv = b.hasUv ? new Float32Array(totalVerts * 2) : null;
    const col = b.hasCol ? new Float32Array(totalVerts * 3) : null;
    let off = 0;
    for (const p of b.parts) {
      const n = p.attributes.position.count;
      pos.set(p.attributes.position.array, off * 3);
      if (nrm && p.attributes.normal) nrm.set(p.attributes.normal.array, off * 3);
      if (uv && p.attributes.uv) uv.set(p.attributes.uv.array, off * 2);
      if (col && p.attributes.color) {
        const srcCol = p.attributes.color.array;
        if (p.attributes.color.itemSize === 3) col.set(srcCol, off * 3);
        else {
          for (let i = 0; i < n; i++) {
            col[(off + i) * 3] = srcCol[i * 4];
            col[(off + i) * 3 + 1] = srcCol[i * 4 + 1];
            col[(off + i) * 3 + 2] = srcCol[i * 4 + 2];
          }
        }
      }
      off += n;
      p.dispose();
    }
    const merged = new T.BufferGeometry();
    merged.setAttribute('position', new T.BufferAttribute(pos, 3));
    if (nrm) merged.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    else merged.computeVertexNormals();
    if (uv) merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) merged.setAttribute('color', new T.BufferAttribute(col, 3));
    // Verify finite bounding box
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const tris = totalVerts / 3;
    parts.push({ geo: merged, mat: b.mat, castShadow: castShadow && tris <= 24000 });
  }

  // 把原有子 InstancedMesh 一併壓平或轉成可重複貼放清單
  const instanced = keptInstanced.map((it) => ({ ...it, castShadow }));
  void matVec;
  return { parts, instanced };
}

function scatterPrototype(parent, proto, placements, label) {
  if (!placements.length) return;
  const g = new T.Group();
  g.name = label || 'prop_batch';
  const dummy = new T.Object3D();
  const baseMats = placements.map((pl) => {
    const x = pl.x;
    const z = pl.z;
    const y = pl.y !== undefined ? pl.y : groundY(x, z);
    dummy.position.set(x, y, z);
    dummy.rotation.set(pl.rx || 0, pl.ry || 0, pl.rz || 0, 'YXZ');
    const s = pl.s !== undefined ? pl.s : 1;
    dummy.scale.set(pl.sx ?? s, pl.sy ?? s, pl.sz ?? s);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });

  const tmp = new T.Matrix4();
  const tmpColor = new T.Color();

  for (const part of proto.parts) {
    const im = new T.InstancedMesh(part.geo, part.mat, placements.length);
    im.castShadow = part.castShadow;
    im.receiveShadow = true;
    for (let i = 0; i < placements.length; i++) im.setMatrixAt(i, baseMats[i]);
    im.instanceMatrix.needsUpdate = true;
    g.add(im);
  }
  for (const it of proto.instanced) {
    const total = placements.length * it.count;
    const im = new T.InstancedMesh(it.geo, it.mat, total);
    im.castShadow = it.castShadow && total <= 800;
    im.receiveShadow = true;
    const childM = new T.Matrix4();
    let idx = 0;
    for (let i = 0; i < placements.length; i++) {
      for (let k = 0; k < it.count; k++) {
        childM.fromArray(it.arr, k * 16);
        tmp.multiplyMatrices(baseMats[i], it.rel).multiply(childM);
        im.setMatrixAt(idx, tmp);
        if (it.colorArr) {
          tmpColor.fromArray(it.colorArr, k * 3);
          im.setColorAt(idx, tmpColor);
        }
        idx++;
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    g.add(im);
  }
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// 1. 地面同心花磚導覽圈與放射銅條（地面與 M02 俯瞰共用，draw calls 極低）
// ---------------------------------------------------------------------------
function buildPlazaInlays(parent) {
  const b = new Batch();
  const y = 0.073;
  // 三圈石灰岩＋黃銅邊飾同心步道環（打破 11m 重複格子感）
  for (const [r, w, col, trim] of [
    [22.5, 1.35, 0xe8cfb0, brass],
    [46.0, 2.2, 0xe5cca8, brass],
    [82.0, 2.6, 0xe2c69f, brass],
    [108.5, 2.0, 0xdfc197, bronze],
  ]) {
    const ringGeo = new T.RingGeometry(r - w * 0.5, r + w * 0.5, 96);
    ringGeo.rotateX(-pi / 2);
    b.add(ringGeo, pavement, col, 0, y, 0, 1, 1, 1);
    for (const s of [-1, 1]) {
      const edgeGeo = new T.TorusGeometry(r + s * (w * 0.5 + 0.08), 0.09, 5, 96);
      edgeGeo.rotateX(pi / 2);
      b.add(edgeGeo, metal, trim === bronze ? 0xa37846 : brass, 0, y + 0.015, 0, 1, 1, 1);
    }
  }
  // 五條放射街道對應的同心鑲邊引導軸（與 0/72/144/216/288° 街口對齊）
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    const [cx, , cz] = point(a, 78, 0, y);
    b.b(stone, 0xeed9bc, cx, y - 0.002, cz, 8.6, 0.016, 98, -a);
    for (const s of [-1, 1]) {
      const [bx, , bz] = point(a, 78, s * 4.42, y + 0.012);
      b.b(metal, brass, bx, y + 0.012, bz, 0.16, 0.02, 98, -a);
    }
  }
  // 圓廣場南/東南/西南三個地標點的八角基底鑲石（M02 俯瞰清楚辨識）
  const octGeo = new T.CylinderGeometry(1, 1, 0.03, 8);
  for (const [a, r, rad, col] of [
    [step * 2.5, 38, 6.2, 0xd9c2a2],
    [step * 1.5, 48, 6.2, 0xd9c2a2],
    [step * 2.5 - 0.24, 62, 6.4, 0xcab08d],
    [step * 3.5, 72, 6.4, 0xcab08d],
    [step * 3.5, 44, 3.8, 0xdac3a5],
    [step * 1.5, 80, 4.0, 0xdac3a5],
    [step * 4.5, 60, 4.2, 0xdac3a5],
  ]) {
    const [x, , z] = point(a, r);
    b.add(octGeo, limestone, col, x, y + 0.015, z, rad, 1, rad, pi / 8);
  }
  b.finish(parent, false);
}

// ---------------------------------------------------------------------------
// 2. M02 俯瞰專用的極輕量地標代理（避免載入高面數細部也能看見噴泉、涼亭與 20 樹池）
// ---------------------------------------------------------------------------
function buildAerialProxy(parent, spots) {
  const b = new Batch();
  const cyl = new T.CylinderGeometry(1, 1, 1, 12);
  const oct = new T.CylinderGeometry(1, 1, 1, 8);
  const dome = new T.SphereGeometry(1, 10, 6, 0, tau, 0, pi / 2);
  for (const p of spots.fountains) {
    b.add(oct, limestone, 0xead1ad, p.x, 0.45, p.z, 2.35, 0.9, 2.35);
    b.add(cyl, matte, 0x4b9e99, p.x, 0.85, p.z, 1.9, 0.14, 1.9);
    b.add(cyl, azur, 0x51afa1, p.x, 1.9, p.z, 0.55, 2.2, 0.55);
  }
  for (const p of spots.gazebos) {
    b.add(oct, limestone, 0xead1ad, p.x, 0.25, p.z, 3.6, 0.5, 3.6);
    b.add(dome, azur, 0x51afa1, p.x, 2.4, p.z, 3.4, 2.2, 3.4);
    b.add(cyl, metal, brass, p.x, 4.7, p.z, 0.18, 0.6, 0.18);
  }
  for (const p of spots.planterBenches) {
    b.add(oct, wood, 0x7a4a2b, p.x, 0.35, p.z, 1.65, 0.6, 1.65);
  }
  for (const p of spots.wells) {
    b.add(cyl, limestone, 0xead1ad, p.x, 0.55, p.z, 1.0, 1.0, 1.0);
    b.add(cyl, azur, 0x51afa1, p.x, 2.4, p.z, 1.25, 0.8, 1.25);
  }
  for (const p of spots.pushcarts) {
    b.b(matte, 0xf2e2be, p.x, 1.9, p.z, 2.2, 0.45, 1.2, p.ry);
  }
  for (const p of spots.bistros) {
    b.add(cyl, limestone, 0xf4e8d4, p.x, 0.55, p.z, 0.5, 0.8, 0.5);
  }
  b.finish(parent, false);
}

// ---------------------------------------------------------------------------
// 3. 精確且合理的全廣場座標規劃（嚴格避開望塔街 72° ±6m 視線軸與既有建築）
// ---------------------------------------------------------------------------
function makePlacements() {
  const at = (a, r, lat = 0, extra = {}) => {
    const [x, , z] = point(a, r, lat);
    return { x, z, ...extra };
  };

  // 兩座銅綠星芒噴泉：正南（#C01 回頭視覺主焦點）與東南東（望塔街右側）
  const fountains = [
    at(step * 2.5, 38, 0, { ry: 0 }),
    at(step * 1.5, 48, 0, { ry: 0.4 }),
  ];

  // 兩座八角銅頂鏤空涼亭：正南微偏西（避免被噴泉 #1 遮擋，兩者同框！）與西南西（#C01 左轉 90° 主焦點）
  const gazebos = [
    at(step * 2.5 - 0.24, 62, 0, { ry: pi / 8, s: 0.92 }),
    at(step * 3.5, 72, 0, { ry: pi / 8 + 0.25, s: 0.92 }),
  ];

  // 20 棵外環樹 + 廣場唯一兩棵孤立無盆大樹（10.8, 10.14 與 -13.54, 13.8）全數套上八角石砌樹池＋環形長椅
  const planterBenches = ringTrees.map((t, idx) => ({
    x: t.east,
    z: t.south,
    ry: (idx * 1.13) % tau,
  }));
  // 廣場內側裸樹：(10.8, 10.14) 與 (-13.54, 13.8) 周圍皆空曠可套樹池
  planterBenches.push({ x: 10.8, z: 10.14, ry: -0.6 });
  planterBenches.push({ x: -13.54, z: 13.8, ry: 2.3 });

  // 弧形長椅：環繞兩座噴泉（各 4 張面向噴泉）＋ 日晷旁 2 張 ＋ 轉移門斜角 2 張
  const benches = [];
  for (const f of fountains) {
    for (let k = 0; k < 4; k++) {
      const ang = (k * pi) / 2 + pi / 4;
      const bx = f.x + Math.sin(ang) * 5.2;
      const bz = f.z + Math.cos(ang) * 5.2;
      benches.push({ x: bx, z: bz, ry: yawTo(bx, bz, f.x, f.z) });
    }
  }
  const sundialPos = at(step * 3.5, 44, 0);
  for (const s of [-1, 1]) {
    const bx = sundialPos.x + s * 3.6;
    const bz = sundialPos.z + 1.4;
    benches.push({ x: bx, z: bz, ry: yawTo(bx, bz, sundialPos.x, sundialPos.z) });
  }
  // 轉移門斜側休憩長椅（面向轉移門，避開 #C01 出生點 (0, 11.51)）
  benches.push({ x: 9.2, z: 3.4, ry: yawTo(9.2, 3.4, 0, 0) });
  benches.push({ x: -9.8, z: 3.2, ry: yawTo(-9.8, 3.2, 0, 0) });

  // 雙頭銅製歐風路燈：5 條街口左右兩側（10 盞）＋ 南/西南/東南主步道（6 盞）
  const lamps = [];
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    for (const s of [-1, 1]) {
      lamps.push(at(a, 114, s * 13.8, { ry: -a + (s > 0 ? pi / 2 : -pi / 2) }));
    }
  }
  for (const [a, r, lat] of [
    [step * 2.5, 29, -7.2],
    [step * 2.5, 29, 7.2],
    [step * 2.5, 56, -8.8],
    [step * 2.5, 56, 8.8],
    [step * 3.5, 58, -8.0],
    [step * 1.5, 62, 8.0],
  ]) {
    lamps.push(at(a, r, lat, { ry: -a }));
  }

  // 五紋矮石護柱 Bollard：5 條放射街口各 4 根（左右各 2，中間留足 20m 馬車道）
  const bollards = [];
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    for (const lat of [-16.2, -11.4, 11.4, 16.2]) {
      bollards.push(at(a, 122.5, lat, { ry: -a }));
    }
  }

  // 五紋銅框攻略公告板（2 座：轉移門東南側出口＋東北金/水街轉角）
  const noticeBoards = [
    { x: 10.6, z: -2.2, ry: yawTo(10.6, -2.2, 0, 5) },
    at(step * 0.5, 58, -6, { ry: yawTo(point(step * 0.5, 58, -6)[0], point(step * 0.5, 58, -6)[2], 0, 0) }),
  ];

  // 五路方向銅質路標柱（2 座：轉移門左前迎接＋東北廣場）
  const signposts = [
    { x: -7.6, z: 7.4, ry: 0.45 },
    at(step * 1.5, 64, -7.5, { ry: -0.9 }),
  ];

  // 五梭城銅版地圖測繪台（2 座：轉移門右前＋望塔街口外側）
  const mapLecterns = [
    { x: 7.2, z: 8.2, ry: yawTo(7.2, 8.2, 0, 12) },
    at(step, 46, 11.2, { ry: yawTo(point(step, 46, 11.2)[0], point(step, 46, 11.2)[2], 0, 0) }),
  ];

  // 街坊木頂石井（2 座：東南與西北扇區生活角）
  const wells = [
    at(step * 1.5, 80, 0, { ry: 0.5 }),
    at(step * 4.5, 60, 0, { ry: -0.4 }),
  ];

  // 五紋黃銅渾天日晷（1 座：西南西扇區焦點）
  const sundials = [{ ...sundialPos, ry: 0.3 }];

  // 黃銅街景單筒望遠鏡（2 座：望塔街兩側，嚴格位於 ±10.5m，精準朝向孤塔 72°！）
  const towerTarget = point(step, gate + 120);
  const t1 = at(step, 34, 10.6);
  const t2 = at(step, 96, -11.4);
  const telescopes = [
    { ...t1, ry: yawTo(t1.x, t1.z, towerTarget[0], towerTarget[2]) },
    { ...t2, ry: yawTo(t2.x, t2.z, towerTarget[0], towerTarget[2]) },
  ];

  // 條紋布篷花藝／蜜餅小推車（5 台：望塔街兩側 3 台＋木/火街口各 1 台）
  const pushcarts = [
    at(step, 52, -12.4, { ry: -step + pi * 0.5 }),
    at(step, 74, 12.4, { ry: -step - pi * 0.5 }),
    at(step, 92, -12.8, { ry: -step + pi * 0.5 }),
    at(step * 2, 88, 12.8, { ry: -step * 2 - pi * 0.5 }),
    at(step * 3, 86, -12.8, { ry: -step * 3 + pi * 0.5 }),
  ];

  // 兩輪木製運貨手推車（4 台：呼應支線《空車下坡》，停靠街緣與水井旁）
  const handcarts = [
    at(step, 62, 13.6, { ry: -step + 0.3 }),
    at(step * 4.5, 66, 8.2, { ry: 0.9 }),
    at(step * 1.5, 84, -6.4, { ry: 2.2 }),
    at(step * 2, 102, -13.5, { ry: -step * 2 - 0.25 }),
  ];

  // 市集雜物組合包（6 組：靠水井、推車與街口）
  const marketProps = [
    at(step, 55, -13.2, { ry: 0.2 }),
    at(step, 77, 13.2, { ry: 2.1 }),
    at(step * 1.5, 76, 4.2, { ry: 1.1 }),
    at(step * 4.5, 57, -4.4, { ry: -0.7 }),
    at(step * 2, 91, 13.4, { ry: 0.4 }),
    at(step * 3, 89, -13.4, { ry: 1.8 }),
  ];

  // 露天茶座小圓桌＋雙人鑄鐵椅組（10 組：環繞兩座涼亭與噴泉外圍）
  const bistros = [];
  for (const gz of gazebos) {
    for (let k = 0; k < 3; k++) {
      const ang = (k * tau) / 3 + 0.5;
      bistros.push({ x: gz.x + Math.sin(ang) * 5.8, z: gz.z + Math.cos(ang) * 5.8, ry: ang + 0.4 });
    }
  }
  for (const [a, r, lat] of [
    [step * 2.5, 47, -8.5],
    [step * 2.5, 47, 8.5],
    [step * 0.5, 54, 4.0],
    [step * 4.5, 68, -6.0],
  ]) {
    bistros.push(at(a, r, lat, { ry: -a + 0.6 }));
  }

  // 復古銅綠郵筒（3 座：公告板旁、涼亭步道口、望塔街口）
  const mailboxes = [
    { x: 12.6, z: -0.9, ry: yawTo(12.6, -0.9, 0, 10) },
    at(step * 3.5, 65, -4.2, { ry: -step * 3.5 }),
    at(step, 108, 12.2, { ry: -step - pi * 0.5 }),
  ];

  // 街頭樂器小角（2 組：涼亭內外各一組，呼應《少一拍的早市》）
  const m0x = gazebos[0].x + 0.6, m0z = gazebos[0].z - 0.5;
  const m1x = fountains[1].x + 6.4, m1z = fountains[1].z - 2.6;
  const musicians = [
    { x: m0x, z: m0z, ry: yawTo(m0x, m0z, 0, 0) },
    { x: m1x, z: m1z, ry: yawTo(m1x, m1z, fountains[1].x, fountains[1].z) },
  ];

  // 爬藤陶釉大花甕（12 只：轉移門斜角 4 只＋涼亭入口＋建築轉角收邊）
  const urns = [
    { x: 5.5, z: 5.5, ry: 0.4 },
    { x: -5.5, z: 5.5, ry: 1.9 },
    { x: 5.5, z: -5.5, ry: 3.1 },
    { x: -5.5, z: -5.5, ry: 4.5 },
    // 轉移門斜角 4 只＋涼亭入口＋建築/裸樹轉角收邊
    { x: -9.6, z: 8.6, ry: 0.8 },
    { x: -11.4, z: 12.2, ry: 1.5 },
    { x: 10.6, z: 7.4, ry: 2.2 },
    { x: gazebos[0].x - 3.6, z: gazebos[0].z - 2.5, ry: 0.3 },
    { x: gazebos[0].x + 3.6, z: gazebos[0].z - 2.5, ry: 1.7 },
    { x: gazebos[1].x - 3.5, z: gazebos[1].z + 2.8, ry: 0.9 },
    { x: gazebos[1].x + 3.5, z: gazebos[1].z - 2.6, ry: 2.5 },
    at(step, 34, -10.8, { ry: 0.5 }),
    at(step, 114, -10.4, { ry: 1.2 }),
  ];

  // 小動物群：位置合理、尺寸微調以利中景辨識；望塔街 #S01 前景兩側亦點綴（絕不佔中央 ±2.5m 視線軸）
  const honeyStall = point(step, 121.35, -3.48);
  const d3 = at(step, 124.2, -3.8);
  const dogs = [
    // 轉移門旁迎接新旅人的小柴犬（#C01 可見！）
    { x: 4.9, z: 3.1, ry: yawTo(4.9, 3.1, 0, 11.5), s: 1.15 },
    // 兩座噴泉飲水缽邊的小狗
    { x: fountains[0].x + 2.65, z: fountains[0].z - 1.2, ry: yawTo(fountains[0].x + 2.65, fountains[0].z - 1.2, fountains[0].x, fountains[0].z), s: 1.1 },
    { x: fountains[1].x - 2.75, z: fountains[1].z + 0.8, ry: yawTo(fountains[1].x - 2.75, fountains[1].z + 0.8, fountains[1].x, fountains[1].z), s: 1.1 },
    // 望塔街口蜜餅攤旁（#S01 清晰可見！）等碎屑的小狗
    { ...d3, ry: yawTo(d3.x, d3.z, honeyStall[0], honeyStall[2]), s: 1.18 },
  ];

  const fabricStall = point(step, 121.35, 3.48);
  const c4 = at(step, 123.6, 4.1);
  const cats = [
    // 轉移門左後方樹蔭石邊曬太陽的橘白貓
    { x: -8.3, z: 6.4, ry: 1.1, s: 1.18 },
    // 東南涼亭旁茶座邊
    { x: gazebos[0].x - 4.4, z: gazebos[0].z + 3.6, ry: 2.4, s: 1.15 },
    // 西南西涼亭茶座邊
    { x: gazebos[1].x + 3.9, z: gazebos[1].z + 3.4, ry: -0.9, s: 1.15 },
    // 東南石井緣旁
    { x: wells[0].x + 1.5, z: wells[0].z + 0.6, ry: -2.1, s: 1.12 },
    // 望塔街布攤旁曬太陽的橘白貓（#S01 清晰可見！）
    { ...c4, ry: yawTo(c4.x, c4.z, fabricStall[0], fabricStall[2]), s: 1.2 },
  ];

  // 廣場白鴿群（16 隻）：轉移門階緣＋兩座噴泉池邊＋望塔街口 #S01 兩側前景
  const pigeons = [
    { x: 2.9, z: 6.1, ry: 0.5, s: 1.28 },
    { x: 3.4, z: 6.7, ry: -0.8, s: 1.22 },
    { x: -3.2, z: 6.2, ry: 1.4, s: 1.26 },
    { x: -2.4, z: 6.9, ry: 2.2, s: 1.2 },
    { x: 4.1, z: -4.9, ry: -2.1, s: 1.25 },
    { x: -4.6, z: -4.2, ry: 0.9, s: 1.25 },
    { x: fountains[0].x - 2.9, z: fountains[0].z + 2.1, ry: 0.6, s: 1.28 },
    { x: fountains[0].x - 2.1, z: fountains[0].z + 2.8, ry: 1.9, s: 1.22 },
    { x: fountains[0].x + 3.2, z: fountains[0].z + 1.8, ry: -1.1, s: 1.25 },
    { x: fountains[1].x + 2.8, z: fountains[1].z - 2.4, ry: 2.6, s: 1.25 },
    { x: fountains[1].x + 1.9, z: fountains[1].z - 3.1, ry: 0.2, s: 1.22 },
    { x: fountains[1].x - 3.1, z: fountains[1].z - 1.9, ry: 1.2, s: 1.24 },
    at(step, 122.9, -2.5, { ry: 0.4, s: 1.28 }),
    at(step, 123.8, -2.9, { ry: 2.1, s: 1.24 }),
    at(step, 124.9, 2.7, { ry: -1.6, s: 1.26 }),
    at(step, 125.6, 3.3, { ry: -0.7, s: 1.22 }),
  ];

  // 松鼠群（8 隻）：坐在廣場與外環樹池旁
  const squirrels = planterBenches.filter((_, idx) => idx === 0 || idx === 3 || idx === 7 || idx === 10 || idx === 14 || idx === 18 || idx >= 20).map((pb, k) => ({
    x: pb.x + Math.cos(k * 1.4) * 1.32,
    z: pb.z + Math.sin(k * 1.4) * 1.32,
    y: 0.07 + 0.56,
    ry: k * 1.4 + pi * 0.5,
    s: 1.35,
  }));
  // 注意：兩個內環樹池（最後 2 個）座標若在 intarsia 範圍內需補正高度
  for (const sq of squirrels) sq.y = groundY(sq.x, sq.z) + 0.55;

  return {
    fountains,
    gazebos,
    planterBenches,
    benches,
    lamps,
    bollards,
    noticeBoards,
    signposts,
    mapLecterns,
    wells,
    sundials,
    telescopes,
    pushcarts,
    handcarts,
    marketProps,
    bistros,
    mailboxes,
    musicians,
    urns,
    dogs,
    cats,
    pigeons,
    squirrels,
  };
}

export function buildPlazaProps(scene) {
  const root = group(scene);
  root.name = 'floor43_plaza_props';
  const aerial = group(scene);
  aerial.name = 'floor43_plaza_aerial';
  const inlays = group(scene);
  inlays.name = 'floor43_plaza_inlays';
  const animalGroup = group(root);
  animalGroup.name = 'floor43_plaza_animals';

  const spots = makePlacements();
  buildPlazaInlays(inlays);
  buildAerialProxy(aerial, spots);

  let builtProps = false;
  let queuedAnimals = false;

  function ensureStaticProps() {
    if (builtProps) return;
    builtProps = true;
    const jobs = [
      ['fountain', () => createOctagonalArtisanFountain({ seed: 4301 }), spots.fountains, true],
      ['gazebo', () => createArtisanGazebo({ textureSize: 256, segments: 8 }), spots.gazebos, true],
      ['planterBench', () => createArtisanPlanterBench({ seed: 4303, castShadow: true }), spots.planterBenches, true],
      ['parkBench', () => createArtisanParkBench({ seed: 4304, castShadow: true }), spots.benches, true],
      ['streetlamp', () => createArtisanStreetlamp({ enableLights: false, castShadow: true }), spots.lamps, true],
      ['handcart', () => createArtisanHandcart({ useInstancing: true }), spots.handcarts, true],
      ['pushcart', () => createMarketPushcart({ seed: 4305 }), spots.pushcarts, true],
      ['noticeBoard', () => createQuestNoticeBoard({ seed: 4306 }), spots.noticeBoards, true],
      ['signpost', () => createFantasySignpost({ seed: 4307 }), spots.signposts, true],
      ['marketProps', () => createArtisanMarketProps({ textureSize: 256 }), spots.marketProps, true],
      ['planterUrn', () => createPlanterUrnAsset({ detail: 'low', seed: 4309 }), spots.urns, true],
      ['mapLectern', () => createMapLecternAsset({ seed: 4310 }), spots.mapLecterns, true],
      ['bistroSet', () => createBistroSetAsset({ detail: 'low', seed: 4311 }), spots.bistros, true],
      ['bollard', () => createStoneBollardAsset({ detail: 'low', seed: 4312 }), spots.bollards, true],
      ['wishingWell', () => createWishingWellAsset({ detail: 'low', seed: 4313 }), spots.wells, true],
      ['sundial', () => createArmillarySundialAsset({ detail: 'low', seed: 4314 }), spots.sundials, true],
      ['telescope', () => createLookoutTelescopeAsset({ detail: 'low', seed: 4315 }), spots.telescopes, true],
      ['mailbox', () => createPillarMailboxAsset({ detail: 'low', seed: 4316 }), spots.mailboxes, true],
      ['musicianCorner', () => createMusicianCornerAsset({ detail: 'low', seed: 4317 }), spots.musicians, true],
    ];
    for (const [name, create, list, shadow] of jobs) {
      try {
        const raw = create();
        const proto = optimizePrototype(raw, shadow);
        scatterPrototype(root, proto, list, 'plaza_' + name);
      } catch (err) {
        console.warn('[floor-043] failed to build plaza prop:', name, err);
      }
    }
  }

  // 四種動物使用 SDF 網格生成，延遲逐隻排程於城區進場後建立，避免阻塞首幀載入。
  function ensureAnimals() {
    if (queuedAnimals) return;
    queuedAnimals = true;
    const queue = [
      ['shibaDog', () => createShibaDogAsset(T, { detail: 'low', seed: 4320 }), spots.dogs],
      ['tabbyCat', () => createTabbyCatAsset({ detail: 'low', seed: 4321 }), spots.cats],
      ['cityPigeon', () => createCityPigeonAsset(T, { detail: 'low', seed: 4322 }), spots.pigeons],
      ['redSquirrel', () => createRedSquirrelAsset(T, { detail: 'low', seed: 4323 }), spots.squirrels],
    ];
    const stepBuild = () => {
      const next = queue.shift();
      if (!next) return;
      const [name, create, list] = next;
      try {
        const raw = create();
        const proto = optimizePrototype(raw, true);
        scatterPrototype(animalGroup, proto, list, 'plaza_' + name);
        window.dispatchEvent(new CustomEvent('floor43-props-ready'));
      } catch (err) {
        console.warn('[floor-043] failed to build animal:', name, err);
      }
      if (queue.length) setTimeout(stepBuild, 60);
    };
    setTimeout(stepBuild, 80);
  }

  return (p, atlas, id) => {
    const isM02 = id === 'M02';
    const nearCity = !atlas && Math.hypot(p.x, p.z) < 220;
    inlays.visible = isM02 || (!atlas && Math.hypot(p.x, p.z) < 420);
    aerial.visible = isM02;
    root.visible = nearCity;
    if (nearCity) {
      ensureStaticProps();
      ensureAnimals();
    }
  };
}
