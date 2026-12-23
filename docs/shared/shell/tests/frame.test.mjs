// 主程式唯一的畫面更新迴圈。requestAnimationFrame 用假的，時間由測試給。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameService } from '../services/frame.js';

function setup(t) {
  const pending = new Map(); // id → callback
  const cancelled = [];
  let nextId = 0;
  const saved = {
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  globalThis.requestAnimationFrame = (fn) => { nextId += 1; pending.set(nextId, fn); return nextId; };
  globalThis.cancelAnimationFrame = (id) => { cancelled.push(id); pending.delete(id); };
  t.after(() => Object.assign(globalThis, saved));

  const errors = [];
  const frame = createFrameService({ log: { error: (...a) => errors.push(a) } });
  // 走一幀：把已排的回呼用時間 ms 叫一次
  const step = (ms) => {
    const due = [...pending.values()];
    pending.clear();
    for (const fn of due) fn(ms);
  };
  return { frame, pending, cancelled, errors, step };
}

test('第一幀 dt 是 0，之後是秒，上限 0.1', (t) => {
  const { frame, step } = setup(t);
  const seen = [];
  frame.onFrame((dt, time) => seen.push([dt, time]));
  step(1000);
  step(1016);
  step(6000);
  assert.deepEqual(seen.map(([, time]) => time), [1000, 1016, 6000]);
  assert.equal(seen[0][0], 0);
  assert.ok(Math.abs(seen[1][0] - 0.016) < 1e-9, `dt=${seen[1][0]}`);
  assert.equal(seen[2][0], 0.1);
});

test('沒有訂閱不排下一幀；最後一個解除後取消已排的那一幀', (t) => {
  const { frame, pending, cancelled } = setup(t);
  assert.equal(pending.size, 0);
  const offA = frame.onFrame(() => {});
  const offB = frame.onFrame(() => {});
  assert.equal(pending.size, 1);
  assert.equal(frame.size, 2);
  offA();
  assert.equal(pending.size, 1);
  assert.deepEqual(cancelled, []);
  offB();
  assert.equal(pending.size, 0);
  assert.equal(cancelled.length, 1);
  assert.equal(frame.size, 0);
});

test('訂閱者在自己的幀裡解除：不再排下一幀', (t) => {
  const { frame, pending, step } = setup(t);
  const off = frame.onFrame(() => off());
  step(1000);
  assert.equal(pending.size, 0);
});

test('一個訂閱者丟錯會被移除，其他照樣收到', (t) => {
  const { frame, step, errors, pending } = setup(t);
  let bad = 0;
  let good = 0;
  frame.onFrame(() => { bad += 1; throw new Error('訂閱者壞了'); });
  frame.onFrame(() => { good += 1; });
  step(1000);
  step(1016);
  assert.equal(bad, 1);
  assert.equal(good, 2);
  assert.equal(errors.length, 1);
  assert.equal(frame.size, 1);
  assert.equal(pending.size, 1);
});

test('唯一的訂閱者丟錯：迴圈停下來', (t) => {
  const { frame, step, pending } = setup(t);
  frame.onFrame(() => { throw new Error('訂閱者壞了'); });
  step(1000);
  assert.equal(frame.size, 0);
  assert.equal(pending.size, 0);
});

test('全部解除後重新訂閱：第一幀 dt 又從 0 開始', (t) => {
  const { frame, step } = setup(t);
  const off = frame.onFrame(() => {});
  step(1000);
  step(1016);
  off();
  const seen = [];
  frame.onFrame((dt) => seen.push(dt));
  step(9000);
  assert.deepEqual(seen, [0]);
});

test('在幀回呼裡訂閱：仍然只排一個下一幀，每幀各叫一次', (t) => {
  const { frame, pending, step } = setup(t);
  const dts = [];
  let added = 0;
  frame.onFrame((dt) => {
    dts.push(dt);
    if (dts.length === 1) frame.onFrame(() => { added += 1; });
  });
  step(1000);
  assert.equal(pending.size, 1);
  step(1016);
  assert.equal(pending.size, 1);
  assert.equal(dts.length, 2);
  assert.ok(Math.abs(dts[1] - 0.016) < 1e-9, `dt=${dts[1]}`);
  assert.equal(added, 1);
});

test('在幀回呼裡解除自己再訂閱新的：仍然只排一個下一幀', (t) => {
  const { frame, pending, step } = setup(t);
  const off = frame.onFrame(() => { off(); frame.onFrame(() => {}); });
  step(1000);
  assert.equal(pending.size, 1);
  assert.equal(frame.size, 1);
});

test('在幀回呼裡解除別人：被解除的這一幀不再被叫，之後也不會', (t) => {
  const { frame, pending, step, errors } = setup(t);
  let other = 0;
  let offOther;
  frame.onFrame(() => offOther());
  offOther = frame.onFrame(() => { other += 1; });
  step(1000);
  step(1016);
  assert.equal(other, 0);
  assert.equal(errors.length, 0);
  assert.equal(pending.size, 1);
});
