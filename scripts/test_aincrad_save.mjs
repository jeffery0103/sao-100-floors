// AI-assisted（Claude Code），經 jeffery0103 校閱。
// 在 repo 根目錄執行：node --test scripts/test_aincrad_save.mjs（Node 18+，不需安裝套件）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  openSave, memoryAdapter, inspect, hasKeyItem, itemsByTab, createDefault, hpMax, entryLevel,
  LEGACY_KEY, SLOT, EXPORT_KEY, MAX_IMPORT_BYTES, isUnlocked, devFromURL, localStorageAdapter,
} from '../docs/shared/aincrad-save/save.js';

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
const f032 = await import('../docs/demos/floor-032/save-schema.js');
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

test('舊寫法整個重建 inventory 時，關鍵物品因為放在最上層而保住', async () => {
  const legacy = fakeLocalStorage();
  const { adapter, s } = session(80, { raw: FIXTURE, legacy });
  await s.patch((w) => w.addKeyItem({ item_id: FLUTE }));
  // 模擬目前第 15 層 persistState()：讀舊鍵、整個重建 inventory、合併 world_flags、寫回舊鍵
  const save = JSON.parse(legacy.getItem(LEGACY_KEY));
  save.inventory = { equipped: { main_hand: 'f015-sword', off_hand: null, coat_armor: null, boots: null, accessory: null }, items: [{ item_id: 'item-f015-tide-gauge-dial', qty: 1 }], crystals: save.inventory.crystals };
  save.world_flags = { ...save.world_flags, flag_f015_new: true };
  save.saved_at_iso = new Date(Date.now() + 1000).toISOString();
  legacy.setItem(LEGACY_KEY, JSON.stringify(save));

  const loaded = (await s.load()).doc;
  assert.equal(loaded.world_flags.flag_f015_new, true, '舊鍵較新時採用舊鍵');
  assert.equal(hasKeyItem(loaded, FLUTE), true, '笛子還在');
  assert.equal(loaded.inventory.items.some((it) => it.item_id === 'potion-basic'), false, '一般物品仍會被重建清掉（相容性備註）');
  await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
  assert.equal(stored(adapter).world_flags.flag_f015_new, true);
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

test('唯讀 session（TD、測試模式）永遠不寫', async () => {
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

test('舊鍵較新時合併，不整份蓋掉：關鍵物品、別層旗標和 floorNNN_world 保留，只採用第 15 層會寫的部分', async () => {
  const legacy = fakeLocalStorage();
  const { adapter, s } = session(24, { raw: FIXTURE, legacy });
  const stale = JSON.parse(FIXTURE); // 第 15 層頁面打開時讀到的舊快照
  await s.patch((w) => {
    w.addKeyItem({ item_id: 'item-f024-river-seal' });
    w.setFlag('flag_f024_ferry_fixed', true);
    w.setWorld({ map: 'north' });
  });
  // 模擬未遷移的寫法：拿舊快照改了自己的部分，整份寫回舊鍵，時間較新
  stale.player.level = 31;
  stale.world_flags.flag_f015_new = true;
  stale.floor015_world = { ...stale.floor015_world, weaponId: 'axe' };
  stale.progression.cleared_bosses = [...stale.progression.cleared_bosses, 15];
  stale.saved_at_iso = new Date(Date.now() + 1000).toISOString();
  legacy.setItem(LEGACY_KEY, JSON.stringify(stale));

  const d = (await s.load()).doc;
  assert.equal(d.key_items.some((k) => k.item_id === 'item-f024-river-seal'), true, '關鍵物品還在');
  assert.equal(d.world_flags.flag_f024_ferry_fixed, true, '別層旗標用共用存檔的值');
  assert.deepEqual(d.floor024_world, { map: 'north' });
  assert.equal(d.player.level, 31, '第 15 層寫的角色數值採用');
  assert.equal(d.world_flags.flag_f015_new, true);
  assert.equal(d.floor015_world.weaponId, 'axe');
  assert.ok(d.progression.cleared_bosses.includes(15));
  const r = await s.patch((w) => w.setFlag('flag_f024_bell', true));
  assert.equal(r.ok, true);
  const after = stored(adapter);
  assert.equal(after.key_items.some((k) => k.item_id === 'item-f024-river-seal'), true);
  assert.equal(after.player.level, 31);
  upstreamValid(after);
});

test('LEGACY_MIRROR 關掉（mirror: false）：不寫回舊鍵、不回讀；共用存檔是空的時仍匯入一次', async () => {
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const { adapter, s } = session(21, { legacy, mirror: false });
  await s.patch((w) => w.setFlag('flag_f021_x', true));
  assert.equal(stored(adapter).save_meta.migrated_from, `localStorage:${LEGACY_KEY}`);
  assert.equal(legacy.getItem(LEGACY_KEY), FIXTURE, '不鏡像');
  const newer = JSON.parse(FIXTURE);
  newer.player.level = 99;
  newer.saved_at_iso = new Date(Date.now() + 1000).toISOString();
  legacy.setItem(LEGACY_KEY, JSON.stringify(newer));
  assert.notEqual((await s.load()).doc.player.level, 99, '不回讀');
});

test('匯入舊備份會換成現在的時間，舊鍵較晚的時間不會把它蓋回去', async () => {
  const legacy = fakeLocalStorage();
  const old = JSON.parse(FIXTURE);
  old.saved_at_iso = new Date(Date.now() - 1000).toISOString(); // 比備份新，但比匯入的時間舊
  legacy.setItem(LEGACY_KEY, JSON.stringify(old));
  legacy.setItem = () => { throw new Error('quota'); }; // 鏡像寫不進去
  const { adapter, s } = session(21, { raw: FIXTURE, legacy });
  const backup = createDefault(5, 'IMPORTED');
  backup.saved_at_iso = '2020-01-01T00:00:00.000Z';
  const file = { size: 10, text: async () => JSON.stringify(backup) };
  assert.equal((await s.importFile(file, { confirmed: true })).ok, true);
  assert.ok(stored(adapter).saved_at_iso > '2026');
  const d = (await s.load()).doc;
  assert.equal(d.player.handle, 'IMPORTED', '讀到的是匯入的備份，不是舊鍵');
  assert.equal(d.save_meta.created_by, 'f005');
});

test('IndexedDB 開不了：改用 localStorage；連 localStorage 都不能用就只存在記憶體，遊戲照玩', async () => {
  const brokenIDB = { open() { throw new Error('SecurityError'); } };
  const ls = fakeLocalStorage();
  const a = openSave({ floor: 24, legacy: ls, indexedDB: brokenIDB, channel: null, dev: false });
  assert.equal((await a.patch((w) => w.setFlag('flag_f024_x', true))).ok, true);
  assert.equal(await a.backend(), 'localStorage');
  assert.equal(JSON.parse(ls.getItem(LEGACY_KEY)).world_flags.flag_f024_x, true);
  const b = openSave({ floor: 24, legacy: null, indexedDB: undefined, channel: null, dev: false });
  assert.equal((await b.patch((w) => w.setFlag('flag_f024_x', true))).ok, true);
  assert.equal(await b.backend(), 'memory');
  assert.equal((await b.load()).doc.world_flags.flag_f024_x, true);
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
