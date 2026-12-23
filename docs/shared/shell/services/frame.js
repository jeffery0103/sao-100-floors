// 主程式唯一的畫面更新迴圈。樓層用 onFrame 登記，回傳解除函式交給 scope。
// 沒有任何訂閱時停掉 rAF，所以換層的空檔不會空轉。

export function createFrameService({ log }) {
  const subs = new Set();
  let raf = 0;
  let last = 0;
  let ticking = false; // 正在叫訂閱者；下一幀由這一輪結束時排，中途不另外排

  const tick = (t) => {
    raf = 0;
    const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
    last = t;
    ticking = true;
    for (const fn of [...subs]) {
      if (!subs.has(fn)) continue; // 這一幀裡剛被解除的不再叫
      try { fn(dt, t); } catch (err) { subs.delete(fn); log.error('[shell] 幀更新出錯，已移除這個訂閱', err); }
    }
    ticking = false;
    if (subs.size) raf = requestAnimationFrame(tick);
  };

  return {
    get size() { return subs.size; },
    onFrame(fn) {
      subs.add(fn);
      if (!raf && !ticking) { last = 0; raf = requestAnimationFrame(tick); }
      return () => { subs.delete(fn); if (!subs.size && raf) { cancelAnimationFrame(raf); raf = 0; } };
    },
  };
}
