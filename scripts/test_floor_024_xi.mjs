import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { xi, gait } from '../docs/demos/floor-024/xi-data.js';
import { createMotion } from '../docs/demos/floor-024/xi-motion.js';
import { armAt, onChest } from '../docs/demos/floor-024/moves.js';
import { segmentGap } from '../docs/demos/floor-024/hit.js';

const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const degrees = (a,b) => Math.acos(Math.min(1,a.reduce((sum,v,i) => sum+v*b[i],0)))*180/Math.PI;
const tip = pose => pose.hand.map((v,i) => v+pose.blade[i]*xi.bladeLength);

// Runs one motion from a standing start and returns every step, with the feet on the map.
function film(play, count, {fighting = true} = {}) {
  const motion = createMotion(), list = [];
  motion.put(3,-2,.7,fighting);
  for (let i = 0; i < count; i++) {
    motion.step(play(motion,i) ?? {fighting});
    const {pose,body,act} = motion, c = Math.cos(body.yaw), s = Math.sin(body.yaw);
    const foot = (side,out) => { const [f,u,r] = pose[side], w = r+out*gait.leg.rest; return [body.x-f*c-w*s,body.z+f*s-w*c,u,pose[side][3]]; };
    const still = {right:act ? pose.right[1] < .004 : Boolean(motion.gait.planted().right),left:act ? pose.left[1] < .004 : Boolean(motion.gait.planted().left)};
    list.push({i,pose,act,still,x:body.x,z:body.z,right:foot('right',1),left:foot('left',-1)});
  }
  return list;
}
const once = run => (motion,i) => { if (i === 5) run(motion); };
const films = {
  idle:film(() => {},200,{fighting:false}),
  walk:film((m,i) => { const v = 1.4*Math.min(1,i/15,Math.max(0,165-i)/15); return {vx:-v*Math.cos(.7),vz:v*Math.sin(.7)}; },220,{fighting:false}),
  steps:film((m,i) => ({fighting:true,vx:1.6*Math.sin(i/22),vz:.6*Math.cos(i/35)-.6}),300),
  combo:film((m,i) => { if (i%12 === 5 && i < 190) m.attack(); },420),
  tide:film(once(m => m.tide()),430),
  hurt:film(once(m => m.hurt()),80),
  bow:film(once(m => m.bow()),260),
  'bow from a walk':film((m,i) => { if (i === 60) m.bow(); const v = 1.4*Math.min(1,i/15,Math.max(0,60-i)/15); return {vx:-v*Math.cos(.7),vz:v*Math.sin(.7)}; },320,{fighting:false}),
  'struck during the waves':film((m,i) => { if (i === 5) m.tide(); if (i === 150) m.hurt(); },230),
  'struck during an attack':film((m,i) => { if (i === 5) m.attack(); if (i === 18) m.hurt(); },90)
};

test('a foot on the ground never moves', t => {
  let worst = [0];
  for (const [name,list] of Object.entries(films)) for (const side of ['right','left']) for (let i = 1; i < list.length; i++) {
    const a = list[i-1][side], b = list[i][side];
    if (!list[i-1].still[side] || !list[i].still[side]) continue;
    const slid = Math.hypot(a[0]-b[0],a[1]-b[1]);
    if (slid > worst[0]) worst = [slid,name,side,i];
  }
  t.diagnostic(`at most ${(worst[0]*1000).toFixed(2)} mm a step, ${worst.slice(1)}`);
  assert.ok(worst[0] < .002);
});
test('one foot always carries her through a move', () => {
  for (const [name,list] of Object.entries(films)) for (const s of list) if (s.act) assert.ok(s.still.right || s.still.left,`${name} @${s.i}`);
});
test('nothing jumps inside a motion or from one to the next', t => {
  const worst = {hand:[0],blade:[0],hips:[0],twist:[0],lean:[0],off:[0],foot:[0]};
  const note = (key,v,...where) => { if (v > worst[key][0]) worst[key] = [v,...where]; };
  for (const [name,list] of Object.entries(films)) for (let i = 1; i < list.length; i++) {
    const a = list[i-1].pose, b = list[i].pose;
    note('hand',far(a.hand,b.hand),name,i);
    note('blade',degrees(a.blade,b.blade),name,i);
    note('hips',far(a.hips,b.hips),name,i);
    note('twist',Math.abs(a.twist-b.twist),name,i);
    note('lean',Math.abs(a.lean-b.lean),name,i);
    note('off',far(a.off,b.off),name,i);
    for (const side of ['right','left']) note('foot',far(list[i-1][side].slice(0,3),list[i][side].slice(0,3)),name,i);
  }
  for (const [key,[v,...where]] of Object.entries(worst)) t.diagnostic(`${key} ${v.toFixed(3)} ${where}`);
  assert.ok(worst.hand[0] < .25 && worst.blade[0] < 40 && worst.hips[0] < .035 && worst.twist[0] < 14 && worst.lean[0] < 8 && worst.off[0] < .09 && worst.foot[0] < .16);
});
test('the hand stays within reach of the shoulder', t => {
  let most = [0], least = [9];
  for (const [name,list] of Object.entries(films)) for (const {i,pose} of list) {
    const reach = far(armAt(xi,{...pose,hips:pose.hips.slice(0,2)}).shoulder,pose.hand)/(xi.upper+xi.lower);
    if (reach > most[0]) most = [reach,name,i];
    if (reach < least[0]) least = [reach,name,i];
  }
  t.diagnostic(`most ${most}, least ${least}`);
  assert.ok(most[0] <= .985 && least[0] > .25);
});
test('the blade clears the ground, the trunk and the head', t => {
  const worst = {ground:[9],trunk:[9],head:[9]};
  for (const [name,list] of Object.entries(films)) for (const {i,pose} of list) {
    const blade = [pose.hand,tip(pose)], hips = pose.hips.slice(0,2), head = onChest(xi,{...pose,hips,lean:pose.lean*.6},[.02,0,1.6]);
    const trunk = [onChest(xi,{...pose,hips},[0,0,xi.waist]),onChest(xi,{...pose,hips},[0,0,xi.shoulder[2]])];
    const all = {ground:blade[1][2],trunk:segmentGap(...blade,...trunk).gap,head:segmentGap(...blade,head,head).gap};
    for (const key in all) if (all[key] < worst[key][0]) worst[key] = [all[key],name,i];
  }
  for (const key in worst) t.diagnostic(`${key} ${worst[key]}`);
  assert.ok(worst.ground[0] > .05 && worst.trunk[0] > .14 && worst.head[0] > .14);
});
test('eleven waves, each quicker than the one before, and the last comes to rest', () => {
  const {hits,length} = xi.tide;
  assert.equal(hits.length,11);
  const gaps = hits.slice(1,10).map(([from],i) => from-hits[i][0]);
  gaps.slice(1).forEach((gap,i) => assert.ok(gap < gaps[i],`wave ${i+3}`));
  assert.ok(gaps[0] > 2.4*gaps.at(-1) && hits[10][0]-hits[9][1] > 30 && length-hits[10][1] > 80);
  const list = films.tide.filter(s => s.act), speed = list.slice(1).map((s,i) => far(tip(s.pose),tip(list[i].pose)));
  hits.forEach(([from,to],i) => {
    const inside = Math.max(...speed.slice(Math.floor(from)-1,Math.ceil(to))), before = speed[Math.max(0,Math.floor(i ? (hits[i-1][1]+from)/2 : 8))];
    assert.ok(inside > 1.5*before,`wave ${i+1} is fastest while it cuts`);
  });
  assert.ok(Math.max(...speed.slice(Math.ceil(hits[10][1])+12)) < .05,'calm at the end');
});
test('the loop runs in order and stopping leads back to the guard', () => {
  const order = films.combo.filter((s,i,all) => s.act && !(all[i-1]?.act?.index === s.act.index && all[i-1].act.t < s.act.t)).map(s => s.act.index);
  assert.deepEqual(order.slice(0,8),[0,1,2,3,0,1,2,3]);
  const {pose,act} = films.combo.at(-1);
  // The hand rides on the hips, which the fencing stance holds lower than the pose was written for.
  const rides = [pose.hand[0]-pose.hips[0],pose.hand[1],pose.hand[2]-pose.hips[1]+xi.ready.hips[1]];
  assert.ok(!act && far(rides,xi.ready.hand) < .03 && degrees(pose.blade,xi.ready.blade.map(v => v/Math.hypot(...xi.ready.blade))) < 1);
});

test('the model keeps its limits and has the bones that the poses and the sway ask for', () => {
  const file = readFileSync(new URL('../docs/demos/floor-024/xi.glb',import.meta.url));
  const {meshes,accessors,nodes} = JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
  const faces = name => meshes[nodes.find(n => n.name === name).mesh].primitives.reduce((sum,p) => sum+accessors[p.indices].count/3,0);
  assert.ok(file.length <= 1_700_000 && faces('Xi') <= 38000 && faces('Sword_X') <= 1500);
  const pairs = ['Clavicle','Arm','Forearm','Hand','Fingers','Tips','Thumb','Thigh','Calf','Foot','Toe'].flatMap(n => [n+'R',n+'L']);
  const chains = [...[1,2,3,4,5,6].map(i => 'Braid'+i),...[1,2,3,4].map(i => 'Cape'+i)];
  for (const name of ['Pelvis','Spine','Chest','Neck','Head',...pairs,...chains]) assert.ok(nodes.some(n => n.name === name),name);
});
