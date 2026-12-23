// The two workshops: stock, custom orders, repair, enhancing, the press and the first-kill commission. Every one is a screen of the same
// dialogue box the shops and the board use (title, text, note, skip, next, choices), so the HUD draws it like any other. No DOM and no Three.js here.
import { specs, codes, stocked, orders, echo, directions, aux, auxIds, press, shops, idOf, repairRate, brokenFactor } from './gear-data.js';
import { items as known } from './drops-data.js';

const back = {label:'離開',to:'leave'};
const heroNames = {kirito:'桐人',asuna:'亞絲娜'};
const matText = mats => Object.entries(mats).filter(([,n]) => n).map(([id,n]) => known[id][0]+' ×'+n).join('、') || '無';
const who = s => s.hero.length === 2 ? '兩人通用' : '限'+heroNames[s.hero[0]];
const percent = n => Math.round(n*100)+'%';

// `ctx`: gear, bag, wallet, sfx.
export function createSmithy(ctx) {
  const {gear,bag,wallet,sfx} = ctx;
  let screen = null, note = '';
  const mine = at => gear.pieces().filter(p => specs[p.code].shop === at);
  const wallet$ = () => 'Col：'+wallet.col;
  const name = p => p.name+(p.level ? ' +'+p.level : '')+(p.broken ? '（損壞）' : '');
  const facts = s => (s.atk ? '攻 '+s.atk : '防 '+s.def)+'　'+s.kg+' kg　耐久 '+s.dur+'　STR '+s.str+'　上限 +'+s.cap+'　'+who(s);
  function go(page, more = {}) { note = ''; screen = {at:screen.at,page,...more}; sfx?.play('quest-page'); return true; }
  function result(r) { note = r.text; return true; }

  const card = (code, line, p, big = false) => ({icon:idOf(code),title:specs[code].name+(p?.level ? ' +'+p.level : '')+(p?.broken ? '（損壞）' : ''),line,level:p?.level ?? 0,big});
  const keeper = at => shops[at].keeper+'：';
  function menu() {
    const at = screen.at, items = [{label:'買現貨',to:'buy'},{label:'訂製（自備材料）',to:'craft'},{label:'修補與損壞修復',to:'fix'},{label:'強化',to:'enh'},{label:'壓床與輔料',to:'work'}];
    // With the shared minigames 岱衡 also teaches the veins (ctx.teach) and has a chat line of his own (ctx.chat).
    if (at === 'smithy' && ctx.teach?.()) items.push({label:'請教採礦',to:'teach'});
    if (at === 'tailor') items.push({label:gear.echoMade ? '回聲舷扣的加工' : '首殺訂製：回聲舷扣',to:'echo'});
    return {title:shops[at].name,text:wallet$()+'\n'+keeper(at)+(at === 'smithy' ? (ctx.chat?.() ? '「'+ctx.chat()+'」' : '「濕手套戴回去試握，才肯鉚死柄頭。」') : '「蹲下繫個鞋帶，衣襬長短我才落剪。」'),note,chart:false,skip:true,next:'',choices:[...items,back]};
  }
  function buy() {
    const list = codes.filter(c => specs[c].shop === screen.at && stocked(c));
    return {title:shops[screen.at].name+'｜現貨',text:wallet$()+'\n每件以滿耐久交貨，刻上匠名與 +0。店家不收購裝備。',cards:list.map(c => card(c,facts(specs[c])+'　'+specs[c].price+' Col')),note,chart:false,skip:true,next:'',
      choices:[...list.map(c => ({label:specs[c].name+'　'+specs[c].price+' Col',to:'buy:'+c,icon:idOf(c)})),{label:'返回',to:'menu'}]};
  }
  function craft() {
    const list = codes.filter(c => specs[c].shop === screen.at && orders[c]);
    const lines = list.map(c => { const o = orders[c], lack = Object.entries(o.mats).every(([id,n]) => bag.count(id) >= n); return specs[c].name+'：'+matText(o.mats)+'＋工錢 '+o.fee+' Col'+(lack ? '（材料齊全）' : ''); });
    return {title:shops[screen.at].name+'｜訂製',text:wallet$()+'\n只收表列材料與工錢，必定成功。',cards:list.map((c,i) => card(c,lines[i].slice(specs[c].name.length+1))),note,chart:false,skip:true,next:'',
      choices:[...list.map(c => ({label:specs[c].name+'　工錢 '+orders[c].fee+' Col',to:'make:'+c,icon:idOf(c)})),{label:'返回',to:'menu'}]};
  }
  function fix() {
    const list = mine(screen.at).filter(p => p.dur < p.max);
    return {title:shops[screen.at].name+'｜修補',text:wallet$()+'\n每點 '+(screen.at === 'smithy' ? repairRate.weapon : repairRate.armor+'（飾品 '+repairRate.trinket+'）')+' Col，損壞件 1.5 倍（含工料）；滿耐久免費。'+(list.length ? '' : '\n沒有需要修補的裝備。'),cards:list.map(p => card(p.code,'耐久 '+p.dur+'/'+p.max+'　修補 '+gear.repairCost(p.uid)+' Col',p)),note,chart:false,skip:true,next:'',
      choices:[...list.map(p => ({label:name(p)+'　'+p.dur+'/'+p.max+'　'+gear.repairCost(p.uid)+' Col',to:'fix:'+p.uid,icon:idOf(p.code)})),{label:'返回',to:'menu'}]};
  }
  function pick() {
    const list = mine(screen.at);
    return {title:shops[screen.at].name+'｜強化',text:wallet$()+'\n限滿耐久、未損壞、未到上限的裝備。選擇一件。'+(list.length ? '' : '\n手上沒有可處理的裝備。'),cards:list.map(p => card(p.code,'強化 '+p.level+'/'+p.cap+'　耐久 '+p.dur+'/'+p.max,p)),note,chart:false,skip:true,next:'',
      choices:[...list.map(p => ({label:name(p)+'　'+p.level+'/'+p.cap+'　'+p.dur+'/'+p.max,to:'up:'+p.uid,icon:idOf(p.code)})),{label:'返回',to:'menu'}]};
  }
  function enhance() {
    const p = gear.piece(screen.uid);
    if (!p) return pick();
    const s = specs[p.code], at = screen.at, dirs = s.slot === 'weapon' ? ['sharp','dur','light'] : ['dur','light'];
    const full = p.level >= p.cap, plan = full ? null : gear.preview(p.uid,screen.dir,screen.aux);
    const helpers = auxIds.filter(id => aux[id].dir === screen.dir && p.level >= 1 && bag.count(id));
    const text = [name(p)+'（'+p.maker+'製）　耐久 '+p.dur+'/'+p.max+'　攻 '+p.atk+'　防 '+p.def+'　'+p.kg+' kg　強化 '+p.level+'/'+p.cap+'（鋒利 '+p.enh.sharp+'・耐久 '+p.enh.dur+'・輕量 '+p.enh.light+'）',
      plan ? '方向：'+directions[screen.dir].name+'（'+directions[screen.dir].unit+'）\n目標 +'+plan.target+'：'+matText(plan.mats)+(plan.aux ? '＋'+aux[plan.aux].name : '')+'\n成功率 '+percent(plan.chance)+'，成功才收工錢 '+plan.fee+' Col；失敗'+(plan.chance >= 1 ? '不會發生' : '耐久 −'+plan.loss+'，不降級也不占格')+(plan.give ? '，返還湖底銀沙 ×'+plan.give : '') : '已達強化上限，沒有可選的方向。'].join('\n');
    return {title:shops[at].name+'｜強化',text,cards:[card(p.code,'',p,true)],note,chart:false,skip:true,next:'',
      choices:[...(full ? [] : dirs.map(d => ({label:(screen.dir === d ? '● ' : '')+directions[d].name,to:'dir:'+d}))),...helpers.map(id => ({label:(screen.aux === id ? '● ' : '')+'輔料：'+aux[id].name+' ×'+bag.count(id),to:'aux:'+id,icon:id})),
        ...(full ? [] : [{label:'確認強化',to:'go'}]),{label:'換一件',to:'enh'},{label:'返回',to:'menu'}]};
  }
  function work() {
    const at = screen.at, lines = auxIds.map(id => { const a = aux[id]; return a.name+'：手工 '+matText(a.hand)+'；'+(gear.pressed ? '精壓 '+matText(a.press) : '精壓（壓床未校準）')+'；合成費 '+a.fee+' Col\n　'+a.text; });
    return {title:shops[at].name+'｜壓床與輔料',text:wallet$()+'\n壓床：'+(gear.pressed ? '已校準' : '未校準，需要 '+matText(press.mats))+'\n輔料只用於 +2 至 +4 的同方向強化，替代當次一份湖底銀沙，成敗都消耗，不能出售。\n'+lines.join('\n'),note,chart:false,skip:true,next:'',
      choices:[...(gear.pressed ? [] : [{label:'校準壓床（'+matText(press.mats)+'）',to:'calibrate'}]),
        ...auxIds.flatMap(id => [{label:aux[id].name+'（手工）',to:'aux:'+id+':hand',icon:id},...(gear.pressed ? [{label:aux[id].name+'（精壓）',to:'aux:'+id+':press',icon:id}] : [])]),
        {label:'鎖定任務儲備',to:'lock'},
        ...(gear.trialReady() ? auxIds.map(id => ({label:'首份試用：'+aux[id].name,to:'trial:'+id,icon:id})) : []),{label:'返回',to:'menu'}]};
  }
  function echoPage() {
    const spec = specs.a3;
    if (!gear.echoMade) {
      return {title:shops.tailor.name+'｜回聲舷扣',text:wallet$()+'\n'+keeper('tailor')+'「撞鐘背甲的殼片拿來，我拓個印就還你。」\n'+spec.name+'：'+facts(spec)+'\n'+spec.text+'\n材料：撞鐘背甲殼片（出示後歸還）、'+matText(echo.mats)+'＋工錢 '+echo.fee+' Col'+(bag.hasKeyItem(echo.proof) ? '' : '\n還沒有首殺憑證。'),
        note,chart:false,skip:true,next:'',choices:[{label:'訂製回聲舷扣　工錢 '+echo.fee+' Col',to:'commission'},{label:'返回',to:'menu'}]};
    }
    const added = gear.echoAdded;
    return {title:shops.tailor.name+'｜回聲舷扣',text:'回瀾鰓絲與鐘槌心核各可加裝一次，只扣所選素材，不改攻防。\n回瀾鰓絲：'+(added.gill ? '已加裝' : '持有 ×'+bag.count('gill'))+'\n鐘槌心核：'+(added.core ? '已加裝' : '持有 ×'+bag.count('core')),note,chart:false,skip:true,next:'',
      choices:[...(added.gill ? [] : [{label:'加裝回瀾鰓絲',to:'deco:gill'}]),...(added.core ? [] : [{label:'加裝鐘槌心核',to:'deco:core'}]),{label:'返回',to:'menu'}]};
  }
  function lock() {
    const held = bag.items('material');
    return {title:shops[screen.at].name+'｜鎖定任務儲備',text:'鎖定的素材工坊不會動用，商店也不收購；任務交件不受影響。每按一次加鎖 1 件，滿了再按回到 0。',note,chart:false,skip:true,next:'',
      choices:[...held.map(i => ({label:i.name+' ×'+i.count+'　鎖定 '+gear.reserved(i.id),to:'lock:'+i.id,icon:i.id})),{label:'返回',to:'work'}]};
  }
  const pages = {menu,buy,craft,fix,enh:pick,up:enhance,work,echo:echoPage,lock};
  return {
    get opened() { return screen !== null; },
    get screen() { return screen; },
    get at() { return screen?.at ?? null; },
    spots:() => Object.entries(shops).map(([id,s]) => ({name:'smith:'+id,center:s.center,reach:s.reach,label:s.label})),
    update() {},
    open(at) { if (!shops[at]) return false; note = ''; screen = {at,page:'menu'}; sfx?.play('quest-page'); return true; },
    close() { screen = null; note = ''; },
    view() { return screen === null ? null : (pages[screen.page] ?? menu)(); },
    advance() { return false; },
    choose(to) {
      if (screen === null) return false;
      if (to === 'leave') { screen = null; note = ''; return true; }
      if (to === 'teach' && screen.at === 'smithy' && ctx.teach?.()) { screen = null; note = ''; return ctx.teach('mining_smithy'); }
      const {at,page} = screen;
      if (pages[to] && !to.includes(':') && to !== 'up') return go(to === 'enh' ? 'enh' : to);
      if (to.startsWith('buy:') && page === 'buy') return result(gear.buy(to.slice(4)));
      if (to.startsWith('make:') && page === 'craft') return result(gear.craft(to.slice(5)));
      if (to.startsWith('fix:') && page === 'fix') return result(gear.repair(Number(to.slice(4))));
      if (to.startsWith('up:') && page === 'enh') {
        const p = gear.piece(Number(to.slice(3)));
        if (!p || specs[p.code].shop !== at) return false;
        if (p.broken) return result({text:'已損壞，先到修補修復'});
        if (p.dur < p.max) return result({text:'強化要在耐久全滿時進行，先修補'});
        if (p.level >= p.cap) return result({text:'已達強化上限 +'+p.cap});
        return go('up',{uid:p.uid,dir:p.slot === 'weapon' ? 'sharp' : 'dur',aux:null,txn:gear.txn});
      }
      if (page === 'up') {
        if (to.startsWith('dir:')) { screen = {...screen,dir:to.slice(4),aux:null}; note = ''; return true; }
        if (to.startsWith('aux:')) { screen = {...screen,aux:screen.aux === to.slice(4) ? null : to.slice(4)}; note = ''; return true; }
        if (to === 'go') {
          const r = gear.enhance({uid:screen.uid,dir:screen.dir,aux:screen.aux,txn:screen.txn});
          screen = {...screen,txn:gear.txn,aux:bag.count(screen.aux ?? '') ? screen.aux : null};
          return result(r);
        }
        return false;
      }
      if (page === 'work') {
        if (to === 'calibrate') return result(gear.calibrate());
        if (to.startsWith('aux:')) { const [,id,how] = to.split(':'); return result(gear.makeAux(id,how)); }
        if (to.startsWith('trial:')) return result(gear.trial(to.slice(6)));
      }
      if (page === 'lock' && to.startsWith('lock:')) {
        const id = to.slice(5), now = gear.reserved(id);
        return result(gear.reserve(id,now >= bag.count(id) ? 0 : now+1));
      }
      if (page === 'echo' && at === 'tailor') {
        if (to === 'commission') return result(gear.commission());
        if (to.startsWith('deco:')) return result(gear.decorate(to.slice(5)));
      }
      return false;
    },
    skip() { screen = null; note = ''; return true; }
  };
}
