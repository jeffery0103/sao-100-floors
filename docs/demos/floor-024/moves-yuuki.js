// Yuuki's own way of fighting (floor-024-proposals/yuuki-skills/design.md): many quick, lighter cuts, turns, a somersault and one
// step in. The format is that of combat-data.js and moves-kirito.js; the cuts are built from Kirito's places around the body,
// the thrusts of Mother's Rosario from Asuna's. No Three.js here.
//   Normal hit about 272 on average, the loop 1360 in 76 steps (17.9 a step against Kirito's 16).
//   Skills: one hit at least 2.5 times the average, several hits at least 1.5 times each, the burst above every skill.
import { guard, places, rest, chain } from './moves-kirito.js';
import { stabs, last, inOrder } from './moves-asuna.js';
import { begin, onChest, poseAt } from './moves.js';

const main = {slot:'main'};
// Her arm is shorter than Kirito's (.416 m from shoulder to wrist against .535) and Asuna's (.48), and her shoulder sits lower.
// Every place of the hand is first moved with the shoulder, then, at the pose of that moment, kept between a third and 88% of
// her reach, along the line from her shoulder, and never so low that the point touches the ground.
const body = {shoulder:[-.004,.106,1.226],waist:.865,upper:.222,lower:.194};
const shoulders = {kirito:[-.01,.185,1.304],asuna:[-.003,.165,1.255]}, arm = body.upper+body.lower;
const moved = (hand, whose) => hand.map((v,i) => v+body.shoulder[i]-shoulders[whose][i]);
export const ready = {...guard,hand:moved(guard.hand,'kirito')};
function fit(raw, whose = 'kirito') {
  const shifted = k => k.hand ? {...k,hand:k.hand === guard.hand ? ready.hand : moved(k.hand,whose)} : k;
  const path = raw.path.map(shifted), move = begin({...raw,path},ready);
  const settle = raw.settle?.map(shifted), back = settle && begin({windup:4,active:0,recover:settle.at(-1).at-4,path:settle},poseAt(move,Infinity));
  return {...raw,path:path.map(k => inReach(k,move)),...(settle && {settle:settle.map(k => inReach(k,back))})};
}
function inReach(k, move) {
  if (!k.hand || k.hand === ready.hand) return k;
  const from = onChest(body,poseAt(move,k.at),body.shoulder), way = k.hand.map((v,i) => v-from[i]), long = Math.hypot(...way);
  const to = Math.min(arm*.88,Math.max(arm*.36,long)), hand = from.map((v,i) => v+way[i]*to/long);
  // A point that would go into the ground is lifted with the hand.
  const blade = k.blade ?? poseAt(move,k.at).blade, low = hand[2]+blade[2]/Math.hypot(...blade)*1.022;
  if (low < .22) hand[2] += .22-low;
  return {...k,hand};
}

// chain() draws the sword back from step 4 on; a quicker cut runs the same keys `by` steps earlier.
function quick(list, recover, by, ending) {
  const move = chain(list.map(([at,...more]) => [at+by,...more]),recover,ending), back = list[0][0]-3;
  // The sword is drawn back one step later, so that it has three steps to get there from the guard.
  const early = k => ({...k,at:k.at-by === back && k.hand ? back+1 : k.at-by});
  return {...move,windup:move.windup-by,path:move.path.map(early).filter(k => k.at > 1.5),hits:move.hits.map(([a,b]) => [a-by,b-by]),
    foot:Array.isArray(move.foot) ? move.foot.map(([at,...f]) => [Math.max(0,at-by),...f]) : move.foot};
}
// The windup ends earlier than the first cut: a leap or a somersault comes in between.
const sooner = (move, windup) => ({...move,windup,active:move.windup+move.active-windup});
// From a cut that ended low on the left straight up to the upper left, not round by the right as chain() goes.
const leftward = (move, at) => ({...move,path:move.path.filter(k => !(Math.abs(k.at-at) < 1e-6 && k.twist === -40)).map(k => k.at === 4 && !('twist' in k) ? {...k,at:3} : k)});
// A whole turn of the body on the spot, ending as the cut lands; the stepping foot goes round with it.
const spin = (from, to) => [{at:from,turn:0},{at:to,turn:360}];
// A short hop: off the ground at `up`, down again at `down`, relative to the cut.
const hop = (up, down, high = .22) => [{at:up-3,rise:0},{at:up,rise:high*.7},{at:(up+down)/2,rise:high},{at:down,rise:0}];

// 1 and 2 are the same short line, there and back; 3 turns once round with two level cuts; 4 hops and cuts straight down.
const loop = [
  {...quick([[5,'UR','DL',5,{step:'right',go:.3}]],4,3),damage:[260],stop:3},
  {...quick([[5,'DL','UR',5,{step:'left',go:.3,keys:[{at:-1.5,hand:[.22,-.3,.94],blade:[-.2,-.9,-.38]}]}]],4,3),damage:[260],stop:3},
  {...quick([[5,'R','L',4.5,{step:'right',go:.35,keys:spin(-5,2)}],[10,'L','R',5,{}]],4,3),damage:[180,180],stop:3},
  {...chain([[9,'U','D',6,{step:'left',go:.5,wide:.42,lean:10,hips:[.05,-.12],keys:[...hop(-5,0),{at:12,twist:-30,lean:8,hand:[.3,.5,1.2],blade:[-.1,.95,.3]}]}]],14,{twist:-44,lean:-4,hand:[-.04,.4,1.55],blade:[-.34,.75,.56]}),damage:[480],stop:6,heavy:true}
];
// The loop goes round on its own: each cut starts where the one before ends, the last leads back to the first.
export const yuukiMoves = loop.map(m => fit(m));

// The four she starts with come first, in the order of the keys: dash, main, guard, burst.
const skills = [
  // Low and fast past the target, a level cut on the way, once round, and the backhand that lands hardest.
  {slot:'dash',id:'swallow_turn',name:'燕返迴旋',light:'purple',dash:6,damage:[480,640],stop:[3,7],heavy:[false,true],
    ...sooner(chain([[15,'L','R',5,{step:'right',go:6,wide:.46,hips:[.08,-.26],lean:14,keys:[{at:-7,step:.3}]}],
      [23,'R','L',6,{step:'left',go:6.4,free:true,lean:10,hips:[.06,-.28],keys:spin(-3,4)}]],10),8)},
  // Four cuts that join into one zigzag: down to the left, down to the right, low across, and up off the ground.
  {...main,id:'violet_quartet',name:'菫花四連',light:'purple',starter:true,damage:[410,410,410,540],stop:[3,3,3,6],heavy:[false,false,false,true],
    ...leftward(chain([[8,'UR','DL',5,{step:'right',go:.35}],[18,'UL','DR',4,{step:'left',go:.6,keys:[{at:-3.5,hand:[.3,-.22,1.3],blade:[-.05,-.95,.3]}]}],[26,'R','L',5,{step:'right',go:.8,lean:16,hips:[.06,-.2]}],
      [41,'DL','UR',6,{step:'left',go:1.1,keys:hop(-4,8,.3)}]],13),15)},
  // Half a turn on the heel takes the blow aside.
  // After a parry the turn goes on into one free backhand cut (the floor owner's choice): 700, a single hit of a regular
  // skill (2.5 times her average hit and more), far below her burst.
  {slot:'guard',id:'whirl_parry',name:'迴身撥',guard:true,factor:.4,parry:12,pace:.45,light:'purple',
    counter:{id:'whirl_counter',name:'迴身反斬',light:'purple',damage:[700],stop:5,heavy:true,
      ...chain([[10,'R','L',6,{step:'right',go:.45,wide:.4,hips:[.06,-.18],keys:spin(-9,0)}]],10)}},
  // Five thrusts down, five across, and the eleventh where they cross: an upright cross, one bead lit by each.
  {id:'mothers_rosario',slot:'burst',name:'聖母聖詠',windup:22,active:86,recover:36,foot:[[0,'right'],[49,'left'],[90,'right']],thrust:true,then:0,fixed:true,
    light:'purple',linger:.8,
    damage:[410,410,410,410,410,410,410,410,410,410,1700],hits:[[22,25],[28,31],[34,37],[40,43],[46,49],[60,63],[66,69],[72,75],[78,81],[84,87],[103,108]],
    stop:[2,2,2,2,2,2,2,2,2,2,12],heavy:[false,false,false,false,false,false,false,false,false,false,true],path:inOrder([
    {at:5,twist:-14,lean:0,hips:[-.04,-.08],hand:[.24,.26,1.3],blade:[.8,.1,.6]},
    {at:13,twist:-50,lean:-4,hips:[-.1,-.16],hand:[.02,.33,1.35],blade:[.97,.06,.22]},
    {at:17.5,twist:-48,lean:-4,hips:[-.1,-.17],hand:[.02,.33,1.35],blade:[.97,.06,.22]},
    {at:20,right:[.28,.08]},{at:23,right:[.42,0],step:.28},
    ...stabs([[22,0,.5],[28,0,.25],[34,0,0],[40,0,-.25],[46,0,-.5]]),
    {at:49,right:[.42,0],step:.28},{at:53,left:[-.3,.07]},{at:57,left:[-.16,0],step:.4},
    {at:54,twist:-30,lean:2,hips:[-.02,-.12],hand:[.08,.3,1.34],blade:[.96,-.2,.2]},
    ...stabs([[60,-.46,0],[66,-.23,0],[72,0,0],[78,.23,0],[84,.46,0]]),
    {at:90,left:[-.16,0],step:.4},{at:98,right:[.34,.15]},{at:103.5,right:[.56,0],step:.76},
    {at:93,twist:-50,lean:-4,hips:[-.1,-.16],hand:[-.12,.33,1.24],blade:[.99,-.08,.06]},
    ...last(103)
  ]),settle:[{at:26,...guard}]},
  // Over forwards in one somersault with the sword held out, and straight down where she lands.
  {...main,id:'sky_flip',name:'天翻斬',light:'purple',starter:true,line:0,loose:true,damage:[1000],stop:8,heavy:true,
    ...sooner(chain([[18,'U','D',6,{step:'right',go:1.2,wide:.42,hips:[.08,-.24],free:true,keys:[
      {at:-12,flip:0,rise:0},{at:-9,flip:40,rise:.35},{at:-6,flip:180,rise:.9},{at:-2,flip:330,rise:.55},{at:1,flip:360,rise:0},
      {at:-9,left:[-.04,.12]},{at:-6,left:[.06,.4]},{at:-1,left:[-.1,.05]},{at:3,left:[-.16,0]}]}]],11),12)}
];
export const yuukiSkills = skills.map(s => s.guard ? {...s,...(s.counter && {counter:fit(s.counter)})} : fit(s,s.id === 'mothers_rosario' ? 'asuna' : 'kirito'));
