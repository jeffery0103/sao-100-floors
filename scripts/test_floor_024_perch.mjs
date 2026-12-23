// node --test scripts/test_floor_024_perch.mjs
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
  const image = () => { const v = info.bufferViews[info.images[0].bufferView]; return bin.subarray(v.byteOffset, v.byteOffset + v.byteLength); };
  return {bytes:data.length, info, values, image, part:info.meshes[0].primitives[0]};
};
const near = read('monster_perch.glb'), far = read('monster_perch_low.glb');
const joints = w => w.info.skins[0].joints.map(i => w.info.nodes[i].name);
const length = c => near.info.accessors[c.samplers[0].input].max[0];
const clip = name => near.info.animations.find(a => a.name === name);
const facts = near.info.nodes.find(n => n.extras).extras;
const at = (name, joint, path, last) => {
  const a = clip(name), c = a.channels.find(c => near.info.nodes[c.target.node].name === joint && c.target.path === path);
  return near.values(a.samplers[c.sampler].output).at(last ? -1 : 0);
};

test('limits', () => {
  for (const [w, triangles, bytes, picture] of [[near, 14000, 1_000_000, 1024], [far, 4800, 400_000, 512]]) {
    assert.ok(w.info.accessors[w.part.indices].count / 3 <= triangles);
    assert.ok(w.bytes <= bytes);
    assert.equal(w.info.materials.length, 1);
    assert.equal(w.info.materials[0].alphaMode, undefined);
    assert.equal(w.info.images.length, 1);
    assert.equal(w.info.meshes.length, 1);
    assert.ok(joints(w).length <= 36);
    const jpg = w.image(), i = jpg.findIndex((b, i) => b === 0xff && jpg[i + 1] >= 0xc0 && jpg[i + 1] <= 0xc2);
    assert.deepEqual([jpg.readUInt16BE(i + 5), jpg.readUInt16BE(i + 7)], [picture, picture]);
  }
});

test('joints have the agreed names, the same in both versions', () => {
  const want = ['root','head','jaw',...[1,2,3,4,5,6,7].map(i => `spine${i}`),'tailUp1','tailUp2','tailLow1','tailLow2','sailA1','sailA2','sailB1','sailB2','finBack','finAnal',
    ...['eye','gill','pecA','pecB','ventral'].flatMap(n => [n + 'L', n + 'R'])];
  assert.deepEqual([...joints(near)].sort(), want.sort());
  assert.deepEqual(joints(far), joints(near));
});

test('weights add up to one; 1.4 m long, on the ground, mouth to +Z', () => {
  for (const w of [near, far]) {
    for (const row of w.values(w.part.attributes.WEIGHTS_0)) assert.ok(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-6);
    const box = w.info.accessors[w.part.attributes.POSITION];
    assert.ok(Math.abs(box.min[1]) < .012 && box.max[1] > .9 && box.max[1] < 1);
    assert.ok(Math.abs(box.max[2] - box.min[2] - 1.4) < .03 && box.max[2] > .6);
  }
});

test('clips: names, lengths, closed loops', () => {
  assert.deepEqual(near.info.animations.map(a => a.name), ['lurk','swim','cue','leap','flop','dive','hit','death']);
  assert.equal(far.info.animations, undefined);
  for (const [name, time] of [['lurk', 4], ['cue', 2], ['leap', .9], ['flop', 3], ['dive', .8]]) assert.ok(Math.abs(length(clip(name)) - time) < 1e-5, name);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x, i) => assert.ok(Math.abs(x - v.at(-1)[i]) < .02, `${name} jumps`));
  }
  assert.ok(facts.leap.bite > facts.leap.open[1] && facts.leap.bite < facts.leap.time);
  assert.ok(facts.flop.slaps.every(t => t < facts.flop.time));
  assert.ok(facts.speed.swim > 1);
});

test('cue, leap, flop, dive and lurk follow each other without a jump', () => {
  for (const [a, b, start] of [['lurk','cue',true], ['cue','leap'], ['leap','flop'], ['flop','dive']]) for (const n of ['spine3','head','spine7','tailUp1']) {
    const p = at(a, n, 'rotation', !start), q = at(b, n, 'rotation');
    assert.ok(Math.abs(p.reduce((s, x, i) => s + x * q[i], 0)) > .999, `${a} ${b} ${n}`);
  }
  const p = at('dive', 'spine3', 'rotation', true), q = at('lurk', 'spine3', 'rotation');
  assert.ok(Math.abs(p.reduce((s, x, i) => s + x * q[i], 0)) > .999);
});

test('no clip moves the root: the path of the leap belongs to the game', () => {
  const root = near.info.nodes.findIndex(n => n.name === 'root');
  assert.equal(facts.leap.path, 'game');
  for (const a of near.info.animations) assert.ok(!a.channels.some(c => c.target.node === root), a.name);
});
