// 地圖頁的內容：全塔一覽、目前這一層的區域、產生 HTML。只用 Node 內建測試。
// 用真的探索紀錄模組，儲存用記憶體假物件（寫入次數會記下來）。
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadMap, mapHtml } from '../pages/map.js';
import { createExploration as realCreateExploration, STORAGE_KEY } from '../../exploration/exploration.js';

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

const FLOORS = {
  7: { title: '第 7 層', zones: { 'town-a': '南門鎮' } },
  9: { title: '第 9 層' },
};
const RECORDS = {
  [STORAGE_KEY]: JSON.stringify({ version: 1 }),
  [`${STORAGE_KEY}/007/visited/town-a`]: '1',
  [`${STORAGE_KEY}/007/charted/cave-b`]: '1',
  [`${STORAGE_KEY}/007/visited/cave-c`]: '1',
  [`${STORAGE_KEY}/007/charted/cave-c`]: '1',
};

test('全塔一覽：每層一筆，目前所在和解鎖都標出來', () => {
  const data = loadMap({ floors: FLOORS, current: 7, unlocked: [7], storage: memoryStorage(), createExploration: realCreateExploration });
  assert.deepEqual(data.tower.map((r) => r.floor), [7, 9]);
  assert.equal(data.tower[0].current, true);
  assert.equal(data.tower[0].unlocked, true);
  assert.equal(data.tower[1].current, false);
  assert.equal(data.tower[1].unlocked, false);
});

test('沒給 unlocked：解鎖欄位是 null（不知道），不是 false', () => {
  const data = loadMap({ floors: FLOORS, current: 7, storage: memoryStorage(), createExploration: realCreateExploration });
  assert.equal(data.tower[0].unlocked, null);
  assert.equal(data.tower[1].unlocked, null);
});

test('目前這一層的區域：到過和只看過地圖分開，不知道的區域不列', () => {
  const data = loadMap({ floors: FLOORS, current: 7, storage: memoryStorage(RECORDS), createExploration: realCreateExploration });
  assert.equal(data.status, 'ok');
  const byId = Object.fromEntries(data.zones.map((z) => [z.id, z]));
  assert.equal(byId['town-a'].level, 'visited');
  assert.equal(byId['cave-b'].level, 'charted');
  assert.equal(byId['cave-c'].level, 'visited', '親自到訪優先於看過地圖');
  assert.equal(data.zones.length, 3);
});

test('區域名稱：描述檔有寫就用，沒寫就用 ID', () => {
  const data = loadMap({ floors: FLOORS, current: 7, storage: memoryStorage(RECORDS), createExploration: realCreateExploration });
  const byId = Object.fromEntries(data.zones.map((z) => [z.id, z]));
  assert.equal(byId['town-a'].name, '南門鎮');
  assert.equal(byId['cave-b'].name, 'cave-b');
});

test('這一層沒有探索紀錄：status 是 empty，HTML 說「這一層還沒有探索紀錄」', () => {
  const data = loadMap({ floors: FLOORS, current: 9, storage: memoryStorage(RECORDS), createExploration: realCreateExploration });
  assert.equal(data.status, 'empty');
  assert.deepEqual(data.zones, []);
  assert.match(mapHtml(data), /這一層還沒有探索紀錄/);
});

test('儲存讀不了：status 是 unusable', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() {}, key() { return null; }, length: 0 };
  const data = loadMap({ floors: FLOORS, current: 7, storage: broken, createExploration: realCreateExploration });
  assert.equal(data.status, 'unusable');
});

test('唯讀：不寫入儲存，而且建立探索紀錄時傳了 readOnly: true', () => {
  const calls = [];
  const storage = memoryStorage(RECORDS);
  loadMap({
    floors: FLOORS, current: 7, storage,
    createExploration: (opts) => { calls.push(opts); return realCreateExploration(opts); },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].readOnly, true);
  assert.deepEqual(storage.writes, []);
});

test('HTML：目前所在、解鎖、到過、只看過地圖都有字樣', () => {
  const data = loadMap({ floors: FLOORS, current: 7, unlocked: [7], storage: memoryStorage(RECORDS), createExploration: realCreateExploration });
  const html = mapHtml(data);
  assert.match(html, /第 7 層/);
  assert.match(html, /目前/);
  assert.match(html, /解鎖/);
  assert.match(html, /到過/);
  assert.match(html, /只看過地圖/);
  assert.match(html, /南門鎮/);
});

test('HTML 會跳脫：區域名稱含 <i> 時不會變成標籤', () => {
  const floors = { 7: { title: '第 7 層', zones: { 'town-a': '<i>南門</i>' } } };
  const data = loadMap({ floors, current: 7, storage: memoryStorage(RECORDS), createExploration: realCreateExploration });
  const html = mapHtml(data);
  assert.ok(html.includes('&lt;i&gt;南門&lt;/i&gt;'));
  assert.ok(!html.includes('<i>南門'));
});

test('樓層標題已經寫了第幾層時，不重複加一次', () => {
  const html = mapHtml({ status: 'ok', tower: [
    { floor: 7, title: '第 7 層：常夏賭場', current: false, unlocked: null },
    { floor: 80, title: '雲層穿破點', current: true, unlocked: null },
  ], zones: [] });
  assert.ok(!html.includes('第 7 層 第 7 層'), html);
  assert.ok(html.includes('第 7 層：常夏賭場'));
  assert.ok(html.includes('第 80 層 雲層穿破點'));
});
