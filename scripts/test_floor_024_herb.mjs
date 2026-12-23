import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
// New wallets start with startCol (no save); these tests begin from an empty wallet.
const emptyWallet = store => { const w = createWallet(store); w.spend(startCol); return w; };
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { createItems } from '../docs/demos/floor-024/items.js';
import { createStatus, buffs } from '../docs/demos/floor-024/status.js';
import { createHerbs } from '../docs/demos/floor-024/herb.js';
import { createBoard } from '../docs/demos/floor-024/board.js';
import { cartBlockers, herbs, herbIds, consumables as potionData, potions, product, books, herbalist, buyPrice, cards } from '../docs/demos/floor-024/herb-data.js';
import { recipes } from '../docs/demos/floor-024/brew-data.js';
import { consumables } from '../docs/demos/floor-024/shop-data.js';
import { items as known } from '../docs/demos/floor-024/drops-data.js';
import { hasIcon, rarityOf } from '../docs/demos/floor-024/icon-data.js';
import { templates } from '../docs/demos/floor-024/board-data.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const at = (h = 12, d = 19) => new Date(2026,11,d,h,0,0);

function make(extra = {}) {
  const store = extra.store ?? memory(), bag = createLocalBag({store}), wallet = emptyWallet(store), vitals = createVitals({max:1000}), said = [], picked = [];
  const clock = {date:extra.now ?? at(12),hours:extra.hours ?? 12,hp:1000,winter:Boolean(extra.winter),low:true,busy:false};
  const herb = createHerbs({store,bag,wallet,sfx:{play() {}},hours:() => clock.hours,winter:() => clock.winter,low:() => clock.low,busy:() => clock.busy,hurt:() => clock.hp,
    say:t => said.push(t),picked:(item,info) => picked.push([item,info]),now:() => clock.date,inject:{bar:extra.bar}});
  return {store,bag,wallet,vitals,herb,clock,said,picked};
}
const near = (herb, id) => herb.nodes().find(n => n.id === id);
const spot = id => herbs[id.split(':')[0]].spots[Number(id.split(':')[1])];
const player = id => ({x:spot(id)[0],z:-spot(id)[1]});
const wait = (m, ms) => { m.clock.date = new Date(m.clock.date.getTime()+ms); };
const pick = (m, id = 'herb-white-seam:0') => {
  assert.ok(m.herb.use('gather:'+id));
  m.herb.update(.1,player(id));
  wait(m,2100);
  m.herb.update(.1,player(id));
};

test('the herb data follows herbs.md: seven plants, respawn minutes, hours, and an icon and rarity for every piece', () => {
  assert.deepEqual(herbIds.map(id => herbs[id].respawn),[30,40,60,80,90,120,90]);
  assert.deepEqual(herbs['herb-moon-eye'].hours,[17,5]);
  assert.equal(herbs['herb-moon-eye'].rarity,'rare');
  for (const id of herbIds) { assert.ok(herbs[id].spots.length >= 1); assert.equal(known[id][1],'material'); assert.ok(hasIcon(id),id); assert.equal(rarityOf(id),herbs[id].rarity); }
  for (const id of Object.keys(books)) { assert.equal(known[id][1],'key'); assert.ok(hasIcon(id)); }
  for (const id of Object.keys(potionData)) { assert.equal(known[id][1],'consumable'); assert.ok(consumables[id],id); assert.ok(hasIcon(id)); }
  for (const [id,r] of Object.entries(recipes)) { assert.ok(known[product[id]],id); for (const h of Object.keys(r.herbs)) assert.ok(herbs[h],h); }
  assert.deepEqual(Object.keys(potions).filter(id => !known[id]),[]);
});

test('a pick takes two seconds, gives one plant, and the spot grows back after its respawn time', () => {
  const m = make(), id = 'herb-white-seam:0';
  assert.equal(near(m.herb,id).state,'ready');
  assert.ok(m.herb.use('gather:'+id));
  assert.ok(m.herb.gathering.share < .1);
  m.herb.update(.1,player(id));
  wait(m,1000);
  m.herb.update(.1,player(id));
  assert.equal(m.bag.count('herb-white-seam'),0);
  wait(m,1100);
  m.herb.update(.1,player(id));
  assert.equal(m.bag.count('herb-white-seam'),1);
  assert.equal(near(m.herb,id).state,'respawning');
  assert.deepEqual(m.picked.at(0),['herb-white-seam',{night:false,low:true}]);
  assert.ok(!m.herb.spots().some(s => s.name === 'gather:'+id));
  wait(m,29*60e3);
  assert.equal(near(m.herb,id).state,'respawning');
  wait(m,61e3);
  assert.equal(near(m.herb,id).state,'ready');
});

test('a blow, walking off or a dialogue cancels the pick: nothing is given and the spot is not spent', () => {
  const m = make(), id = 'herb-white-seam:0';
  for (const [name,hit] of [['blow',() => { m.clock.hp -= 50; m.herb.update(.1,player(id)); }],['away',() => m.herb.update(.1,{x:spot(id)[0]+5,z:-spot(id)[1]})],['paused',() => m.herb.update(.1,player(id),true)]]) {
    m.clock.hp = 1000;
    m.herb.use('gather:'+id);
    m.herb.update(.1,player(id));
    hit();
    assert.equal(m.herb.walking,null,name);
    wait(m,3000);
    m.herb.update(.1,player(id));
    assert.equal(m.bag.count('herb-white-seam'),0,name);
    assert.equal(near(m.herb,id).state,'ready',name);
  }
});

test('the moon-eye opens only from 17 to 05, a blue cup waits for low water, and a full bag refuses before the pick starts', () => {
  const m = make(), moon = 'herb-moon-eye:0';
  assert.equal(near(m.herb,moon).state,'closed');
  assert.ok(m.herb.use('gather:'+moon));
  assert.equal(m.herb.walking,null);
  m.clock.hours = 19;
  pick(m,moon);
  assert.equal(m.bag.count('herb-moon-eye'),1);
  assert.deepEqual(m.picked.at(-1),['herb-moon-eye',{night:true,low:true}]);
  const cup = 'herb-blue-cup:0';
  m.clock.low = false;
  assert.equal(near(m.herb,cup).state,'closed');
  assert.match(m.herb.spots().find(s => s.name === 'gather:'+cup).label,/水退/);
  m.clock.low = true;
  assert.equal(near(m.herb,cup).state,'ready');
  m.bag.add('herb-white-seam',99);
  m.herb.use('gather:herb-white-seam:1');
  assert.equal(m.herb.walking,null);
  assert.match(m.said.at(-1),/放不下/);
});

test('the respawn time is kept in the save, and a clock set back does not shorten it', () => {
  const m = make();
  pick(m);
  m.herb.flush();
  const again = make({store:m.store,now:new Date(m.clock.date.getTime()-3600e3)});
  assert.equal(near(again.herb,'herb-white-seam:0').state,'respawning');
  const later = make({store:m.store,now:new Date(m.clock.date.getTime()+31*60e3)});
  assert.equal(near(later.herb,'herb-white-seam:0').state,'ready');
  const broken = memory();
  broken.setItem('floor-024:herbs','{bad');
  assert.match(make({store:broken}).herb.warning,/無法讀取/);
});

test('葛芸 sells and buys by the hour: morning price, noon at 45%, a 200 Col budget, and nothing at night', () => {
  assert.equal(buyPrice('herb-white-seam',8),5);
  assert.equal(buyPrice('herb-white-seam',12),4);
  assert.equal(buyPrice('herb-moon-eye',12),28);
  assert.equal(buyPrice('herb-white-seam',18),0);
  const m = make({hours:8});
  m.bag.add('herb-moon-eye',9);
  m.wallet.add(500);
  m.herb.use('herb:shop');
  m.herb.choose('sell');
  m.herb.choose('sell:herb-moon-eye');
  assert.equal(m.bag.count('herb-moon-eye'),3);
  assert.equal(m.wallet.col,500+6*32);
  m.herb.choose('sell:herb-moon-eye');
  assert.equal(m.bag.count('herb-moon-eye'),3);
  m.herb.choose('menu');
  m.herb.choose('buy');
  m.herb.choose('buy:herb-white-seam');
  m.herb.choose('buy:herb-white-seam');
  assert.equal(m.bag.count('herb-white-seam'),2);
  for (let i = 0; i < 6; i++) m.herb.choose('buy:herb-white-seam');
  assert.equal(m.bag.count('herb-white-seam'),6);
  m.clock.hours = 23;
  assert.equal(m.herb.spots().some(s => s.name === 'herb:shop'),false);
  m.clock.hours = 19;
  m.herb.choose('menu');
  assert.equal(m.herb.choose('sell'),false);
});

test('a recipe book is bought once, cannot be sold, and takes 10 Col off the commission', () => {
  const m = make({hours:12});
  m.wallet.add(2000);
  m.herb.use('herb:shop');
  m.herb.choose('books');
  m.herb.choose('book:recipe-potion');
  assert.ok(m.bag.hasKeyItem('recipe-potion'));
  assert.equal(m.wallet.col,2000-books['recipe-potion'].price);
  m.herb.choose('book:recipe-potion');
  assert.equal(m.wallet.col,2000-books['recipe-potion'].price);
  m.bag.add('herb-white-seam',2);
  m.bag.add('herb-ladle-lily',1);
  m.herb.choose('menu');
  m.herb.choose('brew');
  assert.match(m.herb.view().choices.find(c => c.to === 'brew:potion').label,/50 Col/);
});

test('a brew stopped in the zone makes a better bottle, the bar ends on a choice, and two a day are the most', () => {
  let t = 1e6;
  const m = make({hours:12,bar:{target:.5,now:() => t}});
  m.wallet.add(1000);
  m.bag.add('herb-white-seam',6);
  m.bag.add('herb-ladle-lily',3);
  m.herb.use('herb:shop');
  m.herb.choose('brew');
  m.herb.choose('brew:potion');
  assert.equal(m.herb.view().choices[0].to,'stop');
  const meter = m.herb.view().meter;
  assert.ok(meter.zone > 0 && meter.target === .5 && meter.pointer >= 0 && meter.pointer <= 1);
  assert.equal(m.herb.view().choices[0].big,true);
  t += 312.5;
  assert.ok(m.herb.advance());
  assert.equal(m.bag.count('potion'),1);
  assert.equal(m.herb.power('potion'),1.2);
  assert.equal(m.bag.count('herb-white-seam'),4);
  assert.equal(m.wallet.col,940);
  assert.match(m.herb.view().text,/極佳/);
  m.herb.choose('brew');
  t = 2e6;
  m.herb.choose('brew:potion');
  t += 900;
  m.herb.choose('stop');
  assert.equal(m.bag.count('potion'),2);
  assert.equal(m.herb.power('potion'),1.2);
  m.herb.spent('potion');
  m.bag.remove('potion');
  assert.equal(m.herb.power('potion'),1);
  m.herb.choose('brew');
  m.herb.choose('brew:potion');
  assert.match(m.herb.view().text,/今天還能調 0 瓶/);
  assert.equal(m.bag.count('potion'),1);
  assert.equal(m.bag.count('herb-white-seam'),2);
});

test('drinking: a cure needs the ailment, a buff does not stack and its draught is kept when a stronger one runs, each with its own cooldown', () => {
  const store = memory(), bag = createLocalBag({store}), vitals = createVitals({max:1000}), played = [];
  let winter = false, night = false, brewed = 1;
  const status = createStatus({vitals,roll:() => 0,immune:() => items.calm > 0});
  const items = createItems({bag,vitals,sfx:{play:n => played.push(n)},cure:ids => status.clear(ids),ailing:ids => status.ailing(ids),buff:(id,pct,s) => status.boost(id,pct,s),power:() => brewed,spent() {},winter:() => winter,night:() => night});
  for (const id of ['potion-antidote','potion-clot','potion-alert','potion-attack','potion-pace','potion-warm','potion-night','potion-guard']) bag.add(id,2);
  assert.equal(items.use('potion-antidote').ok,false);
  assert.equal(bag.count('potion-antidote'),2);
  status.apply('poison');
  assert.ok(items.use('potion-antidote').ok);
  assert.equal(status.has('poison'),false);
  assert.equal(bag.count('potion-antidote'),1);
  assert.equal(items.use('potion-antidote').ok,false);
  status.apply('bleed');
  assert.equal(items.use('potion-clot').ok,false);
  items.update(16);
  assert.ok(items.use('potion-clot').ok);
  status.apply('stun');
  items.update(16);
  assert.ok(items.use('potion-alert').ok);
  assert.ok(items.calm > 7);
  assert.equal(status.apply('stun'),false);
  assert.ok(items.use('potion-attack').ok);
  assert.equal(status.power('attack'),.05);
  items.update(31);
  brewed = 1.2;
  assert.ok(items.use('potion-attack').ok);
  assert.equal(status.power('attack'),.05*1.2);
  items.update(31);
  brewed = .7;
  assert.equal(items.use('potion-attack').ok,false);
  assert.equal(bag.count('potion-attack'),0);
  brewed = 1;
  assert.equal(items.use('potion-warm').ok,false);
  assert.equal(bag.count('potion-warm'),2);
  winter = true;
  assert.ok(items.use('potion-warm').ok);
  assert.ok(status.held('warm'));
  items.update(31);
  assert.equal(items.use('potion-night').ok,false);
  night = true;
  assert.ok(items.use('potion-night').ok);
  items.update(31);
  assert.ok(items.use('potion-pace').ok);
  assert.ok(Math.abs(status.pace-1.08) < 1e-9);
  status.apply('slow');
  assert.ok(Math.abs(status.pace-.6*1.08) < 1e-9);
  status.step(95);
  assert.equal(status.held('pace'),false);
  assert.equal(status.view().length,status.view().filter(e => e.good).length);
  for (const id of Object.keys(buffs)) assert.ok(buffs[id].name && buffs[id].glyph);
});

test('a herb commission counts only plants picked after it was taken, at the hour it asks, and the bought ones do not', async () => {
  const store = memory(), bag = createLocalBag({store}), got = [];
  let date = at(12);
  const board = createBoard({store,bag,grant:r => got.push(r),now:() => date,sfx:{play() {}}});
  for (const id of Object.keys(cards)) assert.equal(templates['gather-'+id.slice(5)].type,'gather');
  assert.equal(templates['gather-white-seam'].reward.col,140);
  const card = {template:'gather-white-seam',params:{item:'herb-white-seam',count:1},state:'taken',progress:{}};
  board.cards.splice(0,board.cards.length,card);
  bag.add('herb-white-seam',3);
  assert.equal(board.describe(card).ready,false);
  board.picked('herb-ladle-lily',{});
  assert.equal(board.describe(card).ready,false);
  board.picked('herb-white-seam',{});
  assert.equal(board.describe(card).ready,true);
  assert.match(board.describe(card).goal,/白縫葉/);
  const night = {template:'gather-moon-eye',params:{item:'herb-moon-eye',count:1},state:'taken',progress:{}};
  board.cards.splice(0,board.cards.length,night);
  bag.add('herb-moon-eye',1);
  board.picked('herb-moon-eye',{night:false});
  assert.equal(board.describe(night).ready,false);
  board.picked('herb-moon-eye',{night:true});
  assert.equal(board.describe(night).ready,true);
  assert.equal(board.deliver('deliver:0'),false,'handed in at the board');
  board.open(); board.choose('card:'+board.cards.indexOf(night)); board.choose('deliver');
  await board.settled;
  assert.equal(bag.count('herb-moon-eye'),0);
  assert.equal(got.at(-1).col,280);
});

test('the cart of the herbalist blocks the walker but leaves the place where she is spoken to free', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/city.json',import.meta.url))));
  const solid = createCity({...city,yard:cartBlockers()}), [cx,cy] = herbalist.cart.at;
  assert.equal(city.blocked(cx,cy),false);
  assert.equal(solid.blocked(cx,cy),true);
  assert.equal(solid.blocked(cx-herbalist.cart.size[0]/2+.2,cy),true);
  assert.equal(solid.blocked(...herbalist.center),false);
});
