import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes, late } from '../docs/demos/floor-024/combat-data.js';
import { armAt, begin, bladeAt, lengthOf, limbAt, onChest, place, poseAt } from '../docs/demos/floor-024/moves.js';
import { segmentGap } from '../docs/demos/floor-024/hit.js';

const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const aim = ([a,b]) => b.map((v,i) => (v-a[i])/far(a,b));
const degrees = (a,b) => Math.acos(Math.min(1,a.reduce((sum,v,i) => sum+v*b[i],0)))*180/Math.PI;
const steps = (from,to,by = 1) => Array.from({length:Math.round((to-from)/by)+1},(_,i) => from+i*by);

// Every way an attack can begin: from the ready pose, from the end of the one before, and from the way back to the guard.
const plays = [], settle = raw => ({windup:4,active:0,recover:22,path:raw.settle});
for (const hero of Object.values(heroes)) {
  let start = hero.ready;
  hero.moves.concat(hero.moves).forEach((raw,n) => {
    const i = n%4, name = `${hero.id} ${i+1}`, move = begin(raw,start), end = poseAt(move,lengthOf(move)), back = begin(settle(raw),end);
    if (n < 4) plays.push({name,hero,raw,late:i > 0,move:begin(raw,hero.ready)});
    else {
      plays.push({name:name+' in the loop',hero,raw,before:hero.moves[(i+3)%4],start,move});
      plays.push({name:name+' back to the guard',hero,raw,settles:true,move:back});
      for (const at of [1,5,late]) plays.push({name:`${name} next after ${at}`,hero,raw:hero.moves[(i+1)%4],late:true,move:begin(hero.moves[(i+1)%4],poseAt(back,at))});
    }
    start = end;
  });
  // Every skill from the guard, from the end of each attack, and back into the loop.
  for (const raw of hero.skills.filter(m => !m.guard)) {
    const name = `${hero.id} ${raw.name}`, move = begin(raw,hero.ready), end = poseAt(move,lengthOf(move)), back = begin(settle(raw),end);
    plays.push({name,hero,raw,move},{name:name+' back to the guard',hero,raw,settles:true,move:back});
    hero.moves.forEach((before,i) => {
      plays.push({name:`${name} after ${i+1}`,hero,raw,late:true,move:begin(raw,poseAt(begin(before,hero.ready),before.windup+before.active))});
    });
    for (const at of [0,5]) plays.push({name:`${name}, then on after ${at}`,hero,raw:hero.moves[raw.then],late:true,move:begin(hero.moves[raw.then],poseAt(back,at))});
  }
}
const attacks = plays.filter(p => !p.settles);
// The same move without the turns of the whole body, for what only concerns arm and trunk.
const upright = move => ({...move,tracks:Object.fromEntries(Object.entries(move.tracks).filter(([k]) => !['turn','flip','rise'].includes(k)))});
const means = ({by},i) => [by].flat()[i] ?? [by].flat()[0] ?? 'right';
const every = (check,by = .25) => {
  for (const play of plays) for (const t of steps(0,lengthOf(play.move),by)) check(play,t,poseAt(play.move,t));
};

test('both heroes deal the same damage in the same time, with and without hits', () => {
  const rate = (hero,held) => hero.moves.flatMap(m => m.damage).reduce((a,b) => a+b)/
    hero.moves.reduce((sum,m) => sum+lengthOf(m)+held*m.stop*m.hits.length,0);
  for (const held of [0,1]) assert.ok(Math.abs(rate(heroes.kirito,held)/rate(heroes.asuna,held)-1) <= .05,held);
  for (const {moves,skills} of Object.values(heroes)) {
    for (const m of [...moves,...skills.filter(s => !s.guard)]) assert.equal(m.damage.length,m.hits.length);
    const worth = m => m.damage.reduce((a,b) => a+b);
    assert.ok(moves.length === 4 && moves.slice(0,3).every(m => worth(m) < worth(moves[3]) && m.stop === 3) && moves[3].stop === 6);
  }
});
test('each attack begins where the one before it ends, and stopping leads back to the guard within half a second', () => {
  for (const {name,hero,before,start,move} of plays.filter(p => p.start)) {
    const [hilt,tip] = bladeAt(hero,move,0), end = bladeAt(hero,begin(before,hero.ready),lengthOf(before));
    assert.ok(far(end[1],tip) <= .1 && degrees(aim(end),aim([hilt,tip])) <= 15,name);
    assert.ok(Math.abs(start.twist-poseAt(move,0).twist) < 1e-9 && far(start.hips,poseAt(move,0).hips) < 1e-9,name);
    const back = plays.find(p => p.name === name.replace('in the loop','back to the guard')).move, last = poseAt(back,lengthOf(back));
    assert.ok(lengthOf(back) <= 30 && far(last.hand,hero.ready.hand) < 1e-9 && last.twist === hero.ready.twist,name);
  }
});
test('the four attacks cross the body in their planned directions', () => {
  // From the tip at the first step that hits to the last, as seen from behind: right and up.
  const way = {kirito:[[-1,-1],[1,1],[-1,1],[1,-1]],asuna:[[-1,-1]]};
  for (const [id,list] of Object.entries(way)) list.forEach(([right,up],i) => {
    const raw = heroes[id].moves[i], move = plays.find(p => p.name === `${id} ${i+1} in the loop`).move;
    const [,a] = bladeAt(heroes[id],move,raw.windup), [,b] = bladeAt(heroes[id],move,raw.windup+raw.active);
    assert.ok((b[1]-a[1])*right > .9,`${id} ${i+1} sideways ${b[1]-a[1]}`);
    assert.ok((b[2]-a[2])*up > (id === 'kirito' && i === 1 ? .2 : .6),`${id} ${i+1} up ${b[2]-a[2]}`);
  });
  for (const raw of heroes.asuna.moves.slice(1)) for (const [from,to] of raw.hits) {
    const move = begin(raw,heroes.asuna.ready), open = bladeAt(heroes.asuna,move,from), end = bladeAt(heroes.asuna,move,to);
    assert.ok(end[1][0]-open[1][0] > .2 && degrees(aim(open),aim(end)) < 14,'the point leads');
  }
  assert.ok(poseAt(begin(heroes.asuna.moves[1],heroes.asuna.ready),11).hand[2] > 1.3);
});
test('the feet take turns', () => {
  for (const {moves} of Object.values(heroes)) moves.forEach((m,i) => {
    assert.notEqual(m.foot,moves[(i+1)%4].foot);
    assert.ok(m.path.every(k => !((m.foot === 'right' ? 'left' : 'right') in k)));
  });
});
test('the hand stays within arm reach and the elbow never snaps', () => {
  every(({name,hero,move},t,pose) => {
    const {shoulder,joint,reached} = armAt(hero,pose);
    const reach = far(shoulder,pose.hand)/(hero.upper+hero.lower);
    assert.ok(reached && reach <= .98 && reach > .25,`${name} @${t}: ${reach}`);
    if (t >= 1) assert.ok(far(joint,armAt(hero,poseAt(move,t-1)).joint) < .3,`${name} @${t} elbow`);
  });
});
test('gate 0: the body travels enough between the start and the hit', () => {
  for (const {name,hero,move} of attacks.filter(p => !p.name.includes('after'))) {
    const hit = (move.hits[0][0]+move.hits[0][1])/2, times = steps(0,hit,.25), poses = times.map(t => poseAt(move,t));
    const ends = means(move,0) === 'right' ? poses.map(p => p.hand) : times.map(t => limbAt(hero,move,t,means(move,0))[1]);
    const hand = ends.slice(1).reduce((sum,p,i) => sum+far(p,ends[i]),0);
    const twists = poses.map(p => p.twist);
    const foot = side => Math.max(...poses.map(p => p[side][0]+p.step))-poses[0][side][0];
    // In the loop the sword is already drawn back, so there is less way to the hit.
    assert.ok(hand >= (hero.id === 'asuna' ? .35 : name.endsWith('loop') ? .6 : .8),`${name} hand ${hand}`);
    assert.ok(move.loose || Math.max(...twists)-Math.min(...twists) >= 25,`${name} torso`);
    assert.ok(Math.max(foot('right'),foot('left')) >= .3,`${name} foot`);
  }
});
test('the torso turns before the hand and the tip is fastest inside the hit', () => {
  for (const {name,hero,raw,move,late} of attacks) {
    // A thrust counts by the way forward of the arm.
    // A combo that goes on late has to fetch the sword from the ready pose first, so only prompt ones count here.
    // So does Asuna's first cut, whose guard points forward.
    // A leap carries the point faster than the arm.
    // A fist, a kick and a blow on the ground have their own ways.
    if (late || raw.dash || name === 'asuna 1' || means(raw,0) !== 'right' || raw.area) continue;
    const [from,to] = move.hits[0], poses = steps(0,to,.25).map(t => poseAt(move,t));
    const turn = poses.map(p => Math.abs(p.twist-poses.at(-1).twist)), reach = poses.map(p => far(p.hand,poses.at(-1).hand));
    const wound = turn.indexOf(Math.max(...turn.slice(0,from*4+1)));
    const half = left => left.findIndex((v,i) => i > wound && v <= left[wound]/2);
    assert.ok(half(turn) < half(reach),`${name} torso leads`);
    const world = t => { const [,b] = bladeAt(hero,move,t); return [b[0]+poseAt(move,t).step,b[1],b[2]]; };
    const speed = steps(1,move.hits.at(-1)[1]).map(t => [raw.thrust].flat()[0] ? bladeAt(hero,move,t)[1][0]-bladeAt(hero,move,t-1)[1][0] : far(world(t),world(t-1)));
    const top = speed.indexOf(Math.max(...speed));
    // The rising thrust first has to bring the blade up from where the cut left it.
    assert.ok(hero.moves[1] === raw && raw.thrust || move.hits.some(([a,b]) => top >= a && top < b),`${name} fastest at ${top}`);
  }
});
test('nothing jumps within a move or where one move takes over from another', t => {
  const most = {hand:0,turn:0,joinHand:0,joinTurn:0};
  for (const {hero,move:whole,start} of plays) {
    const move = upright(whole), blades = steps(0,lengthOf(move)).map(i => bladeAt(hero,move,i));
    for (let i = 1; i < blades.length; i++) {
      most.hand = Math.max(most.hand,far(blades[i][0],blades[i-1][0]));
      most.turn = Math.max(most.turn,degrees(aim(blades[i]),aim(blades[i-1])));
    }
    if (!start) continue;
    const held = bladeAt(hero,move,0);
    most.joinHand = Math.max(most.joinHand,far(blades[1][0],held[0]));
    most.joinTurn = Math.max(most.joinTurn,degrees(aim(blades[1]),aim(held)));
  }
  t.diagnostic(`per step: hand ${most.hand.toFixed(3)} m, blade ${most.turn.toFixed(1)} deg; first step of a chained move: ${most.joinHand.toFixed(3)} m, ${most.joinTurn.toFixed(1)} deg`);
  assert.ok(most.hand < .3 && most.turn < 40 && most.joinHand < .15 && most.joinTurn < 25);
});
test('the hit does not depend on the pose the move began from', () => {
  for (const {name,hero,raw,move} of attacks) {
    const plain = begin(raw,hero.ready);
    for (const t of steps(raw.hits[0][0],lengthOf(raw),.5)) {
      const [a,b] = [bladeAt(hero,plain,t),bladeAt(hero,move,t)];
      assert.ok(far(a[0],b[0]) < 1e-9 && far(a[1],b[1]) < 1e-9,`${name} @${t}`);
    }
  }
});
test('feet wait for the last four steps of the wind-up', () => {
  for (const {name,raw,move} of attacks) {
    const start = poseAt(move,0), hold = poseAt(move,raw.windup-4);
    assert.deepEqual([hold.right,hold.left,hold.step],[start.right,start.left,0],name);
    assert.ok(raw.path.every(k => k.at > raw.windup-4 || !('right' in k || 'left' in k || 'step' in k)),name);
  }
});
test('the blade clears the ground, the head and the trunk', () => {
  every(({name,hero,move},t,pose) => {
    const blade = bladeAt(hero,upright(move),t), top = hero.shoulder[2];
    assert.ok(blade[1][2] > .05,`${name} @${t} ground`);
    const chest = [onChest(hero,pose,[0,0,hero.waist]),onChest(hero,pose,[0,0,top])];
    const head = onChest(hero,{...pose,lean:pose.lean*.4},[.02,0,hero.height-.12]);
    assert.ok(segmentGap(...blade,...chest).gap > .14 && segmentGap(...blade,head,head).gap > .13,`${name} @${t} body`);
  },.5);
});
test('sampling stops at both ends of a move', () => {
  for (const {hero,move} of plays) {
    const end = lengthOf(move);
    assert.deepEqual(poseAt(move,end+9),poseAt(move,end));
    assert.deepEqual(bladeAt(hero,move,-3),bladeAt(hero,move,0));
  }
});
test('character space follows the walking directions', () => {
  for (const [yaw,front,right] of [[0,[-1,0,0],[0,0,-1]],[Math.PI/2,[0,0,1],[-1,0,0]]]) {
    assert.ok(far(place([0,0,0],yaw,[1,0,0]),front) < 1e-9 && far(place([0,0,0],yaw,[0,1,0]),right) < 1e-9);
  }
  assert.deepEqual(place([3,2,1],0,[0,0,1.5]),[3,3.5,1]);
});
