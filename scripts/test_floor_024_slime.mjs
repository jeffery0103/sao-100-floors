// node --test scripts/test_floor_024_slime.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => {
  const data = readFileSync(new URL(`../docs/demos/floor-024/${name}`,import.meta.url));
  const size = data.readUInt32LE(12), info = JSON.parse(data.subarray(20,20+size)), bin = data.subarray(28+size);
  const kinds = {5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5126:[4,'readFloatLE',1]};
  const values = i => {
    const a = info.accessors[i], v = info.bufferViews[a.bufferView], n = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const [bytes,get,full] = kinds[a.componentType], stride = v.byteStride ?? n*bytes;
    return Array.from({length:a.count},(_,r) => Array.from({length:n},(_,c) => bin[get](v.byteOffset+r*stride+c*bytes)/(a.normalized ? full : 1)));
  };
  return {bytes:data.length,info,values,bones:info.skins[0].joints.map(i => info.nodes[i].name)};
};
const near = read('slime.glb'), far = read('slime_low.glb');
const clip = name => near.info.animations.find(a => a.name === name);
const length = name => near.info.accessors[clip(name).samplers[0].input].max[0];
const track = (name,bone,path) => {
  const a = clip(name), c = a.channels.find(c => near.info.nodes[c.target.node].name === bone && c.target.path === path);
  return c && near.values(a.samplers[c.sampler].output);
};
const facts = near.info.nodes.find(n => n.extras).extras;

test('limits: triangles, size, two draws, one picture', () => {
  for (const [model,triangles,bytes] of [[near,6000,600_000],[far,1600,200_000]]) {
    const {info} = model, parts = info.meshes.flatMap(m => m.primitives);
    assert.ok(parts.reduce((sum,p) => sum+info.accessors[p.indices].count/3,0) <= triangles);
    assert.ok(model.bytes <= bytes && parts.length === 2 && info.images.length === 1 && model.bones.length <= 14);
  }
});
test('both versions have the same joints and the marks that slime.js reads', () => {
  const want = ['root','base','middle','top','front','under','core','float','rope','shellA','shellB','sprig','bubblesA','bubblesB'];
  assert.deepEqual([...near.bones].sort(),want.sort());
  assert.deepEqual(far.bones,near.bones);
  // change() in slime.js counts on these numbers.
  assert.deepEqual(near.bones.slice(1,4),['base','middle','top']);
  for (const {info} of [near,far]) {
    const [inside,skin] = ['Inside','Skin'].map(n => info.meshes.find(m => m.name.endsWith(n)).primitives[0].attributes);
    assert.ok('_KIND' in inside && 'TEXCOORD_0' in inside && '_INFO' in skin && 'COLOR_0' in skin);
  }
});
test('a round ball of the agreed size on the ground, drawn from the far wall to the near wall', () => {
  for (const model of [near,far]) {
    const skin = model.info.meshes.find(m => m.name.endsWith('Skin')).primitives[0], {min,max} = model.info.accessors[skin.attributes.POSITION];
    assert.ok(Math.abs(max[0]-min[0]-.95) < .02 && Math.abs(max[1]-.85) < .01 && min[1] >= 0 && min[1] < .006);
    const info = model.values(skin.attributes._INFO), order = model.values(skin.indices).map(([i]) => [0,2,1][info[i][0]]);
    assert.ok(order.every((v,i) => !i || v >= order[i-1]));
  }
});
test('clips: names, lengths, closed loops', () => {
  assert.deepEqual(near.info.animations.map(a => a.name),['idle','move','alert','slam','spit','hit','death']);
  assert.equal(far.info.animations,undefined);
  assert.ok(Math.abs(length('idle')-4) < 1e-5 && Math.abs(length('move')-facts.move.length) < 1e-5);
  for (const name of facts.loops) for (const s of clip(name).samplers) {
    const v = near.values(s.output);
    v[0].forEach((x,i) => assert.ok(Math.abs(x-v.at(-1)[i]) < .01,`${name} jumps`));
  }
});
test('the slime stays in place and leaves the ground only in the noted time', () => {
  for (const a of near.info.animations) {
    const way = track(a.name,'root','translation');
    if (!way) continue;
    const air = facts[a.name];
    way.forEach(([x,y,z],i) => {
      assert.ok(Math.abs(x) < 1e-5 && Math.abs(z) < .13,a.name);
      if (air?.up && (i/30 <= air.up-.001 || i/30 >= air.down+.001)) assert.ok(Math.abs(y) < 1e-5,`${a.name} ${i}`);
    });
  }
});
test('the slam warns for half a second, spit brightens the core, death puts it out', () => {
  const tall = track('slam','middle','scale').map(s => s[1]), low = tall.slice(0,Math.round(facts.slam.up*30)).filter(v => v < .75).length/30;
  assert.ok(low >= .5 && Math.min(...tall.slice(Math.round(facts.slam.down*30))) < .5);
  const spit = track('spit','core','scale').map(s => s[0]);
  assert.ok(Math.abs(spit.indexOf(Math.max(...spit))/30-facts.spit.out) < .04);
  assert.ok(Math.abs(track('death','core','scale').at(-1)[0]-.62) < .001);
});
