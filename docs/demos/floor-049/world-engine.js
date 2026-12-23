// Floor 049 pure rules: no DOM, no canvas, no state. Everything here is unit-tested by ?selftest=1.

export function cycleMin(spec){ return spec.phases.reduce((a,p)=>a+p.min,0); }

export function phaseAt(spec, tMin){
  const total = cycleMin(spec);
  let t = ((tMin % total) + total) % total;
  for (const p of spec.phases){ if (t < p.min) return {...p, intoMin:t}; t -= p.min; }
  return {...spec.phases[spec.phases.length-1], intoMin:0};
}

export function lerp(a,b,k){ return a + (b-a)*k; }

export function tempAt(spec, tMin){
  const p = phaseAt(spec, tMin);
  return lerp(p.temp[0], p.temp[1], p.min ? p.intoMin/p.min : 0);
}

/** 眩光：正照（或鏡列展開）且不在柱影中才累積；其餘時間衰退。回傳新層數。 */
export function glareStep(spec, stacks, dtSec, inGlare, inShadow, gear){
  const gain = gear === "first_pane" ? 24 : gear === "goggles" ? 18 : spec.glare.gainSec;
  if (inGlare && !inShadow) return Math.min(spec.glare.max, stacks + dtSec / gain);
  return Math.max(0, stacks - dtSec / spec.glare.decaySec);
}

export function walkSpeed(lamp){ return lamp === "dark" ? 0.9 : 1.4; }   // Demo 詮釋

/** 桁架蛛：僅全夜、柱腳段、熄燈且移動中成立。照 environment.yaml 的 lantern_state。 */
/** 柱腳段（夜梁下）：石柱 4 到 5 之間。由 stoneGapM 推導；巨柱位置同樣由 stoneGapM 推導（render/terrain.js），所以間距變了兩者一起動。 */
export function shadowBand(spec){ return [3 * spec.stoneGapM, 4 * spec.stoneGapM]; }

export function spiderGrabs(phaseId, metres, lamp, moving, spec){
  const [from, to] = shadowBand(spec);
  return phaseId === "full_night" && metres >= from && metres <= to && lamp === "dark" && moving;
}

/** 石柱編號：自東端 0 m 起算，每 400 m 一根，1 至 8。 */
export function stoneAt(spec, metres){
  return Math.min(spec.stones, Math.floor(metres / spec.stoneGapM) + 1);
}

/** 石柱 1 → 最後一根的總長（m）。 */
export function totalMetres(spec){ return (spec.stones - 1) * spec.stoneGapM; }

export function kelvinToRGB(k){
  const t = k / 100;
  const r = t <= 66 ? 255 : Math.min(255, 329.7 * Math.pow(t - 60, -0.1332));
  const g = t <= 66 ? Math.min(255, 99.47 * Math.log(t) - 161.12)
                    : Math.min(255, 288.12 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : Math.min(255, 138.52 * Math.log(t - 10) - 305.04);
  return [Math.max(0,r)|0, Math.max(0,g)|0, Math.max(0,b)|0];
}
