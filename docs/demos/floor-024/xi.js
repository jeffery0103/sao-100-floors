// Loads Xi and puts the poses of xi-motion.js on her.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { createPoser } from './poses.js';
import { createMotion } from './xi-motion.js';
import { createSway } from './xi-sway.js';
import { xi, gait } from './xi-data.js';

const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];
const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offTips:'TipsL',offThumb:'ThumbL',
    ...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.082,.028],curl:{fingers:1.12,tips:.62,thumb:.45},away:{},
  // Without it the thigh rolls half a turn against the calf and the trousers wring at the knee.
  knee:new T.Vector3(1,0,0)
};

export async function loadXi({calm = false} = {}) {
  const {scene:model} = await getSmartGltfLoader().loadAsync('./xi.glb'), group = new T.Group(), root = new T.Group();
  const sword = model.getObjectByName('Sword_X');
  let face;
  model.traverse(n => {
    if (!n.isMesh) return;
    n.castShadow = n.receiveShadow = true;
    // The bounds of the built pose do not hold once she lunges.
    if (n.isSkinnedMesh) { n.frustumCulled = false; face = n; }
  });
  group.add(model);
  group.rotation.y = -Math.PI/2;
  root.add(group);
  const poser = createPoser({group,model,rig,updatePose() {}},xi,gait), motion = createMotion();
  sword.position.set(0,0,0);
  poser.grip.add(sword);
  const bone = name => model.getObjectByName(name);
  const sway = createSway(model,[[bone('Chest'),bone('Neck'),.118],[bone('Pelvis'),bone('Chest'),.112],[bone('ThighL'),bone('CalfL'),.10]],calm);
  const {Blink} = face.morphTargetDictionary;
  const up = new T.Vector3(), turn = new T.Quaternion(), world = new T.Quaternion();
  let time = 0, blink = 2;
  return {
    root,motion,poser,sway,sword,face,
    // After motion.step: one step of 1/60 s. look turns the head to her left, in radians.
    show(look = 0) {
      const {pose,act,body} = motion;
      time += 1/60;
      root.position.set(body.x,body.y,body.z);
      root.rotation.y = body.yaw;
      // Her `off` is where the free hand is. For the heroes `off` is how far a skill moves the left arm.
      const {off,...rest} = pose;
      poser.apply({...rest,freeHand:off},1,1/60,!act);
      if (look) for (const [name,share] of [['Neck',.4],['Head',.6]]) {
        const b = bone(name);
        up.set(0,1,0).applyQuaternion(b.parent.getWorldQuaternion(world).invert());
        b.quaternion.premultiply(turn.setFromAxisAngle(up,look*share));
      }
      sway.step();
      if (time > blink+.16) blink = time+2.2+2.6*Math.random();
      face.morphTargetInfluences[Blink] = Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1));
    }
  };
}
