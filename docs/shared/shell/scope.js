// 每次掛載專用的清理範圍。
// defer(fn) 登記清理函式；close() 依登記的相反順序執行、等非同步清理完成，重複呼叫只清一次。
// 已經關閉後才登記的清理會立刻執行，避免晚到的回呼留下資源。
// 單項清理出錯時記下錯誤，仍然繼續回收其他項目。

export function createScope(label = 'scope', log = console) {
  const items = [];
  let closed = false;
  let closing = null;
  const errors = [];

  const run = async (fn) => {
    try { await fn(); } catch (err) { errors.push(err); log.warn?.(`[shell] ${label} 清理失敗`, err); }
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
      if (closing) return closing;
      closed = true;
      closing = (async () => {
        while (items.length) await run(items.pop());
        return errors.slice();
      })();
      return closing;
    },
  };
}
