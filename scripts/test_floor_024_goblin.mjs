// node --test scripts/test_floor_024_goblin.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => {
  const data = readFileSync(new URL(`../docs/shared/models/monsters/${name}`, import.meta.url));
  const size = data.readUInt32LE(12), info = JSON.parse(data.subarray(20, 20 + size)), bin = data.subarray(28 + size);
  const kinds = {5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5126:[4,'readFloatLE',1]};
  const values = i => {
    const a = info.accessors[i], v = info.bufferViews[a.bufferView], n = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const [bytes, get, full] = kinds[a.componentType], stride = v.byteStride ?? n * bytes;
    return Array.from({length:a.count}, (_, r) => Array.from({length:n}, (_, c) => bin[get](v.byteOffset + r * stride + c * bytes) / (a.normalized ? full : 1)));
  };
  const triangles = i => info.accessors[info.meshes[i].primitives[0].indices].count / 3;
  return {bytes:data.length, info, values, triangles, part:info.meshes[0].primitives[0]};
};
const near = read('monster_goblin.glb'), far = read('monster_goblin_low.glb');
const joints = g => g.info.skins[0].joints.map(i => g.info.nodes[i].name);
const clip = name => near.info.animations.find(a => a.name === name);
const length = name => near.info.accessors[clip(name).samplers[0].input].max[0];
const facts = near.info.nodes.find(n => n.extras).extras;

test('limits', () => {
  for (const [g, triangles, bytes] of [[near, 18000, 1_200_000], [far, 6000, 400_000]]) {
    assert.ok(g.triangles(0) + g.triangles(1) <= triangles);
    assert.ok(g.triangles(1) <= 900);
    assert.ok(g.bytes <= bytes);
    assert.equal(g.info.materials.length, 1);
    assert.equal(g.info.images.length, 1);
    assert.ok(joints(g).length <= 50);
  }
});

test('joints have the agreed names, the same in both versions', () => {
  const sides = ['ear','shoulder','upper','lower','hand','thumb','fingA1','fingA2','fingB1','fingB2','fingC1','fingC2','thigh','shin','foot','toes'].flatMap(n => [n + 'L', n + 'R']);
  const want = ['root','hips','spine','chest','neck','head','jaw','lid','tail1','tail2','tail3','gearS','gearF','sleeveR','coat1','coat2','scrap','weapon',...sides];
  assert.deepEqual([...joints(near)].sort(), want.sort());
  assert.deepEqual(joints(far), joints(near));
});

test('the staff is an object of its own in the right hand', () => {
  for (const g of [near, far]) {
    const staff = g.info.nodes.findIndex(n => n.name === 'HookStaff');
    assert.equal(g.info.nodes[staff].skin, undefined);
    assert.ok(g.info.nodes.find(n => n.name === 'weapon').children.includes(staff));
    assert.ok(g.info.nodes.find(n => n.name === 'handR').children.some(i => g.info.nodes[i].name === 'weapon'));
  }
});

test('weights add up to one and the creature stands on the ground', () => {
  for (const g of [near, far]) {
    for (const row of g.values(g.part.attributes.WEIGHTS_0)) assert.ok(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-6);
    const box = g.info.accessors[g.part.attributes.POSITION];
    assert.ok(Math.abs(box.min[1]) < .012);
    assert.ok(box.max[1] > 1.15 && box.max[1] < 1.3);
  }
});

test('clips: names, lengths, closed loops, moments', () => {
  assert.deepEqual(near.info.animations.map(a => a.name), ['idle','sneak','run','taunt','strike','throw','hit','flee','death']);
  assert.equal(far.info.animations, undefined);
  assert.ok(Math.abs(length('idle') - 4) < 1e-5);
  assert.ok(facts.strike.windup >= .5 && facts.strike.hit > facts.strike.windup && facts.strike.hit < length('strike'));
  assert.ok(facts.throw.release > facts.throw.take && facts.throw.release < length('throw'));
  assert.ok(facts.speed.run > 3 * facts.speed.sneak);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x, i) => assert.ok(Math.abs(x - v.at(-1)[i]) < .03, `${name} jumps`));
  }
});

test('only flee moves the root, and ends half turned round', () => {
  const root = near.info.nodes.findIndex(n => n.name === 'root');
  for (const a of near.info.animations) {
    const tracks = a.channels.filter(c => c.target.node === root);
    assert.equal(tracks.length > 0, a.name === 'flee', a.name);
    const turn = tracks.find(c => c.target.path === 'rotation');
    if (turn) assert.ok(Math.abs(near.values(a.samplers[turn.sampler].output).at(-1)[1]) > .999);
  }
});

test('nothing is deeper than 2 cm in the ground in any frame of any clip, near and far, staff too', () => {
  const above = near.info.nodes.map(() => -1);
  near.info.nodes.forEach((n, i) => n.children?.forEach(c => { above[c] = i; }));
  const order = near.info.nodes.map((_, i) => i).sort((a, b) => depth(a) - depth(b));
  function depth(i) { return above[i] < 0 ? 0 : 1 + depth(above[i]); }
  const turn = ([x,y,z,w], [a,b,c]) => {
    const p = 2 * (y * c - z * b), q = 2 * (z * a - x * c), r = 2 * (x * b - y * a);
    return [a + w * p + y * r - z * q, b + w * q + z * p - x * r, c + w * r + x * q - y * p];
  };
  const times = ([x,y,z,w], [a,b,c,d]) => [w*a + x*d + y*c - z*b, w*b - x*c + y*d + z*a, w*c + x*b - y*a + z*d, w*d - x*a - y*b - z*c];
  const models = [near, far].map(g => {
    const at = g.part.attributes, ids = g.info.skins[0].joints, staff = g.info.nodes.find(n => n.name === 'HookStaff');
    return {points:g.values(at.POSITION), joints:g.values(at.JOINTS_0), weights:g.values(at.WEIGHTS_0), ids,
      rest:g.values(g.info.skins[0].inverseBindMatrices).map(m => m.slice(12, 15)), staff:g.values(g.info.meshes[staff.mesh].primitives[0].attributes.POSITION)};
  });
  const weapon = near.info.nodes.findIndex(n => n.name === 'weapon');
  for (const a of near.info.animations) {
    const tracks = a.channels.map(c => ({node:c.target.node, path:c.target.path, rows:near.values(a.samplers[c.sampler].output)}));
    const low = [[Infinity, 0], [Infinity, 0]];
    for (let f = 0; f < tracks[0].rows.length; f++) {
      const q = near.info.nodes.map(n => n.rotation ?? [0,0,0,1]), t = near.info.nodes.map(n => n.translation ?? [0,0,0]);
      for (const k of tracks) (k.path === 'rotation' ? q : t)[k.node] = k.rows[f];
      for (const i of order) if (above[i] >= 0) {
        const p = above[i], s = turn(q[p], t[i]);
        t[i] = [t[p][0] + s[0], t[p][1] + s[1], t[p][2] + s[2]];
        q[i] = times(q[p], q[i]);
      }
      models.forEach((m, g) => {
        const see = y => { if (!(y >= low[g][0])) low[g] = [y, f / 30]; };
        m.points.forEach((p, i) => {
          let y = 0;
          for (let k = 0; k < 4; k++) {
            const w = m.weights[i][k], j = m.joints[i][k];
            if (w) y += w * (turn(q[m.ids[j]], p.map((x, c) => x + m.rest[j][c]))[1] + t[m.ids[j]][1]);
          }
          see(y);
        });
        for (const p of m.staff) see(turn(q[weapon], p)[1] + t[weapon][1]);
      });
    }
    low.forEach(([y, s], g) => assert.ok(y >= -.02 && y < .02, `${a.name}, ${g ? 'far' : 'near'}: ${(-y * 1000).toFixed(1)} mm deep at ${s.toFixed(2)} s`));
    console.log(a.name, low.map(([y]) => (y * 1000).toFixed(1) + ' mm').join(', '));
  }
});
