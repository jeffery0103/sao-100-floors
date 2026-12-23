// Selftest cases for scenes/canopy.js. selftest.js calls selftestCanopy(ok, T, S) once.
import {starPositions, starLevel, STAR_COUNT} from './scenes/canopy.js';
import {SKY_CEIL_M, rng} from './scenes/pillars.js';

export function selftestCanopy(ok, T, S){
  const p = starPositions(T, S, rng(49)), b = T.terrainBounds(S);
  let inside = true, atCeil = true;
  for (let i = 0; i < p.length; i += 3){
    if (p[i] < b.x0 || p[i] > b.x1 || p[i + 2] < b.z0 || p[i + 2] > b.z1) inside = false;
    if (p[i + 1] !== SKY_CEIL_M) atCeil = false;
  }
  ok("[穹頂] 星幕數量", p.length === STAR_COUNT * 3);
  ok("[穹頂] 星都在地形範圍內", inside);
  ok("[穹頂] 星幕貼在谷底上方 840 m", atCeil && SKY_CEIL_M === 840);
  ok("[穹頂] 同種子星幕可重現", starPositions(T, S, rng(49)).every((v, i) => v === p[i]));
  ok("[穹頂] 全夜星幕全亮、正照全滅", starLevel({lum: 0.012}) === 1 && starLevel({lum: 0.85}) === 0);
  ok("[穹頂] 長昏光線下星幕熄", starLevel({lum: 0.11}) === 0);
}
