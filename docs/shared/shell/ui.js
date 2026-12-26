// 主程式的最上層介面：啟動畫面、系統選單、錯誤畫面與提示。
// 系統選單用共用選單（aincrad-ui），轉接在 menu.js；其他的雛形自己畫。

import { createShellMenu } from './menu.js';

const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids) el.append(k);
  return el;
};

// menuLib：測試時換掉共用選單；log：訂閱者出錯時記警告，沒給就用 console
// inertTargets：回傳錯誤畫面顯示時要鎖住的元素（場景的容器、觸控介面…）。每次顯示時才呼叫，所以後來新建的也鎖得到
export function createShellUi({ root, menuLib, log = console, inertTargets }) {
  const splash = $('div', { class: 'shell-splash', role: 'status' }, $('div', { class: 'ring' }), $('p', { class: 'msg' }, '主程式啟動中…'));
  const toast = $('div', { class: 'shell-toast', 'aria-live': 'polite' });
  const menuBtn = $('button', { class: 'shell-menu-btn', type: 'button', 'aria-label': '系統選單' }, '☰');
  root.append(splash, toast, menuBtn);
  const shellMenu = createShellMenu({ root, lib: menuLib });

  let toastTimer = 0;
  let handlers = {};

  const showToast = (text, ms = 2200) => {
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  };

  // 選單開關的通知：只在開或關真的變了才通知，進子頁、換分頁不算
  const menuListeners = new Set();
  let notifiedOpen = false;
  const notifyMenu = () => {
    const open = shellMenu.isOpen;
    if (open === notifiedOpen) return;
    notifiedOpen = open;
    for (const fn of [...menuListeners]) {
      if (!menuListeners.has(fn)) continue; // 這一輪裡已經被解除的不再呼叫
      try { fn({ open }); } catch (err) { log.warn?.('[shell] 選單開關的訂閱者出錯', err); }
    }
  };

  // 錯誤畫面蓋著時，後面的東西不能操作也不能取得焦點。離開錯誤畫面的每一個出口都要解鎖，
  // 漏掉的話整個畫面會變成不能操作
  // 錯誤畫面要蓋過登入遮罩時（error 的 top 選項）：主程式介面加一個類別，樣式在 index.html
  const TOP_CLASS = 'shell-ui-top';
  const setTop = (on) => { if (on) root.classList.add(TOP_CLASS); else root.classList.remove(TOP_CLASS); };
  const locked = new Set();
  const lockBackground = () => {
    let targets = [];
    try { targets = inertTargets?.() ?? []; } catch (err) { log.warn?.('[shell] 找不到要鎖住的背景', err); }
    for (const el of [...targets, menuBtn]) {
      if (!el || locked.has(el)) continue;
      el.inert = true;
      locked.add(el);
    }
  };
  const unlockBackground = () => {
    for (const el of locked) el.inert = false;
    locked.clear();
  };

  // 錯誤畫面上的焦點留在按鈕之間：最後一顆按 Tab 回第一顆，第一顆按 Shift+Tab 到最後一顆
  splash.addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' && e.key !== 'Tab') return;
    const buttons = [...splash.querySelectorAll('button')];
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement);
    if (e.shiftKey ? at <= 0 : at === buttons.length - 1) {
      e.preventDefault();
      buttons[e.shiftKey ? buttons.length - 1 : 0].focus();
    }
  });

  menuBtn.addEventListener('click', () => (shellMenu.isOpen ? handlers.onResume?.() : handlers.onMenu?.('button')));

  return {
    setHandlers(h) { handlers = h; shellMenu.setHandlers(h); },
    splash(text) { unlockBackground(); setTop(false); splash.hidden = false; splash.querySelector('.msg').textContent = text; },
    hideSplash() { unlockBackground(); setTop(false); splash.hidden = true; },
    // top: true 時，錯誤畫面蓋到比登入遮罩更上面（登入模組是別人的，遮罩層級比主程式介面高）；其他錯誤畫面維持原本的層級
    // busy: true 是「還在等」的提示（載入太久、寫太久）：轉圈留著；沒給或是假的就是真的錯誤，轉圈藏起來
    error(text, actions = [], { top = false, busy = false } = {}) {
      lockBackground();
      setTop(top);
      splash.hidden = false;
      // 每筆是 [文字, 函式] 或 [文字, 函式, { back: true }]；back 那顆加記號，輸入服務讓 Esc 等於按它
      const buttons = actions.map(([label, fn, { back } = {}]) => $('button', {
        type: 'button', on: { click: fn },
        ...(back ? { 'data-back': '' } : {}),
      }, label));
      splash.querySelector('.msg').replaceChildren($('span', {}, text), ...buttons);
      splash.querySelector('.ring').hidden = !busy; // 前一張如果藏著轉圈，這裡要放出來
      buttons[0]?.focus(); // 只用鍵盤的玩家按 Enter 就能操作
    },
    clearError() { unlockBackground(); setTop(false); splash.querySelector('.ring').hidden = false; },
    openMenu(state) { shellMenu.open(state); notifyMenu(); },
    closeMenu() { shellMenu.close(); notifyMenu(); },
    onMenuChange(fn) {
      if (typeof fn !== 'function') return () => {};
      menuListeners.add(fn);
      return () => { menuListeners.delete(fn); };
    },
    backMenu() { return shellMenu.back(); },
    saveChanged() { shellMenu.saveChanged(); },
    get menuOpen() { return shellMenu.isOpen; },
    toast: showToast,
  };
}
