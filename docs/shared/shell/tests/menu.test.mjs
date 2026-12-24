// 共用系統選單的轉接：設定名稱和音量的對應、操作回呼、開關。
// 共用選單和對話框都用假的；真的畫面、版面和瀏覽器怎麼移焦點驗不到。
// 執行：node --test docs/shared/shell/tests/menu.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as realLib from '../../aincrad-ui/menu.js';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../menu.js');

// 分頁的順序：物品、任務、地圖、設定
const TABS = { profile: ['角色', 'CHARACTER'], storage: ['物品', 'ITEMS'], journal: ['任務', 'QUESTS'], map: ['地圖', 'MAP'], settings: ['設定', 'SYSTEM'] };
const ALL_KEYS = ['quality', 'show', 'skip', 'quiet', 'radar', 'muted', 'effects', 'ambient'];
const TOGGLES = { show: 'observeMode', skip: 'skipIntro', quiet: 'reduceMotion', radar: 'minimap', muted: 'audioMuted' };
const SLIDERS = { effects: 'audioEffects', ambient: 'audioAmbient' };

function fakeDialog() {
  const listeners = {};
  const parts = {}; // 共用選單畫出來的元素
  return {
    parts, listeners, attrs: {}, className: '', open: false, shown: 0, closed: 0,
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    page: null,      // 最後一次 render 的內容
    focused: [],     // 依序記下被移焦點的選擇器
    rules: [],       // 開發分頁的 Esc 規則按鈕
    escLog: null,    // Esc 紀錄的列表和規則那一行
    ruleLine: null,
    footer: { offsetParent: {} },   // 頁尾；offsetParent 是 null 代表被藏起來（畫面很矮時）
    footerSpan: { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    placed: [],                     // 被插到內容區前面的元素
    bodyPanel: null,
    rows: null,      // 設定頁畫好之後的各個項目（每次畫設定頁都是新的）；不在設定頁時是 null
    notes: [],       // 放進某一列裡面的小字：{ row, note }
    stray: [],       // 被接在某一列旁邊（兄弟元素）的東西：在格狀版面裡會自己佔一格，不應該有
    missing: new Set(), // 假裝共用選單少了的項目（用選單的鍵名）
    saveLine: null,  // 設定頁的存檔那一行和匯出鈕
    homeSave: null,  // 離開確認頁的存檔那一句
    backupButton: null,
    invList: null,   // 物品頁的清單和小分類
    cats: [],
    querySelector(selector) {
      if (selector === '[data-esc-log]') return this.escLog;
      if (selector === '[data-esc-rule-line]') return this.ruleLine;
      if (selector === 'footer') return this.footer;
      if (selector === 'footer span') return this.footerSpan;
      if (selector === '#body-panel') return this.bodyPanel ??= { before: (el) => { this.placed.push(el); } };
      if (selector === '[data-save-line]') return this.saveLine;
      if (selector === '[data-home-save]') return this.homeSave;
      const found = /^#shell-unused-(.+)$/.exec(selector);
      if (found) return this.notes.find(({ note }) => note.id === `shell-unused-${found[1]}`)?.note ?? null;
      const row = this.rows && Object.entries({
        quality: '.ac-choice', show: '[data-action=toggle-show]', skip: '[data-action=toggle-skip]', quiet: '[data-action=toggle-quiet]',
        radar: '[data-action=toggle-radar]', muted: '[data-action=toggle-muted]',
        effects: '[data-level=effects]', ambient: '[data-level=ambient]', help: '[data-action=help]', home: '[data-action=home]',
      }).find(([, sel]) => sel === selector)?.[0];
      if (row && selector !== '[data-action=help]' && selector !== '[data-action=home]') return this.missing.has(row) ? null : this.rows[row].control;
      if (selector === '[data-backup-button]') return this.backupButton;
      if (selector === '[data-inv-list]') return this.invList;
      if (selector === '#heading') return parts.heading?.id === 'heading' ? parts.heading : null;
      const fixed = { '[data-action=tools]': parts.tools, '.ac-links': parts.links }[selector];
      if (fixed) return fixed;
      const page = this.page;
      if (!page) return null;
      const exists = (selector === '.back' && page.hasBack)
        || (selector === '.shell-stay' && page.html.includes('shell-stay'))
        || (selector === '[data-action=home-yes]' && page.id === 'home')
        || (['[data-action=help]', '[data-action=home]'].includes(selector) && page.id === 'settings');
      return exists ? { focus: () => this.focused.push(selector) } : null;
    },
    querySelectorAll(selector) { return { '[data-rule]': this.rules, '[data-cat]': this.cats }[selector] ?? []; },
    showModal() { if (this.open) throw new Error('已經開著'); this.open = true; this.shown += 1; },
    close() { this.open = false; this.closed += 1; },
    fire(type, target = this) {
      const event = { target, prevented: false, preventDefault() { this.prevented = true; } };
      for (const fn of listeners[type] ?? []) fn(event);
      return event;
    },
    click(action, data = {}) {
      const button = { dataset: { action, ...data }, closest: (s) => (s === '[data-action]' ? button : null) };
      return this.fire('click', button);
    },
    slide(type, level, value) {
      const slider = { dataset: { level }, value: String(value), closest: (s) => (s === '[data-level]' ? slider : null) };
      this.fire(type, slider);
      return slider;
    },
  };
}

// 設定頁每個項目的假元素。畫質和音量的控制項外面有一層「那一列」（parentElement），開關本身就是那一列
function fakeSettingsRows(dialog) {
  const make = (name) => {
    const el = {
      name, cls: new Set(), attrs: {}, disabled: false, parentElement: null,
      children: [{ name: `${name}-icon` }, { name: `${name}-control` }], // 共用選單原本就有的子元素
      classList: { add: (c) => el.cls.add(c), remove: (c) => el.cls.delete(c), contains: (c) => el.cls.has(c) },
      setAttribute(k, v) { el.attrs[k] = String(v); },
      removeAttribute(k) { delete el.attrs[k]; },
      append(note) { el.children.push(note); dialog.notes.push({ row: el, note }); },
      after(sibling) { dialog.stray.push({ row: el, sibling }); },
    };
    return el;
  };
  const rows = {};
  for (const key of ['quality', 'effects', 'ambient']) {
    const control = make(`${key}-control`);
    control.parentElement = make(`${key}-row`);
    rows[key] = { control, row: control.parentElement };
  }
  for (const key of ['show', 'skip', 'quiet', 'radar', 'muted', 'help', 'home']) {
    const el = make(key);
    rows[key] = { control: el, row: el };
  }
  return rows;
}

// 照共用選單的行為：建外框時給標題固定的 id；每次畫頁面元素都是新的；syncSettings 會重新決定觀測工具顯不顯示
function fakeLib(dialog) {
  const calls = { createMenu: [], render: [], panel: [], sync: [], paint: [], mode: [] };
  const lib = {
    createMenu(sheet, tabs, floor) {
      calls.createMenu.push({ sheet, tabs, floor });
      dialog.parts.heading = { id: 'heading' };
      dialog.setAttribute('aria-labelledby', 'heading');
      return {
        mode(text) { calls.mode.push(text); },
        render(options) {
          calls.render.push(options);
          dialog.page = options;
          const text = (attr) => {
            const found = new RegExp(`${attr}>([^<]*)<`).exec(options.html);
            return found ? { textContent: found[1] } : null;
          };
          dialog.escLog = text('data-esc-log');
          dialog.ruleLine = text('data-esc-rule-line');
          dialog.saveLine = text('data-save-line');
          dialog.homeSave = text('data-home-save');
          const button = /<button[^>]*data-backup-button[^>]*>/.exec(options.html)?.[0];
          dialog.backupButton = button ? { hidden: / hidden[ >]/.test(button) } : null;
          const list = /<ul class="shell-items" data-inv-list>(.*?)<\/ul>/s.exec(options.html);
          dialog.invList = list ? { innerHTML: list[1] } : null;
          dialog.cats = [...options.html.matchAll(/data-cat="([^"]+)" aria-pressed="([^"]+)"/g)].map(([, cat, pressed]) => ({
            dataset: { cat }, pressed, setAttribute(k, v) { if (k === 'aria-pressed') this.pressed = v; },
          }));
          dialog.rules = [...options.html.matchAll(/data-rule="([^"]+)" aria-pressed="([^"]+)"/g)].map(([, rule, pressed]) => ({
            dataset: { rule }, pressed, setAttribute(k, v) { if (k === 'aria-pressed') this.pressed = v; },
          }));
          dialog.parts.tools = { hidden: false };
          dialog.parts.links = { hidden: false };
          dialog.notes = []; // 重畫就是整塊換掉，舊的小字跟著不見
          dialog.stray = [];
          dialog.rows = options.id === 'settings' ? fakeSettingsRows(dialog) : null;
        },
      };
    },
    settingsPanel(prefs) { calls.panel.push({ ...prefs }); return '<section></section>'; },
    syncSettings(root, prefs) { calls.sync.push({ ...prefs }); root.querySelector('[data-action=tools]').hidden = !prefs.show; },
    paintVolume(el) { calls.paint.push(el.value); },
  };
  return { lib, calls };
}

// 假計時器：tick(ms) 才會往前走
function fakeTimers() {
  let now = 0;
  let next = 1;
  const pending = new Map();
  return {
    pending,
    set(fn, ms) { const id = next++; pending.set(id, { at: now + ms, fn }); return id; },
    clear(id) { pending.delete(id); },
    tick(ms) {
      now += ms;
      for (const [id, t] of [...pending]) if (t.at <= now) { pending.delete(id); t.fn(); }
    },
  };
}

// 假的視窗：只記 resize 的監聽，測試用 fire 模擬畫面大小改變（手機轉向、視窗拉矮）
function fakeWindow() {
  const listeners = {};
  return {
    listeners,
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn); },
    fire(type) { for (const fn of [...(listeners[type] ?? [])]) fn({ type }); },
  };
}

async function setup({ handlers, userAgent } = {}) {
  const { createShellMenu } = await load();
  const dialog = fakeDialog();
  const { lib, calls } = fakeLib(dialog);
  const appended = [];
  const timers = fakeTimers();
  const win = fakeWindow();
  // 狀態列：主程式自己的元素，用文字節點的方式放字（textContent），不經過 HTML
  const status = { tagName: 'p', className: '', attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; } };
  const menu = createShellMenu({
    root: { append: (el) => appended.push(el) },
    lib,
    userAgent,
    timers,
    doc: {
      defaultView: win,
      createElement: (tag) => {
        if (tag === 'dialog') return dialog;
        if (tag === 'small') {
          const note = { tagName: 'small', className: '', id: '', textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { dialog.notes = dialog.notes.filter((n) => n.note !== note); } };
          return note;
        }
        assert.equal(tag, 'p');
        return status;
      },
    },
  });
  const log = { resume: 0, settings: [] };
  menu.setHandlers(handlers ?? {
    onResume: () => { log.resume += 1; },
    onSetting: (key, value) => log.settings.push([key, value]),
  });
  const rawOpen = (over = {}) => menu.open({ where: '80F 赫利奧斯破雲站', floorLabel: '80', settings: {}, ...over });
  // 打開後切到設定頁，只留下設定頁那一次 render 和焦點紀錄（第一次打開是物品頁）
  const open = (over = {}) => {
    rawOpen(over);
    dialog.click('settings');
    calls.render.splice(0, calls.render.length - 1);
    dialog.focused.length = 0;
  };
  return { menu, dialog, calls, appended, log, open, rawOpen, timers, status, win };
}

test('只建一個 dialog.shell-menu，放進 root', async () => {
  const s = await setup();
  s.open();
  s.menu.close();
  s.open();
  assert.deepEqual(s.appended, [s.dialog]);
  assert.equal(s.dialog.className, 'shell-menu');
});

test('主程式的值換成共用選單的名稱，音量乘 100', async () => {
  const s = await setup();
  s.open({ settings: { quality: 'detail', observeMode: true, skipIntro: true, reduceMotion: false, minimap: false, audioMuted: true, audioEffects: 0.8, audioAmbient: 0.254 } });
  assert.deepEqual(s.calls.panel[0], { quality: 'detail', show: true, skip: true, quiet: false, radar: false, muted: true, effects: 80, ambient: 25 });
});

test('沒給值的鍵用預設', async () => {
  const s = await setup();
  s.open({ settings: { audioEffects: undefined } });
  assert.deepEqual(s.calls.panel[0], { quality: 'auto', show: false, skip: false, quiet: false, radar: true, muted: false, effects: 100, ambient: 100 });
});

test('對應表匯出，和八個項目一致', async () => {
  const { MENU_TO_SETTING } = await load();
  assert.deepEqual(MENU_TO_SETTING, { quality: 'quality', ...TOGGLES, ...SLIDERS });
  assert.deepEqual(Object.keys(MENU_TO_SETTING).sort(), [...ALL_KEYS].sort());
});

test('打開：畫設定頁、用對話框開；導覽列一直在，底下寫目前位置', async () => {
  const s = await setup();
  s.open();
  assert.deepEqual(s.calls.createMenu[0].tabs, TABS);
  assert.equal(s.calls.createMenu[0].floor, '80');
  const { id, html, nav, info, animate } = s.calls.render[0];
  assert.deepEqual({ id, nav, info, animate }, { id: 'settings', nav: true, info: '80F 赫利奧斯破雲站', animate: true });
  assert.ok(html.startsWith('<section></section>'), '共用選單的設定項目排在最前面');
  assert.equal(s.dialog.open, true);
  assert.equal(s.menu.isOpen, true);
});

test('quiet 開著：畫頁面時不做動畫', async () => {
  const s = await setup();
  s.open({ settings: { reduceMotion: true } });
  assert.equal(s.calls.render[0].animate, false);
});

test('打開後觀測工具藏著、那一排連結看得到；標題換 id，aria-labelledby 跟著改', async () => {
  const s = await setup();
  s.open();
  assert.equal(s.dialog.parts.tools.hidden, true);
  assert.equal(s.dialog.parts.links.hidden, false);
  assert.equal(s.dialog.parts.heading.id, 'shell-menu-heading');
  assert.equal(s.dialog.getAttribute('aria-labelledby'), 'shell-menu-heading');
});

test('樓層文字一樣時外框只建一次，不一樣時重建並再換一次 id', async () => {
  const s = await setup();
  s.open();
  s.menu.close();
  s.open();
  assert.equal(s.calls.createMenu.length, 1);
  s.menu.close();
  s.open({ floorLabel: '81' });
  assert.deepEqual(s.calls.createMenu.map((c) => c.floor), ['80', '81']);
  assert.equal(s.dialog.parts.heading.id, 'shell-menu-heading');
});

for (const value of ['auto', 'detail', 'smooth']) {
  test(`畫質 ${value}：送出 quality，不重畫`, async () => {
    const s = await setup();
    s.open();
    s.dialog.click(`quality-${value}`);
    assert.deepEqual(s.log.settings, [['quality', value]]);
    assert.equal(s.calls.sync.at(-1).quality, value);
    assert.equal(s.calls.render.length, 1);
  });
}

for (const [key, name] of Object.entries(TOGGLES)) {
  test(`開關 ${key}：反過來送出 ${name}，不重畫，觀測工具還是藏著`, async () => {
    const s = await setup();
    s.open();
    const before = s.calls.panel[0][key];
    s.dialog.click(`toggle-${key}`);
    s.dialog.click(`toggle-${key}`);
    assert.deepEqual(s.log.settings, [[name, !before], [name, before]]);
    assert.deepEqual(s.calls.sync.map((p) => p[key]), [!before, before]);
    assert.equal(s.calls.render.length, 1);
    assert.equal(s.dialog.parts.tools.hidden, true);
  });
}

for (const [key, name] of Object.entries(SLIDERS)) {
  test(`滑桿 ${key}：input 和 change 都送 ${name}，值是 0 到 1，不重畫`, async () => {
    const s = await setup();
    s.open();
    s.dialog.slide('input', key, 35);
    s.dialog.slide('change', key, 0);
    assert.deepEqual(s.log.settings, [[name, 0.35], [name, 0]]);
    assert.equal(s.calls.paint[0], '35');
    assert.equal(s.calls.render.length, 1);
  });
}

test('調過滑桿再切開關：畫面同步用的是新的音量', async () => {
  const s = await setup();
  s.open();
  s.dialog.slide('input', 'effects', 20);
  s.dialog.click('toggle-muted');
  assert.equal(s.calls.sync.at(-1).effects, 20);
});

test('不認得的動作和點在空白處：什麼都不做', async () => {
  const s = await setup();
  s.open();
  for (const action of ['tools', 'help', 'home', 'back', 'toggle-nope', 'quality-ultra']) s.dialog.click(action);
  s.dialog.fire('click', { closest: () => null });
  s.dialog.slide('input', 'nope', 10);
  assert.deepEqual(s.log.settings, []);
  assert.equal(s.log.resume, 0);
});

test('關閉鍵呼叫 onResume', async () => {
  const s = await setup();
  s.open();
  s.dialog.click('close');
  assert.equal(s.log.resume, 1);
});

test('cancel 事件：擋掉預設行為，呼叫 onResume', async () => {
  const s = await setup();
  s.open();
  const event = s.dialog.fire('cancel');
  assert.equal(event.prevented, true);
  assert.equal(s.log.resume, 1);
});

test('瀏覽器自己關掉對話框：呼叫 onResume', async () => {
  const s = await setup();
  s.open();
  s.dialog.open = false;
  s.dialog.fire('close');
  assert.equal(s.log.resume, 1);
});

test('close() 重複呼叫不出錯；之後晚到的 close 事件不呼叫 onResume', async () => {
  const s = await setup();
  s.menu.close();
  s.open();
  s.menu.close();
  s.menu.close();
  assert.equal(s.menu.isOpen, false);
  assert.equal(s.dialog.open, false);
  s.dialog.fire('close');
  assert.equal(s.log.resume, 0);
});

test('關掉馬上又打開：前一次晚到的 close 事件不能把新的關掉', async () => {
  const s = await setup();
  s.open();
  s.menu.close();
  s.open();
  s.dialog.fire('close');
  assert.equal(s.log.resume, 0);
  assert.equal(s.menu.isOpen, true);
});

test('onSetting 丟錯：記一筆，選單繼續能用', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const got = [];
  const s = await setup({ handlers: { onSetting: (key, value) => { got.push([key, value]); throw new Error('存不了'); }, onResume: () => got.push(['resume']) } });
  s.open();
  assert.doesNotThrow(() => s.dialog.click('toggle-muted'));
  assert.doesNotThrow(() => s.dialog.slide('input', 'effects', 50));
  s.dialog.click('close');
  assert.deepEqual(got, [['audioMuted', true], ['audioEffects', 0.5], ['resume']]);
  assert.equal(errors.mock.callCount(), 2);
});

test('沒有設處理函式：按了不出錯', async () => {
  const s = await setup({ handlers: {} });
  s.open();
  assert.doesNotThrow(() => { s.dialog.click('toggle-muted'); s.dialog.click('close'); s.dialog.fire('cancel'); });
});

test('真的共用選單畫出來的動作名稱和對應表一致', () => {
  const html = realLib.settingsPanel({ quality: 'auto', effects: 1, ambient: 1 });
  for (const value of ['auto', 'detail', 'smooth']) assert.ok(html.includes(`data-action="quality-${value}"`), value);
  for (const key of Object.keys(TOGGLES)) assert.ok(html.includes(`data-action="toggle-${key}"`), key);
  for (const key of Object.keys(SLIDERS)) assert.ok(html.includes(`data-level="${key}"`), key);
  assert.ok(html.includes('data-action="tools"') && html.includes('class="ac-links"'));
  assert.match(readFileSync(new URL('../../aincrad-ui/menu.js', import.meta.url), 'utf8'), /<h2 id="heading">/);
});

// ── 設定頁多的三項 ──

const NOTE = '這些設定會交給樓層，要不要照做由各層決定。嵌入的舊頁用它自己的設定。';
const VOLATILE = '進度只存在這個分頁，重新整理或關掉就沒了';
const EXTRA = { saveNote: '試玩進度：只存在這個分頁', legacyUrl: 'https://example.test/floor-080/?a=1&b=2', touchLayout: true };
const lastHtml = (s) => s.calls.render.at(-1).html;

async function withExtra(over = {}, handlers) {
  const s = await setup(handlers ? { handlers } : {});
  s.open({ ...EXTRA, ...over });
  return s;
}

test('主程式那一區：說明、目前位置、存檔狀態，接在共用設定後面', async () => {
  const s = await withExtra();
  const html = lastHtml(s);
  assert.match(html, /^<section><\/section><section class="shell-extra" aria-label="主程式">/);
  assert.ok(html.includes(NOTE));
  assert.ok(html.indexOf(NOTE) < html.indexOf('目前位置'), '說明放最上面');
  assert.ok(html.includes('目前位置　80F 赫利奧斯破雲站'));
  assert.ok(html.includes('存檔　試玩進度：只存在這個分頁'));
  assert.ok(!html.includes('role="switch"') && !html.includes('ac-choice'), '不能被 syncSettings 認走');
});

test('觸控按鍵位置：只有 touchLayout 是 true 才有按鈕', async () => {
  for (const touchLayout of [true]) assert.ok(lastHtml(await withExtra({ touchLayout })).includes('data-action="touch-layout"'));
  for (const touchLayout of [false, undefined, 1]) {
    assert.ok(!lastHtml(await withExtra({ touchLayout })).includes('data-action="touch-layout"'), String(touchLayout));
  }
});

test('單層網址：有值才有連結，開新分頁，網址跳脫', async () => {
  const html = lastHtml(await withExtra());
  assert.match(html, /<a [^>]*href="https:\/\/example\.test\/floor-080\/\?a=1&amp;b=2" target="_blank" rel="noopener">用原本的單層網址開啟<\/a>/);
  for (const legacyUrl of [null, undefined, '']) assert.ok(!lastHtml(await withExtra({ legacyUrl })).includes('<a '), String(legacyUrl));
});

test('放進畫面的文字都跳脫', async () => {
  const s = await setup();
  s.open({ ...EXTRA, where: '<b>壞 & "地點"</b>', saveNote: '<i>' });
  const html = lastHtml(s);
  assert.ok(!html.includes('<b>') && !html.includes('<i>'));
  assert.ok(html.includes('&lt;b>壞 &amp; &quot;地點&quot;&lt;/b>'));
});

test('按「調整觸控按鍵位置」呼叫 onTouchLayout', async () => {
  let touched = 0;
  const s = await withExtra({}, { onTouchLayout: () => { touched += 1; } });
  s.dialog.click('touch-layout');
  assert.equal(touched, 1);
});

// ── 操作手冊和返回百層觀測塔 ──

const HELP_LINES = [
  '點一下畫面開始操作，滑鼠會鎖定在畫面裡。',
  'W、A、S、D 移動，空白鍵跳躍，滑鼠轉視角，滾輪拉近拉遠。',
  '滑鼠左鍵攻擊，F 互動。',
  '左 Shift 衝刺，左 Ctrl 慢走，Tab 開輪盤，左 Alt 叫出游標。',
  'Esc 解除滑鼠鎖定。按畫面上方的 ☰ 開系統選單。',
  '左下的搖桿移動，右下的按鍵攻擊、劍技、閃避和跳躍。',
  '在畫面空白處拖動轉視角。',
  '按 ☰ 開系統選單。按鍵位置可以在設定頁調整。',
  '每一層支援的動作不一樣，以樓層裡的說明為準。',
  '嵌入的舊頁用它自己的操作和設定。',
];

test('操作手冊：換成子頁，內容照規定，焦點放返回鍵', async () => {
  const s = await withExtra();
  s.dialog.click('help');
  const { id, heading, nav, hasBack, info, animate, html } = s.calls.render.at(-1);
  assert.deepEqual({ id, heading, nav, hasBack, info, animate }, { id: 'help', heading: ['操作手冊', 'MANUAL'], nav: false, hasBack: true, info: '80F 赫利奧斯破雲站', animate: true });
  for (const line of [...HELP_LINES, '電腦', '觸控', '注意']) assert.ok(html.includes(line), line);
  assert.deepEqual(s.dialog.focused, ['.back']);
});

test('操作手冊按返回：畫回設定頁，設定值是最新的，焦點回到剛才那顆', async () => {
  const s = await withExtra();
  s.dialog.click('toggle-muted');
  s.dialog.slide('input', 'effects', 30);
  s.dialog.click('help');
  s.dialog.click('back');
  assert.equal(s.calls.render.at(-1).id, 'settings');
  assert.equal(s.calls.panel.at(-1).muted, true);
  assert.equal(s.calls.panel.at(-1).effects, 30);
  assert.equal(s.dialog.focused.at(-1), '[data-action=help]');
  assert.equal(s.dialog.parts.tools.hidden, true);
  assert.equal(s.dialog.parts.links.hidden, false);
  assert.equal(s.log.resume, 0);
});

test('返回百層觀測塔：先確認，焦點在「留下」，不直接離開', async () => {
  let home = 0;
  const s = await withExtra({}, { onHome: () => { home += 1; } });
  s.dialog.click('home');
  const { id, heading, nav, hasBack, html } = s.calls.render.at(-1);
  assert.deepEqual({ id, heading, nav, hasBack }, { id: 'home', heading: ['返回百層觀測塔', 'EXIT'], nav: false, hasBack: true });
  assert.ok(html.includes('要離開主程式，回到百層觀測塔嗎？'));
  assert.ok(html.indexOf('嗎？') < html.indexOf('試玩進度'), '下一行是存檔狀態');
  assert.match(html, /data-action="home-yes">離開</);
  assert.match(html, /data-action="back">留下</);
  assert.deepEqual(s.dialog.focused, ['.shell-stay']);
  assert.equal(home, 0);
  s.dialog.click('home-yes');
  assert.equal(home, 1);
});

test('按「留下」回設定頁，不呼叫 onHome', async () => {
  let home = 0;
  const s = await withExtra({}, { onHome: () => { home += 1; } });
  s.dialog.click('home');
  s.dialog.click('back');
  assert.equal(s.calls.render.at(-1).id, 'settings');
  assert.equal(s.dialog.focused.at(-1), '[data-action=home]');
  s.dialog.click('home-yes'); // 不在確認頁時不算
  assert.equal(home, 0);
});

test('子頁關掉再打開：回到設定頁', async () => {
  const s = await withExtra();
  s.dialog.click('help');
  s.menu.close();
  s.open(EXTRA);
  assert.equal(s.calls.render.at(-1).id, 'settings');
});

// ── 開發分頁 ──

const DEV = {
  destinations: [
    { floor: 80, scene: 'town', title: '80F 城鎮', current: true },
    { floor: 80, scene: 'arena', title: '80F <b>試驗場</b>', current: false },
  ],
  escMode: 'rfc0004',
};

test('沒有 dev：只有物品、任務、地圖、設定四個分頁，沒有開發', async () => {
  const s = await withExtra({ dev: null });
  assert.deepEqual(s.calls.createMenu[0].tabs, TABS);
  assert.equal(s.calls.render[0].nav, true);
  s.dialog.click('dev');
  assert.equal(s.calls.render.length, 1);
});

test('有 dev：兩個分頁、顯示導覽列；切換時外框重建', async () => {
  const s = await withExtra({ dev: DEV });
  assert.deepEqual(s.calls.createMenu[0].tabs, { ...TABS, dev: ['開發', 'DEV'] });
  assert.equal(s.calls.render[0].nav, true);
  s.menu.close();
  s.open({ ...EXTRA, dev: null });
  s.menu.close();
  s.open({ ...EXTRA, dev: DEV });
  assert.equal(s.calls.createMenu.length, 3);
  assert.equal(s.dialog.parts.heading.id, 'shell-menu-heading');
});

test('開發分頁：目前地點不能按，名稱跳脫；按分頁來回切換', async () => {
  const s = await withExtra({ dev: DEV });
  s.dialog.click('dev');
  const { id, nav, html } = s.calls.render.at(-1);
  assert.deepEqual({ id, nav }, { id: 'dev', nav: true });
  assert.ok(html.includes('轉移門（試驗用）') && html.includes('Esc 規則（對照試驗）'));
  assert.match(html, /data-index="0" disabled>80F 城鎮</);
  assert.match(html, /data-index="1">80F &lt;b>試驗場&lt;\/b></);
  s.dialog.click('settings');
  assert.equal(s.calls.render.at(-1).id, 'settings');
  assert.equal(s.calls.createMenu.length, 1);
});

test('開發分頁：按別的地點呼叫 onTravel，目前地點不呼叫', async () => {
  const got = [];
  const s = await withExtra({ dev: DEV }, { onTravel: (d) => got.push(d) });
  s.dialog.click('dev');
  s.dialog.click('travel', { index: '0' });
  s.dialog.click('travel', { index: '1' });
  s.dialog.click('travel', { index: '9' });
  assert.deepEqual(got, [DEV.destinations[1]]);
});

test('開發分頁：Esc 規則呼叫 onEscMode，只改兩顆的 aria-pressed，不重畫', async () => {
  const got = [];
  const s = await withExtra({ dev: DEV }, { onEscMode: (id) => got.push(id) });
  s.dialog.click('dev');
  assert.deepEqual(s.dialog.rules.map((b) => [b.dataset.rule, b.pressed]), [['rfc0004', 'true'], ['menu-once', 'false']]);
  const renders = s.calls.render.length;
  s.dialog.click('esc-rule', { rule: 'menu-once' });
  assert.deepEqual(got, ['menu-once']);
  assert.deepEqual(s.dialog.rules.map((b) => b.pressed), ['false', 'true']);
  assert.equal(s.calls.render.length, renders);
  s.dialog.click('settings');
  s.dialog.click('dev');
  assert.deepEqual(s.dialog.rules.map((b) => b.pressed), ['false', 'true'], '切回來仍是新的');
  s.dialog.click('esc-rule', { rule: 'nope' });
  assert.deepEqual(got, ['menu-once']);
});

test('沒有任何地點：開發分頁照樣畫得出來', async () => {
  const s = await withExtra({ dev: { destinations: [], escMode: 'menu-once' } });
  s.dialog.click('dev');
  assert.equal(s.calls.render.at(-1).id, 'dev');
  assert.ok(!lastHtml(s).includes('data-action="travel"'));
});

// ── 返回：在子頁回上一頁，不關整個選單 ──

for (const [page, trigger] of [['help', '[data-action=help]'], ['home', '[data-action=home]']]) {
  test(`${page} 頁按返回：back() 回 true，畫回設定頁，沒關選單，焦點回原本那顆`, async () => {
    const s = await withExtra();
    s.dialog.click(page);
    assert.equal(s.menu.back(), true);
    assert.equal(s.calls.render.at(-1).id, 'settings');
    assert.equal(s.dialog.open, true);
    assert.equal(s.menu.isOpen, true);
    assert.equal(s.dialog.focused.at(-1), trigger);
    assert.equal(s.dialog.parts.tools.hidden, true);
    assert.equal(s.log.resume, 0);
  });

  test(`${page} 頁的 cancel 事件：回上一頁，有 preventDefault，不呼叫 onResume`, async () => {
    const s = await withExtra();
    s.dialog.click(page);
    const event = s.dialog.fire('cancel');
    assert.equal(event.prevented, true);
    assert.equal(s.calls.render.at(-1).id, 'settings');
    assert.equal(s.dialog.open, true);
    assert.equal(s.log.resume, 0);
    s.dialog.fire('cancel'); // 已經在設定頁，這次照舊關選單
    assert.equal(s.log.resume, 1);
  });

  test(`${page} 頁按關閉鍵：照舊關掉整個選單`, async () => {
    const s = await withExtra();
    s.dialog.click(page);
    const renders = s.calls.render.length;
    s.dialog.click('close');
    assert.equal(s.log.resume, 1);
    assert.equal(s.calls.render.length, renders);
  });

  test(`${page} 頁被程式關掉（例如換層）：直接關，之後 back() 回 false`, async () => {
    const s = await withExtra();
    s.dialog.click(page);
    s.menu.close();
    assert.equal(s.menu.isOpen, false);
    assert.equal(s.dialog.open, false);
    assert.equal(s.menu.back(), false);
  });
}

test('設定頁和開發分頁：back() 回 false，不重畫', async () => {
  const s = await withExtra({ dev: DEV });
  const before = s.calls.render.length;
  assert.equal(s.menu.back(), false);
  assert.equal(s.calls.render.length, before);
  s.dialog.click('dev');
  assert.equal(s.menu.back(), false);
  assert.equal(s.calls.render.length, before + 1);
  assert.equal(s.menu.isOpen, true);
});

test('選單沒開過：back() 回 false', async () => {
  const s = await setup();
  assert.equal(s.menu.back(), false);
});

// ── 開發分頁的 Esc 紀錄 ──

const EMPTY = '還沒有紀錄。鎖住滑鼠後按一次 Esc，再回來看。';
const entry = (t, event, detail = '', source = 'top') => ({ t, event, detail, source });
const UA = {
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
};
const linesOf = async (log) => (await load()).escLogLines(log).map((line) => line.trim().replace(/\s+/, ' '));

test('瀏覽器名稱和主版本', async () => {
  const { browserName } = await load();
  assert.equal(browserName(UA.edge), 'Edge 131');
  assert.equal(browserName(UA.chrome), 'Chrome 132');
  assert.equal(browserName(UA.firefox), 'Firefox 133');
  assert.equal(browserName(UA.safari), 'Safari 17');
  assert.equal(browserName('Mozilla/5.0 Safari/605.1.15'), 'Safari');
  for (const other of ['Node.js/24', '', undefined]) assert.equal(browserName(other), '其他', String(other));
});

test('每一種事件的中文', async () => {
  const cases = [
    ['lock', '', '鎖定滑鼠'],
    ['unlock', 'player', '解除鎖定（玩家或瀏覽器）'],
    ['unlock', 'shell', '解除鎖定（主程式）'],
    ['esc', 'locked', '收到 Esc（鎖著）'],
    ['esc', 'unlocked', '收到 Esc（沒鎖）'],
    ['esc', 'locked repeat', '收到 Esc（鎖著）重複'],
    ['esc', 'unlocked repeat', '收到 Esc（沒鎖）重複'],
    ['menu-open', 'esc', '開選單（因為 Esc）'],
    ['menu-open', 'unlock', '開選單（因為失鎖）'],
    ['owner', 'scene', '操作權 → 場景'],
    ['owner', 'menu', '操作權 → 選單'],
    ['owner', 'travel', '操作權 → 換層'],
    ['owner', 'boot', 'owner boot'],
    ['blur', '', 'blur'],
    ['toString', 'x', 'toString x'],
  ];
  for (const [event, detail, text] of cases) assert.deepEqual(await linesOf([entry(1, event, detail)]), [`— ${text}`], `${event} ${detail}`);
});

test('嵌入舊頁來的最後加「（舊頁）」', async () => {
  assert.deepEqual(await linesOf([entry(1, 'lock', '', 'frame')]), ['— 鎖定滑鼠（舊頁）']);
});

test('時間差：第一行和超過 2000 毫秒寫 —，超過的前面空一行', async () => {
  const log = [entry(100, 'lock'), entry(103.2, 'lock'), entry(2103.2, 'lock'), entry(4103.3, 'lock'), entry(4103.3, 'lock')];
  assert.deepEqual(await linesOf(log), ['— 鎖定滑鼠', '+3.2 鎖定滑鼠', '+2000.0 鎖定滑鼠', '', '— 鎖定滑鼠', '+0.0 鎖定滑鼠']);
});

test('只顯示最新的 15 筆，由舊到新', async () => {
  const log = Array.from({ length: 20 }, (_, i) => entry(i, 'owner', `n${i}`));
  const lines = await linesOf(log);
  assert.equal(lines.length, 15);
  assert.equal(lines[0], '— owner n5');
  assert.equal(lines.at(-1), '+1.0 owner n19');
});

async function devWith(escLog, over = {}) {
  const got = { cleared: 0, modes: [] };
  const s = await setup({
    userAgent: UA.edge,
    handlers: { onEscLogClear: () => { got.cleared += 1; }, onEscMode: (m) => got.modes.push(m) },
  });
  s.open({ dev: { destinations: [], escMode: 'menu-once', escLog }, ...over });
  s.dialog.click('dev');
  return { ...s, got };
}

test('開發分頁最下面有 Esc 紀錄區：規則、瀏覽器、列表、清除鈕', async () => {
  const s = await devWith([entry(1, 'lock'), entry(2, 'esc', 'locked')]);
  const html = lastHtml(s);
  assert.ok(html.indexOf('Esc 紀錄（對照試驗）') > html.indexOf('Esc 規則（對照試驗）'));
  assert.equal(s.dialog.ruleLine.textContent, '規則：menu-once　瀏覽器：Edge 131');
  assert.ok(s.dialog.escLog.textContent.includes('鎖定滑鼠\n'));
  assert.ok(s.dialog.escLog.textContent.includes('收到 Esc（鎖著）'));
  assert.match(html, /data-action="esc-log-clear">清除紀錄</);
});

test('沒有紀錄（undefined 或空陣列）：顯示說明', async () => {
  for (const log of [undefined, []]) assert.equal((await devWith(log)).dialog.escLog.textContent, EMPTY, String(log));
});

test('清除紀錄：呼叫 onEscLogClear，列表換成說明，不重畫；切分頁回來仍是空的', async () => {
  const s = await devWith([entry(1, 'lock')]);
  const renders = s.calls.render.length;
  s.dialog.click('esc-log-clear');
  assert.equal(s.got.cleared, 1);
  assert.equal(s.calls.render.length, renders);
  assert.equal(s.dialog.escLog.textContent, EMPTY);
  s.dialog.click('settings');
  s.dialog.click('dev');
  assert.equal(s.dialog.escLog.textContent, EMPTY);
});

test('改 Esc 規則：第一行跟著更新', async () => {
  const s = await devWith([]);
  s.dialog.click('esc-rule', { rule: 'rfc0004' });
  assert.equal(s.dialog.ruleLine.textContent, '規則：rfc0004　瀏覽器：Edge 131');
});

test('紀錄和規則的文字都跳脫', async () => {
  const s = await devWith([entry(1, '<img>', '<b>&')], { dev: { destinations: [], escMode: '<i>', escLog: [entry(1, '<img>', '<b>&')] } });
  const html = lastHtml(s);
  assert.ok(!html.includes('<img>') && !html.includes('<b>') && !html.includes('<i>'));
  assert.ok(html.includes('&lt;img> &lt;b>&amp;'));
});

test('清除鈕在沒有 dev 時不理會', async () => {
  let cleared = 0;
  const s = await setup({ handlers: { onEscLogClear: () => { cleared += 1; } } });
  s.open();
  s.dialog.click('esc-log-clear');
  assert.equal(cleared, 0);
});

// ── 物品頁、分頁、備份狀態 ──

const flush = () => new Promise((resolve) => setImmediate(resolve));
const defer = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const INV = {
  status: 'ok',
  col: 1234567,
  equipped: { main_hand: 'sword-1', off_hand: null, coat_armor: null, boots: null, accessory: null },
  tabs: {
    equipment: [{ item_id: 'sword-1', name_zh: '鐵劍', qty: 1, durability: 100 }, { item_id: 'cloak-1', qty: 1 }],
    consumable: [{ item_id: 'potion', name_zh: '回復藥', qty: 3 }],
    material: [{ item_id: 'ore', name_zh: '鐵礦', qty: 12 }],
    uncategorized: [],
    key: [{ item_id: 'key-1', name_zh: '<b>鑰匙</b>', qty: 1 }],
    crystals: { healing: 2, antidote: 0, teleport: 1 },
  },
};
const withTabs = (over) => ({ ...INV, tabs: { ...INV.tabs, ...over } });

// 第一次打開（物品頁）。inventory、backup 可以是值或函式
async function storage({ inventory, backup, handlers, state } = {}) {
  const calls = { inventory: 0, backup: 0 };
  const s = await setup({
    handlers: {
      onResume() {},
      ...(inventory === undefined ? {} : { loadInventory: () => { calls.inventory += 1; return typeof inventory === 'function' ? inventory() : inventory; } }),
      ...(backup === undefined ? {} : { loadBackup: () => { calls.backup += 1; return typeof backup === 'function' ? backup() : backup; } }),
      ...handlers,
    },
  });
  s.rawOpen(state);
  return { ...s, loads: calls };
}
const invHtml = (s) => s.dialog.invList.innerHTML;
const catState = (s) => s.dialog.cats.map((b) => `${b.dataset.cat}:${b.pressed}`);

test('第一次打開是物品頁，分頁是物品、任務、地圖、設定', async () => {
  const s = await storage({ inventory: INV });
  assert.equal(s.calls.render[0].id, 'storage');
  assert.equal(s.calls.render[0].nav, true);
  assert.deepEqual(s.calls.createMenu[0].tabs, TABS);
});

test('記住上次看的那一頁；子頁算設定頁；開發分頁沒了就回物品頁', async () => {
  const s = await setup();
  const dev = { destinations: [], escMode: 'rfc0004' };
  s.rawOpen({ dev });
  assert.equal(s.calls.render.at(-1).id, 'storage');
  s.dialog.click('settings');
  s.dialog.click('help');
  s.menu.close();
  s.rawOpen({ dev });
  assert.equal(s.calls.render.at(-1).id, 'settings');
  s.dialog.click('dev');
  s.menu.close();
  s.rawOpen({ dev });
  assert.equal(s.calls.render.at(-1).id, 'dev');
  s.menu.close();
  s.rawOpen({ dev: null });
  assert.equal(s.calls.render.at(-1).id, 'storage');
  s.dialog.click('storage');
  assert.equal(s.calls.render.at(-1).id, 'storage');
});

test('物品頁：先顯示讀取中，資料回來才畫', async () => {
  const gate = defer();
  const s = await storage({ inventory: () => gate.promise });
  assert.ok(s.calls.render[0].html.includes('讀取中…'));
  assert.ok(!s.calls.render[0].html.includes('珂爾'));
  assert.equal(s.calls.render.length, 1);
  gate.resolve(INV);
  await flush();
  assert.equal(s.calls.render.length, 2);
  assert.ok(s.calls.render[1].html.includes('珂爾　1,234,567'));
  assert.equal(s.calls.render[1].animate, false, '資料回來的那次不再做換頁動畫');
  assert.equal(s.loads.inventory, 1);
});

test('物品頁：珂爾在最上面，小分類順序固定，未分類是空的就沒有那一顆', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  const html = s.calls.render.at(-1).html;
  assert.ok(html.indexOf('珂爾') < html.indexOf('data-cat='));
  assert.deepEqual(catState(s), ['equipment:true', 'consumable:false', 'material:false', 'key:false']);
  assert.match(html, /data-cat="equipment"[^>]*>裝備</);
  assert.match(html, /data-cat="consumable"[^>]*>消耗品</);
  assert.match(html, /data-cat="material"[^>]*>素材</);
  assert.match(html, /data-cat="key"[^>]*>關鍵物品</);
});

test('未分類有東西就有那一顆', async () => {
  const s = await storage({ inventory: withTabs({ uncategorized: [{ item_id: 'old-1', qty: 4 }] }) });
  await flush();
  assert.deepEqual(catState(s).at(-1), 'uncategorized:false');
  assert.match(s.calls.render.at(-1).html, /data-cat="uncategorized"[^>]*>未分類</);
});

test('裝備：名稱、數量、耐久和「已裝備」', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  const html = invHtml(s);
  assert.match(html, /鐵劍.*耐久 100.*已裝備.*×1/s);
  assert.match(html, /cloak-1.*×1/s, '沒有 name_zh 用 item_id');
  assert.equal(html.split('已裝備').length - 1, 1, '只有鐵劍已裝備');
  assert.equal(html.split('耐久').length - 1, 1);
});

test('消耗品：物品後面接結晶，數量 0 的不顯示', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  s.dialog.click('inv-cat', { cat: 'consumable' });
  const html = invHtml(s);
  assert.ok(html.indexOf('回復藥') < html.indexOf('回復結晶') && html.indexOf('回復結晶') < html.indexOf('轉移結晶'));
  assert.match(html, /回復結晶.*×2/s);
  assert.match(html, /轉移結晶.*×1/s);
  assert.ok(!html.includes('解毒結晶') && !html.includes('迴廊結晶'));
});

test('結晶四種的名稱', async () => {
  const s = await storage({ inventory: withTabs({ consumable: [], crystals: { healing: 1, antidote: 2, teleport: 3, corridor: 4 } }) });
  await flush();
  s.dialog.click('inv-cat', { cat: 'consumable' });
  assert.match(invHtml(s), /回復結晶.*×1.*解毒結晶.*×2.*轉移結晶.*×3.*迴廊結晶.*×4/s);
});

test('素材、關鍵物品、未分類各自的內容', async () => {
  const s = await storage({ inventory: withTabs({ uncategorized: [{ item_id: 'old-1', qty: 4 }] }) });
  await flush();
  s.dialog.click('inv-cat', { cat: 'material' });
  assert.match(invHtml(s), /鐵礦.*×12/s);
  s.dialog.click('inv-cat', { cat: 'key' });
  assert.match(invHtml(s), /鑰匙.*×1/s);
  s.dialog.click('inv-cat', { cat: 'uncategorized' });
  assert.match(invHtml(s), /old-1.*×4/s);
});

test('這一類沒有東西：顯示說明', async () => {
  const s = await storage({ inventory: withTabs({ material: [], consumable: [], crystals: { healing: 0 } }) });
  await flush();
  for (const cat of ['material', 'consumable']) {
    s.dialog.click('inv-cat', { cat });
    assert.ok(invHtml(s).includes('這一類目前沒有物品'), cat);
  }
});

test('切小分類：只換清單和標示，不重讀資料、不重畫', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  const renders = s.calls.render.length;
  s.dialog.click('inv-cat', { cat: 'material' });
  s.dialog.click('inv-cat', { cat: 'key' });
  assert.equal(s.calls.render.length, renders);
  assert.equal(s.loads.inventory, 1);
  assert.deepEqual(catState(s), ['equipment:false', 'consumable:false', 'material:false', 'key:true']);
  s.dialog.click('inv-cat', { cat: 'nope' });
  assert.deepEqual(catState(s), ['equipment:false', 'consumable:false', 'material:false', 'key:true']);
});

test('清單裡沒有按鈕，也沒有可以按的動作', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  for (const cat of ['equipment', 'consumable', 'material', 'key']) {
    s.dialog.click('inv-cat', { cat });
    assert.ok(!invHtml(s).includes('<button') && !invHtml(s).includes('data-action'), cat);
  }
});

test('名稱裡的標記跳脫', async () => {
  const s = await storage({ inventory: INV });
  await flush();
  s.dialog.click('inv-cat', { cat: 'key' });
  assert.ok(!invHtml(s).includes('<b>'));
  assert.ok(invHtml(s).includes('&lt;b>鑰匙&lt;/b>'));
});

test('讀取中切到設定頁：資料晚到不會蓋掉設定頁', async () => {
  const gate = defer();
  const s = await storage({ inventory: () => gate.promise });
  s.dialog.click('settings');
  const renders = s.calls.render.length;
  gate.resolve(INV);
  await flush();
  assert.equal(s.calls.render.length, renders);
  assert.equal(s.calls.render.at(-1).id, 'settings');
});

test('關掉再打開：舊的回應不算', async () => {
  const first = defer();
  const second = defer();
  const queue = [first, second];
  const s = await storage({ inventory: () => queue.shift().promise });
  s.menu.close();
  s.rawOpen();
  first.resolve({ ...INV, col: 111 });
  await flush();
  assert.ok(!s.calls.render.at(-1).html.includes('111'));
  second.resolve({ ...INV, col: 222 });
  await flush();
  assert.ok(s.calls.render.at(-1).html.includes('珂爾　222'));
});

test('讀不到：missing、其他狀態、沒有處理函式、丟錯各一句話，沒有小分類', async (t) => {
  t.mock.method(console, 'error', () => {});
  const cases = [
    [{ status: 'missing' }, '存檔還沒接上'],
    [{ status: 'error' }, '現在讀不到存檔'],
    [{ status: 'locked' }, '現在讀不到存檔'],
    [undefined, '存檔還沒接上'],
    [() => { throw new Error('壞了'); }, '現在讀不到存檔'],
    [() => Promise.reject(new Error('壞了')), '現在讀不到存檔'],
  ];
  for (const [inventory, text] of cases) {
    const s = await storage({ inventory });
    await flush();
    const html = s.calls.render.at(-1).html;
    assert.ok(html.includes(text), `${String(inventory)} → ${text}`);
    assert.ok(!html.includes('data-cat=') && !html.includes('珂爾'));
  }
});

test('empty 狀態：照樣有珂爾和小分類，每一類都是空的', async () => {
  const s = await storage({ inventory: { status: 'empty', col: 0, equipped: {}, tabs: { equipment: [], consumable: [], material: [], uncategorized: [], key: [], crystals: {} } } });
  await flush();
  assert.ok(s.calls.render.at(-1).html.includes('珂爾　0'));
  assert.ok(invHtml(s).includes('這一類目前沒有物品'));
});

// ── 設定頁的備份狀態 ──

const SAVE_TRIAL = '存檔　試驗用，和正式存檔分開';
async function settingsWith({ backup, handlers } = {}) {
  const s = await setup({
    handlers: {
      onResume() {},
      ...(backup === undefined ? {} : { loadBackup: () => (typeof backup === 'function' ? backup() : backup) }),
      ...handlers,
    },
  });
  s.rawOpen({ saveNote: '試玩進度：只存在這個分頁' });
  s.dialog.click('settings');
  return s;
}

test('設定頁先畫出舊的存檔文字，匯出鈕藏著', async () => {
  const gate = defer();
  const s = await settingsWith({ backup: () => gate.promise });
  assert.equal(s.dialog.saveLine.textContent, '存檔　試玩進度：只存在這個分頁');
  assert.equal(s.dialog.backupButton.hidden, true);
});

for (const [name, status, text] of [
  ['不能存在本機', { persistent: false }, `存檔　${VOLATILE}。還沒有備份`],
  ['還沒有備份', { persistent: true }, `${SAVE_TRIAL}。還沒有備份`],
  ['備份後有新進度', { persistent: true, exported_at: 'x', changed_since_export: true }, `${SAVE_TRIAL}。上次備份後有新的進度`],
  ['已備份', { persistent: true, exported_at: 'x', changed_since_export: false }, `${SAVE_TRIAL}。已備份`],
]) {
  test(`存檔那一行：${name}，只更新那一行，匯出鈕出現`, async () => {
    const s = await settingsWith({ backup: status });
    const renders = s.calls.render.length;
    await flush();
    assert.equal(s.dialog.saveLine.textContent, text);
    assert.equal(s.dialog.backupButton.hidden, false);
    assert.equal(s.calls.render.length, renders);
  });
}

test('存檔那一行：讀不到（null、沒有處理函式、丟錯）沿用舊的文字，匯出鈕不出現', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const backup of [null, undefined, () => { throw new Error('壞了'); }, () => Promise.reject(new Error('壞了'))]) {
    const s = await settingsWith({ backup });
    await flush();
    assert.equal(s.dialog.saveLine.textContent, '存檔　試玩進度：只存在這個分頁', String(backup));
    assert.equal(s.dialog.backupButton.hidden, true);
  }
});

test('讀備份期間切走：晚到的資料不去動別頁', async () => {
  const gate = defer();
  const s = await settingsWith({ backup: () => gate.promise });
  const line = s.dialog.saveLine;
  s.dialog.click('help');
  gate.resolve({ persistent: false });
  await flush();
  assert.equal(line.textContent, '存檔　試玩進度：只存在這個分頁');
});

test('按「匯出備份」：呼叫 onExportBackup，做完重讀狀態並更新那一行，不重畫', async () => {
  let exported = 0;
  let status = { persistent: true, changed_since_export: true, exported_at: 'x' };
  const gate = defer();
  const s = await settingsWith({
    backup: () => status,
    handlers: { onExportBackup: () => { exported += 1; return gate.promise; } },
  });
  await flush();
  const renders = s.calls.render.length;
  s.dialog.click('backup-export');
  assert.equal(exported, 1);
  assert.equal(s.dialog.saveLine.textContent, `${SAVE_TRIAL}。上次備份後有新的進度`);
  status = { persistent: true, changed_since_export: false, exported_at: 'y' };
  gate.resolve();
  await flush();
  assert.equal(s.dialog.saveLine.textContent, `${SAVE_TRIAL}。已備份`);
  assert.equal(s.calls.render.length, renders);
});

test('匯出丟錯：選單還能用，狀態照樣重讀', async (t) => {
  t.mock.method(console, 'error', () => {});
  let reads = 0;
  const s = await settingsWith({
    backup: () => { reads += 1; return { persistent: true }; },
    handlers: { onExportBackup: () => { throw new Error('匯不出'); } },
  });
  await flush();
  assert.doesNotThrow(() => s.dialog.click('backup-export'));
  await flush();
  assert.equal(reads, 2);
});

// ── 開發分頁：加入測試物品 ──

for (const [canGrant, shown] of [[true, true], [false, false], [undefined, false]]) {
  test(`開發分頁：canGrant 是 ${canGrant} 時${shown ? '有' : '沒有'}「加入測試物品」`, async () => {
    const s = await withExtra({ dev: { ...DEV, canGrant } });
    s.dialog.click('dev');
    assert.equal(lastHtml(s).includes('data-action="grant-test-items"'), shown);
  });
}

test('按「加入測試物品」呼叫 onGrantTestItems', async () => {
  let granted = 0;
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, { onGrantTestItems: () => { granted += 1; } });
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  assert.equal(granted, 1);
});

// ── 任務頁、地圖頁 ──

const JOURNAL_HTML = '<h3>進行中</h3><ul><li><b>第一個任務</b>（第 80 層）</li></ul>';
const MAP_HTML = '<h3>全塔</h3><ul><li>第 80 層 雲層穿破點（目前所在）</li></ul>';
const CHAR_HTML = '<p class="shell-row shell-info"><span>名稱　Kirito</span></p>';

// 第一次打開後切到指定的分頁
async function onPage(page, handlers = {}) {
  const s = await setup({ handlers: { onResume() {}, ...handlers } });
  s.rawOpen();
  s.dialog.click(page);
  return s;
}

test('分頁的順序：角色、物品、任務、地圖、設定；dev 在最後', async () => {
  const s = await setup();
  s.rawOpen();
  assert.deepEqual(Object.keys(s.calls.createMenu[0].tabs), ['profile', 'storage', 'journal', 'map', 'settings']);
  s.menu.close();
  s.rawOpen({ dev: { destinations: [], escMode: 'rfc0004' } });
  assert.deepEqual(Object.keys(s.calls.createMenu[1].tabs), ['profile', 'storage', 'journal', 'map', 'settings', 'dev']);
});

test('角色分頁用共用選單現成的 profile 圖示和「角色」名稱', async () => {
  const s = await setup();
  s.rawOpen();
  assert.deepEqual(s.calls.createMenu[0].tabs.profile, ['角色', 'CHARACTER']);
});

test('一打開還是先看物品頁，角色分頁在最前面但不是預設', async () => {
  const s = await setup();
  s.rawOpen();
  assert.equal(s.calls.render.at(-1).id, 'storage');
});

for (const [page, handler, html, label] of [['profile', 'loadCharacter', CHAR_HTML, '角色'], ['journal', 'loadJournal', JOURNAL_HTML, '任務'], ['map', 'loadMap', MAP_HTML, '地圖']]) {
  test(`${label}頁：先顯示讀取中，資料回來後放進處理函式給的那段 HTML，不再處理它`, async () => {
    const gate = defer();
    const s = await onPage(page, { [handler]: () => gate.promise });
    assert.equal(s.calls.render.at(-1).id, page);
    assert.equal(s.calls.render.at(-1).nav, true);
    assert.ok(s.calls.render.at(-1).html.includes('讀取中…'));
    const renders = s.calls.render.length;
    gate.resolve(html);
    await flush();
    assert.equal(s.calls.render.length, renders + 1);
    assert.equal(s.calls.render.at(-1).animate, false);
    assert.ok(s.calls.render.at(-1).html.includes(html), '原樣放進去，不重新跳脫');
    assert.ok(!s.calls.render.at(-1).html.includes('<button'), '沒有可以按的東西');
  });

  test(`${label}頁：讀取中切走，資料晚到不會蓋掉別頁`, async () => {
    const gate = defer();
    const s = await onPage(page, { [handler]: () => gate.promise });
    s.dialog.click('settings');
    const renders = s.calls.render.length;
    gate.resolve(html);
    await flush();
    assert.equal(s.calls.render.length, renders);
    assert.equal(s.calls.render.at(-1).id, 'settings');
  });

  test(`${label}頁：每次切過去都重新讀`, async () => {
    let reads = 0;
    const s = await onPage(page, { [handler]: () => { reads += 1; return html; } });
    await flush();
    s.dialog.click('settings');
    s.dialog.click(page);
    await flush();
    assert.equal(reads, 2);
  });

  test(`${label}頁：丟錯、回傳失敗、沒有處理函式、不是字串，都顯示「現在讀不到資料」，丟錯的記一筆錯誤`, async (t) => {
    const errors = t.mock.method(console, 'error', () => {});
    const cases = [() => { throw new Error('壞了'); }, () => Promise.reject(new Error('壞了')), undefined, () => 5];
    for (const fn of cases) {
      const s = await onPage(page, fn === undefined ? {} : { [handler]: fn });
      await flush();
      assert.ok(s.calls.render.at(-1).html.includes('現在讀不到資料'), String(fn));
      assert.equal(s.dialog.open, true);
    }
    assert.equal(errors.mock.callCount(), 2, '只有丟錯的兩種要記錄');
  });
}

test('角色頁：先後兩次讀取，舊的晚回來不會蓋掉新的', async () => {
  const first = defer();
  const second = defer();
  const queue = [first, second];
  const s = await onPage('profile', { loadCharacter: () => queue.shift().promise });
  s.dialog.click('settings');
  s.dialog.click('profile');
  second.resolve('<p>新的</p>');
  await flush();
  assert.ok(s.calls.render.at(-1).html.includes('<p>新的</p>'));
  first.resolve('<p>舊的</p>');
  await flush();
  assert.ok(s.calls.render.at(-1).html.includes('<p>新的</p>'));
  assert.ok(!s.calls.render.at(-1).html.includes('舊的'));
});

test('角色頁：沒有提供處理函式時顯示一句說明，不出錯', async () => {
  const s = await onPage('profile', {});
  await flush();
  assert.ok(s.calls.render.at(-1).html.includes('現在讀不到資料'));
  assert.equal(s.dialog.open, true);
});

test('任務頁、地圖頁、角色頁也記在「上次看的那一頁」裡', async () => {
  const s = await setup();
  s.rawOpen();
  for (const page of ['profile', 'journal', 'map']) {
    s.dialog.click(page);
    s.menu.close();
    s.rawOpen();
    assert.equal(s.calls.render.at(-1).id, page);
  }
});

// ── 頁尾的訊息 ──

const where = '80F 赫利奧斯破雲站';

test('訊息：換掉頁尾文字，3 秒後換回目前位置', async () => {
  const s = await settingsWith({ backup: { persistent: true }, handlers: { onExportBackup: () => '已匯出備份' } });
  await flush();
  s.calls.mode.length = 0;
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.calls.mode.at(-1), '已匯出備份');
  s.timers.tick(2999);
  assert.equal(s.calls.mode.at(-1), '已匯出備份');
  s.timers.tick(1);
  assert.equal(s.calls.mode.at(-1), where);
});

test('連續兩次訊息：以後面那次為準，計時重來', async () => {
  const texts = ['第一句', '第二句'];
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, { onGrantTestItems: () => texts.shift() });
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  await flush();
  s.timers.tick(2000);
  s.dialog.click('grant-test-items');
  await flush();
  assert.equal(s.calls.mode.at(-1), '第二句');
  s.timers.tick(2000);
  assert.equal(s.calls.mode.at(-1), '第二句', '第一次的計時已經清掉');
  s.timers.tick(1000);
  assert.equal(s.calls.mode.at(-1), where);
});

test('選單關掉：計時清掉，之後不會再改頁尾；晚到的訊息也不顯示', async () => {
  const gate = defer();
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, { onGrantTestItems: () => gate.promise });
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  s.menu.close();
  gate.resolve('已加入測試物品');
  await flush();
  assert.ok(!s.calls.mode.includes('已加入測試物品'));
  assert.equal(s.timers.pending.size, 0);

  const t = await settingsWith({ backup: { persistent: true }, handlers: { onExportBackup: () => '已匯出備份' } });
  t.dialog.click('backup-export');
  await flush();
  assert.equal(t.timers.pending.size, 1);
  t.menu.close();
  assert.equal(t.timers.pending.size, 0);
  const shown = t.calls.mode.length;
  t.timers.tick(5000);
  assert.equal(t.calls.mode.length, shown);
});

test('匯出和加入測試物品：處理函式丟錯顯示「操作失敗」，選單還能用', async (t) => {
  t.mock.method(console, 'error', () => {});
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, {
    onGrantTestItems: () => { throw new Error('壞了'); },
    onExportBackup: () => Promise.reject(new Error('壞了')),
    loadBackup: () => ({ persistent: true }),
  });
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  await flush();
  assert.equal(s.calls.mode.at(-1), '操作失敗');
  s.dialog.click('settings');
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.calls.mode.at(-1), '操作失敗');
  assert.equal(s.menu.isOpen, true);
});

test('匯出和加入測試物品：沒有回傳文字就不改頁尾', async () => {
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, { onGrantTestItems: () => undefined });
  s.dialog.click('dev');
  const shown = s.calls.mode.length;
  s.dialog.click('grant-test-items');
  await flush();
  assert.equal(s.calls.mode.length, shown);
  assert.equal(s.timers.pending.size, 0);
});

test('加入測試物品之後切到物品頁：重新讀物品', async () => {
  let reads = 0;
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, {
    onGrantTestItems: () => '已加入測試物品',
    loadInventory: () => { reads += 1; return INV; },
  });
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  await flush();
  const before = reads;
  s.dialog.click('storage');
  await flush();
  assert.equal(reads, before + 1);
  assert.ok(s.calls.render.at(-1).html.includes('珂爾　1,234,567'));
});

// ── 畫面很矮、頁尾被藏起來時，結果顯示在狀態列 ──

const hideFooter = (s) => { s.dialog.footer.offsetParent = null; };

// 在設定頁按匯出，得到一句結果
async function exported(text = '已匯出備份', { footerHidden = false } = {}) {
  const s = await settingsWith({ backup: { persistent: true }, handlers: { onExportBackup: () => text } });
  if (footerHidden) hideFooter(s);
  await flush();
  s.calls.mode.length = 0;
  s.dialog.click('backup-export');
  await flush();
  return s;
}

test('判斷頁尾有沒有顯示：offsetParent、沒有 offsetParent 時看計算後的 display、沒有元素', async () => {
  const { isRendered } = await load();
  assert.equal(isRendered({ offsetParent: {} }), true);
  assert.equal(isRendered({ offsetParent: null }), false);
  const viewWith = (display) => ({ ownerDocument: { defaultView: { getComputedStyle: () => ({ display }) } } });
  assert.equal(isRendered(viewWith('flex')), true);
  assert.equal(isRendered(viewWith('none')), false);
  assert.equal(isRendered({}), false);
  assert.equal(isRendered(null), false);
  assert.equal(isRendered(undefined), false);
});

test('狀態列是主程式自己的元素：role、aria-live，插在內容區前面；平常是空的', async () => {
  const s = await setup();
  s.rawOpen();
  assert.equal(s.status.attrs.role, 'status');
  assert.equal(s.status.attrs['aria-live'], 'polite');
  assert.equal(s.status.className, 'shell-status');
  assert.deepEqual(s.dialog.placed, [s.status]);
  assert.equal(s.status.textContent, '');
});

test('外框重建後狀態列重新插回去，同一個元素', async () => {
  const s = await setup();
  s.rawOpen();
  s.menu.close();
  s.rawOpen({ floorLabel: '81' });
  assert.deepEqual(s.dialog.placed, [s.status, s.status]);
});

test('頁尾的文字格也標成 status／polite，頁尾那條路的訊息才會被唸出來', async () => {
  const s = await setup();
  s.rawOpen();
  assert.equal(s.dialog.footerSpan.attrs.role, 'status');
  assert.equal(s.dialog.footerSpan.attrs['aria-live'], 'polite');
});

test('頁尾藏著：結果顯示在狀態列，頁尾不動', async () => {
  const s = await exported('已匯出備份', { footerHidden: true });
  assert.equal(s.status.textContent, '已匯出備份');
  assert.ok(!s.calls.mode.includes('已匯出備份'));
});

test('頁尾看得到：維持顯示在頁尾，狀態列是空的，不會兩邊同時有', async () => {
  const s = await exported('已匯出備份');
  assert.equal(s.calls.mode.at(-1), '已匯出備份');
  assert.equal(s.status.textContent, '');
});

test('三秒後狀態列清掉', async () => {
  const s = await exported('已匯出備份', { footerHidden: true });
  s.timers.tick(2999);
  assert.equal(s.status.textContent, '已匯出備份');
  s.timers.tick(1);
  assert.equal(s.status.textContent, '');
});

test('連按兩次：後一句蓋掉前一句，計時重算', async () => {
  const texts = ['第一句', '第二句'];
  const s = await withExtra({ dev: { ...DEV, canGrant: true } }, { onGrantTestItems: () => texts.shift() });
  hideFooter(s);
  s.dialog.click('dev');
  s.dialog.click('grant-test-items');
  await flush();
  assert.equal(s.status.textContent, '第一句');
  s.timers.tick(2000);
  s.dialog.click('grant-test-items');
  await flush();
  assert.equal(s.status.textContent, '第二句');
  s.timers.tick(2000);
  assert.equal(s.status.textContent, '第二句', '第一次的計時已經清掉');
  s.timers.tick(1000);
  assert.equal(s.status.textContent, '');
  assert.equal(s.timers.pending.size, 0);
});

test('三秒內切分頁、重畫內容：狀態列還在', async () => {
  const s = await exported('已匯出備份', { footerHidden: true });
  s.dialog.click('help');
  s.dialog.click('back');
  s.dialog.click('storage');
  s.dialog.click('settings');
  assert.equal(s.status.textContent, '已匯出備份');
  s.timers.tick(3000);
  assert.equal(s.status.textContent, '');
});

test('關選單：狀態列清空、計時器清掉；下一次打開不會留著', async () => {
  const s = await exported('已匯出備份', { footerHidden: true });
  assert.equal(s.timers.pending.size, 1);
  s.menu.close();
  assert.equal(s.status.textContent, '');
  assert.equal(s.timers.pending.size, 0);
  s.rawOpen();
  assert.equal(s.status.textContent, '');
});

test('頁尾和狀態列來回：新訊息出現時另一邊先清掉', async () => {
  const s = await exported('第一句', { footerHidden: true });
  assert.equal(s.status.textContent, '第一句');
  s.dialog.footer.offsetParent = {};
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.status.textContent, '', '改顯示在頁尾，狀態列清掉');
  assert.equal(s.calls.mode.at(-1), '第一句');
});

test('狀態列的字用文字節點放，標記不會被當成 HTML', async () => {
  const s = await exported('<b>已匯出</b> & "備份"', { footerHidden: true });
  assert.equal(s.status.textContent, '<b>已匯出</b> & "備份"');
  assert.equal(s.status.innerHTML, undefined);
});

test('處理函式丟錯：「操作失敗」也顯示在狀態列', async (t) => {
  t.mock.method(console, 'error', () => {});
  const s = await settingsWith({ backup: { persistent: true }, handlers: { onExportBackup: () => { throw new Error('壞了'); } } });
  hideFooter(s);
  await flush();
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.status.textContent, '操作失敗');
});

// ── 設定頁：這一層沒有用到的項目 ──

const SIX = ['quality', 'observeMode', 'minimap', 'audioMuted', 'audioEffects', 'audioAmbient'];
const LEGACY_NOTE = '這一頁用它自己的設定';
const UNUSED_NOTE = '這一層沒有用到';
// 設定的鍵名 → 選單的鍵名
const MENU_KEY = { quality: 'quality', observeMode: 'show', minimap: 'radar', audioMuted: 'muted', audioEffects: 'effects', audioAmbient: 'ambient' };
const NEVER = ['skip', 'quiet', 'help', 'home'];

test('要標哪幾個：沒有照做的都標，順序固定', async () => {
  const { unusedSettings } = await load();
  assert.deepEqual(unusedSettings([], false), { keys: SIX, note: null });
  assert.deepEqual(unusedSettings(SIX, false), { keys: [], note: null });
  assert.deepEqual(unusedSettings(['audioMuted', 'quality'], false), { keys: ['observeMode', 'minimap', 'audioEffects', 'audioAmbient'], note: null });
});

test('要標哪幾個：舊頁一律六個都標，加一句說明；列了什麼都一樣', async () => {
  const { unusedSettings } = await load();
  assert.deepEqual(unusedSettings([], true), { keys: SIX, note: LEGACY_NOTE });
  assert.deepEqual(unusedSettings(SIX, true), { keys: SIX, note: LEGACY_NOTE });
});

test('要標哪幾個：不認得的鍵、不是陣列都忽略；每次回傳新的陣列', async () => {
  const { unusedSettings } = await load();
  assert.deepEqual(unusedSettings(['skipIntro', 'quality', 5, null], false).keys, SIX.slice(1));
  for (const bad of [undefined, null, 'quality', {}, 5]) assert.deepEqual(unusedSettings(bad, false).keys, SIX, String(bad));
  const a = unusedSettings([], false);
  a.keys.length = 0;
  assert.deepEqual(unusedSettings([], false).keys, SIX);
});

const marked = (s) => SIX.filter((k) => s.dialog.rows[MENU_KEY[k]].row.cls.has('shell-unused'));

test('沒給 usesSettings：六個項目都標，每一列有類別、小字，控制項用 aria-describedby 連到小字', async () => {
  const s = await setup();
  s.open();
  assert.deepEqual(marked(s), SIX);
  assert.equal(s.dialog.notes.length, 6);
  for (const k of SIX) {
    const { row, control } = s.dialog.rows[MENU_KEY[k]];
    const entry = s.dialog.notes.find((n) => n.row === row);
    assert.ok(entry, k);
    assert.equal(entry.note.textContent, UNUSED_NOTE);
    assert.equal(entry.note.className, 'shell-unused-note');
    assert.equal(entry.note.id, `shell-unused-${MENU_KEY[k]}`);
    assert.equal(control.attrs['aria-describedby'], entry.note.id, k);
  }
});

test('標了的項目不能被停用，也不擋操作', async () => {
  const s = await setup();
  s.open();
  assert.equal(s.dialog.notes.length, 6, '先確定真的有標');
  for (const k of SIX) {
    const { row, control } = s.dialog.rows[MENU_KEY[k]];
    assert.equal(control.disabled, false);
    assert.equal(row.disabled, false);
    assert.ok(!('disabled' in control.attrs) && !('aria-disabled' in control.attrs) && !('disabled' in row.attrs) && !('aria-disabled' in row.attrs), k);
    assert.ok(!('inert' in control.attrs) && !('hidden' in control.attrs), k);
  }
});

test('有列的項目不標：沒有類別、沒有小字、沒有 aria-describedby；沒列的照標', async () => {
  const s = await setup();
  s.open({ usesSettings: ['quality', 'audioMuted'] });
  assert.deepEqual(marked(s), ['observeMode', 'minimap', 'audioEffects', 'audioAmbient']);
  for (const k of ['quality', 'audioMuted']) {
    const { row, control } = s.dialog.rows[MENU_KEY[k]];
    assert.equal(row.cls.size, 0);
    assert.ok(!('aria-describedby' in control.attrs));
    assert.ok(!s.dialog.notes.some((n) => n.row === row));
  }
  assert.equal(s.dialog.notes.length, 4);
});

test('全部都有列：沒有任何標示', async () => {
  const s = await setup();
  s.open({ usesSettings: SIX });
  assert.deepEqual(marked(s), []);
  assert.equal(s.dialog.notes.length, 0);
});

test('略過登入動畫、減少動態效果、操作手冊、返回百層觀測塔永遠不標（舊頁也一樣）', async () => {
  for (const over of [{}, { usesSettings: [] }, { legacyFrame: true }, { usesSettings: SIX }]) {
    const s = await setup();
    s.open(over);
    for (const k of NEVER) {
      const { row, control } = s.dialog.rows[k];
      assert.equal(row.cls.size, 0, k);
      assert.deepEqual(control.attrs, {}, k);
      assert.ok(!s.dialog.notes.some((n) => n.row === row), k);
    }
  }
});

test('舊頁：六個都標，設定頁最上面有那一句說明，在共用設定的前面', async () => {
  const s = await setup();
  s.open({ usesSettings: SIX, legacyFrame: true });
  assert.deepEqual(marked(s), SIX);
  const html = s.calls.render.at(-1).html;
  assert.ok(html.includes(LEGACY_NOTE));
  assert.ok(html.indexOf(LEGACY_NOTE) < html.indexOf('<section>'), '在共用選單的設定前面');
  assert.ok(html.startsWith('<p class="shell-note shell-legacy-note">'));
});

test('不是舊頁：沒有那一句說明', async () => {
  const s = await setup();
  s.open({ legacyFrame: false });
  assert.ok(!s.calls.render.at(-1).html.includes(LEGACY_NOTE));
  s.menu.close();
  s.open({});
  assert.ok(!s.calls.render.at(-1).html.includes(LEGACY_NOTE));
});

test('重畫設定頁（切到操作手冊再回來、切別的分頁再回來）：小字不重複', async () => {
  const s = await setup();
  s.open();
  for (let i = 0; i < 2; i += 1) {
    s.dialog.click('help');
    s.dialog.click('back');
    s.dialog.click('journal');
    s.dialog.click('settings');
  }
  assert.equal(s.dialog.notes.length, 6);
  assert.equal(new Set(s.dialog.notes.map((n) => n.note.id)).size, 6);
  assert.deepEqual(marked(s), SIX);
});

test('改了被標的項目：值照樣存、照樣通知，標示還在、小字不增加', async () => {
  const s = await setup();
  s.open();
  s.dialog.click('quality-detail');
  s.dialog.click('toggle-muted');
  s.dialog.click('toggle-radar');
  s.dialog.slide('input', 'effects', 30);
  assert.deepEqual(s.log.settings.map(([k]) => k), ['quality', 'audioMuted', 'minimap', 'audioEffects']);
  assert.deepEqual(marked(s), SIX);
  assert.equal(s.dialog.notes.length, 6);
});

test('共用選單少了某個元素：跳過那一個，不出錯，其他照標', async () => {
  const s = await setup();
  s.dialog.missing = new Set(['quality', 'effects']);
  s.open();
  assert.equal(s.dialog.open, true);
  assert.deepEqual(marked(s).sort(), ['audioAmbient', 'audioMuted', 'minimap', 'observeMode']);
  assert.equal(s.dialog.notes.length, 4);
  // 全都沒有也不出錯
  const t = await setup();
  t.dialog.missing = new Set(Object.keys(MENU_KEY).map((k) => MENU_KEY[k]));
  t.open();
  assert.equal(t.dialog.open, true);
  assert.equal(t.dialog.notes.length, 0);
});

test('換到別的場景再打開選單：標示照新場景重算', async () => {
  const s = await setup();
  s.open({ usesSettings: ['quality'] });
  assert.equal(s.dialog.notes.length, 5);
  s.menu.close();
  s.open({ usesSettings: ['minimap', 'audioMuted'] });
  assert.deepEqual(marked(s), ['quality', 'observeMode', 'audioEffects', 'audioAmbient']);
  assert.equal(s.dialog.notes.length, 4);
  s.menu.close();
  s.open({ usesSettings: [], legacyFrame: true });
  assert.deepEqual(marked(s), SIX);
  s.menu.close();
  s.open({ usesSettings: SIX });
  assert.deepEqual(marked(s), []);
  assert.equal(s.dialog.notes.length, 0);
});

test('只有設定頁會標：物品頁、任務頁、開發頁不動共用選單的元素', async () => {
  const s = await setup();
  s.rawOpen({ dev: { destinations: [], escMode: 'rfc0004' } });
  for (const page of ['storage', 'journal', 'map', 'profile', 'dev']) {
    s.dialog.click(page);
    assert.equal(s.dialog.rows, null, page);
    assert.equal(s.dialog.notes.length, 0, page);
  }
});

test('小字是用文字節點放的，說明是固定的字', async () => {
  const s = await setup();
  s.open();
  assert.equal(s.dialog.notes.length, 6);
  for (const { note } of s.dialog.notes) {
    assert.ok(!('innerHTML' in note));
    assert.equal(note.textContent, UNUSED_NOTE);
  }
});

test('小字放在那一列裡面，是它最後一個子元素；不當兄弟元素，設定區的格子數不變', async () => {
  const s = await setup();
  s.open();
  assert.equal(s.dialog.notes.length, 6);
  assert.deepEqual(s.dialog.stray, [], '沒有任何小字接在列的旁邊');
  for (const { row, note } of s.dialog.notes) {
    assert.equal(row.children.at(-1), note, row.name);
    assert.equal(row.children.filter((c) => c === note).length, 1, row.name);
    assert.equal(row.children.length, 3, '原本兩個子元素加一個小字');
  }
});

test('小字加 aria-hidden，控制項的 aria-describedby 指到它（名稱不含小字，說明只唸一次）', async () => {
  const s = await setup();
  s.open();
  assert.equal(s.dialog.notes.length, 6);
  for (const { row, note } of s.dialog.notes) {
    assert.equal(note.attrs['aria-hidden'], 'true', row.name);
    const control = Object.values(s.dialog.rows).find((r) => r.row === row).control;
    assert.equal(control.attrs['aria-describedby'], note.id, row.name);
  }
});

test('改設定、同步畫面之後，小字還在、只有一份', async () => {
  const s = await setup();
  s.open();
  s.dialog.click('quality-smooth');
  s.dialog.click('toggle-show');
  s.dialog.click('toggle-radar');
  s.dialog.slide('input', 'ambient', 10);
  assert.ok(s.calls.sync.length >= 3, '共用選單的 syncSettings 真的跑過');
  assert.equal(s.dialog.notes.length, 6);
  for (const { row, note } of s.dialog.notes) assert.equal(row.children.filter((c) => c === note).length, 1);
  assert.deepEqual(s.dialog.stray, []);
});

test('變淡不加在整列上：只作用在列裡小字以外的子元素，小字自己一行', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const rule = (selector) => new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? null;
  const whole = rule('dialog.shell-menu .shell-unused');
  assert.ok(whole !== null && !/opacity/.test(whole), '整列不設 opacity，裡面的小字才不會跟著變淡');
  assert.match(rule('dialog.shell-menu .shell-unused > :not(.shell-unused-note)') ?? '', /opacity:/);
  const note = rule('dialog.shell-menu .shell-unused-note') ?? '';
  assert.match(note, /flex:\s*0 0 100%/);
  assert.match(note, /text-align:\s*left/);
  assert.ok(!/opacity/.test(note));
  assert.match(whole, /flex-wrap:\s*wrap/);
});

// ── 沒有保存時的提醒、匯出了但不能還原 ──

const OK_BACKUP = { persistent: true, exported_at: 'x', changed_since_export: false };
const CASES = [
  ['沒備份', { persistent: true }, '。還沒有備份'],
  ['已備份', OK_BACKUP, '。已備份'],
  ['備份後有新進度', { ...OK_BACKUP, changed_since_export: true }, '。上次備份後有新的進度'],
  ['匯出的檔不能還原（太大）', { ...OK_BACKUP, changed_since_export: true, exported_restorable: false, exported_reason: 'too large' }, '。最近匯出的檔太大，之後沒辦法還原'],
];

test('存檔那一行的字：有保存 × 四種備份狀態', async () => {
  const { saveLineText } = await load();
  for (const [name, backup, tail] of CASES) {
    assert.equal(saveLineText({ persistent: true, backup, fallback: 'F' }), `存檔　試驗用，和正式存檔分開${tail}`, name);
  }
});

test('存檔那一行的字：沒保存 × 四種備份狀態，每一格都有那句提醒，備份狀態接在後面', async () => {
  const { saveLineText, VOLATILE_NOTE } = await load();
  assert.equal(VOLATILE_NOTE, VOLATILE);
  for (const [name, backup, tail] of CASES) {
    for (const volatile of [{ persistent: false, backup }, { persistent: true, backup: { ...backup, persistent: false } }, { persistent: undefined, backup: { ...backup, persistent: false } }]) {
      assert.equal(saveLineText({ ...volatile, fallback: 'F' }), `存檔　${VOLATILE}${tail}`, name);
    }
  }
});

test('存檔那一行的字：讀不到備份狀態時，保存的沿用 fallback，沒保存的還是那句提醒', async () => {
  const { saveLineText } = await load();
  for (const backup of [null, undefined, 'x', 5]) {
    assert.equal(saveLineText({ persistent: true, backup, fallback: '試驗用的存檔' }), '存檔　試驗用的存檔');
    assert.equal(saveLineText({ persistent: undefined, backup, fallback: '試驗用的存檔' }), '存檔　試驗用的存檔');
    assert.equal(saveLineText({ persistent: false, backup, fallback: '試驗用的存檔' }), `存檔　${VOLATILE}`);
  }
});

test('存檔那一行的字：不能還原的原因照回傳的寫；不知道或沒寫都當成可以還原', async () => {
  const { saveLineText } = await load();
  const line = (over) => saveLineText({ persistent: true, backup: { ...OK_BACKUP, ...over }, fallback: 'F' });
  assert.ok(line({ exported_restorable: false, exported_reason: 'newer-major' }).endsWith('。最近匯出的檔是比較新的版本，之後沒辦法還原'));
  assert.ok(line({ exported_restorable: false, exported_reason: 'unusable:bad-schema' }).endsWith('。最近匯出的檔有問題（bad-schema），之後沒辦法還原'));
  assert.ok(line({ exported_restorable: false, exported_reason: 'whatever' }).endsWith('。最近匯出的檔不符合還原的條件（whatever），之後沒辦法還原'));
  assert.ok(line({ exported_restorable: false }).endsWith('。最近匯出的檔不符合還原的條件，之後沒辦法還原'));
  assert.ok(line({ exported_restorable: false, exported_reason: 7 }).endsWith('。最近匯出的檔不符合還原的條件，之後沒辦法還原'));
  for (const v of [null, undefined, true, 'x']) assert.equal(line({ exported_restorable: v }), '存檔　試驗用，和正式存檔分開。已備份', String(v));
});

test('匯出之後的那一句：可以還原、不能還原（原因照寫）、失敗', async () => {
  const { exportMessage } = await load();
  assert.equal(exportMessage({ ok: true, restorable: true }), '已匯出備份');
  assert.equal(exportMessage({ ok: true }), '已匯出備份', '沒有 restorable 當成可以還原');
  assert.equal(exportMessage({ ok: true, restorable: null }), '已匯出備份');
  assert.equal(exportMessage({ ok: true, restorable: false, reason: 'too large' }), '已匯出，但這個檔太大，之後沒辦法還原');
  assert.equal(exportMessage({ ok: true, restorable: false, reason: 'newer-major' }), '已匯出，但這個檔是比較新的版本，之後沒辦法還原');
  assert.equal(exportMessage({ ok: true, restorable: false, reason: 'unusable:bad-schema' }), '已匯出，但這個檔有問題（bad-schema），之後沒辦法還原');
  assert.equal(exportMessage({ ok: true, restorable: false, reason: 'x y' }), '已匯出，但這個檔不符合還原的條件（x y），之後沒辦法還原');
  assert.equal(exportMessage({ ok: true, restorable: false }), '已匯出，但這個檔不符合還原的條件，之後沒辦法還原');
  for (const bad of [{ ok: false }, { ok: false, restorable: false }, null, undefined, 'ok', {}]) assert.equal(exportMessage(bad), '匯出失敗', String(bad));
});

test('設定頁：匯出的檔不能還原，那一行一直有警告，重新打開設定頁也在', async () => {
  const backup = { persistent: true, exported_at: 'x', changed_since_export: true, exported_restorable: false, exported_reason: 'too large' };
  const s = await settingsWith({ backup });
  await flush();
  const warn = `${SAVE_TRIAL}。最近匯出的檔太大，之後沒辦法還原`;
  assert.equal(s.dialog.saveLine.textContent, warn);
  s.dialog.click('help');
  s.dialog.click('back');
  await flush();
  assert.equal(s.dialog.saveLine.textContent, warn);
  s.menu.close();
  s.rawOpen({ saveNote: '試玩進度：只存在這個分頁' });
  s.dialog.click('settings');
  await flush();
  assert.equal(s.dialog.saveLine.textContent, warn);
});

test('設定頁：沒保存時，一開始就有那句提醒，匯出之後、重讀狀態之後都不會被蓋掉', async () => {
  let status = { persistent: false };
  const s = await setup({ handlers: { onResume() {}, loadBackup: () => status, onExportBackup: () => '已匯出備份' } });
  s.rawOpen({ persistent: false, saveNote: '被選單換掉的字' });
  s.dialog.click('settings');
  assert.ok(s.calls.render.at(-1).html.includes(`存檔　${VOLATILE}`), '還沒讀到備份狀態就已經有');
  assert.ok(!s.calls.render.at(-1).html.includes('被選單換掉的字'));
  await flush();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE}。還沒有備份`);
  status = { persistent: false, exported_at: 'x', changed_since_export: false };
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE}。已備份`);
});

test('離開確認頁：沒保存時也帶那一句；有保存時不帶', async () => {
  const s = await setup();
  s.rawOpen({ persistent: false, saveNote: '舊的字' });
  s.dialog.click('settings');
  s.dialog.click('home');
  assert.ok(s.calls.render.at(-1).html.includes(VOLATILE));
  s.menu.close();
  s.rawOpen({ persistent: true, saveNote: '試驗用的存檔' });
  s.dialog.click('settings');
  s.dialog.click('home');
  assert.ok(!s.calls.render.at(-1).html.includes(VOLATILE));
  assert.ok(s.calls.render.at(-1).html.includes('試驗用的存檔'));
});

test('沒保存的提示：只在第一次發現時跳一次，再通知也不重複', async () => {
  const { createVolatileWatch } = await load();
  let persistent = true;
  const told = [];
  const watch = createVolatileWatch({ read: () => persistent, notify: () => told.push('跳'), warn: () => {} });
  watch.check();
  watch.check();
  assert.deepEqual(told, []);
  persistent = false; // 遊戲途中儲存壞掉
  watch.check();
  assert.deepEqual(told, ['跳']);
  watch.check();
  persistent = true;
  watch.check();
  persistent = false;
  watch.check();
  assert.deepEqual(told, ['跳'], '同一次開網頁只跳一次');
});

test('沒保存的提示：進場時已經是這個狀態也跳一次，之後不重複', async () => {
  const { createVolatileWatch } = await load();
  const told = [];
  const watch = createVolatileWatch({ read: () => false, notify: () => told.push(1), warn: () => {} });
  watch.check();
  watch.check();
  assert.equal(told.length, 1);
});

test('沒保存的提示：讀不到、不是布林、提示丟錯都不丟出去；提示出錯那次不算跳過', async () => {
  const { createVolatileWatch } = await load();
  for (const value of [undefined, null, 0, 'false']) {
    const told = [];
    createVolatileWatch({ read: () => value, notify: () => told.push(1), warn: () => {} }).check();
    assert.deepEqual(told, [], String(value));
  }
  const warns = [];
  const w1 = createVolatileWatch({ read: () => { throw new Error('壞了'); }, notify: () => assert.fail('不該跳'), warn: (...a) => warns.push(a) });
  assert.doesNotThrow(() => w1.check());
  let tries = 0;
  const w2 = createVolatileWatch({ read: () => false, notify: () => { tries += 1; if (tries === 1) throw new Error('畫面還沒好'); }, warn: (...a) => warns.push(a) });
  assert.doesNotThrow(() => w2.check());
  w2.check();
  assert.equal(tries, 2, '第一次提示丟錯，下一次還會再試');
  w2.check();
  assert.equal(tries, 2);
  assert.equal(warns.length, 2);
});

test('建立存檔服務：成功就原樣用，沒有失敗說明', async () => {
  const { guardedSave } = await load();
  const service = { persistent: true };
  assert.deepEqual(guardedSave(() => service, () => assert.fail('不該記')), { save: service, failure: null });
});

test('建立存檔服務：丟錯不往外丟，給替身和失敗說明，記一筆；替身不會讓後面的程式出錯', async () => {
  const { guardedSave } = await load();
  const warns = [];
  const boom = [new Error('SecurityError'), 'text', undefined, null, { get message() { throw new Error('壞的說明'); } }, Object.create(null)];
  for (const err of boom) {
    const { save, failure } = guardedSave(() => { throw err; }, (...a) => warns.push(a));
    assert.equal(typeof failure.text, 'string');
    assert.ok(failure.text.length > 0);
    assert.equal(save.persistent, false);
    assert.equal(typeof save.onChange(() => {}), 'function', '訂閱回傳取消函式');
    assert.doesNotThrow(() => save.close());
    assert.throws(() => save.forMount({ floor: 80, scene: 'a' }), /存檔現在不能用/);
  }
  assert.equal(warns.length, boom.length);
});

// ── 選單開著時存檔才變成沒保存 ──

const VOLATILE_NOW = '進度只存在這個分頁，重新整理或關掉就沒了';
const SAVED_NOTE = '試驗用的存檔，和正式存檔分開';
const BACKED_UP = { persistent: true, exported_at: 'x', changed_since_export: false };

// 現在有沒有保存由 box 決定，不管打開時是什麼；at 是要停在哪一頁
async function watched({ at = 'storage', persistent = true, backup = BACKED_UP, handlers = {} } = {}) {
  const box = { persistent };
  const s = await setup({ handlers: { onResume() {}, isPersistent: () => box.persistent, loadBackup: () => backup, ...handlers } });
  s.rawOpen({ persistent, saveNote: persistent ? SAVED_NOTE : VOLATILE_NOW });
  if (at === 'home') { s.dialog.click('settings'); s.dialog.click('home'); } else if (at !== 'storage') s.dialog.click(at);
  await flush();
  return { s, box };
}

test('開著設定頁時變成沒保存：存檔那一行馬上變成警告，備份狀態接在後面', async () => {
  const { s, box } = await watched({ at: 'settings' });
  assert.equal(s.dialog.saveLine.textContent, `存檔　試驗用，和正式存檔分開。已備份`);
  box.persistent = false;
  s.menu.saveChanged();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE_NOW}。已備份`, '同一個瞬間就換了，不用等重新讀取');
  await flush();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE_NOW}。已備份`);
});

test('開著設定頁時變成沒保存：原本的還原警告不會被洗掉', async () => {
  const backup = { persistent: true, exported_at: 'x', changed_since_export: true, exported_restorable: false, exported_reason: 'too large' };
  const { s, box } = await watched({ at: 'settings', backup });
  box.persistent = false;
  s.menu.saveChanged();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE_NOW}。最近匯出的檔太大，之後沒辦法還原`);
  await flush();
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE_NOW}。最近匯出的檔太大，之後沒辦法還原`);
});

test('開著其他分頁時變成沒保存：頁尾出現警告，過很久還在，切分頁也在', async () => {
  const { s, box } = await watched({ at: 'storage' });
  assert.equal(s.calls.render.at(-1).info, '80F 赫利奧斯破雲站');
  box.persistent = false;
  s.menu.saveChanged();
  assert.equal(s.calls.mode.at(-1), VOLATILE_NOW);
  s.timers.tick(3000);
  s.timers.tick(600_000);
  assert.equal(s.calls.mode.at(-1), VOLATILE_NOW, '不會自己消失');
  for (const page of ['journal', 'map', 'profile', 'settings', 'help']) {
    s.dialog.click(page);
    assert.equal(s.calls.render.at(-1).info, VOLATILE_NOW, page);
  }
});

test('頁尾的警告：中間出現別的訊息，訊息過了之後換回警告，不是換回目前位置', async () => {
  const { s, box } = await watched({ at: 'settings', handlers: { onExportBackup: () => '已匯出備份' } });
  box.persistent = false;
  s.menu.saveChanged();
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.calls.mode.at(-1), '已匯出備份');
  s.timers.tick(3000);
  assert.equal(s.calls.mode.at(-1), VOLATILE_NOW);
});

test('開著選單時變成沒保存，之後才進離開確認頁：看到警告', async () => {
  const { s, box } = await watched({ at: 'settings' });
  box.persistent = false;
  s.menu.saveChanged();
  s.dialog.click('home');
  assert.ok(s.calls.render.at(-1).html.includes(VOLATILE_NOW));
  assert.ok(!s.calls.render.at(-1).html.includes(SAVED_NOTE));
  assert.equal(s.dialog.homeSave.textContent, VOLATILE_NOW);
});

test('就算沒收到通知，進離開確認頁時也現在查，不用打開時的舊狀態', async () => {
  const { s, box } = await watched({ at: 'settings' });
  box.persistent = false; // 沒呼叫 saveChanged
  s.dialog.click('home');
  assert.equal(s.dialog.homeSave.textContent, VOLATILE_NOW);
  assert.equal(s.calls.render.at(-1).info, VOLATILE_NOW);
});

test('已經在離開確認頁時變成沒保存：文字馬上換，不重畫，焦點不動', async () => {
  const { s, box } = await watched({ at: 'home' });
  assert.equal(s.dialog.homeSave.textContent, SAVED_NOTE);
  const renders = s.calls.render.length;
  const focused = s.dialog.focused.length;
  box.persistent = false;
  s.menu.saveChanged();
  assert.equal(s.dialog.homeSave.textContent, VOLATILE_NOW);
  assert.equal(s.calls.render.length, renders, '不重畫整頁，按鈕的焦點才不會掉');
  assert.equal(s.dialog.focused.length, focused);
  assert.equal(s.calls.mode.at(-1), VOLATILE_NOW, '頁尾也有');
});

test('離開前再查一次：確認頁還顯示舊文字就按離開 → 不離開，文字換成警告，焦點在按鈕上；再按一次才離開', async () => {
  let home = 0;
  const { s, box } = await watched({ at: 'home', handlers: { onHome: () => { home += 1; } } });
  box.persistent = false; // 通知漏了或還沒到
  s.dialog.click('home-yes');
  assert.equal(home, 0, '這一次不離開');
  assert.equal(s.dialog.homeSave.textContent, VOLATILE_NOW);
  assert.equal(s.dialog.focused.at(-1), '[data-action=home-yes]', '焦點留在離開鈕');
  s.dialog.click('home-yes');
  assert.equal(home, 1, '看過警告之後再按才離開');
});

test('離開前再查一次：確認頁已經顯示警告，按離開直接離開', async () => {
  let home = 0;
  const { s, box } = await watched({ at: 'home', handlers: { onHome: () => { home += 1; } } });
  box.persistent = false;
  s.menu.saveChanged();
  s.dialog.click('home-yes');
  assert.equal(home, 1);
});

test('離開前再查一次：一直有保存，按離開直接離開', async () => {
  let home = 0;
  const { s } = await watched({ at: 'home', handlers: { onHome: () => { home += 1; } } });
  s.dialog.click('home-yes');
  assert.equal(home, 1);
});

test('一開始就沒保存：頁尾、設定頁、離開確認頁一開始就有警告，按離開直接離開', async () => {
  let home = 0;
  const { s } = await watched({ at: 'settings', persistent: false, handlers: { onHome: () => { home += 1; } } });
  assert.equal(s.calls.render.at(-1).info, VOLATILE_NOW);
  assert.equal(s.dialog.saveLine.textContent, `存檔　${VOLATILE_NOW}。已備份`);
  s.dialog.click('home');
  assert.equal(s.dialog.homeSave.textContent, VOLATILE_NOW);
  s.dialog.click('home-yes');
  assert.equal(home, 1);
});

test('一直有保存：存檔狀態通知進來也不動頁尾和文字', async () => {
  const { s } = await watched({ at: 'settings' });
  s.calls.mode.length = 0;
  const line = s.dialog.saveLine.textContent;
  s.menu.saveChanged();
  s.menu.saveChanged();
  assert.deepEqual(s.calls.mode, []);
  assert.equal(s.dialog.saveLine.textContent, line);
  assert.equal(s.calls.render.at(-1).info, '80F 赫利奧斯破雲站');
});

test('選單沒開時收到存檔狀態通知：什麼都不做，下一次打開才現在查', async () => {
  const box = { persistent: true };
  const s = await setup({ handlers: { onResume() {}, isPersistent: () => box.persistent } });
  assert.doesNotThrow(() => s.menu.saveChanged());
  s.rawOpen({ persistent: true, saveNote: SAVED_NOTE });
  s.menu.close();
  box.persistent = false;
  const modes = s.calls.mode.length;
  assert.doesNotThrow(() => s.menu.saveChanged());
  assert.equal(s.calls.mode.length, modes, '關著時不動畫面');
  s.rawOpen({ persistent: true, saveNote: SAVED_NOTE }); // 打開時的快照是舊的
  assert.equal(s.calls.render.at(-1).info, VOLATILE_NOW, '現在查，不用快照');
});

test('現在查的函式丟錯、回傳怪東西：改用打開時的快照，選單照常', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const isPersistent of [() => { throw new Error('壞了'); }, () => undefined, () => 'no', () => null]) {
    const s = await setup({ handlers: { onResume() {}, isPersistent } });
    s.rawOpen({ persistent: true, saveNote: SAVED_NOTE });
    assert.equal(s.calls.render.at(-1).info, '80F 赫利奧斯破雲站');
    s.dialog.click('settings');
    s.dialog.click('home');
    assert.ok(s.calls.render.at(-1).html.includes(SAVED_NOTE));
  }
  const bad = await setup({ handlers: { onResume() {}, isPersistent: () => { throw new Error('壞了'); } } });
  bad.rawOpen({ persistent: false, saveNote: VOLATILE_NOW });
  assert.equal(bad.calls.render.at(-1).info, VOLATILE_NOW, '快照是沒保存就照樣警告');
});

test('沒有現在查的函式（舊的呼叫方式）：照打開時的快照，和以前一樣', async () => {
  const s = await setup();
  s.rawOpen({ persistent: true, saveNote: SAVED_NOTE });
  assert.equal(s.calls.render.at(-1).info, '80F 赫利奧斯破雲站');
  s.dialog.click('settings');
  s.dialog.click('home');
  assert.ok(s.calls.render.at(-1).html.includes(SAVED_NOTE));
  assert.doesNotThrow(() => s.menu.saveChanged());
});

test('關掉選單再打開：上一次的警告不會留著', async () => {
  const { s, box } = await watched({ at: 'storage' });
  box.persistent = false;
  s.menu.saveChanged();
  s.menu.close();
  box.persistent = true; // （只是試：沒保存回不去，這裡只確認不會留著舊狀態）
  s.rawOpen({ persistent: true, saveNote: SAVED_NOTE });
  assert.equal(s.calls.render.at(-1).info, '80F 赫利奧斯破雲站');
});

// ── 畫面很矮、頁尾被藏起來時，沒保存的警告要一直在狀態列 ──

// 頁尾藏著打開選單；box.persistent 決定現在有沒有保存
async function shortOpen({ persistent = true, handlers = {} } = {}) {
  const box = { persistent };
  const s = await setup({ handlers: { onResume() {}, isPersistent: () => box.persistent, loadBackup: () => BACKED_UP, ...handlers } });
  hideFooter(s);
  s.rawOpen({ persistent, saveNote: persistent ? SAVED_NOTE : VOLATILE_NOW, dev: DEV });
  await flush();
  return { s, box };
}

test('頁尾藏著又沒保存：角色、物品、任務、地圖、設定、開發、離開確認，每一頁狀態列都是警告', async () => {
  const { s } = await shortOpen({ persistent: false });
  assert.equal(s.status.textContent, VOLATILE_NOW, '打開時就是警告');
  for (const page of ['profile', 'storage', 'journal', 'map', 'settings', 'dev', 'home']) {
    s.dialog.click(page);
    assert.equal(s.status.textContent, VOLATILE_NOW, page);
  }
});

test('頁尾藏著又沒保存：短訊息蓋過去，三秒後換回警告，不是清空；警告不會自己消失', async () => {
  const { s } = await shortOpen({ persistent: false, handlers: { onExportBackup: () => '已匯出備份' } });
  s.dialog.click('settings');
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.status.textContent, '已匯出備份');
  s.timers.tick(2999);
  assert.equal(s.status.textContent, '已匯出備份');
  s.timers.tick(1);
  assert.equal(s.status.textContent, VOLATILE_NOW, '換回警告，不是清空');
  s.timers.tick(600_000);
  assert.equal(s.status.textContent, VOLATILE_NOW);
});

test('頁尾看得到又沒保存：狀態列是空的，警告在頁尾', async () => {
  const { s } = await watched({ at: 'storage', persistent: false });
  assert.equal(s.status.textContent, '');
  assert.equal(s.calls.render.at(-1).info, VOLATILE_NOW);
  s.dialog.click('settings');
  assert.equal(s.status.textContent, '');
});

test('頁尾藏著又沒保存，選單開著時存檔才壞：狀態列馬上出現警告', async () => {
  const { s, box } = await shortOpen({ persistent: true });
  assert.equal(s.status.textContent, '');
  box.persistent = false;
  s.menu.saveChanged();
  assert.equal(s.status.textContent, VOLATILE_NOW);
});

test('選單開著時頁尾藏起來或回來：狀態列跟著有或沒有，兩邊不會同時有', async () => {
  const { s } = await watched({ at: 'storage', persistent: false });
  assert.equal(s.status.textContent, '');
  hideFooter(s);
  s.win.fire('resize');
  assert.equal(s.status.textContent, VOLATILE_NOW);
  s.dialog.footer.offsetParent = {};
  s.win.fire('resize');
  assert.equal(s.status.textContent, '', '頁尾回來了，狀態列就空了');
});

test('頁尾藏起來時，正在顯示的短訊息改到狀態列，三秒後換回警告', async () => {
  const { s, box } = await watched({ at: 'settings', handlers: { onExportBackup: () => '已匯出備份' } });
  box.persistent = false;
  s.menu.saveChanged();
  s.dialog.click('backup-export');
  await flush();
  assert.equal(s.calls.mode.at(-1), '已匯出備份');
  hideFooter(s);
  s.win.fire('resize');
  assert.equal(s.status.textContent, '已匯出備份');
  s.timers.tick(3000);
  assert.equal(s.status.textContent, VOLATILE_NOW);
});

test('開關選單三次：畫面大小的監聽只有一個，關掉就拿掉', async () => {
  const s = await setup();
  for (let round = 1; round <= 3; round += 1) {
    s.rawOpen();
    assert.equal(s.win.listeners.resize?.length ?? 0, 1, `第 ${round} 次打開`);
    s.menu.close();
    assert.equal(s.win.listeners.resize?.length ?? 0, 0, `第 ${round} 次關掉`);
  }
});

test('存檔是好的：頁尾藏著時，狀態列每一頁都是空的', async () => {
  const { s } = await shortOpen({ persistent: true });
  for (const page of ['profile', 'storage', 'journal', 'map', 'settings', 'dev']) {
    s.dialog.click(page);
    assert.equal(s.status.textContent, '', page);
  }
});

test('同一句警告換頁時不重寫狀態列，讀屏軟體不會因為換頁重唸', async () => {
  const { s } = await shortOpen({ persistent: false });
  let text = s.status.textContent;
  let writes = 0;
  Object.defineProperty(s.status, 'textContent', { configurable: true, get: () => text, set: (v) => { writes += 1; text = v; } });
  s.dialog.click('profile');
  s.dialog.click('storage');
  s.dialog.click('journal');
  assert.equal(writes, 0);
  assert.equal(text, VOLATILE_NOW);
});

test('狀態列的樣式不用固定或絕對定位，空的時候不佔高度', () => {
  const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const rule = /dialog\.shell-menu \.shell-status \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.ok(rule.length > 0, '找得到狀態列的樣式');
  assert.doesNotMatch(rule, /position\s*:\s*(fixed|absolute|sticky)/);
  assert.match(css, /dialog\.shell-menu \.shell-status:empty \{ display: none; \}/);
});

test('寬而矮的畫面：設定區塊一律由內容決定高度，不管狀態列有沒有字；規則不靠 :has，也不用 !important', () => {
  const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const selector = 'dialog.shell-menu.ac-menu[data-page=settings] .ac-settings';
  const at = css.indexOf(selector);
  assert.ok(at >= 0, '找得到設定區塊的規則');
  const rule = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  assert.match(rule, /height:\s*auto/, '高度改成由內容決定');
  assert.doesNotMatch(rule, /!important/, '不用 !important');
  const media = css.lastIndexOf('@media', at);
  const head = css.slice(media, at);
  assert.match(head, /\(min-width:\s*715px\)\s*and\s*\(max-height:\s*510px\)/, '只在寬 715 以上、高 510 以下的版面生效');
  assert.doesNotMatch(head, /shell-status/, '規則不依賴狀態列有沒有字');
  assert.doesNotMatch(css.slice(media, at + selector.length), /:has\(\.shell-status/, '不用 :has 判斷狀態列');
});
