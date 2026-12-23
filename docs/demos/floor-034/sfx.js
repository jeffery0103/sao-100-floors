// 第 34 層 3D 哨站鎮 — SoundForge 全塔共用音效薄播放層
// 音檔：docs/demos/floor-001/audio/sfx/global/*.ogg（SoundForge 4.5.0 合成，CC BY-SA 4.0）
// 以相對路徑引用、不複製進 demo 目錄（零二進位）；Floor001SfxBank 路徑以頁面為基準
// 無法跨層引用，故本層自寫薄 bank（preload/play/限流/變體輪替，約 100 行）。
// ai_assisted: true | human_curator: @jacky013579
const BASE = "../floor-001/audio/sfx/global/";
const EVENTS = {
  click: "ui-button-click.ogg", confirm: "ui-confirm.ogg", cancel: "ui-cancel.ogg",
  swipe: "ui-menu-swipe.ogg", denied: "ui-action-denied.ogg",
  slash: "combat-slash-steel.ogg", thrust: "combat-thrust-rapier.ogg",
  hit: "combat-hit.ogg", teleport: "sys-teleport-gate.ogg",
  anvil: "craft-anvil-strike.ogg", quench: "craft-quench-steam.ogg",
  pickup: "item-pickup.ogg", quest: "quest-update.ogg",
  landStone: "land-stone.ogg", landGrass: "land-grass.ogg"
};
const STEPS = {
  stone: ["footstep-stone-01.ogg", "footstep-stone-02.ogg", "footstep-stone-03.ogg"],
  wood: ["footstep-wood-01.ogg", "footstep-wood-02.ogg", "footstep-wood-03.ogg"],
  grass: ["footstep-grass-01.ogg", "footstep-grass-02.ogg", "footstep-grass-03.ogg"],
  "mud-leaf": ["footstep-mud-leaf-01.ogg", "footstep-mud-leaf-02.ogg", "footstep-mud-leaf-03.ogg"]
};
export function createSfxBank() {
  let ctx = null, master = null, muted = false, volume = 0.8;
  const buffers = new Map(), loading = new Map(), failed = new Set(), lastPlay = new Map();
  let stepIdx = 0;
  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  async function load(file) {
    if (buffers.has(file) || failed.has(file)) return buffers.get(file) || null;
    if (loading.has(file)) return loading.get(file);
    const p = (async () => {
      try {
        const c = ensureCtx(); if (!c) throw new Error("no AudioContext");
        const r = await fetch(BASE + file);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const buf = await c.decodeAudioData(await r.arrayBuffer());
        buffers.set(file, buf); return buf;
      } catch (e) { failed.add(file); return null; }
      finally { loading.delete(file); }
    })();
    loading.set(file, p);
    return p;
  }
  function playFile(file, { gain = 0.7, rate = 1, jitter = 0.04, pan = 0, minIntervalMs = 0 } = {}) {
    const c = ensureCtx();
    if (!c || c.state !== "running") { load(file); return false; }
    const now = performance.now();
    if (minIntervalMs && now - (lastPlay.get(file) || 0) < minIntervalMs) return true; // 限流不算失敗
    const buf = buffers.get(file);
    if (!buf) { load(file); return false; } // 未載入不排隊，呼叫端 fallback 合成音
    lastPlay.set(file, now);
    const src = c.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2, rate * (1 + (Math.random() * 2 - 1) * jitter)));
    const g = c.createGain(); g.gain.value = Math.max(0, Math.min(1.5, gain));
    let out = g;
    if (Math.abs(pan) > 0.01 && c.createStereoPanner) {
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); out = p;
    }
    src.connect(g); out.connect(master);
    src.start();
    return true;
  }
  return {
    get muted() { return muted; },
    get loadedCount() { return buffers.size; },
    get failedCount() { return failed.size; },
    unlock() { ensureCtx(); },
    preload() { // 進鎮後預載常用事件＋腳步（各約 6–9KB，合計 <200KB）
      for (const f of Object.values(EVENTS)) load(f);
      for (const list of Object.values(STEPS)) for (const f of list) load(f);
    },
    play(name, opts) { return EVENTS[name] ? playFile(EVENTS[name], opts) : false; },
    footstep(surface = "stone", { sprint = false, pan = 0 } = {}) {
      const list = STEPS[surface] || STEPS.stone;
      const file = list[stepIdx++ % list.length];
      const base = { stone: 0.42, wood: 0.42, grass: 0.34, "mud-leaf": 0.4 }[surface] || 0.4;
      return playFile(file, {
        gain: base * (sprint ? 1.24 : 1), rate: sprint ? 1.08 : 0.98,
        jitter: 0.045, pan, minIntervalMs: sprint ? 160 : 210
      });
    },
    setMuted(m) { muted = !!m; if (master) master.gain.value = muted ? 0 : volume; return muted; },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master && !muted) master.gain.value = volume; }
  };
}
