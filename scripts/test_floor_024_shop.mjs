import assert from 'node:assert/strict';
import test from 'node:test';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
// New wallets start with startCol (no save); these tests begin from an empty wallet.
const emptyWallet = store => { const w = createWallet(store); w.spend(startCol); return w; };
import { createShop, dayKey } from '../docs/demos/floor-024/shop.js';
import { createItems, quick } from '../docs/demos/floor-024/items.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { consumables, stores, inn, budget, sells, base } from '../docs/demos/floor-024/shop-data.js';
import { templates } from '../docs/demos/floor-024/board-data.js';
import { items as known } from '../docs/demos/floor-024/drops-data.js';
import { talkStory } from '../docs/demos/floor-024/story-talk.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const at = (y,m,d,h = 12) => new Date(y,m-1,d,h,0,0);
function make(extra = {}) {
  const store = extra.store ?? memory(), bag = createLocalBag({store}), wallet = emptyWallet(store), vitals = createVitals({max:1000}), played = [], said = [];
  let clock = extra.now ?? at(2026,12,19), hours = extra.hours ?? 12, warp = '';
  const items = createItems({bag,vitals,sfx:{play:n => played.push(n)},say:t => said.push(t),warp:() => warp});
  const shop = createShop({store,bag,wallet,items,vitals,sfx:{play:n => played.push(n)},now:() => clock,hours:() => hours,rest() { vitals.restore(); items.clear(); }});
  return {store,bag,wallet,vitals,items,shop,played,said,set:d => { clock = d; },time:h => { hours = h; },refuse:why => { warp = why; }};
}
const labels = shop => shop.view().choices.map(c => c.label);
const go = (shop, ...path) => path.forEach(to => assert.ok(shop.choose(to),to));

test('the shop data follows shop.md: prices, stock, the 50% rule and the 600 Col budget a shop', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(consumables).filter(([id]) => !id.startsWith('winter-') && !/^(lure-|lockpick|unlocker)/.test(id) && !/^potion-(?!rich)/.test(id)).map(([id,c]) => [id,c.price])),{potion:90,'potion-rich':160,bun:40,bait:15,'crystal-heal':850,'crystal-calm':320,'crystal-warp':600});
  assert.deepEqual(Object.fromEntries(Object.entries(stores.merchant.stock).filter(([id]) => !id.startsWith('lure-'))),{potion:4,'potion-rich':3,'crystal-heal':1,'crystal-calm':2,'crystal-warp':1});
  assert.deepEqual(stores.grocer.stock,{potion:6,'potion-rich':2,bun:8,bait:12,lockpick:6,unlocker:3});
  assert.deepEqual(stores.merchant.hours,[6,22]);
  assert.equal(stores.grocer.hours,null);
  assert.equal(budget,600);
  assert.equal(sells.wood,18);
  assert.equal(sells.shell,4);
  assert.equal(sells.plate,60);
  for (const id of Object.keys(sells)) assert.equal(sells[id],Math.floor(base[id]/2));
  for (const id of Object.keys(sells)) assert.ok(known[id] && known[id][1] === 'material',id);
  assert.equal(inn.price,350);
});

test('every consumable is a bag item of its own section', () => {
  for (const id of Object.keys(consumables)) assert.equal(known[id]?.[1],'consumable',id);
});

test('quest rewards give Col as the board templates list, each with a material', () => {
  const col = {'patrol-wick':220,'talk-salt':150,'search-notch':140,'collect-seal':240,'defeat-hook':340,'patrol-harbor':180,'patrol-wheel':200,'patrol-rope':220,'patrol-powder':200,'talk-market':100,'talk-harbor':140,'talk-bridge':190,'talk-bowl':150,'search-needle':120,'search-leaf':230,'search-post':130,'search-chips':160,'collect-shell':180,'collect-saw':260,'collect-scale':300,'collect-fur':240,'defeat-crab':320,'defeat-perch':360,'defeat-wolf':330,'defeat-slime':330,'pick-scent':130,'pick-lid':170,'pick-plank':210,'pick-scale':260,'pick-hook':330,'welcome-24':100};
  for (const [id,t] of Object.entries(templates)) { if (t.type !== 'gather' && !['fish','alchemy'].includes(t.type)) assert.equal(t.reward.col,col[id],id); assert.ok(known[t.reward.item] || t.starter,id); assert.ok(t.reward.n >= 1); }
});

test('the wallet is kept, never negative, and refuses what it cannot pay', () => {
  const store = memory(), w = createWallet(store);
  assert.equal(w.col,startCol);
  assert.equal(startCol,500);
  assert.equal(w.spend(startCol),true);
  assert.equal(w.col,0);
  assert.equal(w.spend(1),false);
  assert.ok(w.add(500));
  assert.equal(w.add(0),false);
  assert.equal(w.spend(200),true);
  assert.equal(w.spend(301),false);
  assert.equal(createWallet(store).col,300);
  store.setItem('floor-024:wallet','broken');
  assert.equal(createWallet(store).col,0);
  assert.match(createWallet(store).warning,/Col/);
});

test('buying takes Col and stock, a poor or full-handed player pays nothing', () => {
  const m = make();
  m.shop.open('merchant');
  go(m.shop,'buy');
  assert.ok(m.shop.choose('buy:potion'));
  assert.match(m.shop.view().note,/Col 不夠/);
  assert.equal(m.bag.count('potion'),0);
  m.wallet.add(1000);
  go(m.shop,'buy:potion','buy:potion');
  assert.equal(m.bag.count('potion'),2);
  assert.equal(m.wallet.col,820);
  assert.equal(m.shop.stockOf('merchant').potion,2);
  assert.ok(m.played.includes('col-credit'));
  go(m.shop,'buy:crystal-heal');
  assert.equal(m.wallet.col,820);
  assert.match(m.shop.view().note,/Col 不夠/);
  m.wallet.add(100);
  go(m.shop,'buy:crystal-heal');
  assert.equal(m.bag.count('crystal-heal'),1);
  go(m.shop,'buy:crystal-heal');
  assert.match(m.shop.view().note,/賣完/);
  assert.equal(m.wallet.col,70);
});

test('a full bag keeps the Col', () => {
  const m = make();
  m.wallet.add(5000);
  for (let i = 0; i < 99; i++) m.bag.add('potion');
  m.shop.open('grocer');
  go(m.shop,'buy','buy:potion');
  assert.equal(m.wallet.col,5000);
  assert.match(m.shop.view().note,/背包已滿/);
  assert.equal(m.shop.stockOf('grocer').potion,6);
});

test('the merchant keeps hours; the grocer is open all day', () => {
  const m = make({hours:23});
  m.shop.open('merchant');
  assert.match(m.shop.view().text,/休息中/);
  assert.equal(m.shop.choose('buy'),false);
  assert.deepEqual(labels(m.shop),['離開']);
  m.shop.open('grocer');
  assert.ok(labels(m.shop).includes('買東西'));
  m.time(5.9);
  m.shop.open('merchant');
  assert.match(m.shop.view().text,/休息中/);
  m.time(6);
  m.shop.open('merchant');
  assert.ok(labels(m.shop).includes('買東西'));
  m.time(22);
  m.shop.open('merchant');
  assert.match(m.shop.view().text,/休息中/);
});

test('stock refills at midnight to full, not beyond; a clock set back or a reload resets nothing', () => {
  const m = make();
  m.wallet.add(2000);
  m.shop.open('merchant');
  go(m.shop,'buy','buy:potion','buy:potion','buy:potion');
  assert.equal(m.shop.stockOf('merchant').potion,1);
  m.shop.close();
  const again = make({store:m.store});
  assert.equal(again.shop.stockOf('merchant').potion,1);
  again.set(at(2026,12,5));
  again.shop.open('grocer');
  assert.equal(again.shop.stockOf('merchant').potion,1);
  again.set(at(2026,12,19,23));
  again.shop.open('grocer');
  assert.equal(again.shop.stockOf('merchant').potion,1);
  again.set(at(2026,12,20,0));
  again.shop.open('grocer');
  assert.equal(again.shop.stockOf('merchant').potion,4);
  assert.deepEqual(again.shop.stockOf('grocer'),stores.grocer.stock);
  again.set(at(2027,3,1));
  again.shop.open('grocer');
  assert.equal(again.shop.stockOf('merchant').potion,4);
  assert.equal(dayKey(at(2026,12,19,3)),'2026-12-19');
});

test('the shops share one stock per player but each its own shelf', () => {
  const m = make();
  m.wallet.add(2000);
  m.shop.open('grocer');
  go(m.shop,'buy','buy:potion');
  assert.equal(m.shop.stockOf('grocer').potion,5);
  assert.equal(m.shop.stockOf('merchant').potion,4);
});

test('selling pays half, rounded down, and takes the budget of the day', () => {
  const m = make();
  m.bag.add('wood',5);
  m.shop.open('grocer');
  go(m.shop,'sell');
  assert.ok(labels(m.shop).some(l => l.startsWith('針葉硬木 ×5')));
  go(m.shop,'ask:wood');
  assert.match(m.shop.view().text,/共得 90 Col/);
  go(m.shop,'sell:wood');
  assert.equal(m.wallet.col,90);
  assert.equal(m.bag.count('wood'),0);
  assert.deepEqual(m.shop.left,{merchant:600,grocer:510});
  assert.deepEqual(m.shop.spent,{merchant:0,grocer:90});
});

test('a batch over the budget shows what can be sold and takes only that; one piece too dear waits for tomorrow', () => {
  const m = make();
  m.bag.add('fang',7);
  m.shop.open('merchant');
  go(m.shop,'sell','ask:fang');
  const text = m.shop.view().text;
  assert.match(text,/額度只夠賣 6 件/);
  assert.match(text,/共得 540 Col/);
  go(m.shop,'sell:fang');
  assert.equal(m.bag.count('fang'),1);
  assert.equal(m.wallet.col,540);
  assert.equal(m.shop.left.merchant,60);
  assert.ok(m.shop.choose('ask:fang'));
  assert.match(m.shop.view().note,/額度不夠/);
  assert.equal(m.bag.count('fang'),1);
  m.set(at(2026,12,20,1));
  m.shop.open('grocer');
  assert.equal(m.shop.left.grocer,600);
  go(m.shop,'sell','ask:fang','sell:fang');
  assert.equal(m.bag.count('fang'),0);
});

test('each shop has its own budget, and it survives a reload; consumables are not bought back', () => {
  const m = make();
  m.bag.add('iron',4);
  m.bag.add('potion',1);
  m.shop.open('merchant');
  go(m.shop,'sell','ask:iron','sell:iron');
  assert.deepEqual(m.shop.left,{merchant:488,grocer:600});
  assert.ok(!labels(m.shop).some(l => l.includes('回復藥水')));
  assert.equal(m.shop.choose('ask:potion'),false);
  const again = make({store:m.store});
  again.shop.open('grocer');
  assert.deepEqual(again.shop.left,{merchant:488,grocer:600});
});

test('a broken shop record is kept as it is and the shop plays on', () => {
  const store = memory();
  store.setItem('floor-024:shop','garbage');
  const m = make({store});
  assert.match(m.shop.warning,/商店紀錄/);
  m.shop.open('grocer');
  assert.ok(labels(m.shop).includes('買東西'));
  assert.equal(store.getItem('floor-024:shop'),'garbage');
});

test('the inn restores health for its price, and charges nothing when health is full or Col is short', () => {
  const m = make();
  m.shop.open('inn');
  go(m.shop,'rest');
  assert.match(m.shop.view().note,/已滿/);
  m.vitals.hurt(700);
  go(m.shop,'rest');
  assert.match(m.shop.view().note,/Col 不夠/);
  assert.equal(m.vitals.now,300);
  m.wallet.add(600);
  go(m.shop,'rest');
  assert.equal(m.vitals.now,m.vitals.max);
  assert.equal(m.wallet.col,250);
});

test('a potion heals 100 a second for 12 seconds, then the cooldown of 30 seconds is shared by both potions', () => {
  const m = make();
  m.bag.add('potion',2);
  m.bag.add('potion-rich',1);
  m.vitals.hurt(900);
  assert.equal(m.items.use('potion').ok,true);
  assert.equal(m.bag.count('potion'),1);
  m.items.update(5);
  assert.equal(m.vitals.now,100+500);
  m.items.update(10);
  assert.equal(m.vitals.now,1000);
  m.vitals.hurt(500);
  assert.equal(m.items.use('potion-rich').ok,false);
  assert.match(m.said.at(-1),/冷卻/);
  assert.equal(m.bag.count('potion-rich'),1);
  m.items.update(16);
  assert.equal(m.items.use('potion-rich').ok,true);
  m.items.update(20);
  assert.equal(m.vitals.now,1000);
});

test('the strong potion heals 150 for 16 seconds, and a potion alone names whichever is left', () => {
  const m = make();
  m.bag.add('potion-rich');
  m.vitals.hurt(900);
  assert.equal(m.items.use('potion').ok,true);
  assert.equal(m.bag.count('potion-rich'),0);
  m.items.update(2);
  assert.equal(m.vitals.now,100+300);
});

test('a potion is not wasted at full health, nor used by a fallen player', () => {
  const m = make();
  m.bag.add('potion');
  assert.equal(m.items.use('potion').ok,false);
  assert.equal(m.bag.count('potion'),1);
  m.vitals.hurt(2000);
  assert.equal(m.items.use('potion').ok,false);
  m.items.update(30);
  assert.equal(m.vitals.now,0);
});

test('a heal crystal gives back 40% of the most at once and cools down for 90 seconds', () => {
  const m = make();
  m.bag.add('crystal-heal',2);
  m.vitals.hurt(900);
  assert.equal(m.items.use('crystal-heal').ok,true);
  assert.equal(m.vitals.now,100+400);
  assert.equal(m.items.use('crystal-heal').ok,false);
  m.items.update(89);
  assert.equal(m.items.use('crystal-heal').ok,false);
  m.items.update(1);
  assert.equal(m.items.use('crystal-heal').ok,true);
  assert.equal(m.vitals.now,900);
  assert.equal(m.bag.count('crystal-heal'),0);
});

test('the paralysis crystal covers 60 seconds; the meal and the bait behave', () => {
  const m = make();
  m.bag.add('crystal-calm');
  m.bag.add('bun');
  m.bag.add('bait');
  assert.equal(m.items.use('crystal-calm').ok,true);
  assert.equal(m.items.calm,60);
  m.items.update(61);
  assert.equal(m.items.calm,0);
  assert.equal(m.items.use('bun').ok,true);
  assert.equal(m.items.use('bait').ok,false);
  assert.equal(m.bag.count('bait'),1);
});

test('a transfer crystal is spent only when the trip starts', () => {
  const m = make();
  m.bag.add('crystal-warp');
  m.refuse('倒下時不能傳送');
  assert.equal(m.items.use('crystal-warp').ok,false);
  assert.equal(m.bag.count('crystal-warp'),1);
  assert.equal(m.items.left('crystal-warp'),0);
  m.refuse('');
  assert.equal(m.items.use('crystal-warp').ok,true);
  assert.equal(m.bag.count('crystal-warp'),0);
});

test('the quick bar lists the pieces in hand in order, with their cooldowns', () => {
  const m = make();
  assert.deepEqual(m.items.bar(),[]);
  m.bag.add('crystal-heal');
  m.bag.add('potion',3);
  m.vitals.hurt(500);
  m.items.use('potion');
  assert.deepEqual(m.items.bar().map(b => b.id),['potion','crystal-heal']);
  assert.equal(m.items.bar()[0].count,2);
  assert.equal(m.items.bar()[0].left,30);
  assert.deepEqual(quick,['potion','crystal-heal','potion-rich']);
});

// The story's dialogue owner: a shop screen pauses the world, takes the keys and closes with Esc like the board.
test('a shop screen is the dialogue owner: it pauses, answers choose/skip, and closes on back', () => {
  const m = make(), player = {x:-84.9,y:0,z:-36.6};
  const quest = {target:() => null,inspect:() => 'quest',close:() => 'closed',update:() => null,paused:() => false,view:() => ({prompt:null}),resetDamaged() {}};
  const talk = talkStory({store:m.store,player,shop:m.shop,idle:() => true,stone:() => false,ride() {}},quest);
  assert.equal(talk.view().prompt.label,'和旅行商人交易');
  assert.equal(talk.target(),'story-shop:merchant');
  talk.inspect();
  assert.equal(talk.paused(),true);
  assert.equal(talk.view().dialog.title,'旅行商人');
  talk.choose('buy');
  assert.match(talk.view().dialog.title,/買東西/);
  talk.close();
  assert.equal(talk.paused(),false);
  assert.equal(talk.view().dialog,undefined);
});

test('every spot of the shops is a place the story target mechanism can find, inside the map and apart from the board', () => {
  const m = make(), names = m.shop.spots().map(s => s.name);
  assert.deepEqual(names,['shop:merchant','shop:grocer','shop:inn']);
  for (const s of m.shop.spots()) { assert.ok(s.reach >= 1.4 && s.reach <= 3.2); assert.ok(s.label); assert.equal(s.center.length,2); }
});
test('the shop lists show the picture of each piece', () => {
  const m = make();
  m.bag.add('wood',1);
  m.shop.open('merchant');
  go(m.shop,'buy');
  const buys = m.shop.view().choices.filter(c => c.to.startsWith('buy:'));
  assert.ok(buys.length > 0 && buys.every(c => c.icon === c.to.slice(4)));
  go(m.shop,'menu','sell');
  const asks = m.shop.view().choices.filter(c => c.to.startsWith('ask:'));
  assert.ok(asks.length > 0 && asks.every(c => c.icon === c.to.slice(4)));
});
