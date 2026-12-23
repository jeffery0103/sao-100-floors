// The chests of the wilds: a lock of the shared puzzles module (createLockpick) to pick with the angle of the dial and the beat of the bar, or to open with an unlock tool.
// Rules of floors/floor-024/system-design.md (寶箱開鎖): a lockpick set has 5 wear points and a miss costs one, success, leaving and interruption cost none;
// the stages done stay; an unlock tool opens at any stage and costs no wear; what the chest holds is saved once and can be taken later for free.
// The dialogue is the box the board and the shops use. No DOM and no Three.js here.
import { keys } from './store.js';
import { createLockpick, loadPuzzle } from '../../shared/puzzles/puzzles.js';
import { chests, ids, reach } from './chest-data.js';
import { lockpickWear } from './tool-data.js';
import { items as known } from './drops-data.js';
import { stack, slots } from './bag.js';

const names = id => known[id]?.[0] ?? id;
const why = {left:'角度偏小，往右轉一點',right:'角度偏大，往左轉一點',early:'按得太早',late:'按得太晚'};
export const turns = [-30,-5,5,30];
const glowReach = [160,130,100,75], softZone = [.02,.05,.09,.14]; // by tier: how near the dial must be to glow, how far the soft zone spreads past the window
const cycle = 3; // seconds of one run of the beat bar

// `ctx`: store, bag, wallet, sfx, say(text), rng, now() -> ms.
export function createChests(ctx) {
  const {store,bag,wallet,sfx} = ctx, rng = ctx.rng ?? Math.random, now = ctx.now ?? (() => Date.now());
  let wear = 0, saved = {}, screen = null, note = '', locked = false, warning = '', angle = 0;
  const games = {};
  try {
    const raw = store?.getItem(keys.chests) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || typeof data.chests !== 'object') throw Error();
      wear = Math.min(lockpickWear-1,Math.max(0,Math.floor(Number(data.wear) || 0)));
      for (const id of ids) if (data.chests[id]) saved[id] = data.chests[id];
    }
  } catch { locked = true; warning = '寶箱紀錄無法讀取，已保留原資料'; }
  const save = () => {
    if (locked) return;
    try { store?.setItem(keys.chests,JSON.stringify({version:1,wear,chests:saved})); } catch { warning = '本次寶箱進度未保存'; }
  };
  const state = id => saved[id] ??= {status:'closed',stage:0,puzzle:null,pending:null};
  const status = id => saved[id]?.status ?? 'closed';
  function game(id) {
    if (games[id]) return games[id];
    const s = state(id);
    let g = s.puzzle ? loadPuzzle(s.puzzle,{rng,now}) : null;
    if (!g || g.ok === false) g = createLockpick({tier:chests[id].tier,cycle,rng,now});
    return games[id] = g;
  }
  const remember = id => { state(id).puzzle = games[id].toJSON(); state(id).stage = games[id].state.stage; save(); };
  const room = id => bag.count(id) ? bag.count(id) < stack : bag.items(known[id]?.[1] ?? 'material').length < slots;
  const left = () => wear ? lockpickWear-wear : bag.count('lockpick') ? lockpickWear : 0;
  const say = text => ctx.say?.(text);

  // The contents are written once when the chest opens; taking them can be done in pieces.
  function open(id, by) {
    const s = state(id), g = games[id];
    s.status = 'open'; s.by = by; s.pending = {col:chests[id].loot.col,items:{...chests[id].loot.items}}; s.puzzle = g?.toJSON() ?? null;
    save();
  }
  function take(id) {
    const s = state(id), p = s.pending;
    if (!p) return '';
    const got = [];
    if (p.col) { wallet.add(p.col); got.push(p.col+' Col'); p.col = 0; }
    for (const [item,n] of Object.entries(p.items)) {
      let put = 0;
      while (put < n && room(item)) { bag.add(item,1); put++; }
      if (put) got.push(names(item)+' ×'+put);
      if (put >= n) delete p.items[item]; else p.items[item] = n-put;
    }
    const rest = Object.keys(p.items).length > 0;
    if (!rest) { s.pending = null; s.status = 'taken'; }
    save();
    if (got.length) sfx?.play('pickup-common');
    return (got.length ? '取得 '+got.join('、') : '')+(rest ? (got.length ? '；' : '')+'背包放不下的還留在箱裡，騰出位置再回來拿' : '');
  }

  const tools = () => '撬鎖工具 ×'+bag.count('lockpick')+'（目前這套耐久 '+left()+'/'+lockpickWear+'）　開鎖工具 ×'+bag.count('unlocker');
  const back = {label:'離開',to:'leave'};
  const menuPage = () => {
    const id = screen.id, c = chests[id], g = game(id), t = g.tier;
    return {title:c.name,text:'鎖的等級：'+c.tier+'（共 '+t.stages+' 段，已完成 '+g.state.stage+' 段）\n'+tools(),note,chart:false,skip:true,next:'',
      choices:[{label:'撬鎖'+(bag.count('lockpick') ? '' : '（沒有撬鎖工具，繫舟雜貨店 40 Col）'),to:'pick',icon:'lockpick'},
        {label:'使用開鎖工具'+(bag.count('unlocker') ? '' : '（沒有開鎖工具，繫舟雜貨店 120 Col）'),to:'tool',icon:'unlocker'},back]};
  };
  const toolPage = () => ({title:chests[screen.id].name,text:'要消耗 1 件開鎖工具，直接打開這個寶箱嗎？\n'+tools(),note,chart:false,skip:true,next:'',
    choices:[{label:'消耗 1 件開鎖工具',to:'tool!',icon:'unlocker'},{label:'返回',to:'menu'}]});
  const pickPage = () => {
    const g = game(screen.id), st = g.state, slot = st.slots[st.stage] ?? st.slots[0], t = g.tier;
    // Hints, not answers: the dial glows the nearer it is (a narrower reach for higher tiers), and the bar shows a soft zone wider than the real window.
    const off = Math.abs(((angle-slot.angle+540)%360)-180), reach = glowReach[st.tier-1] ?? 75, mid = (slot.at+t.window/2)/cycle;
    return {title:chests[screen.id].name+'｜撬鎖',text:'第 '+(st.stage+1)+'/'+st.slots.length+' 段　轉盤 '+Math.round(angle)+'°　耐久 '+left()+'/'+lockpickWear+
      '\n把轉盤轉到刻槽，節拍條到時間窗時按「試轉」',meter:{pointer:g.beat()/cycle,target:mid,zone:t.window/2/cycle+(softZone[st.tier-1] ?? .14),soft:true},dial:{angle,glow:Math.max(0,1-off/reach)},note,chart:false,skip:false,next:'',
      choices:[...turns.map(d => ({label:(d > 0 ? '▶ +' : '◀ ')+d+'°',to:'turn:'+d})),{label:'試轉',to:'try',big:true},{label:'先放著',to:'menu'}]};
  };
  const lootPage = () => ({title:chests[screen.id].name+'｜打開了',text:'箱子裡有：'+[state(screen.id).pending?.col ? state(screen.id).pending.col+' Col' : '',...Object.entries(state(screen.id).pending?.items ?? {}).map(([i,n]) => names(i)+' ×'+n)].filter(Boolean).join('、'),
    note,chart:false,skip:true,next:'',choices:[{label:'全部拿走',to:'take',big:true},back]});
  const pages = {menu:menuPage,tool:toolPage,pick:pickPage,loot:lootPage};
  const go = (page, extra = {}) => { screen = {...screen,page,...extra}; sfx?.play('quest-page'); return true; };
  const result = (text, play) => { note = text; if (play) sfx?.play(play); return true; };

  function attempt() {
    const id = screen.id, g = game(id), r = g.attempt(((angle%360)+360)%360);
    if (r.ok === false) return result('這把鎖已經開了');
    if (r.result === 'open') { open(id,'pick'); remember(id); note = '喀的一聲，鎖開了'; sfx?.play('xp-gain'); screen.page = 'loot'; return true; }
    if (r.result === 'pass') { remember(id); return result('第 '+r.stage+' 段到位，還有 '+(r.stages-r.stage)+' 段','xp-gain'); }
    wear += 1;
    const hints = r.why.map(w => why[w]).join('；');
    let text = '沒中：'+hints+'。';
    if (wear >= lockpickWear) { bag.remove('lockpick',1); wear = 0; text += '撬鎖工具磨壞了一套。'; }
    remember(id);
    if (!bag.count('lockpick')) { note = text+'沒有撬鎖工具了'; screen.page = 'menu'; sfx?.play('inventory-full'); return true; }
    return result(text,'inventory-full');
  }

  function choose(to) {
    if (screen === null) return false;
    if (to === 'leave') { screen = null; note = ''; return true; }
    const id = screen.id;
    if (screen.page === 'loot') {
      if (to !== 'take') return false;
      const text = take(id);
      if (status(id) === 'taken') { screen = null; ctx.say?.(text); note = ''; return true; }
      return result(text);
    }
    if (to === 'menu') { note = ''; return go('menu'); }
    if (to === 'pick') {
      if (!bag.count('lockpick')) return result('沒有撬鎖工具，到繫舟雜貨店買（40 Col）','inventory-full');
      note = ''; angle = 0; return go('pick');
    }
    if (to === 'tool') {
      if (!bag.count('unlocker')) return result('沒有開鎖工具，到繫舟雜貨店買（120 Col）','inventory-full');
      note = ''; return go('tool');
    }
    if (to === 'tool!') {
      if (status(id) !== 'closed' || !bag.count('unlocker')) return false;
      const g = game(id), r = g.unlockWithTool();
      if (r.ok === false) return false;
      bag.remove('unlocker',1);
      open(id,'tool');
      note = '用開鎖工具打開了'; sfx?.play('xp-gain');
      return go('loot');
    }
    if (screen.page === 'pick') {
      if (to === 'try') return attempt();
      if (to.startsWith('turn:')) { const d = Number(to.slice(5)); if (!turns.includes(d)) return false; angle = ((angle+d)%360+360)%360; return true; }
    }
    return false;
  }

  return {
    get opened() { return screen !== null; },
    get warning() { return warning; },
    get wear() { return wear; },
    ids,
    status,
    pending:id => state(id).pending,
    puzzle:id => game(id),
    spots() {
      return ids.filter(id => status(id) !== 'taken').map(id => ({name:'chest:'+id,center:chests[id].at,reach,label:status(id) === 'open' ? '取走'+chests[id].name+'裡的東西' : '打開'+chests[id].name}));
    },
    nodes:() => ids.map(id => ({id,at:chests[id].at,tier:chests[id].tier,status:status(id)})),
    use(name) {
      const id = name.replace('chest:','');
      if (!chests[id] || screen !== null || ctx.busy?.() || status(id) === 'taken') return false;
      note = ''; screen = {id,page:status(id) === 'open' ? 'loot' : 'menu'};
      sfx?.play('quest-page');
      return true;
    },
    // The dial dragged on the screen: degrees.
    dial(value) { if (screen?.page !== 'pick' || !Number.isFinite(value)) return false; angle = ((value%360)+360)%360; return true; },
    view() { return screen === null ? null : pages[screen.page](); },
    advance() { if (screen?.page === 'pick') { attempt(); return true; } return false; },
    choose,
    skip() { screen = null; note = ''; return true; },
    update() {},
    flush: save
  };
}
