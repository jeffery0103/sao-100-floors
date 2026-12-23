// node --test scripts/test_floor_024_lockguard.mjs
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
  return {bytes:data.length, info, values, image};
};
const near = read('monster_lockguard.glb'), far = read('monster_lockguard_low.glb');
const points = w => w.info.meshes[0].primitives;
const joints = w => w.info.skins[0].joints.map(i => w.info.nodes[i].name);
const length = c => near.info.accessors[c.samplers[0].input].max[0];
const clip = name => near.info.animations.find(a => a.name === name);
const facts = near.info.nodes.find(n => n.extras).extras;


test('limits', () => {
  for (const [w, triangles, bytes, picture] of [[near, 18000, 1_200_000, 1024], [far, 5300, 450_000, 512]]) {
    assert.ok(points(w).reduce((s, p) => s + w.info.accessors[p.indices].count / 3, 0) <= triangles);
    assert.ok(w.bytes <= bytes);
    assert.ok(w.info.materials.some(m => m.name === 'LockguardEye'));
    assert.equal(w.info.materials.length, 2);
    assert.equal(w.info.images.length, 1);
    assert.equal(w.info.meshes.length, 1);
    assert.ok(joints(w).length <= 40);
    const jpg = w.image(), at = jpg.findIndex((b, i) => b === 0xff && jpg[i + 1] >= 0xc0 && jpg[i + 1] <= 0xc2);
    assert.deepEqual([jpg.readUInt16BE(at + 5), jpg.readUInt16BE(at + 7)], [picture, picture]);
  }
});

test('joints have the agreed names, the same in both versions', () => {
  const want = ['root','hips','body','head','eye','wheel','boiler','cap','armR','pistonA','pistonB','pistonC','hammer',...Array.from({length:9}, (_, i) => `chain${i + 1}`),
    'armL','foreL','shield','weed',...['thigh','shin','foot'].flatMap(n => [n + 'L', n + 'R']),...['F','FL','FR','L','R','BL','BR','B'].map(n => 'skirt' + n)];
  assert.deepEqual([...joints(near)].sort(), want.sort());
  assert.deepEqual(joints(far), joints(near));
});

test('iron is stiff: one joint for each point, only chain links lie between two', () => {
  for (const w of [near, far]) for (const part of points(w)) {
    const names = joints(w), on = w.values(part.attributes.JOINTS_0);
    w.values(part.attributes.WEIGHTS_0).forEach((row, i) => {
      const used = row.flatMap((v, k) => v > 0 ? [names[on[i][k]]] : []);
      assert.ok(used.length === 1 || used.length === 2 && used.every(n => n?.startsWith('chain')), used.join());
    });
  }
});

test('stands on the ground, 2.6 m high', () => {
  for (const w of [near, far]) {
    const boxes = points(w).map(p => w.info.accessors[p.attributes.POSITION]);
    assert.ok(Math.abs(Math.min(...boxes.map(b => b.min[1]))) < .012);
    assert.ok(Math.abs(Math.max(...boxes.map(b => b.max[1])) - 2.6) < .02);
  }
});

test('clips: names, lengths, closed loops', () => {
  assert.deepEqual(near.info.animations.map(a => a.name), ['idle','walk','alert','punch','slam','block','hit','death']);
  assert.equal(far.info.animations, undefined);
  for (const [name, t] of [['idle', 4], ['walk', 1.6], ['alert', 2], ['punch', 3.8], ['slam', 2.6], ['block', 1.2], ['hit', .7], ['death', 3.4]]) assert.ok(Math.abs(length(clip(name)) - t) < 1e-4, name);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x, i) => assert.ok(Math.abs(x - v.at(-1)[i]) < .02, `${name} jumps`));
  }
});

test('punch: long warning, fast blow, slow way back', () => {
  const {windup, hit, hold, back, weak, place} = facts.punch;
  assert.ok(windup >= .9 && hit - windup <= .15 && back - hold >= 1.5);
  assert.deepEqual(weak, [hold, back]);
  assert.ok(place[2] > 3);
  assert.equal(facts.weakspot, 'wheel');
});

test('brightness of the eye is noted for every clip', () => {
  for (const a of near.info.animations) {
    const run = facts.eye[a.name];
    assert.equal(run[0][0], 0);
    run.slice(1).forEach(([t], i) => assert.ok(t > run[i][0]));
    assert.ok(Math.abs(run.at(-1)[0] - length(a)) < 1e-4, a.name);
  }
  assert.equal(facts.eye.death.at(-1)[1], 0);
});

test('no clip moves the root', () => {
  const root = near.info.nodes.findIndex(n => n.name === 'root');
  for (const a of near.info.animations) assert.ok(!a.channels.some(c => c.target.node === root), a.name);
});
