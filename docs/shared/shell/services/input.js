// 輸入路由：一個動作只有一個接收者（RFC-0011 §2.5）。
// - 原生樓層模組：主程式用共用桌面輸入模組（desktop-input，RFC-0004）的公開接口 mountDesktop 掛在
//   模組交出的畫布上，動作識別碼照 RFC-0004；系統選單、登入、轉場持有焦點時 active() 回 false。
// - 可嵌入的舊頁：子頁照舊處理自己的按鍵，主程式只在它的視窗上用捕獲階段攔系統鍵與 Esc。
//
// Esc 兩種規則並存，供對照試驗（RFC-0011 開放問題 2）：
//   'rfc0004'   鎖鼠時 Esc 只解除鎖定，主程式不另外開選單（RFC-0004 原規則）
//   'menu-once' 前景、沒有面板、原本鎖鼠時，非主程式要求的失鎖就清理輸入並開一次系統選單

import { mountDesktop } from '../../desktop-input/desktop.mjs';
import { createSettings } from '../../desktop-input/settings.mjs';

const ESC_DEDUP_MS = 400;

export function createInputService({ log, onSystemMenu, escMode = 'rfc0004' }) {
  let owner = 'boot';            // 'boot' | 'scene' | 'menu' | 'travel'
  let mode = escMode;
  let lastMenuAt = -Infinity;
  let shellUnlock = false;       // 主程式主動解鎖時先登記，失鎖就不誤開選單
  const resets = new Set();      // 目前掛著的場景輸入清理函式
  const lockWatch = new Map();   // document → 是否鎖鼠中

  const clearAll = (reason) => { for (const r of resets) { try { r(reason); } catch (e) { log.warn('[shell] 輸入清理失敗', e); } } };

  const openMenuOnce = (why) => {
    const t = performance.now();
    if (owner !== 'scene' || t - lastMenuAt < ESC_DEDUP_MS) return;
    lastMenuAt = t;
    clearAll('menu');
    log.info(`[shell] Esc 規則 ${mode}：開系統選單（${why}）`);
    onSystemMenu?.(why);
  };

  // 在某個 document（主頁或同源子頁）上套 Esc 規則；回傳解除函式
  function watchDocument(doc, win, { isUi = () => false } = {}) {
    const ac = new AbortController();
    const opt = { signal: ac.signal, capture: true };
    lockWatch.set(doc, !!doc.pointerLockElement);
    doc.addEventListener('pointerlockchange', () => {
      const wasLocked = lockWatch.get(doc);
      const nowLocked = !!doc.pointerLockElement;
      lockWatch.set(doc, nowLocked);
      if (!wasLocked || nowLocked) return;
      if (shellUnlock) { shellUnlock = false; return; }
      clearAll('pointer-unlock');
      const foreground = document.visibilityState === 'visible' && document.hasFocus();
      if (mode === 'menu-once' && foreground) openMenuOnce('unlock');
    }, opt);
    win.addEventListener('keydown', (e) => {
      if (owner === 'menu' || owner === 'travel' || owner === 'boot') {
        // 面板持有焦點：輸入不送到場景；主程式自己的介面（選單、登入）照常收鍵
        if (e.code === 'Escape' && owner === 'menu') { onSystemMenu?.('back'); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (isUi(e.target)) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }
      if (e.code !== 'Escape' || e.repeat) return;
      if (lockWatch.get(doc) || doc.pointerLockElement) return; // 失鎖事件會處理，同一次只處理一次
      if (mode === 'menu-once') { e.stopImmediatePropagation(); e.preventDefault(); openMenuOnce('esc'); }
    }, opt);
    for (const type of ['keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel', 'touchstart']) {
      win.addEventListener(type, (e) => {
        if (owner !== 'scene' && !isUi(e.target)) { e.stopImmediatePropagation(); if (type !== 'touchstart' && type !== 'wheel') e.preventDefault(); }
      }, { ...opt, passive: false });
    }
    win.addEventListener('blur', () => clearAll('blur'), opt);
    return () => { ac.abort(); lockWatch.delete(doc); };
  }

  // 主頁：主程式介面與登入畫面本身不攔
  const topRelease = watchDocument(document, window, {
    isUi: (t) => t instanceof Element && !!t.closest('#shell-ui, .sao-ls-overlay'),
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll('hidden'); });

  return {
    get owner() { return owner; },
    get escMode() { return mode; },
    setEscMode(m) { if (m === 'rfc0004' || m === 'menu-once') mode = m; },
    // 焦點轉移時立即清空按住的狀態（換層、選單、登入）
    setOwner(next, reason = next) {
      if (owner === next) return;
      if (next !== 'scene') {
        clearAll(reason);
        for (const doc of lockWatch.keys()) {
          if (doc.pointerLockElement) { shellUnlock = true; try { doc.exitPointerLock(); } catch {} }
        }
      }
      owner = next;
    },
    // 同源子頁（可嵌入的舊頁）
    attachDocument(win, { frame } = {}) {
      const release = watchDocument(win.document, win);
      // 子頁不知道主程式的選單狀態；選單打開時讓 iframe 失焦，關閉後交回
      const reset = () => { try { frame?.blur(); } catch {} };
      resets.add(reset);
      return () => { resets.delete(reset); release(); };
    },
    // 原生樓層模組：用共用桌面輸入模組派送 RFC-0004 動作識別碼
    bindCanvas(canvas, { dispatch, reset, present = () => {}, floor, getInteractTarget } = {}) {
      const prefs = createSettings(); // 試驗先用訪客設定，不讀寫儲存
      const desk = mountDesktop({
        canvas, floor,
        snapshot: prefs.snapshot(),
        active: () => owner === 'scene',
        adapter: { dispatch: (e) => (owner === 'scene' ? dispatch(e) : 'rejected'), reset: (why) => reset?.(why) },
        getInteractTarget,
        present,
        onError: (err) => log.error('[shell] 桌面輸入錯誤', err),
      });
      const r = (why) => desk.reset(why);
      resets.add(r);
      return Object.assign(() => { resets.delete(r); desk.dispose(); }, { tick: (...a) => desk.tick(...a) });
    },
    dispose() { topRelease(); resets.clear(); },
  };
}
