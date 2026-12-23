// The consignment stall at the grocer's counter (shared S31 stall). The clerk sells what the player leaves while the game runs.
// Time is play time only: it moves with update(dt) and is kept with the stall, so nothing sells while the game is closed.
// Screens use the same dialogue box as the shop. No DOM and no Three.js here. Numbers: floors/floor-024/system-modules.md.
import { createStall } from '../../shared/stall/stall.js';
import { keys } from './store.js';
import { base } from './shop-data.js';
import { items as known } from './drops-data.js';

export const lease = {hours:3,rent:150,lots:4};
// One roll every 10 play minutes; a sale takes one piece at the full base price (the shop pays half, at once).
export const clerk = {slotMs:600000,buyChance:.25};
const HOUR = 3600000;

// `ctx`: store, bag, wallet, sfx, free(id) -> pieces not locked for the board.
export function createStallDesk(ctx) {
  const {store,bag,wallet,sfx} = ctx;
  let played = 0, warning = '', locked = false, dirty = 0, tx = 0;
  const persist = state => {
    if (locked) return true;
    try { store?.setItem(keys.stall,JSON.stringify({version:1,played,state})); return true; } catch { warning = '本次攤位紀錄未保存'; return true; }
  };
  const stall = createStall({id:'f24-grocer-stall',now:() => played,clerk,persist,
    wallet:{col:() => wallet.col,add:n => (n > 0 ? wallet.add(n) : n < 0 ? wallet.spend(-n) : true)},
    inventory:{add:(id,n) => bag.add(id,n),remove:(id,n) => bag.remove(id,n) === true}});
  try {
    const raw = store?.getItem(keys.stall) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || !Number.isFinite(data.played) || data.played < 0 || !stall.load(data.state).ok) throw Error();
      played = data.played;
    }
  } catch { locked = true; warning = '攤位紀錄無法讀取，已保留原資料'; }
  const have = id => (ctx.free ? ctx.free(id) : bag.count(id));
  const id = () => 'f24-' + played + '-' + (++tx);
  const name = item => known[item]?.[0] ?? item;
  const left = v => { const m = Math.max(0,Math.ceil((v.lease.endAt-played)/60000)); return Math.floor(m/60)+' 小時 '+(m%60)+' 分'; };

  return {
    get warning() { return warning; },
    get played() { return played; },
    stall,
    // Play seconds; saved now and then, and on every deal.
    update(dt) {
      if (!(dt > 0)) return;
      played += dt*1000;
      if ((dirty += dt) >= 30) { dirty = 0; stall.tick(); persist(stall.toJSON()); }
    },
    // The dialogue page; `page` is 'stall' or 'consign'.
    page(page, title, back) {
      const v = stall.view(), col = 'Col：'+wallet.col;
      if (page === 'consign') {
        const held = bag.items('material').filter(i => base[i.id] && have(i.id) > 0);
        return {title:title+'｜寄放',text:col+'\n店員以基準價代售，每次賣出一件。'+(v.lots.length >= lease.lots ? '\n攤位已擺滿 '+lease.lots+' 格。' : ''),chart:false,skip:true,next:'',
          choices:[...held.map(i => ({label:i.name+' ×'+have(i.id)+'（每件 '+base[i.id]+' Col）',to:'stall-put:'+i.id,icon:i.id})),{label:'返回',to:'stall'}]};
      }
      const lines = [col];
      if (v.lease) lines.push('租約剩 '+left(v),...v.lots.map(l => '寄售中：'+name(l.item)+' ×'+l.qty+'，每件 '+l.price+' Col'));
      else lines.push('攤位一次租 '+lease.hours+' 小時遊玩時間，租金 '+lease.rent+' Col。到期沒賣完的放進櫃台保管箱。');
      lines.push('待領貨款：'+v.unpaid+' Col');
      if (v.box.length) lines.push('保管箱：'+v.box.map(b => name(b.item)+' ×'+b.qty).join('、'));
      const choices = [];
      if (!v.lease) choices.push({label:'租攤位（'+lease.rent+' Col）',to:'stall-rent'});
      else if (v.lots.length < lease.lots) choices.push({label:'寄放素材',to:'stall-consign'});
      for (const l of v.lots) choices.push({label:'取回'+name(l.item)+' ×'+l.qty,to:'stall-take:'+l.lot,icon:l.item});
      if (v.unpaid) choices.push({label:'領貨款（'+v.unpaid+' Col）',to:'stall-collect'});
      for (const b of v.box) choices.push({label:'從保管箱領'+name(b.item)+' ×'+b.qty,to:'stall-claim:'+b.item,icon:b.item});
      choices.push(back);
      return {title:title+'｜寄售攤位',text:lines.join('\n'),chart:false,skip:true,next:'',choices};
    },
    // Returns a note for the dialogue, or null when `to` is not a stall action.
    act(to) {
      const fail = {not_enough_col:'Col 不夠，租金要 '+lease.rent+' Col',bag_full:'背包放不下，先騰出位置',remove_failed:'背包裡沒有這件',save_failed:'紀錄寫不進去，這次不算'};
      const say = (r, ok) => (r.ok ? (sfx?.play('col-credit'), ok(r)) : fail[r.reason] ?? '現在不行（'+r.reason+'）');
      if (to === 'stall-rent') return say(stall.rent({durationMs:lease.hours*HOUR,rent:lease.rent,txId:id()}),() => '租下攤位，'+lease.hours+' 小時內店員替你代售');
      if (to.startsWith('stall-put:')) {
        const item = to.slice(10), n = have(item);
        if (!base[item] || n < 1) return '背包裡沒有這件';
        if (stall.view().lots.length >= lease.lots) return '攤位已擺滿';
        return say(stall.consign(item,n,base[item],{txId:id()}),r => '寄放 '+name(item)+' ×'+r.qty);
      }
      if (to.startsWith('stall-take:')) return say(stall.withdraw(to.slice(11),{txId:id()}),r => '取回 '+name(r.item)+' ×'+r.qty);
      if (to.startsWith('stall-claim:')) return say(stall.claim(to.slice(12),{txId:id()}),r => '領回 '+name(r.item)+' ×'+r.qty);
      if (to === 'stall-collect') return say(stall.collect({txId:id()}),r => '領到貨款 '+r.gain+' Col');
      return null;
    }
  };
}
