// Floor 24 life-skill minigames: data, the flag-off path, the brewing settlement, fishing, mining and the board kinds.
// The shared module is read from docs/shared/minigames, or from F024_MINIGAMES (a folder) while it is not upstream; without it the
// flag-on tests are skipped and the flag-off tests still run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { minigames } from '../docs/demos/floor-024/minigame-flag.js';
import { fishingSpots, fish, herbGame, ores, alchemy, kits, items as lifeItems, fishBase, failureBase, buyBase, boardTemplates, brewRules } from '../docs/demos/floor-024/life-data.js';
import { createLife, loadMinigames, fishHere } from '../docs/demos/floor-024/life.js';
import { createHerbs } from '../docs/demos/floor-024/herb.js';
import { createBoard, draw, dayKey } from '../docs/demos/floor-024/board.js';
import { templates, givers, needsGames } from '../docs/demos/floor-024/board-data.js';
import { herbs, herbIds, potions } from '../docs/demos/floor-024/herb-data.js';
import { recipes, dailyLimit } from '../docs/demos/floor-024/brew-data.js';
import { base, sells } from '../docs/demos/floor-024/shop-data.js';
import { items as known } from '../docs/demos/floor-024/drops-data.js';
import { hasIcon } from '../docs/demos/floor-024/icon-data.js';
import { serviceMarks } from '../docs/demos/floor-024/map-marks.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';

const root = join(dirname(fileURLToPath(import.meta.url)),'..');
const mgDir = process.env.F024_MINIGAMES ?? join(root,'docs/shared/minigames');
const mgThere = existsSync(join(mgDir,'index.js'));
const mg = mgThere ? await loadMinigames(true,pathToFileURL(mgDir).href+'/').catch(() => null) : null;
const withGames = {skip:mg ? false : 'shared minigames not found (set F024_MINIGAMES)'};

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const at = (h = 8, d = 19) => new Date(2026,11,d,h,0,0);
// `ready`: the lessons are read, the fishing kit and the pickaxe are owned (the tests of those start without).
function make({games = true, hours = 8, weather = 'clear', boss = false, ready = true} = {}) {
  const store = memory(), bag = createLocalBag({store}), wallet = createWallet(store), said = [], picked = [], brewed = [], caught = [];
  const clock = {date:at(hours),hours,weather,hp:1000};
  if (ready) {
    store.setItem('floor-024:life',JSON.stringify({version:1,taught:{fishing:true,herbs:true,mining:true,alchemy:true},said:{}}));
    store.setItem('floor-024:fishing',JSON.stringify({version:1,kit:1,caught:{},best:{}}));
    store.setItem('floor-024:mining',JSON.stringify({version:1,day:'',used:{},next:{},pick:true}));
  }
  const life = createLife({mg:games ? mg : null,store,bag,wallet,sfx:{play() {}},hours:() => clock.hours,weather:() => clock.weather,winter:() => false,bossDown:() => boss,
    busy:() => false,hurt:() => clock.hp,say:t => said.push(t),names:id => known[id]?.[0] ?? id,caught:(i,info) => caught.push([i,info]),now:() => clock.date,seed:() => 7});
  const herb = createHerbs({store,bag,wallet,sfx:{play() {}},hours:() => clock.hours,winter:() => false,low:() => true,busy:() => false,hurt:() => clock.hp,
    say:t => said.push(t),picked:(i,info) => picked.push([i,info]),now:() => clock.date,games:() => life.on,play:(...a) => life.play(...a),teach:w => life.teach(w),chat:(w,h) => life.chat(w,h),brewed:(i,info) => brewed.push([i,info])});
  return {store,bag,wallet,life,herb,clock,said,picked,brewed,caught};
}

test('the flag is a plain constant and is on once docs/shared/minigames is in the repo', () => {
  assert.equal(typeof minigames,'boolean');
  assert.equal(minigames,existsSync(join(root,'docs/shared/minigames/index.js')));
});

test('data: every fish has a spot and a bite window, the herbs and recipes carry the game fields', () => {
  const zones = new Set(fishingSpots.map(s => s.zone));
  assert.equal(fish.length,10);
  for (const f of fish) {
    assert.ok(f.zones.every(z => zones.has(z)),f.id);
    const ok = [...Array(24).keys()].some(h => f.weather.some(w => fishHere(f.zones[0],{hour:h,weather:w,winter:true}).includes(f)));
    assert.ok(ok,f.id+' can be caught some hour');
    assert.equal(base[f.item],f.price*2);
  }
  assert.deepEqual(Object.keys(herbGame).sort(),[...herbIds].sort());
  for (const h of Object.values(herbGame)) { assert.ok(['cut','pinch','dig'].includes(h.method)); assert.ok(h.lookalike && h.difference && h.feature); }
  assert.deepEqual(Object.keys(alchemy).sort(),Object.keys(recipes).sort());
  for (const [id,r] of Object.entries(alchemy)) {
    assert.deepEqual([...r.order].sort(),Object.keys(recipes[id].herbs).sort(),id);
    assert.ok(potions[r.item] || r.item === 'potion',id);
    assert.ok(r.failure.base > 0 && !(r.failure.item in base),'failures are not sold at the shops');
  }
  const ids = Object.keys(lifeItems);
  assert.equal(ids.length,26); // 10 fish, 11 failed brews, 4 fishing kits and the pickaxe
  for (const id of ids) { assert.ok(known[id],id); assert.ok(hasIcon(id),id+' icon'); assert.ok(existsSync(join(root,'docs/demos/floor-024/icons',id+'.webp')),id); }
  assert.equal(new Set(ores.map(o => o.id)).size,3);
  for (const o of ores) assert.ok(base[o.item],o.item);
  for (const [id,p] of Object.entries(buyBase)) { assert.equal(base[id],p); assert.equal(sells[id],Math.floor(p/2)); }
  for (const id of herbIds) assert.equal(sells[id],herbs[id].price,'shops pay the herb table price');
});

test('board data: the 15 templates point at real givers, items and recipes', () => {
  assert.equal(Object.keys(boardTemplates).length,15);
  for (const [id,t] of Object.entries(boardTemplates)) {
    assert.ok(templates[id] && givers[t.giver]?.center,id);
    for (const item of t.params.item) assert.ok(known[item],item);
    if (t.recipe) assert.equal(alchemy[t.recipe].item,t.params.item[0]);
    assert.ok(needsGames(t));
  }
});

test('flag off: nothing is imported, no spots or marks, the board keeps the old kinds', async () => {
  assert.equal(await loadMinigames(false,'file:///nowhere/'),null);
  const m = make({games:false});
  assert.equal(m.life.on,false);
  assert.deepEqual(m.life.spots(),[]);
  assert.deepEqual(m.life.marks(),[]);
  assert.equal(m.life.use('life:fish:harbor'),false);
  assert.ok(!m.herb.spots().some(s => s.name === 'herb:tangli'));
  assert.equal(serviceMarks(() => false,m.life.marks()).filter(x => ['fish','ore'].includes(x.kind)).length,0);
  for (let d = 0; d < 300; d++) {
    const cards = draw(dayKey(new Date(2026,0,1+d,12)),() => true,false);
    assert.ok(cards.every(c => !needsGames(templates[c.template])));
  }
  // The old 2-second pick still works without the module.
  m.bag.add('bait',1);
  assert.ok(m.herb.use('gather:herb-white-seam:0'));
  assert.ok(m.herb.walking && !m.herb.walking.mg);
});

test('board with the games: three cards, one a kind, the sluice only after the guardian', () => {
  let fishSeen = 0;
  for (let d = 0; d < 400; d++) {
    const cards = draw(dayKey(new Date(2026,0,1+d,12)),t => t.zone !== 'sluice',true);
    assert.ok(cards.length <= 3);
    const kinds = cards.map(c => templates[c.template].type);
    assert.equal(new Set(kinds).size,kinds.length);
    assert.ok(!cards.some(c => templates[c.template].zone === 'sluice'));
    fishSeen += kinds.filter(k => k === 'fish').length;
  }
  assert.ok(fishSeen > 0);
});

test('board progress: a fish counts only after taking the card and at its water, hour and weather; quality gates herbs and brews', () => {
  const store = memory(), bag = createLocalBag({store});
  const board = createBoard({store,bag,grant:() => true,sfx:{play() {}},games:true,bossDown:() => true,now:() => at(12)});
  board.cards.length = 0;
  board.cards.push({template:'fish-shadow',params:{item:'f024_fish_01',count:1},state:'open',progress:{}},
    {template:'gather-grade-fern',params:{item:'herb-grit-fern',count:1},state:'taken',progress:{}},
    {template:'alchemy-guard',params:{item:'potion-guard',count:1},state:'taken',progress:{}});
  board.caught('f024_fish_01',{zone:'harbor',hours:6,weather:'clear'});
  assert.equal(board.cards[0].progress.n,undefined,'not taken yet');
  board.cards[0].state = 'taken';
  board.caught('f024_fish_01',{zone:'reed',hours:6,weather:'clear'});
  board.caught('f024_fish_01',{zone:'harbor',hours:12,weather:'clear'});
  assert.equal(board.cards[0].progress.n,undefined,'wrong water or hour');
  board.caught('f024_fish_01',{zone:'harbor',hours:6,weather:'lake_fog'});
  assert.equal(board.cards[0].progress.n,1);
  board.picked('herb-grit-fern',{quality:'normal'});
  assert.equal(board.cards[1].progress.n,undefined,'below good');
  board.picked('herb-grit-fern',{quality:'perfect'});
  assert.equal(board.cards[1].progress.n,1);
  board.brewed('potion-guard',{quality:'good'});
  assert.equal(board.cards[2].progress.n,1);
  assert.equal(board.describe(board.cards[0]).ready,false,'the fish has to be in the bag');
  bag.add('f024_fish_01',1);
  assert.equal(board.describe(board.cards[0]).ready,true);
});

test('herbs with the game: success gives the herb and its quality, a failure gives nothing and keeps the spot', withGames, () => {
  const m = make();
  assert.ok(m.herb.use('gather:herb-white-seam:0'));
  assert.equal(m.life.playing,'herbs');
  m.life.close();
  assert.equal(m.bag.count('herb-white-seam'),0);
  assert.equal(m.herb.state('herb-white-seam:0'),'ready');
  assert.ok(m.herb.use('gather:herb-white-seam:0'));
  assert.ok(m.herb.walking?.mg && m.life.opened);
  // autoComplete is the accessibility path; it finishes with the asked quality.
  const game = mgGame(m);
  game.autoComplete('good');
  assert.equal(m.bag.count('herb-white-seam'),1);
  assert.equal(m.picked.at(-1)[1].quality,'good');
  assert.equal(m.herb.state('herb-white-seam:0'),'respawning');
});
const mgGame = m => m.life.current;

test('brewing with the game: start takes herbs and fee; fail gives the failure piece; leaving gives the herbs back', withGames, () => {
  const m = make({hours:8});
  m.wallet.add(1000);
  const col = () => m.wallet.col;
  m.bag.add('herb-white-seam',2); m.bag.add('herb-ladle-lily',1);
  m.herb.use('herb:shop'); m.herb.choose('brew');
  const before = col();
  assert.ok(m.herb.choose('brew:potion'));
  assert.equal(m.bag.count('herb-white-seam'),0);
  assert.equal(before-col(),recipes.potion.fee);
  m.life.close();
  assert.equal(m.bag.count('herb-white-seam'),2,'aborted: herbs back');
  assert.equal(m.bag.count('herb-ladle-lily'),1);
  assert.equal(before-col(),recipes.potion.fee,'the fee is kept');
  // A failure: boil it over by holding the fire.
  m.herb.use('herb:shop'); m.herb.choose('brew'); m.herb.choose('brew:potion');
  const game = mgGame(m);
  for (let i = 0; i < 4 && game.phase === 'grind'; i++) game.choose({next:true});
  game.press();
  for (let i = 0; i < 400 && !game.done; i++) game.step(.1); // held fire: it boils over
  assert.equal(game.result().status,'fail');
  assert.equal(m.bag.count(alchemy.potion.failure.item),1);
  assert.equal(m.bag.count('herb-white-seam'),0,'no refund on failure');
  assert.match(m.said.at(-2),/調壞了/);
  assert.match(m.said.at(-1),/^葛芸：/,'and a fail line');
  // A success counts towards the daily two.
  m.bag.add('herb-white-seam',4); m.bag.add('herb-ladle-lily',2);
  let made = 0;
  for (let i = 0; i < 3; i++) {
    m.herb.use('herb:shop'); m.herb.choose('brew');
    if (!m.herb.choose('brew:potion') || !m.life.opened) { m.herb.skip(); break; }
    mgGame(m).autoComplete('good'); made++;
  }
  assert.equal(made,dailyLimit-1,'the failure took one of the two');
  assert.match(m.said.join('\n'),/調好了/);
  assert.equal(m.brewed.at(-1)[1].quality,'good');
});

test('failure pieces sell to 葛芸 only, from her 200 Col budget', withGames, () => {
  const m = make({hours:8});
  const fail = alchemy.potion.failure;
  m.bag.add(fail.item,3);
  m.herb.use('herb:shop'); m.herb.choose('sell');
  const col = m.wallet.col;
  assert.ok(m.herb.choose('sell:'+fail.item));
  assert.equal(m.wallet.col-col,3*Math.floor(fail.base*brewRules.buyback.morningRate));
  m.clock.hours = 12;
  m.bag.add(fail.item,1);
  const c2 = m.wallet.col; m.herb.choose('sell:'+fail.item);
  assert.equal(m.wallet.col-c2,Math.floor(fail.base*brewRules.buyback.noonRate));
});

test('fishing: needs bait, takes one a cast, a catch goes to the bag and the record', withGames, () => {
  const m = make({hours:6,weather:'clear'});
  assert.ok(m.life.spots().some(s => s.name === 'life:fish:harbor'));
  assert.ok(!m.life.spots().some(s => s.name === 'life:fish:sluice'),'sluice after the guardian');
  m.life.use('life:fish:harbor');
  assert.equal(m.life.opened,false);
  assert.match(m.said.at(-1),/蟹肉餌/);
  m.bag.add('bait',2);
  m.life.use('life:fish:harbor');
  assert.equal(m.bag.count('bait'),1);
  mgGame(m).autoComplete('normal');
  const got = fish.filter(f => m.bag.count(f.item)).map(f => f.item);
  assert.equal(got.length,1);
  assert.equal(JSON.parse(m.store.getItem('floor-024:fishing')).caught[got[0]],1);
  assert.equal(m.caught.at(-1)[1].zone,'harbor');
  m.life.use('life:fish:harbor'); m.life.close();
  assert.equal(m.bag.count('bait'),0,'a cast given up keeps no bait');
});

test('mining: three digs a vein a day, then it waits for tomorrow', withGames, () => {
  const m = make();
  const vein = ores[0];
  for (let i = 0; i < 3; i++) {
    m.life.use('life:ore:'+vein.id); mgGame(m).autoComplete('normal');
    m.clock.date = new Date(m.clock.date.getTime()+vein.respawn*60e3+1);
  }
  assert.equal(m.bag.count(vein.item),3);
  assert.equal(m.life.veinState(vein),'spent');
  m.clock.date = new Date(m.clock.date.getTime()+24*3600e3);
  assert.equal(m.life.veinState(vein),'ready');
});

test('board: the fishing and brewing kinds wait for the import, and a failed import keeps them off', async () => {
  assert.equal(await loadMinigames(true,'file:///nowhere/at/all/'),null,'a missing module resolves to null');
  let loaded = false;
  const days = [...Array(60).keys()].map(d => new Date(2026,0,1+d,12));
  const day = days.find(d => draw(dayKey(d),() => true,true).some(c => needsGames(templates[c.template])));
  const store = memory(), bag = createLocalBag({store});
  const board = createBoard({store,bag,grant:() => true,sfx:{play() {}},games:() => loaded,bossDown:() => true,now:() => day});
  const gameCards = () => board.cards.filter(c => needsGames(templates[c.template])).length;
  assert.equal(gameCards(),0,'nothing before the import settles');
  assert.equal(board.rearm(),false,'import failed: the flag-off draw stays');
  assert.equal(gameCards(),0);
  loaded = true;
  assert.equal(board.rearm(),true,'import loaded: today is drawn again with the new kinds');
  assert.ok(gameCards() > 0);
  loaded = false;
  assert.equal(board.rearm(),true,'a later failed load takes them off while untouched');
  assert.equal(gameCards(),0);
});

test('first time: a lesson comes before the game; leaving it gives the brew back in full', withGames, () => {
  const m = make({ready:false});
  m.wallet.add(500);
  m.bag.add('herb-white-seam',2); m.bag.add('herb-ladle-lily',1);
  m.herb.use('herb:shop'); m.herb.choose('brew');
  const col = m.wallet.col;
  assert.ok(m.herb.choose('brew:potion'));
  assert.ok(m.life.opened && !m.life.current);
  assert.match(m.life.view().title,/葛芸/);
  assert.equal(m.life.view().text.split('\n').length,4);
  m.life.choose('leave');
  assert.equal(m.wallet.col,col,'fee back');
  assert.equal(m.bag.count('herb-white-seam'),2,'herbs back');
  m.herb.use('herb:shop'); m.herb.choose('brew'); m.herb.choose('brew:potion');
  m.life.choose('go');
  assert.equal(m.life.playing,'alchemy');
  mgGame(m).autoComplete('perfect');
  assert.match(m.said.at(-1),/^葛芸：「/,'a perfect line after the game');
  m.bag.add('herb-white-seam',2); m.bag.add('herb-ladle-lily',1);
  assert.ok(m.herb.use('herb:tangli'));
  m.herb.choose('brew:potion');
  assert.equal(m.life.playing,'alchemy','the two counters share one lesson');
  m.life.close();
});

test('gear: 澄 gives the first fishing kit once, 岱衡 sells the pickaxe for 120 Col', withGames, () => {
  const m = make({ready:false,hours:6});
  m.bag.add('bait',1);
  m.life.use('life:fish:harbor');
  assert.match(m.said.at(-1),/澄/);
  assert.equal(m.bag.count('bait'),1);
  m.life.use('life:kit');
  assert.equal(m.life.record.fishing.kit,1);
  assert.ok(m.bag.hasKeyItem('f024_gear_01'));
  assert.match(m.life.spots().find(s => s.name === 'life:kit').label,/換2級/,'the desk now sells the next tier');
  m.life.use('life:ore:'+ores[0].id);
  assert.match(m.said.at(-1),/礦鎬/);
  m.wallet.spend(m.wallet.col); m.wallet.add(100);
  m.life.use('life:pick');
  assert.equal(m.life.record.mining.pick,false,'not enough Col');
  m.wallet.add(20);
  m.life.use('life:pick');
  assert.equal(m.life.record.mining.pick,true);
  assert.ok(m.bag.hasKeyItem('f024_pick'));
  assert.equal(m.wallet.col,0);
  m.life.use('life:fish:harbor');
  assert.match(m.life.view().title,/漁夫/,'the fisher lesson comes first');
});

test('kits: 澄 sells tiers 2–4 in turn, each softer on the line; the old one goes back', withGames, () => {
  const m = make({hours:6});
  m.bag.add('f024_gear_01',1);
  m.wallet.spend(m.wallet.col); m.wallet.add(180+420+780);
  assert.match(m.life.spots().find(s => s.name === 'life:kit').label,/2級.*180/);
  for (const tier of [2,3,4]) { m.life.use('life:kit'); assert.equal(m.life.record.fishing.kit,tier); assert.ok(m.bag.hasKeyItem(kits[tier-1].item)); assert.ok(!m.bag.hasKeyItem(kits[tier-2].item)); }
  assert.equal(m.wallet.col,0);
  assert.ok(!m.life.spots().some(s => s.name === 'life:kit'),'nothing past tier 4');
  assert.ok(kits.every((k,i) => !i || (k.rod.control > kits[i-1].rod.control && k.rare > kits[i-1].rare)));
  m.bag.add('bait',1);
  m.life.use('life:fish:harbor');
  assert.equal(m.life.playing,'fishing');
  m.life.close();
});

test('teachers repeat the lesson on request and have chat lines by the hour', withGames, () => {
  const m = make();
  assert.ok(m.life.teach('mining_smithy'));
  assert.match(m.life.view().title,/岱衡/);
  assert.equal(m.life.view().choices.length,1);
  m.life.choose('go');
  assert.equal(m.life.opened,false,'a replay starts nothing');
  assert.ok(m.life.chat('fishing_fisher',8));
  assert.notEqual(m.life.chat('fishing_fisher',8),m.life.chat('fishing_fisher',13));
  assert.ok(m.life.chat('fishing_fisher',20),'the plain line at night');
  assert.equal(m.life.chatLines('herbs_herbalist').length,3);
  m.herb.use('herb:shop');
  const teach = m.herb.view().choices.filter(c => c.to.startsWith('teach:')).map(c => c.to);
  assert.deepEqual(teach,['teach:herbs_herbalist','teach:alchemy_herbalist']);
});
