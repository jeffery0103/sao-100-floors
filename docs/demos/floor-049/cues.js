// Two cues audio.md names but the floor's sfx/ folder does not hold, written in the same synth score format (selftest checks them with synth.mjs).
// Breath: the only voice left when the player's own lantern is out. Descent: the silk of the truss spider, right after the half-second silence.
const env = (attack, decay, sustain, release) => ({attack, decay, sustain, release});

export const BREATH = {
  schemaVersion: 1, id: 'breath', title: 'Breath in the dark', original: true, duration: 3.4, gain: 0.5, loop: true,
  layers: [
    {source: 'noise', start: 0, duration: 1.4, frequency: {from: 400, to: 400, curve: 'linear'}, gain: 0.3, envelope: env(0.5, 0.3, 0.6, 0.4), filter: {type: 'bandpass', from: 500, to: 900, q: 0.8}},
    {source: 'noise', start: 1.6, duration: 1.4, frequency: {from: 400, to: 400, curve: 'linear'}, gain: 0.3, envelope: env(0.2, 0.4, 0.5, 0.4), filter: {type: 'bandpass', from: 900, to: 450, q: 0.8}}
  ]
};

export const SPIDER_DESCENT = {
  schemaVersion: 1, id: 'spider-descent', title: 'Truss spider lowering on its thread', original: true, duration: 1.8, gain: 0.5,
  layers: [
    {source: 'noise', start: 0, duration: 1.3, frequency: {from: 400, to: 400, curve: 'linear'}, gain: 0.3, envelope: env(0.05, 0.3, 0.5, 0.3), filter: {type: 'highpass', from: 6000, to: 2500, q: 0.7}},
    {source: 'oscillator', waveform: 'sine', start: 0, duration: 1.3, frequency: {from: 1800, to: 900, curve: 'exponential'}, gain: 0.08, envelope: env(0.02, 0.2, 0.6, 0.3), filter: {type: 'lowpass', from: 4000, to: 2000, q: 0.7}}
  ]
};
