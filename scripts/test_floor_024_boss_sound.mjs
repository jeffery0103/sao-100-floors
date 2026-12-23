import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoss } from '../docs/demos/floor-024/boss.js';
import { createBossSound, signs } from '../docs/demos/floor-024/boss-sound.js';
import { bankOf } from '../docs/demos/floor-024/combat-sfx.js';
import { takes } from '../docs/demos/floor-024/combat-sfx-data.js';
import { guardian as spec } from '../docs/demos/floor-024/combat-data.js';
import { floor, toMap, waters } from '../docs/demos/floor-024/chamber-plan.js';

const [cx,cy] = toMap([0,0]), cz = -cy;

// Stands in for the browser's: notes what is started, stopped and still connected to the loudspeaker. Every recorded take
// (combat-sfx.js) is already in its bank and lasts two seconds.
function fakeAudio() {
  const ctx = {state:'running',currentTime:1,sampleRate:100,sources:[],buffers:0,destination:{}};
  const param = () => {
    const good = (v, t = 0) => assert.ok(Number.isFinite(v) && Number.isFinite(t));
    return {value:0,to:null,setValueAtTime:good,linearRampToValueAtTime:good,
      exponentialRampToValueAtTime(v, t) { good(v,t); assert.ok(v > 0); },
      setTargetAtTime(v, t) { good(v,t); this.to = v; }};
  };
  const node = extra => ({next:null,connect(n) { return this.next = n; },disconnect() { this.next = null; },...extra});
  const source = kind => () => {
    const s = node({kind,frequency:param(),playbackRate:param(),begin:null,end:Infinity,
      start(t) { this.begin = t; if (this.buffer?.duration) this.end = t+this.buffer.duration/this.playbackRate.value; },stop(t) { this.end = t; }});
    ctx.sources.push(s);
    return s;
  };
  return Object.assign(ctx,{
    createBuffer(_, n) { ctx.buffers++; return {getChannelData:() => new Float32Array(n)}; },
    createDynamicsCompressor:() => node(),
    createGain:() => node({gain:param()}),
    createBiquadFilter:() => node({frequency:param(),Q:param()}),
    createOscillator:source('tone'),createBufferSource:source('noise'),
    // Sources one can still hear: not ended, joined to the loudspeaker, and no gain on the way faded to nothing.
    audible() {
      return ctx.sources.filter(s => {
        if (s.end <= ctx.currentTime) return false;
        for (let n = s; n; n = n.next) { if (n === ctx.destination) return true; if (n.gain?.to === 0) return false; }
        return false;
      });
    }
  });
}
function setup(on = true) {
  const ctx = fakeAudio(), set = {on};
  const bank = bankOf(ctx,null);
  for (const [id,{n}] of Object.entries(takes)) bank.buffers[id] = Array.from({length:n},() => ({id,duration:2}));
  return {ctx,set,sound:createBossSound(() => set.on ? ctx : null)};
}
const still = (state, t, more) => ({state,t,health:100,open:false,events:[],...more});
function play(sound, ctx, state, steps, more) {
  for (let t = 1; t <= steps; t++) { ctx.currentTime += 1/60; sound.follow(still(state,t,more)); }
}

test('boss sound: the former functions still answer, with a line and without', () => {
  const {ctx,set,sound} = setup(false);
  for (let round = 0; round < 2; round++) {
    for (const name of ['bell','slam','flow','splash']) {
      const before = ctx.sources.length;
      sound[name](0);
      assert.equal(ctx.sources.length > before,set.on,name);
    }
    set.on = true;
  }
  for (const s of ctx.sources) assert.ok(s.begin >= ctx.currentTime && s.end > s.begin && s.end < ctx.currentTime+9);
  assert.equal(ctx.buffers,0,'no sound is made on the spot but the water');
});

test('boss sound: every attack has a sign, inside its warning and early enough to act on', () => {
  assert.deepEqual(Object.keys(signs).sort(),Object.keys(spec.moves).sort());
  for (const [name,beats] of Object.entries(signs)) {
    const {warn} = spec.moves[name], at = beats.map(b => b[0]);
    assert.ok(at[0] <= 4,name+' starts at once');
    assert.ok(at.length >= 4 && at.every((v,i) => v < warn && (!i || v > at[i-1])),name);
    assert.ok(warn-at.at(-1) <= 30,name+' sounds until shortly before the blow');
  }
});

test('boss sound: no two signs share their matter', () => {
  const used = Object.entries(signs).map(([name,beats]) => [name,new Set(beats.map(b => b[1]))]);
  for (const [a,x] of used) for (const [b,y] of used) if (a < b) assert.ok([...x].every(v => !y.has(v)),a+' and '+b);
});

test('boss sound: a sign that is broken off sounds no further', () => {
  const {ctx,sound} = setup();
  play(sound,ctx,'flow',100);
  const before = ctx.sources.length;
  assert.ok(before > 0);
  play(sound,ctx,'ready',300);
  assert.equal(ctx.sources.length,before);
});

test('boss sound: switching off cuts everything, switching on brings nothing old back', () => {
  const {ctx,set,sound} = setup();
  sound.room(cx,cz,waters[0]);
  sound.bell(2);
  play(sound,ctx,'ring',60);
  assert.ok(ctx.audible().length > 4);
  set.on = false;
  sound.follow(still('ring',61));
  assert.equal(ctx.audible().length,0);
  const before = ctx.sources.length;
  play(sound,ctx,'ring',80);
  assert.equal(ctx.sources.length,before);
  set.on = true;
  sound.follow(still('ring',81));
  assert.equal(ctx.audible().length,0);
  sound.room(cx,cz,waters[0]);
  assert.equal(ctx.audible().length,2,'the water comes back');
});

test('boss sound: a paused line, as behind another tab, takes nothing in', () => {
  const {ctx,sound} = setup();
  ctx.state = 'suspended';
  sound.room(cx,cz,waters[0]);
  sound.slam();
  play(sound,ctx,'strike',54);
  assert.equal(ctx.sources.length,0);
  ctx.state = 'running';
  sound.slam();
  assert.ok(ctx.sources.length > 0);
});

test('boss sound: leaving the fight or the chamber ends it', () => {
  const {ctx,sound} = setup();
  sound.room(cx,cz,waters[0]);
  sound.bell(2);
  play(sound,ctx,'flow',60);
  sound.follow(still('sleep',0));
  assert.equal(ctx.audible().length,2,'only the water is left');
  ctx.currentTime += 1;
  sound.room(cx,cz+200,waters[0]);
  assert.equal(ctx.audible().length,0);
  ctx.currentTime += 1;
  sound.room(cx,cz,waters[0]);
  sound.bell(0);
  sound.stop();
  assert.equal(ctx.audible().length,0);
  ctx.currentTime += 1;
  assert.ok(ctx.sources.filter(s => s.kind === 'noise').every(s => s.end < Infinity),'no loop runs on');
  sound.stop();
});

test('boss sound: idle bells hum only while nobody fights', () => {
  const hums = state => {
    const {ctx,sound} = setup();
    sound.follow(still(state,1));
    for (let i = 0; i < 120*60; i++) { ctx.currentTime += 1/60; sound.room(cx,cz,waters[0]); }
    return ctx.sources.filter(s => s.buffer?.id === 'bell-toll').length;
  };
  assert.ok(hums('sleep') > 0);
  assert.equal(hums('ready'),0);
});

// The whole fight, with the same luck each time. The hero walks round the guardian and strikes it now and then.
function fight(sound) {
  let seed = 7;
  const rules = createBoss({random:() => (seed = seed*16807%2147483647)/2147483647}), {boss,player} = rules, log = [], states = new Set();
  for (let i = 0; i < 60*240 && !boss.gone; i++) {
    const far = i%1500 < 900 ? 3.4 : 11, a = i/260;
    Object.assign(player,{x:cx+Math.sin(a)*far,y:floor,z:cz+Math.cos(a)*far});
    boss.step();
    sound?.follow(boss);
    sound?.room(player.x,player.z,boss.water);
    for (const e of boss.events) if (e.kind === 'bell') sound?.bell(e.i);
    if (i > 400 && i%40 === 0) boss.hurt(330);
    states.add(boss.state);
    log.push(boss.state,boss.t,boss.health,boss.x,boss.z);
  }
  return {log,states,boss};
}
test('boss sound: the fight runs the same with sound, without it and switched off', () => {
  const {ctx,sound} = setup(), off = setup(false), silent = fight(null), loud = fight(sound);
  assert.ok(loud.boss.gone);
  for (const name of [...Object.keys(spec.moves),'shift','dead']) assert.ok(loud.states.has(name),name+' came up');
  assert.deepEqual(loud.log,silent.log);
  assert.deepEqual(fight(off.sound).log,silent.log);
  assert.ok(ctx.sources.length > 150);
  assert.equal(off.ctx.sources.length,0);
});

test('boss sound: blows on the guardian, a parry and a log on a bell are heard', () => {
  const {ctx,sound} = setup(), count = (...args) => { const n = ctx.sources.length; sound.follow(still(...args)); return ctx.sources.length-n; };
  count('ready',1);
  assert.equal(count('ready',2),0);
  assert.ok(count('ready',3,{health:90}) > 0);
  assert.ok(count('staggered',1,{health:90,events:[{kind:'reel'}]}) > 0);
  assert.ok(count('ready',9,{health:90,events:[{kind:'bell',i:0}]}) > 0);
});
