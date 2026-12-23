import test from 'node:test';
import assert from 'node:assert/strict';
import { step, enabled, DEFAULTS, createState, createDynres } from '../dynres.js';

const run = (s, from, to, ms, cfg) => { for (let t = from; t <= to; t += 16) step(s, t, ms, cfg); return s; };

test('slow frames step the scale down once per window, not below the floor', () => {
  const s = run(createState(), 0, 1100, 25);
  assert.equal(s.scale, .9);
  run(s, 1116, 20000, 25);
  assert.equal(s.scale, DEFAULTS.floor);
});

test('fast frames restore the scale only after the calm time, never above max', () => {
  const s = run(createState(), 0, 1100, 25);
  run(s, 1116, 3500, 8);
  assert.equal(s.scale, .9);
  run(s, 3516, 6000, 8);
  assert.equal(s.scale, 1);
  run(s, 6016, 20000, 8);
  assert.equal(s.scale, 1);
});

test('frame times between the thresholds hold the scale', () => {
  const s = run(createState(), 0, 1100, 25);
  run(s, 1116, 20000, 15);
  assert.equal(s.scale, .9);
});

test('options override thresholds and bounds', () => {
  const calls = [];
  const d = createDynres({ now: 0, floor: .5, step: .25, high: 30, apply: v => calls.push(v) });
  for (let t = 0; t <= 1100; t += 16) d.sample(t, 25);
  assert.equal(d.scale, 1, '25 ms is under the custom high threshold');
  for (let t = 1116; t <= 9000; t += 16) d.sample(t, 40);
  assert.equal(d.scale, .5);
  assert.deepEqual(calls, [.75, .5]);
});

test('off controller never changes scale; reset ignores a stall', () => {
  const off = createDynres({ on: false, now: 0, apply: () => assert.fail() });
  for (let t = 0; t <= 5000; t += 16) off.sample(t, 50);
  assert.equal(off.scale, 1);
  const d = createDynres({ now: 0 });
  for (let t = 0; t <= 900; t += 16) d.sample(t, 8);
  d.sample(950, 2000);
  d.reset(950);
  for (let t = 966; t <= 2100; t += 16) d.sample(t, 8);
  assert.equal(d.scale, 1);
});

test('url switch', () => {
  assert.equal(enabled('0'), false);
  assert.equal(enabled('1'), true);
  assert.equal(enabled(null), true);
});

// Frames arrive every `ms` like a real display, with small jitter around the refresh.
const runAt = (s, from, to, ms, jitter = 0) => {
  let t = from, i = 0;
  while (t <= to) { const d = ms + (i++ % 2 ? jitter : -jitter); t += d; step(s, t, d); }
  return s;
};

test('60 Hz vsync-capped device recovers to full scale', () => {
  const s = runAt(createState(), 0, 6000, 30);
  assert.equal(s.scale, DEFAULTS.floor);
  runAt(s, 6000, 40000, 1000 / 60, .3);
  assert.equal(s.scale, 1);
});

test('120 Hz device recovers and stays at full scale', () => {
  const s = runAt(createState(), 0, 2100, 30);
  assert.ok(s.scale < 1);
  runAt(s, 2100, 30000, 1000 / 120, .2);
  assert.equal(s.scale, 1);
});

test('real slowdown still drops on a 60 Hz device', () => {
  const s = runAt(createState(), 0, 5000, 1000 / 60);
  assert.equal(s.scale, 1);
  runAt(s, 5000, 7100, 1000 / 30);
  assert.ok(s.scale <= .9);
});

test('load spike then steady 60 Hz returns to full scale', () => {
  const s = createState();
  step(s, 2000, 2000); // stall frame is ignored
  assert.equal(s.scale, 1);
  runAt(s, 2000, 4100, 40); // shader compile
  assert.ok(s.scale < 1);
  runAt(s, 4100, 30000, 1000 / 60, .3);
  assert.equal(s.scale, 1);
});

test('device that cannot hold full scale does not see-saw every few seconds', () => {
  // At scale 1 it misses vsync (25 ms); at 0.9 it holds 60 Hz.
  const s = createState();
  let t = 0, ups = 0, last = s.scale;
  while (t < 60000) {
    const d = s.scale >= 1 ? 25 : 1000 / 60;
    t += d; step(s, t, d);
    if (s.scale > last) ups++;
    last = s.scale;
  }
  assert.ok(ups <= 4, `stepped up ${ups} times`);
});
