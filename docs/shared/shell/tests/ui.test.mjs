// 主程式最上層介面：系統選單的開關、☰ 按鈕、錯誤畫面。用假的 document，不開瀏覽器。
// 選單裡面的內容在 menu.test.mjs 測；真的鍵盤操作和版面驗不到。
// 執行：node --test docs/shared/shell/tests/ui.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShellUi } from '../ui.js';

class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, attrs: {}, children: [], listeners: {}, className: '', hidden: false, disabled: false });
    this.classList = { add() {}, remove() {} };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'value') this.value = String(v);
  }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = [...kids]; }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this.children = [String(v)]; }
  *walk() { for (const c of this.children) if (typeof c !== 'string') { yield c; yield* c.walk(); } }
  querySelector(selector) { return [...this.walk()].find((e) => e.className.split(' ').includes(selector.slice(1))) ?? null; }
  querySelectorAll(selector) { return [...this.walk()].filter((e) => (selector === 'button' ? e.tag === 'button' : false)); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target, preventDefault() {} }); }
}

const STATE = { where: '80F 赫利奧斯破雲站', floorLabel: '80', settings: {} };

// 共用選單換成什麼都不畫的假版本
const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };

function setup(t, handlers) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const root = new FakeElement('div');
  const ui = createShellUi({ root, menuLib });
  if (handlers) ui.setHandlers(handlers);
  const all = () => [...root.walk()];
  const open = () => ui.openMenu(STATE);
  const dialog = () => all().find((e) => e.tag === 'dialog');
  const button = (text) => all().find((e) => e.tag === 'button' && e.textContent === text);
  return { ui, all, open, dialog, button };
}

test('系統選單是一個 dialog.shell-menu，舊的自畫選單不在了', (t) => {
  const { all, dialog } = setup(t);
  assert.equal(dialog().className, 'shell-menu');
  assert.equal(all().filter((e) => e.className.split(' ').includes('shell-menu')).length, 1);
});

test('openMenu、closeMenu、menuOpen 照舊的名稱運作', (t) => {
  const { ui, open, dialog } = setup(t);
  assert.equal(ui.menuOpen, false);
  open();
  assert.equal(ui.menuOpen, true);
  assert.equal(dialog().open, true);
  ui.closeMenu();
  assert.equal(ui.menuOpen, false);
  assert.equal(dialog().open, false);
  assert.doesNotThrow(() => ui.closeMenu());
});

test('setHandlers 給的 onResume 會接到選單的關閉鍵', (t) => {
  let resumed = 0;
  const { open, dialog } = setup(t, { onResume: () => { resumed += 1; } });
  open();
  const close = { dataset: { action: 'close' }, closest: () => close };
  dialog().fire('click', close);
  assert.equal(resumed, 1);
});

test('☰ 按鈕：沒開時開選單，開著時返回', (t) => {
  const calls = [];
  const { open, button } = setup(t, { onMenu: (why) => calls.push(`menu ${why}`), onResume: () => calls.push('resume') });
  button('☰').fire('click');
  open();
  button('☰').fire('click');
  assert.deepEqual(calls, ['menu button', 'resume']);
});

// ── 錯誤畫面的鍵盤操作 ──

function trackFocus(t) {
  const focused = [];
  t.mock.method(FakeElement.prototype, 'focus', function focus() { focused.push(this); });
  return focused;
}

test('錯誤畫面出現時，焦點移到第一顆按鈕', (t) => {
  const { ui, button } = setup(t);
  const focused = trackFocus(t);
  ui.error('出錯了', [['重試', () => {}], ['開原本的單層網址', () => {}]]);
  assert.deepEqual(focused, [button('重試')]);
});

test('錯誤畫面沒有按鈕：不移焦點，也不出錯', (t) => {
  const { ui } = setup(t);
  const focused = trackFocus(t);
  assert.doesNotThrow(() => ui.error('出錯了'));
  assert.doesNotThrow(() => ui.error('出錯了', []));
  assert.deepEqual(focused, []);
});

test('只有「返回目前場景」帶著給 Esc 認的記號', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['返回目前場景', () => {}, { back: true }], ['開原本的單層網址', () => {}]]);
  assert.equal(button('返回目前場景').getAttribute('data-back'), '');
  assert.equal(button('開原本的單層網址').getAttribute('data-back'), null);
  // 換層流程要明講哪一顆是返回
  assert.match(readFileSync(new URL('../travel.js', import.meta.url), 'utf8'), /returnToCurrent, \{ back: true \}/);
});

test('返回按鈕由呼叫端用 { back: true } 指定，和按鈕文字無關', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['回去', () => {}, { back: true }], ['返回目前場景', () => {}], ['重試', () => {}, { back: false }]]);
  assert.equal(button('回去').getAttribute('data-back'), '');
  assert.equal(button('返回目前場景').getAttribute('data-back'), null);
  assert.equal(button('重試').getAttribute('data-back'), null);
});

test('文字是「返回目前場景」但沒有帶 back: true：不加記號', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['返回目前場景', () => {}], ['開原本的單層網址', () => {}]]);
  assert.equal(button('返回目前場景').getAttribute('data-back'), null);
});

test('backMenu：子頁回 true，設定頁和沒開時回 false', (t) => {
  const { ui, open, dialog } = setup(t);
  assert.equal(ui.backMenu(), false);
  open();
  assert.equal(ui.backMenu(), false);
  const help = { dataset: { action: 'help' }, closest: () => help };
  dialog().fire('click', help);
  assert.equal(ui.backMenu(), true);
  assert.equal(ui.menuOpen, true);
  assert.equal(ui.backMenu(), false);
});

// ── 選單開關的通知（草案）──

function setupWithLog(t) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const warnings = [];
  const log = { info() {}, warn: (...args) => warnings.push(args.join(' ')), error() {} };
  const ui = createShellUi({ root: new FakeElement('div'), menuLib, log });
  return { ui, warnings };
}

test('onMenuChange：開、關各通知一次，open 的值對', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  open();
  assert.deepEqual(seen, [true]);
  ui.closeMenu();
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：連續開兩次只通知一次，關兩次也只通知一次', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  open();
  open();
  assert.deepEqual(seen, [true]);
  ui.closeMenu();
  ui.closeMenu();
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：選單開著時進子頁、回上一頁，不通知', (t) => {
  const { ui, open, dialog } = setup(t);
  const seen = [];
  open();
  ui.onMenuChange((e) => seen.push(e.open));
  const help = { dataset: { action: 'help' }, closest: () => help };
  dialog().fire('click', help);
  assert.equal(ui.backMenu(), true);
  assert.deepEqual(seen, []);
});

test('onMenuChange：訂閱當下不會馬上呼叫', (t) => {
  const { ui, open } = setup(t);
  open();
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  assert.deepEqual(seen, []);
});

test('onMenuChange：回傳的解除函式用過之後不再收到，重複呼叫不出錯', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  const off = ui.onMenuChange((e) => seen.push(e.open));
  open();
  off();
  assert.doesNotThrow(() => off());
  ui.closeMenu();
  assert.deepEqual(seen, [true]);
});

test('onMenuChange：訂閱者丟錯時記警告，選單照常開關，別的訂閱者照樣收到', (t) => {
  const { ui, warnings } = setupWithLog(t);
  const seen = [];
  ui.onMenuChange(() => { throw new Error('壞掉的訂閱者'); });
  ui.onMenuChange((e) => seen.push(e.open));
  assert.doesNotThrow(() => ui.openMenu(STATE));
  assert.equal(ui.menuOpen, true);
  assert.deepEqual(seen, [true]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /壞掉的訂閱者|選單/);
  ui.closeMenu();
  assert.equal(ui.menuOpen, false);
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：通知進行中有人解除，不影響這一輪，也不會重複通知', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  const offB = ui.onMenuChange(() => seen.push('B'));
  ui.onMenuChange(() => { offB(); seen.push('A'); });
  open();
  assert.ok(seen.includes('A'));
  seen.length = 0;
  ui.closeMenu();
  assert.deepEqual(seen, ['A']);
});

test('onMenuChange：不是函式的參數不報錯，回傳可以呼叫的解除函式', (t) => {
  const { ui, open } = setup(t);
  let off;
  assert.doesNotThrow(() => { off = ui.onMenuChange(null); });
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); open(); });
});

// ── 錯誤畫面鎖住背景、焦點留在按鈕之間 ──

function lockSetup(t, { targets } = {}) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag), activeElement: null };
  t.mock.method(FakeElement.prototype, 'focus', function focus() { globalThis.document.activeElement = this; });
  t.after(() => { globalThis.document = saved; });
  const root = new FakeElement('div');
  const background = [new FakeElement('div'), new FakeElement('iframe')];
  const calls = { targets: 0 };
  const ui = createShellUi({ root, menuLib, inertTargets: targets ?? (() => { calls.targets += 1; return background; }) });
  const menuBtn = [...root.walk()].find((e) => e.tag === 'button' && e.textContent === '☰');
  const splash = [...root.walk()].find((e) => e.className === 'shell-splash');
  const button = (text) => [...root.walk()].find((e) => e.tag === 'button' && e.textContent === text);
  const press = (shiftKey) => {
    const event = { code: 'Tab', key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } };
    for (const fn of splash.listeners.keydown ?? []) fn(event);
    return event;
  };
  return { ui, background, menuBtn, splash, button, press, calls };
}

test('錯誤畫面出現：傳進來的背景和 ☰ 按鈕都鎖住（inert）', (t) => {
  const s = lockSetup(t);
  assert.ok(s.background.every((el) => !el.inert) && !s.menuBtn.inert);
  s.ui.error('出錯了', [['重試', () => {}]]);
  assert.ok(s.background.every((el) => el.inert === true));
  assert.equal(s.menuBtn.inert, true);
});

for (const [name, leave] of [
  ['hideSplash', (ui) => ui.hideSplash()],
  ['splash', (ui) => ui.splash('前往…')],
  ['clearError', (ui) => ui.clearError()],
]) {
  test(`離開錯誤畫面：${name} 之後全部解鎖`, (t) => {
    const s = lockSetup(t);
    s.ui.error('出錯了', [['重試', () => {}]]);
    leave(s.ui);
    assert.ok(s.background.every((el) => el.inert === false));
    assert.equal(s.menuBtn.inert, false);
  });
}

test('錯誤畫面連續出現兩次再離開：一樣全部解鎖', (t) => {
  const s = lockSetup(t);
  s.ui.error('第一個', [['重試', () => {}]]);
  s.ui.error('第二個', [['重試', () => {}]]);
  s.ui.hideSplash();
  assert.ok(s.background.every((el) => el.inert === false) && s.menuBtn.inert === false);
});

test('背景在錯誤畫面出現時才查（之後換了新的元素也鎖得到），查不到或出錯不影響錯誤畫面', (t) => {
  const warns = [];
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  for (const targets of [undefined, () => { throw new Error('壞了'); }, () => [null, undefined]]) {
    const root = new FakeElement('div');
    const ui = createShellUi({ root, menuLib, log: { warn: (...a) => warns.push(a) }, ...(targets ? { inertTargets: targets } : {}) });
    assert.doesNotThrow(() => ui.error('出錯了', [['重試', () => {}]]));
    const menuBtn = [...root.walk()].find((e) => e.tag === 'button' && e.textContent === '☰');
    assert.equal(menuBtn.inert, true, '☰ 按鈕自己的鎖不依賴傳進來的東西');
  }
});

test('焦點在錯誤畫面的按鈕之間繞圈：最後一顆按 Tab 回第一顆，第一顆按 Shift+Tab 到最後一顆', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['一', () => {}], ['二', () => {}], ['三', () => {}]]);
  globalThis.document.activeElement = s.button('三');
  let e = s.press(false);
  assert.equal(e.prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('一'));
  e = s.press(true);
  assert.equal(e.prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('三'));
});

test('在中間的按鈕按 Tab：交給瀏覽器，不攔', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['一', () => {}], ['二', () => {}], ['三', () => {}]]);
  globalThis.document.activeElement = s.button('二');
  assert.equal(s.press(false).prevented, false);
  assert.equal(s.press(true).prevented, false);
});

test('只有一顆按鈕：Tab 和 Shift+Tab 都留在那一顆', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['唯一', () => {}]]);
  globalThis.document.activeElement = s.button('唯一');
  assert.equal(s.press(false).prevented, true);
  assert.equal(s.press(true).prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('唯一'));
});

test('沒有按鈕的畫面（載入中、錯誤畫面沒有按鈕）：Tab 不攔', (t) => {
  const s = lockSetup(t);
  s.ui.splash('前往…');
  assert.equal(s.press(false).prevented, false);
  s.ui.error('沒有按鈕');
  assert.equal(s.press(false).prevented, false);
});

test('ui.saveChanged：轉給選單；選單沒開時不出錯、什麼都不做', (t) => {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const modes = [];
  const lib = { createMenu: () => ({ render() {}, mode: (text) => modes.push(text) }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };
  const ui = createShellUi({ root: new FakeElement('div'), menuLib: lib });
  let persistent = true;
  ui.setHandlers({ isPersistent: () => persistent });
  assert.equal(typeof ui.saveChanged, 'function');
  assert.doesNotThrow(() => ui.saveChanged());
  assert.deepEqual(modes, []);
  ui.openMenu({ ...STATE, persistent: true, saveNote: '試驗用' });
  persistent = false;
  ui.saveChanged();
  assert.equal(modes.at(-1), '進度只存在這個分頁，重新整理或關掉就沒了');
});

test('錯誤畫面預設藏起轉圈；帶 busy 時轉圈留著（前一張藏著的也放出來），之後不帶的又藏起來', (t) => {
  const { ui, all } = setup(t);
  const ring = () => all().find((e) => e.className === 'ring');
  ui.error('出錯了', [['重試', () => {}]]);
  assert.equal(ring().hidden, true, '不帶選項：藏起來');
  ui.error('還在等', [['重試', () => {}]], { busy: true });
  assert.equal(ring().hidden, false, '帶 busy：轉圈在（不能只是不去藏）');
  ui.error('又出錯了', [['重試', () => {}]]);
  assert.equal(ring().hidden, true, '再不帶：藏起來');
  ui.error('還在等', [['重試', () => {}]], { busy: false });
  assert.equal(ring().hidden, true, 'busy 是假的：藏起來');
});

test('錯誤畫面的 busy 選項和 top 選項各自獨立', (t) => {
  const { ui, all } = setup(t);
  const ring = () => all().find((e) => e.className === 'ring');
  ui.error('還在等', [], { busy: true, top: true });
  assert.equal(ring().hidden, false);
  ui.error('出錯了', [], { top: true });
  assert.equal(ring().hidden, true);
});
