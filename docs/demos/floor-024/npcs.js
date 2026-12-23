import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { lightPeople } from './people-light.js';

export async function loadProps() {
  const { scene } = await getSmartGltfLoader().loadAsync('./props.glb');
  return (name, parent, position, yaw = 0) => {
    const source = scene.getObjectByName(name);
    if (!source) throw Error('道具不存在 ' + name);
    const copy = source.clone();
    copy.position.set(...position);
    copy.rotation.set(0, yaw, 0);
    parent.add(copy);
    return copy;
  };
}

// The lighter twin (<name>_low.glb) of a person off the laptop level.
export const lodFile = (file, level) => level === 'laptop' ? file : file.replace(/\.glb$/, '_low.glb');

export async function loadNpc(file, position, yaw) {
  const { scene: model, animations } = await getSmartGltfLoader().loadAsync(file);
  model.position.set(...position);
  model.rotation.y = yaw;
  lightPeople(model);
  const mixer = new T.AnimationMixer(model);
  const [idle, talk] = ['Idle', 'Talk'].map(name => {
    const clip = animations.find(item => item.name === name);
    if (!clip) throw Error(file + ' 缺少動作 ' + name);
    return mixer.clipAction(clip).play();
  });
  talk.setEffectiveWeight(0);
  let face;
  model.traverse(object => { if (object.morphTargetDictionary) face = object; });
  const { Blink, Talk } = face.morphTargetDictionary;
  let speech = 0, time = 0, nextBlink = 2;
  return {
    model,
    update(dt, talking) {
      time += dt;
      speech = T.MathUtils.damp(speech, Number(talking), 6, dt);
      idle.setEffectiveWeight(1 - speech);
      talk.setEffectiveWeight(speech);
      mixer.update(dt);
      if (time > nextBlink + .16) nextBlink = time + 1.8 + 3 * Math.random();
      face.morphTargetInfluences[Blink] = Math.sin(Math.PI * T.MathUtils.clamp((time - nextBlink) / .16, 0, 1));
      const open = .5 + .3 * Math.sin(time * 17) + .2 * Math.sin(time * 29);
      face.morphTargetInfluences[Talk] = speech * open;
    }
  };
}
