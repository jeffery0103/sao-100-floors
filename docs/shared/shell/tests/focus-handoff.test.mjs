// 登入畫面消失前後的焦點交接，和關選單時把焦點還給場景。
// 只用 Node 內建測試；文件、觀察器和計時器都是假的，真的瀏覽器裡的時間順序驗不到。
// 執行：node --test docs/shared/shell/tests/focus-handoff.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../focus-handoff.js');

// ---- 假物件 ----
function makeEl(className = '', parent = null) {
  const el = {
    nodeType: 1, className, isConnected: true, kids: [],
    contains(n) { return n === el || el.kids.some((k) => k === n || k.contains?.(n)); },
    closest(selector) {
      for (let n = el; n; n = n.parent) if (selector.startsWith('.') && n.className.split(' ').includes(selector.slice(1))) return n;
      return null;
    },
    parent,
  };
  parent?.kids.push(el);
  return el;
}

class FakeObserver {
  static all = [];
  constructor(callback) { this.callback = callback; this.records = []; this.observing = false; FakeObserver.all.push(this); }
  observe() { this.observing = true; }
  disconnect() { this.observing = false; }
  takeRecords() { const r = this.records; this.records = []; return r; }
}

function setup({ owner = 'scene', blocked = false, sceneFocused = false, limitMs } = {}) {
  FakeObserver.all = [];
  const state = { owner, blocked, sceneFocused, focusCalls: 0, warns: [], focusError: null };
  const listeners = [];
  const body = makeEl('body');
  const doc = {
    body, activeElement: body,
    addEventListener(type, fn, capture) { listeners.push({ type, fn, capture }); },
    removeEventListener(type, fn) { const i = listeners.findIndex((l) => l.type === type && l.fn === fn); if (i >= 0) listeners.splice(i, 1); },
    querySelectorAll: () => body.kids.filter((k) => k.className.split(' ').includes('sao-ls-overlay')),
  };
  const timers = [];
  const env = {
    doc,
    Observer: FakeObserver,
    getOwner: () => state.owner,
    isBlocked: () => state.blocked,
    sceneHasFocus: () => state.sceneFocused,
    focusScene: () => { state.focusCalls++; if (state.focusError) throw state.focusError; },
    warn: (...a) => state.warns.push(a),
    setTimer: (fn, ms) => { timers.push({ fn, ms, cleared: false }); return timers.length - 1; },
    clearTimer: (id) => { if (timers[id]) timers[id].cleared = true; },
    ...(limitMs ? { limitMs } : {}),
  };
  const observer = () => FakeObserver.all.at(-1);
  // 觀察器的回呼平常是微任務才送到；測試手動送
  const deliver = (records) => observer().callback(records);
  const addOverlay = (className = 'sao-ls-overlay') => {
    const el = makeEl(className, body);
    observer().records.push({ addedNodes: [el], removedNodes: [] });
    return el;
  };
  const removeOverlay = (el) => {
    el.isConnected = false;
    body.kids.splice(body.kids.indexOf(el), 1);
    doc.activeElement = body;
    deliver([{ addedNodes: [], removedNodes: [el] }]);
  };
  const focusin = (target) => {
    doc.activeElement = target;
    for (const l of [...listeners]) if (l.type === 'focusin') l.fn({ target });
  };
  const pendingTimers = () => timers.filter((t) => !t.cleared);
  return { env, state, doc, body, listeners, timers, pendingTimers, observer, deliver, addOverlay, removeOverlay, focusin };
}

const started = async (options) => {
  const { createLoginHandoff } = await load();
  const s = setup(options);
  const handoff = createLoginHandoff(s.env);
  handoff.begin();
  return { ...s, handoff };
};

// ---- 登入畫面消失前後 ----
test('登入完成後焦點被登入畫面裡的欄位搶走、擁有者是場景：把焦點交回場景', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.deliver(s.observer().takeRecords());
  const input = makeEl('sao-ls-login-input', overlay);
  s.handoff.handoff();
  s.focusin(input);
  assert.equal(s.state.focusCalls, 1);
});

test('登入畫面移除時焦點掉在 BODY、擁有者是場景：把焦點交回場景', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.handoff.handoff();
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 1);
});

test('登入畫面移除時焦點本來就在場景容器裡：不重複呼叫', async () => {
  const s = await started({ sceneFocused: true });
  const overlay = s.addOverlay();
  s.handoff.handoff();
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 0);
});

test('擁有者不是場景（選單、換層、啟動中）：焦點進登入畫面和移除時都不呼叫', async () => {
  for (const owner of ['menu', 'travel', 'boot']) {
    const s = await started({ owner });
    const overlay = s.addOverlay();
    s.handoff.handoff();
    s.focusin(makeEl('x', overlay));
    s.removeOverlay(overlay);
    assert.equal(s.state.focusCalls, 0, owner);
  }
});

test('錯誤畫面蓋著、選單開著（isBlocked）：不呼叫', async () => {
  const s = await started({ blocked: true });
  const overlay = s.addOverlay();
  s.handoff.handoff();
  s.focusin(makeEl('x', overlay));
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 0);
});

test('換層還沒完成（擁有者是換層）時登入畫面就移除：看守拆掉，之後場景拿到操作也不搶', async () => {
  const s = await started({ owner: 'travel' });
  const overlay = s.addOverlay();
  s.handoff.handoff();
  s.removeOverlay(overlay);
  s.state.owner = 'scene';
  s.focusin(makeEl('sao-ls-login-input', makeEl('sao-ls-overlay')));
  assert.equal(s.state.focusCalls, 0);
});

test('登入畫面移除後看守已經拆掉：監聽、觀察器、計時器都收掉，之後焦點怎麼變都不呼叫', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.handoff.handoff();
  assert.equal(s.listeners.length, 1);
  assert.ok(s.pendingTimers().length >= 1);
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 1);
  assert.deepEqual(s.listeners, []);
  assert.equal(s.observer().observing, false);
  assert.deepEqual(s.pendingTimers(), []);
  s.focusin(makeEl('sao-ls-login-input', makeEl('sao-ls-overlay')));
  s.deliver([{ addedNodes: [], removedNodes: [overlay] }]);
  assert.equal(s.state.focusCalls, 1);
});

test('超過上限時間看守自己拆掉（預設 5 秒），之後不再呼叫', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.handoff.handoff();
  const timer = s.pendingTimers().at(-1);
  assert.equal(timer.ms, 5000);
  timer.fn();
  assert.deepEqual(s.listeners, []);
  assert.equal(s.observer().observing, false);
  s.focusin(makeEl('sao-ls-login-input', overlay));
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 0);
});

test('上限時間可以換', async () => {
  const s = await started({ limitMs: 1200 });
  s.addOverlay();
  s.handoff.handoff();
  assert.equal(s.pendingTimers().at(-1).ms, 1200);
});

test('場景的 focus() 丟錯：只記警告，不往外丟，看守照常運作到移除', async () => {
  const s = await started();
  s.state.focusError = new Error('壞了');
  const overlay = s.addOverlay();
  s.handoff.handoff();
  assert.doesNotThrow(() => s.focusin(makeEl('sao-ls-login-input', overlay)));
  assert.equal(s.state.warns.length, 1);
  assert.doesNotThrow(() => s.removeOverlay(overlay));
  assert.equal(s.state.warns.length, 2);
  assert.deepEqual(s.listeners, []);
});

test('慢慢登入：登入完成時沒有晚到的聚焦，焦點本來就在場景上 → 一次都不呼叫，看守照樣在移除時收掉', async () => {
  const s = await started({ sceneFocused: true });
  const overlay = s.addOverlay();
  s.handoff.handoff();
  s.removeOverlay(overlay);
  assert.equal(s.state.focusCalls, 0);
  assert.deepEqual(s.listeners, []);
  assert.deepEqual(s.pendingTimers(), []);
});

test('登入完成時登入畫面已經不在頁面上：不啟動看守', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.removeOverlay(overlay);
  s.handoff.handoff();
  assert.deepEqual(s.listeners, []);
  assert.deepEqual(s.pendingTimers(), []);
  assert.equal(s.state.focusCalls, 0);
});

test('沒有登入畫面的路（沒有任何元素加進頁面）：不啟動看守，觀察器收掉', async () => {
  const s = await started();
  s.handoff.handoff();
  assert.deepEqual(s.listeners, []);
  assert.deepEqual(s.pendingTimers(), []);
  assert.equal(s.observer().observing, false);
});

test('觀察器的紀錄還沒送到時，登入完成也看得到剛加進來的登入畫面', async () => {
  const s = await started();
  const overlay = s.addOverlay(); // 紀錄還在觀察器裡，回呼沒跑
  s.handoff.handoff();
  s.focusin(makeEl('sao-ls-login-input', overlay));
  assert.equal(s.state.focusCalls, 1);
});

test('登入畫面是登入期間加進頁面的元素，不靠類別名稱；名稱不同照樣認得', async () => {
  const s = await started();
  const overlay = s.addOverlay('some-renamed-login-screen');
  s.handoff.handoff();
  s.focusin(makeEl('field', overlay));
  assert.equal(s.state.focusCalls, 1);
});

test('別的元素拿到焦點（不是登入期間加進來的）：不呼叫', async () => {
  const s = await started();
  s.addOverlay();
  s.handoff.handoff();
  s.focusin(makeEl('scene-canvas', makeEl('scene-host')));
  assert.equal(s.state.focusCalls, 0);
});

test('類別名稱是輔助：觀察器沒抓到、但有登入畫面的類別名稱，也認得', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.handoff.handoff();
  const stray = makeEl('sao-ls-overlay', s.body); // 沒經過觀察器
  s.focusin(makeEl('sao-ls-login-input', stray));
  assert.equal(s.state.focusCalls, 1);
  void overlay;
});

test('begin 之前就在頁面上的元素不算登入畫面', async () => {
  const { createLoginHandoff } = await load();
  const s = setup();
  const earlier = makeEl('shell-toast', s.body);
  const handoff = createLoginHandoff(s.env);
  handoff.begin();
  const overlay = s.addOverlay();
  handoff.handoff();
  s.focusin(earlier);
  assert.equal(s.state.focusCalls, 0);
  s.focusin(makeEl('x', overlay));
  assert.equal(s.state.focusCalls, 1);
});

test('登入失敗或取消：cancel 把觀察器和看守都收掉', async () => {
  const s = await started();
  s.addOverlay();
  s.handoff.cancel();
  assert.equal(s.observer().observing, false);
  s.handoff.handoff();
  assert.deepEqual(s.listeners, []);
  assert.doesNotThrow(() => s.handoff.cancel());
});

test('看守啟動後 cancel：監聽和計時器都收掉', async () => {
  const s = await started();
  s.addOverlay();
  s.handoff.handoff();
  s.handoff.cancel();
  assert.deepEqual(s.listeners, []);
  assert.deepEqual(s.pendingTimers(), []);
});

// ---- 關選單 ----
function menuSetup({ open = true, focusError = null } = {}) {
  const calls = [];
  const warns = [];
  const ui = {
    menuOpen: open,
    closeMenu() { calls.push('ui.closeMenu'); this.menuOpen = false; },
    toast: (text) => calls.push(`toast:${text}`),
  };
  const input = { setOwner: (...a) => calls.push(`owner:${a.join(',')}`) };
  const focusScene = () => { calls.push('focus'); if (focusError) throw focusError; };
  return { ui, input, focusScene, warn: (...a) => warns.push(a), calls, warns };
}

test('關選單：照順序收選單、交還操作、聚焦場景、提示', async () => {
  const { closeSystemMenu } = await load();
  const m = menuSetup();
  assert.equal(closeSystemMenu(m), true);
  assert.deepEqual(m.calls, ['ui.closeMenu', 'owner:scene,menu-close', 'focus', 'toast:點一下畫面就能繼續操作']);
  assert.deepEqual(m.warns, []);
});

test('關選單：場景的 focus() 丟錯，只記警告，選單照常關、操作照常交回、提示照常出現', async () => {
  const { closeSystemMenu } = await load();
  const m = menuSetup({ focusError: new Error('壞了') });
  assert.doesNotThrow(() => closeSystemMenu(m));
  assert.deepEqual(m.calls, ['ui.closeMenu', 'owner:scene,menu-close', 'focus', 'toast:點一下畫面就能繼續操作']);
  assert.equal(m.warns.length, 1);
});

test('關選單：選單沒開就什麼都不做', async () => {
  const { closeSystemMenu } = await load();
  const m = menuSetup({ open: false });
  assert.equal(closeSystemMenu(m), false);
  assert.deepEqual(m.calls, []);
});

// ---- 登入失敗：cancel({ inert: true }) 讓這一次登入留下的元素不再接收操作 ----
test('cancel 不帶選項：只收掉看守，不動任何元素', async () => {
  const s = await started();
  const overlay = s.addOverlay();
  s.handoff.cancel();
  assert.equal(overlay.inert, undefined);
});

test('cancel({ inert: true })：紀錄還沒送到（同步失敗）也找得到這一次登入加進來的元素', async () => {
  const s = await started();
  const overlay = s.addOverlay(); // 紀錄還在觀察器裡，沒有 deliver
  s.handoff.cancel({ inert: true });
  assert.equal(overlay.inert, true);
  assert.equal(s.observer().observing, false, '看守照樣收掉');
});

test('cancel({ inert: true })：紀錄已經送到的元素也處理，一個都不漏', async () => {
  const s = await started();
  const a = s.addOverlay();
  s.deliver(s.observer().takeRecords());
  const b = s.addOverlay('other');
  s.handoff.cancel({ inert: true });
  assert.equal(a.inert, true);
  assert.equal(b.inert, true);
});

test('cancel({ inert: true })：登入開始之前頁面上就有的元素、已經不在頁面上的元素，都不動', async () => {
  const s = await started();
  const preexisting = makeEl('sao-ls-overlay', s.body); // 沒進觀察器的紀錄
  const gone = s.addOverlay();
  gone.isConnected = false;
  s.handoff.cancel({ inert: true });
  assert.equal(preexisting.inert, undefined, '類別名稱一樣也不能動');
  assert.equal(gone.inert, undefined);
});

test('cancel({ inert: true })：設 inert 丟錯（不支援）時不丟錯，其他元素照做', async () => {
  const s = await started();
  const bad = s.addOverlay();
  Object.defineProperty(bad, 'inert', { set() { throw new Error('不支援'); }, get() { return undefined; } });
  const good = s.addOverlay();
  assert.doesNotThrow(() => s.handoff.cancel({ inert: true }));
  assert.equal(good.inert, true);
});

test('cancel({ inert: true })：還沒 begin、或已經交接／取消過，不丟錯也不亂動', async () => {
  const { createLoginHandoff } = await load();
  const s = setup();
  const idle = createLoginHandoff(s.env);
  assert.doesNotThrow(() => idle.cancel({ inert: true }));
  const t = await started();
  const overlay = t.addOverlay();
  t.handoff.handoff(); // 登入成功：進入看守
  t.handoff.cancel({ inert: true });
  assert.equal(overlay.inert, undefined, '登入成功之後的取消不能把正常的登入畫面設成 inert');
});
