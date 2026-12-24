// node floors/floor-031/tools/trap-corridor.test.mjs : the timetable of the trap corridor. Reads the rules out of trap-corridor.js, which needs a browser for the rest.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../../docs/demos/floor-031/rooms/trap-corridor.js', import.meta.url), 'utf8');
const rules = source.slice(source.indexOf('const HALF'), source.indexOf('function stakes(')).replace(/^export /gm, '');
const { TRAPS, SAFE, CLOCK, trapPhase, caught } = new Function(`${rules}; return { TRAPS, SAFE, CLOCK, trapPhase, caught };`)();
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const LANES = [-2.6, -1.6, 0, 1.6, 2.6];

t('every kind of trap warns before it can hit', () => {
  for (const trap of TRAPS) for (let s = 0; s < 40; s += 0.02) if (trapPhase(trap, s).hit > 0 && !trapPhase(trap, s - 0.02).hit) assert.ok(trapPhase(trap, s - CLOCK[trap.kind].warn / 2).warn > 0.3, `${trap.kind} ${trap.z}`);
});
t('nothing reaches into a safe bay', () => {
  for (const { from, to } of SAFE) for (let z = to; z <= from; z += 0.1) for (const x of LANES) for (const trap of TRAPS) assert.ok(!caught(trap, { x, z }), `${trap.kind} ${trap.z} at ${x}, ${z}`);
});
t('from every safe bay the next one can be reached unhurt, at any moment, walking (4 m/s) or running (7.5 m/s)', () => {
  for (const speed of [4, 7.5]) for (let i = 1; i < SAFE.length; i++) for (let begin = 0; begin < 30; begin += 1.7) {
    // all places one can be in at a time, one step after the other: wait, go on, go back or change lane
    const step = 0.1; const dz = speed * step; const goal = Math.ceil((SAFE[i - 1].to - SAFE[i].from) / dz) + 1; const half = Math.floor(2.8 / dz); let here = new Set(Array.from({ length: 2 * half + 1 }, (_, l) => `${l - half},0`)); let done = false;
    for (let s = begin; s < begin + 30 && !done; s += step) {
      const live = TRAPS.filter((trap) => trapPhase(trap, s + step).hit > 0 || trapPhase(trap, s + step / 2).hit > 0); const next = new Set();
      for (const place of here) { const [lane, k] = place.split(',').map(Number); for (const [a, b] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const [l, m] = [lane + a, Math.max(0, k + b)]; if (Math.abs(l) > half) continue; const spot = { x: l * dz, z: SAFE[i - 1].to - m * dz };
        if (live.some((trap) => caught(trap, spot))) continue; if (m >= goal) done = true; next.add(`${l},${m}`); } }
      here = next;
    }
    assert.ok(done, `bay ${i}, speed ${speed}, second ${begin}`);
  }
});
console.log(`${n} tests passed`);
