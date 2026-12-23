import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { integratedLoudness, judgeLoudness, measureLoudness, truePeak } from "../loudness.mjs";

const sine = (freq, amp, seconds, rate) => {
  const out = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin(2 * Math.PI * freq * i / rate);
  return out;
};
const rmsDb = s => 10 * Math.log10(s.reduce((a, v) => a + v * v, 0) / s.length);

test("1 kHz 正弦：量到的 LUFS 落在理論值 ±0.5 LU 內（多種取樣率）", () => {
  for (const rate of [22050, 44100, 48000]) {
    // 單聲道 1 kHz、振幅 0.1：-0.691 + 10·log10(0.1²/2) + K 加權在 1 kHz 約 +0.69 dB ≈ -23.0 LUFS
    const lufs = integratedLoudness([sine(1000, 0.1, 3, rate)], rate);
    assert.ok(Math.abs(lufs - -23.0) <= 0.5, `${rate} Hz：${lufs}`);
    // 雙聲道相同訊號：能量相加，高約 3 LU
    const stereo = integratedLoudness([sine(1000, 0.1, 3, rate), sine(1000, 0.1, 3, rate)], rate);
    assert.ok(Math.abs(stereo - -20.0) <= 0.5, `${rate} Hz 雙聲道：${stereo}`);
  }
});

test("閘控：前後靜音不拉低積分響度", () => {
  const rate = 22050;
  const tone = sine(1000, 0.1, 2, rate);
  const padded = new Float32Array(tone.length + rate * 4);
  padded.set(tone, rate * 2);
  // 不閘控時 4 秒靜音會拉低約 7.8 LU；閘控後只剩邊界區塊的些微影響
  assert.ok(Math.abs(integratedLoudness([padded], rate) - integratedLoudness([tone], rate)) < 1);
  assert.equal(integratedLoudness([new Float32Array(rate)], rate), -Infinity);
});

test("低頻為主的片段：RMS 看起來合格，LUFS 判定不合格", () => {
  const rate = 22050, target = -18;
  // 25 Hz 正弦，RMS 剛好在目標
  const amp = Math.SQRT2 * 10 ** (target / 20);
  const clip = sine(25, amp, 3, rate);
  assert.ok(Math.abs(rmsDb(clip) - target) < 0.1, "RMS 判定會落在目標上");
  const loud = measureLoudness(clip, rate);
  assert.ok(loud.lufs < target - 3, `LUFS ${loud.lufs}`);
  assert.ok(judgeLoudness(loud, target).some(m => m.includes("偏離目標")));
});

test("真峰值：取樣點之間的峰值也會量到，超過 -1 dBTP 判定不合格", () => {
  const rate = 22050;
  // 取樣點避開波峰：取樣最大值約 0.878（-1.1 dBFS），實際峰值 0.95（-0.4 dBFS）
  const s = new Float32Array(400);
  for (let i = 0; i < s.length; i++) s[i] = 0.95 * Math.sin(2 * Math.PI * i / 8 + Math.PI / 8);
  const samplePeak = 20 * Math.log10(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  assert.ok(samplePeak < -1, `${samplePeak}`);
  const tp = truePeak([s]);
  assert.ok(tp > -1, `${tp}`);
  assert.ok(judgeLoudness({ lufs: -18, truePeakDbTp: tp }, -18).some(m => m.includes("真峰值")));
  assert.deepEqual(judgeLoudness({ lufs: -18.5, truePeakDbTp: -3 }, -18), []);
});

test("CLI render 印出 LUFS 與 dBTP，--target-lufs 依 LUFS 判定", () => {
  const cli = fileURLToPath(new URL("../cli.mjs", import.meta.url));
  const example = fileURLToPath(new URL("../examples/sfx-example.json", import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), "synth-lufs-"));
  try {
    const run = (...args) => spawnSync(process.execPath, [cli, "render", "--out", dir, ...args, example], { encoding: "utf8" });
    const plain = run();
    assert.equal(plain.status, 0, plain.stderr);
    const m = plain.stdout.match(/(-?\d+\.\d) LUFS\s+(-?\d+\.\d) dBTP/);
    assert.ok(m, plain.stdout);
    const lufs = Number(m[1]);
    assert.equal(run("--target-lufs", String(lufs)).status, 0);
    const far = run("--target-lufs", String(lufs - 10));
    assert.equal(far.status, 1);
    assert.match(far.stderr, /偏離目標/);
    assert.equal(run("--target-lufs", "abc").status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
