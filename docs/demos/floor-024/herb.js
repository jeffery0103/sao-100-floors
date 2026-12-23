// Herbs and the herbalist: gathering at the spots of the wilds, 葛芸's counter (buy, sell, books, commissions) and the timing bar of a brew.
// The shared life-skills module (docs/shared/life-skills) does the gathering; the dialogue is the box the board and the shops use. No DOM and no Three.js here.
import { keys } from './store.js';
import { createGathering, createProficiency } from '../../shared/life-skills/life-skills.js';
import { createBrewing } from './brew.js';
import { recipes, power, timing, dailyLimit } from './brew-data.js';
import { herbs, herbIds, areas, reach, seconds, herbalist, buyPrice, potions, product, books, marks } from './herb-data.js';
import { consumables } from './shop-data.js';
import { items as known } from './drops-data.js';
import { stack, slots } from './bag.js';
import { herbGame, alchemy, failureBase, brewRules, stations } from './life-data.js';

const two = n => String(n).padStart(2,'0');
const dayOf = (date, shift = 0) => { const d = new Date(date.getTime()-shift*3600e3); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); };
const clockText = hour => two(Math.floor(hour))+':00';
export const qualityNames = {perfect:'極佳',good:'良好',normal:'普通',poor:'粗糙'};
const reasons = {unknown_recipe:'沒有這張配方',daily_limit:'今天已經調了 '+dailyLimit+' 瓶，明天再來',night_only:'這種藥只在夜間調製',winter_only:'這種藥只在冬季活動期間調製',
  missing_herbs:'藥草不夠',no_col:'Col 不夠付工錢',bag_full:'背包放不下成品，先騰出位置',not_stopped:'時機條還沒停'};
const names = id => known[id]?.[0] ?? id;
const nodeId = (id, i) => id+':'+i;

// `ctx`: store, bag, wallet, sfx, hours() -> game hours, winter() -> true in the winter event, low() -> true while the water stands below the white line,
// busy() -> true while the player cannot pick (a dialogue, a map), hurt() -> the player's HP now, say(text), picked(item,{night,low}), now() -> Date,
// inject {bar} -> options of the timing bar (tests), games() -> true when the shared minigames are loaded, play(type,opts,title,done) -> handle|null
// (life.js): then a pick is the herb minigame and a brew the alchemy minigame instead of the 2-second bar and the timing bar.
export function createHerbs(ctx) {
  const {store,bag,wallet,sfx} = ctx, now = ctx.now ?? (() => new Date());
  const hours = () => ctx.hours(), say = text => ctx.say?.(text);
  let last = 0, ahead = 0;
  // `ahead` skips the 2-second wait of a pick that the herb minigame has already replaced.
  const ms = () => (last = Math.max(last,now().getTime()))+ahead;
  const games = () => Boolean(ctx.games?.());
  const tangli = stations.find(s => s.name === '棠梨藥櫃');
  const defs = [], at = {};
  for (const id of herbIds) herbs[id].spots.forEach((p,i) => { defs.push({id:nodeId(id,i),herb:id,at:p}); at[nodeId(id,i)] = p; });
  const proficiency = createProficiency();
  const inventory = {count:id => bag.count(id),add:(id,n) => bag.add(id,n),remove:(id,n) => bag.remove(id,n)};
  const gathering = createGathering({nodes:defs.map(d => ({id:d.id,item:d.herb,amount:1,respawnMs:herbs[d.herb].respawn*60e3,durationMs:seconds*1000,xp:1,hours:herbs[d.herb].hours})),now:ms,hour:hours,inventory,proficiency});
  let day = '', spent = 0, bought = {}, brewed = {day:null,count:0}, bottles = {}, screen = null, note = '', locked = false, warning = '', walking = null, lastHp = null, clock = 0;

  try {
    const raw = store?.getItem(keys.herbs) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || typeof data.day !== 'string') throw Error();
      day = data.day; spent = Math.max(0,Number(data.spent) || 0); bought = {...data.bought};
      brewed = {day:data.brewed?.day ?? null,count:Math.max(0,Number(data.brewed?.count) || 0)};
      for (const [id,list] of Object.entries(data.bottles ?? {})) if (Array.isArray(list) && product && Object.values(product).includes(id)) bottles[id] = list.filter(q => power[q]);
      gathering.load({readyAt:data.ready});
      proficiency.load(data.xp);
    }
  } catch { locked = true; warning = '採藥紀錄無法讀取，已保留原資料'; }
  const save = () => {
    if (locked) return;
    try { store?.setItem(keys.herbs,JSON.stringify({version:1,day,spent,bought,brewed,bottles,ready:gathering.toJSON().readyAt,xp:proficiency.toJSON()})); } catch { warning = '本次採藥進度未保存'; }
  };
  // The counter restocks at 06:00 and the purchase budget starts again; a clock set back changes nothing.
  function sync() {
    const today = dayOf(now(),herbalist.restock);
    if (day && today <= day) return;
    day = today; spent = 0; bought = {};
    save();
  }
  sync();
  const open = () => hours() >= herbalist.hours[0] && hours() < herbalist.hours[1];
  const buying = () => hours() >= herbalist.buying[0] && hours() < herbalist.buying[1];
  const room = id => bag.count(id) ? bag.count(id) < stack : bag.items(known[id][1]).length < slots;
  const leftBudget = () => Math.max(0,herbalist.budget-spent);
  const brewing = createBrewing({has:id => bag.count(id),take:(id,n) => bag.remove(id,n),pay:fee => wallet.spend(fee),wallet:() => wallet.col,day:() => dayOf(now()),hours,winter:() => Boolean(ctx.winter?.()),
    discount:id => Object.entries(books).reduce((n,[book,b]) => n+(bag.hasKeyItem?.(book) ? b.discount[id] ?? 0 : 0),0),
    saved:brewed,save:data => { brewed = data; save(); },
    give:(id,{quality}) => { const item = product[id]; bag.add(item,1); (bottles[item] ??= []).push(quality); ctx.brewed?.(item,{quality,night:hours() >= 17 || hours() < 5}); },
    giveBack:(id,n) => bag.add(id,n),fail:id => bag.add(alchemy[id].failure.item,1)});
  // What 葛芸 pays for a failed brew: morning 50%, noon 45% of failure.base, rounded down; nothing out of the buying hours.
  const failPrice = (id, h) => { const b = failureBase[id], {morning,hours:open,morningRate,noonRate} = brewRules.buyback;
    return b && h >= open[0] && h < open[1] ? Math.floor(b*(h < morning[1] ? morningRate : noonRate)) : 0; };
  const price = (id, h) => herbs[id] ? buyPrice(id,h) : failPrice(id,h);
  const brewLeft = () => brewing.left();

  const state = id => {
    const s = gathering.status(id), herb = herbs[defs.find(d => d.id === id).herb];
    return s === 'ready' && herb.low && !ctx.low?.() ? 'closed' : s;
  };
  const say$ = text => say(text);
  function begin(name) {
    const id = name.replace('gather:','');
    if (!at[id] || screen !== null || ctx.busy?.()) return false;
    const herb = herbs[defs.find(d => d.id === id).herb], s = state(id);
    if (s === 'closed') { say$(herb.low && !ctx.low?.() ? '要等水退到白線下，才看得見花口' : herb.name+'要到夜裡花開才能採'); return true; }
    if (s !== 'ready') { say$(herb.name+'還沒長回來'); return true; }
    if (!room(defs.find(d => d.id === id).herb)) { say$('背包放不下'+herb.name+'，先騰出位置'); sfx?.play('inventory-full'); return true; }
    if (!games()) { if (gathering.start(id).ok) { walking = {id}; lastHp = ctx.hurt?.() ?? null; sfx?.play('quest-page'); } return true; }
    if (!gathering.start(id).ok) return true;
    const kind = defs.find(d => d.id === id).herb, g = herbGame[kind];
    walking = {id,mg:true};
    const handle = ctx.play('herbs',{herb:{...g,art:new URL('./herb-art/'+kind+'.webp',import.meta.url).href,lookalikeArt:new URL('./herb-art/'+kind+'-like.webp',import.meta.url).href},decoys:g.decoys,hour:hours()},'採藥｜'+herb.name,r => {
      if (r.status === 'success' || r.status === 'skipped') finish(r.quality);
      else cancel(r.status === 'aborted' ? '放下了，沒有採' : '沒採好，'+herb.name+'還留在原地');
    });
    if (!handle) cancel('現在採不了');
    return true;
  }
  function cancel(text) { if (gathering.cancel()) { walking = null; say$(text); } }
  function finish(quality) {
    const id = walking.id, herb = defs.find(d => d.id === id).herb, before = bag.count(herb), snapshot = gathering.toJSON();
    walking = null;
    if (quality) ahead = seconds*1000;
    const done = gathering.complete();
    ahead = 0;
    if (!done.ok) return;
    if (bag.count(herb) === before) { gathering.load(snapshot); say$('背包放不下'+herbs[herb].name+'，沒有採下'); return; }
    sfx?.play('pickup-common');
    const h = hours();
    say$('採到'+herbs[herb].name+' ×1'+(quality ? '（'+qualityNames[quality]+'）' : ''));
    ctx.picked?.(herb,{night:h >= 17 || h < 5,low:Boolean(ctx.low?.()),...(quality ? {quality} : {})});
    save();
  }

  // The pages of the herbalist's counter.
  const wallet$ = () => 'Col：'+wallet.col;
  const back = {label:'離開',to:'leave'}, menuBack = {label:'返回',to:'menu'};
  const stockOf = id => (herbs[id]?.stock ?? potions[id]?.[1] ?? 0)-(bought[id] ?? 0);
  const sellable = id => herbs[id] && (id !== 'herb-moon-eye' || hours() >= 17 || hours() < 5) && (id !== 'potion-warm' || ctx.winter?.());
  function list() {
    const rows = [...herbIds.filter(sellable).map(id => [id,herbs[id].sell]),...Object.keys(potions).filter(id => id !== 'potion-warm' || ctx.winter?.()).map(id => [id,potions[id][0]])];
    return rows;
  }
  function menu() {
    if (!open()) return {title:herbalist.name,text:'現在休息中。營業時間 '+clockText(herbalist.hours[0])+' 至 '+clockText(herbalist.hours[1])+'。',note,chart:false,skip:true,next:'',choices:[back]};
    const chat = games() && ctx.chat?.('herbs_herbalist',hours());
    const mood = chat ? '「'+chat+'」' : hours() < herbalist.morning[1] ? herbalist.lines.morning : buying() ? herbalist.lines.noon : herbalist.lines.night;
    return {title:herbalist.name+'｜藥草攤',text:wallet$()+'\n'+mood+'\n'+(buying() ? '今日收購額度剩 '+leftBudget()+' Col' : '現在只賣不收')+'\n今日還能代調 '+brewLeft()+' 瓶',note,chart:false,skip:true,next:'',
      choices:[{label:'買藥草與藥水',to:'buy'},...(buying() ? [{label:'賣藥草',to:'sell'}] : []),{label:'代調藥水',to:'brew'},{label:'配方書',to:'books'},{label:'問藥草在哪裡',to:'ask'},...(games() ? [{label:'請教採藥',to:'teach:herbs_herbalist'},{label:'請教代調',to:'teach:alchemy_herbalist'}] : []),back]};
  }
  function buy() {
    return {title:herbalist.name+'｜買東西',text:wallet$()+'\n每天 06:00 補貨；調成的藥水不能回賣',note,chart:false,skip:true,next:'',
      choices:[...list().map(([id,price]) => ({label:names(id)+'　'+price+' Col（'+(stockOf(id) > 0 ? '餘 '+stockOf(id) : '售完')+'）',to:'buy:'+id,icon:id})),menuBack]};
  }
  function sell() {
    const held = [...herbIds,...Object.keys(failureBase)].filter(id => bag.count(id) && price(id,hours()));
    return {title:herbalist.name+'｜賣藥草',text:wallet$()+'\n今日收購額度剩 '+leftBudget()+' Col，'+(hours() < herbalist.morning[1] ? '早上照表價收' : '中午收價約四成半')+'\n只收新鮮藥草和調壞的藥渣，藥水不收',note,chart:false,skip:true,next:'',
      choices:[...held.map(id => ({label:names(id)+' ×'+bag.count(id)+'（每'+(herbs[id] ? '株' : '件')+' '+price(id,hours())+' Col）',to:'sell:'+id,icon:id})),menuBack]};
  }
  function bookPage() {
    return {title:herbalist.name+'｜配方書',text:wallet$()+'\n每種只買一次，買了不能賣；地圖會標出對應藥草的位置',note,chart:false,skip:true,next:'',
      choices:[...Object.entries(books).map(([id,b]) => ({label:b.name+'　'+b.price+' Col'+(bag.hasKeyItem?.(id) ? '（已有）' : ''),to:'book:'+id,icon:id})),menuBack]};
  }
  function brewPage() {
    const at = screen.at === 'tangli';
    return {title:(at ? '藥師棠梨' : herbalist.name)+'｜代調藥水',text:wallet$()+'\n拿藥草來，付手續費，當場調好；今天還能調 '+brewLeft()+' 瓶，和棠梨合計',note,chart:false,skip:true,next:'',
      choices:[...Object.entries(recipes).map(([id,r]) => ({label:r.name+'　'+brewing.fee(id)+' Col：'+Object.entries(r.herbs).map(([h,n]) => names(h)+'×'+n).join('、')+(brewing.why(id) ? '（'+(reasons[brewing.why(id)] ?? '')+'）' : ''),to:'brew:'+id,icon:product[id]})),...(at && games() ? [{label:'請教代調',to:'teach:alchemy_tangli'}] : []),at ? back : menuBack]};
  }
  function ask() {
    return {title:herbalist.name,text:herbalist.lines.way+'\n'+herbalist.lines.mist,note,chart:false,skip:true,next:'',choices:[menuBack]};
  }
  const meter = () => { const b = screen.brew.bar; return {pointer:b.pointer(),target:b.state.target,zone:timing.zone}; };
  function barPage() {
    return {title:herbalist.name+'｜調'+recipes[screen.brew.id].name,text:'指標走到綠色區段裡按「停」，越靠中間品質越高',meter:meter(),note:'Enter 或「停」可以停下',chart:false,skip:false,next:'',choices:[{label:'停',to:'stop',big:true}]};
  }
  function madePage() {
    const m = screen.made;
    return {title:herbalist.name+'｜調好了',text:recipes[m.id].name+'　品質：'+qualityNames[m.quality]+'（效果 ×'+m.power+'）\n成品已放進背包；今天還能調 '+brewLeft()+' 瓶',note:'',chart:false,skip:true,next:'',choices:[{label:'再調一瓶',to:'brew'},menuBack]};
  }
  const pages = {menu,buy,sell,books:bookPage,brew:brewPage,ask,bar:barPage,made:madePage};
  const go = (page, extra = {}) => { note = ''; screen = {page,...extra}; sfx?.play('quest-page'); return true; };
  const result = (text, play) => { note = text; if (play) sfx?.play(play); return true; };

  function choose(to) {
    if (screen === null) return false;
    if (to === 'leave') { screen = null; note = ''; return true; }
    if (screen.page === 'bar') {
      if (to !== 'stop') return false;
      screen.brew.bar.input();
      const done = brewing.finish(screen.brew);
      if (!done.ok) { screen = {page:'brew'}; return result(reasons[done.reason] ?? '沒調成，材料沒有扣',null); }
      sfx?.play('xp-gain');
      screen = {page:'made',made:done};
      save();
      return true;
    }
    if (to.startsWith('teach:') && games()) { screen = null; note = ''; return ctx.teach?.(to.slice(6)) ?? false; }
    if (['menu','buy','sell','books','brew','ask'].includes(to)) return to === 'sell' && !buying() ? false : go(to);
    const [verb,id] = to.split(':');
    if (!open() && !(verb === 'brew' && screen.at === 'tangli')) return false;
    if (verb === 'buy') {
      const price = herbs[id]?.sell ?? potions[id]?.[0];
      if (price === undefined || !list().some(([i]) => i === id)) return false;
      if (stockOf(id) <= 0) return result('今天賣完了，明天 06:00 補貨');
      if (!room(id)) return result('背包放不下，先騰出位置','inventory-full');
      if (!wallet.spend(price)) return result('Col 不夠','inventory-full');
      bag.add(id,1); bought[id] = (bought[id] ?? 0)+1; save();
      return result('買了'+names(id)+'，花了 '+price+' Col','pickup-common');
    }
    if (verb === 'sell') {
      const each = price(id,hours());
      if (!each || !bag.count(id)) return false;
      const n = Math.min(bag.count(id),Math.floor(leftBudget()/each));
      if (n < 1) return result('今天收購額度用完了，明天再來');
      bag.remove(id,n); wallet.add(n*each); spent += n*each; save();
      return result('賣了'+names(id)+' ×'+n+'，得 '+n*each+' Col','pickup-common');
    }
    if (verb === 'book') {
      const b = books[id];
      if (!b) return false;
      if (bag.hasKeyItem?.(id)) return result('已經有這本了');
      if (!bag.count(id) && !room(id)) return result('背包放不下','inventory-full');
      if (!wallet.spend(b.price)) return result('Col 不夠','inventory-full');
      bag.add(id,1); save();
      return result('買了'+b.name+'：'+b.text,'pickup-common');
    }
    if (verb === 'brew') {
      const item = product[id];
      if (!item) return false;
      if (!room(item)) return result(reasons.bag_full,'inventory-full');
      if (games()) {
        const fail = alchemy[id].failure.item;
        if (!room(fail)) return result(reasons.bag_full,'inventory-full');
        const ticket = brewing.begin(id);
        if (!ticket.ok) return result(reasons[ticket.reason] ?? '現在調不了','inventory-full');
        const who = screen.at === 'tangli' ? 'alchemy_tangli' : 'alchemy_herbalist';
        screen = null; note = '';
        const handle = ctx.play('alchemy',{recipe:alchemy[id],names},'代調｜'+recipes[id].name,r => {
          const done = brewing.settle(ticket,r);
          if (r.lesson) { wallet.add(ticket.paid); save(); return say('還沒開始調，藥草和工錢都還給你了'); }
          save();
          say(done.status === 'success' ? '調好了'+recipes[id].name+'（'+qualityNames[done.quality]+'），今天還能調 '+done.left+' 瓶'
            : done.status === 'fail' ? '調壞了，只剩一份'+alchemy[id].failure.name+'；材料與工錢不退' : '中途停手，藥草都還給你了，工錢不退');
          sfx?.play(done.status === 'success' ? 'xp-gain' : 'quest-page');
        },who);
        if (!handle) { brewing.settle(ticket,{status:'aborted'}); wallet.add(ticket.paid); return result('現在調不了'); }
        return true;
      }
      const start = brewing.start(id,ctx.inject?.bar ?? {});
      if (!start.ok) return result(reasons[start.reason] ?? '現在調不了','inventory-full');
      note = ''; screen = {page:'bar',brew:start}; sfx?.play('quest-page');
      return true;
    }
    return false;
  }

  return {
    get opened() { return screen !== null; },
    get warning() { return warning; },
    get gathering() { return walking && {id:walking.id,share:gathering.progress(),name:herbs[defs.find(d => d.id === walking.id).herb].name}; },
    get message() { const g = this.gathering; return g ? '採集'+g.name+' '+'▓'.repeat(Math.round(g.share*10))+'░'.repeat(10-Math.round(g.share*10)) : ''; },
    get walking() { return walking; },
    get proficiency() { return proficiency; },
    nodes:() => defs.map(d => ({id:d.id,herb:d.herb,at:d.at,state:state(d.id)})),
    state,
    herbalist,
    // Spots of the wilds and the counter, in the shape of the story's target mechanism.
    spots() {
      const out = [];
      for (const d of defs) {
        const s = state(d.id), herb = herbs[d.herb];
        if (s === 'respawning' || walking?.id === d.id) continue;
        out.push({name:'gather:'+d.id,center:d.at,reach,label:s === 'closed' ? herb.name+(herb.low && !ctx.low?.() ? '（等水退到白線下）' : '（夜裡花開才能採）') : '採集'+herb.name});
      }
      if (open()) out.push({name:'herb:shop',center:herbalist.center,reach:herbalist.reach,label:herbalist.label});
      if (games()) out.push({name:'herb:tangli',center:[tangli.x,tangli.y],reach:1.6,label:'請棠梨代調藥水'});
      return out;
    },
    // Starts a pick, or opens the counter.
    use(name) {
      if (name === 'herb:shop') { if (!open() || screen !== null) return false; sync(); return go('menu'); }
      if (name === 'herb:tangli') { if (!games() || screen !== null) return false; sync(); return go('brew',{at:'tangli'}); }
      return begin(name);
    },
    // The herb spots a book marks on the map: [{item,at}].
    marked:() => Object.entries(marks).filter(([book]) => bag.hasKeyItem?.(book)).flatMap(([,list]) => list).flatMap(id => herbs[id].spots.map(p => ({item:id,name:herbs[id].name,at:p}))),
    // Quality of the next bottle of this kind to be drunk, and the one drunk.
    power:id => power[bottles[id]?.[0]] ?? 1,
    spent(id) {
      const list = bottles[id];
      if (!list) return;
      list.shift();
      while (list.length > bag.count(id)) list.shift();
      if (!list.length) delete bottles[id];
      save();
    },
    cancel,
    // `player`: scene position. Hits and walking away cancel a pick.
    update(dt, player, paused = false) {
      clock += dt;
      if (screen === null) sync();
      if (walking?.mg) { /* the herb minigame holds the pick; life.js gives it up on a hit */ }
      else if (walking) {
        const hp = ctx.hurt?.() ?? null, d = defs.find(x => x.id === walking.id), dist = Math.hypot(player.x-d.at[0],-player.z-d.at[1]);
        if (paused) cancel('採集中斷了');
        else if (hp !== null && lastHp !== null && hp < lastHp-.01) cancel('被打斷了，沒有採到');
        else if (dist > reach+.6) cancel('走遠了，採集取消');
        else if (gathering.progress() >= 1) finish();
        lastHp = hp;
      }
      if (clock > 10) { clock = 0; if (screen === null) save(); }
    },
    view() {
      if (screen === null) return null;
      return pages[screen.page]();
    },
    advance() { if (screen?.page === 'bar') { choose('stop'); return true; } return false; },
    choose,
    skip() { screen = null; note = ''; return true; },
    flush: save
  };
}
