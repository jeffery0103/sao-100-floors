import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLand } from '../docs/demos/floor-024/land.js';
import { createCity, inside } from '../docs/demos/floor-024/city-map.js';
import { mapData, distanceToLine } from '../docs/demos/floor-024/map-state.js';
import { slide, footing } from '../docs/demos/floor-024/walk.js';
import { foes } from '../docs/demos/floor-024/foe-data.js';
import { arms, steps, mud, bank, nests, solids, terrain, surface, shore, wilds, middle, reeds, litter, pieces, puddles, rocks, drifts, posts, boat, lanterns, clearance, field, pebbles, tracks } from '../docs/demos/floor-024/reed-ground.js';

const read = name => JSON.parse(readFileSync(new URL(`../docs/demos/floor-024/world/${name}.json`,import.meta.url)));
const city = createCity(read('city')), data = mapData(read('data'),read('shapes')), land = createLand({...data,routes:data.routes.filter(r => !r.id.includes('sluice'))},city,[field]); // the road to the control desk is checked in test_floor_024_canal.mjs
const place = data.places.find(p => p.id === 'reed-shore'), [ax,ay] = place.arrive, ground = footing({city,land});
const stand = (x,y,from) => ground(x,-y,from), gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const span = ring => [0,1].map(k => [Math.min(...ring.map(p => p[k])),Math.max(...ring.map(p => p[k]))]);
// Walks to a point and returns the largest change of height in one step.
function walk(p, [x,y], limit = 4000) {
  let rise = 0;
  for (let i=0;gap([p.x,-p.z],[x,y]) > .3;i++) {
    assert.ok(i < limit,`stuck at ${p.x.toFixed(2)}, ${(-p.z).toFixed(2)} on the way to ${x}, ${y}`);
    const d = gap([p.x,-p.z],[x,y]), before = p.y;
    slide(p,(x-p.x)/d*.025,-(y+p.z)/d*.025,{city,land});
    rise = Math.max(rise,Math.abs(p.y-before));
  }
  return rise;
}

test('the ground is 60 by 40 m, the deck has the given box and height, the mud lies at +0.2 m', () => {
  const [[x0,x1],[y0,y1]] = span([...bank,...arms.flatMap(([a,b,c,d]) => [[a,b],[c,d]])]);
  assert.ok(x1-x0 > 57 && x1-x0 < 62 && y1-y0 > 38 && y1-y0 < 42,`${x1-x0} x ${y1-y0}`);
  assert.deepEqual(span(arms.flatMap(([a,b,c,d]) => [[a,b],[c,d]])),[[-14,14],[1449,1474]]);
  for (const p of [[0,1461],[-13,1461],[13,1461],[0,1450],[0,1473]]) assert.equal(surface(...p),.8);
  let sum = 0, n = 0;
  for (let x=-42;x<-17;x+=.5) for (let y=1445;y<1477;y+=.5) if (inside([x,y],mud) && shore(x,y) > 2.6) { const h = terrain(x,y); sum += h; n++; assert.ok(h > .08 && h < .3,`${x},${y} ${h}`); }
  assert.ok(Math.abs(sum/n-.2) < .02,`${sum/n}`);
  for (const q of place.outline) assert.ok(surface(...q) !== null || inside(q,bank) || distanceToLine(q,[...bank,bank[0]]) < 1 || arms.some(([a,b,c,d]) => q[0] >= a && q[0] <= c && q[1] >= b && q[1] <= d),`${q}`);
});
test('the travel stone stands where the map says', () => {
  assert.deepEqual(field.props[0].center,place.stone);
  assert.ok(land.props.includes(field.props[0]) && !land.islands.some(i => i.id === field.id));
});
test('small stones and footprints stay on the mud', () => {
  const stones = pebbles();
  assert.ok(stones.length > 60 && stones.length < 200,String(stones.length));
  for (const {x,y,size} of stones) assert.ok(inside([x,y],mud) && clearance(x,y) > 0 && size < .35,`${x}, ${y}`);
  for (const [x0,y0,x1,y1] of tracks) for (let t=0;t<=1;t+=.05) assert.ok(inside([x0+(x1-x0)*t,y0+(y1-y0)*t],mud),`${x0}, ${y0}`);
});
test('every free point hangs together, so nobody is shut in and there are no holes', () => {
  const pace = .25, key = (i,j) => i*4096+j, free = new Map();
  for (let i=0;i<=260;i++) for (let j=0;j<=180;j++) {
    const x = -48+i*pace, y = 1438+j*pace, level = surface(x,y);
    if (level !== null && stand(x,y,level) !== null) free.set(key(i,j),[x,y,level]);
  }
  const start = key(Math.round((ax+48)/pace),Math.round((ay-1438)/pace)), queue = [start], seen = new Set(queue);
  for (const k of queue) for (const d of [4096,-4096,1,-1]) {
    if (seen.has(k+d) || !free.has(k+d) || Math.abs(free.get(k)[2]-free.get(k+d)[2]) > .35) continue;
    seen.add(k+d);
    queue.push(k+d);
  }
  const cut = [...free].filter(([k]) => !seen.has(k)).map(([,p]) => p);
  assert.ok(seen.size > 9000 && cut.length < 8,`${seen.size} reached, ${cut.length} cut off ${cut.slice(0,5)}`);
  // Away from things and edges every point can be stood on.
  for (let x=-44;x<-15;x+=.2) for (let y=1443;y<1479;y+=.2) {
    if (!inside([x,y],mud) || distanceToLine([x,y],[...mud,mud[0]]) < .5 || clearance(x,y) < .4 || x > steps.foot-.45) continue;
    assert.notEqual(stand(x,y,terrain(x,y)),null,`hole at ${x}, ${y}`);
  }
});
test('from the travel stone down the steps, round the mud and up again', () => {
  const p = {x:ax,y:.8,z:-ay};
  const tour = [[-12.5,1460.2],[-15.2,1460.6],[-18,1460.6],middle,[-35.4,1455.6],[-40.4,1453.4],[-35.4,1454.8],[-30,1446.6],[-30,1451],[-34.2,1462],[-41.6,1463.6],[-34,1463.5],[-33.8,1470],[-38.4,1472.6],[-33.6,1470.6],[-24,1461]];
  const rise = Math.max(...tour.map(q => walk(p,q)));
  assert.ok(rise < .05,`${rise}`);
  assert.ok(Math.abs(p.y-.2) < .1);
  for (const q of [[-18,1461],[-13,1460.4],[ax,ay]]) walk(p,q);
  assert.equal(p.y,.8);
  for (const q of [[0,1460.8],[0,1450],[0,1472.5],[0,1460.8],[13,1461.5]]) walk(p,q);
});
test('steps rise evenly and can be entered over their whole width', () => {
  assert.equal(steps.count,6);
  let last = null;
  for (let x=steps.foot-.6;x<-13;x+=.05) for (const y of [1459.7,1460.8,1461.9]) {
    const h = stand(x,y,surface(x,y));
    assert.notEqual(h,null,`${x}, ${y}`);
    if (y === 1460.8) { if (last !== null) assert.ok(h-last > -.02 && h-last < .06,`${x} ${h-last}`); last = h; }
  }
});
test('nobody walks off the deck or into the reed, whichever way they push', () => {
  let seed = 11;
  const any = () => (seed = seed*16807%2147483647)/2147483647;
  for (const [x,y] of [[ax,ay],[0,1470],middle,[-40,1466],[-20,1452]]) {
    const p = {x,y:surface(x,y),z:-y};
    for (let i=0;i<120;i++) {
      const a = any()*6.3;
      for (let k=0;k<60;k++) slide(p,Math.cos(a)*.06,Math.sin(a)*.06,{city,land});
      const h = surface(p.x,-p.z);
      assert.ok(h !== null && Math.abs(h-p.y) < 1e-9,`${p.x}, ${p.z} ${h} ${p.y}`);
    }
  }
});
test('nobody gets stuck on nests, posts, driftwood, stones or the travel stone', () => {
  for (const {center:[x,y],length = 0,radius:r} of solids) for (let i=0;i<24;i++) {
    const a = i*Math.PI/12, far = r+length/2+.8, px = x+far*Math.cos(a), py = y+far*Math.sin(a), level = surface(px,py);
    if (level === null || stand(px,py,level) === null) continue;
    const p = {x:px,y:level,z:-py};
    for (let k=0;k<60;k++) slide(p,-Math.cos(a)*.05,Math.sin(a)*.05,{city,land});
    const best = Math.max(...[[1,0],[-1,0],[0,1],[0,-1]].map(([u,v]) => {
      const q = {...p};
      for (let k=0;k<40;k++) slide(q,u*.05,v*.05,{city,land});
      return Math.hypot(q.x-p.x,q.z-p.z);
    }));
    assert.ok(best > .5,`${x}, ${y} from ${i*15}: ${best}`);
  }
});
test('room for a fight, 16 m across, with nothing solid in it', () => {
  const {center:[x,y],radius} = wilds.open;
  assert.ok(radius*2 >= 15);
  for (let r=0;r<=radius;r+=.5) for (let i=0;i<48;i++) {
    const px = x+r*Math.cos(i*Math.PI/24), py = y+r*Math.sin(i*Math.PI/24);
    assert.notEqual(stand(px,py,terrain(px,py)),null,`${px}, ${py}`);
  }
});
test('monster areas: far from the stone, off the refuge, and every spawn has room', () => {
  assert.equal(nests.length,3);
  for (const n of nests) assert.ok(gap(n.center,place.stone) >= 10,n.id);
  for (let i=0;i<3;i++) for (let j=0;j<i;j++) assert.ok(gap(nests[i].center,nests[j].center) > 2*foes.crab.sense+4);
  const [safe] = wilds.refuge;
  assert.ok(inside(place.arrive,safe) && inside([-17.5,1460.8],safe));
  const lone = new Map();
  for (const {id,kind,home,roam,spawns} of wilds.areas) {
    lone.set(kind,(lone.get(kind) ?? 0)+spawns.length);
    for (const q of roam) {
      assert.ok(gap(q,place.arrive) >= 10 && !inside(q,safe) && inside(q,mud),`${id} ${q}`);
      assert.ok(gap(q,home) < foes[kind].leash+6,id);
    }
    const line = [...roam,roam[0]];
    for (let i=1;i<line.length;i++) for (let t=0;t<1;t+=.1) {
      const q = [0,1].map(k => line[i-1][k]+(line[i][k]-line[i-1][k])*t);
      assert.ok(!inside(q,safe) && inside(q,mud),`${id} crosses ${q}`);
    }
    for (const [x,y,yaw] of spawns) {
      assert.ok(inside([x,y],roam),id);
      for (const [ahead,r] of foes[kind].discs) for (let i=0;i<12;i++) {
        const px = x+ahead*Math.sin(yaw)+r*Math.cos(i*Math.PI/6), py = y-ahead*Math.cos(yaw)+r*Math.sin(i*Math.PI/6);
        assert.ok(inside([px,py],mud) && clearance(px,py) > -.05,`${id} ${px} ${py}`);
      }
      assert.ok(gap([x,y],[steps.foot,1460.8]) > foes[kind].sense+2,`${id} wakes at the steps`);
    }
  }
  assert.deepEqual(Object.fromEntries(lone),{crab:3,wolf:3});
});
test('the reed closes the edge and stays off the mud and the deck', () => {
  const all = reeds(), near = all.filter(s => !s.far);
  assert.ok(near.length > 500 && all.length < 1500,`${near.length} of ${all.length}`);
  for (const {x,y} of all) {
    assert.ok(!inside([x,y],mud) || distanceToLine([x,y],[...mud,mud[0]]) < .3,`${x}, ${y}`);
    assert.ok(!arms.some(([a,b,c,d]) => x > a-.5 && x < c+.5 && y > b-.5 && y < d+.5),`${x}, ${y}`);
  }
  // Wherever the land goes on behind the edge, two groups stand within arm's reach.
  let checked = 0;
  for (const q of mud) {
    if (distanceToLine(q,[...bank,bank[0]]) < 2.3) continue;
    checked++;
    assert.ok(near.filter(s => gap([s.x,s.y],q) < 1.3).length >= 2,`gap at ${q}`);
  }
  assert.ok(checked > 30);
});
test('everything that is drawn has a place on this ground', () => {
  const kinds = new Set(pieces().map(p => p.kind));
  for (const kind of ['Board_A','Beam','Post','Rope','Iron','Steps','Boat','Bilge','Driftwood','Nest','Rock_A','Rock_B']) assert.ok(kinds.has(kind),kind);
  assert.equal(pieces().filter(p => p.kind === 'Nest').length,3);
  for (const p of [...pieces(),...litter()]) assert.ok([p.x,p.y,p.turn ?? p.rot].every(Number.isFinite));
  for (const [x,y] of puddles) assert.ok(inside([x,y],mud));
  assert.equal(solids.length,nests.length+posts.length+drifts.length+rocks.length+2);
});
test('three spits of reed divide the edge and no long stretch is straight', () => {
  // Distance of the edge from the middle, going round: every spit is a dip between two bays.
  const ring = [...Array(120).keys()].map(i => {
    const a = i*Math.PI/60;
    for (let r=2;r<30;r+=.1) if (!inside([middle[0]+r*Math.cos(a),middle[1]+r*Math.sin(a)],mud)) return r;
    return 30;
  });
  const spits = ring.filter((r,i) => r < 11.5 && r === Math.min(...[-4,-3,-2,-1,0,1,2,3,4].map(k => ring[(i+k+120)%120])) && [-1,1].every(side => Math.max(...[...Array(13).keys()].map(k => ring[(i+side*k+120)%120])) > r+2.5));
  assert.ok(spits.length >= 3,`${spits}`);
});
test('the wreck lies half on the mud beside the deck, the lanterns hang over deck or steps', () => {
  const [x,y] = boat.center, a = boat.rot*Math.PI/180, along = k => [x+k*Math.cos(a),y+k*Math.sin(a)];
  assert.ok(inside(along(-1.4),mud) && !inside(along(1.4),mud) && shore(...along(1.6)) < 0,'half on the mud');
  assert.ok(gap([x,y],[steps.foot,steps.y1]) < 4.5);
  assert.ok(lanterns.length >= 1 && lanterns.length <= 2);
  for (const {flame:[fx,fy,h]} of lanterns) assert.ok(surface(fx,fy) !== null && h > 1.6 && h < 2.4,`${fx} ${fy} ${h}`);
});
