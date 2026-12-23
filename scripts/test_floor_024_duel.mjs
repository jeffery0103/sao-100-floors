import assert from 'node:assert/strict';
import test from 'node:test';
import { createDuel, duels } from '../docs/demos/floor-024/duel-ai.js';
import { sweep } from '../docs/demos/floor-024/hit.js';
import { createDirector, createStory } from '../docs/demos/floor-024/story.js';
import { scenes } from '../docs/demos/floor-024/story-data.js';

const ring = {x:400,z:-706.5,r:4.8};
const dice = (seed = 11) => () => { seed = seed*16807%2147483647; return seed/2147483647; };
const most = 6494;

// A player who stands where he is and, when `hits`, strikes whenever Yue is within a spear's length. Returns what happened.
function fight(mode, {hits = 0, steps = 60*160, place = [400,-702.5], seed = 11} = {}) {
  const duel = createDuel({mode,ring,random:dice(seed)});
  let share = 1, blows = 0, landed = 0;
  const player = {x:place[0],y:0,z:place[1]};
  duel.put(player.x,player.z);
  for (let t = 0; t < steps && !duel.over; t++) {
    const {x,z} = duel.motion.body;
    if (hits && t%hits === 0 && Math.hypot(x-player.x,z-player.z) < 2.4) { duel.hurt(500); landed++; }
    duel.step({...player,share,down:false});
    if (duel.striking) {
      const body = {id:'hero',capsules:[{a:[player.x,.3,player.z],b:[player.x,1.5,player.z],radius:.3}]};
      for (const hit of sweep(duel.blade,[body],duel.struck,.1)) {
        const raw = duel.motion.act.raw;
        share = Math.max(0,share-Math.round((raw.damage[duel.index] ?? raw.damage[0])*duel.hit)/most);
        blows++;
        if (hit) continue;
      }
    }
  }
  return {duel,share,blows,landed};
}

test('Yue starts on the far side of the ring from the player and stays inside it', () => {
  const duel = createDuel({mode:'first',ring,random:dice()});
  duel.put(400,-702.5);
  const {x,z} = duel.motion.body;
  assert.ok(z < ring.z);
  assert.ok(Math.hypot(x-ring.x,z-ring.z) <= ring.r);
  for (let t = 0; t < 60*30; t++) {
    duel.step({x:400,y:0,z:-702.5,share:1,down:false});
    const {x,z} = duel.motion.body;
    assert.ok(Math.hypot(x-ring.x,z-ring.z) <= ring.r+1e-6,'inside the ring at step '+t);
    assert.ok(Math.hypot(x-400,z+702.5) >= .7,'never inside the player at step '+t);
  }
});

test('he really attacks: a player who stands still is hit and loses health', () => {
  const {share,blows} = fight('again',{steps:60*40});
  assert.ok(blows >= 2,'blows '+blows);
  assert.ok(share < 1);
});

test('the first duel ends in a draw, whether the player fights or only stands', () => {
  for (const hits of [0,35]) {
    const {duel,share} = fight('first',{hits});
    assert.equal(duel.result,'draw','hits '+hits);
    assert.ok(duel.over);
    assert.ok(share > 0,'the player is not downed in the first duel');
  }
  const idle = fight('first',{hits:0});
  assert.ok(idle.duel.time <= duels.first.limit+4,'the time limit ends it');
});

test('the rematch has a winner: the player who strikes wins, the one who stands lose', () => {
  assert.equal(fight('again',{hits:20,steps:60*300}).duel.result,'win');
  const lost = fight('again',{hits:0,steps:60*300});
  assert.equal(lost.duel.result,'lose');
  assert.ok(lost.share > 0,'a duel stops at the yield, it does not down the player');
});

test('a downed player loses the rematch at once', () => {
  const duel = createDuel({mode:'again',ring,random:dice()});
  duel.put(400,-702.5);
  duel.step({x:400,y:0,z:-702.5,share:.5,down:true});
  assert.equal(duel.result,'lose');
});

test('a parry staggers him and cancels the rest of a combo', () => {
  const duel = createDuel({mode:'first',ring,random:dice()});
  duel.put(400,-702.5);
  for (let t = 0; t < 5; t++) duel.step({x:400,y:0,z:-702.5,share:1,down:false});
  duel.parried();
  duel.step({x:400,y:0,z:-702.5,share:1,down:false});
  assert.equal(duel.motion.act.name,'stagger');
});

test('his health only goes down and the result is final', () => {
  const duel = createDuel({mode:'again',ring,random:dice()});
  duel.put(400,-702.5);
  duel.hurt(1000);
  assert.equal(duel.health,duels.again.health-1000);
  duel.hurt(1e6);
  assert.equal(duel.health,0);
  duel.step({x:400,y:0,z:-702.5,share:1,down:false});
  assert.equal(duel.result,'win');
  duel.hurt(500);
  assert.equal(duel.health,0);
  assert.equal(duel.striking,false);
});

test('the story starts the fight from the scene, and a skip keeps only the result', () => {
  const fights = [], store = new Map(), mark = new Set();
  const story = {has:n => mark.has(n),mark:n => mark.add(n),take:() => false,journal:() => []};
  const director = createDirector({story,apply:(effect,skipped) => { if (effect.fight && !skipped) fights.push(effect.fight); }});
  director.play('duel-open');
  assert.equal(director.choose('duel-begin'),true);
  director.advance();
  assert.deepEqual(fights,['first'],'the fight starts when the scene ends');
  assert.equal(mark.has('duel1'),false,'the result waits for the fight');
  assert.equal(director.playing,false);
  director.play('duel-fight');
  director.skip();
  assert.equal(mark.has('duel1'),true);

  const skipped = [], other = new Set();
  const second = createDirector({story:{...story,has:n => other.has(n),mark:n => other.add(n)},apply:(effect,skip) => { if (effect.fight) skipped.push([effect.fight,skip]); }});
  second.play('duel-open');
  second.skip();
  assert.deepEqual(skipped,[['first',true]],'a skip never starts the fight');
  assert.equal(other.has('duel1'),true,'but the first duel still counts');
  assert.ok(scenes['duel-again'].effects.some(e => e.fight === 'again'));
});

test('the rematch is harder than the first duel, and a player who only trades blows does not win every time', () => {
  assert.ok(duels.again.health > duels.first.health);
  assert.ok(duels.again.pause[1] < duels.first.pause[1]);
  assert.ok(duels.again.hit > 1);
  // A player who never moves wins only by trading blows fast, and the rematch takes real time even then.
  const quick = fight('again',{hits:20,steps:60*300}), slow = fight('again',{hits:90,steps:60*300});
  assert.equal(quick.duel.result,'win');
  assert.ok(quick.duel.time > 8,'won in '+quick.duel.time+' s');
  assert.equal(slow.duel.result,'lose');
});

test('skipping the rematch ends it as Yue winning, and it can be challenged again', () => {
  const marks = new Set(), skipped = [];
  const story = {has:n => marks.has(n),mark:n => marks.add(n),take:() => false,journal:() => []};
  const director = createDirector({story,apply:(effect,skip) => { if (effect.fight) skipped.push([effect.fight,skip]); }});
  director.play('duel-again');
  director.skip();
  assert.deepEqual(skipped,[['again',true]]);
  assert.ok(marks.has('duel2'));
  assert.equal(director.playing,false);
  director.play('duel-again');
  assert.equal(director.playing,true);
});
