// The new Kirito: heroes.js loads him as the floor's Kirito. His moves, reach and numbers stay those of
// combat-data.js; this file holds the measures of the new figure and may be read without a browser.
import { clearFace, warmSkin } from './yuuki.js';
import { paintExpression } from '../../shared/avatar/expression.js';

const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];

export const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offTips:'TipsL',offThumb:'ThumbL',
    ...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.072,.024],curl:{fingers:1.12,tips:.62,thumb:.45},
  open:.30,
  away:{rest:[.16,-.33,.99],back:[.3,-.3,1.12],forward:[-.04,-.36,.93]},
  // On the back, outside the coat, from the right shoulder to the left hip.
  sheath:{bone:'chest',mouth:[-.215,.145,1.400],tip:[-.140,-.120,.60],out:[-1,0,0]}
};

export const leg = {hip:[.082,.885],upper:.387,lower:.403,rest:.113};
export const sole = {height:.096,heel:-.066,ball:.098,toe:.190,bend:32};

// Only the measures of his legs change. Who already took the old ones as a base keeps them.
export function refit(gaits) { gaits.kirito = {...gaits.kirito,leg,sole}; }

// Where his fringe begins, and how bright his skin is against the light of the game. See yuuki.js.
export const chin = 1.450, lift = [1.45,1.22,1.20];

export async function loadKirito() {
  const T = await import('three'), {getSmartGltfLoader} = await import('../floor-001/glb-rig-loader.js');
  const small = matchMedia('(pointer: coarse)').matches;
  const {scene:model} = await getSmartGltfLoader().loadAsync(small ? './hero_kirito_low.glb' : './hero_kirito.glb'), group = new T.Group();
  let face;
  model.traverse(n => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.customDepthMaterial = clearFace(T,chin); face = n; } });
  group.add(model);
  const {Blink} = face.morphTargetDictionary;
  let blink = 2;
  return {
    group,model,rig:{...rig,knee:new T.Vector3(1,0,0)},face,hasSkin:true,
    finish:() => warmSkin(face.material,lift),
    updatePose({time = 0, expression}) {
      if (time > blink+.16) blink = time+2.4+2.8*Math.random();
      paintExpression(face,{...expression,blink:Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1))});
    }
  };
}
