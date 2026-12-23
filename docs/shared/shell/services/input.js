// 輸入路由：一個動作只有一個接收者（RFC-0011 §2.5）。
// - 原生樓層模組：主程式用共用桌面輸入模組（desktop-input，RFC-0004）的公開接口 mountDesktop 掛在
//   模組交出的畫布上，動作識別碼照 RFC-0004；系統選單、登入、轉場持有焦點時 active() 回 false。
//   觸控裝置另外接共用觸控 HUD（touch.js），動作走同一組 dispatch 和 reset。
// - 可嵌入的舊頁：子頁照舊處理自己的按鍵，主程式只在它的視窗上用捕獲階段攔系統鍵與 Esc。
//
// Esc 兩種規則並存，供對照試驗（RFC-0011 開放問題 2）：
//   'rfc0004'   鎖鼠時 Esc 只解除鎖定，主程式不另外開選單（RFC-0004 原規則）
//   'menu-once' 前景、沒有面板、原本鎖鼠時，非主程式要求的失鎖就清理輸入並開一次系統選單
// 兩種規則對原生樓層模組在沒鎖鼠時的 Esc 做法相同：
//   輸入法正在組字、或同時按著 Ctrl／Alt／Meta：不管焦點在哪裡都不插手、不攔。
//   焦點在畫布上：交給共用輸入（取消輪盤或游標、否則送 ui.back），樓層沒有接手（回覆不是 'accepted'）才開系統選單。
//   焦點在場景容器裡的其他元素（樓層自己的輸入框、按鈕、面板）：捕獲階段不攔，讓那個元素和樓層先收到；
//     冒泡回到視窗時，這一下沒被 preventDefault，而且按下去時焦點不在可以編輯的元素上，才開系統選單。
//     輸入框包在開放式 Shadow DOM 裡也認得（往下找真正的焦點元素、再看事件路徑的第一個元素）；
//     封閉式從外面看不到裡面，那種元件要在自己處理 Esc 時呼叫 preventDefault()，主程式就不開選單。
//   焦點在場景容器外面（頁面本身、主程式的 ☰ 鈕）：共用輸入不會處理，由主程式直接攔下來開系統選單。
// 嵌入的舊頁沒有 dispatch：menu-once 下主程式在子頁上攔 Esc 開選單，rfc0004 下讓舊頁自己處理。

import { mountDesktop } from '../../desktop-input/desktop.mjs';
import { createSettings } from '../../desktop-input/settings.mjs';
import { createTouchService } from './touch.js';

const ESC_DEDUP_MS = 400;
const ESC_LOG_MAX = 40;
const OPEN_MENU = '#shell-ui dialog.shell-menu[open]';
const ERROR_SCREEN = '#shell-ui .shell-splash:not([hidden])'; // 只有錯誤畫面的啟動畫面裡有按鈕

// 可以打字的元素：Esc 在裡面通常是「取消輸入」，主程式不搶
const isEditable = (el) => !!el && (el.isContentEditable === true || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

// 真正握有焦點的元素。輸入框包在開放式 Shadow DOM 裡時，主文件的 activeElement 只是外面的容器，
// 要順著 shadowRoot.activeElement 一層一層往裡找。層數設上限：出怪的元素（自己指自己）不能讓這裡繞不出來。
// 封閉式的 shadowRoot 從外面讀是 null，找到容器為止；讀取丟錯也停在目前找到的這一層
const SHADOW_DEPTH_MAX = 32;
function deepActiveElement(doc) {
  let el = doc.activeElement;
  for (let depth = 0; el && depth < SHADOW_DEPTH_MAX; depth++) {
    let inner = null;
    try { inner = el.shadowRoot?.activeElement ?? null; } catch { return el; }
    if (!inner || inner === el) return el;
    el = inner;
  }
  return el;
}

// 這一下 Esc 是不是按在可以打字的元素上：往下找到的焦點元素、事件路徑的第一個元素，任何一個是就算。
// 路徑要在捕獲階段讀：事件跑完之後（冒泡回到視窗時）瀏覽器可能已經讀不到
function typingTarget(doc, e) {
  if (isEditable(deepActiveElement(doc))) return true;
  try { return isEditable(typeof e.composedPath === 'function' ? e.composedPath()[0] : null); } catch { return false; }
}

// sceneHost：主程式交給場景的容器元素。沒傳就當作沒有容器，焦點不在畫布上的 Esc 一律由主程式處理
export function createInputService({ log, onSystemMenu, escMode = 'rfc0004', touch, minimap, sceneHost }) {
  let owner = 'boot';            // 'boot' | 'scene' | 'menu' | 'travel'
  const touchInput = touch ?? createTouchService({ log, onSystemMenu, minimap, isSceneActive: () => owner === 'scene' });
  let mode = escMode;
  let lastMenuAt = -Infinity;
  const resets = new Set();      // 目前掛著的場景輸入清理函式（清掉按住的狀態；視窗失焦、分頁隱藏、放開鎖定都會叫）
  // 嵌入的舊頁：主程式接手操作權時，把焦點從頁框拿走。和上面分開：焦點剛交給頁框時外層視窗會失焦，
  // 那一下只該清按住的狀態，不能把剛交出去的焦點又收回來
  const frameBlurs = new Set();
  // document → { locked: 是否鎖鼠中, shell: 主程式主動解鎖時先登記，失鎖就不誤開選單 }。
  // 登記要記在那一份文件上：嵌入的舊頁被卸載時，它的解鎖事件永遠不會來，
  // 登記跟著那份文件一起丟掉，不會留到下一個場景
  const lockWatch = new Map();
  const bound = new Map();       // 目前掛著的原生樓層模組（bindCanvas）：記號 → 它的畫布
  // 嵌入的舊頁想知道「操作權現在在不在場景」：只在場景和不是場景之間切換時通知，不用輪詢
  const activeSubs = new Set();

  // Esc 和鎖鼠事件的先後紀錄：各瀏覽器送出的事件和順序不同，留下來才比對得出來。只讀不影響行為
  const escEvents = [];
  const note = (event, detail, source) => {
    escEvents.push({ t: Math.round(performance.now() * 10) / 10, event, detail, source });
    if (escEvents.length > ESC_LOG_MAX) escEvents.shift();
  };

  const clearAll = (reason) => { for (const r of resets) { try { r(reason); } catch (e) { log.warn('[shell] 輸入清理失敗', e); } } };
  const blurFrames = () => { for (const b of frameBlurs) b(); }; // 每個失焦函式自己包了 try

  const openMenuOnce = (why, source) => {
    if (touchInput.layoutEditing) return; // 調整觸控按鍵位置時不開選單
    const t = performance.now();
    if (owner !== 'scene' || t - lastMenuAt < ESC_DEDUP_MS) return;
    lastMenuAt = t;
    clearAll('menu');
    log.info(`[shell] Esc 規則 ${mode}：開系統選單（${why}）`);
    if (onSystemMenu) note('menu-open', why, source); // 先記再開，開選單時的操作權換人才排在後面
    onSystemMenu?.(why);
  };

  // 主程式的系統選單或錯誤畫面上有東西可以操作
  const panelShown = () => !!document.querySelector(`${OPEN_MENU}, ${ERROR_SCREEN} button`);
  // 錯誤畫面上的「返回目前場景」。選單開在上面時 Esc 是關選單，不算
  const errorBackButton = () => (document.querySelector(OPEN_MENU) ? null : document.querySelector(`${ERROR_SCREEN} button[data-back]`));

  // 有沒有哪個掛著的畫布現在握有焦點（共用輸入就是用這個判斷要不要處理按鍵）
  const canvasHasFocus = () => [...bound.values()].some((canvas) => {
    const page = canvas.ownerDocument;
    return !page.hidden && page.hasFocus() && page.activeElement === canvas;
  });

  // 焦點在場景容器裡、但不是畫布（樓層自己的輸入框、按鈕、面板）
  const focusInSceneHost = (doc) => !!sceneHost && !!doc.activeElement && sceneHost.contains(doc.activeElement) && !canvasHasFocus();

  // 在某個 document（主頁或同源子頁）上套 Esc 規則；回傳解除函式
  function watchDocument(doc, win, { isUi = () => false, source = 'frame' } = {}) {
    const ac = new AbortController();
    const opt = { signal: ac.signal, capture: true };
    const watch = { locked: !!doc.pointerLockElement, shell: false };
    lockWatch.set(doc, watch);
    // 捕獲階段決定「先讓樓層的元素收，冒泡回來再看」的那一下按鍵，連同按下去時焦點是不是在可編輯的元素上
    let deferred = null;
    doc.addEventListener('pointerlockchange', () => {
      const wasLocked = watch.locked;
      const nowLocked = !!doc.pointerLockElement;
      watch.locked = nowLocked;
      if (!wasLocked && nowLocked) note('lock', '', source);
      if (!wasLocked || nowLocked) return;
      note('unlock', watch.shell ? 'shell' : 'player', source);
      if (watch.shell) { watch.shell = false; return; }
      clearAll('pointer-unlock');
      const foreground = document.visibilityState === 'visible' && document.hasFocus();
      if (mode === 'menu-once' && foreground) openMenuOnce('unlock', source);
    }, opt);
    // 視窗和文件兩個層級的捕獲階段都接：能早一個層級就早一個層級。
    // 同一個事件從視窗過來的已經處理過，文件那一層不再處理第二次（否則 Esc 的紀錄、deferred 都會重複）
    const handled = new WeakSet();
    const onCapture = (type, handler, options) => {
      const guarded = (e) => {
        if (e !== null && typeof e === 'object') {
          if (handled.has(e)) return;
          handled.add(e);
        }
        handler(e);
      };
      win.addEventListener(type, guarded, options);
      doc.addEventListener(type, (e) => guarded(e), options);
    };
    onCapture('keydown', (e) => {
      // 要在所有分支之前記，被攔掉的也留得下來
      if (e.code === 'Escape') {
        note('esc', `${watch.locked || doc.pointerLockElement ? 'locked' : 'unlocked'}${e.repeat ? ' repeat' : ''}`, source);
      }
      // 錯誤畫面出現時操作權可能在場景，也可能還停在選單，所以先於下面的分支處理
      if (e.code === 'Escape' && !e.repeat) {
        const back = errorBackButton();
        if (back) { e.preventDefault(); e.stopImmediatePropagation(); back.click(); return; }
      }
      if (owner === 'menu' || owner === 'travel' || owner === 'boot') {
        // 面板持有焦點：輸入不送到場景；主程式自己的介面（選單、登入）照常收鍵
        if (e.code === 'Escape' && owner === 'menu') {
          // 按住不放時自動重複的按鍵不算：不然第一下回上一頁，下一下就把選單關掉
          if (!e.repeat) onSystemMenu?.('back');
          e.preventDefault(); e.stopImmediatePropagation(); return;
        }
        if (isUi(e.target)) return;
        e.stopImmediatePropagation();
        // Tab 只移動焦點：面板開著時保留瀏覽器的預設行為，焦點才進得去；仍然不傳給場景
        if (e.code === 'Tab' && panelShown()) return;
        e.preventDefault();
        return;
      }
      if (e.code !== 'Escape' || e.repeat) return;
      if (watch.locked || doc.pointerLockElement) return; // 失鎖事件會處理，同一次只處理一次
      if (source === 'top' && bound.size) {
        // 主頁上掛著原生樓層模組。這幾種情況主程式都不插手、不攔：
        if (touchInput.layoutEditing) return; // 調整觸控按鍵位置時 Esc 是給編輯畫面的
        if (e.isComposing || e.keyCode === 229) return; // 輸入法組字中，Esc 是取消組字
        if (e.ctrlKey || e.altKey || e.metaKey) return; // 系統組合鍵
        // 共用輸入只在畫布有焦點、而且這一下沒被別人擋下時才處理（看的是 activeElement，不是按鍵的目標）
        if (!e.defaultPrevented && canvasHasFocus()) return;
        // 焦點在場景容器裡的其他元素：讓它和樓層先收到，冒泡回來再決定（見下面的冒泡監聽）
        if (focusInSceneHost(doc)) { deferred = { event: e, editable: typingTarget(doc, e) }; return; }
        // 焦點在容器外：共用輸入不會處理這一下，主程式直接攔下來開選單。
        // 這幾條路不會同一下一起走，所以選單最多開一次
        e.stopImmediatePropagation(); e.preventDefault();
        openMenuOnce('esc', source);
        return;
      }
      // 調整觸控按鍵位置時 Esc 是給編輯畫面的，不攔
      if (mode === 'menu-once' && !touchInput.layoutEditing) { e.stopImmediatePropagation(); e.preventDefault(); openMenuOnce('esc', source); }
    }, opt);
    // 冒泡階段：樓層的元素和樓層自己先處理過了。這一下沒被 preventDefault、焦點本來也不在可編輯的元素上，
    // 才由主程式開系統選單（元素若 stopPropagation，這裡根本收不到，也就不開）
    win.addEventListener('keydown', (e) => {
      const pending = deferred;
      deferred = null;
      if (!pending || pending.event !== e) return;
      if (e.defaultPrevented || pending.editable) return;
      // 先把這一下按鍵吃掉再開選單：選單是在這一下 keydown 處理途中才開的，不吃掉的話，
      // 瀏覽器接著對這個剛開的對話框執行 Esc 的預設動作（關閉），選單開了不到幾毫秒又被關掉
      e.preventDefault();
      e.stopImmediatePropagation();
      openMenuOnce('esc', source);
    }, { signal: ac.signal });
    for (const type of ['keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel', 'touchstart']) {
      onCapture(type, (e) => {
        if (owner !== 'scene' && !isUi(e.target)) { e.stopImmediatePropagation(); if (type !== 'touchstart' && type !== 'wheel') e.preventDefault(); }
      }, { ...opt, passive: false });
    }
    win.addEventListener('blur', () => clearAll('blur'), opt);
    return () => { ac.abort(); lockWatch.delete(doc); }; // 登記跟著這份文件一起丟掉
  }

  // 主頁：主程式介面與登入畫面本身不攔
  const topRelease = watchDocument(document, window, {
    source: 'top',
    isUi: (t) => t instanceof Element && !!t.closest('#shell-ui, .sao-ls-overlay'),
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll('hidden'); });

  return {
    get owner() { return owner; },
    get escMode() { return mode; },
    setEscMode(m) { if (m === 'rfc0004' || m === 'menu-once') mode = m; },
    escLog: () => escEvents.map((row) => ({ ...row })),
    clearEscLog() { escEvents.length = 0; },
    // 「顯示小地圖」設定改變時呼叫
    setTouchMinimap(on) { touchInput.setMinimap?.(on); },
    // 這個場景現在有沒有掛著觸控介面（草案）。選單開著、換層時介面暫時藏起來，present 還是 true；
    // 觸控服務沒有這一項時一直是 false
    touchHud: {
      get present() { return touchInput.touchHud?.present === true; },
      onChange: (fn) => touchInput.touchHud?.onChange?.(fn) ?? (() => {}),
    },
    // 調整觸控按鍵位置（給系統選單用）。桌面和嵌入的舊頁沒有觸控介面，available 是 false
    touchLayout: {
      get available() { return !!touchInput.layoutEditable; },
      get editing() { return !!touchInput.layoutEditing; },
      edit: () => touchInput.editLayout?.() === true,
    },
    // 焦點轉移時立即清空按住的狀態（換層、選單、登入）
    setOwner(next, reason = next) {
      if (owner === next) return;
      note('owner', next, 'top');
      if (next !== 'scene') {
        clearAll(reason);
        blurFrames();
        touchInput.setActive(false);
        for (const [doc, watch] of lockWatch) {
          if (doc.pointerLockElement) { watch.shell = true; try { doc.exitPointerLock(); } catch {} }
        }
      } else {
        // 保險：瀏覽器的解鎖事件沒送到的登記不能留到場景手上
        for (const watch of lockWatch.values()) watch.shell = false;
      }
      const wasActive = owner === 'scene';
      owner = next;
      if (next === 'scene') touchInput.setActive(true);
      if (wasActive !== (next === 'scene')) {
        for (const sub of [...activeSubs]) {
          try { sub(next === 'scene'); } catch (e) { log.warn('[shell] 輸入操作權的訂閱者出錯', e); }
        }
      }
    },
    // 同源子頁（可嵌入的舊頁）
    // onActiveChange(active)：操作權在場景和不是場景之間切換時呼叫，解除之後不再呼叫
    attachDocument(win, { frame, onActiveChange } = {}) {
      const release = watchDocument(win.document, win);
      // 子頁不知道主程式的選單狀態；主程式接手操作權（選單、換層、登入）時讓 iframe 失焦，關閉後交回。
      // 只有接手那一刻才失焦：視窗失焦、分頁隱藏、玩家放開鎖定都不會
      const blurFrame = () => { try { frame?.blur(); } catch {} };
      frameBlurs.add(blurFrame);
      const sub = typeof onActiveChange === 'function' ? (active) => onActiveChange(active) : null;
      if (sub) activeSubs.add(sub);
      return () => { frameBlurs.delete(blurFrame); if (sub) activeSubs.delete(sub); release(); };
    },
    // 原生樓層模組：用共用桌面輸入模組派送 RFC-0004 動作識別碼
    bindCanvas(canvas, { dispatch, reset, present = () => {}, floor, getInteractTarget } = {}) {
      const prefs = createSettings(); // 試驗先用訪客設定，不讀寫儲存
      // 調整觸控按鍵位置時，鍵盤和滑鼠不能同時操作場景
      const acting = () => owner === 'scene' && !touchInput.layoutEditing;
      const page = canvas.ownerDocument;
      // 給樓層的動作複製一份再加欄位，不改共用輸入送來的原物件。
      // 桌面上滑鼠沒鎖時滑過畫布也會送 camera.look，樓層靠這兩個欄位和觸控分開
      const fromDesktop = (e) => ({ ...e, source: 'desktop', pointerLocked: page.pointerLockElement === canvas });
      // 沒鎖滑鼠時的 Esc 是 ui.back：先給樓層，樓層沒接手就開系統選單，對共用輸入回 accepted
      const send = (e) => {
        if (e.id !== 'ui.back') return dispatch(fromDesktop(e));
        const result = dispatch(fromDesktop(e));
        if (result === 'accepted') return result;
        openMenuOnce('esc', 'top');
        return 'accepted';
      };
      const desk = mountDesktop({
        canvas, floor,
        snapshot: prefs.snapshot(),
        active: acting,
        adapter: { dispatch: (e) => (acting() ? send(e) : 'rejected'), reset: (why) => reset?.(why) },
        getInteractTarget,
        present,
        onError: (err) => log.error('[shell] 桌面輸入錯誤', err),
      });
      const r = (why) => desk.reset(why);
      resets.add(r);
      const token = {};
      bound.set(token, canvas);
      const detachTouch = touchInput.attach({ dispatch, reset, getInteractTarget });
      return Object.assign(() => { resets.delete(r); bound.delete(token); desk.dispose(); detachTouch(); }, {
        tick: (...a) => { desk.tick(...a); detachTouch.tick(); },
      });
    },
    dispose() { topRelease(); resets.clear(); frameBlurs.clear(); bound.clear(); touchInput.dispose(); },
  };
}
