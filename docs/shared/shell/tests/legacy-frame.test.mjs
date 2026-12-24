// 嵌入舊頁模組：就緒狀態、載入失敗、取消和卸載。
// 框架、文件和時鐘全部用假的，不開瀏覽器，也不真的等。

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createScope } from '../scope.js';
import { createLegacyFrameModule } from '../adapters/legacy-frame.js';

const quiet = { info() {}, warn() {}, error() {} };
const LIMIT = { timeout: 2000 };

function fakeMedia(tag, { throws = false } = {}) {
  return { tag, paused: 0, pause() { this.paused += 1; if (throws) throw new Error('暫停失敗'); } };
}

function fakeDocument(media = []) {
  return {
    unlocked: 0,
    exitPointerLock() { this.unlocked += 1; },
    querySelectorAll: (selector) => selector.split(',').flatMap((tag) => media.filter((m) => m.tag === tag.trim())),
  };
}

// posted：postMessage 收到的每一筆 [訊息, 目標來源]；postFails：讓 postMessage 丟錯
function fakeWindow({ media = [] } = {}) {
  const win = {
    document: fakeDocument(media),
    posted: [],
    postFails: false,
    postMessage(message, origin) {
      if (this.postFails) throw new Error('頁框不在了');
      this.posted.push([message, origin]);
    },
  };
  return win;
}

// autoLoad：掛上框架後自動送 load。readable：子頁視窗讀不讀得到（之後可以改 s.state.readable）。
// inertSupport：假框架有沒有 inert 屬性（沒有就走 tabindex 的退路）。tabindex：假框架原本的 tabindex 屬性。
// menu：主程式的介面有沒有 onMenuChange 和 menuOpen（s.menuChange(open) 模擬選單開關）。
// origin：主程式頁面的來源；給 false 就沒有 location.origin（要從網址推）。
// owner：輸入服務現在的操作權（'travel'、'menu'、'scene'…）；不給就沒有這個資訊（舊的或簡化的輸入服務）。
//   s.input.setOwner(next) 照真的輸入服務的規則：在「場景」和「不是場景」之間切換時才通知 onActiveChange。
function setup(t, {
  win = fakeWindow(), readable = true, autoLoad = true, search = '', inertSupport = true, tabindex = null,
  menu = false, origin = 'http://localhost', owner,
} = {}) {
  const state = { readable };
  const blocked = { get document() { throw new Error('跨來源'); } };
  const attrs = new Map(tabindex === null ? [] : [['tabindex', tabindex]]);
  const doc = { activeElement: null };
  const listeners = new Map();
  const frame = {
    removed: false,
    src: '',
    addEventListener(type, fn, options) { listeners.set(fn, { type, once: !!options?.once }); },
    removeEventListener(type, fn) { listeners.delete(fn); },
    fire(type) {
      for (const [fn, l] of [...listeners]) {
        if (l.type !== type) continue;
        if (l.once) listeners.delete(fn);
        fn();
      }
    },
    // 讀不到的時候也是同一個視窗物件（真的瀏覽器的跨來源視窗也是這樣）
    get contentWindow() {
      return state.noWindow ? null : (state.readable ? win : blocked);
    },
    get contentDocument() { return state.readable ? win.document : null; },
    focus() {},
    blurred: 0,
    blur() { this.blurred += 1; if (doc.activeElement === this) doc.activeElement = null; },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    hasAttribute(name) { return attrs.has(name); },
    removeAttribute(name) { attrs.delete(name); },
    remove() { this.removed = true; },
  };
  if (inertSupport) frame.inert = false;
  const clock = {
    t: 0,
    sleeps: 0,
    onSleep: null,
    now() { return this.t; },
    async sleep(ms) { this.t += ms; this.sleeps += 1; this.onSleep?.(this.sleeps); },
  };
  // records：每一次接上的紀錄（接上時的文件、解除了幾次）。重複解除會丟錯，用來確認主程式不會重複呼叫
  const input = { attached: [], released: 0, records: [], failNext: false };
  input.attachDocument = (w, opts = {}) => {
    if (input.failNext) { input.failNext = false; throw new Error('接上失敗'); }
    input.attached.push(w);
    const rec = { doc: w.document, released: 0, calls: 0, onActiveChange: opts.onActiveChange, opts };
    input.records.push(rec);
    return () => {
      rec.calls += 1; // 主程式會吞掉解除時的錯，所以另外數呼叫次數
      if (rec.released) throw new Error('重複解除');
      rec.released += 1;
      input.released += 1;
    };
  };
  input.live = () => input.records.filter((r) => !r.released).length;
  if (owner !== undefined) {
    input.owner = owner;
    input.setOwner = (next) => {
      const was = input.owner === 'scene';
      input.owner = next;
      if (was !== (next === 'scene')) {
        for (const rec of input.records) if (!rec.released) rec.onActiveChange?.(next === 'scene');
      }
    };
  }
  const splashes = [];
  const ui = { splash: (text) => splashes.push(text) };
  // subs：目前的訂閱者；offCalls：取消訂閱被呼叫幾次
  const menuState = { subs: new Set(), subscribed: 0, offCalls: 0 };
  if (menu) {
    ui.menuOpen = false;
    ui.onMenuChange = (fn) => {
      menuState.subs.add(fn);
      menuState.subscribed += 1;
      return () => { menuState.offCalls += 1; menuState.subs.delete(fn); };
    };
  }
  const menuChange = (open) => { ui.menuOpen = open; for (const fn of [...menuState.subs]) fn({ open }); };
  const services = { input, ui };
  const abort = new AbortController();
  const scope = createScope('test', quiet);
  const warnings = [];
  const log = { info() {}, warn: (...a) => warnings.push(a.map(String).join(' ')), error() {} };
  const context = { signal: abort.signal, scope, log };
  const host = {
    appendChild(el) { if (autoLoad) queueMicrotask(() => el.fire('load')); },
  };

  // 父頁的視窗：記下聽了什麼，blur 這類事件由測試自己送
  const pageWindow = {
    listeners: new Map(),
    addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); },
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); },
    fire(type, event = { type }) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn(event); },
    count() { return [...this.listeners.values()].reduce((n, set) => n + set.size, 0); },
  };
  const saved = { document: globalThis.document, location: globalThis.location, window: globalThis.window };
  globalThis.window = pageWindow;
  doc.createElement = () => frame;
  globalThis.document = doc;
  globalThis.location = { href: 'http://localhost/shell/index.html', search };
  if (origin !== false) globalThis.location.origin = origin;
  t.after(() => {
    abort.abort(); // 測試失敗時讓還在等的迴圈停下來
    globalThis.document = saved.document;
    globalThis.location = saved.location;
    globalThis.window = saved.window;
  });

  const mount = (options = {}) =>
    createLegacyFrameModule({ url: 'http://localhost/demo/index.html', title: '測試頁', clock, ...options })
      .mount(host, services, context);
  // 子頁自己重新載入：換一份新文件，再送 load
  const reload = () => { win.document = fakeDocument(); frame.fire('load'); };
  return { win, frame, doc, attrs, listeners, clock, input, splashes, abort, scope, mount, state, warnings, reload, ui, menuState, menuChange, pageWindow, services, host, context };
}

test('readyWhen 成立後回傳 ready，等待中顯示進度', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 3, progress: () => '讀取中' });
  assert.equal(instance.status, 'ready');
  assert.ok(s.splashes.includes('讀取中'));
  assert.deepEqual(s.input.attached, [s.win]);
  assert.equal(s.frame.removed, false);
});

test('沒給 readyWhen：頁面載入完成就是 ready', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  assert.equal(instance.status, 'ready');
});

test('一直沒就緒：超過 readyTimeoutMs 後回傳 view-only', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 1000 && s.clock.t < 2000, `實際等了 ${s.clock.t}`);
  assert.equal(s.frame.removed, false);
  assert.deepEqual(s.input.attached, [s.win]);
});

test('readyTimeoutMs 預設是 90000', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => false });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 90_000 && s.clock.t < 91_000, `實際等了 ${s.clock.t}`);
});

test('load 一直沒來：逾時後回傳 view-only，晚到的 load 才接上輸入', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const instance = await s.mount({ readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.equal(s.input.attached.length, 0);
  s.frame.fire('load');
  assert.deepEqual(s.input.attached, [s.win]);
  await instance.unmount();
  assert.equal(s.input.released, 1);
});

test('讀不到子頁的視窗：view-only，不接輸入', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  const instance = await s.mount({ readyWhen: () => true });
  assert.equal(instance.status, 'view-only');
  assert.equal(s.input.attached.length, 0);
  await instance.unmount();
  assert.equal(s.frame.removed, true);
});

test('failedWhen 回傳文字：mount 丟錯並帶出文字，框架和監聽都清掉', LIMIT, async (t) => {
  const s = setup(t);
  await assert.rejects(
    s.mount({ readyWhen: () => false, failedWhen: () => (s.clock.sleeps >= 2 ? '模型下載失敗' : null) }),
    /模型下載失敗/,
  );
  assert.equal(s.frame.removed, true);
  assert.equal(s.listeners.size, 0);
  assert.equal(s.input.released, s.input.attached.length);
});

test('failedWhen 回傳 true：一樣丟錯；readyWhen 同時成立時以失敗為準', LIMIT, async (t) => {
  const s = setup(t);
  await assert.rejects(s.mount({ readyWhen: () => true, failedWhen: () => true }), /載入失敗/);
  assert.equal(s.frame.removed, true);
});

test('failedWhen 或 readyWhen 自己丟錯：當成還沒就緒，繼續等', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({
    failedWhen: () => { if (s.clock.sleeps < 2) throw new Error('判斷壞了'); return false; },
    readyWhen: () => { if (s.clock.sleeps < 4) throw new Error('判斷壞了'); return true; },
  });
  assert.equal(instance.status, 'ready');
  assert.equal(s.clock.sleeps, 4);
});

test('沒給 readyWhen 而 failedWhen 一直丟錯：等到逾時', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ failedWhen: () => { throw new Error('判斷壞了'); }, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
});

test('卸載：audio、video 都暫停，一個丟錯不影響其他，框架照樣移除', LIMIT, async (t) => {
  const media = [fakeMedia('audio', { throws: true }), fakeMedia('audio'), fakeMedia('video')];
  const s = setup(t, { win: fakeWindow({ media }) });
  const instance = await s.mount();
  await instance.unmount();
  assert.deepEqual(media.map((m) => m.paused), [1, 1, 1]);
  assert.equal(s.win.document.unlocked, 1);
  assert.equal(s.frame.src, 'about:blank');
  assert.equal(s.frame.removed, true);
  assert.equal(s.input.released, 1);
});

test('卸載：退出鎖鼠和找元素都丟錯，框架照樣清掉', LIMIT, async (t) => {
  const win = fakeWindow();
  win.document.exitPointerLock = () => { throw new Error('退出失敗'); };
  win.document.querySelectorAll = () => { throw new Error('找不到'); };
  const s = setup(t, { win });
  const instance = await s.mount();
  await instance.unmount();
  assert.equal(s.frame.src, 'about:blank');
  assert.equal(s.frame.removed, true);
});

test('等就緒時被取消：丟出取消的原因，框架移除', LIMIT, async (t) => {
  const s = setup(t);
  const reason = new DOMException('換層', 'AbortError');
  s.clock.onSleep = (n) => { if (n === 2) s.abort.abort(reason); };
  await assert.rejects(s.mount({ readyWhen: () => false }), (err) => err === reason);
  assert.equal(s.frame.removed, true);
  assert.equal(s.listeners.size, 0);
  assert.equal(s.input.released, s.input.attached.length);
});

test('載入完成前被取消：丟出取消的原因，框架移除', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const reason = new DOMException('換層', 'AbortError');
  queueMicrotask(() => s.abort.abort(reason));
  await assert.rejects(s.mount(), (err) => err === reason);
  assert.equal(s.frame.removed, true);
  assert.equal(s.listeners.size, 0);
});

test('網址參數和白名單轉送照舊', LIMIT, async (t) => {
  const s = setup(t, { search: '?tier=low&secret=1' });
  await s.mount({ params: { linkstart: '0' }, forward: ['tier', 'tdQ'] });
  const url = new URL(s.frame.src);
  assert.equal(url.searchParams.get('linkstart'), '0');
  assert.equal(url.searchParams.get('tier'), 'low');
  assert.equal(url.searchParams.has('tdQ'), false);
  assert.equal(url.searchParams.has('secret'), false);
});

// ─── progress 和判斷函式丟錯 ──────────────────────────────────────────────────

test('progress 丟錯：掛載照樣成功，警告同一次掛載只記一次，其他時候的文字照常顯示', LIMIT, async (t) => {
  const s = setup(t);
  let calls = 0;
  const instance = await s.mount({
    readyWhen: () => s.clock.sleeps >= 5,
    progress: () => { calls += 1; if (calls <= 3) throw new Error('讀不到進度'); return '讀取中'; },
  });
  assert.equal(instance.status, 'ready');
  assert.ok(calls >= 4, `progress 只被呼叫 ${calls} 次`);
  assert.deepEqual(s.splashes.filter((x) => x !== '讀取中'), []);
  assert.ok(s.splashes.includes('讀取中'));
  const progressWarnings = s.warnings.filter((w) => w.includes('progress'));
  assert.equal(progressWarnings.length, 1, s.warnings.join('\n'));
});

test('progress 一直丟錯：等到就緒，沒有文字也沒有過場畫面', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 4, progress: () => { throw new Error('壞了'); } });
  assert.equal(instance.status, 'ready');
  assert.deepEqual(s.splashes, []);
  assert.equal(s.warnings.filter((w) => w.includes('progress')).length, 1);
});

test('readyWhen、failedWhen 丟錯：各自警告也只記一次', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({
    failedWhen: () => { if (s.clock.sleeps < 3) throw new Error('判斷壞了'); return false; },
    readyWhen: () => { if (s.clock.sleeps < 5) throw new Error('判斷壞了'); return true; },
  });
  assert.equal(instance.status, 'ready');
  assert.equal(s.warnings.filter((w) => w.includes('failedWhen')).length, 1, s.warnings.join('\n'));
  // failedWhen 丟錯時不會問 readyWhen，所以 readyWhen 的警告出現在它自己開始丟錯之後
  assert.equal(s.warnings.filter((w) => w.includes('readyWhen')).length, 1, s.warnings.join('\n'));
});

// ─── 子頁重新載入 ─────────────────────────────────────────────────────────────

test('子頁重新載入：舊文件的攔截被解除、新文件被接上；連續三次，同時只有一份', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  assert.equal(s.input.live(), 1);
  const docs = [s.win.document];
  for (let i = 1; i <= 3; i++) {
    s.reload();
    docs.push(s.win.document);
    assert.equal(s.input.attached.length, 1 + i);
    assert.equal(s.input.live(), 1, `第 ${i} 次重新載入後同時有 ${s.input.live()} 份攔截`);
    assert.equal(s.input.records.at(-1).doc, s.win.document, '最新一份接在新文件上');
    assert.equal(s.input.records.at(-1).released, 0);
  }
  assert.deepEqual(s.input.records.map((r) => r.doc), docs);
  assert.deepEqual(s.input.records.map((r) => r.released), [1, 1, 1, 0]);
  assert.equal(instance.status, 'ready');
  assert.equal(s.frame.removed, false);
  // 卸載只解除目前這一份，總共每一份剛好解除一次
  await instance.unmount();
  assert.equal(s.input.live(), 0);
  assert.deepEqual(s.input.records.map((r) => r.released), [1, 1, 1, 1]);
  assert.equal(s.frame.removed, true);
  assert.equal(s.listeners.size, 0);
});

test('卸載之後再觸發載入事件：不會再接上，也不會重複解除', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  const handlers = [...s.listeners.entries()].filter(([, l]) => l.type === 'load').map(([fn]) => fn);
  assert.ok(handlers.length >= 1);
  await instance.unmount();
  const attachedBefore = s.input.attached.length;
  s.win.document = fakeDocument();
  s.frame.fire('load');
  for (const fn of handlers) fn();
  assert.equal(s.input.attached.length, attachedBefore);
  assert.equal(s.input.live(), 0);
  assert.equal(s.input.released, attachedBefore);
  // 重複卸載也不出錯
  await instance.unmount();
  assert.equal(s.input.released, attachedBefore);
});

test('重新載入不會再跑就緒判斷、不會再顯示過場畫面，也不影響已經掛載成功的狀態', LIMIT, async (t) => {
  const s = setup(t);
  const calls = { ready: 0, failed: 0, progress: 0 };
  const instance = await s.mount({
    readyWhen: () => { calls.ready += 1; return s.clock.sleeps >= 2; },
    failedWhen: () => { calls.failed += 1; return false; },
    progress: () => { calls.progress += 1; return '讀取中'; },
  });
  assert.equal(instance.status, 'ready');
  const before = { ...calls, splashes: s.splashes.length, sleeps: s.clock.sleeps, now: s.clock.t };
  s.reload();
  s.reload();
  assert.deepEqual({ ...calls, splashes: s.splashes.length, sleeps: s.clock.sleeps, now: s.clock.t }, before);
  assert.equal(instance.status, 'ready');
  assert.equal(s.input.live(), 1);
});

test('還在等就緒時子頁重新載入：改接新文件，同時只有一份，最後照樣就緒', LIMIT, async (t) => {
  const s = setup(t);
  // 第 1 次睡覺時第一個 load 還沒來；第 2 次睡覺時已經接上第一份文件，這時才重新載入
  s.clock.onSleep = (n) => { if (n === 2) s.reload(); };
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.equal(instance.status, 'ready');
  assert.equal(s.input.attached.length, 2);
  assert.equal(s.input.live(), 1);
  assert.equal(s.input.records.at(-1).doc, s.win.document);
});

test('逾時變成 view-only 之後，子頁重新載入照樣接上新文件', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  s.reload();
  assert.equal(s.input.live(), 1);
  assert.equal(s.input.attached.length, 2);
  await instance.unmount();
  assert.equal(s.input.live(), 0);
});

test('新載入的頁面讀不到文件：不出錯，記一筆警告，舊的攔截解除、不接新的；之後讀得到又會接上', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  const warned = s.warnings.length;
  s.state.readable = false;
  assert.doesNotThrow(() => s.frame.fire('load'));
  assert.equal(s.warnings.length, warned + 1, s.warnings.join('\n'));
  assert.equal(s.input.live(), 0);
  assert.equal(s.input.attached.length, 1);
  assert.equal(instance.status, 'ready');
  // 回到同源：重新接上
  s.state.readable = true;
  s.reload();
  assert.equal(s.input.live(), 1);
  assert.equal(s.input.attached.length, 2);
  await instance.unmount();
  assert.equal(s.input.live(), 0);
});

test('重新載入到讀不到的頁面再卸載：每一份攔截剛好解除一次，不重複呼叫', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  // 讀不到 → 舊的已經解除，不能在卸載時又解除一次
  s.state.readable = false;
  s.frame.fire('load');
  s.state.readable = true;
  await instance.unmount();
  assert.deepEqual(s.input.records.map((r) => r.calls), [1]);
  assert.deepEqual(s.input.records.map((r) => r.released), [1]);
  assert.equal(s.warnings.filter((w) => w.includes('解除')).length, 0, s.warnings.join('\n'));

  // 讀不到 → 又讀得到 → 再讀不到 → 卸載
  const u = setup(t);
  const inst2 = await u.mount();
  u.state.readable = false;
  u.frame.fire('load');
  u.state.readable = true;
  u.reload();
  u.state.readable = false;
  u.frame.fire('load');
  await inst2.unmount();
  assert.deepEqual(u.input.records.map((r) => r.calls), [1, 1]);
  assert.deepEqual(u.input.records.map((r) => r.released), [1, 1]);
  assert.equal(u.input.live(), 0);
  assert.equal(u.warnings.filter((w) => w.includes('解除')).length, 0, u.warnings.join('\n'));

  // 讀不到之後直接卸載、什麼都不再解除
  const v = setup(t);
  const inst3 = await v.mount();
  v.state.readable = false;
  v.frame.fire('load');
  await inst3.unmount();
  await inst3.unmount();
  assert.deepEqual(v.input.records.map((r) => r.calls), [1]);
});

test('重新載入後接上輸入的函式丟錯：不丟出事件處理，記警告，舊的已解除', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  const warned = s.warnings.length;
  s.input.failNext = true;
  assert.doesNotThrow(() => s.reload());
  assert.equal(s.warnings.length, warned + 1, s.warnings.join('\n'));
  assert.equal(s.input.live(), 0);
  // 下一次載入又能接上
  s.reload();
  assert.equal(s.input.live(), 1);
  await instance.unmount();
  assert.equal(s.input.live(), 0);
});

// ─── 網址的基準 ───────────────────────────────────────────────────────────────

test('url 不是完整網址：掛載直接失敗，訊息教人用 new URL(…, import.meta.url).href，不建立頁框', LIMIT, async (t) => {
  // 相對網址，以及 file: 以外的通訊協定（data:、javascript:、blob:、about:、ftp:）一律拒絕
  for (const url of [
    './index.html', '../demo/index.html', '/demo/index.html', 'demo/index.html',
    'ftp://localhost/demo/index.html',
    'data:text/html,<p>x</p>',
    'javascript:alert(1)',
    'blob:https://localhost/3f2a1c9e-0000-4000-8000-000000000000',
    'about:blank',
  ]) {
    const s = setup(t);
    await assert.rejects(s.mount({ url }), (err) => /import\.meta\.url/.test(err.message) && err.message.includes(url), url);
    assert.equal(s.frame.src, '', `${url} 不該建立頁框`);
    assert.equal(s.input.attached.length, 0);
  }
});

test('url 指到主程式頁面自己：掛載失敗，說明不能把主程式放進自己的頁框', LIMIT, async (t) => {
  for (const url of [
    'http://localhost/shell/index.html',
    'http://localhost/shell/index.html?floor=7#x',
    'http://localhost/shell/',
    'HTTP://LOCALHOST/shell/index.html',
  ]) {
    const s = setup(t);
    await assert.rejects(s.mount({ url }), (err) => /自己的頁框/.test(err.message), url);
    assert.equal(s.frame.src, '', `${url} 不該建立頁框`);
  }
  // 別的路徑、別的網域都不是自己；用 import.meta.url 產生的 file: 網址（本機和 Node 測試）也可以
  for (const url of [
    'http://localhost/shell/other.html',
    'http://localhost:8080/shell/index.html',
    'https://localhost/shell/index.html',
    'file:///C:/demo/index.html',
  ]) {
    const s = setup(t);
    const instance = await s.mount({ url });
    assert.equal(instance.status, 'ready', url);
  }
});

// ─── 就緒之前輸入隔離（inert）─────────────────────────────────────────────────

test('inert：建立之後、load 之前，頁框就是 inert；load 沒來逾時變成 view-only 的那一刻才拿掉', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const seenAtSleep = [];
  s.clock.onSleep = () => seenAtSleep.push(s.frame.inert);
  const pending = s.mount({ readyTimeoutMs: 1000 });
  assert.equal(s.frame.inert, true, '建立頁框之後馬上要隔離');
  const instance = await pending;
  assert.equal(instance.status, 'view-only');
  assert.ok(seenAtSleep.length > 3 && seenAtSleep.every((v) => v === true), `等待中的狀態：${seenAtSleep}`);
  assert.equal(s.frame.inert, false);
});

test('inert：load 之後、就緒之前還是 inert；就緒那一刻拿掉', LIMIT, async (t) => {
  const s = setup(t);
  const seen = [];
  const instance = await s.mount({
    readyWhen: () => { seen.push(s.frame.inert); return s.clock.sleeps >= 3; },
    progress: () => { seen.push(s.frame.inert); return '讀取中'; },
  });
  assert.equal(instance.status, 'ready');
  assert.ok(seen.length >= 4 && seen.every((v) => v === true), `判斷時的狀態：${seen}`);
  assert.equal(s.frame.inert, false);
  assert.equal(s.frame.removed, false);
  assert.deepEqual(s.input.attached, [s.win]);
});

test('inert：沒給 readyWhen、load 一來就算就緒，也要在那時拿掉', LIMIT, async (t) => {
  const s = setup(t);
  assert.equal((await s.mount()).status, 'ready');
  assert.equal(s.frame.inert, false);
});

test('inert：逾時變成 view-only（讀得到但沒就緒）那一刻拿掉；之後玩家可以操作，頁框不再 inert', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.equal(s.frame.inert, false);
  assert.deepEqual(s.input.attached, [s.win]);
});

test('inert：讀不到子頁視窗而變成 view-only，一樣拿掉', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  const instance = await s.mount({ readyWhen: () => true });
  assert.equal(instance.status, 'view-only');
  assert.equal(s.frame.inert, false);
});

test('沒有 inert 屬性的環境：用 tabindex=-1 當退路，結束時還原原本的值', LIMIT, async (t) => {
  // 原本有 tabindex：還原成原本的值
  const a = setup(t, { inertSupport: false, tabindex: '3' });
  assert.equal(a.frame.inert, undefined);
  const seen = [];
  const pa = a.mount({ readyWhen: () => { seen.push(a.frame.getAttribute('tabindex')); return a.clock.sleeps >= 2; } });
  assert.equal(a.frame.getAttribute('tabindex'), '-1');
  assert.equal((await pa).status, 'ready');
  assert.ok(seen.length >= 2 && seen.every((v) => v === '-1'), `等待中的 tabindex：${seen}`);
  assert.equal(a.frame.getAttribute('tabindex'), '3');

  // 原本沒有 tabindex：移除
  const b = setup(t, { inertSupport: false });
  const pb = b.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(b.frame.getAttribute('tabindex'), '-1');
  assert.equal((await pb).status, 'view-only');
  assert.equal(b.frame.hasAttribute('tabindex'), false);
});

test('有 inert 屬性時不去動 tabindex', LIMIT, async (t) => {
  const s = setup(t, { tabindex: '5' });
  const p = s.mount();
  assert.equal(s.frame.getAttribute('tabindex'), '5');
  await p;
  assert.equal(s.frame.getAttribute('tabindex'), '5');
});

test('inert 期間焦點跑進頁框：在就緒輪詢裡拿回父頁；別的元素有焦點時不動它', LIMIT, async (t) => {
  const s = setup(t);
  const other = { name: '主程式的某個按鈕' };
  s.doc.activeElement = other;
  s.clock.onSleep = (n) => {
    if (n === 2) s.doc.activeElement = s.frame; // 子頁自己搶到焦點
  };
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.equal(instance.status, 'ready');
  assert.equal(s.frame.blurred, 1);
  assert.notEqual(s.doc.activeElement, s.frame);

  // 焦點在別處：不呼叫 blur
  const u = setup(t);
  u.doc.activeElement = { name: '別的元素' };
  await u.mount({ readyWhen: () => u.clock.sleeps >= 3 });
  assert.equal(u.frame.blurred, 0);
});

test('就緒之後不再搶焦點：焦點在頁框裡是玩家要的', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  s.doc.activeElement = s.frame;
  s.reload();
  assert.equal(s.frame.blurred, 0);
  assert.equal(s.doc.activeElement, s.frame);
  await instance.unmount();
});

test('inert：載入失敗、取消、卸載之後，頁框都移除，沒有 inert 的殘留', LIMIT, async (t) => {
  // 載入失敗
  const f = setup(t);
  await assert.rejects(f.mount({ failedWhen: () => '壞了' }), /壞了/);
  assert.equal(f.frame.removed, true);
  assert.equal(f.frame.inert, false);

  // 取消
  const c = setup(t, { autoLoad: false });
  const reason = new DOMException('換層', 'AbortError');
  queueMicrotask(() => c.abort.abort(reason));
  await assert.rejects(c.mount(), (err) => err === reason);
  assert.equal(c.frame.removed, true);
  assert.equal(c.frame.inert, false);

  // 等就緒時卸載（用 scope 關掉）
  const u = setup(t);
  u.clock.onSleep = (n) => { if (n === 2) u.abort.abort(new DOMException('換層', 'AbortError')); };
  await assert.rejects(u.mount({ readyWhen: () => false }));
  assert.equal(u.frame.removed, true);
  assert.equal(u.frame.inert, false);

  // 就緒之後卸載
  const r = setup(t);
  const instance = await r.mount();
  await instance.unmount();
  assert.equal(r.frame.removed, true);
  assert.equal(r.frame.inert, false);

  // 退路也一樣
  const g = setup(t, { inertSupport: false, tabindex: '2' });
  await assert.rejects(g.mount({ failedWhen: () => true }));
  assert.equal(g.frame.removed, true);
  assert.equal(g.frame.getAttribute('tabindex'), '2');
});

test('inert：子頁就緒之後重新載入，不會再變回 inert，攔截照樣重接', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 2 });
  assert.equal(s.frame.inert, false);
  for (let i = 0; i < 3; i++) {
    s.reload();
    assert.equal(s.frame.inert, false, `第 ${i + 1} 次重新載入後`);
    assert.equal(s.input.live(), 1);
  }
  assert.equal(s.input.attached.length, 4);
  // 逾時變 view-only 之後重新載入也一樣
  const v = setup(t);
  const inst2 = await v.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  v.reload();
  assert.equal(v.frame.inert, false);
  assert.equal(v.input.live(), 1);
  await instance.unmount();
  await inst2.unmount();
});

test('inert：還在等就緒時子頁重新載入，仍然是 inert，等到就緒才拿掉', LIMIT, async (t) => {
  const s = setup(t);
  const seen = [];
  s.clock.onSleep = (n) => { if (n === 2) { s.reload(); seen.push(s.frame.inert); } };
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.equal(instance.status, 'ready');
  assert.deepEqual(seen, [true]);
  assert.equal(s.frame.inert, false);
});

test('簡化的框架（沒有 inert，也不能設屬性）：照常掛載，不因為隔離出錯', LIMIT, async (t) => {
  const s = setup(t, { inertSupport: false });
  for (const name of ['setAttribute', 'getAttribute', 'hasAttribute', 'removeAttribute']) delete s.frame[name];
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 2 });
  assert.equal(instance.status, 'ready');
  assert.deepEqual(s.input.attached, [s.win]);
});

// ─── 選單開關的通知轉給子頁 ───────────────────────────────────────────────────

const MENU_KEYS = ['open', 'source', 'type', 'v'];
const menuMessage = (open) => ({ source: 'aincrad-shell', v: 1, type: 'menu', open });

test('選單通知：就緒後選單開、關各送一次，內容和目標來源正確，沒有多餘的欄位', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  const instance = await s.mount({ readyWhen: () => s.clock.sleeps >= 2 });
  assert.equal(instance.status, 'ready');
  assert.equal(s.menuState.subs.size, 1);
  assert.deepEqual(s.win.posted, []);
  s.menuChange(true);
  assert.deepEqual(s.win.posted, [[menuMessage(true), 'http://localhost']]);
  s.menuChange(false);
  assert.equal(s.win.posted.length, 2);
  assert.deepEqual(s.win.posted[1], [menuMessage(false), 'http://localhost']);
  for (const [message, origin] of s.win.posted) {
    assert.deepEqual(Object.keys(message).sort(), MENU_KEYS);
    assert.notEqual(origin, '*', '目標來源不可以用 *');
    assert.equal(typeof message.open, 'boolean');
  }
  // 每一則都是新的物件，不共用
  assert.notEqual(s.win.posted[0][0], s.win.posted[1][0]);
  assert.equal(s.warnings.length, 0, s.warnings.join('\n'));
});

test('選單通知：open 一律轉成布林；通知沒帶 open 當作 false', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  await s.mount();
  for (const fn of s.menuState.subs) { fn({ open: 1 }); fn({ open: 'yes' }); fn({}); fn(undefined); fn({ open: true }); }
  assert.deepEqual(s.win.posted.map(([m]) => m.open), [false, false, false, false, true]);
});

test('選單通知：就緒之前不送（那時還沒有訂閱）', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  const during = [];
  const instance = await s.mount({
    readyWhen: () => {
      during.push(s.menuState.subs.size);
      s.menuChange(true); // 就緒前收到的通知
      s.menuChange(false);
      return s.clock.sleeps >= 3;
    },
  });
  assert.equal(instance.status, 'ready');
  assert.ok(during.length >= 3 && during.every((n) => n === 0), `等待中的訂閱數：${during}`);
  assert.deepEqual(s.win.posted, []);
  assert.equal(s.menuState.subscribed, 1);
  // 載入完成之前（load 還沒來）也不訂閱
  const u = setup(t, { menu: true, autoLoad: false });
  const p = u.mount({ readyTimeoutMs: 600 });
  assert.equal(u.menuState.subscribed, 0);
  await p;
});

test('選單通知：只供檢視（逾時）的情況也會送', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  const instance = await s.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  s.menuChange(true);
  assert.deepEqual(s.win.posted, [[menuMessage(true), 'http://localhost']]);
});

test('選單通知：沒有 onMenuChange 的介面不出錯，什麼都不送，卸載也不出錯', LIMIT, async (t) => {
  const s = setup(t);
  assert.equal(s.ui.onMenuChange, undefined);
  const instance = await s.mount();
  s.win.document = fakeDocument();
  s.frame.fire('load');
  await instance.unmount();
  assert.deepEqual(s.win.posted, []);
  assert.equal(s.warnings.length, 0, s.warnings.join('\n'));
  // 訂閱函式丟錯：記警告，掛載照樣成功
  const u = setup(t, { menu: true });
  u.ui.onMenuChange = () => { throw new Error('介面壞了'); };
  const inst2 = await u.mount();
  assert.equal(inst2.status, 'ready');
  assert.equal(u.warnings.filter((w) => w.includes('選單')).length, 1, u.warnings.join('\n'));
  await inst2.unmount();
});

test('選單通知：子頁重新載入後，選單開著就補送一次 open: true，關著不送', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  await s.mount();
  // 選單關著重新載入：不送
  s.reload();
  assert.deepEqual(s.win.posted, []);
  // 選單開著重新載入：補送一次
  s.menuChange(true);
  assert.equal(s.win.posted.length, 1);
  s.reload();
  assert.equal(s.win.posted.length, 2);
  assert.deepEqual(s.win.posted[1], [menuMessage(true), 'http://localhost']);
  s.reload();
  s.reload();
  assert.equal(s.win.posted.length, 4);
  // 關掉之後再重新載入：不送
  s.menuChange(false);
  assert.equal(s.win.posted.length, 5);
  s.reload();
  assert.equal(s.win.posted.length, 5);
  // 重新載入不會多訂閱
  assert.equal(s.menuState.subs.size, 1);
  assert.equal(s.menuState.subscribed, 1);
});

test('選單通知：還在等就緒時重新載入，不補送也不訂閱', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  s.ui.menuOpen = true; // 照理這時選單打不開，但就算 menuOpen 是真的也不補送
  s.clock.onSleep = (n) => { if (n === 2) s.reload(); };
  await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.deepEqual(s.win.posted, []);
  assert.equal(s.menuState.subscribed, 1);
});

test('選單通知：卸載後不再送，取消訂閱只呼叫一次；重複卸載也一樣', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  const instance = await s.mount();
  s.menuChange(true);
  assert.equal(s.win.posted.length, 1);
  await instance.unmount();
  assert.equal(s.menuState.offCalls, 1);
  assert.equal(s.menuState.subs.size, 0);
  // 就算有人還拿著舊的訂閱函式呼叫，也不會再送；卸載後的重新載入不會補送
  s.menuChange(true);
  s.menuChange(false);
  s.ui.menuOpen = true;
  s.win.document = fakeDocument();
  s.frame.fire('load');
  assert.equal(s.win.posted.length, 1);
  await instance.unmount();
  assert.equal(s.menuState.offCalls, 1);
});

test('選單通知：載入失敗、被取消的路不留下訂閱', LIMIT, async (t) => {
  const f = setup(t, { menu: true });
  await assert.rejects(f.mount({ failedWhen: () => '壞了' }), /壞了/);
  assert.equal(f.menuState.subscribed, 0);
  assert.equal(f.menuState.subs.size, 0);

  const c = setup(t, { menu: true });
  c.clock.onSleep = (n) => { if (n === 2) c.abort.abort(new DOMException('換層', 'AbortError')); };
  await assert.rejects(c.mount({ readyWhen: () => false }));
  assert.equal(c.menuState.subscribed, 0);
  assert.equal(c.menuState.subs.size, 0);

  // 就緒之後卸載：訂閱了一次、取消了一次
  const u = setup(t, { menu: true });
  const instance = await u.mount();
  assert.equal(u.menuState.subscribed, 1);
  await instance.unmount();
  assert.equal(u.menuState.offCalls, 1);
});

test('選單通知：postMessage 丟錯只記一次警告，不影響選單，之後恢復又會送', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  await s.mount();
  s.win.postFails = true;
  assert.doesNotThrow(() => { s.menuChange(true); s.menuChange(false); s.menuChange(true); });
  assert.equal(s.warnings.filter((w) => w.includes('選單')).length, 1, s.warnings.join('\n'));
  s.win.postFails = false;
  s.menuChange(false);
  assert.deepEqual(s.win.posted, [[menuMessage(false), 'http://localhost']]);
  assert.equal(s.menuState.subs.size, 1, '訂閱還在');
  // 頁框的視窗讀不到（例如已經沒有了）也一樣只是警告
  const u = setup(t, { menu: true });
  await u.mount();
  Object.defineProperty(u.frame, 'contentWindow', { get() { throw new Error('頁框已經不在'); } });
  assert.doesNotThrow(() => u.menuChange(true));
  assert.equal(u.warnings.filter((w) => w.includes('選單')).length, 1);
});

test('選單通知：主程式的來源是 null（用 file: 開）時不送，只記一次警告', LIMIT, async (t) => {
  const s = setup(t, { menu: true, origin: 'null' });
  await s.mount();
  s.menuChange(true);
  s.menuChange(false);
  s.menuChange(true);
  s.reload();
  assert.deepEqual(s.win.posted, []);
  assert.equal(s.warnings.filter((w) => w.includes('選單')).length, 1, s.warnings.join('\n'));
  assert.equal(s.menuState.subs.size, 1);
});

test('選單通知：location 沒有 origin 時，從網址推出來源；推不出來源（opaque）也不送', LIMIT, async (t) => {
  const s = setup(t, { menu: true, origin: false });
  await s.mount();
  s.menuChange(true);
  assert.deepEqual(s.win.posted, [[menuMessage(true), 'http://localhost']]);
  const u = setup(t, { menu: true, origin: false });
  await u.mount();
  globalThis.location.href = 'file:///C:/shell/index.html';
  u.menuChange(true);
  assert.deepEqual(u.win.posted, []);
  assert.equal(u.warnings.filter((w) => w.includes('選單')).length, 1);
});

test('選單通知：就算上游的取消訂閱沒有真的生效，卸載之後收到通知也不送', LIMIT, async (t) => {
  const s = setup(t, { menu: true });
  let saved = null;
  s.ui.onMenuChange = (fn) => { saved = fn; return () => {}; }; // 取消訂閱什麼都沒做
  const instance = await s.mount();
  saved({ open: true });
  assert.equal(s.win.posted.length, 1);
  await instance.unmount();
  saved({ open: true });
  saved({ open: false });
  assert.equal(s.win.posted.length, 1);
  assert.equal(s.warnings.length, 0, s.warnings.join('\n'));
});

test('mount 回傳的物件帶 kind: legacy-frame：就緒', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount();
  assert.equal(instance.status, 'ready');
  assert.equal(instance.kind, 'legacy-frame');
});

test('mount 回傳的物件帶 kind: legacy-frame：只供檢視', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.equal(instance.kind, 'legacy-frame');
});

// ─── 操作權的通知（type: 'input'）─────────────────────────────────────────────

const inputMessage = (active) => ({ source: 'aincrad-shell', v: 1, type: 'input', active });
const inputPosts = (s) => s.win.posted.filter(([m]) => m.type === 'input');

test('操作權通知：attachDocument 收到 onActiveChange 回呼；重新載入換新文件時也帶著', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  await s.mount();
  assert.equal(typeof s.input.records[0].onActiveChange, 'function');
  s.reload();
  assert.equal(typeof s.input.records[1].onActiveChange, 'function');
});

test('操作權通知：就緒後主程式第一次把操作交給場景送 true，之後每次在場景和不是場景之間切換各送一次，同一個狀態不重複', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  await s.mount();
  assert.deepEqual(inputPosts(s), [], '還沒交出操作，什麼都不送');
  s.input.setOwner('scene');
  assert.deepEqual(inputPosts(s), [[inputMessage(true), 'http://localhost']]);
  // 輸入服務就算又通知同一個狀態，也不重複送
  s.input.records.at(-1).onActiveChange(true);
  s.input.records.at(-1).onActiveChange(true);
  assert.equal(inputPosts(s).length, 1);
  s.input.setOwner('menu');
  s.input.setOwner('travel'); // 不是場景 → 不是場景：不重複
  s.input.setOwner('boot');
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, false]);
  s.input.setOwner('scene');
  s.input.setOwner('scene');
  s.input.setOwner('travel');
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, false, true, false]);
  for (const [message, origin] of inputPosts(s)) {
    assert.deepEqual(Object.keys(message).sort(), ['active', 'source', 'type', 'v']);
    assert.notEqual(origin, '*');
    assert.equal(typeof message.active, 'boolean');
  }
  assert.equal(s.warnings.length, 0, s.warnings.join('\n'));
});

test('操作權通知：就緒之前不送（回呼那時就算被叫到也不送）；只供檢視也會送', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  s.clock.onSleep = (n) => { if (n === 2) { s.input.setOwner('scene'); s.input.setOwner('travel'); } };
  await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.deepEqual(inputPosts(s), []);
  const v = setup(t, { owner: 'travel' });
  const instance = await v.mount({ readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  v.input.setOwner('scene');
  assert.deepEqual(inputPosts(v).map(([m]) => m.active), [true]);
});

test('操作權通知：就緒的那一刻操作權已經在場景，就送一次 true', LIMIT, async (t) => {
  const s = setup(t, { owner: 'scene' });
  await s.mount();
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true]);
  s.input.records.at(-1).onActiveChange(true); // 已經送過 true，不重複
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true]);
  s.input.setOwner('menu');
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, false]);
});

test('操作權通知：子頁重新載入後補送一次目前的狀態；只有一份訂閱，不會重複送', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  await s.mount();
  s.input.setOwner('scene');
  s.reload();
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, true], '場景手上：補送 true');
  s.input.setOwner('menu');
  s.reload();
  s.reload();
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, true, false, false, false]);
  s.input.setOwner('scene');
  // 重新載入三次之後，換操作權只送一次（舊文件的訂閱已經解除）
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [true, true, false, false, false, true]);
  assert.equal(s.input.live(), 1);
});

test('操作權通知：卸載之後不再送，過時的回呼被叫到也不送', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  const instance = await s.mount();
  s.input.setOwner('scene');
  const callback = s.input.records[0].onActiveChange;
  await instance.unmount();
  const before = inputPosts(s).length;
  callback(false);
  callback(true);
  s.input.setOwner('menu');
  s.input.setOwner('scene');
  assert.equal(inputPosts(s).length, before);
  s.win.document = fakeDocument();
  s.frame.fire('load');
  assert.equal(inputPosts(s).length, before, '卸載後的重新載入不補送');
});

test('操作權通知：載入失敗、被取消的路不送', LIMIT, async (t) => {
  const f = setup(t, { owner: 'travel' });
  await assert.rejects(f.mount({ failedWhen: () => '壞了' }), /壞了/);
  f.input.setOwner('scene');
  assert.deepEqual(inputPosts(f), []);
});

test('操作權通知：沒有操作權資訊的輸入服務（舊的或簡化的）：不送，也不出錯', LIMIT, async (t) => {
  const s = setup(t);
  assert.equal(s.input.owner, undefined);
  await s.mount();
  s.reload();
  assert.deepEqual(inputPosts(s), []);
  assert.equal(s.warnings.length, 0, s.warnings.join('\n'));
});

test('操作權通知：postMessage 丟錯只記一次警告；來源是 null 時不送、只記一次警告；兩種通知各記各的', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel', menu: true });
  await s.mount();
  s.win.postFails = true;
  assert.doesNotThrow(() => { s.input.setOwner('scene'); s.input.setOwner('menu'); s.input.setOwner('scene'); });
  assert.equal(s.warnings.filter((w) => w.includes('操作權')).length, 1, s.warnings.join('\n'));
  s.menuChange(true);
  assert.equal(s.warnings.filter((w) => w.includes('選單')).length, 1, '選單通知的警告另外記');
  s.win.postFails = false;
  s.input.setOwner('menu');
  assert.deepEqual(inputPosts(s).map(([m]) => m.active), [false]);

  const n = setup(t, { owner: 'travel', origin: 'null' });
  await n.mount();
  n.input.setOwner('scene');
  n.input.setOwner('menu');
  n.reload();
  assert.deepEqual(n.win.posted, []);
  assert.equal(n.warnings.filter((w) => w.includes('操作權')).length, 1, n.warnings.join('\n'));
});

test('操作權通知和選單通知互不影響：兩種訊息各自照自己的規則送', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel', menu: true });
  await s.mount();
  s.input.setOwner('scene');
  s.menuChange(true);
  s.input.setOwner('menu');
  s.menuChange(false);
  s.input.setOwner('scene');
  assert.deepEqual(s.win.posted.map(([m]) => `${m.type}:${m.type === 'input' ? m.active : m.open}`),
    ['input:true', 'menu:true', 'input:false', 'menu:false', 'input:true']);
});

// ─── 事件驅動地把焦點拿回父頁（就緒之後、操作權不在場景時）──────────────────

test('焦點：就緒之後操作權不在場景，父頁視窗失焦、焦點在頁框上時拿回來；頁框的 focus 事件也一樣', LIMIT, async (t) => {
  const s = setup(t, { owner: 'menu' });
  await s.mount();
  s.doc.activeElement = s.frame;
  s.pageWindow.fire('blur');
  assert.equal(s.frame.blurred, 1);
  assert.notEqual(s.doc.activeElement, s.frame);
  s.doc.activeElement = s.frame;
  s.frame.fire('focus');
  assert.equal(s.frame.blurred, 2);
  // 錯誤畫面蓋著、安全點寫入中（操作權在換層）也一樣
  s.input.setOwner('travel');
  s.doc.activeElement = s.frame;
  s.pageWindow.fire('blur');
  assert.equal(s.frame.blurred, 3);
});

test('焦點：操作權在場景、或焦點本來就不在頁框上，什麼都不動', LIMIT, async (t) => {
  const s = setup(t, { owner: 'scene' });
  await s.mount();
  s.doc.activeElement = s.frame;
  s.pageWindow.fire('blur');
  s.frame.fire('focus');
  assert.equal(s.frame.blurred, 0, '操作權在場景時焦點在頁框裡是玩家要的');
  assert.equal(s.doc.activeElement, s.frame);
  s.input.setOwner('menu');
  const other = { name: '選單上的按鈕' };
  s.doc.activeElement = other;
  s.pageWindow.fire('blur');
  s.frame.fire('focus');
  assert.equal(s.frame.blurred, 0);
  assert.equal(s.doc.activeElement, other);
  // 沒有操作權資訊的輸入服務：當作場景手上，不去搶
  const u = setup(t);
  await u.mount();
  u.doc.activeElement = u.frame;
  u.pageWindow.fire('blur');
  u.frame.fire('focus');
  assert.equal(u.frame.blurred, 0);
});

test('焦點：還在等就緒時（隔離期間）也是事件驅動，不用等輪詢那一輪', LIMIT, async (t) => {
  const s = setup(t, { owner: 'travel' });
  const seen = [];
  s.clock.onSleep = (n) => {
    if (n === 2) {
      s.doc.activeElement = s.frame;
      s.pageWindow.fire('blur'); // 這時輪詢那一輪還沒跑
      seen.push(s.frame.blurred);
    }
  };
  await s.mount({ readyWhen: () => s.clock.sleeps >= 4 });
  assert.equal(seen[0], 1);
});

test('焦點：卸載、載入失敗之後事件監聽都移除，不再動焦點', LIMIT, async (t) => {
  const s = setup(t, { owner: 'menu' });
  const instance = await s.mount();
  assert.ok(s.pageWindow.count() >= 1, '有掛父頁視窗的 blur');
  await instance.unmount();
  assert.equal(s.pageWindow.count(), 0);
  s.doc.activeElement = s.frame;
  s.pageWindow.fire('blur');
  s.frame.fire('focus');
  assert.equal(s.frame.blurred, 0);

  const f = setup(t, { owner: 'travel' });
  await assert.rejects(f.mount({ failedWhen: () => '壞了' }), /壞了/);
  assert.equal(f.pageWindow.count(), 0);
  assert.equal(f.listeners.size, 0);
});

test('焦點：blur 丟錯或父頁沒有 window 也不出錯', LIMIT, async (t) => {
  const s = setup(t, { owner: 'menu' });
  s.frame.blur = () => { throw new Error('失焦失敗'); };
  await s.mount();
  s.doc.activeElement = s.frame;
  assert.doesNotThrow(() => s.pageWindow.fire('blur'));
  const n = setup(t, { owner: 'menu' });
  globalThis.window = undefined;
  const instance = await n.mount();
  assert.equal(instance.status, 'ready');
  await instance.unmount();
});

// ── 子頁用 postMessage 回報「我載入好了」（選用欄位 readyMessage） ──

const READY_DATA = { source: 'aincrad-shell-frame', v: 1, type: 'ready' };
// 子頁送來的訊息：預設是合格的（來源是這個頁框的視窗，來源網址對，內容對）
const readyEvent = (s, extra = {}) => ({ type: 'message', source: s.frame.contentWindow, origin: 'http://localhost', data: { ...READY_DATA }, ...extra });
const messageListeners = (s) => s.pageWindow.listeners.get('message')?.size ?? 0;

test('回報載入好了：讀不到子頁（不同來源），收到合格訊息：不算就緒，不用等逾時，馬上只供檢視', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s)); };
  const instance = await s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000, `不用等到逾時，實際等了 ${s.clock.t}`);
  assert.equal(s.input.attached.length, 0, '讀不到子頁，沒有接輸入攔截');
  assert.equal(messageListeners(s), 0);
});

test('回報載入好了：讀得到子頁、readyWhen 還沒成立、先收到訊息（在 load 之前）：ready', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({ readyMessage: true, readyWhen: () => false });
  s.pageWindow.fire('message', readyEvent(s)); // 子頁很早就送
  assert.equal((await done).status, 'ready');
  assert.deepEqual(s.input.attached, [s.win], '照常接上輸入攔截');
});

test('回報載入好了：沒收到訊息、超過時間：只供檢視', LIMIT, async (t) => {
  const s = setup(t);
  const instance = await s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 1000 && s.clock.t < 2000);
  assert.equal(messageListeners(s), 0);
});

test('回報載入好了：讀不到子頁也沒有訊息：不再馬上只供檢視，等到逾時才是', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  const instance = await s.mount({ readyMessage: true, readyWhen: () => true, readyTimeoutMs: 1000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：failedWhen 成立、同時有訊息：失敗優先', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({ readyMessage: true, failedWhen: () => '壞了' });
  s.pageWindow.fire('message', readyEvent(s));
  await assert.rejects(done, /子頁載入失敗：壞了/);
  assert.equal(messageListeners(s), 0);
  assert.equal(s.frame.removed, true);
});

test('沒開 readyMessage、讀不到子頁：和原本一樣馬上只供檢視；來了訊息也不改變，也沒有聽訊息', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  const done = s.mount({ readyWhen: () => true });
  assert.equal(messageListeners(s), 0, '沒開就不聽');
  s.pageWindow.fire('message', readyEvent(s));
  const instance = await done;
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t <= 150, `沒有多等：${s.clock.t}`);
});

const BAD_MESSAGES = {
  '別的視窗送的': (s) => ({ source: { other: true } }),
  '頁框裡再嵌的頁面送的': (s) => ({ source: { frames: 'nested' } }),
  '來源是別的網站': () => ({ origin: 'https://evil.example' }),
  'source 欄位不對': () => ({ data: { ...READY_DATA, source: 'aincrad-shell' } }),
  'v 是 2': () => ({ data: { ...READY_DATA, v: 2 } }),
  'type 不對': () => ({ data: { ...READY_DATA, type: 'menu' } }),
  '內容是字串': () => ({ data: 'ready' }),
  '內容是 null': () => ({ data: null }),
  '內容讀屬性會丟錯': () => ({ data: { get source() { throw new Error('讀不得'); }, v: 1, type: 'ready' } }),
  '內容是代理，讀任何屬性都丟錯': () => ({ data: new Proxy({}, { get() { throw new Error('讀不得'); } }) }),
};

for (const [label, make] of Object.entries(BAD_MESSAGES)) {
  test(`回報載入好了：不合格的訊息（${label}）安靜忽略，不記警告，等到逾時是只供檢視`, LIMIT, async (t) => {
    const s = setup(t);
    const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
    assert.doesNotThrow(() => s.pageWindow.fire('message', readyEvent(s, make(s))), '收到奇怪的訊息不能丟錯');
    const instance = await done;
    assert.equal(instance.status, 'view-only');
    assert.deepEqual(s.warnings.filter((w) => !w.includes('逾時')), [], '不合格的訊息不記警告');
  });
}

test('回報載入好了：來源是 \'null\'、視窗對、內容合格：不算就緒，但不用等逾時，馬上只供檢視（不能讓存檔前進）', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'null' })); };
  const instance = await s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000, `不用等到逾時，實際等了 ${s.clock.t}`);
  assert.equal(messageListeners(s), 0);
});

test('回報載入好了：讀得到子頁、readyWhen 還沒成立，收到來源 \'null\' 的回報：也是馬上只供檢視', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'null' }));
  const instance = await done;
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：頁框網址本身的來源是不透明的（file:）：來源 \'null\' 的回報也不算就緒，馬上只供檢視', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'null' })); };
  const instance = await s.mount({ url: 'file:///demo/index.html', readyMessage: true, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：來源完全等於頁框網址的來源、讀得到子頁：就緒', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'http://localhost' }));
  assert.equal((await done).status, 'ready');
});

test('回報載入好了：來源完全等於頁框網址的來源、但讀不到子頁：和 \'null\' 同一條路，馬上只供檢視', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'http://localhost' })); };
  const instance = await s.mount({ readyMessage: true, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000);
});

test('回報載入好了：同一個模組先後掛兩次：第一次收到的回報不會讓第二次直接就緒', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const mod = createLegacyFrameModule({ url: 'http://localhost/demo/index.html', title: '測試頁', clock: s.clock, readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
  const done1 = mod.mount(s.host, s.services, s.context);
  s.frame.fire('load');
  s.pageWindow.fire('message', readyEvent(s));
  const first = await done1;
  assert.equal(first.status, 'ready');
  await first.unmount();
  const scope2 = createScope('second', quiet);
  const context2 = { signal: new AbortController().signal, scope: scope2, log: s.context.log };
  const done2 = mod.mount(s.host, s.services, context2);
  s.frame.fire('load');
  const second = await done2;
  assert.equal(second.status, 'view-only', '第二次沒有收到自己的回報，不能沿用第一次的');
  assert.ok(s.clock.t > 1000);
  await second.unmount();
  assert.equal(messageListeners(s), 0);
});

// ── failedWhen 這一輪丟錯：這一輪不下結論，已經到的回報先留著 ──

test('回報載入好了：failedWhen 第一次丟錯、第二次回傳失敗，回報先到：失敗，不是就緒', LIMIT, async (t) => {
  const s = setup(t);
  let calls = 0;
  const done = s.mount({
    readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000,
    failedWhen: () => { calls += 1; if (calls === 1) throw new Error('檢查壞了'); return '真的壞了'; },
  });
  s.pageWindow.fire('message', readyEvent(s));
  await assert.rejects(done, /子頁載入失敗：真的壞了/);
  assert.ok(calls >= 2);
  assert.equal(s.frame.removed, true);
});

test('回報載入好了：failedWhen 第一次丟錯、第二次沒事（回傳假值）：先前的回報這時才算，就緒', LIMIT, async (t) => {
  const s = setup(t);
  let calls = 0;
  const done = s.mount({
    readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000,
    failedWhen: () => { calls += 1; if (calls === 1) throw new Error('檢查壞了'); return false; },
  });
  s.pageWindow.fire('message', readyEvent(s));
  assert.equal((await done).status, 'ready');
  assert.ok(calls >= 2, '第一輪沒有下結論，第二輪才確認');
});

test('回報載入好了：failedWhen 一直丟錯：不採用回報，逾時只供檢視', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({
    readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000,
    failedWhen: () => { throw new Error('檢查壞了'); },
  });
  s.pageWindow.fire('message', readyEvent(s));
  const instance = await done;
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 1000, `實際等了 ${s.clock.t}`);
});

// ── 回報只屬於送出它的那一份文件：子頁重新整理之後，上一份文件留下來的回報作廢 ──

// 讀得到子頁：autoLoad 關掉，第一份文件載入之後送回報，failedWhen 第一次丟錯（回報先留著）。
// reload：failedWhen 丟錯之後子頁自己重新整理；newReport：新文件自己再送一次；recover：同一份文件下一輪恢復
function beginReadable(t, { oldReport, reload, newReport, failure, recover }) {
  const s = setup(t, { autoLoad: false });
  const first = s.win.document;
  const trace = [];
  let thrown = 0;
  let reloaded = false;
  let reported = false;
  s.clock.onSleep = () => {
    if (!thrown) return;
    if (reload && !reloaded) {
      reloaded = true;
      s.reload();
      trace.push('reload');
    } else if (reloaded && newReport && !reported) {
      reported = true;
      s.pageWindow.fire('message', readyEvent(s));
      trace.push('new report');
    }
  };
  const done = s.mount({
    readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false,
    failedWhen: (win) => {
      if (win.document === first) {
        if (recover && thrown) { trace.push('same document recovered'); return false; }
        thrown += 1; trace.push('first document throws'); throw new Error('暫時的');
      }
      trace.push(failure ? 'second document failed' : 'second document checked');
      return failure ? '第二份失敗' : false;
    },
  });
  s.frame.fire('load');
  if (oldReport) { s.pageWindow.fire('message', readyEvent(s)); trace.push('first report'); }
  return { s, done, trace, first };
}

test('回報載入好了：第一份文件的回報因為 failedWhen 丟錯先留著，子頁重新整理後新文件沒回報：不採用，逾時只供檢視', LIMIT, async (t) => {
  const x = beginReadable(t, { oldReport: true, reload: true });
  const result = await x.done;
  assert.notEqual(x.s.win.document, x.first);
  assert.ok(x.trace.includes('second document checked'), JSON.stringify(x.trace));
  assert.equal(result.status, 'view-only', JSON.stringify(x.trace));
  assert.ok(x.s.clock.t > 1000, '要等到逾時');
});

test('回報載入好了：子頁重新整理、兩份文件都沒回報：逾時只供檢視', LIMIT, async (t) => {
  const x = beginReadable(t, { reload: true });
  const result = await x.done;
  assert.equal(result.status, 'view-only');
  assert.ok(x.s.clock.t > 1000);
});

test('回報載入好了：子頁重新整理之後，新文件自己送的回報：就緒', LIMIT, async (t) => {
  const x = beginReadable(t, { reload: true, newReport: true });
  const result = await x.done;
  assert.ok(x.trace.includes('new report'));
  assert.equal(result.status, 'ready');
  assert.ok(x.s.clock.t <= 1000);
});

test('回報載入好了：子頁重新整理之後新文件明確失敗：失敗優先，不管上一份文件的回報', LIMIT, async (t) => {
  const x = beginReadable(t, { oldReport: true, reload: true, failure: true });
  await assert.rejects(x.done, /子頁載入失敗：第二份失敗/);
  assert.ok(x.trace.includes('second document failed'));
});

test('回報載入好了：同一份文件 failedWhen 短暫丟錯、之後恢復：先前的回報照樣可以用', LIMIT, async (t) => {
  const x = beginReadable(t, { oldReport: true, recover: true });
  const result = await x.done;
  assert.ok(x.trace.includes('same document recovered'));
  assert.equal(result.status, 'ready');
  assert.ok(x.s.clock.t <= 1000);
});

test('回報載入好了：同一份文件在第一次 load 之前送的回報：load 之後仍然有效', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false });
  s.pageWindow.fire('message', readyEvent(s));
  s.frame.fire('load');
  const result = await done;
  assert.equal(result.status, 'ready');
  assert.ok(s.clock.t <= 1000);
});

// 讀不到子頁（不同來源）：主程式認不出回報是哪一份文件送的，一律只供檢視，不管回報在 load 之前、之後、重新整理前後
test('回報載入好了（讀不到子頁）：第一次 load 之前送的回報先留著，load 一直沒來就等到逾時才只供檢視，不會提早進場', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false, readable: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s));
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t >= 1000, `提早進場了：${s.clock.t}`);
});

test('回報載入好了（讀不到子頁）：第一次 load 之前送的回報，等第一次 load 才判定：只供檢視（不是就緒），不用等到逾時', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false, readable: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s));
  s.frame.fire('load');
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t < 1000);
});

test('回報載入好了（讀不到子頁）：第一份文件還沒載完就回報、接著重新整理，第二份只載完、從不回報：只供檢視', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false, readable: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s)); // 第一份：載入完成之前回報
  s.frame.fire('load'); // 重新整理之後，第二份載完（頁框只看到這一次 load）
  const result = await done;
  assert.equal(result.status, 'view-only');
});

test('回報載入好了（讀不到子頁）：第一份載完不回報、重新整理，第二份在自己載完之前就回報：只供檢視，不是就緒', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false, readable: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  s.frame.fire('load'); // 第一份載完，沒回報；接著子頁重新整理
  s.pageWindow.fire('message', readyEvent(s)); // 第二份在自己載完之前就回報
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了（讀得到子頁）：load 又送了一次但還是同一份文件：先前的回報照樣有效', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false, failedWhen: () => { if (!s.state.thrown) { s.state.thrown = true; throw new Error('暫時的'); } return false; } });
  s.frame.fire('load');
  s.pageWindow.fire('message', readyEvent(s));
  s.frame.fire('load'); // 同一份文件，不是換頁
  const result = await done;
  assert.equal(result.status, 'ready');
  assert.ok(s.clock.t <= 1000);
});

test('回報載入好了（讀得到子頁）：舊文件的回報還沒被採用，子頁重新整理後新文件馬上又送：算新文件的，就緒', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const first = s.win.document;
  const done = s.mount({
    readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false,
    failedWhen: (win) => { if (win.document === first) throw new Error('暫時的'); return false; },
  });
  s.frame.fire('load');
  s.pageWindow.fire('message', readyEvent(s)); // 第一份文件的回報，failedWhen 丟錯先留著
  s.reload(); // 子頁重新整理
  s.pageWindow.fire('message', readyEvent(s)); // 新文件自己的回報，在主程式再檢查之前就到了
  const result = await done;
  assert.equal(result.status, 'ready');
  assert.ok(s.clock.t <= 1000);
});

test('回報載入好了：同來源的文件在第一次 load 之前回報，之後頁框被導到別的來源、讀不到了，load 進來：回報作廢，逾時只供檢視', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s)); // 同來源的文件：記下它
  s.state.readable = false; // 頁框被導到別的來源
  s.frame.fire('load');
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t > 1000, `要等到逾時，實際等了 ${s.clock.t}`);
});

test('回報載入好了：同來源已載入、回報被 failedWhen 擋著，頁框被導到別的來源、讀不到了，load 進來：回報作廢，只供檢視', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  let calls = 0;
  const done = s.mount({
    readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000,
    failedWhen: () => { calls += 1; if (calls === 1) throw new Error('暫時的'); return false; },
  });
  s.frame.fire('load');
  s.pageWindow.fire('message', readyEvent(s)); // failedWhen 第一次丟錯，回報先留著
  s.state.readable = false;
  s.frame.fire('load'); // 導到別的來源之後的 load：接不上子頁，走讀不到那一支
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t > 1000, `要等到逾時，實際等了 ${s.clock.t}`);
});

test('回報載入好了（來源 \'null\'）：回報之後子頁又載入了一份新文件：照樣馬上只供檢視（沒有歸屬可以核對，也不推進進度）', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => {
    if (n === 2) { s.pageWindow.fire('message', readyEvent(s, { origin: 'null' })); s.frame.fire('load'); }
  };
  const result = await s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：同來源的文件送了回報（failedWhen 丟錯先留著），頁框被導到別的來源（讀不到了）：回報作廢，逾時只供檢視', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  let calls = 0;
  const done = s.mount({
    readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false,
    failedWhen: () => {
      calls += 1;
      if (calls === 1) { s.state.readable = false; throw new Error('暫時的'); } // 檢查的當下頁框被導走了
      return false;
    },
  });
  s.frame.fire('load');
  s.pageWindow.fire('message', readyEvent(s));
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t > 1000, `要等到逾時，實際等了 ${s.clock.t}`);
});

// ── 文件範例真的拿出來執行 ──

const docText = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function readyExamples() {
  const start = docText.indexOf('### 子頁自己回報載入完成');
  const end = docText.indexOf('\n### ', start + 5);
  const section = docText.slice(start, end);
  return [...section.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);
}
const exampleFor = (keyword) => readyExamples().find((code) => code.includes(keyword));

// 執行子頁的範例，回傳它呼叫 postMessage 的紀錄。childOrigin 是子頁自己的 location.origin
function runExample(code, childOrigin) {
  const sent = [];
  const win = { parent: { postMessage: (message, target) => sent.push({ message, target }) } };
  // 範例自己就會呼叫 reportReady，不另外補
  vm.runInNewContext(code, { window: win, location: { origin: childOrigin } });
  return sent;
}
// 瀏覽器的投遞規則：目標是 '*' 或剛好等於接收視窗（主程式）的來源才會送到
const delivered = (sent, receiverOrigin) => sent.filter(({ target }) => target === '*' || target === receiverOrigin);

test('文件範例（同一個來源）：真的執行，主程式收得到，讀得到子頁，判成就緒', LIMIT, async (t) => {
  const code = exampleFor('同一個來源');
  assert.ok(code, '文件裡找不到同一個來源的範例');
  const s = setup(t);
  const sent = delivered(runExample(code, 'http://localhost'), 'http://localhost');
  assert.equal(sent.length, 1, '同來源的範例要送得到');
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'http://localhost', data: sent[0].message }));
  assert.equal((await done).status, 'ready');
});

test('文件範例（不同來源）：目標是寫死的主程式來源，真的執行，主程式收得到，判成只供檢視（不記錄進度）', LIMIT, async (t) => {
  const code = exampleFor('不同來源');
  assert.ok(code, '文件裡找不到不同來源的範例');
  const shellOrigin = /SHELL_ORIGIN\s*=\s*'([^']+)'/.exec(code)?.[1];
  assert.ok(shellOrigin && shellOrigin !== '*', '範例要有寫死的主程式來源');
  const s = setup(t, { readable: false });
  const raw = runExample(code, 'http://child.example');
  assert.notEqual(raw[0].target, 'http://child.example', '目標不能是子頁自己的來源');
  assert.notEqual(raw[0].target, '*', '不能為了省事寫 *');
  const sent = delivered(raw, shellOrigin);
  assert.equal(sent.length, 1, '主程式的來源就是範例裡寫的那個，要送得到');
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'http://child.example', data: sent[0].message })); };
  const instance = await s.mount({ url: 'http://child.example/demo/index.html', readyMessage: true, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000, '收到回報就不用等逾時');
});

test('文件範例（被隔離）：不知道主程式來源時寫 *，真的執行，主程式收到後判成只供檢視', LIMIT, async (t) => {
  const code = exampleFor('被隔離');
  assert.ok(code, '文件裡找不到被隔離的範例');
  const s = setup(t, { readable: false });
  const sent = delivered(runExample(code, 'null'), 'http://localhost');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].target, '*');
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'null', data: sent[0].message })); };
  const instance = await s.mount({ readyMessage: true, readyTimeoutMs: 5000 });
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t < 1000);
});

test('回報載入好了：來源是 \'null\' 但視窗不對：不算', LIMIT, async (t) => {
  const s = setup(t, { readable: false });
  s.clock.onSleep = (n) => { if (n === 2) s.pageWindow.fire('message', readyEvent(s, { origin: 'null', source: {} })); };
  assert.equal((await s.mount({ readyMessage: true, readyTimeoutMs: 1000 })).status, 'view-only');
});

test('回報載入好了：判定之後和卸載之後再收到：沒有作用，監聽已經拿掉', LIMIT, async (t) => {
  const s = setup(t);
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s));
  const instance = await done;
  assert.equal(messageListeners(s), 0, '判定之後監聽就拿掉');
  s.pageWindow.fire('message', readyEvent(s));
  assert.equal(instance.status, 'ready');
  await instance.unmount();
  s.pageWindow.fire('message', readyEvent(s));
  assert.equal(messageListeners(s), 0);
});

test('回報載入好了：掛載、卸載三次之後監聽數量是 0', LIMIT, async (t) => {
  for (let i = 0; i < 3; i += 1) {
    const s = setup(t);
    const done = s.mount({ readyMessage: true, readyWhen: () => false });
    assert.equal(messageListeners(s), 1, '掛載中聽一個');
    s.pageWindow.fire('message', readyEvent(s));
    const instance = await done;
    await instance.unmount();
    assert.equal(messageListeners(s), 0);
  }
});

test('回報載入好了：換層途中被取代（掛載被取消）：監聽拿掉', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyWhen: () => false });
  assert.equal(messageListeners(s), 1);
  s.abort.abort(new DOMException('superseded', 'AbortError'));
  await assert.rejects(done);
  assert.equal(messageListeners(s), 0);
  assert.equal(s.frame.removed, true);
});

test('回報載入好了：建立頁框之後、開始等之前掛載就失敗：範圍關閉時監聽也拿掉', LIMIT, async (t) => {
  const s = setup(t);
  Object.defineProperty(s.frame, 'src', { set() { throw new Error('設定網址失敗'); } });
  await assert.rejects(s.mount({ readyMessage: true }), /設定網址失敗/);
  await s.scope.close(); // 換層流程在掛載失敗後會關掉這次的範圍
  assert.equal(messageListeners(s), 0);
});

test('回報載入好了：頁框的視窗是空的、事件的來源視窗也是空的（來源 \'null\'、內容合格）：不算，等到逾時是只供檢視', LIMIT, async (t) => {
  const s = setup(t);
  s.state.noWindow = true; // 頁框還沒掛上或已經拿掉：contentWindow 是 null
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s, { source: null, origin: 'null' }));
  const instance = await done;
  assert.equal(instance.status, 'view-only');
  assert.ok(s.clock.t > 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：頁框的視窗是空的、事件沒有來源視窗（沒有這個欄位）：不算', LIMIT, async (t) => {
  const s = setup(t);
  s.state.noWindow = true;
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000 });
  const event = readyEvent(s, { origin: 'null' });
  delete event.source;
  s.pageWindow.fire('message', event);
  assert.equal((await done).status, 'view-only');
});

// ── 先收到驗不出文件的回報，後來同來源的文件才送相符的回報：兩個狀態不能同時留著 ──

// 第一次 load 之前：先收到來源 'null' 的回報（opaque），頁框換成讀得到的文件 A，A 送相符的回報（arrived）。
// failedWhen 對 A 丟錯一次（這一輪不下結論）；接著 A 重新載入成 B。afterReload：B 這時要做什麼
function beginOpaqueThenExact(t, { afterReload } = {}) {
  const s = setup(t, { autoLoad: false });
  const docA = s.win.document;
  const trace = [];
  let reloaded = false;
  s.clock.onSleep = () => {
    if (reloaded || !trace.includes('A throws')) return;
    reloaded = true;
    s.reload();
    trace.push('reload to B');
    afterReload?.(s, trace);
  };
  const done = s.mount({
    readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false,
    failedWhen: (win) => {
      if (win.document === docA) { if (!trace.includes('A throws')) { trace.push('A throws'); throw new Error('暫時的'); } return false; }
      trace.push('B checked');
      return false;
    },
  });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'null' })); // 驗不出是哪一份文件
  s.pageWindow.fire('message', readyEvent(s)); // A 自己的回報（來源相符、讀得到）
  s.frame.fire('load');
  return { s, done, trace };
}

test('回報載入好了：先收到驗不出文件的回報，再收到同來源文件的回報，那份文件重新載入成新文件：不沿用舊記號，新文件自己回報就緒', LIMIT, async (t) => {
  const x = beginOpaqueThenExact(t, { afterReload: (s) => s.pageWindow.fire('message', readyEvent(s)) });
  const result = await x.done;
  assert.ok(x.trace.includes('reload to B'), JSON.stringify(x.trace));
  assert.equal(result.status, 'ready', JSON.stringify(x.trace));
  assert.ok(x.s.clock.t <= 1000, `實際等了 ${x.s.clock.t}`);
});

test('回報載入好了：先收到驗不出文件的回報，再收到同來源文件的回報，那份文件重新載入成新文件、新文件沒回報：等新文件自己的判定，逾時才只供檢視', LIMIT, async (t) => {
  const x = beginOpaqueThenExact(t);
  const result = await x.done;
  assert.ok(x.trace.includes('B checked'), JSON.stringify(x.trace));
  assert.equal(result.status, 'view-only');
  assert.ok(x.s.clock.t > 1000, `不能一看到舊的 opaque 就放棄，實際等了 ${x.s.clock.t}`);
});

test('回報載入好了：先收到驗不出文件的回報，再收到同來源文件的回報，文件沒有換：照舊就緒', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyTimeoutMs: 1000, readyWhen: () => false });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'null' }));
  s.pageWindow.fire('message', readyEvent(s));
  s.frame.fire('load');
  assert.equal((await done).status, 'ready');
  assert.ok(s.clock.t <= 1000);
});

// ── 不管回報的先後，讀不到的子頁一律只供檢視 ──

const ORDERS = {
  '相符的來源先、\'null\' 後': ['http://localhost', 'null'],
  '\'null\' 先、相符的來源後': ['null', 'http://localhost'],
  '兩次都是相符的來源': ['http://localhost', 'http://localhost'],
  '兩次都是 \'null\'': ['null', 'null'],
};

for (const [label, origins] of Object.entries(ORDERS)) {
  test(`回報載入好了：讀不到子頁，兩次回報（${label}）：馬上只供檢視，不寫安全點`, LIMIT, async (t) => {
    const s = setup(t, { readable: false });
    s.clock.onSleep = (n) => {
      if (n === 2) for (const origin of origins) s.pageWindow.fire('message', readyEvent(s, { origin }));
    };
    const result = await s.mount({ readyMessage: true, readyWhen: () => true, readyTimeoutMs: 5000 });
    assert.equal(result.status, 'view-only');
    assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
    assert.equal(s.input.attached.length, 0, '讀不到子頁，沒有接輸入攔截');
  });
}

test('回報載入好了：只收到驗不出文件的回報（從來沒有相符的）、讀得到子頁：照舊馬上只供檢視', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 5000 });
  s.pageWindow.fire('message', readyEvent(s, { origin: 'null' }));
  s.frame.fire('load');
  const result = await done;
  assert.equal(result.status, 'view-only');
  assert.ok(s.clock.t < 1000, `實際等了 ${s.clock.t}`);
});

test('回報載入好了：相符的回報先到、之後才來驗不出文件的回報：照舊就緒，後來的不改結果', LIMIT, async (t) => {
  const s = setup(t, { autoLoad: false });
  const done = s.mount({ readyMessage: true, readyWhen: () => false, readyTimeoutMs: 1000 });
  s.pageWindow.fire('message', readyEvent(s));
  s.pageWindow.fire('message', readyEvent(s, { origin: 'null' }));
  s.frame.fire('load');
  assert.equal((await done).status, 'ready');
  assert.ok(s.clock.t <= 1000);
});
