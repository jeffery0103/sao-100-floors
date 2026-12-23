// 減少閃爍（FR-10、sd-api §5）。開關只存在共用天空：每次讀 sky.comfort.reduceFlicker，'auto' 已由天空解析。
// 用法：flash.rate(一般的速率) 取得這一幀該用的趨近速率；flash.peak(值) 取得閃光的峰值；flash.depth(值) 取得熄燈要暗多少。
const CALM_RATE = 3.3;                 // 約 0.3 秒走完大半：畫面亮度每秒的變化不會超過三次
const CALM_PEAK = .35;                 // 彈反與劍光的閃光改成柔和的光暈
const CALM_DEPTH = .5;                 // 熄燈只暗一半：亮回來時不會連跳好幾階

// prefs：天空載入失敗時沒有 sky.comfort，改由本層自己看偏好與系統設定
export function createFlash(sky, prefs = {}) {
  const system = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), own = () => (prefs.reduceFlicker === 'auto' ? !!system?.matches : !!prefs.reduceFlicker);
  return {
    get calm() { return sky?.comfort ? !!sky.comfort.reduceFlicker : own(); },
    rate(normal) { return this.calm ? Math.min(normal, CALM_RATE) : normal; },
    peak(v) { return this.calm ? v * CALM_PEAK : v; },
    depth(v) { return this.calm ? v * CALM_DEPTH : v; },
    pulse(v) { return this.calm ? 0 : v; },   // 純裝飾的起伏：減少閃爍時拿掉
  };
}
