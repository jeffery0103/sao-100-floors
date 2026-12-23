import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoard, dayKey, draw } from '../docs/demos/floor-024/board.js';
import { templates, types, perDay, spots, givers } from '../docs/demos/floor-024/board-data.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const at = (y,m,d,h = 12) => new Date(y,m-1,d,h,0,0);
const ends = {'panareze--dawn-harbor':[[0,0],[-425,2]],'panareze--reed-shore':[[0,10],[0,1450]],'sunken-town--reed-shore':[[1000,1850],[0,1450]],'panareze--duel-island':[[0,20],[395,700]]};
function make(extra = {}) {
  const store = extra.store ?? memory(), bag = extra.bag ?? createLocalBag({store}), granted = [], played = [];
  let clock = extra.now ?? at(2026,12,19);
  // The minigame kinds are covered by test_floor_024_minigames.mjs; here the board runs without them.
  const board = createBoard({games:extra.games ?? false,store,bag,now:() => clock,ends:id => ends[id],places:id => id !== 'pontoon-market',grant:r => granted.push(r),sfx:{play:n => played.push(n)}});
  return {board,store,bag,granted,played,set:d => { clock = d; }};
}
const open = (b, i) => { b.open(); b.choose('card:'+i); };
const hand = async (b, i) => { b.skip(); open(b,i); b.choose('deliver'); await b.settled; if (b.view()) b.advance(); b.skip(); };

test('the day turns at 04:00, not at midnight', () => {
  assert.equal(dayKey(at(2026,12,19,3)),'2026-12-18');
  assert.equal(dayKey(at(2026,12,19,4)),'2026-12-19');
  assert.equal(dayKey(at(2026,12,19,23)),'2026-12-19');
});

test('three cards a day, one per type, the same draw for the same day', () => {
  const a = draw('2026-12-19'), b = draw('2026-12-19');
  assert.equal(a.length,perDay);
  assert.deepEqual(a,b);
  assert.equal(new Set(a.map(c => templates[c.template].type)).size,perDay);
  const days = new Set();
  for (let d = 1; d <= 28; d++) days.add(JSON.stringify(draw('2026-12-'+String(d).padStart(2,'0')).map(c => [c.template,c.params])));
  assert.ok(days.size > 10,'days differ');
  for (const card of draw('2027-01-05')) {
    const t = templates[card.template];
    if (t.options) { assert.ok(t.options[card.params.option]); continue; }
    for (const [name,list] of Object.entries(t.params)) {
      if (name === 'count') assert.ok(card.params.count >= list[0] && card.params.count <= list[1]);
      else if (name === 'who') { assert.equal(card.params.who.length,card.params.count); assert.equal(new Set(card.params.who).size,card.params.count); assert.ok(card.params.who.every(id => list.includes(id))); }
      else assert.ok(list.includes(card.params[name]));
    }
  }
});

test('reloading keeps the draw; a clock set back keeps it too; a new day redraws', () => {
  const m = make(), first = JSON.stringify(m.board.cards);
  const again = make({store:m.store});
  assert.equal(JSON.stringify(again.board.cards),first);
  again.set(at(2026,12,10));
  again.board.open();
  assert.equal(JSON.stringify(again.board.cards),first);
  again.set(at(2026,12,20,5));
  again.board.open();
  assert.equal(again.board.day,'2026-12-20');
  assert.notEqual(JSON.stringify(again.board.cards),first);
});

test('abandoning or re-entering never rerolls', () => {
  const {board} = make(), first = JSON.stringify(board.cards.map(c => c.template));
  for (let i = 0; i < 5; i++) { board.open(); board.skip(); }
  assert.equal(JSON.stringify(board.cards.map(c => c.template)),first);
});

test('a card is taken, done and handed in, and the reward is paid once', async () => {
  const m = make(), {board} = m;
  const i = board.cards.findIndex(c => templates[c.template].type === 'defeat') ;
  if (i < 0) return;
  const card = board.cards[i];
  open(board,i);
  assert.ok(board.view().choices.some(c => c.to === 'accept'));
  assert.ok(!board.view().choices.some(c => c.to === 'deliver'));
  board.choose('accept');
  board.killed('slime');
  assert.ok(!board.describe(card).ready);
  for (let n = 0; n < card.params.count; n++) board.killed(card.params.kind);
  assert.ok(board.describe(card).ready);
  board.killed(card.params.kind);
  assert.equal(card.progress.n,card.params.count);
  assert.ok(board.view().choices.some(c => c.to === 'deliver'),'handed in at the board');
  board.skip();
  assert.equal(board.deliver('deliver:'+i),false);
  open(board,i); board.choose('deliver');
  assert.equal(card.state,'done');
  await board.settled;
  assert.deepEqual(m.granted,[{exp:10000,item:templates[card.template].reward.item,col:templates[card.template].reward.col}]);
  assert.equal(m.bag.count(templates[card.template].reward.item),templates[card.template].reward.n);
  assert.ok(m.played.includes('quest-accept') && m.played.includes('quest-complete'));
  // done cards cannot be handed in twice
  board.advance();
  assert.equal(board.opened,false);
  assert.equal(board.deliver('deliver:'+i),false);
});

test('a template pays only the first time it is finished', async () => {
  const m = make({now:at(2026,12,1)});
  let paid = 0;
  for (let d = 1; d <= 60 && paid < 2; d++) {
    m.set(at(2026,12,d)); m.board.open(); m.board.skip();
    m.granted.length = 0;
    const i = m.board.cards.findIndex(c => templates[c.template].type === 'defeat');
    if (i < 0) continue;
    const card = m.board.cards[i];
    if (card.template !== m.board.cards[i].template) continue;
    open(m.board,i); m.board.choose('accept');
    for (let n = 0; n < card.params.count; n++) m.board.killed(card.params.kind);
    await hand(m.board,i);
    paid += m.granted.length;
    if (m.board.claimed.filter(t => t === card.template).length !== 1) assert.fail('claimed once');
  }
  assert.ok(m.board.claimed.length === new Set(m.board.claimed).size);
  assert.ok(m.board.claimed.length <= Object.keys(templates).length);
});

test('every type is reachable and its progress can be made', async () => {
  const found = {};
  for (let d = 1; d <= 120; d++) {
    const date = at(2027,1+Math.floor((d-1)/28),1+(d-1)%28);
    const m = make({now:date});
    m.board.cards.forEach((card,i) => { found[templates[card.template].type] ??= {m,i,card}; });
  }
  // Fishing and brewing are drawn only with the shared minigames (test_floor_024_minigames.mjs).
  assert.deepEqual(Object.keys(found).sort(),Object.keys(types).filter(t => !['fish','alchemy'].includes(t)).sort());
  // patrol: both ends after taking
  const {m:pm,i:pi,card:pc} = found.patrol, [a,b] = ends[pc.params.route];
  pm.board.visit(...a);
  open(pm.board,pi); pm.board.choose('accept');
  pm.board.visit(...a);
  assert.ok(!pm.board.describe(pc).ready);
  pm.board.visit(b[0]+3,b[1]);
  assert.ok(pm.board.describe(pc).ready);
  // talk
  const {m:tm,i:ti,card:tc} = found.talk;
  tm.board.talked(tc.params.who[0]);
  open(tm.board,ti); tm.board.choose('accept');
  tm.board.talked('child');
  assert.ok(!tm.board.describe(tc).ready);
  for (const id of tc.params.who) tm.board.talked(id);
  assert.ok(tm.board.describe(tc).ready);
  // search: a spot appears only after taking, and only the day's spot
  const {m:sm,i:si,card:sc} = found.search;
  assert.equal(sm.board.spots().filter(s => s.name.startsWith('search:')).length,0);
  open(sm.board,si); sm.board.choose('accept');
  const [spot] = sm.board.spots().filter(s => s.name.startsWith('search:'));
  assert.deepEqual(spot.center,spots[sc.params.spot].center);
  sm.board.found(spot.name);
  assert.ok(sm.board.describe(sc).ready);
  assert.equal(sm.board.spots().filter(s => s.name.startsWith('search:')).length,0);
  // collect: handed in from the bag, the pieces leave it
  const {m:cm,i:ci,card:cc} = found.collect;
  open(cm.board,ci); cm.board.choose('accept');
  assert.ok(!cm.board.describe(cc).ready);
  cm.bag.add(cc.params.item,cc.params.count+1);
  assert.ok(cm.board.describe(cc).ready);
  await hand(cm.board,ci);
  assert.equal(cm.bag.count(cc.params.item),1);
  assert.equal(cc.state,'done');
});

test('a full bag holds the reward back instead of losing it', () => {
  const store = memory(), bag = createLocalBag({store}), m = make({store,bag});
  for (let n = 0; n < 99; n++) for (const id of ['wood','silver','iron']) bag.add(id);
  const i = m.board.cards.findIndex(c => templates[c.template].type === 'defeat');
  if (i < 0) return;
  const card = m.board.cards[i];
  open(m.board,i); m.board.choose('accept');
  for (let n = 0; n < card.params.count; n++) m.board.killed(card.params.kind);
  m.board.skip();
  open(m.board,i); m.board.choose('deliver');
  assert.match(m.board.view().text,/背包已滿/);
  assert.equal(card.state,'taken');
  assert.equal(m.granted.length,0);
});

test('a broken record is kept and the board still works', () => {
  const store = memory();
  store.setItem('floor-024:board','not json');
  const m = make({store});
  assert.equal(m.board.cards.length,perDay+1,'the daily cards after the starter card');
  assert.ok(m.board.warning);
  m.board.open(); m.board.skip();
  assert.equal(store.getItem('floor-024:board'),'not json');
});

test('the dialog is a list, a card, and a way back; skip closes the board', () => {
  const {board} = make();
  assert.equal(board.view(),null);
  board.open();
  const list = board.view();
  assert.equal(list.skip,true);
  assert.equal(list.choices.length,perDay+3,'the starter card, the daily cards, the main log and leave');
  assert.equal(board.choose('main'),'main');
  assert.equal(board.opened,false);
  board.open(); board.choose('card:1');
  assert.ok(board.view().choices.some(c => c.to === 'list'));
  board.skip();
  assert.equal(board.view(),null);
});

test('the pool is the 25 templates of board-templates.md and the 5 of herb-quests.md', () => {
  const count = {};
  for (const t of Object.values(templates).filter(t => !t.starter && !t.minQuality && !['fish','alchemy'].includes(t.type))) count[t.type] = (count[t.type] ?? 0)+1;
  assert.deepEqual(count,{patrol:5,talk:5,search:5,collect:5,defeat:5,pick:5,gather:5});
  for (const t of Object.values(templates)) { assert.ok(givers[t.giver],t.title); assert.ok(t.reward.col > 0 && t.reward.item); }
  for (const g of Object.values(givers).filter(g => g.center)) assert.ok(g.reach >= 1.4 && g.reach <= 3.2);
});

test('a card that needs a place without a road is never drawn', () => {
  const seen = new Set();
  for (let d = 0; d < 400; d++) for (const c of draw('2027-'+String(1+d%12).padStart(2,'0')+'-'+String(1+d%28).padStart(2,'0')+'#'+d,t => !t.needs && (!t.params?.route || ends[t.params.route[0]]))) seen.add(c.template);
  assert.ok(seen.size >= 15);
  for (const id of seen) assert.ok(!templates[id].needs,id);
});

test('every finished card is handed in at the board, never at its giver', async () => {
  const m = make(), {board} = m, i = board.cards.findIndex(c => ['defeat','pick','gather'].includes(templates[c.template].type));
  const card = board.cards[i], spec = templates[card.template];
  open(board,i); board.choose('accept');
  assert.ok(!board.spots().some(s => s.name.startsWith('deliver:')));
  const kind = spec.options ? card.params.kind : card.params.kind;
  if (card.params.kind) for (let n = 0; n < (card.params.count ?? 1); n++) board.killed(kind);
  else if (card.params.item) { m.bag.add(card.params.item,card.params.count ?? 1); for (let n = 0; n < (card.params.count ?? 1); n++) board.picked(card.params.item,{night:true,low:true}); }
  else if (card.params.spot) board.found('search:'+card.params.spot);
  else for (const id of card.params.who) board.talked(id);
  assert.ok(!board.spots().some(s => s.name.startsWith('deliver:')));
  assert.equal(board.deliver('deliver:'+i),false);
  open(board,i);
  assert.ok(board.view().choices.some(c => c.to === 'deliver'));
  board.choose('deliver');
  assert.equal(card.state,'done');
  await board.settled;
  assert.match(board.view().text,/獲得/);
});

test('a pick card works like its option, and a record of the old templates is drawn again', async () => {
  const pick = {template:'pick-lid',params:{option:'red',spot:'lid-red'},state:'open',progress:{}};
  const store = memory();
  store.setItem('floor-024:board',JSON.stringify({version:1,day:'2026-12-19',cards:[pick],claimed:['patrol-wild','defeat-crab']}));
  const m = make({store});
  assert.equal(m.board.cards.length,2,'the starter card leads the saved card');
  assert.ok(m.board.describe(m.board.cards[1]).goal.includes('紅圈桶蓋'));
  assert.ok(!m.board.warning);
  assert.deepEqual(m.board.claimed,['defeat-crab']);
  await m.board.settled;
  const old = {template:'patrol-wild',params:{route:'x'},state:'open',progress:{}};
  store.setItem('floor-024:board',JSON.stringify({version:1,day:'2026-12-19',cards:[old,old,old],claimed:[]}));
  const again = make({store});
  assert.equal(again.board.cards.length,perDay+1);
  assert.ok(again.board.cards.every(c => templates[c.template]));
  assert.ok(!again.board.warning);
});
test('the starter card 歡迎來到 24 層 comes first, is done by looking at the board again and pays its items once', async () => {
  const t = make();
  assert.equal(t.board.cards[0].template,'welcome-24');
  assert.equal(t.board.describe(t.board.cards[0]).title,'歡迎來到 24 層');
  open(t.board,0);
  assert.ok(t.board.view().choices.some(c => c.to === 'accept'));
  t.board.choose('accept');
  t.board.close();
  t.board.open();
  assert.ok(t.board.describe(t.board.cards[0]).ready,'a second look at the board completes it');
  t.board.choose('card:0');
  assert.ok(t.board.view().choices.some(c => c.to === 'deliver'));
  t.board.choose('deliver');
  assert.equal(t.board.cards[0].state,'done');
  await t.board.settled;
  assert.equal(t.bag.count('potion'),2);
  assert.equal(t.bag.count('bun'),1);
  assert.equal(t.granted.length,1);
  assert.equal(t.granted[0].col,100);
  t.board.advance();
  t.board.close();
  t.board.open();
  assert.ok(!t.board.cards.some(c => c.template === 'welcome-24'),'not offered once claimed');
  const again = make({store:t.store,bag:t.bag});
  assert.ok(!again.board.cards.some(c => c.template === 'welcome-24'),'nor after a reload');
  t.set(at(2026,12,21));
  t.board.open();
  assert.ok(!t.board.cards.some(c => c.template === 'welcome-24'),'nor on a later day');
});

test('the starter card is never drawn among the daily cards', () => {
  for (let d = 1; d <= 28; d++) assert.ok(!draw('2026-12-'+String(d).padStart(2,'0')).some(c => c.template === 'welcome-24'));
});

test('an old save keeps its taken cards and claimed rewards when it moves onto the shared quest log', async () => {
  const store = memory(), taken = {template:'defeat-crab',params:{kind:'crab',count:3},state:'taken',progress:{n:1}};
  store.setItem('floor-024:board',JSON.stringify({version:1,day:'2026-12-19',cards:[taken],claimed:['welcome-24','defeat-wolf','patrol-wild']}));
  const m = make({store});
  assert.ok(!m.board.cards.some(c => c.template === 'welcome-24'),'the starter stays claimed before the migration settles');
  await m.board.settled;
  const log = JSON.parse(store.getItem('floor-024:quest-log')).quests;
  assert.deepEqual(log['f024:board-welcome-24'],{done:3,claimed:true});
  assert.deepEqual(log['f024:board-defeat-wolf'],{done:3,claimed:true});
  assert.deepEqual(log['f024:board-defeat-crab'],{done:1,claimed:false},'the taken card is accepted in the log');
  const saved = JSON.parse(store.getItem('floor-024:board'));
  assert.equal(saved.claimed,undefined,'the old list is dropped once it is in the log');
  assert.equal(saved.cards[0].state,'taken');
  assert.equal(m.granted.length,0,'migrating pays nothing');
  const again = make({store});
  await again.board.settled;
  assert.deepEqual(again.board.claimed.sort(),['defeat-wolf','welcome-24']);
  assert.equal(again.board.cards[0].progress.n,1);
});

test('a claim the log refuses pays nothing and says why', async () => {
  // Another tab already claimed the template: the log answers null.
  const store = memory(), m = make({store});
  open(m.board,0); m.board.choose('accept'); m.board.close(); m.board.open();
  await m.board.settled;
  store.setItem('floor-024:quest-log',JSON.stringify({version:1,quests:{'f024:board-welcome-24':{done:3,claimed:true}}}));
  m.board.choose('card:0'); m.board.choose('deliver');
  await m.board.settled;
  assert.match(m.board.view().text,/已經領過/);
  assert.equal(m.granted.length,0);
  assert.equal(m.bag.count('potion'),0,'the items go back');
  // The log cannot be read: nothing is paid and the card can be handed in later.
  const broken = memory();
  broken.setItem('floor-024:quest-log','not json');
  const b = make({store:broken});
  open(b.board,0); b.board.choose('accept'); b.board.close(); b.board.open();
  b.board.choose('card:0'); b.board.choose('deliver');
  await b.board.settled;
  assert.match(b.board.view().text,/無法保存/);
  assert.equal(b.granted.length,0);
  assert.equal(b.board.cards[0].state,'taken');
  assert.equal(broken.getItem('floor-024:quest-log'),'not json');
});
