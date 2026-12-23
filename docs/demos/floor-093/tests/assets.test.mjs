// 素材與設定檔：TC-16 樂譜、TC-17 音效、TC-18 天空。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { check } from '../../../shared/audio/synth/synth.mjs';
import { validatePreset } from '../../../shared/sky/sky-core.js';
import { skyVariant, SKY_VARIANTS } from '../sky/variants.mjs';

const here = p => new URL(p, import.meta.url);
const sky = JSON.parse(readFileSync(here('../sky/floor-093.json'), 'utf8'));

test('天空設定與兩個變體都通過共用校驗', () => {
  assert.equal(sky.floor, 93);
  for (const k of SKY_VARIANTS) assert.deepEqual(validatePreset(skyVariant(sky, k)), [], k);
});

test('平常是鎖在深夜的極夜，有綠紫的細線；沒有登記星座', () => {
  const h = sky.time.lock;
  assert.ok(typeof h === 'number' ? h >= 20 || h <= 3 : ['midnight', 'night'].includes(h), '鎖定時刻 ' + h);
  assert.ok(sky.specials.aurora.intensity > 0);
  assert.ok(!('constellations' in sky));
});

test('第三條血沒有細線、幾乎沒有星光；勝利改成黎明', () => {
  const n = skyVariant(sky, 'night'), d = skyVariant(sky, 'dawn');
  assert.equal(n.specials.aurora, null); assert.ok(n.stars.brightness <= .2); assert.equal(n.time.lock, sky.time.lock);
  assert.equal(d.specials.aurora, null); assert.equal(d.time.lock, 'dawn');
  assert.throws(() => skyVariant(sky, 'noon'));
  assert.equal(skyVariant(sky, 'base').specials.aurora.intensity, sky.specials.aurora.intensity, '衍生時不能改到原本的設定');
});

const load = dir => readdirSync(here(dir)).filter(f => f.endsWith('.json')).map(f => [f, JSON.parse(readFileSync(here(dir + f), 'utf8'))]);
const music = load('../audio/music/'), sfx = load('../audio/sfx/');

test('三段樂譜：守誓、花影、極夜，通過校驗，原創，沒有合唱與鐘聲', () => {
  assert.deepEqual(music.map(([, t]) => t.id).sort(), ['f093-night', 'f093-oath', 'f093-shade']);
  for (const [f, t] of music) {
    assert.deepEqual(check(t), [], f); assert.equal(t.original, true, f);
    for (const k in t.instruments) assert.ok(!/choir|chorus|bell|chime/i.test(k), `${f} 的 ${k}`);
  }
});

test('樂譜只用動機前三音：沒有一個聲部依序奏出完整的 B–D–E–F♯–A', () => {
  const motif = [11, 2, 4, 6, 9];                                       // 音高類別：B D E F# A
  for (const [f, t] of music) for (const v of t.voices) {
    const pcs = v.sequence.filter(Boolean).flatMap(k => t.patterns[k].map(n => n[1] % 12));
    const line = pcs.filter((p, i) => p !== pcs[i - 1]).join(',');
    assert.ok(!line.includes(motif.join(',')), `${f} 的 ${v.instrument}`);
  }
});

test('音效：通過校驗，原創，id 與檔名一致', () => {
  assert.ok(sfx.length >= 8);
  for (const [f, e] of sfx) {
    assert.deepEqual(check(e), [], f); assert.equal(e.original, true, f);
    assert.ok(Array.isArray(e.layers) && e.layers.length, f); assert.equal(e.id, 'f093-' + f.replace('.json', ''), f);
  }
});
