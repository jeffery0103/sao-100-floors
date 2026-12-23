// 響度量測：ITU-R BS.1770 積分響度（K 加權、400 ms 區塊 75% 重疊、-70 LUFS 絕對閘與 -10 LU 相對閘）
// 與真峰值（4 倍超取樣）。輸入為各聲道的 Float32Array；單聲道傳一個陣列即可。
// 註：BS.1770 規定多聲道能量相加，因此同一訊號放在雙聲道會比單聲道高約 3 LU。

export const TRUE_PEAK_LIMIT_DBTP = -1;
export const DEFAULT_TOLERANCE_LU = 3;
const ABSOLUTE_GATE = -70;

// 依取樣率算出 K 加權的兩段雙二階濾波係數（高架 + 高通），對應 BS.1770 48 kHz 參考係數。
function kWeightingCoefficients(fs) {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan(Math.PI * f0 / fs);
  const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf = {
    b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0],
    a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0],
  };
  f0 = 38.13547087602444; Q = 0.5003270373238773;
  K = Math.tan(Math.PI * f0 / fs);
  a0 = 1 + K / Q + K * K;
  const highpass = { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] };
  return [shelf, highpass];
}

function biquad(input, { b, a }) {
  const out = new Float64Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b[0] * x + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    out[i] = y; x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

const toLufs = meanSquare => -0.691 + 10 * Math.log10(Math.max(meanSquare, 1e-20));

// 積分響度（LUFS）。短於 400 ms 的片段以整段當作一個區塊。完全無聲回傳 -Infinity。
export function integratedLoudness(channels, sampleRate) {
  const [shelf, highpass] = kWeightingCoefficients(sampleRate);
  const weighted = channels.map(ch => biquad(biquad(ch, shelf), highpass));
  const length = weighted[0]?.length ?? 0;
  const block = Math.round(0.4 * sampleRate);
  const hop = Math.round(0.1 * sampleRate);
  const blockEnergy = (start, size) => {
    let sum = 0;
    for (const ch of weighted) for (let i = start; i < start + size; i++) sum += ch[i] * ch[i];
    return sum / size;
  };
  const energies = [];
  if (length === 0) return -Infinity;
  if (length < block) energies.push(blockEnergy(0, length));
  else for (let start = 0; start + block <= length; start += hop) energies.push(blockEnergy(start, block));
  const mean = list => list.reduce((s, v) => s + v, 0) / list.length;
  const aboveAbsolute = energies.filter(e => toLufs(e) > ABSOLUTE_GATE);
  if (aboveAbsolute.length === 0) return -Infinity;
  const relativeGate = toLufs(mean(aboveAbsolute)) - 10;
  const gated = aboveAbsolute.filter(e => toLufs(e) > relativeGate);
  return toLufs(mean(gated));
}

function cubic(v0, v1, v2, v3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3);
}

// 真峰值（dBTP）：取樣點之間以三次插值補 3 點（4 倍超取樣）。
export function truePeak(channels) {
  let peak = 0;
  for (const s of channels) {
    const n = s.length;
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(s[i]));
      if (i + 1 >= n) continue;
      const v0 = s[Math.max(0, i - 1)], v3 = s[Math.min(n - 1, i + 2)];
      for (let step = 1; step < 4; step++) peak = Math.max(peak, Math.abs(cubic(v0, s[i], s[i + 1], v3, step / 4)));
    }
  }
  return 20 * Math.log10(Math.max(peak, 1e-12));
}

export function measureLoudness(channels, sampleRate) {
  const list = Array.isArray(channels) ? channels : [channels];
  return { lufs: integratedLoudness(list, sampleRate), truePeakDbTp: truePeak(list) };
}

// 依積分響度判定：偏離目標超過 tolerance LU，或真峰值高於 -1 dBTP，回傳錯誤訊息陣列。
export function judgeLoudness({ lufs, truePeakDbTp }, targetLufs, tolerance = DEFAULT_TOLERANCE_LU) {
  const errors = [];
  const dev = lufs - targetLufs;
  if (!Number.isFinite(lufs)) errors.push("無聲，無法量測響度");
  else if (Math.abs(dev) > tolerance) {
    errors.push(`響度 ${lufs.toFixed(1)} LUFS 偏離目標 ${targetLufs} LUFS ${dev > 0 ? "+" : ""}${dev.toFixed(1)} LU（容許 ±${tolerance}）`);
  }
  if (truePeakDbTp > TRUE_PEAK_LIMIT_DBTP) errors.push(`真峰值 ${truePeakDbTp.toFixed(1)} dBTP 高於 ${TRUE_PEAK_LIMIT_DBTP} dBTP`);
  return errors;
}
