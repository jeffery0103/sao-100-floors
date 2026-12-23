import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check } from "../synth.mjs";
import { createScorePlayer, lengthOf, notesIn, secondsOf } from "../score-player.mjs";
import { createSceneChooser, createSceneMusic } from "../scene-music.mjs";

const load = name => JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), "utf8"));
const loopScore = load("track-example.json");
const cueScore = load("cue-example.json");

// 只記錄呼叫的假 AudioContext，不出聲。
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = extra => ({ connect: n => n, disconnect() {}, ...extra });
  const ctx = {
    currentTime: 0, sampleRate: 8000, destination: node(), started: 0,
    createGain: () => node({ gain: param() }),
    createOscillator: () => node({ frequency: param(), start() { ctx.started++; }, stop() {} }),
    createBufferSource: () => node({ start() { ctx.started++; }, stop() {} }),
    createBuffer: (_c, n) => ({ getChannelData: () => new Float32Array(n) }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createStereoPanner: () => node({ pan: param() }),
  };
  return ctx;
}

test("範例短曲通過校驗", () => {
  assert.deepEqual(check(cueScore), []);
});

test("notesIn：循環曲繞回、短曲播完即停", () => {
  const len = lengthOf(loopScore);
  const first = notesIn(loopScore, 0, len).length;
  assert.equal(notesIn(loopScore, len, 2 * len).length, first);
  assert.equal(notesIn(cueScore, lengthOf(cueScore), 100).length, 0);
  assert.ok(notesIn(cueScore, 0, 1).every(n => n.beat >= 0 && n.beat < 1));
});

test("判斷器：戰鬥要持續 engage 秒才切、結束後維持 calm 秒", () => {
  const choose = createSceneChooser({ engage: 0.5, calm: 4 });
  assert.equal(choose({ fighting: true }, 0.3), "field");
  assert.equal(choose({ fighting: true }, 0.3), "fight");
  assert.equal(choose({}, 3.9), "fight");
  assert.equal(choose({}, 0.2), "field");
  // 短暫接觸後離開不算戰鬥
  assert.equal(choose({ fighting: true }, 0.2), "field");
  assert.equal(choose({}, 0.1), "field");
});

test("判斷器：離開城鎮維持 linger 秒，區域對應與 Boss、決鬥優先", () => {
  const choose = createSceneChooser({ linger: 3, zoneKinds: { pier: "harbor", plaza: "town" } });
  assert.equal(choose({ zone: "plaza" }, 0.1), "town");
  assert.equal(choose({ zone: "pier" }, 2), "town");
  assert.equal(choose({ zone: "pier" }, 1.5), "harbor");
  assert.equal(choose({ boss: 2, fighting: true }, 0.1), "boss2");
  assert.equal(choose({ duel: true }, 0.1), "duel");
});

test("場景配樂：start 前不出聲，插播短曲在指定秒數後開始並於播完回到場景曲", () => {
  const ctx = fakeContext();
  const music = createSceneMusic(() => ctx, { loop: loopScore, cue: cueScore }, { trackOf: () => "loop" });
  music.update({}, 0.1);
  assert.equal(music.playing, null);
  music.start();
  music.update({}, 0.1);
  assert.equal(music.playing, "loop");
  assert.ok(ctx.started > 0);
  assert.equal(music.cue("missing"), false);
  assert.ok(music.cue("cue", 1));
  assert.equal(music.update({}, 0.5), "loop");
  assert.equal(music.update({}, 0.6), "loop");
  assert.equal(music.update({}, 0.1), "cue");
  const length = secondsOf(cueScore) + 1;
  let t = 0;
  while (music.update({}, 0.1) === "cue") t += 0.1;
  assert.ok(Math.abs(t - (length - 0.1)) < 0.25, `插播長度 ${t}`);
  assert.equal(music.playing, "loop");
});

test("播放器：無 context 或無樂譜時不播，同曲重複不重播", () => {
  const ctx = fakeContext();
  let on = null;
  const player = createScorePlayer(() => on, { loop: loopScore });
  assert.equal(player.play("loop"), false);
  on = ctx;
  assert.equal(player.play("none"), false);
  assert.equal(player.play("loop"), true);
  player.update();
  const n = ctx.started;
  assert.equal(player.play("loop"), true);
  player.update();
  assert.equal(ctx.started, n);
  assert.throws(() => createSceneMusic(() => ctx, {}, {}), TypeError);
});
