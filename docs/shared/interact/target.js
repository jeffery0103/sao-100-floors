// 互動目標選取（Issue #416「目標選取與提示」）。不含畫面，不碰 DOM，Node 與瀏覽器都能用。
// 提示文字與真正執行的動作都問同一個「目前目標」，所以提示哪個就啟動哪個。
// 鍵盤 F 與觸控互動鍵都經 aincrad-hud 的 action-bridge 送 `world.interact`，由這裡的 dispatch 判斷。

/**
 * 候選物件（每幀由樓層提供）：
 *   id         穩定 ID（字串）
 *   distance   與玩家的距離（公尺），由樓層自己量
 *   range      可互動距離（公尺），預設 options.range
 *   available  true／false，或回傳布林的函式；false 時不列入
 *   prompt     提示文字，例如 '開門'、'打開寶箱'
 *   use(info)  執行互動；樓層保留動畫與機關邏輯。一次 update 之間最多執行一次。
 *
 * @param {object} [options]
 * @param {number} [options.margin]  遲滯：另一個物件要比目前目標近這麼多公尺才切換，預設 0.5
 * @param {number} [options.range]   預設互動距離，預設 2
 * @param {() => boolean} [options.blocked] 對話、選單、文字輸入開啟時回傳 true，此時沒有目標也不互動
 */
export function createInteractTargets({ margin = 0.5, range = 2, blocked = () => false } = {}) {
  let current = null, spent = false;
  const listeners = new Set();
  const ready = c => c && typeof c.id === 'string' && Number.isFinite(c.distance) && c.distance >= 0
    && c.distance <= (c.range ?? range) && (typeof c.available === 'function' ? c.available() : c.available !== false);

  function choose(candidates) {
    if (blocked()) return null;
    const list = candidates.filter(ready);
    if (!list.length) return null;
    let best = list[0];
    for (const c of list) if (c.distance < best.distance || (c.distance === best.distance && c.id < best.id)) best = c;
    const held = current && list.find(c => c.id === current.id);
    // 目前目標仍可用時，另一個要明顯更近才換，站在中間時提示不會來回跳。
    return held && best.distance > held.distance - margin ? held : best;
  }
  // 另存上次通知的 id 與提示值：樓層可能重用同一物件並原地改 prompt，不能靠 current 比對舊值。
  let notified = null;
  function set(next) {
    current = next;
    const after = view();
    if (notified?.id !== after?.id || notified?.prompt !== after?.prompt) {
      notified = after;
      for (const fn of listeners) fn(view());
    }
  }
  const view = () => current ? { id: current.id, prompt: current.prompt ?? '' } : null;

  return {
    /** 每幀呼叫一次，回傳 {id, prompt} 或 null，給提示文字與觸控互動鍵使用。 */
    update(candidates = []) {
      spent = false;
      set(choose(candidates));
      return view();
    },
    /** 目前目標（未經 update 前為 null）。 */
    get current() { return view(); },
    /** 給 bindKeyboard 的 getInteractTarget：F 鍵帶上的目標與提示相同。 */
    getInteractTarget() { return current?.id; },
    /**
     * 接到 action-bridge 的 adapter.dispatch：只處理 `world.interact`，其他回傳 'unsupported'。
     * 目標必須是目前提示的那一個、仍可用、沒被擋住、這一輪還沒用過，否則 'rejected'。
     */
    dispatch(e) {
      if (e?.id !== 'world.interact') return 'unsupported';
      if (blocked() || spent || !current) return 'rejected';
      // target 必須明確等於目前目標；省略、undefined、null 一律拒絕。
      if (typeof e.target !== 'string' || e.target !== current.id) return 'rejected';
      if (!ready(current)) return 'rejected';
      spent = true;
      current.use?.({ id: current.id, time: e.time });
      return 'accepted';
    },
    /** 目前目標換了（包含變成沒有）或同一目標的提示文字改變時通知：fn({id, prompt} | null)。回傳取消函式。 */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** 離場或開啟對話時清掉目標。 */
    clear() { set(null); },
  };
}
