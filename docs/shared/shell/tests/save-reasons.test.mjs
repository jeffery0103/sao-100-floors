// 寫存檔失敗時，玩家看到的原因要是中文；原本的狀態和原因代碼放在 detail，給記錄和除錯用。
// 共用存檔的各種失敗結果用假的存檔實例送進來；另有幾項走真的共用存檔，確認接得起來。
// 執行：node --test docs/shared/shell/tests/save-reasons.test.mjs

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { memoryAdapter, createDefault } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);

const opened = [];
after(() => { for (const s of opened) s.close?.(); });

const hasLatin = (s) => /[A-Za-z]{4,}/.test(s.replace(/（[^）]*）/g, ''));
const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s);

// 假的存檔實例：patch 回你指定的結果（或丟錯）
function stubService(patchResult) {
  const warns = [];
  const open = () => ({
    patch: async () => { if (patchResult instanceof Error) throw patchResult; return patchResult; },
    load: async () => ({ status: 'empty', doc: null }),
    onChange: () => () => {},
    close() {},
  });
  const save = createSaveService({ adapter: memoryAdapter(), channel: null, handle: () => 'Tester', open, log: { warn: (...a) => warns.push(a) } });
  opened.push(save);
  const grant = save.forMount({ floor: 80, scene: 'town' });
  const request = () => grant.api.request('flag.set', { name: 'seen', value: true });
  return { save, warns, request, travel: () => save.commitTravel(80, 'town', 'gate'), grantItems: () => save.grantTestItems(80) };
}

// 每一種已知情況：[共用存檔回的失敗結果, 原本的代碼, 中文句子要有的關鍵字]
const KNOWN = [
  [{ ok: false, status: 'readonly', reason: 'newer-major' }, 'readonly: newer-major', /比較新的版本/],
  [{ ok: false, status: 'readonly', reason: 'session' }, 'readonly: session', /唯讀/],
  [{ ok: false, status: 'readonly', reason: 'storage' }, 'readonly: storage', /不能寫入/],
  [{ ok: false, status: 'unusable', reason: 'json' }, 'unusable: json', /損壞/],
  [{ ok: false, status: 'unusable', reason: 'schema_version' }, 'unusable: schema_version', /版本/],
  [{ ok: false, status: 'unusable', reason: 'invalid' }, 'unusable: invalid', /格式/],
  [{ ok: false, status: 'unavailable', reason: 'storage' }, 'unavailable: storage', /儲存空間.*無法使用/],
  [{ ok: false, status: 'unavailable', reason: 'QuotaExceededError' }, 'unavailable: QuotaExceededError', /空間不夠/],
  [{ ok: false, status: 'unavailable', reason: 'legacy-unreadable' }, 'unavailable: legacy-unreadable', /舊版存檔/],
  [{ ok: false, status: 'rejected', reason: 'save guard: world_flags.flag_f081_x' }, 'rejected: save guard: world_flags.flag_f081_x', /不屬於這一層/],
  [{ ok: false, status: 'rejected', reason: 'save invalid: player.col' }, 'rejected: save invalid: player.col', /格式/],
];

for (const [result, detail, pattern] of KNOWN) {
  t(`request：${detail} → 中文原因，原本的代碼在 detail`, async () => {
    const r = await stubService(result).request();
    assert.equal(r.ok, false);
    assert.equal(r.status, 'rejected', 'status 欄位不變');
    assert.equal(r.detail, detail);
    assert.match(r.reason, pattern);
    assert.equal(hasCjk(r.reason), true);
    assert.equal(hasLatin(r.reason), false, r.reason);
    assert.deepEqual(Object.keys(r).sort(), ['detail', 'ok', 'reason', 'status']);
  });

  t(`commitTravel：${detail} → 同一句中文，帶 detail，記錄裡仍有原本的代碼`, async () => {
    const s = stubService(result);
    const r = await s.travel();
    assert.deepEqual(r, { ok: false, reason: (await stubService(result).request()).reason, detail });
    assert.match(r.reason, pattern);
    assert.ok(s.warns.some((args) => args.some((a) => String(a).includes(detail))), '記錄要有原本的代碼');
  });
}

t('grantTestItems：失敗的結果也是同一個形狀', async () => {
  const r = await stubService({ ok: false, status: 'unusable', reason: 'json' }).grantItems();
  assert.deepEqual(Object.keys(r).sort(), ['detail', 'ok', 'reason', 'status']);
  assert.equal(r.status, 'rejected');
  assert.equal(r.detail, 'unusable: json');
  assert.match(r.reason, /損壞/);
});

t('不認得的情況：進度沒有存成（代碼），代碼就是原本的狀態和原因', async () => {
  for (const [result, code] of [
    [{ ok: false, status: 'weird', reason: 'something-new' }, 'weird: something-new'],
    [{ ok: false, status: 'rejected', reason: 'patch callback must be synchronous (IndexedDB transaction)' }, 'rejected: patch callback must be synchronous (IndexedDB transaction)'],
    [{ ok: false, status: 'readonly', reason: 'other' }, 'readonly: other'],
    [{ ok: false, status: 'unusable', reason: 'other' }, 'unusable: other'],
  ]) {
    const r = await stubService(result).request();
    assert.equal(r.reason, `進度沒有存成（${code}）`);
    assert.equal(r.detail, code);
    assert.equal(r.status, 'rejected');
  }
});

t('只有狀態、沒有原因：代碼就是狀態', async () => {
  const r = await stubService({ ok: false, status: 'mystery' }).request();
  assert.equal(r.reason, '進度沒有存成（mystery）');
  assert.equal(r.detail, 'mystery');
});

t('存檔實例丟錯：英文的錯誤文字放在括號裡，不單獨顯示；原因和 detail 都帶得到', async () => {
  const boom = new Error('transaction aborted');
  const s = stubService(boom);
  const r = await s.request();
  assert.deepEqual(r, { ok: false, status: 'rejected', reason: '進度沒有存成（transaction aborted）', detail: 'transaction aborted' });
  const c = await stubService(boom).travel();
  assert.deepEqual(c, { ok: false, reason: '進度沒有存成（transaction aborted）', detail: 'transaction aborted' });
});

t('主程式自己檢查出來的錯（本來就是中文）：原因照用，原本的代碼放在 detail', async () => {
  const grant = realService().save.forMount({ floor: 80, scene: 'town' });
  const r = await grant.api.request('flag.set', { name: 'Bad Name', value: true });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.reason, /^旗標名稱/);
  assert.equal(r.detail, `rejected: ${r.reason}`); // 寫入的回呼裡丟的錯，經共用存檔回來，代碼前面多了狀態
  const p = await grant.api.request('flag.set', 'x');
  assert.match(p.reason, /一般物件/);
  assert.equal(p.detail, p.reason);
});

t('成功的結果形狀不變；撤銷、不支援的請求沒有原因也沒有 detail', async () => {
  const s = stubService({ ok: true, status: 'ok', persistent: true });
  assert.deepEqual(await s.request(), { ok: true, status: 'ok', persistent: true });
  assert.deepEqual(await s.travel(), { ok: true });
  const grant = s.save.forMount({ floor: 80, scene: 'town' });
  assert.deepEqual(await grant.api.request('no.such', {}), { ok: false, status: 'unsupported' });
  grant.revoke();
  assert.deepEqual(await grant.api.request('flag.set', { name: 'a', value: 1 }), { ok: false, status: 'revoked' });
});

// ---- 走真的共用存檔 ----
function realService(main) {
  const adapter = memoryAdapter();
  if (main !== undefined) adapter.map.set('main', typeof main === 'string' ? main : JSON.stringify(main));
  const warns = [];
  const save = createSaveService({ adapter, channel: null, handle: () => 'Tester', log: { warn: (...a) => warns.push(a) } });
  opened.push(save);
  return { save, warns, request: () => save.forMount({ floor: 80, scene: 'town' }).api.request('flag.set', { name: 'seen', value: true }) };
}

t('真的共用存檔：存檔資料壞掉', async () => {
  const s = realService('{壞掉的存檔');
  const r = await s.request();
  assert.equal(r.detail, 'unusable: json');
  assert.match(r.reason, /損壞/);
  const c = await realService('{壞掉的存檔').save.commitTravel(80, 'town', 'gate');
  assert.deepEqual(Object.keys(c).sort(), ['detail', 'ok', 'reason']);
  assert.equal(c.detail, 'unusable: json');
});

t('真的共用存檔：版本比較新（只能讀）', async () => {
  const doc = createDefault(80, 'Tester');
  doc.schema_version = '2.0';
  const r = await realService(doc).request();
  assert.equal(r.status, 'rejected');
  assert.equal(r.detail, 'readonly: newer-major');
  assert.match(r.reason, /比較新的版本/);
});

t('真的共用存檔：內容不合格式、版本標記不認得', async () => {
  const bad = await realService({ schema_version: '1.0' }).request();
  assert.equal(bad.detail, 'unusable: invalid');
  assert.match(bad.reason, /格式/);
  const noVersion = await realService({ schema_version: 'x' }).request();
  assert.equal(noVersion.detail, 'unusable: schema_version');
});
