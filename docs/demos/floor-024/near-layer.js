// Snow and rain in front of the camera: the shared near-weather layer (docs/shared/near-weather), driven here by the town's own weather state.
// The layer is built on first use, so a clear day without snow never loads or pays for it. No DOM here.
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';

const qualities = {laptop:'medium', phone:'mobile', low:'minimal'};

export function createNearLayer({scene, camera}) {
  let layer = null;
  return {
    get layer() { return layer; },
    // `type` is 'snow', 'rain' or 'clear'; `intensity` is 0..1; `level` is 'laptop', 'phone' or 'low'.
    update({type, intensity, hours, level, dt}) {
      const on = type !== 'clear' && intensity > 0;
      if (!layer && !on) return;
      // Fine, small six-armed crystals near the camera and soft dots far off, at a lower contrast than the shared default.
      layer ??= createNearWeather({scene, camera, type:'clear', intensity:0, windDeg:300, windSpeed:2, snowArt:'fine', snowSize:.7});
      const quality = qualities[level] ?? qualities.phone, state = layer.getState();
      if (state.type !== (on ? type : 'clear') || state.quality !== quality || Math.abs(state.intensity-(on ? intensity : 0)) > .01 || Math.abs(state.hour-hours) > .05) {
        layer.setOptions({type:on ? type : 'clear', intensity:on ? intensity : 0, quality, hour:hours, camera});
      }
      layer.update(dt);
      layer.group.visible = on;
    },
    dispose() { layer?.dispose(); layer = null; },
  };
}
