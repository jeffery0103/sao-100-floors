import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { budgetOf, cuesAt, has, plan, signatures, tintAt, tintFor } from '../docs/demos/floor-024/skill-fx-data.js';

const skills = Object.fromEntries([...heroes.kirito.skills,...heroes.asuna.skills].map(s => [s.id,s]));
const ids = ['sonic_leap','vertical_arc','horizontal_square','howling_octave','shooting_star','linear','star_splash'];

test('all seven signature skills exist and only they have a signature', () => {
  for (const id of ids) { assert.ok(skills[id], id); assert.ok(has(id), id); }
  assert.equal(Object.keys(signatures).length,ids.length);
  assert.equal(plan({id:'parry',hits:[[1,2]]}),null);
  assert.equal(has('starburst_stream'),false);
});

test('the blade glows through the whole windup of every skill, rising, and stops at the first blow', () => {
  for (const id of ids) {
    const raw = skills[id], first = raw.hits[0][0], glows = plan(raw).filter(c => c.cue === 'glow');
    assert.equal(glows.length,first,id);
    assert.equal(glows[0].at,0,id);
    assert.equal(glows.at(-1).at,first-1,id);
    for (let k = 1; k < glows.length; k++) assert.ok(glows[k].charge > glows[k-1].charge,id);
    assert.equal(glows.at(-1).charge,1,id);
  }
});

test('release on the first step of each hit window, impact in its middle where the hit marks fall, linger as the last closes', () => {
  for (const id of ids) {
    const raw = skills[id], cues = plan(raw);
    raw.hits.forEach(([start,end],i) => {
      assert.ok(cues.some(c => c.cue === 'release' && c.i === i && c.at === start),`${id} release ${i}`);
      const impact = cues.find(c => c.cue === 'impact' && c.i === i);
      assert.equal(impact.at,Math.floor((start+end)/2),`${id} impact ${i}`);
      assert.equal(impact.last,i === raw.hits.length-1);
    });
    assert.equal(cues.filter(c => c.cue === 'linger').length,1);
    assert.equal(cues.at(-1).cue,'linger');
    assert.equal(cues.at(-1).at,raw.hits.at(-1)[1]);
    for (let k = 1; k < cues.length; k++) assert.ok(cues[k].at >= cues[k-1].at,`${id} sorted`);
  }
});

test('dash skills trail from the end of the windup to just past the first blow', () => {
  for (const id of ['sonic_leap','shooting_star']) {
    const raw = skills[id], dash = plan(raw).filter(c => c.cue === 'dash');
    assert.equal(dash[0].at,raw.windup);
    assert.ok(dash[0].start && dash.slice(1).every(c => !c.start));
    assert.equal(dash.at(-1).at,raw.hits[0][0]+2);
  }
  assert.ok(!plan(skills.linear).some(c => c.cue === 'dash'));
});

test('cuesAt hands over exactly the cues of a step, and plans are kept, not remade', () => {
  const raw = skills.horizontal_square, seen = [];
  for (let step = 0; step < 120; step++) cuesAt(raw,step,c => seen.push(c));
  assert.equal(seen.length,plan(raw).length);
  assert.equal(plan(raw),plan(raw));
  // Square: the four releases come one per cut, so the square gains a side with each.
  assert.deepEqual(seen.filter(c => c.cue === 'release').map(c => c.at),raw.hits.map(h => h[0]));
  assert.equal(cuesAt({id:'nothing'},3,() => assert.fail()),0);
});

test('tints: only on the last impact, none with reduced motion, short and never a full white screen', () => {
  for (const id of ids) {
    const cues = plan(skills[id]).filter(c => c.cue === 'impact');
    const tinted = cues.filter(c => tintFor(id,c,false));
    assert.ok(cues.every(c => tintFor(id,c,true) === null),`${id} calm`);
    if (!signatures[id].tint) { assert.equal(tinted.length,0,id); continue; }
    assert.equal(tinted.length,1,id);
    assert.ok(tinted[0].last,id);
  }
  const {linear,howling_octave:octave,star_splash:splash} = signatures;
  assert.ok(linear.tint.seconds <= .07 && linear.tint.alpha <= .5 && !linear.tint.lines,'linear: ~60 ms, half clear');
  assert.ok(octave.tint.lines && octave.tint.seconds <= .25,'octave: brief, with speed lines');
  assert.ok(splash.tint.seconds <= .2 && splash.tint.alpha < .3,'star splash: brief gold');
});

test('tint strength rises fast, peaks at its alpha and is gone by its length', () => {
  for (const id of ['linear','howling_octave','star_splash']) {
    const t = signatures[id].tint;
    let most = 0;
    for (let age = 0; age < t.seconds; age += .001) most = Math.max(most,tintAt(t,age));
    assert.ok(most <= t.alpha+1e-9 && most > t.alpha*.95,id);
    assert.equal(tintAt(t,t.seconds),0);
    assert.equal(tintAt(t,-.01),0);
    assert.equal(tintAt(null,.01),0);
  }
});

test('phones throw fewer sparkles', () => {
  assert.ok(budgetOf('phone').scatter < budgetOf('laptop').scatter);
  assert.ok(budgetOf('phone').trail > budgetOf('laptop').trail);
  assert.equal(budgetOf('unknown'),budgetOf('phone'));
});
