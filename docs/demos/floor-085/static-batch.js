// 靜態物件合批（桌機，減少繪製次數）與分塊（手機，鏡頭外與濃霧外的不畫），畫面不變
import * as T from '../floor-041/three.module.min.js';

// 把一個網格（含 InstancedMesh 的每個實例）烘成世界座標；pick(中心點) 決定每個實例歸哪一組
function* instances(o) {
  o.updateWorldMatrix(true, false);
  if (!o.isInstancedMesh) { yield o.matrixWorld; return; }
  for (let i = 0; i < o.count; i++) { const m = new T.Matrix4(); o.getMatrixAt(i, m); yield m.premultiply(o.matrixWorld); }
}

// items：[{ geo, matrix }]；只保留 attrs 列出的頂點屬性
export function bake(items, attrs) {
  let nv = 0, ni = 0;
  for (const { geo } of items) { const c = geo.attributes.position.count; nv += c; ni += geo.index ? geo.index.count : c; }
  const out = new T.BufferGeometry(), idx = new Uint32Array(ni), v = new T.Vector3(), nm = new T.Matrix3();
  for (const name of attrs) {
    const size = items[0].geo.attributes[name].itemSize, arr = new Float32Array(nv * size);
    let o = 0;
    for (const { geo, matrix } of items) {
      const a = geo.attributes[name]; nm.getNormalMatrix(matrix);
      for (let i = 0; i < a.count; i++, o += size) {
        if (name === 'position') v.fromBufferAttribute(a, i).applyMatrix4(matrix).toArray(arr, o);
        else if (name === 'normal') v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(arr, o);
        else for (let k = 0; k < size; k++) arr[o + k] = a.getComponent(i, k);
      }
    }
    out.setAttribute(name, new T.BufferAttribute(arr, size));
  }
  let o = 0, base = 0;
  for (const { geo } of items) {
    const c = geo.attributes.position.count;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[o++] = geo.index.getX(i) + base;
    else for (let i = 0; i < c; i++) idx[o++] = i + base;
    base += c;
  }
  out.setIndex(new T.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// 同材質的靜態網格合成一個（場景照畫，投影另交給 StaticShadows）
export function mergeMeshes(meshes, name) {
  const by = new Map();
  for (const m of meshes) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m);
  const out = new Map();
  for (const [mat, list] of by) {
    const attrs = Object.keys(list[0].geometry.attributes).filter((k) => list.every((m) => m.geometry.attributes[k]));
    const mesh = new T.Mesh(bake(list.flatMap((m) => [...instances(m)].map((matrix) => ({ geo: m.geometry, matrix }))), attrs), mat);
    mesh.name = name; mesh.receiveShadow = true;
    for (const m of list) out.set(m, mesh);
  }
  return out; // 原網格 → 合併後的網格
}

// 不會動的投影物件：依區域合成少數幾個只在陰影貼圖出現的網格，影子形狀與原本相同。
// 會動的（主角、鎮民、敵人）不進來，照舊逐一投影。
export class StaticShadows {
  constructor(scene, sun, nodes) {
    this.nodes = nodes; this.by = new Map();
    this.group = new T.Group(); this.group.name = 'static-shadows'; this.group.visible = false; scene.add(this.group);
    // 主畫面收集物件時關閉、畫陰影貼圖時打開
    const before = scene.onBeforeRender, { shadow } = sun, update = shadow.updateMatrices;
    scene.onBeforeRender = (...a) => { this.group.visible = false; before.apply(scene, a); };
    shadow.updateMatrices = (...a) => {
      update.apply(shadow, a);
      for (const p of this.group.children) p.visible = p.userData.refs.some(shown);
      this.group.visible = true;
    };
  }
  // ref：決定影子要不要出現的物件（預設是投影物件自己）
  add(mesh, ref = mesh) {
    const m = mesh.material, cut = m.alphaTest > 0, c = new T.Vector3();
    mesh.geometry.boundingSphere || mesh.geometry.computeBoundingSphere();
    for (const matrix of instances(mesh)) {
      c.copy(mesh.geometry.boundingSphere.center).applyMatrix4(matrix);
      const near = this.nodes.reduce((a, b) => (Math.hypot(b.x - c.x, b.y + c.z) < Math.hypot(a.x - c.x, a.y + c.z) ? b : a));
      const key = [near.id, m.side, cut ? `${m.map?.uuid}:${m.alphaTest}` : ''].join('|');
      const e = this.by.get(key) || this.by.set(key, { m, cut, items: [], refs: new Set() }).get(key);
      e.items.push({ geo: mesh.geometry, matrix: matrix.clone() }); e.refs.add(ref);
    }
    mesh.castShadow = false;
  }
  build() {
    for (const [key, { m, cut, items, refs }] of this.by) {
      const mat = new T.MeshBasicMaterial({ side: m.side });
      if (cut) { mat.map = m.map; mat.alphaTest = m.alphaTest; }
      const p = new T.Mesh(bake(items, cut ? ['position', 'uv'] : ['position']), mat);
      p.name = `static-shadow:${key}`; p.castShadow = true; p.userData.refs = [...refs];
      this.group.add(p);
    }
    this.by.clear();
  }
}
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }

// ── 分塊 ──
const cellOf = (x, z, size) => `${Math.floor(x / size)}:${Math.floor(z / size)}`;
// 依三角形所在的方格拆成多個網格，收進一個群組：頂點屬性共用同一份，只有索引不同，所以沒有接縫
export function tiled(mesh, size, name = mesh.name) {
  const geo = mesh.geometry, by = new Map(), p = geo.attributes.position, src = geo.index || { count: p.count, getX: (i) => i }, v = new T.Vector3(), g = new T.Group();
  g.name = name;
  for (let i = 0; i < src.count; i += 3) {
    const a = src.getX(i), b = src.getX(i + 1), c = src.getX(i + 2);
    const key = cellOf((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, size);
    (by.get(key) || by.set(key, []).get(key)).push(a, b, c);
  }
  for (const [key, idx] of by) {
    const t = withIndex(geo, idx), box = new T.Box3();
    // 外框只算這一塊用到的頂點（內建算法會把共用的整份頂點都算進去）
    for (const i of idx) box.expandByPoint(v.fromBufferAttribute(p, i));
    t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const m = new T.Mesh(t, mesh.material); m.name = `${name}:${key}`; m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow; m.renderOrder = mesh.renderOrder; g.add(m);
  }
  return g;
}
function withIndex(geo, idx) {
  const t = new T.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) t.setAttribute(name, a);
  t.setIndex(idx); return t;
}
// InstancedMesh 依實例位置拆成幾批
export function splitInstances(im, size) {
  const by = new Map(), m = new T.Matrix4(), c = new T.Color(), g = new T.Group(); g.name = im.name;
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const key = cellOf(m.elements[12], m.elements[14], size); (by.get(key) || by.set(key, []).get(key)).push(i); }
  for (const [key, list] of by) {
    const o = new T.InstancedMesh(im.geometry, im.material, list.length);
    list.forEach((i, k) => { im.getMatrixAt(i, m); o.setMatrixAt(k, m); if (im.instanceColor) { im.getColorAt(i, c); o.setColorAt(k, c); } });
    o.computeBoundingSphere(); o.name = `${im.name}:${key}`; o.receiveShadow = im.receiveShadow; o.castShadow = im.castShadow; o.renderOrder = im.renderOrder; g.add(o);
  }
  return g;
}
// 把場景裡的網格換成分塊版
export function chunk(mesh, size) {
  const g = mesh.isInstancedMesh ? splitInstances(mesh, size) : tiled(mesh, size), at = mesh.parent;
  mesh.removeFromParent(); at.add(g); if (mesh.isInstancedMesh) mesh.dispose();
  return g;
}
// 整塊都在濃霧（fog.far）之外的不畫：那裡已經完全是霧色，樹木也用同一條距離
export class FogCull {
  constructor(objects) {
    this.list = [];
    for (const o of objects) o?.traverse((m) => {
      if (!m.geometry || m.isSprite) return;
      m.updateWorldMatrix(true, false);
      if (m.isInstancedMesh && !m.boundingSphere) m.computeBoundingSphere();
      m.geometry.boundingSphere || m.geometry.computeBoundingSphere();
      this.list.push([m, (m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere).clone().applyMatrix4(m.matrixWorld)]);
    });
  }
  update(at, far) { for (const [m, s] of this.list) m.visible = s.center.distanceTo(at) - s.radius < far; }
}

// ── 遠處建築 ──
// far-tris.json（scripts/bake_floor_085_far.py 產生）記著每個建築網格從八個方向各看得到哪些三角形；
// FAR 公尺外只畫看得到的那些，屋內、屋底與背面不畫。頂點共用同一份。
const FAR = 28;
export class FarBuildings {
  constructor(groups, data) {
    this.list = []; const cache = new Map();
    for (const g of groups) g.traverse((o) => {
      const d = o.isMesh && data[o.name]; if (!d) return;
      const full = o.geometry;
      if (full.index.count !== d.tris * 3) { console.warn(`far-tris.json 與 ${o.name} 不符，請重跑 scripts/bake_floor_085_far.py`); return; }
      if (!cache.has(full)) cache.set(full, d.seen.map((b) => {
        const bits = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), idx = [];
        for (let t = 0; t < d.tris; t++) if (bits[t >> 3] >> (t & 7) & 1) idx.push(full.index.getX(t * 3), full.index.getX(t * 3 + 1), full.index.getX(t * 3 + 2));
        full.boundingSphere || full.computeBoundingSphere();
        const far = withIndex(full, idx); far.boundingSphere = full.boundingSphere; return far;
      }));
      o.updateWorldMatrix(true, false);
      this.list.push({ o, full, far: cache.get(full), inv: o.matrixWorld.clone().invert(), at: full.boundingSphere.center.clone().applyMatrix4(o.matrixWorld) });
    });
  }
  update(camera) {
    const v = new T.Vector3();
    for (const { o, full, far, inv, at } of this.list) {
      if (at.distanceTo(camera) < FAR) { o.geometry = full; continue; }
      v.copy(camera).applyMatrix4(inv).sub(full.boundingSphere.center);
      o.geometry = far[(Math.floor(Math.atan2(v.x, v.z) / (Math.PI * 2) * far.length) + far.length) % far.length];
    }
  }
}

// ── 遠處鎮民（手機）──
// FOLK_FAR 公尺外身高只剩幾十個像素：把落在同一小格（全高的 1/34）又在貼圖同一塊的頂點併成一個，三角形約剩三分之一。
// 頂點、骨架權重與表情沿用原本的，只換索引。
const FOLK_FAR = 32;
export function coarse(geo, cells = 34) {
  geo.boundingBox || geo.computeBoundingBox();
  const p = geo.attributes.position, uv = geo.attributes.uv, v = new T.Vector3(), size = geo.boundingBox.getSize(new T.Vector3()), step = Math.max(size.x, size.y, size.z) / cells;
  const cell = [], rep = [], first = new Map(), idx = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(geo.boundingBox.min).divideScalar(step).floor();
    cell[i] = `${v.x},${v.y},${v.z}`;
    const key = uv ? `${cell[i]}|${Math.floor(uv.getX(i) * 12)},${Math.floor(uv.getY(i) * 12)}` : cell[i];
    if (!first.has(key)) first.set(key, i); rep[i] = first.get(key);
  }
  const seen = new Set();
  for (let t = 0; t < geo.index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => geo.index.getX(t + k));
    if (cell[a] === cell[b] || cell[b] === cell[c] || cell[a] === cell[c]) continue;
    const key = [cell[a], cell[b], cell[c]].sort().join('|'); if (seen.has(key)) continue;
    seen.add(key); idx.push(rep[a], rep[b], rep[c]);
  }
  const far = withIndex(geo, idx);
  Object.assign(far, { morphAttributes: geo.morphAttributes, morphTargetsRelative: geo.morphTargetsRelative, boundingBox: geo.boundingBox, boundingSphere: geo.boundingSphere });
  return far;
}
export class FarFolk {
  constructor(groups) {
    this.list = groups.map((g) => { const parts = []; g.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index?.count > 900) parts.push({ o, full: o.geometry, far: coarse(o.geometry) }); }); return { g, parts }; });
  }
  update(camera) { for (const { g, parts } of this.list) { const far = g.position.distanceTo(camera) > FOLK_FAR; for (const p of parts) p.o.geometry = far ? p.far : p.full; } }
}
