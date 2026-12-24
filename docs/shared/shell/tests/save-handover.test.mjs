// 儲存出問題、整個分頁改存記憶體之後：匯出結果的「有沒有保存」要和服務一致，也不再通知其他分頁。
// 用會故意失敗的假後端和假頻道，不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/save-handover.test.mjs

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { memoryAdapter, openSave } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);

const opened = [];
after(() => { for (const s of opened) s.close?.(); });

// 每一次讀、寫都失敗的後端（模擬資料庫打不開）；failWrite 是只讓第幾次寫入失敗
function flakyAdapter({ always = false, failWrite = [] } = {}) {
  const base = memoryAdapter();
  const a = {
    map: base.map, writes: 0,
    async read(key) { if (always) throw new Error('讀不到'); return base.read(key); },
    async update(fn, key) {
      a.writes += 1;
      if (always || failWrite.includes(a.writes)) throw new Error('寫不進');
      return base.update(fn, key);
    },
  };
  return a;
}

// 記錄送出的訊息；deliver 模擬別的分頁送來一則
function recordingChannel() {
  const ch = {
    posted: [], closed: false, handlers: new Set(),
    addEventListener(type, h) { if (type === 'message') ch.handlers.add(h); },
    removeEventListener(type, h) { if (type === 'message') ch.handlers.delete(h); },
    postMessage(data) { ch.posted.push(data); },
    close() { ch.closed = true; },
    deliver(data) { for (const h of [...ch.handlers]) h({ data }); },
  };
  return ch;
}

function makeService(options = {}) {
  const warns = [];
  const calls = [];
  const open = (o) => { calls.push(o); return openSave(o); };
  const save = createSaveService({ channel: null, handle: () => 'Tester', open, log: { warn: (...a) => warns.push(a) }, ...options });
  opened.push(save);
  const events = [];
  save.onChange((e) => events.push(e));
  return { save, warns, events, calls };
}

// 匯出會建立下載連結；換成不做事的假物件，回傳匯出結果
async function exportOnce(save, floor = 80) {
  const saved = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  globalThis.document = { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } };
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  try { return await save.exportBackup(floor); } finally {
    if (saved.document === undefined) delete globalThis.document; else globalThis.document = saved.document;
    URL.createObjectURL = saved.create;
    URL.revokeObjectURL = saved.revoke;
  }
}

// ---- 匯出結果的 persistent ----
t('正常存檔：匯出成功，persistent 是 true，欄位都在', async () => {
  const { save } = makeService({ adapter: memoryAdapter() });
  await save.commitTravel(80, 'town', 'gate');
  const r = await exportOnce(save);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, true);
  assert.deepEqual(Object.keys(r).sort(), ['bytes', 'filename', 'ok', 'persistent', 'restorable']);
});

t('儲存壞掉、整個分頁改存記憶體之後：匯出的 persistent 是 false，其他欄位不動', async () => {
  const normal = makeService({ adapter: memoryAdapter() });
  await normal.save.commitTravel(80, 'town', 'gate');
  const reference = await exportOnce(normal.save);
  const { save, events } = makeService({ adapter: flakyAdapter({ always: true }) });
  assert.deepEqual(await save.commitTravel(80, 'town', 'gate'), { ok: true });
  assert.equal(save.persistent, false);
  assert.ok(events.some((e) => e.name === 'storage'));
  const r = await exportOnce(save);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.deepEqual(Object.keys(r).sort(), Object.keys(reference).sort());
  assert.equal(r.restorable, true);
  assert.equal(typeof r.bytes, 'number');
  assert.match(r.filename, /\.sao\.json$/);
});

t('中途才壞：壞掉之前匯出是 true，壞掉之後是 false', async () => {
  const { save } = makeService({ adapter: flakyAdapter({ failWrite: [4] }) });
  await save.commitTravel(80, 'town', 'gate');
  assert.equal((await exportOnce(save)).persistent, true);
  for (let i = 0; i < 4 && save.persistent; i += 1) await save.grantTestItems(80);
  assert.equal(save.persistent, false);
  assert.equal((await exportOnce(save)).persistent, false);
});

t('這個環境本來就沒有可保存的儲存（記憶體後端）：匯出的 persistent 跟服務一樣是 false', async () => {
  const { save } = makeService({ indexedDB: null });
  assert.equal(save.persistent, false);
  await save.commitTravel(80, 'town', 'gate');
  const r = await exportOnce(save);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
});

t('匯出失敗：回傳的形狀和共用存檔給的一樣，不多塞 persistent', async () => {
  const { save } = makeService({ adapter: memoryAdapter() });
  const r = await exportOnce(save, 80); // 還沒有任何存檔內容
  assert.equal(r.ok, false);
  assert.equal('persistent' in r, false);
  assert.deepEqual(r, { ok: false, status: 'empty', reason: 'empty' });
  const broken = makeService({ adapter: flakyAdapter({ always: true }) });
  const r2 = await exportOnce(broken.save, 80);
  assert.equal(r2.ok, false);
  assert.equal('persistent' in r2, false);
});

// ---- 改存記憶體之後不再通知其他分頁 ----
t('正常存檔：寫入會從頻道送出通知', async () => {
  const channel = recordingChannel();
  const { save } = makeService({ adapter: memoryAdapter(), channel });
  await save.commitTravel(80, 'town', 'gate');
  assert.ok(channel.posted.length >= 1, '正常時要通知其他分頁');
  const before = channel.posted.length;
  await save.grantTestItems(80);
  assert.ok(channel.posted.length > before);
});

t('儲存一開始就壞、整個分頁改存記憶體：之後的寫入一則都不送', async () => {
  const channel = recordingChannel();
  const { save } = makeService({ adapter: flakyAdapter({ always: true }), channel });
  await save.commitTravel(80, 'town', 'gate');
  await save.grantTestItems(80);
  await save.forMount({ floor: 80, scene: 'town' }).api.request('flag.set', { name: 'seen', value: true });
  assert.equal(save.persistent, false);
  assert.deepEqual(channel.posted, []);
});

t('中途才壞：壞掉之前照送，壞掉之後不再送', async () => {
  const channel = recordingChannel();
  const { save } = makeService({ adapter: flakyAdapter({ failWrite: [3] }), channel });
  for (let i = 0; i < 6 && save.persistent; i += 1) await save.grantTestItems(80);
  assert.equal(save.persistent, false);
  const atSwitch = channel.posted.length;
  assert.ok(atSwitch >= 1, '壞掉之前的寫入照常通知');
  await save.grantTestItems(80);
  await save.commitTravel(7, 'town', 'gate');
  assert.equal(channel.posted.length, atSwitch);
});

t('改存記憶體之後，別的分頁送來通知：訂閱者仍然收得到（只通知一次，不帶樓層）', async () => {
  const channel = recordingChannel();
  const { save, events } = makeService({ adapter: flakyAdapter({ always: true }), channel });
  await save.inventory(80);
  await save.inventory(7);
  assert.equal(save.persistent, false);
  channel.deliver({ type: 'saved' });
  assert.deepEqual(events.filter((e) => e.name === 'external'), [{ name: 'external', floor: null }]);
});

t('每一層拿到的是同一個頻道；往外送會到真正的頻道，收和關閉原樣轉給它', async () => {
  const channel = recordingChannel();
  const { save, calls } = makeService({ adapter: memoryAdapter(), channel });
  await save.commitTravel(80, 'town', 'gate');
  await save.commitTravel(81, 'plaza', 'well');
  assert.equal(calls.length, 2);
  assert.ok(calls[0].channel);
  assert.equal(calls[0].channel, calls[1].channel);
  calls[0].channel.postMessage('hello');
  assert.ok(channel.posted.includes('hello'));
  assert.ok(channel.handlers.size >= 1, '訂閱掛在真正的頻道上');
  save.close();
  assert.equal(channel.handlers.size, 0);
  assert.equal(channel.closed, false, '傳進來的頻道，服務不替它關');
});

t('傳 null 還是 null；每一層都收到 null', async () => {
  const { save, calls } = makeService({ adapter: memoryAdapter(), channel: null });
  await save.commitTravel(80, 'town', 'gate');
  await save.commitTravel(81, 'plaza', 'well');
  assert.equal(calls.length, 2);
  for (const o of calls) { assert.equal('channel' in o, true); assert.equal(o.channel, null); }
});

t('服務自己開的頻道：包一層之後仍然是服務關閉時才關，名稱不變', async () => {
  const saved = globalThis.BroadcastChannel;
  const made = [];
  globalThis.BroadcastChannel = class {
    constructor(name) { this.name = name; this.closed = false; this.posted = []; made.push(this); }
    addEventListener() {}
    removeEventListener() {}
    postMessage(d) { this.posted.push(d); }
    close() { this.closed = true; }
  };
  try {
    const { save, calls } = makeService({ adapter: memoryAdapter(), channel: undefined });
    await save.commitTravel(80, 'town', 'gate');
    await save.commitTravel(81, 'plaza', 'well');
    assert.equal(made.length, 1);
    assert.equal(made[0].name, 'aincrad-shell-trial');
    assert.equal(calls[0].channel, calls[1].channel);
    assert.ok(made[0].posted.length >= 1);
    save.close();
    assert.equal(made[0].closed, true);
    assert.doesNotThrow(() => save.close());
  } finally {
    if (saved === undefined) delete globalThis.BroadcastChannel; else globalThis.BroadcastChannel = saved;
  }
});
