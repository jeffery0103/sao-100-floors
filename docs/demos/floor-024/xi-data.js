// Every number of Xi, the hidden duelist. Units and pose keys as in combat-data.js, plus:
//   off    her free hand on the chest, [forward, right, up] while she stands straight
//   nod    head bowed, in degrees
//   feet   steps of a move: the foot travels from `from` to `to` and lands at [forward, right, toes out] of the spot
//          where the move began. Between its steps a foot never moves.
import { gaits } from './gait.js';

const blend = (a,b,k) => Array.isArray(a) ? a.map((v,i) => v+(b[i]-v)*k) : a+(b-a)*k;
const unit = v => v.map(x => x/Math.hypot(...v));

// The places a cut can begin and end. Near: the edge is about to bite, or has just passed. Far: drawn right back, the
// next cut starts from there. As seen by her: U up, L low, M middle, then R right, L left.
const places = {
  LR:{near:{twist:-22,lean:8,hips:[.03,-.12],hand:[.25,.42,.99],blade:[.35,.62,-.68]},
    far:{twist:-40,lean:7,hips:[-.02,-.11],hand:[.03,.45,.99],blade:[-.55,.55,-.6]}},
  UL:{near:{twist:26,lean:-1,hips:[.05,-.05],hand:[.43,-.15,1.33],blade:[.35,-.56,.75]},
    far:{twist:40,lean:-4,hips:[.02,-.04],hand:[.35,-.2,1.31],blade:[-.2,-.6,.77]}},
  MR:{near:{twist:-24,lean:5,hips:[.03,-.1],hand:[.25,.45,1.24],blade:[.32,.95,.02]},
    far:{twist:-46,lean:4,hips:[-.02,-.1],hand:[-.02,.48,1.21],blade:[-.6,.8,.04]}},
  ML:{near:{twist:30,lean:6,hips:[.05,-.1],hand:[.39,-.17,1.27],blade:[.34,-.94,.05]},
    far:{twist:45,lean:5,hips:[.03,-.1],hand:[.26,-.23,1.3],blade:[-.2,-.97,.14]}},
  UR:{near:{twist:-14,lean:3,hips:[.04,-.07],hand:[.16,.35,1.63],blade:[.28,.74,.61]},
    far:{twist:-44,lean:-4,hips:[-.04,-.06],hand:[-.08,.41,1.66],blade:[-.34,.75,.56]}},
  LL:{near:{twist:30,lean:11,hips:[.06,-.13],hand:[.35,-.2,1.07],blade:[.42,-.76,-.5]},
    far:{twist:44,lean:9,hips:[.03,-.12],hand:[.23,-.25,1.1],blade:[-.05,-.92,-.38]}},
  over:{near:{twist:2,lean:-2,hips:[.02,-.07],hand:[.25,.13,1.7],blade:[.12,.02,.99]},
    far:{twist:-4,lean:-9,hips:[-.05,-.05],hand:[.11,.15,1.75],blade:[-.8,.1,.59]}},
  front:{near:{twist:18,lean:19,hips:[.1,-.2],hand:[.47,.08,1.02],blade:[.84,-.02,-.54]},
    far:{twist:12,lean:15,hips:[.08,-.18],hand:[.39,.13,.97],blade:[.79,.04,-.61]}}
};

// One cut through the front. It leaves `from` at t0, bites from `bite` to `out` and is drawn back at t1. A small cut
// (size below 1) turns round before it is drawn right back. The torso leads the arm.
function cut(from, to, [t0,bite,out,t1], size = 1) {
  const a = places[from], b = places[to], mid = (bite+out)/2, span = out-bite;
  const middle = blend(a.near.hand,b.near.hand,.5), side = k => blend(b.near[k],b.far[k],size);
  return [
    {at:bite-span*.22,twist:a.near.twist},
    {at:bite,lean:a.near.lean,hips:a.near.hips,hand:a.near.hand,blade:a.near.blade},
    {at:mid-span*.2,twist:(a.near.twist+b.near.twist)/2},
    {at:mid,lean:blend(a.near.lean,b.near.lean,.5)+3,hand:[.545,middle[1]*.9+.02,middle[2]],
      blade:unit(a.near.blade.map((v,i) => v+b.near.blade[i]+(i ? 0 : 1)))},
    {at:out-span*.15,twist:b.near.twist},
    {at:out,lean:b.near.lean,hips:b.near.hips,hand:b.near.hand,blade:b.near.blade},
    {at:t1,twist:side('twist'),lean:side('lean'),hips:side('hips'),hand:side('hand'),blade:unit(side('blade'))}
  ].filter(k => k.at > t0);
}
const far = (name,at,more) => ({...places[name].far,at,...more});

// A low guard: the point hangs in front of the knees like a line dropped into water.
const ready = {twist:-8,lean:2,hips:[0,-.06],hand:[.27,.25,1],blade:[.86,.03,-.5],off:[.15,-.31,1.07],nod:0};
// Out of a fight the sword hangs beside the leg.
const carry = {twist:0,lean:0,hips:[0,0],hand:[.05,.28,.91],blade:[.8,.14,-.58],off:[.04,-.3,.87],nod:0};
// Between a blade in front and one behind, the sword swings wide of the leg and never through the ground.
const wide = {twist:-18,lean:5,hips:[0,-.1],hand:[.17,.44,1.07],blade:[.1,.88,-.46]};
const settle = (hand,blade) => [{at:12,hand,blade},{at:26,...ready}];

// The loop, two steps apart: rising, falling, level, and down from overhead. windup, active, recover, foot, hits, stop
// and settle are what strike.js reads.
const loop = (foot,[windup,active,recover],advance,path,more) => ({windup,active,recover,foot,hits:[[windup,windup+active]],stop:3,
  path:[{at:windup-3,step:0},...path,{at:windup+active-1,step:advance}].sort((a,b) => a.at-b.at),
  feet:[{side:foot,from:windup-6,to:windup+active-3,at:[advance+.18,foot === 'right' ? .12 : -.11,5]}],...more});
const moves = [
  loop('right',[14,7,7],.36,[{at:4,...wide},far('LR',9),...cut('LR','UL',[9,14,21,28])],{settle:settle([.36,.06,1.32],[.7,-.35,.62])}),
  loop('left',[10,7,7],.36,cut('UL','LR',[2,10,17,24]),{settle:settle(wide.hand,wide.blade)}),
  loop('right',[10,7,7],.36,[far('MR',4),...cut('MR','ML',[4,10,17,24])],{settle:settle([.38,-.02,1.08],[.72,-.68,-.12])}),
  loop('left',[17,7,24],.5,[{at:6,twist:30,hand:[.37,.02,1.38],blade:[-.2,-.72,.66]},far('over',12),
    ...cut('over','front',[12,17,24,32]),{at:48,...wide}],{stop:6,heavy:true,settle:settle([.24,.34,.96],[.55,.6,-.56])})
];

// Eleven waves. Each starts where the one before ended and needs less time than it; each also reaches a little less far up
// the shore. Before the last the sword stands still overhead, then falls once and comes to rest.
const waves = [['LR','UL',40],['UL','LR',35],['MR','ML',31],['ML','UR',27],['UR','LL',24],['LL','UR',21],['UR','LL',18],['LL','UL',16],['UL','LR',14.5],['MR','ML',13]];
const pace = [.34,.34,.32,.3,.28,.26,.24,.22,.2,.18];
function tide() {
  const path = [{at:7,...wide},far('LR',14)], feet = [], hits = [];
  let t = 14, gone = 0;
  waves.forEach(([from,to,length],i) => {
    // A slow wave draws itself up for longer than it breaks.
    const bite = t+length*.36, out = t+length*.36+Math.max(5.5,length*.3), size = 1-.45*i/9, side = i%2 ? 'left' : 'right';
    path.push(...cut(from,to,[t,bite,out,t+length],size),{at:bite-length*.12,step:gone});
    feet.push({side,from:bite-length*.22,to:out-length*.06,at:[gone+pace[i]+.16,side === 'right' ? .12 : -.11,5]});
    gone += pace[i];
    path.push({at:out,step:gone});
    hits.push([bite,out]);
    t += length;
  });
  const high = t+20, held = high+16, bite = held+7, out = bite+7;
  path.push({at:t+9,twist:16,lean:0,hand:[.38,.03,1.38],blade:[-.1,-.72,.68],step:gone},far('over',high),far('over',held,{lean:-11,hand:[.1,.15,1.76]}),
    ...cut('over','front',[held,bite,out,out+9]),{at:held+3,step:gone},{at:out,step:gone+.5});
  feet.push({side:'right',from:held-1,to:bite+4,at:[gone+.72,.12,5]});
  hits.push([bite,out]);
  const still = out+46, end = still+54;
  path.push({...places.front.far,at:still,step:gone+.5},{...carry,at:end,step:gone+.66});
  feet.push({side:'left',from:still+8,to:still+38,at:[gone+.69,-.1,9]},{side:'right',from:still+39,to:end-2,at:[gone+.64,.1,9]});
  return {length:end,path,feet,hits,after:'carry'};
}

export const xi = {
  id:'xi',name:'汐',height:1.72,radius:.3,bladeLength:1.06,
  // lower reaches from the elbow to the grip, fore to the wrist.
  shoulder:[-.004,.163,1.376],waist:1.02,upper:.278,lower:.325,fore:.249,
  ready,carry,moves,
  tide:tide(),
  // Struck: the chest goes back first, then the rear foot catches her.
  hurt:{length:40,after:'ready',path:[
    {at:4,twist:-20,lean:-8,nod:-8,hips:[-.04,-.07]},
    {at:5,hand:[.2,.4,1.11],blade:[.62,.5,-.45],off:[.26,-.42,1.23],step:-.03},
    {at:9,twist:-28,lean:-12,hips:[-.07,-.11],nod:6},
    {at:13,hand:[.14,.42,1.1],blade:[.55,.5,-.5],off:[.24,-.4,1.17],step:-.22},
    {at:20,twist:-16,lean:6,hips:[0,-.13],nod:10,step:-.26},
    {at:40,...ready,step:-.26}
  ],feet:[{side:'right',from:3,to:12,at:[-.46,.16,38]},{side:'left',from:16,to:28,at:[-.1,-.11,2]}]},
  // She brings her feet together, lowers the sword behind her, lays a hand on her heart and bows.
  bow:{length:190,after:'carry',path:[
    {at:14,twist:-4,lean:1,hips:[-.02,-.045]},
    {at:24,hand:[.12,.42,1.04],blade:[.15,.88,-.45]},
    {at:40,...carry,twist:0,lean:0,hips:[-.02,-.006],hand:[.03,.31,.94],blade:[-.6,.42,-.66]},
    {at:46,off:[.2,-.26,1.09]},
    {at:66,off:[.2,-.05,1.27],lean:-1,hips:[-.02,-.006],nod:0},
    {at:98,twist:0,lean:38,hips:[-.12,-.02],hand:[.02,.33,.91],blade:[-.68,.42,-.58],nod:34},
    {at:134,lean:39,hips:[-.12,-.02],hand:[.02,.33,.91],blade:[-.68,.42,-.58],nod:35,off:[.2,-.05,1.27]},
    {at:168,twist:0,lean:0,hips:[-.02,-.004],hand:[.05,.36,.97],blade:[.05,.82,-.55],nod:0,off:[.18,-.12,1.19]},
    {at:190,...carry,hips:[-.02,-.004]}
  ],feet:[{side:'left',from:10,to:34,at:[-.03,-.1,9]},{side:'right',from:35,to:54,at:[-.05,.1,9]}]}
};

// She walks upright with a long, quiet stride and fences from a lower, wider stance than the heroes.
const base = gaits.kirito;
export const gait = {...base,
  leg:{hip:[.092,.885],upper:.407,lower:.396,rest:.112},
  sole:{height:.083,heel:-.06,ball:.117,toe:.2,bend:32},
  stand:{feet:{right:[-.02,.1,9],left:[.025,.1,9]},drop:.006,lean:0,arms:[2,13,13]},
  walk:{...base.walk,step:.84,width:.05,toe:4,drop:.046,bob:.007,sway:.018,yaw:10,tilt:3.5,twist:6,lean:1.5,swing:20,bend:12,pump:14,out:11},
  combat:{...base.combat,step:.6,gap:.5,drop:.125,lean:5,feet:{right:[-.18,.15,40],left:[.18,.11,2]}}
};
