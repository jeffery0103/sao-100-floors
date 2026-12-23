// 主程式偏好：值的檢查、儲存區的各種壞法、訂閱通知。儲存區用假的。

import test from 'node:test';
import assert from 'node:assert/strict';
import * as settingsModule from '../services/settings.js';

const { createSettings, PREFS_KEY } = settingsModule;
// 鍵和預設值照規格寫死，不從被測的模組拿
const INITIAL = {
  escMode: 'rfc0004', quality: 'auto', observeMode: false, skipIntro: false, reduceMotion: false, minimap: true,
  audioMuted: false, audioEffects: 1, audioAmbient: 1,
};

// initial：預先放在儲存區的字串。readThrows、writeThrows：模擬儲存區不能用。
function fakeStorage({ initial, readThrows = false, writeThrows = false } = {}) {
  const data = new Map(initial === undefined ? [] : [[PREFS_KEY, initial]]);
  return {
    writes: 0,
    getItem(key) { if (readThrows) throw new Error('不能讀'); return data.get(key) ?? null; },
    setItem(key, value) { if (writeThrows) throw new Error('不能寫'); this.writes += 1; data.set(key, String(value)); },
    saved: () => (data.has(PREFS_KEY) ? JSON.parse(data.get(PREFS_KEY)) : null),
  };
}

function watch(settings) {
  const seen = [];
  settings.onChange((key, value) => seen.push([key, value]));
  return seen;
}

test('預設值', () => {
  const s = createSettings({ storage: fakeStorage() });
  for (const [key, value] of Object.entries(INITIAL)) assert.equal(s.get(key), value, key);
});

test('合格的值：存進原本的鍵名，重開讀得回來', () => {
  assert.equal(PREFS_KEY, 'aincrad-shell.prefs.v1');
  const storage = fakeStorage();
  const s = createSettings({ storage });
  assert.equal(s.set('escMode', 'menu-once'), true);
  assert.equal(s.set('audioMuted', true), true);
  assert.equal(s.set('audioEffects', 0.25), true);
  assert.deepEqual(storage.saved(), { ...INITIAL, escMode: 'menu-once', audioMuted: true, audioEffects: 0.25 });
  assert.equal(s.persistent, true);
  const again = createSettings({ storage });
  assert.equal(again.get('escMode'), 'menu-once');
  assert.equal(again.get('audioMuted'), true);
  assert.equal(again.get('audioEffects'), 0.25);
});

for (const [key, bad] of [
  ['escMode', ['other', '', null, undefined, 1]],
  ['audioMuted', [0, 1, 'true', null, undefined, {}]],
  ['audioEffects', [NaN, Infinity, -Infinity, '0.5', null, undefined, true]],
  ['audioAmbient', [NaN, Infinity, -Infinity, '0.5', null, undefined, true]],
  ['quality', ['high', '', 'Auto', null, undefined, 1, true]],
  ...['observeMode', 'skipIntro', 'reduceMotion', 'minimap'].map((key) => [key, [0, 1, 'true', 'false', '', null, undefined, {}]]),
]) {
  test(`${key} 不合格：回傳 false，不改、不存、不通知`, () => {
    const storage = fakeStorage();
    const s = createSettings({ storage });
    const seen = watch(s);
    const before = s.get(key);
    for (const value of bad) assert.equal(s.set(key, value), false, `${String(value)} 應該被拒絕`);
    assert.equal(s.get(key), before);
    assert.equal(storage.writes, 0);
    assert.deepEqual(seen, []);
  });
}

test('沒有的鍵回傳 false，包含物件原型上的名稱', () => {
  const storage = fakeStorage();
  const s = createSettings({ storage });
  for (const key of ['nope', 'toString', 'constructor', '__proto__']) assert.equal(s.set(key, true), false, key);
  assert.equal(storage.writes, 0);
});

for (const key of ['audioEffects', 'audioAmbient']) {
  test(`${key} 超出範圍：夾到 0 到 1，通知和儲存都是夾過的值`, () => {
    const storage = fakeStorage();
    const s = createSettings({ storage });
    const seen = watch(s);
    assert.equal(s.set(key, -3), true);
    assert.equal(s.get(key), 0);
    assert.equal(s.set(key, 7), true);
    assert.equal(s.get(key), 1);
    assert.deepEqual(seen, [[key, 0], [key, 1]]);
    assert.equal(storage.saved()[key], 1);
  });
}

test('讀取時：不合格的鍵用預設值，其他鍵照常讀', () => {
  const initial = JSON.stringify({ escMode: 'menu-once', audioMuted: 'yes', audioEffects: 0.5, extra: 1 });
  const s = createSettings({ storage: fakeStorage({ initial }) });
  assert.equal(s.get('escMode'), 'menu-once');
  assert.equal(s.get('audioMuted'), false);
  assert.equal(s.get('audioEffects'), 0.5);
  assert.equal(s.get('extra'), undefined);
});

test('讀取時：音量超出範圍一樣夾住，不是數字用預設值', () => {
  const load = (audioEffects) =>
    createSettings({ storage: fakeStorage({ initial: JSON.stringify({ audioEffects }) }) }).get('audioEffects');
  assert.equal(load(5), 1);
  assert.equal(load(-1), 0);
  assert.equal(load('0.3'), 1);
  assert.equal(load(null), 1);
});

test('整份資料壞掉：全部用預設值，之後仍可設定', () => {
  for (const initial of ['{壞掉', '5', 'null', '"menu-once"', '[1,2]']) {
    const s = createSettings({ storage: fakeStorage({ initial }) });
    assert.equal(s.get('escMode'), 'rfc0004', initial);
    assert.equal(s.get('audioMuted'), false, initial);
    assert.equal(s.get('audioEffects'), 1, initial);
    assert.equal(s.get('audioAmbient'), 1, initial);
    assert.equal(s.set('audioMuted', true), true, initial);
    assert.equal(s.get('audioMuted'), true, initial);
  }
});

test('值沒有變：回傳 true，不通知', () => {
  const storage = fakeStorage();
  const s = createSettings({ storage });
  const seen = watch(s);
  assert.equal(s.set('escMode', 'rfc0004'), true);
  assert.equal(s.set('audioMuted', false), true);
  assert.equal(s.set('audioEffects', 9), true); // 夾住後和目前一樣
  assert.deepEqual(seen, []);
});

test('一個訂閱者丟錯：其他人照樣收到，set 不丟錯也回傳 true', (t) => {
  t.mock.method(console, 'warn', () => {});
  const s = createSettings({ storage: fakeStorage() });
  const got = [];
  s.onChange(() => got.push('前'));
  s.onChange(() => { throw new Error('訂閱者壞了'); });
  s.onChange(() => got.push('後'));
  assert.equal(s.set('audioMuted', true), true);
  assert.deepEqual(got, ['前', '後']);
  assert.equal(s.get('audioMuted'), true);
});

test('onChange 收到 (key, value)，解除後不再收到', () => {
  const s = createSettings({ storage: fakeStorage() });
  const seen = [];
  const off = s.onChange((...args) => seen.push(args));
  s.set('audioEffects', 0.5);
  off();
  s.set('audioEffects', 0.2);
  assert.deepEqual(seen, [['audioEffects', 0.5]]);
});

test('儲存區讀取時丟錯：留在記憶體', () => {
  const s = createSettings({ storage: fakeStorage({ readThrows: true }) });
  assert.equal(s.persistent, false);
  assert.equal(s.set('audioMuted', true), true);
  assert.equal(s.get('audioMuted'), true);
});

test('儲存區寫入時丟錯：值照改、照通知，persistent 變 false', () => {
  const s = createSettings({ storage: fakeStorage({ writeThrows: true }) });
  const seen = watch(s);
  assert.equal(s.set('audioEffects', 0.5), true);
  assert.equal(s.get('audioEffects'), 0.5);
  assert.equal(s.persistent, false);
  assert.deepEqual(seen, [['audioEffects', 0.5]]);
});

test('沒有儲存區：留在記憶體', () => {
  const s = createSettings({ storage: null });
  assert.equal(s.persistent, false);
  assert.equal(s.set('escMode', 'menu-once'), true);
  assert.equal(s.get('escMode'), 'menu-once');
});

test('瀏覽器擋住儲存區（一碰就丟錯）：一樣留在記憶體', (t) => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved);
    else delete globalThis.localStorage;
  });
  const s = createSettings();
  assert.equal(s.persistent, false);
  assert.equal(s.set('audioMuted', true), true);
});

test('資料壞掉：之後的 set 寫得回去，重開讀得到', () => {
  const storage = fakeStorage({ initial: '{壞掉' });
  const s = createSettings({ storage });
  assert.equal(s.persistent, true);
  assert.equal(s.set('audioMuted', true), true);
  assert.deepEqual(storage.saved(), { ...INITIAL, audioMuted: true });
  assert.equal(createSettings({ storage }).get('audioMuted'), true);
});

test('通知途中又 set：每個訂閱者照改變的順序收到，最後一次是最新值', () => {
  const s = createSettings({ storage: fakeStorage() });
  const first = [];
  const later = [];
  s.onChange((key, value) => {
    first.push([key, value]);
    if (value === 0.5) {
      assert.equal(s.set('audioEffects', 0.2), true);
      assert.equal(s.set('audioMuted', true), true);
      assert.equal(s.get('audioEffects'), 0.2); // 值當下就改好了
    }
  });
  s.onChange((key, value) => later.push([key, value]));
  s.set('audioEffects', 0.5);
  const order = [['audioEffects', 0.5], ['audioEffects', 0.2], ['audioMuted', true]];
  assert.deepEqual(first, order);
  assert.deepEqual(later, order);
  s.set('audioEffects', 0.8); // 上一輪結束後照常通知
  assert.deepEqual(later.at(-1), ['audioEffects', 0.8]);
});

// ---- 連鎖通知的上限 ----
// 訂閱者自己最多回寫 STOP 次：沒有上限的實作會通知超過 100 筆後停在這裡，測試不會卡住
const STOP = 1000;
function pingPong(settings) {
  const seen = [];
  settings.onChange((key, value) => {
    seen.push([key, value]);
    if (seen.length >= STOP) return;
    if (key === 'audioMuted') settings.set('audioEffects', settings.get('audioEffects') === 1 ? 0.5 : 1);
    else settings.set('audioMuted', !settings.get('audioMuted'));
  });
  return seen;
}

test('兩邊互相改值：通知到 100 筆就停，console.error 記一次', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const s = createSettings({ storage: fakeStorage() });
  const seen = pingPong(s);
  const later = [];
  s.onChange((key, value) => later.push([key, value]));
  assert.equal(s.set('audioMuted', true), true);
  assert.equal(seen.length, 100);
  assert.deepEqual(later, seen, '每個訂閱者收到一樣的 100 筆');
  assert.equal(error.mock.callCount(), 1);
});

test('超過上限後值不還原，下一次 set 照常通知', (t) => {
  t.mock.method(console, 'error', () => {});
  const storage = fakeStorage();
  const s = createSettings({ storage });
  const seen = [];
  let loop = true;
  s.onChange((key, value) => {
    seen.push(value);
    if (loop && seen.length < STOP) s.set('audioEffects', value === 0.2 ? 0.8 : 0.2);
  });
  s.set('audioEffects', 0.2);
  assert.equal(seen.length, 100);
  assert.equal(s.get('audioEffects'), 0.2); // 第 100 筆通知時又改成的值
  assert.equal(storage.saved().audioEffects, 0.2);
  loop = false;
  s.set('audioEffects', 0.5);
  assert.equal(seen.length, 101);
  assert.equal(seen.at(-1), 0.5);
});

test('剛好 100 筆的連鎖不受影響，不記錯誤', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const s = createSettings({ storage: fakeStorage() });
  const seen = [];
  s.onChange((key, value) => {
    seen.push(value);
    if (seen.length < 100) s.set('audioMuted', !value);
  });
  s.set('audioMuted', true);
  assert.equal(seen.length, 100);
  assert.equal(error.mock.callCount(), 0);
});

test('上限是算同一次 set 的連鎖，不是累計', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const s = createSettings({ storage: fakeStorage() });
  const seen = watch(s);
  for (let i = 0; i < 250; i++) s.set('audioMuted', i % 2 === 0);
  assert.equal(seen.length, 250);
  assert.equal(error.mock.callCount(), 0);
});

// ---- 共用選單用的鍵 ----
for (const [key, value] of [
  ['quality', 'detail'], ['quality', 'smooth'],
  ['observeMode', true], ['skipIntro', true], ['reduceMotion', true], ['minimap', false],
  ['audioEffects', 0.4], ['audioAmbient', 0],
]) {
  test(`${key} = ${value}：寫得進去、通知一次、重開讀得回來`, () => {
    const storage = fakeStorage();
    const s = createSettings({ storage });
    const seen = watch(s);
    assert.equal(s.set(key, value), true);
    assert.equal(s.get(key), value);
    assert.deepEqual(seen, [[key, value]]);
    assert.equal(createSettings({ storage }).get(key), value);
  });
}

test('讀取時：新鍵存了不合格的值就用預設值', () => {
  const initial = JSON.stringify({ quality: 'high', observeMode: 1, skipIntro: 'true', reduceMotion: null, minimap: 0, audioAmbient: '0' });
  const s = createSettings({ storage: fakeStorage({ initial }) });
  for (const [key, value] of Object.entries(INITIAL)) assert.equal(s.get(key), value, key);
});

// ---- 舊的 audioVolume ----
const loadLegacy = (data) => {
  const storage = fakeStorage({ initial: JSON.stringify(data) });
  return { storage, s: createSettings({ storage }) };
};
const volumes = (s) => [s.get('audioEffects'), s.get('audioAmbient')];

test('舊資料只有 audioVolume：兩個新鍵都用它，讀取當下不寫回', () => {
  const { storage, s } = loadLegacy({ audioVolume: 0.3 });
  assert.deepEqual(volumes(s), [0.3, 0.3]);
  assert.equal(storage.writes, 0);
  assert.deepEqual(volumes(loadLegacy({ audioVolume: 5 }).s), [1, 1]);
});

test('舊鍵加上其中一個新鍵：有的以新鍵為準，沒有的用舊值', () => {
  assert.deepEqual(volumes(loadLegacy({ audioVolume: 0.3, audioEffects: 0.8 }).s), [0.8, 0.3]);
  assert.deepEqual(volumes(loadLegacy({ audioVolume: 0.3, audioAmbient: 0 }).s), [0.3, 0]);
  // 新鍵不合格等於沒有
  assert.deepEqual(volumes(loadLegacy({ audioVolume: 0.3, audioEffects: 'x' }).s), [0.3, 0.3]);
});

test('舊值不合格：當作沒有', () => {
  for (const audioVolume of ['0.3', null, true, {}]) {
    assert.deepEqual(volumes(loadLegacy({ audioVolume }).s), [1, 1], JSON.stringify(audioVolume));
  }
});

test('轉換後第一次寫入：資料裡沒有 audioVolume，轉來的值留著', () => {
  const { storage, s } = loadLegacy({ audioVolume: 0.3, audioMuted: true });
  assert.equal(s.set('minimap', false), true);
  assert.deepEqual(storage.saved(), { ...INITIAL, audioMuted: true, minimap: false, audioEffects: 0.3, audioAmbient: 0.3 });
});

test('audioVolume 已經拿掉：get 是 undefined，set 回傳 false、不通知', () => {
  const { storage, s } = loadLegacy({ audioVolume: 0.3 });
  const seen = watch(s);
  assert.equal(s.get('audioVolume'), undefined);
  assert.equal(s.set('audioVolume', 0.5), false);
  assert.deepEqual(seen, []);
  assert.equal(storage.writes, 0);
});

test('DEFAULTS 匯出所有鍵和預設值，而且改不動', () => {
  const { DEFAULTS } = settingsModule;
  assert.deepEqual(DEFAULTS, INITIAL);
  assert.equal(Object.isFrozen(DEFAULTS), true);
  assert.throws(() => { DEFAULTS.minimap = false; }, TypeError);
  const s = createSettings({ storage: fakeStorage() });
  s.set('minimap', false);
  assert.equal(DEFAULTS.minimap, true);
});

// ── 只回傳設定表裡自己有的鍵 ──

test('get：不是設定鍵的名稱一律是 undefined，不會拿到原型上的東西', () => {
  const s = createSettings({ storage: fakeStorage() });
  for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', 'audioVolume', 'nope', '', undefined, null, 0]) {
    assert.equal(s.get(key), undefined, String(key));
  }
});

test('set：原型上的名稱和已經移除的鍵被拒絕，不通知，也不寫入', () => {
  const storage = fakeStorage();
  const s = createSettings({ storage });
  const seen = watch(s);
  for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'audioVolume']) {
    assert.equal(s.set(key, 1), false, key);
    assert.equal(s.set(key, 'auto'), false, key);
  }
  assert.deepEqual(seen, []);
  assert.equal(storage.writes, 0);
  assert.equal(Object.getPrototypeOf({}).quality, undefined, '沒有污染到 Object.prototype');
});

test('存設定的物件不繼承 Object.prototype（改了原型也讀不到）', () => {
  const s = createSettings({ storage: fakeStorage() });
  Object.prototype.shellProbe = '被污染了';
  try {
    assert.equal(s.get('shellProbe'), undefined);
  } finally {
    delete Object.prototype.shellProbe;
  }
});

// ── 通知時複製一份名單 ──

test('通知中取消自己再重新訂閱：同一次變更只收到一次', () => {
  const s = createSettings({ storage: fakeStorage() });
  const got = [];
  let off;
  const handler = (key, value) => {
    got.push([key, value]);
    if (got.length === 1) { off(); off = s.onChange(handler); }
  };
  off = s.onChange(handler);
  s.set('quality', 'smooth');
  assert.deepEqual(got, [['quality', 'smooth']]);
  s.set('quality', 'detail');
  assert.deepEqual(got, [['quality', 'smooth'], ['quality', 'detail']], '下一次變更照常收到');
});

test('通知中才新訂閱的人，這一次不會收到，下一次才會', () => {
  const s = createSettings({ storage: fakeStorage() });
  const late = [];
  let added = false;
  s.onChange(() => {
    if (added) return;
    added = true;
    s.onChange((key, value) => late.push([key, value]));
  });
  s.set('quality', 'smooth');
  assert.deepEqual(late, []);
  s.set('quality', 'detail');
  assert.deepEqual(late, [['quality', 'detail']]);
});

test('通知中訂閱者增減不會讓其他訂閱者漏收或多收', () => {
  const s = createSettings({ storage: fakeStorage() });
  const a = [];
  const b = [];
  const c = [];
  s.onChange((k, v) => a.push(v));
  const offB = s.onChange((k, v) => { b.push(v); });
  s.onChange((k, v) => { c.push(v); offB(); });
  s.set('quality', 'smooth');
  assert.deepEqual([a, b, c], [['smooth'], ['smooth'], ['smooth']]);
  s.set('quality', 'detail');
  assert.deepEqual([a, b, c], [['smooth', 'detail'], ['smooth'], ['smooth', 'detail']]);
});
