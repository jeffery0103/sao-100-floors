// 動態解析度（S25）的接法：真的慢才降，忽快忽慢不降。
// 共用模組看的是單格耗時，手機的格子常一長一短，平均順暢也會被一路降到最低。所以先取連續 90 格（約 1.5 秒）的平均，再交給它判斷。
import { createDynres } from '../../../shared/dynres/dynres.js';

export const PACE = { frames: 90, window: 1000, high: 21, low: 19, recover: 12000 };   // 平均超過 21 ms（低於約 48 FPS）才降一級；低於 19 ms 撐過 12 秒才調回。60 Hz 一格至少 16.7 ms，零星掉格時平均約 18 ms，low 要比它大

export function createPace({ on = true, apply, now }) {
  const { frames, ...cfg } = PACE, d = createDynres({ on, now, ...cfg, apply: k => { last = []; apply(k); } }); let last = [];   // 換倍率後重新算，不拿舊的格子
  return {
    get scale() { return d.scale; },
    sample(t, ms) { last.push(ms); if (last.length > frames) last.shift(); if (last.length === frames) d.sample(t, last.reduce((a, b) => a + b, 0) / frames); },
    reset(t) { last = []; d.reset(t); },                                           // 暫停、選單、切分頁之後從頭算
  };
}
