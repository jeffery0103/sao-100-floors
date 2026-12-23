// 第 028 層的 Tripo 模型（2026-12）：血狼、血狼首領、紅鹿三隻有骨架的動物，以及討伐公告板、公會接待櫃台、狼牙碑三個道具。
// AI-assisted（Claude），human_curator: @clktease。
//
// 來源與處理見 models/CREDITS.txt：Tripo 產生的網格 → gltf-transform 減面（每個約 2–3 萬三角面）＋1K WebP → 動物在 Blender 以
// models/rig-quadruped.py 綁上與朔牙同一套 22 骨架（自動權重）→ Meshopt。都不帶動畫片段：
// - 狼：交給 wolf-body.js 的 model 參數，程序化狼的步態、撲咬、嚎叫等姿勢每幀由 wolf-rig.js 換算成骨頭變換（同朔牙）。
// - 紅鹿：animals.js 照算原本的腿／頭／尾樞紐（不畫），這裡把擺動角度套到骨頭上。
// ?models=legacy（或 procedural）全部改回原本的程序化模型；模型載入失敗時也自動退回。
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';

const Q = new URLSearchParams(location.search);
export const USE_TRIPO = !['legacy', 'procedural'].includes(Q.get('models'));

const cache = new Map();
/** 每個網址只載一次（多處共用同一份）。 */
export function loadGlb(url) {
  if (!cache.has(url)) cache.set(url, getSmartGltfLoader().loadAsync(url));
  return cache.get(url);
}

// ---------------- 狼 ----------------
// 模型座標：Tripo 原檔轉正（頭朝 +z、腳在 y=0、長約 1），骨架匯出時放大 10 倍。
// s：放大倍數（肩高約 0.98，與程序化狼相同）；neckZ：頸部骨頭起點，對到狼身座標 z≈0.42（同朔牙）；
// tips：四個腳掌著地點（骨架的腳掌末端，模型座標 x, z），順序 LH／LF／RH／RF。左邊＝−x。
const WOLVES = {
  blood: { url: './models/blood-wolf-rigged.glb', s: 1.95, neckZ: 0.31, tips: { LH: [-0.087, -0.22], LF: [-0.072, 0.24], RH: [0.087, -0.22], RF: [0.072, 0.24] } },
  alpha: { url: './models/alpha-wolf-rigged.glb', s: 1.88, neckZ: 0.32, tips: { LH: [-0.10, -0.21], LF: [-0.085, 0.26], RH: [0.10, -0.21], RF: [0.085, 0.26] } }
};

/**
 * 載入一種狼，回傳產生器：每呼叫一次給一份獨立的模型（骨架與材質各自一份，受擊閃紅互不影響）。
 * 產生的物件直接傳給 createWolfBody({ model })。
 */
export async function wolfModelFactory(kind) {
  const spec = WOLVES[kind];
  const gltf = await loadGlb(spec.url);
  const dz = 0.42 - spec.neckZ * spec.s;
  const restTips = {}, feet = [];
  for (const k of ['LH', 'LF', 'RH', 'RF']) {
    const [x, z] = spec.tips[k];
    restTips[k] = [x * spec.s, 0.011, z * spec.s + dz];
    feet.push([x * spec.s, z * spec.s + dz]);
  }
  let skinnedCheck = false;
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skinnedCheck = true; });
  if (!skinnedCheck) throw new Error(`${kind} 模型裡沒有蒙皮網格`);
  return () => {
    const scene = cloneSkinned(gltf.scene);
    const root = new THREE.Group();
    root.scale.setScalar(spec.s / 10);
    root.position.z = dz;
    root.add(scene);
    let material = null;
    scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.material = o.material.clone();
      o.material.side = THREE.FrontSide;
      if (!o.material.emissive) o.material.emissive = new THREE.Color(0);
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;   // 骨頭會把網格帶出原本的包圍球
      material = o.material;
    });
    return { root, material, restTips, feet: feet.map((f) => f.slice()) };
  };
}

// ---------------- 紅鹿 ----------------
// 程序化鹿：肩高約 1.4 m、腳位前 z≈0.42、後 z≈−0.45；模型放大 2.3 倍、往前移 0.26 讓前後腳對到同一個中心。
const DEER = { url: './models/red-deer-rigged.glb', s: 2.3, dz: 0.26, antlerY: 7.62 };   // antlerY：匯出座標（×10），這以上是鹿角
const LEG_BONES = ['LF', 'RF', 'LH', 'RH'];                // animals.js 鹿的 legs 順序：左前、右前、左後、右後（左＝−x）

/** 載入紅鹿，回傳產生器 (stag) => 鹿的模型與骨頭驅動器；母鹿把鹿角的頂點收進頭頂（不畫）。 */
export async function deerModelFactory() {
  const gltf = await loadGlb(DEER.url);
  let doeGeo = null;
  return (stag) => {
    const scene = cloneSkinned(gltf.scene);
    let mesh = null;
    scene.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
    if (!mesh) throw new Error('紅鹿模型裡沒有蒙皮網格');
    if (!stag) {
      if (!doeGeo) {
        doeGeo = mesh.geometry.clone();
        const p = doeGeo.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) > DEER.antlerY) p.setXYZ(i, 0, DEER.antlerY - 0.1, p.getZ(i));
        p.needsUpdate = true;
        doeGeo.computeBoundingSphere();
      }
      mesh.geometry = doeGeo;
    }
    mesh.material = mesh.material.clone();
    mesh.material.side = THREE.FrontSide;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const root = new THREE.Group();
    root.scale.setScalar(DEER.s / 10);
    root.position.z = DEER.dz;
    if (!stag) root.scale.multiplyScalar(0.92);   // 母鹿小一點
    root.add(scene);
    return { root, material: mesh.material, drive: deerDriver(root) };
  };
}

/** 鹿的骨頭驅動：只改轉動。每根骨頭在模型座標裡的朝向＝（這一幀的轉動）×（靜止朝向），寫回時換成相對父骨頭的局部轉動。 */
function deerDriver(root) {
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rest = {}, cur = {}, m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const n of Object.keys(bones)) {
    const q = new THREE.Quaternion();
    m.multiplyMatrices(inv, bones[n].matrixWorld).decompose(p, q, s);
    rest[n] = q; cur[n] = q.clone();
  }
  const driven = ['chest', 'neck', 'head', 'tail1', ...LEG_BONES.flatMap((k) => [k + '_up', k + '_lo', k + '_paw'])];
  const D = {}; for (const n of driven) D[n] = new THREE.Quaternion();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const rx = (a) => qa.setFromAxisAngle(X, a).clone();
  const ry = (a) => qb.setFromAxisAngle(Y, a).clone();
  /**
   * @param {{ legs: number[], lift: number[], headX: number, headY: number, tailY: number }} st
   *   legs：四條腿的擺角（animals.js 的 rotation.x，正＝腳往後）；lift：抬腳量 0–1；headX：低頭（正＝往下）；headY：轉頭；tailY：甩尾
   */
  return function update(st) {
    // 頭頸：低頭分給胸、頸、頭三節；轉頭分給頸、頭
    D.chest.copy(rx(st.headX * 0.22));
    D.neck.copy(D.chest).multiply(ry(st.headY * 0.6)).multiply(rx(st.headX * 0.85));
    D.head.copy(D.neck).multiply(ry(st.headY * 0.4)).multiply(rx(st.headX * 0.3));
    D.tail1.copy(ry(st.tailY * 0.7));
    LEG_BONES.forEach((k, i) => {
      const front = k[1] === 'F', a = st.legs[i] || 0, l = st.lift[i] || 0;
      D[k + '_up'].copy(rx(a));
      D[k + '_lo'].copy(D[k + '_up']).multiply(rx((front ? 1.1 : -1.0) * l));     // 抬腳時前腳腕往後折、後腳跗關節往前折
      D[k + '_paw'].copy(D[k + '_lo']).multiply(rx((front ? 0.6 : 0.9) * l));
    });
    for (const n of driven) cur[n].copy(D[n]).multiply(rest[n]);
    for (const n of driven) {
      const b = bones[n], par = b.parent && cur[b.parent.name] ? cur[b.parent.name] : null;
      if (par) b.quaternion.copy(qa.copy(par).invert().multiply(cur[n]));
      else b.quaternion.copy(cur[n]);
    }
  };
}

// ---------------- 道具 ----------------
// 模型座標：正面朝 +z、底面在 y=0、中心在原點。fit：'h' 依高度、'w' 依寬度（x 方向）等比縮放。
const PROPS = {
  noticeBoard: { url: './models/notice-board.glb', size: { h: 3.0 } },          // 約 2.7 m 寬、3.0 m 高（含小屋頂）
  guildCounter: { url: './models/guild-counter.glb', size: { h: 1.1 } },        // 高 1.1 m、每段約 2.2 m 寬
  fangMonument: { url: './models/fang-monument.glb', size: { h: 4.6 } }         // 碑高 4.6 m（放在 0.8 m 的八角石台上）
};

/**
 * 把道具放進場景（非同步；載入失敗就什麼都不放，呼叫端仍保留程序化版本時可用 onFail 補回）。
 * @param {THREE.Object3D} parent
 * @param {keyof PROPS} name
 * @param {THREE.Matrix4[]} mats  每個擺放位置的世界矩陣（正面＝本地 +z）
 */
export function placeProp(parent, name, mats, { onFail = null, shadow = true } = {}) {
  const spec = PROPS[name];
  return loadGlb(spec.url).then((gltf) => {
    const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
    const k = spec.size.h ? spec.size.h / size.y : spec.size.w / size.x;
    for (const M of mats) {
      const o = gltf.scene.clone();
      o.traverse((n) => { if (n.isMesh) { n.castShadow = shadow; n.receiveShadow = true; } });
      const g = new THREE.Group();
      g.add(o);
      o.scale.setScalar(k);
      o.position.y = -box.min.y * k;
      M.decompose(g.position, g.quaternion, g.scale);
      g.name = 'tripo-' + name;
      parent.add(g);
    }
    return { width: size.x * k, height: size.y * k, depth: size.z * k };
  }).catch((e) => { console.warn(`[f028] ${name} 模型載入失敗，改用程序化版本`, e); if (onFail) onFail(); return null; });
}
