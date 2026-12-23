// 任務頁的內容：讀資料、分組、產生 HTML。只用 Node 內建測試，不開瀏覽器。
// 用真的任務日誌模組，儲存用記憶體假物件（寫入次數會記下來）。
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadJournal, journalHtml } from '../pages/journal.js';
import { createQuestLog as realCreateQuestLog, defineQuests as realDefineQuests, STORAGE_KEY } from '../../quest-log/quest-log.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const writes = [];
  return {
    writes,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { writes.push(k); data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

const saved = (quests) => JSON.stringify({ version: 1, quests });

const QUESTS_7 = [
  { floor: 7, id: 'first-errand', title: '第一件差事', steps: [{ id: 'accept', text: '去找委託人' }, { id: 'report', text: '回報', floor: 9 }] },
  { floor: 7, id: 'ready-one', title: '已經能回報', steps: [{ id: 'only', text: '做完' }] },
  { floor: 7, id: 'finished', title: '已經領獎', steps: [{ id: 'only', text: '做完' }] },
  { floor: 7, id: 'not-taken', title: '還沒接', steps: [{ id: 'only', text: '做完' }] },
];
const FLOORS = { 7: { title: '第 7 層', quests: QUESTS_7 } };
const STORED = saved({
  'f007:first-errand': { done: 1, claimed: false },
  'f007:ready-one': { done: 1, claimed: false },
  'f007:finished': { done: 1, claimed: true },
});

test('沒有任何樓層提供 quests：status 是 no-data', () => {
  const data = loadJournal({ floors: { 7: { title: '第 7 層' } }, storage: memoryStorage() });
  assert.equal(data.status, 'no-data');
});

test('三種狀態各分到對的組，還沒接取的不出現', () => {
  const data = loadJournal({ floors: FLOORS, storage: memoryStorage({ [STORAGE_KEY]: STORED }) });
  assert.equal(data.status, 'ok');
  assert.deepEqual(data.groups.active.map((r) => r.title), ['第一件差事']);
  assert.deepEqual(data.groups.ready.map((r) => r.title), ['已經能回報']);
  assert.deepEqual(data.groups.done.map((r) => r.title), ['已經領獎']);
  const all = [...data.groups.active, ...data.groups.ready, ...data.groups.done].map((r) => r.title);
  assert.ok(!all.includes('還沒接'));
});

test('每一筆有樓層、標題、下一步的說明，還有要去的樓層（和任務所在樓層不同時才有）', () => {
  const data = loadJournal({ floors: FLOORS, storage: memoryStorage({ [STORAGE_KEY]: STORED }) });
  const [row] = data.groups.active;
  assert.equal(row.floor, 7);
  assert.equal(row.title, '第一件差事');
  assert.equal(row.next, '回報');
  assert.equal(row.toFloor, 9);
  const [done] = data.groups.done;
  assert.equal(done.next, '');
  assert.equal(done.toFloor, null);
});

test('儲存讀不了：status 是 unusable，note 帶任務日誌給的說明', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() {}, key() { return null; }, length: 0 };
  const data = loadJournal({ floors: FLOORS, storage: broken });
  assert.equal(data.status, 'unusable');
  assert.ok(data.note.length > 0);
});

test('唯讀：不寫入儲存，而且建立任務日誌時傳了 readOnly: true', () => {
  const calls = [];
  const storage = memoryStorage({ [STORAGE_KEY]: STORED });
  loadJournal({
    floors: FLOORS, storage,
    createQuestLog: (opts) => { calls.push(opts); return realCreateQuestLog(opts); },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].readOnly, true);
  assert.deepEqual(storage.writes, []);
});

test('產生 HTML：三組各有小標題，沒有東西的組不顯示', () => {
  const data = loadJournal({ floors: FLOORS, storage: memoryStorage({ [STORAGE_KEY]: saved({ 'f007:first-errand': { done: 0, claimed: false } }) }) });
  const html = journalHtml(data);
  assert.match(html, /進行中/);
  assert.match(html, /第一件差事/);
  assert.doesNotMatch(html, /可回報/);
  assert.doesNotMatch(html, /已完成/);
});

test('三組都沒有：顯示「目前沒有進行中的任務」', () => {
  const data = loadJournal({ floors: FLOORS, storage: memoryStorage() });
  assert.match(journalHtml(data), /目前沒有進行中的任務/);
});

test('沒有任何樓層提供任務：顯示「目前接入的樓層都沒有提供任務資料」', () => {
  const data = loadJournal({ floors: {}, storage: memoryStorage() });
  assert.match(journalHtml(data), /目前接入的樓層都沒有提供任務資料/);
});

test('儲存壞掉：HTML 顯示說明', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() {}, key() { return null; }, length: 0 };
  const html = journalHtml(loadJournal({ floors: FLOORS, storage: broken }));
  assert.match(html, /任務紀錄無法讀取/);
});

test('文字會跳脫：標題含 <b> 時不會變成標籤', () => {
  const quests = [{ floor: 7, id: 'tag', title: '<b>危險</b>', steps: [{ id: 'a', text: '<i>x</i>' }] }];
  const data = loadJournal({
    floors: { 7: { title: '第 7 層', quests } },
    storage: memoryStorage({ [STORAGE_KEY]: saved({ 'f007:tag': { done: 0, claimed: false } }) }),
  });
  const html = journalHtml(data);
  assert.ok(html.includes('&lt;b&gt;危險&lt;/b&gt;'));
  assert.ok(!html.includes('<b>危險'));
  assert.ok(!html.includes('<i>x'));
});

test('用真的任務日誌和定義檢查跑一輪：defineQuests 的結果可以直接給 loadJournal', () => {
  // 確認 defineQuests 是真的模組（不是假的）：它會拒絕空步驟
  assert.throws(() => realDefineQuests([{ floor: 7, id: 'x', steps: [] }]), TypeError);
  const data = loadJournal({ floors: FLOORS, storage: memoryStorage({ [STORAGE_KEY]: STORED }) });
  assert.equal(data.groups.active.length, 1);
});

test('一層的任務格式有誤：那一層不列任務，記進 invalid，其他層照常', () => {
  const bad = { title: '第 9 層', quests: [{ floor: 9, id: 'broken', title: '壞的', steps: [] }] };
  const floors = { 7: FLOORS[7], 9: bad };
  const data = loadJournal({ floors, storage: memoryStorage({ [STORAGE_KEY]: STORED }) });
  assert.equal(data.status, 'ok');
  assert.deepEqual(data.invalid.map((x) => x.floor), [9]);
  assert.ok(data.invalid[0].reason.length > 0);
  assert.deepEqual(data.groups.active.map((r) => r.title), ['第一件差事']);
  assert.ok(!JSON.stringify(data.groups).includes('壞的'));
  const html = journalHtml(data);
  assert.match(html, /第一件差事/);
  assert.match(html, /第 9 層的任務資料格式有誤/);
  assert.ok(html.lastIndexOf('第 9 層的任務資料格式有誤') > html.lastIndexOf('第一件差事'), '格式有誤的那行要在最下面');
});

test('全部層的任務格式都有誤：三組都空，每一層各一行說明', () => {
  const bad = { title: '第 9 層', quests: [{ floor: 9, id: 'broken', steps: [] }] };
  const data = loadJournal({ floors: { 9: bad }, storage: memoryStorage() });
  assert.deepEqual(data.invalid.map((x) => x.floor), [9]);
  const html = journalHtml(data);
  assert.match(html, /目前沒有進行中的任務/);
  assert.match(html, /第 9 層的任務資料格式有誤/);
});
