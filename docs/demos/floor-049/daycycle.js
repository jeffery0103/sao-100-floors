// Floor 049 day cycle: environment.yaml's phases -> one continuous "look" (no THREE, no DOM, pure).
// Timing, kelvin, visibility all come from `spec` (the live YAML); LOOK below only adds the staging
// the YAML does not say (sun height, brightness). Keyed by yaml phase id; unknown ids fall back by position.
import {phaseAt, lerp, kelvinToRGB} from './world-engine.js';

const LOOK = {   // [start, end] of each phase
  long_dusk_first:  {lum: [0.13, 0.16], sun: [0.8, 0.9],  elev: [5, 11],   az: [95, 110],  hemi: [0.3, 0.34]},
  direct_noon:      {lum: [0.85, 0.85], sun: [1.8, 1.9],  elev: [68, 82],  az: [150, 200], hemi: [0.7, 0.75]},
  long_dusk_second: {lum: [0.16, 0.11], sun: [0.9, 0.7],  elev: [11, 4],   az: [250, 265], hemi: [0.34, 0.26]},
  full_night:       {lum: [0.012, 0.012], sun: [0.05, 0.05], elev: [38, 38], az: [200, 200], hemi: [0.07, 0.07]}
};
const ORDER = Object.keys(LOOK);
export const BLEND_MIN = 10;   // minutes either side of a phase boundary that are cross-faded

const FIELDS = ['kelvin', 'vis', 'lum', 'sun', 'elev', 'az', 'hemi'];
const smooth = x => x * x * (3 - 2 * x);

function target(spec, i, f){
  const p = spec.phases[i], L = LOOK[p.phase] || LOOK[ORDER[i % ORDER.length]];
  const at = a => lerp(a[0], a[1], f);
  return {kelvin: lerp(p.kelvin[0], p.kelvin[1], f), vis: p.vis, lum: at(L.lum), sun: at(L.sun), elev: at(L.elev), az: at(L.az), hemi: at(L.hemi)};
}

/** The look at cycle minute tMin. Continuous: the last/first BLEND_MIN minutes of a phase fade toward its neighbour. */
export function lookAt(spec, tMin){
  const p = phaseAt(spec, tMin), n = spec.phases.length;
  const i = spec.phases.findIndex(x => x.phase === p.phase), f = p.min ? p.intoMin / p.min : 0;
  const cur = target(spec, i, f), B = Math.min(BLEND_MIN, p.min / 2), d0 = p.intoMin, d1 = p.min - p.intoMin;
  let other = null, w = 0;
  if (d0 < B){ other = target(spec, (i + n - 1) % n, 1); w = 0.5 * smooth(1 - d0 / B); }
  else if (d1 < B){ other = target(spec, (i + 1) % n, 0); w = 0.5 * smooth(1 - d1 / B); }
  const o = {phase: p.phase, i};
  for (const k of FIELDS) o[k] = other ? lerp(cur[k], other[k], w) : cur[k];
  o.rgb = kelvinToRGB(o.kelvin).map(c => c / 255);
  o.noon = Math.min(1, Math.max(0, (o.sun - 0.9) / 1.0));   // 0 dusk/night .. 1 high noon, for the valley material's shader
  o.density = 1.98 / Math.max(o.vis, 1);   // FogExp2: ~2% of the scene survives at `vis` metres
  return o;
}
