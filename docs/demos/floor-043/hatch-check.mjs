import assert from 'node:assert/strict';
import { eggDuration, shellState, stages } from './hatch.js';
assert.deepEqual(stages, [0, 1, 4, 2, 5, 3]);
for (const p of [0, 1, 2, 3, 6]) {
  assert.equal(eggDuration(p), 0);
  assert.equal(shellState(p, 0), null);
}
for (const [p, d, next] of [
  [4, 10, 2],
  [5, 15, 3],
]) {
  assert.equal(eggDuration(p), d);
  assert.equal(shellState(p, -1).remaining, d);
  let prev = 0;
  for (let i = 0; i <= 60 * d; i++) {
    const s = shellState(p, i / 60);
    assert.equal(s.dual, p === 5);
    assert.equal(s.next, next);
    assert.ok(s.split >= prev && s.split <= 1);
    prev = s.split;
    if (s.remaining > 0.72) assert.equal(s.burst, 0);
  }
  for (const r of [3, 2, 1]) assert.ok(shellState(p, d - r).beat > shellState(p, d - 4).beat);
  assert.ok(shellState(p, d - 0.36).burst > 0);
  const end = shellState(p, d + 1);
  assert.equal(end.burst, 1);
  assert.equal(end.remaining, 0);
}
console.log('Hatch previews OK');
