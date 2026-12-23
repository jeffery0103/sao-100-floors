// Yuuki's own cuts and skills (floor-024-proposals/yuuki-skills/design.md): numbers, motion, and Mother's Rosario moving over
// from Asuna. She joins the tables first, as when the party is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chase, dummies, heroes, reach, skillRules, slots } from '../docs/demos/floor-024/combat-data.js';
import { gaits } from '../docs/demos/floor-024/gait.js';
import { enlist } from '../docs/demos/floor-024/yuuki.js';
import { armAt, begin, bladeAt, lengthOf, onChest, poseAt } from '../docs/demos/floor-024/moves.js';
import { segmentGap, sweep } from '../docs/demos/floor-024/hit.js';
import { createLoadout } from '../docs/demos/floor-024/loadout.js';
import { createSkills } from '../docs/demos/floor-024/skills.js';
import { createCombo } from '../docs/demos/floor-024/combo.js';
import { notes } from '../docs/demos/floor-024/skill-notes.js';
import { sourceOf } from '../docs/demos/floor-024/mastery-data.js';

// Into a copy: test_floor_024.mjs runs every test file in one process, where she must stay a guest of the shared table.
const party = {...heroes};
enlist(party,{...gaits});
const hero = party.yuuki, find = id => hero.skills.find(s => s.id === id);
const sum = list => list.reduce((a,b) => a+b,0), worth = m => sum(m.damage);
const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const aim = ([a,b]) => b.map((v,i) => (v-a[i])/far(a,b));
const degrees = (a,b) => Math.acos(Math.min(1,a.reduce((s,v,i) => s+v*b[i],0)))*180/Math.PI;
const steps = (from,to,by = 1) => Array.from({length:Math.round((to-from)/by)+1},(_,i) => from+i*by);
const attacks = hero.skills.filter(s => !s.guard), counter = hero.skills[2].counter;
// Every way a move can begin: from the guard and from the moment each cut of the loop lets a skill in, and the loop chained.
const starts = [hero.ready,...hero.moves.map(m => poseAt(begin(m,hero.ready),m.windup+m.active))];
const plays = [{name:'counter',raw:counter,move:begin(counter,hero.ready)},...attacks.flatMap(raw => starts.map((pose,i) => ({name:raw.id+(i ? ' after '+i : ''),raw,move:begin(raw,pose)}))),
  ...hero.moves.map((raw,i) => ({name:'cut '+(i+1),raw,move:begin(raw,poseAt(begin(hero.moves[(i+3)%4],hero.ready),Infinity))}))];

test('her own loop, two leaps, two main skills, her guard and Mother\'s Rosario', () => {
  assert.notEqual(hero.moves,heroes.kirito.moves);
  assert.deepEqual(hero.skills.map(s => [s.id,s.slot]),[['swallow_turn','dash'],['violet_quartet','main'],['whirl_parry','guard'],
    ['mothers_rosario','burst'],['sky_flip','main']]);
  assert.deepEqual(hero.skills.slice(0,4).map(s => s.slot),slots);
  // The loop: 260, 260, 180+180 and 480, in 76 steps.
  assert.deepEqual(hero.moves.map(m => m.damage),[[260],[260],[180,180],[480]]);
  assert.equal(sum(hero.moves.map(lengthOf)),76);
  assert.deepEqual(hero.moves.map(m => m.stop),[3,3,3,6]);
  assert.ok(hero.moves[3].heavy);
  assert.deepEqual(hero.moves.map(m => m.foot),['right','left','right','left']);
  for (const s of hero.skills) {
    assert.ok(notes[s.id]?.[2],s.id);
    if (s.guard) continue;
    assert.equal(s.damage.length,s.hits.length,s.id);
    for (const list of [s.stop,s.heavy]) if (Array.isArray(list)) assert.equal(list.length,s.hits.length,s.id);
    assert.equal(lengthOf(s),Math.max(...s.path.map(k => k.at)),s.id);
    assert.ok(s.slot === 'burst' ? s.recover === 36 && s.fixed : s.recover <= 15 && !s.fixed,s.id);
    assert.ok(hero.moves[s.then],s.id);
  }
  // Both main skills are hers from the start: a guest has no proficiency to learn with.
  assert.ok(find('sky_flip').starter);
  assert.deepEqual([find('swallow_turn').dash,lengthOf(find('swallow_turn')),lengthOf(find('violet_quartet')),lengthOf(find('sky_flip'))],[6,39,60,35]);
  const guard = find('whirl_parry');
  assert.deepEqual([guard.factor,guard.parry,guard.pace],[.4,12,.45]);
  // The floor owner's choice: a parry turns on into one free cut.
  assert.deepEqual([guard.counter.id,guard.counter.hits.length],['whirl_counter',1]);
  assert.ok(lengthOf(guard.counter) <= 30 && guard.counter.recover <= 15);
});

test('the numbers follow the rule of the floor owner', t => {
  const average = sum(hero.moves.map(worth))/5, rate = sum(hero.moves.map(worth))/sum(hero.moves.map(lengthOf));
  assert.equal(average,272);
  for (const s of attacks) {
    const times = worth(s)/(lengthOf(s)*rate);
    t.diagnostic(`${s.id}: ${s.damage.join('+')} = ${worth(s)}, ${s.damage.map(d => (d/average).toFixed(2)).join('/')} of a normal hit, ${times.toFixed(2)} of the loop in its time`);
    if (s.hits.length === 1) assert.ok(s.damage[0] >= 2.5*average,s.id);
    else assert.ok(s.damage.every(d => d >= 1.5*average),s.id);
    if (s.slot !== 'burst') assert.ok(times >= 1.4 && times <= 1.75,s.id);
  }
  const burst = find('mothers_rosario');
  // The counter after a parry is a regular single hit: at least 2.5 times her average, below every main skill, far below the burst.
  assert.ok(counter.damage[0] >= 2.5*average && counter.damage[0] < Math.min(...['violet_quartet','sky_flip'].map(id => worth(find(id)))));
  assert.deepEqual([burst.damage.slice(0,10).every(d => d === 410),burst.damage[10],worth(burst)],[true,1700,5800]);
  assert.ok(attacks.filter(s => s.slot !== 'burst').every(s => worth(s) < worth(burst)/3));
});

test('every hit reaches a dummy at 1.55 m, wherever the move began', () => {
  const {radius,height} = dummies.straw, missed = [];
  for (const {name,raw,move} of plays) raw.hits.forEach(([from,to],i) => {
    const away = t => Math.max(raw.dash ? chase.gap : radius+hero.radius+.25,chase.gap-poseAt(move,t).step), struck = new Set();
    for (let t = from; t < to; t++) sweep(k => bladeAt(hero,move,t+k).map(([f,r,u]) => [f-away(t+k),r,u]),
      [{id:1,capsules:[{a:[0,0,radius],b:[0,0,height-radius],radius}]}],struck,reach.player);
    if (!struck.size) missed.push(`${name} hit ${i+1}`);
  });
  assert.deepEqual(missed,[]);
});

test('her arm reaches every place, and the blade clears the ground, the head and the trunk', () => {
  // The same rules as test_floor_024_moves.mjs, on her own shorter arm.
  for (const {name,move} of plays) for (const t of steps(0,lengthOf(move),.5)) {
    const pose = poseAt(move,t), {shoulder,joint,reached} = armAt(hero,pose), length = far(shoulder,pose.hand)/(hero.upper+hero.lower);
    assert.ok(reached && length <= .98 && length > .25,`${name} @${t} reach ${length}`);
    if (t >= 1) assert.ok(far(joint,armAt(hero,poseAt(move,t-1)).joint) < .3,`${name} @${t} elbow`);
    const upright = {...move,tracks:Object.fromEntries(Object.entries(move.tracks).filter(([k]) => !['turn','flip','rise'].includes(k)))};
    const blade = bladeAt(hero,upright,t), chest = [onChest(hero,pose,[0,0,hero.waist]),onChest(hero,pose,[0,0,hero.shoulder[2]])];
    const head = onChest(hero,{...pose,lean:pose.lean*.4},[.02,0,hero.height-.12]);
    assert.ok(blade[1][2] > .05,`${name} @${t} ground`);
    assert.ok(segmentGap(...blade,...chest).gap > .14 && segmentGap(...blade,head,head).gap > .13,`${name} @${t} body`);
  }
});

test('nothing jumps, at her quicker pace', t => {
  // Her cuts wind up in 5 steps where Kirito's take 7, so a step may carry the sword about a third further:
  // .35 m and 56 degrees a step against his .3 m and 40 degrees.
  let hand = 0, turn = 0;
  for (const {move} of plays) {
    const upright = {...move,tracks:Object.fromEntries(Object.entries(move.tracks).filter(([k]) => !['turn','flip','rise'].includes(k)))};
    const blades = steps(0,lengthOf(move)).map(i => bladeAt(hero,upright,i));
    for (let i = 1; i < blades.length; i++) {
      hand = Math.max(hand,far(blades[i][0],blades[i-1][0]));
      turn = Math.max(turn,degrees(aim(blades[i]),aim(blades[i-1])));
    }
  }
  t.diagnostic(`per step: hand ${hand.toFixed(3)} m, blade ${turn.toFixed(1)} deg`);
  assert.ok(hand < .35 && turn < 56);
});

test('the turns, the somersault and the hop are in the paths the hits follow', () => {
  const most = (raw, track) => Math.max(...raw.path.filter(k => track in k).map(k => Math.abs(k[track])));
  assert.equal(most(hero.moves[2],'turn'),360);
  assert.ok(most(hero.moves[3],'rise') > .15);
  assert.equal(most(find('swallow_turn'),'turn'),360);
  assert.equal(most(find('sky_flip'),'flip'),360);
  assert.ok(most(find('violet_quartet'),'rise') > .2);
  // The somersault is over when the cut lands, upright and in front.
  const flip = find('sky_flip'), move = begin(flip,hero.ready), [from,to] = flip.hits[0];
  assert.ok(Math.abs(poseAt(move,from).flip-360) < 30);
  const [hilt,tip] = bladeAt(hero,move,(from+to)/2);
  assert.ok(tip[0] > .3 && Math.abs(tip[1]) < .5,'down in front');
  // During it the point draws a circle that stands upright.
  const points = steps(flip.windup-6,from).map(t => bladeAt(hero,move,t)[1]);
  assert.ok(Math.max(...points.map(p => p[2]))-Math.min(...points.map(p => p[2])) > 1.2);
});

test('the eleven points of Mother\'s Rosario make an upright cross', () => {
  const raw = find('mothers_rosario'), move = begin(raw,hero.ready), tips = raw.hits.map(([,to]) => bladeAt(hero,move,to-1)[1].slice(1));
  const down = tips.slice(0,5), across = tips.slice(5,10);
  down.slice(1).forEach((p,i) => assert.ok(p[1]-down[i][1] < -.12 && Math.abs(p[0]-down[i][0]) < .12,'down the upright'));
  across.slice(1).forEach((p,i) => assert.ok(p[0]-across[i][0] > .12 && Math.abs(p[1]-across[i][1]) < .12,'left to right'));
  assert.ok(far(tips[10],tips[2]) < .3 && far(tips[10],tips[7]) < .3,'the last one goes to the middle');
});

test('Asuna lets Mother\'s Rosario go: a saved one falls back to Star Splash, also out of her reserve', () => {
  assert.ok(!heroes.asuna.skills.some(s => s.id === 'mothers_rosario'));
  assert.deepEqual(heroes.asuna.skills.filter(s => s.slot === 'burst').map(s => s.id),['star_splash','quadruple_pain','neutron','starry_tear']);
  assert.notEqual(sourceOf('mothers_rosario'),'boss');
  const box = {text:JSON.stringify({version:1,asuna:{dash:'shooting_star',main:'linear',guard:'parry',burst:'mothers_rosario'},
    reserve:{asuna:['mothers_rosario','neutron']}}),getItem() { return this.text; },setItem(_,v) { this.text = v; }};
  const loadout = createLoadout(() => box);
  assert.equal(loadout.kit('asuna')[3].id,'star_splash');
  assert.deepEqual(loadout.reserve('asuna').map(s => s.id),['neutron']);
  // Written back without it.
  loadout.keep('asuna','neutron',2);
  assert.ok(!box.text.includes('"asuna":{"dash":"shooting_star","main":"linear","guard":"parry","burst":"mothers_rosario"'));
});

// Damage over a minute with every hit landing, as test_floor_024_skills.mjs counts it.
function fight(kit, steps, rotate) {
  const skills = createSkills(hero,{has:() => true},kit), combo = createCombo(), {full,rate,hit} = skillRules.energy;
  let total = 0, next = 0, move = null, t = 0, stop = 0, ready = null;
  for (let i = 0; i < steps; i++) {
    skills.step();
    if (stop) { stop--; continue; }
    combo.step();
    if (rotate) for (const s of [0,1,3]) skills.ask(s);
    const over = !move || t >= move.windup+move.active+(move.fixed ? move.recover : 0), skill = over && rotate ? skills.take() : null;
    if (skill) { move = skill; t = 0; }
    else if (!move || t >= move.windup+move.active+move.recover) {
      if (move) next = move.then ?? (hero.moves.indexOf(move)+1)%4;
      move = hero.moves[next];
      t = 0;
    }
    move.hits.forEach(([from],n) => {
      if (t !== from) return;
      total += move.damage[n]*combo.hit();
      stop += [move.stop].flat()[n] ?? [move.stop].flat()[0];
      if (!move.fixed) skills.gain(move.name ? hit : move.damage[n]*rate);
    });
    t++;
    if (skills.energy === full) ready ??= i/60;
  }
  return {total,ready};
}
test('her energy fills as fast as the others do, and her two main skills are close over a minute', t => {
  const {ready} = fight(undefined,60*30,false);
  t.diagnostic(`energy full after ${ready.toFixed(1)} s of attacks`);
  assert.ok(ready >= 18 && ready <= 25);
  const kit = id => hero.skills.slice(0,4).with(1,find(id));
  const [quartet,flip] = ['violet_quartet','sky_flip'].map(id => fight(kit(id),3600,true).total);
  t.diagnostic(`a minute with Violet Quartet ${Math.round(quartet)}, with Sky Flip ${Math.round(flip)}`);
  assert.ok(Math.abs(flip/quartet-1) <= .1);
});

test('her light: a plan for every skill, one stroke per cut, one bead per thrust, a tint of 35% at most', async () => {
  const fx = await import('../docs/demos/floor-024/yuuki-fx-data.js');
  for (const raw of [...attacks,counter]) {
    assert.ok(fx.has(raw.id),raw.id);
    const cues = fx.plan(raw);
    assert.equal(fx.plan(raw),cues,'kept, nothing made while it plays');
    assert.equal(cues.filter(c => c.cue === 'impact').length,raw.hits.length,raw.id);
  }
  assert.equal(fx.plan(find('violet_quartet')).filter(c => c.cue === 'impact').length,4);
  assert.equal(fx.plan(find('mothers_rosario')).filter(c => c.cue === 'impact' && !c.last).length,10);
  assert.ok(fx.plan(find('sky_flip')).some(c => c.cue === 'round'));
  assert.ok(fx.plan(find('swallow_turn')).some(c => c.cue === 'dash'));
  for (const id of ['sky_flip']) {
    const tint = fx.signatures[id].tint, peak = Math.max(...Array.from({length:30},(_,i) => fx.tintAt(tint,i/150)));
    assert.ok(peak > 0 && peak <= .35,id);
    assert.equal(fx.tintFor(id,{cue:'impact',last:true},true),null,'none with reduced motion');
  }
  assert.ok(fx.budgetOf('phone').scatter < fx.budgetOf('laptop').scatter);
});
