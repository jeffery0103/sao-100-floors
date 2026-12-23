// Experience and health by level: systems/CORE_MECHANICS_SPEC.md and floors/floor-024/system-design.md (growth chapter). No DOM and no Three.js here.
export const start = 38, top = 100, lastHit = 1.15, guardFactor = 3;
export const perLevel = {str:1,agi:1}; // old save fields only: STR and AGI in play come from stats() in combat-edge.js

export const expToNext = level => Math.round(120*level**1.85);
export const hpMax = level => Math.round(342+(level-1)*128.356+(level-1)**1.52*5.8);

// What a monster is worth to a player of `player` level: all of it up to seven levels above it, a tenth up to eleven, then nothing.
export function decay(player, monster) {
  const gap = player-monster;
  return gap <= 7 ? 1 : gap <= 11 ? .1 : 0;
}

export const rareFactor = 3; // the gold perch, ecology.md
// killRate: this floor pays 1.6 times the spec base a kill, so Lv.38→45 takes about 2.5 hours of play (scripts/sim_floor_024_economy.mjs). Provisional.
export const killRate = 1.6;
export const monsterExp = (level, kind) => Math.round(Math.round(expToNext(level)/100)*killRate)*(kind === 'guard' ? guardFactor : kind === 'goldperch' ? rareFactor : 1);

// The floor guardian: twenty times what a monster of its level gives, and less each time it is beaten again (system-design.md).
export const bossFactor = 20, bossLevel = 45, repeats = [1,.5,.25,.1];
export const repeatRate = count => repeats[Math.min(count,repeats.length-1)]; // count = times beaten before
export function bossExp(player, count = 0, last = true) {
  const share = Math.round(Math.round(expToNext(bossLevel)/100)*bossFactor*decay(player,bossLevel)*repeatRate(count));
  return share+(last ? Math.round(share*Math.round((lastHit-1)*100)/100) : 0); // the last hit's 15% is rounded on its own, as the table of system-design.md does
}

export function killExp(player, {level, kind}, last = true) {
  return Math.round(monsterExp(level,kind)*decay(player,level)*(last ? lastHit : 1));
}
