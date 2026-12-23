// WebAudio player for the docs/shared/audio/synth score format (tracks and effects).
// synth.mjs is the reference: envelope, note timing, loop window and filter maths below follow it, keep them in step.
// Differences from its offline render: no per-score peak normalisation (a master limiter stands in), and a noise
// instrument is filtered through the same one-pole lowpass but fed from a random buffer, not its seeded hash.
import {check} from '../../shared/audio/synth/synth.mjs';

const GESTURES = ['click', 'pointerdown', 'keydown', 'touchend', 'touchstart'];   // same set as shared/audio/bgm-player.js
const LOOKAHEAD_S = 2, TICK_MS = 250, CUT_RAMP_S = 0.01, CUT_RETURN_S = 0.06, NOISE_S = 2;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

/** Envelope level at `t` seconds into a note held for `hold` seconds (synth.mjs envelopeAt). */
export function envelopeAt(t, hold, env){
  if (t < 0 || t >= hold + env.release) return 0;
  if (t < env.attack) return env.attack === 0 ? 1 : t / env.attack;
  if (t < env.attack + env.decay) return 1 + (env.sustain - 1) * (t - env.attack) / Math.max(env.decay, 1e-9);
  if (t < hold) return env.sustain;
  return env.sustain * Math.max(0, 1 - (t - hold) / Math.max(env.release, 1e-9));
}

/** Put the envelope on a gain AudioParam from context time t0. */
export function shape(param, t0, hold, env, peak){
  const at = t => envelopeAt(t, hold, env) * peak;
  param.setValueAtTime(at(0), t0);
  for (const b of [env.attack, env.attack + env.decay]) if (b > 0 && b < hold) param.linearRampToValueAtTime(at(b), t0 + b);
  param.linearRampToValueAtTime(at(hold - 1e-9), t0 + hold);
  param.setValueAtTime(env.sustain * peak, t0 + hold);   // the reference jumps to sustain at note end, even mid-attack
  param.linearRampToValueAtTime(0, t0 + hold + env.release);
}

/** The notes of one loop pass of a track, in seconds from the loop start, plus the pass length (synth.mjs renderTrack). */
export function trackPass(track){
  const beatsPerBar = track.timeSignature[0] * 4 / track.timeSignature[1], beatS = 60 / track.bpm;
  const noLoop = track.loop?.enabled === false;
  const from = noLoop ? 0 : track.loop.startBeat, to = noLoop ? track.bars * beatsPerBar : track.loop.endBeat;
  const notes = [];
  for (const voice of track.voices) voice.sequence.forEach((name, bar) => {
    if (name === null) return;
    for (const [beat, midi, beats, vel] of track.patterns[name]){
      const start = bar * beatsPerBar + beat;
      if (start < from || start >= to) continue;   // notes never cross a bar line and the loop sits on bar lines, so none straddle its edge
      notes.push({stem: voice.stem, inst: track.instruments[voice.instrument], at: (start - from) * beatS, hz: hz(midi), hold: beats * beatS, vel});
    }
  });
  return {seconds: (to - from) * beatS, notes};
}

/** Start times of every pass that begins before `now + look`, counted from pass k0 so they never drift. */
export function passStarts(t0, seconds, k0, now, look){
  const starts = [];
  for (let k = k0; t0 + k * seconds < now + look; k++) starts.push(t0 + k * seconds);
  return starts;
}

export async function loadScore(url){
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ': HTTP ' + res.status);
  const data = await res.json(), errors = check(data);
  if (errors.length) throw new Error(url + ': ' + errors.join('; '));
  return data;
}

export function createSynthPlayer({onError}){
  const ctx = new AudioContext();
  const limiter = ctx.createDynamicsCompressor(), master = ctx.createGain(), quiet = ctx.createGain(), bus = ctx.createGain();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.1;
  bus.connect(quiet); quiet.connect(master); master.connect(limiter); limiter.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_S, ctx.sampleRate);
  for (let c = noise.getChannelData(0), i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1;

  // Autoplay: while the context is not running, the next gesture resumes it (bgm-player.js does the same for <audio>).
  const unlock = () => { if (ctx.state !== 'running') ctx.resume().catch(onError); };
  const bind = on => GESTURES.forEach(e => on ? addEventListener(e, unlock, {passive: true, capture: true}) : removeEventListener(e, unlock, {capture: true}));
  ctx.addEventListener('statechange', () => bind(ctx.state !== 'running'));
  bind(ctx.state !== 'running'); unlock();

  const noiseSource = (start, stop) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    s.start(start, Math.random() * (NOISE_S - 0.1)); s.stop(stop);
    return s;
  };
  const oscillator = (type, start, stop) => { const o = ctx.createOscillator(); o.type = type; o.start(start); o.stop(stop); return o; };

  function scheduleNote(n, t0, out, seconds){   // out: the node of this note's stem
    const {inst} = n, start = t0 + n.at, stop = t0 + Math.min(n.at + n.hold + inst.envelope.release, seconds);
    const g = ctx.createGain(); shape(g.gain, start, n.hold, inst.envelope, inst.gain * n.vel); g.connect(out);
    if (inst.waveform === 'noise'){
      const a = 1 - Math.exp(-2 * Math.PI * Math.min(inst.filterHz, ctx.sampleRate * 0.45) / ctx.sampleRate);   // synth.mjs one-pole
      const lp = ctx.createIIRFilter([a], [1, -(1 - a)]);
      noiseSource(start, stop).connect(lp); lp.connect(g);
    } else {
      const o = oscillator(inst.waveform, start, stop); o.frequency.value = n.hz; o.connect(g);
    }
  }

  function scheduleLayer(fx, layer, t0, out){
    const start = t0 + layer.start, end = start + layer.duration, stop = end + layer.envelope.release, f = layer.frequency, flt = layer.filter;
    const src = layer.source === 'noise' ? noiseSource(start, stop) : oscillator(layer.waveform, start, stop);
    if (layer.source === 'oscillator'){
      src.frequency.setValueAtTime(f.from, start);
      src.frequency[f.curve === 'exponential' ? 'exponentialRampToValueAtTime' : 'linearRampToValueAtTime'](f.to, end);
    }
    const biquad = ctx.createBiquadFilter(), shelf = flt.type === 'lowpass' || flt.type === 'highpass';
    biquad.type = flt.type;
    biquad.Q.value = shelf ? 20 * Math.log10(flt.q) : flt.q;   // WebAudio lowpass/highpass Q is in dB; the reference's is linear
    biquad.frequency.setValueAtTime(flt.from, start); biquad.frequency.linearRampToValueAtTime(flt.to, end);
    const g = ctx.createGain();   // the reference bandpass peaks at gain q, WebAudio's at 1
    shape(g.gain, start, layer.duration, layer.envelope, layer.gain * fx.gain * (flt.type === 'bandpass' ? flt.q : 1));
    src.connect(biquad); biquad.connect(g); g.connect(out);
  }

  /** Repeat `pass.schedule(t0, node)` back to back, always a little ahead of the clock. `node(stem)` is where a voice tagged `stem` plugs in.
   *  Returns {stop(fadeS), setStems(names|null, fadeS)}: only the named stems sound (null = all). */
  function loop(pass, fadeS, level = 1, only = null){
    const out = ctx.createGain(), t0 = ctx.currentTime + 0.05, stems = {};
    out.gain.setValueAtTime(0, ctx.currentTime); out.gain.linearRampToValueAtTime(level, ctx.currentTime + fadeS); out.connect(bus);
    const node = name => {
      if (name === undefined) return out;
      if (!stems[name]){ stems[name] = ctx.createGain(); stems[name].gain.value = !only || only.includes(name) ? 1 : 0; stems[name].connect(out); }
      return stems[name];
    };
    let k = 0;
    const fill = () => { for (const t of passStarts(t0, pass.seconds, k, ctx.currentTime, LOOKAHEAD_S)){ pass.schedule(t, node); k++; } };
    fill();
    const timer = setInterval(fill, TICK_MS);
    return {
      setStems(names, fade){
        only = names;
        for (const [name, g] of Object.entries(stems)) g.gain.setTargetAtTime(!only || only.includes(name) ? 1 : 0, ctx.currentTime, fade / 3);
      },
      stop(fade){
        clearInterval(timer);
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade);
        setTimeout(() => out.disconnect(), fade * 1000 + 100);
      }
    };
  }

  const trackLoop = track => { const p = trackPass(track); return {seconds: p.seconds, schedule: (t, node) => p.notes.forEach(n => scheduleNote(n, t, node(n.stem), p.seconds))}; };
  const effectLoop = fx => ({seconds: fx.duration, schedule: (t, node) => fx.layers.forEach(l => scheduleLayer(fx, l, t, node()))});

  let music = null;
  return {
    ctx,
    unlock,
    /** Master level 0..1. */
    setVolume: v => master.gain.setTargetAtTime(v, ctx.currentTime, 0.02),
    /** Which stems of the playing track sound (names from the score's voices[].stem; null = all), faded over fadeS. */
    setStems: (names, fadeS) => { if (music) music.setStems(names, fadeS); },
    /** Fade a track in with only `stems` sounding (null = all); any track already playing fades out over the same time, so this is also the crossfade. */
    playMusic(track, fadeS, stems = null){ const old = music; music = loop(trackLoop(track), fadeS, 1, stems); if (old) old.stop(fadeS); },
    stopMusic(fadeS){ if (music) music.stop(fadeS); music = null; },
    /** One-shot effect after `delayS`; a score with loop:true must go through playBed. */
    playEffect(fx, delayS = 0){ fx.layers.forEach(l => scheduleLayer(fx, l, ctx.currentTime + delayS, bus)); },
    /** Looping effect (ambience) at `level`. Returns {stop(fadeS)}. */
    playBed: (fx, fadeS, level = 1) => loop(effectLoop(fx), fadeS, level),
    async loadSample(url){
      const res = await fetch(url);
      if (!res.ok) throw new Error(url + ': HTTP ' + res.status);
      return ctx.decodeAudioData(await res.arrayBuffer());
    },
    playSample(buffer, {gain = 1, delayS = 0} = {}){
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buffer; g.gain.value = gain; s.connect(g); g.connect(bus); s.start(ctx.currentTime + delayS);
    },
    /** Everything (music, beds, effects, samples) goes silent for `seconds`, then comes back over a short ramp. */
    cut(seconds){
      const t = ctx.currentTime;
      quiet.gain.cancelScheduledValues(t); quiet.gain.setValueAtTime(quiet.gain.value, t);
      quiet.gain.linearRampToValueAtTime(0, t + CUT_RAMP_S); quiet.gain.setValueAtTime(0, t + seconds);
      quiet.gain.linearRampToValueAtTime(1, t + seconds + CUT_RETURN_S);
    }
  };
}
