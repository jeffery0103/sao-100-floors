import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';
import { folk, shown } from '../docs/demos/floor-024/folk-places.js';
import { createCrowd, createWalker, crowdShare, fit, routeFrom, sample, stopsFor } from '../docs/shared/town-life/walk.js';
import { crowdCap, crowdKinds, crowdLook, crowdModels, crowdPool, crowdRoutes, walkers } from '../docs/demos/floor-024/town-life-data.js';
import { createBrewing } from '../docs/demos/floor-024/brew.js';
import { dailyLimit, recipes } from '../docs/demos/floor-024/brew-data.js';
import { createSluiceLock } from '../docs/demos/floor-024/sluice-lock.js';
import { createBullsCows } from '../docs/shared/puzzles/puzzles.js';

const at = p => new URL('../docs/demos/floor-024/'+p,import.meta.url);
const read = n => JSON.parse(readFileSync(at(`world/${n}.json`)));
const town = read('city'), charted = mapData(read('data'),read('shapes'));
const city = createCity({...town,yard:[...charted.yards[0].objects,...folk]}), land = createLand(charted,city);
const free = (x,y) => (city.stand(x,y) ?? land.stand(x,y)) != null;
const seeded = (s = 1) => () => { s = (s*16807) % 2147483647; return (s-1)/2147483646; };

test('every walking route follows streets that exist and stays on free ground', () => {
  for (const spec of [...walkers.map(w => w.route),...crowdRoutes]) {
    const route = routeFrom(town,spec);
    assert.ok(route.length > 10,route.id);
    fit(route,free);
    for (let s=0;s<=route.length;s+=.5) {
      const p = sample(route,s);
      assert.ok(free(p.x,p.y),`${route.id} at ${s}`);
      for (const o of [-route.limit,route.limit]) assert.ok(free(p.x-p.ty*o,p.y+p.tx*o),`${route.id} side ${o} at ${s}`);
    }
  }
  assert.throws(() => routeFrom(town,{streets:['no-such-street']}));
});

test('the full models are the matron, the porter, the elder, the merchant and the fisher, and each file has the clips the walkers need', () => {
  assert.deepEqual(walkers.map(w => w.file).sort(),['./folk_elder.glb','./folk_fisher.glb','./folk_matron.glb','./folk_merchant.glb','./folk_porter.glb']);
  for (const {file} of walkers) {
    const bytes = readFileSync(at(file)), g = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const names = g.animations.map(a => a.name);
    for (const need of ['Idle','Walk','Talk']) assert.ok(names.includes(need),file+' '+need);
  }
});

test('a walker keeps to its route, pauses to talk or wave and glances at a stall', () => {
  const route = routeFrom(town,{streets:['lane-dock']});
  fit(route,free);
  const stops = stopsFor(route,town.furniture);
  assert.ok(stops.length >= 1);
  const w = createWalker(route,{speed:1.2,stops,rng:seeded(5)}), clips = new Set(), seen = new Set();
  for (let t=0;t<600;t+=.1) {
    w.update(.1,null,free);
    clips.add(w.clip); seen.add(w.mode);
    assert.ok(free(w.x,w.y),`off the ground at ${t}`);
  }
  assert.ok(clips.has('Walk') && clips.has('Talk') && clips.has('Idle'),[...clips].join());
  const stall = createWalker(route,{speed:1.2,stops:[{s:5,face:[0,0],clip:'Idle',time:3}],start:0,rng:seeded(1)});
  for (let t=0;t<4.6;t+=.1) stall.update(.1,null,free);
  assert.deepEqual([Math.round(stall.s),stall.mode],[5,'stop']);
});

test('a walker steps aside and waits when the player comes up, then walks on', () => {
  const route = routeFrom(town,{points:[[-24,0],[-16,-9],[16,-9],[24,0]]});
  fit(route,free);
  const w = createWalker(route,{speed:1,start:20,lane:0,rng:() => .99});
  w.update(.1,null,free);
  const lane = w.off, p = sample(route,w.s);
  const player = [w.x-p.ty*.8+p.tx*.8,w.y+p.tx*.8+p.ty*.8];
  for (let i=0;i<40;i++) w.update(.1,player,free);
  assert.ok(Math.abs(w.off) > Math.abs(lane)+.2 || route.limit < .3,`stepped ${w.off}`);
  assert.ok(['yield','walk'].includes(w.mode));
  const before = w.s;
  for (let i=0;i<60;i++) w.update(.1,[player[0]+30,player[1]],free);
  assert.notEqual(w.s,before);
});

test('a walker turns round when something new blocks the way', () => {
  const route = routeFrom(town,{points:[[-24,0],[-16,-9],[16,-9],[24,0]]});
  fit(route,free);
  const blocked = (x,y) => !(x > -2 && x < 2 && y < -5) && free(x,y);
  const w = createWalker(route,{speed:1.5,start:25,lane:0,rng:() => .99});
  let turned = false, max = 0;
  for (let t=0;t<120;t+=.1) { w.update(.1,null,blocked); if (w.dir < 0) turned = true; max = Math.max(max,w.x); assert.ok(blocked(w.x,w.y)); }
  assert.ok(turned && max < 2.5,`${turned} ${max}`);
});

test('the town is busy by day, thin in the evening and nearly empty at night; the guard stays', () => {
  assert.deepEqual([12,7,18,21,23,3].map(crowdShare),[1,.6,.6,.3,.1,.1]);
  const day = walkers.filter((_,i) => (i+1)/(walkers.length+1) <= crowdShare(12)).length;
  const night = walkers.filter((_,i) => (i+1)/(walkers.length+1) <= crowdShare(23)).length;
  assert.deepEqual([day,night],[5,0]);
  const guard = folk.find(f => f.file.includes('guard'));
  assert.equal(shown(5,23,guard.always),true);
  assert.equal(shown(5,23,folk.find(f => f.file.includes('baker')).always),false);
});

test('the crowd is spread over the streets, fades with the hour and never blocks anyone', () => {
  const routes = crowdRoutes.map(spec => { const r = routeFrom(town,spec); fit(r,free); return r; });
  for (const r of routes) fit(r,free);
  const crowd = createCrowd(routes,70,{rng:seeded(3)});
  assert.ok(new Set(crowd.members.map(m => m.route.id)).size >= 6);
  assert.equal(new Set(crowd.members.map(m => m.kind)).size,4);
  for (let t=0;t<120;t+=.5) crowd.update(.5,12);
  assert.ok(crowd.members.every(m => m.fade > .95));
  for (let t=0;t<30;t+=.5) crowd.update(.5,3);
  const left = crowd.members.filter(m => m.fade > .5).length;
  assert.ok(left > 0 && left < 15,`${left}`);
  assert.ok(crowdCap.phone < crowdCap.laptop && crowdModels.phone.length <= crowdModels.laptop.length);
  for (const name of [...crowdModels.laptop,...crowdModels.phone]) {
    const bytes = readFileSync(at(name+'.glb')), g = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    assert.ok(g.animations.some(a => a.name === 'Walk'),name);
  }
});

test('the crowd wears at least ten looks on laptop and phone, and no two members of the pool look the same', () => {
  for (const [level,names] of Object.entries(crowdModels)) {
    assert.equal(crowdKinds % names.length,0,level);
    const looks = Array.from({length:crowdPool},(_,i) => crowdLook(i,names)).map(l => `${l.body}|${l.outfit}|${l.hair}`);
    assert.equal(new Set(looks).size,crowdPool,level);
    // Any handful drawn at once is all different, and both the bodies and the clothes vary.
    const shown = looks.slice(0,crowdCap[level]);
    assert.equal(new Set(shown).size,shown.length,level);
    assert.ok(new Set(shown.map(l => l.split('|')[0])).size >= 4,level);
    assert.ok(new Set(shown.map(l => l.split("|")[1])).size >= Math.min(8,shown.length),level);
  }
  // The walkers' bodies lent to the crowd are townspeople without a story of their own.
  for (const n of [...crowdModels.laptop,...crowdModels.phone]) assert.ok(!/herbalist|ferry|guard|mender/.test(n),n);
  // Children and old people walk among the crowd on both levels; the phone only borrows the light _low bodies.
  for (const level of ['laptop','phone']) assert.ok([/child|kid/,/elder/].every(k => crowdModels[level].some(n => k.test(n))),level);
  assert.ok(crowdModels.phone.every(n => n.startsWith('crowd_') || n.endsWith('_low')));
});

test('the old sluice lock is a 1A2B game that keeps its progress and opens when solved', () => {
  const rows = new Map(), store = {getItem:k => rows.get(k) ?? null,setItem:(k,v) => rows.set(k,v)};
  const lock = createSluiceLock({store,rng:seeded(11)}), secret = lock.game.state.secret;
  assert.equal(secret.length,4);
  assert.equal(new Set(secret).size,4);
  const wrong = [...'0123456789'].filter(d => !secret.includes(d)).slice(0,4).join('');
  assert.deepEqual([lock.guess(wrong).a,lock.guess(wrong).b],[0,0]);
  assert.equal(lock.open,false);
  assert.equal(createSluiceLock({store,rng:seeded(99)}).game.state.secret,secret);
  const reply = lock.guess(secret);
  assert.deepEqual([reply.a,reply.solved,lock.open],[4,true,true]);
  assert.equal(createSluiceLock({store}).open,true);
  assert.equal(createBullsCows({rng:seeded(2)}).input('12').reason,'bad_guess');
});

test('brewing: the bar sets the quality, the herbs and fee are spent, two brews a day', () => {
  const bag = {'herb-white-seam':5,'herb-ladle-lily':5,'herb-blue-cup':0}, spent = [], made = [];
  let col = 200, today = 'd1', hours = 12, clockMs = 0;
  const brewing = createBrewing({
    has:h => bag[h] ?? 0,take:(h,n) => { bag[h] -= n; },pay:n => { col -= n; spent.push(n); },give:(id,info) => made.push([id,info.quality]),
    wallet:() => col,day:() => today,hours:() => hours
  });
  assert.equal(brewing.why('antidote'),'missing_herbs');
  assert.deepEqual(brewing.lacking('antidote'),['herb-blue-cup']);
  assert.equal(brewing.why('glow'),'night_only');
  assert.equal(brewing.why('nope'),'unknown_recipe');
  const exact = target => brewing.start('potion',{target,now:() => clockMs});
  const brew = exact(.5);
  assert.equal(brewing.finish(brew).reason,'not_stopped');
  clockMs = 312.5; // speed .8: the pointer is at .5 a quarter of a cycle in
  assert.equal(brew.bar.input().quality,'perfect');
  const first = brewing.finish(brew);
  assert.deepEqual([first.ok,first.quality,first.power],[true,'perfect',1.2]);
  assert.deepEqual([bag['herb-white-seam'],bag['herb-ladle-lily'],col],[3,4,140]);
  const second = exact(.3); second.bar.state.startedAt = 0; second.bar.input();
  assert.equal(brewing.finish(second).quality,'poor');
  assert.equal(brewing.left(),dailyLimit-2);
  assert.equal(brewing.why('potion'),'daily_limit');
  today = 'd2'; bag['herb-white-seam'] = 4; bag['herb-ladle-lily'] = 4;
  assert.equal(brewing.why('potion'),null);
  assert.deepEqual(made.map(m => m[0]),['potion','potion']);
  assert.ok(Object.values(recipes).every(r => r.fee > 0 && Object.keys(r.herbs).length >= 2));
});

test('a crowd far from the player is moved to the routes in front of him, never piled on one stretch', () => {
  const routes = crowdRoutes.map(spec => routeFrom(town,spec));
  for (const r of routes) fit(r,free);
  const crowd = createCrowd(routes,crowdPool,{rng:seeded(9)});
  const player = {x:0,y:-8}, heading = {x:0,y:1};
  let moved = 0;
  for (let round=0;round<6;round++) for (const m of crowd.members) {
    if (Math.hypot(m.x-player.x,m.y-player.y) > 56 && crowd.recycle(m,player.x,player.y,10,42,heading)) moved++;
  }
  assert.ok(moved > 0);
  const near = crowd.members.filter(m => Math.hypot(m.x-player.x,m.y-player.y) < 50);
  assert.ok(near.length >= 10,`${near.length}`);
  for (const m of near) assert.ok(near.filter(o => Math.hypot(o.x-m.x,o.y-m.y) < 7).length <= 12);
  assert.ok(crowdCap.laptop >= 15 && crowdCap.laptop <= 20 && crowdCap.phone >= 6 && crowdCap.phone <= 8);
});

test('the crowd is thick in a narrow lane, on a bridge and in front of the portal, and no two people share a cloth colour by rule', () => {
  const routes = crowdRoutes.map(spec => routeFrom(town,spec));
  for (const r of routes) fit(r,free);
  for (const id of ['bridge-north','bridge-east','bridge-west','bridge-dock','portal-front']) assert.ok(routes.find(r => r.id === id && r.dense),id);
  for (const [name,player,heading] of [['lane-dock',{x:-90,y:-60},{x:.6,y:-.8}],['bridge-north',{x:0,y:48},{x:0,y:1}],['portal-front',{x:6,y:4},{x:0,y:1}]]) {
    const crowd = createCrowd(routes,crowdPool,{rng:seeded(5)});
    for (let round=0;round<8;round++) for (const m of crowd.members) crowd.recycle(m,player.x,player.y,4,42,heading);
    const near = crowd.members.filter(m => Math.hypot(m.x-player.x,m.y-player.y) < 30);
    assert.ok(near.length >= 8,`${name} ${near.length}`);
    assert.ok(new Set(crowd.members.map(m => Math.floor(m.tint*12))).size >= 8);
  }
});
