import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLand, ribbon } from '../docs/demos/floor-024/land.js';
import { createCity, inside } from '../docs/demos/floor-024/city-map.js';
import { mapData, createMapState } from '../docs/demos/floor-024/map-state.js';
import { slide } from '../docs/demos/floor-024/walk.js';
import { speeds, wish } from '../docs/demos/floor-024/mover.js';
import { nearby } from '../docs/demos/floor-024/quest.js';

// As main.js does it, at walking speed.
const walk = (p,forward,right,yaw,dt,ground) => slide(p,...wish({forward,right,yaw}).map(v => v*speeds.walk*dt),ground);
const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const world = read('data'), shapes = read('shapes');
const city = createCity(read('city')), data = mapData(world,shapes), land = createLand(data,city);
const isle = land.islands.find(i => i.ring), road = id => land.roads.find(r => r.id === id);
const walkway = road('panareze--duel-island');

// Holds forward and turns towards each point in turn. Returns the walked metres.
function follow(p, points) {
  let walked = 0;
  for (const [x,y] of points) {
    for (let i=0;Math.hypot(x-p.x,-y-p.z) > 1;i++) {
      assert.ok(i < 3572,'stuck at '+p.x.toFixed(1)+', '+(-p.z).toFixed(1)+' on the way to '+x+', '+y);
      const {x:ox,z:oz} = p;
      walk(p,1,0,Math.atan2(-y-p.z,p.x-x),.05,{city,land});
      walked += Math.hypot(p.x-ox,p.z-oz);
    }
  }
  return walked;
}

test('plaza to the recorder and back on foot through the north gate', () => {
  const p = {x:5,z:-12}, {center:[x,y]} = isle.spots.recorder;
  const way = [[0,20],[0,60],...walkway.points,[x-1.5,y]];
  const there = follow(p,way);
  assert.ok(there > 850 && there < 900,there);
  assert.equal(nearby(p,isle.spots),'map');
  follow(p,way.reverse());
});
test('a walker who holds one slanted direction slides along the railing', () => {
  // Due north on a road that runs north-east. Without sliding the walker would stop at the rail.
  const p = {x:40,z:-191.5};
  for (let i=0;i<286;i++) walk(p,1,0,-Math.PI/2,.05,{city,land});
  assert.ok(Math.hypot(p.x-40,p.z+191.5) > 25,'stopped at '+p.x+', '+p.z);
  assert.ok(land.stand(p.x,-p.z) !== null);
});
test('the walker never leaves the decks, whichever way they push', () => {
  let seed = 7;
  const random = () => (seed = seed*16807%2147483647)/2147483647;
  for (const deck of land.decks) {
    const [x,y] = [0,1].map(k => deck.polygon.reduce((sum,q) => sum+q[k],0)/deck.polygon.length);
    if (land.stand(x,y) === null) continue;
    const p = {x,z:-y};
    for (let i=0;i<60;i++) {
      const yaw = random()*6.3;
      for (let k=0;k<58;k++) walk(p,1,0,yaw,.05,{city,land});
      assert.ok(land.on(p.x,-p.z) || city.surface(p.x,-p.z) !== null,deck.name+' '+p.x+' '+p.z);
    }
  }
});
test('the stub ends in a railing and no road is barred any more', () => {
  const east = {x:338,z:1};
  for (let i=0;i<286;i++) walk(east,1,0,Math.PI,.05,{city,land});
  assert.ok(east.x > 345.4 && east.x < 345.7,east.x);
  assert.deepEqual(land.sides.filter(s => s.barrier),[]);
  assert.ok(Math.abs(road('east-stub').points.at(-1)[0]-139-207) < 1);
});
test('every platform can be entered from its road and walked all over', () => {
  for (const stop of land.stops) {
    const [x0,x1,y0,y1] = [0,1].flatMap(k => [Math.min(...stop.polygon.map(p => p[k])),Math.max(...stop.polygon.map(p => p[k]))]);
    const free = (x,y) => land.stand(x,y) !== null, cells = [];
    for (let x=x0+.2;x<x1;x+=.5) for (let y=y0+.2;y<y1;y+=.5) if (inside([x,y],stop.polygon) && free(x,y)) cells.push([x,y]);
    const left = new Set(cells.map(String)), queue = cells.filter(c => inside(c,stop.road.polygon)).slice(0,1);
    left.delete(String(queue[0]));
    for (const [x,y] of queue) for (const [i,j] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]) {
      const next = cells.find(c => Math.abs(c[0]-x-i) < .01 && Math.abs(c[1]-y-j) < .01);
      if (next && left.delete(String(next))) queue.push(next);
    }
    assert.ok(queue.length > 80 && left.size < 5,stop.name+' '+queue.length+' reached, '+left.size+' cut off');
  }
});
test('platform and road outlines are convex pieces, counter-clockwise, and hold their props', () => {
  for (const {polygon,props = [],name} of land.stops) {
    polygon.forEach((a,i) => {
      const b = polygon[(i+1)%polygon.length], c = polygon[(i+2)%polygon.length];
      assert.ok((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]) > 0,name);
    });
    for (const p of props.filter(p => p.radius)) assert.ok(inside(p.center,polygon),name+' '+p.kind);
  }
  const area = ring => ring.reduce((sum,[x,y],i) => { const [u,v] = ring[(i+1)%ring.length]; return sum+(x*v-u*y)/2; },0);
  assert.ok(Math.abs(area(ribbon([[0,0],[10,0],[10,10]],2))-40) < 1e-9);
});
test('duel ring is on the grass and nothing solid stands in it', () => {
  const {center:[cx,cy],radius} = isle.ring;
  for (let i=0;i<64;i++) {
    const a = i*Math.PI/32;
    assert.equal(land.stand(cx+radius*Math.cos(a),cy+radius*Math.sin(a)),.8);
  }
  for (const [id,{center:[x,y],radius:r}] of Object.entries(isle.spots)) {
    const gap = Math.hypot(x-cx,y-cy)-radius-r;
    assert.ok(gap >= .5,id+' '+gap);
    const around = [...Array(12).keys()].some(i => land.stand(x+(r+.6)*Math.cos(i*Math.PI/6),y+(r+.6)*Math.sin(i*Math.PI/6)) !== null);
    assert.ok(around,id);
  }
});
test('labels name the road, the stop and the metres left', () => {
  assert.ok(Math.abs(land.road(-200,0).left-230) < 1e-9);
  const {name,stop} = land.road(130,448);
  assert.deepEqual([name,stop],['東北步橋','柳洲']);
  assert.equal(land.road(250,0).to,undefined);
  const [x,y] = walkway.points[0];
  assert.ok(Math.abs(land.road(x+20,y+20.7).left-702) < 3);
  assert.equal(land.road(60,60),null);
});
test('a map saved before the move still loads', () => {
  const raw = '{"version":1,"places":["panareze","dawn-harbor","duel-island"],"routes":["panareze--dawn-harbor","panareze--duel-island"],"charts":[]}';
  const map = createMapState(data,() => ({getItem:() => raw,setItem() {}}));
  assert.equal(map.warning,'');
  assert.equal(map.level('duel-island'),'walked');
  assert.ok(map.walked('panareze--duel-island') && !map.walked('east-stub'));
  map.update([250,0],.1);
  assert.ok(map.walked('east-stub'));
});

// The two wild grounds stand in the land as fields, as in main.js.
const reedField = (await import('../docs/demos/floor-024/reed-ground.js')).field;
const sunkenField = (await import('../docs/demos/floor-024/sunken-plan.js')).field;
const wild = createLand(data,city,[reedField,sunkenField]);
const dense = points => points.flatMap((q,i) => {
  if (!i) return [q];
  const a = points[i-1], n = Math.ceil(Math.hypot(q[0]-a[0],q[1]-a[1])/100);
  return Array.from({length:n},(_,k) => [a[0]+(q[0]-a[0])*(k+1)/n,a[1]+(q[1]-a[1])*(k+1)/n]);
});
function follows(p, points) {
  for (const [x,y] of dense([[p.x,-p.z],...points]).slice(1)) {
    for (let i=0;Math.hypot(x-p.x,-y-p.z) > 1;i++) {
      assert.ok(i < 1200,'stuck at '+p.x.toFixed(1)+', '+(-p.z).toFixed(4)+' at '+p.y+' z '+p.z+' x '+p.x+' on the way to '+x+', '+y);
      walk(p,1,0,Math.atan2(-y-p.z,p.x-x),.05,{city,land:wild});
    }
  }
}
const reedRoad = wild.roads.find(r => r.id === 'panareze--reed-shore'), canal = wild.roads.find(r => r.id === 'sunken-town--reed-shore');

test('the roads to both wild grounds are open and shown on the map', () => {
  assert.ok(reedRoad && canal);
  assert.ok(data.routes.filter(r => r.open).some(r => r.id === 'panareze--reed-shore'));
  const map = createMapState(data,() => ({getItem:() => null,setItem() {}}));
  map.update([0,900],.1);
  assert.ok(map.walked('panareze--reed-shore') && !map.walked('sunken-town--reed-shore'));
  map.update([565,1663.4],.1);
  assert.ok(map.walked('sunken-town--reed-shore'));
  assert.equal(wild.road(0,900).to,'蘆葦淺灘');
  assert.equal(wild.road(950,1866).stop,'引水渠中途台');
});
test('from the plaza on foot to the reed shore and the sunken town, and back', () => {
  const p = {x:5,z:-12}, reed = [-5,1460], tower = [1033,1858];
  const out = [[0,20],[0,60],[0,1451],[0,1460.8],reed], onward = [[13,1460.8],...[...canal.points].reverse().slice(1),[1032,1866],tower];
  follows(p,out);
  assert.ok(Math.abs(p.x-reed[0]) < 1.5 && Math.abs(-p.z-reed[1]) < 1.5);
  assert.ok(Math.abs(p.y-.8) < .01);
  follows(p,onward);
  assert.ok(Math.abs(p.x-tower[0]) < 1.5 && Math.abs(-p.z-tower[1]) < 1.5);
  assert.ok(Math.abs(p.y-1.4) < .01);
  follows(p,[...onward].reverse().slice(1));
  follows(p,[...out].reverse().slice(1));
});test('the ramp meets the canal road at the height of the boards', () => {
  assert.ok(Math.abs(wild.stand(1004,1866)-.8) < .01);
  assert.ok(Math.abs(wild.stand(1012,1866,1)-1.125) < .01);
  assert.ok(Math.abs(wild.stand(1020,1866,1.4)-1.4) < .01);
});