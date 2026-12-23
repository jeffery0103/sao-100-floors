// 配樂與音效（FR-11，接入索引 S09）。全部是本層原創的合成樂譜（audio/music、audio/sfx），載入時用共用 synth 渲染。
// 頁面剛開時不出聲：第一次按「開始」才建立 AudioContext 並 unlock 配樂。
import { BgmCrossfader } from '../../../shared/audio/bgm-player.js';
import { check, renderTrack, renderEffect, encodeWav } from '../../../shared/audio/synth/synth.mjs';

export const TRACKS = { oath: 'f093-oath', shade: 'f093-shade', night: 'f093-night' };   // 第一、二、三條血
export const BAR_TRACK = ['oath', 'shade', 'night'];
// 規則事件與招式用到的音效。檔名是 audio/sfx/<名稱>.json，id 是 f093-<名稱>
export const SFX = ['echo', 'scatter', 'sweep', 'embrace', 'bind', 'unbind', 'shadow', 'bare', 'refuse', 'wing', 'salute', 'petal', 'dash', 'roots',
  'rush', 'burst', 'beat', 'glint', 'strike', 'gust', 'swing', 'dodge', 'block', 'chop', 'strong', 'skill', 'skill-hit', 'link', 'guard', 'parry',
  'hurt', 'switch', 'dim', 'cut', 'root', 'sleep', 'wake', 'win', 'lose', 'step', 'step-last'];

const here = p => new URL(p, import.meta.url);
async function json(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }
// 一次最多 n 個請求：共用驗收腳本的本機伺服器連線佇列只有 5，一次發 40 多個會被重置
async function pool(list, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]); } })); return out; }

// onError(訊息)：校驗或載入失敗時呼叫一次，遊戲照常進行
export async function createSound({ volume = 70, muted = false, onError = () => {} } = {}) {
  const urls = {}, effects = {}, made = [];
  let vol = volume, mute = muted, ac = null, out = null, intensity = 1, track = null;
  const [tracks, fx] = await Promise.all([
    pool(Object.entries(TRACKS), 3, async ([k, id]) => [k, await json(here(`./music/${id}.json`))]),
    pool(SFX, 3, async n => [n, await json(here(`./sfx/${n}.json`))]),
  ]).catch(e => { onError(String(e.message || e)); return [[], []]; });
  for (const [k, t] of tracks) {
    const errs = check(t); if (errs.length) { onError(`${t.id}: ${errs[0]}`); continue; }
    const r = renderTrack(t), url = URL.createObjectURL(new Blob([encodeWav(r.samples, r.sampleRate)], { type: 'audio/wav' }));
    urls[k] = url; made.push(url);
  }
  for (const [n, e] of fx) { const errs = check(e); if (errs.length) onError(`${e.id}: ${errs[0]}`); else effects[n] = renderEffect(e); }
  const bgm = new BgmCrossfader({ tracks: urls, defaultVolume: .5, pauseWhenHidden: true, onFallback: id => onError(`music ${id}`) });
  bgm.setMasterVolume(vol / 100, 0); bgm.setMuted(mute, 0);
  const buffers = {};
  const buffer = n => { const r = effects[n]; if (!r || !ac) return null; if (!buffers[n]) { const b = ac.createBuffer(1, r.samples.length, r.sampleRate); b.copyToChannel(r.samples, 0); buffers[n] = b; } return buffers[n]; };
  return {
    // 第一次使用者操作時呼叫
    unlock() {
      if (!ac) { try { ac = new AudioContext(); out = ac.createGain(); out.connect(ac.destination); } catch { ac = null; } }
      ac?.resume(); out && (out.gain.value = mute ? 0 : vol / 100); bgm.unlock();
    },
    // pan：-1 左到 1 右；rate：播放速度（也改音高）
    sfx(n, { pan = 0, rate = 1, gain = 1 } = {}) {
      const b = buffer(n); if (!b || mute || vol <= 0) return;
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
      let node = s.connect(g); if (pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
      node.connect(out); s.start();
    },
    play(k) { if (track === k || !urls[k]) return; track = k; bgm.play(k); },
    stop() { track = null; bgm.stop(); },
    intensity(v, ms = 300) { intensity = v; bgm.setIntensity(v, ms); },
    setVolume(v) { vol = v; bgm.setMasterVolume(v / 100); if (out) out.gain.value = mute ? 0 : v / 100; },
    setMuted(m) { mute = m; bgm.setMuted(m); if (out) out.gain.value = m ? 0 : vol / 100; },
    state() { return { track, intensity, volume: vol, muted: mute }; },
    dispose() { bgm.destroy(); for (const u of made) URL.revokeObjectURL(u); ac?.close(); },
  };
}
