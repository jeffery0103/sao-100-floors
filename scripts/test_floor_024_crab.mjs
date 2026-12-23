// node --test scripts/test_floor_024_crab.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clashes, load } from './floor_024_clash.mjs';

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
const near = read('monster_crab.glb'), far = read('monster_crab_low.glb');
const joints = w => w.info.skins[0].joints.map(i => w.info.nodes[i].name);
const length = c => near.info.accessors[c.samplers[0].input].max[0];
const clip = name => near.info.animations.find(a => a.name === name);
const facts = near.info.nodes.find(n => n.extras).extras;

test('limits', () => {
  for (const [w, triangles, bytes, picture] of [[near, 16000, 1_100_000, 1024], [far, 5400, 400_000, 512]]) {
    assert.ok(w.info.accessors[w.part.indices].count / 3 <= triangles);
    assert.ok(w.bytes <= bytes);
    assert.equal(w.info.materials.length, 1);
    assert.equal(w.info.images.length, 1);
    assert.equal(w.info.meshes.length, 1);
    assert.ok(joints(w).length <= 48);
    const jpg = w.image(), at = jpg.findIndex((b, i) => b === 0xff && jpg[i + 1] >= 0xc0 && jpg[i + 1] <= 0xc2);
    assert.deepEqual([jpg.readUInt16BE(at + 5), jpg.readUInt16BE(at + 7)], [picture, picture]);
  }
});

test('joints have the agreed names, the same in both versions', () => {
  const legs = [1, 2, 3, 4].flatMap(i => ['A', 'B', 'C'].map(n => `leg${i}${n}`));
  const want = ['root', 'body', ...['eye', 'jaw', 'palp', 'armA', 'armB', 'hand', 'finger', ...legs].flatMap(n => [n + 'L', n + 'R'])];
  assert.deepEqual([...joints(near)].sort(), want.sort());
  assert.deepEqual(joints(far), joints(near));
});

test('every point hangs on one joint, and the crab stands on the ground, face to +Z', () => {
  for (const w of [near, far]) {
    for (const row of w.values(w.part.attributes.WEIGHTS_0)) assert.equal(Math.max(...row), 1);
    const box = w.info.accessors[w.part.attributes.POSITION];
    assert.ok(Math.abs(box.min[1]) < .012 && box.max[1] > .7 && box.max[1] < .9);
    assert.ok(box.max[2] > .95 && box.min[2] > -.7);
  }
});

test('clips: names, lengths, closed loops', () => {
  assert.deepEqual(near.info.animations.map(a => a.name), ['idle','feed','side','walk','threat','charge','pinch','hit','death']);
  assert.equal(far.info.animations, undefined);
  assert.ok(Math.abs(length(clip('idle')) - 4) < 1e-5);
  assert.ok(Math.abs(length(clip('threat')) - 2) < 1e-5);
  assert.ok(facts.pinch.windup >= .5 && facts.pinch.hit > facts.pinch.windup && facts.pinch.hit < length(clip('pinch')));
  assert.ok(facts.charge.off < facts.charge.hit && facts.charge.hit < facts.charge.stop);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x, i) => assert.ok(Math.abs(x - v.at(-1)[i]) < .02, `${name} jumps`));
  }
});

test('charge starts where threat ends', () => {
  const at = (name, joint, path, last) => {
    const a = clip(name), c = a.channels.find(c => near.info.nodes[c.target.node].name === joint && c.target.path === path);
    return near.values(a.samplers[c.sampler].output).at(last ? -1 : 0);
  };
  for (const n of ['body', 'armAR', 'handR', 'armAL', 'handL', 'leg1AL', 'leg3BR']) {
    const a = at('threat', n, 'rotation', true), b = at('charge', n, 'rotation', false);
    assert.ok(Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)) > .999, n);
  }
});

test('only the charge moves the root, by the noted distance', () => {
  const root = near.info.nodes.findIndex(n => n.name === 'root');
  for (const a of near.info.animations) {
    const track = a.channels.find(c => c.target.node === root);
    assert.equal(!!track, a.name === 'charge', a.name);
    if (track) assert.ok(Math.abs(near.values(a.samplers[track.sampler].output).at(-1)[2] - facts.charge.forward) < 1e-5);
  }
});

test('lengths and moments of the approved clips stay', () => {
  const want = {idle:4, feed:3, side:16/30, walk:32/30, threat:2, charge:1.9, pinch:1.6, hit:.6, death:2.2};
  for (const [name, t] of Object.entries(want)) assert.ok(Math.abs(length(clip(name)) - t) < 1e-4, name);
  assert.deepEqual([facts.charge.hit, facts.pinch.windup, facts.pinch.hit], [.633, .7, .8]);
});

// Every frame on the skinned mesh: see floor_024_clash.mjs.
const crab = load(new URL('../docs/shared/models/monsters/monster_crab.glb', import.meta.url));
for (const {name} of near.info.animations) test(`${name}: arms stay out of body, legs, the other arm and the ground`, () => {
  for (const [what, w] of Object.entries(clashes(crab, name)))
    assert.ok(w.depth <= (what === 'ground' ? .02 : .005), `${what}: ${(w.depth * 1000).toFixed(1)} mm in frame ${w.frame}, ${w.joint} in ${w.with}`);
});

// The crab fights back: right in front of it, it pinches within a second or so, and so it does while it is being hit.
import { createFoes } from '../docs/demos/floor-024/foes.js';
import { foes as kinds } from '../docs/demos/floor-024/foe-data.js';
const closeField = (seed, far = 1.1) => {
  let s = seed;
  const foes = createFoes([{kind:'crab',at:[0,-far]}],{stand:(x, z) => Math.hypot(x,z) < 14 ? 0 : null,random:() => (s = s*16807%2147483647)/2147483647});
  foes.player.radius = .26;
  return foes;
};
const firstAttack = (foes, blow = 0) => {
  const [crab] = foes.all;
  for (let i = 0; i < 600; i++) {
    foes.step();
    if (blow && i%20 === 0 && crab.state !== 'warning' && crab.state !== 'attack') crab.hurt(blow);
    if (crab.state === 'warning') return {at:i,id:crab.plan.id};
  }
  assert.fail('the crab never attacked: '+crab.state);
};

test('a crab right in front of the player pinches within a few seconds', () => {
  for (const seed of [3,7,11]) {
    const {at,id} = firstAttack(closeField(seed));
    assert.equal(id,'pinch');
    assert.ok(at < 180,'warned at step '+at);
  }
});

test('the crab still attacks while it is being hit', () => {
  for (const seed of [3,7,11]) {
    const foes = closeField(seed), {at} = firstAttack(foes,30);
    assert.ok(at < 240,'warned at step '+at);
    // And again after the first, before a few seconds are out.
    const [crab] = foes.all;
    let again = -1;
    for (let i = 0; i < 600 && again < 0; i++) { foes.step(); if (i%20 === 0 && !['warning','attack'].includes(crab.state)) crab.hurt(30); if (i > 60 && crab.state === 'warning') again = i; }
    assert.ok(again > 0,'no second attack');
  }
});

test('from a little way off it charges', () => {
  assert.equal(firstAttack(closeField(5,2.6)).id,'charge');
  assert.ok(kinds.crab.attacks.every(a => !a.after));
});
