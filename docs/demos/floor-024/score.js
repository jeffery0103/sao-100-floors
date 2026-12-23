// Plays the scores in floors/floor-024/music/*.json (format: music/README.md) through the page's audio context.
// `notesIn` is plain arithmetic on a score; `createScore` turns notes into oscillators a little ahead of the clock.
import { softEnvelope, panOf, mixSettings, mixChain, panTo } from './mix.js';
const ahead = .6; // seconds scheduled in advance

export const beatsPerBar = spec => spec.timeSignature[0]*4/spec.timeSignature[1];
export const loops = spec => spec.loop?.enabled !== false && Boolean(spec.loop);
export const lengthOf = spec => spec.bars*beatsPerBar(spec);
const hz = midi => 440*2**((midi-69)/12);

// Every note that starts in [from, to) beats counted from the start of the track, as {beat, hz, length, velocity, instrument}.
// A looping score goes round at its loop end (and returns to its loop start); a short phrase ends after its last bar.
export function notesIn(spec, from, to) {
  const bar = beatsPerBar(spec), end = loops(spec) ? spec.loop.endBeat : lengthOf(spec), start = loops(spec) ? spec.loop.startBeat : 0, span = end-start;
  const notes = [];
  for (const voice of spec.voices) {
    for (let at = Math.floor(from/bar)*bar; at < to; at += bar) {
      // The beat inside the score this stretch of the clock plays.
      const score = loops(spec) && at >= end ? start+(at-start)%span : at;
      if (!loops(spec) && at >= end) break;
      const pattern = spec.patterns[voice.sequence[Math.floor(score/bar)]] ?? [];
      for (const [inBar,midi,length,velocity] of pattern) {
        const beat = at+inBar;
        if (beat >= from && beat < to) notes.push({beat,hz:hz(midi),length,velocity,instrument:voice.instrument,...(voice.pan !== undefined && {pan:voice.pan})});
      }
    }
  }
  return notes.sort((a,b) => a.beat-b.beat);
}

const noises = new WeakMap();
function noise(context) {
  if (!noises.has(context)) {
    const buffer = context.createBuffer(1,context.sampleRate,context.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1;
    noises.set(context,buffer);
  }
  return noises.get(context);
}

// `line()` gives the AudioContext, or null while sound is off.
export function createScore(line, scores) {
  let now = null;
  function note(context, track, {beat,hz,length,velocity,instrument,pan},spec) {
    const inst = spec.instruments[instrument], t = track.zero+beat*60/spec.bpm, long = length*60/spec.bpm;
    // A score with `mix` is in the refined format, whose renderer softens every envelope.
    const {attack,decay,sustain,release} = spec.mix ? softEnvelope(inst.envelope) : inst.envelope;
    if (t+long+release < context.currentTime) return;
    const unpitched = inst.waveform === 'noise', gain = context.createGain(), top = inst.gain*velocity, hold = Math.max(attack+decay,long);
    // Percussion and rain are noise, coloured by the pitch; the rest are oscillators.
    const osc = unpitched ? Object.assign(context.createBufferSource(),{buffer:noise(context),loop:true}) : context.createOscillator();
    if (!unpitched) {
      osc.type = inst.waveform;
      osc.frequency.value = hz;
    }
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(top,t+attack);
    gain.gain.linearRampToValueAtTime(top*sustain,t+attack+decay);
    gain.gain.setValueAtTime(top*sustain,t+hold);
    gain.gain.linearRampToValueAtTime(0,t+hold+release);
    let chain = osc;
    if (unpitched) {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = Math.min(inst.filterHz ?? 8000,Math.max(300,hz*8));
      filter.Q.value = .7;
      chain = osc.connect(filter);
    } else if (inst.filterHz) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = inst.filterHz;
      chain = osc.connect(filter);
    }
    chain.connect(gain).connect(panTo(context,panOf(inst.pan,pan),track.bus));
    osc.start(t);
    osc.stop(t+hold+release+.02);
  }
  return {
    get playing() { return now?.id ?? null; },
    // The track is over when it was a phrase that does not loop and its last note has died away.
    get finished() { return Boolean(now && !now.loops && now.done); },
    // Starts `id`; the one before fades out over `out` seconds, the new one fades in over `fade`. Playing the same id again does nothing.
    play(id, {fade = 2,out = fade,volume = 1} = {}) {
      const context = line(), spec = scores[id];
      if (!context || !spec) return false;
      if (now?.id === id) return true;
      const t = context.currentTime;
      if (now) {
        now.bus.gain.cancelScheduledValues(t);
        now.bus.gain.setValueAtTime(now.bus.gain.value,t);
        now.bus.gain.linearRampToValueAtTime(0,t+out);
      }
      const bus = context.createGain();
      bus.gain.setValueAtTime(0,t);
      bus.gain.linearRampToValueAtTime(volume,t+fade);
      bus.connect(mixChain(context,mixSettings(spec.mix,'music'),context.musicOut ?? context.destination));
      now = {id,spec,bus,zero:t+.05,upto:0,loops:loops(spec),done:false};
      return true;
    },
    stop(fade = 2) {
      const context = line();
      if (!now || !context) { now = null; return; }
      const t = context.currentTime;
      now.bus.gain.cancelScheduledValues(t);
      now.bus.gain.setValueAtTime(now.bus.gain.value,t);
      now.bus.gain.linearRampToValueAtTime(0,t+fade);
      now = null;
    },
    // Schedules the next stretch of notes. Call it every frame.
    update() {
      const context = line();
      if (!context || !now) return;
      const {spec} = now, beat = (context.currentTime-now.zero)*spec.bpm/60, upto = beat+ahead*spec.bpm/60;
      if (upto > now.upto) {
        for (const n of notesIn(spec,now.upto,upto)) note(context,now,n,spec);
        now.upto = upto;
      }
      if (!now.loops && beat > lengthOf(spec)+2) now.done = true;
    }
  };
}
