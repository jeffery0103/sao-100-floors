import test from 'node:test';
import assert from 'node:assert/strict';
import { hitStop, stops, createShake, createBuzz, createFeel, pulses, trauma, shakeLimits } from '../docs/demos/floor-024/feel.js';

test('hit-stop: none on a miss, 50 ms floor for a hit, 100 ms for heavy, weak spot or a skill\'s last blow, capped', () => {
  assert.equal(hitStop({miss:true,base:6}),0);
  assert.equal(hitStop({base:0}),stops.hit);
  assert.equal(hitStop({base:3}),3);
  assert.equal(hitStop({heavy:true,base:3}),6);
  assert.equal(hitStop({crit:true}),6);
  assert.equal(hitStop({last:true,skill:true}),6);
  assert.equal(hitStop({last:true,skill:false}),3);
  assert.equal(hitStop({base:20}),stops.most);
  for (const frames of [stops.hit,stops.strong]) assert.ok(frames/60 >= .04 && frames/60 <= .11);
});

test('shake: grows with trauma, is capped, decays to rest and stays still while held or off', () => {
  const s = createShake();
  s.add(5);
  assert.equal(s.trauma,1);
  const out = s.step(1/60);
  assert.ok(Math.abs(out.x) <= shakeLimits.move && Math.abs(out.roll) <= shakeLimits.roll);
  assert.equal(s.step(1/60),out, 'same object every step');
  let moved = 0;
  for (let i = 0; i < 20; i++) { const o = s.step(1/60); moved = Math.max(moved,Math.hypot(o.x,o.y,o.z)); }
  assert.ok(moved > 0);
  const held = s.step(1/60,true);
  assert.equal(held.x+held.y+held.z+held.roll,0);
  for (let i = 0; i < 120; i++) s.step(1/60);
  assert.equal(s.trauma,0);
  assert.equal(s.step(1/60).x,0);
  s.enabled = false;
  s.add(1);
  assert.equal(s.trauma,0);
  assert.ok(trauma.hurt > trauma.hit && trauma.burst >= trauma.crit && trauma.crit > trauma.hit);
});

test('buzz: pulses by kind, throttles rapid hits, lets strong ones through sooner, fails silently', () => {
  let t = 0;
  const got = [], buzz = createBuzz({vibrate:p => got.push(p),now:() => t});
  assert.ok(buzz.pulse('hit'));
  t = 50; assert.equal(buzz.pulse('hit'),false);
  t = 80; assert.ok(buzz.pulse('crit'));
  t = 300; assert.ok(buzz.pulse('burst'));
  assert.deepEqual(got,[pulses.hit,pulses.crit,pulses.burst]);
  buzz.enabled = false;
  t = 1000; assert.equal(buzz.pulse('hurt'),false);
  assert.equal(createBuzz({vibrate:null}).pulse('hit'),false);
  assert.equal(createBuzz({vibrate:() => { throw Error('no'); },now:() => 0}).pulse('hit'),false);
  assert.ok(pulses.hit >= 15 && pulses.hit <= 25 && pulses.crit >= 40 && pulses.hurt <= 60);
});

test('feel: a landed blow shakes and buzzes by strength; a strong one punches the FOV', () => {
  let t = 0;
  const got = [], f = createFeel({vibrate:p => got.push(p),now:() => t});
  f.landed({});
  assert.equal(f.shake.trauma,trauma.hit);
  assert.equal(f.punch.value,0);
  t = 1000; f.landed({crit:true});
  assert.ok(f.punch.value > 0);
  t = 2000; f.hurt();
  t = 3000; f.landed({burst:true});
  assert.deepEqual(got,[pulses.hit,pulses.crit,pulses.hurt,pulses.burst]);
  assert.equal(f.shake.trauma,1);
});
