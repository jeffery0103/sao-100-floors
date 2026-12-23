import test from 'node:test';
import assert from 'node:assert/strict';
import { fpsOn, frameStats, formatStats, createFpsMeter } from '../fps-meter.js';

test('turns on only with param=1', () => {
  assert.equal(fpsOn(''), false);
  assert.equal(fpsOn('?fps=1'), true);
  assert.equal(fpsOn('?nologin&fps=1'), true);
  assert.equal(fpsOn('?fps=0'), false);
  assert.equal(fpsOn('?perf=1', 'perf'), true);
});

test('returns null without the param or without a DOM', () => {
  assert.equal(createFpsMeter({ search: '' }), null);
  assert.equal(createFpsMeter({ search: '?fps=1' }), null);
});

test('stats: 1 s average, 1% low and worst frame over 10 s', () => {
  const times = [];
  for (let t = 16; t <= 10000; t += 16) times.push({ t, ms: 16 });
  times.push({ t: 5000, ms: 100 });
  const s = frameStats(times, 10000);
  assert.equal(Math.round(s.fps), 63);
  assert.equal(s.worst, 100);
  assert.ok(s.low < 60 && s.low > 10);
  assert.deepEqual(frameStats([], 0), { fps: 0, low: 0, worst: 0 });
});

test('a long background gap is a pause', () => {
  const times = [];
  for (let t = 16; t <= 10000; t += 16) times.push({ t, ms: 1000 / 60 });
  times.push({ t: 4000, ms: 72196 });
  const s = frameStats(times, 10000);
  assert.ok(s.worst < 20);
  assert.ok(s.low > 55);
  assert.ok(s.fps > 55);
});

test('format shows scale only when given', () => {
  const s = { fps: 60, low: 48, worst: 21 };
  assert.equal(formatStats(s, null), '60 fps · 1% 48 · max 21ms');
  assert.equal(formatStats(s, 0.85), '60 fps · 1% 48 · max 21ms · ×0.85');
});
