// 小遊戲音效（可選）：把 sfx/*.json（synth v1）在瀏覽器內合成，接到小遊戲事件。
// 沒有呼叫 attach、使用者關閉音效、或瀏覽器不支援 WebAudio 時，小遊戲照常無聲運作。
import { renderEffect } from '../audio/synth/synth.mjs';

/** 事件 → 音效 id。函式形式可依事件內容選音。 */
export const SFX_MAP = {
  fishing: { cast: 'fish-cast', splash: 'fish-splash', nibble: 'fish-nibble', bite: 'fish-bite', 'tension-warn': 'fish-strain', snap: 'fish-snap', land: 'fish-land', reel: 'fish-reel', hook: 'fish-splash', escape: 'fish-splash' },
  mining: { tap: (e) => (e.sound === 'ring' ? 'mine-ring' : 'mine-thud'), strike: (e) => (e.result === 'off' || e.result === 'too-hard' ? 'mine-crack' : 'mine-hit'), 'break-free': 'mine-fall', shatter: 'mine-crack' },
  smithing: { strike: (e) => (e.force === 'heavy' ? 'forge-hard' : 'forge-soft'), crack: 'forge-mid', quench: 'forge-quench' },
  cooking: { add: 'cook-add', flip: 'cook-add', cover: 'cook-add', chop: 'cook-add', step: (e) => (e.step?.do === 'heat' ? 'cook-fire' : null), late: 'cook-burn', fail: 'cook-burn', success: 'cook-boil' },
  herbs: { found: 'herb-rustle', 'wrong-plant': 'herb-rustle', cleared: 'herb-dig', scuff: 'herb-dig', tool: (e) => (e.tool === 'dig' ? 'herb-dig' : 'herb-cut'), 'branch-free': 'herb-root', snap: 'herb-cut', harvest: 'herb-root', success: 'herb-success', fail: 'herb-fail' },
  alchemy: { grind: 'alchemy-grind', add: 'alchemy-pour', stir: 'alchemy-stir', decant: 'alchemy-color', ruined: 'alchemy-fail', 'boil-over': 'alchemy-bubble', success: 'alchemy-success' },
  woodcutting: { chop: 'mine-hit', creak: 'mine-crack', thud: 'mine-fall' },
  bugs: { swing: 'bug-swing', flee: 'bug-escape', success: 'bug-caught' },
};

/**
 * createMinigameSfx({base, volume, enabled, audioContext})
 *  base: sfx/ 資料夾 URL；volume 0–1 接到樓層的 SFX 音量。
 * 回傳 {attach(game) → detach, play(id), setVolume(v), setEnabled(b)}
 */
export function createMinigameSfx({ base = new URL('./sfx/', import.meta.url), volume = 0.8, enabled = true, audioContext, minGapMs = 180 } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx = audioContext || null, gain = null;
  const buffers = new Map(); const lastAt = new Map();
  const ensure = () => {
    if (!AC && !ctx) return null;
    if (!ctx) ctx = new AC();
    if (!gain) { gain = ctx.createGain(); gain.gain.value = volume; gain.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume?.();
    return ctx;
  };
  async function load(id) {
    if (buffers.has(id)) return buffers.get(id);
    const p = fetch(new URL(`${id}.json`, base)).then((r) => r.json()).then((data) => {
      const c = ensure(); if (!c) return null;
      const out = renderEffect(data, { sampleRate: c.sampleRate });
      const buf = c.createBuffer(1, out.samples.length, out.sampleRate); buf.copyToChannel(out.samples, 0); return buf;
    }).catch(() => null);
    buffers.set(id, p); return p;
  }
  async function play(id) {
    if (!enabled || !id) return false;
    const now = Date.now(); if (now - (lastAt.get(id) || 0) < minGapMs) return false; lastAt.set(id, now);
    const c = ensure(); if (!c) return false;
    const buf = await load(id); if (!buf) return false;
    const src = c.createBufferSource(); src.buffer = buf; src.connect(gain); src.start(); return true;
  }
  return {
    play,
    preload: (ids) => Promise.all(ids.map(load)),
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (gain) gain.gain.value = volume; },
    setEnabled(b) { enabled = !!b; },
    attach(game) {
      const map = SFX_MAP[game.type] || {};
      return game.on('*', (e) => { const m = map[e.type]; play(typeof m === 'function' ? m(e) : m); });
    },
  };
}
