// 主程式對外的幾個入口（開選單、除錯用的換層和讀狀態）。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/shell-entries.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as travelModule from '../travel.js';

const OPTS = { timeout: 5000 };

// 假的輸入、介面、控制器；order 記下發生的先後
function world({ buildState, openMenu, controller } = {}) {
  const order = [];
  const logs = { errors: [], warns: [] };
  const input = { owner: 'scene', setOwner(next, reason) { this.owner = next; order.push(`owner:${next}${reason ? `(${reason})` : ''}`); } };
  const toasts = [];
  const ui = {
    toasts,
    toastThrows: false,
    toast(text) { toasts.push(text); if (this.toastThrows) throw new Error('提示壞了'); },
    menuOpen: false,
    openMenu(state) { order.push('ui.openMenu'); if (openMenu) openMenu(state); this.menuOpen = true; },
    closeMenu() { order.push('ui.closeMenu'); this.menuOpen = false; },
  };
  const log = { error: (...a) => logs.errors.push(a.map(String).join(' ')), warn: (...a) => logs.warns.push(a.map(String).join(' ')) };
  const focuses = [];
  const ctl = controller ?? { current: { instance: { focus: () => { focuses.push(1); order.push('focus'); } } }, travel: async () => true };
  const build = buildState ?? (() => { order.push('build'); return { where: '測試' }; });
  const entries = travelModule.createShellEntries({ controller: ctl, input, ui, buildMenuState: build, log });
  return { entries, input, ui, order, logs, focuses };
}

test('開選單：先組好內容，再把操作權交給選單，最後才開', OPTS, () => {
  const w = world();
  w.entries.openMenu();
  assert.deepEqual(w.order, ['build', 'owner:menu', 'ui.openMenu']);
  assert.equal(w.input.owner, 'menu');
});

test('開選單：操作權不在場景手上就不開', OPTS, () => {
  const w = world();
  w.input.owner = 'travel';
  w.entries.openMenu();
  assert.deepEqual(w.order, []);
});

test('開選單：組內容丟錯：記錯誤，操作權還在場景，選單沒開，可以再試', OPTS, () => {
  let fail = true;
  const w = world({ buildState: () => { if (fail) throw new Error('組內容壞了'); return { where: 'x' }; } });
  w.entries.openMenu();
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.menuOpen, false);
  assert.equal(w.logs.errors.length, 1);
  assert.ok(w.logs.errors[0].includes('組內容壞了'));
  fail = false;
  w.entries.openMenu();
  assert.equal(w.input.owner, 'menu');
  assert.equal(w.ui.menuOpen, true);
});

test('開選單：ui.openMenu 丟錯：記錯誤，操作權和焦點還給場景，可以再試', OPTS, () => {
  let fail = true;
  const w = world({ openMenu: () => { if (fail) throw new Error('開選單壞了'); } });
  w.entries.openMenu();
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.menuOpen, false);
  assert.equal(w.logs.errors.length, 1);
  assert.ok(w.logs.errors[0].includes('開選單壞了'));
  assert.equal(w.focuses.length, 1, '焦點還給場景');
  fail = false;
  w.entries.openMenu();
  assert.equal(w.input.owner, 'menu');
});

test('開選單：還焦點給場景時場景的 focus 丟錯，也不能擋住操作權交還', OPTS, () => {
  const controller = { current: { instance: { focus: () => { throw new Error('焦點壞了'); } } }, travel: async () => true };
  const w = world({ controller, openMenu: () => { throw new Error('開選單壞了'); } });
  assert.doesNotThrow(() => w.entries.openMenu());
  assert.equal(w.input.owner, 'scene');
});

test('除錯入口 travel：只轉交樓層和場景兩個參數，多傳的忽略', OPTS, async () => {
  const received = [];
  const w = world({ controller: { current: null, travel: async (...args) => { received.push(args); return true; } } });
  assert.equal(await w.entries.travel(80, 'yard', null), true);
  const hostile = { get fallback() { throw new Error('getter 壞了'); } };
  assert.equal(await w.entries.travel(80, 'yard', hostile), true);
  assert.deepEqual(received, [[80, 'yard'], [80, 'yard']]);
});

test('除錯入口 debug：讀得到場景的狀態；沒有、丟錯都回 null', OPTS, () => {
  const state = { current: { instance: { debug: () => ({ n: 1 }) } }, travel: async () => true };
  assert.deepEqual(world({ controller: state }).entries.debug(), { n: 1 });
  assert.equal(world({ controller: { current: null, travel: async () => true } }).entries.debug(), null);
  assert.equal(world({ controller: { current: { instance: {} }, travel: async () => true } }).entries.debug(), null);
  const w = world({ controller: { current: { instance: { debug: () => { throw new Error('除錯壞了'); } } }, travel: async () => true } });
  assert.equal(w.entries.debug(), null);
  assert.equal(w.logs.warns.length, 1);
});

test('開選單：組內容丟錯：焦點還給場景（滑鼠點選單鈕時焦點已在按鈕上），操作權不動，之後可以再開', OPTS, () => {
  let fail = true;
  const w = world({ buildState: () => { if (fail) throw new Error('組內容壞了'); return { where: 'x' }; } });
  w.entries.openMenu();
  assert.equal(w.focuses.length, 1, '焦點還給場景');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.order.includes('owner:menu'), false, '操作權沒有交給選單');
  assert.equal(w.ui.menuOpen, false);
  assert.equal(w.logs.errors.length, 1);
  fail = false;
  w.entries.openMenu();
  assert.equal(w.input.owner, 'menu');
  assert.equal(w.ui.menuOpen, true);
});

test('開選單：組內容丟錯而且場景的 focus 也丟錯：記警告，不丟錯', OPTS, () => {
  const controller = { current: { instance: { focus: () => { throw new Error('焦點壞了'); } } }, travel: async () => true };
  const w = world({ controller, buildState: () => { throw new Error('組內容壞了'); } });
  assert.doesNotThrow(() => w.entries.openMenu());
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.logs.warns.length, 1);
});

const MENU_FAILED_TEXT = '選單現在開不了，請再試一次';

test('開選單：組內容丟錯：畫面上顯示一次提示', OPTS, () => {
  const w = world({ buildState: () => { throw new Error('組內容壞了'); } });
  w.entries.openMenu();
  assert.deepEqual(w.ui.toasts, [MENU_FAILED_TEXT]);
});

test('開選單：ui.openMenu 丟錯：畫面上顯示同一句提示一次', OPTS, () => {
  const w = world({ openMenu: () => { throw new Error('開選單壞了'); } });
  w.entries.openMenu();
  assert.deepEqual(w.ui.toasts, [MENU_FAILED_TEXT]);
});

test('開選單：成功時不顯示提示', OPTS, () => {
  const w = world();
  w.entries.openMenu();
  assert.deepEqual(w.ui.toasts, []);
});

for (const [label, options] of [['組內容丟錯', { buildState: () => { throw new Error('組內容壞了'); } }], ['ui.openMenu 丟錯', { openMenu: () => { throw new Error('開選單壞了'); } }]]) {
  test(`開選單：${label}，提示函式也丟錯：openMenu 照常返回，操作權在場景`, OPTS, () => {
    const w = world(options);
    w.ui.toastThrows = true;
    assert.doesNotThrow(() => w.entries.openMenu());
    assert.equal(w.input.owner, 'scene');
    assert.equal(w.ui.toasts.length, 1);
  });
}
