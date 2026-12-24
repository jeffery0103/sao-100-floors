// 交給共用存檔的頻道是包過一層的：指定 onmessage 這類屬性要寫進真正的頻道，讀回來是同一個值；
// postMessage 不能被外面換掉（「有保存才送」的把關不能繞過）。
// 假頻道的屬性做得像原生的：this 不是真正的頻道就丟錯。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/save-channel-props.test.mjs

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { memoryAdapter, openSave } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);

const opened = [];
after(() => { for (const s of opened) s.close?.(); });

// 像原生頻道：屬性和方法都檢查 this，換了對象就丟 TypeError（私有欄位的存取）
class NativeLike {
  #handler = null;
  #errorHandler = null;
  #listeners = new Set();
  #posted = [];
  get onmessage() { return this.#handler; }
  set onmessage(fn) { this.#handler = fn; }
  get onmessageerror() { return this.#errorHandler; }
  set onmessageerror(fn) { this.#errorHandler = fn; }
  get name() { this.#posted; return 'native-like'; }
  addEventListener(type, h) { if (type === 'message') this.#listeners.add(h); }
  removeEventListener(type, h) { if (type === 'message') this.#listeners.delete(h); }
  postMessage(data) { this.#posted.push(data); }
  close() { this.#listeners.clear(); }
  get posted() { return [...this.#posted]; }
  get listenerCount() { return this.#listeners.size; }
  deliver(data) {
    this.#handler?.({ data });
    for (const h of [...this.#listeners]) h({ data });
  }
  deliverError(data) { this.#errorHandler?.({ data }); }
}

function makeService(options = {}) {
  const calls = [];
  const open = (o) => { calls.push(o); return openSave(o); };
  const save = createSaveService({ channel: null, handle: () => 'Tester', open, log: { warn() {} }, ...options });
  opened.push(save);
  return { save, calls };
}

// 讓服務開一層，拿到交給共用存檔的那個頻道
async function gatedOf(options) {
  const made = makeService(options);
  await made.save.commitTravel(80, 'town', 'gate');
  return { ...made, gated: made.calls[0].channel };
}

t('指定 onmessage 不丟錯；別的分頁送訊息來時那個函式被呼叫', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  const got = [];
  const fn = (e) => got.push(e.data);
  assert.doesNotThrow(() => { gated.onmessage = fn; });
  real.deliver('hi');
  assert.deepEqual(got, ['hi']);
});

t('值寫進真正的頻道，不是留在包的那一層；讀回來是同一個函式', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  const fn = () => {};
  gated.onmessage = fn;
  assert.equal(real.onmessage, fn);
  assert.equal(gated.onmessage, fn);
  // 從真正的頻道那頭換掉，包的這頭也讀得到
  const other = () => {};
  real.onmessage = other;
  assert.equal(gated.onmessage, other);
});

t('onmessageerror 一樣；設成 null 會清掉', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  const got = [];
  const fn = (e) => got.push(e.data);
  assert.doesNotThrow(() => { gated.onmessageerror = fn; });
  assert.equal(real.onmessageerror, fn);
  real.deliverError('bad');
  assert.deepEqual(got, ['bad']);
  gated.onmessageerror = null;
  assert.equal(real.onmessageerror, null);
  assert.equal(gated.onmessageerror, null);
  gated.onmessage = () => {};
  gated.onmessage = null;
  assert.equal(real.onmessage, null);
});

t('指定 onmessage 和用 addEventListener 掛的監聽各自都收得到', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  const viaProp = [];
  const viaListener = [];
  gated.onmessage = (e) => viaProp.push(e.data);
  const l = (e) => viaListener.push(e.data);
  gated.addEventListener('message', l);
  real.deliver(1);
  gated.removeEventListener('message', l);
  real.deliver(2);
  assert.deepEqual(viaProp, [1, 2]);
  assert.deepEqual(viaListener, [1]);
});

t('讀方法、讀 name 仍然正常；同一個方法讀兩次是同一個函式', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  assert.equal(gated.name, 'native-like');
  assert.equal(gated.addEventListener, gated.addEventListener);
  assert.equal(gated.postMessage, gated.postMessage);
  assert.doesNotThrow(() => gated.close());
});

t('postMessage 不能被換掉：寫了不丟錯、不生效，訊息照樣只在有保存時送到真正的頻道', async () => {
  const real = new NativeLike();
  const { gated } = await gatedOf({ adapter: memoryAdapter(), channel: real });
  const spy = [];
  const mine = (d) => spy.push(d);
  assert.doesNotThrow(() => { gated.postMessage = mine; });
  assert.notEqual(gated.postMessage, mine);
  const before = real.posted.length;
  gated.postMessage('after');
  assert.deepEqual(spy, []);
  assert.equal(real.posted.length, before + 1);
  assert.equal(real.posted.at(-1), 'after');
});

t('換不掉 postMessage：改存記憶體之後，想換掉它也繞不過「不送」', async () => {
  const real = new NativeLike();
  const failing = {
    map: new Map(),
    async read() { throw new Error('讀不到'); },
    async update() { throw new Error('寫不進'); },
  };
  const { save, calls } = makeService({ adapter: failing, channel: real });
  await save.commitTravel(80, 'town', 'gate');
  const gated = calls[0].channel;
  const before = real.posted.length;
  const direct = [];
  gated.postMessage = (d) => direct.push(d);
  gated.postMessage('x');
  assert.equal(real.posted.length, before, '沒保存就不送');
  assert.deepEqual(direct, [], '外面換的函式也不會被呼叫');
});

t('傳進來的頻道是 null：每一層還是拿到 null', async () => {
  const { calls, save } = makeService({ adapter: memoryAdapter(), channel: null });
  await save.commitTravel(80, 'town', 'gate');
  assert.equal(calls[0].channel, null);
});

t('真的 BroadcastChannel：指定 onmessage 不丟錯，別的連線送來時被呼叫', async (ctx) => {
  if (typeof globalThis.BroadcastChannel !== 'function') return ctx.skip('這個環境沒有 BroadcastChannel');
  const { save, gated } = await gatedOf({ adapter: memoryAdapter(), channel: undefined });
  const peer = new globalThis.BroadcastChannel('aincrad-shell-trial');
  try {
    const got = new Promise((resolve) => {
      assert.doesNotThrow(() => { gated.onmessage = (e) => resolve(e.data); });
    });
    peer.postMessage('from-peer');
    assert.equal(await got, 'from-peer');
  } finally {
    peer.close();
    save.close();
  }
});
