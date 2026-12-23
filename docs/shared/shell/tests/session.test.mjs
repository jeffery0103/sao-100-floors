// 本機記住的玩家名稱。儲存區用假的。
// 執行：node --test docs/shared/shell/tests/session.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../services/session.js');
const KEY = 'aincrad-shell.session.v1';

function fakeStorage({ initial, readThrows = false, writeThrows = false } = {}) {
  const data = new Map(initial === undefined ? [] : [[KEY, initial]]);
  const touched = new Set();
  return {
    data,
    touched,
    getItem(key) { touched.add(key); if (readThrows) throw new Error('不能讀'); return data.get(key) ?? null; },
    setItem(key, value) { touched.add(key); if (writeThrows) throw new Error('不能寫'); data.set(key, String(value)); },
    removeItem(key) { touched.add(key); data.delete(key); },
  };
}

const store = async (storage) => (await load()).createSessionStore({ storage });

test('鍵名和內容格式', async () => {
  const { SESSION_KEY } = await load();
  assert.equal(SESSION_KEY, KEY);
  const storage = fakeStorage();
  assert.equal((await store(storage)).remember('ASUNA'), true);
  assert.deepEqual(JSON.parse(storage.data.get(KEY)), { playerId: 'ASUNA' });
});

test('存了再讀拿得到；新建一個再讀也拿得到', async () => {
  const storage = fakeStorage();
  const first = await store(storage);
  first.remember('小明');
  assert.equal(first.load(), '小明');
  assert.equal((await store(storage)).load(), '小明');
});

test('沒存過是 null', async () => {
  assert.equal((await store(fakeStorage())).load(), null);
});

test('資料壞掉或名稱不合格：load() 是 null', async () => {
  const bad = ['{壞掉', 'null', '5', '"KIRITO"', '[1]', '{}',
    JSON.stringify({ playerId: 5 }), JSON.stringify({ playerId: null }), JSON.stringify({ playerId: '' }),
    JSON.stringify({ playerId: '  \t ' }), JSON.stringify({ playerId: 'a'.repeat(65) })];
  for (const initial of bad) assert.equal((await store(fakeStorage({ initial }))).load(), null, initial);
});

test('64 個字以內可以；照字數算，不照編碼長度', async () => {
  for (const name of ['a'.repeat(64), '𠮷'.repeat(64)]) {
    const s = await store(fakeStorage());
    assert.equal(s.remember(name), true);
    assert.equal(s.load(), name);
  }
});

test('remember 不合格的值回傳 false，原本存的不變', async () => {
  const s = await store(fakeStorage());
  s.remember('KIRITO');
  for (const bad of [undefined, null, 5, {}, '', '   ', 'a'.repeat(65)]) {
    assert.equal(s.remember(bad), false, String(bad));
  }
  assert.equal(s.load(), 'KIRITO');
});

test('只碰自己的鍵', async () => {
  const storage = fakeStorage();
  const s = await store(storage);
  s.load();
  s.remember('KIRITO');
  assert.deepEqual([...storage.touched], [KEY]);
});

test('讀取丟錯：load() 是 null，不出錯', async () => {
  const s = await store(fakeStorage({ readThrows: true }));
  assert.equal(s.load(), null);
});

test('寫入丟錯：remember() 回傳 false，不出錯', async () => {
  const s = await store(fakeStorage({ writeThrows: true }));
  assert.equal(s.remember('KIRITO'), false);
  assert.equal(s.load(), null);
});

test('沒有儲存區', async () => {
  const s = await store(null);
  assert.equal(s.load(), null);
  assert.equal(s.remember('KIRITO'), false);
});

test('瀏覽器擋住儲存區（一碰就丟錯）：一樣不出錯', async (t) => {
  const { createSessionStore } = await load();
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved);
    else delete globalThis.localStorage;
  });
  const s = createSessionStore();
  assert.equal(s.load(), null);
  assert.equal(s.remember('KIRITO'), false);
});
