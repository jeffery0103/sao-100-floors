// 第 46 層｜Boss 模型載入層（可替換）
// 目前是 B+ 畫風的程序化模型（Blender 程序化建模，build_bixi.py v8：連續穹頂背甲（前緣有頸口）、短鈍龜頭；ART_DIRECTION_BIBLE §1 日系半寫實動畫 3D）。之後換成 Meshy 生成的版本時，
// 只要提供一個 glb（+Z 為面向、1 單位 = 1 m、腳底在 y≈0、原點約在背甲中心），並在 NODES 裡對上節點名稱即可；
// 也可以用網址 ?boss=<glb 路徑> 臨時載入。缺的「選配節點」會列在 rig.missing，在 HUD 的偵錯行和 window.__demo 顯示，不會靜默吞掉。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { applyBossMaterials } from './boss-mats.js';

export const BOSS_MODEL = {
  url: './models/bixi.glb',
  scale: 1,
  nodes: { // 必要：body、neck、head；其餘選配（缺了對應動作就不播）
    body: 'Body', neck: 'Neck', head: 'Head', jaw: 'Jaw',
    foreL: 'ForeLeg_L', foreR: 'ForeLeg_R', hindL: 'HindLeg_L', hindR: 'HindLeg_R', tail: 'Tail',
    stele: 'Stele', steleBase: 'SteleBase', fragPrefix: 'SteleFrag_',
  },
};

export async function loadBossModel(url = BOSS_MODEL.url, spec = BOSS_MODEL) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const root = new THREE.Group(); root.name = 'bixi-root'; root.rotation.order = 'YXZ';
  root.add(gltf.scene); gltf.scene.scale.setScalar(spec.scale);
  const find = (n) => (n ? gltf.scene.getObjectByName(n) || null : null);
  const N = spec.nodes;
  const rig = { root, scene: gltf.scene, missing: [] };
  for (const k of ['body', 'neck', 'head']) { rig[k] = find(N[k]); if (!rig[k]) throw new Error(`Boss 模型缺少必要節點「${N[k]}」：${url}`); }
  for (const k of ['jaw', 'foreL', 'foreR', 'hindL', 'hindR', 'tail', 'stele', 'steleBase']) { rig[k] = find(N[k]); if (!rig[k]) rig.missing.push(N[k]); }
  rig.frags = []; for (let i = 1; i < 10; i++) { const f = find(N.fragPrefix + i); if (f) rig.frags.push(f); }
  if (rig.frags.length < 3) rig.missing.push(`${N.fragPrefix}1..（碎片 ${rig.frags.length} 塊，規格要 3–5 塊）`);
  rig.rest = {};
  for (const k of ['body', 'neck', 'head', 'jaw', 'foreL', 'foreR', 'hindL', 'hindR', 'tail', 'stele']) if (rig[k]) rig.rest[k] = { p: rig[k].position.clone(), r: rig[k].rotation.clone() };
  rig.mats = new Set(); let tri = 0;
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    const idx = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; tri += idx / 3;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) rig.mats.add(m);
  });
  rig.triangles = Math.round(tri);
  applyBossMaterials(rig);   // B+ 柔和分層明暗：天青釉殼、苔綠鱗皮、石灰白粗石碑（boss-mats.js）
  return rig;
}
