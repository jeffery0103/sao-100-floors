import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLand } from '../docs/demos/floor-024/land.js';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { mapData, createMapState } from '../docs/demos/floor-024/map-state.js';
import { slide } from '../docs/demos/floor-024/walk.js';
import { speeds, wish } from '../docs/demos/floor-024/mover.js';
import { fogAt, fogPeak, nearestBuoy, buoys, lower } from '../docs/demos/floor-024/mist-isles.js';
import { wanted } from '../docs/demos/floor-024/ambient.js';

const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const world = read('data'), shapes = read('shapes'), city = createCity(read('city'));
const data = mapData(world,shapes), land = createLand(data,city), place = data.places.find(p => p.id === 'mist-isles');
const walk = (p,yaw) => slide(p,...wish({forward:1,right:0,yaw}).map(v => v*speeds.walk*.05),{city,land});

function follow(p, points) {
  for (const [x,y] of points) {
    for (let i=0;Math.hypot(x-p.x,-y-p.z) > 1;i++) {
      assert.ok(i < 20000,'stuck at '+p.x.toFixed(1)+', '+(-p.z).toFixed(1)+' on the way to '+x+', '+y);
      walk(p,Math.atan2(-y-p.z,p.x-x));
    }
  }
}

test('the Mist Isles are open with a stone to arrive at, and the two outer roads exist', () => {
  assert.equal(place.open,true);
  assert.deepEqual(place.center,[1850,950]);
  for (const id of ['duel-island--mist-isles','mist-isles--sunken-town']) assert.equal(data.routes.find(r => r.id === id)?.open,true,id);
  assert.ok(land.stand(...place.arrive,place.level) !== null);
});
test('from the arrival spot on foot over each bridge to each isle and the pier', () => {
  const p = {x:place.arrive[0],z:-place.arrive[1]};
  follow(p,[[1850,950],[1880,950],[1850,950],[1850,970],[1850,950],[1816,950],[1850,950],[1850,931.5]]);
  assert.ok(land.stand(p.x,-p.z) !== null);
});
test('the willow trunk is solid and the pier ends in a railing over the water', () => {
  assert.equal(land.stand(1853.5,952.8),null);
  const p = {x:1850,z:-935};
  for (let i=0;i<200;i++) walk(p,Math.PI/2);
  assert.ok(-p.z < 931.5 && -p.z > 930.2,'pier end '+(-p.z));
});
test('both outer roads can be walked from the isles to the old town and the duel island', () => {
  const north = {x:1850,z:-967};
  follow(north,[[1838,980],[1068,1862]]);
  assert.ok(land.stand(north.x,-north.z) !== null);
  const west = {x:1813,z:-948.5};
  follow(west,[[1800,943],[418,699]]);
  assert.ok(land.stand(west.x,-west.z) !== null);
});
test('the mounds of the three satellite isles are solid and the bridges still end on the isles', () => {
  for (const [x,y] of [[1813.7,953.7],[1819.3,953.5],[1883.8,954.4],[1889.3,953.5],[1847.8,974.1],[1853.4,968.5]]) assert.equal(land.stand(x,y),null,x+','+y);
  for (const [x,y] of [[1815.5,950],[1886,950],[1850,972]]) assert.ok(land.stand(x,y) !== null,'isle ground '+x+','+y);
});
test('the mound the north road crosses is two solid halves, one on each side, and the road between them stays open', () => {
  for (const [x,y] of [[1845.05,974.35],[1842.58,972.05]]) assert.equal(land.stand(x,y),null,x+','+y);
  assert.ok(land.stand(1843.8,973.2) !== null,'the road runs between the halves');
  const north = {x:1850,z:-967};
  follow(north,[[1843.8,973.2],[1838,980]]);
  assert.ok(land.stand(north.x,-north.z) !== null);
});
test('the two long plank bridges and the north ferry pier each have a stop to rest at, reachable on foot', () => {
  const stops = ['duel-island--mist-isles','mist-isles--sunken-town'].map(id => data.routes.find(r => r.id === id).stops ?? []);
  stops.forEach(list => assert.equal(list.length,1));
  const [first,second] = stops.map(list => list[0]);
  assert.ok(first.props.some(p => p.kind === 'bench') && first.props.some(p => p.kind === 'lamp'));
  const centre = stop => [0,1].map(k => stop.polygon.reduce((sum,p) => sum+p[k],0)/stop.polygon.length);
  const from = [418,699], to = [1800,943], c = centre(first);
  assert.ok(Math.abs((c[0]-from[0])/(to[0]-from[0])-.5) < .01,'half way along the first bridge');
  assert.ok(land.stand(...centre(second)) !== null && land.stand(...c) !== null);
  const p = {x:c[0]-30,z:-(c[1]-30*(to[1]-from[1])/(to[0]-from[0]))};
  follow(p,[c]);
  assert.ok(land.stops.some(stop => stop.name === '北碼頭渡口'),'north pier stop');
  assert.ok(land.stand(400,668.5) !== null);
});
test('the map shows the isles and records the walk', () => {
  const map = createMapState(data,() => ({getItem:() => null,setItem() {}}));
  assert.equal(map.level('mist-isles'),'unknown');
  map.update([1850,950],.1);
  assert.equal(map.level('mist-isles'),'walked');
  assert.ok(map.places.find(p => p.id === 'mist-isles').stone);
});
test('the fog thickens towards the isles, the buoy bells ring within earshot, the sea bed sound follows the zone', () => {
  assert.equal(fogAt(0),fogPeak);
  assert.equal(fogAt(300),0);
  assert.ok(fogAt(150) > 0 && fogAt(150) < fogPeak);
  assert.equal(nearestBuoy([1850,950],1850,-950).distance > 20,true);
  const [bx,bz] = buoys[0];
  assert.equal(nearestBuoy([1850,950],1850+bx,-950+bz).gain,1);
  assert.equal(nearestBuoy([1850,950],1850,-1100).gain,0);
  assert.ok(lower < 0 && Math.abs(lower+1.65) < 1e-9);
  assert.ok(wanted('mist-isles',12).includes('amb-distant-bell'));
});

test('the bridgehead lamp posts stand outside the 2.6 m walkway, and the bend buoy is off the bridge', async () => {
  const { headPosts, bridgeheads } = await import('../docs/demos/floor-024/harbor.js');
  const [[x,y,a]] = bridgeheads;
  for (const [px,py] of headPosts()) {
    const across = Math.abs(-(px-x)*Math.sin(a)+(py-y)*Math.cos(a));
    assert.ok(across > 1.3+.25,`post ${across.toFixed(2)} m from the centre line`);
  }
  const [bx,bz] = buoys[3];
  // The bridge passes (1800, 943); the buoy floats 5 m or more to its side.
  assert.ok(Math.hypot(1850+bx-1800,(950-bz)-943) > 5);
});

test('the low turf mounds on the satellite isles are walked over: the ground rises smoothly to their tops', () => {
  const mounds = land.props.filter(p => p.kind === 'mound');
  assert.equal(mounds.length,6);
  for (const {center:[x,y],rise,reach} of mounds) {
    const top = land.stand(x,y,.8+rise);
    assert.ok(Math.abs(top-(.8+rise)) < 1e-9,'top of '+x+','+y+': '+top);
    assert.ok(land.stand(x,y) !== null,'reachable from the isle level');
    assert.equal(land.stand(x+reach+.1,y),.8,'flat beyond the mound');
    // No step is higher than a walker climbs.
    for (let d = 0; d < reach; d += .05) assert.ok(Math.abs(land.bump(x+d,y)-land.bump(x+d+.05,y)) < .05);
  }
  // From the west bridge landing straight over a mound to the far side, following the ground.
  const p = {x:1811,z:-947.4};
  follow(p,[[1812.56,945.94],[1816.54,945.32],[1815.5,950]]);
  assert.ok(land.stand(p.x,-p.z) !== null);
});
