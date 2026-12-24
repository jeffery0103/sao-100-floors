// 啟動時的登入這一步：出錯要有出口。純函式，不開頁面。
// 執行：node --test docs/shared/shell/tests/boot-login.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLoginStep, showLoginFailure, showStartupFailure } from '../boot-login.js';

const OPTS = { timeout: 5000 };

function world() {
  const calls = [];
  const errors = [];
  const w = {
    calls, errors,
    handoff: { begin: () => calls.push('begin'), handoff: () => calls.push('handoff'), cancel: () => calls.push('cancel') },
    session: { playerId: null },
    store: { remembered: [], remember(id) { this.remembered.push(id); } },
    ui: { error: (text, actions) => errors.push({ text, actions }) },
    log: { warnings: [], errorsLogged: [], warn: (...a) => w.log.warnings.push(a.join(' ')), error: (...a) => w.log.errorsLogged.push(a.join(' ')) },
    rejected: [],
    noteRejected: (to, status, reason) => w.rejected.push([to, status, reason]),
    opened: [],
    openUrl: (url) => w.opened.push(url),
  };
  return w;
}
const env = (w) => ({
  ui: w.ui, log: w.log, noteRejected: w.noteRejected, openUrl: w.openUrl,
  where: '80/yard', retryUrl: 'http://x/shell/index.html?floor=80', legacyUrl: 'http://x/floor-080/index.html', towerUrl: 'http://x/index.html',
});

test('登入成功：有交接、記住玩家名稱、回傳成功', OPTS, async () => {
  const w = world();
  const r = await runLoginStep({ handoff: w.handoff, launch: async () => ({ playerId: 'Player01' }), session: w.session, store: w.store, onFailure: () => assert.fail('不該走失敗') });
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(w.calls, ['begin', 'handoff']);
  assert.equal(w.session.playerId, 'Player01');
  assert.deepEqual(w.store.remembered, ['Player01']);
});

test('登入模組丟錯：取消交接、不交接、不記玩家名稱，通知失敗，回傳失敗', OPTS, async () => {
  const w = world();
  const failures = [];
  const err = new Error('登入壞了');
  const r = await runLoginStep({ handoff: w.handoff, launch: async () => { throw err; }, session: w.session, store: w.store, onFailure: (e) => failures.push(e) });
  assert.equal(r.ok, false);
  assert.equal(r.error, err);
  assert.deepEqual(w.calls, ['begin', 'cancel']);
  assert.deepEqual(failures, [err]);
  assert.equal(w.session.playerId, null);
  assert.deepEqual(w.store.remembered, []);
});

test('登入模組同步丟錯（不是 Promise）也一樣處理', OPTS, async () => {
  const w = world();
  const r = await runLoginStep({ handoff: w.handoff, launch: () => { throw new Error('同步壞了'); }, session: w.session, store: w.store, onFailure: () => {} });
  assert.equal(r.ok, false);
  assert.deepEqual(w.calls, ['begin', 'cancel']);
});

test('登入模組丟錯之後，通知失敗的函式自己丟錯：不往外丟，結果還是失敗', OPTS, async () => {
  const w = world();
  const r = await runLoginStep({ handoff: w.handoff, launch: async () => { throw new Error('登入壞了'); }, session: w.session, store: w.store, onFailure: () => { throw new Error('顯示也壞了'); } });
  assert.equal(r.ok, false);
});

test('登入失敗畫面：文字、記一筆、三顆按鈕各去對的地方', OPTS, () => {
  const w = world();
  showLoginFailure({ ...env(w), err: new Error('登入壞了') });
  assert.equal(w.errors.length, 1);
  assert.equal(w.errors[0].text, '登入畫面出了問題。');
  assert.deepEqual(w.errors[0].actions.map(([label]) => label), ['重試', '開原本的單層網址', '返回百層觀測塔']);
  assert.equal(w.log.errorsLogged.length, 1);
  assert.ok(w.log.errorsLogged[0].includes('登入壞了'));
  assert.equal(w.rejected.length, 1);
  assert.equal(w.rejected[0][0], '80/yard');
  assert.equal(w.rejected[0][1], 'login-failed');
  w.errors[0].actions[0][1]();
  w.errors[0].actions[1][1]();
  w.errors[0].actions[2][1]();
  assert.deepEqual(w.opened, ['http://x/shell/index.html?floor=80', 'http://x/floor-080/index.html', 'http://x/index.html']);
});

test('登入失敗畫面：記錄或顯示的函式丟錯也不往外丟', OPTS, () => {
  const w = world();
  w.noteRejected = () => { throw new Error('記錄壞了'); };
  assert.doesNotThrow(() => showLoginFailure({ ...env(w), noteRejected: w.noteRejected, err: new Error('x') }));
  assert.equal(w.errors.length, 1, '記錄壞了也要顯示出口');
  const bad = world();
  bad.ui.error = () => { throw new Error('畫面壞了'); };
  assert.doesNotThrow(() => showLoginFailure({ ...env(bad), err: new Error('x') }));
});

test('啟動兜底：顯示「啟動時出了問題。」加「重試」和「返回百層觀測塔」，兩顆都去對的地方', OPTS, () => {
  const w = world();
  showStartupFailure({ ...env(w), err: new Error('沒人接的錯') });
  assert.equal(w.errors.length, 1);
  assert.equal(w.errors[0].text, '啟動時出了問題。');
  assert.deepEqual(w.errors[0].actions.map(([label]) => label), ['重試', '返回百層觀測塔']);
  assert.ok(w.log.errorsLogged[0].includes('沒人接的錯'));
  w.errors[0].actions[0][1]();
  w.errors[0].actions[1][1]();
  assert.deepEqual(w.opened, ['http://x/shell/index.html?floor=80', 'http://x/index.html']);
});

test('啟動兜底：自己出錯（記錄、顯示都壞、連錯誤不是 Error）也不再往外丟', OPTS, () => {
  const w = world();
  w.log.error = () => { throw new Error('記錄壞了'); };
  w.ui.error = () => { throw new Error('畫面壞了'); };
  assert.doesNotThrow(() => showStartupFailure({ ...env(w), err: 'not an error' }));
  assert.doesNotThrow(() => showStartupFailure({ err: new Error('什麼環境都沒有') }));
});

test('「重試」：有給 reload 就重新載入這一頁，不走前往網址；reload 丟錯也不往外丟', OPTS, () => {
  for (const show of [showLoginFailure, showStartupFailure]) {
    const opened = []; let reloads = 0; let actions = [];
    show({ ui: { error: (_text, list) => { actions = list; } }, openUrl: (u) => opened.push(u), reload: () => { reloads += 1; }, retryUrl: 'RETRY', legacyUrl: 'LEGACY', towerUrl: 'TOWER', err: new Error('x') });
    const [label, run] = actions[0];
    assert.equal(label, '重試');
    run();
    assert.equal(reloads, 1);
    assert.deepEqual(opened, []);
    show({ ui: { error: (_text, list) => { actions = list; } }, openUrl: (u) => opened.push(u), reload: () => { throw new Error('壞了'); }, retryUrl: 'RETRY', towerUrl: 'TOWER', err: new Error('x') });
    assert.doesNotThrow(() => actions[0][1]());
  }
});

// 頁面入口直接測不到，用原始碼確認這三處接線還在：拿掉任何一處，玩家就會停在空白畫面或被帶去錯的地方
test('頁面入口的接線：登入失敗就結束啟動、啟動有最後一道兜底、重試是重新載入這一頁', OPTS, () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.match(source, /const login = await runLoginStep\(/);
  assert.match(source, /if \(!login\.ok\) return;/);
  assert.match(source, /boot\(\)\.catch\(\(err\) => showStartupFailure\(/);
  assert.equal(source.match(/reload: \(\) => location\.reload\(\)/g)?.length, 2, '登入失敗和啟動兜底的「重試」都要是重新載入這一頁');
  assert.doesNotMatch(source, /^boot\(\);$/m);
});

// ---- 登入失敗時：交接要求把這一次登入留下的元素設成 inert、錯誤畫面要求蓋到最上面 ----
test('登入失敗：取消交接時要求把這一次登入留下的元素設成 inert', OPTS, async () => {
  const seen = [];
  const handoff = { begin() {}, handoff: () => seen.push('handoff'), cancel: (...a) => seen.push(['cancel', ...a]) };
  await runLoginStep({ handoff, launch: async () => { throw new Error('x'); }, session: { playerId: null }, store: { remember() {} }, onFailure() {} });
  assert.deepEqual(seen, [['cancel', { inert: true }]]);
});

test('登入成功：不取消、不要求 inert', OPTS, async () => {
  const seen = [];
  const handoff = { begin() {}, handoff: () => seen.push('handoff'), cancel: (...a) => seen.push(['cancel', ...a]) };
  await runLoginStep({ handoff, launch: async () => ({ playerId: 'P' }), session: { playerId: null }, store: { remember() {} }, onFailure() {} });
  assert.deepEqual(seen, ['handoff']);
});

test('登入失敗畫面和啟動兜底：都要求蓋到最上面', OPTS, () => {
  for (const show of [showLoginFailure, showStartupFailure]) {
    const w = world();
    const given = [];
    show({ ...env(w), ui: { error: (...a) => given.push(a) }, err: new Error('x') });
    assert.equal(given.length, 1);
    assert.deepEqual(given[0][2], { top: true });
  }
});

// ---- 錯誤值轉不成文字：診斷至少要留一筆，錯誤畫面照常 ----
const hostile = () => {
  const noProto = Object.create(null);
  const badToString = { toString() { throw new Error('toString 壞了'); } };
  const badStack = new Error('有問題的堆疊');
  Object.defineProperty(badStack, 'stack', { get() { throw new Error('stack 壞了'); } });
  const badMessage = Object.create(Error.prototype);
  Object.defineProperty(badMessage, 'message', { get() { throw new Error('message 壞了'); } });
  return [['Object.create(null)', noProto], ['toString 會丟錯的物件', badToString], ['stack 會丟錯的 Error', badStack], ['message 會丟錯的 Error', badMessage], ['undefined', undefined], ['null', null]];
};

test('登入失敗畫面：錯誤值轉不成文字，錯誤畫面照常、記錄有一筆、記了被拒絕', OPTS, () => {
  for (const [name, err] of hostile()) {
    const w = world();
    assert.doesNotThrow(() => showLoginFailure({ ...env(w), err }), name);
    assert.equal(w.errors.length, 1, `${name}：錯誤畫面照常`);
    assert.equal(w.log.errorsLogged.length, 1, `${name}：記錄有一筆`);
    assert.match(w.log.errorsLogged[0], /登入畫面出錯/, name);
    assert.equal(w.rejected.length, 1, `${name}：noteRejected 有被呼叫`);
    assert.equal(w.rejected[0][1], 'login-failed', name);
    assert.equal(typeof w.rejected[0][2], 'string', name);
  }
});

test('啟動兜底：錯誤值轉不成文字，錯誤畫面照常、記錄有一筆', OPTS, () => {
  for (const [name, err] of hostile()) {
    const w = world();
    assert.doesNotThrow(() => showStartupFailure({ ...env(w), err }), name);
    assert.equal(w.errors.length, 1, `${name}：錯誤畫面照常`);
    assert.equal(w.log.errorsLogged.length, 1, `${name}：記錄有一筆`);
    assert.match(w.log.errorsLogged[0], /啟動時出錯/, name);
  }
});

test('錯誤值轉不成文字時，記錄裡寫一句固定的說明；轉得成的照舊（Error 用堆疊、其他用字串）', OPTS, () => {
  const w = world();
  showLoginFailure({ ...env(w), err: Object.create(null) });
  assert.match(w.log.errorsLogged[0], /錯誤內容無法顯示/);
  assert.match(w.rejected[0][2], /錯誤內容無法顯示/);
  const ok = world();
  showLoginFailure({ ...env(ok), err: new Error('正常的錯') });
  assert.ok(ok.log.errorsLogged[0].includes('正常的錯'));
  const text = world();
  showLoginFailure({ ...env(text), err: '一段文字' });
  assert.ok(text.log.errorsLogged[0].includes('一段文字'));
});

// ---- 登入出錯畫面的「開原本的單層網址」：樓層宣告了略過登入的參數才加 ----
import * as bootLogin from '../boot-login.js';

const legacyUrlSkippingLogin = (...a) => bootLogin.legacyUrlSkippingLogin(...a);

const LEGACY = 'https://example.test/docs/demos/floor-080/index.html';

test('單層網址加略過登入的參數：沒有宣告（undefined、null、空物件）時網址逐字元不變', OPTS, () => {
  for (const url of [LEGACY, `${LEGACY}?a=1#frag`, `${LEGACY}?a=%20b`, 'not a url', '']) {
    for (const params of [undefined, null, {}]) {
      assert.equal(legacyUrlSkippingLogin(url, params), url, `${url} / ${JSON.stringify(params)}`);
    }
  }
});

test('單層網址加略過登入的參數：一般情況', OPTS, () => {
  assert.equal(legacyUrlSkippingLogin(LEGACY, { linkstart: '0' }), `${LEGACY}?linkstart=0`);
  assert.equal(legacyUrlSkippingLogin(LEGACY, { nolinkstart: '1', x: 'y' }), `${LEGACY}?nolinkstart=1&x=y`);
});

test('單層網址加略過登入的參數：原網址已經有別的參數，保留、新的接在後面', OPTS, () => {
  assert.equal(legacyUrlSkippingLogin(`${LEGACY}?floor=80&dev=1`, { linkstart: '0' }), `${LEGACY}?floor=80&dev=1&linkstart=0`);
});

test('單層網址加略過登入的參數：原網址已經有同名參數，換成宣告的值，不會變成兩個', OPTS, () => {
  const out = new URL(legacyUrlSkippingLogin(`${LEGACY}?linkstart=1&a=2&linkstart=3`, { linkstart: '0' }));
  assert.deepEqual(out.searchParams.getAll('linkstart'), ['0']);
  assert.equal(out.searchParams.get('a'), '2');
});

test('單層網址加略過登入的參數：# 後面的部分保留', OPTS, () => {
  assert.equal(legacyUrlSkippingLogin(`${LEGACY}#review-fragment`, { linkstart: '0' }), `${LEGACY}?linkstart=0#review-fragment`);
  assert.equal(legacyUrlSkippingLogin(`${LEGACY}?a=1#x=y`, { linkstart: '0' }), `${LEGACY}?a=1&linkstart=0#x=y`);
});

test('單層網址加略過登入的參數：鍵和值裡需要編碼的字元交給 URL 處理', OPTS, () => {
  const out = new URL(legacyUrlSkippingLogin(LEGACY, { 'a b': 'c&d=e#f', '中文': '值' }));
  assert.equal(out.searchParams.get('a b'), 'c&d=e#f');
  assert.equal(out.searchParams.get('中文'), '值');
  assert.equal(out.hash, '', '值裡的 # 不能變成片段');
});

test('單層網址加略過登入的參數：網址不是完整網址、或參數的形狀怪，不丟錯、網址不變', OPTS, () => {
  assert.equal(legacyUrlSkippingLogin('../demos/floor-080/index.html', { linkstart: '0' }), '../demos/floor-080/index.html');
  for (const params of ['linkstart=0', 5, true, ['linkstart', '0']]) {
    assert.doesNotThrow(() => legacyUrlSkippingLogin(LEGACY, params));
  }
});

// 參數物件自己讀不出來（會丟錯的 getter、代理）：這支函式不往外丟，原樣回傳網址
const HOSTILE_PARAMS = {
  '值是會丟錯的 getter': () => ({ get linkstart() { throw new Error('讀不得'); } }),
  '另一個鍵的值會丟錯，前面的鍵是好的': () => ({ ok: '1', get boom() { throw new Error('讀不得'); } }),
  'ownKeys 會丟錯的代理': () => new Proxy({}, { ownKeys() { throw new Error('列不得'); } }),
  'get 會丟錯的代理': () => new Proxy({ linkstart: '0' }, { get() { throw new Error('讀不得'); } }),
  'getOwnPropertyDescriptor 會丟錯的代理': () => new Proxy({ linkstart: '0' }, { getOwnPropertyDescriptor() { throw new Error('讀不得'); } }),
  '已經撤銷的代理': () => { const r = Proxy.revocable({}, {}); r.revoke(); return r.proxy; },
};

for (const [label, make] of Object.entries(HOSTILE_PARAMS)) {
  test(`單層網址加略過登入的參數：參數物件讀不出來（${label}）：不丟錯，原樣回傳網址`, OPTS, () => {
    let out;
    assert.doesNotThrow(() => { out = legacyUrlSkippingLogin(LEGACY, make()); });
    assert.equal(out, LEGACY);
    assert.equal(legacyUrlSkippingLogin(`${LEGACY}?a=1#frag`, make()), `${LEGACY}?a=1#frag`);
  });
}

test('單層網址加略過登入的參數：值是 getter 但讀得出來：照常加上', OPTS, () => {
  assert.equal(legacyUrlSkippingLogin(LEGACY, { get linkstart() { return '0'; } }), `${LEGACY}?linkstart=0`);
});

test('單層網址加略過登入的參數：參數的形狀怪（字串、數字、布林、陣列）：網址逐字元不變，不會把字串的字元當成參數', OPTS, () => {
  for (const params of ['linkstart=0', 5, true, ['linkstart', '0'], () => ({ linkstart: '0' })]) {
    assert.equal(legacyUrlSkippingLogin(LEGACY, params), LEGACY, String(params));
  }
});

test('單層網址加略過登入的參數：沒有可加的參數時，連會被 URL 正規化改掉的網址也逐字元不變', OPTS, () => {
  const odd = 'HTTPS://Example.test:443/docs/a/../floor-080/index.html?x=%7e';
  for (const params of [{}, { a: '' }, { '': 'v' }, { a: 5 }, { a: null }]) {
    assert.equal(legacyUrlSkippingLogin(odd, params), odd, JSON.stringify(params));
  }
});
