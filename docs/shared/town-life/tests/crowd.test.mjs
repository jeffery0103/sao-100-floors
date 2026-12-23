import { register } from 'node:module';
// Match the browser import map without copying the vendored module or requiring an npm install.
const three = new URL('../../../demos/floor-041/three.module.min.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  return s === 'three' ? {url:${JSON.stringify(three)},format:'module',shortCircuit:true} : next(s, c);
}`)}`);
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three');
const { bakeWalk, bakeCrowdModel, createTownCrowd } = await import('../crowd.js');
const { fit, routeFrom } = await import('../walk.js');

// A two-bone column 2 m tall whose upper bone swings, with a 'Walk' clip.
function tinyModel() {
  const geometry = new THREE.BoxGeometry(.4,2,.4,1,4,1);
  geometry.translate(0,1,0);
  const pos = geometry.attributes.position, idx = [], wt = [];
  for (let i=0;i<pos.count;i++) { idx.push(pos.getY(i) > 1 ? 1 : 0,0,0,0); wt.push(1,0,0,0); }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(idx,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(wt,4));
  const root = new THREE.Bone(), upper = new THREE.Bone();
  root.name = 'root'; upper.name = 'upper'; upper.position.y = 1; root.add(upper);
  const body = new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
  body.name = 'Body';
  body.add(root);
  body.bind(new THREE.Skeleton([root,upper]));
  const scene = new THREE.Group();
  scene.add(body);
  const turn = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),a).toArray();
  const clip = new THREE.AnimationClip('Walk',1,[new THREE.QuaternionKeyframeTrack('upper.quaternion',[0,.5,1],[...turn(0),...turn(.6),...turn(0)])]);
  return {scene,animations:[clip]};
}

test('the walk is baked per frame and the top of the body is marked as head', () => {
  const g = tinyModel(), body = g.scene.children[0];
  const {vat,head,count,frames} = bakeWalk(g.scene,body,g.animations[0],{frames:4});
  assert.equal(vat.image.width,count); assert.equal(vat.image.height,4); assert.equal(frames,4);
  const top = [...head.keys()].find(i => head[i] === 1), x = f => vat.image.data[(f*count+top)*4];
  assert.ok(Math.abs(x(2)-x(0)) > .1,'the upper part moves');
  assert.ok(head.some(h => h === 0) && head.some(h => h === 1));
});

test('a baked model has no skin and carries the head mark; a model without the clip is refused', async () => {
  const kit = await bakeCrowdModel(tinyModel(),{frames:4});
  assert.equal(kit.geometry.attributes.skinIndex,undefined);
  assert.ok(kit.geometry.attributes.head);
  assert.equal(typeof kit.material.onBeforeCompile,'function');
  const shader = {uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};
  kit.material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.vat && shader.vertexShader.includes('texelFetch') && shader.fragmentShader.includes('vHair'));
  await assert.rejects(bakeCrowdModel(tinyModel(),{clip:'Run'}));
});

test('the crowd draws at most its cap per device, with per-person clothes, and cleans up', async () => {
  const streets = [{id:'main',path:[[-30,0],[30,0]]}], free = (x, y) => Math.abs(y) < 3 && Math.abs(x) < 32;
  const routes = [routeFrom(streets,{streets:['main']})];
  for (const r of routes) fit(r,free);
  const scene = new THREE.Scene(), names = ['a','b','c'];
  const models = {laptop:names.map(n => ({name:n,url:n})),phone:[{name:'a',url:'a'}]};
  const crowd = createTownCrowd({scene,routes,models,load:async () => tinyModel(),caps:{laptop:6,phone:2},pool:20,rng:() => .5});
  const player = {x:0,z:0};
  crowd.update(player,12,.1,'laptop');
  await new Promise(r => setTimeout(r,20));
  crowd.update(player,12,.1,'laptop');
  assert.equal(crowd.meshes.size,3);
  const total = () => [...crowd.meshes.values()].reduce((n,m) => n+m.count,0);
  assert.equal(total(),6);
  assert.ok(crowd.looks() >= 6);
  const tint = crowd.meshes.get('a').geometry.attributes.clothLight;
  assert.ok(tint.getX(0) > 0);
  crowd.update(player,12,.1,'phone');
  assert.equal(total(),2);
  assert.equal(crowd.meshes.get('b').visible,false);
  crowd.dispose();
  assert.equal(scene.children.length,0);
});
