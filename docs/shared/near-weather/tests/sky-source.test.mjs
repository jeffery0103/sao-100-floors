import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  describeTime, floorWindLayer, jstToMs, resolvePreset, windAt,
} from '../../sky/sky-core.js';
import { createSkySource } from '../sky-source.mjs';
import { resolveWeather } from '../weather-state.mjs';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≠ ${expected}`);
}

test('the sky adapter follows the shared core wind, tower clock, lighting and quality', () => {
  const preset = resolvePreset({
    floor: 27,
    clouds: { windDeg: 275, speed: 2 },
    time: { lock: 'noon' },
    weather: { type: 'snow', intensity: 0.82 },
  });
  const ms = jstToMs(2026, 12, 25, 21, 15) + 30_000;
  const sky = { preset, ms, lighting: { night: 0.86 }, northDeg: 0, qualityName: 'mobile' };
  const source = createSkySource(sky);
  const expected = windAt(ms, floorWindLayer(preset));
  const state = resolveWeather({ source });
  assert.equal(state.type, 'snow');
  assert.equal(state.intensity, 0.82);
  assert.equal(state.quality, 'mobile');
  near(state.brightness, 0.14);
  near(state.hour, describeTime(ms).hours);
  near(state.windDeg, expected.fromDeg);
  near(state.windSpeed, expected.speedMs);
  near(state.windX, expected.vx);
  near(state.windZ, expected.vz);

  sky.northDeg = 90;
  resolveWeather({ source }, state);
  near(state.windDeg, (expected.fromDeg + 90) % 360);
  near(state.windX, -expected.vz);
  near(state.windZ, expected.vx);

  sky.ms += 3 * 3_600_000;
  sky.qualityName = 'minimal';
  resolveWeather({ source }, state);
  const next = windAt(sky.ms, floorWindLayer(preset));
  near(state.hour, describeTime(sky.ms).hours);
  near(state.windX, -next.vz);
  near(state.windZ, next.vx);
  assert.equal(state.quality, 'minimal');
});

test('the sky adapter follows replacement presets and preserves off-projection fog', () => {
  const sky = {
    ms: jstToMs(2026, 12, 25),
    preset: resolvePreset({ floor: 50, weather: { type: 'snow', intensity: 0 } }),
  };
  const source = createSkySource(sky);
  const options = { source, type: 'snow', intensity: 1, quality: 'high' };
  assert.equal(resolveWeather(options).type, 'snow');
  assert.equal(resolveWeather(options).intensity, 0);

  sky.preset = resolvePreset({
    floor: 50, dome: { areas: [] }, clouds: { windDeg: 210, speed: 3 },
    weather: { type: 'rain', intensity: 1 },
  });
  assert.equal(sky.preset.hasProjection, false);
  const clear = resolveWeather(options);
  assert.equal(clear.type, 'clear');
  assert.equal(clear.intensity, 0);
  near(clear.windSpeed, windAt(sky.ms, floorWindLayer(sky.preset)).speedMs);

  sky.preset = resolvePreset({ floor: 100, weather: { type: 'fog', intensity: 0.8 } });
  assert.equal(sky.preset.hasProjection, false);
  const fog = resolveWeather(options);
  assert.equal(fog.type, 'fog');
  assert.equal(fog.intensity, 0.8);
});

test('missing sky fields and unsupported times fall back safely', () => {
  const manual = { type: 'rain', windSpeed: 8, hour: 7, brightness: 0.2 };
  const baseline = resolveWeather(manual);
  for (const sky of [null, {}, { ms: Infinity }, { ms: Number.MAX_VALUE }]) {
    assert.deepEqual(resolveWeather({ ...manual, source: createSkySource(sky) }), baseline);
  }
});

test('the adapter only reads public fields and can consume frozen input', () => {
  const preset = structuredClone(resolvePreset({ weather: { type: 'rain', intensity: 0.75 } }));
  Object.freeze(preset.clouds);
  Object.freeze(preset.weather);
  Object.freeze(preset);
  const lighting = Object.freeze({ night: 1 });
  const sky = Object.freeze({
    preset, lighting, ms: jstToMs(1969, 12, 30, 6, 30), northDeg: -450,
    get wind() { throw new Error('unexpected wind read'); },
  });
  const options = Object.freeze({ source: createSkySource(sky), firstPerson: true, droplets: true });
  const state = resolveWeather(options);
  const expected = windAt(sky.ms, floorWindLayer(preset));
  assert.equal(state.type, 'rain');
  assert.equal(state.intensity, 0.75);
  assert.equal(state.brightness, 0);
  assert.equal(state.activeDrops, true);
  near(state.hour, 6.5);
  near(state.windX, expected.vz);
  near(state.windZ, -expected.vx);
  assert.equal(resolveWeather({ ...options, reduceMotion: true }).activeDrops, false);
});
