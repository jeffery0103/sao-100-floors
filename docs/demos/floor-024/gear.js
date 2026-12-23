// Equipment: the pieces the player owns (each its own instance with wear and enhancements), what each hero wears, and every rule of
// buying, wearing, wear, repair, enhancing and crafting from floors/floor-024/items/equipment.md. Kept in the browser under floor-024:gear.
// No DOM and no Three.js here.
import { keys } from './store.js';
import { stats as heroStats } from './combat-edge.js';
import { specs, codes, stocked, orders, echo, repairRate, brokenFactor, levels, directions, aux, auxIds, press, capacity, strength, heavy, heavyRoll, baseLevel, mostPieces, slots } from './gear-data.js';
import { items as known } from './drops-data.js';

const slotIds = slots.map(([id]) => id), heroes = ['kirito','asuna'];
const fresh = () => ({version:1,next:1,pieces:[],worn:{kirito:{},asuna:{}},pressed:false,trial:false,echoMade:false,echoAdded:{gill:false,core:false},txn:1,last:null,reserve:{}});
const whole = n => Number.isInteger(n) && n >= 0;
const round2 = n => Math.round(n*100)/100;

function valid(data) {
  if (data?.version !== 1 || !whole(data.next) || !Array.isArray(data.pieces) || !whole(data.txn)) return false;
  if (data.reserve !== undefined && (!data.reserve || typeof data.reserve !== 'object' || !Object.values(data.reserve).every(whole))) return false;
  const seen = new Set();
  for (const p of data.pieces) {
    if (!p || !whole(p.uid) || seen.has(p.uid) || !specs[p.code] || !whole(p.dur) || !whole(p.hits) || typeof p.broken !== 'boolean') return false;
    if (!p.enh || !['sharp','dur','light'].every(d => whole(p.enh[d]))) return false;
    seen.add(p.uid);
  }
  return heroes.every(h => data.worn?.[h] && slotIds.every(s => data.worn[h][s] === undefined || seen.has(data.worn[h][s])));
}

// `ctx`: store, bag, wallet, level() -> hero level, fighting() -> boolean, claimed() -> a board reward was taken, sfx, random.
export function createGear(ctx) {
  const {store,bag,wallet,sfx} = ctx, random = ctx.random ?? Math.random;
  let data = fresh(), locked = false, warning = '', dirty = false, listeners = [];
  try {
    const raw = store?.getItem(keys.gear) ?? null;
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (!valid(parsed)) throw Error();
      data = {...fresh(),...parsed,echoAdded:{...fresh().echoAdded,...parsed.echoAdded},reserve:{...parsed.reserve}};
    }
  } catch { locked = true; warning = '裝備紀錄無法讀取，已保留原資料'; }
  const level = () => ctx.level?.() ?? baseLevel;
  const piece = uid => data.pieces.find(p => p.uid === uid) ?? null;
  const max = p => Math.round(specs[p.code].dur*(1+.1*p.enh.dur));
  const weight = p => round2(specs[p.code].kg*(1-.03*p.enh.light));
  const total = p => p.enh.sharp+p.enh.dur+p.enh.light;
  const attack = p => specs[p.code].atk ? specs[p.code].atk+p.enh.sharp : 0;
  const stats = p => ({uid:p.uid,code:p.code,name:specs[p.code].name,slot:specs[p.code].slot,tier:specs[p.code].tier,maker:specs[p.code].maker,atk:attack(p),def:specs[p.code].def,
    kg:weight(p),dur:p.dur,max:max(p),level:total(p),cap:specs[p.code].cap,broken:p.broken,enh:{...p.enh},str:specs[p.code].str,echo:p.echo ? {...p.echo} : null});
  const owner = uid => heroes.find(h => slotIds.some(s => data.worn[h][s] === uid)) ?? null;
  const wornBy = h => Object.fromEntries(slotIds.map(s => [s,data.worn[h]?.[s] ? piece(data.worn[h][s]) : null]));
  const load = (h, swap) => {
    const worn = wornBy(h);
    if (swap) worn[specs[swap.code].slot] = swap;
    return round2(Object.values(worn).reduce((t,p) => t+(p ? weight(p) : 0),0));
  };
  const cap = h => capacity(h,level());
  function changed() { listeners.forEach(run => run()); }
  function write() {
    if (locked) throw Error('locked');
    store?.setItem(keys.gear,JSON.stringify(data));
    dirty = false;
  }
  // Runs `work` on the state and writes it; a refused write puts the state, the bag and the wallet back.
  function commit(work, undo = []) {
    const before = JSON.stringify(data);
    try { const result = work(); write(); changed(); return result; }
    catch (error) {
      data = JSON.parse(before);
      for (const back of undo.reverse()) back();
      warning = locked ? warning : '本次裝備進度未保存';
      return {ok:false,text:locked ? warning : '本次沒有保存，已復原'};
    }
  }
  // Materials the player locked for the board stay out of the workshop and out of a shop sale.
  const free = id => Math.max(0,bag.count(id)-(data.reserve[id] ?? 0));
  const lacks = mats => Object.entries(mats).filter(([id,n]) => free(id) < n).map(([id,n]) => known[id][0]+' ×'+(n-free(id))+(free(id) < bag.count(id) || data.reserve[id] ? '（有鎖定）' : ''));
  // Takes materials and the fee; returns the functions that give them back.
  function pay(mats, fee) {
    const undo = [];
    for (const [id,n] of Object.entries(mats)) {
      if (!n) continue;
      if (!bag.remove(id,n)) { undo.slice().reverse().forEach(f => f()); return null; }
      undo.push(() => bag.add(id,n));
    }
    if (fee && !wallet.spend(fee)) { undo.slice().reverse().forEach(f => f()); return null; }
    if (fee) undo.push(() => wallet.add(fee));
    return undo;
  }
  const refuse = text => ({ok:false,text});
  const done = (text, sound = 'col-credit') => { sfx?.play(sound); return {ok:true,text}; };

  function repairCost(p) {
    const missing = max(p)-p.dur;
    return missing > 0 ? Math.ceil(missing*repairRate[specs[p.code].slot]*(p.broken ? brokenFactor : 1)) : 0;
  }
  // What one try at the next level would take and give, for the dialogue to show before it asks.
  function preview(p, dir, helper = null) {
    const next = total(p)+1, row = levels[next-1];
    if (!row) return null;
    const mats = {...row.mats};
    if (helper) { mats.silver = Math.max(0,(mats.silver ?? 0)-1); if (!mats.silver) delete mats.silver; }
    const chance = row.chance < 1 ? Math.min(1,row.chance+(helper === 'whet' ? .05 : 0)) : 1;
    let loss = row.loss;
    if (helper === 'brace') loss = Math.ceil(loss/2);
    const give = helper === 'liner' ? Math.ceil((mats.silver ?? 0)/2) : 0;
    return {target:next,mats,aux:helper,fee:row.fee,chance,loss,give,dir};
  }

  const api = {
    get warning() { return warning; },
    reserved:id => data.reserve[id] ?? 0,
    free,
    reserve(id, n) {
      if (!known[id] || known[id][1] !== 'material' || !whole(n)) return refuse('這個不能鎖定');
      const next = Math.min(n,bag.count(id));
      return commit(() => { if (next) data.reserve[id] = next; else delete data.reserve[id]; return {ok:true,text:next ? known[id][0]+' 鎖定 '+next+' 件，工坊與商店不會動用' : known[id][0]+' 已解除鎖定'}; });
    },
    get pressed() { return data.pressed; },
    get trialUsed() { return data.trial; },
    get echoMade() { return data.echoMade; },
    get echoAdded() { return {...data.echoAdded}; },
    get txn() { return data.txn; },
    get last() { return data.last ? {...data.last} : null; },
    pieces:() => data.pieces.map(stats),
    piece:uid => piece(uid) ? stats(piece(uid)) : null,
    owner,
    worn:h => Object.fromEntries(Object.entries(wornBy(h)).map(([s,p]) => [s,p ? stats(p) : null])),
    strength:h => strength(h,level()),
    agility:h => heroStats(level(),h).agi,
    capacity:cap,
    load:h => load(h),
    // Over 80% of the load the roll is shorter.
    heavy:h => load(h) > cap(h)*heavy,
    roll:h => load(h) > cap(h)*heavy ? heavyRoll : 1,
    // The attack of the sword in hand against the first one, times strength against the strength at Lv.38.
    attack(h) {
      const w = wornBy(h).weapon, index = w ? attack(w) : 100;
      return index/100*(200+strength(h,level()))/(200+strength(h,baseLevel));
    },
    defense:h => Object.values(wornBy(h)).reduce((t,p) => t+(p && specs[p.code].def ? specs[p.code].def : 0),0),
    // The damage taken after the block: 1 - defense / 100.
    guard:h => Math.max(0,1-api.defense(h)/100),
    repairCost:uid => piece(uid) ? repairCost(piece(uid)) : 0,
    preview:(uid, dir, helper) => piece(uid) ? preview(piece(uid),dir,helper) : null,
    why(h, uid, replace = true) {
      const p = piece(uid);
      if (!p) return '沒有這件裝備';
      const s = specs[p.code];
      if (ctx.fighting?.()) return '戰鬥中不能換裝';
      if (p.broken) return '已損壞，修復後才能裝備';
      if (!s.hero.includes(h)) return '這件裝備不適合'+(h === 'kirito' ? '桐人' : '亞絲娜');
      if (strength(h,level()) < s.str) return '力量不足（需要 STR '+s.str+'，目前 '+strength(h,level())+'）';
      const by = owner(uid);
      if (by && by !== h) return '正由'+(by === 'kirito' ? '桐人' : '亞絲娜')+'穿著';
      if (load(h,p) > cap(h)) return '總重 '+load(h,p)+' kg 超過負重上限 '+cap(h)+' kg';
      return '';
    },
    equip(h, uid) {
      const why = api.why(h,uid);
      if (why) return refuse(why);
      const p = piece(uid);
      return commit(() => { data.worn[h][specs[p.code].slot] = uid; return done(specs[p.code].name+'已裝備','quest-page'); });
    },
    unequip(h, slot) {
      if (ctx.fighting?.()) return refuse('戰鬥中不能換裝');
      if (!data.worn[h]?.[slot]) return refuse('這一格沒有裝備');
      return commit(() => { delete data.worn[h][slot]; return done('已卸下','quest-page'); });
    },
    // A piece of the stock: its price in Col, at once.
    buy(code) {
      const s = specs[code];
      if (!s || !stocked(code)) return refuse('沒有這件現貨');
      if (data.pieces.length >= mostPieces) return refuse('裝備已經太多，先整理一下');
      const undo = pay({},s.price);
      if (!undo) return refuse('Col 不夠，'+s.name+'要 '+s.price+' Col');
      return commit(() => { add(code); return done('買了'+s.name+'（'+s.maker+'製），花 '+s.price+' Col'); },undo);
    },
    // A custom order: the listed materials and the fee, and it never fails.
    craft(code) {
      const o = orders[code], s = specs[code];
      if (!o) return refuse('沒有這個訂製');
      if (data.pieces.length >= mostPieces) return refuse('裝備已經太多，先整理一下');
      const lack = lacks(o.mats);
      if (lack.length) return refuse('材料不足：'+lack.join('、'));
      const undo = pay(o.mats,o.fee);
      if (!undo) return refuse('Col 不夠，工錢要 '+o.fee+' Col');
      return commit(() => { add(code); return done('訂製完成：'+s.name+'（'+s.maker+'製），工錢 '+o.fee+' Col'); },undo);
    },
    repair(uid) {
      const p = piece(uid);
      if (!p) return refuse('沒有這件裝備');
      const cost = repairCost(p);
      if (!cost) return refuse('耐久已滿，不收費');
      const undo = pay({},cost);
      if (!undo) return refuse('Col 不夠，修復要 '+cost+' Col');
      const was = p.broken;
      return commit(() => { p.dur = max(p); p.broken = false; return done((was ? '損壞修復完成' : '修補完成')+'，花 '+cost+' Col'); },undo);
    },
    // `txn` makes a try happen once: the same number again gives back the same result, and a number that is not the next one is turned away.
    enhance({uid, dir, aux:helper = null, txn}) {
      if (data.last && data.last.txn === txn) return {ok:true,replay:true,success:data.last.success,text:data.last.text};
      if (txn !== data.txn) return refuse('這筆強化已過期，請重新開啟');
      const p = piece(uid);
      if (!p) return refuse('沒有這件裝備');
      const s = specs[p.code];
      if (p.broken) return refuse('已損壞，修復後才能強化');
      if (p.dur < max(p)) return refuse('強化要在耐久全滿時進行');
      if (total(p) >= s.cap) return refuse('已達強化上限 +'+s.cap);
      if (!directions[dir] || dir === 'sharp' && s.slot !== 'weapon') return refuse('這個方向不能用在這件裝備');
      if (helper && (!aux[helper] || aux[helper].dir !== dir || total(p) < 1)) return refuse('輔料與方向不合，或只能用在 +2 至 +4');
      if (helper && !bag.count(helper)) return refuse('沒有這個輔料');
      const plan = preview(p,dir,helper);
      const lack = lacks(plan.mats);
      if (lack.length) return refuse('材料不足：'+lack.join('、'));
      if (wallet.col < plan.fee) return refuse('Col 不夠，成功時工錢 '+plan.fee+' Col');
      const success = plan.chance >= 1 || random() < plan.chance;
      const undo = pay(plan.mats,0);
      if (!undo) return refuse('材料不足');
      if (helper) { bag.remove(helper,1); undo.push(() => bag.add(helper,1)); }
      if (success) { if (!wallet.spend(plan.fee)) { undo.reverse().forEach(f => f()); return refuse('Col 不夠'); } undo.push(() => wallet.add(plan.fee)); }
      return commit(() => {
        let text;
        if (success) {
          const before = max(p);
          p.enh[dir]++;
          if (dir === 'dur') p.dur += max(p)-before;
          text = '強化成功：'+s.name+' +'+total(p)+'（'+directions[dir].name+'），工錢 '+plan.fee+' Col';
        } else {
          p.dur = Math.max(1,p.dur-plan.loss);
          if (plan.give) bag.add('silver',plan.give);
          text = '強化失敗：'+s.name+'保持 +'+total(p)+'，耐久 −'+plan.loss+(plan.give ? '，返還湖底銀沙 ×'+plan.give : '')+'，沒有收工錢';
        }
        data.last = {txn,success,text};
        data.txn = txn+1;
        sfx?.play(success ? 'quest-complete' : 'inventory-full');
        return {ok:true,success,text};
      },undo);
    },
    // The press: calibrated once with a wrench, two chain links and a ratchet; it stays open for good.
    calibrate() {
      if (data.pressed) return refuse('壓床已經校準過了');
      const lack = lacks(press.mats);
      if (lack.length) return refuse('材料不足：'+lack.join('、'));
      const undo = pay(press.mats,0);
      if (!undo) return refuse('材料不足');
      return commit(() => { data.pressed = true; return done('壓床校準完成，精壓配方永久開放','quest-complete'); },undo);
    },
    // An aid by hand, or on the press when it is calibrated.
    makeAux(id, how = 'hand') {
      const a = aux[id];
      if (!a) return refuse('沒有這個輔料');
      if (how === 'press' && !data.pressed) return refuse('壓床還沒校準');
      const mats = how === 'press' ? a.press : a.hand, lack = lacks(mats);
      if (lack.length) return refuse('材料不足：'+lack.join('、'));
      const undo = pay(mats,a.fee);
      if (!undo) return refuse('Col 不夠，合成費 '+a.fee+' Col');
      if (!bag.add(id,1)) { undo.reverse().forEach(f => f()); return refuse('背包已滿'); }
      undo.push(() => bag.remove(id,1));
      return done(a.name+'合成完成（'+(how === 'press' ? '精壓' : '手工')+'）');
    },
    // Once per save, after the first board reward: one aid of the player's choice.
    trialReady:() => !data.trial && Boolean(ctx.claimed?.()),
    trial(id) {
      if (data.trial) return refuse('試用輔料已經領過了');
      if (!ctx.claimed?.()) return refuse('完成任一份有獎勵的委託後才能領');
      if (!aux[id]) return refuse('沒有這個輔料');
      if (!bag.add(id,1)) return refuse('背包已滿');
      return commit(() => { data.trial = true; return done('領到一份'+aux[id].name); },[() => bag.remove(id,1)]);
    },
    // The first-kill commission at the tailor's: shown the shard, iron and silver, and 180 Col. Once.
    echoReady:() => !data.echoMade && bag.hasKeyItem(echo.proof),
    commission() {
      if (data.echoMade) return refuse('回聲舷扣已經訂製過了');
      if (!bag.hasKeyItem(echo.proof)) return refuse('需要撞鐘背甲殼片作首殺憑證');
      if (data.pieces.length >= mostPieces) return refuse('裝備已經太多，先整理一下');
      const lack = lacks(echo.mats);
      if (lack.length) return refuse('材料不足：'+lack.join('、'));
      const undo = pay(echo.mats,echo.fee);
      if (!undo) return refuse('Col 不夠，工錢要 '+echo.fee+' Col');
      return commit(() => { add('a3'); data.echoMade = true; return done('回聲舷扣完成，殼片拓印後歸還','quest-complete'); },undo);
    },
    // Gill or core on the clasp: each once, the piece chosen is spent.
    decorate(option) {
      const p = data.pieces.find(x => x.code === 'a3');
      if (!p) return refuse('還沒有回聲舷扣');
      if (!echo.options[option]) return refuse('沒有這個選配');
      if (data.echoAdded[option]) return refuse('這項加工已經做過了');
      if (option === 'core' && !bag.count('core')) return refuse('沒有鐘槌心核');
      if (option === 'gill' && !bag.count('gill')) return refuse('沒有回瀾鰓絲');
      const undo = pay({[option]:1},0);
      if (!undo) return refuse('材料不足');
      return commit(() => { data.echoAdded[option] = true; p.echo = {...(p.echo ?? {gill:false,core:false}),[option]:true}; return done(echo.options[option]+'已加裝'); },undo);
    },
    // Wear. A weapon loses one point for every sword move that lands on a foe, armour one for every blow that really hurts, a trinket one for five.
    hitWeapon(h) {
      const p = wornBy(h).weapon;
      return p ? wear(p,1,h) : [];
    },
    hitArmor(h) {
      const events = [], {armor,trinket} = wornBy(h);
      if (armor) events.push(...wear(armor,1,h));
      if (trinket && ++trinket.hits >= 5) { trinket.hits = 0; events.push(...wear(trinket,1,h)); }
      return events;
    },
    // Called now and then, and when the page goes away: what wear changed is written once.
    flush() { if (!dirty || locked) return; try { write(); } catch { warning = '本次裝備進度未保存'; } },
    subscribe(run) { listeners.push(run); return () => { listeners = listeners.filter(r => r !== run); }; }
  };
  function add(code) {
    const s = specs[code];
    data.pieces.push({uid:data.next++,code,dur:s.dur,enh:{sharp:0,dur:0,light:0},broken:false,hits:0});
  }
  function wear(p, points, h) {
    const s = specs[p.code], before = p.dur/max(p), events = [];
    p.dur = Math.max(0,p.dur-points);
    dirty = true;
    const now = p.dur/max(p);
    if (p.dur === 0) {
      p.broken = true;
      for (const who of heroes) for (const slot of slotIds) if (data.worn[who][slot] === p.uid) delete data.worn[who][slot];
      events.push({type:'broken',name:s.name,slot:s.slot,hero:h});
      try { write(); } catch {}
      changed();
    } else if (now <= .05 && before > .05) events.push({type:'critical',name:s.name,slot:s.slot,hero:h});
    else if (now <= .2 && before > .2) events.push({type:'low',name:s.name,slot:s.slot,hero:h});
    return events;
  }
  return api;
}
