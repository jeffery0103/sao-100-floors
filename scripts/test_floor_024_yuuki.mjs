// Yuuki: names, limits and the switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { gaits } from '../docs/demos/floor-024/gait.js';
import { enlist, hair, rig } from '../docs/demos/floor-024/yuuki.js';

const read = name => {
  const bytes = readFileSync(new URL('../docs/demos/floor-024/'+name,import.meta.url)), size = bytes.readUInt32LE(12);
  return {bytes,json:JSON.parse(bytes.subarray(20,20+size))};
};
const files = {'hero_yuuki.glb':[40000,2_200_000],'hero_yuuki_low.glb':[13000,1_200_000]};

for (const [name,[triangles,size]] of Object.entries(files)) test(name+' keeps the names and limits',() => {
  const {bytes,json} = read(name), {nodes,meshes,skins,accessors,images} = json;
  assert.ok(bytes.length <= size,`${bytes.length} bytes`);
  assert.equal(skins.length,1);
  const joints = skins[0].joints.map(i => nodes[i].name), parts = meshes.flatMap(m => m.primitives);
  assert.ok(joints.length <= 60,`${joints.length} joints`);
  for (const bone of Object.values(rig.names)) assert.ok(joints.includes(bone),bone);
  for (const part of ['Front','Side','Back']) for (const side of 'LR') for (const i of [1,2]) assert.ok(joints.includes(part+i+side));
  for (const [chain,{count}] of Object.entries(hair)) for (let i = 1; i <= count; i++) assert.ok(joints.includes(chain+i));
  const count = parts.reduce((sum,p) => sum+accessors[p.indices].count/3,0);
  assert.ok(count <= triangles,`${count} triangles`);
  assert.ok(parts.length <= 3,`${parts.length} draw calls`);
  assert.ok(parts.every(p => !('WEIGHTS_1' in p.attributes)),'four weights at most');
  assert.ok(images.length <= 3);
  for (const key of ['Blink','Smile']) assert.ok(meshes.some(m => m.extras?.targetNames?.includes(key)),key);
  const body = parts.map(p => accessors[p.attributes.POSITION]), top = Math.max(...body.map(a => a.max[1])), low = Math.min(...body.map(a => a.min[1]));
  assert.ok(Math.abs(low) < .01 && top > 1.60 && top < 1.68,`${low} to ${top}`);
});

test('both figures have the same joints',() => {
  const [a,b] = Object.keys(files).map(name => { const {nodes,skins} = read(name).json; return skins[0].joints.map(i => nodes[i].name).sort(); });
  assert.deepEqual(a,b);
});

test('she is a guest: not in the fighters table until the party is built, never remembered',async () => {
  assert.deepEqual(Object.keys(heroes),['kirito','asuna']);
  const {storedHero} = await import('../docs/demos/floor-024/heroes.js');
  assert.equal(storedHero(() => ({getItem:() => 'yuuki'})).guest,true);
  assert.equal(storedHero(() => ({getItem:() => 'nobody'})).id,'kirito');
  const all = {...heroes}, steps = {...gaits};
  enlist(all,steps);
  assert.equal(all.yuuki.letter,'Y');
  assert.ok(Object.values(heroes).every(h => !h.arms));
  // Her own cuts and skills since phase 2 of yuuki-skills/design.md (test_floor_024_yuuki_skills.mjs).
  assert.notEqual(all.yuuki.skills,heroes.kirito.skills);
  assert.notEqual(all.yuuki.moves,heroes.kirito.moves);
  assert.ok(steps.yuuki.leg.upper+steps.yuuki.leg.lower < steps.yuuki.leg.hip[1]);
});

test('the light reaches her own blade tip, and hits keep their length',() => {
  const all = {...heroes}, tip = read('arms_yuuki.glb').json.nodes.find(n => n.name === 'Tip_Y').translation[1];
  enlist(all,{...gaits});
  assert.ok(Math.abs(all.yuuki.drawnLength-tip) < .001);
  assert.equal(all.yuuki.bladeLength,heroes.kirito.bladeLength);
  assert.ok(Object.values(heroes).every(h => !h.drawnLength));
});
