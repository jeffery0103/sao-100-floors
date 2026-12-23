// node docs/shared/audio/synth/cli.mjs check <檔案或目錄>...
// node docs/shared/audio/synth/cli.mjs render --out <輸出目錄> [--target-lufs <LUFS> [--tolerance <LU>]] <檔案或目錄>...
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve, isAbsolute } from "node:path";
import { check, encodeWav, render, safeFileName } from "./synth.mjs";
import { DEFAULT_TOLERANCE_LU, judgeLoudness, measureLoudness } from "./loudness.mjs";

// 逐路徑收集；某個路徑讀不到只記錯，其餘路徑照常檢查。
async function collect(paths) {
  const files = [];
  const errors = [];
  for (const path of paths) {
    try {
      if ((await stat(path)).isDirectory()) {
        for (const name of (await readdir(path)).sort()) if (name.endsWith(".json")) files.push(join(path, name));
      } else files.push(path);
    } catch (error) { errors.push(`${path}：${error.message}`); }
  }
  return { files, errors };
}

// 解析後的輸出路徑必須仍在輸出目錄內，否則回傳 null。
function outputPath(outDir, id) {
  const name = safeFileName(id);
  if (!name) return null;
  const root = resolve(outDir);
  const target = resolve(root, name);
  const rel = relative(root, target);
  if (!rel || rel.startsWith("..") || isAbsolute(rel) || rel !== name) return null;
  return target;
}

const [command, ...rest] = process.argv.slice(2);
let out = null;
let targetLufs = null;
let tolerance = DEFAULT_TOLERANCE_LU;
const paths = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === "--out") out = rest[++i];
  else if (rest[i] === "--target-lufs") targetLufs = Number(rest[++i]);
  else if (rest[i] === "--tolerance") tolerance = Number(rest[++i]);
  else paths.push(rest[i]);
}
if (!["check", "render"].includes(command) || paths.length === 0 || (command === "render" && !out)
  || (targetLufs !== null && !Number.isFinite(targetLufs)) || !(tolerance > 0)) {
  console.error("用法：cli.mjs check <路徑>... ｜ cli.mjs render --out <目錄> [--target-lufs <LUFS> [--tolerance <LU>]] <路徑>...");
  process.exit(2);
}

const { files, errors: pathErrors } = await collect(paths);
let failed = 0;
for (const message of pathErrors) { console.error(`✗ 讀取路徑失敗：${message}`); failed++; }
if (out) await mkdir(out, { recursive: true });
const seen = new Map();
const report = (file, messages) => {
  failed++;
  console.error(`✗ ${file}`);
  for (const m of messages) console.error(`  - ${m}`);
};
for (const file of files) {
  try {
    let data;
    try { data = JSON.parse(await readFile(file, "utf8")); }
    catch (error) { report(file, [`JSON 解析失敗：${error.message}`]); continue; }
    const errors = check(data);
    if (errors.length) { report(file, errors); continue; }
    // 以小寫檔名比對：不分大小寫的檔案系統上 Demo 與 demo 會寫到同一個檔。
    const key = (safeFileName(data.id) ?? String(data.id)).toLowerCase();
    if (seen.has(key)) {
      const prev = seen.get(key);
      const why = prev.id === data.id ? "重複" : `僅大小寫不同（${prev.id}），在不分大小寫的檔案系統上會覆蓋`;
      report(file, [`id ${data.id} 與 ${prev.file} ${why}，未輸出`]); continue;
    }
    seen.set(key, { id: data.id, file });
    if (command === "check") { console.log(`✓ ${basename(file)}`); continue; }
    const target = outputPath(out, data.id);
    if (!target) { report(file, [`id ${data.id} 不能作為輸出檔名`]); continue; }
    const { samples, duration, sampleRate } = render(data);
    const wav = encodeWav(samples, sampleRate);
    await writeFile(target, wav);
    const loud = measureLoudness(samples, sampleRate);
    const lufsText = Number.isFinite(loud.lufs) ? loud.lufs.toFixed(1) : "-inf";
    console.log(`${basename(target)}  ${duration.toFixed(3)} 秒  ${wav.length.toLocaleString()} bytes  ${lufsText} LUFS  ${loud.truePeakDbTp.toFixed(1)} dBTP`);
    // 以積分響度（BS.1770 K 加權＋閘控）判定，不用簡單 RMS。
    if (targetLufs !== null) {
      const problems = judgeLoudness(loud, targetLufs, tolerance);
      if (problems.length) report(file, problems);
    }
  } catch (error) {
    report(file, [`處理失敗：${error.message}`]);
  }
}
if (files.length === 0 && !failed) { console.error("找不到任何 JSON"); failed++; }
if (failed) { console.error(`${failed} 個檔案未通過`); process.exitCode = 1; }
