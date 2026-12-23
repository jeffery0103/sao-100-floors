import assert from 'node:assert/strict';
import test from 'node:test';
import { createWallet } from '../docs/demos/floor-024/wallet.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { createShop } from '../docs/demos/floor-024/shop.js';
import { createStallDesk, lease } from '../docs/demos/floor-024/stall-desk.js';
import { base } from '../docs/demos/floor-024/shop-data.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
function make(store = memory()) {
  const bag = createLocalBag({store}), wallet = createWallet(store), vitals = createVitals({max:1000});
  const desk = createStallDesk({store,bag,wallet});
  const shop = createShop({desk,store,bag,wallet,vitals,hours:() => 12,rest() {}});
  return {store,bag,wallet,desk,shop};
}
const go = (shop, ...path) => path.forEach(to => assert.ok(shop.choose(to),to));

test('rent, consign, time passes, collect once; leftovers wait in the box', () => {
  const {store,bag,wallet,desk,shop} = make();
  assert.ok(bag.add('wood',20));
  const start = wallet.col;
  shop.open('grocer');
  assert.ok(shop.view().choices.some(c => c.to === 'stall'));
  go(shop,'stall','stall-rent');
  assert.equal(wallet.col,start-lease.rent);
  go(shop,'stall-consign','stall-put:wood');
  assert.equal(bag.count('wood'),0);
  for (let i = 0; i < 60*60; i++) desk.update(1); // one play hour
  const sold = desk.stall.view().sales.length;
  assert.ok(sold > 0);
  go(shop,'stall-collect');
  assert.equal(wallet.col,start-lease.rent+sold*base.wood);
  assert.ok(/貨款/.test(shop.view().text));
  assert.equal(shop.choose('stall-collect'),true); // nothing due: says so, pays nothing
  assert.equal(wallet.col,start-lease.rent+sold*base.wood);
  // A reload does not pay again; the lease runs out and the rest goes to the box.
  const again = make(store);
  for (let i = 0; i < lease.hours*3600; i++) again.desk.update(1);
  const v = again.desk.stall.view();
  assert.equal(v.lease,null);
  const paid = v.sales.filter(s => s.paid).length;
  assert.equal(paid,sold);
  const rest = v.box.find(b => b.item === 'wood')?.qty ?? 0;
  assert.equal(rest+v.sales.length,20);
  again.shop.open('grocer');
  go(again.shop,'stall');
  assert.ok(/保管箱/.test(again.shop.view().text));
  if (rest) { go(again.shop,'stall-claim:wood'); assert.equal(again.bag.count('wood'),rest); }
});

test('no money, no stall; the merchant has no stall', () => {
  const {wallet,shop} = make();
  wallet.spend(wallet.col);
  shop.open('grocer');
  go(shop,'stall','stall-rent');
  assert.match(shop.view().note,/Col 不夠/);
  shop.close();
  shop.open('merchant');
  assert.ok(!shop.view().choices.some(c => c.to === 'stall'));
});
