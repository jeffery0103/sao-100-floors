import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLand } from '../docs/demos/floor-024/land.js';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';
import { packs, mistPack } from '../docs/demos/floor-024/wild-places.js';
import { createEcology, periodAt, rosters } from '../docs/demos/floor-024/ecology.js';
import { table, items } from '../docs/demos/floor-024/drops-data.js';
import { limits } from '../docs/demos/floor-024/foe-data.js';
import { monsterExp } from '../docs/demos/floor-024/growth-data.js';

const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const land = createLand(mapData(read('data'),read('shapes')),createCity(read('city')));
const grounds = [...packs,mistPack(land)], pack = id => grounds.find(p => p.id === id);
const count = list => list.reduce((sum,p) => ({...sum,[p.kind]:(sum[p.kind] ?? 0)+1}),{});
const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v)}; };

test('the periods of the day: morning 5-10, noon 10-17, night 17-5', () => {
  assert.deepEqual([4.99,5,9.99,10,16.99,17,23,0].map(periodAt),['night','morning','morning','noon','noon','night','night','night']);
});
test('every ground has the monsters of ecology.md at each period, six at most, and each stands where it spawns', () => {
  const noFish = createEcology({random:() => 1});
  for (const [id,periods] of Object.entries(rosters)) for (const [period,counts] of Object.entries(periods)) {
    const {list} = noFish.places(pack(id),{morning:7,noon:12,night:22}[period]);
    assert.deepEqual(count(list),counts,id+' '+period);
    assert.ok(list.length <= limits.alive);
    for (const place of list) assert.notEqual(place.stand(place.at[0],place.at[1],place.level),null,`${id} ${period} ${place.kind} ${place.at}`);
  }
});
test('the herons sun themselves at noon and go for the player in the morning', () => {
  const ecology = createEcology({random:() => 1});
  assert.ok(ecology.places(pack('mist-isles'),12).list.every(p => p.passive));
  assert.ok(ecology.places(pack('mist-isles'),7).list.every(p => !p.passive));
});
test('the gold perch is rolled once a day at noon, 30%, and does not come back after it is spent', () => {
  const store = memory(), day = new Date(2026,2,1);
  let draws = 0;
  const ecology = createEcology({store,random:() => (draws++,.29),date:() => day});
  assert.equal(ecology.fish(7),false);
  assert.equal(ecology.fish(12),true);
  assert.equal(ecology.fish(13),true);
  assert.equal(draws,1);
  assert.equal(count(ecology.places(pack('reed-shore'),12).list).goldperch,1);
  ecology.spend();
  assert.equal(createEcology({store,random:() => 0,date:() => day}).fish(12),false);
  assert.equal(createEcology({store,random:() => 0,date:() => new Date(2026,2,2)}).fish(12),true);
  assert.equal(createEcology({random:() => .31}).fish(12),false);
});
test('the roll keeps what the fights saved in the same record', () => {
  const store = memory();
  store.setItem('floor-024:combat',JSON.stringify({version:1,bellback:true,kills:2}));
  createEcology({store,random:() => 0}).fish(12);
  assert.deepEqual(Object.keys(JSON.parse(store.getItem('floor-024:combat'))).sort(),['bellback','kills','rare','version']);
  store.setItem('floor-024:combat','{"version":9}');
  createEcology({store,random:() => 0}).fish(12);
  assert.equal(store.getItem('floor-024:combat'),'{"version":9}');
});
test('the four new monsters drop named materials, and the rare fish is worth three times the experience', () => {
  for (const kind of ['heron','snail','moth','goldperch']) {
    const {common,rare,last} = table[kind];
    for (const id of [...common.map(c => c[0]),rare[0],last[0]]) assert.ok(items[id],kind+' '+id);
  }
  assert.equal(monsterExp(41,'goldperch'),monsterExp(41,'crab')*3);
});
