import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clear,step,spawn} from '../movement.mjs';
import {shell,market,furnishing,area} from '../layout.mjs';
import {population,enhanced} from '../life.mjs';
import {sample} from '../../../shared/town-life/walk.js';
import {createDynres,enabled} from '../../../shared/dynres/dynres.js';

function go(p,x,z){
  for(let j=0;j<360;j++){
    const dx=x-p.x,dz=p.z-z;
    if(Math.hypot(dx,dz)<.025)return;
    step(p,dx,dz,.05,true);
    assert.ok(clear(p.x,p.z));
  }
  assert.fail('stuck at '+JSON.stringify(p)+' aiming at '+[x,z]);
}
test('walk gate to inn, around tables, to guest room, back via board without teleporting',()=>{
  const p={...spawn};
  for(const [x,z,id] of [[0,-10,'street'],[0,-22,'square'],[3.3,-22],[3.3,-28],[6,-28],
    [6,-38,'inn'],[6,-42],[.1,-42],[.1,-46],[3,-46],[3,-42],[6,-42],
    [6,-44.4],[11,-44.4,'room'],[11,-45.5],[11,-44.4],[6,-44.4],
    [6,-34,'square'],[2.8,-34],[2.8,-32],[0,-32],[-3,-32],[-3,-29],[-6.6,-29,'board'],
    [-3,-29],[-3,-22],[0,-22],[0,10,'gate']]){
    go(p,x,z);if(id)assert.equal(area(p.x,p.z),id);
  }
});
test('shop counters, seats, cargo, walls, beds, benches, and fireplace have collision',()=>{
  for(const [x,z] of [...shell,...market,...furnishing.map(a=>a.slice(1))])assert.ok(!clear(x,z));
  for(const [x,z,side,fwd,axis,sign,edge] of [
    [4,-35,0,1,'z',1,-37],[4,-39,0,-1,'z',-1,-37],
    [6,-42,0,1,'z',1,-45.54],[11,-44,0,1,'z',1,-46.26],
    [8,-43,1,0,'x',-1,9.4],[11,-43,-1,0,'x',1,9.4],
    [3.4,-8,1,0,'x',-1,6.1],[-3.4,-17,-1,0,'x',1,-6.1]
  ]){
    assert.ok(clear(x,z));const p={...spawn,x,z};
    for(let j=0;j<100;j++)step(p,side,fwd,.05,true);
    assert.ok((p[axis]-edge)*sign>.31&&(p[axis]-edge)*sign<.63,JSON.stringify(p));
  }
});
test('both door openings remain passable both ways with body clearance',()=>{
  for(const d of [-.55,0,.55]){
    for(const s of [-1,1]){
      go({...spawn,x:6+d,z:-37+s},6+d,-37-s);
      go({...spawn,x:9.4+s,z:-44.5+d},9.4-s,-44.5+d);
    }
  }
});
test('camera fixtures stand on unobstructed floor',()=>{
  const config=JSON.parse(readFileSync(new URL('./views.json',import.meta.url)));
  for(const {name,camera:{position:[x,y,z]}} of config.views){
    assert.equal(y,1.64);assert.ok(clear(x,z),name);
  }
});
test('S28 routes and lane edges clear all obstacles, people move on free ground',()=>{
  for(const mobile of [false,true]){
    const sim=population(mobile);
    assert.equal(sim.people.length,mobile?17:24);
    if(enhanced&&!mobile)assert.ok(sim.crowd.members.some(m=>m.leader));
    for(const r of sim.routes){
      assert.ok(r.limit>.28,r.id);
      for(let d=0;d<r.length;d+=.1){
        const p=sample(r,d);
        for(const k of [-r.limit,0,r.limit])assert.ok(clear(p.x-k*p.ty,-p.y-k*p.tx),r.id);
      }
    }
    const m=sim.crowd.members[0],start=m.s;
    for(let i=0;i<1600;i++){
      sim.update(.05,{x:1,z:-10-16*Math.sin(i*.01)});
      for(const a of [...sim.crowd.members,...sim.browsers])assert.ok(clear(a.x,-a.y),a.route.id);
    }
    assert.notEqual(start,m.s);
    for(let i=0;i<130;i++)sim.update(.05,spawn,23);
    assert.ok(sim.crowd.members.filter(a=>a.fade>.5).length<=2);
  }
});
test('Dynres responds to slow frames, ignores pauses, recovers and honours opt out',()=>{
  for(const flag of ['0','1']){
    let scale=1,t=0;
    const dyn=createDynres({now:0,on:enabled(flag),apply:n=>scale=n});
    for(let i=0;i<180;i++)dyn.sample(t+=35,35);
    assert.equal(scale,flag==='0'?1:.6);
    dyn.reset(t+=60000);
    for(let i=0;i<2100;i++)dyn.sample(t+=10,10);
    assert.equal(scale,1);
  }
});
test('entire guest doorway connects straight across to the middle of the lobby',()=>{
  for(const z of [-45.12,-44.808,-44.5,-43.88]){
    const p={...spawn,x:11.2,z};
    go(p,6,z);go(p,11.2,z);
  }
});
