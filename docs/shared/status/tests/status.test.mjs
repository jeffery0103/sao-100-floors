import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatus, DEFAULT_GRACE } from '../status.js';
import { floor024Kinds as kinds, floor024Casts as casts, floor024Buffs as buffs } from '../example-floor-024.js';

const vitalsOf = max => ({ max, now: max, hurt(n) { this.now = Math.max(0, this.now - n); } });
const make = (extra = {}) => { const vitals = vitalsOf(1000); return { vitals, status: createStatus({ vitals, kinds, casts, buffs, roll: () => 0, ...extra }) }; };
const run = (status, seconds) => { for (let i = 0; i < seconds * 60; i++) status.step(1 / 60); };

test('damage over time ticks on its beat, ends on time and spares the last point', () => {
  const { vitals, status } = make();
  status.apply('poison');
  run(status, kinds.poison.seconds + .1);
  const tick = Math.round(1000 * kinds.poison.percent), lost = 1000 - vitals.now;
  assert.ok(lost >= 5 * tick && lost <= 6 * tick);
  assert.equal(status.has('poison'), false);
  vitals.hurt(vitals.now - 3);
  status.apply('bleed');
  run(status, kinds.bleed.seconds + .1);
  assert.equal(vitals.now, 1);
});

test('spareLastPoint false lets ticks reach zero and clears everything', () => {
  const { vitals, status } = make({ spareLastPoint: false });
  vitals.hurt(vitals.now - 3);
  status.apply('bleed');
  run(status, kinds.bleed.seconds);
  assert.equal(vitals.now, 0);
  assert.equal(status.view().length, 0);
});

test('pace multiplies, a lock is followed by a grace window', () => {
  const { status } = make();
  status.apply('slow');
  assert.equal(status.pace, kinds.slow.pace);
  assert.equal(status.apply('stun'), true);
  assert.equal(status.stunned, true);
  run(status, kinds.stun.seconds + .1);
  assert.equal(status.apply('stun'), false);
  run(status, DEFAULT_GRACE + .1);
  assert.equal(status.apply('stun'), true);
});

test('custom grace and unknown ids', () => {
  const { status } = make({ grace: 0 });
  status.apply('stun');
  run(status, kinds.stun.seconds + .1);
  assert.equal(status.apply('stun'), true);
  assert.equal(status.apply('frozen'), false);
});

test('afflict follows the table and chance; immune blocks locks', () => {
  assert.deepEqual(make().status.afflict('wolf'), ['bleed']);
  assert.deepEqual(make().status.afflict('nobody'), []);
  assert.deepEqual(make({ roll: () => .99 }).status.afflict('wolf'), []);
  assert.deepEqual(make({ immune: () => true }).status.afflict('guard'), []);
});

test('boosts keep the larger size, add to pace when marked, and appear in the view', () => {
  const { status } = make();
  assert.equal(status.boost('attack', .2, 10), true);
  assert.equal(status.boost('attack', .1, 10), false);
  assert.equal(status.power('attack'), .2);
  status.boost('pace', .25, 5);
  status.apply('slow');
  assert.equal(status.pace, kinds.slow.pace * 1.25);
  assert.equal(status.boost('nope', 1, 1), false);
  assert.deepEqual(status.view().map(e => [e.id, !!e.good]), [['slow', false], ['attack', true], ['pace', true]]);
  run(status, 5.1);
  assert.equal(status.held('pace'), false);
});

test('refresh keeps one entry; clear removes', () => {
  const { status } = make();
  status.apply('poison');
  run(status, 5);
  status.apply('poison');
  assert.equal(status.view().length, 1);
  assert.equal(status.view()[0].left, kinds.poison.seconds);
  status.apply('slow');
  status.clear(['poison']);
  assert.deepEqual(status.view().map(e => e.id), ['slow']);
});
