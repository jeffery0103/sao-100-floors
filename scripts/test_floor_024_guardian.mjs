import test from 'node:test';
import assert from 'node:assert/strict';
import { bossExp, decay, expToNext } from '../docs/demos/floor-024/growth-data.js';
import { createGrowth } from '../docs/demos/floor-024/growth.js';
import { rollBoss } from '../docs/demos/floor-024/drops-data.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createProgress } from '../docs/demos/floor-024/progress.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { createLoadout } from '../docs/demos/floor-024/loadout.js';
import { createBook } from '../docs/demos/floor-024/skill-book.js';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { defeats, writeRecord, readRecord, key } from '../docs/demos/floor-024/boss.js';
import { slotCount, reserveCount } from '../docs/demos/floor-024/skill-slots.js';
import { keys } from '../docs/demos/floor-024/store.js';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
// New wallets start with startCol (no save); these tests begin from an empty wallet.
const emptyWallet = store => { const w = createWallet(store); w.spend(startCol); return w; };
import { talkStory } from '../docs/demos/floor-024/story-talk.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };

test('guardian experience follows system-design: 27,460 plus 15% for the last hit, and less on each repeat', () => {
  assert.equal(Math.round(expToNext(45)/100),1373);
  assert.deepEqual([0,1,2,3,4,9].map(n => bossExp(38,n,true)),[31579,15790,7895,3158,3158,3158]);
  assert.equal(bossExp(38,0,false),27460);
  assert.equal(bossExp(45,0,true) > 0,true);
  assert.equal(bossExp(56,0,true),Math.round(Math.round(27460*.1)*1.15));
  assert.equal(decay(57,45),0);
  assert.equal(bossExp(57,0,true),0);
});

test('the first guardian kill drops 3 silver sand, 2 iron and the core; repeats drop single pieces by the repeat rate', () => {
  const ids = list => list.map(d => d.id).sort().join();
  assert.equal(ids(rollBoss(0,1,() => .99)),'core,iron,iron,silver,silver,silver');
  assert.equal(ids(rollBoss(0,1,() => 0)),'core,gill,iron,iron,silver,silver,silver');
  assert.equal(ids(rollBoss(1,.5,() => 0)),'gill,iron,silver');
  assert.equal(ids(rollBoss(1,.5,() => .6)),'');
  assert.equal(ids(rollBoss(3,.1,() => .06)),'iron,silver');
  assert.equal(ids(rollBoss(2,.25,() => .06)),'gill,iron,silver');
  assert.equal(ids(rollBoss(2,.25,() => .24)),'iron,silver');
  assert.ok(!rollBoss(5,.1,() => 0).some(d => d.id === 'core'),'the core only falls the first time');
});

function arena(level) {
  const store = memory();
  if (level) store.setItem(keys.growth,JSON.stringify({version:1,level,exp:expToNext(level)-10,str:0,agi:0}));
  const growth = createGrowth(store), dropped = [], played = [];
  const vitals = createVitals({max:growth.hp}), bag = createLocalBag({store}), wallet = emptyWallet(store);
  const loot = {drop:(...a) => dropped.push(a),take:() => false,prompt:() => null};
  const progress = createProgress({growth,vitals,bag,loot,sfx:{play:id => played.push(id)},wallet,random:() => 0});
  return {progress,growth,bag,wallet,dropped,played};
}

test('the first win gives Col, the key piece and the drops; a repeat gives no Col and no key piece', () => {
  const s = arena();
  s.progress.bossDown({count:0,x:1,y:5,z:-3});
  assert.equal(s.wallet.col,3000);
  assert.equal(s.bag.hasKeyItem('shard'),true);
  assert.equal(s.dropped[0][3].length,7);
  assert.equal(s.growth.exp,31579);
  assert.ok(s.played.includes('xp-gain') && s.played.includes('col-credit'));
  const before = s.growth.exp+s.growth.level;
  s.progress.bossDown({count:1,x:1,y:5,z:-3});
  assert.equal(s.wallet.col,3000);
  assert.equal(s.bag.count('shard'),1);
  assert.ok(s.growth.exp+s.growth.level > before);
  assert.match(s.progress.lines.join('\n'),/技能欄增加|經驗值/);
});

test('a level-up that opens a skill slot says so', () => {
  const s = arena(39);
  s.progress.reward({exp:20});
  assert.equal(s.growth.level,40);
  assert.match(s.progress.lines.join('\n'),/技能欄增加：現有 5 欄/);
  assert.ok(s.played.includes('level-up'));
});

test('a full bag puts the key piece on the ground instead of losing it', () => {
  const s = arena();
  for (let i = 0; i < 40; i++) s.bag.add('shard',1) && 0;
  const full = arena();
  full.bag.add = () => false;
  full.progress.bossDown({count:0,x:0,y:0,z:0});
  assert.ok(full.dropped[0][3].some(d => d.id === 'shard'));
});

test('the combat record counts the wins; an old record with one win counts as one', () => {
  const store = memory();
  assert.equal(defeats(store),0);
  assert.equal(writeRecord(store),true);
  assert.equal(defeats(store),1);
  assert.equal(writeRecord(store),true,'without `again` a beaten record is left as it is');
  assert.equal(defeats(store),1);
  assert.equal(writeRecord(store,true),true);
  assert.equal(defeats(store),2);
  assert.equal(readRecord(store).beaten,true);
  const old = memory();
  old.setItem(key,JSON.stringify({version:1,bellback:true}));
  assert.equal(defeats(old),1);
  writeRecord(old,true);
  assert.equal(defeats(old),2);
  const bad = memory();
  bad.setItem(key,'{broken');
  assert.equal(writeRecord(bad,true),false);
  assert.equal(bad.getItem(key),'{broken');
});

test('skill slots: four at the start, one more at Lv.40, 45 and 50, then every ten levels up to 12', () => {
  assert.deepEqual([1,38,39,40,44,45,49,50,59,60,70,80,90,99,100].map(slotCount),[4,4,4,5,5,6,6,7,7,8,9,10,11,11,12]);
  assert.equal(reserveCount(38),0);
  assert.equal(reserveCount(45),2);
});

function shelf(room = 2) {
  const store = memory(), loadout = createLoadout(() => store), hero = Object.keys(heroes)[0];
  const spare = heroes[hero].skills.filter(s => !loadout.kit(hero).includes(s));
  const state = {room};
  const book = createBook({heroes,loadout,blocked:() => '',equip() {},room:() => state.room});
  return {store,loadout,hero,spare,state,book};
}

test('the reserve holds the extra skills up to the room the level has, and a worn skill cannot be kept', () => {
  const s = shelf(2);
  assert.equal(s.loadout.keep(s.hero,s.loadout.kit(s.hero)[0].id,2),false);
  assert.equal(s.loadout.keep(s.hero,s.spare[0].id,2),true);
  assert.equal(s.loadout.keep(s.hero,s.spare[1].id,2),true);
  assert.equal(s.loadout.keep(s.hero,s.spare[2].id,2),false,'full');
  assert.deepEqual(s.loadout.reserve(s.hero,2).map(k => k.id),[s.spare[0].id,s.spare[1].id]);
  assert.equal(s.loadout.keep(s.hero,s.spare[0].id,2),true,'again takes it out');
  assert.deepEqual(s.loadout.reserve(s.hero,2).map(k => k.id),[s.spare[1].id]);
  assert.equal(createLoadout(() => s.store).reserve(s.hero,2).length,1,'kept in the browser');
});

test('wearing a skill from the reserve frees its place, and the book shows the room of the level', () => {
  const s = shelf(2), skill = s.spare.find(k => k.slot === s.loadout.kit(s.hero)[0].slot);
  s.loadout.keep(s.hero,skill.id,2);
  s.book.toggle(s.hero);
  s.book.pick(s.hero,skill.id);
  let view = s.book.view(s.hero);
  assert.equal(view.reserve.room,2);
  assert.equal(view.reserve.list[0].id,skill.id);
  assert.equal(view.reserve.list[1],null);
  assert.equal(view.keep.stored,true);
  s.loadout.equip(s.hero,skill.id);
  assert.equal(s.loadout.reserve(s.hero,2).length,0);
  s.state.room = 0;
  view = s.book.view(s.hero);
  assert.equal(view.reserve.list.length,0);
  assert.equal(view.keep.can,false);
  assert.equal(s.book.keep(s.hero),false);
});

test('the skip-story preset leaves the duel to the player but skips the scenes round it', () => {
  const store = memory(), player = {x:400,y:0,z:-691.5}, fights = [];
  const quest = {target:() => null,inspect:() => 'quest',close:() => 'closed',update:() => null,paused:() => false,view:() => ({prompt:null}),resetDamaged() {},grantRoute() {}};
  const talk = talkStory({store,player,idle:() => true,stone:() => false,ride() {},skipAll:() => true,duel:kind => fights.push(kind)},quest);
  talk.inspect();
  talk.update(.1);
  assert.match(talk.view().dialog.text,/賭我第一步/);
  assert.equal(talk.view().dialog.choices.length,2);
  talk.choose('duel-begin');
  talk.update(.1);
  assert.equal(talk.paused(),true,'the scene before the fight still waits');
  talk.advance();
  assert.deepEqual(fights,['first']);
  talk.update(.1);
  assert.equal(talk.paused(),false,'the result is skipped as before');
});
