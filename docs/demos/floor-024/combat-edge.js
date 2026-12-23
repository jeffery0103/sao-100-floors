// STR and AGI in combat, the provisional formula of floors/floor-024/system-design.md (STR／AGI 對傷害的暫定公式). Replace when #315 (docs/shared/stats) lands. No DOM and no Three.js here.
export const base = 38; // level at which the multipliers are 1
// Points per level. Yuuki is not in the formula's text; she takes Asuna's split, as the gear's strength always gave her
// (provisional, until #315 lets players place their points).
export const split = {kirito:{s:2,a:1}, asuna:{s:1,a:2}, yuuki:{s:1,a:2}};
const bell = (x, k) => 1-Math.exp(-x/k);

// STR, AGI and the multipliers of a hero at a level.
export function stats(level, hero = 'kirito') {
  const {s,a} = split[hero] ?? split.kirito, at = lv => ({str:10+s*(Math.max(1,lv)-1),agi:10+a*(Math.max(1,lv)-1)});
  const now = at(level), ref = at(base), pace = x => 1+.3*bell(x,150), roll = x => 1+.1*bell(x,150);
  return {
    ...now,
    damage:(1+now.str/200)/(1+ref.str/200),
    speed:Math.min(1.3,Math.max(.75,pace(now.agi)/pace(ref.agi))),
    roll:roll(now.agi)/roll(ref.agi)
  };
}

// For fight.js: the damage a player deals is scaled by the hero's level (read each blow).
export const edgeOf = growth => ({attack:hero => stats(growth.level,hero).damage, guard:() => 1});
