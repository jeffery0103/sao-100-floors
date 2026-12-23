// 角色頁的內容：把存檔裡的角色資料整理好、產生 HTML。純函式，Node 內建測試，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../pages/character.js');

const FLOORS = {
  7: { floor: 7, title: '第 7 層：常夏賭場', scenes: { town: { title: '沃爾普塔' }, arena: { title: '鬥技場' } } },
  80: { floor: 80, title: '赫利奧斯', scenes: { gate: { title: '破雲站' } } },
  9: { floor: 9, title: '第 9 層', scenes: {} },
};

const makeDoc = (player = {}, meta = {}) => ({
  version: '1.0',
  player: {
    handle: 'Kirito', level: 42, exp: 1234, hp: 3000, hp_max: 4500, col: 1234567, cursor_color: 'Orange', guild_id: 'guild-1',
    skill_slots: ['a', 'b'], ...player,
  },
  save_meta: { rev: 3, placeholder_player: false, ...meta },
  inventory: [{ item_id: 'x' }],
});

const CURRENT = { floor: 7, scene: 'town' };
const args = (over = {}) => ({ doc: makeDoc(), status: 'ok', playerId: 'login-name', current: CURRENT, floors: FLOORS, ...over });

// 取出 HTML 裡某一列的內容；列的格式是 <p class="shell-row shell-info"><span>標籤　內容</span></p>
const row = (html, label) => {
  const m = html.match(new RegExp(`<p class="shell-row shell-info"><span>${label}　([^]*?)</span></p>`));
  return m ? m[1] : null;
};
const rowOrder = (html) => [...html.matchAll(/<p class="shell-row shell-info"><span>([^　<]+)　/g)].map((m) => m[1]);

// ─── loadCharacter ────────────────────────────────────────────────────────────

test('完整的存檔：每一項都對', async () => {
  const { loadCharacter } = await load();
  assert.deepEqual(loadCharacter(args()), {
    status: 'ok',
    name: 'Kirito',
    where: { floor: 7, scene: 'town', floorName: '第 7 層：常夏賭場', sceneName: '沃爾普塔' },
    level: 42,
    exp: 1234,
    hp: 3000,
    hpMax: 4500,
    col: 1234567,
    cursor: { id: 'Orange', zh: '橘' },
    guild: 'guild-1',
    placeholder: false,
  });
});

test('游標顏色三種都有中文：Green 綠、Orange 橘、Red 紅；不認得的是 null', async () => {
  const { loadCharacter } = await load();
  const cursor = (c) => loadCharacter(args({ doc: makeDoc({ cursor_color: c }) })).cursor;
  assert.deepEqual(cursor('Green'), { id: 'Green', zh: '綠' });
  assert.deepEqual(cursor('Orange'), { id: 'Orange', zh: '橘' });
  assert.deepEqual(cursor('Red'), { id: 'Red', zh: '紅' });
  for (const bad of ['Purple', 'green', '', null, 3, {}, undefined]) assert.equal(cursor(bad), null, String(bad));
});

test('placeholder：true 才是 true；false、沒有這個欄位、不是布林都是 false', async () => {
  const { loadCharacter } = await load();
  const ph = (meta) => loadCharacter(args({ doc: makeDoc({}, meta) })).placeholder;
  assert.equal(ph({ placeholder_player: true }), true);
  assert.equal(ph({ placeholder_player: false }), false);
  assert.equal(ph({ placeholder_player: undefined }), false);
  assert.equal(ph({ placeholder_player: 'true' }), false);
  assert.equal(ph({ placeholder_player: 1 }), false);
  const noMeta = makeDoc();
  delete noMeta.save_meta;
  assert.equal(loadCharacter(args({ doc: noMeta })).placeholder, false);
});

test('還沒有存檔：status 是 empty；名稱用登入的玩家名稱；其他項目是 null', async () => {
  const { loadCharacter } = await load();
  const d = loadCharacter({ doc: null, status: 'empty', playerId: 'login-name', current: CURRENT, floors: FLOORS });
  assert.equal(d.status, 'empty');
  assert.equal(d.name, 'login-name');
  assert.deepEqual(d.where, { floor: 7, scene: 'town', floorName: '第 7 層：常夏賭場', sceneName: '沃爾普塔' });
  for (const k of ['level', 'exp', 'hp', 'hpMax', 'col', 'cursor', 'guild']) assert.equal(d[k], null, k);
  assert.equal(d.placeholder, false);
});

test('存檔讀不了：status 是 unusable（讀不了的狀態值、或說 ok 卻沒有資料）；不採用存檔裡的內容', async () => {
  const { loadCharacter } = await load();
  for (const status of ['corrupt', 'locked', 'error', 'unusable', '', undefined, null, 5]) {
    const d = loadCharacter(args({ status, doc: makeDoc() }));
    assert.equal(d.status, 'unusable', String(status));
    assert.equal(d.name, 'login-name', '讀不了時名稱用登入的玩家名稱');
    assert.equal(d.level, null);
    assert.equal(d.placeholder, false);
    assert.deepEqual(d.where?.floor, 7);
  }
  assert.equal(loadCharacter(args({ status: 'ok', doc: null })).status, 'unusable');
  assert.equal(loadCharacter(args({ status: 'ok', doc: 'x' })).status, 'unusable');
  assert.equal(loadCharacter(args({ status: 'ok', doc: [] })).status, 'unusable');
});

test('名稱的順序：存檔的 handle ＞ 登入的玩家名稱 ＞ 空字串', async () => {
  const { loadCharacter } = await load();
  assert.equal(loadCharacter(args()).name, 'Kirito');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: undefined }) })).name, 'login-name');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: '' }) })).name, 'login-name');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: 5 }) })).name, 'login-name');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: null }) })).name, 'login-name');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: undefined }), playerId: null })).name, '');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: undefined }), playerId: undefined })).name, '');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: undefined }), playerId: '' })).name, '');
  assert.equal(loadCharacter(args({ doc: makeDoc({ handle: undefined }), playerId: 12 })).name, '');
  assert.equal(loadCharacter({ doc: null, status: 'empty' }).name, '');
});

test('欄位缺漏、型別不對（字串、負數、NaN、物件、小數、超出範圍）：那一項是 null，不丟錯，其他項目不受影響', async () => {
  const { loadCharacter } = await load();
  const bads = ['12', -5, Number.NaN, Infinity, {}, [], 3.5, null, undefined, true, 2 ** 60];
  for (const bad of bads) {
    const d = loadCharacter(args({ doc: makeDoc({ level: bad, exp: bad, hp: bad, hp_max: bad, col: bad }) }));
    assert.equal(d.status, 'ok');
    for (const k of ['level', 'exp', 'hp', 'hpMax', 'col']) assert.equal(d[k], null, `${k} = ${String(bad)}`);
    assert.equal(d.name, 'Kirito');
    assert.deepEqual(d.cursor, { id: 'Orange', zh: '橘' });
  }
  // 範圍：等級 1～150，生命上限至少 1，其他不能是負數
  const range = (player) => loadCharacter(args({ doc: makeDoc(player) }));
  assert.equal(range({ level: 0 }).level, null);
  assert.equal(range({ level: 151 }).level, null);
  assert.equal(range({ level: 1 }).level, 1);
  assert.equal(range({ level: 150 }).level, 150);
  assert.equal(range({ hp_max: 0 }).hpMax, null);
  assert.equal(range({ hp: 0 }).hp, 0);
  assert.equal(range({ exp: 0 }).exp, 0);
  assert.equal(range({ col: 0 }).col, 0);
  // 整個欄位缺漏
  const d = loadCharacter(args({ doc: { player: {} } }));
  assert.equal(d.status, 'ok');
  assert.equal(d.name, 'login-name');
  for (const k of ['level', 'exp', 'hp', 'hpMax', 'col', 'cursor', 'guild']) assert.equal(d[k], null, k);
  // 沒有 player、player 不是物件
  for (const doc of [{}, { player: null }, { player: 'x' }, { player: [] }]) {
    const e = loadCharacter(args({ doc }));
    assert.equal(e.status, 'ok');
    assert.equal(e.level, null);
    assert.equal(e.name, 'login-name');
  }
});

test('公會：字串 ID 就帶出來；沒有、空字串、不是字串都是 null', async () => {
  const { loadCharacter } = await load();
  const g = (guild_id) => loadCharacter(args({ doc: makeDoc({ guild_id }) })).guild;
  assert.equal(g('knights-of-blood'), 'knights-of-blood');
  for (const bad of [null, undefined, '', 5, {}, []]) assert.equal(g(bad), null, String(bad));
});

test('所在位置：名稱從登錄表拿；拿不到就用編號和 ID；沒有目前位置就是 null', async () => {
  const { loadCharacter } = await load();
  // 第二個參數有傳（包括傳 undefined）就照傳，沒傳才用預設的登錄表
  const where = (current, ...rest) => loadCharacter(args({ current, floors: rest.length ? rest[0] : FLOORS })).where;
  assert.deepEqual(where({ floor: 80, scene: 'gate' }), { floor: 80, scene: 'gate', floorName: '赫利奧斯', sceneName: '破雲站' });
  // 場景不在登錄表：用場景的 ID
  assert.deepEqual(where({ floor: 7, scene: 'secret' }), { floor: 7, scene: 'secret', floorName: '第 7 層：常夏賭場', sceneName: 'secret' });
  // 樓層不在登錄表：用「第 N 層」和場景的 ID
  assert.deepEqual(where({ floor: 55, scene: 'forest' }), { floor: 55, scene: 'forest', floorName: '第 55 層', sceneName: 'forest' });
  // 登錄表整個沒給或是壞的
  assert.deepEqual(where({ floor: 7, scene: 'town' }, undefined), { floor: 7, scene: 'town', floorName: '第 7 層', sceneName: 'town' });
  assert.deepEqual(where({ floor: 7, scene: 'town' }, null), { floor: 7, scene: 'town', floorName: '第 7 層', sceneName: 'town' });
  assert.deepEqual(where({ floor: 7, scene: 'town' }, { 7: null }), { floor: 7, scene: 'town', floorName: '第 7 層', sceneName: 'town' });
  assert.deepEqual(where({ floor: 7, scene: 'town' }, { 7: { title: 5, scenes: 'x' } }), { floor: 7, scene: 'town', floorName: '第 7 層', sceneName: 'town' });
  // 場景名稱不要拿到物件原型上的東西
  assert.deepEqual(where({ floor: 7, scene: 'constructor' }), { floor: 7, scene: 'constructor', floorName: '第 7 層：常夏賭場', sceneName: 'constructor' });
  assert.deepEqual(where({ floor: 7, scene: '__proto__' }), { floor: 7, scene: '__proto__', floorName: '第 7 層：常夏賭場', sceneName: '__proto__' });
  // 沒有場景
  assert.deepEqual(where({ floor: 7 }), { floor: 7, scene: null, floorName: '第 7 層：常夏賭場', sceneName: null });
  // 沒有目前位置或是壞的
  for (const bad of [null, undefined, {}, { floor: 'x' }, { floor: 0 }, { floor: 101 }, { floor: 1.5 }, 'x', 7]) {
    assert.equal(where(bad), null, JSON.stringify(bad));
  }
});

test('回傳的是新的物件：改回傳值不影響 doc，doc 凍結也不出錯', async () => {
  const { loadCharacter } = await load();
  const doc = makeDoc();
  const snapshot = JSON.parse(JSON.stringify(doc));
  const current = { floor: 7, scene: 'town' };
  const d = loadCharacter(args({ doc, current }));
  d.name = 'x';
  d.where.floor = 99;
  d.where.floorName = 'x';
  d.cursor.zh = 'x';
  d.cursor.id = 'x';
  d.level = 1;
  assert.deepEqual(doc, snapshot);
  assert.deepEqual(current, { floor: 7, scene: 'town' });
  // 每次呼叫都是新的物件
  const a = loadCharacter(args());
  const b = loadCharacter(args());
  assert.notEqual(a, b);
  assert.notEqual(a.where, b.where);
  assert.notEqual(a.cursor, b.cursor);
  // 凍結的 doc、current、floors 都能用
  const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
  const frozen = loadCharacter({ doc: deepFreeze(makeDoc()), status: 'ok', playerId: 'p', current: deepFreeze({ floor: 7, scene: 'town' }), floors: deepFreeze(JSON.parse(JSON.stringify(FLOORS))) });
  assert.equal(frozen.level, 42);
});

test('什麼都不給也不丟錯', async () => {
  const { loadCharacter, characterHtml } = await load();
  const d = loadCharacter();
  assert.equal(d.status, 'unusable');
  assert.equal(d.name, '');
  assert.equal(d.where, null);
  assert.equal(typeof characterHtml(d), 'string');
  assert.equal(typeof loadCharacter({}).status, 'string');
});

// ─── characterHtml ────────────────────────────────────────────────────────────

test('完整的存檔：一列一項，順序是名稱、所在位置、等級、經驗值、生命、珂爾、游標顏色、公會', async () => {
  const { loadCharacter, characterHtml } = await load();
  const html = characterHtml(loadCharacter(args()));
  assert.deepEqual(rowOrder(html), ['名稱', '所在位置', '等級', '經驗值', '生命', '珂爾', '游標顏色', '公會']);
  assert.equal(row(html, '名稱'), 'Kirito');
  assert.equal(row(html, '所在位置'), '第 7 層：常夏賭場／沃爾普塔');
  assert.equal(row(html, '等級'), '42');
  assert.equal(row(html, '經驗值'), '1234');
  assert.equal(row(html, '生命'), '3000 / 4500');
  assert.equal(row(html, '珂爾'), '1,234,567');
  assert.equal(row(html, '游標顏色'), '橘（Orange）');
  assert.equal(row(html, '公會'), 'guild-1');
  assert.ok(!html.includes('預設值'));
  assert.ok(!html.includes('還沒有存檔'));
  assert.ok(!html.includes('存檔現在讀不了'));
  assert.ok(!/<script|<iframe/i.test(html));
});

test('placeholder 是 true：最上面有一行說明；false 或沒有這個欄位就沒有', async () => {
  const { loadCharacter, characterHtml } = await load();
  const NOTE = '等級和生命是預設值，還沒有樓層寫入真正的數值。';
  const withNote = characterHtml(loadCharacter(args({ doc: makeDoc({}, { placeholder_player: true }) })));
  assert.ok(withNote.includes(NOTE));
  assert.ok(withNote.indexOf(NOTE) < withNote.indexOf('名稱'), '說明要在最上面');
  assert.ok(withNote.startsWith('<p class="shell-note">'), withNote.slice(0, 60));
  assert.deepEqual(rowOrder(withNote), ['名稱', '所在位置', '等級', '經驗值', '生命', '珂爾', '游標顏色', '公會']);
  assert.ok(!characterHtml(loadCharacter(args({ doc: makeDoc({}, { placeholder_player: false }) }))).includes(NOTE));
  const noMeta = makeDoc();
  delete noMeta.save_meta;
  assert.ok(!characterHtml(loadCharacter(args({ doc: noMeta }))).includes(NOTE));
  // 沒有存檔或讀不了的時候不說這句（根本沒有等級和生命可以顯示）
  assert.ok(!characterHtml(loadCharacter(args({ status: 'empty', doc: null }))).includes(NOTE));
  assert.ok(!characterHtml(loadCharacter(args({ status: 'corrupt', doc: makeDoc({}, { placeholder_player: true }) }))).includes(NOTE));
});

test('還沒有存檔：只顯示名稱和所在位置，加一行「還沒有存檔」', async () => {
  const { loadCharacter, characterHtml } = await load();
  const html = characterHtml(loadCharacter({ doc: null, status: 'empty', playerId: 'login-name', current: CURRENT, floors: FLOORS }));
  assert.deepEqual(rowOrder(html), ['名稱', '所在位置']);
  assert.equal(row(html, '名稱'), 'login-name');
  assert.equal(row(html, '所在位置'), '第 7 層：常夏賭場／沃爾普塔');
  assert.ok(html.includes('<p class="shell-note">還沒有存檔</p>'));
  assert.ok(!html.includes('等級'));
  assert.ok(!html.includes('珂爾'));
});

test('存檔讀不了：只顯示名稱和所在位置，加一行「存檔現在讀不了」', async () => {
  const { loadCharacter, characterHtml } = await load();
  const html = characterHtml(loadCharacter(args({ status: 'corrupt', doc: null })));
  assert.deepEqual(rowOrder(html), ['名稱', '所在位置']);
  assert.ok(html.includes('<p class="shell-note">存檔現在讀不了</p>'));
  assert.ok(!html.includes('還沒有存檔'));
  assert.ok(!html.includes('等級'));
});

test('值是 null 的項目顯示「—」；沒有公會寫「沒有加入公會」', async () => {
  const { loadCharacter, characterHtml } = await load();
  const doc = makeDoc({ level: '5', exp: -1, hp: Number.NaN, hp_max: {}, col: null, cursor_color: 'Pink', guild_id: null });
  const html = characterHtml(loadCharacter(args({ doc })));
  assert.equal(row(html, '等級'), '—');
  assert.equal(row(html, '經驗值'), '—');
  assert.equal(row(html, '生命'), '—');
  assert.equal(row(html, '珂爾'), '—');
  assert.equal(row(html, '游標顏色'), '—');
  assert.equal(row(html, '公會'), '沒有加入公會');
  assert.equal(row(html, '名稱'), 'Kirito');
  // 生命只有一邊壞掉：壞的那邊是「—」
  const half = characterHtml(loadCharacter(args({ doc: makeDoc({ hp: 'x' }) })));
  assert.equal(row(half, '生命'), '— / 4500');
  const half2 = characterHtml(loadCharacter(args({ doc: makeDoc({ hp_max: -1 }) })));
  assert.equal(row(half2, '生命'), '3000 / —');
  // 沒有名稱、沒有位置
  const bare = characterHtml(loadCharacter({ doc: null, status: 'empty' }));
  assert.equal(row(bare, '名稱'), '—');
  assert.equal(row(bare, '所在位置'), '—');
});

test('所有文字都跳脫：名稱、公會 ID、場景和樓層名稱', async () => {
  const { loadCharacter, characterHtml } = await load();
  const floors = { 7: { title: '第 7 層 <i>&"\'', scenes: { town: { title: '<b onclick="x">城&鎮</b>' } } } };
  const doc = makeDoc({ handle: '<img src=x onerror=1>&"\'', guild_id: '<script>alert(1)</script>"&' });
  const html = characterHtml(loadCharacter({ doc, status: 'ok', playerId: 'p', current: CURRENT, floors }));
  assert.ok(!/<img|<script|<b |<i>/i.test(html), html);
  assert.ok(!html.includes('onerror=1>') && !html.includes('<img'));
  assert.equal(row(html, '名稱'), '&lt;img src=x onerror=1&gt;&amp;&quot;&#39;');
  assert.equal(row(html, '公會'), '&lt;script&gt;alert(1)&lt;/script&gt;&quot;&amp;');
  assert.equal(row(html, '所在位置'), '第 7 層 &lt;i&gt;&amp;&quot;&#39;／&lt;b onclick=&quot;x&quot;&gt;城&amp;鎮&lt;/b&gt;');
  // 登入名稱、場景 ID 也是
  const html2 = characterHtml(loadCharacter({ doc: null, status: 'empty', playerId: '<a>"', current: { floor: 55, scene: '<s>' }, floors: {} }));
  assert.equal(row(html2, '名稱'), '&lt;a&gt;&quot;');
  assert.equal(row(html2, '所在位置'), '第 55 層／&lt;s&gt;');
  // 遊戲內其他文字也不能直接放：直接傳給 characterHtml 的資料物件也要跳脫
  const raw = characterHtml({ status: 'ok', name: '<x>', where: { floor: 1, scene: 's', floorName: '<f>', sceneName: '<g>' }, level: 1, exp: 0, hp: 1, hpMax: 1, col: 0, cursor: { id: '<c>', zh: '<z>' }, guild: '<h>', placeholder: false });
  assert.ok(!/<[xfgchz]>/.test(raw), raw);
});

test('珂爾的格式：0、999、1000、1234567、很大的數；不看電腦的語系', async () => {
  const { loadCharacter, characterHtml } = await load();
  const col = (value) => row(characterHtml(loadCharacter(args({ doc: makeDoc({ col: value }) }))), '珂爾');
  assert.equal(col(0), '0');
  assert.equal(col(7), '7');
  assert.equal(col(999), '999');
  assert.equal(col(1000), '1,000');
  assert.equal(col(12345), '12,345');
  assert.equal(col(100000), '100,000');
  assert.equal(col(1234567), '1,234,567');
  assert.equal(col(Number.MAX_SAFE_INTEGER), '9,007,199,254,740,991');
  assert.equal(col(Number.MAX_SAFE_INTEGER + 1), '—');
  // 把會看語系的方法換成會丟錯的，確認這頁沒有用到
  const saved = [Number.prototype.toLocaleString, Intl.NumberFormat];
  Number.prototype.toLocaleString = () => { throw new Error('不能用 toLocaleString'); };
  Intl.NumberFormat = function () { throw new Error('不能用 Intl.NumberFormat'); };
  try {
    assert.equal(col(1234567), '1,234,567');
  } finally {
    [Number.prototype.toLocaleString, Intl.NumberFormat] = saved;
  }
  // 原始碼裡也沒有
  const source = readFileSync(new URL('../pages/character.js', import.meta.url), 'utf8');
  assert.ok(!/toLocale|Intl\./.test(source), '原始碼不能用 toLocale 或 Intl');
});

test('這一頁不碰畫面和儲存空間：原始碼裡沒有 document、localStorage、indexedDB', async () => {
  const source = readFileSync(new URL('../pages/character.js', import.meta.url), 'utf8');
  const code = source.replace(/\/\/.*$/gm, '');
  for (const word of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'window', 'fetch(']) {
    assert.ok(!code.includes(word), `不該出現 ${word}`);
  }
});

test('同樣的輸入結果相同，和電腦的語系無關', async () => {
  const { loadCharacter, characterHtml } = await load();
  const a = characterHtml(loadCharacter(args()));
  const b = characterHtml(loadCharacter(args()));
  assert.equal(a, b);
});

test('所在位置：名稱沒有以「第 N 層」開頭就在前面補上；已經有就不重複（和地圖頁一致）', async () => {
  const { characterHtml } = await load();
  const at = (floor, floorName, sceneName = '破雲站') => row(characterHtml({ status: 'empty', name: 'a', where: { floor, scene: 's', floorName, sceneName } }), '所在位置');
  assert.equal(at(80, '赫利奧斯'), '第 80 層 赫利奧斯／破雲站');
  assert.equal(at(7, '第 7 層：常夏賭場'), '第 7 層：常夏賭場／破雲站');
  assert.equal(at(7, '第 7 層'), '第 7 層／破雲站');
  assert.equal(at(7, '第 7 層 常夏賭場'), '第 7 層 常夏賭場／破雲站');
  // 別層的編號不算：第 17 層的名字不能讓第 7 層省掉前綴
  assert.equal(at(7, '第 17 層：別處'), '第 7 層 第 17 層：別處／破雲站');
  // 名字空的時候只有「第 N 層」，不留多餘的空格
  assert.equal(at(7, '', null), '第 7 層');
  assert.equal(at(7, null, null), '第 7 層');
  // 名字要跳脫，補上的編號是數字
  assert.equal(at(80, '<b>x</b>', null), '第 80 層 &lt;b&gt;x&lt;/b&gt;');
});

test('所在位置：經過登錄表整理的資料，名稱沒有「第 N 層」的也會補上', async () => {
  const { loadCharacter, characterHtml } = await load();
  const html = characterHtml(loadCharacter(args({ doc: null, status: 'empty', current: { floor: 80, scene: 'gate' } })));
  assert.equal(row(html, '所在位置'), '第 80 層 赫利奧斯／破雲站');
  const noEntry = characterHtml(loadCharacter(args({ doc: null, status: 'empty', current: { floor: 55, scene: 'forest' } })));
  assert.equal(row(noEntry, '所在位置'), '第 55 層／forest');
});
