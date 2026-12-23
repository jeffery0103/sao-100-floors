import assert from 'node:assert/strict';
import test from 'node:test';
import { expToNext, hpMax, decay, monsterExp, killExp, start, killRate } from '../docs/demos/floor-024/growth-data.js';
import { createGrowth } from '../docs/demos/floor-024/growth.js';
import { roll, table, items } from '../docs/demos/floor-024/drops-data.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createProgress } from '../docs/demos/floor-024/progress.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { keys } from '../docs/demos/floor-024/store.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const sequence = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('the curve: Lv.38 start, EXP to next and HP by the upstream formula', () => {
  assert.equal(start,38);
  assert.equal(expToNext(38),Math.round(120*38**1.85));
  assert.equal(hpMax(38),6494);
  assert.equal(hpMax(48),8393);
  assert.ok(hpMax(39) > hpMax(38));
});

test('monsters give a hundredth of the next level, with decay by level gap and 15% more for the last hit', () => {
  assert.equal(monsterExp(38),Math.round(Math.round(expToNext(38)/100)*killRate));
  assert.equal(monsterExp(42,'guard'),3*Math.round(Math.round(expToNext(42)/100)*killRate));
  assert.equal(decay(38,38),1);
  assert.equal(decay(45,38),1);
  assert.equal(decay(46,38),.1);
  assert.equal(decay(49,38),.1);
  assert.equal(decay(50,38),0);
  assert.equal(killExp(38,{level:38},false),monsterExp(38));
  assert.equal(killExp(38,{level:38},true),Math.round(monsterExp(38)*1.15));
  assert.equal(killExp(60,{level:38},true),0);
});

test('experience carries over into the next level and the level raises the most health', () => {
  const store = memory(), growth = createGrowth(store);
  assert.deepEqual([growth.level,growth.exp,growth.need,growth.hp],[38,0,expToNext(38),6494]);
  const result = growth.add(expToNext(38)+500);
  assert.deepEqual(result.levels,[39]);
  assert.equal(growth.exp,500);
  assert.deepEqual(result.hp,[6494,hpMax(39)]);
  assert.equal(growth.str,1);
  assert.equal(growth.agi,1);
  const many = growth.add(expToNext(39)+expToNext(40));
  assert.deepEqual(many.levels,[40,41],'several levels in one kill');
  assert.equal(growth.add(0).gained,0);
  assert.equal(growth.add(-5).gained,0);
});

test('the record is kept in the browser, and a bad one starts over with a warning', () => {
  const store = memory(), a = createGrowth(store);
  a.add(expToNext(38)+7);
  const b = createGrowth(store);
  assert.deepEqual([b.level,b.exp],[39,7]);
  store.setItem(keys.growth,'{broken');
  const c = createGrowth(store);
  assert.equal(c.level,38);
  assert.match(c.warning,/成長紀錄/);
  store.setItem(keys.growth,JSON.stringify({version:1,level:3.5,exp:0,str:0,agi:0}));
  assert.equal(createGrowth(store).level,38);
  const blocked = {getItem:() => null,setItem() { throw Error('full'); }};
  const d = createGrowth(blocked);
  d.add(10);
  assert.match(d.warning,/未保存/);
});

test('drops: two ordinary slots, a rare one and one only the last hit can give', () => {
  for (const kind of Object.keys(table)) {
    const none = roll(kind,true,() => 1);
    assert.deepEqual(none,[]);
    const all = roll(kind,true,() => 0), noLast = roll(kind,false,() => 0);
    assert.equal(all.length,4,kind);
    assert.equal(noLast.length,3,kind);
    assert.equal(all.filter(d => d.rare).length,2);
    assert.ok(all.every(d => d.id in items));
    assert.ok(table[kind].last[0] === all.at(-1).id && !noLast.some(d => d.id === table[kind].last[0]),'the last-hit piece is exclusive');
  }
  assert.deepEqual(roll('nothing',true,() => 0),[]);
  const wolf = table.wolf, [first] = wolf.common;
  assert.deepEqual(roll('wolf',true,sequence(first[1]-.001,1,1,1)).map(d => d.id),[first[0]]);
  assert.deepEqual(roll('wolf',true,sequence(first[1],1,1,1)),[],'a roll at the chance does not drop');
});

test('the bag keeps pieces under floor-024:bag, stacks to 99 and refuses when full or unknown', () => {
  const store = memory(), bag = createLocalBag({store});
  assert.equal(bag.add('gel',3),true);
  assert.equal(bag.add('gel',2),true);
  assert.equal(bag.count('gel'),5);
  assert.equal(bag.add('nonsense',1),false);
  assert.equal(bag.add('gel',99),false,'a stack does not go past 99');
  assert.equal(bag.count('gel'),5);
  assert.ok(store.data.has(keys.bag));
  assert.equal(createLocalBag({store}).count('gel'),5,'it comes back');
  assert.deepEqual(bag.items('material').map(i => [i.name,i.count]),[['潮凝膠',5]]);
  assert.equal(bag.remove('gel',2),true);
  assert.equal(bag.count('gel'),3);
  const seen = [];
  bag.subscribe(() => seen.push(1));
  bag.add('pearl',1);
  assert.ok(seen.length >= 1);
  store.setItem(keys.bag,'{broken');
  assert.match(createLocalBag({store}).warning,/背包/);
});

function table_of(foe = {kind:'wolf',level:38,x:1,y:0,z:2}, {random = () => 0, growth = createGrowth(memory()), room = true} = {}) {
  const dropped = [], played = [], vitals = createVitals({max:growth.hp}), bag = createLocalBag({store:memory()});
  const loot = {drop:(...args) => dropped.push(args),take:() => room ? {ok:true,name:'潮凝膠',rare:false} : {ok:false,name:'潮凝膠'},prompt:() => null};
  const progress = createProgress({growth,vitals,bag,loot,sfx:{play:id => played.push(id)},random});
  return {progress,growth,vitals,dropped,played,foe};
}

test('a kill gives experience, plays the tick and drops the pieces on the ground', () => {
  const s = table_of();
  const result = s.progress.killed(s.foe);
  assert.equal(result.gained,killExp(38,s.foe,true));
  assert.equal(s.growth.exp,result.gained);
  assert.deepEqual(s.played,['xp-gain','drop']);
  assert.equal(s.dropped.length,1);
  assert.deepEqual(s.dropped[0].slice(0,3),[1,0,2]);
  assert.equal(s.dropped[0][3].length,4,'the last hit takes the exclusive piece too');
  assert.match(s.progress.lines.join('\n'),/經驗值/);
});

test('a level-up raises the health in hand with the most, and plays level-up and not the tick', () => {
  const growth = createGrowth(memory());
  growth.add(expToNext(38)-10);
  const s = table_of({kind:'crab',level:38,x:0,y:0,z:0},{growth,random:() => 1});
  s.vitals.hurt(1000);
  const now = s.vitals.now;
  s.progress.killed(s.foe);
  assert.equal(s.growth.level,39);
  assert.equal(s.vitals.max,hpMax(39));
  assert.equal(s.vitals.now,now+hpMax(39)-hpMax(38));
  assert.deepEqual(s.played,['level-up']);
  assert.match(s.progress.lines.join('\n'),/升級/);
});

test('picking up a piece plays its sound and a full bag is said and refused', () => {
  const s = table_of();
  assert.equal(s.progress.take({x:0,z:0}),true);
  assert.deepEqual(s.played,['pickup-common']);
  const full = table_of(undefined,{room:false});
  assert.equal(full.progress.take({x:0,z:0}),false);
  assert.deepEqual(full.played,['inventory-full']);
  assert.match(full.progress.lines.join('\n'),/背包已滿/);
});
