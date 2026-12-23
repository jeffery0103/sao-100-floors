// 嵌入舊頁模組：就緒狀態、載入失敗、取消和卸載。
// 框架、文件和時鐘全部用假的，不開瀏覽器，也不真的等。

import test from 'node:test';
import assert from 'node:assert/strict';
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
    get contentWindow() {
      if (state.readable) return win;
      return { get document() { throw new Error('跨來源'); } };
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
    fire(type) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ type }); },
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
  return { win, frame, doc, attrs, listeners, clock, input, splashes, abort, scope, mount, state, warnings, reload, ui, menuState, menuChange, pageWindow };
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
