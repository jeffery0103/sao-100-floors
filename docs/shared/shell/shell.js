// 全塔主程式雛形（RFC-0011 第 1 階段）。
// 進塔只登入一次；換層時主程式留著，只卸載舊場景、掛上新場景。
// 網址：?floor=N&scene=S（只收已登錄的識別碼）、?linkstart=0（略過登入）、?esc=menu-once（Esc 試驗規則）。

import { launchLinkStartLogin } from '../link-start-login.js';
import { createScope } from './scope.js';
import { FLOORS, resolveDestination, listDestinations, loginTitleFor } from './registry.js';
import { createInputService } from './services/input.js';
import { createFrameService } from './services/frame.js';
import { createSettings } from './services/settings.js';
import { createSaveService } from './services/save.js';
import { createShellUi } from './ui.js';
import { MENU_TO_SETTING, VOLATILE_NOTE, exportMessage, createVolatileWatch, guardedSave } from './menu.js';
import { createSessionStore } from './services/session.js';
import { createTravelController, createShellEntries, destinationUrl, reloadPlan } from './travel.js';
import { checkFloorEntry } from './descriptor.js';
import { createLoginHandoff, closeSystemMenu } from './focus-handoff.js';
import { runLoginStep, showLoginFailure, showStartupFailure, legacyUrlSkippingLogin } from './boot-login.js';

const log = {
  info: (...a) => console.info(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
  timings: [],
};

const qs = new URLSearchParams(location.search);
const host = document.getElementById('scene-host');
// 錯誤畫面蓋著時，場景的容器和觸控介面不能操作也不能取得焦點
const ui = createShellUi({ root: document.getElementById('shell-ui'), inertTargets: () => [host, ...document.querySelectorAll('.th-root')] });
const settings = createSettings();
if (qs.get('esc') === 'menu-once' || qs.get('esc') === 'rfc0004') settings.set('escMode', qs.get('esc'));
const frame = createFrameService({ log });
// 存在試驗用的資料庫，不動玩家真正的存檔。建不起來時 save 是什麼都存不了的替身，boot() 會顯示有出口的錯誤畫面
const { save, failure: saveFailure } = guardedSave(() => createSaveService({ log, handle: () => session.playerId }), (...a) => log.warn(...a));
const session = { playerId: null };
// 選單裡的開發分頁（轉移門、Esc 試驗規則）只在雛形的開發旗標下出現
const devMode = qs.get('dev') === '1';

const input = createInputService({
  log,
  escMode: settings.get('escMode'),
  onSystemMenu: (why) => (why === 'back' ? escapeMenu() : openMenu(why)),
  minimap: () => settings.get('minimap') !== false,
  sceneHost: host, // 樓層自己放在容器裡的輸入框和面板，按 Esc 時主程式不搶
});
settings.onChange((k, v) => { if (k === 'escMode') input.setEscMode(v); });
settings.onChange((k, v) => { if (k === 'minimap') input.setTouchMinimap(v); });
// 減少動態效果：共用選單的樣式表看到 body.still 就關掉動畫
const applyMotion = () => document.body.classList.toggle('still', settings.get('reduceMotion') === true);
applyMotion();
settings.onChange((k) => { if (k === 'reduceMotion') applyMotion(); });

// 和選單裡「返回百層觀測塔」去同一個地方
const TOWER_URL = new URL('../../index.html', import.meta.url).href;

function legacyUrlFor(floor) {
  return new URL(`../../demos/floor-${String(floor).padStart(3, '0')}/index.html`, import.meta.url).href;
}

// 主程式現在有的服務；描述檔的 required 只能要求這裡面的
const AVAILABLE_SERVICES = ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'];

const controller = createTravelController({
  host, ui, input, save, frame, settings, session, log,
  registry: { FLOORS, resolveDestination },
  legacyUrlFor, createScope,
  checkFloorEntry,
  availableServices: AVAILABLE_SERVICES,
  env: {
    setUrl(floor, scene) {
      history.replaceState(null, '', destinationUrl(location.href, floor, scene).href);
    },
    setTitle(text) { document.title = text; },
    createSlot() {
      const slot = document.createElement('div');
      slot.className = 'scene-slot';
      return slot;
    },
    openUrl(url) { location.assign(url); },
    // 寫安全點太久時的「重新載入」：前往這次換層的目的地。按下的時候網址已經先換成目的地（setUrl），
    // 所以通常是直接重新整理；網址還不是目的地時用取代
    reload(target) {
      const plan = reloadPlan(location.href, target);
      // 用 replace：舊場景的網址不留在瀏覽紀錄裡，按「上一頁」才不會又用舊場景進場
      if (plan.kind === 'replace') location.replace(plan.href);
      else location.reload();
    },
    now: () => performance.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
});
const { travel } = controller;
// 頁面關掉或離開時，換層裡還沒觸發的計時器一起清掉
addEventListener('pagehide', () => controller.dispose());

// 描述檔檢查整理好的「每個場景照做哪幾個設定」；查不到（沒進場、描述檔有問題）就是沒有照做
function currentUsesSettings(current) {
  if (!current) return [];
  try {
    const check = checkFloorEntry(FLOORS[current.floor], { available: AVAILABLE_SERVICES });
    return check.ok && Object.hasOwn(check.usesSettings, current.scene) ? [...check.usesSettings[current.scene]] : [];
  } catch (err) {
    log.warn('[shell] 讀場景照做的設定出錯', err);
    return [];
  }
}

function menuState() {
  const current = controller.current;
  const where = current ? `${current.floor}F ${FLOORS[current.floor].scenes[current.scene].title}` : '（尚未進場）';
  return {
    where,
    floorLabel: current ? String(current.floor).padStart(2, '0') : '--',
    settings: Object.fromEntries(Object.values(MENU_TO_SETTING).map((name) => [name, settings.get(name)])),
    persistent: save.persistent,
    saveNote: save.persistent ? '試驗用的存檔，和正式存檔分開' : VOLATILE_NOTE,
    legacyUrl: current ? legacyUrlFor(current.floor) : null,
    touchLayout: input.touchLayout.available,
    // 目前場景照做的設定鍵，和它是不是嵌入的舊頁（收不到設定）。還沒進場時是空的、不是舊頁
    usesSettings: currentUsesSettings(current),
    legacyFrame: current?.instance?.kind === 'legacy-frame',
    dev: !devMode ? null : {
      destinations: listDestinations().map((d) => ({ ...d, current: !!current && d.floor === current.floor && d.scene === current.scene })),
      escMode: input.escMode,
      escLog: input.escLog(),
      canGrant: typeof save.grantTestItems === 'function',
    },
  };
}

// 開選單、除錯入口：組內容、交操作權、開選單的順序和出錯時的收尾在 createShellEntries 裡
const { openMenu, focusScene, travel: debugTravel, debug: debugState } = createShellEntries({ controller, input, ui, buildMenuState: menuState, log });

function closeMenu() {
  closeSystemMenu({ ui, input, focusScene, warn: (...a) => log.warn(...a) });
}

// 選單開著按 Esc：在子頁是回上一頁，其他情況關掉選單
function escapeMenu() {
  if (!ui.backMenu()) closeMenu();
}

ui.setHandlers({
  onMenu: openMenu,
  onResume: closeMenu,
  onSetting: (key, value) => settings.set(key, value),
  onTouchLayout: () => {
    closeMenu(); // 選單開著時場景沒有在操作，編輯畫面打不開，所以要先關
    // 關選單時的「點一下畫面」提示在編輯畫面上會誤導，換成這裡的說明
    ui.toast(input.touchLayout.edit() ? '拖動按鍵調整位置，按「完成」結束' : '現在不能調整按鍵位置');
  },
  onHome: () => location.assign(new URL('../../index.html', import.meta.url).href),
  onTravel: (d) => { travel(d.floor, d.scene); }, // 選單由換層自己收，先關會多交還一次操作、多跳一句提示
  onEscMode: (id) => settings.set('escMode', id),
  onEscLogClear: () => input.clearEscLog(),
  // 存檔服務可能沒有背包、備份狀態、匯出和測試物品這幾個函式；沒有時，選單顯示「存檔還沒接上」
  loadInventory: () => (typeof save.inventory === 'function' && controller.current ? save.inventory(controller.current.floor) : { status: 'missing' }),
  loadBackup: () => (typeof save.backupStatus === 'function' && controller.current ? save.backupStatus(controller.current.floor) : null),
  // 選單現在查存檔有沒有保存（開著選單時才壞掉也要知道），不用打開時的快照
  isPersistent: () => save.persistent,
  // 這兩個回傳要顯示在選單頁尾的那一句話（提示畫在選單後面，選單開著時看不到）
  onExportBackup: async () => {
    try {
      const result = typeof save.exportBackup === 'function' && controller.current ? await save.exportBackup(controller.current.floor) : null;
      return exportMessage(result); // 匯出了不等於還原得了：檔太大時要講清楚
    } catch (err) {
      log.warn('[shell] 匯出備份出錯', err);
      return '匯出失敗';
    }
  },
  onGrantTestItems: async () => {
    try {
      const result = typeof save.grantTestItems === 'function' && controller.current ? await save.grantTestItems(controller.current.floor) : null;
      return result?.ok ? '已加入測試物品' : '加入測試物品失敗';
    } catch (err) {
      log.warn('[shell] 加入測試物品出錯', err);
      return '加入測試物品失敗';
    }
  },
  // 角色頁、任務頁、地圖頁的內容模組第一次點到才下載；回傳產生好的 HTML
  loadCharacter: async () => {
    const { loadCharacter, characterHtml } = await import('./pages/character.js');
    // 還沒進場時沒有可以讀的存檔，當作還沒有存檔，只顯示名稱
    const stored = typeof save.character === 'function' && controller.current
      ? await save.character(controller.current.floor) : { status: 'empty', doc: null };
    return characterHtml(loadCharacter({
      ...stored, playerId: session.playerId, current: controller.current && { floor: controller.current.floor, scene: controller.current.scene }, floors: FLOORS,
    }));
  },
  loadJournal: async () => {
    const { loadJournal, journalHtml } = await import('./pages/journal.js');
    return journalHtml(loadJournal({ floors: FLOORS }));
  },
  loadMap: async () => {
    const { loadMap, mapHtml } = await import('./pages/map.js');
    return mapHtml(loadMap({ floors: FLOORS, current: controller.current?.floor }));
  },
});

// 進度變成只存在記憶體時提示一次（進場時和遊戲途中儲存壞掉都一樣）。存檔服務在儲存出問題時會通知訂閱者
const volatileWatch = createVolatileWatch({ read: () => save.persistent, notify: () => ui.toast(VOLATILE_NOTE), warn: (...a) => log.warn(...a) });
save.onChange(() => { volatileWatch.check(); ui.saveChanged(); }); // 選單開著時也要馬上跟著變

async function boot() {
  const floorParam = qs.get('floor') ?? '80';
  // 存檔服務建不起來就進不了任何一層：說明原因，留一顆能離開的按鈕，不能停在啟動畫面
  if (saveFailure) {
    log.error(`[shell] 存檔服務建立失敗：${saveFailure.detail}`);
    controller.noteRejected(`${floorParam}/${qs.get('scene') ?? ''}`, 'save-unavailable', saveFailure.detail);
    ui.error(saveFailure.text, [['返回百層觀測塔', () => location.assign(new URL('../../index.html', import.meta.url).href)]]);
    return;
  }
  // 樓層要整串都是數字，不接受 80abc 這種；寬鬆解析會把它當成 80
  const strictFloor = /^\d+$/.test(floorParam) ? Number(floorParam) : NaN;
  // 網址帶了沒登錄的場景時，改進這一層的預設場景
  const want = Number.isInteger(strictFloor) ? (resolveDestination(strictFloor, qs.get('scene')) ?? resolveDestination(strictFloor)) : null;
  if (!want) {
    controller.noteRejected(`${floorParam}/${qs.get('scene') ?? ''}`, 'unknown-destination');
    const n = strictFloor;
    // 一定要有一顆能離開的按鈕；和選單裡「返回百層觀測塔」去同一個地方
    const towerUrl = new URL('../../index.html', import.meta.url).href;
    const inRange = Number.isInteger(n) && n >= 1 && n <= 100;
    ui.error(inRange ? `第 ${n} 層還沒接入主程式，請用原本的單層網址。` : '網址的樓層不對。', [
      ...(inRange ? [['開原本的單層網址', () => location.assign(legacyUrlFor(n))]] : []),
      ['返回百層觀測塔', () => location.assign(towerUrl)],
    ]);
    return;
  }
  // 登入前先檢查描述檔：壞掉的樓層直接說明，不讓玩家登入完才看到
  const check = checkFloorEntry(FLOORS[want.floor], { available: AVAILABLE_SERVICES });
  if (!check.ok) {
    log.error(`[shell] ${want.floor}/${want.scene} 描述檔檢查沒過：${check.detail}`);
    controller.noteRejected(`${want.floor}/${want.scene}`, check.code, check.detail);
    ui.error(check.message, [['開原本的單層網址', () => location.assign(legacyUrlFor(want.floor))]]);
    return;
  }
  const sessionStore = createSessionStore();
  const known = sessionStore.load();
  // 略過登入動畫只對登入過的人有效：第一次沒有名稱可用，還是要登入
  if (qs.get('linkstart') !== '0' && (settings.get('skipIntro') !== true || known === null)) {
    ui.hideSplash();
    // 登入模組在畫面出現後還排了一個晚到的聚焦，快速略過時會搶走場景的焦點；
    // 登入完成之後到登入畫面移除為止，由這裡看守，必要時把焦點交回場景
    const handoff = createLoginHandoff({
      doc: document,
      getOwner: () => input.owner,
      // 選單開著、錯誤畫面蓋著時不搶
      isBlocked: () => ui.menuOpen || !!document.querySelector('#shell-ui .shell-splash:not([hidden])'),
      sceneHasFocus: () => host.contains(document.activeElement),
      focusScene,
      warn: (...a) => log.warn(...a),
    });
    const login = await runLoginStep({
      handoff,
      launch: () => launchLinkStartLogin({ floorNumber: want.floor, floorTitle: loginTitleFor(want.floor), allowCustomId: true, muted: settings.get('audioMuted') === true }),
      session,
      store: sessionStore,
      // 登入模組出錯：說明、留出口，不往下掛場景
      onFailure: (err) => showLoginFailure({
        ui, log, noteRejected: (...a) => controller.noteRejected(...a), openUrl: (url) => location.assign(url), reload: () => location.reload(),
        where: `${want.floor}/${want.scene}`, retryUrl: location.href, legacyUrl: legacyUrlSkippingLogin(legacyUrlFor(want.floor), check.legacySkipLogin), towerUrl: TOWER_URL, err,
      }),
    });
    if (!login.ok) return;
  } else {
    session.playerId = known;
  }
  await travel(want.floor, want.scene);
  volatileWatch.check(); // 進場時就沒有保存的話提示一次
}

// 讓自動測試與量測讀得到狀態（不含個資與存檔內容）
window.__shell = {
  travel: debugTravel,
  get current() { const c = controller.current; return c && { floor: c.floor, scene: c.scene }; },
  get owner() { return input.owner; },
  get frameSubs() { return frame.size; },
  get timings() { return log.timings.slice(); },
  get lastUnmount() { return controller.lastUnmount; },
  get lastTravel() { return controller.lastTravel; },
  debug: debugState,
  get touchLayout() { return input.touchLayout; },
  get escLog() { return input.escLog(); },
  clearEscLog: () => input.clearEscLog(),
  openMenu, closeMenu,
};

// 任何沒被處理的啟動錯誤：說明並留出口，不能停在空白畫面
boot().catch((err) => showStartupFailure({ ui, log, openUrl: (url) => location.assign(url), reload: () => location.reload(), retryUrl: location.href, towerUrl: TOWER_URL, err }));
