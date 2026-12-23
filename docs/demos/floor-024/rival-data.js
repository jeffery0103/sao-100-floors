// Every number of Yue (岳), the challenger with the spear. Units and pose keys as in combat-data.js: hand is his right
// hand, blade the way the point looks. Both hands hold one shaft, so there is more:
//   gap    from the right hand to the left one along the shaft
//   slip   where the right hand holds: metres from the wrapped grip towards the point
//   lift   the left elbow: 0 hangs, 1 is level. wing: the right one
//   free   how far the left hand has let go (0 to 1), and then freeHand: where it is, on the chest of a man who stands
//          straight, and freeCurl: how far it is closed, in degrees
//   nod    head bowed, in degrees          sway   hips to the right
//   turn   the whole body, degrees to the left          aside  how far he has gone to the right, next to `step`
//   feet   steps of a move: from `from` to `to` the foot goes to [forward, right, degrees to the left] of the spot where
//          the move began. `wide` bows the way out to the right, `fly` is a leap of that height. Without `at` the foot
//          turns on its ball to `face`. Between its steps a foot never moves.
//   by     what a hit is made with, see spearAt. flash: the step in which the light of a thrust starts
import { gaits } from './gait.js';

// A bladed stance, the left foot ahead. The butt rests at the right hip and the point looks at the other's chest.
const ready = {twist:-34,lean:7,hips:[-.01,-.13],hand:[.02,.27,.99],blade:[.985,-.165,.05],gap:.5,slip:-.2,lift:0,wing:0,free:0,nod:0,sway:0,turn:0,aside:0,
  freeHand:[.1,-.33,1],freeCurl:22};
// Out of a fight the spear stands beside him, as in the model's own resting clip, or comes along at his side.
const carry = {...ready,twist:0,lean:0,hips:[0,-.025],hand:[.21,.325,1.1],blade:[0,.02,1],gap:-.16,slip:.338,free:1};
const trail = {...carry,hand:[.06,.34,1.02],blade:[.96,-.08,.27],slip:.06};
const settle = (...keys) => [...keys,{at:26,...ready}];

// Every attack is made with the right hand at the very butt, so that no stub sticks in the wrist or the chest. It slides there while the left hand keeps the spear in place.
const moves = [
  // 1: straight thrust. The rear foot gathers under him, then the shaft runs through the left hand.
  {windup:22,active:5,recover:11,hits:[[22,28]],by:'point',flash:26,damage:[300],stop:3,path:[
    {at:7,twist:-48,hips:[-.07,-.15],sway:.01},
    {at:15,twist:-66,lean:1,hips:[-.15,-.18],hand:[-.36,.28,1.1],blade:[.985,-.16,-.04],gap:.84,slip:-.71,wing:1.1,sway:.04,nod:4},
    {at:17,step:0},
    {at:20,twist:-68,lean:1,hips:[-.15,-.19],hand:[-.38,.28,1.11],blade:[.985,-.16,-.04],gap:.85,slip:-.71},
    {at:24,twist:-44,lean:10,hips:[.06,-.18],hand:[.02,.31,1.08],blade:[.995,-.11,0],gap:.74},
    {at:27,twist:-4,lean:17,hips:[.16,-.23],hand:[.48,.14,1.06],blade:[1,-.08,.03],gap:.44,step:.56,sway:-.02,nod:-6},
    {at:30,twist:-2,lean:17,hips:[.17,-.24],hand:[.49,.14,1.05],blade:[1,-.08,.03],gap:.43,slip:-.71,wing:1},
    {at:38,twist:2,lean:10,hips:[.07,-.16],hand:[.36,.17,1.07],blade:[.95,-.3,-.04],gap:.42,wing:.5,step:.56,sway:0,nod:0}
  ],feet:[{side:'right',from:2,to:11,at:[.07,.17,-46]},{side:'left',from:17,to:25,at:[.94,-.1,0]},{side:'right',from:30,to:38,at:[.36,.17,-44]}],
  settle:settle({at:10,twist:-14,hand:[.2,.23,1.04],gap:.45,slip:-.4})},
  // 2: level sweep, low on his left to his right.
  {windup:15,active:7,recover:8,hits:[[15,22]],by:'shaft',damage:[320],stop:3,path:[
    {at:5,twist:20,hand:[.34,.16,1.09],blade:[.72,-.66,-.16],gap:.45,slip:-.71,turn:6},
    {at:10,twist:34,lean:11,hips:[-.02,-.17],hand:[.3,.17,1.08],blade:[.28,-.9,-.32],gap:.46,turn:14,sway:-.03,step:0},
    {at:14,twist:4},
    {at:15,lift:0,hand:[.34,.13,1.02],blade:[.68,-.7,-.2]},
    {at:18,twist:-26,lean:13,hips:[.07,-.17],lift:.5,hand:[.38,.05,.98],blade:[1,.06,-.08],gap:.46,turn:-4,step:.38},
    {at:22,twist:-46,lean:10,lift:1.1,hand:[.35,-.08,.97],blade:[.5,.86,.02],gap:.45,turn:-18,step:.4},
    {at:30,twist:-50,lean:9,hips:[.02,-.16],lift:1.2,hand:[.3,-.08,.96],blade:[-.02,.99,-.06],gap:.42,turn:-26,step:.4,sway:.03}
  ],feet:[{side:'left',from:9,to:17,at:[.68,-.12,-4]},{side:'right',from:16,to:24,at:[.2,.18,-58]}],
  settle:settle({at:11,lift:.4,twist:-40,hand:[.22,.14,1],blade:[.72,.68,-.02],turn:-10,slip:-.4})},
  // 3: rising cut from the lower right. The rear foot passes and carries it.
  {windup:15,active:7,recover:8,hits:[[15,22]],by:'shaft',damage:[320],stop:3,path:[
    {at:8,twist:-54,lean:13,hips:[-.02,-.19],lift:1.2,hand:[.34,.04,.95],blade:[.02,.93,-.36],gap:.43,slip:-.71,turn:-24,step:0},
    {at:14,twist:-34},
    {at:15,lift:.9,hand:[.34,.06,.99],blade:[.6,.7,-.38]},
    {at:18,twist:-8,lean:3,hips:[.07,-.12],hand:[.36,.16,1.08],blade:[.97,.02,.22],gap:.46,turn:4,step:.42,sway:0},
    {at:22,lift:0,twist:24,lean:-4,hips:[.06,-.06],hand:[.33,.22,1.14],blade:[.46,-.54,.71],gap:.48,turn:16,step:.46},
    {at:30,twist:34,lean:-4,hips:[.03,-.07],hand:[.35,.23,1.14],blade:[.12,-.66,.75],gap:.48,turn:24,step:.46}
  ],feet:[{side:'right',from:8,to:18,at:[.86,.14,-8],wide:.04},{side:'left',from:20,to:28,face:34}],
  settle:settle({at:12,twist:6,hand:[.28,.21,1.08],blade:[.8,-.36,.46],gap:.48,turn:8,slip:-.4})},
  // 4: once round to the left on the front foot, the spear trailing over the right shoulder, then down from overhead.
  {windup:27,active:6,recover:17,hits:[[27,34]],by:'shaft',damage:[560],stop:6,heavy:true,path:[
    {at:4,twist:30,lean:2,hips:[.02,-.11],hand:[.36,.23,1.16],blade:[.14,-.45,.88],gap:.44,slip:-.71,turn:56,step:.06},
    {at:9,twist:16,lean:4,hips:[.02,-.13],hand:[.32,.22,1.24],blade:[-.06,-.06,.99],gap:.42,turn:140,step:.24,aside:.05},
    {at:15,twist:-16,lean:0,hips:[0,-.1],hand:[.27,.24,1.36],blade:[-.4,.24,.88],gap:.37,turn:256,step:.4,aside:.07},
    {at:21,twist:-26,lean:-8,hips:[-.05,-.05],hand:[.2,.21,1.44],blade:[-.64,.2,.74],gap:.36,turn:348,step:.5,aside:.03},
    {at:25,twist:-22,lean:-10,hips:[-.06,-.04],hand:[.2,.2,1.5],blade:[-.62,.14,.78],turn:360,step:.6,aside:0},
    {at:28,twist:-12,lean:6,hips:[.03,-.1],hand:[.36,.16,1.4],blade:[.4,.03,.91],gap:.4,step:.74},
    {at:31,twist:-4,lean:25,hips:[.12,-.2],hand:[.56,.14,1.07],blade:[.98,0,-.1],gap:.43,step:.86},
    {at:34,twist:2,lean:31,hips:[.15,-.27],hand:[.57,.13,.85],blade:[.93,0,-.36],step:.9},
    {at:38,twist:2,lean:31,hips:[.15,-.27],hand:[.56,.13,.85],blade:[.93,0,-.36],gap:.43},
    {at:50,twist:-14,lean:14,hips:[.04,-.17],hand:[.22,.22,.97],blade:[.97,-.15,-.14],gap:.48,slip:-.5,turn:360,step:.9}
  ],feet:[{side:'right',from:1,to:9,face:120},{side:'left',from:8,to:29,at:[1.28,-.12,362],wide:.6},{side:'right',from:9,to:17,face:230},{side:'right',from:17,to:25,face:316},
    {side:'right',from:38,to:47,at:[.7,.17,316]}],
  settle:settle({at:10,twist:-24,hand:[.12,.25,.98],blade:[.98,-.16,-.04],gap:.49,slip:-.34})}
];

const skills = {
  // Draws the spear back to its butt, crouches, and goes through in one low leap.
  lunge:{name:'潮頭一線',windup:42,active:12,recover:34,dash:3.5,hits:[[42,56]],by:'point',flash:50,damage:[760],stop:8,heavy:true,path:[
    {at:12,twist:-50,lean:10,hips:[-.06,-.2],hand:[-.06,.29,1],blade:[.985,-.17,.02],gap:.62,slip:-.4},
    {at:26,twist:-74,lean:13,hips:[-.18,-.33],hand:[-.36,.27,1],blade:[.98,-.18,-.02],gap:.88,slip:-.71,wing:1.1,nod:-8,sway:.03},
    {at:38,twist:-78,lean:15,hips:[-.2,-.36],hand:[-.4,.27,.98],blade:[.98,-.18,-.02],gap:.9,slip:-.71,step:0},
    {at:44,twist:-56,lean:24,hips:[.08,-.28],hand:[-.14,.31,.96],blade:[.985,-.14,.02],gap:.98},
    {at:50,twist:-6,lean:30,hips:[.22,-.3],hand:[.58,.16,.95],blade:[1,-.09,.05],gap:.44,step:3.4,nod:-18,sway:-.02},
    {at:54,twist:-2,lean:31,hips:[.24,-.34],hand:[.62,.16,.92],blade:[1,-.09,.06],gap:.43,step:3.5},
    {at:64,twist:-3,lean:29,hips:[.23,-.34],hand:[.6,.16,.93],blade:[1,-.09,.06],gap:.43,slip:-.71,wing:1,step:3.5,nod:-16},
    {at:78,twist:-8,lean:12,hips:[.02,-.18],hand:[.18,.23,1.01],blade:[.99,-.12,.02],gap:.45,slip:-.34,wing:.3},
    {at:88,...ready,step:3.5}
  ],feet:[{side:'right',from:6,to:16,at:[-.42,.18,-52]},{side:'left',from:39,to:50,at:[4.05,-.09,0],fly:.1},{side:'right',from:40,to:53,at:[3.07,.15,-40],fly:.08},
    {side:'right',from:68,to:77,at:[3.3,.17,-46]},{side:'left',from:77,to:86,at:[3.72,-.11,-2]}]},
  // Two full turns to the left, foot before foot along one line. The point passes the front three times: high, low, and
  // wide from a deep stance.
  whirl:{name:'回瀾掃岸',windup:30,active:54,recover:40,hits:[[30,38],[51,59],[74,84]],by:'shaft',damage:[240,240,480],stop:[2,2,7],heavy:[false,false,true],path:[
    {at:6,hand:[.34,.21,.98],blade:[.86,.36,-.03]},
    {at:12,twist:-44,lean:9,hips:[-.02,-.18],lift:.6,hand:[.27,.06,1],blade:[.4,.9,-.06],gap:.44,slip:-.44,turn:-14},
    {at:22,lift:1.1,twist:-58,lean:10,hips:[-.06,-.23],hand:[.3,-.03,.96],blade:[-.16,.97,-.06],gap:.4,slip:-.71,turn:-40,sway:.03},
    {at:27,twist:-60,hips:[-.06,-.24],hand:[.3,-.03,.96],blade:[-.18,.97,-.06],turn:-44,step:0},
    {at:31,lift:1,twist:-30,hand:[.32,.08,1.06],blade:[.5,.86,0]},
    {at:35,twist:-18,lean:5,hips:[.03,-.13],hand:[.3,.16,1.12],blade:[.98,.16,.04],gap:.45,turn:20,step:.1,sway:0},
    {at:40,lift:0,twist:-6,hand:[.26,.21,1.1],blade:[.82,-.56,.04],turn:110,step:.26,aside:-.08},
    {at:47,twist:-8,lean:10,hips:[.02,-.2],hand:[.27,.22,.98],blade:[.84,-.5,-.14],turn:250,step:.5},
    {at:55,twist:-6,lean:15,hips:[.03,-.28],hand:[.3,.21,.86],blade:[.92,-.36,-.16],gap:.45,slip:-.71,turn:385,step:.74,aside:-.08},
    {at:62,twist:-8,lean:8,hips:[.02,-.16],hand:[.26,.22,.98],blade:[.86,-.5,-.04],turn:500,step:.94},
    {at:71,twist:-22,lean:4,hips:[0,-.1],hand:[.24,.22,1.1],blade:[.9,-.4,.06],gap:.5,turn:632,slip:-.71,wing:.3,step:1.14,aside:-.04},
    {at:79,twist:0,lean:14,hips:[.1,-.2],hand:[.4,.18,1.02],blade:[.96,-.26,-.02],gap:.5,turn:712,slip:-.71,wing:1,step:1.36,aside:0},
    {at:86,twist:34,lean:15,hips:[.1,-.24],hand:[.4,.22,1],blade:[.5,-.86,-.06],gap:.54,turn:738,step:1.42},
    {at:98,twist:36,lean:12,hips:[.07,-.22],hand:[.38,.22,1],blade:[.42,-.9,-.06],gap:.54,turn:741,slip:-.71,wing:1},
    {at:124,...ready,turn:720,step:1.42}
  ],feet:[{side:'left',from:27,to:34,face:40},{side:'right',from:31,to:43,at:[.52,-.13,170],wide:.26},{side:'left',from:34,to:40,face:110},
    {side:'left',from:43,to:53,at:[.86,-.12,350],wide:.3},{side:'right',from:44,to:53,face:318},
    {side:'right',from:53,to:64,at:[1.14,-.13,525],wide:.26},{side:'left',from:54,to:60,face:440},{side:'left',from:60,to:65,face:505},
    {side:'left',from:65,to:77,at:[1.74,-.12,722],wide:.34},{side:'right',from:66,to:75,face:655},
    {side:'right',from:84,to:94,at:[1.16,.17,672]},{side:'left',from:108,to:117,at:[1.62,-.11,718]}]}
};

const stand = {right:[-.2,.17,-46],left:[.2,-.11,-2]};
// A dodge of 2.6 m: both feet leave the ground for a moment. The spear stays between them.
function dodge([f,r], more) {
  const put = ([a,b,h]) => [a+f,b+r,h], first = r > 0 || f < 0 ? 'right' : 'left', then = first === 'right' ? 'left' : 'right';
  return {length:26,safe:[3,14],path:[
    {at:3,hips:[.02,-.2],hand:[.05,.31,.94],blade:[.975,-.18,.1],step:0,aside:0},
    {at:8,step:f*.36,aside:r*.36},
    {at:12,...more},
    {at:15,step:f*.86,aside:r*.86},
    {at:20,step:f*.99,aside:r*.99,hips:[0,-.21]},
    {at:26,...ready,step:f,aside:r}
  ],feet:[{side:first,from:1,to:15,at:put(stand[first]),fly:.1},{side:then,from:4,to:19,at:put(stand[then]),fly:.09}]};
}

export const yue = {
  id:'yue',name:'岳',height:1.78,radius:.3,
  // The shaft: the point and the butt, seen from the wrapped grip.
  tip:1.388,butt:-.762,
  shoulder:[.016,.172,1.398],waist:1.03,upper:.2945,lower:.335,
  ready,carry,trail,moves,skills,
  // The shaft stands crosswise before him. Held until he lets go.
  block:{length:7,hold:true,path:[
    {at:7,twist:-8,lean:4,hips:[-.05,-.17],hand:[.36,.27,1.02],blade:[.14,-.62,.77],gap:.56}
  ],feet:[]},
  // Drives the shaft forward and throws the other's weapon aside.
  parry:{length:22,path:[
    {at:4,twist:-18,hand:[.26,.27,1.04],blade:[.42,-.5,.75],gap:.54,step:0,hips:[-.05,-.18]},
    {at:9,twist:20,lean:12,hips:[.09,-.17],hand:[.5,.16,1.1],blade:[.3,-.5,.82],gap:.54,step:.16},
    {at:12,twist:24,lean:12,hips:[.1,-.17],hand:[.5,.15,1.12],blade:[.36,-.42,.83],step:.18},
    {at:22,...ready,step:.18}
  ],feet:[{side:'left',from:2,to:9,at:[.42,-.11,-2]},{side:'right',from:11,to:19,at:[-.02,.17,-46]}]},
  dodges:{
    left:dodge([0,-2.6],{lean:9,twist:-40,hand:[.06,.28,1.04],blade:[.97,-.1,.2],hips:[0,-.16],sway:.05}),
    right:dodge([0,2.6],{lean:9,twist:-40,hand:[.12,.33,1.04],blade:[.97,-.18,.2],hips:[0,-.16],sway:-.05}),
    back:dodge([-2.6,0],{lean:14,twist:-30,hand:[.1,.26,1.06],blade:[.97,-.18,.1],hips:[.05,-.14]})
  },
  // Struck: the chest goes back first, then the rear foot catches him.
  hurt:{length:38,path:[
    {at:4,twist:-44,lean:-8,nod:-10,hips:[-.05,-.09]},
    {at:5,hand:[.04,.28,1.06],blade:[.84,-.2,.5],gap:.46,step:-.03},
    {at:9,twist:-48,lean:-12,hips:[-.09,-.13],nod:8},
    {at:13,hand:[.02,.28,1.05],blade:[.82,-.16,.55],step:-.22},
    {at:20,twist:-34,lean:9,hips:[0,-.17],nod:10,step:-.26},
    {at:38,...ready,step:-.26}
  ],feet:[{side:'right',from:3,to:12,at:[-.56,.18,-44]},{side:'left',from:15,to:26,at:[-.06,-.11,-2]}]},
  // Thrown off balance: two steps back, the left hand loses the shaft, the butt finds the ground and holds him up.
  stagger:{length:84,path:[
    {at:4,twist:-40,lean:-10,nod:-14,hips:[-.07,-.09],free:0},
    {at:7,hand:[.1,.34,1.1],blade:[.6,.1,.8],gap:.4,step:-.06,freeHand:[.34,-.4,1.3],free:.3},
    {at:13,twist:-30,lean:-15,nod:6,hips:[-.12,-.12],step:-.3,free:1,freeHand:[.26,-.56,1.36],hand:[.22,.4,1.16],blade:[.28,-.08,.96]},
    {at:22,twist:16,lean:4,nod:14,step:-.7,hips:[-.02,-.16],hand:[.38,.4,1.14],blade:[.04,-.02,1],slip:.28},
    {at:32,twist:14,lean:24,nod:24,step:-.8,hips:[.02,-.22],hand:[.46,.34,1.07],blade:[-.06,-.02,1],slip:.28,freeHand:[.24,-.2,.98],sway:.03},
    {at:54,twist:12,lean:21,nod:20,hips:[.02,-.2],hand:[.46,.34,1.07],blade:[-.05,-.02,1],slip:.28,freeHand:[.24,-.18,1],gap:-.2,free:1},
    {at:64,twist:-6,lean:12,nod:4,hand:[.36,.38,1.08],blade:[.5,-.14,.86],slip:.1,gap:.42,free:.5},
    {at:84,...ready,step:-.8}
  ],feet:[{side:'right',from:3,to:11,at:[-.66,.2,-40]},{side:'left',from:11,to:20,at:[-.62,-.2,12]},{side:'right',from:23,to:31,at:[-.98,.2,-36]},{side:'left',from:66,to:76,at:[-.6,-.11,-2]}]},
  // Beaten: down on the right knee, both hands on the upright spear, the head bowed. He stays there.
  kneel:{length:74,stay:true,path:[
    {at:8,twist:-20,lean:-5,nod:-6,hips:[-.05,-.1],hand:[.1,.3,1.08],blade:[.5,0,.86],gap:.4},
    {at:20,twist:0,lean:6,hips:[0,-.18],hand:[.36,.24,1.1],blade:[.02,0,1],gap:.2,slip:.31,nod:8},
    {at:30,hand:[.38,.22,1.04],slip:.21},
    {at:44,twist:4,lean:14,hips:[.02,-.44],hand:[.4,.2,.86],blade:[-.06,-.02,1],gap:.2,slip:.1,nod:20},
    {at:52,twist:4,lean:20,hips:[.03,-.455],hand:[.4,.2,.84],blade:[-.06,-.02,1],slip:.08,nod:26},
    {at:74,twist:4,lean:17,hips:[.02,-.45],hand:[.4,.2,.85],blade:[-.06,-.02,1],gap:.2,slip:.09,nod:24}
  ],feet:[{side:'right',from:12,to:30,at:[-.4,.12,-6],toes:72}]},
  // Won: the spear goes up, two bounces, the left hand on the hip.
  win:{length:112,after:'carry',path:[
    {at:10,twist:-20,lean:9,nod:6,hips:[-.02,-.2],hand:[.14,.3,1],blade:[.5,.1,.85],gap:.42,slip:.1},
    {at:11,free:0},
    {at:16,free:.6,freeHand:[.34,-.3,1.16],freeCurl:40},
    {at:17,hand:[.34,.42,1.36],blade:[.1,-.12,.97]},
    {at:20,hand:[.28,.42,1.66]},
    {at:24,twist:8,lean:-5,nod:-12,hips:[0,0],hand:[.18,.38,1.84],blade:[.12,-.16,.97],slip:.1,free:.8,freeHand:[.24,-.38,1.2],freeCurl:80},
    {at:32,free:1,hips:[0,-.07],hand:[.18,.38,1.8],freeHand:[.32,-.35,1.2],lean:-1},
    {at:40,hips:[0,-.005],hand:[.18,.38,1.86],freeHand:[.2,-.36,1.1],lean:-6},
    {at:48,hips:[0,-.07],hand:[.18,.38,1.8],freeHand:[.32,-.35,1.2],lean:-1},
    {at:56,hips:[0,-.005],hand:[.18,.38,1.86],freeHand:[.2,-.36,1.1],lean:-6},
    {at:70,twist:8,lean:-4,nod:-12,hips:[0,-.01],hand:[.18,.38,1.85],blade:[.12,-.16,.97],freeHand:[.21,-.36,1.11],freeCurl:88},
    {at:90,hand:[.32,.4,1.3],blade:[.1,.0,.99],slip:.2},
    {at:101,hand:[.25,.35,1.2],slip:.31},
    {at:112,...carry}
  ],feet:[{side:'right',from:12,to:22,at:[-.06,.15,-14]},{side:'left',from:78,to:90,at:[.04,-.12,18]}]},
  // Before the duel: feet together, the spear upright, the left hand on the heart, and a bow.
  greet:{length:124,path:[
    {at:20,...carry,hand:[.2,.32,1.14]},
    {at:36,...carry,freeHand:[.17,-.14,1.24],freeCurl:18,lean:-1},
    {at:60,...carry,hips:[-.07,-.01],lean:27,nod:22,freeHand:[.145,-.12,1.25],freeCurl:14},
    {at:78,...carry,hips:[-.07,-.01],lean:28,nod:23,freeHand:[.145,-.12,1.25],freeCurl:14},
    {at:98,...carry,nod:-2,hand:[.2,.32,1.12],freeHand:[.22,-.14,1.22],freeCurl:20},
    {at:124,...ready}
  ],feet:[{side:'left',from:4,to:16,at:[-.02,-.12,14]},{side:'right',from:16,to:28,at:[-.04,.12,-14]},{side:'left',from:94,to:104,at:[.2,-.11,-2]},{side:'right',from:105,to:116,at:[-.2,.17,-46]}]}
};
export const light = {color:'#2bd4c0',core:'#f2fffb',inner:.5};

// A springy, young walk. He fences from a wide stance with the left foot ahead.
const base = gaits.kirito;
export const gait = {...base,
  leg:{hip:[.096,.915],upper:.42,lower:.408,rest:.116},
  sole:{height:.088,heel:-.065,ball:.122,toe:.2,bend:32},
  stand:{feet:{right:[-.02,.1,12],left:[.05,.15,22]},drop:.006,lean:0,arms:[2,14,13]},
  walk:{...base.walk,step:.92,drop:.05,bob:.012,yaw:11,lean:3,swing:26,bend:16},
  run:{...base.run,step:1.8,lean:17},
  combat:{...base.combat,step:.6,gap:.5,drop:.13,bob:.014,lean:7,feet:{right:[-.2,.17,46],left:[.2,.11,2]}}
};
