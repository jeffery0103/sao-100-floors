// 戰鬥試驗場的「畫質」設定：把設定值換算成繪圖用的像素比（純函式，不碰頁面，可以單獨測試）。
// 畫質是主程式設定頁的項目，主程式只負責存和通知；要不要照做、怎麼做是樓層的事。

/** 每一檔的像素比上限。auto 維持原本寫死的上限 2；detail 允許到 3；smooth 固定不超過 1。 */
export const PIXEL_RATIO_CAP = Object.freeze({ auto: 2, detail: 3, smooth: 1 });

/**
 * 畫質和裝置像素比 → 實際要用的像素比：取裝置像素比和那一檔上限的較小值，所以不會比裝置本身更細。
 * 不認得的畫質（包含沒有設定）當成 auto；裝置像素比不是正的有限數字時當成 1。
 * @param {unknown} quality 'auto'、'detail' 或 'smooth'
 * @param {unknown} deviceRatio 通常是 window.devicePixelRatio
 */
export function pixelRatioFor(quality, deviceRatio) {
  const key = typeof quality === 'string' && Object.hasOwn(PIXEL_RATIO_CAP, quality) ? quality : 'auto';
  const device = typeof deviceRatio === 'number' && Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  return Math.min(device, PIXEL_RATIO_CAP[key]);
}

/**
 * 畫質、裝置像素比、畫布大小 → 這一刻畫布該有的樣子（純函式）。
 * @param {unknown} quality
 * @param {unknown} deviceRatio
 * @param {number} width 畫布的 CSS 寬
 * @param {number} height 畫布的 CSS 高
 * @returns {{ pixelRatio: number, width: number, height: number }}
 */
export function canvasPlan(quality, deviceRatio, width, height) {
  return { pixelRatio: pixelRatioFor(quality, deviceRatio), width, height };
}

/**
 * 上次套用的樣子和現在算出來的比較：像素比和大小分開比，沒變的就不用去設。
 * applied 是 null（還沒套用過）時兩項都要設。
 * @returns {{ pixelRatio: boolean, size: boolean }}
 */
export function canvasChanges(applied, plan) {
  if (!applied) return { pixelRatio: true, size: true };
  return {
    pixelRatio: applied.pixelRatio !== plan.pixelRatio,
    size: applied.width !== plan.width || applied.height !== plan.height,
  };
}

/**
 * 裝置像素比自己變了（視窗大小沒變，例如拖到另一個螢幕）也通知。
 * 每個 matchMedia 查詢只對建立當下的倍率有效，所以每次通知後都用新的倍率重新掛一次。
 * 瀏覽器沒有 matchMedia、查詢建不起來，就什麼都不掛。回傳的函式把目前掛著的監聽移掉，重複呼叫沒有影響。
 * @param {{ matchMedia?: (query: string) => any } | undefined} win
 * @param {() => unknown} getRatio 讀目前的裝置像素比
 * @param {() => void} onChange
 * @returns {() => void}
 */
export function watchDevicePixelRatio(win, getRatio, onChange) {
  let stopped = false;
  let release = () => {};
  const arm = () => {
    if (stopped || typeof win?.matchMedia !== 'function') return;
    const ratio = getRatio();
    if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= 0) return;
    let query;
    try { query = win.matchMedia(`(resolution: ${ratio}dppx)`); } catch { return; }
    if (!query) return;
    const handler = () => {
      release();
      release = () => {};
      if (stopped) return;
      try { onChange(); } finally { arm(); }
    };
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', handler);
      release = () => query.removeEventListener?.('change', handler);
    } else if (typeof query.addListener === 'function') {
      query.addListener(handler);
      release = () => query.removeListener?.(handler);
    }
  };
  arm();
  return () => { stopped = true; release(); release = () => {}; };
}
