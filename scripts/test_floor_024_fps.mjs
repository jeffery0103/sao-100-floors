import test from 'node:test';
import assert from 'node:assert/strict';
import { fpsOn, frameStats } from '../docs/shared/fps-meter/fps-meter.js';

test('fps meter turns on only with fps=1', () => {
  assert.equal(fpsOn(''), false);
  assert.equal(fpsOn('?fps=1'), true);
  assert.equal(fpsOn('?nologin&fps=1'), true);
  assert.equal(fpsOn('?fps=0'), false);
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

test('a long background gap is a pause: it does not set max or drag 1% low to 0', () => {
  const times = [];
  for (let t = 16; t <= 10000; t += 16) times.push({ t, ms: 1000 / 60 });
  times.push({ t: 4000, ms: 72196 });
  const s = frameStats(times, 10000);
  assert.ok(s.worst < 20, `worst ${s.worst}`);
  assert.ok(s.low > 55, `low ${s.low}`);
  assert.ok(s.fps > 55);
});

test('only pauses in the window reads as empty, not as 0 fps frames', () => {
  assert.deepEqual(frameStats([{ t: 100, ms: 5000 }], 200), { fps: 0, low: 0, worst: 0 });
});

test('floor 24 uses the shared meter: off without fps=1', async () => {
  const { createFpsMeter } = await import('../docs/shared/fps-meter/fps-meter.js');
  assert.equal(createFpsMeter({ search: '' }), null);
});

test('meter skips gaps over 1 s and resets on visibilitychange and pageshow', async () => {
  const { createFpsMeter, PAUSE_MS } = await import('../docs/shared/fps-meter/fps-meter.js');
  const handlers = {};
  const el = { addEventListener() {}, append() {} };
  const fakeDoc = { createElement: () => ({ ...el, textContent: '', dataset: {} }), addEventListener: (n, f) => { handlers[n] = f; },
    querySelector: () => null, head: { append() {} } };
  const prevDoc = globalThis.document, prevAdd = globalThis.addEventListener;
  globalThis.document = fakeDoc;
  globalThis.addEventListener = (n, f) => { handlers[n] = f; };
  try {
    const m = createFpsMeter({ parent: el, search: '?fps=1' });
    let t = 0;
    for (; t < 3000; t += 16) m.tick(t);
    m.tick(t += PAUSE_MS + 70000);
    for (let i = 0; i < 40; i++) m.tick(t += 16);
    assert.match(m.el.textContent, /max 16ms/);
    assert.ok(handlers.visibilitychange && handlers.pageshow);
    handlers.visibilitychange();
    assert.equal(m.el.textContent, '— fps');
  } finally {
    globalThis.document = prevDoc;
    globalThis.addEventListener = prevAdd;
  }
});
