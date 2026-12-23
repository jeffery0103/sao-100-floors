import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { xi } from '../docs/demos/floor-024/xi-data.js';
import { yue, gait } from '../docs/demos/floor-024/rival-data.js';
import { createMotion, spearAt } from '../docs/demos/floor-024/rival-motion.js';
import { onChest, place } from '../docs/demos/floor-024/moves.js';
import { segmentGap, sweep } from '../docs/demos/floor-024/hit.js';

const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const degrees = (a,b) => Math.acos(Math.min(1,a.reduce((sum,v,i) => sum+v*b[i],0)))*180/Math.PI;
const out = {right:1,left:-1}, facing = .7;
const shoulder = (pose,side) => { const [f,r,u] = yue.shoulder, [a,b,c] = onChest(yue,pose,[f,side*r,u]); return [a,b+pose.hips[2],c]; };
const left = pose => pose.hand.map((v,i) => v+pose.blade[i]*pose.gap);

// Runs one motion and returns every step. The place of a foot is the ball of it, on the map.
function film(play, count, {fighting = true} = {}) {
  const motion = createMotion(), list = [];
  motion.put(3,-2,facing,fighting);
  for (let i = 0; i < count; i++) {
    motion.step(play(motion,i) ?? {fighting});
    const {pose,body,act} = motion, planted = motion.gait.planted(), feet = {}, still = {};
    for (const side of ['right','left']) {
      const [f,u,r,pitch,toe] = pose[side], a = toe*Math.PI/180, b = act ? gait.sole.ball : 0;
      feet[side] = place([body.x,0,body.z],body.yaw,[f+b*Math.cos(a),r+out[side]*gait.leg.rest+b*Math.sin(a),u]);
      still[side] = act ? u < .004 : Boolean(planted[side]);
    }
    list.push({i,pose,act,feet,still,body:{...body}});
  }
  return list;
}
const once = run => (motion,i) => { if (i === 5) run(motion); };
const gone = (speed,i,to) => speed*Math.min(1,i/15,Math.max(0,to-i)/15);
const ahead = v => ({vx:-v*Math.cos(facing),vz:v*Math.sin(facing)});
const films = {
  idle:film(() => {},200,{fighting:false}),
  walk:film((m,i) => ahead(gone(1.5,i,170)),230,{fighting:false}),
  run:film((m,i) => ({...ahead(gone(5,i,170)),run:true}),230,{fighting:false}),
  steps:film((m,i) => ({fighting:true,vx:1.8*Math.sin(i/22),vz:.8*Math.cos(i/35)-.6}),300),
  combo:film((m,i) => { if (i%12 === 5 && i < 280) m.attack(); },420),
  'one attack':film(once(m => m.attack()),90),
  lunge:film(once(m => m.skill('lunge')),150),
  whirl:film(once(m => m.skill('whirl')),190),
  block:film((m,i) => m.block(i > 5 && i < 60),110),
  'block and parry':film((m,i) => { if (i === 5) m.block(true); if (i === 40) m.parry(); },110),
  parry:film(once(m => m.parry()),60),
  ...Object.fromEntries(Object.keys(yue.dodges).map(way => ['dodge '+way,film(once(m => m.dodge(way)),60)])),
  ...Object.fromEntries(['hurt','stagger','kneel'].map(name => [name,film(once(m => m.play(name)),180)])),
  win:film((m,i) => { if (i === 5) m.play('win'); return {fighting:i < 5}; },180),
  greet:film((m,i) => { if (i === 5) m.play('greet'); return {fighting:i > 5}; },180,{fighting:false}),
  'struck while he turns':film((m,i) => { if (i === 5) m.skill('whirl'); if (i === 50) m.play('hurt'); },140),
  'struck in an attack':film((m,i) => { if (i === 5) m.attack(); if (i === 24) m.play('stagger'); },160)
};
const acts = Object.entries(films).flatMap(([name,list]) => list.map(s => ({name,...s})));

test('a foot on the ground never moves', t => {
  let worst = [0];
  for (const [name,list] of Object.entries(films)) for (const side of ['right','left']) for (let i = 1; i < list.length; i++) {
    const a = list[i-1], b = list[i];
    if (!a.still[side] || !b.still[side] || Boolean(a.act) !== Boolean(b.act)) continue;
    const slid = far(a.feet[side],b.feet[side]);
    if (slid > worst[0]) worst = [slid,name,side,i];
  }
  t.diagnostic(`at most ${(worst[0]*1000).toFixed(2)} mm a step, ${worst.slice(1)}`);
  assert.ok(worst[0] < .004);
});
test('only a leap, or a blow in the middle of a step, takes both feet off the ground', () => {
  for (const {name,i,act,still} of acts) if (act && !(act.t < 7 && /struck/.test(name)) && !act.raw.feet.some(f => f.fly)) assert.ok(still.right || still.left,`${name} @${i}`);
});
test('nothing jumps inside a motion or from one to the next', t => {
  const worst = {};
  const note = (key,v,...where) => { if (!(v <= worst[key]?.[0])) worst[key] = [v,...where]; };
  for (const [name,list] of Object.entries(films)) for (let i = 1; i < list.length; i++) {
    const a = list[i-1].pose, b = list[i].pose;
    note('hand',far(a.hand,b.hand),name,i);
    note('blade',degrees(a.blade,b.blade),name,i);
    note('hips',far(a.hips,b.hips),name,i);
    note('slide right',Math.abs(a.slip-b.slip),name,i);
    if (a.free < .5 && b.free < .5) note('slide left',Math.abs(a.slip+a.gap-b.slip-b.gap),name,i);
    for (const key of ['twist','lean','nod']) note(key,Math.abs(a[key]-b[key]),name,i);
    note('turn',Math.abs(list[i].body.yaw-list[i-1].body.yaw)*180/Math.PI%360,name,i);
    for (const side of ['right','left']) note('foot',far(a[side].slice(0,3),b[side].slice(0,3)),name,i);
  }
  for (const [key,[v,...where]] of Object.entries(worst)) t.diagnostic(`${key} ${v.toFixed(3)} ${where}`);
  const most = {hand:.25,blade:40,hips:.075,'slide right':.09,'slide left':.2,twist:20,lean:8,nod:6,turn:27,foot:.2};
  for (const key in most) assert.ok(worst[key][0] < most[key],`${key} ${worst[key]}`);
});
test('both hands reach the shaft and never change places', t => {
  let most = [0], least = [9], near = [9];
  for (const {name,i,pose} of acts) for (const [side,hand] of [[1,pose.hand],...(pose.free ? [] : [[-1,left(pose)]])]) {
    const reach = far(shoulder(pose,side),hand)/(yue.upper+yue.lower);
    if (reach > most[0]) most = [reach,name,i,side];
    if (reach < least[0]) least = [reach,name,i,side];
    if (side < 0 && Math.abs(pose.gap) < near[0]) near = [Math.abs(pose.gap),name,i];
    assert.ok(pose.slip+pose.gap < yue.tip-.35 && pose.slip > yue.butt+.05,`${name} @${i} both hands on the wood`);
  }
  t.diagnostic(`most ${most}, least ${least}, hands nearest ${near}`);
  assert.ok(most[0] <= .985 && least[0] > .2 && near[0] > .12);
});
test('the spear clears the ground and the head', t => {
  const worst = {ground:[9],head:[9]};
  for (const {name,i,pose} of acts) {
    const whole = spearAt(pose,'whole'), head = onChest(yue,{...pose,lean:pose.lean*.6},[.02,0,1.64]);
    head[1] += pose.hips[2];
    const all = {ground:Math.min(whole[0][2],whole[1][2]),head:segmentGap(...whole,head,head).gap};
    for (const key in all) if (all[key] < worst[key][0]) worst[key] = [all[key],name,i];
  }
  for (const key in worst) t.diagnostic(`${key} ${worst[key]}`);
  assert.ok(worst.ground[0] > -.03 && worst.head[0] > .13);
});
test('the first attack is announced for 330 to 470 ms, and every hit is the fastest part of its move', t => {
  const [first] = yue.moves, warning = first.windup/60*1000;
  assert.ok(warning >= 330 && warning <= 470);
  for (const [name,list] of Object.entries({combo:films.combo,lunge:films.lunge,whirl:films.whirl})) {
    const speed = [];
    list.forEach((s,i) => {
      if (!i || !s.act) return;
      const at = k => place([list[k].body.x,0,list[k].body.z],list[k].body.yaw,spearAt(list[k].pose,'point')[1]);
      (speed[s.act.index ?? 0] ??= [])[Math.round(s.act.t)] ??= far(at(i),at(i-1));
    });
    speed.forEach((list,k) => {
      const {hits} = name === 'combo' ? yue.moves[k] : yue.skills[name], inside = t => hits.some(([a,b]) => t >= a-1 && t <= b);
      const fast = Math.max(...list.filter((v,t) => inside(t))), slow = Math.max(...list.filter((v,t) => t < hits[0][0]-3));
      t.diagnostic(`${name} ${k+1}: point ${(fast*60).toFixed(1)} m/s in the hit, ${(slow*60).toFixed(1)} before it`);
      assert.ok(fast*60 > 12 && (k === 3 || slow < fast*.6),`${name} ${k+1}`);
    });
  }
});
test('each hit meets somebody who stands in front, and the lunge goes 3.5 m', t => {
  const count = (play,frames,distance) => {
    const motion = createMotion(), struck = [new Set(),new Set(),new Set(),new Set()], got = [];
    motion.put(0,0,0,true);
    let last = null;
    for (let i = 0; i < frames; i++) {
      play(motion,i);
      motion.step({fighting:true});
      const {act,pose,body} = motion, k = act?.index ?? 0;
      const now = act?.raw.by && {at:[body.x,0,body.z],yaw:body.yaw,pose};
      act?.hits.forEach(([from,to],h) => {
        if (!now || act.t < from || act.t > to) return;
        const x = -distance, target = {id:'you',capsules:[{a:[x,.3,0],b:[x,1.5,0],radius:.3}]}, here = last ?? now;
        const blade = q => [here,now].map(s => spearAt(s.pose,act.raw.by).map(p => place(s.at,s.yaw,p))).reduce((a,b) => a.map((p,n) => p.map((v,j) => v+(b[n][j]-v)*q)));
        if (sweep(blade,[target],struck[k+h],.06).length) got.push([k+h,act.t]);
      });
      last = now;
    }
    return {got,motion};
  };
  const combo = count((m,i) => { if (i%10 === 0 && i < 120) m.attack(); },150,2.9), whirl = count((m,i) => { if (i === 5) m.skill('whirl'); },130,2.4);
  const lunge = count((m,i) => { if (i === 5) m.skill('lunge'); },120,5.2);
  t.diagnostic(`combo ${JSON.stringify(combo.got)}, whirl ${JSON.stringify(whirl.got)}, lunge ${JSON.stringify(lunge.got)}`);
  assert.deepEqual([...new Set(combo.got.map(([k]) => k))].sort(),[0,1,2,3]);
  assert.deepEqual(whirl.got.map(([k]) => k),[0,1,2]);
  assert.equal(lunge.got.length,1);
  assert.ok(Math.abs(-lunge.motion.body.x-3.5) < .01);
});
test('the loop runs in order, and everything leads back to the guard facing the same way', () => {
  const order = films.combo.filter((s,i,all) => s.act && !(all[i-1]?.act?.index === s.act.index && all[i-1].act.t < s.act.t)).map(s => s.act.index);
  assert.deepEqual(order.slice(0,8),[0,1,2,3,0,1,2,3]);
  for (const [name,list] of Object.entries(films)) {
    if (['idle','walk','run','kneel','win'].includes(name)) continue;
    const {pose,act,body} = list.at(-1), turned = (body.yaw-facing)/(2*Math.PI);
    const rides = [pose.hand[0]-pose.hips[0]+yue.ready.hips[0],pose.hand[1]-pose.hips[2],pose.hand[2]-pose.hips[1]+yue.ready.hips[1]];
    assert.ok(!act && far(rides,yue.ready.hand) < .04 && pose.free < .01 && Math.abs(turned-Math.round(turned)) < .01,name);
  }
  assert.equal(films.kneel.at(-1).act.name,'kneel','beaten, he stays down');
  assert.ok(films.win.at(-1).pose.free === 1 && !films.win.at(-1).act);
});
test('a dodge goes 2.6 m its own way', () => {
  for (const [way,[f,r]] of Object.entries({left:[0,-2.6],right:[0,2.6],back:[-2.6,0]})) {
    const {x,z} = films['dodge '+way].at(-1).body, [gx,,gz] = place([3,0,-2],facing,[f,r,0]);
    assert.ok(Math.hypot(x-gx,z-gz) < .01,way);
  }
});
test('the fields for two hands on one shaft stay out of everybody else', () => {
  assert.doesNotMatch(JSON.stringify([heroes,xi]),/"(both|wing|freeCurl)":/);
  const demo = new URL('../docs/demos/floor-024/',import.meta.url);
  // The group photo poses (group-poses.js) are poses.js data too, and may close the free hand.
  for (const file of readdirSync(demo).filter(f => f.endsWith('.js') && !/^(poses|group-poses|rival.*)\.js$/.test(f)))
    assert.doesNotMatch(readFileSync(new URL(file,demo),'utf8'),/offCollar|\bwing:|freeCurl/,file);
});
