// Loads Yue and puts the poses of rival-motion.js on him.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { createPoser } from './poses.js';
import { createMotion } from './rival-motion.js';
import { createSway } from './xi-sway.js';
import { yue, gait } from './rival-data.js';

const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];
const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offCollar:'ClavicleL',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',
    offTips:'TipsL',offThumb:'ThumbL',...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.078,.034],curl:{fingers:1.2,tips:1.1,thumb:.5},away:{},
  knee:new T.Vector3(1,0,0)
};
// The two ends of his sash, in the terms of xi-sway.js.
const sash = {
  SashA:{count:3,hold:.004,drag:.2,fall:.0032,widest:26,up:60,turn:9,ahead:.3,right:.3,quiet:{drag:.7,widest:4,turn:3}},
  SashB:{count:3,hold:.005,drag:.22,fall:.0032,widest:24,up:60,turn:9,ahead:.3,right:.3,quiet:{drag:.7,widest:4,turn:3}}
};
const faces = {win:['Grin',1],greet:['Grin',.35],lunge:['Stern',.8],whirl:['Stern',.5],hurt:['Stern',1],stagger:['Stern',1],combo:['Stern',.4],kneel:['Stern',.3]};

export async function loadYue({calm = false} = {}) {
  const {scene:model} = await getSmartGltfLoader().loadAsync('./rival.glb'), group = new T.Group(), root = new T.Group();
  const spear = model.getObjectByName('Spear_R');
  let face;
  model.traverse(n => {
    if (!n.isMesh) return;
    n.castShadow = n.receiveShadow = true;
    // The bounds of the built pose do not hold once he lunges.
    if (n.isSkinnedMesh) { n.frustumCulled = false; face = n; }
  });
  // The ankles stand over the middle, or a planted foot would slide while he turns round.
  model.position.z = .022;
  group.add(model);
  group.rotation.y = -Math.PI/2;
  root.add(group);
  const poser = createPoser({group,model,rig,updatePose() {}},yue,gait), motion = createMotion();
  poser.grip.add(spear);
  spear.position.set(0,0,0);
  spear.rotation.set(0,0,0);
  const bone = name => model.getObjectByName(name);
  const sway = createSway(model,[[bone('ThighL'),bone('CalfL'),.12],[bone('ThighR'),bone('CalfR'),.11],[bone('Pelvis'),bone('Spine'),.13]],calm,sash);
  const {morphTargetDictionary:keys,morphTargetInfluences:look} = face;
  let time = 0, blink = 2;
  return {
    root,motion,poser,sway,spear,face,
    // After motion.step: one step of 1/60 s.
    show() {
      const {pose,act,body} = motion;
      time += 1/60;
      root.position.set(body.x,body.y,body.z);
      root.rotation.y = body.yaw;
      spear.position.y = -pose.slip;
      // The poser takes the bone above the hips as it finds it. In a leap it would lag a step behind.
      root.updateMatrixWorld(true);
      poser.apply({...pose,both:[pose.gap,1-pose.free,pose.lift]},1,1/60,!act);
      sway.step();
      if (time > blink+.16) blink = time+2.2+2.6*Math.random();
      const [now,most] = faces[act?.name] ?? [];
      for (const name of ['Grin','Stern']) look[keys[name]] += ((name === now ? most : 0)-look[keys[name]])*.12;
      look[keys.Blink] = Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1));
    }
  };
}
