// 區域配樂：audio/*.ogg 循環播放，換區交叉淡化；第一次使用者操作後才開始；可靜音（記在 localStorage）。
export const TRACKS = {
  town: 'niedelat-town', forest: 'forest', lake: 'lantern-lake-night', cave: 'stone-cave',
  boss1: 'trihead-phase-1', boss2: 'trihead-phase-2',
};
export function zoneTrack(nodeId) {
  if (nodeId === 'nidrat') return 'town';
  if (['shroud', 'bounty', 'maze'].includes(nodeId)) return 'forest';
  if (['lake', 'passage'].includes(nodeId)) return 'lake';
  return 'cave';
}

const KEY = 'f085.mute';
const VOL = 0.5, FADE = 1.6;

export class Music {
  constructor(btn) {
    this.btn = btn; this.els = {}; this.want = null; this.started = false;
    try { this.muted = localStorage.getItem(KEY) === '1'; } catch { this.muted = false; }
    this.paint();
    btn?.addEventListener('click', () => this.setMute(!this.muted));
    const go = () => { this.started = true; this.apply(); removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
    addEventListener('pointerdown', () => { if (this.blocked) this.apply(); }, true); // 播放受阻：下次互動再試
  }
  paint() { if (this.btn) { this.btn.setAttribute('aria-pressed', String(this.muted)); this.btn.textContent = this.muted ? '音樂 關' : '音樂 開'; } }
  setMute(m) { this.muted = m; try { localStorage.setItem(KEY, m ? '1' : '0'); } catch {} this.paint(); this.apply(); }
  el(k) {
    if (!this.els[k]) { const a = new Audio(`./audio/${TRACKS[k]}.ogg`); a.loop = true; a.preload = 'none'; a.volume = 0; this.els[k] = a; }
    return this.els[k];
  }
  duck(sec) { this.duckT = sec; }
  play(k) { if (k !== this.want) { this.want = k; this.apply(); } }
  apply() {
    if (!this.started || this.muted) { for (const a of Object.values(this.els)) a.pause(); return; }
    this.blocked = false; // 切曲或使用者互動時才重試播放
    if (this.want) { const a = this.el(this.want); if (a.paused) this.tryPlay(a); }
  }
  tryPlay(a) { if (this.blocked) return; this.blocked = true; a.play().then(() => { this.blocked = false; }, () => {}); }
  // 每幀：目標曲目音量淡入，其餘淡出
  update(dt) {
    if (this.duckT > 0) this.duckT -= dt;
    if (!this.started || this.muted) return;
    for (const [k, a] of Object.entries(this.els)) {
      const target = k === this.want ? VOL * ((this.duckT || 0) > 0 ? 0.708 : 1) : 0; // 希爾文首次俯衝：配樂降 3 dB
      const v = a.volume + Math.sign(target - a.volume) * Math.min(Math.abs(target - a.volume), (VOL / FADE) * dt);
      a.volume = Math.max(0, Math.min(1, v));
      if (target === 0 && a.volume === 0 && !a.paused) a.pause();
      if (target > 0 && a.paused) this.tryPlay(a);
    }
  }
}
