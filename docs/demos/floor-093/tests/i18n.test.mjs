// 雙語字串齊全（FR-14，TC-19、TC-20）。
import test from 'node:test';
import assert from 'node:assert/strict';
import zh from '../i18n/zh-Hant.mjs';
import en from '../i18n/en.mjs';
import { pickLang, fill, createI18n } from '../ui/i18n.mjs';
import { CFG } from '../rules/combat.mjs';

const vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test('兩種語言的鍵完全一致，沒有空字串，插值變數相同', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const k in zh) {
    assert.ok(zh[k].trim() && en[k].trim(), k + ' 是空的');
    assert.deepEqual(vars(en[k]), vars(zh[k]), k + ' 的插值變數不同');
  }
});

test('同一個鍵只定義一次（重複時後面的會蓋掉前面的，不會報錯）', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['zh-Hant', 'en']) {
    const keys = [...readFileSync(new URL(`../i18n/${f}.mjs`, import.meta.url), 'utf8').matchAll(/(?:^|[{,])\s*'([\w.-]+)':/gm)].map(m => m[1]);
    assert.ok(keys.length > 100, f + ' 掃到的鍵太少'); assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), [], f);
  }
});

test('每一招、每個劍技都有名稱', () => {
  for (const k in CFG.moves) for (const p of ['move.', 'tell.', 'how.']) assert.ok(zh[p + k], p + k);
  for (const k in CFG.skills) { assert.ok(zh['skill.' + k], 'skill.' + k); assert.ok(zh['skillNote.' + k], 'skillNote.' + k); }
});

test('語言優先序：網址 > 偏好 > 預設；不認得的值退回下一層', () => {
  assert.equal(pickLang('?lang=en', 'zh-Hant'), 'en');
  assert.equal(pickLang('', 'en'), 'en');
  assert.equal(pickLang('?lang=xx', 'en'), 'en');
  assert.equal(pickLang('?lang=xx', 'yy'), 'zh-Hant');
  assert.equal(pickLang(), 'zh-Hant');
});

test('插值、缺英文時回退中文、缺鍵時不顯示鍵名', () => {
  assert.equal(fill('冷卻 {s} 秒', { s: 3 }), '冷卻 3 秒');
  const i = createI18n('en');
  assert.equal(i.t('hud.cool', { s: 2 }), 'Switch in 2 s');
  const warn = console.warn; let logged = 0; console.warn = () => logged++;        // sd-api §4：缺字串回空字串並 console.warn
  try { assert.equal(i.t('no.such.key'), ''); } finally { console.warn = warn; }
  assert.equal(logged, 1);
  i.lang = 'zh-Hant'; assert.equal(i.t('boss.name'), '未至黎明的夜天使');
});

test('原始碼與 index.html 用到的每個鍵都在字串表裡（動態組字的鍵由上面逐招的測試涵蓋）', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const files = ['index.html', 'game.mjs', ...['ui', 'zones'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url)).filter(f => f.endsWith('.mjs')).map(f => `${d}/${f}`))];
  const used = new Set();
  for (const f of files) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\bt\('([\w.-]+)'(?!\s*\+)/g)) used.add(m[1]);
    for (const m of src.matchAll(/data-i18n(?:-title)?="([\w.-]+)"/g)) used.add(m[1]);
  }
  assert.ok(used.size > 50, '掃到的鍵太少：' + used.size);
  for (const k of used) assert.ok(k in zh, `${k} 不在 zh-Hant.mjs`);
});
