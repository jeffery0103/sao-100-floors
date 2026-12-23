import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { foes as kinds, limits } from '../docs/demos/floor-024/foe-data.js';
import { createFoes } from '../docs/demos/floor-024/foes.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';
import { field as reed } from '../docs/demos/floor-024/reed-ground.js';
import { field as sunken } from '../docs/demos/floor-024/sunken-plan.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { footing, slide } from '../docs/demos/floor-024/walk.js';
import { packs } from '../docs/demos/floor-024/wild-places.js';

const read = name => JSON.parse(readFileSync(new URL(`../docs/demos/floor-024/world/${name}.json`,import.meta.url)));
const charted = mapData(read('data'),read('shapes')), land = createLand(charted,null,[sunken,reed]), stand = footing({land});
function dice(seed) { return () => { seed = seed*16807%2147483647; return seed/2147483647; }; }
const attacking = foe => ['warning','attack'].includes(foe.state);
function enter(pack, seed = 11) {
  const foes = createFoes(pack.places,{stand,refuge:pack.refuge,random:dice(seed)});
  const place = charted.places.find(p => p.id === pack.id), [x,y] = place.arrive;
  Object.assign(foes.player,{x,y:place.level,z:-y,radius:.26});
  return foes;
}
// On its ground, out of every obstacle, off the refuge, and never more than two at him.
function check(foes, pack) {
  for (const foe of foes.all) {
    const wrong = !foe.inside(foe.x,foe.z) ? 'left its ground' : pack.refuge(foe.x,foe.z,foe.ground) ? 'on safe ground'
      : Math.abs((foe.stand(foe.x,foe.z,foe.ground) ?? 9)-foe.ground) > .05 && 'stands in something';
    if (wrong) assert.fail(`${foe.id} ${wrong} at ${foe.x}, ${-foe.z}`);
  }
  if (foes.all.filter(attacking).length > limits.attacking) assert.fail('too many at once');
}
// Walks the player towards (x, y) as a hero walks, round what is in the way.
function go(player, [x,y], speed = 3) {
  const dx = x-player.x, dz = -y-player.z, far = Math.hypot(dx,dz);
  if (far > .1) slide(player,dx/far*speed/60,dz/far*speed/60,{land});
  return far;
}

for (const pack of packs) {
  test(pack.id+': ten minutes alone, they wander and stay where they belong',() => {
    const foes = enter(pack), far = foes.all.map(() => 0);
    for (let i=0;i<36000;i++) {
      foes.step();
      check(foes,pack);
      foes.all.forEach((foe,k) => { far[k] = Math.max(far[k],Math.hypot(foe.x-pack.places[k].at[0],foe.z-pack.places[k].at[1])); });
      assert.ok(foes.all.every(f => f.state === 'rest'),'nothing is awake while he stands at the stone');
    }
    const reach = place => Math.max(place.stroll,...(place.patrol ?? []).map(([x,z]) => Math.hypot(x-place.at[0],z-place.at[1])));
    far.forEach((f,k) => assert.ok(f > .6 && f < reach(pack.places[k])+1.2,`${foes.all[k].id} ${f}`));
  });
  test(pack.id+': ten minutes with someone who runs through all of it',() => {
    const foes = enter(pack,5), roll = dice(3), seen = new Set();
    let goal = null, since = 0, blows = 0, chased = 0;
    for (let i=0;i<36000;i++) {
      // To a place of one of them, now and then back to the stone.
      if (!goal || ++since > 700) {
        since = 0;
        const {at} = pack.places[Math.floor(roll()*pack.places.length)];
        goal = roll() < .2 ? charted.places.find(p => p.id === pack.id).arrive : [at[0]+roll()*3-1.5,-at[1]+roll()*3-1.5];
      }
      go(foes.player,goal);
      foes.step();
      check(foes,pack);
      for (const foe of foes.all) { if (foe.striking) { blows++; seen.add(foe.id); } if (foe.fighting) chased++; }
      // On safe ground they only end what they have begun.
      if (foes.player.safe) for (const foe of foes.all) if (foe.state === 'approach' && foe.t > 1 && !foe.hopping) assert.fail(foe.id+' still comes for him');
    }
    assert.ok(blows > 100 && chased > 2000 && seen.size >= 3,[blows,chased,...seen].join(' '));
  });
  test(pack.id+': on safe ground they give up, go home and are whole again',() => {
    const foes = enter(pack), place = charted.places.find(p => p.id === pack.id);
    for (const foe of foes.all) {
      foes.reset();
      Object.assign(foes.player,{x:foe.x,y:foe.spec.water ? -.35 : foe.ground,z:foe.z});
      for (let i=0;i<200 && !foe.fighting;i++) foes.step();
      assert.ok(foe.fighting && foes.engaged,foe.id+' wakes');
      foe.hurt(300);
      const [x,z] = [foe.x,foe.z];
      for (let i=0;i<500 && Math.hypot(foe.x-x,foe.z-z) < 1;i++) { go(foes.player,charted.places.find(p => p.id === pack.id).arrive,.5); foes.step(); }
      Object.assign(foes.player,{x:place.arrive[0],y:place.level,z:-place.arrive[1]});
      let i = 0;
      while (!(foe.state === 'rest' && foe.health === foe.spec.health)) { foes.step(); check(foes,pack); assert.ok(++i < 1500,foe.id+' '+foe.state); }
    }
  });
}
test('the dead stay away for a minute and until he is twenty metres off',() => {
  for (const pack of packs) {
    const foes = enter(pack), [foe] = foes.all;
    Object.assign(foes.player,{x:foe.x+6,z:foe.z,down:true});
    foe.hurt(99999);
    for (let i=0;i<5000;i++) foes.step();
    assert.equal(foe.state,'dead');
    foes.player.x = foe.x+21;
    for (let i=0;i<5;i++) foes.step();
    assert.equal(foe.state,'rest');
    foe.hurt(99999);
    for (let i=0;i<3580;i++) foes.step();
    assert.equal(foe.state,'dead','not before its minute');
  }
});
test('nobody walks over one who has fallen',() => {
  const foes = createFoes([{kind:'wolf',at:[0,-4]},{kind:'wolf',at:[0,-7]}],{stand:() => 0,random:dice(2)}), [first,second] = foes.all;
  foes.player.z = 1;
  first.hurt(99999);
  let least = Infinity;
  for (let i=0;i<400 && !first.gone;i++) { foes.step(); least = Math.min(least,Math.hypot(second.x-first.x,second.z-first.z)); }
  assert.ok(second.fighting && least > .7,String(least));
});
test('the parties are what the design says and live on the ground of their place',() => {
  const count = pack => Object.fromEntries(Object.keys(kinds).map(k => [k,pack.places.filter(p => p.kind === k).length]).filter(([,n]) => n));
  assert.deepEqual(packs.map(count),[{crab:3,wolf:3},{perch:1,slime:2,goblin:2,guard:1}]);
  for (const {places} of packs) assert.ok(places.length <= limits.alive);
});
test('health fills at once on safe ground, and eight quiet seconds after the last blow elsewhere',() => {
  const vitals = createVitals();
  assert.ok(vitals.calm);
  vitals.hurt(1000);
  for (let i=0;i<479;i++) vitals.step(false);
  assert.ok(!vitals.calm && vitals.now === vitals.max-1000);
  vitals.step(false);
  assert.ok(vitals.calm);
  vitals.hurt(1000);
  vitals.step(false,true);
  assert.ok(vitals.calm && vitals.now > vitals.max-1990);
});

for (const pack of packs) {
  const walkers = pack.places.filter(place => place.patrol);
  if (!walkers.length) continue;
  test(pack.id+': waypoints are on the ground, on solid footing and off the refuge',() => {
    for (const place of walkers) for (const [x,z] of place.patrol) {
      assert.ok(place.inside(x,z),`${place.kind} waypoint ${x}, ${-z} outside its roam`);
      assert.ok(!pack.refuge(x,z,0.2),`${place.kind} waypoint on a safe place`);
      assert.notEqual(place.stand(x,z,place.level),null,`${place.kind} waypoint has no footing`);
    }
  });
  test(pack.id+': a patrol walks its waypoints and back',() => {
    const foes = enter(pack), sets = walkers.map(place => foes.all.filter((f,k) => pack.places[k] === place));
    const reached = walkers.map(place => place.patrol.map(() => false));
    for (let i=0;i<54000;i++) {
      foes.step();
      walkers.forEach((place,w) => sets[w].forEach(foe => place.patrol.forEach(([x,z],k) => { if (Math.hypot(x-foe.x,z-foe.z) < 1.2) reached[w][k] = true; })));
    }
    reached.forEach((r,w) => assert.ok(r.every(Boolean),`${walkers[w].kind} visited ${r.join()}`));
    check(foes,pack);
  });
}
