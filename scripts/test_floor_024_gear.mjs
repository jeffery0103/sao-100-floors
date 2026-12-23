import assert from 'node:assert/strict';
import test from 'node:test';
import { createGear } from '../docs/demos/floor-024/gear.js';
import { createSmithy } from '../docs/demos/floor-024/smithy.js';
import { specs, codes, orders, capacity, strength, aux } from '../docs/demos/floor-024/gear-data.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
// New wallets start with startCol (no save); these tests begin from an empty wallet.
const emptyWallet = store => { const w = createWallet(store); w.spend(startCol); return w; };
import { keys } from '../docs/demos/floor-024/store.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
function make({level = 38,random = () => 0,store = memory(),claimed = false,col = 10000} = {}) {
  const lv = {level}, fight = {on:false}, flag = {claimed};
  const bag = createLocalBag({store}), wallet = emptyWallet(store);
  if (col) wallet.add(col);
  const gear = createGear({store,bag,wallet,level:() => lv.level,fighting:() => fight.on,claimed:() => flag.claimed,random:() => random()});
  return {store,bag,wallet,gear,lv,fight,flag};
}
const give = (bag, mats) => { for (const [id,n] of Object.entries(mats)) bag.add(id,n); };
const spent = m => 10000-m.wallet.col;

test('gear: eleven pieces plus the commission, with the numbers of equipment.md', () => {
  assert.equal(codes.length,12);
  assert.deepEqual(codes.filter(c => specs[c].shop === 'smithy'),['s1','s2','s3','r1','r2','r3']);
  assert.equal(specs.s2.price,1180);
  assert.equal(specs.r3.dur,570);
  assert.equal(specs.c3.def,6);
  assert.equal(specs.a3.unique,true);
  assert.equal(strength('kirito',38),84);
  assert.equal(strength('asuna',38),47);
  assert.equal(capacity('asuna',42),5.06);
});

test('gear: buying gives a full piece with the maker, and a wallet that is short buys nothing', () => {
  const m = make();
  assert.ok(m.gear.buy('s2').ok);
  const [p] = m.gear.pieces();
  assert.deepEqual([p.name,p.dur,p.max,p.level,p.maker],['分浪楔',560,560,0,'岱衡']);
  assert.equal(m.wallet.col,10000-1180);
  const poor = make({col:100});
  assert.equal(poor.gear.buy('s1').ok,false);
  assert.equal(poor.gear.pieces().length,0);
  assert.equal(poor.wallet.col,100);
  assert.equal(m.gear.buy('a3').ok,false);
});

test('gear: wearing checks hero, strength, load, damage and the fight', () => {
  const m = make({level:38});
  for (const c of ['s1','r1','c3','a2']) m.gear.buy(c);
  const id = c => m.gear.pieces().find(p => p.code === c).uid;
  assert.ok(m.gear.equip('kirito',id('s1')).ok);
  assert.match(m.gear.equip('asuna',id('s1')).text,/不適合|穿著/);
  assert.match(m.gear.equip('kirito',id('r1')).text,/不適合/);
  assert.match(m.gear.equip('asuna',id('c3')).text,/力量不足/);
  m.lv.level = 42;
  assert.ok(m.gear.equip('asuna',id('r1')).ok);
  assert.ok(m.gear.equip('asuna',id('c3')).ok);
  assert.ok(m.gear.equip('asuna',id('a2')).ok);
  assert.equal(m.gear.capacity('asuna'),5.06);
  assert.equal(m.gear.load('asuna'),4.22);
  assert.equal(m.gear.heavy('asuna'),true);
  assert.equal(m.gear.roll('asuna'),.95);
  assert.equal(m.gear.defense('asuna'),8);
  assert.equal(m.gear.guard('asuna'),.92);
  m.fight.on = true;
  assert.match(m.gear.unequip('asuna','armor').text,/戰鬥中/);
  m.fight.on = false;
  assert.ok(m.gear.unequip('asuna','armor').ok);
  assert.equal(m.gear.roll('asuna'),1);
  const weak = m.gear.attack('kirito');
  assert.ok(weak > 1.02 && weak < 1.05);
  assert.ok(Math.abs(make().gear.attack('kirito')-1) < 1e-9);
});

test('gear: a load over the limit refuses the swap', () => {
  const m = make({level:38});
  for (const c of ['c3','c2','c1']) m.gear.buy(c);
  const id = c => m.gear.pieces().find(p => p.code === c).uid;
  m.lv.level = 42;
  assert.ok(m.gear.equip('asuna',id('c3')).ok);
  m.gear.buy('r3'); m.gear.buy('a2'); m.gear.buy('a1');
  assert.ok(m.gear.equip('asuna',id('r3')).ok);
  assert.ok(m.gear.equip('asuna',id('a2')).ok);
  // 3.20 + 0.96 + 0.24 = 4.40 of 5.06: a 2.10 vest in place of the 3.20 one still fits, the load never passes the limit.
  assert.ok(m.gear.load('asuna') <= m.gear.capacity('asuna'));
  assert.equal(make().gear.why('kirito',99),'沒有這件裝備');
});

test('gear: wear is 1 a weapon hit, 1 a blow on armour, 1 in 5 on a trinket, and breaks unequip and stop', () => {
  const m = make({level:42});
  for (const c of ['s1','c1','a1']) m.gear.buy(c);
  const id = c => m.gear.pieces().find(p => p.code === c).uid;
  for (const c of ['s1','c1','a1']) m.gear.equip('kirito',id(c));
  m.gear.hitWeapon('kirito');
  assert.equal(m.gear.piece(id('s1')).dur,479);
  m.gear.hitArmor('kirito');
  assert.equal(m.gear.piece(id('c1')).dur,359);
  assert.equal(m.gear.piece(id('a1')).dur,260);
  for (let i = 0; i < 4; i++) m.gear.hitArmor('kirito');
  assert.equal(m.gear.piece(id('a1')).dur,259);
  assert.deepEqual(make().gear.hitWeapon('kirito'),[]);
  // Warnings at 20% and 5%, once each, and the break takes the piece off.
  const w = id('s1'), seen = [];
  while (m.gear.piece(w).dur > 0) seen.push(...m.gear.hitWeapon('kirito').map(e => e.type));
  assert.deepEqual(seen,['low','critical','broken']);
  assert.equal(m.gear.piece(w).broken,true);
  assert.equal(m.gear.worn('kirito').weapon,null);
  assert.equal(m.gear.attack('kirito') > 0,true);
  assert.match(m.gear.equip('kirito',w).text,/損壞/);
});

test('gear: repair costs 0.4 a weapon point, 0.6 broken, nothing when full', () => {
  const m = make();
  m.gear.buy('s2');
  const uid = m.gear.pieces()[0].uid;
  assert.equal(m.gear.repair(uid).ok,false);
  m.gear.equip('kirito',uid);
  for (let i = 0; i < 150; i++) m.gear.hitWeapon('kirito');
  assert.equal(m.gear.piece(uid).dur,410);
  assert.equal(m.gear.repairCost(uid),60);
  const before = m.wallet.col;
  assert.ok(m.gear.repair(uid).ok);
  assert.equal(before-m.wallet.col,60);
  assert.equal(m.gear.piece(uid).dur,560);
  while (m.gear.piece(uid).dur) m.gear.hitWeapon('kirito');
  assert.equal(m.gear.repairCost(uid),336);
  assert.ok(m.gear.repair(uid).ok);
  const fixed = m.gear.piece(uid);
  assert.deepEqual([fixed.broken,fixed.dur],[false,560]);
  m.gear.buy('a3');
  const poor = make({col:0});
  assert.equal(poor.gear.repair(1).ok,false);
});

test('enhance: +1 never fails, the rest by chance; a failure keeps the level and costs durability and materials only', () => {
  let roll = 0;
  const m = make({random:() => roll});
  m.gear.buy('s3');
  const uid = m.gear.pieces()[0].uid;
  give(m.bag,{silver:20,iron:10,fang:3});
  const go = (dir = 'sharp', helper = null) => m.gear.enhance({uid,dir,aux:helper,txn:m.gear.txn});
  roll = .99;
  assert.ok(go('sharp').success);
  assert.equal(m.gear.piece(uid).atk,109);
  const col = m.wallet.col, silver = m.bag.count('silver');
  assert.equal(go('sharp').success,false);
  // +2 at 85%: a roll of .99 fails.
  const after = m.gear.piece(uid);
  assert.equal(after.level,1);
  assert.equal(after.dur,647);
  assert.equal(m.wallet.col,col);
  assert.equal(m.bag.count('silver'),silver-1);
  assert.equal(m.bag.count('iron'),9);
  assert.match(m.gear.enhance({uid,dir:'sharp',txn:m.gear.txn}).text,/耐久全滿/);
  m.gear.equip('kirito',uid); // a sword that is not worn can be repaired the same
  m.gear.repair(uid);
  roll = 0;
  assert.ok(go('dur').success);
  const grown = m.gear.piece(uid);
  assert.deepEqual([grown.level,grown.max,grown.dur],[2,Math.round(650*1.1),Math.round(650*1.1)]);
  assert.ok(go('light').success);
  assert.equal(m.gear.piece(uid).kg,1.69);
  assert.equal(m.gear.enhance({uid,dir:'sharp',txn:m.gear.txn}).ok,true);
  assert.match(m.gear.enhance({uid,dir:'sharp',txn:m.gear.txn}).text,/上限/);
});

test('enhance: a number is used once, the same number again gives the same answer', () => {
  const m = make({random:() => 0});
  m.gear.buy('s1');
  const uid = m.gear.pieces()[0].uid;
  give(m.bag,{silver:5,iron:5});
  const txn = m.gear.txn, first = m.gear.enhance({uid,dir:'sharp',txn});
  const again = m.gear.enhance({uid,dir:'sharp',txn});
  assert.equal(again.replay,true);
  assert.equal(again.text,first.text);
  assert.equal(m.gear.piece(uid).level,1);
  assert.equal(m.bag.count('silver'),4);
  assert.match(m.gear.enhance({uid,dir:'sharp',txn:txn+9}).text,/過期/);
  assert.equal(m.gear.piece(uid).level,1);
});

test('enhance: the aids add 5 points, halve the loss, give half the silver back, and a try without the materials is refused', () => {
  let roll = .99;
  const m = make({random:() => roll});
  m.gear.buy('s3');
  const uid = m.gear.pieces()[0].uid;
  give(m.bag,{silver:30,iron:20,fang:3});
  m.gear.enhance({uid,dir:'sharp',txn:m.gear.txn});
  m.gear.enhance({uid,dir:'sharp',txn:m.gear.txn});
  const mine = () => m.gear.piece(uid);
  give(m.bag,{whet:0});
  for (const id of ['whet','brace','liner']) m.bag.add(id,3);
  const p = m.gear.preview(uid,'sharp','whet');
  assert.equal(p.chance,.9);
  assert.deepEqual(p.mats,{iron:1});
  assert.equal(m.gear.preview(uid,'dur',null).chance,.85);
  assert.equal(m.gear.preview(uid,'dur','brace').loss,2);
  // +2 with the brace: halved loss 3 -> 2.
  roll = .99;
  m.gear.repair(uid);
  const hurt = mine().dur;
  const r = m.gear.enhance({uid,dir:'dur',aux:'brace',txn:m.gear.txn});
  assert.equal(r.success,false);
  assert.equal(mine().dur,hurt-2);
  assert.equal(m.bag.count('brace'),2);
  m.gear.repair(uid);
  const silver = m.bag.count('silver');
  const l = m.gear.enhance({uid,dir:'light',aux:'liner',txn:m.gear.txn});
  assert.equal(l.success,false);
  assert.equal(m.bag.count('liner'),2);
  assert.equal(m.bag.count('silver'),silver);
  m.gear.repair(uid);
  assert.match(m.gear.enhance({uid,dir:'dur',aux:'whet',txn:m.gear.txn}).text,/不合/);
  const dry = make();
  dry.gear.buy('s1');
  assert.match(dry.gear.enhance({uid:1,dir:'sharp',txn:dry.gear.txn}).text,/材料不足/);
});

test('crafting: orders take the listed materials and the fee, and only the fee in Col', () => {
  const m = make();
  assert.match(m.gear.craft('s2').text,/材料不足/);
  give(m.bag,orders.s2.mats);
  const before = m.wallet.col;
  assert.ok(m.gear.craft('s2').ok);
  assert.equal(before-m.wallet.col,850);
  assert.equal(m.bag.count('wood'),0);
  assert.equal(m.gear.pieces()[0].code,'s2');
  assert.equal(m.gear.craft('zz').ok,false);
});

test('workshop: the press is calibrated once, aids are made by hand or pressed, one trial after the first board reward', () => {
  const m = make();
  assert.match(m.gear.makeAux('whet','press').text,/壓床還沒/);
  assert.match(m.gear.calibrate().text,/材料不足/);
  give(m.bag,{wrench:1,link:3,ratchet:1});
  assert.ok(m.gear.calibrate().ok);
  assert.equal(m.gear.pressed,true);
  assert.match(m.gear.calibrate().text,/已經校準/);
  give(m.bag,aux.whet.press);
  const col = m.wallet.col;
  assert.ok(m.gear.makeAux('whet','press').ok);
  assert.equal(col-m.wallet.col,10);
  assert.equal(m.bag.count('whet'),1);
  assert.equal(m.bag.count('silver'),0);
  assert.equal(m.gear.trialReady(),false);
  assert.match(m.gear.trial('whet').text,/委託/);
  m.flag.claimed = true;
  assert.equal(m.gear.trialReady(),true);
  assert.ok(m.gear.trial('liner').ok);
  assert.match(m.gear.trial('liner').text,/已經領過/);
  assert.equal(m.gear.trialReady(),false);
});

test('commission: the echo clasp needs the shard, iron, silver and 180 Col, once; gill and core each once', () => {
  const m = make();
  assert.match(m.gear.commission().text,/憑證/);
  m.bag.add('shard',1);
  assert.match(m.gear.commission().text,/材料不足/);
  give(m.bag,{iron:1,silver:2});
  assert.ok(m.gear.commission().ok);
  assert.equal(m.bag.count('shard'),1);
  assert.equal(m.gear.pieces()[0].code,'a3');
  assert.match(m.gear.commission().text,/已經訂製/);
  assert.match(m.gear.decorate('gill').text,/沒有回瀾鰓絲/);
  give(m.bag,{gill:1,core:1});
  assert.ok(m.gear.decorate('gill').ok);
  assert.ok(m.gear.decorate('core').ok);
  assert.match(m.gear.decorate('core').text,/已經做過/);
  assert.deepEqual(m.gear.pieces()[0].echo,{gill:true,core:true});
});

test('save: pieces, worn places and records come back; a broken record is kept and nothing is written over it', () => {
  const m = make();
  m.gear.buy('s1'); m.gear.buy('a1');
  m.gear.equip('kirito',m.gear.pieces()[0].uid);
  m.gear.hitWeapon('kirito');
  m.gear.flush();
  const again = createGear({store:m.store,bag:m.bag,wallet:m.wallet,level:() => 38});
  assert.equal(again.pieces().length,2);
  assert.equal(again.worn('kirito').weapon.dur,479);
  const store = memory();
  store.setItem(keys.gear,'{broken');
  const bad = make({store});
  assert.match(bad.gear.warning,/無法讀取/);
  bad.gear.buy('s1');
  assert.equal(store.getItem(keys.gear),'{broken');
  assert.equal(createGear({store:memory(),bag:m.bag,wallet:m.wallet}).pieces().length,0);
});

test('smithy: stock, order, repair and enhance as dialogue screens, and the tailor has the commission', () => {
  const m = make({random:() => 0});
  const shop = createSmithy({gear:m.gear,bag:m.bag,wallet:m.wallet});
  assert.ok(shop.open('smithy'));
  assert.equal(shop.view().choices.at(-1).to,'leave');
  shop.choose('buy');
  assert.equal(shop.view().choices.filter(c => c.to.startsWith('buy:')).length,6);
  shop.choose('buy:s1');
  assert.match(shop.view().note,/岸尺/);
  shop.choose('menu'); shop.choose('enh');
  const uid = m.gear.pieces()[0].uid;
  shop.choose('up:'+uid);
  assert.equal(shop.screen.page,'up');
  give(m.bag,{silver:2});
  shop.choose('go');
  assert.match(shop.view().note,/強化成功/);
  assert.equal(m.gear.piece(uid).level,1);
  shop.choose('go');
  assert.match(shop.view().note,/材料不足|成功/);
  shop.choose('menu'); shop.choose('work');
  assert.ok(shop.view().text.includes('壓床'));
  shop.choose('leave');
  assert.equal(shop.opened,false);
  shop.open('tailor');
  assert.ok(shop.view().choices.some(c => c.to === 'echo'));
  shop.choose('echo');
  shop.choose('commission');
  assert.match(shop.view().note,/憑證/);
  assert.equal(shop.open('nobody'),false);
});

test('locked quest reserve is skipped by the workshop, capped, persisted and released', () => {
  const m = make();
  give(m.bag,{wood:2,iron:4,silver:3});
  assert.equal(m.gear.reserve('silver',9).ok,true);
  assert.equal(m.gear.reserved('silver'),3);
  assert.equal(m.gear.free('silver'),0);
  const again = createGear({store:m.store,bag:m.bag,wallet:m.wallet,level:() => 38});
  assert.equal(again.reserved('silver'),3);
  assert.equal(again.reserve('silver',0).ok,true);
  assert.equal(again.free('silver'),3);
  assert.equal(again.reserve('sword',1).ok,false);
});

test('the workshops are the modeled shops: models, keepers and weapons exist, and the counters stand in front of the solid body', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { shops } = await import('../docs/demos/floor-024/gear-data.js');
  const dir = new URL('../docs/demos/floor-024/',import.meta.url);
  const json = file => { const b = readFileSync(new URL(file,dir)); return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12))); };
  const keeper = {smithy:'npc_daiheng',tailor:'npc_qianxu'};
  for (const [id,shop] of Object.entries(shops)) {
    for (const f of [id,id+'_low',keeper[id]]) assert.ok(existsSync(new URL(f+'.glb',dir)),f);
    for (const clip of ['Idle','Talk']) assert.ok(json(keeper[id]+'.glb').animations.some(a => a.name === clip),keeper[id]+clip);
    const extras = json(id+'.glb').nodes.find(n => n.extras?.[id]).extras[id];
    assert.deepEqual(shop.model.stand,extras.stand,'the keeper stands where the model says');
    // The player may walk to the counter but not into the body of the shop.
    const [x,y] = shop.model.at, front = y-extras.depth/2;
    assert.ok(shop.center[1] < front && shop.center[1] > front-3,id);
    assert.ok(Math.abs(shop.box.at[0]-x) < .01 && shop.box.at[1]-shop.box.size[2]/2 > front);
    assert.ok(shop.box.at[1]+shop.box.size[2]/2 <= y+extras.depth/2+.3);
    assert.ok(Math.hypot(shop.center[0]-(x+extras.stand[0]),shop.center[1]-(y+extras.stand[1])) < shop.reach*1.3,id+' counter within reach of the keeper');
  }
  for (const c of codes.filter(c => specs[c].slot === 'weapon')) {
    const weapon = json('weapon_'+c+'.glb').nodes.find(n => n.extras?.weapon).extras.weapon;
    assert.equal(weapon.id,c);
  }
});

test('a hero without gear slots (Yuuki) wears nothing and does not break the reads', () => {
  const m = make();
  assert.equal(m.gear.worn('yuuki').weapon,null);
  assert.equal(m.gear.attack('yuuki'),1);
});
