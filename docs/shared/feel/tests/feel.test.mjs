import test from 'node:test';
import assert from 'node:assert/strict';
import { hitStop, STOPS, createShake, createBuzz, createFeel, browserVibrate, PULSES, EVENTS, SHAKE_LIMITS } from '../feel.js';

test('頓幀：落空為 0，一般命中 50 ms 起，重擊、弱點或技能最後一擊 100 ms 起，有上限', () => {
  assert.equal(hitStop({miss:true, base:6}), 0);
  assert.equal(hitStop({}), STOPS.hit);
  assert.equal(hitStop({heavy:true, base:3}), 6);
  assert.equal(hitStop({crit:true}), 6);
  assert.equal(hitStop({last:true, skill:true}), 6);
  assert.equal(hitStop({last:true}), 3);
  assert.equal(hitStop({base:20}), STOPS.most);
  assert.equal(hitStop({base:20}, {hit:2, strong:4, most:10}), 10);
});

test('震動：上限、衰減、hold 與關閉時靜止，每幀回傳同一物件', () => {
  const s = createShake();
  s.add(5);
  assert.equal(s.trauma, 1);
  const out = s.step(1/60);
  assert.ok(Math.abs(out.x) <= SHAKE_LIMITS.move && Math.abs(out.roll) <= SHAKE_LIMITS.roll);
  assert.equal(s.step(1/60), out);
  let moved = 0;
  for (let i = 0; i < 20; i++) { const o = s.step(1/60); moved = Math.max(moved, Math.hypot(o.x, o.y, o.z)); }
  assert.ok(moved > 0);
  const held = s.step(1/60, true);
  assert.equal(held.x + held.y + held.z + held.roll, 0);
  assert.ok(s.trauma > 0);
  for (let i = 0; i < 120; i++) s.step(1/60);
  assert.equal(s.trauma, 0);
  s.enabled = false; s.add(1);
  assert.equal(s.trauma, 0);
});

test('手機震動：依種類、輕擊節流、強擊較快、失敗不拋錯', () => {
  let t = 0;
  const got = [], buzz = createBuzz({vibrate:p => got.push(p), now:() => t});
  assert.ok(buzz.pulse('hit'));
  t = 50; assert.equal(buzz.pulse('hit'), false);
  t = 80; assert.ok(buzz.pulse('crit'));
  t = 300; assert.ok(buzz.pulse('burst'));
  assert.deepEqual(got, [PULSES.hit, PULSES.crit, PULSES.burst]);
  buzz.enabled = false;
  t = 1000; assert.equal(buzz.pulse('hurt'), false);
  assert.equal(createBuzz().pulse('hit'), false);
  assert.equal(createBuzz({vibrate:() => { throw Error('no'); }, now:() => 0}).pulse('hit'), false);
  assert.equal(browserVibrate(null), null);
  assert.equal(typeof browserVibrate({vibrate() {}}), 'function');
});

test('組合：命中依強度、FOV 收縮、事件表可覆寫、減少動態只關畫面不關手機', () => {
  let t = 0;
  const got = [], f = createFeel({vibrate:p => got.push(p), now:() => t});
  f.landed({});
  assert.equal(f.shake.trauma, EVENTS.hit.trauma);
  assert.equal(f.punch.value, 0);
  t = 1000; f.landed({crit:true});
  assert.ok(f.punch.value > 0);
  t = 2000; f.emit('hurt');
  t = 3000; f.landed({burst:true});
  assert.deepEqual(got, [PULSES.hit, PULSES.crit, PULSES.hurt, PULSES.burst]);
  assert.equal(f.shake.trauma, 1);
  const v = f.step(1/60);
  assert.equal(f.step(1/60), v);
  assert.equal(f.step(1/60, true).fov, 0);
  assert.equal(f.emit('nope'), false);

  const r = createFeel({vibrate:p => got.push(p), now:() => 0, reducedMotion:true});
  r.emit('slam');
  assert.equal(r.shake.trauma, 0);
  assert.equal(got.at(-1), PULSES.slam);
  r.setReducedMotion(false); r.emit('slam');
  assert.ok(r.shake.trauma > 0);
  r.setOptions({motion:false});
  assert.equal(r.shake.trauma, 0);

  const c = createFeel({events:{hit:{trauma:.5}, quake:{trauma:.9, buzz:'slam'}}});
  c.emit('hit'); assert.equal(c.shake.trauma, .5);
  c.clear(); c.emit('quake'); assert.equal(c.shake.trauma, .9);
  assert.equal(c.events.crit, EVENTS.crit);
});
