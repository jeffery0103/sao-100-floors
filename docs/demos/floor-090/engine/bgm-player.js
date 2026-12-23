/**
 * 第 90 層《蒼穹迴廊》— 城鎮漫遊組曲 BGM 隨機無縫輪播控制器
 *
 * 曲庫為 3 首統一 D 小調、平緩動態上限與環境長音收尾的純器樂城鎮組曲：
 *   1. hearthside_vigil.ogg
 *   2. before_the_first_snow.ogg
 *   3. before_the_deep_snow.ogg
 *
 * 設計重點：
 * - Fisher–Yates 隨機洗牌（避免相鄰重複播放同一首）；
 * - 雙 HTMLAudioElement 緩衝交替 ＋ 2.5s 首尾交叉淡入淡出（Crossfade），確保零硬切斷點；
 * - 首次使用者互動自動解鎖播放，同步連動 main.js 之 audioState ({ muted, ambientVol }) 與 visibilitychange 暫停；
 * - 刻意壓平背景混音比例（預設基準增益 0.34），為 winter-audio.js 三材質腳步聲與地標空間音效保留清晰聽覺空間。
 */

const BGM_BASE = new URL('../audio/bgm/', import.meta.url);
const BGM_TRACKS = [
  { id: 'hearthside-vigil', file: 'hearthside_vigil.ogg', title: 'Hearthside Vigil' },
  { id: 'before-first-snow', file: 'before_the_first_snow.ogg', title: 'Before the First Snow' },
  { id: 'before-deep-snow', file: 'before_the_deep_snow.ogg', title: 'Before the Deep Snow' }
];

const CROSSFADE_SEC = 2.5;
const BASE_BGM_GAIN = 0.34;

export function createFloor090BgmPlayer(audioState) {
  let unlocked = false;
  let disposed = false;
  let fading = false;
  let pendingCrossfade = false;
  let retryCooldown = 0;
  let fadeElapsed = 0;
  let pageHidden = document.hidden;
  let currentTrack = null;

  // 雙播放器交替執行 Crossfade，串流解碼零阻塞主線程記憶體
  const slots = [new Audio(), new Audio()];
  for (const el of slots) {
    el.preload = 'auto';
    el.loop = false;
    el.volume = 0;
  }
  let activeIdx = 0;
  let queue = [];
  let lastTrackId = null;

  function refillQueue() {
    const arr = BGM_TRACKS.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.length > 1 && lastTrackId && arr[0].id === lastTrackId) {
      [arr[0], arr[1]] = [arr[1], arr[0]];
    }
    queue = arr;
  }

  function nextTrack() {
    if (queue.length === 0) refillQueue();
    const t = queue.shift();
    lastTrackId = t.id;
    return t;
  }

  function targetVolume() {
    if (disposed || pageHidden || audioState?.muted) return 0;
    const userVol = Math.max(0, Math.min(1, audioState?.ambientVol ?? 0.8));
    return Math.max(0, Math.min(1, userVol * BASE_BGM_GAIN));
  }

  function startInitialTrack() {
    if (disposed || currentTrack) return;
    const track = nextTrack();
    currentTrack = track;
    const el = slots[activeIdx];
    el.src = new URL(track.file, BGM_BASE).href;
    el.currentTime = 0;
    el.volume = 0;
    fading = true;
    fadeElapsed = 0;
    el.play().catch(() => {
      // 瀏覽器阻擋自動播放時待下次互動重試
      unlocked = false;
      currentTrack = null;
      fading = false;
    });
  }

  function beginCrossfade() {
    if (disposed || fading || pendingCrossfade || retryCooldown > 0) return;
    pendingCrossfade = true;
    const track = nextTrack();
    const nextIdx = 1 - activeIdx;
    const inEl = slots[nextIdx];
    inEl.src = new URL(track.file, BGM_BASE).href;
    inEl.currentTime = 0;
    inEl.volume = 0;
    inEl.play().then(() => {
      pendingCrossfade = false;
      retryCooldown = 0;
      if (disposed) return;
      activeIdx = nextIdx;
      currentTrack = track;
      fading = true;
      fadeElapsed = 0;
    }).catch(() => {
      pendingCrossfade = false;
      retryCooldown = 4.0;
      // 忽略背景分頁或自動播放受阻，冷卻 4s 後再試避免高頻請求風暴
    });
  }

  function unlock() {
    if (disposed || unlocked) return;
    unlocked = true;
    if (!currentTrack) {
      startInitialTrack();
    } else if (!pageHidden && slots[activeIdx].paused) {
      slots[activeIdx].play().catch(() => {});
    }
  }

  function onVisibilityChange() {
    pageHidden = document.hidden;
    if (pageHidden) {
      for (const el of slots) {
        if (!el.paused) el.pause();
      }
    } else if (unlocked && !disposed && currentTrack && !audioState?.muted) {
      slots[activeIdx].play().catch(() => {});
    }
  }

  function onFirstGesture() {
    unlock();
  }

  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  function update(dt) {
    if (disposed || !unlocked || !currentTrack) return;
    if (retryCooldown > 0) {
      retryCooldown = Math.max(0, retryCooldown - Math.min(Math.max(dt, 0), 0.25));
    }
    const cur = slots[activeIdx];
    const prev = slots[1 - activeIdx];
    const tv = targetVolume();

    if (pageHidden || audioState?.muted) {
      cur.volume = 0;
      prev.volume = 0;
      return;
    }

    if (fading) {
      fadeElapsed += Math.min(Math.max(dt, 0), 0.25);
      const t = Math.min(1, fadeElapsed / CROSSFADE_SEC);
      // 等功率柔和曲線（sin / cos）讓交叉淡入淡出音量平穩無凹陷
      const inGain = Math.sin(t * Math.PI * 0.5);
      const outGain = Math.cos(t * Math.PI * 0.5);
      cur.volume = tv * inGain;
      if (!prev.paused) prev.volume = tv * outGain;
      if (t >= 1) {
        fading = false;
        prev.pause();
        prev.currentTime = 0;
        prev.volume = 0;
      }
    } else {
      cur.volume = tv;
      // 提前於曲終前 2.5s 觸發下一首隨機曲目交叉淡入淡出
      if (Number.isFinite(cur.duration) && cur.duration > CROSSFADE_SEC + 4.0) {
        const remain = cur.duration - cur.currentTime;
        if (remain <= CROSSFADE_SEC) {
          beginCrossfade();
        }
      } else if (cur.ended) {
        beginCrossfade();
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    for (const el of slots) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
  }

  return {
    unlock,
    update,
    dispose,
    getState: () => ({
      unlocked,
      trackId: currentTrack?.id ?? null,
      title: currentTrack?.title ?? null,
      trackCount: BGM_TRACKS.length,
      crossfadeSec: CROSSFADE_SEC
    })
  };
}
