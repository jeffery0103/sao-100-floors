// 真材質編好之前的替代材質。沒有貼圖、不掛 onBeforeCompile，全部共用少數幾組 program。
// 換的是所有 MeshStandardMaterial／Physical；ShaderMaterial、Basic、Sprite、Points、Line 不換。
import * as THREE from "three";

export function createQuickTwins(scene, { surfaceOnly = false } = {}) {
  const cache = new Map(); // 依原材質 uuid
  const swapped = new Map(); // 物件 → 原材質
  function quickTwin(m) {
    let q = cache.get(m.uuid);
    if (q) return q;
    const p = m.userData.tdParams; // 只有表面材質有
    const color = m.color.clone();
    if (p) color.multiply(new THREE.Color(p.meanLum, p.meanLum, p.meanLum));
    else if (m.map) color.multiplyScalar(0.6);
    q = new THREE.MeshStandardMaterial({
      color,
      metalness: m.metalness,
      roughness: p ? (p.roughMin + p.roughMax) / 2 : m.roughness,
      // 現在所有表面材質 vertexColors 都是 true，「原本吃不吃頂點色」要讀 userData.tdUseVCol
      vertexColors: m.userData.tdUseVCol ?? m.vertexColors,
      side: m.side,
      transparent: m.transparent,
      opacity: m.opacity,
      alphaTest: m.alphaTest,
      depthWrite: m.depthWrite,
      flatShading: m.flatShading,
      emissive: m.emissive.clone(),
      emissiveIntensity: m.emissiveIntensity,
    });
    q.name = "f80Quick";
    cache.set(m.uuid, q);
    return q;
  }
  function replaceMaterials(original, current, pred) {
    const list = [].concat(current);
    const next = [].concat(original).map((m, i) => pred(m) ? m : list[i]);
    return Array.isArray(original) ? next : next[0];
  }
  function restoreEntries(entries, pred) {
    for (const [object, original] of entries) {
      if (!swapped.has(object)) continue;
      object.material = replaceMaterials(original, object.material, pred);
      if ([].concat(original).every((m, i) => m === [].concat(object.material)[i])) swapped.delete(object);
    }
    if (!swapped.size) {
      for (const q of cache.values()) q.dispose();
      cache.clear();
    }
  }
  function swap(root, pred = () => true) {
    root.traverse((o) => {
      if (!o.isMesh || !o.material || swapped.has(o)) return;
      const real = o.material;
      const list = [].concat(real);
      const wants = (m) => m.isMeshStandardMaterial && m.name !== "f80Quick"
        && (!surfaceOnly || Boolean(m.userData.tdParams)) && pred(m);
      if (!list.some(wants)) return;
      const next = list.map((m) => wants(m) ? quickTwin(m) : m);
      o.material = Array.isArray(real) ? next : next[0];
      swapped.set(o, real);
    });
  }
  return {
    swapIn: () => swap(scene),
    add: (objects, pred) => objects.forEach((o) => swap(o, pred)),
    restore: (pred) => restoreEntries(swapped, pred),
    realMaterial: (o) => swapped.get(o) ?? o.material,
    // 一組成功才換上。地面有自己的代理與就緒條件，可由呼叫者保留替代材質。
    async compileReal(compile, nextFrame, { keep = () => false, active = () => true } = {}) {
      const groups = new Map();
      const allowed = (m) => !keep(m);
      for (const entry of swapped) {
        const [o, real] = entry;
        const candidate = replaceMaterials(real, o.material, allowed);
        if ([].concat(candidate).every((m, i) => m === [].concat(o.material)[i])) continue;
        const key = [].concat(candidate).map((m) => m.uuid).join() + (o.isInstancedMesh ? "i" : "") + (o.instanceColor ? "c" : "");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entry);
      }
      const surface = (g) => [].concat(g[0][1]).some((m) => allowed(m) && m.userData.tdParams);
      const list = [...groups.values()].sort((a, b) => surface(b) - surface(a));
      const done = [], arrived = [], surfaceGroups = [], surfaceReady = [];
      let start = performance.now(), failed = 0, restored = 0;
      for (const group of list) {
        if (performance.now() - start > 30) { await nextFrame(); start = performance.now(); }
        if (!active()) return { failed, restored, complete: false };
        const [probe, real] = group[0];
        const twin = probe.material;
        let ready;
        try {
          probe.material = replaceMaterials(real, twin, allowed);
          ready = Promise.resolve(compile(probe));
        } catch (error) {
          ready = Promise.reject(error);
        } finally {
          probe.material = twin;
        }
        const checked = ready.then(() => true, (error) => {
          failed++;
          console.warn("保留替代材質", error);
          return false;
        });
        if (surface(group)) {
          surfaceGroups.push(group);
          surfaceReady.push(checked);
        } else {
          done.push(checked.then((ok) => { if (ok) arrived.push(group); }));
        }
      }
      // 表面兩個幾何版本同時可用才換上，避免第一個版本提早觸發卡頓。
      done.push(Promise.all(surfaceReady).then((results) => {
        if (results.every(Boolean)) arrived.push(...surfaceGroups);
      }));
      let finished = false;
      Promise.all(done).then(() => { finished = true; });
      while (active() && (!finished || arrived.length)) {
        await nextFrame();
        if (!active()) break;
        // 第一次畫真材質也有成本，每幀最多換四組。
        for (const group of arrived.splice(0, 4)) {
          restoreEntries(group, allowed);
          restored++;
        }
      }
      return { failed, restored, complete: finished && !arrived.length };
    },
  };
}
