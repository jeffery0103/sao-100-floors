// 第 34 層 3D 哨站鎮 — 配樂串流（引用已合併 floors/ 音檔，不複製進 demo 目錄）
// ai_assisted: true | human_curator: @jacky013579
const TRACKS = {
  town: "../../../floors/floor-034/audio/01-waystation-town.ogg",
  field: "../../../floors/floor-034/audio/02-beast-roads-field.ogg"
};
export function createTownAudio(onStatus) {
  const els = {};
  let current = null, started = false, muted = false, volume = 0.55;
  let tension = 0, droneCtx = null, droneGain = null, droneOsc = null;
  for (const [key, src] of Object.entries(TRACKS)) {
    const a = new Audio(src);
    a.loop = true; a.preload = key === "town" ? "auto" : "metadata"; a.volume = 0;
    a.addEventListener("error", () => onStatus && onStatus("配樂載入失敗：" + src));
    els[key] = a;
  }
  function fade(el, to, ms = 1600) {
    const from = el.volume, t0 = performance.now();
    (function step(t) {
      const k = Math.max(0, Math.min(1, (t - t0) / ms));
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
      else if (to === 0) el.pause();
    })(t0);
  }
  return {
    tracks: TRACKS,
    get started() { return started; },
    get muted() { return muted; },
    get current() { return current; },
    async start() {
      started = true;
      await this.play("town");
    },
    async play(key) {
      if (current === key && !els[key].paused) return;
      const prev = current;
      current = key;
      try {
        await els[key].play();
        fade(els[key], muted ? 0 : Math.min(1, volume * (key === "field" ? 1 + tension * 0.35 : 1)));
        if (prev && prev !== key) fade(els[prev], 0);
        onStatus && onStatus(key === "town" ? "♪《哨站鎮的早晨》" : "♪《獸道獵場》");
      } catch (e) {
        onStatus && onStatus("配樂需使用者互動後播放（瀏覽器自動播放限制）");
      }
    },
    toggleMute() {
      muted = !muted;
      if (current) fade(els[current], muted ? 0 : volume, 400);
      return muted;
    },
    setVolume(v) {
      volume = Math.max(0, Math.min(1, v));
      if (current && !muted) els[current].volume = volume * (1 + tension * 0.35);
    },
    get tension() { return tension; },
    // 野外配樂分層（誠實標示）：02 獸道獵場之上疊低頻 drone＋音量/速率微升，
    // 依所在獵區生態指數/崩落狀態加強；非新曲目、非分軌 stem。
    setTension(level) {
      const t = Math.max(0, Math.min(1, level));
      if (Math.abs(t - tension) < 0.02) return tension;
      tension = t;
      const field = els.field;
      if (current === "field" && !muted) {
        field.volume = Math.max(0, Math.min(1, volume * (1 + tension * 0.35)));
        field.playbackRate = 1 + tension * 0.055;
      } else field.playbackRate = 1;
      try {
        if (tension > 0.03 && started && !muted) {
          if (!droneCtx) {
            droneCtx = new (window.AudioContext || window.webkitAudioContext)();
            droneOsc = droneCtx.createOscillator();
            droneOsc.type = "triangle"; droneOsc.frequency.value = 55;
            const osc2 = droneCtx.createOscillator();
            osc2.type = "sine"; osc2.frequency.value = 82.5;
            droneGain = droneCtx.createGain(); droneGain.gain.value = 0;
            droneOsc.connect(droneGain); osc2.connect(droneGain);
            droneGain.connect(droneCtx.destination);
            droneOsc.start(); osc2.start();
          }
          if (droneCtx.state === "suspended") droneCtx.resume().catch(() => {});
          droneGain.gain.setTargetAtTime(tension * 0.045, droneCtx.currentTime, 0.6);
          droneOsc.frequency.setTargetAtTime(55 + tension * 14, droneCtx.currentTime, 0.6);
        } else if (droneGain && droneCtx) {
          droneGain.gain.setTargetAtTime(0, droneCtx.currentTime, 0.4);
        }
      } catch (_) { /* drone 失敗不影響配樂本體 */ }
      return tension;
    },
    // 供驗證：兩首音檔路徑是否可達（HEAD/Range 由瀏覽器處理）
    async probe() {
      const out = {};
      for (const [key, src] of Object.entries(TRACKS)) {
        try {
          const r = await fetch(src, { method: "HEAD" });
          out[key] = r.status;
        } catch (e) { out[key] = String(e); }
      }
      return out;
    }
  };
}
