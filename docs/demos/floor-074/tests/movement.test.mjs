import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,step,look,clear} from '../movement.mjs';
const walk=(p,x,f,n=120,fast=true)=>{
  for(let i=0;i<n;i++){step(p,x,f,.05,fast);assert.ok(clear(p.x,p.z))}
  return p;
};
test('safe spawn, walk through arch and return',()=>{
  const p={...spawn};
  assert.ok(clear(p.x,p.z));
  walk(p,0,1);
  assert.ok(p.z< -23);
  walk(p,0,-1);assert.ok(Math.abs(p.z-10)<1e-6);
});
test('collision across both sides, both directions and seams',()=>{
  for(const x of [1.6,2.65,3.44,4.65,5.95,8,10,16,18.5]){
    for(const s of [-1,1])for(const d of [-1,1]){
      assert.ok(clear(s*x,d*3));
      const p=walk({...spawn,x:s*x,z:d*3},0,d);
      assert.ok(p.z*d>0);
    }
  }
});
test('side slide, recover from stall, never leave perimeter',()=>{
  const p=walk({...spawn,x:9,z:2},1,1,24);
  assert.ok(p.x>12 && p.z>0);
  const q={...spawn};step(q,0,1,5,true);
  assert.ok(q.z>9.71);
  assert.ok(walk(q,0,-1).z<16);
  assert.ok(walk(q,-1,0).x> -19);
});
test('camera pitch clamp, yaw and normalized diagonal',()=>{
  const p={...spawn};
  look(p,-Math.PI/.006,10000);
  assert.equal(p.pitch,-1.35);walk(p,0,1,10);
  assert.ok(p.x< -2.7);
  const q=walk({...spawn},1,1,10);
  assert.ok(Math.abs(Math.hypot(q.x,q.z-10)-2.8)<1e-7);
});
test('house, lamp and waystone',()=>{
  assert.equal(clear(12,-8),false);assert.equal(clear(4.7,6),false);
  assert.equal(clear(0,-28),false);
  const p=walk({...spawn},0,1,300);assert.ok(p.z> -26 && p.z< -24);
});
