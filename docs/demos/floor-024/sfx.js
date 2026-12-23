// Plays the synth descriptions in sfx/*.json (format: floors/floor-024/sfx/README.md) through the page's audio context.
// `line()` gives the AudioContext or null while sound is off. A missing file only means that sound stays silent.
// Everything in sfx/: interface and reward sounds, monster calls, the duel, story cues, footsteps by material and the zone beds.
import { mixSettings, mixChain, panOf, panTo } from './mix.js';

export const names = ['level-up','xp-gain','drop','pickup-common','pickup-rare','inventory-full',
  'quest-accept','quest-complete','event-reward-bell','quest-page','dialogue-start','dialogue-type','dialogue-skip','ferry-whistle','col-credit',
  'duel-countdown','duel-win','duel-lose',
  'crab-warn','crab-charge','perch-warn','perch-leap','wolf-growl','wolf-leap',
  'slime-warn','slime-slam','goblin-taunt','goblin-throw','guard-warn','guard-punch',
  ...['wood','stone','mud','water','grate','snow'].flatMap(m => [1,2,3].map(n => 'footstep-'+m+'-'+n)),
  'amb-lake-wave','amb-harbor-rope','amb-reeds','amb-sunken-drips','amb-sluice-flow','amb-plaza-crowd','amb-distant-bell','winter-chime'];
const spacing = {'xp-gain':.1,'pickup-common':.16,drop:.1}; // seconds between two plays of a stackable sound

export async function loadSfx(base = new URL('./sfx/',import.meta.url), fetcher = fetch) {
  const specs = {};
  await Promise.all(names.map(async name => {
    try { specs[name] = await (await fetcher(new URL(name+'.json',base))).json(); } catch { /* silent */ }
  }));
  return specs;
}

function noise(context) {
  const buffer = context.createBuffer(1,context.sampleRate,context.sampleRate), data = buffer.getChannelData(0);
  let seed = 12345;
  for (let i=0;i<data.length;i++) { seed = (seed*1664525+1013904223)>>>0; data[i] = seed/2147483648-1; }
  return buffer;
}

// Starts one description at `when` on `destination`. `pitch` scales every frequency. Returns the sources, so they can be stopped.
export function voice(context, spec, when, destination, buffer, pitch = 1) {
  const main = context.createGain(), nodes = [];
  main.gain.value = spec.gain;
  // `mix` (lowpass, echo, loudness target) as sfx/render.mjs applies it; absent, the description plays as it always did.
  main.connect(mixChain(context,mixSettings(spec.mix,spec.category),destination));
  for (const part of spec.layers) {
    const t = when+part.start, stop = t+part.duration, {attack,decay,sustain,release} = part.envelope;
    const source = part.source === 'noise' ? Object.assign(context.createBufferSource(),{buffer,loop:true}) : Object.assign(context.createOscillator(),{type:part.waveform});
    const gain = context.createGain(), body = Math.max(attack+decay,part.duration-release);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(part.gain,t+attack);
    gain.gain.linearRampToValueAtTime(part.gain*sustain,t+Math.min(attack+decay,body));
    gain.gain.setValueAtTime(part.gain*sustain,t+body);
    gain.gain.linearRampToValueAtTime(0,stop);
    let chain = source;
    if (part.source !== 'noise') {
      const {from,to,curve} = part.frequency;
      source.frequency.setValueAtTime(from*pitch,t);
      if (curve === 'exponential') source.frequency.exponentialRampToValueAtTime(to*pitch,stop);
      else source.frequency.linearRampToValueAtTime(to*pitch,stop);
    }
    if (part.filter) {
      const filter = Object.assign(context.createBiquadFilter(),{type:part.filter.type});
      filter.Q.value = part.filter.q ?? 1;
      filter.frequency.setValueAtTime(part.filter.from,t);
      filter.frequency.linearRampToValueAtTime(part.filter.to,stop);
      chain = chain.connect(filter);
    }
    chain.connect(gain).connect(panTo(context,panOf(part.pan),main));
    source.start(t);
    source.stop(stop+.02);
    nodes.push(source);
  }
  return nodes;
}

export function createSfx(line, specs) {
  const live = new Map(), last = new Map();
  let buffer = null;
  return {
    specs,
    // The noise every description shares.
    noise() { const context = line(); return context ? buffer ??= noise(context) : null; },
    // `pitch` scales the frequencies; `gain` scales the volume.
    play(id, {pitch = 1, gain = 1} = {}) {
      const context = line(), spec = specs[id];
      if (!context || !spec) return false;
      const now = context.currentTime;
      if (spec.stackable && now-(last.get(id) ?? -9) < (spacing[id] ?? .05)) return false;
      last.set(id,now);
      if (!spec.stackable) live.get(id)?.forEach(node => { try { node.stop(); } catch { /* ended */ } });
      let out = context.destination;
      if (gain !== 1) { out = context.createGain(); out.gain.value = gain; out.connect(context.destination); }
      live.set(id,voice(context,spec,now,out,buffer ??= noise(context),pitch));
      return true;
    }
  };
}
