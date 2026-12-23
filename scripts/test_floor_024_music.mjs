import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createChoice, createMusic, calm, linger, onset, trackOf, scoreNames } from '../docs/demos/floor-024/music.js';
import { notesIn, loops, lengthOf } from '../docs/demos/floor-024/score.js';
import { createFoes } from '../docs/demos/floor-024/foes.js';
import { foes as kinds } from '../docs/demos/floor-024/foe-data.js';
import { createAmbient, wanted } from '../docs/demos/floor-024/ambient.js';
import { createFootsteps, createFoeSound, materialOf } from '../docs/demos/floor-024/steps.js';

const score = name => JSON.parse(readFileSync(new URL(`../docs/demos/floor-024/music/${name}.json`,import.meta.url)));

test('the fight comes before the city and fades back after a pause', () => {
  const choose = createChoice(), at = (fighting,zone,dt=.1) => choose({fighting,zone},dt);
  assert.equal(at(false,null),'field');
  assert.equal(at(false,'panareze'),'town');
  assert.equal(at(true,'panareze'),'town');
  assert.equal(at(true,'panareze',onset),'fight');
  assert.equal(at(false,'panareze',calm-.5),'fight');
  assert.equal(at(false,'panareze',1),'town');
  assert.equal(at(false,'dawn-harbor',1),'town');
  assert.equal(at(false,'dawn-harbor',linger),'harbor');
});
test('a passing moment near a foe does not start the fight music, a held one does within a second', () => {
  const choose = createChoice(), at = (fighting,dt=1/60) => choose({fighting},dt);
  for (let i = 0; i < 20; i++) assert.equal(at(true),'field');
  assert.equal(at(false),'field');
  let n = 0;
  while (at(true) !== 'fight') n++;
  assert.ok(n/60 >= onset-.05 && n/60 <= 1,'fight after '+n/60+' s');
  // A blink out of reach keeps it; a few quiet seconds end it.
  for (let i = 0; i < 60; i++) assert.equal(at(i % 10 !== 0),'fight');
  let quiet = 0;
  while (at(false) === 'fight') quiet++;
  assert.ok(Math.abs(quiet/60-calm) < .05 && calm >= 3 && calm <= 5,'back after '+quiet/60+' s');
});
test('an ordinary field fight (crab, wolf) holds fight.engaged from the first noticing on, so the music changes', () => {
  for (const kind of ['crab','wolf']) {
    let seed = 7;
    const foes = createFoes([{kind,at:[0,-12]}],{stand:() => 0,random:() => (seed = seed*16807%2147483647)/2147483647});
    foes.player.radius = .26;
    const [foe] = foes.all, choose = createChoice();
    let woke = null, music = null, flicker = 0;
    for (let i = 0; i < 60*20 && music === null; i++) {
      if (i === 60) foes.player.z = foe.z+kinds[kind].sense-.5; // after a second the player steps up to it
      foes.step();
      if (woke === null && foe.fighting) woke = i;
      if (woke !== null && !foes.engaged) flicker++;
      if (choose({fighting:foes.engaged},1/60) === 'fight') music = i;
    }
    assert.ok(woke !== null && music !== null,kind+' fights '+woke+' '+music+' '+foe.state+' '+foe.z);
    assert.ok((music-woke)/60 <= 1,kind+' music '+(music-woke)/60+' s after it notices');
    for (let i = 0; i < 600; i++) { foes.step(); if (!foes.engaged) flicker++; }
    assert.equal(flicker,0,kind+' stays engaged while it fights');
  }
});
test('the guardian and the duel outrank a fight; the guardian goes by phase', () => {
  const choose = createChoice();
  assert.equal(choose({fighting:true,boss:1},.1),'boss1');
  assert.equal(choose({fighting:true,boss:2},.1),'boss2');
  assert.equal(choose({fighting:true,duel:true},.1),'duel');
});
test('tracks follow the kind, and the city follows the hour', () => {
  assert.equal(trackOf('fight',12),'field-combat');
  assert.equal(trackOf('town',12),'town-day');
  assert.equal(trackOf('town',5.9),'town-night');
  assert.equal(trackOf('town',18),'town-night');
  assert.equal(trackOf('boss2',3),'boss-phase-2');
  for (const name of scoreNames) assert.ok(score(name).voices.length,name);
});

function context() {
  const log = {gains:[],time:0};
  const param = () => ({value:0,setTargetAtTime:(v,t) => log.gains.push(v),setValueAtTime() {},linearRampToValueAtTime() {},cancelScheduledValues() {},cancelAndHoldAtTime() {},exponentialRampToValueAtTime() {}});
  const node = () => ({gain:param(),Q:param(),frequency:param(),connect(n) { return n ?? this; },disconnect() {},start() {},stop() {}});
  return {log,createGain:node,createOscillator:node,createBiquadFilter:node,createBufferSource:node,createBuffer:() => ({getChannelData:() => new Float32Array(4)}),sampleRate:4,destination:{},get currentTime() { return log.time; }};
}

test('nothing plays before the first action, a switched-off sound plays nothing, and a change is sent once', () => {
  const c = context(), scores = {'town-day':score('town-day'),'field-explore':score('field-explore')};
  let on = true;
  const music = createMusic(() => on ? c : null,scores);
  music.update({zone:'panareze',hours:12},.1);
  assert.equal(music.playing,null);
  music.start();
  on = false;
  music.update({zone:'panareze',hours:12},.1);
  assert.equal(music.playing,null);
  on = true;
  music.update({zone:'panareze',hours:12},.1);
  assert.equal(music.playing,'town-day');
  music.update({zone:null,hours:12},linger+1);
  assert.equal(music.playing,'field-explore');
  music.dispose();
});
test('rain adds the rain bed once and takes it away when the weather clears', () => {
  const c = context(), music = createMusic(() => c,{'town-day':score('town-day'),rain:score('rain')});
  music.start();
  music.update({zone:'panareze',hours:12,weather:'light_rain'},.1);
  music.update({zone:'panareze',hours:12,weather:'light_rain'},.5);
  assert.equal(music.raining,true);
  music.update({zone:'panareze',hours:12,weather:'clear'},.1);
  assert.equal(music.raining,false);
});
test('a cue (victory) takes over after its delay and gives way when it is over', () => {
  const c = context(), scores = {'town-day':score('town-day'),victory:score('victory')};
  const music = createMusic(() => c,scores);
  music.start();
  music.update({zone:'panareze',hours:12},.1);
  music.play('victory',1);
  music.update({zone:'panareze',hours:12},.5);
  assert.equal(music.playing,'town-day');
  music.update({zone:'panareze',hours:12},.6);
  music.update({zone:'panareze',hours:12},.1);
  assert.equal(music.playing,'victory');
  music.update({zone:'panareze',hours:12},60);
  music.update({zone:'panareze',hours:12},.1);
  assert.equal(music.playing,'town-day');
});

test('notesIn: a looping score goes round, a phrase ends', () => {
  const loop = score('town-day'), bars = lengthOf(loop);
  assert.ok(loops(loop));
  const first = notesIn(loop,0,bars), again = notesIn(loop,loop.loop.endBeat,loop.loop.endBeat+(bars-loop.loop.startBeat));
  assert.ok(first.length > 0 && again.length > 0);
  assert.ok(notesIn(loop,bars*3,bars*3+8).length > 0, 'still playing after several laps');
  const phrase = score('defeat');
  assert.ok(!loops(phrase));
  assert.equal(notesIn(phrase,lengthOf(phrase)+1,lengthOf(phrase)+40).length,0);
  for (const {beat} of notesIn(phrase,0,lengthOf(phrase))) assert.ok(beat >= 0 && beat < lengthOf(phrase));
});

test('footstep material follows the ground', () => {
  assert.equal(materialOf('dawn-harbor',false,0),'wood');
  assert.equal(materialOf('panareze',false,0),'stone');
  assert.equal(materialOf(null,true,0),'stone');
  assert.equal(materialOf(null,false,0),'mud');
  assert.equal(materialOf('reed-shore',false,.2),'mud');
  assert.equal(materialOf('reed-shore',false,1.4),'wood');
  assert.equal(materialOf('sunken-town',false,-.4),'water');
  assert.equal(materialOf('sunken-town',false,.3),'stone');
  assert.equal(materialOf('old-sluice',false,0),'grate');
});
test('footsteps come with the stride, never repeat a variant, and stay quiet when standing or teleported', () => {
  const played = [], steps = createFootsteps({play:(id,o) => played.push([id,o]),random:Math.random});
  const at = (x,walking = true) => steps.update({x,z:0,height:0,zone:'panareze',road:false,walking},.1);
  at(0);
  for (let x = .3; x < 9.1; x += .3) at(x);
  assert.ok(played.length >= 8 && played.length <= 12,played.length);
  assert.ok(played.every(([id]) => /^footstep-stone-[123]$/.test(id)));
  assert.ok(played.slice(1).every(([id],i) => id !== played[i][0]));
  assert.ok(played.every(([,o]) => o.pitch >= .95 && o.pitch <= 1.05));
  const n = played.length;
  at(9.1,false); at(9.1); at(9.1); at(500);
  for (let x = 500.1; x < 500.7; x += .1) at(x);
  assert.equal(played.length,n);
});
test('monsters announce their warning and attack once and their fall; blows and the guardian sound elsewhere', () => {
  const played = [], sound = createFoeSound({play:id => played.push(id),fell:() => played.push('fell')});
  const wolf = {id:'wolf-0',kind:'wolf',state:'rest',health:100}, boss = {id:'boss',kind:'guardian',phase:1,state:'sleep',health:1000};
  sound.update([wolf,boss]);
  wolf.state = 'warning'; sound.update([wolf,boss]); sound.update([wolf,boss]);
  wolf.state = 'attack'; sound.update([wolf,boss]);
  wolf.health = 80; sound.update([wolf,boss]);
  wolf.state = 'dead'; sound.update([wolf,boss]); sound.update([wolf,boss]);
  boss.state = 'strike'; sound.update([boss]);
  boss.state = 'dead'; sound.update([boss]);
  assert.deepEqual(played,['wolf-growl','wolf-leap','fell']);
});

test('ambient beds belong to their zones and hours, and fade in and out', () => {
  assert.deepEqual(wanted('reed-shore',12),['amb-reeds']);
  assert.ok(wanted('panareze',12).includes('amb-plaza-crowd'));
  assert.ok(!wanted('panareze',2).includes('amb-plaza-crowd'));
  assert.ok(wanted('old-sluice',12).includes('amb-sluice-flow'));
  const c = context(), plays = [];
  const spec = {duration:10,gain:.5,recommendedGain:.2};
  const specs = Object.fromEntries(['amb-reeds','amb-lake-wave','amb-sunken-drips'].map(id => [id,spec]));
  const ambient = createAmbient({line:() => c,specs,voice:(_c,s,when) => plays.push(when),noise:() => ({})});
  ambient.update({zone:'reed-shore',hours:12});
  assert.deepEqual(ambient.playing,['amb-reeds']);
  assert.equal(plays.length,1);
  assert.ok(Math.abs(c.log.gains.at(-1)-.4) < 1e-9);
  c.log.time = 9.8;
  ambient.update({zone:'reed-shore',hours:12,weather:'light_rain'});
  assert.equal(plays.length,2,'the next lap is laid before the first ends');
  assert.ok(Math.abs(c.log.gains.at(-1)-.28) < 1e-9,'quieter in rain');
  ambient.update({zone:'sunken-town',hours:12});
  assert.deepEqual(ambient.playing,['amb-sunken-drips']);
  assert.equal(c.log.gains.at(-1) > 0 || c.log.gains.includes(0),true);
});
