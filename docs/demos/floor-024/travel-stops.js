// Travel stones that stand on a road or inside a ground of its own, not in a place of world/shapes.json. Map metres. No DOM and no Three.js here.
// Each one is remembered once the player has come within `reach` of it, like the stones of the places.
import { field as chamber, floor } from './chamber-plan.js';

export const reach = 6;
// The causeway: the mooring platform half way along the side channel (routes reed-shore--old-sluice, 0.8 m to 3.0 m).
const platform = 1924, rise = .8+(3-.8)*(platform-1468)/(2380-1468);
export const stops = [
  {id:'channel-causeway',name:'側渠堤道',stone:[1.6,platform],arrive:[0,platform],level:+rise.toFixed(2),yaw:-1.57,open:true,stop:true},
  // The hall of the lock chamber, at the stone the floor guardian's fight starts from.
  {id:'bellback-arena',name:'閘室入口',stone:chamber.props[0].center,arrive:[chamber.props[0].center[0]+1.8,chamber.props[0].center[1]-1],level:floor,yaw:-2.16,open:true,stop:true},
  // Life-skill teachers and stations, so testers can try each minigame (?travel=all opens them).
  {id:'life-herbalist',name:'葛芸炭爐',stone:[-28,100],arrive:[-28,99],level:.8,yaw:0,open:true,stop:true},
  {id:'life-herbs',name:'白縫葉採集點',stone:[0.5,133],arrive:[0.5,132],level:.8,yaw:0,open:true,stop:true},
  {id:'life-smithy',name:'回鉚鐵鋪',stone:[-111,32.5],arrive:[-111,31.5],level:.8,yaw:0,open:true,stop:true},
  {id:'life-tangli',name:'棠梨藥櫃',stone:[-99,36.8],arrive:[-99,35.8],level:.8,yaw:0,open:true,stop:true},
  {id:'life-fisher',name:'碼頭漁夫',stone:[-91,37.5],arrive:[-91,36.5],level:.8,yaw:0,open:true,stop:true}
];
// The scenes the phone checklist visits, each with the stone that takes the player there.
export const checklist = {'轉移門廣場':'panareze','晨曦漁港':'dawn-harbor','決鬥小島':'duel-island','蘆葦淺灘':'reed-shore','沉沒舊城':'sunken-town',
  '側渠堤道':'channel-causeway','閘室入口':'bellback-arena','霧隱群島':'mist-isles','訓練場':'training-yard'};
// `?travel=all` opens every stone at once, for testers.
export const allOpen = search => new URLSearchParams(search).get('travel') === 'all';
