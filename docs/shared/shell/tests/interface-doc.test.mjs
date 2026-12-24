// 介面文件與範例的檢查：名稱要出現、程式區塊要能通過語法檢查、
// 範例不引用 three.js、有標狀態的項目要帶上狀態字。
// 只用 Node 內建的測試，不連網路。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mount as mountMinimal } from '../examples/minimal-module.js';
import { createScope } from '../scope.js';
import { FLOORS } from '../registry.js';
import { SHARED_SYSTEMS } from '../descriptor.js';
import { DEFAULTS } from '../services/settings.js';

const here = dirname(fileURLToPath(import.meta.url));
const shellDir = join(here, '..');
const docPath = join(shellDir, 'INTERFACE.md');
const readmePath = join(shellDir, 'README.md');
const examplePaths = [
  join(shellDir, 'examples', 'minimal-module.js'),
  join(shellDir, 'examples', 'floor-entry.js'),
];

// 換行統一成 LF；取出的檔案可能是 CRLF
const normalize = (text) => text.replace(/\r\n/g, '\n');
const read = (file) => (existsSync(file) ? normalize(readFileSync(file, 'utf8')) : '');
const doc = read(docPath);

// 規格裡必須在文件中出現的名稱
const REQUIRED_NAMES = [
  'module_api', 'floor', 'title', 'renderer', 'zone_id', 'entry', 'scenes', 'safe_point',
  'required', 'optional', 'actions', 'hud_slots', 'shared',
  'mount', 'unmount', 'focus', 'beforeUnmount', 'deadlineMs',
  'bindCanvas', 'onFrame', 'toast', 'splash', 'snapshot', 'request', 'flag.set',
  'revoked', 'unsupported', 'rejected',
  'readyWhen', 'failedWhen', 'view-only', 'lastTravel', 'commit-failed', 'superseded',
  // 規格新增的項目
  'tick', 'owner', 'inventory.', 'reward.claim', 'playerId',
  'escMode', 'quality', 'observeMode', 'skipIntro', 'reduceMotion', 'minimap', 'audioMuted', 'audioEffects', 'audioAmbient',
  'scope.listen', 'scope.close', 'scenes[id].renderer', 'legacy-frame.js',
  'params', 'forward', 'progress', 'readyTimeoutMs',
];

// 狀態字：項目若標了狀態，同一行就要有其中一個
const STATUS_WORDS = ['尚未實作', '實作中', '草案', '預留'];

// 這些項目還沒有實作。出現在文字行（不含程式區塊）時，同一行必須帶狀態字。
// 某一項實作完成後，要從這裡拿掉，並更新文件第 8 節。
const STATUS_TERMS = [
  /inventory\.|reward\.claim/,
];

function fencedBlocks(text) {
  const out = [];
  const re = /^```([\w-]*)\n([\s\S]*?)^```$/gm;
  let m;
  while ((m = re.exec(normalize(text)))) out.push({ lang: m[1], code: m[2] });
  return out;
}

function proseLines(text) {
  let inFence = false;
  return normalize(text).split('\n').filter((line) => {
    if (line.startsWith('```')) { inFence = !inFence; return false; }
    return !inFence;
  });
}

// 用 node --check 檢查語法；寫到暫時資料夾的 .mjs，檢查完就刪
function checkSyntax(code, dir, name) {
  const file = join(dir, name);
  writeFileSync(file, code);
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

// 換行是 CRLF 時（例如 Windows 的自動換行設定取出的檔案），檢查要照樣正確
test('換行是 CRLF 時，程式區塊和文字行的檢查照樣正確', () => {
  const crlf = '```js\r\nconst a = 1;\r\n```\r\n\r\n- 狀態：草案\r\n';
  assert.equal(fencedBlocks(crlf).length, 1);
  assert.equal(fencedBlocks(crlf)[0].code, 'const a = 1;\n');
  assert.deepEqual(proseLines(crlf), ['', '- 狀態：草案', '']);
  assert.ok(fencedBlocks(doc.replace(/\n/g, '\r\n')).length > 0, '轉成 CRLF 後找不到程式區塊');
});

test('INTERFACE.md 存在', () => {
  assert.ok(existsSync(docPath), 'INTERFACE.md 不存在');
});

test('規格裡的名稱都出現在 INTERFACE.md', () => {
  const missing = REQUIRED_NAMES.filter((n) => !doc.includes(n));
  assert.deepEqual(missing, []);
});

test('INTERFACE.md 的 js 與 json 程式區塊語法正確', () => {
  const blocks = fencedBlocks(doc).filter((b) => b.lang === 'js' || b.lang === 'json');
  assert.ok(blocks.length > 0, '沒有找到 js 或 json 程式區塊');
  const dir = mkdtempSync(join(tmpdir(), 'shell-iface-'));
  try {
    blocks.forEach((b, i) => {
      if (b.lang === 'json') JSON.parse(b.code);
      else checkSyntax(b.code, dir, `block-${i}.mjs`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('兩個範例檔語法正確，而且沒有引用 three.js', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shell-example-'));
  try {
    for (const file of examplePaths) {
      assert.ok(existsSync(file), `${basename(file)} 不存在`);
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /three/i, `${basename(file)} 引用了 three.js`);
      checkSyntax(text, dir, `${basename(file, '.js')}.mjs`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('文件有實作狀態的章節，還沒做的項目有標出來', () => {
  // 進行中的項目做完後，文件裡可以沒有「實作中」；但只要還有沒做的項目，就要有「尚未實作」
  assert.ok(doc.includes('## 8. 實作狀態'), '文件沒有「實作狀態」這一節');
  assert.ok(doc.includes('尚未實作'), '文件沒有「尚未實作」');
});

test('帶狀態的項目，文字行上都有狀態字', () => {
  const bad = proseLines(doc).filter((line) =>
    STATUS_TERMS.some((re) => re.test(line)) && !STATUS_WORDS.some((w) => line.includes(w)));
  assert.deepEqual(bad, []);
});

test('README 連到 INTERFACE.md', () => {
  assert.ok(read(readmePath).includes('INTERFACE.md'), 'README 沒有連到 INTERFACE.md');
});

test('INTERFACE.md 的相對連結都指向存在的檔案', () => {
  const links = [...doc.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]);
  const missing = links
    .filter((href) => !/^[a-z]+:/i.test(href))
    .filter((href) => !existsSync(join(shellDir, href)));
  assert.deepEqual(missing, []);
});

// ---- 範例行為：用假服務掛載 minimal-module.js，走到門，按互動 ----
// 假的瀏覽器物件只給範例用到的部分；測完一律還原。

async function withBrowserStubs(fn) {
  const fakeCtx = { fillStyle: '', fillRect() {}, clearRect() {} };
  const fakeEl = () => ({ style: {}, tabIndex: 0, width: 0, height: 0, focus() {}, remove() {}, getContext: () => fakeCtx });
  globalThis.document = { createElement: fakeEl };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.innerWidth = 800;
  globalThis.innerHeight = 600;
  try {
    return await fn();
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
}

function fakeServices({ withSave, saveOk = true, saveStatus = 'rejected' }) {
  const calls = { travel: [], toast: [], saves: [] };
  const frame = { subs: [], onFrame(fn) { this.subs.push(fn); return () => {}; } };
  let handler = null;
  const input = {
    bindCanvas(_canvas, opts) {
      handler = opts;
      const release = () => {};
      release.tick = () => {};
      return release;
    },
  };
  const services = {
    input,
    frame,
    ui: { toast: (t) => calls.toast.push(t), splash() {} },
    travel: { request: (floor, scene) => { calls.travel.push([floor, scene]); return true; } },
  };
  if (withSave) {
    services.save = {
      request: async (name, payload) => {
        calls.saves.push([name, payload]);
        if (saveOk) return { ok: true, status: 'ok', persistent: false };
        return saveStatus === 'revoked' ? { ok: false, status: 'revoked' } : { ok: false, status: 'rejected', reason: '假的失敗' };
      },
    };
  }
  return { services, calls, frame, getHandler: () => handler };
}

// 走到門附近（門在 80,80，玩家從 200,200 開始），再按互動
async function walkToDoorAndInteract(env) {
  const h = env.getHandler();
  const step = (dt) => env.frame.subs.forEach((fn) => fn(dt, 0));
  const press = (id, phase) => h.dispatch({ id, phase, time: 0 });
  press('move.left', 'start'); for (let i = 0; i < 14; i++) step(0.05); press('move.left', 'stop');
  press('move.forward', 'start'); for (let i = 0; i < 14; i++) step(0.05); press('move.forward', 'stop');
  const result = h.dispatch({ id: 'world.interact', phase: 'fire', time: 0 });
  await new Promise((r) => setImmediate(r));   // 讓寫入的 Promise 跑完
  return result;
}

async function mountExample(opts) {
  const env = fakeServices(opts);
  const scope = createScope('test');
  const host = { clientWidth: 800, clientHeight: 600, append() {} };
  const instance = await mountMinimal(host, env.services, {
    signal: new AbortController().signal, scope, floor: 999, scene: 'hall', safePoint: 'gate', log: console,
  });
  return { ...env, instance };
}

test('範例：有 save 時先寫旗標，寫入成功才換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true });
  try {
    assert.equal(await walkToDoorAndInteract(env), 'accepted');
    assert.deepEqual(env.calls.saves, [['flag.set', { name: 'door_used', value: true }]]);
    assert.deepEqual(env.calls.travel, [[80, 'town']]);
  } finally { await env.instance.unmount(); }
}));

test('範例：沒有 save 時也能換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: false });
  try {
    assert.equal(await walkToDoorAndInteract(env), 'accepted');
    assert.deepEqual(env.calls.travel, [[80, 'town']]);
  } finally { await env.instance.unmount(); }
}));

test('範例：寫入失敗時不換層，顯示提示', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true, saveOk: false });
  try {
    await walkToDoorAndInteract(env);
    assert.deepEqual(env.calls.travel, []);
    assert.deepEqual(env.calls.toast, ['進度沒有寫入']);
  } finally { await env.instance.unmount(); }
}));

// ---- 對照程式：README 的表、網址參數、共用系統清單 ----

const readme = read(readmePath);
const URL_PARAMS = ['floor', 'scene', 'linkstart', 'esc', 'dev', 'touch', 'hudDebug'];

// 列出目錄下所有檔案（相對路徑，用 / 分隔）
function listFiles(dir, rel = '') {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const next = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, next) : [next];
  });
}

const shellFiles = listFiles(shellDir).filter((f) => !f.startsWith('tests/') && !f.startsWith('examples/'));

test('README 的檔案表列到 docs/shared/shell/ 底下每一個程式檔，也列了 tests/ 和 examples/', () => {
  const programs = shellFiles.filter((f) => /\.(js|html)$/.test(f));
  assert.deepEqual(programs.filter((f) => !readme.includes(`\`${f}\``)), []);
  for (const dir of ['tests/', 'examples/']) {
    assert.ok(readme.includes(`\`${dir}\``), `README 沒有列 ${dir}`);
  }
});

test('README 的網址參數表列出每個參數', () => {
  const missing = URL_PARAMS.filter((p) => !new RegExp(`^\\|\\s*\`${p}\`\\s*\\|`, 'm').test(readme));
  assert.deepEqual(missing, []);
});

test('每個網址參數都有程式讀它', () => {
  const code = shellFiles.filter((f) => f.endsWith('.js')).map((f) => read(join(shellDir, f))).join('\n');
  assert.deepEqual(URL_PARAMS.filter((p) => !code.includes(`get('${p}')`)), []);
});

test('README 列出登錄的場景（照 registry.js 的標題）', () => {
  const titles = Object.values(FLOORS).flatMap((f) => Object.values(f.scenes).map((s) => s.title.replace(/（.*）$/, '')));
  assert.ok(titles.length >= 3, '登錄的場景太少，檢查方式可能失效');
  assert.deepEqual(titles.filter((t) => !readme.includes(t)), []);
});

test('README 寫了怎麼跑測試，也指向測試場景的測試資料夾', () => {
  assert.ok(readme.includes('node --test docs/shared/shell/tests/'), '沒有主程式測試的指令');
  assert.ok(readme.includes('docs/demos/floor-080/shell/tests'), '沒有測試場景的測試位置');
});

test('README 和 INTERFACE 沒有舊的接入編號 S23', () => {
  assert.ok(!readme.includes('S23') && !doc.includes('S23'));
});

test('INTERFACE 第 6 節的共用系統清單和 descriptor.js 的 SHARED_SYSTEMS 一模一樣', () => {
  const line = doc.split('\n').find((l) => l.startsWith('- 目前的共用系統清單'));
  assert.ok(line, '第 6 節沒有共用系統清單');
  const names = [...line.matchAll(/`([a-z][a-z-]*)`/g)].map((m) => m[1]);
  assert.deepEqual(names, SHARED_SYSTEMS);
});

test('INTERFACE 第 6 節提醒：路石的 travel 和主程式的 travel 服務不是同一件事', () => {
  const section = doc.slice(doc.indexOf('## 6.'), doc.indexOf('## 7.'));
  assert.ok(section.includes('路石') && section.includes('`travel`'));
});

test('INTERFACE 第 4.1 節寫了 touch=1 和 hudDebug=1', () => {
  assert.ok(doc.includes('`touch=1`') && doc.includes('`hudDebug=1`'));
});

test('描述檔範例通得過主程式的描述檔檢查', async () => {
  const { exampleFloor } = await import('../examples/floor-entry.js');
  const { checkFloorEntry } = await import('../descriptor.js');
  const result = checkFloorEntry(exampleFloor, { available: ['input', 'ui', 'frame', 'travel', 'save', 'settings', 'session'] });
  assert.equal(result.ok, true, result.detail);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.shared['quest-log'], false);
  assert.equal(result.shared.shop, false);
});

// ---- 設定與玩家名稱 ----

test('文件提到 audioVolume 的段落，都講到它已經拿掉', () => {
  const paragraphs = doc.split(/\n\s*\n/).filter((p) => p.includes('audioVolume'));
  assert.ok(paragraphs.length > 0, '文件沒有提到 audioVolume，檢查方式可能失效');
  assert.deepEqual(paragraphs.filter((p) => !p.includes('拿掉')), []);
});

test('INTERFACE 的設定鍵表，鍵的集合和 settings.js 的 DEFAULTS 完全一樣', () => {
  const lines = doc.split('\n');
  const start = lines.findIndex((l) => l.startsWith('| 鍵 |'));
  assert.ok(start >= 0, '文件沒有設定鍵表');
  const keys = [];
  for (let i = start + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const m = lines[i].match(/^\|\s*`([A-Za-z]+)`\s*\|/);
    if (m) keys.push(m[1]);
  }
  assert.deepEqual([...keys].sort(), Object.keys(DEFAULTS).sort());
});

// ---- 任務頁和地圖頁：描述檔欄位和實作狀態 ----

test('INTERFACE 描述檔欄位表有 quests 和 zones，都標草案', () => {
  const rows = doc.split('\n').filter((l) => /^\|\s*`(quests|zones)`\s*\|/.test(l));
  assert.equal(rows.length, 2, '描述檔欄位表沒有 quests 和 zones 兩列');
  for (const row of rows) assert.ok(row.includes('草案'), `缺少草案：${row}`);
});

test('INTERFACE 實作狀態表有 quests、zones 那一列，寫的是任務頁和地圖頁已接進選單（不再寫「還沒有接進選單」）', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('描述檔的 quests、zones'));
  assert.ok(row, '§8 沒有 quests、zones 那一列');
  assert.ok(row.includes('已接進選單'), 'quests、zones 那一列沒有寫任務頁和地圖頁已接進選單');
  assert.ok(!doc.includes('還沒有接進選單'), 'INTERFACE 還寫著「還沒有接進選單」');
});

// ── ui.menuOpen、ui.onMenuChange（草案）──

const MENU_NAMES = ['ui.menuOpen', 'ui.onMenuChange'];

test('ui 那一節提到 ui.menuOpen 和 ui.onMenuChange，每一條都標草案', () => {
  const start = doc.indexOf('### 4.3 `ui`');
  assert.ok(start >= 0, '找不到 ui 那一節');
  const end = doc.indexOf('\n### ', start + 1);
  // 一段 = 兩個空行之間連續的文字行（子項目算同一段）
  const paragraphs = proseLines(doc.slice(start, end < 0 ? undefined : end)).join('\n').split(/\n\s*\n/);
  for (const name of MENU_NAMES) {
    const hits = paragraphs.filter((p) => p.includes(name));
    assert.ok(hits.length > 0, `ui 那一節沒有提到 ${name}`);
    assert.ok(hits.every((p) => p.includes('草案')), `${name} 所在的那一段沒有「草案」`);
  }
});

test('ui 那一節寫清楚：只通知、主程式不替樓層暫停而樓層可以自己暫停、舊頁收不到，並附程式例子', () => {
  const start = doc.indexOf('### 4.3 `ui`');
  const end = doc.indexOf('\n### ', start + 1);
  const section = doc.slice(start, end < 0 ? undefined : end);
  assert.match(section, /不會(自己)?降低/, '沒有說主程式不會自己降低繪製');
  assert.match(section, /不會替樓層暫停/, '沒有說主程式不會替樓層暫停');
  assert.match(section, /要不要暫停由樓層自己決定/, '沒有說樓層可以自己決定暫停');
  assert.match(section, /照常每一幀呼叫/, '沒有說選單開著時每幀回呼照常');
  assert.match(section, /嵌入的舊頁[^\n]*postMessage/, '沒有說嵌入的舊頁怎麼收到選單開關的通知');
  const blocks = fencedBlocks(section).filter((b) => b.lang === 'js');
  assert.ok(blocks.some((b) => b.code.includes('onMenuChange') && b.code.includes('menuOpen')), '沒有附用法的程式例子');
});

test('實作狀態表有一列寫 ui.menuOpen、ui.onMenuChange 是草案', () => {
  const table = doc.slice(doc.indexOf('## 8. 實作狀態'));
  const rows = table.split('\n').filter((line) => line.startsWith('|') && MENU_NAMES.every((n) => line.includes(n)));
  assert.equal(rows.length, 1, '狀態表沒有 ui.menuOpen、ui.onMenuChange 這一列');
  assert.ok(rows[0].includes('草案'));
});

// ---- 選單的四個分頁、存檔、第 7 層 ----

test('INTERFACE 的 save 那一節：snapshot 的 status，和存檔唯讀、壞掉、儲存出問題時的狀態值', () => {
  const start = doc.indexOf('### 4.4 `save`');
  const end = doc.indexOf('### 4.5');
  assert.ok(start >= 0 && end > start, '找不到 save 那一節');
  const section = doc.slice(start, end);
  for (const word of ['readonly', 'unusable', 'unavailable']) {
    assert.ok(section.includes(word), `save 那一節沒有 ${word}`);
  }
  assert.ok(section.includes('`status`'), 'save 那一節沒有說 snapshot 可能多帶 status');
});

test('README 的系統選單寫了四個分頁和開發分頁，而且不再寫舊的「只有設定頁」', () => {
  for (const word of ['物品', '任務', '地圖', '設定', '開發']) {
    assert.ok(readme.includes(word), `README 沒有提到 ${word}`);
  }
  assert.ok(!readme.includes('目前選單只有設定頁'), 'README 還寫著舊的「只有設定頁」');
});

test('README 不再登錄第 7 層：場景表沒有沃爾普塔，也沒有第 7 層（第 7 層是本機試驗，不放進上游版本）', () => {
  assert.ok(!readme.includes('沃爾普塔'), 'README 還寫著沃爾普塔');
  assert.ok(!readme.includes('第 7 層'), 'README 還提到第 7 層');
});

test('README 寫了存檔：另一個資料庫、不讀也不寫舊的存檔鍵、瀏覽器不能存時退回記憶體', () => {
  assert.ok(readme.includes('aincrad-shell-trial'), 'README 沒有寫試驗用的資料庫名稱');
  assert.ok(readme.includes('不讀也不寫舊的存檔鍵'), 'README 沒有寫不讀不寫舊的存檔鍵');
  assert.ok(readme.includes('只存在記憶體'), 'README 沒有寫退回記憶體');
});

test('README 寫了任務頁和地圖頁：第一次點才下載，而且是唯讀', () => {
  assert.ok(readme.includes('第一次點'), 'README 沒有寫第一次點才下載');
  assert.ok(readme.includes('唯讀'), 'README 沒有寫唯讀');
});

test('README 寫了開發分頁有加入測試物品，並寫了頁尾在橫向時藏起來', () => {
  assert.ok(readme.includes('加入測試物品'), 'README 沒有寫加入測試物品');
  assert.ok(readme.includes('頁尾') && readme.includes('橫向'), 'README 沒有寫頁尾在橫向時看不到');
});

test('INTERFACE 第 7 節的陷阱例子不再指名第 7 層（登錄表不再有它），但仍寫原頁沒有失敗記號時只能等逾時', () => {
  const start = doc.indexOf('## 7.');
  const end = doc.indexOf('## 8.');
  const section = doc.slice(start, end);
  assert.ok(!section.includes('第 7 層'), '§7 還用第 7 層當例子');
  assert.ok(section.includes('只能等'), '§7 沒有說只能等逾時');
});

test('範例：寫旗標時場景已經卸載（revoked）不是錯誤，不跳「沒有寫入」的提示，也不換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true, saveOk: false, saveStatus: 'revoked' });
  try {
    await walkToDoorAndInteract(env);
    assert.deepEqual(env.calls.toast, []);
    assert.deepEqual(env.calls.travel, []);
  } finally { await env.instance.unmount(); }
}));

// ---- 文件的易錯處。每項找一個關鍵的詞或名稱 ----

const section = (from, to) => { const a = doc.indexOf(from); const b = doc.indexOf(to, a + 1); return a < 0 ? '' : doc.slice(a, b < 0 ? undefined : b); };

test('ui.splash 只在掛載期間有效，進場之後呼叫不會有作用', () => {
  assert.match(section('- `ui.toast(text)`', '- `ui.menuOpen`'), /掛載期間/);
});

test('動作帶 source 和 pointerLocked，桌面沒鎖時也會收到 camera.look，寫了例子', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(s.includes('source') && s.includes('pointerLocked'), '4.1 沒有寫 source 和 pointerLocked');
  assert.ok(s.includes('camera.look') && s.includes('沒鎖'), '4.1 沒有寫桌面沒鎖時的 camera.look');
  assert.ok(fencedBlocks(s).some((b) => b.lang === 'js' && b.code.includes('pointerLocked')), '4.1 沒有例子程式');
});

test('tick() 一定要每一幀呼叫，漏叫時觸控的互動提示不會出現', () => {
  assert.match(section('### 4.1', '### 4.2'), /漏叫[\s\S]*互動/);
});

test('revoked 是卸載後的正常結果，不是寫入失敗', () => {
  assert.match(section('### 4.4', '### 4.5'), /revoked[^\n]*不是錯誤/);
});

test('flag.set 的名稱：短名稱和帶本層前綴的完整名稱都收，讀回來是短名稱，別層的前綴會被拒', () => {
  const s = section('### 4.4', '### 4.5');
  assert.ok(s.includes('短名稱') && s.includes('前綴') && s.includes('讀回'), '4.4 沒有寫旗標名稱的三個規則');
  assert.ok(s.includes('別層'), '4.4 沒有寫別層的前綴會被拒');
});

test('卸載之後服務的函式失效；settings 只有 get 和 onChange', () => {
  const s = section('## 4. 服務', '### 4.1');
  assert.ok(s.includes('settings') && s.includes('get') && s.includes('onChange') && s.includes('只'), '服務段落沒有寫 settings 只有 get 和 onChange');
  assert.ok(s.includes('失效後'), '服務段落沒有寫各服務失效後的行為');
});

test('Esc 的規則寫清楚：rfc0004 和 menu-once 的差別，嵌入舊頁的情況', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(s.includes('rfc0004') && s.includes('menu-once'), '4.1 沒有寫兩種 Esc 規則');
  assert.ok(s.includes('ui.back') && s.includes('取消'), '4.1 沒有寫沒鎖時的 ui.back 和輪盤取消');
  assert.ok(s.includes('舊頁'), '4.1 沒有寫嵌入舊頁的 Esc');
});

test('嵌入舊頁的網址要用 import.meta.url 產生完整網址，傳相對路徑會失敗', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('import.meta.url') && s.includes('相對'), '§7 沒有寫完整網址的寫法');
});

test('樓層編號要整數，整串數字的字串可以，其他字串或小數不行', () => {
  const s = section('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('字串') && s.includes('80abc'), '§2 沒有寫樓層編號的字串規則');
});

test('travel.request 回 true 只代表受理；測試用的 window.__shell.travel 回 Promise，要 await', () => {
  const s = section('## 5. 換層', '## 6.');
  assert.ok(s.includes('await') && s.includes('__shell.travel'), '§5 沒有寫 __shell.travel 要 await');
});

test('renderer 格式有檢查：要是非空字串，寫錯會被拒', () => {
  assert.ok(section('## 2. 樓層描述檔', '## 3.').includes('非空字串'), '§2 renderer 沒有寫格式檢查');
});

test('只供檢視的意思：主程式不記錄進度，玩家還是可以操作', () => {
  assert.ok(section('## 7.', '## 8.').includes('不記錄進度') || section('## 5. 換層', '## 6.').includes('不記錄進度'), '只供檢視沒有寫「不記錄進度」');
});

test('README 的網址參數表列出 loop=own，標明是量測用的例外', () => {
  const row = readme.split('\n').find((l) => l.includes('loop=own'));
  assert.ok(row && row.includes('量測'), 'README 沒有列 loop=own 或沒有標明是量測用');
});

// ---- 場景 ID、舊頁載入期間的按鍵、相對網址 ----

test('場景 ID 一定要是字串，數字或物件不會被接受', () => {
  const line = doc.split('\n').find((l) => l.startsWith('- 場景 ID 和安全點 ID'));
  assert.ok(line && line.includes('字串') && line.includes('數字'), '§2 的場景 ID 那一條沒有寫一定要是字串');
});

test('舊頁載入期間頁框是 inert，按鍵不會進到舊頁，焦點跑進去會被拿回', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('inert') && s.includes('按鍵') && s.includes('拿回'), '§7 沒有寫載入期間的按鍵和焦點');
});

test('傳相對網址會被拒絕，掛載失敗', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('相對') && s.includes('被拒絕'), '§7 沒有寫相對網址會被拒絕');
});

// ---- 加強的檢查，逐句對應四處文字 ----

test('Esc 段寫成「兩處不同」，不再說只有鎖著時一處不同，兩處都列出', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(!s.includes('差別只在'), 'Esc 段還寫著「差別只在…」');
  assert.ok(s.includes('兩處不同'), 'Esc 段沒有寫兩種規則有兩處不同');
  assert.ok(s.includes('沒有原生樓層'), 'Esc 段沒有列出第二處（沒有原生樓層）');
});

test('輪盤或游標開著時，Esc 只取消它，不送 ui.back 給樓層，也不開選單', () => {
  const s = section('### 4.1', '### 4.2');
  const line = s.split('\n').find((l) => l.includes('輪盤') && l.includes('Esc'));
  assert.ok(line, 'Esc 段沒有寫輪盤或游標開著時的 Esc');
  assert.ok(line.includes('取消') && line.includes('不送') && line.includes('ui.back') && line.includes('不開選單'), '輪盤或游標那一條沒有寫清楚三件事');
  assert.ok(!s.includes("樓層回 `'accepted'`（例如輪盤或游標"), '還寫著輪盤開著時樓層回 accepted 的說法');
});

test('只供檢視那一列同時寫「不算確認就緒」和「不記錄進度」，並說玩家還是可以操作', () => {
  const row = doc.split('\n').find((l) => l.startsWith('| `view-only`'));
  assert.ok(row, '§7 找不到 view-only 那一列');
  assert.ok(row.includes('不算確認就緒') && row.includes('不記錄進度') && row.includes('還是可以操作'), 'view-only 那一列缺少其中一句');
  assert.ok(!row.includes('只是讓玩家看得到'), 'view-only 那一列還寫著「只是讓玩家看得到」');
});

test('dispatch 範例的註解不說「照常處理」，註解說明沒接的動作回 unsupported', () => {
  const s = section('### 4.1', '### 4.2');
  const block = fencedBlocks(s).find((b) => b.lang === 'js' && b.code.includes('camera.look'));
  assert.ok(block, '4.1 找不到 dispatch 範例');
  assert.ok(!block.code.includes('照常處理'), '範例註解還寫「照常處理」');
  assert.ok(/unsupported/.test(block.code) && /沒有接/.test(block.code), '範例沒有說明沒接的動作回 unsupported');
});

// ---- 換層、mount 回傳值、存檔、設定、網址的樓層格式 ----

const sec = (from, to) => { const a = doc.indexOf(from); const b = doc.indexOf(to, a + 1); return a < 0 ? '' : doc.slice(a, b < 0 ? undefined : b); };
const readmeLine = (needle) => readme.split('\n').find((l) => l.includes(needle)) ?? '';

test('換層一節寫明寫安全點是不能回頭的點，寫成功和寫失敗各怎麼處理', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('不能回頭'), '§5 沒有寫寫安全點不能回頭');
  assert.ok(s.includes('寫成功') && s.includes('寫失敗'), '§5 沒有寫寫成功和寫失敗');
  assert.ok(s.includes('mount') && s.includes('unmount') && s.includes('focus'), '§5 沒有寫被接手的場景收到 unmount、不收到 focus');
});

test('window.__shell.travel() 回 true 的範圍包括被後面的請求接手拆掉', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('被後面的請求接手'), '§5 沒有寫被接手也算');
});

test('mount 的回傳值要有 unmount()，status 只能是 ready、view-only 或不寫，不合格不寫安全點', () => {
  const s = sec('## 3. 樓層模組', '## 4. 服務');
  assert.ok(s.includes('unmount()') && s.includes('undefined') && s.includes('status') && s.includes('不寫安全點'), '§3 沒有寫回傳值的檢查');
});

test('travel.request 受理只代表排進去；到時候掛載已失效就不換，主程式記一筆警告', () => {
  const s = sec('### 4.5', '### 4.6');
  assert.ok(s.includes('排進去') && s.includes('不換') && s.includes('警告'), '§4.5 沒有寫受理之後不一定發動');
});

test('session 是唯讀的，寫入在嚴格模式下會丟錯', () => {
  const s = sec('### 4.6', '## 5. 換層');
  assert.ok(s.includes('唯讀') && s.includes('嚴格模式'), '§4.6 沒有寫 session 唯讀');
});

test('save.request 的內容只收一般資料，undefined、函式、Map、Set、Date、類別實例會被拒絕；旗標名稱可用短名稱或完整名稱', () => {
  const s = sec('### 4.4', '### 4.5');
  assert.ok(s.includes('一般物件') && s.includes('undefined') && s.includes('Map') && s.includes('Set') && s.includes('Date'), '§4.4 沒有寫內容的型別規則');
  assert.ok(s.includes('短名稱') && s.includes('完整名稱'), '§4.4 沒有寫旗標名稱兩種寫法');
});

test('失敗原因是文字；轉不成文字的錯誤顯示「沒有錯誤說明」', () => {
  assert.ok(doc.includes('沒有錯誤說明'), '文件沒有寫沒有錯誤說明');
  assert.ok(sec('## 5. 換層', '## 6.').includes('寫失敗') && sec('## 5. 換層', '## 6.').includes('新的請求'), '§5 的寫失敗沒有寫有新請求時的處理');
});

test('settings.get 的 constructor 等名稱回 undefined；onChange 通知時複製名單，通知途中取消的人仍會收到', () => {
  const s = sec('### 4.6', '## 5. 換層');
  assert.ok(s.includes('constructor') && s.includes('toString'), '§4.6 沒有寫 constructor、toString');
  assert.ok(s.includes('複製') && s.includes('通知途中'), '§4.6 沒有寫通知時複製名單');
});

test('travel.request 的樓層可以是整串數字的字串，80abc、80.0、有空白、小數都回 false；場景 ID 只收字串', () => {
  const s = sec('### 4.5', '### 4.6');
  assert.ok(s.includes("'80abc'") && s.includes("'80.0'") && s.includes('回傳 `false`'), '§4.5 沒有寫樓層字串的規則');
  assert.ok(s.includes('只收字串'), '§4.5 沒有寫場景 ID 只收字串');
});

test('README 的 floor 列寫明整串數字的規則，80abc 顯示「網址的樓層不對」', () => {
  const row = readmeLine('| `floor`');
  assert.ok(row.includes('80abc') && row.includes('網址的樓層不對'), 'README 的 floor 列沒有寫 80abc 的結果');
});

test('嵌入舊頁的 url 接受 http:、https:、file:，相對網址被拒絕', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('file:') && s.includes('http:'), '§7 沒有寫可接受的網址開頭');
});

test('舊頁就緒之後 inert 拿掉；子頁重新載入會重新接上攔截，但不再設回 inert，也不再顯示過場畫面', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('重新載入') && s.includes('不會再') && s.includes('inert'), '§7 沒有寫重新載入的行為');
  assert.ok(s.includes('不要依賴'), '§7 沒有寫子頁不要依賴載入階段自己聚焦');
});

test('README 的開發分頁寫明目的地清單的樓層編號是登錄表的鍵，不看描述檔的 floor', () => {
  const line = readme.split('\n').find((l) => l.includes('「開發」分頁') && l.includes('轉移門清單'));
  assert.ok(line && line.includes('登錄表的鍵'), 'README 的開發分頁沒有寫樓層編號是登錄表的鍵');
  assert.ok(!line.includes('描述檔的'), 'README 的開發分頁還寫著用描述檔的 floor');
});

// ---- 嵌入的舊頁收得到選單開關的通知（草案）----

test('README 和 INTERFACE 不再說嵌入的舊頁收不到選單開關的通知，改說 postMessage', () => {
  const line = readme.split('\n').find((l) => l.includes('選單開著的時候，主程式會通知場景'));
  assert.ok(line && line.includes('postMessage') && !line.includes('收不到這個通知'), 'README 系統選單那段還寫收不到，或沒說 postMessage');
  assert.ok(!doc.includes('嵌入的舊頁收不到這個通知'), 'INTERFACE 還有「嵌入的舊頁收不到這個通知」');
});

test('嵌入舊頁那一節有「選單開關的通知」段落，寫清格式、怎麼接、三件事，標草案', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('選單開關的通知'), '§7 沒有選單開關的通知段落');
  for (const word of ["'aincrad-shell'", 'event.origin', 'event.source', 'postMessage', '草案', '什麼都不會變', 'file:', '拿不到']) {
    assert.ok(s.includes(word), `§7 的選單開關段落沒有「${word}」`);
  }
});

test('實作狀態表有一列寫嵌入舊頁的選單開關通知，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('postMessage') && l.includes('草案'));
  assert.ok(row, '§8 沒有 postMessage 的草案列');
});

// ---- input.touchHud（草案）----

test('§4.1 寫了 input.touchHud 的 present 和 onChange，標草案，並說明什麼時候是 true 和 false', () => {
  const s = sec('### 4.1', '### 4.2');
  assert.ok(s.includes('touchHud') && s.includes('present') && s.includes('onChange'), '§4.1 沒有 input.touchHud 的 present 和 onChange');
  assert.ok(s.includes('草案') && s.includes('選單'), '§4.1 的 touchHud 沒有標草案或沒有說選單開著的情況');
});

test('實作狀態表有 input.touchHud 那一列，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('input.touchHud'));
  assert.ok(row && row.includes('草案'), '§8 沒有 input.touchHud 的草案列');
});

// ---- 順帶：角色頁進了選單，README 不能還寫四個分頁 ----

test('README 的系統選單寫了角色頁，不再寫「四個分頁」', () => {
  assert.ok(readme.includes('角色'), 'README 沒有提到角色頁');
  assert.ok(!readme.includes('四個分頁'), 'README 還寫著四個分頁');
});

test('README 的分頁順序和 menu.js 的 TAB_PAGES 一致（角色、物品、任務、地圖、設定）', () => {
  const menuJs = readFileSync(new URL('../menu.js', import.meta.url), 'utf8');
  assert.ok(/TAB_PAGES = \['profile', 'storage', 'journal', 'map', 'settings', 'dev'\]/.test(menuJs), 'menu.js 的 TAB_PAGES 順序變了，請先確認');
  assert.ok(readme.includes('角色、物品、任務、地圖、設定'), 'README 的分頁順序和 TAB_PAGES 不一樣');
});

test('README 檔案表有 pages/character.js，而且檔案存在', () => {
  assert.ok(readme.includes('`pages/character.js`'), 'README 檔案表沒有 pages/character.js');
  assert.ok(existsSync(new URL('../pages/character.js', import.meta.url)), 'pages/character.js 不存在');
});

test('INTERFACE 實作狀態表列分頁的那一列有角色頁', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('分頁') && l.includes('設定頁的存檔行'));
  assert.ok(row, '§8 沒有列分頁的那一列');
  assert.ok(row.includes('角色'), '§8 列分頁的那一列沒有角色頁（只寫了物品、任務、地圖）');
});

// ---- 樓層照做哪些設定：uses_settings、選單標示、嵌入舊頁 ----

test('§2 描述檔表有 uses_settings 那一列，標草案，寫明可以寫在樓層或場景', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('`uses_settings`'));
  assert.ok(row && row.includes('草案'), '§2 描述檔表沒有 uses_settings 的草案列');
  const s = sec('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('`scenes[id]`') && s.includes('uses_settings'), '§2 的場景欄位沒有 uses_settings');
  assert.ok(s.includes('空陣列') && s.includes('場景'), '§2 沒有寫場景有寫就用場景的（場景寫空陣列也算有寫）');
});

test('§2 寫出可以列的六個鍵（照程式的順序），以及不認得的鍵只提醒、格式錯檢查不過', () => {
  const s = sec('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('`quality`、`observeMode`、`minimap`、`audioMuted`、`audioEffects`、`audioAmbient`'), '§2 沒有照順序列出六個鍵');
  assert.ok(s.includes('skipIntro') && s.includes('reduceMotion') && s.includes('escMode'), '§2 沒有說主程式自己處理的三個不用列');
  assert.ok(s.includes('提醒') && s.includes('檢查不過'), '§2 沒有寫不認得的鍵只提醒、格式錯會檢查不過');
});

test('§4.6 寫清楚沒有用到的項目會變淡、加「這一層沒有用到」，值照樣可以改、照樣會存、照樣會通知', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('這一層沒有用到'), '§4.6 沒有「這一層沒有用到」');
  assert.ok(s.includes('值照樣可以改') && s.includes('照樣會存') && s.includes('照樣會通知'), '§4.6 沒有寫值照樣改、存、通知');
});

test('§4.6 寫出永遠不標的是略過登入動畫和減少動態效果，以及為什麼（主程式自己照做）', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('永遠不標'), '§4.6 沒有「永遠不標」');
  assert.ok(s.includes('略過登入動畫') && s.includes('減少動態效果'), '§4.6 沒有列出永遠不標的項目');
});

test('README 設定表有「選單會標嗎」一欄，略過登入動畫和減少動態效果寫不標，畫質寫會標', () => {
  assert.ok(readme.includes('選單會標'), 'README 設定表沒有「選單會標嗎」一欄');
  assert.ok(readmeLine('`skipIntro`').includes('不標'), 'README 的略過登入動畫那一列沒寫不標');
  assert.ok(readmeLine('`reduceMotion`').includes('不標'), 'README 的減少動態效果那一列沒寫不標');
  assert.ok(readmeLine('`quality`').includes('會標'), 'README 的畫質那一列沒寫會標');
});

test('§7 寫嵌入的舊頁拿不到設定、六項一律標、說明「這一頁用它自己的設定」，mount 回傳 kind: legacy-frame（草案）', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('這一頁用它自己的設定'), '§7 沒有那一句說明');
  assert.ok(s.includes("kind: 'legacy-frame'") && s.includes('草案'), '§7 沒有寫 kind: legacy-frame（草案）');
  assert.ok(s.includes('拿不到設定') || s.includes('收不到主程式的設定'), '§7 沒有說嵌入的舊頁拿不到設定');
});

test('§4.6 有「樓層怎麼照做一個設定」的步驟，用畫質當例子，寫到讀值、訂閱、解除交給 scope、settings 是選用的', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('樓層怎麼照做'), '§4.6 沒有「樓層怎麼照做」');
  assert.ok(s.includes('畫質') && s.includes('onChange') && s.includes('scope'), '§4.6 的例子沒有畫質、onChange、scope');
  assert.ok(s.includes('選用'), '§4.6 沒有說 settings 是選用的服務');
});

test('§8 實作狀態表有 uses_settings 和選單標示的草案列，還有 kind: legacy-frame 的草案列', () => {
  // 只看 §8 的表：§2 的 renderer 那一列也寫了 legacy-frame，不能拿來當 §8 的列
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const usesRow = rows.find((l) => l.includes('uses_settings'));
  assert.ok(usesRow && usesRow.includes('草案'), '§8 沒有 uses_settings 的草案列');
  const legacyRow = rows.find((l) => l.includes('legacy-frame'));
  assert.ok(legacyRow && legacyRow.includes('草案'), '§8 沒有 kind: legacy-frame 的草案列');
});

test('README 系統選單那一段寫出設定頁會標出這一層沒有用到的項目', () => {
  const s = readme.slice(readme.indexOf('## 系統選單'), readme.indexOf('## ', readme.indexOf('## 系統選單') + 5));
  assert.ok(s.includes('這一層沒有用到'), 'README 的系統選單沒有提到「這一層沒有用到」');
});

// ---- 存檔位置、矮畫面的結果顯示 ----

test('存檔的場景和安全點不再寫成 progression.scene、progression.safe_point，改寫在該層世界資料的 shell 底下，並寫明是暫時的', () => {
  assert.ok(!doc.includes('`progression.scene`'), 'INTERFACE 還寫著 progression.scene');
  assert.ok(!doc.includes('`progression.safe_point`'), 'INTERFACE 還寫著 progression.safe_point');
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('世界資料') && s.includes('`shell`'), '§5 沒有寫場景和安全點放在該層世界資料的 shell 底下');
  assert.ok(s.includes('暫時'), '§5 沒有寫這是暫時的位置');
});

test('README 寫頁尾藏起來時結果改顯示在狀態列（內容區前面），不再寫看不到結果', () => {
  assert.ok(!readme.includes('看不到結果'), 'README 還寫著看不到結果');
  assert.ok(readme.includes('狀態列'), 'README 沒有寫頁尾藏起來時結果顯示在狀態列');
});

// ---- Esc 的情況 ----

test('§4 的 Esc 寫了五種情況：組字或修飾鍵、畫布、樓層元素（可編輯與否）、容器外、場景容器是哪個元素', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  for (const word of ['組字', 'Ctrl', 'Alt', 'Meta', '場景容器', '#scene-host', '焦點在場景容器外面', 'preventDefault', '核取方塊', '自己的面板']) {
    assert.ok(s.includes(word), `Esc 那一段沒有「${word}」`);
  }
});

test('Esc 那一段不再寫「畫布沒焦點時主程式直接開系統選單」這句舊話', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  assert.ok(!s.includes('畫布沒焦點'), 'Esc 那一段還寫著畫布沒焦點');
  assert.ok(!s.includes('主程式直接開系統選單。') || s.includes('焦點在場景容器外面'), 'Esc 那一段還用舊的直接開選單寫法');
});

// ---- 換層的寫入階段、存檔欄位路徑、儲存出問題、嵌入舊頁的輸入 ----

test('§5 第 7 步不再寫「仍是最新的請求，才更新網址和標題」，只有交出操作和焦點才看是不是最新的', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(!s.includes('而且這仍然是最新的請求，才更新目前場景、網址、標題'), '§5 還寫著網址和標題要等最新的請求才更新');
  assert.ok(s.includes('交出操作和焦點'), '§5 沒有把交出操作和焦點單獨寫出來');
});

test('§5 分開寫寫入之前、寫入中（寫成功、寫失敗）的差別，被取代的那一列只限寫入之前', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const word of ['寫入之前', '寫入中', '寫成功', '寫失敗']) {
    assert.ok(s.includes(word), `§5 沒有「${word}」`);
  }
  const row = s.split('\n').find((l) => l.startsWith('|') && l.includes('被更新的請求取代'));
  assert.ok(row && row.includes('寫入之前'), '§5 的「被更新的請求取代」那一列沒有限定在寫入之前');
});

test('文件寫的存檔欄位路徑（第 80 層的例子），和換層提交實際寫進記憶體後端的一致', async () => {
  const { createSaveService } = await import('../services/save.js');
  const { memoryAdapter } = await import('../../aincrad-save/save.js');
  const adapter = memoryAdapter();
  const save = createSaveService({ adapter, handle: () => 'Tester', channel: null, log: { warn() {} } });
  try {
    assert.deepEqual(await save.commitTravel(80, 'yard', 'yard-gate'), { ok: true });
    const stored = JSON.parse(adapter.map.get('main'));
    assert.equal(stored.progression.current_floor, 80);
    assert.equal(stored.floor080_world.shell.scene, 'yard');
    assert.equal(stored.floor080_world.shell.safe_point, 'yard-gate');
  } finally {
    save.close?.();
  }
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('`floor080_world.shell.scene`') && s.includes('`floor080_world.shell.safe_point`'), '§5 沒有寫第 80 層確切的欄位路徑');
  assert.ok(s.includes('`yard`') && s.includes('`yard-gate`'), '§5 的例子沒有寫小院和它的安全點');
});

test('INTERFACE 和 README 都不再寫 progression.scene、progression.safe_point', () => {
  for (const [name, text] of [['INTERFACE', doc], ['README', readme]]) {
    assert.ok(!text.includes('progression.scene'), `${name} 還寫著 progression.scene`);
    assert.ok(!text.includes('progression.safe_point'), `${name} 還寫著 progression.safe_point`);
  }
});

test('README 寫頁尾藏起來時，結果顯示在內容區上方的狀態列', () => {
  assert.ok(readme.includes('內容區上方的狀態列'), 'README 沒有寫在內容區上方的狀態列');
});

test('README 寫登入畫面會照靜音設定', () => {
  assert.ok(readme.split('\n').some((l) => l.includes('登入') && l.includes('靜音')), 'README 沒有寫登入畫面會照靜音設定');
});

test('README 的換層說明有「已經開始寫安全點」的例外：寫入開始之後，新的請求不會中止它', () => {
  assert.ok(readme.includes('已經開始寫安全點'), 'README 沒有寫已經開始寫安全點的例外');
  assert.ok(readme.includes('不會中止'), 'README 沒有寫新的請求不會中止它');
});

test('§3 寫 mount 回傳不合格時，照一般的失敗流程清理一次（先撤授權、送取消、再 unmount 一次），不再寫「有 unmount 的先呼叫它」', () => {
  const s = sec('## 3. 樓層模組', '## 4.');
  assert.ok(!s.includes('有 `unmount` 的會先被呼叫'), '§3 還寫著有 unmount 的會先被呼叫');
  assert.ok(s.includes('照一般的失敗流程'), '§3 沒有寫照一般的失敗流程');
  assert.ok(s.includes('撤銷存檔授權') && s.includes('只呼叫一次'), '§3 沒有寫先撤銷存檔授權、unmount 只呼叫一次');
});

test('§5 寫測試用的換層入口對任何參數都回 true 或 false，不會被拒絕；不認得的目的地顯示提示，文字最長 40 字', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('任何參數') && s.includes('不會被拒絕'), '§5 沒有寫對任何參數都回布林、不會被拒絕');
  assert.ok(s.includes('這個目的地還沒登錄') && s.includes('unknown-destination'), '§5 沒有寫未登錄的提示和 unknown-destination');
  assert.ok(s.includes('40 字') && s.includes('（無法顯示）'), '§5 沒有寫文字最長 40 字和無法顯示的占位文字');
});

test('§4.4 寫儲存出問題時整個分頁改用同一份記憶體、persistent 變 false、玩家會看到提示，並寫出兩種通知的形狀', () => {
  const s = sec('### 4.4 `save`', '### 4.5');
  assert.ok(s.includes('整個分頁') && s.includes('記憶體'), '§4.4 沒有寫整個分頁改用記憶體');
  assert.ok(s.includes("`{ name: 'storage', floor: null, persistent: false }`"), '§4.4 沒有寫 storage 通知的形狀');
  assert.ok(s.includes("`{ name: 'external', floor: null }`"), '§4.4 沒有寫 external 通知的形狀');
  assert.ok(s.includes('主程式已經提示'), '§4.4 沒有寫樓層不用自己再提示');
});

test('README 寫匯出備份後，能不能還原要分開講，檔太大或版本不同時選單會明講', () => {
  assert.ok(readme.includes('太大') && readme.includes('沒辦法還原'), 'README 沒有寫檔太大時選單會明講不能還原');
});

test('§7 有「接入條件」一節：寫主程式保證什麼、不保證什麼，舊頁收 type input 的 active 通知，收到 false 就停手', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes("type: 'input'") && s.includes('active: false') && s.includes('active: true'), '§7 沒有寫 input 通知的格式');
  assert.ok(s.includes('接入條件'), '§7 沒有接入條件一節');
  assert.ok(s.includes('主程式保證') && s.includes('主程式不保證'), '§7 沒有分開寫保證和不保證');
  assert.ok(s.includes('主程式的畫面蓋著時'), '§7 沒有寫沒接通知的舊頁仍可能收到按鍵');
});

test('§8 實作狀態表有 type input 的操作權通知那一列，標草案', () => {
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.includes("type: 'input'"));
  assert.ok(row && row.includes('草案'), '§8 沒有 type input 的草案列');
});

// ---- 文件不提第 7 層 ----

test('INTERFACE 全文不能出現「第 7 層」（登錄表已無第 7 層，PR 版只有第 80 層）', () => {
  assert.ok(!doc.includes('第 7 層'), 'INTERFACE 還提到第 7 層');
});

// ---- 登入靜音的說明一致，舊頁的接入要求 ----

const MUTE_SENTENCE = '主程式啟動登入畫面時會傳入靜音設定。遊戲內的聲音由各場景決定要不要照做，嵌入的舊頁用它自己的設定。';

test('README 和 INTERFACE 都寫同一句登入靜音的說明', () => {
  assert.ok(readme.includes(MUTE_SENTENCE), 'README 沒有統一的登入靜音說明');
  assert.ok(doc.includes(MUTE_SENTENCE), 'INTERFACE 沒有統一的登入靜音說明');
});

test('README 的靜音那一列不再只寫「只存、只通知」，INTERFACE 的「其他的鍵」段有登入靜音的例外', () => {
  const row = readmeLine('`audioMuted`');
  assert.ok(row && !row.includes('只存、只通知'), 'README 的靜音那一列還只寫「只存、只通知」');
  assert.ok(doc.includes('除了 `audioMuted`'), 'INTERFACE 的「其他的鍵主程式只存、只通知」沒有提登入靜音的例外');
});

test('§7 的舊頁配合寫成「要接入就必須做到」的接入要求', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('要接入就必須做到'), '§7 沒有寫要接入就必須做到');
  assert.ok(s.includes('一開始就當作沒有操作權'), '§7 沒有寫一開始就當作沒有操作權');
  assert.ok(s.includes('頁面重新載入') && s.includes('沒有操作權'), '§7 沒有寫重新載入後一樣先當作沒有操作權');
});

test('§7 寫只接受來源、上層視窗、格式、版本都對的通知，以及 active false 和 true 各要做的事', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  for (const word of ['來源', '上層視窗', '版本', 'active: false', 'active: true', '按住']) {
    assert.ok(s.includes(word), `§7 的接入要求沒有「${word}」`);
  }
});

test('§7 寫清界線：主程式擋得住不搶焦點的舊頁；會一直搶焦點又不理通知的頁，主程式擋不住，維持獨立入口；這個通知不能拿來判斷離場或存檔', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('擋不住') && s.includes('維持獨立入口'), '§7 沒有寫擋不住的頁維持獨立入口');
  assert.ok(s.includes('不能拿來判斷'), '§7 沒有寫通知不能拿來判斷離場或存檔');
});

test('README 講接入舊頁的地方加一句指到 INTERFACE 的接入要求', () => {
  assert.ok(readme.includes('接入要求'), 'README 沒有指到接入要求');
});

test('§3 寫 mount() 回傳的物件只在回傳的那一刻讀一次，事後改屬性沒有用，讀不到的其他四個照常進場並記警告', () => {
  const s = sec('## 3. 樓層模組', '## 4.');
  assert.ok(s.includes('只在 `mount()` 回傳的那一刻讀一次'), '§3 沒有寫只在回傳那一刻讀一次');
  assert.ok(s.includes('事後改這些屬性沒有用'), '§3 沒有寫事後改屬性沒有用');
  for (const word of ['beforeUnmount', 'focus', 'debug', 'kind']) {
    assert.ok(s.includes(word), `§3 讀取清單沒有 ${word}`);
  }
  assert.ok(s.includes('照常進場') && s.includes('主控台'), '§3 沒有寫其他四個讀不到時照常進場並記警告');
});

test('§4 的 Esc 寫了 Shadow DOM 的兩種情況，以及整套規則只在呼叫過 bindCanvas 之後才適用', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  for (const word of ['開放式', '封閉式', 'preventDefault', 'bindCanvas', '沒有綁畫布']) {
    assert.ok(s.includes(word), `§4 的 Esc 沒有「${word}」`);
  }
});

test('§5 寫 window.__shell.travel 只吃兩個參數，多的忽略；「任何參數」指的是這兩個', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('只吃兩個參數') && s.includes('多的忽略'), '§5 沒有寫只吃兩個參數、多的忽略');
});

test('測試檔結尾不能有多的空白行（git diff --check 會報）', async () => {
  const { readFileSync: read2 } = await import('node:fs');
  const text = read2(fileURLToPath(import.meta.url), 'utf8');
  assert.ok(!/\r?\n[ \t]*\r?\n$/.test(text), '測試檔結尾有多的空白行');
});

test('§4.6 的設定段只寫一次「舊頁用它自己的設定」，沒有重複的同義句', () => {
  const s = sec('### 4.6', '## 5.');
  const hits = s.match(/(用它自己的設定|它用自己的設定)/g) ?? [];
  assert.equal(hits.length, 1, `§4.6 出現了 ${hits.length} 次舊頁用自己設定的句子`);
});

test('嵌入舊頁那一節有「子頁自己回報載入完成」段落：訊息的樣子、readyMessage 怎麼開、範例、標草案', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('子頁自己回報載入完成'), '§7 沒有這個段落');
  for (const word of ["'aincrad-shell-frame'", "type: 'ready'", 'readyMessage', 'readyMessage: true', 'window.parent.postMessage', "'*'", 'event.source', "'null'", '草案', 'failedWhen']) {
    assert.ok(s.includes(word), `§7 的這個段落沒有「${word}」`);
  }
  assert.ok(/readyMessage[^\n]*\|/.test(s), '§7 的參數表沒有 readyMessage 這一列');
});

test('實作狀態表有一列寫子頁用 postMessage 回報載入完成，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('readyMessage'));
  assert.ok(row && row.includes('草案'), '§8 沒有 readyMessage 的草案列');
});

test('子頁回報那一段寫清楚：來源要完全相符才算就緒、null 來源只供檢視不再等、failedWhen 丟錯先不下結論、三種來源的範例', () => {
  const s = sec('## 7.', '## 8.');
  for (const word of ['完全等於頁框網址的來源', '不算就緒，也不再等', '只供檢視', '這一輪不下結論', '同一個來源', '不同來源', '被隔離的頁面', 'SHELL_ORIGIN', '不是子頁自己的來源']) {
    assert.ok(s.includes(word), `§7 的子頁回報段落沒有「${word}」`);
  }
});

test('子頁回報那一段寫清楚：回報只對送出它的那份文件有效、重新整理後作廢、隔離頁知道來源時優先指定；不再有 load 之後再送的建議和不保證的說法', () => {
  const s = sec('## 7.', '## 8.');
  for (const word of ['回報只對送出它的那一份文件有效', '重新整理', '作廢', '第一次 `load` 之前', '優先指定', '只有同來源', '馬上確定「只供檢視」', '不記錄進度', '主程式和子頁之間另外的確認方式', '等第一次 `load` 再判定', '若先逾時', '不是它下載的檔案', '依來源分開']) {
    assert.ok(s.includes(word), `§7 的子頁回報段落沒有「${word}」`);
  }
  for (const word of ['在自己的 `load` 事件之後再送', '不保證是同一份文件', '來源變成 `null`）時，只能當成「只供檢視」']) {
    assert.ok(!s.includes(word), `§7 的子頁回報段落不該再有「${word}」`);
  }
  // 三種範例各自留著呼叫的那一行
  assert.equal((s.match(/^reportReady\(\);$/gm) ?? []).length, 3, '三個範例最後都要呼叫 reportReady()');
});

test('換層一節寫明按下「重新載入」之後這一頁的行為：不再接受換層、排隊的請求失效、寫入照常收尾但不交出操作權、有「再試一次」', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['正在重新載入', '不再接受換層', '排隊中的換層請求', '失效', '不交出操作權', '再試一次', '沒有取消']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
  assert.equal(s.includes('排隊中的換層請求會被丟掉'), false, '舊的說法（沒有真的做到）要改掉');
});

test('lastTravel 的狀態清單列了 leaving，並說明是按下「重新載入」之後', () => {
  const line = doc.split('\n').find((l) => l.includes('window.__shell.lastTravel') && l.includes('status'));
  assert.ok(line && line.includes("'leaving'"), 'lastTravel 的狀態清單沒有 leaving');
  assert.ok(line.includes('重新載入'), '沒有說明 leaving 是按下重新載入之後');
});

test('換層一節寫明按下「重新載入」先嘗試把網址換成目的地；更新成功後瀏覽器重新整理也去目的地，更新失敗時請按「再試一次」', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['先嘗試把目前網址換成目的地', '網址更新成功後', '用瀏覽器重新整理', '若網址更新失敗', '請按畫面上的「再試一次」']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明按下「重新載入」的當下排隊的請求就失效', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['按下的當下']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明離開期間樓層呼叫 travel.request 回 false、不排計時器', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['`services.travel.request` 直接回 `false`', '不排計時器']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明已經收掉的「重新載入」按鈕不能再讓這一頁離開', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['已經收掉的「重新載入」按鈕']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

// ---- legacy_skip_login：登入出錯時單層網址帶的參數 ----
test('§2 描述檔表有 legacy_skip_login 那一列，標草案，寫明只用在登入出錯的畫面、沒宣告的樓層網址不變', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('`legacy_skip_login`'));
  assert.ok(row && row.includes('草案'), '§2 描述檔表沒有 legacy_skip_login 的草案列');
  const s = sec('## 2. 樓層描述檔', '## 3.');
  const at = s.indexOf('- `legacy_skip_login`');
  assert.ok(at >= 0, '§2 沒有 legacy_skip_login 的說明段');
  const para = s.slice(at);
  assert.ok(para.includes('登入出錯') && para.includes('開原本的單層網址'), '§2 沒有寫只用在登入出錯的畫面');
  assert.ok(para.includes('沒宣告') && para.includes('不變'), '§2 沒有寫沒宣告的樓層網址不變');
  assert.ok(para.includes('非空字串') && para.includes('檢查不過'), '§2 沒有寫形狀規則');
});

test('§8 實作狀態表有 legacy_skip_login 的草案列', () => {
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.includes('legacy_skip_login'));
  assert.ok(row && row.includes('草案'), '§8 沒有 legacy_skip_login 的草案列');
});

test('README 的 boot-login.js 那一列寫出登入出錯時單層網址套用樓層宣告的參數', () => {
  const row = readme.split('\n').find((l) => l.startsWith('|') && l.includes('`boot-login.js`'));
  assert.ok(row && row.includes('legacy_skip_login'), 'README 沒有寫 legacy_skip_login');
});
