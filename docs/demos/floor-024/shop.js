// The two shops and the inn: buying, selling and resting. Every one is a screen of the same dialogue box
// that the board uses (title, text, note, skip, next, choices), so the HUD draws it like any other. No DOM and no Three.js here.
import { keys } from './store.js';
import { consumables, stores, inn, budget, sells } from './shop-data.js';
import { items as known } from './drops-data.js';

const two = n => String(n).padStart(2,'0');
// The shops restock at local midnight, not at the board's 04:00.
export function dayKey(date) { return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate()); }

const full = () => Object.fromEntries(Object.entries(stores).map(([id,s]) => [id,{...s.stock}]));
const empty = () => Object.fromEntries(Object.keys(stores).map(id => [id,0]));
// The consignment stall (stall-desk.js) is run by the grocer's clerk.
export const deskAt = 'grocer';
const clock = hour => two(Math.floor(hour))+':00';

// `ctx`: store, bag, wallet, vitals, rest() after a night, sfx, now() -> Date, hours() -> game hours.
export function createShop(ctx) {
  const {store,bag,wallet,vitals,sfx} = ctx, now = ctx.now ?? (() => new Date());
  let day = '', stock = full(), spent = empty(), locked = false, warning = '', screen = null, note = '';
  try {
    const raw = store?.getItem(keys.shop) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (![1,2].includes(data?.version) || typeof data.day !== 'string' || !data.stock || typeof data.stock !== 'object') throw Error();
      day = data.day;
      // Version 1 kept one budget for both shops; its spent amount counts against each.
      for (const id of Object.keys(stores)) {
        const n = data.version === 1 ? data.spent : data.spent?.[id];
        if (!Number.isInteger(n) || n < 0) throw Error();
        spent[id] = n;
      }
      stock = Object.fromEntries(Object.entries(stores).map(([id,s]) => [id,Object.fromEntries(Object.keys(s.stock).map(item => [item,Math.min(s.stock[item],Math.max(0,Number(data.stock[id]?.[item]) || 0))]))]));
    }
  } catch { locked = true; warning = '商店紀錄無法讀取，已保留原資料'; }
  function save() {
    if (locked) return;
    try { store?.setItem(keys.shop,JSON.stringify({version:2,day,stock,spent})); } catch { warning = '本次商店進度未保存'; }
  }
  // A new day fills the shelves and the buying budget; a clock set back changes nothing.
  function sync() {
    const today = dayKey(now());
    if (day && today <= day) return;
    day = today;
    stock = full();
    spent = empty();
    save();
  }
  sync();
  const left = at => budget-spent[at];
  const open = id => { const h = stores[id].hours; return !h || (ctx.hours() >= h[0] && ctx.hours() < h[1]); };
  // What the player locked for the board is not for sale.
  const have = id => ctx.free ? ctx.free(id) : bag.count(id);
  const sellable = (id,at = screen.at) => Math.min(have(id),Math.floor(left(at)/sells[id]));
  const back = {label:'離開',to:'leave'};
  const wallet$ = () => 'Col：'+wallet.col;
  function result(text, play) { note = text; if (play) sfx?.play(play); return true; }

  function menu(id) {
    if (!open(id)) return {title:stores[id].name,text:'現在休息中。營業時間 '+clock(stores[id].hours[0])+' 至 '+clock(stores[id].hours[1])+'。',note,chart:false,skip:true,next:'',choices:[back]};
    return {title:stores[id].name,text:wallet$()+'\n今日本店收購額度剩 '+left(id)+' Col',note,chart:false,skip:true,next:'',
      choices:[{label:'買東西',to:'buy'},{label:'賣素材',to:'sell'},...(ctx.desk && id === deskAt ? [{label:'寄售攤位',to:'stall'}] : []),back]};
  }
  function buy(id) {
    const shelf = stock[id], list = Object.keys(stores[id].stock);
    return {title:stores[id].name+'｜買東西',text:wallet$()+'\n'+list.map(i => consumables[i].name+'：'+consumables[i].text).join('\n'),note,chart:false,skip:true,next:'',
      choices:[...list.map(i => ({label:consumables[i].name+'　'+consumables[i].price+' Col（'+(shelf[i] ? '餘 '+shelf[i] : '售完')+'）',to:'buy:'+i,icon:i})),{label:'返回',to:'menu'}]};
  }
  function sell() {
    const held = bag.items('material').filter(i => sells[i.id] && have(i.id) > 0);
    return {title:stores[screen.at].name+'｜賣素材',text:wallet$()+'\n今日本店收購額度剩 '+left(screen.at)+' Col，每件按基準價的一半收購',note,chart:false,skip:true,next:'',
      choices:[...held.map(i => ({label:i.name+' ×'+have(i.id)+'（每件 '+sells[i.id]+' Col）',to:'ask:'+i.id,icon:i.id})),{label:'返回',to:'menu'}]};
  }
  function ask() {
    const id = screen.id, count = have(id), n = sellable(id), price = sells[id];
    return {title:stores[screen.at].name+'｜賣素材',text:known[id][0]+' 持有 ×'+count+'，每件 '+price+' Col\n'+(n < count ? '額度只夠賣 '+n+' 件，其餘留待明天。\n' : '')+'賣出 ×'+n+'，共得 '+n*price+' Col',
      note:'',chart:false,skip:true,next:'',choices:[{label:'確認賣出',to:'sell:'+id},{label:'返回',to:'sell'}]};
  }
  function lodging() {
    return {title:inn.name,text:wallet$()+'\n住宿一晚 '+inn.price+' Col，HP 回滿，藥水效果結束。',note,chart:false,skip:true,next:'',
      choices:[{label:'住宿（'+inn.price+' Col）',to:'rest'},back]};
  }
  return {
    get day() { return day; },
    get warning() { return warning; },
    get spent() { return {...spent}; },
    get left() { return Object.fromEntries(Object.keys(stores).map(id => [id,left(id)])); },
    stockOf:id => ({...stock[id]}),
    get opened() { return screen !== null; },
    get screen() { return screen; },
    // The places to walk to, as spots the story target mechanism understands.
    spots:() => [...Object.entries(stores).map(([id,s]) => ({name:'shop:'+id,center:s.center,reach:s.reach,label:s.label})),
      {name:'shop:inn',center:inn.center,reach:inn.reach,label:inn.label}],
    update() { if (screen === null) sync(); },
    open(name) {
      sync();
      note = '';
      screen = {at:name,page:'menu'};
      sfx?.play('quest-page');
    },
    close() { screen = null; note = ''; },
    view() {
      if (screen === null) return null;
      if (screen.at === 'inn') return lodging();
      if (screen.page === 'buy') return buy(screen.at);
      if (screen.page === 'sell') return sell();
      if (screen.page === 'ask') return ask();
      if ((screen.page === 'stall' || screen.page === 'consign') && ctx.desk) return {...ctx.desk.page(screen.page,stores[screen.at].name,{label:'返回',to:'menu'}),note};
      return menu(screen.at);
    },
    advance() { return false; },
    choose(to) {
      if (screen === null) return false;
      if (to === 'leave') { screen = null; note = ''; return true; }
      const {at} = screen;
      if (ctx.desk && at === deskAt && open(at)) {
        if (to === 'stall' || to === 'stall-consign') { note = ''; screen = {at,page:to === 'stall' ? 'stall' : 'consign'}; sfx?.play('quest-page'); return true; }
        if (to.startsWith('stall-')) { const said = ctx.desk.act(to); if (said === null) return false; screen = {at,page:'stall'}; return result(said); }
      }
      if (to === 'menu' || to === 'buy' || to === 'sell') {
        if (at === 'inn' || !open(at)) return false;
        note = '';
        screen = {at,page:to};
        sfx?.play('quest-page');
        return true;
      }
      if (to === 'rest' && at === 'inn') {
        if (vitals.now >= vitals.max) return result('HP 已滿，不需要住宿，沒有收費');
        if (!wallet.spend(inn.price)) return result('Col 不夠，住宿要 '+inn.price+' Col');
        ctx.rest();
        return result('睡了一晚，HP 回滿。','quest-complete');
      }
      if (to.startsWith('buy:') && screen.page === 'buy' && stores[at]) {
        const id = to.slice(4), price = consumables[id]?.price;
        if (!stock[at]?.[id] && stock[at]?.[id] !== 0) return false;
        if (!stock[at][id]) return result('這個今天賣完了，明天再來');
        if (wallet.col < price) return result('Col 不夠，'+consumables[id].name+'要 '+price+' Col');
        if (!bag.add(id)) return result('背包已滿，騰出位置再買','inventory-full');
        wallet.spend(price);
        stock[at][id]--;
        save();
        return result('買了'+consumables[id].name+'，花 '+price+' Col','col-credit');
      }
      if (to.startsWith('ask:') && screen.page === 'sell') {
        const id = to.slice(4);
        if (!sells[id] || !have(id)) return false;
        if (!sellable(id)) return result('今天的收購額度不夠收這一件，留到明天再賣');
        note = '';
        screen = {at,page:'ask',id};
        sfx?.play('quest-page');
        return true;
      }
      if (to.startsWith('sell:') && screen.page === 'ask') {
        const id = to.slice(5), n = sellable(id), price = sells[id];
        if (!sells[id] || n < 1) return false;
        bag.remove(id,n);
        wallet.add(n*price);
        spent[at] += n*price;
        save();
        screen = {at,page:'sell'};
        return result('賣出 '+known[id][0]+' ×'+n+'，得到 '+n*price+' Col','col-credit');
      }
      return false;
    },
    skip() { screen = null; note = ''; return true; }
  };
}
