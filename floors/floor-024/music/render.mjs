import { mkdir, readdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const sampleRate = 22050;
const musicDir = dirname(fileURLToPath(import.meta.url));
const repoDir = resolve(musicDir, "..", "..", "..");
// Preview output (WAV, loudness report) goes outside the repo; override with F024_WORK_DIR.
const workDir = process.env.F024_WORK_DIR || join(tmpdir(), "floor-024-work");
const outputDir = join(workDir, "music-preview");
const compareDir = join(workDir, "music-v2");
const winterPreview = join(workDir, "winter-preview");
const loudnessReport = join(workDir, "loudness-report.md");
const loudnessRows = [];
const peakLimit = 10**(-1/20);
const requested = process.argv.slice(2).map(name => name.replace(/\.json$/, ""));

function midiToHz(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

function oscillator(waveform, phase, seed) {
  if (waveform === "sine") return Math.sin(phase);
  if (waveform === "triangle") return (2 / Math.PI) * Math.asin(Math.sin(phase));
  if (waveform === "sawtooth") return 2 * ((phase / (2 * Math.PI)) % 1) - 1;
  if (waveform === "square") return Math.sin(phase) >= 0 ? 1 : -1;
  let value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295 * 2 - 1;
}

function envelopeAt(time, duration, env) {
  if (time < 0 || time >= duration + env.release) return 0;
  if (time < env.attack) return env.attack === 0 ? 1 : time / env.attack;
  if (time < env.attack + env.decay) {
    const ratio = (time - env.attack) / Math.max(env.decay, 1e-9);
    return 1 + (env.sustain - 1) * ratio;
  }
  if (time < duration) return env.sustain;
  const releaseTime = time - duration;
  return env.sustain * Math.max(0, 1 - releaseTime / Math.max(env.release, 1e-9));
}

function softEnvelope(time, duration, env) {
  if (!env) return envelopeAt(time, duration, {attack:.01,decay:.08,sustain:.5,release:.12});
  const attack = Math.max(env.attack ?? .01, .006);
  const decay = Math.max(env.decay ?? .08, .04);
  const release = Math.max(env.release ?? .12, .08);
  return envelopeAt(time, duration, {...env,attack,decay,release});
}

function applyLowpass(samples, cutoff) {
  if (!cutoff || cutoff >= sampleRate*.45) return samples;
  const alpha = 1-Math.exp(-2*Math.PI*Math.min(cutoff,sampleRate*.45)/sampleRate);
  const out = new Float32Array(samples.length);
  let state = 0;
  for (let i=0;i<samples.length;i++) {
    state += alpha*(samples[i]-state);
    out[i] = state;
  }
  return out;
}

function addEcho(left, right, echo) {
  if (!echo || echo.mix <= 0) return [left,right];
  const delay = Math.round((echo.delayMs ?? 95)*sampleRate/1000);
  const feedback = Math.max(0,Math.min(.55,echo.feedback ?? .18));
  const wet = Math.max(0,Math.min(.35,echo.mix));
  const l = new Float32Array(left.length), r = new Float32Array(right.length);
  let cross = echo.stereo ?? 0.15;
  cross = Math.max(0,Math.min(.5,cross));
  for (let i=0;i<left.length;i++) {
    const il = i>=delay ? left[i-delay]*feedback : 0;
    const ir = i>=delay ? right[i-delay]*feedback : 0;
    l[i] = left[i]+wet*(il*(1-cross)+ir*cross);
    r[i] = right[i]+wet*(ir*(1-cross)+il*cross);
  }
  return [l,r];
}

function normalizeStereo(left, right, targetDb = -18) {
  let sum=0, peak=0;
  for (let i=0;i<left.length;i++) {
    sum += left[i]*left[i]+right[i]*right[i];
    peak = Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  const rms = Math.sqrt(sum/Math.max(1,left.length*2));
  const target = 10**(targetDb/20);
  const rmsGain = rms>1e-8 ? target/rms : 1;
  const peakGain = peak*rmsGain>peakLimit ? peakLimit/peak : rmsGain;
  for (let i=0;i<left.length;i++) {
    left[i]*=peakGain;
    right[i]*=peakGain;
  }
  return peakGain;
}

function measureLoudness(left, right) {
  let sum=0, peak=0;
  for (let i=0;i<left.length;i++) {
    sum += left[i]*left[i]+right[i]*right[i];
    peak = Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  const rms = Math.sqrt(sum/Math.max(1,left.length*2));
  return {rmsDb:20*Math.log10(Math.max(rms,1e-12)), peakDb:20*Math.log10(Math.max(peak,1e-12))};
}

function render(track) {
  const beatsPerBar = track.timeSignature[0] * 4 / track.timeSignature[1];
  const beatSeconds = 60 / track.bpm;
  const loopStart = track.loop.enabled === false ? 0 : track.loop.startBeat;
  const loopEnd = track.loop.enabled === false ? track.bars * beatsPerBar : track.loop.endBeat;
  const duration = (loopEnd - loopStart) * beatSeconds;
  const length = Math.ceil(duration * sampleRate);
  const left = new Float32Array(length), right = new Float32Array(length);
  let sampleSeed = 0x5a17c9e3;

  for (const voice of track.voices) {
    const instrument = track.instruments[voice.instrument];
    for (let barIndex = 0; barIndex < voice.sequence.length; barIndex++) {
      const notes = track.patterns[voice.sequence[barIndex]];
      for (const [beat, midi, noteBeats, velocity] of notes) {
        const startBeat = barIndex * beatsPerBar + beat;
        const endBeat = startBeat + noteBeats;
        if (endBeat <= loopStart || startBeat >= loopEnd) continue;
        const startSample = Math.max(0, Math.floor((startBeat - loopStart) * beatSeconds * sampleRate));
        const durationSeconds = noteBeats * beatSeconds;
        const tailSeconds = Math.min(instrument.envelope.release, duration - startSample / sampleRate);
        const endSample = Math.min(length, Math.ceil((durationSeconds + tailSeconds) * sampleRate) + startSample);
        const frequency = midiToHz(midi);
        let filtered = 0;
        const alpha = 1 - Math.exp(-2 * Math.PI * Math.min(instrument.filterHz, sampleRate * 0.45) / sampleRate);
        for (let index = startSample; index < endSample; index++) {
          const time = index / sampleRate - (startBeat - loopStart) * beatSeconds;
          sampleSeed = (sampleSeed + 0x6d2b79f5) >>> 0;
          const raw = oscillator(instrument.waveform, 2 * Math.PI * frequency * Math.max(0, time), sampleSeed);
          filtered += alpha * (raw - filtered);
          const output = instrument.waveform === "noise" ? filtered : raw;
          const value = output * instrument.gain * velocity *
            softEnvelope(time, durationSeconds, instrument.envelope);
          const pan = Math.max(-1,Math.min(1,instrument.pan ?? voice.pan ?? 0));
          const angle=(pan+1)*Math.PI/4;
          left[index] += value*Math.cos(angle);
          right[index] += value*Math.sin(angle);
        }
      }
    }
  }

  const mix = track.mix ?? {};
  const leftLow = applyLowpass(left, mix.lowpassHz ?? 9200);
  const rightLow = applyLowpass(right, mix.lowpassHz ?? 9200);
  const [leftEcho,rightEcho] = addEcho(leftLow,rightLow,mix.echo);
  normalizeStereo(leftEcho,rightEcho,mix.targetLoudnessDb ?? -18);
  let peak = 0;
  for (let i=0;i<leftEcho.length;i++) peak = Math.max(peak,Math.abs(leftEcho[i]),Math.abs(rightEcho[i]));
  if (peak > peakLimit) {
    const gain = peakLimit/peak;
    for (let i=0;i<leftEcho.length;i++) { leftEcho[i]*=gain; rightEcho[i]*=gain; }
  }
  return { left:leftEcho, right:rightEcho, duration };
}

function encodeWav(left, right) {
  const frameCount = left.length;
  const dataBytes = frameCount * 4;
  const buffer = Buffer.allocUnsafe(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < frameCount; index++) {
    const l = Math.max(-1, Math.min(1, left[index]));
    const r = Math.max(-1, Math.min(1, right[index]));
    buffer.writeInt16LE(Math.round(l < 0 ? l * 32768 : l * 32767), 44 + index * 4);
    buffer.writeInt16LE(Math.round(r < 0 ? r * 32768 : r * 32767), 46 + index * 4);
  }
  return buffer;
}

const available = (await readdir(musicDir))
  .filter(name => name.endsWith(".json"))
  .map(name => name.slice(0, -5))
  .sort();
const tracks = requested.length === 0 ? available : requested;
await mkdir(outputDir, { recursive: true });
await mkdir(compareDir, { recursive: true });
await mkdir(winterPreview, { recursive: true });
for (const id of tracks) {
  try {
    await copyFile(join(outputDir, `${id}.wav`), join(compareDir, `before-${id}.wav`));
  } catch {}
}

for (const id of tracks) {
  if (!available.includes(id)) throw new Error(`找不到曲目：${id}`);
  const track = JSON.parse(await readFile(join(musicDir, `${id}.json`), "utf8"));
  const { left, right, duration } = render(track);
  const loudness=measureLoudness(left,right);
  const target=track.mix?.targetLoudnessDb ?? -18;
  const deviation=loudness.rmsDb-target;
  const status=Math.abs(deviation)<=3 ? "正常" : deviation>3 ? "過響" : "過小";
  loudnessRows.push({id:track.id,rmsDb:loudness.rmsDb,peakDb:loudness.peakDb,target,status,category:"music"});
  const destination = join(outputDir, `${track.id}.wav`);
  await writeFile(destination, encodeWav(left, right));
  await writeFile(join(compareDir, `after-${track.id}.wav`), encodeWav(left, right));
  if (track.id === "winter-night") {
    await writeFile(join(winterPreview, "winter-night.wav"), encodeWav(left, right));
  }
  console.log(`${track.id}.wav  ${duration.toFixed(3)} 秒  ${(left.length * 4 + 44).toLocaleString()} bytes`);
}

await mkdir(workDir, {recursive:true});
