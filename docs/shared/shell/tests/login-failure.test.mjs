// 登入出錯時，錯誤畫面一定點得到：錯誤畫面蓋在登入遮罩上面，這一次登入留下的遮罩不再接收操作。
// 用真的 ui.js、focus-handoff.js、boot-login.js 接在一起，頁面、遮罩和觀察器是假的（真的點擊命中要在瀏覽器裡驗）。
// 執行：node --test docs/shared/shell/tests/login-failure.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShellUi } from '../ui.js';
import { createLoginHandoff } from '../focus-handoff.js';
import { runLoginStep, showLoginFailure, showStartupFailure } from '../boot-login.js';

const OPTS = { timeout: 5000 };
const TOP = 'shell-ui-top';
const LOGIN_Z = 99990; // 共用登入遮罩的層級

// ---- 假頁面 ----
class FakeClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...names) { for (const n of names) this.set.add(n); this.el.className = [...this.set].join(' '); }
  remove(...names) { for (const n of names) this.set.delete(n); this.el.className = [...this.set].join(' '); }
  contains(name) { return this.set.has(name); }
}
class FakeElement {
  constructor(tag, className = '') {
    Object.assign(this, { nodeType: 1, tag, attrs: {}, children: [], listeners: {}, hidden: false, disabled: false, isConnected: true, parent: null });
    this.classList = new FakeClassList(this);
    this.className = '';
    if (className) this.classList.add(...className.split(' '));
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') this.hidden = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  append(...kids) { for (const k of kids) { if (typeof k !== 'string') k.parent = this; this.children.push(k); } }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this.children = [String(v)]; }
  *walk() { for (const c of this.children) if (typeof c !== 'string') { yield c; yield* c.walk(); } }
  querySelector(selector) { return [...this.walk()].find((e) => e.className.split(' ').includes(selector.slice(1))) ?? null; }
  querySelectorAll(selector) { return [...this.walk()].filter((e) => (selector === 'button' ? e.tag === 'button' : false)); }
  contains(n) { return n === this || [...this.walk()].includes(n); }
  closest(selector) {
    for (let n = this; n; n = n.parent) if (selector.startsWith('.') && n.className.split(' ').includes(selector.slice(1))) return n;
    return null;
  }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

class FakeObserver {
  static all = [];
  constructor(callback) { this.callback = callback; this.records = []; this.observing = false; FakeObserver.all.push(this); }
  observe() { this.observing = true; }
  disconnect() { this.observing = false; }
  takeRecords() { const r = this.records; this.records = []; return r; }
}

const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };

function page(t) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag), activeElement: null };
  t.after(() => { globalThis.document = saved; });
  FakeObserver.all = [];
  const body = new FakeElement('body');
  const listeners = [];
  const doc = {
    body,
    addEventListener(type, fn) { listeners.push({ type, fn }); },
    removeEventListener(type, fn) { const i = listeners.findIndex((l) => l.type === type && l.fn === fn); if (i >= 0) listeners.splice(i, 1); },
    querySelectorAll: () => body.children.filter((k) => k.className.split(' ').includes('sao-ls-overlay')),
  };
  const root = new FakeElement('div');
  body.append(root);
  const background = [new FakeElement('div')];
  const ui = createShellUi({ root, menuLib, inertTargets: () => background });
  const handoff = createLoginHandoff({
    doc, Observer: FakeObserver, getOwner: () => 'boot', sceneHasFocus: () => false, focusScene() {},
    setTimer: () => 0, clearTimer() {},
  });
  // 登入模組一開始就把遮罩加到 body，觀察器的紀錄是微任務，同步丟錯時還沒送到
  const loginAddsOverlay = (className = 'sao-ls-overlay') => {
    const el = new FakeElement('div', className);
    body.append(el);
    FakeObserver.all.at(-1).records.push({ addedNodes: [el], removedNodes: [] });
    return el;
  };
  const beforeLogin = (className = 'sao-ls-overlay') => { // 登入開始之前頁面上就有的元素
    const el = new FakeElement('div', className);
    body.append(el);
    return el;
  };
  const failureEnv = () => ({
    ui, log: { error() {} }, noteRejected() {}, openUrl() {}, reload() {},
    where: '80/yard', retryUrl: 'RETRY', legacyUrl: 'LEGACY', towerUrl: 'TOWER',
  });
  const runFailing = (launch) => runLoginStep({
    handoff, launch, session: { playerId: null }, store: { remember() {} },
    onFailure: (err) => showLoginFailure({ ...failureEnv(), err }),
  });
  return { ui, root, body, handoff, loginAddsOverlay, beforeLogin, failureEnv, runFailing, background };
}

// ---- 一、錯誤畫面蓋到登入遮罩上面 ----
test('登入函式同步丟錯（遮罩已加進頁面、紀錄還沒送到）：錯誤畫面在最上層', OPTS, async (t) => {
  const p = page(t);
  const r = await p.runFailing(() => { p.loginAddsOverlay(); throw new Error('取不到畫布'); });
  assert.equal(r.ok, false);
  assert.equal(p.root.classList.contains(TOP), true);
  assert.equal(p.ui.menuOpen, false);
});

test('登入函式非同步丟錯：錯誤畫面在最上層', OPTS, async (t) => {
  const p = page(t);
  const r = await p.runFailing(async () => { p.loginAddsOverlay(); await Promise.resolve(); throw new Error('畫布壞了'); });
  assert.equal(r.ok, false);
  assert.equal(p.root.classList.contains(TOP), true);
});

test('啟動時的最後一道兜底：錯誤畫面也在最上層', OPTS, (t) => {
  const p = page(t);
  showStartupFailure({ ...p.failureEnv(), err: new Error('沒人接的錯') });
  assert.equal(p.root.classList.contains(TOP), true);
});

test('錯誤畫面收掉之後層級恢復（hideSplash、splash、clearError、換成別的錯誤畫面）', OPTS, (t) => {
  for (const [name, leave] of [
    ['hideSplash', (ui) => ui.hideSplash()],
    ['splash', (ui) => ui.splash('前往…')],
    ['clearError', (ui) => ui.clearError()],
    ['別的錯誤畫面', (ui) => ui.error('換層失敗', [['重試', () => {}]])],
  ]) {
    const p = page(t);
    showLoginFailure({ ...p.failureEnv(), err: new Error('x') });
    assert.equal(p.root.classList.contains(TOP), true, `${name}：收掉之前在最上層`);
    leave(p.ui);
    assert.equal(p.root.classList.contains(TOP), false, `${name}：收掉之後恢復`);
  }
});

test('其他錯誤畫面（沒有要求蓋到最上面）維持原本的層級', OPTS, (t) => {
  const p = page(t);
  p.ui.error('第 99 層還沒接入主程式。', [['返回百層觀測塔', () => {}]]);
  assert.equal(p.root.classList.contains(TOP), false);
});

test('登入成功：介面層級沒有被提高，也沒有任何元素被設成 inert', OPTS, async (t) => {
  const p = page(t);
  const r = await runLoginStep({
    handoff: p.handoff, launch: async () => { p.loginAddsOverlay(); return { playerId: 'Player01' }; },
    session: { playerId: null }, store: { remember() {} }, onFailure: () => assert.fail('不該走失敗'),
  });
  assert.equal(r.ok, true);
  assert.equal(p.root.classList.contains(TOP), false);
  assert.ok([...p.body.walk()].every((el) => !el.inert), '登入成功，登入畫面不能是 inert');
});

test('只有兩種啟動失敗的錯誤畫面要求蓋到最上面，頁面入口的其他錯誤畫面沒有這個要求', OPTS, () => {
  const shell = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  const login = readFileSync(new URL('../boot-login.js', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /top:\s*true/);
  assert.equal(login.match(/top:\s*true/g)?.length, 2);
});

test('樣式：蓋到最上面的類別，層級比登入遮罩高、而且是設在主程式自己的 index.html', OPTS, () => {
  const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const rule = /#shell-ui\.shell-ui-top\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const z = Number(/z-index:\s*(\d+)/.exec(rule)?.[1]);
  assert.ok(Number.isFinite(z) && z > LOGIN_Z * 10, `層級要比 ${LOGIN_Z} 高很多，現在是 ${z}`);
  assert.match(css, /#shell-ui\s*\{[^}]*z-index:\s*100\s*;/, '平常的介面層級不變');
});

// ---- 二、這一次登入留下的遮罩不再接收操作 ----
test('登入函式同步丟錯（紀錄還沒送到）：這一次登入加進來的遮罩是 inert', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(() => { overlay = p.loginAddsOverlay(); throw new Error('取不到畫布'); });
  assert.equal(overlay.inert, true);
});

test('登入函式非同步丟錯：遮罩是 inert', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(async () => { overlay = p.loginAddsOverlay(); await Promise.resolve(); throw new Error('畫布壞了'); });
  assert.equal(overlay.inert, true);
});

test('頁面上本來就有的元素（就算類別名稱和登入遮罩一樣）、主程式介面、背景：都沒有被動到', OPTS, async (t) => {
  const p = page(t);
  const before = p.beforeLogin('sao-ls-overlay');
  const other = p.beforeLogin('some-page-banner');
  await p.runFailing(() => { p.loginAddsOverlay(); throw new Error('x'); });
  assert.equal(before.inert, undefined);
  assert.equal(other.inert, undefined);
  assert.equal(p.root.inert, undefined);
  assert.equal(p.root.className.includes('sao-ls-overlay'), false);
});

test('只動交接記下的元素：不刪節點、不改類別（失敗當下遮罩還在頁面上）', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(() => { overlay = p.loginAddsOverlay(); throw new Error('x'); });
  assert.ok(p.body.children.includes(overlay), '節點還在');
  assert.equal(overlay.className, 'sao-ls-overlay', '類別沒被改');
  assert.equal(overlay.isConnected, true);
});

test('遮罩在失敗之前已經自己移除：不碰它', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(async () => {
    overlay = p.loginAddsOverlay();
    overlay.isConnected = false;
    p.body.children.splice(p.body.children.indexOf(overlay), 1);
    throw new Error('x');
  });
  assert.equal(overlay.inert, undefined);
});

test('失敗之後遮罩才被加上 active：錯誤畫面還在最上層、遮罩還是 inert', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(() => { overlay = p.loginAddsOverlay(); throw new Error('取不到畫布'); });
  overlay.classList.add('active'); // 登入模組預約的下一幀
  assert.equal(p.root.classList.contains(TOP), true);
  assert.equal(overlay.inert, true);
});

test('瀏覽器不支援 inert（設了沒效果）時不丟錯，錯誤畫面照樣在最上層', OPTS, async (t) => {
  const p = page(t);
  let overlay;
  await p.runFailing(() => {
    overlay = p.loginAddsOverlay();
    Object.defineProperty(overlay, 'inert', { set() { throw new Error('不支援'); }, get() { return undefined; } });
    throw new Error('x');
  });
  assert.equal(p.root.classList.contains(TOP), true);
});

// ---- 登入出錯畫面的單層網址帶樓層宣告的參數，其他地方的單層網址不帶 ----
test('頁面入口：只有登入出錯畫面的單層網址套用樓層宣告的參數，其他的「開原本的單層網址」維持原樣', OPTS, () => {
  const shell = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.match(shell, /legacyUrl:\s*legacyUrlSkippingLogin\(legacyUrlFor\(want\.floor\),\s*check\.legacySkipLogin\)/);
  assert.equal(shell.match(/legacyUrlSkippingLogin\(/g)?.length, 1, '只有登入出錯畫面用');
  // 選單、換層失敗、樓層還沒接入、描述檔壞掉：都是原本的單層網址
  assert.match(shell, /legacyUrl:\s*current \? legacyUrlFor\(current\.floor\) : null/);
  assert.match(shell, /location\.assign\(legacyUrlFor\(n\)\)/);
  assert.match(shell, /location\.assign\(legacyUrlFor\(want\.floor\)\)/);
  assert.match(shell, /legacyUrlFor, createScope/);
  // 啟動兜底沒有單層網址這顆按鈕
  assert.doesNotMatch(readFileSync(new URL('../boot-login.js', import.meta.url), 'utf8').split('export function showStartupFailure')[1], /單層/);
});
