// 把原本的單層頁面當成「可嵌入的舊頁」掛進主程式（RFC-0011 §3.2 第二種入口）。
// 不改那一層的任何檔案：用同源 iframe 開它原本的網址，只加它已經支援的網址參數
// （例如略過登入）。卸載時移除 iframe，瀏覽器會丟掉子頁的渲染環境、計時器與監聽。
//
// 限制（照實寫在設計文件）：同源子頁仍碰得到同源儲存，這不是安全邊界；
// 子頁自己的畫面更新迴圈和輸入處理照舊，主程式只在外層攔截系統鍵。

const READY_TIMEOUT_MS = 90_000;
const POLL_MS = 150;
const MENU_MESSAGE_SOURCE = 'aincrad-shell';

const realClock = {
  now: () => performance.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

// readyWhen(win)：可選，用子頁現有的畫面狀態判斷「首幀就緒」（例如它自己的載入畫面收起）。
//   沒給就以 iframe 的 load 事件為準。
// failedWhen(win)：可選，子頁自己顯示載入失敗時回傳真值（可以是說明文字），mount 會丟錯。
//   兩個判斷都在 load 事件之後才呼叫，之前的視窗可能還是空白頁。
// progress(win)：可選，讀子頁載入進度的文字，等待中會顯示在過場畫面。
//   三個回呼丟錯都當成「這一次沒有結果」繼續等，同一次掛載各記一筆警告，不重複記。
// readyTimeoutMs：從掛上框架起算。超過仍未就緒就回傳 status 'view-only'：
//   畫面讓玩家看得到，但不算確認就緒。
// clock：給測試換成假時鐘。
//
// url 要是完整網址（http:、https: 或 file: 開頭；file: 是為了用 import.meta.url 產生網址的本機環境）。
// 相對網址會以主程式頁面為基準，傳 './index.html' 就變成把主程式放進自己的頁框，所以直接拒絕。
//
// 從建立頁框到就緒（或確定只供檢視）之前，頁框設成 inert：這段時間主程式還蓋著過場畫面，
// 輸入的擁有者是換層，不能讓舊頁自己搶到焦點、收到玩家的按鍵。確定之後拿掉，之後和一般頁框一樣。
// 沒有 inert 屬性的瀏覽器退而求其次用 tabindex="-1"；另外在就緒輪詢裡檢查焦點有沒有跑進頁框，有就拿回父頁。
//
// 子頁就緒（或確定只供檢視）之後，轉接器訂閱 ui.onMenuChange，把選單開關用 postMessage 轉給子頁：
// { source: 'aincrad-shell', v: 1, type: 'menu', open }。子頁要不要接、接了做什麼由它自己決定。
// 目標來源是主程式頁面自己的來源，不用 '*'：子頁被導到別的網站時，瀏覽器會把訊息丟掉。
// 訊息不帶任何玩家資料。子頁重新載入時，選單如果開著就補送一次 open: true。
//
// 子頁自己重新載入（例如它的「重新開始」是重新整理）或換到同層的另一頁時，
// 每一次 load 都先解除上一份文件的輸入攔截，再對新文件接上。就緒判斷只在第一次載入時做，
// 之後的重新載入不改已經回報的狀態，也不再顯示過場畫面。
//
// 操作權的通知：主程式把操作收回（開選單、錯誤畫面、換層中）或交回場景時，用同一個管道告訴舊頁：
// { source: 'aincrad-shell', v: 1, type: 'input', active }。active 是 false 表示現在不要處理鍵盤和滑鼠、
// 不要自己搶焦點；true 表示操作交回場景。就緒之後主程式第一次把操作交給它時送一次 true，
// 之後每次在「場景」和「不是場景」之間切換才送，同一個狀態不重複；子頁重新載入後補送一次目前的狀態。
// 規則和選單通知相同（目標限定主程式自己的來源、不帶玩家資料、卸載後不送、送失敗只記一次警告）。
//
// 主程式能保證的：不搶焦點的舊頁，在過場、錯誤畫面、選單開著、寫安全點的時候收不到鍵盤和滑鼠。
// 做法：頁框在就緒之前是 inert；子頁的視窗和文件兩個層級都在捕獲階段接上攔截（重新載入後重接）；
// 焦點跑進頁框時（父頁視窗失焦、頁框得到焦點的事件）立刻拿回父頁，就緒之後操作權不在場景時也一樣。
//
// 主程式不能保證的：
//   1. 舊頁自己用程式搶焦點（例如計時器裡一直 focus() 輸入框）：同源的子頁隨時能把鍵盤焦點拿回自己，
//      父頁的 inert、失焦、隱藏和拿回焦點都擋不住它。
//   2. 舊頁的監聽在主程式接上之前就登記在視窗的捕獲階段：它排在主程式前面，主程式沒有辦法排到它前面
//      （從載入前到 load 之後接上攔截之間的按鍵也是這樣）。
// 這種舊頁要自己配合：收到 active: false 就停止處理輸入、不要搶焦點，收到 true 再恢復。
// 逾時之後「只供檢視」的行為不變：玩家可以操作，只是主程式這一次不記錄進度。
export function createLegacyFrameModule({
  url, params = {}, forward = [], title = '', readyWhen = null, failedWhen = null, progress = null,
  readyTimeoutMs = READY_TIMEOUT_MS, clock = realClock,
}) {
  async function waitUntilReady(frame, services, context, isolation, messages) {
    const { signal, scope, log } = context;
    const start = clock.now();
    let loaded = false;
    let settled = false; // 第一次的就緒判斷結束（就緒、逾時、讀不到都算）之後為 true
    let wake = () => {};
    let win = null;
    let release = null;

    // 同一次掛載裡，每個回呼丟錯只記一筆警告
    const warned = new Set();
    const warnOnce = (name, err) => {
      if (warned.has(name)) return;
      warned.add(name);
      log.warn(`[shell] ${title} 的 ${name} 丟出錯誤，這一次當作沒有結果`, err);
    };

    // 解除目前這一份攔截；先清掉再呼叫，所以解除函式不會被呼叫第二次
    const detach = () => {
      const r = release;
      release = null;
      if (typeof r !== 'function') return;
      try { r(); } catch (err) { log.warn(`[shell] ${title} 解除輸入攔截失敗`, err); }
    };
    // 先解除上一份，再對目前的子頁文件接上。同源才接得到子頁的視窗，讀不到回傳 null
    const attach = () => {
      detach();
      win = null;
      let w = null;
      try { w = frame.contentWindow; void w.document; } catch { w = null; }
      if (w) {
        // onActiveChange：操作權在場景和不是場景之間切換時通知舊頁（就緒之後才會真的送）
        release = services.input.attachDocument(w, { frame, onActiveChange: (active) => messages.activeChanged(active) });
        win = w;
      }
      return win;
    };

    const onLoad = () => {
      if (scope.closed) return;
      loaded = true;
      // 已經接過、或就緒判斷已經結束：這是子頁重新載入或換頁，換成新的文件
      if (win || settled) {
        try {
          if (!attach()) log.warn(`[shell] ${title} 重新載入後讀不到子頁文件，輸入攔截沒有接上`);
        } catch (err) {
          log.warn(`[shell] ${title} 重新載入後接上輸入攔截失敗`, err);
        }
        // 就緒之後的重新載入：新的頁面不知道選單現在開不開
        if (settled) messages.reloaded();
      }
      wake();
    };
    const onAbort = () => wake();
    frame.addEventListener('load', onLoad);
    signal.addEventListener('abort', onAbort, { once: true });
    scope.defer(() => { frame.removeEventListener('load', onLoad); signal.removeEventListener('abort', onAbort); });
    scope.defer(detach); // 後登記先清理：框架移除之前先解除攔截

    // 睡一小段；載入完成或被取消時提早醒
    const pause = () => new Promise((resolve, reject) => {
      wake = resolve;
      clock.sleep(POLL_MS).then(resolve, reject);
    });

    try {
      for (;;) {
        signal.throwIfAborted();
        // 隔離期間焦點還是跑進頁框（例如子頁的程式自己聚焦輸入框）：拿回父頁
        if (isolation.active && document.activeElement === frame) {
          try { frame.blur(); } catch {}
        }
        if (loaded) {
          if (!win) {
            attach();
            if (!win) return 'view-only'; // 讀不到子頁，無從確認就緒
          }
          // 判斷函式自己丟錯時當成還沒就緒，下一輪再問；failedWhen 丟錯時這一輪不問 readyWhen
          let failure = null;
          let ready = false;
          let judged = true;
          try { failure = failedWhen?.(win); } catch (err) { warnOnce('failedWhen', err); judged = false; }
          if (judged && !failure) {
            try { ready = readyWhen ? !!readyWhen(win) : true; } catch (err) { warnOnce('readyWhen', err); }
          }
          if (failure) throw new Error(typeof failure === 'string' ? `子頁載入失敗：${failure}` : '子頁載入失敗');
          if (ready) return 'ready';
        }
        if (clock.now() - start > readyTimeoutMs) {
          log.warn(`[shell] ${title} 等就緒逾時，只供檢視`);
          return 'view-only';
        }
        if (win) {
          let text = null;
          try { text = progress?.(win); } catch (err) { warnOnce('progress', err); }
          if (text) services.ui.splash?.(text);
        }
        await pause();
      }
    } finally {
      settled = true;
    }
  }

  return {
    kind: 'legacy-frame',
    async mount(host, services, context) {
      const { signal, scope } = context;
      signal.throwIfAborted();
      const src = resolveFrameUrl(url);
      for (const [k, v] of Object.entries(params)) src.searchParams.set(k, v);
      // 僅轉送白名單內的網址參數給子頁
      const pageParams = new URLSearchParams(location.search);
      for (const k of forward) {
        if (pageParams.has(k)) src.searchParams.set(k, pageParams.get(k));
      }

      const frame = document.createElement('iframe');
      frame.className = 'shell-frame';
      frame.title = title;
      frame.allow = 'fullscreen; autoplay; gamepad';
      const isolation = isolateFrame(frame);
      scope.defer(isolation.lift); // 先登記、後清理：頁框先移除，再還原屬性
      const messages = createShellMessenger({ frame, services, scope, log: context.log, title });
      installFocusGuard({ frame, services, isolation, scope });
      frame.src = src.href;
      scope.defer(() => releaseFrame(frame));
      host.appendChild(frame);

      try {
        const status = await waitUntilReady(frame, services, context, isolation, messages);
        isolation.lift(); // 就緒或只供檢視確定了，之後玩家可以操作
        messages.start(); // 選單在就緒之前打不開（操作權在換層），所以到這時才訂閱、才通知
        return {
          kind: 'legacy-frame', // 主程式用它認得出這是嵌入的舊頁（收不到主程式的設定）
          status,
          focus: () => frame.focus(),
          unmount: () => scope.close(),
        };
      } catch (err) {
        // 掛載失敗或被取消時自己清掉半成品，不依賴呼叫端
        await scope.close();
        throw err;
      }
    },
  };
}

// 只收完整網址：相對網址會以主程式頁面為基準解析，傳 './index.html' 就把主程式放進自己的頁框。
// 資料夾網址（結尾是 /）和 index.html 算同一頁。
function resolveFrameUrl(url) {
  if (typeof url !== 'string' || !/^(https?|file):\/\//i.test(url)) {
    throw new TypeError(
      `url 要是完整網址（http:、https: 或 file: 開頭），收到 ${JSON.stringify(url)}；`
      + "請用 new URL('…', import.meta.url).href 產生，相對網址會以主程式頁面為基準",
    );
  }
  const src = new URL(url);
  const page = new URL(location.href);
  const normalize = (path) => path.replace(/(^|\/)index\.html?$/i, '$1');
  if (src.origin === page.origin && normalize(src.pathname) === normalize(page.pathname)) {
    throw new Error(`url 指到主程式頁面自己（${src.pathname}），不能把主程式放進自己的頁框`);
  }
  return src;
}

// 主程式對子頁的通知：選單開關（type: 'menu'）和操作權（type: 'input'）。
// start() 只會開始一次；卸載時（scope 關閉）取消訂閱，之後不再送。
// 送出失敗（頁框不在了）、來源是 null 都只記警告，每一種通知各記一次，不影響選單和操作權。
function createShellMessenger({ frame, services, scope, log, title }) {
  const warned = new Set();
  const warnOnce = (key, message, err) => {
    if (warned.has(key)) return;
    warned.add(key);
    log.warn(`[shell] ${title} ${message}`, err);
  };
  let started = false;
  let closed = false;
  let lastActive = null; // 上一次通知舊頁的操作權狀態；還沒通知過是 null

  const pageOrigin = () => {
    try { return typeof location.origin === 'string' ? location.origin : new URL(location.href).origin; } catch { return null; }
  };
  const post = (kind, label, payload) => {
    if (closed || scope.closed) return;
    const origin = pageOrigin();
    // 用 file: 開的主程式來源是 'null'，沒有安全的目標來源可以指定，寧可不送
    if (!origin || origin === 'null') {
      warnOnce(`${kind}-origin`, `主程式頁面的來源是 null，${label}的通知不送給子頁`);
      return;
    }
    try {
      frame.contentWindow.postMessage({ source: MENU_MESSAGE_SOURCE, v: 1, ...payload }, origin);
    } catch (err) {
      warnOnce(`${kind}-post`, `送${label}的通知給子頁失敗`, err);
    }
  };
  const sendMenu = (open) => post('menu', '選單開關', { type: 'menu', open: open === true });
  const sendActive = (active) => { lastActive = active; post('input', '操作權', { type: 'input', active }); };
  // 輸入服務有沒有告訴我們操作權在哪（舊的或簡化的輸入服務沒有）：true 在場景、false 不在、null 不知道
  const currentActive = () => {
    const owner = services.input?.owner;
    return typeof owner === 'string' ? owner === 'scene' : null;
  };

  return {
    start() {
      if (started || scope.closed) return;
      started = true;
      scope.defer(() => { closed = true; });
      const subscribe = services.ui?.onMenuChange;
      if (typeof subscribe === 'function') { // 舊的呼叫端沒有這個通知就不訂閱
        let off = null;
        try {
          off = subscribe.call(services.ui, (e) => sendMenu(e?.open));
        } catch (err) {
          warnOnce('subscribe', '訂閱選單開關失敗', err);
        }
        if (off !== null) {
          scope.defer(() => {
            try { if (typeof off === 'function') off(); } catch (err) { log.warn(`[shell] ${title} 取消訂閱選單開關失敗`, err); }
          });
        }
      }
      // 就緒的這一刻操作權已經在場景：不等下一次切換，馬上告訴舊頁
      if (currentActive() === true) sendActive(true);
    },
    // 輸入服務通知操作權切換（就緒之前不送；同一個狀態不重複）
    activeChanged(active) {
      if (!started || closed || scope.closed || active === lastActive) return;
      sendActive(active === true);
    },
    // 子頁重新載入之後：選單開著就補送一次；操作權補送一次目前的狀態
    reloaded() {
      if (!started || closed) return;
      if (services.ui?.menuOpen === true) sendMenu(true);
      const active = currentActive();
      if (active !== null) sendActive(active);
    },
  };
}

// 焦點跑進頁框時拿回父頁：就緒之前（頁框 inert）和就緒之後操作權不在場景時都做。
// 事件驅動：焦點移進頁框時父頁視窗會失焦、頁框會得到焦點。擋不住會一直自己搶焦點的舊頁，
// 對偶爾聚焦一次的舊頁有用。輸入服務沒有操作權資訊時，就緒之後當作場景手上，不去動焦點。
function installFocusGuard({ frame, services, isolation, scope }) {
  const guard = () => {
    if (scope.closed) return;
    const owner = services.input?.owner;
    const away = isolation.active || (typeof owner === 'string' && owner !== 'scene');
    if (!away || document.activeElement !== frame) return;
    try { frame.blur(); } catch {}
  };
  const pageWindow = globalThis.window;
  pageWindow?.addEventListener?.('blur', guard);
  frame.addEventListener('focus', guard);
  scope.defer(() => {
    pageWindow?.removeEventListener?.('blur', guard);
    frame.removeEventListener('focus', guard);
  });
}

// 讓頁框不接受焦點和輸入：優先用 inert，沒有這個屬性的環境改用 tabindex="-1"。
// lift() 還原成原本的狀態（原本沒有 tabindex 就移除），可以重複呼叫。
function isolateFrame(frame) {
  let active = true;
  let restore;
  if ('inert' in frame) {
    const before = frame.inert;
    frame.inert = true;
    restore = () => { frame.inert = before; };
  } else if (typeof frame.setAttribute === 'function') {
    const had = frame.hasAttribute('tabindex');
    const before = frame.getAttribute('tabindex');
    frame.setAttribute('tabindex', '-1');
    restore = () => { if (had) frame.setAttribute('tabindex', before); else frame.removeAttribute('tabindex'); };
  } else {
    restore = () => {}; // 連屬性都不能設的簡化框架（只有測試會遇到）：沒有東西可隔離
  }
  return {
    get active() { return active; },
    lift() {
      if (!active) return;
      active = false;
      try { restore(); } catch {}
    },
  };
}

// 退出鎖鼠、暫停子頁裡的媒體元素、清掉網址、移除框架。一步失敗不影響下一步。
// 只暫停得到掛在子頁文件上的 audio、video 元素；沒掛上文件的 Audio 物件和
// 子頁用程式產生的聲音不在這裡處理，移除框架後是否停掉要實際聽過才知道。
function releaseFrame(frame) {
  let doc = null;
  try { doc = frame.contentDocument; } catch {}
  try { doc?.exitPointerLock?.(); } catch {}
  let media = [];
  try { media = [...(doc?.querySelectorAll('audio, video') ?? [])]; } catch {}
  for (const el of media) {
    try { el.pause(); } catch {}
  }
  try { frame.src = 'about:blank'; } catch {}
  try { frame.remove(); } catch {}
}
