import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd, createWalker, crowdShare, fit, routeFrom, sample, stopsFor } from '../walk.js';
import { DEFAULT_HAIR, DEFAULT_OUTFITS, crowdLook, hexToLinear, kindsFor } from '../looks.js';

const seeded = (s = 1) => () => { s = (s*16807) % 2147483647; return (s-1)/2147483646; };
// A small town: a 60 m main street, a side lane, a 10 m-wide free strip around each.
const streets = [{id:'main',path:[[-30,0],[30,0]]},{id:'lane',path:[[0,0],[0,40]]}];
const free = (x, y) => (Math.abs(y) < 3 && Math.abs(x) < 32) || (Math.abs(x) < 2 && y > -2 && y < 42);

test('routes follow the named streets, keep within the free ground and reject unknown streets', () => {
  const r = routeFrom(streets,{streets:['main'],weight:5});
  assert.equal(r.length,60);
  assert.ok(fit(r,free) > 1.5 && r.limit <= 2);
  const p = sample(r,15);
  assert.deepEqual([p.x,p.y,p.tx,p.ty],[-15,0,1,0]);
  const lane = routeFrom({streets},{streets:['lane']});
  fit(lane,free);
  assert.ok(lane.limit < 2);
  assert.throws(() => routeFrom(streets,{streets:['nope']}));
  const ring = routeFrom(streets,{points:[[-5,-1],[5,-1],[5,1],[-5,1]],loop:true});
  assert.equal(ring.length,24);
});

test('a walker keeps to its route, stops at a stall and steps aside for the player', () => {
  const r = routeFrom(streets,{streets:['main']});
  fit(r,free);
  const stops = stopsFor(r,[{kind:'cart',center:[0,3]},{kind:'tree',center:[10,2]}]);
  assert.equal(stops.length,1);
  const w = createWalker(r,{speed:1.2,stops,rng:seeded(5)}), clips = new Set();
  for (let t=0;t<300;t+=.1) { w.update(.1,null,free); clips.add(w.clip); assert.ok(free(w.x,w.y)); }
  assert.ok(clips.has('Walk') && clips.has('Idle'));
  const y = createWalker(r,{speed:1,start:20,lane:0,rng:() => .99});
  y.update(.1,null,free);
  for (let i=0;i<40;i++) y.update(.1,[y.x+.8,y.y+.8],free);
  assert.ok(Math.abs(y.off) > .2);
});

test('the crowd fades with the hour and is moved in front of a far player', () => {
  assert.deepEqual([12,7,18,21,23,3].map(crowdShare),[1,.6,.6,.3,.1,.1]);
  const routes = [routeFrom(streets,{streets:['main']}),routeFrom(streets,{streets:['lane'],dense:true})];
  for (const r of routes) fit(r,free);
  const crowd = createCrowd(routes,40,{rng:seeded(3),kinds:4});
  assert.equal(new Set(crowd.members.map(m => m.kind)).size,4);
  for (let t=0;t<60;t+=.5) crowd.update(.5,12);
  assert.ok(crowd.members.every(m => m.fade > .95));
  for (let t=0;t<30;t+=.5) crowd.update(.5,3);
  const left = crowd.members.filter(m => m.fade > .5).length;
  assert.ok(left > 0 && left < 10,`${left}`);
  const own = createCrowd(routes,10,{rng:seeded(2),share:() => 0});
  for (let t=0;t<30;t+=.5) own.update(.5,12);
  assert.ok(own.members.every(m => m.fade < .05));
  const few = createCrowd(routes,6,{rng:seeded(4)}), m = few.members[0];
  assert.equal(few.recycle(m,0,30,2,12,{x:0,y:1}),true);
  assert.ok(Math.hypot(m.x,m.y-30) < 16);
});

test('looks: every member of the pool differs, and the palette maths gives linear colour', () => {
  assert.equal(kindsFor([7,4]),28);
  for (const names of [['a','b','c','d'],['a','b','c','d','e','f','g']]) {
    const looks = Array.from({length:110},(_,i) => crowdLook(i,names,{kinds:28})).map(l => `${l.body}|${l.outfit}|${l.hair}`);
    assert.equal(new Set(looks).size,110);
    assert.ok(new Set(looks.slice(0,10).map(l => l.split('|')[1])).size === 10);
  }
  assert.deepEqual(hexToLinear('#FFFFFF'),[1,1,1]);
  assert.deepEqual(hexToLinear('000000'),[0,0,0]);
  assert.ok(Math.abs(hexToLinear('808080')[0]-.2158605) < 1e-6);
  assert.ok(DEFAULT_OUTFITS.length === 11 && DEFAULT_HAIR.length === 5);
});
