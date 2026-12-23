// 風聲（即時合成，依 environment.yaml 的 4–9 m/s）、腳步、起跳落地與背景音樂。
// MIT. ai_assisted: true, human_reviewed: false
import { BgmCrossfader } from '../../../shared/audio/bgm-player.js';
const F1 = '../floor-001/audio/';
const FILES = {
  metal: [1, 2, 3].map((i) => `${F1}sfx/global/footstep-metal-0${i}.ogg`),
  stone: [1, 2, 3].map((i) => `${F1}sfx/global/footstep-stone-0${i}.ogg`)
};

export function createAudio() {
  let ac = null, master, wind, windF, edge, rumble, tone, ready = false, n = 0, vol = { sfx: .8, music: .5 }, muted = false, track = null;
  const buf = {};
  let music = null;
  async function start() {
    if (ac) { ac.resume?.(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.connect(ac.destination);
    const noise = (pink) => {
      const b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = b.getChannelData(0);
      let l = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = pink ? l * .97 + w * .16 : w; d[i] = pink ? l : w * .6; }
      const s = ac.createBufferSource();
      s.buffer = b; s.loop = true; s.start();
      return s;
    };
    const bq = (type, f, q = 1) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const amp = () => { const g = ac.createGain(); g.gain.value = 0; return g; };
    const white = noise(false), pink = noise(true);
    tone = bq('lowpass', 16000);
    tone.connect(master);
    rumble = amp(); wind = amp(); edge = amp();
    windF = bq('bandpass', 420, 2.2);
    pink.connect(bq('lowpass', 170)).connect(rumble).connect(tone);
    white.connect(windF).connect(wind).connect(tone);
    [262, 392, 588, 880].forEach((f, i) => { const g = ac.createGain(); g.gain.value = .30 - i * .05; white.connect(bq('bandpass', f, 22)).connect(g).connect(edge); });
    edge.connect(tone);
    music = new BgmCrossfader({ tracks: { town: `${F1}bgm-teleport-plaza.ogg`, plain: `${F1}floor-001-emerald-plains.ogg` }, defaultVolume: .45 });               // 基準音量；滑桿只走 setMasterVolume
    music.unlock();
    apply();
    ready = true;
    if (track) music.play(track);
    const load = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.arrayBuffer(); }).then((b) => ac.decodeAudioData(b));
    await Promise.all(Object.entries(FILES).map(async ([k, us]) => { buf[k] = await Promise.all(us.map(load)); }));
  }
  function apply() {
    if (!ac) return;
    master.gain.setTargetAtTime(muted ? 0 : vol.sfx, ac.currentTime, .05);
    music?.setMasterVolume(vol.music);
    music?.setMuted(muted);
  }
  function hit(set, gain, rate, when = 0) {
    const l = buf[set];
    if (!ready || !l) return;
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = l[n++ % l.length];
    s.playbackRate.value = rate * (1 + (Math.random() - .5) * .08);
    g.gain.value = gain;
    s.connect(g).connect(master);
    s.start(ac.currentTime + when);
  }
  return {
    start,
    get ready() { return ready; },
    setVolumes(v) { vol = { ...vol, ...v }; apply(); },
    setMuted(m) { muted = m; apply(); },
    step(surface, mode, inside) { hit(surface, (mode === 'sprint' ? .55 : mode === 'walk' ? .24 : .40) * (inside ? 1.25 : 1), mode === 'sprint' ? 1.06 : .97); },
    jump(surface) { hit(surface, .22, 1.25); },
    land(surface, v) { const k = Math.min(1, v / 10); hit(surface, .35 + .5 * k, .82); hit(surface, .25 * k, .7, .03); },
    /** ms：風速；shelter：0 迎風、1 室內或屋簷下；edgeK：靠近鋼緣 */
    wind(ms, shelter, edgeK) {
      if (!ready) return;
      const w = Math.max(.05, (ms - 2.5) / 7), t = ac.currentTime, k = 1 - .72 * shelter;
      rumble.gain.setTargetAtTime((.10 + .30 * w) * k, t, .3);
      wind.gain.setTargetAtTime((.03 + .16 * w) * k, t, .3);
      edge.gain.setTargetAtTime((.01 + .26 * w * edgeK) * k, t, .4);
      windF.frequency.setTargetAtTime(300 + 520 * w, t, .3);
      tone.frequency.setTargetAtTime(shelter > .6 ? 900 : 16000 - 9000 * shelter, t, .4);
    },
    music(id) { if (track === id) return; track = id; if (ready) music.play(id); },
    suspend(x) { if (ac) x ? ac.suspend() : ac.resume(); },
    dispose() { music?.destroy(); ac?.close(); ac = null; ready = false; }
  };
}
