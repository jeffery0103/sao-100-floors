import test from 'node:test';
import assert from 'node:assert/strict';
import { chase, dummies, heroes, reach, skillRules } from '../docs/demos/floor-024/combat-data.js';
import { asunaSkills } from '../docs/demos/floor-024/moves-asuna.js';
import { armAt, begin, bladeAt, lengthOf, onChest, poseAt } from '../docs/demos/floor-024/moves.js';
import { turnsOf } from '../docs/demos/floor-024/strike.js';
import { gaits, roll } from '../docs/demos/floor-024/gait.js';
import { segmentGap, sweep } from '../docs/demos/floor-024/hit.js';
import { createSkills } from '../docs/demos/floor-024/skills.js';
import { createCombo } from '../docs/demos/floor-024/combo.js';

const hero = heroes.asuna, {radius,height} = dummies.straw, index = {dash:0,main:1,burst:3};
// The skills a hero starts with stay the first four, wherever the new ones are listed.
const first = hero.skills.slice(0,4), find = id => asunaSkills.find(s => s.id === id);
const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const degrees = (a,b) => Math.acos(Math.min(1,a.reduce((sum,v,i) => sum+v*b[i],0)/Math.hypot(...a)/Math.hypot(...b)))*180/Math.PI;
const steps = (from,to,by = .25) => Array.from({length:Math.round((to-from)/by)+1},(_,i) => from+i*by);
// From the ready pose and from the moment each attack of the loop lets a skill in.
const starts = [hero.ready,...hero.moves.map(m => poseAt(begin(m,hero.ready),m.windup+m.active))];
const each = check => { for (const raw of asunaSkills) starts.forEach((pose,i) => check(raw,begin(raw,pose),`${raw.id}${i ? ' after '+i : ''}`)); };

test('ten skills with their own names in the slots of the plan', () => {
  assert.deepEqual(asunaSkills.map(s => [s.id,s.slot,s.hits.length]),[['flashing_penetrator','dash',1],['streak','main',1],['oblique','main',1],
    ['folium','main',1],['parallel_sting','main',2],['diagonal_sting','main',2],['triangular','main',3],['quadruple_pain','burst',4],
    ['neutron','burst',5],['starry_tear','burst',5]]);
  assert.equal(new Set([...first,...asunaSkills].map(s => s.name)).size,14);
  for (const s of asunaSkills) {
    assert.deepEqual([Boolean(s.dash),Boolean(s.fixed)],[s.slot === 'dash',s.slot === 'burst'],s.id);
    assert.ok(s.slot === 'burst' ? s.recover === 36 : s.recover <= 15,s.id);
    assert.ok(hero.moves[s.then],s.id);
  }
});
test('each hit has a window of its own inside the active part', () => {
  for (const {id,windup,active,hits,damage,stop,heavy} of asunaSkills) {
    for (const list of [damage,stop,heavy]) if (Array.isArray(list)) assert.equal(list.length,hits.length,id);
    hits.forEach(([from,to],i) => assert.ok(from >= (i ? hits[i-1][1]+2 : windup) && to > from && to <= windup+active,`${id} ${i}`));
  }
});
test('every hit reaches a dummy at 1.55 m, wherever the move began', () => {
  each((raw,move,name) => raw.hits.forEach(([from,to],i) => {
    // The body goes on until it stands in front of the dummy.
    const away = t => Math.max(raw.dash ? chase.gap : radius+hero.radius+.25,chase.gap-poseAt(move,t).step), struck = new Set();
    for (let t = from; t < to; t++) {
      sweep(k => bladeAt(hero,move,t+k).map(([f,r,u]) => [f-away(t+k),r,u]),[{id:1,capsules:[{a:[0,0,radius],b:[0,0,height-radius],radius}]}],struck,reach.player);
    }
    assert.ok(struck.size,`${name} hit ${i+1}`);
  }));
});
test('a thrust ends with a straight arm in line with the blade, and the arm is drawn back before the next', () => {
  for (const raw of asunaSkills.filter(s => s.thrust)) {
    const move = begin(raw,hero.ready), length = t => { const p = poseAt(move,t); return far(armAt(hero,p).shoulder,p.hand)/(hero.upper+hero.lower); };
    raw.hits.forEach(([from,to],i) => {
      const t = raw.dash ? to : to-1, p = poseAt(move,t), {shoulder} = armAt(hero,p);
      assert.ok(length(t) > .84,`${raw.id} hit ${i+1} arm ${length(t)}`);
      assert.ok(degrees(p.hand.map((v,k) => v-shoulder[k]),p.blade) < 24,`${raw.id} hit ${i+1} line`);
      if (i) assert.ok(Math.min(...steps(raw.hits[i-1][1],from).map(length)) < .8,`${raw.id} before hit ${i+1}`);
      if (i) assert.ok(Math.max(...steps(raw.hits[i-1][1],from).map(s => p.twist-poseAt(move,s).twist)) > 20,`${raw.id} torso before hit ${i+1}`);
    });
  }
});
test('the points make the figure the skill is named after', () => {
  const tips = id => find(id).hits.map(([,to]) => bladeAt(hero,begin(find(id),hero.ready),to-1)[1].slice(1));
  const [high,low] = tips('parallel_sting'), [left,right] = tips('diagonal_sting');
  assert.ok(Math.abs(high[0]-low[0]) < .1 && high[1]-low[1] > 1);
  assert.ok(right[0]-left[0] > .9 && left[1]-right[1] > .9);
  const [top,a,b] = tips('triangular');
  assert.ok(b[0]-a[0] > .7 && top[0] > a[0]+.2 && top[0] < b[0]-.2 && top[1] > Math.max(a[1],b[1])+.7);
  assert.ok(tips('streak')[0][1] > 2 && tips('oblique')[0][1] < .4);
  const star = tips('starry_tear'), middle = [0,1].map(i => star.reduce((s,p) => s+p[i],0)/5);
  const round = star.map(p => Math.atan2(p[0]-middle[0],p[1]-middle[1])*180/Math.PI);
  // Drawn in one line, a star goes on by two fifths of a turn each time.
  round.slice(1).forEach((v,i) => assert.ok(Math.abs(((v-round[i])%360+360)%360-144) < 30,`star ${round}`));
  // Mother's Rosario went to Yuuki; its cross is checked in test_floor_024_yuuki_skills.mjs.
});
test('arms and blade keep their reach, their pace and clear of the body', () => {
  each((raw,move,name) => {
    for (const t of steps(0,lengthOf(move))) {
      const pose = poseAt(move,t), {shoulder,joint} = armAt(hero,pose), blade = bladeAt(hero,move,t), arm = far(shoulder,pose.hand)/(hero.upper+hero.lower);
      assert.ok(arm <= .98 && arm > .25,`${name} @${t} arm ${arm}`);
      const chest = [onChest(hero,pose,[0,0,hero.waist]),onChest(hero,pose,[0,0,hero.shoulder[2]])];
      const head = onChest(hero,{...pose,lean:pose.lean*.4},[.02,0,hero.height-.12]);
      assert.ok(blade[1][2] > .05 && segmentGap(...blade,...chest).gap > .14 && segmentGap(...blade,head,head).gap > .13,`${name} @${t} blade`);
      assert.ok(segmentGap(joint,pose.hand,...chest).gap > .14,`${name} @${t} forearm`);
      if (t < 1) continue;
      const before = poseAt(move,t-1);
      assert.ok(far(pose.hand,before.hand) < .3 && degrees(pose.blade,before.blade) < 40 && far(joint,armAt(hero,before).joint) < .3,`${name} @${t} pace`);
    }
  });
});
test('the foot that stands can stay on its spot until its turn', () => {
  const {leg,sole} = gaits.asuna, rise = leg.hip[1];
  for (const raw of asunaSkills.filter(s => !s.dash)) {
    const move = begin(raw,hero.ready), turns = turnsOf(raw), spot = {right:hero.ready.right[0],left:hero.ready.left[0]};
    assert.ok(raw.path.every(k => k.at > raw.windup-4 || !('right' in k || 'left' in k || 'step' in k)),raw.id);
    for (const t of steps(0,lengthOf(move),.5)) {
      const pose = poseAt(move,t), moving = turns.findLast(([at]) => at <= t)[1], still = moving === 'right' ? 'left' : 'right', a = pose.twist*.3*Math.PI/180;
      spot[moving] = pose[moving][0]+pose.step;
      const hip = [pose.hips[0]+(still === 'right' ? 1 : -1)*leg.hip[0]*Math.sin(a),rise+pose.hips[1]], at = spot[still]-pose.step;
      // Flat on the ground, or with the heel up as far as poses.js lifts it.
      const least = Math.min(...steps(0,30,1).map(s => { const [on,up] = roll(sole,s); return Math.hypot(at+on-hip[0],sole.height+up-hip[1]); }));
      assert.ok(least < leg.upper+leg.lower+.04,`${raw.id} @${t}: ${least}`);
    }
  }
});
test('every skill ends in the ready pose half a second after its recovery', () => {
  for (const raw of asunaSkills) {
    const {at,...end} = raw.settle.at(-1);
    assert.deepEqual([at <= 26,end],[true,hero.ready],raw.id);
  }
});

// Damage over a time with every hit landing, with the skills of `ask` used as soon as they are ready.
function fight(kit, ask, length) {
  const skills = createSkills({...hero,skills:kit},{has:() => true}), combo = createCombo(), {rate,hit} = skillRules.energy;
  let total = 0, next = 0, move = null, t = 0, stop = 0;
  for (let i = 0; i < length; i++) {
    skills.step();
    if (stop) { stop--; continue; }
    combo.step();
    ask.forEach(s => skills.ask(s));
    const over = !move || t >= move.windup+move.active+(move.fixed ? move.recover : 0), skill = over ? skills.take() : null;
    if (skill) { move = skill; t = 0; }
    else if (!move || t >= lengthOf(move)) {
      if (move) next = move.then ?? (hero.moves.indexOf(move)+1)%4;
      move = hero.moves[next];
      t = 0;
    }
    move.hits.forEach(([from],n) => {
      if (t !== from) return;
      total += move.damage[n]*combo.hit();
      stop += [move.stop].flat()[n] ?? move.stop;
      if (!move.fixed) skills.gain(move.name ? hit : move.damage[n]*rate);
    });
    t++;
  }
  return total;
}
const kit = (...list) => list.reduce((all,s) => all.with(index[s.slot],s),first);
test('one use is worth what the present skill of its slot is, for the time it takes', t => {
  const sum = list => list.reduce((a,b) => a+b), worth = m => sum(m.damage);
  const time = m => lengthOf(m)+sum(m.hits.map((_,i) => [m.stop].flat()[i] ?? m.stop)), rate = sum(hero.moves.map(worth))/sum(hero.moves.map(time));
  // What it deals beyond the attacks of the loop that would have filled the same time.
  const gain = m => worth(m)-rate*time(m);
  for (const s of asunaSkills) {
    const now = first[index[s.slot]], off = (gain(s)-gain(now))/worth(now);
    t.diagnostic(`${s.id}: ${worth(s)} in ${time(s)} steps, ${(off*100).toFixed(1)}%`);
    assert.ok(Math.abs(off) <= .1,`${s.id} ${off}`);
  }
});
test('no choice of skills is more than a tenth better over a minute', t => {
  const of = slot => asunaSkills.filter(s => s.slot === slot), now = fight(first,[0,1,3],3600), all = [];
  for (const q of [null,...of('dash')]) for (const e of [null,...of('main')]) for (const b of [null,...of('burst')]) {
    all.push(fight(kit(...[q,e,b].filter(Boolean)),[0,1,3],3600)/now-1);
  }
  t.diagnostic(`${all.length} choices: ${(Math.min(...all)*100).toFixed(1)}% to ${(Math.max(...all)*100).toFixed(1)}%`);
  assert.ok(Math.max(...all.map(Math.abs)) <= .1);
});
