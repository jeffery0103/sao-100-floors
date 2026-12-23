import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { lightPeople } from './people-light.js';
import { lodFile } from './npcs.js';
import { folk, needed, shaded, shown } from './folk-places.js';

// What a person carries has its own mesh in the file. Here it joins the body, which saves a draw and a shadow draw.
export function joined(model) {
  const meshes = [];
  model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const body = meshes.find(m => m.name === 'Body');
  if (meshes.length > 1) {
    body.geometry = mergeGeometries([body,...meshes.filter(m => m !== body)].map(m => m.geometry));
    if (!body.geometry) throw Error('手持物無法併入人物');
    for (const m of meshes) if (m !== body) m.removeFromParent();
  }
  return body;
}

// Townspeople who stand at their trade, breathe, glance and blink.
export function createFolk(scene, quality = () => 'laptop') {
  const people = folk.map(({file,center:[x,y],yaw,always},i) => ({file,yaw,always,at:new T.Vector3(x,.8,-y),start:i*1.7,blink:2+i}));
  let time = 0, loading = false;

  async function load(p) {
    loading = p.asked = true;
    try {
      const {scene:model,animations} = await getSmartGltfLoader().loadAsync(lodFile(p.file,quality()));
      const clip = animations.find(a => a.name === 'Idle');
      if (!clip) throw Error(p.file+' 缺少動作 Idle');
      model.position.copy(p.at);
      model.rotation.y = p.yaw;
      p.body = joined(model);
      p.mixer = new T.AnimationMixer(model);
      p.mixer.clipAction(clip).play();
      p.mixer.setTime(p.start);
      p.model = model;
      lightPeople(model);
      scene.add(model);
    } finally {
      loading = false;
    }
  }

  return (player,hours,dt) => {
    time += dt;
    for (const p of people) {
      const distance = p.at.distanceTo(player);
      // One file at a time, so that a group does not arrive in a single frame.
      if (!p.asked && !loading && needed(distance)) load(p);
      if (!p.model) continue;
      p.model.visible = shown(distance,hours,p.always);
      if (!p.model.visible) continue;
      p.body.castShadow = shaded(distance);
      p.mixer.update(dt);
      if (time > p.blink+.16) p.blink = time+2+3*Math.random();
      p.body.morphTargetInfluences[0] = Math.sin(Math.PI*T.MathUtils.clamp((time-p.blink)/.16,0,1));
    }
  };
}
