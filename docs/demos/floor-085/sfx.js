// 原創 WebAudio 合成音效：腳步（草、石、水）、劍擊、拾取、介面點擊。不用音檔；第一次操作後才建立 AudioContext。
// 跟配樂共用靜音開關（Music.muted）。
export const SFX_KINDS = ['step-grass', 'step-stone', 'step-water', 'hit', 'pickup', 'click', 'syl-whoosh', 'syl-flap', 'syl-call'];

export class Sfx {
  constructor(music = null) { this.music = music; this.ctx = null; this.noise = null; this.count = 0; }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
    this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.gain.value = 0.35; this.out.connect(this.ctx.destination);
    const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0);
    let seed = 7; for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; }
    this.noise = b; return this.ctx;
  }
  burst(t, dur, type, freq, q, gain, sweep = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  tone(t, dur, wave, f0, f1, gain) {
    const c = this.ctx, o = c.createOscillator(); o.type = wave; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  play(kind) {
    if (this.music?.muted || !SFX_KINDS.includes(kind)) return false;
    const c = this.ensure(); if (!c || c.state === 'closed') return false;
    if (c.state === 'suspended') c.resume().catch(() => {});
    const t = c.currentTime + 0.005, v = 0.85 + Math.random() * 0.3;
    switch (kind) {
      case 'step-grass': this.burst(t, 0.09, 'bandpass', 2600 * v, 0.8, 0.25, 0.6); break;
      case 'step-stone': this.burst(t, 0.05, 'bandpass', 1400 * v, 2.5, 0.4, 0.8); this.tone(t, 0.04, 'triangle', 180 * v, 120, 0.15); break;
      case 'step-water': this.burst(t, 0.16, 'lowpass', 1800 * v, 1, 0.3, 0.3); this.tone(t + 0.02, 0.08, 'sine', 500 * v, 900, 0.08); break;
      case 'hit': this.burst(t, 0.12, 'highpass', 3000, 1, 0.5, 1.5); this.tone(t, 0.18, 'sawtooth', 1100 * v, 700, 0.12); this.tone(t, 0.1, 'square', 160, 70, 0.15); break;
      case 'pickup': this.tone(t, 0.09, 'triangle', 880, 900, 0.2); this.tone(t + 0.08, 0.16, 'triangle', 1320, 1340, 0.2); break;
      // 希爾文：俯衝風聲（由低到高再回落）、振翅（低沉布面拍擊）、停棲低鳴（咕嚕）
      case 'syl-whoosh': this.burst(t, 1.6, 'bandpass', 500 * v, 1.2, 0.35, 5); this.burst(t + 1.1, 1.0, 'bandpass', 2200 * v, 1.5, 0.25, 0.35); break;
      case 'syl-flap': for (let i = 0; i < 3; i++) { this.burst(t + i * 0.32, 0.14, 'lowpass', 420 * v, 0.7, 0.45, 0.6); this.tone(t + i * 0.32, 0.1, 'sine', 90 * v, 60, 0.12); } break;
      case 'syl-call': this.tone(t, 0.5, 'triangle', 170 * v, 120, 0.18); this.tone(t + 0.55, 0.22, 'triangle', 150 * v, 135, 0.14); this.tone(t + 0.82, 0.22, 'triangle', 150 * v, 130, 0.12); break;
      case 'click': this.tone(t, 0.035, 'square', 1500, 1200, 0.07); break;
    }
    this.count++; return true;
  }
}

// 腳步地面：水中、石面（城鎮鋪面、迴廊、石窟）或草地
export function stepSurface(nodeId, inWater) {
  if (inWater) return 'step-water';
  return ['nidrat', 'passage', 'grotto', 'sluice', 'hall'].includes(nodeId) ? 'step-stone' : 'step-grass';
}
