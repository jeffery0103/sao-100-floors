// 在瀏覽器用 WebAudio 即時播放 synth 樂譜（格式見 README.md）。不碰 DOM、不依賴 three.js。
// `line()` 回傳 AudioContext，音效關閉時回傳 null；`scores` 是 { id: 樂譜 }，可在播放後才陸續補上。
const AHEAD = 0.6; // 提前排程的秒數

export const beatsPerBar = spec => spec.timeSignature[0] * 4 / spec.timeSignature[1];
export const loops = spec => spec.loop?.enabled !== false && Boolean(spec.loop);
export const lengthOf = spec => spec.bars * beatsPerBar(spec);
/** 不循環樂譜的秒數（循環樂譜回傳一輪的秒數）。 */
export const secondsOf = spec => lengthOf(spec) * 60 / spec.bpm;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

/** 從樂譜開頭算起，起點落在 [from, to) 拍內的音符；循環曲在 loop.endBeat 繞回 loop.startBeat。 */
export function notesIn(spec, from, to) {
  const bar = beatsPerBar(spec), looping = loops(spec);
  const end = looping ? spec.loop.endBeat : lengthOf(spec), start = looping ? spec.loop.startBeat : 0, span = end - start;
  const notes = [];
  for (const voice of spec.voices) {
    for (let at = Math.floor(from / bar) * bar; at < to; at += bar) {
      if (!looping && at >= end) break;
      const inScore = looping && at >= end ? start + (at - start) % span : at;
      const pattern = spec.patterns[voice.sequence[Math.floor(inScore / bar)]] ?? [];
      for (const [inBar, midi, length, velocity] of pattern) {
        const beat = at + inBar;
        if (beat >= from && beat < to) notes.push({ beat, hz: hz(midi), length, velocity, instrument: voice.instrument, pan: voice.pan });
      }
    }
  }
  return notes.sort((a, b) => a.beat - b.beat);
}

const noises = new WeakMap();
function noiseOf(context) {
  if (!noises.has(context)) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(context, buffer);
  }
  return noises.get(context);
}

function scheduleNote(context, track, { beat, hz: freq, length, velocity, instrument, pan }) {
  const { spec } = track, inst = spec.instruments[instrument];
  const { attack, decay, sustain, release } = inst.envelope;
  const t = track.zero + beat * 60 / spec.bpm, hold = Math.max(attack + decay, length * 60 / spec.bpm);
  if (t + hold + release < context.currentTime) return;
  const noise = inst.waveform === 'noise', top = inst.gain * velocity, gain = context.createGain();
  const osc = noise ? Object.assign(context.createBufferSource(), { buffer: noiseOf(context), loop: true }) : context.createOscillator();
  if (!noise) { osc.type = inst.waveform; osc.frequency.value = freq; }
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(top, t + attack);
  gain.gain.linearRampToValueAtTime(top * sustain, t + attack + decay);
  gain.gain.setValueAtTime(top * sustain, t + hold);
  gain.gain.linearRampToValueAtTime(0, t + hold + release);
  let node = osc;
  if (noise || inst.filterHz) {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = inst.filterHz ?? 8000;
    node = osc.connect(filter);
  }
  node = node.connect(gain);
  if (pan !== undefined && context.createStereoPanner) {
    const p = context.createStereoPanner();
    p.pan.value = pan;
    node = node.connect(p);
  }
  node.connect(track.bus);
  osc.start(t);
  osc.stop(t + hold + release + 0.02);
}

/**
 * 單軌播放器：同一時間只播一首，換曲時舊曲淡出、新曲淡入。
 * @param {() => AudioContext|null} line
 * @param {Record<string, object>} scores
 * @param {{ out?: (context: AudioContext) => AudioNode }} [options] 輸出節點，預設 context.destination
 */
export function createScorePlayer(line, scores, { out = context => context.destination } = {}) {
  let now = null;
  function fadeOut(track, t, seconds) {
    track.bus.gain.cancelScheduledValues(t);
    track.bus.gain.setValueAtTime(track.bus.gain.value, t);
    track.bus.gain.linearRampToValueAtTime(0, t + seconds);
    setTimeout?.(() => track.bus.disconnect?.(), (seconds + 1) * 1000);
  }
  return {
    get playing() { return now?.id ?? null; },
    /** 不循環的曲子最後一個音結束後為 true。 */
    get finished() { return Boolean(now && !now.loops && now.done); },
    /** 播放 `id`；舊曲以 `out` 秒淡出、新曲以 `fade` 秒淡入。同一首重複呼叫不會重頭播。 */
    play(id, { fade = 2, out: outSeconds = fade, volume = 1 } = {}) {
      const context = line(), spec = scores[id];
      if (!context || !spec) return false;
      if (now?.id === id) return true;
      const t = context.currentTime;
      if (now) fadeOut(now, t, outSeconds);
      const bus = context.createGain();
      bus.gain.setValueAtTime(0, t);
      bus.gain.linearRampToValueAtTime(volume, t + fade);
      bus.connect(out(context));
      now = { id, spec, bus, zero: t + 0.05, upto: 0, loops: loops(spec), done: false };
      return true;
    },
    stop(fade = 2) {
      const context = line();
      if (now && context) fadeOut(now, context.currentTime, fade);
      now = null;
    },
    /** 每幀呼叫，排程接下來 AHEAD 秒內的音符。 */
    update() {
      const context = line();
      if (!context || !now) return;
      const { spec } = now, beat = (context.currentTime - now.zero) * spec.bpm / 60, upto = beat + AHEAD * spec.bpm / 60;
      if (upto > now.upto) {
        for (const n of notesIn(spec, now.upto, upto)) scheduleNote(context, now, n);
        now.upto = upto;
      }
      if (!now.loops && beat > lengthOf(spec) + 2) now.done = true;
    },
  };
}
