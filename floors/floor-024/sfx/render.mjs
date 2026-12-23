import { mkdir, readdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const sampleRate = 22050;
const sfxDir = dirname(fileURLToPath(import.meta.url));
const musicDir = join(sfxDir, "..", "music");
const repoDir = resolve(sfxDir, "..", "..", "..");
// Preview output (WAV, loudness report) goes outside the repo; override with F024_WORK_DIR.
const workDir = process.env.F024_WORK_DIR || join(tmpdir(), "floor-024-work");
const outputDir = join(workDir, "sfx-preview");
const compareDir = join(workDir, "music-v2");
const winterPreview = join(workDir, "winter-preview");
const loudnessReport = join(workDir, "loudness-report.md");
const loudnessRows = [];
const peakLimit = 10**(-1/20);
const requested = process.argv.slice(2).map(name => name.replace(/\.json$/, ""));

function glide(from, to, progress, curve) {
  return curve === "exponential" ? from * (to / from) ** progress : from + (to - from) * progress;
}

function envelope(time, duration, env) {
  if (time < 0 || time >= duration + env.release) return 0;
  if (time < env.attack) return env.attack === 0 ? 1 : time / env.attack;
  if (time < env.attack + env.decay) {
    const ratio = (time - env.attack) / Math.max(env.decay, 1e-9);
    return 1 + (env.sustain - 1) * ratio;
  }
  if (time < duration) return env.sustain;
  return env.sustain * Math.max(0, 1 - (time - duration) / Math.max(env.release, 1e-9));
}

function wave(type, phase) {
  if (type === "sine") return Math.sin(phase);
  if (type === "triangle") return (2 / Math.PI) * Math.asin(Math.sin(phase));
  if (type === "sawtooth") return 2 * ((phase / (2 * Math.PI)) % 1) - 1;
  return Math.sin(phase) >= 0 ? 1 : -1;
}

function filterSample(type, input, cutoff, q, state) {
  const omega = 2 * Math.PI * Math.min(cutoff, sampleRate * 0.45) / sampleRate;
  const alpha = Math.sin(omega) / (2 * Math.max(q, 0.1));
  const cosine = Math.cos(omega);
  let b0;
  let b1;
  let b2;
  let a0 = 1 + alpha;
  if (type === "lowpass") {
    b0 = (1 - cosine) / 2;
    b1 = 1 - cosine;
    b2 = b0;
  } else if (type === "highpass") {
    b0 = (1 + cosine) / 2;
    b1 = -(1 + cosine);
    b2 = b0;
  } else if (type === "bandpass") {
    b0 = Math.sin(omega) / 2;
    b1 = 0;
    b2 = -b0;
  } else {
    b0 = 1;
    b1 = -2 * cosine;
    b2 = 1;
  }
  const a1 = -2 * cosine / a0;
  const a2 = (1 - alpha) / a0;
  const output = b0 / a0 * input + b1 / a0 * state.x1 + b2 / a0 * state.x2 -
    a1 * state.y1 - a2 * state.y2;
  state.x2 = state.x1;
  state.x1 = input;
  state.y2 = state.y1;
  state.y1 = output;
  return output;
}

function render(effect) {
  const length = Math.ceil(effect.duration * sampleRate);
  const left = new Float32Array(length), right = new Float32Array(length);
  for (const [layerIndex, layer] of effect.layers.entries()) {
    const first = Math.floor(layer.start * sampleRate);
    const last = Math.min(length, Math.ceil((layer.start + layer.duration + layer.envelope.release) * sampleRate));
    const state = { x1: 0, x2: 0, y1: 0, y2: 0 };
    let phase = 0;
    let seed = 0x9e3779b9 ^ ((layerIndex + 1) * 0x85ebca6b);
    for (let index = first; index < last; index++) {
      const local = index / sampleRate - layer.start;
      const progress = Math.max(0, Math.min(1, local / layer.duration));
      const frequency = glide(layer.frequency.from, layer.frequency.to, progress, layer.frequency.curve);
      let raw;
      if (layer.source === "noise") {
        seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
        raw = (seed / 4294967295) * 2 - 1;
      } else {
        phase += 2 * Math.PI * frequency / sampleRate;
        raw = wave(layer.waveform, phase);
      }
      const cutoff = glide(layer.filter.from, layer.filter.to, progress, "linear");
      const filtered = filterSample(layer.filter.type, raw, cutoff, layer.filter.q, state);
      const value = filtered * layer.gain * effect.gain *
        envelope(local, layer.duration, layer.envelope);
      const pan = Math.max(-1,Math.min(1,layer.pan ?? 0));
      const angle=(pan+1)*Math.PI/4;
      left[index] += value*Math.cos(angle);
      right[index] += value*Math.sin(angle);
    }
  }
  const mix = effect.mix ?? {};
  const defaultCutoff = effect.category === "footstep" ? 3600 :
    effect.category === "ambience" ? 5200 : 6800;
  const cutoff = mix.lowpassHz ?? defaultCutoff;
  const alpha = 1-Math.exp(-2*Math.PI*Math.min(cutoff,sampleRate*.45)/sampleRate);
  let ls=0, rs=0;
  for (let i=0;i<length;i++) {
    ls+=alpha*(left[i]-ls); rs+=alpha*(right[i]-rs);
    left[i]=ls; right[i]=rs;
  }
  const echo = mix.echo;
  if (echo && echo.mix>0) {
    const delay=Math.round((echo.delayMs??70)*sampleRate/1000);
    const fb=Math.max(0,Math.min(.45,echo.feedback??.16));
    const wet=Math.max(0,Math.min(.28,echo.mix));
    for (let i=length-1;i>=delay;i--) {
      left[i]+=left[i-delay]*fb*wet;
      right[i]+=right[i-delay]*fb*wet;
    }
  }
  let sum=0, peak=0;
  for (let i=0;i<length;i++) {
    sum+=left[i]*left[i]+right[i]*right[i];
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  const rms=Math.sqrt(sum/Math.max(1,length*2));
  const defaultTarget = effect.category === "footstep" ? -24 : -18;
  const target=10**((mix.targetLoudnessDb??defaultTarget)/20);
  const rmsGain=rms>1e-8?target/rms:1;
  const master=peak*rmsGain>peakLimit?peakLimit/peak:rmsGain;
  for (let i=0;i<length;i++) { left[i]*=master; right[i]*=master; }
  return { left, right };
}

function wav(left, right) {
  const bytes = left.length * 4;
  const buffer = Buffer.allocUnsafe(44 + bytes);
  buffer.write("RIFF");
  buffer.writeUInt32LE(36 + bytes, 4);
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
  buffer.writeUInt32LE(bytes, 40);
  for (let index = 0; index < left.length; index++) {
    const l=Math.max(-1,Math.min(1,left[index]));
    const r=Math.max(-1,Math.min(1,right[index]));
    buffer.writeInt16LE(Math.round(l<0?l*32768:l*32767),44+index*4);
    buffer.writeInt16LE(Math.round(r<0?r*32768:r*32767),46+index*4);
  }
  return buffer;
}

function measureLoudness(left, right) {
  let sum=0, peak=0;
  for (let i=0;i<left.length;i++) {
    sum += left[i]*left[i]+right[i]*right[i];
    peak = Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  const rms=Math.sqrt(sum/Math.max(1,left.length*2));
  return {rmsDb:20*Math.log10(Math.max(rms,1e-12)),peakDb:20*Math.log10(Math.max(peak,1e-12))};
}

async function readWavLoudness(path) {
  const buffer=await readFile(path);
  const dataBytes=buffer.readUInt32LE(40);
  const frames=Math.floor(dataBytes/4);
  let sum=0,peak=0;
  for(let i=0;i<frames;i++) {
    const l=buffer.readInt16LE(44+i*4)/32768;
    const r=buffer.readInt16LE(46+i*4)/32768;
    sum+=l*l+r*r;
    peak=Math.max(peak,Math.abs(l),Math.abs(r));
  }
  const rms=Math.sqrt(sum/Math.max(1,frames*2));
  return {rmsDb:20*Math.log10(Math.max(rms,1e-12)),peakDb:20*Math.log10(Math.max(peak,1e-12))};
}

const available = (await readdir(sfxDir)).filter(name => name.endsWith(".json"))
  .map(name => name.slice(0, -5)).sort();
const ids = requested.length ? requested : available;
await mkdir(outputDir, { recursive: true });
await mkdir(winterPreview, { recursive: true });
await mkdir(join(compareDir,"sfx-before"), { recursive:true });
await mkdir(join(compareDir,"sfx-after"), { recursive:true });
for (const id of ids) {
  try {
    await copyFile(join(outputDir,`${id}.wav`),join(compareDir,"sfx-before",`${id}.wav`));
  } catch {}
}
for (const id of ids) {
  if (!available.includes(id)) throw new Error(`找不到音效：${id}`);
  const effect = JSON.parse(await readFile(join(sfxDir, `${id}.json`), "utf8"));
  const { left, right } = render(effect);
  const loudness=measureLoudness(left,right);
  const target=effect.mix?.targetLoudnessDb ?? (effect.category==="footstep"?-24:-18);
  const deviation=loudness.rmsDb-target;
  loudnessRows.push({id:effect.id,rmsDb:loudness.rmsDb,peakDb:loudness.peakDb,target,status:Math.abs(deviation)<=3?"正常":deviation>3?"過響":"過小",category:"sfx"});
  const bytes = wav(left, right);
  await writeFile(join(outputDir, `${effect.id}.wav`), bytes);
  await writeFile(join(compareDir,"sfx-after",`${effect.id}.wav`), bytes);
  if (effect.event === "winter-lantern-festival") {
    await writeFile(join(winterPreview, `${effect.id}.wav`), bytes);
  }
  console.log(`${effect.id}.wav  ${effect.duration.toFixed(3)} 秒  ${(44 + left.length * 4).toLocaleString()} bytes`);
}

const musicPreviewDir = join(workDir, "music-preview");
const musicNames=(await readdir(musicPreviewDir)).filter(name=>name.endsWith(".wav")).sort();
const musicRows=[];
for(const name of musicNames) {
  const trackId=name.slice(0,-4);
  let target=-18;
  try {
    const track=JSON.parse(await readFile(join(musicDir,`${trackId}.json`),"utf8"));
    target=track.mix?.targetLoudnessDb ?? -18;
  } catch {}
  const loudness=await readWavLoudness(join(musicPreviewDir,name));
  const deviation=loudness.rmsDb-target;
  musicRows.push({id:trackId,rmsDb:loudness.rmsDb,peakDb:loudness.peakDb,target,status:Math.abs(deviation)<=3?"正常":deviation>3?"過響":"過小",category:"music"});
}

const formatRows=(rows)=>rows.map(row=>
  `| ${row.id} | ${row.category==="music"?"樂曲":"音效"} | ${row.rmsDb.toFixed(1)} dBFS | ${row.peakDb.toFixed(1)} dBFS | ${row.target.toFixed(1)} dBFS RMS | ${row.status}${row.peakDb>-.999?"（觸發峰值限制）":""} |`
).join("\n");
const over=musicRows.filter(r=>r.status==="過響").length+sfxLoudnessCount(loudnessRows,"過響");
const under=musicRows.filter(r=>r.status==="過小").length+sfxLoudnessCount(loudnessRows,"過小");
const report=[
  "# 第 24 層音樂與音效響度報告",
  "",
  "測量方式：立體聲幀能量 RMS（簡化 LUFS，未做 K-weighting），峰值取左右聲道最大絕對值；所有輸出峰值限制為 -1.0 dBFS。",
  "",
  "## 音樂",
  "",
  "| 名稱 | 類型 | RMS | 峰值 |目標 | 判定 |",
  "| --- | --- | ---: | ---: | ---: | --- |",
  formatRows(musicRows),
  "",
  "## 音效",
  "",
  "| 名稱 | 類型 | RMS | 峰值 |目標 | 判定 |",
  "| --- | --- | ---: | ---: | ---: | --- |",
  formatRows(loudnessRows),
  "",
  `## 調整摘要`,
  "",
  `- 標準：目標與實測 RMS 差在 ±3 dB 視為正常；峰值若超過 -1 dBFS，渲染器會自動等比例壓回。`,
  `- 統計：樂曲 ${musicRows.length} 首，音效 ${loudnessRows.length} 個；明顯過響 ${over} 項，明顯過小 ${under} 項。`
].join("\n");
await mkdir(workDir,{recursive:true});
await writeFile(loudnessReport,report,"utf8");

function sfxLoudnessCount(rows,status) {
  return rows.filter(row=>row.status===status).length;
}
