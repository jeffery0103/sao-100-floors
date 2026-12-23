// 地上的掉落物：一個 InstancedMesh（一次繪製），依稀有度上色；玩家走近 1.8 公尺自動拾取。
import * as T from '../floor-041/three.module.min.js';
import { ITEMS, RARITY } from './drops.js';

const MAX = 32;
export class Loot {
  constructor(scene, { bag, sfx, hud, heightAt }) {
    Object.assign(this, { bag, sfx, hud, heightAt });
    this.items = []; this.picked = 0;
    const m = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.mesh = new T.InstancedMesh(new T.OctahedronGeometry(0.28), m, MAX);
    this.mesh.name = 'loot'; this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    scene.add(this.mesh);
    this.o = new T.Object3D(); this.c = new T.Color();
  }
  // 在 (x, y) 附近散開放下
  drop(list, x, y) {
    list.forEach((d, i) => {
      if (this.items.length >= MAX) this.collect(this.items[0]);
      const a = i * 2.4 + Math.random(), r = 0.8 + Math.random() * 0.6;
      this.items.push({ ...d, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, t: 0 });
    });
  }
  collect(it) {
    this.items.splice(this.items.indexOf(it), 1);
    this.bag.add(it.item, it.n); this.picked++;
    this.sfx?.play('pickup');
    const def = ITEMS[it.item]; this.hud?.flash(`拾取 ${def.name} ×${it.n}（${RARITY[def.rarity].name}）`);
  }
  update(dt, t, px, py) {
    for (const it of [...this.items]) { it.t += dt; if (it.t > 0.5 && Math.hypot(it.x - px, it.y - py) < 1.8) this.collect(it); }
    this.items.forEach((it, i) => {
      this.o.position.set(it.x, this.heightAt(it.x, it.y) + 0.55 + Math.sin(t * 3 + i) * 0.12, -it.y);
      this.o.rotation.set(0, t * 2 + i, 0); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix);
      this.c.set(RARITY[ITEMS[it.item].rarity].color).multiplyScalar(1.6); this.mesh.setColorAt(i, this.c);
    });
    this.mesh.count = this.items.length; this.mesh.visible = this.items.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
