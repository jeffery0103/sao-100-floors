// 每次掛載專用的清理範圍。
// defer(fn) 登記清理函式；close() 依登記的相反順序執行、等非同步清理完成，重複呼叫只清一次。
// 已經關閉後才登記的清理會立刻執行，避免晚到的回呼留下資源。
// 單項清理出錯時記下錯誤，仍然繼續回收其他項目。
// 清理函式在自己第一個 await 之前呼叫 close()（含直接回傳它）時，拿到已完成的結果，內容是當下的錯誤。
// 清理函式先 await 別的事、之後才 await close() 會卡死，認不出來，不要這樣寫。

export function createScope(label = 'scope', log = console) {
  const items = [];
  let closed = false;
  let closing = null;
  const errors = [];
  let running = false; // 正在同步執行清理函式；這段時間裡的呼叫一定是它（或它呼叫到的程式）發出的

  const run = async (fn) => {
    try {
      const outer = running; // 清理函式裡又 defer 時會巢狀執行，結束後要還原
      let result;
      running = true;
      try { result = fn(); } finally { running = outer; }
      await result;
    } catch (err) { errors.push(err); log.warn?.(`[shell] ${label} 清理失敗`, err); }
  };

  return {
    label,
    get closed() { return closed; },
    get errors() { return errors.slice(); },
    defer(fn) {
      if (typeof fn !== 'function') return () => {};
      if (closed) { run(fn); return () => {}; }
      items.push(fn);
      return () => { const i = items.indexOf(fn); if (i >= 0) items.splice(i, 1); };
    },
    // 在這個範圍內加事件監聽，關閉時自動移除
    listen(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      return this.defer(() => target.removeEventListener(type, handler, options));
    },
    close() {
      // 整輪要等正在跑的清理做完才算完成，讓它去等同一個結果會卡死
      if (running) return Promise.resolve(errors.slice());
      if (closing) return closing;
      closed = true;
      let done;
      // 先記下 closing 再開始清：清理函式裡呼叫 close() 時，才不會另起一輪
      closing = new Promise((resolve) => { done = resolve; });
      (async () => {
        while (items.length) await run(items.pop());
        done(errors.slice());
      })();
      return closing;
    },
  };
}
