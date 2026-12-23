// 轉移門、佈告欄與鎮民：皆為 repo 既有共用模型，以相對路徑載入，進場後才下載。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../../../shared/models/rig-loader.js';
import { FOLK } from './places.js';
import { createBlob } from './blob.js';
import { shadowOnly } from './world.js';

export async function loadGate(scene, [x, y, z, ry, height]) {
  const g = await getSmartGltfLoader().loadAsync('../../shared/models/landmarks/landmark_teleport_gate_arch.glb');
  const o = g.scene, box = new THREE.Box3().setFromObject(o), s = height / (box.max.y - box.min.y), c = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  o.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  holder.add(o);
  holder.scale.setScalar(s);
  holder.position.set(x, y, z);
  holder.rotation.y = ry;
  o.traverse((n) => { if (n.isMesh) n.receiveShadow = true; });
  // 門本身約 11 萬面，影子改用剪影相同的簡化板
  const sil = new THREE.Shape([[-5.3, 0], [-5.2, 9.5], [-4.4, 10.3], [-4, 11.7], [-3.6, 10.8], [-1.45, 12.5], [0, 14], [1.6, 12.5], [3.7, 10.8], [4.1, 11.7], [4.5, 10.3], [5.3, 9.5], [5.4, 0]].map((p) => new THREE.Vector2(...p)));
  sil.holes.push(new THREE.Path([[-1.65, 0], [-1.65, 7], [-1.25, 8.75], [0, 10], [1.4, 8.75], [1.75, 7], [1.75, 0]].map((p) => new THREE.Vector2(...p))));
  const plate = shadowOnly(new THREE.InstancedMesh(new THREE.ExtrudeGeometry(sil, { depth: 1, bevelEnabled: false }).translate(0, 0, -1.54), new THREE.MeshBasicMaterial(), 1));
  plate.setMatrixAt(0, new THREE.Matrix4());
  plate.frustumCulled = false;
  plate.scale.setScalar(1 / s);
  holder.add(plate);
  scene.add(holder);
  holder.updateMatrixWorld(true);
  return holder;
}

/** 公會任務佈告欄（共用模型 prop_guild_quest_board，約 9.5 萬面）。影子與碰撞共用同一組簡單方塊。 */
export async function loadBoard(scene, body, [x, y, z], ry) {
  const o = (await getSmartGltfLoader().loadAsync('../../shared/models/props/prop_guild_quest_board.glb')).scene;
  const s = 2.8 / new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y, holder = new THREE.Group();
  o.scale.setScalar(s);
  o.traverse((n) => { if (n.isMesh) n.receiveShadow = true; });
  const slab = (w, h, d, px, py) => new THREE.BoxGeometry(w, h, d).translate(px, py + h / 2, 0).toNonIndexed();
  const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-.63, 2.05], [.63, 2.05], [0, 2.72]].map((p) => new THREE.Vector2(...p))), { depth: 2.24, bevelEnabled: false }).translate(0, 0, -1.12).rotateY(Math.PI / 2);
  const hull = mergeGeometries([slab(2.6, .07, 1.38, 0, 0), slab(.3, .42, 1.06, -1, 0), slab(.3, .42, 1.06, 1, 0), slab(.2, 2.05, .2, -1, 0), slab(.2, 2.05, .2, 1, 0), slab(2, 1.35, .14, 0, .7), roof]);
  const cast = shadowOnly(new THREE.InstancedMesh(hull, new THREE.MeshBasicMaterial(), 1));
  cast.setMatrixAt(0, new THREE.Matrix4());
  holder.add(o, cast);
  holder.position.set(x, body.floor(x, y + 3, z, 12), z);
  holder.rotation.y = ry;
  scene.add(holder);
  holder.updateMatrixWorld(true);
  body.add(hull.clone().applyMatrix4(holder.matrixWorld));
  return { update(p) { o.visible = p.distanceToSquared(holder.position) < 1e4; } };
}

/** 沒有骨架的人物：胸口起伏、上身微晃，腳不動。 */
function breathe(o, clock) {
  o.traverse((n) => {
    if (!n.isMesh) return;
    n.material.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock;
      sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 bw = modelMatrix * vec4( transformed, 1. );
        float bh = bw.y - modelMatrix[ 3 ].y; // 模型原點在腰部
        vec3 bs = vec3( .012 * sin( uT * .55 ), .004 * sin( uT * 1.7 ), .008 * sin( uT * .8 + 1. ) ) * smoothstep( -.1, .85, bh );
        transformed += transpose( mat3( modelMatrix ) ) * bs / dot( modelMatrix[ 0 ].xyz, modelMatrix[ 0 ].xyz );
        #include <project_vertex>`);
    };
  });
}

export function createFolk(scene, world, mobile, fine) {
  const list = [], clock = { value: 0 };
  let stopped = false;
  const floorAt = (x, y, z) => { const h = world.floor(x, y + 3, z, 12); return Number.isFinite(h) ? h : y; };
  async function load() {
    const gl = getSmartGltfLoader();
    for (const f of mobile ? FOLK.filter((x) => x.text) : FOLK) {
      const hero = fine && f.fine, g = await gl.loadAsync(hero ? f.fine.url : `../floor-024/${f.file}.glb`);
      if (stopped) return;
      if (hero) breathe(g.scene, clock);
      const o = hero ? new THREE.Group().add(g.scene) : g.scene, mixer = new THREE.AnimationMixer(o), clip = (n) => g.animations.find((c) => c.name === n);
      const start = f.at ?? f.walk[0];
      if (hero) o.scale.setScalar(f.fine.scale);
      o.position.set(start[0], floorAt(...start), start[2]);
      o.traverse((n) => { if (n.isMesh) { n.receiveShadow = true; n.frustumCulled = false; } });
      const idle = clip('Idle') && mixer.clipAction(clip('Idle')), walk = clip('Walk') && mixer.clipAction(clip('Walk')), talk = clip('Talk') && mixer.clipAction(clip('Talk'));
      if (f.at) o.rotation.y = Math.atan2(f.look[0] - f.at[0], f.look[2] - f.at[2]);
      const main = f.walk ? walk : idle;
      main?.play();
      if (f.walk && main) main.timeScale = f.speed / 1.2;
      mixer.setTime(Math.random() * 4);
      scene.add(o);
      list.push({ ...f, o, blob: createBlob(scene, world), mixer, idle, talk, leg: 1, home: o.rotation.y, talking: 0, blend: 0 });
    }
  }
  const d = new THREE.Vector3();
  return {
    load, list,
    talk(id) { const n = list.find((x) => x.id === id); if (n) n.talking = 6; },
    update(dt, player) {
      clock.value += dt;
      for (const n of list) {
        const dist = d.subVectors(player, n.o.position).length();
        n.o.visible = dist < (fine && n.fine ? 60 : 150);
        n.blob.update(dt, n.o.position, n.o.position.y, dist < 90);
        if (dist > 70) continue;
        if (n.walk) {
          const t = n.walk[n.leg], dx = t[0] - n.o.position.x, dz = t[2] - n.o.position.z, l = Math.hypot(dx, dz);
          const hold = dist < 1.3;                                 // 擋到玩家時停下
          if (l < .3) n.leg = (n.leg + 1) % n.walk.length;
          else if (!hold) {
            n.o.position.x += dx / l * n.speed * dt;
            n.o.position.z += dz / l * n.speed * dt;
            n.o.position.y = floorAt(n.o.position.x, n.o.position.y, n.o.position.z);
            const a = Math.atan2(dx, dz) - n.o.rotation.y;
            n.o.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 6);
          }
          if (!hold) n.mixer.update(dt);
          continue;
        }
        n.talking = Math.max(0, n.talking - dt);
        const want = n.talking > 0 || dist < 3.2 ? Math.atan2(d.x, d.z) : n.home, a = want - n.o.rotation.y;
        n.o.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 4);
        if (n.talk) {
          const k = n.talking > 0 ? 1 : 0;
          if (k && !n.talk.isRunning()) n.talk.play();
          n.blend += (k - n.blend) * Math.min(1, dt * 6);
          n.talk.setEffectiveWeight(n.blend);
          n.idle?.setEffectiveWeight(1 - n.blend);
        }
        n.mixer.update(dt);
      }
    },
    dispose() { stopped = true; list.forEach((n) => { n.mixer.stopAllAction(); n.blob.dispose(); n.o.removeFromParent(); }); }
  };
}
