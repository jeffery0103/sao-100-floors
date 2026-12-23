import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = readFileSync(new URL('../docs/demos/floor-024/rival.glb',import.meta.url));
const size = file.readUInt32LE(12), info = JSON.parse(file.subarray(20,20+size)), body = file.subarray(28+size);
const {meshes,accessors,nodes,bufferViews,animations,images,skins,materials} = info;
const named = name => nodes.find(n => n.name === name);
const faces = name => meshes[named(name).mesh].primitives.reduce((sum,p) => sum+accessors[p.indices].count/3,0);
const floats = index => {
  const a = accessors[index], v = bufferViews[a.bufferView], wide = {SCALAR:1,VEC3:3,VEC4:4}[a.type], from = (v.byteOffset ?? 0)+(a.byteOffset ?? 0);
  return Array.from({length:a.count},(_,i) => Array.from({length:wide},(_,k) => body.readFloatLE(from+(i*wide+k)*4)));
};

test('the rival keeps his limits', () => {
  assert.ok(file.length <= 2_000_000 && faces('Rival') <= 38000 && faces('Spear_R') <= 1200);
  assert.ok(images.length === 2 && skins.length === 1 && materials.length === 1);
  const part = meshes[named('Rival').mesh].primitives[0], {min,max} = accessors[part.attributes.POSITION];
  assert.ok(Math.abs(min[1]) < .006 && max[1] > 1.75 && max[1] < 1.80);
  assert.equal(part.attributes.JOINTS_1,undefined,'at most four bones a point');
});
test('he has the bones that the poses ask for, and two sash chains', () => {
  const pairs = ['Clavicle','Arm','Forearm','Hand','Fingers','Tips','Thumb','Thigh','Calf','Foot','Toe'].flatMap(n => [n+'R',n+'L']);
  const sash = ['SashA','SashB'].flatMap(n => [1,2,3].map(i => n+i));
  for (const name of ['Root','Pelvis','Spine','Chest','Neck','Head',...pairs,...sash]) assert.ok(skins[0].joints.some(i => nodes[i].name === name),name);
  for (const name of ['Grip_R','Base_R','Tip_R']) assert.ok(named('Spear_R').children.some(i => nodes[i].name === name),name);
  assert.ok(Math.abs(named('Tip_R').translation[1]-1.388) < 1e-3,'the point lies along +Y from the grip');
});
test('his face can blink, laugh and look stern', () => {
  assert.deepEqual([...meshes[named('Rival').mesh].extras.targetNames].sort(),['Blink','Grin','Stern']);
});
test('the resting clip lasts four seconds and ends as it begins', () => {
  assert.equal(animations.length,1);
  const [clip] = animations;
  assert.equal(clip.name,'idle');
  for (const {input,output} of clip.samplers) {
    assert.ok(Math.abs(accessors[input].max[0]-4) < 1e-3);
    const list = floats(output), a = list[0], b = list.at(-1);
    const same = Math.hypot(...a.map((v,i) => v-b[i])), turned = Math.hypot(...a.map((v,i) => v+b[i]));
    assert.ok(Math.min(same,a.length === 4 ? turned : same) < 1e-3);
  }
});
