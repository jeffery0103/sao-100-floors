import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {grove,density} from '../grove.mjs';
import {step,clear,spawn} from '../movement.mjs';

// Resolve the browser import map in this test process only. No npm download.
const url=new URL('../../floor-041/three.module.min.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(
  'export function resolve(s,c,next){return s==="three"?{url:'+JSON.stringify(url)+',format:"module",shortCircuit:true}:next(s,c)}'));
const T=await import('three');
const {residents}=await import('../residents.js');
const {nature}=await import('../nature.js');

test('S28 walkers and vendors have complete finite poses and normalized skin weights',()=>{
  const scene=new T.Scene(),cast=residents(scene,false,new T.Texture());
  const actors=scene.children.filter(o=>o.isSkinnedMesh);
  assert.equal(actors.length,24);
  for(const actor of actors){
    assert.equal(actor.skeleton.bones.length,13);
    const {skinWeight:w,skinIndex:b}=actor.geometry.attributes;
    for(let i=0;i<w.count;i++){
      assert.ok(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6);
      assert.ok(b.getX(i)<13&&b.getY(i)<13);
    }
    assert.equal(actor.children.find(o=>o.userData.sharedOutline).skeleton,actor.skeleton);
  }
  const first=cast.snapshot();
  for(let j=0;j<70;j++){
    scene.updateMatrixWorld(true);
    for(const actor of actors)for(const bone of actor.skeleton.bones)
      assert.ok(bone.matrixWorld.elements.every(Number.isFinite),actor.name+'/'+bone.name);
    cast.update(.05,spawn);
  }
  assert.notDeepEqual(first,cast.snapshot());cast.reset();assert.deepEqual(first,cast.snapshot());
  cast.dispose();assert.equal(scene.children.length,0);
});
test('wave relaxes, knees flex and the head inherits spine rotations',()=>{
  const scene=new T.Scene(),cast=residents(scene,true,new T.Texture());
  assert.equal(cast.count,17);
  const maren=scene.getObjectByName('Maren'),walker=scene.getObjectByName('Kamdet-0');
  const arm=maren.getObjectByName('Arm1'),leg=walker.getObjectByName('Knee1');
  assert.equal(leg.parent.name,'Thigh1');
  assert.equal(maren.getObjectByName('Head').parent.name,'Spine');
  assert.ok(arm.rotation.z>.8);
  let flex=0;
  for(let j=0;j<60;j++){cast.update(.05,spawn);flex=Math.max(flex,leg.rotation.x)}
  assert.ok(flex>.2);assert.ok(arm.rotation.z<.1);cast.dispose();
});
test('all eight trunk proxies stop a sprint from four sides and leave a clear way around',()=>{
  for(const [x,z,r] of grove){
    assert.ok(!clear(x,z));
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      const p={...spawn,x:x+dx*1.4,z:z+dz*1.4};
      assert.ok(clear(p.x,p.z));
      for(let j=0;j<16;j++)step(p,-dx,dz,.05,true);
      const distance=Math.hypot(p.x-x,p.z-z);
      assert.ok(distance>=r+.32&&distance<r+.4);
    }
  }
});
test('field is repeatable, has fixed roots, mobile reduction, wind opt-out and disposal',()=>{
  function sample(mobile,wind){
    const scene=new T.Scene(),field=nature(scene,mobile,wind);
    const {position,flex}=scene.getObjectByName('meadow').geometry.attributes;
    let sum=0;
    for(let k=0;k<position.count;k++){
      if(position.getY(k)<0)assert.equal(flex.getX(k),0);
      assert.ok(Math.abs(position.getX(k))>3.6);
      sum+=position.getX(k)+flex.getX(k);
    }
    field.update(.05);assert.equal(field.clock.value,wind ? .05:0);
    field.reset();assert.equal(field.clock.value,0);
    field.dispose();assert.equal(scene.children.length,0);
    return [position.count,sum];
  }
  assert.equal(density(2,3),0);
  const full=sample(false,true);
  assert.deepEqual(full,sample(false,false));
  assert.ok(sample(true,true)[0]<full[0]*.65);
});
