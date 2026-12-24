// 啟動時的登入這一步，和登入出錯、啟動出錯時的出口。
// 從 shell.js 抽出來是為了能單獨測：這裡不碰頁面，環境（畫面、記錄、前往網址）都由呼叫的人傳進來。

// 登入這一步：交接開始 → 呼叫登入模組 → 成功就交接、記住玩家名稱；出錯就取消交接並通知 onFailure。
// 回傳 { ok: true } 或 { ok: false, error }，不往外丟（呼叫的人看到失敗就結束啟動，不往下掛場景）。
export async function runLoginStep({ handoff, launch, session, store, onFailure }) {
  handoff.begin();
  let r;
  try {
    r = await launch();
  } catch (error) {
    handoff.cancel({ inert: true }); // 登入畫面可能已經加進頁面卻沒機會收掉：讓它不再接收操作
    try { onFailure?.(error); } catch { /* 通知失敗也不能讓啟動停在空白畫面之外再多丟一個錯 */ }
    return { ok: false, error };
  }
  handoff.handoff();
  session.playerId = r.playerId;
  store.remember(r.playerId);
  return { ok: true };
}

// 把錯誤值轉成文字給記錄用。有的值連轉成字串都會丟錯（Object.create(null)、toString 會丟錯的物件、stack 的 getter 丟錯…），
// 記錄這一步不能因此出錯：依序試堆疊／訊息、一般轉字串，都不行就用固定的一句，至少留得下一筆
const UNREADABLE = '（錯誤內容無法顯示）';
const describe = (err) => {
  try { return String(err instanceof Error ? (err.stack ?? err.message) : err); } catch { /* 試下一種 */ }
  try { return String(err); } catch { return UNREADABLE; }
};

// 每個出口的動作：包起來，按下去出錯也不往外丟
const go = (openUrl, url) => () => { try { openUrl?.(url); } catch { /* 前往失敗沒有更好的辦法 */ } };
// 「重試」：有給 reload 就重新載入這一頁（網址帶 # 時，前往同一個網址不會重新載入）；沒給才前往 retryUrl
const retry = (reload, openUrl, url) => (typeof reload === 'function' ? () => { try { reload(); } catch { /* 同上 */ } } : go(openUrl, url));

// 登入出錯畫面的「開原本的單層網址」：原本的單層頁自己也會跑登入，可能又卡在同一個錯。
// 樓層在描述檔的 legacy_skip_login 宣告「我的單層頁帶這些參數就不登入」，宣告了才加；沒宣告（或不是物件）網址原樣回傳。
// 用 URL 組：原網址的其他參數保留、同名參數換成宣告的值、# 後面保留。網址不是完整網址時原樣回傳
export function legacyUrlSkippingLogin(url, params) {
  try {
    // 讀參數物件也在 try 裡：會丟錯的 getter、代理都原樣回傳網址
    if (params === null || typeof params !== 'object' || Array.isArray(params)) return url;
    const pairs = Object.entries(params).filter(([k, v]) => typeof k === 'string' && k && typeof v === 'string' && v);
    if (!pairs.length) return url;
    const next = new URL(url);
    for (const [k, v] of pairs) next.searchParams.set(k, v);
    return next.href;
  } catch { return url; }
}

// 登入模組出錯：記錄、記一筆被拒絕、顯示有出口的錯誤畫面。自己出錯不往外丟
export function showLoginFailure({ ui, log, noteRejected, openUrl, reload, where, retryUrl, legacyUrl, towerUrl, err }) {
  const text = describe(err);
  try { log?.error?.(`[shell] 登入畫面出錯：${text}`); } catch { /* 記錄壞了也要顯示出口 */ }
  try { noteRejected?.(where, 'login-failed', text); } catch { /* 同上 */ }
  try {
    ui?.error('登入畫面出了問題。', [
      ['重試', retry(reload, openUrl, retryUrl)],
      ['開原本的單層網址', go(openUrl, legacyUrl)],
      ['返回百層觀測塔', go(openUrl, towerUrl)],
    ], { top: true }); // 登入遮罩的層級比主程式介面高，錯誤畫面要蓋到它上面
  } catch { /* 畫面壞了也不再往外丟 */ }
}

// 啟動時沒有人處理的錯誤：最後一道兜底。自己出錯不往外丟
export function showStartupFailure({ ui, log, openUrl, reload, retryUrl, towerUrl, err }) {
  const text = describe(err);
  try { log?.error?.(`[shell] 啟動時出錯：${text}`); } catch { /* 記錄壞了也要顯示出口 */ }
  try {
    ui?.error('啟動時出了問題。', [
      ['重試', retry(reload, openUrl, retryUrl)],
      ['返回百層觀測塔', go(openUrl, towerUrl)],
    ], { top: true });
  } catch { /* 畫面壞了也不再往外丟 */ }
}
