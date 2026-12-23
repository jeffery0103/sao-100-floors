// 在 Worker 裡算雲雜訊，算完把 ArrayBuffer 轉移回主執行緒。
import { cloudNoiseData } from "./cloud-noise.js?v=f1a";

self.onmessage = (e) => {
  const data = cloudNoiseData(e.data);
  self.postMessage(data, [data.buffer]);
};
