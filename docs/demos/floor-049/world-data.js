// Floor 049 world data: the built-in FALLBACK snapshot, the live YAML loader, demo-only constants.
// The live fetch of the repo's environment.yaml is this demo's selling point: keep it working.

export const FALLBACK = {
  phases: [
    {phase:"long_dusk_first", name:"長昏（前）", min:55, kelvin:[2500,3200], temp:[11.0,14.0], vis:40},
    {phase:"direct_noon",     name:"正照",       min:35, kelvin:[5000,5300], temp:[14.0,16.0], vis:600},
    {phase:"long_dusk_second",name:"長昏（後）", min:55, kelvin:[3200,2500], temp:[10.0,13.0], vis:35},
    {phase:"full_night",      name:"全夜",       min:35, kelvin:[5400,5800], temp:[7.0,9.0],  vis:8}
  ],
  glare: {max:4, gainSec:6, decaySec:4},
  night: {detectM:8, staminaMod:0.15},   // staminaMod is parsed to read the yaml faithfully; this demo has no stamina system, nothing reads it
  stepM: 0.73, stoneGapM: 400, stones: 8
};

export const RAW = "https://raw.githubusercontent.com/waterdolphinkiller/sao-100-floors/main/floors/floor-049/environment.yaml";
export const YAML_CDN = "https://unpkg.com/js-yaml@4.1.0/dist/js-yaml.mjs";

export const SPIDER_EVERY_S = 4;        // Demo 詮釋：桁架蛛每 4 秒判定

export function specFromYaml(doc){
  const lit = doc.lighting || {};
  const cyc = lit.solar_cycle_180min || [];
  const gm  = doc.gameplay_modifiers || {};
  const gb  = gm.glare_blindness || {};
  const nn  = gm.night_navigation || {};
  if (!cyc.length) throw new Error("solar_cycle_180min missing");
  const num = (s, re, d) => { const m = String(s ?? "").match(re); return m ? +m[1] : d; };
  return {
    phases: cyc.map(p => ({
      phase: p.phase, name: p.name_zh, min: p.duration_min,
      kelvin: p.kelvin_range, temp: p.valley_temp_c_range, vis: p.valley_visibility_m
    })),
    glare: {
      max: gb.max_stacks ?? FALLBACK.glare.max,
      gainSec: num(gb.gain, /每\s*(\d+)\s*秒\s*\+1/, FALLBACK.glare.gainSec),
      decaySec: num(gb.decay, /每\s*(\d+)\s*秒\s*-1/, FALLBACK.glare.decaySec)
    },
    night: {
      detectM: nn.detection_range_m ?? FALLBACK.night.detectM,
      staminaMod: nn.stamina_drain_modifier ?? FALLBACK.night.staminaMod
    },
    stepM: num(nn.note, /一步\s*([\d.]+)\s*m/, FALLBACK.stepM),
    stoneGapM: num(nn.note, /每\s*(\d+)\s*m\s*一根/, FALLBACK.stoneGapM),
    stones: num(nn.note, /編號\s*\d+\s*至\s*(\d+)/, FALLBACK.stones)
  };
}

/** Resolves to {spec, source:{kind:"live"} | {kind:"fallback", err}}. Never rejects. */
export async function loadSpec(){
  try{
    const [yaml, res] = await Promise.all([
      import(YAML_CDN),
      fetch(RAW, {cache:"no-store"})
    ]);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const spec = specFromYaml(yaml.default.load(await res.text()));
    return {spec, source:{kind:"live"}};
  }catch(e){
    return {spec: FALLBACK, source:{kind:"fallback", err:e.message}};
  }
}
