import assert from 'node:assert/strict';
import test from 'node:test';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
// New wallets start with startCol (no save); these tests begin from an empty wallet.
const emptyWallet = store => { const w = createWallet(store); w.spend(startCol); return w; };
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createChests } from '../docs/demos/floor-024/chest.js';
import { chests as chestData, ids as chestIds } from '../docs/demos/floor-024/chest-data.js';
import { createRuler } from '../docs/demos/floor-024/ruler.js';
import { ruler as rulerData } from '../docs/demos/floor-024/ruler-data.js';
import { createPets } from '../docs/demos/floor-024/pets.js';
import { pets as petData, ids as petIds } from '../docs/demos/floor-024/pet-data.js';
import { consumables, stores, sells } from '../docs/demos/floor-024/shop-data.js';
import { items as known } from '../docs/demos/floor-024/drops-data.js';
import { hasIcon } from '../docs/demos/floor-024/icon-data.js';
import { readFlags, flags } from '../docs/demos/floor-024/flags.js';
import { lockpickWear } from '../docs/demos/floor-024/tool-data.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const seeded = seed => () => { seed = (seed*1664525+1013904223)%4294967296; return seed/4294967296; };

function chestRig(extra = {}) {
  const store = extra.store ?? memory(), bag = createLocalBag({store}), wallet = emptyWallet(store), said = [], time = {ms:1e6};
  const c = createChests({store,bag,wallet,sfx:{play() {}},say:t => said.push(t),rng:seeded(extra.seed ?? 5),now:() => time.ms});
  return {store,bag,wallet,c,said,time};
}
// Turns the dial to the slot of the stage and presses at the middle of its window.
function solveStage(r, id) {
  const g = r.c.puzzle(id), slot = g.state.slots[g.state.stage];
  r.c.dial(slot.angle);
  r.time.ms = g.state.startedAt+(slot.at+g.tier.window/2)*1000;
  r.c.choose('try');
}

test('the lockpick and the unlock tool, and the lures, are sold only at the shops and never bought back', () => {
  assert.equal(consumables.lockpick.price,40);
  assert.equal(consumables.unlocker.price,120);
  assert.equal(stores.grocer.stock.lockpick,6);
  assert.equal(stores.grocer.stock.unlocker,3);
  assert.equal(stores.merchant.stock['lure-fish'],10);
  for (const id of ['lockpick','unlocker','lure-fish','lure-meat']) { assert.ok(known[id] && hasIcon(id),id); assert.equal(sells[id],undefined); }
});

test('five chests wait in the reed shore and the sunken town, tier 1 to 4, with contents that exist', () => {
  assert.equal(chestIds.length,5);
  assert.deepEqual([...new Set(chestIds.map(i => chestData[i].tier))].sort(),[1,2,3,4]);
  for (const id of chestIds) for (const item of Object.keys(chestData[id].loot.items)) assert.ok(known[item],item);
});

test('the dial glows nearer the slot and the bar shows a soft zone, wider for higher tiers, and neither gives the answer away', () => {
  for (const id of ['reed-1','sunken-3']) {
    const r = chestRig(); r.bag.add('lockpick',2);
    r.c.use('chest:'+id); r.c.choose('pick');
    const g = r.c.puzzle(id), slot = g.state.slots[0], real = g.tier.window/2/3;
    r.c.dial(slot.angle);
    const near = r.c.view();
    assert.equal(near.dial.glow,1);
    r.c.dial(slot.angle+180);
    assert.equal(r.c.view().dial.glow,0);
    r.c.dial(slot.angle+30);
    const mid = r.c.view().dial.glow;
    assert.ok(mid > 0 && mid < 1,id);
    assert.equal(near.meter.soft,true);
    assert.ok(near.meter.zone > real+.01,'the zone is softer than the window');
    assert.ok(Math.abs(near.meter.target-(slot.at+g.tier.window/2)/3) < 1e-9);
  }
  const widths = [1,4].map(tier => { const id = chestIds.find(i => chestData[i].tier === tier); const r = chestRig(); r.bag.add('lockpick',1); r.c.use('chest:'+id); r.c.choose('pick'); const g = r.c.puzzle(id); return r.c.view().meter.zone-g.tier.window/6; });
  assert.ok(widths[1] > widths[0]);
});

test('a pick that misses wears one point, five points use up a set, a stage passed is kept after leaving and reloading', () => {
  const r = chestRig();
  r.bag.add('lockpick',2);
  const id = 'sunken-1';
  assert.ok(r.c.use('chest:'+id));
  assert.equal(r.c.view().choices.length,3);
  r.c.choose('pick');
  assert.equal(r.c.view().dial.angle,0);
  const g = r.c.puzzle(id), slot = g.state.slots[0];
  r.c.dial((slot.angle+90)%360);
  r.c.choose('try');
  assert.equal(r.c.wear,1);
  assert.equal(r.bag.count('lockpick'),2);
  solveStage(r,id);
  assert.equal(r.c.wear,1);
  assert.equal(g.state.stage,1);
  assert.equal(r.c.status(id),'closed');
  r.c.choose('menu'); r.c.choose('leave');
  const again = createChests({store:r.store,bag:r.bag,wallet:r.wallet,sfx:{play() {}},now:() => r.time.ms});
  assert.equal(again.puzzle(id).state.stage,1);
  assert.equal(again.wear,1);
  const s = again.puzzle(id).state.slots[1];
  again.use('chest:'+id); again.choose('pick'); again.dial((s.angle+120)%360);
  for (let i = 0; i < lockpickWear-1; i++) again.choose('try');
  assert.equal(again.wear,0);
  assert.equal(r.bag.count('lockpick'),1);
});

test('the last stage opens the chest once; the contents are written once and a second press gives nothing more', () => {
  const r = chestRig({seed:9});
  r.bag.add('lockpick',1);
  const id = 'reed-1', total = chestData[id].tier;
  r.c.use('chest:'+id); r.c.choose('pick');
  for (let i = 0; i < total; i++) solveStage(r,id);
  assert.equal(r.c.status(id),'open');
  assert.equal(r.c.view().title.includes('打開'),true);
  const col = r.wallet.col;
  r.c.choose('take');
  assert.equal(r.wallet.col,col+chestData[id].loot.col);
  assert.equal(r.c.status(id),'taken');
  assert.equal(r.bag.count('gel'),2);
  assert.equal(r.bag.count('lockpick'),1);
  assert.equal(r.c.use('chest:'+id),false);
  assert.equal(r.c.choose('take'),false);
  assert.equal(r.wallet.col,col+chestData[id].loot.col);
  assert.equal(r.c.spots().some(s => s.name === 'chest:'+id),false);
});

test('an unlock tool opens any stage for one tool and no wear, never twice; a full bag leaves the rest in the chest for later', () => {
  const r = chestRig();
  const id = 'sunken-3';
  r.bag.add('unlocker',2);
  r.c.use('chest:'+id);
  r.c.choose('tool');
  assert.match(r.c.view().text,/消耗 1 件開鎖工具/);
  assert.equal(r.bag.count('unlocker'),2);
  r.c.choose('tool!');
  assert.equal(r.bag.count('unlocker'),1);
  assert.equal(r.c.status(id),'open');
  assert.equal(r.c.wear,0);
  assert.equal(r.c.choose('tool!'),false);
  assert.equal(r.bag.count('unlocker'),1);
  const pending = r.c.pending(id);
  assert.equal(pending.col,chestData[id].loot.col);
  r.c.skip();
  const again = createChests({store:r.store,bag:r.bag,wallet:r.wallet,sfx:{play() {}}});
  assert.deepEqual(again.pending(id),pending);
  assert.equal(again.status(id),'open');
});

test('without a lockpick or an unlock tool the option says where to buy, and nothing is spent', () => {
  const r = chestRig();
  r.c.use('chest:reed-2');
  const labels = r.c.view().choices.map(c => c.label).join('|');
  assert.match(labels,/繫舟雜貨店 40 Col/);
  assert.match(labels,/繫舟雜貨店 120 Col/);
  r.c.choose('pick');
  assert.equal(r.c.view().dial,undefined);
  r.c.choose('tool');
  assert.equal(r.c.view().title,chestData['reed-2'].name);
});

function rulerRig() {
  const store = memory(), bag = createLocalBag({store}), wallet = emptyWallet(store), said = [], gate = {open:false};
  const r = createRuler({store,bag,wallet,sfx:{play() {}},say:t => said.push(t),open:() => gate.open,rng:seeded(3)});
  return {store,bag,wallet,r,said,gate};
}
const dial = (r, digits) => { digits.split('').forEach((d,i) => { while (r.wheels[i] !== Number(d)) r.choose('wheel:'+i); }); r.choose('try'); };

test('the ruler waits for the open side channel, then the cabinet gives the 1A2B plan with no limit and the reward lands once', () => {
  const m = rulerRig(), {r} = m;
  assert.deepEqual(r.spots(),[]);
  assert.equal(r.use('ruler:npc'),false);
  m.gate.open = true;
  assert.equal(r.spots().length,1);
  r.use('ruler:npc'); r.choose('leave');
  assert.equal(r.phase,'none');
  r.use('ruler:npc'); r.choose('accept');
  assert.equal(r.phase,'asked');
  assert.equal(r.spots().length,2);
  r.use('ruler:cabinet');
  assert.match(r.view().text,/寶箱的撬鎖與開鎖工具都打不開/);
  r.choose('left'); r.choose('right');
  assert.deepEqual(r.seen,{back:true,left:true,right:true});
  r.choose('wheels');
  dial(r,'4327');
  assert.equal(r.view().choices.length,6);
  assert.match(r.view().text,/4327　1A2B/);
  dial(r,'4427');
  assert.match(r.view().text,/四個數字不能重複|4327/);
  for (let i = 0; i < 25; i++) { dial(r,i%2 ? '1234' : '2134'); }
  assert.equal(r.lock.game.canSkip(),false);
  assert.equal(r.phase,'asked');
  dial(r,'4271');
  assert.equal(r.phase,'plan');
  assert.match(r.view().text,/留給雨水走/);
  r.skip();
  assert.equal(readFlags(m.store).has(flags.sluiceRulerDone),false);
  r.use('ruler:npc'); r.choose('turn');
  assert.equal(r.phase,'done');
  assert.equal(m.wallet.col,rulerData.reward.col);
  assert.equal(m.bag.count('wood'),1);
  assert.equal(m.bag.count('lockpick'),1);
  assert.equal(readFlags(m.store).has(flags.sluiceRulerDone),true);
  r.use('ruler:npc');
  assert.equal(r.choose('turn'),false);
  assert.equal(m.wallet.col,rulerData.reward.col);
  const reload = createRuler({store:m.store,bag:m.bag,wallet:m.wallet,sfx:{play() {}},open:() => true});
  assert.equal(reload.phase,'done');
  reload.use('ruler:cabinet');
  assert.match(reload.view().text,/留給雨水走/);
});

function petRig(extra = {}) {
  const store = memory(), bag = createLocalBag({store}), wallet = emptyWallet(store), said = [], env = {hours:12,rain:false};
  const p = createPets({store,bag,wallet,sfx:{play() {}},say:t => said.push(t),hours:() => env.hours,rainy:() => env.rain});
  return {store,bag,wallet,p,said,env};
}
const at = ([x,y]) => ({x,z:-y});

test('the four lost pets: the night cat and the rain dog wait for their time, and each commission has 2 to 3 clues and its own file', () => {
  const m = petRig();
  assert.equal(petIds.length,4);
  for (const id of petIds) { assert.ok(petData[id].clues.length >= 2 && petData[id].clues.length <= 3); assert.match(petData[id].file,/^\.\/pet_\w+\.glb$/); assert.ok(petData[id].hides.length >= 2); }
  m.p.use('pet:ask:yemo'); assert.equal(m.p.view().choices.length,1); m.p.skip();
  m.p.use('pet:ask:xiaoyu'); assert.equal(m.p.view().choices.length,1); m.p.skip();
  m.env.hours = 21; m.env.rain = true;
  m.p.use('pet:ask:yemo'); assert.equal(m.p.view().choices[0].to,'accept'); m.p.skip();
  m.p.use('pet:ask:xiaoyu'); assert.equal(m.p.view().choices[0].to,'accept');
});

test('clues come in order; running at the pet frightens it once; the lure skips the approach; it follows home and hands itself in once', () => {
  const m = petRig(), d = petData.maisui;
  m.p.use('pet:ask:maisui'); m.p.choose('accept');
  assert.equal(m.p.state('maisui'),'active');
  assert.deepEqual(m.p.spots().filter(s => s.name.startsWith('pet:clue')).map(s => s.center),[d.clues[0].at]);
  assert.equal(m.p.use('pet:catch:maisui'),false);
  for (const c of d.clues) { assert.ok(m.p.use('pet:clue:maisui')); m.p.skip(); }
  assert.equal(m.p.visible().length,1);
  const first = m.p.visible()[0];
  m.p.update(.1,at([first.x-12,first.y]));
  for (let i = 0; i < 10; i++) m.p.update(.1,at([first.x-12+i*.8,first.y]));
  assert.equal(m.p.visible()[0].x === first.x && m.p.visible()[0].y === first.y,false);
  const second = m.p.visible()[0];
  for (let i = 0; i < 10; i++) m.p.update(.1,at([second.x-5+i*.4,second.y]));
  assert.deepEqual([m.p.visible()[0].x,m.p.visible()[0].y],[second.x,second.y]);
  assert.ok(m.p.use('pet:catch:maisui'));
  assert.equal(m.p.state('maisui'),'found');
  const col = m.wallet.col;
  let pos = {x:second.x,z:-second.y};
  for (let i = 0; i < 20000 && m.p.state('maisui') === 'found'; i++) {
    const to = d.at, dx = to[0]-pos.x, dy = to[1]-(-pos.z), len = Math.hypot(dx,dy) || 1, step = Math.min(len,.1);
    pos = {x:pos.x+dx/len*step,z:pos.z-dy/len*step};
    m.p.update(.02,pos);
  }
  assert.equal(m.p.state('maisui'),'done');
  assert.equal(m.wallet.col,col+d.reward);
  m.p.update(.02,pos);
  assert.equal(m.wallet.col,col+d.reward);
  assert.ok(m.p.use('pet:pet:maisui'));
  assert.equal(m.p.visible()[0].mode,'sit');
  m.p.use('pet:ask:maisui');
  assert.equal(m.p.view(),null);
});

test('a lure turns the approach into a catch from afar and is used up once; the save brings the clues back', () => {
  const m = petRig();
  m.p.use('pet:ask:tuanzi'); m.p.choose('accept');
  m.p.use('pet:clue:tuanzi'); m.p.skip();
  const again = createPets({store:m.store,bag:m.bag,wallet:m.wallet,sfx:{play() {}},hours:() => 12});
  assert.equal(again.clues('tuanzi'),1);
  again.use('pet:clue:tuanzi'); again.skip();
  assert.equal(again.use('pet:lure:tuanzi'),false);
  m.bag.add('lure-fish',1);
  assert.ok(again.spots().some(s => s.name === 'pet:lure:tuanzi'));
  assert.ok(again.use('pet:lure:tuanzi'));
  assert.equal(m.bag.count('lure-fish'),0);
  assert.equal(again.state('tuanzi'),'found');
});
