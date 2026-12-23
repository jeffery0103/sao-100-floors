import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prefersReducedMotion, resolveWeather } from '../weather-state.mjs';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≠ ${expected}`);
}

test('manual options work without importing the sky and reuse the supplied output', () => {
  const out = {};
  assert.equal(resolveWeather(undefined, out), out);
  assert.equal(out.type, 'clear');
  assert.equal(out.intensity, 1);
  assert.equal(out.quality, 'medium');
  assert.equal(out.hour, 12);
  assert.equal(out.brightness, 1);
  assert.equal(out.activeDrops, false);

  assert.equal(resolveWeather({ type: 'snow', hour: 0, windDeg: 90, windSpeed: 5 }, out), out);
  assert.equal(out.type, 'snow');
  assert.equal(out.brightness, 0);
  near(out.windX, -5);
  near(out.windZ, 0);
});

test('source is sampled once per call with per-field fallbacks and an explicit quality override', () => {
  const sample = Object.freeze({
    type: 'fog', intensity: 0, windDeg: 0, windSpeed: null, hour: 21, quality: 'mobile',
  });
  let calls = 0;
  const options = Object.freeze({
    source: () => { calls++; return sample; },
    type: 'rain', intensity: 0.8, quality: 'high', windSpeed: 4, brightness: 0.3,
  });
  const state = resolveWeather(options);
  assert.equal(calls, 1);
  assert.equal(state.type, 'fog');
  assert.equal(state.intensity, 0);
  assert.equal(state.quality, 'high');
  assert.equal(state.hour, 21);
  assert.equal(state.brightness, 0.3);
  near(state.windX, 0);
  near(state.windZ, 4);
  assert.equal(resolveWeather({ ...options, quality: 'auto' }).quality, 'mobile');
  assert.equal(resolveWeather({ ...options, source: null }).type, 'rain');
  assert.equal(calls, 2);
});

test('failed or malformed source samples fall back to valid manual options', () => {
  const manual = { type: 'snow', intensity: 0.4, hour: 20 };
  const expected = resolveWeather(manual);
  const invalidSamples = [
    () => { throw new Error('source unavailable'); },
    () => null,
    () => ({ type: 'hail', intensity: '1', hour: NaN, windDeg: Infinity, quality: 'auto' }),
    () => ({ get type() { throw new Error('sample unavailable'); } }),
  ];
  for (const source of invalidSamples) {
    assert.deepEqual(resolveWeather({ ...manual, source }), expected);
  }
});

test('droplets require opted-in first-person rain, the intensity threshold and full motion', () => {
  const rain = { type: 'rain', intensity: 0.7, firstPerson: true, droplets: true };
  assert.equal(resolveWeather(rain).activeDrops, true);
  for (const override of [
    { firstPerson: false }, { droplets: false }, { reduceMotion: true },
    { intensity: 0.699 }, { intensity: 0 }, { type: 'snow' },
  ]) {
    assert.equal(resolveWeather({ ...rain, ...override }).activeDrops, false);
  }
});

test("reduceMotion 'auto' follows the system setting and the shared menu's class on <body>", (t) => {
  const had = { matchMedia: Object.hasOwn(globalThis, 'matchMedia'), document: Object.hasOwn(globalThis, 'document') };
  const saved = { matchMedia: globalThis.matchMedia, document: globalThis.document };
  t.after(() => {
    for (const name of ['matchMedia', 'document']) {
      if (had[name]) globalThis[name] = saved[name];
      else delete globalThis[name];
    }
  });
  assert.equal(prefersReducedMotion(), false);
  assert.equal(resolveWeather({ reduceMotion: 'auto' }).reduceMotion, false);

  const classes = new Set();
  let system = false;
  globalThis.document = { body: { classList: { contains: (name) => classes.has(name) } } };
  globalThis.matchMedia = (query) => ({
    get matches() { return query === '(prefers-reduced-motion: reduce)' && system; },
  });
  const rain = { type: 'rain', intensity: 0.7, firstPerson: true, droplets: true, reduceMotion: 'auto' };
  assert.equal(resolveWeather(rain).reduceMotion, false);
  assert.equal(resolveWeather(rain).activeDrops, true);
  classes.add('still');
  assert.equal(resolveWeather(rain).reduceMotion, true);
  assert.equal(resolveWeather(rain).activeDrops, false);
  classes.clear();
  system = true;
  assert.equal(prefersReducedMotion(), true);
  assert.equal(resolveWeather(rain).reduceMotion, true);
  // the player's own choice wins over both
  assert.equal(resolveWeather({ ...rain, reduceMotion: false }).reduceMotion, false);
  system = false;
  assert.equal(resolveWeather({ ...rain, reduceMotion: true }).reduceMotion, true);
  for (const value of [undefined, 'yes', 1]) {
    classes.add('still');
    assert.equal(resolveWeather({ reduceMotion: value }).reduceMotion, false);
  }
});

test('numeric extremes normalize to bounded finite state without coercion', () => {
  const state = resolveWeather({
    type: 'rain',
    intensity: Number.MAX_VALUE,
    windSpeed: Number.MAX_VALUE,
    windDeg: -90,
    hour: -0.5,
    brightness: -Number.MAX_VALUE,
  });
  assert.equal(state.intensity, 1);
  assert.equal(state.windSpeed, 256);
  assert.equal(state.windDeg, 270);
  assert.equal(state.hour, 23.5);
  assert.equal(state.brightness, 0);
  near(state.windX, 256);
  near(state.windZ, 0);
  assert.deepEqual(
    resolveWeather({ windSpeed: NaN, type: 1, intensity: Infinity, windDeg: '170', brightness: null }),
    resolveWeather(),
  );
  const underflow = resolveWeather({ hour: -Number.MIN_VALUE, windDeg: -Number.MIN_VALUE });
  assert.equal(underflow.hour, 0);
  assert.equal(underflow.windDeg, 0);
  const calm = resolveWeather({ windSpeed: -100, intensity: -1 });
  assert.equal(calm.intensity, 0);
  assert.equal(calm.windSpeed, 0);
  assert.equal(calm.windX, 0);
  assert.equal(calm.windZ, 0);
});
