// AI-assisted（Claude Code），經 jeffery0103 校閱。
// 在 repo 根目錄執行：node --test docs/shared/aincrad-save/tests/*.test.mjs（Node 18+，不需安裝套件）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  openSave, memoryAdapter, idbAdapter, inspect, hasKeyItem, itemsByTab, createDefault, hpMax, entryLevel,
  LEGACY_KEY, SLOT, EXPORT_KEY, MAX_IMPORT_BYTES, isUnlocked, devFromURL, localStorageAdapter, LEGACY_NOTICE, STORAGE_NOTICE,
} from '../save.js';
import { hpMax as statsHpMax } from '../../stats/stats-core.js';

const FIXTURE = readFileSync(new URL('./fixtures/aincrad-save-mixed-floors.json', import.meta.url), 'utf8');
const FLUTE = 'item-f021-soran-heirloom-flute';

const fakeLocalStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const session = (floor, { raw, legacy = null, ...rest } = {}) => {
  const adapter = memoryAdapter(new Map(raw == null ? [] : [[SLOT, raw]]));
  return { adapter, s: openSave({ floor, adapter, legacy, channel: null, dev: false, ...rest }) };
};
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
// 被拒絕的寫入回傳 { ok: false, status: 'rejected', reason }，不丟例外
const rejected = async (p, re) => {
  const r = await p;
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.reason, re);
};

// 只比較「這次允許不同」以外的路徑
function diffPaths(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const isO = (v) => v && typeof v === 'object';
  if (!isO(a) || !isO(b) || Array.isArray(a) !== Array.isArray(b)) return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => diffPaths(a[k], b[k], path ? `${path}.${k}` : k));
}

// 第 32 層既有的 v1.0 驗證器：寫出來的存檔要能被它接受（v1.1 欄位全是選填）
const f032 = await import('../../../demos/floor-032/save-schema.js');
const upstreamValid = (doc) => f032.validateSave(doc);

test('F80 寫兩個旗標：只有允許的路徑改變，其他層資料全數保留', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  const r = await s.patch((w) => {
    w.setFlag('flag_f080_caravan_song_heard', true);
    w.setFlag('flag_f080_keepsake_identified', true);
  });
  assert.equal(r.ok, true);
  const after = stored(adapter);
  const changed = diffPaths(JSON.parse(FIXTURE), after).sort();
  assert.deepEqual(changed, [
    'key_items', 'save_meta', 'saved_at_iso',
    'world_flags.flag_f080_caravan_song_heard', 'world_flags.flag_f080_keepsake_identified',
  ]);
  assert.equal(after.inventory.items[1].x_test, 1, '不認得的物品欄位保留');
  assert.equal(after.world_flags.flag_f080_future_x, 'kept-as-is', '本層不認得的本層旗標保留');
  assert.equal(after.world_flags.flag_f080_roster_name, '', '空字串不被當成沒有');
  upstreamValid(after);
});

test('不能寫別層旗標，失敗時一個位元組都不寫', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await rejected(s.patch((w) => w.setFlag('flag_f021_soran_tune_heard', false)), /may only write flag_f080_/);
  await rejected(s.patch((w) => w.setFlag('flag_f080_bad', null)), /flag value/);
  await rejected(s.patch((w) => w.setFlag('flag_f80_short', true)), /flag_fNNN/);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
});

test('沒有存檔時才建新檔，玩家欄位用該幕下限的佔位值', async () => {
  const legacy = fakeLocalStorage({ sao_player_id: 'ASUNA_FAN' });
  const { adapter, s } = session(80, { legacy });
  assert.equal((await s.load()).status, 'empty');
  const r = await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
  assert.equal(r.created, true);
  const d = stored(adapter);
  assert.equal(d.player.handle, 'ASUNA_FAN');
  assert.equal(d.player.level, 94);
  assert.equal(d.player.hp_max, hpMax(94));
  assert.equal(d.save_meta.placeholder_player, true);
  assert.deepEqual(d.progression.unlocked_floors, [1], '新建存檔只開放第 1 層');
  assert.equal(JSON.parse(legacy.getItem(LEGACY_KEY)).save_meta.rev, 1, '過渡期鏡像到舊鍵');
  upstreamValid(d);
  assert.equal(entryLevel(1), 1);
  assert.equal(entryLevel(21), 34);
  assert.equal(entryLevel(94), 106);
});

test('關鍵物品：獨立儲存、不重複、不能賣不能丟，只有劇情能移除', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => {
    assert.equal(w.hasKeyItem(FLUTE), true, '過渡期：放在 items 也算有');
    assert.equal(w.addKeyItem({ item_id: FLUTE, name_zh: '家傳笛子', name_en: 'Heirloom Flute' }), true);
    assert.equal(w.addKeyItem({ item_id: FLUTE }), false, '已有就不加');
  });
  let d = stored(adapter);
  assert.equal(d.key_items.length, 1);
  assert.equal(d.inventory.items.some((it) => it.item_id === FLUTE), false, '從 items 搬到 key_items');
  assert.deepEqual(Object.keys(itemsByTab(d)).sort(), ['consumable', 'crystals', 'equipment', 'key', 'material', 'uncategorized']);

  await rejected(s.patch((w) => w.removeItem(FLUTE)), /cannot be sold, dropped or destroyed/);
  await rejected(s.patch((w) => w.addItem(FLUTE)), /key item/);
  await rejected(s.patch((w) => w.removeKeyItem(FLUTE)), /story reason/);

  const { adapter: a94, s: s94 } = session(94, { raw: adapter.map.get(SLOT) });
  await s94.patch((w) => w.removeKeyItem(FLUTE, { reason: 'quest-f094-handover' }));
  d = stored(a94);
  assert.equal(hasKeyItem(d, FLUTE), false);
  assert.equal(d.save_meta.key_item_log[0].by, 'f094');
  await s94.patch((w) => w.addKeyItem({ item_id: FLUTE }));
  assert.equal(hasKeyItem(stored(a94), FLUTE), true, '劇情可以再交還');
});

test('一般物品：疊加、扣除、分類', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => {
    w.addItem('potion-basic', 2, { category: 'consumable' });
    w.addItem('ore-f080-cloudsteel', 4, { category: 'material' });
    w.addItem('blade-f080-test', 1, { category: 'equipment', durability: 300 });
    assert.equal(w.removeItem('potion-basic', 4), true);
    assert.equal(w.removeItem('potion-basic', 9), false, '不夠就不扣');
  });
  const tabs = itemsByTab(stored(adapter));
  assert.equal(tabs.consumable[0].qty, 1);
  assert.equal(tabs.consumable[0].category, 'consumable', '補上缺的分類');
  assert.equal(tabs.material[0].qty, 4);
  assert.equal(tabs.equipment[0].durability, 300);
  assert.equal(tabs.uncategorized.length, 2, '舊物品沒有分類就放未分類');
  await rejected(s.patch((w) => w.addItem('x', 1, { category: 'key' })), /category/);
});

test('單向匯入：共用存檔建立後，舊鍵比較新也不回讀，關鍵物品和別層資料不會被舊寫法蓋掉', async () => {
  const legacy = fakeLocalStorage();
  const { adapter, s } = session(24, { raw: FIXTURE, legacy });
  await s.patch((w) => {
    w.addKeyItem({ item_id: 'item-f024-river-seal' });
    w.setFlag('flag_f024_ferry_fixed', true);
  });
  // 模擬還沒改用模組的寫法：拿舊快照（沒有 key_items）整份寫回舊鍵，時間較新
  const stale = JSON.parse(FIXTURE);
  stale.player.level = 31;
  stale.world_flags.flag_f015_new = true;
  stale.saved_at_iso = new Date(Date.now() + 1000).toISOString();
  legacy.setItem(LEGACY_KEY, JSON.stringify(stale));

  const d = (await s.load()).doc;
  assert.equal(d.key_items.some((k) => k.item_id === 'item-f024-river-seal'), true, '關鍵物品還在');
  assert.equal(d.world_flags.flag_f024_ferry_fixed, true);
  assert.equal(d.world_flags.flag_f015_new, undefined, '不從舊鍵回讀');
  assert.notEqual(d.player.level, 31);
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_bell', true))).ok, true);
  const mirrored = JSON.parse(legacy.getItem(LEGACY_KEY));
  assert.equal(mirrored.world_flags.flag_f024_bell, true, '寫入後單向鏡像回舊鍵');
  assert.equal(mirrored.key_items.some((k) => k.item_id === 'item-f024-river-seal'), true);
  upstreamValid(stored(adapter));
});

test('舊鍵遷移：共用存檔是空的就匯入，舊鍵不刪', async () => {
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const { adapter, s } = session(21, { legacy });
  const r = await s.load();
  assert.equal(r.status, 'ok');
  await s.patch((w) => w.setFlag('flag_f021_soran_tune_heard', true));
  const d = stored(adapter);
  assert.equal(d.save_meta.migrated_from, `localStorage:${LEGACY_KEY}`);
  assert.equal(d.floor015_world.weaponId, 'falchion');
  assert.ok(legacy.getItem(LEGACY_KEY));
});

test('損壞的存檔：不覆寫，玩家確認後才移到隔離區重來', async () => {
  for (const raw of ['{not json', '{"schema_version":"1.0","player":{}}', '{"flags":{},"quest":0}']) {
    const { adapter, s } = session(80, { raw });
    assert.equal((await s.load()).status, 'unusable');
    const r = await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
    assert.equal(r.ok, false);
    assert.equal(adapter.map.get(SLOT), raw, '原樣不動');
    assert.equal((await s.replace(null)).ok, false, '沒有玩家確認不重來');
    assert.equal((await s.replace(null, { confirmed: true })).quarantined, true);
    assert.equal(inspect(adapter.map.get(SLOT)).status, 'ok');
    assert.equal([...adapter.map.values()].includes(raw), true, '舊內容留在隔離區');
  }
});

test('版本：較新的次版本照常寫並保留版本字串；較新的主版本只讀', async () => {
  const minor = JSON.stringify({ ...JSON.parse(FIXTURE), schema_version: '1.3', x_from_1_3: true });
  const a = session(80, { raw: minor });
  assert.equal((await a.s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true))).ok, true);
  assert.equal(stored(a.adapter).schema_version, '1.3');
  assert.equal(stored(a.adapter).x_from_1_3, true);

  const major = JSON.stringify({ ...JSON.parse(FIXTURE), schema_version: '2.0' });
  const b = session(80, { raw: major });
  assert.equal((await b.s.load()).status, 'readonly');
  assert.equal((await b.s.patch(() => {})).ok, false);
  assert.equal(b.adapter.map.get(SLOT), major);
});

test('唯讀 session（截圖、自動測試）永遠不寫', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE, readOnly: true });
  assert.equal((await s.patch((w) => w.setFlag('flag_f080_x', true))).ok, false);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
});

test('預設新存檔本身就合格', () => {
  for (const f of [1, 21, 80, 94, 99]) {
    const d = createDefault(f);
    assert.equal(inspect(JSON.stringify(d)).status, 'ok');
    upstreamValid(d);
  }
});

test('第一次成功寫入後請求持久儲存，只問一次；唯讀和失敗不問', async () => {
  let calls = 0;
  const storage = { persist: async () => { calls++; return false; } };
  const { s } = session(80, { raw: FIXTURE, storage });
  await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
  await s.patch((w) => w.setFlag('flag_f080_keepsake_identified', true));
  assert.equal(calls, 1, '被拒絕也不再問');
  const ro = session(80, { raw: FIXTURE, storage, readOnly: true });
  await ro.s.patch((w) => w.setFlag('flag_f080_x', true));
  const bad = session(80, { raw: '{oops', storage });
  await bad.s.patch((w) => w.setFlag('flag_f080_x', true));
  assert.equal(calls, 1);
  const none = session(80, { raw: FIXTURE, storage: {} });
  assert.equal((await none.s.patch((w) => w.setFlag('flag_f080_x', true))).ok, true, '不支援 persist 也照常寫');
});

test('exportFile 下載的內容就是存檔原文，可以原樣匯回', async () => {
  const clicked = [];
  const fakeDoc = { body: { appendChild() {} }, createElement: () => ({ click() { clicked.push({ href: this.href, download: this.download }); }, remove() {} }) };
  const blobs = new Map();
  const fakeURL = { createObjectURL: (b) => { const u = `blob:${blobs.size}`; blobs.set(u, b); return u; }, revokeObjectURL() {} };
  const { adapter, s } = session(80, { raw: FIXTURE });
  const r = await s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(r.ok, true);
  assert.match(clicked[0].download, /^aincrad-save-\d{4}-\d{2}-\d{2}\.sao\.json$/);
  const text = await blobs.get(clicked[0].href).text();
  assert.equal(text, FIXTURE);

  const other = session(21, { raw: '{broken' });
  assert.equal((await other.s.replace(text, { confirmed: true })).quarantined, true);
  const back = stored(other.adapter);
  assert.ok(back.saved_at_iso > JSON.parse(FIXTURE).saved_at_iso, '匯入時換成現在的時間');
  assert.deepEqual({ ...back, saved_at_iso: null }, { ...JSON.parse(FIXTURE), saved_at_iso: null }, '其餘內容原樣匯回');
  assert.equal((await session(80, {}).s.exportFile({ document: fakeDoc, URL: fakeURL, Blob })).ok, false, '沒有存檔就不下載');
  assert.ok(adapter);
});

test('樓層進度：打倒本層 Boss 寫 cleared_bosses 並解鎖下一層；isUnlocked 查詢', async () => {
  const { adapter, s } = session(21, { raw: FIXTURE });
  assert.equal(await s.isUnlocked(22), false);
  assert.equal(await s.isUnlocked(16), true, '在 unlocked_floors 裡');
  assert.equal(await s.isUnlocked(1), true, '第 1 層永遠開放');
  await s.patch((w) => w.clearBoss());
  const d = stored(adapter);
  assert.equal(d.progression.cleared_bosses.includes(21), true);
  assert.equal(d.progression.unlocked_floors.includes(22), true);
  assert.equal(isUnlocked(d, 22), true);
  assert.equal(isUnlocked({ progression: { unlocked_floors: [], cleared_bosses: [79] } }, 80), true, '打倒前一層 Boss 也算');
  assert.equal(isUnlocked(null, 2), false, '沒有存檔只開放第 1 層');
  const before = adapter.map.get(SLOT);
  await s.patch((w) => w.clearBoss());
  assert.equal(stored(adapter).progression.cleared_bosses.filter((n) => n === 21).length, 1, '不重複');
  assert.ok(before);
});

test('直接開網址跳層：進層不會解鎖，isUnlocked 仍為 false', async () => {
  const { adapter, s } = session(80, {});
  assert.equal(await s.isUnlocked(80), false, '沒有存檔');
  await s.patch((w) => { w.enterFloor(); w.setFlag('flag_f080_caravan_song_heard', true); });
  assert.equal(stored(adapter).progression.current_floor, 80);
  assert.equal(await s.isUnlocked(80), false, '建檔和 enterFloor 都不解鎖');
  const mid = session(22, { raw: FIXTURE });
  await mid.s.patch((w) => w.enterFloor());
  assert.equal(await mid.s.isUnlocked(22), false, '沒打第 21 層 Boss 就進第 22 層');
});

test('?dev=1：略過解鎖檢查，而且不寫存檔', async () => {
  assert.equal(devFromURL('?dev=1'), true);
  assert.equal(devFromURL('?dev=0&x=1'), false);
  assert.equal(devFromURL(''), false);
  const { adapter, s } = session(80, { raw: FIXTURE, dev: true });
  assert.equal(await s.isUnlocked(80), true);
  assert.equal((await s.patch((w) => w.clearBoss())).ok, false);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
  const empty = session(80, { dev: true });
  await empty.s.patch((w) => w.setFlag('flag_f080_x', true));
  assert.equal(empty.adapter.map.size, 0, '開發模式不建立新存檔');
});

test('indestructible 只表示沒有耐久：消耗品照樣可以用掉、賣掉', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => w.addItem('item-f080-ration', 3, { category: 'consumable', indestructible: true }));
  assert.equal((await s.patch((w) => { assert.equal(w.removeItem('item-f080-ration', 1), true); })).ok, true, '用掉一個');
  assert.equal((await s.patch((w) => { assert.equal(w.removeItem('item-f080-ration', 2), true); })).ok, true, '賣掉剩下兩個');
  assert.equal(stored(adapter).inventory.items.some((it) => it.item_id === 'item-f080-ration'), false);
  await rejected(s.patch((w) => w.addItem('x', 1, { indestructible: 'yes' })), /indestructible/);
  upstreamValid(stored(adapter));
});

test('只有關鍵物品不能賣、丟或拿去合成：key_items[] 裡的，或舊資料在 items 裡標 key_item: true 的', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => w.addKeyItem({ item_id: FLUTE }));
  await rejected(s.patch((w) => w.removeItem(FLUTE)), /key item/);
  await rejected(s.patch((w) => w.addItem('item-f080-sealed-letter', 1, { key_item: true })), /use addKeyItem/);
  const doc = JSON.parse(FIXTURE);
  doc.inventory.items.push({ item_id: 'item-f080-old-letter', qty: 1, key_item: true, indestructible: true });
  const legacy = session(80, { raw: JSON.stringify(doc) });
  await rejected(legacy.s.patch((w) => w.removeItem('item-f080-old-letter')), /key item/);
  assert.equal(stored(adapter).key_items.some((k) => k.item_id === FLUTE), true);
});

test('沒有 category 的舊物品放「未分類」，不猜', () => {
  const tabs = itemsByTab({ inventory: { items: [{ item_id: 'old-sword', qty: 1 }, { item_id: 'ore', qty: 3, category: 'material' }] } });
  assert.deepEqual(tabs.uncategorized.map((it) => it.item_id), ['old-sword']);
  assert.deepEqual(tabs.material.map((it) => it.item_id), ['ore']);
  assert.deepEqual(tabs.equipment, []);
});

test('匯入 .sao.json：要玩家確認；舊存檔進隔離區；壞檔、過大、主版本較新都不收', async () => {
  const file = (text, size) => ({ size: size ?? text.length, text: async () => text });
  const { adapter, s } = session(21, { raw: FIXTURE });
  const incoming = createDefault(5, 'IMPORTED');
  assert.equal((await s.importFile(file(JSON.stringify(incoming)))).ok, false, '沒確認不匯入');
  assert.equal(adapter.map.get(SLOT), FIXTURE);
  const r = await s.importFile(file(JSON.stringify(incoming)), { confirmed: true });
  assert.equal(r.ok, true);
  assert.equal(r.quarantined, true);
  assert.equal(stored(adapter).player.handle, 'IMPORTED');
  const q = [...adapter.map.keys()].find((k) => k.startsWith('quarantine-'));
  assert.equal(adapter.map.get(q), FIXTURE, '原本的存檔留在隔離區');
  const before = adapter.map.get(SLOT);
  assert.equal((await s.importFile(file('{oops'), { confirmed: true })).ok, false);
  assert.equal((await s.importFile(file('{}', MAX_IMPORT_BYTES + 1), { confirmed: true })).reason, 'too large');
  assert.equal((await s.importFile(file(JSON.stringify({ ...incoming, schema_version: '2.0' })), { confirmed: true })).ok, false);
  assert.equal(adapter.map.get(SLOT), before, '失敗的匯入不改存檔');
  const ro = session(21, { raw: FIXTURE, readOnly: true });
  assert.equal((await ro.s.importFile(file(JSON.stringify(incoming)), { confirmed: true })).ok, false, '唯讀不匯入');
});

test('備份提醒：記下匯出時的 rev，之後存檔有變就回報 changed_since_export，存檔本身不動', async () => {
  const fakeDoc = { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) };
  const fakeURL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
  const { adapter, s } = session(21, {});
  await s.patch((w) => w.clearBoss());
  assert.equal((await s.backupStatus()).changed_since_export, true, '從沒匯出過');
  const saved = adapter.map.get(SLOT);
  await s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(adapter.map.get(SLOT), saved, '匯出不改存檔');
  const st = await s.backupStatus();
  assert.equal(st.changed_since_export, false);
  assert.equal(st.exported_rev, st.rev);
  assert.ok(adapter.map.has(EXPORT_KEY));
  await s.patch((w) => w.setFlag('flag_f021_x', true));
  assert.equal((await s.backupStatus()).changed_since_export, true);
  const ro = session(21, { raw: saved, readOnly: true });
  await ro.s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(ro.adapter.map.has(EXPORT_KEY), false, '唯讀 session 匯出時不記錄');
});

test('第 84 層的 v1.0 存檔（f084_* 旗標）照樣讀得進來；模組只在寫入時檢查 flag_fNNN_ 命名', async () => {
  const raw = readFileSync(new URL('./fixtures/floor-084-v10-save.json', import.meta.url), 'utf8');
  assert.equal(inspect(raw).status, 'ok');
  const { adapter, s } = session(84, { raw });
  await rejected(s.patch((w) => w.setFlag('f084_story', 5)), /flag_fNNN/);
  assert.equal(adapter.map.get(SLOT), raw, '拒絕的寫入不改存檔');
  assert.equal((await s.patch((w) => w.setFlag('flag_f084_gate_open', true))).ok, true);
  const after = stored(adapter);
  assert.equal(after.world_flags.f084_story, 4, '既有鍵名照原樣保留');
  assert.equal(after.world_flags.flag_f084_gate_open, true);
  upstreamValid(after);
  const other = session(21, { raw });
  assert.equal((await other.s.patch((w) => w.setFlag('flag_f021_x', true))).ok, true, '別層寫入不受這些鍵名影響');
  assert.equal(stored(other.adapter).world_flags.f084_permadeath, false);
});

test('LEGACY_MIRROR 關掉（mirror: false）：不再寫回舊鍵；共用存檔是空的時仍匯入一次', async () => {
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const { adapter, s } = session(21, { legacy, mirror: false });
  await s.patch((w) => w.setFlag('flag_f021_x', true));
  assert.equal(stored(adapter).save_meta.migrated_from, `localStorage:${LEGACY_KEY}`);
  assert.equal(legacy.getItem(LEGACY_KEY), FIXTURE, '不鏡像');
});

test('localStorageAdapter：預設存在自己的鍵；不能拿舊鍵當主鍵', async () => {
  const ls = fakeLocalStorage();
  const s = openSave({ floor: 24, adapter: localStorageAdapter(ls), legacy: null, channel: null, dev: false });
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_x', true))).ok, true);
  assert.ok(ls.getItem('aincrad-save.main'));
  assert.equal(ls.getItem(LEGACY_KEY), null);
  assert.throws(() => localStorageAdapter(ls, LEGACY_KEY), /mirror-only/);
});

test('IndexedDB 開不了（私密瀏覽）：降級成記憶體並通知一次，遊戲照玩；fallback: readonly 則不寫', async () => {
  const brokenIDB = { open() { throw new Error('SecurityError'); } };
  const issues = [];
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const a = openSave({ floor: 24, legacy, indexedDB: brokenIDB, channel: null, dev: false, onStorageIssue: (i) => issues.push(i) });
  const r = await a.patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal((await a.load()).doc.world_flags.flag_f024_x, true);
  assert.equal((await a.load()).doc.save_meta.migrated_from, undefined, '沒有讀到過正式主檔：不讀舊鍵');
  assert.equal(legacy.getItem(LEGACY_KEY), FIXTURE, '也不鏡像');
  const st = await a.storageStatus();
  assert.equal(st.backend, 'memory');
  assert.equal(st.persistent, false);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].notice.zh.length > 0 && issues[0].notice.en.length > 0, true, '提示有中英文');
  const b = openSave({ floor: 24, legacy: null, indexedDB: undefined, channel: null, dev: false, fallback: 'readonly' });
  const rb = await b.patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(rb.ok, false);
  assert.equal(rb.status, 'readonly');
  assert.equal((await b.storageStatus()).backend, 'readonly');
  assert.throws(() => openSave({ floor: 24, adapter: memoryAdapter(), fallback: 'cloud' }), /fallback/);
});

test('寫入時空間不足：降級成記憶體，以讀到過的內容為基準，這次結果只在記憶體', async () => {
  const good = memoryAdapter(new Map([[SLOT, FIXTURE]]));
  let full = false;
  const flaky = {
    read: (k) => good.read(k),
    async update(fn, k) { if (full) throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' }); return good.update(fn, k); },
  };
  const issues = [];
  const s = openSave({ floor: 21, adapter: flaky, legacy: null, channel: null, dev: false, onStorageIssue: (i) => issues.push(i) });
  assert.equal((await s.patch((w) => w.setFlag('flag_f021_a', true))).ok, true);
  full = true;
  const r = await s.patch((w) => w.setFlag('flag_f021_b', true));
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  const d = (await s.load()).doc;
  assert.equal(d.world_flags.flag_f021_a, true, '原本的內容還在');
  assert.equal(d.world_flags.flag_f021_b, true);
  assert.equal(d.world_flags.flag_f021_soran_tune_heard, true);
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /Quota/);
});

test('close()：關掉模組自己開的 BroadcastChannel，之後的寫入不再廣播', async () => {
  const seen = [];
  const other = new BroadcastChannel('aincrad-save');
  other.onmessage = (e) => seen.push(e.data);
  const s = openSave({ floor: 24, adapter: memoryAdapter(), legacy: null, dev: false });
  await s.patch((w) => w.setFlag('flag_f024_x', true));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(seen.length, 1);
  s.close();
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_y', true))).ok, true);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(seen.length, 1);
  other.close();
});

// ---------- 資料保全的邊界案例（審查時提出的重現案例） ----------
const sample = (handle = 'MAIN', rev = 7) => {
  const d = createDefault(24, handle);
  d.save_meta.rev = rev;
  d.key_items = [{ item_id: 'flute', qty: 1 }];
  d.world_flags.flag_f094_seen = true;
  return d;
};
const countingLegacy = (value) => ({
  key: value, reads: 0, writes: 0,
  getItem(k) { if (k === LEGACY_KEY) { this.reads++; return this.key; } return null; },
  setItem(k, v) { if (k === LEGACY_KEY) { this.writes++; this.key = v; } },
});
const mapOf = (d) => memoryAdapter(new Map([[SLOT, typeof d === 'string' ? d : JSON.stringify(d)]]));
const quiet = (adapter, opts = {}) => openSave({ floor: 24, adapter, dev: false, legacy: null, storage: null, channel: null, ...opts });
const markFlag = (s) => s.patch((w) => w.setFlag('flag_f024_mark', true));

test('主檔是空的、舊鍵存在但不能匯入（壞掉、版本太新、缺欄位）時不覆寫舊鍵', async () => {
  const cases = [
    ['json', '{invalid', 'unusable'],
    ['newer-major', JSON.stringify({ ...sample('FUTURE'), schema_version: '2.0' }), 'readonly'],
    ['invalid', JSON.stringify({ ...sample(), player: null }), 'unusable'],
  ];
  for (const [reason, raw, status] of cases) {
    const l = countingLegacy(raw);
    const a = memoryAdapter();
    const s = quiet(a, { legacy: l });
    const r = await s.load();
    assert.equal(r.status, status, reason);
    assert.equal(r.source, 'legacy');
    const p = await markFlag(s);
    assert.equal(p.ok, false, reason);
    assert.equal(p.status, status);
    assert.equal(l.key, raw, `${reason}：舊鍵原文一個位元組都沒變`);
    assert.equal(l.writes, 0);
    assert.equal(a.map.size, 0, '主檔也沒寫');
    // 玩家確認後才重新開始：舊鍵原文先存進隔離區，才被鏡像蓋掉
    const re = await s.replace(null, { confirmed: true });
    assert.equal(re.ok, true);
    assert.equal([...a.map.entries()].find(([k]) => k.startsWith('quarantine-legacy-'))?.[1], raw);
  }
});

test('主檔打不開時不當成沒有主檔，不讀舊鍵也不鏡像；跨 session 也一樣', async () => {
  const blocked = { open() { throw Object.assign(new Error('VersionError'), { name: 'VersionError' }); } };
  const stale = JSON.stringify(createDefault(15, 'STALE'));
  const l = countingLegacy(stale);
  const notes = [];
  const s = quiet(undefined, { legacy: l, indexedDB: blocked, onStorageIssue: (i) => notes.push(i) });
  const r = await s.load();
  assert.equal(r.status, 'unavailable');
  assert.equal(r.doc, null);
  const p = await markFlag(s);
  assert.equal(p.ok, true, '可以開臨時存檔繼續玩');
  assert.equal(p.persistent, false);
  assert.notEqual(p.doc.player.handle, 'STALE', '臨時存檔不是舊鍵的內容');
  assert.equal(l.reads, 0, '不讀舊鍵');
  assert.equal(l.writes, 0, '不鏡像');
  assert.equal(notes.length, 1);
  const again = quiet(undefined, { legacy: l, indexedDB: blocked });
  assert.equal((await again.load()).status, 'unavailable');
  assert.equal(l.reads, 0);
});

test('主檔確認是空的才匯入，而且 load() 當場寫成主檔，之後舊鍵怎麼變都不再讀', async () => {
  const a = memoryAdapter();
  const l = countingLegacy(JSON.stringify(sample('A')));
  const s = quiet(a, { legacy: l });
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal(stored(a).player.handle, 'A', 'load 完成遷移');
  l.key = JSON.stringify(createDefault(15, 'B'));
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal((await markFlag(s)).doc.player.handle, 'A');
  assert.equal(l.reads, 1, '舊鍵只讀一次');
});

test('dev／唯讀 session 看得到舊鍵內容，但不寫成主檔', async () => {
  const a = memoryAdapter();
  const l = countingLegacy(JSON.stringify(sample('A')));
  const s = quiet(a, { legacy: l, dev: true });
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal(a.map.size, 0);
});

test('讀到過主檔再降級：以那份內容為基準在本分頁繼續，不鏡像、不讀舊鍵', async () => {
  const good = mapOf(sample('KNOWN'));
  let down = false;
  const flaky = { read: (k) => (down ? Promise.reject(new Error('InvalidStateError')) : good.read(k)), update: (fn, k) => (down ? Promise.reject(new Error('InvalidStateError')) : good.update(fn, k)) };
  const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
  const s = quiet(flaky, { legacy: l });
  await s.load();
  down = true;
  const p = await markFlag(s);
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.equal(p.doc.player.handle, 'KNOWN');
  assert.equal(hasKeyItem(p.doc, 'flute'), true);
  assert.equal(JSON.parse(l.key).player.handle, 'STALE', '降級後不鏡像');
  assert.equal(l.writes, 0);
  assert.equal(l.reads, 0);
});

test('Writer 寫出違反 save-schema 的內容一律拒絕，兩個鍵都不變', async () => {
  const bad = {
    equip: (w) => w.equip('boots', 42),
    enhance: (w) => w.addItem('hat', 1, { enhance_level: 16 }),
    durability: (w) => w.addItem('hat', 1, { durability: -1 }),
    slots: (w) => w.setPlayer({ skill_slots: 'bad' }),
    slotItem: (w) => w.setPlayer({ skill_slots: [{ skill_id: 'x', proficiency: 1001 }] }),
    guild: (w) => w.setPlayer({ guild_id: 123 }),
    keyLabel: (w) => w.addKeyItem({ item_id: 'z', name_zh: 42 }),
    crafted: (w) => w.addItem('hat', 1, { crafted_by: 7 }),
    world: (w) => w.setWorld([]),
  };
  for (const [name, cb] of Object.entries(bad)) {
    const a = mapOf(sample());
    const raw = await a.read();
    const l = countingLegacy(null);
    const seen = [];
    const s = quiet(a, { legacy: l, channel: { postMessage: (m) => seen.push(m) } });
    const r = await s.patch(cb);
    assert.equal(r.ok, false, name);
    assert.equal(r.status, 'rejected', name);
    assert.ok(r.reason, name);
    assert.equal(await a.read(), raw, `${name}：主鍵不變`);
    assert.equal(l.writes, 0, `${name}：不鏡像`);
    assert.equal(seen.length, 0, `${name}：不廣播`);
  }
});

test('看不懂的擴充欄位照樣保留；save_meta.rev 型別錯誤的存檔不能寫', async () => {
  const d = sample();
  d.custom_ext = { keep: true };
  d.inventory.items.push({ item_id: 'ore', qty: 1, x_note: 'keep' });
  const a = mapOf(d);
  const r = await quiet(a).patch((w) => w.setFlag('flag_f024_a', 1));
  assert.equal(r.ok, true);
  assert.deepEqual(stored(a).custom_ext, { keep: true });
  assert.equal(stored(a).inventory.items[0].x_note, 'keep');
  const bad = sample(); bad.save_meta.rev = '9';
  const b = mapOf(bad);
  const raw = await b.read();
  const s = quiet(b);
  assert.equal((await s.load()).status, 'unusable');
  assert.equal((await markFlag(s)).status, 'unusable');
  assert.equal(await b.read(), raw);
});

test('容器型別錯誤時回報 unusable，不丟例外、不降級、不寫入', async () => {
  const mutate = {
    'inventory.items': (d) => { d.inventory.items = {}; },
    key_items: (d) => { d.key_items = 'bad'; },
    schema_version: (d) => { d.schema_version = ['1.0']; },
    'player.skill_slots': (d) => { d.player.skill_slots = 'x'; },
  };
  for (const [name, m] of Object.entries(mutate)) {
    const d = sample(); m(d);
    const a = mapOf(d);
    const raw = await a.read();
    const notes = [];
    const s = quiet(a, { onStorageIssue: (i) => notes.push(i) });
    assert.equal((await s.load()).status, 'unusable', name);
    const p = await markFlag(s);
    assert.equal(p.ok, false, name);
    assert.equal(p.status, 'unusable', name);
    assert.equal(notes.length, 0, `${name}：不是儲存裝置的問題`);
    assert.equal((await s.storageStatus()).backend, 'custom');
    assert.equal(await a.read(), raw);
  }
});

test('交易沒有提交時，回呼不會再跑一次（提交失敗、前置失敗兩組）', async () => {
  for (const mode of ['after-callback', 'before-get']) {
    const a = mapOf(sample());
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let notes = 0, calls = 0;
    const seen = [];
    const fail = () => { throw Object.assign(new Error('AbortError'), { name: 'AbortError' }); };
    const adapter = {
      read: (k) => a.read(k),
      async update(fn) { if (mode === 'after-callback') fn(await a.read()); fail(); },
    };
    const s = quiet(adapter, { legacy: l, onStorageIssue: () => notes++, channel: { postMessage: (m) => seen.push(m) } });
    await s.load(); // 先讀過主檔，有可信基準
    const r = await s.patch((w) => { calls++; w.setFlag('flag_f024_count', calls); return calls; });
    assert.equal(calls, 1, mode);
    assert.equal(r.ok, true, mode);
    assert.equal(r.value, 1);
    assert.equal(r.persistent, false);
    assert.equal(r.doc.world_flags.flag_f024_count, 1);
    assert.equal(notes, 1, mode);
    assert.equal(seen.length, 0, '只存在記憶體的結果不廣播');
    assert.equal(hasKeyItem((await s.load()).doc, 'flute'), true);
    assert.equal(JSON.parse(await a.read()).world_flags.flag_f024_count, undefined, '正式主檔沒被改');
    assert.equal(l.reads, 0);
  }
});

test('fallback readonly 時交易失敗，回呼只跑一次，回報 readonly', async () => {
  const a = mapOf(sample());
  let calls = 0;
  const adapter = { read: (k) => a.read(k), async update(fn) { fn(await a.read()); throw new Error('QuotaExceededError'); } };
  const s = quiet(adapter, { fallback: 'readonly' });
  const r = await s.patch((w) => { calls++; w.setFlag('flag_f024_n', calls); });
  assert.equal(calls, 1);
  assert.equal(r.status, 'readonly');
});

test('重新開始、匯入的交易失敗時走降級流程，保留原主檔並回報失敗', async () => {
  for (const mode of ['replace', 'import']) {
    const a = mapOf(sample('ORIGINAL'));
    const raw = await a.read();
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let notes = 0;
    const adapter = { read: (k) => a.read(k), async update(fn) { fn(await a.read()); throw new Error('AbortError'); } };
    const s = quiet(adapter, { legacy: l, onStorageIssue: () => notes++ });
    const f = JSON.stringify(sample('IMPORT'));
    const r = mode === 'replace'
      ? await s.replace(f, { confirmed: true })
      : await s.importFile({ text: async () => f, size: f.length }, { confirmed: true });
    assert.equal(r.ok, false, mode);
    assert.equal(r.status, 'unavailable');
    assert.equal(notes, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
    assert.equal(await a.read(), raw, '原主檔沒變');
    assert.equal(JSON.parse(l.key).player.handle, 'STALE', '沒有鏡像');
    assert.equal((await s.load()).doc.player.handle, 'ORIGINAL', '記憶體以原主檔為基準');
  }
});

test('exportJSON、backupStatus 讀取失敗時降級，不丟例外', async () => {
  for (const mode of ['exportJSON', 'backupStatus']) {
    let notes = 0;
    const fail = () => Promise.reject(new Error('InvalidStateError'));
    const s = quiet({ read: fail, update: fail }, { onStorageIssue: () => notes++ });
    const r = await s[mode]();
    if (mode === 'exportJSON') assert.equal(r, null);
    else { assert.equal(r.persistent, false); assert.equal(r.changed_since_export, false); }
    assert.equal(notes, 1);
  }
});

test('降級後匯入檔案只存在記憶體，回報 persistent: false，不推到舊鍵', async () => {
  const blocked = { open() { throw new Error('SecurityError'); } };
  const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
  const s = quiet(undefined, { legacy: l, indexedDB: blocked });
  const f = JSON.stringify(sample('IMPORT'));
  const r = await s.importFile({ text: async () => f, size: f.length }, { confirmed: true });
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal((await s.load()).doc.player.handle, 'IMPORT');
  await markFlag(s);
  assert.equal(JSON.parse(l.key).player.handle, 'STALE');
  assert.equal(l.reads, 0);
});

test('讀取全域 localStorage 會丟例外時，session 照樣建立、通知一次、可以繼續玩', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Object.assign(new Error('denied'), { name: 'SecurityError' }); } });
  try {
    let notes = 0;
    const s = openSave({ floor: 24, dev: false, storage: null, indexedDB: { open() { throw new Error('SecurityError'); } }, onStorageIssue: () => notes++ });
    assert.equal((await s.load()).status, 'unavailable');
    assert.equal((await markFlag(s)).ok, true);
    assert.equal((await s.storageStatus()).backend, 'memory');
    assert.equal(notes, 1);
    s.close();
    // 只有舊鍵不能用、主檔已經存在時，主檔照常
    const t = openSave({ floor: 24, adapter: mapOf(sample()), dev: false, storage: null, channel: null });
    assert.equal((await markFlag(t)).persistent, true);
    // 主檔是空的：取 localStorage 被拒算「讀取例外」，不建立主檔，回報可顯示的提示
    const e = memoryAdapter();
    const u = openSave({ floor: 24, adapter: e, dev: false, storage: null, channel: null });
    const l = await u.load();
    assert.equal(l.reason, 'legacy-unreadable');
    assert.equal(l.notice, LEGACY_NOTICE);
    assert.equal((await markFlag(u)).reason, 'legacy-unreadable');
    assert.equal(e.map.size, 0);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else delete globalThis.localStorage;
  }
});

test('一般耗材、只有 indestructible、劇情物品、兩個標記都有、舊資料', async () => {
  const d = sample();
  d.inventory.items.push(
    { item_id: 'potion', qty: 2, category: 'consumable' },
    { item_id: 'unbreakable-whetstone', qty: 1, category: 'consumable', indestructible: true },
    { item_id: 'old-letter', qty: 1, key_item: true },
    { item_id: 'oath-ring', qty: 1, key_item: true, indestructible: true },
  );
  const a = mapOf(d);
  const s = quiet(a);
  assert.equal((await s.patch((w) => w.removeItem('potion'))).value, true, '一般耗材可以用掉');
  assert.equal((await s.patch((w) => w.removeItem('unbreakable-whetstone'))).value, true, 'indestructible 只管耐久');
  await rejected(s.patch((w) => w.removeItem('old-letter')), /key item/);
  await rejected(s.patch((w) => w.removeItem('oath-ring')), /key item/);
  await rejected(s.patch((w) => w.removeItem('flute')), /key item/);
});

test('非同步回呼被拒絕後，不會冒出未處理的拒絕', async () => {
  const unhandled = [];
  const h = (e) => unhandled.push(String(e));
  process.on('unhandledRejection', h);
  try {
    for (const cb of [
      async (w) => { await Promise.resolve(); w.setFlag('flag_f094_illegal', true); },
      async () => { await Promise.resolve(); throw new Error('late'); },
      async () => 1,
    ]) {
      const a = mapOf(sample());
      const raw = await a.read();
      const r = await quiet(a).patch(cb);
      assert.equal(r.status, 'rejected');
      assert.equal(await a.read(), raw);
    }
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(unhandled, []);
  } finally { process.off('unhandledRejection', h); }
});

test('extra 不能覆蓋 item_id、qty；數量要是正整數', async () => {
  const a = mapOf(sample());
  const raw = await a.read();
  const s = quiet(a);
  await rejected(s.patch((w) => w.addItem('pack', 1, { item_id: 'flute', qty: 900 })), /item_id/);
  await rejected(s.patch((w) => w.addItem('pack', 1, { qty: 900 })), /qty/);
  await rejected(s.patch((w) => w.addItem('pack', 1, { key_item: true })), /addKeyItem/);
  for (const q of [-1, 0, 1.5, '1']) await rejected(s.patch((w) => w.removeItem('ore', q)), /qty/);
  assert.equal(await a.read(), raw);
});

test('備份提醒比對內容，不只比對 rev（同 rev、重新開始、再匯出、失敗回滾）', async () => {
  const a = mapOf(sample());
  const s = quiet(a);
  const doc = { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } };
  const env = { document: doc, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class { constructor() {} } };
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const other = sample('OTHER'); // 同樣是 rev 7
  assert.equal((await s.replace(JSON.stringify(other), { confirmed: true })).ok, true);
  assert.equal((await s.backupStatus()).changed_since_export, true, '同 rev 的另一份存檔要提醒');
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false, '匯出現在這份後才取消提醒');
  await s.replace(null, { confirmed: true });
  assert.equal((await s.backupStatus()).changed_since_export, true, '重新開始後要提醒');
  // 匯出後一次失敗的寫入不改內容，也不改提醒狀態
  await s.exportFile(env);
  await s.patch((w) => w.setFlag('flag_f094_no', true));
  assert.equal((await s.backupStatus()).changed_since_export, false);
});

test('外部傳入的頻道：close() 不替呼叫方關閉，onChange 的取消函式由呼叫方保管', async () => {
  let calls = 0, closed = 0;
  const handlers = new Set();
  const ch = { postMessage() { calls++; }, close() { closed++; }, addEventListener: (_, h) => handlers.add(h), removeEventListener: (_, h) => handlers.delete(h) };
  const s = quiet(mapOf(sample()), { channel: ch });
  const off = s.onChange(() => {});
  await markFlag(s);
  s.close(); s.close();
  assert.equal(closed, 0);
  assert.equal((await markFlag(s)).ok, true);
  assert.equal(calls, 1, 'close 之後不再廣播');
  assert.equal(handlers.size, 1);
  off();
  assert.equal(handlers.size, 0);
});

test('錯誤訊息是空字串的儲存錯誤，和一般錯誤一樣降級：不標成已保存、不讀舊鍵、不鏡像、不廣播', async () => {
  for (const make of [() => new Error(''), () => new Error('offline'), () => ({}), () => undefined]) {
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let posts = 0, notes = 0;
    const s = quiet(undefined, {
      legacy: l, indexedDB: { open() { throw make(); } },
      channel: { postMessage: () => posts++ }, onStorageIssue: () => notes++,
    });
    const r = await s.load();
    assert.equal(r.status, 'unavailable');
    assert.equal(r.persistent, false);
    const st = await s.storageStatus();
    assert.equal(st.backend, 'memory');
    assert.equal(st.persistent, false);
    assert.ok(st.notice);
    const p = await markFlag(s);
    assert.equal(p.persistent, false);
    assert.deepEqual([l.reads, l.writes, posts, notes], [0, 0, 0, 1]);
  }
});

test('降級後的寫入不把舊快照鏡像回舊鍵：另一個分頁寫的新進度留在主檔和舊鍵', async () => {
  const a = mapOf(createDefault(24, 'FIRST'));
  const l = countingLegacy(await a.read());
  const first = quiet({ read: (k) => a.read(k), update: async () => { throw new Error('connection closed'); } }, { legacy: l });
  await first.load();
  const next = quiet(a, { legacy: l });
  await next.patch((w) => { w.addKeyItem({ item_id: 'flute' }); w.setPlayer({ handle: 'SECOND' }); });
  const r = await markFlag(first);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal(r.doc.player.handle, 'FIRST', '只有 A 的記憶體是舊快照加上臨時變更');
  const main = JSON.parse(await a.read());
  assert.equal(main.player.handle, 'SECOND');
  assert.equal(hasKeyItem(main, 'flute'), true);
  assert.equal(JSON.parse(l.key).player.handle, 'SECOND', '舊鍵維持另一個分頁的版本');
  assert.equal(hasKeyItem(JSON.parse(l.key), 'flute'), true);
});

test('舊鍵讀取丟例外時不當成沒有：主檔是空的就不建立主檔、不鏡像，確認替換也回報失敗', async () => {
  for (const method of ['load', 'patch', 'replace']) {
    const a = memoryAdapter();
    const raw = JSON.stringify(sample('ONLY_SAVE'));
    let writes = 0;
    const legacy = {
      getItem(k) { if (k === LEGACY_KEY) throw Object.assign(new Error('read unavailable'), { name: 'SecurityError' }); return null; },
      setItem() { writes++; },
    };
    const s = quiet(a, { legacy });
    const l = await s.load();
    assert.equal(l.status, 'unavailable', method);
    assert.equal(l.reason, 'legacy-unreadable');
    assert.equal(l.source, 'legacy');
    if (method !== 'load') {
      const r = method === 'patch' ? await markFlag(s) : await s.replace(null, { confirmed: true });
      assert.equal(r.ok, false, method);
      assert.equal(r.status, 'unavailable');
      assert.equal(r.reason, 'legacy-unreadable');
    }
    assert.equal(a.map.size, 0, `${method}：沒有建立主檔`);
    assert.equal(writes, 0, `${method}：沒有寫舊鍵`);
    void raw;
  }
  // 主檔已經存在時，讀不到舊鍵不影響
  const b = mapOf(sample('MAIN'));
  const t = quiet(b, { legacy: { getItem() { throw new Error('x'); }, setItem() {} } });
  assert.equal((await t.load()).status, 'ok');
  assert.equal((await markFlag(t)).ok, true);
});

test('明確停用舊鍵（legacy: null）和沒有這個鍵：主檔是空的就照常建立新存檔', async () => {
  for (const legacy of [null, countingLegacy(null)]) {
    const a = memoryAdapter();
    const s = quiet(a, { legacy });
    assert.equal((await s.load()).status, 'empty');
    assert.equal((await markFlag(s)).ok, true);
    assert.ok(a.map.get(SLOT));
  }
});

test('舊資料標 key_item 的物品：一般 addItem、removeItem 都拒絕，修訂號不變', async () => {
  const d = createDefault(24, 'OLD');
  d.inventory.items = [{ item_id: 'quest', qty: 1, key_item: true }, { item_id: 'ore', qty: 2 }];
  const a = mapOf(d);
  const raw = await a.read();
  const s = quiet(a);
  await rejected(s.patch((w) => w.addItem('quest', 2)), /key item/);
  await rejected(s.patch((w) => w.addItem('quest', 1, { durability: 10 })), /key item/);
  await rejected(s.patch((w) => w.removeItem('quest', 1)), /key item/);
  assert.equal(await a.read(), raw);
  const ok = await s.patch((w) => w.addItem('ore', 3));
  assert.equal(ok.ok, true, '一般堆疊照常');
  assert.equal(ok.doc.inventory.items.find((it) => it.item_id === 'ore').qty, 5);
});

test('同一毫秒連續兩次確認替換：原檔和中間版本都留在隔離區', async () => {
  const a = memoryAdapter(new Map([[SLOT, JSON.stringify(sample('ORIGINAL'))]]));
  const s = quiet(a);
  const t = quiet(a); // 另一個分頁
  const real = Date.now;
  Date.now = () => 1777000000123;
  try {
    assert.equal((await s.replace(JSON.stringify(sample('FIRST')), { confirmed: true })).quarantined, true);
    assert.equal((await t.replace(JSON.stringify(sample('MIDDLE')), { confirmed: true })).quarantined, true);
    assert.equal((await s.replace(JSON.stringify(sample('LAST')), { confirmed: true })).quarantined, true);
  } finally { Date.now = real; }
  const saved = [...a.map.entries()].filter(([k]) => k.startsWith('quarantine-')).map(([, v]) => JSON.parse(v).player.handle).sort();
  assert.deepEqual(saved, ['FIRST', 'MIDDLE', 'ORIGINAL']);
  assert.equal(stored(a).player.handle, 'LAST');
});

test('localStorage 後端：寫隔離副本失敗時主檔不變，重開仍是原檔', async () => {
  const db = new Map();
  const ls = { getItem: (k) => db.get(k) ?? null, setItem(k, v) { if (k.includes('quarantine-')) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); db.set(k, v); } };
  const old = JSON.stringify(sample('OLD_MAIN'));
  db.set('aincrad-save.main', old);
  const s = quiet(localStorageAdapter(ls));
  await s.load();
  const r = await s.replace(JSON.stringify(sample('IMPORT')), { confirmed: true });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'unavailable');
  assert.equal(db.get('aincrad-save.main'), old, '主檔一個位元組都沒變');
  const reopened = quiet(localStorageAdapter(ls));
  assert.equal((await reopened.load()).doc.player.handle, 'OLD_MAIN');
});

test('匯出超過匯入上限的存檔：照樣下載原文，回報實際位元組數和不能匯回，備份提醒不取消', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  let file;
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
  assert.equal((await s.patch((w) => w.setWorld({ text: '雲'.repeat(1750000) }))).ok, true);
  const r = await s.exportFile(env);
  assert.equal(r.ok, true);
  assert.equal(r.bytes, file.size);
  assert.ok(r.bytes > MAX_IMPORT_BYTES);
  assert.equal(r.restorable, false);
  const b = await s.backupStatus();
  assert.equal(b.changed_since_export, true);
  assert.equal(b.exported_restorable, false);
  const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
  assert.equal(back.ok, false);
  assert.equal(back.reason, 'too large');
});

test('匯出剛好等於匯入上限（含多位元組文字）：可以匯回，備份提醒取消', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  await s.patch((w) => w.setWorld({ text: '雲' }));
  const size = (t) => new Blob([t]).size;
  const base = size(a.map.get(SLOT));
  // 每次寫入時間戳長度固定，修訂號從 1 變 2 多不出位數
  await s.patch((w) => w.setWorld({ text: '雲' + 'a'.repeat(MAX_IMPORT_BYTES - base) }));
  let file;
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
  const r = await s.exportFile(env);
  assert.equal(r.bytes, MAX_IMPORT_BYTES);
  assert.equal(r.restorable, true);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
  assert.equal(back.ok, true);
});

test('稀疏陣列等序列化後才變壞的內容：寫入前就拒絕', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  await markFlag(s);
  const raw = a.map.get(SLOT);
  const r = await s.patch((w) => w.setPlayer({ skill_slots: new Array(1) }));
  assert.equal(r.status, 'rejected');
  assert.equal(a.map.get(SLOT), raw);
  assert.equal(inspect(a.map.get(SLOT)).status, 'ok');
});

test('取 globalThis.localStorage 本身被拒：主檔是空的就不建立主檔；恢復後仍能匯入舊存檔', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const old = JSON.stringify(sample('OLD'));
  const ls = fakeLocalStorage({ [LEGACY_KEY]: old });
  let denied = true;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { if (denied) throw Object.assign(new Error('denied'), { name: 'SecurityError' }); return ls; } });
  try {
    const a = memoryAdapter();
    const s = openSave({ floor: 24, adapter: a, dev: false, storage: null, channel: null });
    const l = await s.load();
    assert.equal(l.status, 'unavailable');
    assert.equal(l.reason, 'legacy-unreadable');
    let calls = 0;
    const p = await s.patch((w) => { calls++; w.setFlag('flag_f024_new', true); });
    assert.equal(p.ok, false);
    assert.equal(calls, 0, '回呼沒有執行');
    assert.equal(a.map.size, 0, '沒有建立正式主檔');
    denied = false; // 同一個 session 下次重試就讀得到
    const again = await s.load();
    assert.equal(again.status, 'ok');
    assert.equal(again.doc.player.handle, 'OLD');
    assert.equal(stored(a).player.handle, 'OLD', '恢復後匯入舊存檔');
    assert.equal(ls.getItem(LEGACY_KEY), old);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else delete globalThis.localStorage;
  }
});

test('舊鍵讀不到時，關掉鏡像也一樣拒絕確認替換和匯入；load、patch、replace、importFile 都附同一個提示', async () => {
  for (const mirror of [true, false]) {
    const a = memoryAdapter();
    let readable = false;
    const ls = { m: new Map([[LEGACY_KEY, JSON.stringify(sample('ONLY_SAVE'))]]), getItem(k) { if (!readable) throw new Error('read unavailable'); return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
    const s = quiet(a, { legacy: ls, mirror });
    const f = JSON.stringify(sample('IMPORT'));
    const results = [
      await s.load(),
      await markFlag(s),
      await s.replace(null, { confirmed: true }),
      await s.importFile({ text: async () => f, size: f.length }, { confirmed: true }),
    ];
    for (const r of results) {
      assert.equal(r.status, 'unavailable', `mirror=${mirror}`);
      assert.equal(r.reason, 'legacy-unreadable');
      assert.equal(r.notice, LEGACY_NOTICE);
    }
    assert.equal(a.map.size, 0, `mirror=${mirror}：主檔沒建立`);
    assert.equal((await s.storageStatus()).persistent, true, '主檔後端沒有降級');
    readable = true;
    assert.equal((await s.load()).doc.player.handle, 'ONLY_SAVE', `mirror=${mirror}：恢復後照常匯入`);
  }
});

test('匯出壞掉、欄位不合、主版本較新的存檔：照樣下載救援，但回報不能匯回和原因，提醒不取消', async () => {
  const bad = { ...sample() }; bad.key_items = 'bad';
  const cases = [
    ['{"schema_version":"1.0","pla', 'unusable:json'],
    [JSON.stringify(bad), 'unusable:invalid'],
    [JSON.stringify({ ...sample(), schema_version: '2.0' }), 'newer-major'],
  ];
  for (const [raw, reason] of cases) {
    const a = mapOf(raw);
    const s = quiet(a);
    let file;
    const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
    const r = await s.exportFile(env);
    assert.equal(r.ok, true, reason);
    assert.equal(r.restorable, false, reason);
    assert.equal(r.reason, reason);
    assert.equal(await file.text(), raw, '原文照樣下載');
    const b = await s.backupStatus();
    assert.equal(b.exported_restorable, false);
    assert.equal(b.exported_reason, reason);
    const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
    assert.equal(back.ok, false, `${reason}：真的匯不回去`);
  }
});

test('舊版的匯出紀錄沒有 restorable 欄位：當成未知，不取消提醒', async () => {
  const a = mapOf(sample());
  const raw = await a.read();
  // 先正常匯出一次取得指紋，再把紀錄改成舊格式（拿掉 restorable）
  const s = quiet(a);
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL() { return 'blob:x'; }, revokeObjectURL() {} } };
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const rec = JSON.parse(a.map.get(EXPORT_KEY));
  delete rec.restorable;
  a.map.set(EXPORT_KEY, JSON.stringify(rec));
  const b = await s.backupStatus();
  assert.equal(b.exported_restorable, null);
  assert.equal(b.changed_since_export, true);
  assert.equal(await a.read(), raw);
});

for (const when of ['before load', 'after load']) {
  test(`明確傳入的舊鍵來源在 openSave 時固定，之後改設定物件不影響（${when}）`, async () => {
    const source = (h) => { const m = new Map([[LEGACY_KEY, JSON.stringify(createDefault(15, h))]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
    const A = source('A'), B = source('B');
    const originalB = B.getItem(LEGACY_KEY);
    const cfg = { floor: 24, adapter: memoryAdapter(), legacy: A, channel: null, storage: null, dev: false };
    const s = openSave(cfg);
    try {
      if (when === 'before load') cfg.legacy = B;
      assert.equal((await s.load()).doc.player.handle, 'A');
      if (when === 'after load') cfg.legacy = B;
      assert.equal((await s.patch((w) => w.setFlag('flag_f024_test', true))).ok, true);
      assert.equal(B.getItem(LEGACY_KEY), originalB, 'B 一個位元組都沒變');
      assert.equal(A.getItem(LEGACY_KEY), await s.exportJSON());
    } finally { s.close(); }
  });
}

test('hpMax 採用 #444 公式且 Lv 1–150 與 stats-core 一致', () => {
  assert.equal(hpMax(1), 342);
  assert.equal(hpMax(78), 14500);
  for (let lv = 1; lv <= 150; lv++) {
    assert.equal(hpMax(lv), statsHpMax(lv), `Lv ${lv}`);
  }
  const d1 = createDefault(1);
  assert.equal(d1.player.hp, 342);
  assert.equal(d1.player.hp_max, 342);
});

test('removeKeyItem 可移除舊位置與未標記的過渡期關鍵物品', async () => {
  const base = JSON.parse(FIXTURE);
  base.inventory.items.push({ item_id: 'old-quest-letter', qty: 1, key_item: true });
  base.inventory.items.push({ item_id: 'old-stacked-token', qty: 2, key_item: true });
  base.inventory.items.push({ item_id: 'potion-keep', qty: 3, category: 'consumable' });
  const { adapter, s } = session(80, { raw: JSON.stringify(base) });

  await rejected(s.patch((w) => w.removeKeyItem('old-quest-letter')), /story reason/);

  const r1 = await s.patch((w) => w.removeKeyItem('old-quest-letter', { reason: 'quest-turn-in' }));
  assert.equal(r1.ok, true);
  assert.equal(r1.value, true);
  let doc = stored(adapter);
  assert.equal(hasKeyItem(doc, 'old-quest-letter'), false);
  assert.equal(doc.save_meta.key_item_log.at(-1).item_id, 'old-quest-letter');

  const r2 = await s.patch((w) => w.removeKeyItem(FLUTE, { reason: 'flute-return' }));
  assert.equal(r2.ok, true);
  assert.equal(r2.value, true);
  doc = stored(adapter);
  assert.equal(hasKeyItem(doc, FLUTE), false);
  assert.equal(doc.save_meta.key_item_log.at(-1).item_id, FLUTE);

  const r3 = await s.patch((w) => w.removeKeyItem('old-stacked-token', { reason: 'consume-one' }));
  assert.equal(r3.ok, true);
  assert.equal(r3.value, true);
  doc = stored(adapter);
  assert.equal(doc.inventory.items.find((it) => it.item_id === 'old-stacked-token')?.qty, 1);
  assert.equal(doc.inventory.items.find((it) => it.item_id === 'potion-keep')?.qty, 3);
});

test('寫入時儲存空間不足降級：patch 與後續 load 附 STORAGE_NOTICE，onStorageIssue 只發一次', async () => {
  const base = JSON.stringify(createDefault(80));
  const { s: normalS } = session(80, { raw: base });
  const normalLoad = await normalS.load();
  assert.equal('notice' in normalLoad, false);
  const normalPatch = await normalS.patch((w) => w.setFlag('flag_f080_ok', true));
  assert.equal('notice' in normalPatch, false);

  let issues = 0;
  let failWrite = false;
  const mem = new Map([[SLOT, base]]);
  const adapter = {
    async read(k = SLOT) { return mem.get(k) ?? null; },
    async update(fn, k = SLOT) {
      if (failWrite) throw new Error('QuotaExceededError');
      const out = fn(mem.get(k) ?? null);
      for (const [kk, v] of out?.puts || []) mem.set(kk, v);
      return out?.result;
    },
  };
  const s = openSave({ floor: 80, adapter, legacy: null, channel: null, onStorageIssue: () => { issues++; } });
  await s.load();
  failWrite = true;
  const p = await s.patch((w) => w.setFlag('flag_f080_after_quota', true));
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.deepEqual(p.notice, STORAGE_NOTICE);
  const l = await s.load();
  assert.equal(l.persistent, false);
  assert.deepEqual(l.notice, STORAGE_NOTICE);
  assert.equal(issues, 1);
});

test('addLastAttackBonus 新增、去重、只增不減、拒絕空值與相容舊檔', async () => {
  const base = JSON.parse(FIXTURE);
  delete base.progression.last_attack_bonuses;
  const raw = JSON.stringify(base);
  const { adapter, s } = session(55, { raw });

  await rejected(s.patch((w) => w.addLastAttackBonus('')), /non-empty string/);
  await rejected(s.patch((w) => w.addLastAttackBonus(123)), /non-empty string/);
  assert.equal(adapter.map.get(SLOT), raw, '主檔不變');

  const r1 = await s.patch((w) => w.addLastAttackBonus('la_ironlord_crest'));
  assert.equal(r1.ok, true);
  assert.equal(r1.value, true);
  assert.deepEqual(stored(adapter).progression.last_attack_bonuses, ['la_ironlord_crest']);

  const r2 = await s.patch((w) => w.addLastAttackBonus('la_ironlord_crest'));
  assert.equal(r2.ok, true);
  assert.equal(r2.value, false);
  assert.deepEqual(stored(adapter).progression.last_attack_bonuses, ['la_ironlord_crest']);
});

test('明確標 key_item: false 的同 ID 一般物品不會被當成關鍵物品', async () => {
  const id = 'item-f021-soran-heirloom-flute';
  const norm = { item_id: id, qty: 1, key_item: false, category: 'equipment', durability: 15 };
  const old = { item_id: id, qty: 1 };

  // 1. 只有 key_item: false
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: false, category: 'material' }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    assert.equal(hasKeyItem(base, id), false);
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.ok, true);
    assert.equal(r.value, false);
    const d = stored(adapter);
    assert.equal(d.inventory.items[0].qty, 2);
    assert.equal(d.save_meta.key_item_log, undefined);
    assert.equal(hasKeyItem(d, id), false);
  }

  // 2. false 排在未標記舊笛子前面、與後面
  for (const items of [[norm, old], [old, norm]]) {
    const base = createDefault(24);
    base.inventory.items = structuredClone(items);
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.ok, true);
    assert.equal(r.value, true);
    const d = stored(adapter);
    assert.deepEqual(d.inventory.items, [norm]);
    assert.equal(hasKeyItem(d, id), false);
  }

  // 3. key_item: true 堆疊 qty: 2 只減 1
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: true }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.value, true);
    assert.equal(stored(adapter).inventory.items[0].qty, 1);
  }

  // 4. addKeyItem 不搬 key_item: false 的同 ID 一般物品
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: false, category: 'material' }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.addKeyItem({ item_id: id, name_zh: '笛子' }));
    assert.equal(r.value, true);
    const d = stored(adapter);
    assert.equal(d.inventory.items[0].qty, 2);
    assert.equal(d.key_items.length, 1);
  }
});

// 最小的假 indexedDB：只實作 idbAdapter 用到的 open / transaction / objectStore / get / put 與 versionchange
function fakeIDB() {
  const data = new Map();
  const state = { closed: 0, writes: 0, conns: [] };
  const tick = (f) => queueMicrotask(f);
  const indexedDB = {
    open() {
      const r = {};
      const conn = {
        closed: false,
        close() { conn.closed = true; state.closed++; },
        transaction() {
          if (conn.closed) { const e = new Error('The database connection is closing.'); e.name = 'InvalidStateError'; throw e; }
          const tx = {};
          const store = {
            get(k) { const q = {}; tick(() => { q.result = data.get(k); q.onsuccess?.(); }); return q; },
            put(v, k) { state.writes++; data.set(k, v); },
          };
          tx.objectStore = () => store;
          tx.abort = () => tick(() => tx.onabort?.());
          tick(() => tick(() => tick(() => tx.oncomplete?.())));
          return tx;
        },
      };
      conn.createObjectStore = () => {};
      r.result = conn;
      state.conns.push(conn);
      tick(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
  return { indexedDB, data, state, fire: () => state.conns.forEach((c) => c.onversionchange?.({ newVersion: 2 })) };
}

test('idbAdapter：收到 versionchange 立刻關閉連線並通知上層', async () => {
  const f = fakeIDB();
  let told = 0;
  const a = idbAdapter({ indexedDB: f.indexedDB, name: 'vc', onVersionChange: () => told++ });
  await a.open();
  assert.equal(f.state.closed, 0);
  f.fire();
  assert.equal(f.state.closed, 1, '連線已 close');
  assert.equal(told, 1);
});

for (const fb of ['memory', 'readonly']) {
  test(`versionchange（fallback: ${fb}）：降級、reason 為 versionchange、onStorageIssue 只一次、之後不寫 IndexedDB`, async () => {
    const f = fakeIDB();
    const base = JSON.stringify(createDefault(24));
    f.data.set(SLOT, base);
    const issues = [];
    const s = quiet(undefined, { indexedDB: f.indexedDB, fallback: fb, onStorageIssue: (i) => issues.push(i) });
    assert.equal((await s.load()).status, 'ok');
    assert.equal((await s.storageStatus()).backend, 'indexeddb');
    f.fire(); f.fire();
    const writes = f.state.writes;
    const p = await s.patch((w) => w.setFlag('flag_f024_vc', true));
    if (fb === 'memory') { assert.equal(p.ok, true); assert.equal(p.persistent, false); }
    else { assert.equal(p.ok, false); assert.equal(p.status, 'readonly'); }
    assert.equal(f.state.writes, writes, '不再寫 IndexedDB');
    assert.equal(f.data.get(SLOT), base);
    const l = await s.load();
    assert.equal(l.persistent, false);
    assert.deepEqual(l.notice, STORAGE_NOTICE);
    const st = await s.storageStatus();
    assert.equal(st.backend, fb);
    assert.equal(st.reason, 'versionchange');
    assert.equal(issues.length, 1);
    assert.equal(issues[0].reason, 'versionchange');
    assert.equal(issues[0].backend, fb);
  });
}

test('versionchange 之後進行中的 patch 不卡住、不丟例外：走降級路徑', async () => {
  const f = fakeIDB();
  f.data.set(SLOT, JSON.stringify(createDefault(24)));
  const issues = [];
  const s = quiet(undefined, { indexedDB: f.indexedDB, onStorageIssue: (i) => issues.push(i) });
  await s.load();
  const pending = s.patch((w) => w.setFlag('flag_f024_vc2', true));
  f.fire(); // 連線在 patch 取得交易之前被關
  const p = await pending;
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.equal((await s.load()).doc.world_flags.flag_f024_vc2, true);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].reason, 'versionchange');
});

test('versionchange 對自己傳入的 idbAdapter 也有效', async () => {
  const f = fakeIDB();
  f.data.set(SLOT, JSON.stringify(createDefault(24)));
  const issues = [];
  const s = quiet(idbAdapter({ indexedDB: f.indexedDB, name: 'vc3' }), { onStorageIssue: (i) => issues.push(i) });
  await s.load();
  f.fire();
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_vc3', true))).persistent, false);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].reason, 'versionchange');
});
