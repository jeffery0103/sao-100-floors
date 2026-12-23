import { OBSERVER, floorWindLayer, windAt } from '../sky/sky-core.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const MAX_TIMESTAMP_MS = 8_640_000_000_000_000;

/** Read an AincradSky instance after its update without changing its preset or lighting. */
export function createSkySource(sky) {
  const sample = {};
  let previousPreset;
  let previousMs;
  let layer;
  let wind;

  return function sampleSky() {
    const preset = sky?.preset;
    const ms = sky?.ms;
    const hasTime = Number.isFinite(ms) && Math.abs(ms) <= MAX_TIMESTAMP_MS;
    const weather = preset?.weather;
    const hiddenPrecipitation = preset?.hasProjection === false
      && (weather?.type === 'snow' || weather?.type === 'rain');

    if (preset !== previousPreset) {
      layer = preset ? floorWindLayer(preset) : undefined;
      previousPreset = preset;
      previousMs = undefined;
      wind = undefined;
    }
    if (layer && hasTime && ms !== previousMs) {
      wind = windAt(ms, layer);
      previousMs = ms;
    }

    const northDeg = Number.isFinite(sky?.northDeg) ? sky.northDeg % 360 : 0;
    const fromDeg = wind ? wind.fromDeg + northDeg : 0;
    const jstHour = hasTime ? ms % DAY_MS / HOUR_MS + OBSERVER.tzHours : 0;
    const night = sky?.lighting?.night;
    sample.type = hiddenPrecipitation ? 'clear' : weather?.type;
    sample.intensity = hiddenPrecipitation ? 0 : weather?.intensity;
    sample.windDeg = hasTime && wind ? ((fromDeg % 360) + 360) % 360 : undefined;
    sample.windSpeed = hasTime ? wind?.speedMs : undefined;
    sample.hour = hasTime ? ((jstHour % 24) + 24) % 24 : undefined;
    sample.brightness = hasTime && Number.isFinite(night)
      ? 1 - Math.min(1, Math.max(0, night))
      : undefined;
    sample.quality = sky?.qualityName;
    return sample;
  };
}
