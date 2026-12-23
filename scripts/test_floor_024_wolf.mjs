// node --test scripts/test_floor_024_wolf.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => {
  const data = readFileSync(new URL(`../docs/shared/models/monsters/${name}`, import.meta.url));
  const size = data.readUInt32LE(12), info = JSON.parse(data.subarray(20, 20 + size)), bin = data.subarray(28 + size);
  const kinds = {5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5125:[4,'readUInt32LE',1],5126:[4,'readFloatLE',1]};
  const values = i => {
    const a = info.accessors[i], v = info.bufferViews[a.bufferView], n = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const [bytes, get, full] = kinds[a.componentType], stride = v.byteStride ?? n * bytes;
    return Array.from({length:a.count}, (_, r) => Array.from({length:n}, (_, c) => bin[get](v.byteOffset + r * stride + c * bytes) / (a.normalized ? full : 1)));
  };
  return {bytes:data.length, info, values, part:info.meshes[0].primitives[0]};
};
const near = read('monster_reedshade_wolf.glb'), far = read('monster_reedshade_wolf_low.glb');
const joints = w => w.info.skins[0].joints.map(i => w.info.nodes[i].name);
const length = c => near.info.accessors[c.samplers[0].input].max[0];
const clip = name => near.info.animations.find(a => a.name === name);

test('limits', () => {
  for (const [w, triangles, bytes] of [[near, 22000, 1_300_000], [far, 7200, 400_000]]) {
    assert.ok(w.info.accessors[w.part.indices].count / 3 <= triangles);
    assert.ok(w.bytes <= bytes);
    assert.equal(w.info.materials.length, 1);
    assert.equal(w.info.meshes.length, 1);
    assert.ok(joints(w).length <= 45);
  }
});

test('joints have the agreed names, the same in both versions', () => {
  const sides = ['ear','lid','reed','blade','foreA','foreB','foreC','foreD','hindA','hindB','hindC','hindD'].flatMap(n => [n + 'L', n + 'R']);
  const want = ['root','hips','spine','chest','neckA','neckB','head','jaw','maneBack','maneChest','tail1','tail2','tail3','tail4','tail5',...sides];
  assert.deepEqual([...joints(near)].sort(), want.sort());
  assert.deepEqual(joints(far), joints(near));
});

test('weights add up to one and the wolf stands on the ground, nose to +Z', () => {
  for (const w of [near, far]) {
    for (const row of w.values(w.part.attributes.WEIGHTS_0)) assert.ok(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-6);
    const box = w.info.accessors[w.part.attributes.POSITION];
    assert.ok(Math.abs(box.min[1]) < .012);
    assert.ok(box.max[2] > .75 && box.max[1] > 1.3 && box.max[1] < 1.45);
  }
});

test('clips: names, lengths, closed loops', () => {
  assert.deepEqual(near.info.animations.map(a => a.name), ['idle','walk','run','growl','bite','leap','hit','death']);
  assert.equal(far.info.animations, undefined);
  const facts = near.info.nodes.find(n => n.extras).extras;
  assert.ok(Math.abs(length(clip('idle')) - 4) < 1e-5);
  assert.ok(facts.bite.windup >= .5 && facts.bite.hit < length(clip('bite')));
  assert.ok(facts.speed.run > 3 * facts.speed.walk);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x, i) => assert.ok(Math.abs(x - v.at(-1)[i]) < .02, `${name} jumps`));
  }
});

test('only the leap moves the root, by the noted distance', () => {
  const root = near.info.nodes.findIndex(n => n.name === 'root');
  for (const a of near.info.animations) {
    const track = a.channels.find(c => c.target.node === root);
    assert.equal(!!track, a.name === 'leap', a.name);
    if (track) assert.ok(Math.abs(near.values(a.samplers[track.sampler].output).at(-1)[2] - 2.4) < 1e-5);
  }
});
