// The new Kirito: names, limits, the switch, and the sword in its scabbard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { gaits } from '../docs/demos/floor-024/gait.js';
import { leg, refit, rig } from '../docs/demos/floor-024/kirito.js';

const read = name => {
  const bytes = readFileSync(new URL('../docs/demos/floor-024/'+name,import.meta.url)), size = bytes.readUInt32LE(12);
  return {bytes,json:JSON.parse(bytes.subarray(20,20+size))};
};
const files = {'hero_kirito.glb':[40000,2_200_000],'hero_kirito_low.glb':[13000,1_200_000]};

for (const [name,[triangles,size]] of Object.entries(files)) test(name+' keeps the names and limits',() => {
  const {bytes,json} = read(name), {nodes,meshes,skins,accessors,images} = json;
  assert.ok(bytes.length <= size,`${bytes.length} bytes`);
  assert.equal(skins.length,1);
  const joints = skins[0].joints.map(i => nodes[i].name), parts = meshes.flatMap(m => m.primitives);
  assert.ok(joints.length <= 60,`${joints.length} joints`);
  for (const bone of Object.values(rig.names)) assert.ok(joints.includes(bone),bone);
  for (const part of ['Front','Side','Back']) for (const side of 'LR') for (const i of [1,2,3]) assert.ok(joints.includes(part+i+side));
  const count = parts.reduce((sum,p) => sum+accessors[p.indices].count/3,0);
  assert.ok(count <= triangles,`${count} triangles`);
  assert.ok(parts.length <= 3,`${parts.length} draw calls`);
  assert.ok(parts.every(p => !('WEIGHTS_1' in p.attributes)),'four weights at most');
  assert.ok(images.length <= 3);
  for (const key of ['Blink','Smile']) assert.ok(meshes.some(m => m.extras?.targetNames?.includes(key)),key);
  const body = parts.map(p => accessors[p.attributes.POSITION]), top = Math.max(...body.map(a => a.max[1])), low = Math.min(...body.map(a => a.min[1]));
  assert.ok(Math.abs(low) < .01 && top > 1.72 && top < 1.76,`${low} to ${top}`);
});

test('both figures have the same joints',() => {
  const [a,b] = Object.keys(files).map(name => { const {nodes,skins} = read(name).json; return skins[0].joints.map(i => nodes[i].name).sort(); });
  assert.deepEqual(a,b);
});

test('only the measures of his legs change',() => {
  const all = {...gaits}, old = gaits.kirito;
  refit(all);
  assert.equal(gaits.kirito,old);
  for (const key of Object.keys(old)) if (!['leg','sole'].includes(key)) assert.equal(all.kirito[key],old[key],key);
  assert.equal(heroes.kirito.bladeLength,1.022);
});

test('his legs are as long as the joints of the figure say',() => {
  const {nodes} = read('hero_kirito.glb').json, node = name => nodes.find(n => n.name === name).translation;
  assert.ok(Math.abs(Math.hypot(...node('CalfL'))-leg.upper) < .002);
  assert.ok(Math.abs(Math.hypot(...node('FootL'))-leg.lower) < .002);
  assert.ok(leg.upper+leg.lower < leg.hip[1]);
});

test('a sheathed blade stays inside its scabbard and the guard rests on the mouth',() => {
  const {meshes,nodes,accessors} = read('arms.glb').json, guard = .072;
  const reach = name => { const a = meshes[nodes.find(n => n.name === name).mesh].primitives.map(p => accessors[p.attributes.POSITION]); return [Math.min(...a.map(q => q.min[1])),Math.max(...a.map(q => q.max[1]))]; };
  for (const letter of 'KA') {
    const [,tip] = reach('Sword_'+letter), [end] = reach('Scabbard_'+letter);
    assert.ok(tip-guard <= -end,`${letter}: blade ${tip-guard}, scabbard ${-end}`);
    assert.ok(tip+guard > -end,`${letter}: the old place pushed the tip through`);
  }
  assert.match(readFileSync(new URL('../docs/demos/floor-024/weapons.js',import.meta.url),'utf8'),/sheathed \?\? guardAt/);
});
