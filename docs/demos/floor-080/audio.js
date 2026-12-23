// 聲景（WebAudio 圖、混音、聲學狀態）。從 index.html 原樣搬來。
import { ctx, state } from "./core/ctx.js?v=f1a";
import { hudAcoustic, showToast } from "./hud.js?v=f1a";

// ───────────────────────── 純 WebAudio 物理聲景合成（預設靜音，零外部音檔） ─────────────────────────
let audioCtx = null;
let audioEnabled = false;
let audioNodes = null;
state.falconAlertRem = 0.0;
state.manualGustRem = 0.0;
state.gustPrecursorRem = 0.0;
let crackleNextT = 0.0;
let crackleSeed = 80041;
const crackleRand = () => { crackleSeed = (crackleSeed * 48271) % 2147483647; return (crackleSeed - 1) / 2147483646; };
state.clangCooldown = 6.0;
state.clangEnvRem = 0.0;
const audioMixer = { wind: 1.0, cable: 1.0, groan: 1.0, creak: 1.0, clang: 1.0 };

window.__audioState = {
  enabled: false, damper: "default",
  humGain: 0, chimeGain: 0, chimeFreq: 220, windGain: 0, whistleGain: 0,
  windSpeed: 18.0, gustActive: false, hallBlend: 0, isIndoor: false, domeLowpassHz: 18000, domeAtten: 1.0, proxGain: 1.0,
  windBodyGain: 0, cableGain: 0, cableSemitoneShift: 0, groanGain: 0, creakGain: 0, clangGain: 0,
  mixer: { ...audioMixer },
};

function computeStructureProximity(mx, my) {
  const rimR = ctx.runtime.rimRadius || 1050.0;
  const dRim = Math.abs(Math.hypot(mx, my) - rimR);
  const cw = ctx.runtime.zones.catwalk;
  const cwMin = Math.min(cw.yStart, cw.yEnd), cwMax = Math.max(cw.yStart, cw.yEnd);
  const dCatwalk = Math.hypot(mx - (cw.x || 0), my - Math.max(cwMin, Math.min(cwMax, my)));
  const walkR = ctx.runtime.zones.walkway?.arcR || 1035.0;
  const dWalkway = Math.abs(Math.hypot(mx, my) - walkR);
  const minDist = Math.min(dRim, dCatwalk, dWalkway);
  return 0.25 + 0.75 * Math.exp(-minDist / 60.0);
}

function triggerMetallicClang() {
  if (!audioEnabled || !audioCtx || !audioNodes) return;
  const t = audioCtx.currentTime;
  const base = 155 + Math.random() * 110;
  const ratios = [1.0, 2.76, 4.13, 5.41];
  const amps = [0.22, 0.14, 0.09, 0.05];
  ratios.forEach((r, idx) => {
    const osc = audioCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(base * r, t);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amps[idx], t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8 + idx * 0.25);
    osc.connect(g).connect(audioNodes.clangBus);
    osc.start(t);
    osc.stop(t + 3.8);
});
  state.clangEnvRem = 2.8;
}

function initAudioGraph() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);

  // 穹頂防風牆低通 + 衰減匯流排（主城穹頂內切換為 400 Hz 低通與降音）
  const domeFilter = ctx.createBiquadFilter();
  domeFilter.type = "lowpass";
  domeFilter.frequency.value = 18000.0;
  domeFilter.Q.value = 0.7;
  const domeGain = ctx.createGain();
  domeGain.gain.value = 1.0;
  domeFilter.connect(domeGain).connect(master);

  // 空間感 ConvolverNode（程序化 1.8 秒衰減殘響，營造空曠高空感）
  const revLen = Math.floor(ctx.sampleRate * 1.8);
  const revBuf = ctx.createBuffer(2, revLen, ctx.sampleRate);
  let rSeed = 8080;
  for (let c = 0; c < 2; c++) {
    const data = revBuf.getChannelData(c);
    for (let i = 0; i < revLen; i++) {
      rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
      const w = (rSeed / 4294967296) * 2 - 1;
      data[i] = w * Math.exp((-i / ctx.sampleRate) * 2.6);
    }
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = revBuf;
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.28;
  reverbSend.connect(convolver).connect(domeFilter);

  // 共用確定性 2 秒白噪音與粉紅噪音緩衝
  const sampleCount = ctx.sampleRate * 2;
  const whiteBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const pinkBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const wCh = whiteBuf.getChannelData(0);
  const pCh = pinkBuf.getChannelData(0);
  let seed = 80;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < sampleCount; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 4294967296) * 2 - 1;
    wCh[i] = white;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    pCh[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
    b6 = white * 0.115926;
  }

  // 餘燼亭室內聲床（程序化，不經 domeFilter，直接進 master）
  // 爐火劈啪：白噪音 → 帶通 2.5 kHz Q1.2 → 突波包絡（updateAcousticState 排程）→ gain 0.16×hallBlend
  const crackleSrc = ctx.createBufferSource();
  crackleSrc.buffer = whiteBuf;
  crackleSrc.loop = true;
  const crackleBp = ctx.createBiquadFilter();
  crackleBp.type = "bandpass"; crackleBp.frequency.value = 2500.0; crackleBp.Q.value = 1.2;
  const crackleEnv = ctx.createGain();
  crackleEnv.gain.value = 0.0;
  const crackleGain = ctx.createGain();
  crackleGain.gain.value = 0.0;
  crackleSrc.connect(crackleBp).connect(crackleEnv).connect(crackleGain).connect(master);
  crackleSrc.start();
  // 人聲嘈雜：粉紅噪音 → 帶通 300～1200 Hz（中心 600、Q 0.5）→ 0.3 Hz 慢速調變 → gain 0.05×hallBlend
  const murmurSrc = ctx.createBufferSource();
  murmurSrc.buffer = pinkBuf;
  murmurSrc.loop = true;
  const murmurBp = ctx.createBiquadFilter();
  murmurBp.type = "bandpass"; murmurBp.frequency.value = 600.0; murmurBp.Q.value = 0.5;
  const murmurMod = ctx.createGain();
  murmurMod.gain.value = 0.7;
  const murmurLfo = ctx.createOscillator();
  murmurLfo.frequency.value = 0.3;
  const murmurLfoDepth = ctx.createGain();
  murmurLfoDepth.gain.value = 0.3;
  murmurLfo.connect(murmurLfoDepth).connect(murmurMod.gain);
  const murmurGain = ctx.createGain();
  murmurGain.gain.value = 0.0;
  murmurSrc.connect(murmurBp).connect(murmurMod).connect(murmurGain).connect(master);
  murmurSrc.start();
  murmurLfo.start();

  // Layer 0a: 52 Hz 外殼鋼樑低頻共振 + 104 Hz / 156 Hz 泛音（保留既有層）
  const humGain = ctx.createGain();
  humGain.gain.value = 0.0;
  humGain.connect(domeFilter);
  for (const [freq, ratio] of [[52.0, 1.0], [104.0, 0.35], [156.0, 0.15]]) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = ratio;
    osc.connect(g).connect(humGain);
    osc.start();
  }

  // Layer 0b: 220 Hz 風鳴預警管（tuned_chime；保留既有層）
  const chimeOsc = ctx.createOscillator();
  chimeOsc.type = "triangle";
  chimeOsc.frequency.value = 220.0;
  const chimeFilter = ctx.createBiquadFilter();
  chimeFilter.type = "bandpass";
  chimeFilter.frequency.value = 220.0;
  chimeFilter.Q.value = 6.0;
  const chimeGain = ctx.createGain();
  chimeGain.gain.value = 0.0;
  chimeOsc.connect(chimeFilter).connect(chimeGain).connect(domeFilter);
  chimeOsc.start();

  // Layer 0c: 20 秒風道最後 3 秒洩氣哨音（保留既有層）
  const whistleOsc = ctx.createOscillator();
  whistleOsc.type = "sine";
  whistleOsc.frequency.value = 920.0;
  const whistleGain = ctx.createGain();
  whistleGain.gain.value = 0.0;
  whistleOsc.connect(whistleGain).connect(domeFilter);
  whistleOsc.start();

  // Layer 1: 破風聲（低頻轟鳴 150 Hz 低通粉紅雜訊 + Q=5.5 300~900 Hz 呼嘯）
  const pinkSrc = ctx.createBufferSource();
  pinkSrc.buffer = pinkBuf;
  pinkSrc.loop = true;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = "lowpass";
  rumbleFilter.frequency.value = 150.0;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.0;
  pinkSrc.connect(rumbleFilter).connect(rumbleGain).connect(domeFilter);
  pinkSrc.start();

  const whiteSrc = ctx.createBufferSource();
  whiteSrc.buffer = whiteBuf;
  whiteSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 520.0;
  windFilter.Q.value = 5.5;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.0;
  whiteSrc.connect(windFilter).connect(windGain).connect(domeFilter);
  windGain.connect(reverbSend);
  whiteSrc.start();

  // Layer 2: 鋼索嘯音（4 條高 Q 帶通風弦，依風速成正比，陣風前 1 秒升半音）
  const cableBaseFreqs = [240.0, 360.0, 540.0, 780.0];
  const cableGain = ctx.createGain();
  cableGain.gain.value = 0.0;
  cableGain.connect(domeFilter);
  cableGain.connect(reverbSend);
  const cableFilters = cableBaseFreqs.map((f, idx) => {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = 18.0 + idx * 2.0;
    const g = ctx.createGain();
    g.gain.value = 0.32 - idx * 0.05;
    whiteSrc.connect(bp).connect(g).connect(cableGain);
    return { bp, base: f };
});

  // Layer 3: 鋼樑擠壓呻吟（40-120 Hz 鋸齒波 + 共振低通 + 慢速音高彎曲 LFO）
  const groanOsc = ctx.createOscillator();
  groanOsc.type = "sawtooth";
  groanOsc.frequency.value = 62.0;
  const groanLfo = ctx.createOscillator();
  groanLfo.type = "sine";
  groanLfo.frequency.value = 0.18;
  const groanLfoGain = ctx.createGain();
  groanLfoGain.gain.value = 14.0;
  groanLfo.connect(groanLfoGain).connect(groanOsc.frequency);
  const groanFilter = ctx.createBiquadFilter();
  groanFilter.type = "lowpass";
  groanFilter.frequency.value = 180.0;
  groanFilter.Q.value = 4.5;
  const groanGain = ctx.createGain();
  groanGain.gain.value = 0.0;
  groanOsc.connect(groanFilter).connect(groanGain).connect(domeFilter);
  groanGain.connect(reverbSend);
  groanOsc.start();
  groanLfo.start();

  // Layer 4: 吱嘎聲（黏滑摩擦：9-33 Hz 變動脈衝串 + 共振帶通，中心隨風速 937.5-1800 Hz，見 updateAcousticState）
  const creakOsc = ctx.createOscillator();
  creakOsc.type = "sawtooth";
  creakOsc.frequency.value = 21.0; // 放慢一半（原 42 Hz）：吱嘎的脈衝間隔拉長
  const creakLfo = ctx.createOscillator();
  creakLfo.type = "triangle";
  creakLfo.frequency.value = 0.16;
  const creakLfoGain = ctx.createGain();
  creakLfoGain.gain.value = 12.0;
  creakLfo.connect(creakLfoGain).connect(creakOsc.frequency);
  const creakFilter = ctx.createBiquadFilter();
  creakFilter.type = "bandpass";
  creakFilter.frequency.value = 1280.0;
  creakFilter.Q.value = 6.0;
  const creakGain = ctx.createGain();
  creakGain.gain.value = 0.0;
  creakOsc.connect(creakFilter).connect(creakGain).connect(domeFilter);
  creakOsc.start();
  creakLfo.start();

  // Layer 5（金屬撕裂尖嘯）v0.14 移除：太吵

  // Layer 6: 遠方金屬撞擊匯流排
  const clangBus = ctx.createGain();
  clangBus.gain.value = 1.0;
  clangBus.connect(domeFilter);
  clangBus.connect(reverbSend);

  audioCtx = ctx;
  audioNodes = {
    master, domeFilter, domeGain, reverbSend,
    crackleEnv, crackleGain, murmurGain,
    humGain, chimeOsc, chimeFilter, chimeGain, whistleOsc, whistleGain,
    rumbleGain, windFilter, windGain,
    cableFilters, cableGain,
    groanOsc, groanFilter, groanGain,
    creakOsc, creakFilter, creakGain,
    clangBus,
  };
  return ctx;
}

for (const [id, key] of [
  ["mixWind", "wind"], ["mixCable", "cable"], ["mixGroan", "groan"],
  ["mixCreak", "creak"], ["mixClang", "clang"],
]) {
  const el = document.getElementById(id);
  if (el) el.oninput = () => { audioMixer[key] = parseFloat(el.value); };
}

document.getElementById("btnSimGust").onclick = () => {
  state.manualGustRem = 6.0;
  state.gustPrecursorRem = 1.0;
  showToast("🌪 模擬 26 m/s 強陣風：鋼索升半音前兆 → 鋼樑擠壓", "rgba(180, 95, 24, 0.92)");
};

document.getElementById("btnFalconAlert").onclick = () => {
  if (document.getElementById("selDamper").value !== "tuned_chime") {
    showToast("請先將阻尼旗標切換為 tuned_chime 才能觸發 220 Hz 預警音高上移", "rgba(120, 82, 24, 0.92)");
    return;
  }
  state.falconAlertRem = 5.0;
  showToast("⚠ 星鐵掠風隼逼近！220 Hz 預警管上移 +1 半音至 233.1 Hz", "rgba(180, 95, 24, 0.92)");
};

async function setSoundscape(enable, fadeIn = false) {
  const btn = document.getElementById("btnAudio");
  if (!audioCtx) initAudioGraph();
  if (!audioCtx) return;
  audioEnabled = Boolean(enable);
  if (audioEnabled) {
    if (fadeIn && audioNodes?.master) {
      audioNodes.master.gain.setValueAtTime(0.0, audioCtx.currentTime);
      audioNodes.master.gain.linearRampToValueAtTime(0.35, audioCtx.currentTime + 2.5);
    } else if (audioNodes?.master) {
      audioNodes.master.gain.setValueAtTime(0.35, audioCtx.currentTime);
    }
    await audioCtx.resume();
    btn.textContent = "🔊 聲景：開啟 (WebAudio)";
    btn.classList.add("active");
  } else {
    await audioCtx.suspend();
    btn.textContent = "🔇 聲景：關閉";
    btn.classList.remove("active");
  }
}

document.getElementById("btnAudio").onclick = async () => {
  await setSoundscape(!audioEnabled, false);
};

function updateAcousticState(subZoneId, cycleRem, mx = 0, my = 0) {
  const damper = document.getElementById("selDamper").value;
  const sz = ctx.runtime.env.subZones[subZoneId] || { windFactor: 1.0 };
  const wf = sz.windFactor;
  const isIndoor = (subZoneId === ctx.runtime.zones.helios.subId);
  const isGearwork = (subZoneId === ctx.runtime.zones.gearwork.subId);
  const proxGain = computeStructureProximity(mx, my);
  const hallBlend = ctx.tdHallBlend(mx, my);
  if (window.__td) window.__td.hallBlend = hallBlend;

  // 由現有風速範圍、陣風脈衝與 20 秒換向週期驅動即時風速
  const gustWave = 0.5 + 0.5 * Math.sin(ctx.windClock * 0.45) * Math.cos(ctx.windClock * 0.19);
  const wLo = ctx.runtime.env.windRange[0] * wf;
  const wHi = ctx.runtime.env.windRange[1] * wf;
  let effectiveWind = wLo + (wHi - wLo) * gustWave;
  if (state.manualGustRem > 0) effectiveWind = Math.max(effectiveWind, 26.0);
  const gustActive = (effectiveWind >= 24.0) || (state.manualGustRem > 0);
  const windNorm = Math.max(0.05, Math.min(1.35, (effectiveWind - 4.0) / 22.0));

  // 陣風前兆：陣風波即將跨過波峰或按下測試按鈕首 1 秒，鋼索升高半音 (×2^(1/12))
  const nextWave = 0.5 + 0.5 * Math.sin((ctx.windClock + 1.0) * 0.45) * Math.cos((ctx.windClock + 1.0) * 0.19);
  const precursor = (state.gustPrecursorRem > 0) || (nextWave > 0.86 && gustWave <= 0.86);
  const cablePitchMult = (0.72 + 0.52 * windNorm) * (precursor ? 1.059463 : 1.0);

  const baseHum = 0.22;
  const humTarget = damper === "locked" ? baseHum * 0.40 : (damper === "tuned_chime" ? 0.10 : baseHum);
  const chimeTarget = damper === "tuned_chime" ? (isIndoor ? 0.03 : 0.10) : 0.0;
  const chimeAlertOn = (damper === "tuned_chime" && state.falconAlertRem > 0);
  const chimeFreq = chimeAlertOn ? 233.1 : 220.0;

  const windIn = 1.0 - hallBlend; // 廳內風聲淡出
  const windBodyTarget = (0.04 + 0.24 * windNorm * (0.7 + 0.3 * gustWave)) * audioMixer.wind * windIn;
  const rumbleTarget = (0.05 + 0.26 * windNorm) * audioMixer.wind * windIn;
  const windFreq = Math.min(900.0, Math.max(300.0, 300.0 + 480.0 * windNorm));
  const cableTarget = (0.02 + 0.16 * windNorm) * audioMixer.cable * windIn;

  const nearReversal = (cycleRem <= 1.5 || cycleRem >= 18.5);
  const groanTarget = ((gustWave > 0.70 || nearReversal || state.manualGustRem > 0) ? (0.08 + 0.14 * windNorm) : 0.015) * proxGain * audioMixer.groan;
  const creakTarget = (0.02 + 0.12 * windNorm) * proxGain * audioMixer.creak;
  const clangTarget = (state.clangEnvRem > 0 ? 0.20 : 0.0) * audioMixer.clang;

  const domeLowpassHz = isIndoor ? 400.0 + (220.0 - 400.0) * hallBlend : 18000.0;
  const domeAtten = isIndoor ? 0.38 + (0.20 - 0.38) * hallBlend : 1.0;
  // 只有大廳內（hallBlend > 0）變乾；穹頂街道維持 0.28。門檻處不連續，由 setTargetAtTime(0.35 s) 抹平
  const reverbTarget = (isIndoor && hallBlend > 0) ? 0.12 + 0.13 * hallBlend : 0.28;
  const crackleTarget = 0.16 * hallBlend;
  const murmurTarget = 0.05 * hallBlend;

  // 20 秒洩氣哨音為迷宮專屬機制，迷宮外歸零 0.0
  const whistleActive = isGearwork && (cycleRem <= 3.0);
  const whistleTarget = whistleActive ? 0.14 : 0.0;
  const whistleFreq = 880.0 + (3.0 - Math.min(3.0, cycleRem)) * 80.0;

  window.__audioState = {
    enabled: audioEnabled,
    damper,
    humGain: Number(humTarget.toFixed(4)),
    chimeGain: Number(chimeTarget.toFixed(4)),
    chimeFreq,
    windGain: Number(windBodyTarget.toFixed(4)),
    whistleGain: Number(whistleTarget.toFixed(4)),
    windSpeed: Number(effectiveWind.toFixed(2)),
    gustActive,
    isIndoor,
    domeLowpassHz,
    domeAtten,
    hallBlend: Number(hallBlend.toFixed(3)),
    reverbTarget: Number(reverbTarget.toFixed(4)), // 驗收用（不需要開聲景也讀得到）
    hudWindSpeed: Number((effectiveWind * (1.0 - hallBlend)).toFixed(2)),
    proxGain: Number(proxGain.toFixed(4)),
    windBodyGain: Number(windBodyTarget.toFixed(4)),
    cableGain: Number(cableTarget.toFixed(4)),
    cableSemitoneShift: precursor ? 1 : 0,
    groanGain: Number(groanTarget.toFixed(4)),
    creakGain: Number(creakTarget.toFixed(4)),
    clangGain: Number(clangTarget.toFixed(4)),
    mixer: { ...audioMixer },
  };

  const labelMap = {
    default: "52 Hz + 鋼鐵風聲景",
    locked: "52 Hz 降噪 -60% + 鋼鐵聲景 (locked)",
    tuned_chime: chimeAlertOn ? "⚠ 預警上移 233.1 Hz (+1 半音)" : "220 Hz 風鳴預警 + 鋼鐵聲景",
  };
  hudAcoustic.textContent = `${labelMap[damper]} · ${(effectiveWind * (1.0 - hallBlend)).toFixed(1)} m/s${isIndoor ? (hallBlend > 0.5 ? " · 室內低通220Hz" : " · 穹頂低通400Hz") : ""}（${audioEnabled ? "播放中" : "靜音"}）`;

  if (audioEnabled && audioCtx && audioNodes) {
    const t = audioCtx.currentTime;
    audioNodes.domeFilter.frequency.setTargetAtTime(domeLowpassHz, t, 0.35);
    audioNodes.domeGain.gain.setTargetAtTime(domeAtten, t, 0.35);
    audioNodes.reverbSend.gain.setTargetAtTime(reverbTarget, t, 0.35);
    audioNodes.crackleGain.gain.setTargetAtTime(crackleTarget, t, 0.35);
    audioNodes.murmurGain.gain.setTargetAtTime(murmurTarget, t, 0.35);
    // 劈啪突波：每秒 3～7 次、各 15～40 ms，往前排程 0.25 s
    if (hallBlend > 0.02) {
      if (crackleNextT < t) crackleNextT = t;
      while (crackleNextT < t + 0.25) {
        const dur = 0.015 + 0.025 * crackleRand();
        const peak = 0.5 + 0.5 * crackleRand();
        audioNodes.crackleEnv.gain.setValueAtTime(0.0, crackleNextT);
        audioNodes.crackleEnv.gain.linearRampToValueAtTime(peak, crackleNextT + dur * 0.2);
        audioNodes.crackleEnv.gain.linearRampToValueAtTime(0.0, crackleNextT + dur);
        crackleNextT += dur + 1.0 / (3.0 + 4.0 * crackleRand());
      }
    }
    audioNodes.humGain.gain.setTargetAtTime(humTarget, t, 0.08);
    audioNodes.chimeGain.gain.setTargetAtTime(chimeTarget, t, 0.08);
    audioNodes.chimeOsc.frequency.setTargetAtTime(chimeFreq, t, 0.08);
    audioNodes.chimeFilter.frequency.setTargetAtTime(chimeFreq, t, 0.08);
    audioNodes.rumbleGain.gain.setTargetAtTime(rumbleTarget, t, 0.12);
    audioNodes.windGain.gain.setTargetAtTime(windBodyTarget, t, 0.12);
    audioNodes.windFilter.frequency.setTargetAtTime(windFreq, t, 0.12);
    audioNodes.cableGain.gain.setTargetAtTime(cableTarget, t, 0.10);
    for (const cf of audioNodes.cableFilters) {
      cf.bp.frequency.setTargetAtTime(cf.base * cablePitchMult, t, 0.08);
    }
    audioNodes.groanGain.gain.setTargetAtTime(groanTarget, t, 0.15);
    audioNodes.creakGain.gain.setTargetAtTime(creakTarget, t, 0.10);
    audioNodes.creakFilter.frequency.setTargetAtTime(900.0 + 750.0 * Math.min(1.2, windNorm), t, 0.12);
    audioNodes.clangBus.gain.setTargetAtTime(audioMixer.clang, t, 0.05);
    audioNodes.whistleGain.gain.setTargetAtTime(whistleTarget, t, 0.06);
    audioNodes.whistleOsc.frequency.setTargetAtTime(whistleFreq, t, 0.06);
  }
}

export { audioCtx, audioNodes, setSoundscape, triggerMetallicClang, updateAcousticState };
