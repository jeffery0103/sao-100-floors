// 掛載清理範圍：順序、只清一次、晚到的登記、清理出錯。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createScope } from '../scope.js';

const quiet = { warn() {} };
const make = () => createScope('test', quiet);

test('清理照登記的相反順序執行', async () => {
  const scope = make();
  const order = [];
  for (const n of [1, 2, 3]) scope.defer(() => order.push(n));
  await scope.close();
  assert.deepEqual(order, [3, 2, 1]);
});

test('非同步的清理等完才做下一個', async () => {
  const scope = make();
  const order = [];
  let release;
  scope.defer(() => order.push('下一個'));
  scope.defer(async () => {
    order.push('開始');
    await new Promise((r) => { release = r; });
    order.push('做完');
  });
  const done = scope.close();
  await Promise.resolve();
  assert.deepEqual(order, ['開始']);
  release();
  await done;
  assert.deepEqual(order, ['開始', '做完', '下一個']);
});

test('close 兩次只清一次，回傳同一個結果', async () => {
  const scope = make();
  let count = 0;
  scope.defer(() => { count += 1; });
  const first = scope.close();
  const second = scope.close();
  assert.equal(second, first);
  assert.equal(await second, await first);
  assert.equal(scope.close(), first);
  assert.equal(count, 1);
  assert.equal(scope.closed, true);
});

test('關閉之後才 defer 的函式立刻執行', async () => {
  const scope = make();
  await scope.close();
  let ran = false;
  const cancel = scope.defer(() => { ran = true; });
  assert.equal(ran, true);
  assert.equal(typeof cancel, 'function');
});

test('一個清理丟錯：其他照樣執行，錯誤收在 errors', async () => {
  const scope = make();
  const order = [];
  const boom = new Error('清理壞了');
  const later = new Error('非同步清理壞了');
  scope.defer(() => order.push('最後'));
  scope.defer(async () => { throw later; });
  scope.defer(() => { throw boom; });
  scope.defer(() => order.push('最先'));
  const errors = await scope.close();
  assert.deepEqual(order, ['最先', '最後']);
  assert.deepEqual(errors, [boom, later]);
  assert.deepEqual(scope.errors, [boom, later]);
});

test('defer 回傳的函式可以取消登記', async () => {
  const scope = make();
  const order = [];
  scope.defer(() => order.push('留著'));
  const cancel = scope.defer(() => order.push('取消的'));
  cancel();
  cancel(); // 重複取消不能誤刪別人
  await scope.close();
  assert.deepEqual(order, ['留著']);
});

test('listen 加的監聽在關閉時移除', async () => {
  const scope = make();
  const target = new EventTarget();
  let count = 0;
  scope.listen(target, 'ping', () => { count += 1; });
  target.dispatchEvent(new Event('ping'));
  await scope.close();
  target.dispatchEvent(new Event('ping'));
  assert.equal(count, 1);
});

test('listen 加和移除用同一組參數', async () => {
  const scope = make();
  const calls = [];
  const target = {
    addEventListener: (...args) => calls.push(['add', ...args]),
    removeEventListener: (...args) => calls.push(['remove', ...args]),
  };
  const handler = () => {};
  const options = { capture: true };
  scope.listen(target, 'keydown', handler, options);
  await scope.close();
  assert.deepEqual(calls, [['add', 'keydown', handler, options], ['remove', 'keydown', handler, options]]);
});

test('傳入不是函式的東西不會出錯', async () => {
  const scope = make();
  for (const value of [undefined, null, 5, 'x', {}]) scope.defer(value)();
  assert.deepEqual(await scope.close(), []);
  assert.doesNotThrow(() => scope.defer(undefined));
});

test('清理函式裡呼叫 close()：順序不亂，非同步清理照樣等完', { timeout: 1000 }, async () => {
  const scope = make();
  const order = [];
  let release;
  scope.defer(() => order.push('1'));
  scope.defer(async () => {
    order.push('2 開始');
    await new Promise((r) => { release = r; });
    order.push('2 做完');
  });
  scope.defer(() => { order.push('3'); scope.close(); });
  const done = scope.close();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(order, ['3', '2 開始']);
  release();
  await done;
  assert.deepEqual(order, ['3', '2 開始', '2 做完', '1']);
});

test('清理函式直接回傳 close()：不卡死', { timeout: 1000 }, async () => {
  const scope = make();
  const order = [];
  scope.defer(() => order.push('1'));
  scope.defer(() => { order.push('2'); return scope.close(); });
  await scope.close();
  assert.deepEqual(order, ['2', '1']);
});

test('非同步清理進行中，外面再 close() 拿到同一個結果', { timeout: 1000 }, async () => {
  const scope = make();
  let release;
  scope.defer(() => new Promise((r) => { release = r; }));
  const first = scope.close();
  await new Promise((r) => setImmediate(r));
  assert.equal(scope.close(), first);
  release();
  await first;
});

test('清理函式裡 await close()：不卡死，順序不亂', { timeout: 1000 }, async () => {
  const scope = make();
  const order = [];
  let release;
  scope.defer(() => order.push('1'));
  scope.defer(async () => {
    order.push('2 開始');
    await new Promise((r) => { release = r; });
    order.push('2 做完');
  });
  scope.defer(async () => { await scope.close(); order.push('3 做完'); });
  const done = scope.close();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(order, ['3 做完', '2 開始']);
  release();
  await done;
  assert.deepEqual(order, ['3 做完', '2 開始', '2 做完', '1']);
});

test('清理函式裡拿到的是當下的錯誤清單', { timeout: 1000 }, async () => {
  const scope = make();
  const boom = new Error('清理壞了');
  let seen;
  scope.defer(async () => { seen = await scope.close(); });
  scope.defer(() => { throw boom; });
  await scope.close();
  assert.deepEqual(seen, [boom]);
});

test('清理函式裡先 defer 再 await close()：不卡死', { timeout: 1000 }, async () => {
  const scope = make();
  const order = [];
  scope.defer(async () => {
    scope.defer(() => order.push('晚登記'));
    await scope.close();
    order.push('做完');
  });
  await scope.close();
  assert.deepEqual(order, ['晚登記', '做完']);
});

test('close() 當下就開始第一個清理', () => {
  const scope = make();
  let ran = false;
  scope.defer(() => { ran = true; });
  scope.close();
  assert.equal(ran, true);
});
