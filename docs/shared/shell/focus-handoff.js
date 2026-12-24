// 焦點交接的兩段邏輯，抽出來才能在 Node 裡用假的文件測試。
//
// 一、登入畫面消失前後（createLoginHandoff）
// 共用登入模組在畫面出現時就排了一個晚一點才把焦點放進名稱欄的動作，而且登入按了「略過」之後
// 畫面還要留一小段時間才移除。玩家很快略過時，主程式等到登入完成就掛上場景、場景拿到焦點，
// 接著那個晚到的聚焦把焦點搶進登入畫面，畫面移除後焦點又掉到 BODY，場景收不到鍵盤。
// 登入模組是別人的，這裡不改它，只在主程式這邊「登入完成之後到登入畫面移除為止」看守：
//   - 焦點進了登入畫面、而且操作權在場景 → 把焦點交回場景；
//   - 登入畫面被移除的那一刻，操作權在場景、焦點又不在場景容器裡 → 交回場景。
// 選單開著、錯誤畫面蓋著、正在換層時不搶。看守有上限時間，超過就自己拆掉。
//
// 怎麼認出登入畫面：登入開始前先觀察 document.body 新增的子元素，登入期間加進來的就當作
// 登入畫面；登入模組現在用的類別名稱 `sao-ls-overlay` 只當輔助（觀察器漏掉時還認得）。
//
// 登入失敗時（cancel({ inert: true })）：登入模組可能在丟錯前就把遮罩加進頁面，丟錯後它不會再收掉，
// 這一次登入加進來而且還在頁面上的元素會繼續擋住操作。這裡把它們設成 inert（不能點、不能 Tab 進去），
// 只動交接自己記下的元素：不用類別名稱去找、不刪節點、不改類別和樣式。
//
// 二、關系統選單（closeSystemMenu）：場景的 focus() 丟錯時不能吃掉後面的步驟。

const LOGIN_CLASS = '.sao-ls-overlay';
const DEFAULT_LIMIT_MS = 5000;

export function createLoginHandoff({
  doc = globalThis.document,
  Observer = globalThis.MutationObserver,
  getOwner,
  isBlocked = () => false,
  sceneHasFocus,
  focusScene,
  warn = () => {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  limitMs = DEFAULT_LIMIT_MS,
} = {}) {
  const tracked = new Set();   // 登入期間加進頁面的元素
  let observer = null;
  let phase = 'idle';          // 'idle' | 'tracking' | 'guarding' | 'done'
  let timer = null;

  const isElement = (n) => n?.nodeType === 1;
  const collect = (records) => {
    for (const r of records ?? []) for (const n of r.addedNodes ?? []) if (isElement(n)) tracked.add(n);
  };
  // 這個元素是不是登入畫面的一部分
  const isLogin = (el) => {
    if (!el) return false;
    for (const t of tracked) if (t === el || t.contains?.(el)) return true;
    return !!el.closest?.(LOGIN_CLASS);
  };
  const loginShown = () => [...tracked].some((t) => t.isConnected);

  const give = () => {
    try { focusScene?.(); } catch (err) { warn('[shell] 登入畫面消失時，場景的 focus() 出錯', err); }
  };
  const mayGive = () => getOwner() === 'scene' && !isBlocked();

  function stop() {
    if (phase === 'done') return;
    phase = 'done';
    doc.removeEventListener('focusin', onFocusIn, true);
    observer?.disconnect();
    observer = null;
    if (timer !== null) clearTimer(timer);
    timer = null;
    tracked.clear();
  }

  function onFocusIn(e) {
    if (phase !== 'guarding' || !mayGive()) return;
    if (isLogin(e.target)) give();
  }

  function onMutation(records) {
    if (phase === 'tracking') { collect(records); return; }
    if (phase !== 'guarding') return;
    if (loginShown()) return;
    // 登入畫面剛被移除：再檢查一次焦點
    if (mayGive() && !sceneHasFocus()) give();
    stop();
  }

  return {
    /** 登入開始之前呼叫：開始記下之後加進頁面的元素 */
    begin() {
      if (phase !== 'idle' || typeof Observer !== 'function') return;
      phase = 'tracking';
      observer = new Observer(onMutation);
      observer.observe(doc.body, { childList: true });
    },

    /** 登入完成（Promise 有結果）之後呼叫：登入畫面還在頁面上才啟動看守 */
    handoff() {
      if (phase !== 'tracking') { stop(); return; }
      collect(observer.takeRecords()); // 觀察器的回呼是微任務，可能還沒送到
      for (const el of doc.querySelectorAll?.(LOGIN_CLASS) ?? []) tracked.add(el);
      if (!loginShown()) { stop(); return; }
      phase = 'guarding';
      doc.addEventListener('focusin', onFocusIn, true);
      timer = setTimer(stop, limitMs); // 保險：不能一直留著
    },

    /**
     * 登入失敗或不需要時：全部收掉。
     * inert: true（登入失敗）：先把觀察器還沒送達的紀錄拿出來（登入函式同步丟錯時回呼還沒跑），
     * 再把這一次登入加進頁面、現在還在頁面上的元素設成 inert。瀏覽器不支援 inert 時設了沒效果，不丟錯。
     */
    cancel({ inert = false } = {}) {
      if (inert && phase === 'tracking') {
        try { collect(observer?.takeRecords()); } catch { /* 拿不到紀錄就用已經記下的 */ }
        for (const el of tracked) {
          if (!el.isConnected) continue;
          try { el.inert = true; } catch { /* 不支援就算了：錯誤畫面在它上面 */ }
        }
      }
      stop();
    },
  };
}

/**
 * 關系統選單：收選單、把操作權交回場景、把焦點還給場景、顯示提示。
 * 場景的 focus() 丟錯只記警告，後面的步驟照做。選單沒開時什麼都不做，回傳 false。
 */
export function closeSystemMenu({ ui, input, focusScene, warn = () => {} }) {
  if (!ui.menuOpen) return false;
  ui.closeMenu();
  input.setOwner('scene', 'menu-close');
  try { focusScene?.(); } catch (err) { warn('[shell] 關選單時，場景的 focus() 出錯', err); }
  ui.toast('點一下畫面就能繼續操作');
  return true;
}
