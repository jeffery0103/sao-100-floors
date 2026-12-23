import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { softEnvelope, panOf, mixSettings, mixChain, panTo } from '../docs/demos/floor-024/mix.js';
import { createScore } from '../docs/demos/floor-024/score.js';
import { voice } from '../docs/demos/floor-024/sfx.js';

const demo = (dir, name) => JSON.parse(readFileSync(new URL(`../docs/demos/floor-024/${dir}/${name}.json`,import.meta.url)));
const source = (dir, name) => JSON.parse(readFileSync(new URL(`../floors/floor-024/${dir}/${name}.json`,import.meta.url)));

// A recording AudioContext: every node remembers its kind, settings and what it connects to.
function fake({panner = true, delay = true} = {}) {
  const made = [];
  const param = () => ({value:0,setValueAtTime(v) { this.value = v; },linearRampToValueAtTime() {},exponentialRampToValueAtTime() {},setTargetAtTime() {},cancelScheduledValues() {}});
  const node = kind => () => {
    const n = {kind,out:[],gain:param(),Q:param(),frequency:param(),delayTime:param(),pan:param(),
      connect(to) { this.out.push(to); return to; },disconnect() {},start() {},stop() {}};
    made.push(n);
    return n;
  };
  const ctx = {made,currentTime:0,sampleRate:8,destination:{kind:'destination'},
    createGain:node('gain'),createOscillator:node('osc'),createBiquadFilter:node('filter'),createBufferSource:node('buffer'),
    createChannelSplitter:node('split'),createChannelMerger:node('merge'),
    createBuffer:() => ({getChannelData:() => new Float32Array(8)})};
  if (panner) ctx.createStereoPanner = node('panner');
  if (delay) ctx.createDelay = node('delay');
  return ctx;
}
const of = (ctx, kind) => ctx.made.filter(n => n.kind === kind);

test('mix: the demo copies match the refined scores and effects', () => {
  for (const name of ['harbor','town-day','boss-phase-1']) assert.deepEqual(demo('music',name),source('music',name),name);
  for (const name of ['level-up','pickup-rare','dialogue-type']) assert.deepEqual(demo('sfx',name),source('sfx',name),name);
});

test('mix: fields read as render.mjs reads them', () => {
  const harbor = mixSettings(demo('music','harbor').mix,'music');
  assert.equal(harbor.lowpass,7000);
  assert.deepEqual(harbor.echo,{delay:.15,feedback:.12,wet:.09,cross:.16});
  assert.ok(Math.abs(harbor.gain-10**(-2/20)) < 1e-9);
  assert.equal(mixSettings(undefined),null);
  // Defaults and clamps, music then effects.
  assert.deepEqual(mixSettings({echo:{mix:.9,feedback:2}},'music'),{lowpass:9200,echo:{delay:.095,feedback:.55,wet:.35,cross:.15},gain:1});
  assert.deepEqual(mixSettings({echo:{mix:.9,feedback:2}},'ui'),{lowpass:6800,echo:{delay:.07,feedback:.45,wet:.28,cross:0},gain:1});
  assert.equal(mixSettings({},'footstep').lowpass,3600);
  assert.equal(mixSettings({},'ambience').lowpass,5200);
  assert.equal(mixSettings({targetLoudnessDb:-24},'footstep').gain,1);
  assert.equal(mixSettings({echo:{mix:0}}).echo,null);
});

test('mix: envelopes soften and pans clamp', () => {
  assert.deepEqual(softEnvelope({attack:0,decay:.01,sustain:.7,release:.02}),{attack:.006,decay:.04,sustain:.7,release:.08});
  assert.deepEqual(softEnvelope({attack:.2,decay:.3,sustain:.4,release:.5}),{attack:.2,decay:.3,sustain:.4,release:.5});
  assert.equal(panOf(undefined,.4),.4);
  assert.equal(panOf(-3,.4),-1);
  assert.equal(panOf(),0);
});

test('mix: the chain is lowpass, dry plus a crossed echo tap, then the level', () => {
  const ctx = fake(), out = {kind:'out'};
  const input = mixChain(ctx,mixSettings(demo('music','harbor').mix,'music'),out);
  assert.equal(input.kind,'filter');
  assert.equal(input.type,'lowpass');
  assert.equal(input.frequency.value,7000);
  const [delay] = of(ctx,'delay');
  assert.equal(delay.delayTime.value,.15);
  const level = of(ctx,'gain')[0];
  assert.ok(Math.abs(level.gain.value-10**(-2/20)) < 1e-9);
  assert.deepEqual(level.out,[out]);
  const taps = of(ctx,'gain').slice(2).map(g => +g.gain.value.toFixed(6));
  assert.deepEqual(taps,[.12*.09*.84,.12*.09*.84,.12*.09*.16,.12*.09*.16].map(v => +v.toFixed(6)));
  // Without mix nothing is put in the way; without DelayNode the echo is skipped.
  assert.equal(mixChain(fake(),null,out),out);
  const bare = fake({delay:false});
  assert.equal(mixChain(bare,mixSettings({echo:{mix:.2}}),out).kind,'filter');
  assert.equal(of(bare,'delay').length,0);
});

test('mix: panning makes a StereoPanner only off centre', () => {
  const ctx = fake(), out = {kind:'out'};
  assert.equal(panTo(ctx,0,out),out);
  const p = panTo(ctx,-.3,out);
  assert.equal(p.pan.value,-.3);
  assert.deepEqual(p.out,[out]);
  assert.equal(panTo(fake({panner:false}),.5,out),out);
});

test('mix: an effect with mix and pan goes through the chain; an old one does not', () => {
  const spec = structuredClone(demo('sfx','level-up'));
  spec.layers[0].pan = .5;
  const ctx = fake();
  voice(ctx,spec,0,ctx.destination,{});
  assert.equal(of(ctx,'panner').length,1);
  assert.equal(of(ctx,'panner')[0].pan.value,.5);
  assert.ok(of(ctx,'filter').some(f => f.type === 'lowpass' && f.frequency.value === 7000));
  assert.equal(of(ctx,'delay')[0].delayTime.value,.14);
  const old = fake();
  voice(old,demo('sfx','drop'),0,old.destination,{});
  assert.equal(of(old,'panner').length+of(old,'delay').length,0);
  assert.equal(of(old,'gain')[0].out[0],old.destination);
});

test('mix: a refined score softens its notes and plays through its mix', () => {
  const spec = {bpm:120,timeSignature:[4,4],bars:1,loop:{enabled:false},mix:{lowpassHz:5000,targetLoudnessDb:-24},
    instruments:{lead:{waveform:'sine',gain:.5,envelope:{attack:0,decay:0,sustain:1,release:0}}},
    patterns:{a:[[0,60,1,1]]},voices:[{instrument:'lead',sequence:['a'],pan:-.5}]};
  const ctx = fake(), ramps = [];
  const score = createScore(() => ctx,{s:spec});
  score.play('s',{fade:0});
  const origGain = ctx.createGain;
  ctx.createGain = () => { const g = origGain(); const r = g.gain.linearRampToValueAtTime; g.gain.linearRampToValueAtTime = (v,t) => { ramps.push(t); }; return g; };
  score.update();
  assert.ok(of(ctx,'filter').some(f => f.frequency.value === 5000));
  assert.ok(of(ctx,'gain').some(g => Math.abs(g.gain.value-.5) < 1e-9), 'level is -6 dB');
  assert.equal(of(ctx,'panner')[0].pan.value,-.5);
  assert.ok(ramps.some(t => Math.abs(t-(.05+.006)) < 1e-9), 'attack no shorter than 6 ms');
  // The same score without mix keeps its raw envelope and makes no extra nodes.
  delete spec.mix; delete spec.voices[0].pan;
  const plain = fake();
  const again = createScore(() => plain,{s:spec});
  again.play('s',{fade:0});
  again.update();
  assert.equal(of(plain,'panner').length+of(plain,'delay').length+of(plain,'filter').length,0);
});
